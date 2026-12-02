import type { ItemMod, ModPart, ParsedItem } from '../item-parser';
import { normalizeStat, type PriceDataService } from './price-data.service';

/** Classe do item (linha "Item Class:") → categoria do site de trade. */
const CLASS_TO_CATEGORY: Record<string, string> = {
  Helmets: 'armour.helmet',
  'Body Armours': 'armour.chest',
  Gloves: 'armour.gloves',
  Boots: 'armour.boots',
  Shields: 'armour.shield',
  Bucklers: 'armour.buckler',
  Foci: 'armour.focus',
  Quivers: 'armour.quiver',
  Amulets: 'accessory.amulet',
  Rings: 'accessory.ring',
  Belts: 'accessory.belt',
  Wands: 'weapon.wand',
  Sceptres: 'weapon.sceptre',
  Staves: 'weapon.staff',
  Bows: 'weapon.bow',
  Crossbows: 'weapon.crossbow',
  'One Hand Maces': 'weapon.onemace',
  'Two Hand Maces': 'weapon.twomace',
  Quarterstaves: 'weapon.warstaff',
  Spears: 'weapon.spear',
  Flails: 'weapon.flail',
  Daggers: 'weapon.dagger',
  Claws: 'weapon.claw',
  'One Hand Swords': 'weapon.onesword',
  'Two Hand Swords': 'weapon.twosword',
  'One Hand Axes': 'weapon.oneaxe',
  'Two Hand Axes': 'weapon.twoaxe',
  Talismans: 'weapon.talisman',
  Jewels: 'jewel',
  'Life Flasks': 'flask.life',
  'Mana Flasks': 'flask.mana',
  Charms: 'flask.charm',
  Waystones: 'map.waystone',
  Relics: 'sanctum.relic',
  Tablets: 'map.tablet',
  'Skill Gems': 'gem.activegem',
  'Support Gems': 'gem.supportgem',
  'Meta Gems': 'gem.metagem',
};


/** Classe do item → tipo de equipamento usado nos dados de runas. */
const AUG_CATEGORY: Record<string, string> = {
  Staves: 'Staff',
  Quarterstaves: 'Warstaff',
  Foci: 'Focus',
  'Body Armours': 'Body Armour',
};
const AUG_CLASSES = new Set(['Helmets', 'Body Armours', 'Gloves', 'Boots', 'Shields', 'Bucklers', 'Foci', 'Wands', 'Sceptres', 'Staves', 'Bows', 'Crossbows', 'One Hand Maces', 'Two Hand Maces', 'Quarterstaves', 'Spears', 'Flails', 'Daggers', 'Claws', 'One Hand Swords', 'Two Hand Swords', 'One Hand Axes', 'Two Hand Axes', 'Talismans']);
export function augCategoryOf(itemClass: string): string | null {
  if (!AUG_CLASSES.has(itemClass)) return null;
  return AUG_CATEGORY[itemClass] ?? itemClass.replace(/s$/, '');
}

export type Listing = 'securable' | 'available' | 'online' | 'any';

/** Tipo do filtro: modificador do item, propriedade da base (defesa/dano) ou propriedade do waystone. */
export type StatKind = 'stat' | 'prop' | 'map';

export interface StatFilter {
  key: string;
  kind: StatKind;
  /** Id do site para modificadores; vazio nas propriedades. */
  tradeId: string;
  /** Propriedades: chave do filtro do site (ar, ev, es, pdps, edps, map_iir...). */
  propKey?: string;
  tag: 'pseudo' | 'explicit' | 'implicit' | 'fractured' | 'crafted' | 'enchant' | 'rune' | 'desecrated' | 'sanctum' | 'skill' | 'property';
  /** Texto exibido (com os números do item). */
  text: string;
  value: number | null;
  tier?: number;
  /** 0..1: quão alta é a rolagem na faixa do tier. */
  roll?: number;
  enabled: boolean;
  min: number | null;
  max: number | null;
  /** Valor original da propriedade (antes de simular outra qualidade). */
  orig?: number;
  /** Opção escolhida (anoint "Allocates X"). */
  option?: number | string;
  /** Adicionado pelo editor de runas (nome da runa). */
  editor?: string;
  /** Escondido por padrão (somado num pseudo ou sem utilidade para o preço); aparece em "Ocultos". */
  hidden?: boolean;
  /** Origem especial do modificador no item (mostrada como etiqueta): fraturado, craftado, profanado ou de corrupção. */
  origin?: 'fractured' | 'crafted' | 'desecrated' | 'corrupted';
  /**
   * Id do mesmo modificador sem a origem especial (ex.: o "explicit" de um fraturado). Com `anyOrigin` ligado a busca aceita
   * os dois (grupo "count" com mínimo 1): o modificador fraturado OU o normal.
   */
  alt?: string;
  anyOrigin?: boolean;
  /** A linha do item tem faixa de rolagem (valor variável). */
  ranged?: boolean;
  /** Faixa mín–máx do tier (para refazer o mínimo ao trocar entre busca exata e ampla). */
  lo?: number;
  hi?: number;
  /** Variante do único (ex.: Legacy of Silver do Mageblood): sem número, só existe ou não. */
  variant?: boolean;
}

/** Filtro numérico editável (mínimo e máximo), como os do Exiled Exchange 2. */
export interface NumFilter {
  enabled: boolean;
  min: number | null;
  max: number | null;
}

/** Raridade da busca: exata (normal/mágico/raro) ou "qualquer não único". */
export type RarityOption = 'normal' | 'magic' | 'rare' | 'nonunique' | 'unique';

/** Há quanto tempo o anúncio foi publicado (filtro "indexed" do site). */
export type ListedOption = '' | '1day' | '3days' | '1week' | '2weeks' | '1month' | '2months';

export const LISTED_OPTIONS: ListedOption[] = ['', '1day', '3days', '1week', '2weeks', '1month', '2months'];
/** Moedas aceitas no filtro de preço do site ('' = qualquer). */
export const CURRENCY_OPTIONS = ['', 'exalted', 'chaos', 'divine', 'exalted_divine'];

export interface ItemFilterState {
  /** Pesquisa por base (tipo) em vez de só categoria. */
  byBase: boolean;
  rarity: { enabled: boolean; value: RarityOption };
  ilvl: NumFilter;
  quality: NumFilter;
  gemLevel: NumFilter;
  tier: NumFilter;
  /** Soquetes de runa (filtro rune_sockets). */
  sockets: NumFilter;
  /** Soquetes de suporte da gema (filtro gem_sockets). */
  gemSockets: NumFilter;
  /** Nível exigido (só o máximo conta). */
  reqLevel: NumFilter;
  corrupted: 'any' | 'yes' | 'no';
  /** Corrompido duas vezes ("Twice Corrupted"). */
  twiceCorrupted: 'any' | 'yes';
  /** Espelhado: qualquer, só espelhados ou nenhum. */
  mirrored: 'any' | 'yes' | 'no';
  /** Santificado: qualquer, só santificados ou nenhum. */
  sanctified: 'any' | 'yes' | 'no';
  /** Foil (único com arte alternativa): qualquer ou só foil. */
  foil: 'any' | 'yes';
  /** Esconde itens fraturados (predefinição "Base do item", como o Exiled Exchange 2). */
  noFractured: boolean;
  listed: ListedOption;
  currency: string;
}

/** Predefinição dos filtros: "pseudo" (padrão, mods somados) ou "base" (preço da base: ilvl, implícitos e mods de tier alto). */
export type PricePreset = 'pseudo' | 'base';

export type PriceMode = 'bulk' | 'search' | 'unsupported';

export interface PricePlan {
  mode: PriceMode;
  /** Nome/base mostrados no cabeçalho. */
  title: string;
  subtitle: string;
  /** Gema: nível mostrado no lugar do subtítulo (o texto sai do idioma da interface). */
  subtitleLevel?: number;
  rarity: string;
  category: string | null;
  /** Texto da categoria exibido ("Amulet"). */
  categoryLabel: string;
  /** Waystone: sem nome nem nível do item. */
  isWaystone: boolean;
  /** A faixa de cima alterna entre categoria e base (como no Exiled Exchange 2). */
  canToggleBase: boolean;
  /** Texto fixo da faixa quando não alterna (único, gema, waystone). */
  fixedLabel: string;
  /** Único: nome + base. */
  unique: { name: string; type: string } | null;
  /** O item é um único Foil (mostra o chip "Foil"). */
  foilItem?: boolean;
  /** Gema: nome da gema como base. */
  gem: string | null;
  baseType: string | null;
  /** Moeda/fragmento etc. (mercado de câmbio). */
  bulk: { id: string; text: string; image: string; group: string; stack: number } | null;
  filters: ItemFilterState;
  stats: StatFilter[];
  /** Soquetes de runa: total, já com runa e vazios; `augCategory` é o tipo de equipamento para o editor de runas. */
  sockets: { total: number; empty: number };
  augCategory: string | null;
  /** Único não identificado: nomes possíveis para escolher. */
  candidates: string[];
  /** Qualidade simulada no editor (null = a do item) e a do item. */
  simQuality: number | null;
  itemQuality: number;
  /** Quantas linhas do item não foram reconhecidas pelo site. */
  unmatched: string[];
  /** Faixa fixa (tablets): a busca exata/ampla não mexe nos mínimos. */
  fixedRange?: boolean;
  /** Item corrompido duas vezes: os modificadores não entram na busca por padrão (o preço vem do tipo do item). */
  statsIgnored?: boolean;
  /** Predefinição ativa e se o item permite a outra (base com valor para craft). */
  preset: PricePreset;
  canBase: boolean;
  /** Chave do dicionário (i18n) do motivo; `reasonArg` entra no lugar de {cls}. */
  reason?: string;
  reasonArg?: string;
}

function lineText(parts: ModPart[]): string {
  return parts.map((p) => p.text ?? p.shown ?? '').join('');
}

function typesFor(mod: ItemMod): string[] {
  if (mod.origin === 'fractured') return ['fractured', 'explicit'];
  if (mod.origin === 'crafted') return ['crafted', 'explicit'];
  if (mod.origin === 'desecrated' || mod.kind === 'desecrated') return ['desecrated', 'explicit'];
  if (mod.kind === 'implicit') return ['implicit', 'explicit'];
  if (mod.kind === 'rune') return ['rune', 'implicit'];
  if (mod.kind === 'enchant') return ['enchant'];
  return ['explicit', 'fractured', 'crafted', 'desecrated'];
}

function value(values: number[]): number | null {
  if (!values.length) return null;
  // Como o Exiled Exchange 2: "Adds # to #" usa a média dos dois valores.
  return values.length >= 2 ? (values[0] + values[1]) / 2 : values[0];
}

/** Faixa (mín–máx do tier) da linha, em média quando há dois valores. */
function bounds(parts: ModPart[]): { lo: number; hi: number } | null {
  const ranged = parts.filter((p) => p.value !== undefined && p.min !== undefined && p.max !== undefined);
  if (!ranged.length) return null;
  const avg = (f: (p: ModPart) => number) => ranged.slice(0, 2).reduce((a, p) => a + f(p), 0) / Math.min(2, ranged.length);
  return { lo: avg((p) => p.min!), hi: avg((p) => p.max!) };
}

/**
 * Valor mínimo da busca: desce a porcentagem pedida ("Amplo (-10%)") do valor que o jogo mostra, arredondando para baixo.
 * Vale também para mods com faixa de tier e para os que a qualidade aumentou (62 → 55; 38 → 34): a faixa não entra na conta,
 * senão a busca ampla quase não mudava o mínimo (62 → 61).
 */
export function withRange(v: number, percent: number, _b?: { lo: number; hi: number } | null): { min: number; max: number | null } {
  const f = percent / 100;
  if (v >= 0) return { min: Math.floor(v * (1 - f)), max: null };
  return { min: Math.floor(v * (1 + f)), max: null };
}

const PSEUDO = {
  ele: 'pseudo.pseudo_total_elemental_resistance',
  chaos: 'pseudo.pseudo_total_chaos_resistance',
  life: 'pseudo.pseudo_total_life',
  mana: 'pseudo.pseudo_total_mana',
  es: 'pseudo.pseudo_total_energy_shield',
  esInc: 'pseudo.pseudo_increased_energy_shield',
  move: 'pseudo.pseudo_increased_movement_speed',
  str: 'pseudo.pseudo_total_strength',
  dex: 'pseudo.pseudo_total_dexterity',
  int: 'pseudo.pseudo_total_intelligence',
};

/** Linhas de resistência: quanto cada uma soma em elemental e em caos. */
const RES: Record<string, { ele: number; chaos: number }> = {
  '#% to fire resistance': { ele: 1, chaos: 0 },
  '#% to cold resistance': { ele: 1, chaos: 0 },
  '#% to lightning resistance': { ele: 1, chaos: 0 },
  '#% to all elemental resistances': { ele: 3, chaos: 0 },
  '#% to all resistances': { ele: 3, chaos: 1 },
  '#% to fire and lightning resistances': { ele: 2, chaos: 0 },
  '#% to fire and cold resistances': { ele: 2, chaos: 0 },
  '#% to cold and lightning resistances': { ele: 2, chaos: 0 },
  '#% to chaos resistance': { ele: 0, chaos: 1 },
  '#% to fire and chaos resistances': { ele: 1, chaos: 1 },
  '#% to cold and chaos resistances': { ele: 1, chaos: 1 },
  '#% to lightning and chaos resistances': { ele: 1, chaos: 1 },
};

/** Linhas de atributo: quanto cada uma soma em força, destreza e inteligência. */
const ATTR: Record<string, { str: number; dex: number; int: number }> = {
  '# to strength': { str: 1, dex: 0, int: 0 },
  '# to dexterity': { str: 0, dex: 1, int: 0 },
  '# to intelligence': { str: 0, dex: 0, int: 1 },
  '# to all attributes': { str: 1, dex: 1, int: 1 },
  '# to strength and dexterity': { str: 1, dex: 1, int: 0 },
  '# to strength and intelligence': { str: 1, dex: 0, int: 1 },
  '# to dexterity and intelligence': { str: 0, dex: 1, int: 1 },
};

/**
 * Pseudo-mods como no Exiled Exchange 2: somam resistências, vida, mana e atributos num filtro só.
 * Ficam marcados: resistência elemental total, resistência a caos, vida total e velocidade de movimento
 * (esta só quando não vem apenas do implícito da base). Mana, energia, atributos ficam desligados.
 * Cada força soma 2 de vida e cada inteligência 2 de mana (regra do PoE 2, igual ao EE2 e ao site).
 * Os mods somados saem da lista (ficam em "Ocultos").
 */
function pseudoFilters(stats: StatFilter[], range: number): StatFilter[] {
  const sum = { ele: 0, chaos: 0, life: 0, mana: 0, es: 0, esInc: 0, str: 0, dex: 0, int: 0, move: 0 };
  const src: Record<keyof typeof sum, StatFilter[]> = { ele: [], chaos: [], life: [], mana: [], es: [], esInc: [], str: [], dex: [], int: [], move: [] };
  let moveOnlyImplicit = true;
  const add = (k: keyof typeof sum, n: number, s: StatFilter) => {
    sum[k] += n;
    if (!src[k].includes(s)) src[k].push(s);
  };
  for (const s of stats) {
    if (s.kind !== 'stat' || s.value === null || s.tag === 'rune') continue;
    const r = RES[s.key];
    const a = ATTR[s.key];
    if (r) {
      if (r.ele) add('ele', s.value * r.ele, s);
      if (r.chaos) add('chaos', s.value * r.chaos, s);
    } else if (a) {
      if (a.str) add('str', s.value, s);
      if (a.dex) add('dex', s.value, s);
      if (a.int) add('int', s.value, s);
    } else if (s.key === '# to maximum life') add('life', s.value, s);
    else if (s.key === '# to maximum mana') add('mana', s.value, s);
    else if (s.key === '# to maximum energy shield') add('es', s.value, s);
    else if (s.key === '#% increased maximum energy shield') add('esInc', s.value, s);
    else if (s.key === '#% increased movement speed') {
      add('move', s.value, s);
      if (s.tag !== 'implicit') moveOnlyImplicit = false;
    }
  }
  // Força vira vida e inteligência vira mana, mas só se o item tem o mod de vida/mana (como o EE2: "required").
  const lifeTotal = sum.life > 0 ? sum.life + sum.str * 2 : 0;
  const manaTotal = sum.mana > 0 ? sum.mana + sum.int * 2 : 0;
  const out: StatFilter[] = [];
  const push = (id: string, text: string, v: number, enabled: boolean, from: StatFilter[]) => {
    const r = withRange(v, range);
    out.push({ key: id, kind: 'stat', tradeId: id, tag: 'pseudo', text, value: v, enabled, min: r.min, max: r.max });
    if (enabled) for (const x of from) x.hidden = true; // pseudo desligado não esconde os mods originais
  };
  if (sum.ele > 0) push(PSEUDO.ele, `+${sum.ele}% total Elemental Resistance`, sum.ele, true, src.ele);
  if (sum.chaos > 0) push(PSEUDO.chaos, `+${sum.chaos}% total to Chaos Resistance`, sum.chaos, true, src.chaos);
  if (lifeTotal > 0) push(PSEUDO.life, `+${lifeTotal} total maximum Life`, lifeTotal, true, [...src.life, ...src.str]);
  if (manaTotal > 0) push(PSEUDO.mana, `+${manaTotal} total maximum Mana`, manaTotal, false, [...src.mana, ...src.int]);
  if (sum.es > 0) push(PSEUDO.es, `+${sum.es} total maximum Energy Shield`, sum.es, false, src.es);
  if (sum.esInc > 0) push(PSEUDO.esInc, `${sum.esInc}% total increased maximum Energy Shield`, sum.esInc, false, src.esInc);
  if (sum.move > 0 && !moveOnlyImplicit) push(PSEUDO.move, `${sum.move}% increased Movement Speed`, sum.move, true, src.move);
  // Resistência total por elemento (EE2): só o elemento mais forte, se for único; escondido e desligado.
  const el = { fire: 0, cold: 0, lightning: 0 };
  for (const s of stats) {
    if (s.kind !== 'stat' || s.value === null || s.tag === 'rune' || !RES[s.key]) continue;
    const all = /all (elemental )?resistances/.test(s.key);
    for (const k of Object.keys(el) as (keyof typeof el)[]) if (all || s.key.includes(k)) el[k] += s.value;
  }
  const sorted = (Object.entries(el) as [keyof typeof el, number][]).sort((a, b) => b[1] - a[1]);
  if (sorted[0][1] > 0 && sorted[0][1] !== sorted[1][1]) {
    const [k, v] = sorted[0];
    const r = withRange(v, range);
    out.push({ key: `pseudo.pseudo_total_${k}_resistance`, kind: 'stat', tradeId: `pseudo.pseudo_total_${k}_resistance`, tag: 'pseudo', text: `+${v}% total to ${k[0].toUpperCase() + k.slice(1)} Resistance`, value: v, enabled: false, hidden: true, min: r.min, max: r.max });
  }
  // Todos os atributos iguais (e o item tem "to all Attributes"): um pseudo só, como o EE2.
  if (sum.str > 0 && sum.str === sum.dex && sum.dex === sum.int && stats.some((s) => s.key === '# to all attributes')) {
    const r = withRange(sum.str, range);
    out.push({ key: 'pseudo.pseudo_total_all_attributes', kind: 'stat', tradeId: 'pseudo.pseudo_total_all_attributes', tag: 'pseudo', text: `+${sum.str} total to all Attributes`, value: sum.str, enabled: false, min: r.min, max: r.max });
    return out;
  }
  // Atributos: só os que o item tem e que não são pequenos perto do maior (como o EE2); desligados.
  const attrs: [keyof typeof sum, string, string][] = [['str', PSEUDO.str, 'Strength'], ['dex', PSEUDO.dex, 'Dexterity'], ['int', PSEUDO.int, 'Intelligence']];
  const biggest = Math.max(sum.str, sum.dex, sum.int);
  for (const [k, id, label] of attrs) {
    if (sum[k] <= 0) continue;
    if (src[k].every((x) => x.hidden)) continue; // já usado na vida/mana: sem repetir
    if (sum[k] / biggest < 0.3) continue; // pequeno perto do maior: fica só o mod original
    push(id, `+${sum[k]} total to ${label}`, sum[k], false, src[k]);
  }
  return out;
}

/** Afixos vazios (EE2): "tem N afixos vazios" para itens que ainda podem receber mods; ligado só na predefinição "Base do item". */
function emptyModifierFilter(item: ParsedItem, stats: StatFilter[], isWaystone: boolean, baseMode: boolean): StatFilter | null {
  if (isWaystone || item.corrupted || item.mirrored || item.sanctified || item.unidentified) return null;
  if (item.rarity !== 'Rare' && item.rarity !== 'Magic') return null;
  const total = item.prefixes + item.suffixes;
  if (!total) return null;
  const per = item.rarity === 'Magic' ? 1 : /^(Jewels|Tablets|Relics)$/.test(item.itemClass) ? 2 : 3;
  let maxPre = per;
  let maxSuf = per;
  for (const s of stats) {
    const m = /^(?:[+-]?#) (Prefix|Suffix) Modifiers? allowed$/i.exec(s.text.replace(/\d+/g, '#'));
    if (!m || s.value === null) continue;
    if (/prefix/i.test(m[1])) maxPre += s.value;
    else maxSuf += s.value;
  }
  maxPre = Math.max(0, maxPre);
  maxSuf = Math.max(0, maxSuf);
  const emptyPre = maxPre - item.prefixes;
  const emptySuf = maxSuf - item.suffixes;
  if (emptyPre + emptySuf <= 0) return null;
  const kind = item.suffixes === maxSuf ? 'prefix' : item.prefixes === maxPre ? 'suffix' : 'affix';
  const n = kind === 'prefix' ? emptyPre : kind === 'suffix' ? emptySuf : emptyPre + emptySuf;
  const id = `pseudo.pseudo_number_of_empty_${kind}_mods`;
  const text = kind === 'affix' ? `${n} Empty Modifiers` : `${n} Empty ${kind === 'prefix' ? 'Prefix' : 'Suffix'} Modifiers`;
  return { key: id, kind: 'stat', tradeId: id, tag: 'pseudo', text, value: n, enabled: baseMode, hidden: !baseMode, min: n, max: null };
}

const num = (v: string | undefined): number | null => {
  const m = /-?\d+(?:[.,]\d+)?/.exec(v ?? '');
  return m ? parseFloat(m[0].replace(',', '.')) : null;
};

/** "10-20" → média. */
function avgRange(text: string): number {
  const m = [...text.matchAll(/(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?)/g)];
  return m.reduce((a, x) => a + (parseFloat(x[1]) + parseFloat(x[2])) / 2, 0);
}

/** Suportes em que o nível pesa muito no preço (EE2). */
const SPECIAL_SUPPORT = new Set(['Empower Support', 'Enlighten Support', 'Enhance Support']);

/** Armas em que o dano físico por segundo define o preço (EE2: machados, espadas, maças, arcos, bastões, bestas, lanças, mangais). */
const PDPS_CLASSES = new Set(['One Hand Axes', 'Two Hand Axes', 'One Hand Swords', 'Two Hand Swords', 'One Hand Maces', 'Two Hand Maces', 'Bows', 'Quarterstaves', 'Crossbows', 'Spears', 'Flails']);

/** Propriedades com casas decimais (o mínimo não pode ser arredondado para inteiro). */
const DECIMAL_PROPS = new Set(['aps', 'crit', 'reload_time']);

/** Faixa de uma propriedade decimal: recarga menor é melhor (só máximo); as outras, só mínimo. */
export function propRange(propKey: string, v: number, percent: number): { min: number | null; max: number | null } {
  const f = percent / 100;
  const r2 = (x: number, up: boolean) => (up ? Math.ceil(x * 100 - 1e-9) : Math.floor(x * 100 + 1e-9)) / 100;
  if (propKey === 'reload_time') return { min: null, max: r2(v * (1 + f), true) };
  return { min: r2(v * (1 - f), false), max: null };
}

/** Propriedades da base: defesa (armaduras) e dano por segundo (armas), como o Exiled Exchange 2. */
function propertyFilters(item: ParsedItem, range: number): StatFilter[] {
  const out: StatFilter[] = [];
  const prop = (re: RegExp) => item.properties.find((p) => re.test(p.label))?.value;
  const mk = (propKey: string, text: string, v: number, enabled: boolean): StatFilter => {
    const r = withRange(v, range);
    return { key: 'prop:' + propKey, kind: 'prop', tradeId: '', propKey, tag: 'property', text, value: v, orig: v, enabled, min: r.min, max: r.max };
  };
  const ar = num(prop(/^Armour$/));
  const ev = num(prop(/^Evasion( Rating)?$/));
  const es = num(prop(/^Energy Shield$/));
  const defences = [ar, ev, es].filter((x): x is number => !!x && x > 0);
  if (defences.length) {
    const single = defences.length === 1;
    if (ar) out.push(mk('ar', `Armour: ${ar}`, ar, single));
    if (ev) out.push(mk('ev', `Evasion: ${ev}`, ev, single));
    if (es) out.push(mk('es', `Energy Shield: ${es}`, es, single));
  }
  const aps = num(prop(/^Attacks per Second$/));
  if (aps) {
    const phys = avgRange(prop(/^Physical Damage$/) ?? '');
    const ele = avgRange(prop(/^Elemental Damage$/) ?? '') || ['Fire', 'Cold', 'Lightning'].reduce((a, e) => a + avgRange(prop(new RegExp(`^${e} Damage$`)) ?? ''), 0);
    const pdps = phys * aps;
    const edps = ele * aps;
    const dps = pdps + edps;
    if (dps > 0) {
      // Como o EE2: com dano elemental o DPS total entra marcado; o físico só nas armas em que ele importa.
      if (edps > 0) out.push(mk('dps', `Total DPS: ${dps.toFixed(1)}`, dps, true));
      if (edps > 0) out.push(mk('edps', `Elemental DPS: ${edps.toFixed(1)}`, edps, edps / dps >= 0.15));
      if (pdps > 0) out.push(mk('pdps', `Physical DPS: ${pdps.toFixed(1)}`, pdps, PDPS_CLASSES.has(item.itemClass) && pdps / dps >= 0.67));
    }
  }
  const spirit = num(prop(/^Spirit$/));
  if (spirit && spirit > 0) out.push(mk('spirit', `Spirit: ${spirit}`, spirit, true));
  // Como o EE2: bloqueio, escudo rúnico, ataques por segundo, crítico e recarga entram desligados (o jogador liga o que importa).
  const dec = (propKey: string, text: string, v: number): StatFilter => {
    const r = propRange(propKey, v, range);
    return { key: 'prop:' + propKey, kind: 'prop', tradeId: '', propKey, tag: 'property', text, value: v, orig: v, enabled: false, min: r.min, max: r.max };
  };
  const block = num(prop(/^Block chance$/));
  if (block && block > 0) out.push(mk('block', `Block: ${block}%`, block, false));
  const ward = num(prop(/^Runic Ward$/));
  if (ward && ward > 0) out.push(mk('ward', `Runic Ward: ${ward}`, ward, false));
  if (aps) out.push(dec('aps', `Attacks per Second: ${aps}`, aps));
  const crit = num(prop(/^Critical Hit Chance$/));
  if (crit && crit > 0) out.push(dec('crit', `Critical Hit Chance: ${crit}%`, crit));
  const reload = num(prop(/^Reload Time$/));
  if (reload && reload > 0) out.push(dec('reload_time', `Reload Time: ${reload}`, reload));
  return out;
}

/** Propriedades do waystone → filtros do site (item rarity, monster rarity...). */
const MAP_PROPS: { label: RegExp; key: string; text: string; on: boolean }[] = [
  { label: /^Item Rarity$/, key: 'map_iir', text: 'Item Rarity', on: true },
  { label: /^(Monster )?Pack Size$/, key: 'map_packsize', text: 'Pack Size', on: false },
  { label: /^Monster Rarity$/, key: 'map_rare_monsters', text: 'Monster Rarity', on: true },
  { label: /^Monster Effectiveness$/, key: 'map_magic_monsters', text: 'Monster Effectiveness', on: false },
  { label: /^Waystone Drop Chance$/, key: 'map_bonus', text: 'Waystone Drop Chance', on: false },
  { label: /^(Increased )?Gold Found$/, key: 'map_gold', text: 'Gold Found', on: false },
  { label: /^Revives Available$/, key: 'map_revives', text: 'Revives Available', on: false },
];

function mapFilters(item: ParsedItem, range: number): StatFilter[] {
  const out: StatFilter[] = [];
  for (const m of MAP_PROPS) {
    const p = item.properties.find((x) => m.label.test(x.label));
    const v = num(p?.value);
    if (v === null || v <= 0) continue;
    const r = withRange(v, range);
    out.push({ key: 'map:' + m.key, kind: 'map', tradeId: '', propKey: m.key, tag: 'property', text: `${m.text}: ${p!.value.replace(/^\+/, '')}`, value: v, enabled: m.on, min: r.min, max: r.max });
  }
  return out;
}

/** Soma dos "#% increased X" do item que valem para a defesa/dano `kind`. */
function increasedFor(item: ParsedItem, kind: 'ar' | 'ev' | 'es' | 'pdps'): number {
  const names: Record<string, string[]> = {
    ar: ['armour', 'armour and evasion', 'armour and energy shield'],
    ev: ['evasion rating', 'evasion', 'armour and evasion', 'evasion and energy shield'],
    es: ['energy shield', 'armour and energy shield', 'evasion and energy shield'],
    pdps: ['physical damage'],
  };
  let sum = 0;
  for (const m of item.mods) {
    for (const parts of m.lines) {
      const mm = /^(\d+)% increased (.+)$/i.exec(lineText(parts).replace(/^\+/, '').trim());
      if (mm && names[kind].includes(mm[2].toLowerCase().trim())) sum += Number(mm[1]);
    }
  }
  return sum;
}

/**
 * Editor de qualidade: recalcula defesas e dano físico por segundo para outra qualidade
 * (base = total / (1 + (qualidade + % aumentado)); novo = base * (1 + (nova + % aumentado))).
 */
export function applyQuality(plan: PricePlan, item: ParsedItem, quality: number | null, range: number): PricePlan {
  const oldQ = item.quality ?? 0;
  const newQ = quality ?? oldQ;
  const stats = plan.stats.map((s) => {
    if (s.kind !== 'prop' || !s.propKey || s.orig === undefined || !['ar', 'ev', 'es', 'pdps'].includes(s.propKey)) return s;
    const inc = increasedFor(item, s.propKey as 'ar' | 'ev' | 'es' | 'pdps');
    const v = s.orig * ((100 + newQ + inc) / (100 + oldQ + inc));
    const r = withRange(v, range);
    const label = s.text.split(':')[0];
    const shown = s.propKey === 'pdps' ? v.toFixed(1) : String(Math.round(v));
    return { ...s, value: v, text: `${label}: ${shown}`, min: r.min, max: r.max };
  });
  // DPS total = físico (na qualidade simulada) + elemental.
  const pd = stats.find((s) => s.propKey === 'pdps');
  const ed = stats.find((s) => s.propKey === 'edps');
  const out = stats.map((s) => {
    if (s.propKey !== 'dps' || s.orig === undefined) return s;
    const v = (pd?.value ?? 0) + (ed?.value ?? 0);
    const r = withRange(v, range);
    return { ...s, value: v, text: `Total DPS: ${v.toFixed(1)}`, min: r.min, max: r.max };
  });
  return { ...plan, stats: out, simQuality: quality === null || newQ === oldQ ? null : newQ };
}

/** Refaz o mínimo de todos os filtros para outra margem: 0 = correspondência exata, 10 = ampla (-10%). */
export function applyRange(plan: PricePlan, percent: number): PricePlan {
  if (plan.fixedRange) return plan;
  const stats = plan.stats.map((s) => {
    if (s.value === null || s.option !== undefined) return s;
    if (s.kind === 'prop' && s.propKey && DECIMAL_PROPS.has(s.propKey)) return { ...s, ...propRange(s.propKey, s.value, percent) };
    const b = s.lo !== undefined && s.hi !== undefined ? { lo: s.lo, hi: s.hi } : null;
    const r = withRange(s.value, percent, b);
    return { ...s, min: r.min, max: r.max };
  });
  return { ...plan, stats };
}

/** Soquetes de runa que um item da classe tem de fábrica (tabela do EE2); mais que isso é "excepcional". */
function baseRuneSockets(itemClass: string): number {
  if (/^(Body Armours|Two Hand Axes|Two Hand Maces|Two Hand Swords|Crossbows|Bows|Quarterstaves|Staves|Talismans)$/.test(itemClass)) return 2;
  if (/^(Helmets|Shields|Gloves|Boots|One Hand Axes|One Hand Maces|One Hand Swords|Claws|Daggers|Foci|Spears|Flails|Wands|Bucklers|Sceptres)$/.test(itemClass)) return 1;
  return 0;
}

/** Nível de item que ainda conta para o preço (EE2): varinha e cajado 81, relíquia 80, o resto 82. */
function ilvlCap(itemClass: string): number {
  return itemClass === 'Wands' || itemClass === 'Staves' ? 81 : itemClass === 'Relics' ? 80 : 82;
}

/** O jogo escreve a classe ora no plural, ora no singular ("Tablet", "Tablets"); acha a forma que o app conhece. */
function canonicalClass(cls: string): string {
  const c = cls.trim();
  if (CLASS_TO_CATEGORY[c] || AUG_CLASSES.has(c)) return c;
  if (/^Tower Augments?$/i.test(c)) return 'Tablets';
  for (const t of [c + 's', c.replace(/s$/, ''), c.replace(/y$/, 'ies')]) if (CLASS_TO_CATEGORY[t] || AUG_CLASSES.has(t)) return t;
  return c;
}

export function buildPlan(rawItem: ParsedItem, data: PriceDataService, range: number, preset: PricePreset = 'pseudo'): PricePlan {
  const item: ParsedItem = { ...rawItem, itemClass: canonicalClass(rawItem.itemClass) };
  const rarity = item.rarity;
  const prop = (label: string) => item.properties.find((p) => p.label === label)?.value;
  const stack = /^(\d+)/.exec(prop('Stack Size') ?? '')?.[1];
  const cls = item.itemClass.replace(/s$/, '');
  const socketCount = (item.sockets?.match(/S/g) ?? []).length;
  const nf = (v: number | null | undefined, enabled = false): NumFilter => ({ enabled: enabled && !!v, min: v ?? null, max: null });
  const base: PricePlan = {
    mode: 'search',
    title: item.name || item.base,
    subtitle: item.name && item.base ? item.base : '',
    rarity,
    category: CLASS_TO_CATEGORY[item.itemClass] ?? null,
    categoryLabel: cls,
    isWaystone: false,
    canToggleBase: false,
    fixedLabel: '',
    unique: null,
    gem: null,
    baseType: item.base || null,
    bulk: null,
    filters: {
      byBase: false,
      rarity: { enabled: false, value: rarity === 'Normal' ? 'normal' : rarity === 'Magic' ? 'magic' : 'nonunique' },
      ilvl: nf(item.itemLevel),
      quality: nf(item.quality),
      gemLevel: nf(null),
      tier: nf(null),
      // Como o EE2: o filtro liga se o item tem mais soquetes que o normal da classe, ou se está corrompido (já não dá para mudar).
      sockets: nf(socketCount || null, socketCount > baseRuneSockets(item.itemClass) || (item.corrupted && socketCount > 0)),
      gemSockets: nf(null),
      reqLevel: { enabled: false, min: null, max: item.levelReq ?? null },
      corrupted: 'any',
      twiceCorrupted: 'any',
      mirrored: 'any',
      sanctified: 'any',
      foil: 'any',
      noFractured: false,
      listed: '',
      currency: '',
    },
    stats: [],
    sockets: { total: socketCount, empty: Math.max(0, socketCount - item.mods.filter((m) => m.kind === 'rune').length) },
    augCategory: augCategoryOf(item.itemClass),
    candidates: [],
    simQuality: null,
    itemQuality: item.quality ?? 0,
    unmatched: [],
    preset: 'pseudo',
    canBase: false,
  };

  // Gemas não lapidadas: o mercado de câmbio tem uma entrada por nível ("Uncut Skill Gem (Level 5)").
  const uncut = /^Uncut (Skill|Support|Spirit) Gem$/i.exec(item.name || item.base || '');
  const uncutLvl = Number(/(\d+)/.exec(prop('Level') ?? '')?.[1]) || 0;
  if (uncut && uncutLvl) {
    const u = data.currency(`${uncut[0]} (Level ${uncutLvl})`);
    if (u) return { ...base, mode: 'bulk', title: u.text, subtitle: stack ? `x${stack}` : '', bulk: { id: u.id, text: u.text, image: u.image, group: u.group, stack: Number(stack) || 1 } };
  }

  // Moedas, fragmentos, essências...: mercado de câmbio.
  const cur = (item.name && data.currency(item.name)) || (item.base && data.currency(item.base)) || undefined;
  const stackable = !!stack || rarity === 'Currency' || /Currency|Fragments|Omens|Essences|Runes|Soul Cores|Uncut|Idols|Abyss|Delirium|Breach|Ritual|Expedition|Verisium|Vaal/i.test(item.itemClass);
  // Gemas de linhagem (Lineage) são vendidas no câmbio, não na busca comum (como no Exiled Exchange 2).
  const lineage = cur?.group === 'LineageSupportGems';
  if (cur && (lineage || (stackable && rarity !== 'Gem' && !/Gems$/.test(item.itemClass)))) {
    return { ...base, mode: 'bulk', title: cur.text, subtitle: stack ? `x${stack}` : '', bulk: { id: cur.id, text: cur.text, image: cur.image, group: cur.group, stack: Number(stack) || 1 } };
  }

  // Gemas
  if (rarity === 'Gem' || /Gems$/.test(item.itemClass)) {
    const lvl = Number(/^(\d+)/.exec(prop('Level') ?? '')?.[1]) || null;
    return {
      ...base,
      gem: item.name,
      fixedLabel: cls,
      baseType: null,
      subtitle: '',
      subtitleLevel: lvl ?? undefined,
      // Limiares do Exiled Exchange 2: nível só conta de 19 para cima (3 nos suportes especiais) e qualidade a partir de 16.
      filters: { ...base.filters, sockets: nf(null), gemSockets: nf(socketCount || null, socketCount >= 3 && !SPECIAL_SUPPORT.has(item.name)), gemLevel: nf(lvl, !!lvl && lvl >= (SPECIAL_SUPPORT.has(item.name) ? 3 : 19)), quality: nf(item.quality, !!item.quality && item.quality >= 16), corrupted: 'any', mirrored: 'any', sanctified: 'any' },
    };
  }

  const isUnique = rarity === 'Unique';
  const isWaystone = base.category === 'map.waystone';
  const tier = Number(/(\d+)/.exec(prop('Waystone Tier') ?? '')?.[1]) || null;
  const plan: PricePlan = { ...base };
  if (item.unidentified) {
    plan.filters.byBase = true;
    plan.reason = 'price.r.unidentified';
    if (rarity === 'Unique') plan.candidates = data.uniquesOf(item.base || item.name);
  } else if (isUnique) {
    plan.unique = { name: item.name, type: item.base };
    plan.category = null;
  } else if (rarity === 'Normal') {
    plan.filters.byBase = true;
  }
  if (isWaystone) {
    plan.isWaystone = true;
    plan.title = tier ? `Waystone (Tier ${tier})` : 'Waystone';
    plan.subtitle = '';
    plan.fixedLabel = `${plan.categoryLabel}`;
  }
  if (isWaystone && tier) {
    plan.filters.tier = { enabled: true, min: tier, max: tier };
    plan.filters.byBase = false;
    plan.filters.mirrored = 'any';
    plan.filters.sanctified = 'any';
  }
  if (isUnique) {
    plan.foilItem = item.foil || undefined;
    plan.filters.mirrored = 'any';
    plan.filters.sanctified = 'any';
  }
  // Joia mágica (para adornar): só mágicas entram na comparação (EE2).
  if (item.itemClass === 'Jewels' && rarity === 'Magic') plan.filters.rarity = { enabled: true, value: 'magic' };
  // Normal: a raridade exata já vem ligada (só ele aceita Chance Orb, como no Exiled Exchange 2).
  if (rarity === 'Normal' && !isWaystone) plan.filters.rarity.enabled = true;
  plan.canToggleBase = !!plan.baseType && !!plan.category && !isUnique && !isWaystone && !item.unidentified;
  if (isUnique) plan.fixedLabel = plan.baseType ?? '';
  if (!plan.canToggleBase && !plan.fixedLabel) plan.fixedLabel = plan.baseType ?? plan.categoryLabel;
  // Corrompido, espelhado e santificado começam desligados (qualquer); o jogador liga o chip que quiser.
  // "Corrompido" já inclui os corrompidos duas vezes: não há filtro separado para eles.
  plan.filters.corrupted = 'any';
  plan.filters.twiceCorrupted = 'any';

  // Sem categoria própria no app, mas o site vende esta base: busca pelo tipo (cobre qualquer item do jogo).
  const typeName = item.base || item.name;
  if (!plan.category && !plan.unique && !plan.filters.byBase && !plan.gem && typeName && data.hasType(typeName)) {
    plan.filters.byBase = true;
    plan.baseType = typeName;
    plan.fixedLabel = typeName;
  }
  if (!plan.category && !plan.unique && !plan.filters.byBase && !plan.gem) {
    return { ...plan, mode: 'unsupported', reason: 'price.r.unsupported', reasonArg: item.itemClass || '?' };
  }

  // Mods → filtros do site. Como no Exiled Exchange 2, nenhum mod vem marcado: só os pseudo-mods
  // (resistências e vida) e propriedades importantes (defesa pura, dano elemental alto, raridade do waystone).
  const stats: StatFilter[] = [];
  const unmatched: string[] = [];
  for (const mod of item.unidentified ? [] : item.mods) {
    for (const parts of mod.lines) {
      const text = lineText(parts);
      const { key, values } = normalizeStat(text);
      // Tablet: "8 uses remaining" vira o pseudo "# uses remaining (Tablets)" (EE2); a linha "Empowers the Map Boss" não define o preço.
      if (item.itemClass === 'Tablets') {
        const uses = /^(\d+) uses? remaining$/i.exec(text);
        if (uses) {
          const n = Number(uses[1]);
          const id = 'pseudo.pseudo_number_of_uses_remaining';
          if (data.statId('# uses remaining (tablets)', ['pseudo'])) stats.push({ key: id, kind: 'stat', tradeId: id, tag: 'pseudo', text: `${n} uses remaining (Tablets)`, value: n, enabled: true, min: n, max: null });
          continue;
        }
        if (/^Empowers the Map Boss/i.test(text)) continue;
      }
      const opt = data.optionStat(text, typesFor(mod));
      if (opt) {
        stats.push({ key: 'opt:' + text, kind: 'stat', tradeId: opt.id, tag: opt.type as StatFilter['tag'], text, value: null, option: opt.option, enabled: opt.type === 'enchant', min: null, max: null });
        continue;
      }
      const hit = data.statId(key, typesFor(mod));
      if (!hit) {
        unmatched.push(text);
        continue;
      }
      // Linha repetida sem número (ex.: dois "Legacy of Silver" do Mageblood): um filtro só.
      if (values.length === 0 && stats.some((x) => x.tradeId === hit.id)) continue;
      const v = value(values);
      const b = bounds(parts);
      const r = v === null ? { min: null as number | null, max: null as number | null } : withRange(v, item.itemClass === 'Tablets' ? 0 : range, b);
      // Origem especial (fraturado, craftado, profanado) ou melhoria de corrupção: etiqueta e, se houver, o id "normal" do mesmo mod.
      const origin: StatFilter['origin'] =
        hit.type === 'fractured' ? 'fractured' : hit.type === 'crafted' ? 'crafted' : hit.type === 'desecrated' ? 'desecrated' : hit.type === 'enchant' && mod.origin === 'corrupted' ? 'corrupted' : undefined;
      const alt = origin === 'fractured' || origin === 'crafted' || origin === 'desecrated' ? (data.statId(key, ['explicit'])?.id ?? undefined) : undefined;
      // Num waystone os mods (dano extra dos monstros etc.) não definem o preço: ficam ocultos e desligados.
      stats.push({
        key,
        kind: 'stat',
        tradeId: hit.id,
        tag: hit.type as StatFilter['tag'],
        text,
        value: v,
        tier: mod.tier,
        roll: mod.roll,
        enabled: false,
        min: r.min,
        max: r.max,
        hidden: isWaystone || undefined,
        origin,
        alt: alt && alt !== hit.id ? alt : undefined,
        // Padrão: qualquer (o modificador especial OU o normal); "só este tipo" é escolha do jogador.
        anyOrigin: !!(alt && alt !== hit.id),
        ranged: !!b && b.hi > b.lo,
        lo: b?.lo,
        hi: b?.hi,
        variant: isUnique && values.length === 0 && /^legacy of /i.test(text) ? true : undefined,
      });
    }
  }
  // Base com valor para craft (EE2: "Base do item"): ilvl alto, fraturado ou qualidade excepcional, sem estar pronto nem corrompido.
  const fractured = item.mods.some((m) => m.origin === 'fractured');
  const crafted = item.mods.some((m) => m.origin === 'crafted');
  const craftingValue = (item.itemLevel ?? 0) >= ilvlCap(item.itemClass) - 15 || fractured || (item.quality ?? 0) > 20 || (item.itemClass === 'Jewels' && rarity === 'Magic') || socketCount > baseRuneSockets(item.itemClass);
  const finished = crafted || (item.quality ?? 0) === 20;
  plan.canBase = !!plan.category && !isUnique && !isWaystone && !item.unidentified && !item.corrupted && (rarity === 'Rare' || rarity === 'Magic') && craftingValue && !finished && !/Charm|Relic|Tablet|Flask/.test(item.itemClass);
  const baseMode = preset === 'base' && plan.canBase;
  plan.preset = baseMode ? 'base' : 'pseudo';
  // Únicos não usam pseudo-mods (o preço depende de cada mod); waystones só usam as propriedades; a base não soma nada.
  const pseudo = isWaystone || isUnique || baseMode || item.itemClass === 'Tablets' ? [] : pseudoFilters(stats, range);
  const props = isWaystone ? mapFilters(item, range) : baseMode ? [] : propertyFilters(item, range);
  plan.stats = [...pseudo, ...props, ...stats];
  const empty = emptyModifierFilter(item, stats, isWaystone, baseMode);
  if (empty) plan.stats.push(empty);
  if (baseMode) {
    const f = plan.filters;
    const explicitCount = stats.filter((x) => x.tag === 'explicit').length;
    f.byBase = true;
    f.ilvl = { enabled: !!item.itemLevel, min: item.itemLevel ? Math.min(item.itemLevel, ilvlCap(item.itemClass)) : null, max: null };
    f.rarity = { enabled: true, value: rarity === 'Magic' ? 'magic' : 'nonunique' };
    f.noFractured = !fractured;
    for (const x of stats) {
      if (x.tag === 'explicit') {
        // Rare com 5 ou mais mods: o preço da base não depende deles (como o EE2); senão só os de tier 1 e 2.
        const skip = rarity === 'Rare' && explicitCount >= 5;
        if (skip) x.hidden = true;
        x.enabled = !skip && !fractured && (x.tier ?? 9) <= 2;
      } else x.enabled = x.tag !== 'rune' && (x.tag !== 'implicit' || !fractured);
    }
  }
  // Charms, relíquias e tablets: todos os mods contam (EE2).
  if (!isUnique && /^(Charms|Relics|Tablets)$/.test(item.itemClass)) for (const x of stats) if (!x.hidden) x.enabled = true;
  // Qualidade (EE2): charm de 10 para cima, frasco acima de 20 e equipamento excepcional (acima de 20; raros não).
  const q = item.quality ?? 0;
  if (item.itemClass === 'Charms') plan.filters.quality.enabled = q >= 10;
  else if (/Flasks$/.test(item.itemClass)) plan.filters.quality.enabled = q > 20;
  else if (AUG_CLASSES.has(item.itemClass) && q > 20 && rarity !== 'Rare') plan.filters.quality.enabled = true;
  // Únicos: marcamos os modificadores de valor variável (o que diferencia um do outro) e as variantes (Legacy of Silver...);
  // os de valor fixo e as runas não mudam o preço. Poucos mods e nenhum variável: todos marcados.
  if (isUnique) {
    const visible = plan.stats.filter((s) => !s.hidden && s.kind === 'stat' && s.tag !== 'rune');
    for (const s of visible) s.enabled = !!s.ranged || !!s.variant;
    if (!visible.some((s) => s.enabled) && visible.length && visible.length <= 3) for (const s of visible) s.enabled = true;
  }
  // Melhoria de corrupção: faz parte do preço (como no Exiled Exchange 2 e no PoE Overlay II).
  for (const s of plan.stats) if (s.origin === 'corrupted' && !isWaystone && !s.hidden) s.enabled = true;
  // Corrompido duas vezes: o preço vem do tipo do item; nenhum modificador entra por padrão (dá para ligar à mão).
  if (item.twiceCorrupted) {
    plan.statsIgnored = true;
    for (const s of plan.stats) if (s.kind === 'stat') s.enabled = false;
  }
  plan.unmatched = unmatched;
  plan.fixedRange = item.itemClass === 'Tablets';
  // Defesa e dano físico comparados na qualidade 20 (EE2): o item de 0% é buscado como se fosse de 20%.
  if (!baseMode && AUG_CLASSES.has(item.itemClass) && q < 20 && plan.stats.some((x) => x.kind === 'prop' && x.propKey && ['ar', 'ev', 'es', 'pdps'].includes(x.propKey))) {
    return applyQuality(plan, item, 20, range);
  }
  return plan;
}

const STATUS: Record<Listing, string> = { securable: 'securable', available: 'available', online: 'online', any: 'any' };

/** Corpo do POST /api/trade2/search, igual ao do Exiled Exchange 2. */
/** `simple`: sem grupos "special OU normal" (cada um conta como 2 filtros no site); usado quando o site responde "Query is too complex". */
export function buildSearchQuery(plan: PricePlan, listing: Listing, currencyOption?: string, simple = false): unknown {
  // Como o EE2: filtros desligados seguem na busca, marcados como desativados, para o jogador religar no site. Na versão simples saem.
  const withDisabled = !simple;
  const filters: Record<string, { filters: Record<string, unknown> }> = {};
  const set = (group: string, key: string, value: unknown) => {
    (filters[group] ??= { filters: {} }).filters[key] = value;
  };
  const query: Record<string, unknown> = { status: { option: STATUS[listing] }, stats: [{ type: 'and', filters: [] as unknown[] }], filters };
  const f = plan.filters;
  if (plan.unique) {
    query['name'] = plan.unique.name;
    query['type'] = plan.unique.type;
  } else if (plan.gem) {
    query['type'] = plan.gem;
  } else if (f.byBase && plan.baseType) {
    query['type'] = plan.baseType;
  } else if (plan.category) {
    set('type_filters', 'category', { option: plan.category });
  }
  const range = (v: NumFilter, withMax = true): Record<string, number> => {
    const r: Record<string, number> = {};
    if (v.min) r['min'] = v.min;
    if (withMax && v.max) r['max'] = v.max;
    return r;
  };
  if (plan.unique) set('type_filters', 'rarity', { option: f.foil === 'yes' ? 'uniquefoil' : 'unique' });
  else if (f.rarity.enabled) set('type_filters', 'rarity', { option: f.rarity.value });
  const setRange = (group: string, key: string, v: NumFilter): void => {
    const r = range(v);
    if (v.enabled && Object.keys(r).length) set(group, key, r);
  };
  setRange('type_filters', 'ilvl', f.ilvl);
  setRange('type_filters', 'quality', f.quality);
  setRange('equipment_filters', 'rune_sockets', f.sockets);
  if (f.reqLevel.enabled && f.reqLevel.max) set('req_filters', 'lvl', { max: f.reqLevel.max });
  setRange('misc_filters', 'gem_level', f.gemLevel);
  setRange('misc_filters', 'gem_sockets', f.gemSockets);
  setRange('map_filters', 'map_tier', f.tier);
  if (f.corrupted !== 'any') set('misc_filters', 'corrupted', { option: f.corrupted === 'yes' ? 'true' : 'false' });
  if (f.twiceCorrupted === 'yes' && f.corrupted === 'yes') set('misc_filters', 'twice_corrupted', { option: 'true' });
  if (f.mirrored !== 'any') set('misc_filters', 'mirrored', { option: f.mirrored === 'yes' ? 'true' : 'false' });
  if (f.noFractured) set('misc_filters', 'fractured_item', { option: 'false' });
  if (f.sanctified === 'yes') set('misc_filters', 'sanctified', { option: 'true' });
  else if (f.sanctified === 'no' && f.corrupted !== 'yes') set('misc_filters', 'sanctified', { option: 'false' });
  const cur = f.currency || currencyOption;
  if (cur) set('trade_filters', 'price', { option: cur });
  if (f.listed) set('trade_filters', 'indexed', { option: f.listed });
  set('trade_filters', 'collapse', { option: 'true' });

  const list = (query['stats'] as { filters: unknown[] }[])[0].filters;
  for (const s of plan.stats) {
    if (!s.enabled) {
      if (withDisabled && s.kind === 'stat' && s.tradeId && !s.hidden) {
        const v: Record<string, number | string> = {};
        if (s.option !== undefined) v['option'] = s.option;
        if (s.min !== null) v['min'] = s.min;
        if (s.max !== null) v['max'] = s.max;
        list.push({ id: s.tradeId, value: v, disabled: true });
      }
      continue;
    }
    const value: Record<string, number | string> = {};
    if (s.option !== undefined) value['option'] = s.option;
    if (s.min !== null) value['min'] = s.min;
    if (s.max !== null) value['max'] = s.max;
    if (s.kind === 'stat' && s.anyOrigin && s.alt && !simple) {
      // Fraturado/craftado/profanado OU normal: grupo "count" com pelo menos um.
      (query['stats'] as unknown[]).push({ type: 'count', value: { min: 1 }, filters: [{ id: s.tradeId, value, disabled: false }, { id: s.alt, value, disabled: false }] });
    } else if (s.kind === 'stat') list.push({ id: s.tradeId, value, disabled: false });
    else if (s.kind === 'prop') set('equipment_filters', s.propKey!, value);
    else set('map_filters', s.propKey!, value);
  }
  return { query, sort: { price: 'asc' } };
}

/** Corpo do POST /api/trade2/exchange (mercado de câmbio). */
export function buildExchangeQuery(want: string, have: string[], listing: Listing, minimum?: number): unknown {
  return {
    engine: 'new',
    query: { status: { option: listing === 'any' ? 'any' : 'online' }, have, want: [want], ...(minimum ? { minimum } : {}) },
    sort: { have: 'asc' },
  };
}
