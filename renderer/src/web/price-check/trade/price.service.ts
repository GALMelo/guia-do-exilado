import { Injectable, computed, inject, signal } from '@angular/core';
import { bridge } from '../../background/bridge';
import { ConfigService } from '../../background/config.service';
import { I18n } from '../../i18n/i18n';
import { PriceDataService } from './price-data.service';
import { buildExchangeQuery } from './pathofexile-bulk';
import { buildSearchQuery } from './pathofexile-trade';
import { type Listing, type PricePlan } from '../filters/interfaces';
import { toTip, type TipItem, type TradeItem } from './price-tip';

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

interface FetchedItem {
  id: string;
  gone?: boolean;
  listing: { whisper?: string; in_demand?: boolean; indexed: string; price?: { amount: number; currency: string }; fee?: number; account: { name: string; lastCharacterName?: string; online?: { status?: string } | null } };
  item: TradeItem & { properties?: { name: string; values: [string, number][] }[] };
}

interface ExchangeResult {
  listing: { indexed: string; offers: { exchange: { currency: string; amount: number }; item: { amount: number; stock: number } }[]; account: { name: string; lastCharacterName?: string; online?: { status?: string } | null } };
}

const NINJA_BASE = 'https://poe.ninja/poe2/economy';

/** Runs the check: search/listings on the trade site and poe.ninja reference. One query per player action. */
@Injectable({ providedIn: 'root' })
export class PriceService {
  private cfg = inject(ConfigService);
  private data = inject(PriceDataService);
  private i18n = inject(I18n);

  readonly league = signal('');
  /** Leagues available on the site (loaded when the player opens the window's selector). */
  readonly leagues = signal<{ id: string; text: string }[]>([]);
  /** The league was chosen automatically (poe.ninja's "current" one), not by the player. */
  readonly autoLeague = signal(false);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly retry = signal(0);
  readonly listings = signal<ListingRow[]>([]);
  readonly total = signal(0);
  readonly bulk = signal<BulkRow[]>([]);
  readonly reference = signal<NinjaRef | null>(null);
  readonly queryId = signal('');
  readonly searched = signal(false);
  /** Currencies (id → value in Divine) and poe.ninja rates. */
  private values = new Map<string, number>();
  /** Price (in Divine) of the distilled emotions, for the anoint cost; loaded only when an anointed item shows up. */
  readonly oilValues = signal<Record<string, number>>({});
  private rates: Record<string, number> = {};
  private token = 0;
  private leagueFromSetting = false;
  /** The saved league was already compared with the site list in this session. */
  private leagueChecked = false;
  private currencyReady: Promise<void> = Promise.resolve();

  /** How many Exalted are worth 1 Divine in the chosen core currency (to show small prices). */
  readonly core = computed(() => this.cfg.config().price.coreCurrency);

  /** Loads site data, league and exchange prices. Returns an error (or null). */
  async prepare(): Promise<string | null> {
    // Site data and league go together; the currency exchange loads in parallel with the search.
    const [err, lerr] = await Promise.all([this.data.load(), this.resolveLeague()]);
    if (err || lerr) return err || lerr;
    this.currencyReady = this.loadCurrency();
    return null;
  }

  private async resolveLeague(): Promise<string | null> {
    const wanted = this.cfg.config().price.league;
    if (this.league() && (!wanted || this.leagueChecked)) return null;
    const r = await bridge.price.leagues();
    if (r.ok) this.leagues.set(r.data.list);
    // The league was changed while the list was loading: starts over with the current choice.
    if (this.cfg.config().price.league !== wanted) return this.resolveLeague();
    if (wanted) {
      this.leagueChecked = true;
      // A saved league that no longer exists (ended) goes back to automatic. Offline, the saved one is kept,
      // and so is a private league "(PL12345)", which the public list never shows.
      if (!r.ok || !r.data.list.length || /\(PL\d+\)$/.test(wanted) || r.data.list.some((l) => l.id === wanted)) {
        this.league.set(wanted);
        this.autoLeague.set(false);
        return null;
      }
      this.leagueFromSetting = false;
      this.values.clear();
      this.cfg.patch('price', { league: '' });
    }
    if (!r.ok) return r.error;
    this.league.set(r.data.suggested);
    this.autoLeague.set(true);
    return null;
  }

  /** League selector of the window: lists the site leagues. */
  async loadLeagues(): Promise<void> {
    const r = await bridge.price.leagues();
    if (r.ok) this.leagues.set(r.data.list);
  }

  /** The player chose the league: it is saved in Settings and applies to the next checks. */
  pickLeague(id: string): void {
    if (!id || id === this.league()) return;
    // Whatever was on screen (or still on the way) belongs to the previous league.
    this.reset();
    this.league.set(id);
    this.autoLeague.set(false);
    this.leagueFromSetting = true;
    this.values.clear();
    this.rates = {};
    this.oilValues.set({});
    this.currencyReady = this.loadCurrency();
    this.cfg.patch('price', { league: id });
  }

  /** When the league is chosen again in Settings. */
  syncLeague(): void {
    const wanted = this.cfg.config().price.league;
    if (wanted && wanted !== this.league()) {
      this.league.set(wanted);
      this.autoLeague.set(false);
      this.values.clear();
    } else if (!wanted && this.leagueFromSetting) {
      // Went back to "Automatic": picks the current league again.
      this.league.set('');
      this.values.clear();
    }
    this.leagueFromSetting = !!wanted;
  }

  /** Clears results and errors of the previous check. */
  reset(): void {
    this.token++;
    this.busy.set(false);
    this.error.set(null);
    this.retry.set(0);
    this.listings.set([]);
    this.bulk.set([]);
    this.total.set(0);
    this.reference.set(null);
    this.queryId.set('');
    this.searched.set(false);
  }

  /** Asked on every check: the main process answers from memory unless the prices are old. */
  private async loadCurrency(): Promise<void> {
    const league = this.league();
    const r = await bridge.price.ninja(league, 'Currency');
    if (!r.ok || !r.data || league !== this.league()) return;
    this.rates = r.data.rates;
    for (const [id, l] of Object.entries(r.data.lines)) this.values.set(id, l.value);
    this.values.set(r.data.primary || 'divine', 1);
  }

  /** Price (in Divine) of runes and soul cores by name, from poe.ninja; used in the extraction value. */
  async loadAugmentPrices(): Promise<Map<string, number>> {
    const lg = this.league();
    const out = new Map<string, number>();
    for (const type of ['Runes', 'SoulCores']) {
      const r = await bridge.price.ninja(lg, type);
      if (!r.ok || !r.data) continue;
      for (const l of Object.values(r.data.lines)) out.set(l.name.toLowerCase(), l.value);
    }
    return out;
  }

  /** Price (in Divine) of each catalyst by the site id (poe.ninja, Breach type). */
  async loadCatalystPrices(): Promise<Map<string, number>> {
    const out = new Map<string, number>();
    const r = await bridge.price.ninja(this.league(), 'Breach');
    if (r.ok && r.data) for (const [id, l] of Object.entries(r.data.lines)) out.set(id, l.value);
    return out;
  }

  async loadOils(): Promise<void> {
    const lg = this.league();
    if (!lg) return;
    const r = await bridge.price.ninja(lg, 'Delirium');
    if (!r.ok || !r.data || lg !== this.league()) return;
    const out: Record<string, number> = {};
    for (const [id, l] of Object.entries(r.data.lines)) out[id] = l.value;
    this.oilValues.set(out);
  }

  /** Value of `amount` units of currency `id`, in Divine. */
  toDiv(id: string, amount: number): number | null {
    const v = this.values.get(id);
    return v === undefined ? null : v * amount;
  }

  /** Value in a readable unit (Divine, or the core currency for small values): number, currency id and name. */
  parts(div: number | null | undefined): { n: string; id: string; text: string } {
    const core = this.core();
    const perDiv = this.rates[core];
    const useDiv = div == null || div >= 0.8 || !perDiv;
    const id = useDiv ? 'divine' : core;
    const v = div == null ? 0 : useDiv ? div : div * perDiv;
    return { n: div == null ? '—' : this.num(v), id, text: this.data.currency(id)?.text ?? id };
  }

  /** Image of a currency by the site id. */
  image(id: string): string {
    return this.data.currency(id)?.image ?? '';
  }

  /** "1,5 div" or "420 ex": the most readable unit, in the chosen core currency. */
  format(div: number | null | undefined): string {
    if (div == null) return '—';
    const core = this.core();
    const perDiv = this.rates[core];
    if (div >= 0.8 || !perDiv) return `${this.num(div)} div`;
    return `${this.num(div * perDiv)} ${core === 'exalted' ? 'ex' : 'c'}`;
  }

  num(n: number): string {
    const r = n >= 100 ? Math.round(n) : n >= 10 ? Math.round(n * 10) / 10 : Math.round(n * 100) / 100;
    return r.toLocaleString(this.i18n.lang() === 'en' ? 'en-US' : 'pt-BR');
  }

  private ago(iso: string): string {
    const ms = Date.now() - new Date(iso).getTime();
    const rtf = new Intl.RelativeTimeFormat(this.i18n.lang() === 'en' ? 'en' : 'pt-BR', { numeric: 'auto', style: 'short' });
    const min = Math.round(ms / 60000);
    if (min < 60) return rtf.format(-Math.max(min, 0), 'minute');
    if (min < 60 * 24) return rtf.format(-Math.round(min / 60), 'hour');
    const days = Math.round(min / 1440);
    if (days < 30) return rtf.format(-days, 'day');
    return rtf.format(-Math.floor(days / 30), 'month');
  }

  private status(a: { online?: { status?: string } | null }): 'online' | 'afk' | 'offline' {
    return a.online ? (a.online.status === 'afk' ? 'afk' : 'online') : 'offline';
  }

  private fail(message: string, retry = 0): void {
    this.error.set(message);
    this.retry.set(retry);
  }

  /**
   * Price fixing warning (EE2): with many listings and few in common currencies, the prices are probably jokes/fixed
   * in cheap currencies; the player can filter only Exalted/Divine.
   */
  readonly likelyFixed = computed(() => {
    const rows = this.listings();
    if (rows.length <= 15) return false;
    const common = rows.filter((r) => /chaos|exalted|divine/i.test(r.currency) || (/^(aug|regal|transmute)$/i.test(r.currency) && r.amount < 30));
    return common.length < 5;
  });

  /** Whispers the seller: sends the site's ready-made message to the game chat (one message per click). */
  whisper(row: ListingRow): void {
    if (row.whisper) bridge.price.whisper(row.whisper);
  }

  /** Link to open the same search on the trade site. */
  tradeUrl(): string {
    const id = this.queryId();
    return id ? `https://www.pathofexile.com/trade2/search/poe2/${encodeURIComponent(this.league())}/${id}` : '';
  }

  /** Runs the plan query (item search or exchange). */
  async run(plan: PricePlan, listing: Listing): Promise<void> {
    const my = ++this.token;
    this.busy.set(true);
    this.error.set(null);
    this.retry.set(0);
    this.listings.set([]);
    this.bulk.set([]);
    this.total.set(0);
    this.reference.set(null);
    this.queryId.set('');
    try {
      if (plan.mode === 'bulk' && plan.bulk) await this.runBulk(plan, listing, my);
      else if (plan.mode === 'search') await this.runSearch(plan, listing, my);
      if (my === this.token) this.searched.set(true);
    } finally {
      if (my === this.token) this.busy.set(false);
    }
  }

  private async runSearch(plan: PricePlan, listing: Listing, my: number): Promise<void> {
    const league = this.league();
    let s = await bridge.price.search(league, buildSearchQuery(plan, listing));
    // The site refuses searches with many filters (each "special OR normal" group counts as 2): tries again without those groups.
    if (!s.ok && /too complex/i.test(s.error) && plan.stats.some((x) => (x.enabled && x.anyOrigin && x.alt) || (!x.enabled && x.kind === 'stat'))) s = await bridge.price.search(league, buildSearchQuery(plan, listing, undefined, true));
    if (my !== this.token) return;
    if (!s.ok) return this.fail(s.error, s.retry);
    this.total.set(s.data.total);
    this.queryId.set(s.data.id);
    await this.currencyReady;
    // Like Exiled Exchange 2: the first two pages (10 + 10 listings) go together; the list shows as soon as the first arrives.
    const pages = [s.data.result.slice(0, 10), s.data.result.slice(10, 20)].filter((p) => p.length);
    const done: ListingRow[][] = [];
    await Promise.all(
      pages.map(async (ids, i) => {
        const f = await bridge.price.fetch(ids, s.data.id);
        if (my !== this.token) return;
        if (!f.ok) {
          if (i === 0) this.fail(f.error, f.retry);
          return;
        }
        done[i] = this.toRows(f.data as FetchedItem[]);
        this.listings.set(this.group(([] as ListingRow[]).concat(...done.filter(Boolean))));
      }),
    );
  }

  /**
   * Whisper built in the game format, for when the site does not send the ready-made text (some listings come without it).
   * Needs the character name; without it there is no one to whisper.
   */
  private buildWhisper(r: FetchedItem, price: { amount: number; currency: string } | undefined, currencyText: string | undefined): string {
    const ign = r.listing.account.lastCharacterName;
    const name = r.item.name || r.item.typeLine || r.item.baseType;
    if (!ign || !name) return '';
    const cost = price ? ` listed for ${price.amount} ${currencyText ?? price.currency}` : '';
    return `@${ign} Hi, I would like to buy your ${name}${cost} in ${this.league()}`;
  }

  private toRows(items: FetchedItem[]): ListingRow[] {
    const mine = this.cfg.config().price.accountName.trim().toLowerCase();
    return items.map((r) => {
      const price = r.listing.price;
      const cur = price ? this.data.currency(price.currency) : undefined;
      const prop = (name: string) => r.item.properties?.find((p) => p.name === name)?.values?.[0]?.[0];
      const num = (v: string | undefined) => (v ? Number(/-?\d+/.exec(v)?.[0]) || null : null);
      return {
        id: r.id,
        amount: price?.amount ?? 0,
        currency: price?.currency ?? '',
        currencyText: cur?.text ?? price?.currency ?? '—',
        image: cur?.image ?? '',
        div: price ? this.toDiv(price.currency, price.amount) : null,
        ago: this.ago(r.listing.indexed),
        agoFull: new Date(r.listing.indexed).toLocaleString(this.i18n.lang() === 'en' ? 'en-US' : 'pt-BR'),
        status: this.status(r.listing.account),
        instant: r.listing.fee != null,
        account: r.listing.account.name,
        ign: r.listing.account.lastCharacterName ?? '',
        ilvl: r.item.ilvl ?? null,
        level: num(prop('Level')),
        quality: num(prop('Quality')),
        corrupted: !!r.item.corrupted,
        count: 1,
        dps: typeof r.item.extended?.dps === 'number' ? r.item.extended.dps : null,
        tip: toTip(r.item),
        mine: !!mine && r.listing.account.name.toLowerCase() === mine,
        gone: !!r.gone,
        demand: !!r.listing.in_demand,
        whisper: typeof r.listing.whisper === 'string' && r.listing.whisper ? r.listing.whisper : this.buildWhisper(r, price, cur?.text),
      };
    });
  }

  /** Merges repeated listings of the same seller at the same price. */
  private group(rows: ListingRow[]): ListingRow[] {
    const out: ListingRow[] = [];
    for (const r of rows) {
      const same = out.find((o) => o.account === r.account && o.currency === r.currency && o.amount === r.amount);
      if (same) same.count++;
      else out.push({ ...r });
    }
    return out;
  }

  private async runBulk(plan: PricePlan, listing: Listing, my: number): Promise<void> {
    const league = this.league();
    const item = plan.bulk!;
    const core = this.cfg.config().price.coreCurrency;
    const have = [core, 'divine', 'chaos'].filter((h, i, a) => a.indexOf(h) === i && h !== item.id);
    // poe.ninja reference (aggregated market price).
    void this.loadNinja(plan, my);
    const r = await bridge.price.exchange(league, buildExchangeQuery(item.id, have, listing));
    if (my !== this.token) return;
    if (!r.ok) return this.fail(r.error, r.retry);
    this.total.set(r.data.total);
    this.queryId.set(r.data.id);
    const rows: BulkRow[] = [];
    for (const raw of r.data.result as ExchangeResult[]) {
      const offer = raw.listing.offers?.[0];
      if (!offer || !offer.item.amount) continue;
      const cur = this.data.currency(offer.exchange.currency);
      const rate = offer.exchange.amount / offer.item.amount;
      rows.push({
        have: offer.exchange.currency,
        haveText: cur?.text ?? offer.exchange.currency,
        image: cur?.image ?? '',
        rate,
        lot: offer.item.amount,
        lotPay: offer.exchange.amount,
        stock: offer.item.stock,
        ago: this.ago(raw.listing.indexed),
        agoFull: new Date(raw.listing.indexed).toLocaleString(this.i18n.lang() === 'en' ? 'en-US' : 'pt-BR'),
        status: this.status(raw.listing.account),
        account: raw.listing.account.name,
        ign: raw.listing.account.lastCharacterName ?? '',
        div: this.toDiv(offer.exchange.currency, rate),
      });
    }
    // Cheapest first (in Divine; without a known value goes to the end).
    rows.sort((a, b) => (a.div ?? Infinity) - (b.div ?? Infinity));
    this.bulk.set(rows.slice(0, 60));
  }

  private async loadNinja(plan: PricePlan, my: number): Promise<void> {
    const item = plan.bulk!;
    const r = await bridge.price.ninja(this.league(), item.group);
    if (my !== this.token || !r.ok || !r.data) return;
    const line = r.data.lines[item.id];
    if (!line) return;
    // Only the Currency page has a known address; for the other types the button has no link.
    const url = item.group === 'Currency' ? `${NINJA_BASE}/${this.league().toLowerCase().replace(/\s+/g, '')}/currency/${line.detailsId}` : '';
    const sorted = Object.entries(r.data.lines)
      .filter(([, l]) => l.value > 0)
      .sort((a, b) => a[1].value - b[1].value);
    const at = sorted.findIndex(([id]) => id === item.id);
    const near = at < 0 ? [] : [...sorted.slice(Math.max(0, at - 2), at), ...sorted.slice(at + 1, at + 3)];
    const related = near.map(([, l]) => ({ name: l.name, div: l.value, change: l.change, image: l.image ? (l.image.startsWith('http') ? l.image : 'https://web.poecdn.com' + l.image) : '' }));
    this.reference.set({ name: line.name, div: line.value, change: line.change, volume: line.volume, url, spark: line.spark ?? [], related });
  }
}
