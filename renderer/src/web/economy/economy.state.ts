// Shared state of the Economy tab: league, loaded prices, favorites and the open item.
import { Injectable, computed, inject, signal } from '@angular/core';
import { bridge } from '../background/bridge';
import { ConfigService } from '../background/config.service';
import { DataService } from '../background/data.service';
import { IconsService } from '../background/icons.service';
import { I18n } from '../i18n/i18n';
import { SelectOption } from '../ui/select.component';

/** poe.ninja categories with exchange (the same as the price check). slug = part of the site address. */
export const KINDS: { id: string; label: string; slug: string }[] = [
  { id: 'Currency', label: 'eco.kind.Currency', slug: 'currency' },
  { id: 'Fragments', label: 'eco.kind.Fragments', slug: 'fragments' },
  { id: 'Runes', label: 'eco.kind.Runes', slug: 'runes' },
  { id: 'SoulCores', label: 'eco.kind.SoulCores', slug: 'soul-cores' },
  { id: 'Essences', label: 'eco.kind.Essences', slug: 'essences' },
  { id: 'Idols', label: 'eco.kind.Idols', slug: 'idols' },
  { id: 'UncutGems', label: 'eco.kind.UncutGems', slug: 'uncut-gems' },
  { id: 'LineageSupportGems', label: 'eco.kind.LineageSupportGems', slug: 'lineage-support-gems' },
  { id: 'Abyss', label: 'eco.kind.Abyss', slug: 'abyssal-bones' },
  { id: 'Ritual', label: 'eco.kind.Ritual', slug: 'ritual' },
  { id: 'Expedition', label: 'eco.kind.Expedition', slug: 'expedition' },
  { id: 'Delirium', label: 'eco.kind.Delirium', slug: 'delirium' },
  { id: 'Breach', label: 'eco.kind.Breach', slug: 'breach' },
];

export interface Row {
  kind: string;
  id: string;
  name: string;
  icon: string;
  div: number;
  ex: number | null;
  change: number | null;
  /** Price in Divine on each of the last 7 days (derived from poe.ninja's change). */
  series: number[];
  detailsId: string;
}

export type SortKey = 'name' | 'div' | 'ex' | 'change';

export interface Fav {
  k: string;
  id: string;
}

export const FAV_KEY = 'gde.econ.fav.v1';

export const CDN = 'https://web.poecdn.com';

@Injectable()
export class EconomyState {
  private cfg = inject(ConfigService);
  private game = inject(DataService);
  private i18n = inject(I18n);
  private icons = inject(IconsService);

  readonly league = signal('');
  readonly mode = signal<'currency' | 'converter'>('currency');
  readonly leagues = signal<{ id: string; text: string }[]>([]);

  /** 'fav' or the id of a category. */
  readonly view = signal<string>(this.loadFavs().length ? 'fav' : 'Currency');

  readonly filter = signal('');
  readonly busy = signal(false);
  readonly error = signal('');
  readonly sortKey = signal<SortKey>('div');
  readonly sortDesc = signal(true);
  readonly selected = signal<{ kind: string; id: string } | null>(null);
  readonly favs = signal<Fav[]>(this.loadFavs());

  /** Data already loaded in this league, by category. */
  readonly data = signal<Record<string, Row[]>>({});

  private rates: Record<string, number> = {};

  /** When each loaded category was downloaded. */
  readonly times = signal<Record<string, number>>({});

  readonly currencyRows = computed(() => this.data()['Currency'] ?? []);

  /** Quick quote cards. */
  readonly quotes = computed(() => {
    const cur = this.currencyRows();
    const find = (id: string) => cur.find((r) => r.id === id);
    const exRate = this.rates['exalted'] ?? 0;
    const out: { name: string; icon: string; text: string }[] = [];
    const div = find('divine');
    if (div && exRate) out.push({ name: this.game.gameName(div.name), icon: div.icon, text: `${this.fmt(exRate)} ex` });
    const chaos = find('chaos');
    if (chaos && exRate) out.push({ name: this.game.gameName(chaos.name), icon: chaos.icon, text: `${this.fmt(chaos.div * exRate)} ex` });
    const mirror = cur.find((r) => /^mirror/i.test(r.id));
    if (mirror) out.push({ name: this.game.gameName(mirror.name), icon: mirror.icon, text: `${this.fmt(mirror.div)} div` });
    return out;
  });

  /** Options of the selectors (league and converter). */
  readonly leagueOptions = computed<SelectOption[]>(() => this.leagues().map((l) => ({ value: l.id, label: l.text })));

  readonly detail = computed<Row | null>(() => {
    const s = this.selected();
    return s ? ((this.data()[s.kind] ?? []).find((r) => r.id === s.id) ?? null) : null;
  });

  readonly convFrom = signal('divine');
  readonly convTo = signal('exalted');
  readonly convAmount = signal(1);

  async start(): Promise<void> {
    this.busy.set(true);
    try {
      const l = await bridge.price.leagues();
      if (!l.ok) throw new Error(l.error);
      this.leagues.set(l.data.list);
      const wanted = this.cfg.config().price.league;
      this.league.set(wanted && l.data.list.some((x) => x.id === wanted) ? wanted : l.data.suggested);
      await this.loadView();
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : String(e));
    } finally {
      this.busy.set(false);
    }
  }

  /** Loads the categories needed for the current screen (and Currency, for cards and converter). */
  private async loadView(force = false): Promise<void> {
    this.busy.set(true);
    this.error.set('');
    try {
      const need = new Set<string>(['Currency']);
      if (this.view() === 'fav') this.favs().forEach((f) => need.add(f.k));
      else need.add(this.view());
      // Always asks again: the answer comes from memory unless the prices are old.
      await Promise.all([...need].map((k) => this.loadKind(k, force)));
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : String(e));
    } finally {
      this.busy.set(false);
    }
  }

  async loadKind(kind: string, force = false): Promise<void> {
    await this.icons.load();
    const league = this.league();
    const r = await bridge.price.ninja(league, kind, force);
    if (!r.ok) throw new Error(r.error);
    if (!r.data || league !== this.league()) return;
    const at = r.data.at;
    const exRate = r.data.rates['exalted'];
    if (kind === 'Currency' || !Object.keys(this.rates).length) this.rates = r.data.rates;
    const rows: Row[] = Object.entries(r.data.lines).map(([id, l]) => ({
      kind,
      id,
      name: l.name,
      icon: this.icons.get(l.name) || (l.image ? CDN + l.image : ''),
      div: l.value,
      ex: exRate ? l.value * exRate : null,
      change: l.change,
      series: this.series(l.value, l.change, l.spark ?? []),
      detailsId: l.detailsId,
    }));
    this.data.update((d) => ({ ...d, [kind]: rows }));
    this.times.update((t) => ({ ...t, [kind]: at }));
  }

  /** poe.ninja gives the accumulated change of each day; converts it back into the price in Divine. */
  private series(now: number, total: number | null, spark: number[]): number[] {
    if (!spark.length || total === null || total <= -100) return [];
    const base = now / (1 + total / 100);
    return spark.map((p) => base * (1 + p / 100));
  }

  /** Refresh button: downloads again everything on screen. If it fails, the old prices stay. */
  async refresh(): Promise<void> {
    if (!this.leagues().length) return this.start();
    this.busy.set(true);
    const l = await bridge.price.leagues(true);
    if (l.ok) this.leagues.set(l.data.list);
    // Categories that are loaded but not on screen are dropped; they are asked again when opened.
    const need = new Set<string>(['Currency', ...(this.view() === 'fav' ? this.favs().map((f) => f.k) : [this.view()])]);
    this.data.update((d) => Object.fromEntries(Object.entries(d).filter(([k]) => need.has(k))));
    this.times.update((t) => Object.fromEntries(Object.entries(t).filter(([k]) => need.has(k))));
    await this.loadView(true);
    await this.loadAllForSearch();
  }

  async setLeague(id: string): Promise<void> {
    this.league.set(id);
    this.data.set({});
    this.times.set({});
    this.selected.set(null);
    this.loadingAll = ''; // a load for the old league must not block the new one
    await this.loadView();
    await this.loadAllForSearch();
  }

  /** League whose categories are all being loaded for the search ('' = none). */
  loadingAll = '';

  /** With text in the search, loads the missing categories so the search looks in all of them. */
  async loadAllForSearch(): Promise<void> {
    if (!this.filter().trim()) return;
    const league = this.league();
    const missing = KINDS.map((k) => k.id).filter((k) => !this.data()[k]);
    if (!missing.length || this.loadingAll === league) return;
    this.loadingAll = league;
    this.busy.set(true);
    try {
      await Promise.all(missing.map((k) => this.loadKind(k).catch(() => undefined)));
    } finally {
      if (this.loadingAll === league) this.loadingAll = '';
      this.busy.set(false);
    }
  }

  async setView(v: string): Promise<void> {
    this.view.set(v);
    this.selected.set(null);
    await this.loadView();
  }

  isFav(r: Row): boolean {
    return this.favs().some((f) => f.k === r.kind && f.id === r.id);
  }

  toggleFav(r: Row, ev?: Event): void {
    ev?.stopPropagation();
    this.favs.update((l) => (this.isFav(r) ? l.filter((f) => !(f.k === r.kind && f.id === r.id)) : [...l, { k: r.kind, id: r.id }]));
  }

  /** Category name in the game language (official English or PoE2DB Portuguese). */
  kindLabel(kind: string): string {
    return this.game.term('kind.' + kind);
  }

  /** Item name in the game language (English, or official PoE2DB Portuguese when there is one). */
  nm(name: string): string {
    return this.game.gameName(name);
  }

  fmt(n: number): string {
    const r = n >= 100 ? Math.round(n) : n >= 10 ? Math.round(n * 10) / 10 : Math.round(n * 100) / 100;
    return r.toLocaleString(this.i18n.locale());
  }

  private loadFavs(): Fav[] {
    try {
      return JSON.parse(localStorage.getItem(FAV_KEY) ?? '[]') as Fav[];
    } catch {
      return [];
    }
  }
}
