// Types of the price search: the plan, its filters and the choices shown in the window.
export type Listing = 'securable' | 'available' | 'online' | 'any';

/** Filter type: item modifier, base property (defense/damage) or waystone property. */
export type StatKind = 'stat' | 'prop' | 'map';

export interface StatFilter {
  key: string;
  kind: StatKind;
  /** Site id for modifiers; empty on properties. */
  tradeId: string;
  /** Properties: key of the site filter (ar, ev, es, pdps, edps, map_iir...). */
  propKey?: string;
  tag:
    | 'pseudo'
    | 'explicit'
    | 'implicit'
    | 'fractured'
    | 'crafted'
    | 'enchant'
    | 'rune'
    | 'desecrated'
    | 'sanctum'
    | 'skill'
    | 'property';
  /** Displayed text (with the item numbers). */
  text: string;
  value: number | null;
  tier?: number;
  /** 0..1: how high the roll is within the tier range. */
  roll?: number;
  enabled: boolean;
  min: number | null;
  max: number | null;
  /** Original value of the property (before simulating another quality). */
  orig?: number;
  /** Chosen option (anoint "Allocates X"). */
  option?: number | string;
  /** Added by the rune editor (rune name). */
  editor?: string;
  /** Hidden by default (summed into a pseudo or useless for the price); appears under "Hidden". */
  hidden?: boolean;
  /** Special origin of the modifier on the item (shown as a tag): fractured, crafted, desecrated or corruption. */
  origin?: 'fractured' | 'crafted' | 'desecrated' | 'corrupted';
  /**
   * Id of the same modifier without the special origin (e.g. the "explicit" of a fractured one). With `anyOrigin` on, the search accepts
   * both ("count" group with minimum 1): the fractured modifier OR the normal one.
   */
  alt?: string;
  anyOrigin?: boolean;
  /** The item line has a roll range (variable value). */
  ranged?: boolean;
  /** Min–max range of the tier (to redo the minimum when switching between exact and broad search). */
  lo?: number;
  hi?: number;
  /** Unique variant (e.g. Mageblood's Legacy of Silver): no number, it only exists or not. */
  variant?: boolean;
}

/** Editable numeric filter (minimum and maximum), like Exiled Exchange 2's. */
export interface NumFilter {
  enabled: boolean;
  min: number | null;
  max: number | null;
}

/** Search rarity: exact (normal/magic/rare) or "any non-unique". */
export type RarityOption = 'normal' | 'magic' | 'rare' | 'nonunique' | 'unique';

/** How long ago the listing was posted (site "indexed" filter). */
export type ListedOption = '' | '1day' | '3days' | '1week' | '2weeks' | '1month' | '2months';

export const LISTED_OPTIONS: ListedOption[] = [
  '',
  '1day',
  '3days',
  '1week',
  '2weeks',
  '1month',
  '2months',
];
/** Currencies accepted in the site price filter ('' = any). */
export const CURRENCY_OPTIONS = ['', 'exalted', 'chaos', 'divine', 'exalted_divine'];

export interface ItemFilterState {
  /** Search by base (type) instead of only category. */
  byBase: boolean;
  rarity: { enabled: boolean; value: RarityOption };
  ilvl: NumFilter;
  quality: NumFilter;
  gemLevel: NumFilter;
  tier: NumFilter;
  /** Rune sockets (rune_sockets filter). */
  sockets: NumFilter;
  /** Gem support sockets (gem_sockets filter). */
  gemSockets: NumFilter;
  /** Required level (only the maximum counts). */
  reqLevel: NumFilter;
  corrupted: 'any' | 'yes' | 'no';
  /** Twice corrupted ("Twice Corrupted"). */
  twiceCorrupted: 'any' | 'yes';
  /** Mirrored: any, mirrored only or none. */
  mirrored: 'any' | 'yes' | 'no';
  /** Sanctified: any, sanctified only or none. */
  sanctified: 'any' | 'yes' | 'no';
  /** Foil (unique with alternate art): any or foil only. */
  foil: 'any' | 'yes';
  /** Hides fractured items ("Item base" preset, like Exiled Exchange 2). */
  noFractured: boolean;
  listed: ListedOption;
  currency: string;
}

/** Filter preset: "pseudo" (default, summed mods) or "base" (base price: ilvl, implicits and high tier mods). */
export type PricePreset = 'pseudo' | 'base';

export type PriceMode = 'bulk' | 'search' | 'unsupported';

export interface PricePlan {
  mode: PriceMode;
  /** Name/base shown in the header. */
  title: string;
  subtitle: string;
  /** Gem: level shown in place of the subtitle (the text comes from the interface language). */
  subtitleLevel?: number;
  rarity: string;
  category: string | null;
  /** Displayed category text ("Amulet"). */
  categoryLabel: string;
  /** Waystone: no name and no item level. */
  isWaystone: boolean;
  /** The top band alternates between category and base (as in Exiled Exchange 2). */
  canToggleBase: boolean;
  /** Fixed band text when it does not alternate (unique, gem, waystone). */
  fixedLabel: string;
  /** Unique: name + base. */
  unique: { name: string; type: string } | null;
  /** The item is a Foil unique (shows the "Foil" chip). */
  foilItem?: boolean;
  /** Gem: gem name as base. */
  gem: string | null;
  baseType: string | null;
  /** Currency/fragment etc. (exchange market). */
  bulk: { id: string; text: string; image: string; group: string; stack: number } | null;
  filters: ItemFilterState;
  stats: StatFilter[];
  /** Rune sockets: total, already filled and empty; `augCategory` is the equipment type for the rune editor. */
  sockets: { total: number; empty: number };
  augCategory: string | null;
  /** Unidentified unique: possible names to choose from. */
  candidates: string[];
  /** Quality simulated in the editor (null = the item's) and the item's. */
  simQuality: number | null;
  itemQuality: number;
  /** How many item lines the site did not recognize. */
  unmatched: string[];
  /** Fixed range (tablets): exact/broad search does not touch the minimums. */
  fixedRange?: boolean;
  /** Twice corrupted item: modifiers do not enter the search by default (the price comes from the item type). */
  statsIgnored?: boolean;
  /** Active preset and whether the item allows the other (base with craft value). */
  preset: PricePreset;
  canBase: boolean;
  /** Dictionary (i18n) key of the reason; `reasonArg` goes in place of {cls}. */
  reason?: string;
  reasonArg?: string;
}
