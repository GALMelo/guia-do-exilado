/**
 * "Buscar no Trade" para waystones: monta a consulta do site de trade da GGG e a URL que abre a busca pronta
 * no navegador (https://www.pathofexile.com/trade2/search/poe2/{liga}?q={json}). Nenhum pedido é feito aqui:
 * o site recebe a consulta pela URL. Módulo puro (sem Angular), escrito do zero para o Guia do Exilado.
 */

export const TRADE_SEARCH_BASE = 'https://www.pathofexile.com/trade2/search/poe2/';
/** Filtro "Players in area are #% delirious" (encantamento do waystone). */
export const DELIRIOUS_STAT = 'enchant.stat_1715784068';
export const TIER_MIN = 1;
export const TIER_MAX = 16;

export type WaystoneRarity = 'any' | 'normal' | 'magic' | 'rare';
export type CorruptedState = 'any' | 'yes' | 'no';
export type PriceCurrency = 'exalted' | 'divine';

export interface WaystoneTradeOptions {
  tierMin?: number;
  tierMax?: number;
  rarity?: WaystoneRarity;
  corrupted?: CorruptedState;
  delirious?: boolean;
  /** Item rarity (map_iir), pack size (map_packsize) e waystone drop chance (map_bonus): mínimos em %. */
  itemRarity?: number;
  packSize?: number;
  dropChance?: number;
  /** IDs do trade (ex.: "explicit.stat_123") dos mods desejados. */
  want?: string[];
  /** "all" = todos os desejados; "any" = pelo menos um. */
  wantMode?: 'all' | 'any';
  /** IDs do trade dos mods indesejados. */
  avoid?: string[];
  price?: { currency: PriceCurrency; min?: number; max?: number };
  /** Anúncios: padrão "securable" (compra instantânea ou em pessoa). */
  status?: 'securable' | 'available' | 'online' | 'any';
}

type Range = { min?: number; max?: number };
type StatGroup = { type: 'and' | 'not' | 'count'; value?: { min: number }; filters: { id: string }[] };

const positive = (n: number | undefined): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0;
const unique = (ids: string[] | undefined) => [...new Set((ids ?? []).filter(Boolean))];

/** Consulta do site de trade com só os filtros que o jogador preencheu. */
export function buildWaystoneTradeQuery(o: WaystoneTradeOptions = {}): Record<string, unknown> {
  const filters: Record<string, unknown> = {};

  const typeFilters: Record<string, unknown> = { category: { option: 'map.waystone' } };
  if (o.rarity && o.rarity !== 'any') typeFilters['rarity'] = { option: o.rarity };
  filters['type_filters'] = { disabled: false, filters: typeFilters };

  const mapFilters: Record<string, Range> = {};
  const tier: Range = {};
  if (positive(o.tierMin) && o.tierMin > TIER_MIN) tier.min = Math.min(TIER_MAX, Math.floor(o.tierMin));
  if (positive(o.tierMax) && o.tierMax < TIER_MAX) tier.max = Math.max(TIER_MIN, Math.floor(o.tierMax));
  if (tier.min !== undefined || tier.max !== undefined) mapFilters['map_tier'] = tier;
  if (positive(o.itemRarity)) mapFilters['map_iir'] = { min: o.itemRarity };
  if (positive(o.packSize)) mapFilters['map_packsize'] = { min: o.packSize };
  if (positive(o.dropChance)) mapFilters['map_bonus'] = { min: o.dropChance };
  if (Object.keys(mapFilters).length) filters['map_filters'] = { disabled: false, filters: mapFilters };

  if (o.corrupted === 'yes' || o.corrupted === 'no') {
    filters['misc_filters'] = { disabled: false, filters: { corrupted: { option: o.corrupted === 'yes' ? 'true' : 'false' } } };
  }

  if (o.price && (positive(o.price.min) || positive(o.price.max))) {
    const price: Record<string, unknown> = { option: o.price.currency };
    if (positive(o.price.min)) price['min'] = o.price.min;
    if (positive(o.price.max)) price['max'] = o.price.max;
    filters['trade_filters'] = { filters: { price } };
  }

  const stats: StatGroup[] = [];
  const want = unique(o.want);
  if (want.length) {
    const f = want.map((id) => ({ id }));
    stats.push(o.wantMode === 'all' ? { type: 'and', filters: f } : { type: 'count', value: { min: 1 }, filters: f });
  }
  const avoid = unique(o.avoid);
  if (avoid.length) stats.push({ type: 'not', filters: avoid.map((id) => ({ id })) });
  if (o.delirious) stats.push({ type: 'and', filters: [{ id: DELIRIOUS_STAT }] });

  const query: Record<string, unknown> = { status: { option: o.status ?? 'securable' }, filters };
  if (stats.length) query['stats'] = stats;
  return { query, sort: { price: 'asc' } };
}

/** URL da busca pronta no site de trade (liga e consulta com URL-encode; JSON compacto). */
export function buildWaystoneTradeUrl(league: string, o: WaystoneTradeOptions = {}): string {
  const q = JSON.stringify(buildWaystoneTradeQuery(o));
  return TRADE_SEARCH_BASE + encodeURIComponent(league.trim() || 'Standard') + '?q=' + encodeURIComponent(q);
}

/* ---------------- Ligas ---------------- */

const NOT_CHALLENGE = /standard|hardcore|ruthless|ssf|\bhc\b/i;

/** Liga padrão: a primeira liga de desafio (sem Standard, Hardcore, Ruthless ou SSF); senão "Standard". */
export function defaultLeague(list: { id: string }[]): string {
  return list.find((l) => !NOT_CHALLENGE.test(l.id))?.id ?? list.find((l) => l.id === 'Standard')?.id ?? list[0]?.id ?? 'Standard';
}

/* ---------------- Mods do Guia → IDs do trade ---------------- */

/** Texto de modificador para comparação: números (e "#") viram "#", sem "+" nem "%", minúsculas. */
export function statKey(text: string): string {
  return text
    .toLowerCase()
    .replace(/[+-]?(?:\d+(?:\.\d+)?|#)%?/g, '#')
    .replace(/\s+/g, ' ')
    .trim();
}

const OPPOSITE: Record<string, string> = { less: 'more', more: 'less', reduced: 'increased', increased: 'reduced' };

/** Troca less↔more e reduced↔increased (forma em que o site guarda o mesmo stat com valor negativo). */
function flipWords(key: string): string {
  return key.replace(/\b(less|more|reduced|increased)\b/g, (w) => OPPOSITE[w]);
}

export interface TradeStatGroup {
  id: string;
  entries: { id: string; text: string }[];
}

/** Modificador de waystone do Guia: variações (fora) com as linhas de cada uma (dentro). */
export interface WaystoneModDef {
  id: string;
  patterns: string[][];
  prop?: string;
}

export interface WaystoneStatMatch {
  /** Mod do Guia → IDs do trade de cada variação reconhecida (cada variação = lista das linhas). */
  ids: Map<string, string[][]>;
  /** Mods do Guia sem nenhuma variação reconhecida (com o texto, para o log). */
  missing: { id: string; text: string }[];
}

/**
 * Associa cada mod de waystone do Guia ao ID do trade (grupo "explicit"). Primeiro pelo texto inteiro;
 * para linhas sem número, aceita um único stat que contenha o texto. Propriedades (rarity, pack...) ficam de fora.
 */
export function matchWaystoneStats(defs: WaystoneModDef[], groups: TradeStatGroup[]): WaystoneStatMatch {
  const explicit = groups.find((g) => g.id === 'explicit')?.entries ?? [];
  const byKey = new Map<string, string>();
  for (const e of explicit) {
    const k = statKey(e.text);
    if (!byKey.has(k)) byKey.set(k, e.id);
  }
  const find = (line: string): string | undefined => {
    const k = statKey(line);
    // O site guarda alguns mods na forma oposta com valor negativo ("#% less X" = "#% more X" negativo).
    const hit = byKey.get(k) ?? byKey.get(flipWords(k));
    if (hit || k.includes('#')) return hit;
    const partial = [...byKey.entries()].filter(([key]) => key.includes(k));
    return partial.length === 1 ? partial[0][1] : undefined;
  };

  const ids = new Map<string, string[][]>();
  const missing: { id: string; text: string }[] = [];
  for (const d of defs) {
    if (d.prop || !d.patterns.length) continue;
    const variants = d.patterns
      .map((lines) => lines.map(find))
      .filter((v): v is string[] => v.length > 0 && v.every(Boolean));
    if (variants.length) ids.set(d.id, variants);
    else missing.push({ id: d.id, text: d.patterns.map((p) => p.join(' / ')).join(' | ') });
  }
  return { ids, missing };
}

/**
 * IDs do trade para os mods escolhidos. Desejado: a primeira linha da primeira variação (um ID por mod,
 * para "todos"/"qualquer um" contarem mods, não linhas). Indesejado: todas as linhas de todas as variações.
 */
export function tradeIdsFor(modIds: string[], match: WaystoneStatMatch, kind: 'want' | 'avoid'): { ids: string[]; missing: string[] } {
  const ids: string[] = [];
  const missing: string[] = [];
  for (const id of modIds) {
    const v = match.ids.get(id);
    if (!v) {
      missing.push(id);
      continue;
    }
    if (kind === 'want') ids.push(v[0][0]);
    else ids.push(...v.flat());
  }
  return { ids: [...new Set(ids)], missing };
}
