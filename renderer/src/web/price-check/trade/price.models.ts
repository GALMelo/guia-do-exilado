// Rows and references shown by the price window (built by price.service.ts and listing-rows.ts).
import type { TipItem, TradeItem } from './price-tip';

export interface ListingRow {
  id: string;
  amount: number;
  currency: string;
  currencyText: string;
  image: string;
  /** Value in Divine (to sort/compare), if poe.ninja knows the currency. */
  div: number | null;
  ago: string;
  /** Exact date and time (hover tooltip). */
  agoFull: string;
  status: 'online' | 'afk' | 'offline';
  instant: boolean;
  account: string;
  ign: string;
  ilvl: number | null;
  level: number | null;
  quality: number | null;
  corrupted: boolean;
  /** How many similar listings of the same seller were grouped. */
  count: number;
  /** Total DPS of the weapon (the site computes it). */
  dps: number | null;
  /** Item preview (window on hover). */
  tip: TipItem | null;
  /** Listing of the player's own account (account name in settings). */
  mine: boolean;
  /** The site marks the listing as already sold/removed. */
  gone: boolean;
  /** The site marks the item as in high demand. */
  demand: boolean;
  /** Ready-made whisper message, provided by the site ('@seller Hi, I would like to buy...'). */
  whisper: string;
}

export interface BulkRow {
  have: string;
  haveText: string;
  image: string;
  /** How much of the buyer's currency per 1 unit of the item. */
  rate: number;
  /** Listing lot: the seller trades `lot` items for `lotPay` of the buyer's currency (e.g. 10 divine for 60 chaos). */
  lot: number;
  lotPay: number;
  stock: number;
  ago: string;
  agoFull: string;
  status: 'online' | 'afk' | 'offline';
  account: string;
  ign: string;
  div: number | null;
}

export interface NinjaRef {
  name: string;
  div: number;
  change: number | null;
  volume: number | null;
  url: string;
  /** Points of the last 7 days (poe.ninja), oldest to newest. */
  spark: number[];
  /** Items similar in value, of the same type (poe.ninja). */
  related: { name: string; div: number; change: number | null; image: string }[];
}

export interface FetchedItem {
  id: string;
  gone?: boolean;
  listing: { whisper?: string; in_demand?: boolean; indexed: string; price?: { amount: number; currency: string }; fee?: number; account: { name: string; lastCharacterName?: string; online?: { status?: string } | null } };
  item: TradeItem & { properties?: { name: string; values: [string, number][] }[] };
}

export interface ExchangeResult {
  listing: { indexed: string; offers: { exchange: { currency: string; amount: number }; item: { amount: number; stock: number } }[]; account: { name: string; lastCharacterName?: string; online?: { status?: string } | null } };
}
