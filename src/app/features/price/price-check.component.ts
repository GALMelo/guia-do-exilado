import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, HostListener, OnDestroy, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { bridge } from '../../core/bridge';
import { ConfigService } from '../../core/config.service';
import { TPipe, I18n } from '../../core/i18n/i18n';
import { parseItem, type ParsedItem } from '../item/item-parser';
import { ItemLangService } from '../item/item-lang.service';
import { IconsService } from '../../core/icons.service';
import { CURRENCY_OPTIONS, LISTED_OPTIONS, applyQuality, applyRange, buildPlan, withRange, type ItemFilterState, type Listing, type ListedOption, type NumFilter, type PricePlan, type StatFilter } from './price-build';
import { PriceDataService, type AnointData, type Augment } from './price-data.service';
import { socketedAugments } from './price-extraction';
import { CATALYSTS, applyCatalyst, canCatalyst, catalystAmounts, type CatalystType } from './price-catalyst';
import { PriceService, type ListingRow } from './price.service';
import { ClickOutsideDirective } from '../../shared/click-outside.directive';
import { NumFieldComponent } from './num-field.component';

/** Editable numeric filters (min/max) of the chip strip. */
type NumKey = 'ilvl' | 'quality' | 'gemLevel' | 'tier' | 'sockets' | 'gemSockets' | 'reqLevel';

interface NumChip {
  key: NumKey;
  label: string;
  /** Shows the maximum field. */
  max: boolean;
  /** Only the maximum counts (required level). */
  maxOnly?: boolean;
}

/**
 * Price check (Exiled Exchange 2 model): copied item → editable filters → trade site listings
 * or, for currencies, the exchange market. The window only queries when the player presses the hotkey or "Search".
 */
@Component({
  selector: 'app-price-check',
  imports: [TPipe, FormsModule, NumFieldComponent, ClickOutsideDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './price-check.component.html',
  styleUrl: './price-check.component.scss',
})
export class PriceCheckComponent implements AfterViewInit, OnDestroy {
  private host = inject(ElementRef<HTMLElement>);
  private cfg = inject(ConfigService);
  private i18n = inject(I18n);
  private data = inject(PriceDataService);
  protected svc = inject(PriceService);
  private itemLang = inject(ItemLangService);
  private icons = inject(IconsService);
  /** Loads the game icon map (Vaal, Fracturing Orb, bone, essence...). */
  private readonly iconsReady = this.icons.load();
  protected readonly moreOpen = signal(false);

  protected readonly item = signal<ParsedItem | null>(null);
  protected readonly plan = signal<PricePlan | null>(null);
  protected readonly locked = signal(false);
  protected readonly listing = signal<Listing>('securable');
  protected readonly dirty = signal(false);
  protected readonly preparing = signal(false);
  protected readonly problem = signal<string | null>(null);
  protected readonly showHidden = signal(false);
  protected readonly collapsed = signal(false);
  /** Open list (listing, date or currency): one at a time. */
  protected readonly dd = signal<'' | 'listing' | 'listed' | 'currency'>('');
  protected readonly listings: Listing[] = ['securable', 'available', 'online', 'any'];
  protected readonly listedOptions = LISTED_OPTIONS;
  protected readonly currencyOptions = CURRENCY_OPTIONS;
  private unsub: (() => void) | null = null;
  private ro: ResizeObserver | null = null;

  /** Visible filters (the ones summed into pseudo mods stay under "Hidden"). */
  protected readonly stats = computed(() => {
    const all = this.plan()?.stats ?? [];
    return this.showHidden() ? all : all.filter((s) => !s.hidden);
  });
  protected readonly hiddenCount = computed(() => (this.plan()?.stats ?? []).filter((s) => s.hidden).length);
  protected readonly enabledCount = computed(() => (this.plan()?.stats ?? []).filter((s) => s.enabled).length);
  protected readonly totalCount = computed(() => this.plan()?.stats.length ?? 0);

  /** Shown listings: up to 20 (two pages), like Exiled Exchange 2. */
  protected readonly rows = computed(() => this.svc.listings().slice(0, 10));

  /* ---------- Catalyst editor (rings, amulets and jewels), like Exiled Exchange 2 ---------- */
  protected readonly catOpen = signal(false);
  protected readonly catSel = signal<{ id: string; amount: number } | null>(null);
  private readonly catPrices = signal<Map<string, number>>(new Map());

  protected readonly canCat = computed(() => {
    const it = this.item();
    const p = this.plan();
    return !!it && !!p && p.mode === 'search' && canCatalyst(it);
  });

  protected readonly catAmounts = computed(() => catalystAmounts(this.item()?.itemClass ?? ''));

  /** Catalyst types with icon, name and unit price (poe.ninja). */
  protected readonly catRows = computed(() => {
    const jewel = this.item()?.itemClass === 'Jewels';
    const sel = this.catSel();
    return CATALYSTS.map((c) => {
      const tradeId = jewel ? c.refined : c.normal;
      const entry = this.data.currency(tradeId);
      return { id: c.id, name: entry?.text ?? tradeId, icon: entry?.image ?? '', tags: c.tags.join(', '), unit: this.catPrices().get(tradeId) ?? null, on: sel?.id === c.id };
    });
  });

  /** Total cost of the chosen catalyst (unit price × quality amount). */
  protected readonly catCost = computed(() => {
    const sel = this.catSel();
    const row = sel ? this.catRows().find((r) => r.id === sel.id) : null;
    return row && row.unit !== null && sel ? row.unit * sel.amount : null;
  });

  protected async toggleCat(): Promise<void> {
    this.catOpen.set(!this.catOpen());
    if (this.catOpen()) await this.loadCatPrices();
  }

  private async loadCatPrices(): Promise<void> {
    const league = this.svc.league();
    const prices = await this.svc.loadCatalystPrices();
    if (league === this.svc.league()) this.catPrices.set(prices);
  }

  /** The item as the filters see it: with the chosen catalyst applied, when there is one. */
  private withCatalyst(it: ParsedItem): ParsedItem {
    const sel = this.catSel();
    const type: CatalystType | undefined = sel ? CATALYSTS.find((c) => c.id === sel.id) : undefined;
    return type && sel ? applyCatalyst(it, type, sel.amount) : it;
  }

  /** Picks the type (again = removes) and the amount; redoes the filters with the simulated values. */
  protected pickCatalyst(id: string | null, amount?: number): void {
    const cur = this.catSel();
    const amounts = this.catAmounts();
    let next: { id: string; amount: number } | null;
    if (id === null) next = cur && amount !== undefined ? { id: cur.id, amount } : cur;
    else if (cur?.id === id && amount === undefined) next = null;
    else next = { id, amount: amount ?? cur?.amount ?? amounts.find((a) => a > 0) ?? 20 };
    if (next && next.amount === 0) next = null;
    this.catSel.set(next);
    const it = this.item();
    const p = this.plan();
    if (!it || !p) return;
    this.augPicked.set('');
    this.plan.set(this.withDefaults(buildPlan(this.withCatalyst(it), this.data, this.rangePct(), p.preset === 'base' ? 'base' : 'pseudo')));
    this.dirty.set(true);
  }

  /* ---------- Extraction value (Σ), like Exiled Exchange 2 ---------- */
  private readonly augPrices = signal<Map<string, number>>(new Map());

  /**
   * Is it worth buying the item just for the runes? Sums the price of the socketed runes, subtracts the Orb of Extraction and compares with the cheapest listing.
   * Only shows when there is profit.
   */
  protected readonly extraction = computed(() => {
    const it = this.item();
    const first = this.svc.listings()[0]?.div;
    if (!it || first == null) return null;
    const runes = socketedAugments(it, this.augAll()).filter((r) => this.augPrices().has(r.name.toLowerCase()));
    if (!runes.length) return null;
    const total = runes.reduce((sum, r) => sum + r.count * (this.augPrices().get(r.name.toLowerCase()) ?? 0), 0);
    const orb = this.svc.toDiv('orb-of-extraction', 1);
    if (orb === null) return null;
    const profit = total - orb;
    if (profit <= 0 || first >= profit) return null;
    return { total, orb, profit, names: runes.map((r) => (r.count > 1 ? `${r.count}× ${r.name}` : r.name)).join(', ') };
  });

  /** Loads what the Σ needs (rune list and prices) when the item has socketed runes. */
  private async loadExtraction(it: ParsedItem): Promise<void> {
    if (!it.mods.some((m) => m.kind === 'rune')) return;
    if (!this.augAll().length) this.augAll.set(await this.data.augments());
    const league = this.svc.league();
    const prices = await this.svc.loadAugmentPrices();
    if (league === this.svc.league()) this.augPrices.set(prices);
  }
  /** There are more listings than the 10 shown: the button leads to the site. */
  protected readonly moreOnSite = computed(() => this.svc.total() > this.rows().length);
  protected readonly hasGemCols = computed(() => !!this.plan()?.gem);
  protected readonly hasDps = computed(() => this.rows().some((r) => r.dps));
  /** Listing table columns: eye, price, [level, Q], [DPS], [iLvl], [account], listed. */
  protected readonly cols = computed(() => {
    const p = this.plan();
    return ['22px', 'minmax(0,1fr)', ...(this.hasGemCols() ? ['34px', '34px'] : []), ...(this.hasDps() ? ['46px'] : []), ...(p?.isWaystone ? [] : ['36px']), ...(this.cfgSeller() ? ['88px'] : []), '74px', '22px'].join(' ');
  });

  /** Search margin: 0 on exact match; otherwise the margin from settings (default 10%, "Broad"). */
  protected readonly broadPct = computed(() => 10);
  protected readonly isExact = computed(() => !!this.cfg.config().price.exact);
  protected rangePct(): number {
    return this.isExact() ? 0 : this.broadPct();
  }

  /** Switches between exact and broad match (-10%) and redoes the minimums of all mods. */
  protected setExact(exact: boolean): void {
    if (exact === this.isExact()) return;
    this.cfg.patch('price', { exact });
    const p = this.plan();
    if (!p) return;
    const it = this.item();
    const q = p.simQuality;
    let next = applyRange(p, this.rangePct());
    if (it && q !== null) next = applyQuality(next, it, q, this.rangePct());
    this.plan.set(next);
    void this.search();
  }

  /* ---------- Quality editor ---------- */
  /** Is there defense or physical damage per second to recompute? */
  protected readonly canQuality = computed(() => !!this.plan()?.stats.some((s) => s.kind === 'prop' && ['ar', 'ev', 'es', 'pdps'].includes(s.propKey ?? '')));

  protected setSimQuality(v: number | null): void {
    const p = this.plan();
    const it = this.item();
    if (!p || !it) return;
    this.plan.set(applyQuality(p, it, v === null ? null : Math.min(30, Math.max(0, v)), this.rangePct()));
    this.dirty.set(true);
  }

  protected resetQuality(): void {
    this.setSimQuality(null);
  }

  /* ---------- Unidentified resolver ---------- */
  protected pickUnique(name: string): void {
    const p = this.plan();
    if (!p) return;
    this.plan.set({ ...p, unique: { name, type: p.baseType ?? '' }, title: name, subtitle: p.baseType ?? '', candidates: [], reason: undefined, canToggleBase: false, fixedLabel: p.baseType ?? '', filters: { ...p.filters, byBase: false, mirrored: 'any', sanctified: 'any' } });
    void this.search();
  }

  /**
   * Estimate for rare items: median of the cheapest listings that match the checked filters (in Divine).
   * Computed here, only with the listings the site already returned; no item data goes to third parties.
   */
  protected readonly estimate = computed(() => {
    const p = this.plan();
    if (!p || p.mode !== 'search' || p.rarity !== 'Rare' || p.unique) return null;
    const divs = this.svc
      .listings()
      .slice(0, 10)
      .map((r) => r.div)
      .filter((d): d is number => d !== null)
      .sort((a, b) => a - b);
    if (divs.length < 2) return null;
    const mid = divs[Math.floor(divs.length / 2)];
    const total = this.svc.total();
    return { low: divs[0], mid, high: divs[divs.length - 1], n: divs.length, level: total >= 20 && divs.length >= 8 ? 'high' : total >= 5 ? 'mid' : 'low' };
  });

  /* ---------- Rune editor (simulates socketing a rune into the empty sockets) ---------- */
  protected readonly augOpen = signal(false);
  protected readonly augAll = signal<Augment[]>([]);
  protected readonly augKind = signal<'rune' | 'soulcore' | 'idol'>('rune');
  protected readonly augQuery = signal('');
  protected readonly augPicked = signal('');
  protected readonly augKinds = ['rune', 'soulcore', 'idol'] as const;

  /** Runes valid for the item type, with the value already multiplied by the empty sockets. */
  protected readonly augRows = computed(() => {
    const p = this.plan();
    if (!p?.augCategory) return [];
    const n = Math.max(1, p.sockets.empty);
    const q = this.augQuery().trim().toLowerCase();
    const kind = this.augKind();
    const rows: { name: string; icon: string; tier: string; text: string; id: string; value: number }[] = [];
    for (const a of this.augAll()) {
      if (a.kind !== kind) continue;
      const e = a.effects.find((x) => x.cats.includes(p.augCategory!));
      if (!e) continue;
      let i = 0;
      const text = e.text.replace(/#/g, () => String((e.values[i++] ?? 0) * n));
      if (q && !a.name.toLowerCase().includes(q) && !text.toLowerCase().includes(q)) continue;
      rows.push({ name: a.name, icon: a.icon, tier: a.tier, text, id: e.id, value: (e.values[0] ?? 0) * n });
    }
    return rows.slice(0, 60);
  });

  protected async toggleAug(): Promise<void> {
    this.augOpen.set(!this.augOpen());
    if (this.augOpen() && !this.augAll().length) this.augAll.set(await this.data.augments());
  }

  /** Choosing the same rune removes the filter; choosing another swaps it. The filter counts the total of the empty sockets. */
  protected pickAug(r: { name: string; text: string; id: string; value: number }): void {
    const same = this.augPicked() === r.name;
    this.augPicked.set(same ? '' : r.name);
    this.plan.update((p) => {
      if (!p) return p;
      const stats = p.stats.filter((s) => s.key !== 'aug');
      if (!same) stats.unshift({ key: 'aug', kind: 'stat', tradeId: r.id, tag: 'rune', text: `${r.text} (${r.name})`, value: r.value, enabled: true, min: r.value, max: null, editor: r.name });
      return { ...p, stats };
    });
    this.dirty.set(true);
  }

  /** Editor text field: read-only until clicked (the window does not steal focus from the game). */
  protected editText(ev: Event): void {
    const el = ev.target as HTMLInputElement;
    if (!el.readOnly) return;
    el.readOnly = false;
    bridge.price.focus();
    el.focus();
  }

  protected doneText(ev: Event): void {
    const el = ev.target as HTMLInputElement;
    el.readOnly = true;
    el.blur();
    bridge.price.blur();
  }

  /** Numeric chips the item allows (item level, quality, sockets, required level...). */
  protected readonly numChips = computed<NumChip[]>(() => {
    const p = this.plan();
    if (!p || p.mode !== 'search') return [];
    const f = p.filters;
    const out: NumChip[] = [];
    if (f.ilvl.min !== null && !p.unique && !p.gem && !p.isWaystone) out.push({ key: 'ilvl', label: 'price.ilvl', max: false });
    if (p.isWaystone && f.tier.min) out.push({ key: 'tier', label: 'price.tier', max: true });
    if (p.gem) out.push({ key: 'gemLevel', label: 'price.gemLevel', max: true });
    if (p.gem && f.gemSockets.min) out.push({ key: 'gemSockets', label: 'price.gemSockets', max: false });
    if (f.quality.min) out.push({ key: 'quality', label: 'price.quality', max: false });
    if (!p.gem && f.sockets.min) out.push({ key: 'sockets', label: 'price.sockets', max: false });
    if (f.reqLevel.max && !p.gem && !p.unique && !p.isWaystone) out.push({ key: 'reqLevel', label: 'price.reqLevel', max: false, maxOnly: true });
    return out;
  });

  /** Rarity, mirrored and sanctified only apply to equipment (not to uniques, gems or waystones). */
  protected readonly showFlags = computed(() => {
    const p = this.plan();
    return !!p && p.mode === 'search' && !p.unique && !p.gem && !p.isWaystone;
  });

  /** Game icon (local file) by English name; '' while the map loads or if it does not exist. */
  protected icon(name: string): string {
    return this.icons.get(name);
  }

  /** Category icon in the header frame (app drawings; the game has no art of the copied item). */
  protected readonly catIcon = computed(() => {
    const c = this.plan()?.category ?? '';
    if (c === 'accessory.ring') return 'ring';
    if (c === 'accessory.amulet') return 'amulet';
    if (c.startsWith('gem.')) return c.includes('support') ? 'gem-support' : 'gem-skill';
    if (c === 'flask.charm') return 'charm';
    if (c.startsWith('flask.')) return 'potion';
    if (c.startsWith('map.')) return 'waystone';
    if (c === 'jewel') return 'gem-spirit';
    if (c.startsWith('weapon.')) return 'tool';
    return 'relic';
  });

  /** Game icon of the modifier type (corruption, fractured, desecrated, crafted, rune); '' = uses the symbol. */
  protected statIcon(s: StatFilter): string {
    const o = s.origin ?? s.tag;
    const name = o === 'corrupted' ? 'Vaal Orb' : o === 'fractured' ? 'Fracturing Orb' : o === 'desecrated' ? 'Preserved Rib' : o === 'crafted' ? 'Essence of Abrasion' : o === 'rune' ? 'Desert Rune' : '';
    return name ? this.icons.get(name) : '';
  }

  protected statGlyph(s: StatFilter): string {
    const o = s.origin ?? s.tag;
    return o === 'pseudo' ? 'Σ' : o === 'implicit' ? '◆' : o === 'enchant' ? '✦' : o === 'property' ? '▣' : o === 'sanctum' ? '✧' : '•';
  }

  /** Splits the modifier text to bold the numbers: "+85% to X" → [+85%][ to X]. */
  protected segs(text: string): { t: string; b: boolean }[] {
    return text
      .split(/([+-]?\d+(?:[.,]\d+)?%?)/)
      .filter((t) => t !== '')
      .map((t) => ({ t, b: /^[+-]?\d/.test(t) }));
  }

  protected setAny(s: StatFilter, any: boolean): void {
    s.anyOrigin = any;
    this.touch();
  }

  protected readonly rarityClass = computed(() => 'r-' + (this.plan()?.rarity || 'normal').toLowerCase());

  constructor() {
    document.body.classList.add('hud-mode');
    this.unsub = bridge.price.onShow((p) => void this.start(p.text, p.locked));
    // Warms up (site data, league, exchange) so the first check does not wait for the network.
    void this.svc.prepare();
  }

  ngAfterViewInit(): void {
    const panel = this.host.nativeElement as HTMLElement;
    this.ro = new ResizeObserver(() => {
      const el = panel.querySelector('.card') as HTMLElement | null;
      if (el) bridge.price.size(Math.ceil(el.getBoundingClientRect().height) + 8);
    });
    this.ro.observe(panel);
  }

  ngOnDestroy(): void {
    this.unsub?.();
    this.ro?.disconnect();
  }

  /** Drag the window by the top bar (pinned or not). A click without moving is still a click. */
  protected barDown(e: MouseEvent): void {
    const t = e.target as HTMLElement | null;
    if (e.button !== 0 || t?.closest('.pin, .x, .lg-menu')) return;
    const sx = e.screenX;
    const sy = e.screenY;
    let moved = false;
    const onMove = (m: MouseEvent) => {
      if (!moved && Math.hypot(m.screenX - sx, m.screenY - sy) > 4) moved = true;
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove, true);
      window.removeEventListener('mouseup', onUp, true);
      bridge.price.dragEnd();
      if (!moved) return;
      // Releasing after a drag must not count as a click on the league button.
      const eat = (c: Event) => {
        c.stopPropagation();
        c.preventDefault();
      };
      window.addEventListener('click', eat, { capture: true, once: true });
      setTimeout(() => window.removeEventListener('click', eat, true), 0);
    };
    window.addEventListener('mousemove', onMove, true);
    window.addEventListener('mouseup', onUp, true);
    bridge.price.dragStart();
  }

  /** Pinned: does not close by itself (for a screenshot). */
  protected readonly pinned = signal(false);
  protected togglePin(): void {
    this.pinned.update((v) => !v);
    bridge.price.pin(this.pinned());
  }

  /** Title on a single line: rares and magics show only the base (the random name does not help the price); uniques and the rest keep the name. */
  /** Anoint data (oils of each "Allocates X"); arrives when the item has an enchantment. */
  protected readonly anoints = signal<AnointData | null>(null);

  /** The 3 anoint oils in the right order, with icon and the summed cost in Divine (if poe.ninja has answered). */
  protected oilsOf(s: StatFilter): { oils: { name: string; icon: string }[]; div: number | null } | null {
    const a = this.anoints();
    if (!a || s.tag !== 'enchant') return null;
    const ids = a.map[s.text.toLowerCase().trim()];
    if (!ids?.length) return null;
    const pt = this.cfg.config().ui?.gameNames === 'pt';
    const prices = this.svc.oilValues();
    let sum: number | null = 0;
    const oils = ids.map((i) => {
      const o = a.oils[i];
      const v = prices[o?.id ?? ''];
      sum = sum !== null && v !== undefined ? sum + v : null;
      return { name: o ? (pt ? o.pt : o.en) : '', icon: o?.icon ?? '' };
    });
    return { oils, div: sum };
  }

  /** Small item icon in the title: comes from the first listing already loaded (no extra request). Only when the search is for the same base. */
  protected readonly headIcon = computed(() => {
    const p = this.plan();
    if (!p || p.mode !== 'search') return '';
    if (!(p.unique || p.filters.byBase || !p.canToggleBase)) return '';
    return this.svc.listings().find((r) => r.tip?.icon)?.tip?.icon ?? '';
  });

  protected headTitle(): string {
    const p = this.plan();
    if (!p) return '';
    return p.mode === 'search' && !p.unique && (p.rarity === 'Rare' || p.rarity === 'Magic') && p.subtitle ? p.subtitle : p.title;
  }

  @HostListener('document:keydown.escape')
  protected close(): void {
    bridge.price.close();
  }

  protected cfgSeller(): boolean {
    return this.cfg.config().price.showSeller;
  }

  /** Number of the check on screen: when a newer one starts, the older ones give up after each wait. */
  private checkNo = 0;

  private async start(text: string, locked: boolean): Promise<void> {
    const check = ++this.checkNo;
    this.preparing.set(false);
    this.locked.set(locked);
    this.pinned.set(false);
    this.problem.set(null);
    this.showHidden.set(false);
    this.collapsed.set(false);
    this.dirty.set(false);
    this.plan.set(null);
    this.tipId.set('');
    this.augOpen.set(false);
    this.augPicked.set('');
    this.augQuery.set('');
    this.catOpen.set(false);
    this.catSel.set(null);
    bridge.price.tip(null, 0);
    this.svc.reset();
    // Portuguese client: translates the item text into the English format before reading.
    if (this.itemLang.isPt(text)) {
      this.preparing.set(true); // the first time downloads the Portuguese lists (a few seconds)
      const lerr = await this.itemLang.load();
      if (check !== this.checkNo) return;
      this.preparing.set(false);
      if (lerr) {
        this.problem.set(lerr);
        return;
      }
    }
    const parsed = parseItem(this.itemLang.translate(text));
    this.item.set(parsed);
    if (!parsed) {
      this.problem.set(this.i18n.t('price.notItem'));
      return;
    }
    this.listing.set(this.cfg.config().price.listing);
    this.svc.syncLeague();
    this.preparing.set(true);
    const err = await this.svc.prepare();
    if (check !== this.checkNo) return;
    this.preparing.set(false);
    if (err) {
      this.problem.set(err);
      return;
    }
    const plan = this.withDefaults(buildPlan(parsed, this.data, this.rangePct()));
    this.plan.set(plan);
    void this.loadExtraction(parsed);
    if (plan.stats.some((s) => s.tag === 'enchant')) {
      void this.data.anoints().then((a) => this.anoints.set(a));
      void this.svc.loadOils();
    }
    if (plan.mode === 'unsupported') {
      this.problem.set(plan.reason ? this.i18n.t(plan.reason, { cls: plan.reasonArg ?? '?' }) : this.i18n.t('price.unsupported'));
      return;
    }
    await this.search();
  }

  /** "Check all filters" setting: turns on all visible modifiers (like EE2). */
  private withDefaults(plan: PricePlan): PricePlan {
    if (!this.cfg.config().price.defaultAll || plan.mode !== 'search' || plan.statsIgnored) return plan;
    return { ...plan, stats: plan.stats.map((s) => (s.kind === 'stat' && !s.hidden && s.tradeId ? { ...s, enabled: true } : s)) };
  }

  /** Runs the search with the current filters. */
  protected async search(): Promise<void> {
    const plan = this.plan();
    if (!plan) return;
    // A search is still running: what changed now is not in it, so the "search again" state stays on.
    if (this.svc.busy()) {
      this.dirty.set(true);
      return;
    }
    this.dirty.set(false);
    this.tipId.set('');
    bridge.price.tip(null, 0);
    await this.svc.run(plan, this.listing());
  }

  private touch(): void {
    this.plan.update((p) => (p ? { ...p, filters: { ...p.filters }, stats: [...p.stats] } : p));
    this.dirty.set(true);
  }

  protected toggleStat(s: StatFilter): void {
    s.enabled = !s.enabled;
    this.touch();
  }

  protected setMin(s: StatFilter, v: string): void {
    s.min = v === '' ? null : Number(v);
    this.touch();
  }

  protected setMax(s: StatFilter, v: string): void {
    s.max = v === '' ? null : Number(v);
    this.touch();
  }

  protected resetRange(s: StatFilter): void {
    if (s.value === null) return;
    const r = withRange(s.value, this.rangePct());
    s.min = r.min;
    s.max = r.max;
    this.touch();
  }

  protected setFilter<K extends keyof ItemFilterState>(key: K, patch: Partial<ItemFilterState[K]> | ItemFilterState[K]): void {
    this.plan.update((p) => {
      if (!p) return p;
      const cur = p.filters[key];
      const next = typeof patch === 'object' && patch !== null && typeof cur === 'object' ? { ...cur, ...patch } : patch;
      return { ...p, filters: { ...p.filters, [key]: next as ItemFilterState[K] } };
    });
    this.dirty.set(true);
  }

  /** Exchange: chosen payment currency ('' = the one of the cheapest listing). */
  protected readonly bulkSel = signal('');
  protected readonly bulkChips = computed(() => {
    const rows = this.svc.bulk();
    const chips: { id: string; text: string; image: string; count: number }[] = [];
    for (const r of rows) {
      const c = chips.find((x) => x.id === r.have);
      if (c) c.count++;
      else chips.push({ id: r.have, text: r.haveText, image: r.image, count: 1 });
    }
    return chips;
  });
  protected readonly bulkHave = computed(() => {
    const chips = this.bulkChips();
    const sel = this.bulkSel();
    return chips.some((c) => c.id === sel) ? sel : (chips[0]?.id ?? '');
  });
  protected readonly bulkRows = computed(() => this.svc.bulk().filter((r) => r.have === this.bulkHave()).slice(0, 12));

  protected readonly leagueMenu = signal(false);

  /** Opens/closes the league selector (the window does not steal focus: own list, no <select>). */
  protected toggleLeagueMenu(): void {
    const open = !this.leagueMenu();
    this.leagueMenu.set(open);
    if (open) void this.svc.loadLeagues();
  }

  protected chooseLeague(id: string): void {
    this.leagueMenu.set(false);
    if (id === this.svc.league()) return;
    this.svc.pickLeague(id);
    // Prices that belong to the previous league are dropped and asked again.
    this.catPrices.set(new Map());
    this.augPrices.set(new Map());
    if (this.catOpen() || this.catSel()) void this.loadCatPrices();
    const it = this.item();
    if (it) void this.loadExtraction(it);
    if (this.plan()?.stats.some((s) => s.tag === 'enchant')) void this.svc.loadOils();
    // Redoes the check in the chosen league.
    if (this.plan()) void this.search();
  }

  /** Fractured/crafted/desecrated: searches only that type or the normal modifier too ("count" group on the site). */
  protected toggleAnyOrigin(s: StatFilter): void {
    s.anyOrigin = !s.anyOrigin;
    this.touch();
  }

  /** "Corrupted" chip: cycles any → yes → no. */
  protected cycleCorrupted(): void {
    const order: ItemFilterState['corrupted'][] = ['any', 'yes', 'no'];
    const cur = this.plan()?.filters.corrupted ?? 'any';
    this.setFilter('corrupted', order[(order.indexOf(cur) + 1) % 3]);
  }

  /** Updates a numeric filter; touching the value turns the filter on. */
  protected setNum(key: NumKey, patch: Partial<NumFilter>): void {
    this.setFilter(key, { ...patch, enabled: true } as Partial<ItemFilterState[NumKey]>);
  }

  protected toggleNum(key: NumKey): void {
    const cur = this.plan()?.filters[key];
    if (cur) this.setFilter(key, { enabled: !cur.enabled } as Partial<ItemFilterState[NumKey]>);
  }

  /** Rarity: off → exact item one → any non-unique → off. */
  protected cycleRarity(): void {
    const f = this.plan()?.filters.rarity;
    if (!f) return;
    const r = this.item()?.rarity;
    const exact = r === 'Normal' ? 'normal' : r === 'Magic' ? 'magic' : 'rare';
    if (!f.enabled) this.setFilter('rarity', { enabled: true, value: exact });
    else if (f.value === exact) this.setFilter('rarity', { enabled: true, value: 'nonunique' });
    else this.setFilter('rarity', { enabled: false, value: exact });
  }

  /** Switches between the "pseudo" preset (default) and "Item base" and redoes the search. */
  protected async togglePreset(): Promise<void> {
    const p = this.plan();
    const it = this.item();
    if (!p || !it || this.svc.busy()) return;
    this.plan.set(this.withDefaults(buildPlan(this.withCatalyst(it), this.data, this.rangePct(), p.preset === 'base' ? 'pseudo' : 'base')));
    this.augPicked.set('');
    await this.search();
  }

  /** Mirrored/sanctified: cycles any → yes → no (like corrupted). */
  protected cycleFlag(key: 'mirrored' | 'sanctified' | 'foil'): void {
    const order: ('any' | 'yes' | 'no')[] = key === 'foil' ? ['any', 'yes'] : ['any', 'yes', 'no'];
    const cur = this.plan()?.filters[key] ?? 'any';
    this.setFilter(key, order[(order.indexOf(cur) + 1) % order.length]);
  }

  protected setListed(v: ListedOption): void {
    this.setFilter('listed', v);
    this.dd.set('');
  }

  protected setCurrency(v: string): void {
    this.setFilter('currency', v);
    this.dd.set('');
  }

  protected toggleDd(which: 'listing' | 'listed' | 'currency'): void {
    this.dd.set(this.dd() === which ? '' : which);
  }

  /** Preview of the listing item under the mouse (own window on the side, which does not receive the mouse). */
  protected readonly tipId = signal('');

  protected hover(row: ListingRow | null, ev?: Event): void {
    if (!row?.tip) {
      this.tipId.set('');
      bridge.price.tip(null, 0);
      return;
    }
    const rowEl = (ev?.currentTarget as HTMLElement | undefined)?.closest('.tr');
    this.tipId.set(row.id);
    bridge.price.tip(row.tip, rowEl?.getBoundingClientRect().top ?? 0);
  }

  protected setListing(l: Listing): void {
    this.listing.set(l);
    this.dirty.set(true);
    this.dd.set('');
  }

  protected openTrade(): void {
    const url = this.svc.tradeUrl();
    if (url) void bridge.files.openExternal(url);
  }

  protected openNinja(url: string): void {
    void bridge.files.openExternal(url);
  }

  protected statusTitle(s: 'online' | 'afk' | 'offline'): string {
    return this.i18n.t('price.status.' + s);
  }

  /** Points of the 7 day sparkline (poe.ninja), in a 60x18 box. */
  protected spark(data: number[] | undefined): string {
    if (!data || data.length < 2) return '';
    const min = Math.min(...data);
    const max = Math.max(...data);
    const span = max - min || 1;
    return data.map((v, i) => `${((i / (data.length - 1)) * 60).toFixed(1)},${(16 - ((v - min) / span) * 14).toFixed(1)}`).join(' ');
  }

  protected rate(n: number): string {
    return this.svc.num(n);
  }
}
