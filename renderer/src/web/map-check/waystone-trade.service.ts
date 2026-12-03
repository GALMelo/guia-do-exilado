// "Search on Trade" of the map quick search: league, trade ids and the URL opened in the browser.
import { Injectable, inject, signal } from '@angular/core';
import { bridge } from '../background/bridge';
import { ConfigService } from '../background/config.service';
import { DataService } from '../background/data.service';
import { MapInfoService, rankOfSkulls } from './map-info.service';
import { SearchOpts } from './maps.state';
import {
  CorruptedState,
  PriceCurrency,
  TradeStatGroup,
  WaystoneRarity,
  WaystoneStatMatch,
  WaystoneTradeOptions,
  buildWaystoneTradeUrl,
  matchWaystoneStats,
  tradeIdsFor,
} from './waystone-trade';

/** Trade filters that only exist in the quick search (the modifiers come from the criteria). */
export interface WaystoneTradeFilters {
  tierMin: number;
  tierMax: number;
  rarity: WaystoneRarity;
  corrupted: CorruptedState;
  delirious: boolean;
  priceCurrency: PriceCurrency;
  priceMin: number;
  priceMax: number;
}

export const DEFAULT_TRADE_FILTERS: WaystoneTradeFilters = {
  tierMin: 1,
  tierMax: 16,
  rarity: 'any',
  corrupted: 'any',
  delirious: false,
  priceCurrency: 'exalted',
  priceMin: 0,
  priceMax: 0,
};

const FILTERS_KEY = 'gde.waystonetrade.v1';

/** Starred waystone property → trade minimum filter. The others have no filter on the site. */
const PROP_FILTER: Record<string, 'itemRarity' | 'packSize' | 'dropChance'> = {
  'p-rarity': 'itemRarity',
  'p-pack': 'packSize',
  'p-waystones': 'dropChance',
};

export interface WaystoneTradeResult {
  url: string;
  league: string;
  /** Guide modifiers left out (no trade id or no matching filter). */
  skipped: string[];
}

@Injectable({ providedIn: 'root' })
export class WaystoneTradeService {
  private cfg = inject(ConfigService);
  private data = inject(DataService);
  private maps = inject(MapInfoService);

  readonly filters = signal<WaystoneTradeFilters>(this.loadFilters());
  readonly leagues = signal<{ id: string; text: string }[]>([]);
  /** League suggested by the main process (poe.ninja's current league, or the first challenge league). */
  private readonly suggested = signal('');
  private match: WaystoneStatMatch | null = null;
  private loading: Promise<string | null> | null = null;

  /**
   * Same rule as the price check and Economy: the saved league (Settings), while it still exists (offline or a private
   * league "(PL12345)" it is kept); otherwise the suggested one.
   */
  league(): string {
    const saved = this.cfg.config().price.league;
    const list = this.leagues();
    if (saved && (!list.length || /\(PL\d+\)$/.test(saved) || list.some((l) => l.id === saved))) return saved;
    return this.suggested() || saved || 'Standard';
  }

  /** The player chose the league: saved in Settings, the same one the price check and Economy use. */
  setLeague(id: string): void {
    if (id) this.cfg.patch('price', { league: id });
  }

  patchFilters(p: Partial<WaystoneTradeFilters>): void {
    this.filters.update((f) => ({ ...f, ...p }));
    try {
      localStorage.setItem(FILTERS_KEY, JSON.stringify(this.filters()));
    } catch {
      /* just not remembered */
    }
  }

  /** Leagues and site ids (the main process caches them); returns the error message or null. */
  load(): Promise<string | null> {
    if (this.match && this.leagues().length) return Promise.resolve(null);
    this.loading ??= this.doLoad().finally(() => (this.loading = null));
    return this.loading;
  }

  private async doLoad(): Promise<string | null> {
    const [l, d] = await Promise.all([bridge.price.leagues(), this.match ? null : bridge.price.data()]);
    if (l.ok) {
      this.leagues.set(l.data.list);
      this.suggested.set(l.data.suggested);
    }
    if (d) {
      if (!d.ok) return d.error;
      this.match = matchWaystoneStats(
        this.data.mapMods().filter((m) => m.id !== '000' && !m.legacy),
        d.data.stats as TradeStatGroup[],
      );
      // Never silent: modifiers with no id go to debug.log (and show as a warning on screen).
      if (this.match.missing.length) bridge.price.logUnmatched(this.match.missing);
    }
    return l.ok ? null : l.error;
  }

  /** Same modifiers as the quick search regex (MapInfoService.searchBy): skulls to avoid, stars to find. */
  private modsBy(o: SearchOpts): { avoid: string[]; want: string[] } {
    const mods = this.data.mapMods().filter((m) => m.id !== '000' && !m.legacy);
    const avoidMin = rankOfSkulls(Math.max(1, o.avoidSkulls));
    return {
      avoid: mods.filter((m) => !m.prop && this.maps.rank(m.id) >= avoidMin).map((m) => m.id),
      want: mods.filter((m) => this.maps.interest(m.id) >= Math.max(1, o.minStars)).map((m) => m.id),
    };
  }

  /** Trade options from the criteria (modifiers) and the trade filters of the quick search. */
  options(o: SearchOpts, f: WaystoneTradeFilters): { opts: WaystoneTradeOptions; skipped: string[] } {
    const match = this.match ?? { ids: new Map(), missing: [] };
    const { avoid, want } = this.modsBy(o);
    const mins = this.cfg.config().mapInfo.mins ?? {};
    const opts: WaystoneTradeOptions = {
      tierMin: f.tierMin,
      tierMax: f.tierMax,
      rarity: f.rarity,
      corrupted: f.corrupted,
      delirious: f.delirious,
      price: { currency: f.priceCurrency, min: f.priceMin, max: f.priceMax },
      wantMode: o.all ? 'all' : 'any',
      status: this.cfg.config().price.listing,
    };
    const skipped: string[] = [];
    if (o.find) {
      const mods: string[] = [];
      for (const id of want) {
        const prop = this.data.mapMods().find((m) => m.id === id)?.prop;
        if (!prop) mods.push(id);
        else if (PROP_FILTER[id]) opts[PROP_FILTER[id]] = Math.max(1, mins[prop] ?? 0);
        else skipped.push(id);
      }
      const r = tradeIdsFor(mods, match, 'want');
      opts.want = r.ids;
      skipped.push(...r.missing);
    }
    if (o.avoid) {
      const r = tradeIdsFor(avoid, match, 'avoid');
      opts.avoid = r.ids;
      skipped.push(...r.missing);
    }
    return { opts, skipped };
  }

  /** Opens the search in the default browser. */
  async open(o: SearchOpts): Promise<WaystoneTradeResult | { error: string }> {
    const err = await this.load();
    if (err && !this.match) return { error: err };
    const { opts, skipped } = this.options(o, this.filters());
    const league = this.league();
    const url = buildWaystoneTradeUrl(league, opts);
    await bridge.files.openExternal(url);
    return { url, league, skipped };
  }

  private loadFilters(): WaystoneTradeFilters {
    try {
      return { ...DEFAULT_TRADE_FILTERS, ...(JSON.parse(localStorage.getItem(FILTERS_KEY) ?? '{}') as Partial<WaystoneTradeFilters>) };
    } catch {
      return DEFAULT_TRADE_FILTERS;
    }
  }
}
