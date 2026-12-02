import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, OnDestroy, computed, inject, signal } from '@angular/core';
import { bridge } from '../../core/bridge';
import { I18n, TPipe } from '../../core/i18n/i18n';
import { modifiersPage, parseItem } from './item-parser';
import { ItemLangService } from './item-lang.service';
import { ConfigService } from '../../core/config.service';
import { MapInfoService } from '../maps/map-info.service';
import { DataService } from '../../core/data.service';
import type { MapModHit } from '../maps/map-parser';
import { IconComponent } from '../../shared/icon.component';

/**
 * Item shortcuts: appears near the cursor when a PoE2 item is copied
 * (Ctrl+Alt+C in game, or the optional omnikey). Only reads the clipboard.
 * Waystones show the map-info panel; any other item shows 4 large buttons:
 * Wiki, PoE2DB, modifiers (PoE2DB) and Craft of Exile (with the item already imported).
 */
@Component({
  selector: 'app-item-info',
  imports: [TPipe, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './item-info.component.html',
  styleUrl: './item-info.component.scss',
})
export class ItemInfoComponent implements AfterViewInit, OnDestroy {
  private host = inject(ElementRef<HTMLElement>);
  private i18n = inject(I18n);
  private readonly raw = signal('');
  private lang = inject(ItemLangService);
  protected readonly item = computed(() => parseItem(this.lang.translate(this.raw())));
  private unsub: (() => void) | null = null;
  private ro: ResizeObserver | null = null;

  private maps = inject(MapInfoService);
  private data = inject(DataService);

  /** Game name in English, Portuguese or both (Settings → Language). */
  protected gameName(en: string, kind?: 'classes' | 'bases' | 'uniques' | 'areas'): string {
    return this.data.gameName(en, kind);
  }
  private cfg = inject(ConfigService);

  /** Copied waystone → map-info panel in place of item info. */
  protected readonly mapInfo = computed(() => {
    const it = this.item();
    if (!it || !this.cfg.config().mapInfo.enabled || !this.maps.isMap(it)) return null;
    return this.maps.parse(it);
  });

  /** Full list (opened by "See others"); starts collapsed on each new waystone. */
  protected readonly expanded = signal(false);

  /**
   * Waystone summary: the modifiers that matter (rating 3–4; or 2 if there is none)
   * stay in view, the rest goes to "See others".
   */
  protected readonly verdict = computed(() => {
    const mp = this.mapInfo();
    const empty = [] as MapModHit[];
    if (!mp) return { key: empty, wanted: empty, rest: empty, interest: 0, dangerText: '' };
    // Points of attention: ratings 3–4 (or 2, if there is nothing worse).
    const cut = mp.mods.some((m) => m.rank >= 3) ? 3 : 2;
    const key = mp.mods.filter((m) => m.rank >= cut);
    const wanted = mp.mods.filter((m) => (m.interest ?? 0) > 0 && m.rank < cut).sort((x, y) => (y.interest ?? 0) - (x.interest ?? 0));
    // Neutral modifiers (rank 0) never show up in the full list.
    const rest = mp.mods.filter((m) => m.rank < cut && !(m.interest ?? 0) && m.rank !== 0);
    // Map interest: the highest star among the mods; properties that reach the minimum count as desirable.
    let interest = Math.max(0, ...mp.mods.map((m) => m.interest ?? 0));
    if (!interest && mp.summary.some((s) => s.ok)) interest = 1;
    const n = key.length;
    const one = n === 1 ? '1' : 'N';
    const dangerText =
      mp.danger >= 4
        ? this.i18n.t('map.verdict.avoid' + one, { n })
        : mp.danger === 3
          ? this.i18n.t('map.verdict.danger' + one, { n })
          : mp.danger === 2
            ? this.i18n.t('map.verdict.warn' + one, { n })
            : this.i18n.t('map.verdict.ok');
    return { key, wanted, rest, interest, dangerText };
  });

  /**
   * Waystone category by the worst skull among the modifiers (your danger ratings):
   * 0 = Good, 1 = Low risk, 2 = Medium risk, 3 = High risk.
   */
  protected readonly status = computed(() => {
    const mp = this.mapInfo();
    if (!mp) return { kind: 'good', title: '' };
    const kind = mp.danger >= 4 ? 'high' : mp.danger === 3 ? 'mid' : mp.danger === 2 ? 'low' : 'good';
    return { kind, title: this.i18n.t('map.st.' + kind + 't') };
  });

  /** "Waystone", in the game language. */
  protected wayName(): string {
    return this.data.gameName('Waystone', 'items');
  }

  /** Names of the dangerous modifiers, for High risk. */
  protected keyNames(): string {
    return this.verdict().key.map((m) => m.label).join(' • ');
  }

  /** How many farm criteria (stars) the waystone meets. */
  protected readonly farmHits = computed(() => (this.mapInfo()?.mods ?? []).filter((m) => (m.interest ?? 0) > 0).length);

  /** The three numbers that matter most, in mockup order: rarity, rare monsters and waystones. */
  protected readonly stats = computed(() => {
    const mp = this.mapInfo();
    if (!mp) return [];
    const want: [string, string][] = [
      ['Item Rarity', this.data.term('stat.rarity')],
      ['Monster Rarity', this.data.term('stat.rares')],
      ['Waystone Drop Chance', this.data.term('stat.waystones')],
    ];
    return want
      .map(([prop, label]) => ({ s: mp.summary.find((x) => x.prop === prop), label }))
      .filter((x) => !!x.s)
      .map((x) => ({ label: x.label, value: x.s!.value, ok: x.s!.ok }));
  });

  protected term(key: string): string {
    return this.data.term(key);
  }

  protected skulls(danger: number): string {
    return danger >= 2 ? '☠'.repeat(Math.min(3, danger - 1)) : '';
  }

  protected stars(n: number): string {
    return '★'.repeat(Math.max(0, Math.min(3, n)));
  }

  protected cycle(id: string): void {
    this.maps.cycleRank(id);
  }

  constructor() {
    document.body.classList.add('hud-mode');
    this.unsub = bridge.item.onShow((text) => {
      this.expanded.set(false);
      this.raw.set(text);
      // Item from a Portuguese client: loads the dictionaries and reads again when they arrive.
      if (this.lang.isPt(text)) void this.lang.load();
    });
  }

  ngAfterViewInit(): void {
    const panel = this.host.nativeElement as HTMLElement;
    this.ro = new ResizeObserver(() => {
      const el = panel.querySelector('.card') as HTMLElement | null;
      if (el) bridge.item.size(Math.ceil(el.getBoundingClientRect().height) + 8);
    });
    this.ro.observe(panel);
  }

  ngOnDestroy(): void {
    this.unsub?.();
    this.ro?.disconnect();
  }

  /** The 4 buttons (open in the default browser). Wiki and PoE2DB use the base (or the name, if unique). */
  protected readonly tiles = computed(() => {
    const it = this.item();
    if (!it) return [];
    const main = it.rarity === 'Unique' || !it.base ? it.name : it.base;
    const modsPage = modifiersPage(it);
    return [
      { id: 'wiki', icon: 'book', label: this.i18n.t('item.tile.wiki'), enabled: !!main },
      { id: 'db', icon: 'database', label: 'PoE2DB', enabled: !!main },
      { id: 'mods', icon: 'scroll', label: this.i18n.t('item.tile.mods'), enabled: !!modsPage },
      { id: 'craft', icon: 'hammer', label: 'Craft of Exile', enabled: true },
    ];
  });

  protected interactive(on: boolean): void {
    bridge.item.interactive(on);
  }

  protected openTile(id: string): void {
    const it = this.item();
    if (!it) return;
    const wiki = (page: string) => 'https://www.poe2wiki.net/index.php?search=' + encodeURIComponent(page);
    const db = (page: string) => 'https://poe2db.tw/us/' + encodeURIComponent(page.replace(/ /g, '_'));
    const main = it.rarity === 'Unique' || !it.base ? it.name : it.base;
    if (id === 'wiki' && main) void bridge.files.openExternal(wiki(main));
    else if (id === 'db' && main) void bridge.files.openExternal(db(main));
    else if (id === 'mods') void bridge.files.openExternal(db(modifiersPage(it)) + '#ModifiersCalc');
    else if (id === 'craft') void bridge.item.craftOfExile(this.lang.translate(this.raw())); // Craft of Exile imports the English text
    bridge.item.hide();
  }
}
