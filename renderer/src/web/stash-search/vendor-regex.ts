/**
 * Vendor regex generator (PoE2 search: Ctrl+F at the vendor/stash).
 * Game syntax: terms in quotes; "a|b" = OR; space separated terms = AND; accepts regex.
 * The patterns are short snippets of the text the game shows on the item. The search compares with the client text, so each
 * option has the English pattern (`pattern`) and the Portuguese client one (`ptPattern`, pt-BR texts from PoE2DB/trade).
 * The game language decides which (Settings → Game language).
 */
import { SEARCH_LIMIT } from './regex';

export interface VendorOption {
  id: string;
  /** Name in English (as in game) */
  en: string;
  /** Name in Portuguese */
  pt: string;
  /** Pattern for the English client. */
  pattern: string;
  /** Pattern for the Portuguese client (if missing, the English one is used). */
  ptPattern?: string;
}

/** Game client language (decides which pattern goes into the search). */
export type RegexLang = 'en' | 'pt';

export interface VendorGroup {
  id: string;
  pt: string;
  en: string;
  options: VendorOption[];
}

const o = (id: string, en: string, pt: string, pattern: string, ptPattern?: string): VendorOption => ({ id, en, pt, pattern, ptPattern });

/** Option pattern in the client language. */
export const optPattern = (x: VendorOption, lang: RegexLang): string => (lang === 'pt' ? (x.ptPattern ?? x.pattern) : x.pattern);

/** Item classes sold during the campaign. The pattern "s: xx" matches "Item Class: Xx...". */
export const VENDOR_CLASSES: VendorGroup[] = [
  {
    id: 'armour',
    en: 'Armour',
    pt: 'Armaduras',
    options: [
      o('helmets', 'Helmets', 'Elmos', 's: he', 'm: el'),
      o('body', 'Body Armours', 'Peitorais', 's: bod', 'm: pei'),
      o('gloves', 'Gloves', 'Luvas', 's: gl', 'm: lu'),
      o('boots', 'Boots', 'Botas', 's: boo', 'm: bo'),
    ],
  },
  {
    id: 'offhand',
    en: 'Off-hand',
    pt: 'Mão secundária',
    options: [
      o('shields', 'Shields', 'Escudos', 's: sh', 'm: esc'),
      o('bucklers', 'Bucklers', 'Broquéis', 's: bu', 'm: br'),
      o('foci', 'Foci', 'Focos', 's: fo', 'm: fo'),
      o('quivers', 'Quivers', 'Aljavas', 's: qui', 'm: al'),
    ],
  },
  {
    id: 'weapon1h',
    en: 'One-handed weapons',
    pt: 'Armas de uma mão',
    options: [
      o('wands', 'Wands', 'Varinhas', 's: wa', 'm: va'),
      o('sceptres', 'Sceptres', 'Cetros', 's: sc', 'm: ce'),
      o('swords1', 'One Hand Swords', 'Espadas de Uma Mão', 's: one hand sw', 'm: espadas de u'),
      o('axes1', 'One Hand Axes', 'Machados de Uma Mão', 's: one hand ax', 'm: machados de u'),
      o('maces1', 'One Hand Maces', 'Maças de Uma Mão', 's: one hand m', 'm: ma.as de u'),
      o('spears', 'Spears', 'Lanças', 's: spe', 'm: la'),
      o('claws', 'Claws', 'Garras', 's: cl', 'm: ga'),
      o('daggers', 'Daggers', 'Adagas', 's: da', 'm: ad'),
      o('flails', 'Flails', 'Manguais', 's: fl', 'm: man'),
    ],
  },
  {
    id: 'weapon2h',
    en: 'Two-handed weapons',
    pt: 'Armas de duas mãos',
    options: [
      o('bows', 'Bows', 'Arcos', 's: bow', 'm: arc'),
      o('crossbows', 'Crossbows', 'Bestas', 's: cr', 'm: be'),
      o('staves', 'Staves', 'Cajados', 's: st', 'm: ca'),
      o('qstaves', 'Quarterstaves', 'Bastões', 's: qua', 'm: ba'),
      o('swords2', 'Two Hand Swords', 'Espadas de Duas Mãos', 's: two hand sw', 'm: espadas de d'),
      o('axes2', 'Two Hand Axes', 'Machados de Duas Mãos', 's: two hand ax', 'm: machados de d'),
      o('maces2', 'Two Hand Maces', 'Maças de Duas Mãos', 's: two hand m', 'm: ma.as de d'),
      o('talismans', 'Talismans', 'Talismãs', 's: ta', 'm: tal'),
      o('traps', 'Traps', 'Armadilhas', 's: tra', 'm: arm'),
    ],
  },
  {
    id: 'jewellery',
    en: 'Jewellery',
    pt: 'Acessórios',
    options: [o('amulets', 'Amulets', 'Amuletos', 's: am', 'm: am'), o('rings', 'Rings', 'Anéis', 's: ri', 'm: an'), o('belts', 'Belts', 'Cintos', 's: be', 'm: ci')],
  },
];

/** Property/modifier groups. Each group becomes a term (OR inside, AND between groups). */
export const VENDOR_GROUPS: VendorGroup[] = [
  {
    id: 'rarity',
    en: 'Rarity',
    pt: 'Raridade',
    options: [
      o('rare', 'Rare', 'Raro', 'y: r', 'de: r'),
      o('magic', 'Magic', 'Mágico', 'y: m', 'de: m'),
      o('normal', 'Normal', 'Normal', 'y: n', 'de: n'),
    ],
  },
  {
    id: 'defence',
    en: 'Base defence',
    pt: 'Defesa da base',
    options: [
      o('ar', 'Armour', 'Armadura', '^armo', '^armad'),
      o('ev', 'Evasion Rating', 'Evasão', '^eva', '^eva'),
      o('es', 'Energy Shield', 'Escudo de Energia', '^ene', '^escudo de energia:'),
    ],
  },
  {
    id: 'props',
    en: 'Additional features',
    pt: 'Características adicionais',
    options: [
      o('sockets', 'Sockets', 'Soquetes', 'ts: s', 'es: s'),
      o('quality', 'Quality', 'Qualidade', 'y: \\+', 'de: \\+'),
    ],
  },
  {
    id: 'res',
    en: 'Resistances',
    pt: 'Resistências',
    options: [
      o('fire', 'Fire Resistance', 'Resist. a fogo', 're res', 'ia a dano de fogo'),
      o('cold', 'Cold Resistance', 'Resist. a gelo', 'ld res', 'ia a dano de frio'),
      o('light', 'Lightning Resistance', 'Resist. a raio', 'ng res', 'ia a dano el.trico'),
      o('chaos', 'Chaos Resistance', 'Resist. a caos', 'os res', 'ia a dano de caos'),
      o('allres', 'All Elemental Resistances', 'Todas as resist. elementais', 'l ele', 'todas as resist.*elementais$'),
    ],
  },
  {
    id: 'defmods',
    en: 'Life, Mana & Spirit',
    pt: 'Vida, Mana e Spirit',
    options: [
      o('life', 'Maximum Life', 'Vida máxima', 'm life', 'vida m.xima'),
      o('mana', 'Maximum Mana', 'Mana máxima', 'm mana', 'mana m.xim'),
      o('esmod', 'Maximum Energy Shield', 'Escudo de energia máximo', 'm ene', 'escudo de energia m.xim'),
      o('spirit', '+# to Spirit', '+# de Espírito', 'o spi', '\\+\\d+ de esp.rito$'),
    ],
  },
  {
    id: 'other',
    en: 'Other',
    pt: 'Outros',
    options: [o('rarity', 'Increased Rarity of Items', 'Raridade de itens', 'd rari', 'raridade de itens')],
  },
  {
    id: 'damage',
    en: 'Damage',
    pt: 'Dano',
    options: [
      o('flatphys', 'Adds Physical Damage', 'Dano físico adicional', 'adds.*phy', 'adiciona.*f.sico'),
      o('flatele', 'Adds Elemental Damage', 'Dano elemental adicional', 'adds.*(fi|co|li)', 'adiciona.*(fogo|frio|el.tric)'),
      o('flatfire', 'Adds Fire Damage', 'Dano de fogo adicional', 'adds.*fire', 'adiciona.*fogo'),
      o('flatcold', 'Adds Cold Damage', 'Dano de gelo adicional', 'adds.*cold', 'adiciona.*frio'),
      o('flatlight', 'Adds Lightning Damage', 'Dano de raio adicional', 'adds.*lig', 'adiciona.*el.tric'),
      o('incphys', 'Increased Physical Damage', 'Dano físico aumentado', 'd phy', 'dano f.sico aumentado'),
      o('spelldmg', 'Spell Damage', 'Dano de feitiço', 'ell da', 'dano m.gico'),
    ],
  },
  {
    id: 'speed',
    en: 'Speed & critical',
    pt: 'Velocidade e crítico',
    options: [
      o('aspd', 'Attack Speed', 'Velocidade de ataque', 'ck sp', 'velocidade de ataque'),
      o('cspd', 'Cast Speed', 'Velocidade de conjuração', 'st sp', 'velocidade.*conjura'),
      o('crit', 'Critical Hit Chance', 'Chance de acerto crítico', 'l hit c', 'chance de golpe cr.tico'),
    ],
  },
  {
    id: 'skills',
    en: '+# to level of skills',
    pt: '+# nível de habilidades',
    options: [
      o('anyskill', 'Any skills', 'Qualquer habilidade', '^\\+.*ills$', '\\+\\d+ ao n.vel de todas as habilidades'),
      o('spell', 'All spell skills', 'Todos os feitiços', '^\\+.*all sp.*ls$', '\\+\\d+ ao n.vel de todas as habilidades de magia$'),
      o('fire', 'Fire spell skills', 'Feitiços de fogo', '^\\+.*re sp.*ls$', '\\+\\d+ ao n.vel de todas as habilidades de magia de fogo$'),
      o('cold', 'Cold spell skills', 'Feitiços de gelo', '^\\+.*ld sp.*ls$', '\\+\\d+ ao n.vel de todas as habilidades de magia de frio$'),
      o('light', 'Lightning spell skills', 'Feitiços de raio', '^\\+.*ng sp.*ls$', '\\+\\d+ ao n.vel de todas as habilidades de magia el.trica$'),
      o('chaos', 'Chaos spell skills', 'Feitiços de caos', '^\\+.*os sp.*ls$', '\\+\\d+ ao n.vel de todas as habilidades de magia de caos$'),
      o('phys', 'Physical spell skills', 'Feitiços físicos', '^\\+.*al sp.*ls$', '\\+\\d+ ao n.vel de todas as habilidades de magias f.sicas$'),
      o('melee', 'Melee skills', 'Habilidades corpo a corpo', '^\\+.*ee sk.*ls$', '\\+\\d+ ao n.vel de todas as habilidades corpo a corpo$'),
      o('proj', 'Projectile skills', 'Habilidades de projétil', '^\\+.*ile sk.*ls$', '\\+\\d+ ao n.vel de todas as habilidades de proj.til$'),
      o('minion', 'Minion skills', 'Habilidades de lacaios', '^\\+.*ion sk.*ls$', '\\+\\d+ ao n.vel de todas as habilidades de lacaio$'),
    ],
  },
  {
    id: 'attr',
    en: 'Attributes',
    pt: 'Atributos',
    options: [
      o('str', 'Strength', 'Força', 'o (all a|str)', '\\+\\d+ (. for.a|a todos os atributos)$'),
      o('dex', 'Dexterity', 'Destreza', 'o (all a|dex)', '\\+\\d+ (. destreza|a todos os atributos)$'),
      o('int', 'Intelligence', 'Inteligência', 'o (all a|int)', '\\+\\d+ (. intelig.ncia|a todos os atributos)$'),
    ],
  },
];

/* ------------------------------------------------------------------ what can exist on each class */

const ARM = ['helmets', 'body', 'gloves', 'boots'];
const SH = ['shields', 'bucklers'];
const JEW = ['amulets', 'rings', 'belts'];
const SPELLW = ['wands', 'sceptres', 'staves'];
const MELEEW = ['swords1', 'axes1', 'maces1', 'spears', 'claws', 'daggers', 'flails', 'qstaves', 'swords2', 'axes2', 'maces2', 'talismans'];
const RANGEDW = ['bows', 'crossbows', 'traps'];
const ATTACKW = [...MELEEW, ...RANGEDW];
const ALLW = [...ATTACKW, ...SPELLW];

/**
 * On which item classes each option (group:id) can exist. An option not listed here applies to all.
 * Used to hide, when a class is chosen, modifiers it never has (Spirit on boots, added damage on a helmet...).
 * Based on the PoE2DB modifier lists; classes without data of their own follow the game default.
 */
const ALLOWED: Record<string, string[]> = {
  'defence:ar': [...ARM, ...SH],
  'defence:ev': [...ARM, ...SH],
  'defence:es': [...ARM, ...SH, 'foci'],
  'props:sockets': [...ARM, ...SH, ...ALLW],
  'res:fire': [...ARM, ...SH, 'foci', 'quivers', ...JEW],
  'res:cold': [...ARM, ...SH, 'foci', 'quivers', ...JEW],
  'res:light': [...ARM, ...SH, 'foci', 'quivers', ...JEW],
  'res:chaos': [...ARM, ...SH, 'foci', 'quivers', ...JEW],
  'res:allres': [...ARM, ...SH, 'foci', 'quivers', 'amulets', 'rings'],
  'defmods:life': [...ARM, ...SH, 'foci', ...JEW],
  'defmods:mana': [...ARM, ...SH, 'foci', ...JEW],
  'defmods:esmod': [...ARM, ...SH, 'foci', 'amulets'],
  'defmods:spirit': ['body', 'amulets', 'sceptres'],
  'other:rarity': [...ARM, 'amulets', 'rings'],
  'damage:flatphys': [...ALLW, 'gloves', 'quivers', 'rings'],
  'damage:flatele': [...ALLW, 'gloves', 'quivers', 'rings'],
  'damage:flatfire': [...ALLW, 'gloves', 'quivers', 'rings'],
  'damage:flatcold': [...ALLW, 'gloves', 'quivers', 'rings'],
  'damage:flatlight': [...ALLW, 'gloves', 'quivers', 'rings'],
  'damage:incphys': [...ATTACKW],
  'damage:spelldmg': [...SPELLW, 'foci', 'amulets'],
  'speed:aspd': [...ATTACKW, 'gloves', 'quivers'],
  'speed:cspd': [...SPELLW, 'foci', 'rings', 'amulets'],
  'speed:crit': [...ALLW, 'quivers', 'amulets', 'foci'],
  'skills:anyskill': [...ALLW, 'amulets'],
  'skills:spell': [...SPELLW, 'amulets'],
  'skills:fire': [...SPELLW, 'amulets'],
  'skills:cold': [...SPELLW, 'amulets'],
  'skills:light': [...SPELLW, 'amulets'],
  'skills:chaos': [...SPELLW, 'amulets'],
  'skills:phys': [...SPELLW, 'amulets'],
  'skills:melee': [...MELEEW, 'amulets'],
  'skills:proj': [...RANGEDW, 'spears', 'amulets'],
  'skills:minion': ['sceptres', 'staves', 'amulets'],
};

/** Can the option appear on the chosen classes? With no class chosen, everything shows. */
export function optionAllowed(classes: ReadonlySet<string>, group: string, id: string): boolean {
  const list = ALLOWED[group + ':' + id];
  if (!list || !classes.size) return true;
  return [...classes].some((c) => list.includes(c));
}

/** Regex for integers >= n (up to 99), e.g. 15 → "(1[5-9]|[2-9]\d)". */
export function atLeast(n: number): string {
  n = Math.max(0, Math.min(99, Math.floor(n)));
  if (n <= 0) return '\\d+';
  const t = Math.floor(n / 10);
  const u = n % 10;
  const parts: string[] = [];
  if (t === 0) parts.push(u === 9 ? '9' : `[${u}-9]`, '[1-9]\\d');
  else {
    parts.push(u === 0 ? `${t}\\d` : u === 9 ? `${t}9` : `${t}[${u}-9]`);
    if (t < 9) parts.push(t + 1 === 9 ? '9\\d' : `[${t + 1}-9]\\d`);
  }
  return parts.length === 1 ? parts[0] : `(${parts.join('|')})`;
}

/** Regex for integers <= n (1..99), e.g. 33 → "([1-9]|[12]\d|3[0-3])". */
export function atMost(n: number): string {
  n = Math.max(1, Math.min(99, Math.floor(n)));
  const t = Math.floor(n / 10);
  const u = n % 10;
  const parts: string[] = [t === 0 ? `[1-${u}]` : '[1-9]'];
  if (t >= 2) parts.push(t === 2 ? '1\\d' : `[1-${t - 1}]\\d`);
  if (t >= 1) parts.push(u === 0 ? `${t}0` : `${t}[0-${u}]`);
  return parts.length === 1 ? parts[0] : `(${parts.join('|')})`;
}

export interface VendorSelection {
  classes: Set<string>;
  options: Set<string>; // "group:option"
  /** Modifier groups: 'any' = one is enough (OR), 'all' = all of them (AND). */
  modMode: 'any' | 'all';
  moveSpeed: number; // 0 = off
  minItemLevel: number; // 0 = off
  maxReqLevel: number; // 0 = off
  /** Game client language; English by default. */
  lang?: RegexLang;
}

const MOD_GROUPS = new Set(['res', 'defmods', 'damage', 'speed', 'skills', 'attr', 'other']);

/** Builds the final search. Returns the terms (each in quotes) and the full text. */
export function buildVendorRegex(sel: VendorSelection): { terms: string[]; text: string; over: boolean } {
  const lang: RegexLang = sel.lang ?? 'en';
  const pt = lang === 'pt';
  const terms: string[] = [];
  const cls = VENDOR_CLASSES.flatMap((g) => g.options).filter((c) => sel.classes.has(c.id));
  if (cls.length) terms.push(cls.map((c) => optPattern(c, lang)).join('|'));

  const modPieces: string[] = [];
  for (const g of VENDOR_GROUPS) {
    const picked = g.options.filter((x) => sel.options.has(`${g.id}:${x.id}`)).map((x) => optPattern(x, lang));
    if (!picked.length) continue;
    if (MOD_GROUPS.has(g.id)) {
      if (sel.modMode === 'all') terms.push(...picked);
      else modPieces.push(...picked);
    } else terms.push(picked.join('|'));
  }
  if (sel.moveSpeed > 0) {
    const ms = pt ? `movimento aumentada em ${atLeast(sel.moveSpeed)}%` : `${atLeast(sel.moveSpeed)}% i.*mov`;
    if (sel.modMode === 'all') terms.push(ms);
    else modPieces.push(ms);
  }
  if (modPieces.length) terms.push(modPieces.join('|'));
  if (sel.minItemLevel > 0) terms.push(pt ? `do item: ${atLeast(sel.minItemLevel)}` : `m level: ${atLeast(sel.minItemLevel)}`);
  if (sel.maxReqLevel > 0) terms.push(pt ? `r: n.vel ${atMost(sel.maxReqLevel)}\\b` : `s: level ${atMost(sel.maxReqLevel)}\\b`);

  const text = terms.map((t) => `"${t}"`).join(' ');
  return { terms, text, over: text.length > SEARCH_LIMIT };
}
