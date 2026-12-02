import { Injectable, computed, inject, signal } from '@angular/core';
import { bridge } from '../bridge';
import { ConfigService } from '../config.service';
import { I18n } from '../i18n/i18n';
import { PriceDataService } from './price-data.service';
import { buildExchangeQuery, buildSearchQuery, type Listing, type PricePlan } from './price-build';
import { toTip, type TipItem, type TradeItem } from './price-tip';

export interface ListingRow {
  id: string;
  amount: number;
  currency: string;
  currencyText: string;
  image: string;
  /** Valor em Divine (para ordenar/comparar), se o poe.ninja conhece a moeda. */
  div: number | null;
  ago: string;
  /** Data e hora exatas (dica ao passar o mouse). */
  agoFull: string;
  status: 'online' | 'afk' | 'offline';
  instant: boolean;
  account: string;
  ign: string;
  ilvl: number | null;
  level: number | null;
  quality: number | null;
  corrupted: boolean;
  /** Quantos anúncios parecidos do mesmo vendedor foram agrupados. */
  count: number;
  /** DPS total da arma (o site calcula). */
  dps: number | null;
  /** Prévia do item (janela ao passar o mouse). */
  tip: TipItem | null;
  /** Anúncio da própria conta (nome da conta nas configurações). */
  mine: boolean;
  /** O site marca o anúncio como já vendido/retirado. */
  gone: boolean;
  /** O site marca o item como muito procurado. */
  demand: boolean;
  /** Mensagem de sussurro pronta, fornecida pelo site ('@vendedor Hi, I would like to buy...'). */
  whisper: string;
}

export interface BulkRow {
  have: string;
  haveText: string;
  image: string;
  /** Quanto da moeda do comprador por 1 unidade do item. */
  rate: number;
  /** Lote do anúncio: o vendedor troca `lot` itens por `lotPay` da moeda do comprador (ex.: 10 divine por 60 chaos). */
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
  /** Pontos dos últimos 7 dias (poe.ninja), do mais antigo ao mais recente. */
  spark: number[];
  /** Itens parecidos em valor, do mesmo tipo (poe.ninja). */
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

/** Executa a checagem: busca/anúncios no site de trade e referência do poe.ninja. Uma consulta por ação do jogador. */
@Injectable({ providedIn: 'root' })
export class PriceService {
  private cfg = inject(ConfigService);
  private data = inject(PriceDataService);
  private i18n = inject(I18n);

  readonly league = signal('');
  /** Ligas disponíveis no site (carrega quando o jogador abre o seletor da janela). */
  readonly leagues = signal<{ id: string; text: string }[]>([]);
  /** A liga foi escolhida sozinha (a "atual" do poe.ninja), não pelo jogador. */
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
  /** Moedas (id → valor em Divine) e taxas do poe.ninja. */
  private values = new Map<string, number>();
  /** Preço (em Divine) das emoções destiladas, para o custo da unção; carregado só quando um item com unção aparece. */
  readonly oilValues = signal<Record<string, number>>({});
  private oilLeague = '';
  private rates: Record<string, number> = {};
  private token = 0;
  private leagueFromSetting = false;
  private currencyReady: Promise<void> = Promise.resolve();

  /** Quantos Exalted valem 1 Divine na moeda núcleo escolhida (para mostrar preços pequenos). */
  readonly core = computed(() => this.cfg.config().price.coreCurrency);

  /** Carrega dados do site, liga e preços de câmbio. Devolve erro (ou null). */
  async prepare(): Promise<string | null> {
    // Dados do site e liga saem juntos; o câmbio de moedas carrega em paralelo com a busca.
    const [err, lerr] = await Promise.all([this.data.load(), this.resolveLeague()]);
    if (err || lerr) return err || lerr;
    this.currencyReady = this.loadCurrency();
    return null;
  }

  private async resolveLeague(): Promise<string | null> {
    if (this.league()) return null;
    const wanted = this.cfg.config().price.league;
    if (wanted) {
      this.league.set(wanted);
      this.autoLeague.set(false);
      return null;
    }
    const r = await bridge.price.leagues();
    if (!r.ok) return r.error;
    this.leagues.set(r.data.list);
    this.league.set(r.data.suggested);
    this.autoLeague.set(true);
    return null;
  }

  /** Seletor de liga da janela: lista as ligas do site. */
  async loadLeagues(): Promise<void> {
    if (this.leagues().length) return;
    const r = await bridge.price.leagues();
    if (r.ok) this.leagues.set(r.data.list);
  }

  /** O jogador escolheu a liga: fica salva em Configurações e vale para as próximas checagens. */
  pickLeague(id: string): void {
    if (!id || id === this.league()) return;
    this.league.set(id);
    this.autoLeague.set(false);
    this.leagueFromSetting = true;
    this.values.clear();
    this.cfg.patch('price', { league: id });
  }

  /** Quando a liga é escolhida de novo em Configurações. */
  syncLeague(): void {
    const wanted = this.cfg.config().price.league;
    if (wanted && wanted !== this.league()) {
      this.league.set(wanted);
      this.autoLeague.set(false);
      this.values.clear();
    } else if (!wanted && this.leagueFromSetting) {
      // Voltou para "Automática": escolhe de novo a liga corrente.
      this.league.set('');
      this.values.clear();
    }
    this.leagueFromSetting = !!wanted;
  }

  /** Limpa resultados e erros da checagem anterior. */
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

  private async loadCurrency(): Promise<void> {
    if (this.values.size) return;
    const r = await bridge.price.ninja(this.league(), 'Currency');
    if (!r.ok || !r.data) return;
    this.rates = r.data.rates;
    for (const [id, l] of Object.entries(r.data.lines)) this.values.set(id, l.value);
    this.values.set(r.data.primary || 'divine', 1);
  }

  /** Preço (em Divine) de runas e núcleos d'alma pelo nome, do poe.ninja; usado no valor de extração. */
  private augmentPrices: Promise<Map<string, number>> | null = null;
  private augmentLeague = '';

  loadAugmentPrices(): Promise<Map<string, number>> {
    const lg = this.league();
    if (!this.augmentPrices || this.augmentLeague !== lg) {
      this.augmentLeague = lg;
      this.augmentPrices = (async () => {
        const out = new Map<string, number>();
        for (const type of ['Runes', 'SoulCores']) {
          const r = await bridge.price.ninja(lg, type);
          if (!r.ok || !r.data) continue;
          for (const l of Object.values(r.data.lines)) out.set(l.name.toLowerCase(), l.value);
        }
        return out;
      })();
    }
    return this.augmentPrices;
  }

  /** Preço (em Divine) de cada catalisador pelo id do site (poe.ninja, tipo Breach). */
  private catalystPrices: Promise<Map<string, number>> | null = null;
  private catalystLeague = '';

  loadCatalystPrices(): Promise<Map<string, number>> {
    const lg = this.league();
    if (!this.catalystPrices || this.catalystLeague !== lg) {
      this.catalystLeague = lg;
      this.catalystPrices = (async () => {
        const out = new Map<string, number>();
        const r = await bridge.price.ninja(lg, 'Breach');
        if (r.ok && r.data) for (const [id, l] of Object.entries(r.data.lines)) out.set(id, l.value);
        return out;
      })();
    }
    return this.catalystPrices;
  }

  async loadOils(): Promise<void> {
    const lg = this.league();
    if (!lg || this.oilLeague === lg) return;
    this.oilLeague = lg;
    const r = await bridge.price.ninja(lg, 'Delirium');
    if (!r.ok || !r.data) {
      this.oilLeague = '';
      return;
    }
    const out: Record<string, number> = {};
    for (const [id, l] of Object.entries(r.data.lines)) out[id] = l.value;
    this.oilValues.set(out);
  }

  /** Valor de `amount` unidades da moeda `id`, em Divine. */
  toDiv(id: string, amount: number): number | null {
    const v = this.values.get(id);
    return v === undefined ? null : v * amount;
  }

  /** Valor numa unidade legível (Divine, ou a moeda núcleo para valores pequenos): número, id da moeda e nome. */
  parts(div: number | null | undefined): { n: string; id: string; text: string } {
    const core = this.core();
    const perDiv = this.rates[core];
    const useDiv = div == null || div >= 0.8 || !perDiv;
    const id = useDiv ? 'divine' : core;
    const v = div == null ? 0 : useDiv ? div : div * perDiv;
    return { n: div == null ? '—' : this.num(v), id, text: this.data.currency(id)?.text ?? id };
  }

  /** Imagem de uma moeda pelo id do site. */
  image(id: string): string {
    return this.data.currency(id)?.image ?? '';
  }

  /** "1,5 div" ou "420 ex": a unidade mais legível, na moeda núcleo escolhida. */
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
   * Aviso de preço fixado (EE2): com muitos anúncios e poucos em moedas comuns, os preços provavelmente são de brincadeira/fixados
   * em moedas baratas; o jogador pode filtrar só Exalted/Divine.
   */
  readonly likelyFixed = computed(() => {
    const rows = this.listings();
    if (rows.length <= 15) return false;
    const common = rows.filter((r) => /chaos|exalted|divine/i.test(r.currency) || (/^(aug|regal|transmute)$/i.test(r.currency) && r.amount < 30));
    return common.length < 5;
  });

  /** Sussurra ao vendedor: manda a mensagem pronta do site para o chat do jogo (uma mensagem por clique). */
  whisper(row: ListingRow): void {
    if (row.whisper) bridge.price.whisper(row.whisper);
  }

  /** Link para abrir a mesma busca no site de trade. */
  tradeUrl(): string {
    const id = this.queryId();
    return id ? `https://www.pathofexile.com/trade2/search/poe2/${encodeURIComponent(this.league())}/${id}` : '';
  }

  /** Executa a consulta do plano (busca de itens ou câmbio). */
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
      this.searched.set(true);
    } finally {
      if (my === this.token) this.busy.set(false);
    }
  }

  private async runSearch(plan: PricePlan, listing: Listing, my: number): Promise<void> {
    const league = this.league();
    let s = await bridge.price.search(league, buildSearchQuery(plan, listing));
    // O site recusa buscas com muitos filtros (cada grupo "especial OU normal" vale 2): tenta de novo sem esses grupos.
    if (!s.ok && /too complex/i.test(s.error) && plan.stats.some((x) => (x.enabled && x.anyOrigin && x.alt) || (!x.enabled && x.kind === 'stat'))) s = await bridge.price.search(league, buildSearchQuery(plan, listing, undefined, true));
    if (my !== this.token) return;
    if (!s.ok) return this.fail(s.error, s.retry);
    this.total.set(s.data.total);
    this.queryId.set(s.data.id);
    await this.currencyReady;
    // Como o Exiled Exchange 2: as duas primeiras páginas (10 + 10 anúncios) saem juntas; a lista aparece assim que a primeira chega.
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
   * Sussurro montado no formato do jogo, para quando o site não manda o texto pronto (alguns anúncios vêm sem ele).
   * Precisa do nome do personagem; sem ele não há para quem sussurrar.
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

  /** Junta anúncios repetidos do mesmo vendedor pelo mesmo preço. */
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
    // Referência do poe.ninja (preço de mercado agregado).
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
    // Mais barato primeiro (em Divine; sem valor conhecido vai para o fim).
    rows.sort((a, b) => (a.div ?? Infinity) - (b.div ?? Infinity));
    this.bulk.set(rows.slice(0, 60));
  }

  private async loadNinja(plan: PricePlan, my: number): Promise<void> {
    const item = plan.bulk!;
    const r = await bridge.price.ninja(this.league(), item.group);
    if (my !== this.token || !r.ok || !r.data) return;
    const line = r.data.lines[item.id];
    if (!line) return;
    // Só a página de Currency tem endereço conhecido; nos outros tipos o botão fica sem link.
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
