import { Injectable, inject, signal } from '@angular/core';
import { bridge } from './bridge';
import { ConfigService } from './config.service';
import { DataService } from './data.service';
import { MapInfoService } from './map-info.service';
import {
  CorruptedState,
  PriceCurrency,
  TradeStatGroup,
  WaystoneRarity,
  WaystoneStatMatch,
  WaystoneTradeOptions,
  buildWaystoneTradeUrl,
  defaultLeague,
  matchWaystoneStats,
  tradeIdsFor,
} from './waystone-trade';

/** Filtros do trade que só existem na Busca rápida (o resto vem de Meus critérios). */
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

/** Critérios da Busca rápida (os mesmos do regex). */
export interface WaystoneCriteria {
  avoid: boolean;
  avoidSkulls: number;
  find: boolean;
  minStars: number;
  all: boolean;
}

/** Propriedade do waystone com estrela → filtro de mínimo do trade. As outras não têm filtro no site. */
const PROP_FILTER: Record<string, 'itemRarity' | 'packSize' | 'dropChance'> = {
  'p-rarity': 'itemRarity',
  'p-pack': 'packSize',
  'p-waystones': 'dropChance',
};

export interface WaystoneTradeResult {
  url: string;
  league: string;
  /** Mods do Guia que ficaram de fora (sem ID no trade ou sem filtro equivalente). */
  skipped: string[];
}

/** "Buscar no Trade" da aba Mapas: liga, IDs do site e a URL da busca. */
@Injectable({ providedIn: 'root' })
export class WaystoneTradeService {
  private cfg = inject(ConfigService);
  private data = inject(DataService);
  private maps = inject(MapInfoService);

  readonly leagues = signal<{ id: string; text: string }[]>([]);
  private match: WaystoneStatMatch | null = null;
  private loading: Promise<string | null> | null = null;

  /** Liga escolhida (salva em Configurações; a mesma da checagem de preço e da Economia) ou a padrão. */
  league(): string {
    const saved = this.cfg.config().price.league;
    const list = this.leagues();
    if (saved && (!list.length || list.some((l) => l.id === saved))) return saved;
    return defaultLeague(list);
  }

  setLeague(id: string): void {
    this.cfg.patch('price', { league: id });
  }

  /** Ligas e IDs do site (cache do processo principal); devolve a mensagem de erro ou null. */
  load(): Promise<string | null> {
    if (this.match && this.leagues().length) return Promise.resolve(null);
    this.loading ??= this.doLoad().finally(() => (this.loading = null));
    return this.loading;
  }

  private async doLoad(): Promise<string | null> {
    const [l, d] = await Promise.all([bridge.price.leagues(), this.match ? null : bridge.price.data()]);
    if (l.ok) this.leagues.set(l.data.list);
    if (d) {
      if (!d.ok) return d.error;
      this.match = matchWaystoneStats(
        this.data.mapMods().filter((m) => m.id !== '000' && !m.legacy),
        d.data.stats as TradeStatGroup[],
      );
      // Não falha em silêncio: os mods sem ID vão para o log de diagnóstico (e aparecem como aviso na tela).
      if (this.match.missing.length) bridge.price.logUnmatched(this.match.missing);
    }
    return l.ok ? null : l.error;
  }

  /** Opções do trade a partir dos critérios (mods) e dos filtros da Busca rápida. */
  options(c: WaystoneCriteria, f: WaystoneTradeFilters): { opts: WaystoneTradeOptions; skipped: string[] } {
    const match = this.match ?? { ids: new Map(), missing: [] };
    const { avoid, want } = this.maps.searchModsBy(c);
    const mins = this.cfg.config().mapInfo.mins ?? {};
    const opts: WaystoneTradeOptions = {
      tierMin: f.tierMin,
      tierMax: f.tierMax,
      rarity: f.rarity,
      corrupted: f.corrupted,
      delirious: f.delirious,
      price: { currency: f.priceCurrency, min: f.priceMin, max: f.priceMax },
      wantMode: c.all ? 'all' : 'any',
    };
    const skipped: string[] = [];
    if (c.find) {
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
    if (c.avoid) {
      const r = tradeIdsFor(avoid, match, 'avoid');
      opts.avoid = r.ids;
      skipped.push(...r.missing);
    }
    return { opts, skipped };
  }

  url(c: WaystoneCriteria, f: WaystoneTradeFilters): WaystoneTradeResult {
    const { opts, skipped } = this.options(c, f);
    const league = this.league();
    return { url: buildWaystoneTradeUrl(league, opts), league, skipped };
  }

  /** Abre a busca no navegador padrão. */
  async open(c: WaystoneCriteria, f: WaystoneTradeFilters): Promise<WaystoneTradeResult | { error: string }> {
    const err = await this.load();
    if (err && !this.match) return { error: err };
    const r = this.url(c, f);
    await bridge.files.openExternal(r.url);
    return r;
  }
}
