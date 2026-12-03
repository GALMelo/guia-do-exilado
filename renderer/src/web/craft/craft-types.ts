/** Craft simulator types. The data (renderer/public/data/craft/*.json) comes from PoE2DB (dataParser/import-poe2db-craft.mjs). */

export interface CraftBase {
  name: string;
  /** Name in Portuguese. */
  pt: string;
  img: string;
  props: string[];
  ptProps: string[];
  req: string;
  lvl: number;
  implicit: string[];
  ptImplicit: string[];
}

/** One modifier row = one tier of a family (group). */
export interface CraftRow {
  id: string;
  fam: string;
  /** 1 = prefix, 2 = suffix. */
  gen: 1 | 2;
  /** Minimum item level to roll. */
  lvl: number;
  /** Spawn weight (0 = only through essence/desecration). */
  w: number;
  tags: string[];
  en: string;
  pt: string;
  name?: { en: string; pt: string };
  /** Desecrated: Abyss lord (amanamu, kurgal, ulaman). */
  lord?: string;
  /** Essences: the essence that gives this modifier. */
  essence?: { en: string; pt: string };
  perfect?: boolean;
  alloy?: boolean;
  removes?: boolean;
  req?: number;
  items?: string[];
}

export interface CraftClassData {
  slug: string;
  group: string;
  kind: string;
  attr: string;
  code: string;
  title: { en: string; pt: string };
  bases: CraftBase[];
  mods: CraftRow[];
  essences: CraftRow[];
  desecrated: CraftRow[];
  /** Alloys (Temple): store the guaranteed modifier per class. */
  alloys: CraftRow[];
  /** Runes, soul cores and idols that fit the sockets. */
  sockets: CraftSocket[];
  /** Other modifier sources (influences, Genesis Tree, Otherworldly, implicits). */
  sources: CraftSource[];
}

export interface CraftSocket {
  name: { en: string; pt: string };
  fam: string;
  en: string;
  pt: string;
}

export interface CraftSource {
  id: string;
  title: { en: string; pt: string };
  rows: CraftRow[];
}

export interface CraftIndex {
  source: string;
  generated: string;
  classes: { slug: string; group: string; kind: string; attr: string; title: { en: string; pt: string }; bases: number }[];
}

export type Rarity = 'normal' | 'magic' | 'rare';

export interface CraftMod {
  uid: number;
  row: CraftRow;
  /** Rolled values, in the order of the "(a—b)" ranges of the text. */
  vals: number[];
  src: 'explicit' | 'essence' | 'desecrated';
  fractured: boolean;
  /** Desecrated not yet revealed (takes the slot; `row.gen` tells the side). */
  unrevealed?: boolean;
  /** Desecrated with Altered Collarbone: can reveal Otherworldly modifiers. */
  altered?: boolean;
  /** Ancient bone: the reveal only offers modifiers from this level up. */
  minLvl?: number;
  /** Abyss omen used on desecration: one of the reveal options will be from this lord. */
  lord?: string;
}

export interface CraftItem {
  slug: string;
  base: CraftBase;
  ilvl: number;
  rarity: Rarity;
  mods: CraftMod[];
  corrupted?: boolean;
  /** Number of sockets and what is socketed in them. */
  sockets: number;
  socketed: CraftSocket[];
}

/** Material actions. */
export type Action = 'transmute' | 'augment' | 'regal' | 'alchemy' | 'chaos' | 'exalt' | 'annul' | 'divine' | 'fracture' | 'essence' | 'desecrate' | 'flux' | 'socket';

export interface Material {
  /** Stable identifier (e.g. 'exalt:greater', 'essence:Lesser Essence of Abrasion'). */
  id: string;
  action: Action;
  /** English name of the game item (for icon, price and Portuguese name). */
  name: string;
  /** Greater/Perfect: only rolls modifiers from this level up. */
  minLvl: number;
  tier: 'lesser' | 'normal' | 'greater' | 'perfect' | 'corrupted' | 'alloy';
  /** Essences: the guaranteed modifier row. */
  row?: CraftRow;
  /** Bones: maximum item level (Gnawed). */
  maxIlvl?: number;
  /** Altered Collarbone: the reveal also offers Otherworldly modifiers. */
  altered?: boolean;
  /** Fluxes: converted families and the target family. */
  flux?: { from: string[]; to: string };
  /** Socketables: the effect that goes into the socket. */
  socket?: CraftSocket;
}

export interface Omen {
  id: string;
  name: string;
  /** What it changes. */
  effect: 'sinistral' | 'dextral' | 'whittling' | 'greater' | 'light' | 'homogenising' | 'putrefaction' | 'echoes' | 'kurgal' | 'amanamu' | 'ulaman';
  /** Actions it can be used in ('reveal' = when revealing desecrated). */
  actions: (Action | 'reveal')[];
}

export type ApplyResult =
  | { ok: true; item: CraftItem; added: CraftMod[]; removed: CraftMod[]; rerolled: boolean }
  | { ok: false; key: string; params?: Record<string, string | number> };
