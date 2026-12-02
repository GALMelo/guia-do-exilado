import { ChangeDetectionStrategy, Component, ElementRef, HostListener, OnInit, computed, effect, inject, signal, viewChild } from '@angular/core';
import { bridge } from '../../core/bridge';
import { DataService } from '../../core/data.service';
import { CraftDataService } from './craft-data.service';
import {
  CURRENCIES,
  FLUXES,
  OMENS,
  alloyMaterials,
  apply,
  boneMaterials,
  defaultSockets,
  essenceMaterials,
  essenceType,
  firstUnrevealed,
  isBound,
  genericText,
  maxSockets,
  modText,
  poolGroups,
  reveal,
  revealOptions,
  sideMax,
  sideOf,
  socketMaterials,
  tierMap,
  tierOf,
  whyNot,
} from './craft-engine';
import type { CraftClassData, CraftItem, CraftMod, CraftRow, CraftSocket, Material, Omen, Rarity } from './craft-types';
import { I18n, TPipe } from '../../core/i18n/i18n';
import { ClickOutsideDirective } from '../../shared/click-outside.directive';
import { IconComponent } from '../../shared/icon.component';
import { SelectComponent, SelectOption } from '../../shared/select.component';

type MatTab = 'currencies' | 'essences' | 'desecrate' | 'alloys' | 'fluxes' | 'sockets' | 'omens';
type OriginTab = 'base' | 'desecrated' | 'essence' | 'alloy' | 'other';
type Side = 'all' | 1 | 2;

interface Step {
  item: CraftItem;
  used: Record<string, number>;
  label: string;
}

interface Group {
  key: string;
  list: Material[];
}

/** Modifier row ready to show on the item card. */
interface ModView {
  uid: number;
  text: string;
  tier: number;
  name: string;
  fractured: boolean;
  unrevealed: boolean;
  /** Modifier origin: base, essence or desecration (with the lord). */
  origin: 'explicit' | 'essence' | 'desecrated';
  lord: string;
}

const DEFAULT_SLUG = 'Bows';
const MAX_HISTORY = 200;
const TIER_ORDER: Record<Material['tier'], number> = { lesser: 0, normal: 1, greater: 2, perfect: 3, corrupted: 4, alloy: 5 };

/**
 * Craft workbench: pick a material (currency, essence, bone, alloy, flux, rune or omen), the icon starts following the mouse
 * and a click on the item applies the material, as in game. Shows the modifier pool with the chance of each one, the origin of each
 * modifier, the history and the spending (poe.ninja prices). Modifier data: PoE2DB (public/data/craft). All local.
 */
@Component({
  selector: 'app-craft',
  imports: [TPipe, IconComponent, SelectComponent, ClickOutsideDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './craft.component.html',
  styleUrl: './craft.component.scss',
})
export class CraftComponent implements OnInit {
  protected readonly cd = inject(CraftDataService);
  protected readonly i18n = inject(I18n);
  private readonly game = inject(DataService);

  protected readonly cursorEl = viewChild<ElementRef<HTMLElement>>('cursor');
  protected readonly tipEl = viewChild<ElementRef<HTMLElement>>('tip');

  protected readonly slug = signal(DEFAULT_SLUG);
  protected readonly data = signal<CraftClassData | null>(null);
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly baseName = signal('');
  protected readonly ilvl = signal(82);
  protected readonly item = signal<CraftItem | null>(null);

  protected readonly matQuery = signal('');
  /** Collapsed material sections (remembered between app launches). */
  protected readonly collapsed = signal<Set<string>>(CraftComponent.loadCollapsed());

  private static loadCollapsed(): Set<string> {
    try {
      return new Set(JSON.parse(localStorage.getItem('gde.craft.collapsed') ?? '[]') as string[]);
    } catch {
      return new Set();
    }
  }

  /** Collapses or expands a section. With an active search, everything stays open to show the results. */
  protected toggleSection(id: string): void {
    this.collapsed.update((s) => {
      const n = new Set(s);
      if (!n.delete(id)) n.add(id);
      return n;
    });
    try {
      localStorage.setItem('gde.craft.collapsed', JSON.stringify([...this.collapsed()]));
    } catch {
      /* no storage: only holds for this session */
    }
  }

  protected isCollapsed(id: string): boolean {
    return !this.matQuery().trim() && this.collapsed().has(id);
  }
  protected readonly sel = signal<Material | null>(null);
  /** Active omens (several at once, as long as they serve the same currency). */
  protected readonly omens = signal<Omen[]>([]);
  /** Keep the omens selected after using. */
  protected readonly keepOmens = signal(false);
  /** How many times the click on the item repeats the material (spam). */
  protected readonly repeat = signal(1);
  protected readonly overMats = signal(false);
  protected readonly hover = signal<Material | null>(null);
  /** Omen under the mouse (the floating tooltip shows the effect). */
  protected readonly hoverOmen = signal<Omen | null>(null);

  protected readonly history = signal<Step[]>([]);
  protected readonly used = signal<Record<string, number>>({});
  protected readonly usedOpen = signal(false);

  protected readonly toast = signal<{ text: string; kind: 'ok' | 'err' } | null>(null);
  protected readonly shake = signal(false);
  protected readonly flash = signal<Set<number>>(new Set());

  protected readonly side = signal<Side>('all');
  protected readonly query = signal('');
  protected readonly open = signal<Set<string>>(new Set());
  protected readonly origin = signal<OriginTab>('base');
  /** Desecrated reveal in progress: the rolled options. */
  protected readonly revealing = signal<{ opts: CraftRow[]; rerolled: boolean } | null>(null);

  private mx = -100;
  private my = -100;
  private toastTimer: ReturnType<typeof setTimeout> | null = null;

  /** Game language (modifier names and texts). */
  /** Game term in the game language (tabs, origins, badges). */
  protected gt(key: string): string {
    return this.game.term(key);
  }

  protected readonly lang = computed<'en' | 'pt'>(() => (this.game.namesMode() === 'pt' ? 'pt' : 'en'));

  protected readonly classOptions = computed<SelectOption[]>(() => (this.cd.index()?.classes ?? []).map((c) => ({ value: c.slug, label: this.i18n.t('craft.class.' + c.slug) })));
  protected readonly baseOptions = computed<SelectOption[]>(() => {
    const d = this.data();
    if (!d) return [];
    return [...d.bases].sort((a, b) => b.lvl - a.lvl).map((b) => ({ value: b.name, label: (this.lang() === 'pt' ? b.pt : b.name) + (b.lvl ? ` (${b.lvl})` : '') }));
  });

  private readonly tm = computed(() => (this.data() ? tierMap(this.data()!) : new Map<string, number>()));
  protected readonly socketMax = computed(() => (this.data() ? maxSockets(this.data()!) : 0));

  /* ---------------------------------------------------------------- materials by tab */

  private static group(list: Material[], keyOf: (m: Material) => string): Group[] {
    const out: Group[] = [];
    for (const m of list) {
      const key = keyOf(m);
      let g = out.find((x) => x.key === key);
      if (!g) out.push((g = { key, list: [] }));
      g.list.push(m);
    }
    for (const g of out) g.list.sort((a, b) => TIER_ORDER[a.tier] - TIER_ORDER[b.tier]);
    return out;
  }

  private readonly essenceMats = computed(() => (this.data() ? essenceMaterials(this.data()!) : []));
  private readonly alloyMats = computed(() => (this.data() ? alloyMaterials(this.data()!) : []));
  protected readonly bones = computed(() => (this.data() ? boneMaterials(this.data()!) : []));
  private readonly socketMats = computed(() => (this.data() ? socketMaterials(this.data()!) : []));

  /** All the materials of the class (to dim what cannot be used and for the spending). */
  private readonly allMats = computed(() => [...CURRENCIES, ...this.essenceMats(), ...this.alloyMats(), ...this.bones(), ...FLUXES, ...this.socketMats()]);

  /** One icon per group; the tiers (Lesser, Normal, Greater, Perfect...) are on the buttons of the detail panel. */
  private groupsOf(tab: MatTab): Group[] {
    switch (tab) {
      case 'currencies':
        return CraftComponent.group(CURRENCIES, (m) => m.action);
      case 'essences':
        return CraftComponent.group(this.essenceMats(), (m) => essenceType(m.name));
      case 'desecrate':
        return this.bones().length ? [{ key: 'bones', list: this.bones() }] : [];
      case 'alloys':
        return CraftComponent.group(this.alloyMats(), (m) => m.name);
      case 'fluxes':
        return FLUXES.map((m) => ({ key: m.id, list: [m] }));
      case 'sockets':
        return CraftComponent.group(this.socketMats(), (m) => essenceType(m.name));
      default:
        return [];
    }
  }

  /** Material tabs that exist for the class (without sockets, without alloys, etc.). */
  protected readonly tabs = computed(() => {
    const d = this.data();
    const t: { id: MatTab; label: string; icon: string[] }[] = [{ id: 'currencies', label: 'craft.currencies', icon: ['Chaos Orb'] }];
    const first = (names: (string | undefined)[]) => names.filter(Boolean) as string[];
    t.push({ id: 'essences', label: 'craft.essences', icon: first([...this.essenceMats().map((m) => m.name), 'Essence of Abrasion']) });
    t.push({ id: 'desecrate', label: 'craft.desecrate', icon: first([this.bones()[1]?.name, 'Preserved Rib']) });
    if (this.alloyMats().length) t.push({ id: 'alloys', label: 'craft.alloys', icon: first([this.alloyMats()[0].name]) });
    t.push({ id: 'fluxes', label: 'craft.fluxes', icon: ['Blazing Flux'] });
    if (d && maxSockets(d) > 0 && this.socketMats().length) t.push({ id: 'sockets', label: 'craft.augments', icon: first([...this.socketMats().map((m) => m.name), 'Desert Rune']) });
    t.push({ id: 'omens', label: 'craft.omens', icon: ['Omen of Whittling'] });
    return t;
  });

  /** All material sections at once (no tabs), filtered by the search. */
  protected readonly sections = computed(() => {
    const q = this.matQuery().trim().toLowerCase();
    const hit = (n: string): boolean => !q || n.toLowerCase().includes(q) || this.shown(n).toLowerCase().includes(q);
    const out: { id: MatTab; label: string; icon: string[]; groups: Group[]; omens: Omen[] }[] = [];
    for (const t of this.tabs()) {
      if (t.id === 'omens') {
        const omens = this.omenList().filter((o) => hit(o.name));
        if (omens.length) out.push({ ...t, groups: [], omens });
        continue;
      }
      const groups = this.groupsOf(t.id).filter((g) => g.list.some((m) => hit(m.name)));
      if (groups.length) out.push({ ...t, groups, omens: [] });
    }
    return out;
  });

  /** What each material cannot do right now (to dim the icon). */
  protected readonly blocked = computed(() => {
    const it = this.item();
    const d = this.data();
    const out = new Map<string, string>();
    if (!it || !d) return out;
    for (const m of this.allMats()) {
      const w = whyNot(it, d, m, []);
      if (w) out.set(m.id, this.i18n.t(w.key, w.params));
    }
    return out;
  });

  /** When the chosen material is an adding currency, the pool shows its chances. */
  protected readonly pool = computed(() => {
    const it = this.item();
    const d = this.data();
    if (!it || !d) return { groups: [], totalWeight: 0 };
    const m = this.sel();
    const os = this.omens();
    const adds = !m || ['transmute', 'augment', 'regal', 'alchemy', 'chaos', 'exalt'].includes(m.action);
    let rarity: Rarity = it.rarity;
    if (rarity === 'normal') rarity = m?.action === 'alchemy' ? 'rare' : 'magic';
    else if (rarity === 'magic' && m?.action === 'regal') rarity = 'rare';
    const side = adds && m && os.length && os.every((o) => o.actions.includes(m.action)) ? sideOf(os) : undefined;
    return poolGroups(it, d, { minLvl: adds ? (m?.minLvl ?? 0) : 0, side, rarity });
  });

  protected readonly poolShown = computed(() => {
    const q = this.query().trim().toLowerCase();
    const s = this.side();
    return this.pool().groups.filter((g) => (s === 'all' || g.gen === s) && (!q || genericText(g.rows[0].row, this.lang()).toLowerCase().includes(q) || genericText(g.rows[0].row, 'en').toLowerCase().includes(q)));
  });

  /** Item card. */
  protected readonly view = computed(() => {
    const it = this.item();
    if (!it) return null;
    const tm = this.tm();
    const lang = this.lang();
    const toView = (m: CraftMod): ModView => ({
      uid: m.uid,
      text: modText(m, lang),
      tier: tierOf(tm, m.row),
      name: m.row.name ? m.row.name[lang] : '',
      fractured: m.fractured,
      unrevealed: !!m.unrevealed,
      origin: m.src,
      lord: m.row.lord ?? '',
    });
    const pre = it.mods.filter((m) => m.row.gen === 1).map(toView);
    const suf = it.mods.filter((m) => m.row.gen === 2).map(toView);
    const maxPre = sideMax(it, 1);
    const maxSuf = sideMax(it, 2);
    const base = lang === 'pt' ? it.base.pt : it.base.name;
    const name = it.rarity === 'magic' ? [pre[0]?.name, base, suf[0]?.name].filter(Boolean).join(' ') : base;
    return {
      name,
      base,
      img: it.base.img,
      rarity: it.rarity,
      props: (lang === 'pt' ? it.base.ptProps : it.base.props).filter((p) => !/Movement Speed/i.test(p)),
      req: it.base.req,
      implicit: (lang === 'pt' ? it.base.ptImplicit : it.base.implicit).filter((l) => !/hidden/i.test(l)),
      pre,
      suf,
      freePre: Math.max(0, maxPre - pre.length),
      freeSuf: Math.max(0, maxSuf - suf.length),
      maxPre,
      maxSuf,
      slotsPre: Math.max(3, maxPre),
      slotsSuf: Math.max(3, maxSuf),
      ilvl: it.ilvl,
      corrupted: !!it.corrupted,
      sockets: Array.from({ length: it.sockets }, (_, i) => ({ i, rune: it.socketed[i] ?? null })),
    };
  });

  /** Spending: price in Exalted and Divine, and the list of what was used. */
  protected readonly usedList = computed(() => {
    const u = this.used();
    const mats = new Map<string, string>();
    for (const m of this.allMats()) mats.set(m.id, m.name);
    for (const o of OMENS) mats.set(o.id, o.name);
    this.cd.info();
    return Object.entries(u)
      .map(([id, n]) => {
        const name = mats.get(id) ?? id;
        const ex = this.cd.info1(name)?.ex ?? null;
        return { id, n, name, shown: this.game.gameName(name, 'items'), icon: this.cd.iconAny([name, essenceType(name)]), ex, total: ex === null ? null : ex * n };
      })
      .sort((a, b) => b.n - a.n);
  });
  protected readonly usedCount = computed(() => this.usedList().reduce((s, x) => s + x.n, 0));
  protected readonly totalEx = computed(() => this.usedList().reduce((s, x) => s + (x.total ?? 0), 0));
  protected readonly totalDiv = computed(() => {
    const r = this.cd.exPerDivine();
    return r ? this.totalEx() / r : 0;
  });

  protected readonly omenList = computed(() => OMENS);

  /* ---------------------------------------------------------------- modifier origin */

  /** "Desecrated" tab: families that only come from desecration, with the lords. */
  protected readonly desecratedList = computed(() => {
    const d = this.data();
    if (!d) return [];
    const q = this.query().trim().toLowerCase();
    const m = new Map<string, { key: string; gen: number; text: string; lords: string[] }>();
    for (const r of d.desecrated) {
      const k = r.fam + '|' + r.gen;
      const g = m.get(k) ?? { key: k, gen: r.gen, text: genericText(r, this.lang()), lords: [] };
      if (r.lord && !g.lords.includes(r.lord)) g.lords.push(r.lord);
      m.set(k, g);
    }
    return [...m.values()].filter((g) => (this.side() === 'all' || g.gen === this.side()) && (!q || g.text.toLowerCase().includes(q))).sort((a, b) => a.gen - b.gen || a.text.localeCompare(b.text));
  });

  /** Source list of one material type (essences or alloys): what each one guarantees on this class. */
  private originOf(mats: Material[]) {
    const q = this.query().trim().toLowerCase();
    return CraftComponent.group(mats, (m) => essenceType(m.name))
      .map((g) => ({
        type: g.key,
        name: this.shown(g.list[0].name),
        icons: g.list.map((m) => m.name),
        rows: g.list.map((m) => ({ id: m.id, row: m.row!, label: this.tierLabel(m) })),
      }))
      .filter((g) => (this.side() === 'all' || g.rows.some((r) => r.row.gen === this.side())) && (!q || g.name.toLowerCase().includes(q) || g.rows.some((r) => this.rowText(r.row).toLowerCase().includes(q))));
  }
  protected readonly essenceList = computed(() => this.originOf(this.essenceMats()));
  protected readonly alloyList = computed(() => this.originOf(this.alloyMats()));

  /** "Other" tab: league influences, Genesis Tree, Otherworldly, Vaal and Sacrifice implicits. */
  protected readonly otherList = computed(() => {
    const d = this.data();
    if (!d) return [];
    const q = this.query().trim().toLowerCase();
    return (d.sources ?? []).map((s) => {
      const fams = new Map<string, { key: string; gen: number; text: string }>();
      for (const r of s.rows) {
        const k = r.fam + '|' + r.gen;
        if (!fams.has(k)) fams.set(k, { key: k, gen: r.gen, text: genericText(r, this.lang()) });
      }
      const rows = [...fams.values()].filter((g) => !q || g.text.toLowerCase().includes(q)).sort((a, b) => a.gen - b.gen || a.text.localeCompare(b.text));
      return { id: s.id, title: s.title[this.lang()] || s.title.en, rows };
    }).filter((s) => s.rows.length);
  });

  private restored = false;

  constructor() {
    // Keeps the workbench in the service on every change (survives switching tabs).
    effect(() => {
      const item = this.item();
      const session = {
        slug: this.slug(),
        baseName: this.baseName(),
        ilvl: this.ilvl(),
        item,
        history: this.history(),
        used: this.used(),
        omens: this.omens(),
        keepOmens: this.keepOmens(),
        repeat: this.repeat(),
      };
      if (this.restored && item) this.cd.session = session;
    });
    // The icon that follows the mouse shows up the moment a material is chosen.
    effect(() => {
      this.sel();
      queueMicrotask(() => this.moveCursor());
    });
  }

  async ngOnInit(): Promise<void> {
    this.cd.loadPrices();
    await this.cd.loadIndex();
    const s = this.cd.session;
    if (s?.item) {
      // Restores the workbench as it was before leaving the tab.
      this.loading.set(true);
      try {
        const d = await this.cd.loadClass(s.slug);
        this.slug.set(s.slug);
        this.data.set(d);
        this.baseName.set(s.baseName);
        this.ilvl.set(s.ilvl);
        this.item.set(s.item);
        this.history.set(s.history);
        this.used.set(s.used);
        this.omens.set(s.omens);
        this.keepOmens.set(s.keepOmens);
        this.repeat.set(s.repeat);
      } catch {
        this.failed.set(true);
      } finally {
        this.loading.set(false);
        this.restored = true;
      }
      return;
    }
    this.restored = true;
    await this.pickClass(DEFAULT_SLUG);
  }

  /* ---------------------------------------------------------------- item choice */

  protected async pickClass(slug: string): Promise<void> {
    this.loading.set(true);
    this.failed.set(false);
    try {
      const d = await this.cd.loadClass(slug);
      this.slug.set(slug);
      this.data.set(d);
      const best = [...d.bases].sort((a, b) => b.lvl - a.lvl)[0];
      this.baseName.set(best?.name ?? '');
      this.resetItem();
    } catch {
      this.failed.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  protected pickBase(name: string): void {
    this.baseName.set(name);
    this.resetItem();
  }

  protected setIlvl(v: string): void {
    const n = Math.max(1, Math.min(100, Math.round(Number(v)) || 82));
    this.ilvl.set(n);
    const it = this.item();
    if (it) this.item.set({ ...it, ilvl: n });
  }

  protected setSockets(v: string): void {
    const it = this.item();
    if (!it) return;
    const bound = it.socketed.filter(isBound).length;
    const n = Math.max(bound, Math.min(this.socketMax(), Math.round(Number(v)) || 0));
    this.item.set({ ...it, sockets: n, socketed: [...it.socketed.filter(isBound), ...it.socketed.filter((s) => !isBound(s))].slice(0, n) });
  }

  protected resetItem(): void {
    const d = this.data();
    if (!d) return;
    const base = d.bases.find((b) => b.name === this.baseName()) ?? d.bases[0];
    this.item.set(base ? { slug: d.slug, base, ilvl: this.ilvl(), rarity: 'normal', mods: [], sockets: defaultSockets(d), socketed: [] } : null);
    this.history.set([]);
    this.used.set({});
    this.sel.set(null);
    this.omens.set([]);
    this.toast.set(null);
    this.open.set(new Set());
    this.revealing.set(null);
  }

  /* ---------------------------------------------------------------- materials */

  protected icon(name: string): string {
    this.cd.info();
    return this.cd.iconOf(name);
  }

  /** Group icon: the first one that exists among the material tiers. */
  protected groupIcon(g: Group): string {
    this.cd.info();
    const order = [...g.list].sort((a, b) => (a.tier === 'normal' ? -1 : 0) - (b.tier === 'normal' ? -1 : 0));
    return this.cd.iconAny(order.map((m) => m.name));
  }

  /** Icon of a specific material (falls back to the type without Lesser/Greater/Perfect if the tier has no image). */
  protected matIcon(m: Material): string {
    this.cd.info();
    return this.cd.iconAny([m.name, essenceType(m.name)]);
  }

  protected iconAny(names: string[]): string {
    this.cd.info();
    return this.cd.iconAny(names);
  }

  protected shown(name: string): string {
    return this.game.gameName(name, 'items');
  }

  protected tierLabel(m: Material): string {
    if (m.action === 'desecrate') return this.shown(m.name).split(' ')[0];
    return this.i18n.t('craft.tierName.' + m.tier);
  }

  /** Click on a material icon: picks (or drops) the material; the icon starts following the mouse. */
  protected choose(m: Material, ev?: MouseEvent): void {
    if (ev) {
      this.mx = ev.clientX;
      this.my = ev.clientY;
    }
    this.sel.set(this.sel()?.id === m.id ? null : m);
  }

  protected chooseGroup(g: Group, ev: MouseEvent): void {
    const keep = this.sel() && g.list.some((m) => m.id === this.sel()!.id);
    this.choose(keep ? this.sel()! : (g.list.find((m) => m.tier === 'normal') ?? g.list[0]), ev);
  }

  /** Turns an omen on/off. The ones that do not serve the same currency and the opposite side (Sinistral x Dextral) are removed. */
  protected chooseOmen(o: Omen): void {
    const cur = this.omens();
    if (cur.some((x) => x.id === o.id)) {
      this.omens.set(cur.filter((x) => x.id !== o.id));
      return;
    }
    const side = o.effect === 'sinistral' || o.effect === 'dextral';
    this.omens.set([...cur.filter((x) => x.actions.some((a) => o.actions.includes(a)) && !(side && (x.effect === 'sinistral' || x.effect === 'dextral'))), o]);
  }

  protected omenNames(): string {
    return this.omens().map((o) => this.shown(o.name)).join(' + ');
  }

  protected hasEchoes(): boolean {
    return this.omens().some((o) => o.effect === 'echoes');
  }

  protected omenOn(o: Omen): boolean {
    return this.omens().some((x) => x.id === o.id);
  }

  protected clearOmens(): void {
    this.omens.set([]);
  }

  protected tierShort(m: Material): string {
    return this.tierLabel(m).charAt(0).toUpperCase();
  }

  protected setRepeat(v: string): void {
    this.repeat.set(Math.max(1, Math.min(500, Math.round(Number(v)) || 1)));
  }

  protected stepLabel(label: string): string {
    const m = /^(.*?)( ×\d+)?$/.exec(label);
    const base = m?.[1] ?? label;
    const named = base === 'unsocket' || base === 'reveal' ? this.i18n.t('craft.step.' + base) : this.shown(base);
    return named + (m?.[2] ?? '');
  }

  /** Returns the item to the state before step `i` (0 = the oldest). */
  protected undoTo(i: number): void {
    const h = this.history();
    const st = h[i];
    if (!st) return;
    this.history.set(h.slice(0, i));
    this.item.set(st.item);
    this.used.set(st.used);
    this.flashUids(new Set());
    this.toast.set(null);
    this.revealing.set(null);
  }

  protected readonly historyRev = computed(() =>
    this.history()
      .map((s, i) => ({ i, label: s.label }))
      .reverse(),
  );

  protected groupSelected(g: Group): boolean {
    const s = this.sel();
    return !!s && g.list.some((m) => m.id === s.id);
  }

  protected groupBlocked(g: Group): boolean {
    return g.list.every((m) => this.blocked().has(m.id));
  }

  protected desc(m: Material): string {
    const lang = this.lang();
    switch (m.action) {
      case 'essence': {
        const key = m.tier === 'alloy' ? 'craft.desc.alloy' : m.tier === 'perfect' || m.tier === 'corrupted' ? 'craft.desc.essencePerfect' : 'craft.desc.essence';
        return this.i18n.t(key) + (m.row ? ' ' + this.rowText(m.row) : '');
      }
      case 'desecrate':
        return this.i18n.t(m.altered ? 'craft.desc.altered' : 'craft.desc.desecrate') + (m.maxIlvl ? ' ' + this.i18n.t('craft.maxIlvl', { n: m.maxIlvl }) : '');
      case 'flux':
        return this.i18n.t('craft.desc.' + m.id.replace(':', '.'));
      case 'socket': {
        const s = m.socket as CraftSocket;
        return this.i18n.t('craft.desc.socket') + ' ' + (lang === 'pt' && s.pt ? s.pt : s.en);
      }
      default:
        return this.i18n.t('craft.desc.' + m.action);
    }
  }

  protected omenDesc(o: Omen): string {
    return this.i18n.t('craft.desc.omen', { effect: this.i18n.t('craft.omenFx.' + o.effect) });
  }

  protected priceOf(name: string): string {
    const ex = this.cd.info1(name)?.ex;
    return ex == null ? this.i18n.t('craft.noPrice') : this.fmt(ex) + ' ex';
  }

  protected fmt(n: number): string {
    const r = n >= 100 ? Math.round(n) : n >= 10 ? Math.round(n * 10) / 10 : Math.round(n * 100) / 100;
    return r.toLocaleString(this.i18n.locale());
  }

  /* ---------------------------------------------------------------- apply to the item */

  /** Click on the item with a material in hand. */
  protected applyOnItem(ev: MouseEvent): void {
    const m = this.sel();
    const it = this.item();
    const d = this.data();
    if (!m || !it || !d) return;
    const os = this.omens();
    const keep = this.keepOmens();
    const n = Math.max(1, this.repeat());
    let cur = it;
    let live = os;
    let done = 0;
    let res = apply(it, d, m, live, Math.random);
    let err: Extract<ReturnType<typeof apply>, { ok: false }> | null = res.ok ? null : res;
    let allAdded: CraftMod[] = [];
    let lastRemoved: CraftMod[] = [];
    let lastRerolled = false;
    while (res.ok) {
      done++;
      cur = res.item;
      allAdded = res.added;
      lastRemoved = res.removed;
      lastRerolled = res.rerolled;
      if (done >= n) break;
      if (!keep) live = [];
      res = apply(cur, d, m, live, Math.random);
      if (!res.ok) err = res;
    }
    if (!done && err) {
      this.say(this.i18n.t('craft.blocked', { why: this.i18n.t(err.key, err.params) }), 'err');
      this.shake.set(true);
      setTimeout(() => this.shake.set(false), 450);
      return;
    }
    this.history.update((h) => [...h.slice(-(MAX_HISTORY - 1)), { item: it, used: this.used(), label: m.name + (done > 1 ? ` ×${done}` : '') }]);
    this.item.set(cur);
    this.used.update((u) => {
      const out = { ...u, [m.id]: (u[m.id] ?? 0) + done };
      for (const o of os) out[o.id] = (out[o.id] ?? 0) + (keep ? done : 1);
      return out;
    });
    if (os.length && !keep) this.omens.set([]);
    const ids = new Set(allAdded.map((x) => x.uid));
    if (lastRerolled) for (const x of cur.mods) ids.add(x.uid);
    this.flashUids(ids);
    const stopped = done < n && err ? ' · ' + this.i18n.t('craft.stoppedAt', { n: done, why: this.i18n.t(err.key, err.params) }) : '';
    this.say((done > 1 ? this.i18n.t('craft.appliedN', { name: this.shown(m.name), n: done }) + ' · ' : '') + this.resultText(m, allAdded, lastRemoved, lastRerolled) + stopped, 'ok');
    if (!ev.shiftKey) this.sel.set(null);
  }

  private resultText(m: Material, added: CraftMod[], removed: CraftMod[], rerolled: boolean): string {
    const lang = this.lang();
    const parts: string[] = [this.i18n.t('craft.applied', { name: this.shown(m.name) })];
    for (const x of removed) parts.push(this.i18n.t('craft.removed', { mod: modText(x, lang) }));
    for (const x of added) parts.push(x.unrevealed ? this.i18n.t('craft.addedUnrevealed') : this.i18n.t('craft.added', { mod: modText(x, lang) }));
    if (rerolled) parts.push(this.i18n.t('craft.rerolled'));
    if (m.action === 'fracture') parts.push(this.i18n.t('craft.fracturedMsg'));
    if (m.action === 'socket' && m.socket) parts.push(lang === 'pt' && m.socket.pt ? m.socket.pt : m.socket.en);
    return parts.join(' · ');
  }

  /** Click on a socket: with a material in hand it counts as a click on the item; without material, removes the rune. */
  protected onSocketClick(i: number, ev: MouseEvent): void {
    if (this.sel()) return; // lets the click bubble up to the item card
    ev.stopPropagation();
    this.removeSocketed(i);
  }

  /** Click on a full socket, with no material in hand: removes the rune. */
  protected removeSocketed(i: number): void {
    const it = this.item();
    if (!it || this.sel() || !it.socketed[i]) return;
    if (isBound(it.socketed[i])) {
      this.say(this.i18n.t('craft.err.bound'), 'err');
      return;
    }
    this.history.update((h) => [...h.slice(-(MAX_HISTORY - 1)), { item: it, used: this.used(), label: 'unsocket' }]);
    this.item.set({ ...it, socketed: it.socketed.filter((_, k) => k !== i) });
  }

  protected socketText(s: CraftSocket): string {
    return this.lang() === 'pt' && s.pt ? s.pt : s.en;
  }

  protected socketName(s: CraftSocket): string {
    return this.shown(s.name.en);
  }

  protected socketIcon(s: CraftSocket): string {
    this.cd.info();
    return this.cd.iconAny([s.name.en, essenceType(s.name.en)]);
  }

  /* ---------------------------------------------------------------- reveal desecrated */

  /** Click on an unrevealed desecrated modifier: rolls the options and opens the choice. */
  protected openReveal(): void {
    const it = this.item();
    const d = this.data();
    if (!it || !d || !firstUnrevealed(it)) return;
    this.sel.set(null);
    this.revealing.set({ opts: revealOptions(it, d), rerolled: false });
  }

  /** Abyssal Echoes omen: rerolls the options once. */
  protected rerollReveal(): void {
    const it = this.item();
    const d = this.data();
    const r = this.revealing();
    const o = this.omens().find((x) => x.effect === 'echoes');
    if (!it || !d || !r || r.rerolled || !o) return;
    this.used.update((u) => ({ ...u, [o.id]: (u[o.id] ?? 0) + 1 }));
    if (!this.keepOmens()) this.omens.set(this.omens().filter((x) => x.id !== o.id));
    this.revealing.set({ opts: revealOptions(it, d), rerolled: true });
  }

  protected pickReveal(row: CraftRow): void {
    const it = this.item();
    const r = it ? reveal(it, row) : null;
    if (!it || !r) return;
    this.history.update((h) => [...h.slice(-(MAX_HISTORY - 1)), { item: it, used: this.used(), label: 'reveal' }]);
    this.item.set(r.item);
    this.revealing.set(null);
    this.flashUids(new Set([r.added.uid]));
    this.say(this.i18n.t('craft.revealed', { mod: modText(r.added, this.lang()) }), 'ok');
  }

  protected closeReveal(): void {
    this.revealing.set(null);
  }

  protected firstUnrevealedUi(): boolean {
    const it = this.item();
    return !!it && !!firstUnrevealed(it);
  }

  /** Tag of the reveal option: Abyss lord, Otherworldly, or nothing for a normal modifier. */
  protected optTag(o: CraftRow): string {
    if (o.lord) return this.lordName(o.lord);
    const other = (this.data()?.sources ?? []).some((s) => s.id === 'otherworldly' && s.rows.some((r) => r.id === o.id));
    return other ? this.gt('craft.otherworldly') : '';
  }

  protected lordName(l: string): string {
    return l ? l.charAt(0).toUpperCase() + l.slice(1) : '';
  }

  protected undo(): void {
    const h = this.history();
    const last = h[h.length - 1];
    if (!last) return;
    this.history.set(h.slice(0, -1));
    this.item.set(last.item);
    this.used.set(last.used);
    this.flashUids(new Set());
    this.toast.set(null);
    this.revealing.set(null);
  }

  protected range(n: number): number[] {
    return Array.from({ length: n }, (_, i) => i);
  }

  protected rarityName(r: Rarity): string {
    return this.game.term('rarity.' + r);
  }

  protected cancel(): void {
    this.sel.set(null);
  }

  private flashUids(ids: Set<number>): void {
    this.flash.set(ids);
    setTimeout(() => this.flash.set(new Set()), 1400);
  }

  private say(text: string, kind: 'ok' | 'err'): void {
    this.toast.set({ text, kind });
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toast.set(null), kind === 'err' ? 4500 : 6000);
  }

  /** Copies the item in the game text format (paste into other tools). */
  protected async copyItem(): Promise<void> {
    const v = this.view();
    const it = this.item();
    if (!v || !it) return;
    const lines = [`Item Class: ${this.data()?.title.en ?? ''}`, `Rarity: ${v.rarity === 'rare' ? 'Rare' : v.rarity === 'magic' ? 'Magic' : 'Normal'}`, v.name, it.base.name, '--------', `Item Level: ${it.ilvl}`];
    if (it.socketed.length) {
      lines.push('--------');
      for (const s of it.socketed) lines.push(s.en + ' (rune)');
    }
    if (it.mods.length) {
      lines.push('--------');
      for (const m of it.mods) lines.push(m.unrevealed ? '(unrevealed desecrated modifier)' : modText(m, 'en') + (m.fractured ? ' (fractured)' : ''));
    }
    await bridge.clipboard.write(lines.join('\n')).catch(() => false);
    this.say(this.i18n.t('craft.copied'), 'ok');
  }

  /* ---------------------------------------------------------------- pool */

  protected toggleGroup(key: string): void {
    this.open.update((s) => {
      const n = new Set(s);
      if (!n.delete(key)) n.add(key);
      return n;
    });
  }

  protected groupKey(g: { fam: string; gen: number }): string {
    return g.fam + '|' + g.gen;
  }

  protected pct(x: number): string {
    return (x * 100).toLocaleString(this.i18n.locale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%';
  }

  protected tierNo(row: { fam: string; gen: 1 | 2; lvl: number }): number {
    return tierOf(this.tm(), row as never);
  }

  protected groupText(g: { rows: { row: CraftMod['row'] }[] }): string {
    return genericText(g.rows[0].row, this.lang());
  }

  protected rowText(row: CraftMod['row']): string {
    return (this.lang() === 'pt' && row.pt ? row.pt : row.en).replace(/\(([^)—]*)—([^)]*)\)/g, '$1–$2');
  }

  /* ---------------------------------------------------------------- mouse and keyboard */

  protected onMove(ev: MouseEvent): void {
    this.mx = ev.clientX;
    this.my = ev.clientY;
    this.moveCursor();
  }

  private moveCursor(): void {
    const el = this.cursorEl()?.nativeElement;
    if (el) el.style.transform = `translate3d(${this.mx + 6}px, ${this.my + 6}px, 0)`;
    this.moveTip();
  }

  /** Floating tooltip stuck to the mouse (flips to the other side near the window edge). */
  private moveTip(): void {
    const el = this.tipEl()?.nativeElement;
    if (!el) return;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const x = this.mx + 18 + w > window.innerWidth ? this.mx - w - 10 : this.mx + 18;
    const y = this.my + 18 + h > window.innerHeight ? Math.max(4, this.my - h - 10) : this.my + 18;
    el.style.transform = `translate3d(${Math.max(4, x)}px, ${y}px, 0)`;
  }

  protected onContext(ev: MouseEvent): void {
    if (this.sel()) {
      ev.preventDefault();
      this.cancel();
    }
  }

  @HostListener('window:keydown', ['$event'])
  protected onKey(ev: KeyboardEvent): void {
    if (ev.key === 'Escape' && this.revealing()) {
      ev.preventDefault();
      this.closeReveal();
    } else if (ev.key === 'Escape' && this.sel()) {
      ev.preventDefault();
      this.cancel();
    } else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z' && !(ev.target instanceof HTMLInputElement)) {
      ev.preventDefault();
      this.undo();
    }
  }
}
