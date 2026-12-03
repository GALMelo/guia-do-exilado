'use strict';
/**
 * Price check: access to the GGG trade site and poe.ninja (only the main process talks to the network).
 *
 * Follows the Exiled Exchange 2 model (MIT): public trade site query, one request per player action,
 * rate limits read from the `X-Rate-Limit-*` headers (if the wait exceeds 1.5 s it does not queue: it warns),
 * 5 minute cache for searches and a closed list of hosts. Nothing from the game is sent, only the item search query.
 */
const { app, net } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const GGG = 'https://www.pathofexile.com';
const NINJA = 'https://poe.ninja';
/** Only these hosts are accessed. */
const ALLOWED_HOSTS = new Set(['www.pathofexile.com', 'br.pathofexile.com', 'poe.ninja']);
/** Portuguese trade site: only the modifier list, to translate items copied from a Portuguese client. */
const GGG_PT = 'https://br.pathofexile.com';
const MAX_WAIT_MS = 1500;
/** Longest wait for one answer of the trade site or poe.ninja. */
const REQUEST_TIMEOUT_MS = 15000;
const CACHE_TTL_MS = 5 * 60 * 1000;
/** poe.ninja prices stay in memory only. Same rhythm as Awakened PoE Trade: checked every 4 min, downloaded
 *  again after 31 min and only for what was used in the last 20 min. */
const PRICE_CHECK_MS = 4 * 60 * 1000;
const PRICE_AGE_MS = 31 * 60 * 1000;
const PRICE_INTEREST_MS = 20 * 60 * 1000;
const DATA_TTL_MS = 12 * 60 * 60 * 1000;
/** poe.ninja types that have exchange prices (the trade "static" group id has the same name). */
const NINJA_TYPES = new Set(['Currency', 'Fragments', 'Abyss', 'UncutGems', 'LineageSupportGems', 'Essences', 'SoulCores', 'Idols', 'Runes', 'Ritual', 'Expedition', 'Delirium', 'Breach']);

const { tr } = require('../app/lang.cjs');

class TradeError extends Error {
  constructor(message, extra = {}) {
    super(message);
    Object.assign(this, extra);
  }
}

/**
 * Limits of a request family (search, fetch, exchange). Like the RateLimiter of Exiled Exchange 2,
 * each rule has its OWN request list: a single list made requests the server already counted
 * in a long window (6 h) look like requests made "now" in the short windows, blocking for minutes.
 */
class RateGate {
  constructor(rules) {
    this.rules = rules.map((r) => ({ max: r.max, period: r.period, hits: [] })); // the server corrects it on every response
    this.blockedUntil = 0;
  }

  prune(r, now) {
    r.hits = r.hits.filter((t) => now - t < r.period * 1000);
  }

  /** How many ms until one more request can be sent. */
  waitMs() {
    const now = Date.now();
    let wait = Math.max(0, this.blockedUntil - now);
    for (const r of this.rules) {
      this.prune(r, now);
      if (r.hits.length >= r.max) wait = Math.max(wait, r.hits[r.hits.length - r.max] + r.period * 1000 - now);
    }
    return wait;
  }

  record() {
    const now = Date.now();
    for (const r of this.rules) r.hits.push(now);
  }

  /** Adjusts limits and counts to what the server reported (e.g. "5:10:60,15:60:300" and the state "1:10:0,1:60:0"). */
  sync(headers) {
    const names = (headers.get('x-rate-limit-rules') || '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
    if (!names.length) return;
    const old = new Map(this.rules.map((r) => [`${r.max}:${r.period}`, r]));
    const next = [];
    const now = Date.now();
    for (const n of names) {
      const limits = (headers.get('x-rate-limit-' + n) || '').split(',');
      const states = (headers.get('x-rate-limit-' + n + '-state') || '').split(',');
      limits.forEach((part, i) => {
        const [max, period] = part.split(':').map(Number);
        if (!(max > 0 && period > 0)) return;
        // 1 s of slack in the window for the clock difference between us and the server.
        const key = `${max}:${period + 1}`;
        const r = old.get(key) ?? { max, period: period + 1, hits: [] };
        next.push(r);
        this.prune(r, now);
        const [hits, , restricted] = (states[i] || '').split(':').map(Number);
        // The server also counts requests from other programs on the same network: add the missing ones to this rule only.
        for (let k = r.hits.length; k < (hits || 0); k++) r.hits.push(now);
        if (restricted > 0) this.blockedUntil = Math.max(this.blockedUntil, now + restricted * 1000);
      });
    }
    if (next.length) this.rules = next;
  }
}

class TradeClient {
  constructor(log = () => {}) {
    this.log = log;
    this.gates = {
      search: new RateGate([{ max: 5, period: 10 }, { max: 15, period: 60 }]),
      fetch: new RateGate([{ max: 12, period: 4 }, { max: 16, period: 12 }]),
      exchange: new RateGate([{ max: 5, period: 15 }, { max: 10, period: 90 }]),
    };
    this.cache = new Map();
    /** poe.ninja prices by league and type: { value, interest, loading }. */
    this.prices = new Map();
    this.priceTimer = null;
    /** Leagues, kept for the whole session. */
    this.leagueList = null;
    this.dataDir = path.join(app.getPath('userData'), 'price-data');
  }

  userAgent() {
    const base = (app.userAgentFallback || '').replace(/\s+Electron\/\S+/i, '').replace(/\s+guia-do-exilado\/\S+/i, '');
    return `${base} GuiaDoExilado/${app.getVersion()}`.trim();
  }

  cached(key, ttl) {
    const hit = this.cache.get(key);
    return hit && Date.now() - hit.at < ttl ? hit.value : undefined;
  }

  remember(key, value) {
    this.cache.set(key, { at: Date.now(), value });
    if (this.cache.size > 300) this.cache.delete(this.cache.keys().next().value);
    return value;
  }

  async http(url, { method = 'GET', body, gate, fresh } = {}) {
    const host = new URL(url).host;
    if (!ALLOWED_HOSTS.has(host)) throw new TradeError(tr('Host não permitido', 'Host not allowed'));
    const g = gate ? this.gates[gate] : null;
    if (g) {
      // Asks again after sleeping: another request waiting at the same time may have taken the free slot.
      let waited = 0;
      for (let wait = g.waitMs(); wait > 0; wait = g.waitMs()) {
        // Like Exiled Exchange 2: does not queue when the wait is long; warns the player.
        if (waited + wait > MAX_WAIT_MS) throw new TradeError(tr(`Aguarde ${Math.ceil(wait / 1000)} s para pesquisar de novo.`, `Wait ${Math.ceil(wait / 1000)} s before searching again.`), { retry: Math.ceil(wait / 1000) });
        await new Promise((r) => setTimeout(r, wait));
        waited += wait;
      }
      g.record(); // right after the check, with no await in between
    }
    let res;
    const t0 = Date.now();
    try {
      res = await net.fetch(url, {
        method,
        headers: { Accept: 'application/json', 'User-Agent': this.userAgent(), ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
        // `fresh`: do not accept a copy still kept by the browser engine.
        ...(fresh ? { cache: 'no-cache' } : {}),
        // A stalled answer must not leave the price window waiting forever (covers reading the body too).
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (err) {
      throw new TradeError(tr('Sem conexão com o site de trade.', 'No connection to the trade site.'), { network: true, detail: String(err && err.message) });
    }
    this.log('preço: pedido', { path: new URL(url).pathname.slice(0, 40), ms: Date.now() - t0, status: res.status });
    if (g) g.sync(res.headers);
    if (res.status === 429) {
      const retry = Number(res.headers.get('retry-after')) || 10;
      if (g) g.blockedUntil = Date.now() + retry * 1000;
      throw new TradeError(tr(`Limite de pesquisas atingido. Aguarde ${retry} s.`, `Search limit reached. Wait ${retry} s.`), { retry });
    }
    let text = '';
    try {
      text = await res.text();
    } catch (err) {
      throw new TradeError(tr('Sem conexão com o site de trade.', 'No connection to the trade site.'), { network: true, detail: String(err && err.message) });
    }
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      /* response that is not JSON (e.g. a Cloudflare page) */
    }
    if (!res.ok || json === null) {
      const msg = json?.error?.message || (res.status === 403 ? tr('O site de trade recusou o acesso (403).', 'The trade site refused access (403).') : tr(`Resposta inesperada do site (${res.status}).`, `Unexpected response from the site (${res.status}).`));
      throw new TradeError(msg, { status: res.status });
    }
    if (json.error) throw new TradeError(json.error.message || tr('Erro do site de trade.', 'Trade site error.'), { code: json.error.code });
    return json;
  }

  /* ---------------------------------------------------------------- */

  /** Asked once per session, like Awakened PoE Trade; `force` (refresh button) asks again. */
  async leagues(force = false) {
    if (this.leagueList && !force) return this.leagueList;
    // Both requests go out together (poe.ninja tells which league is current).
    const [j, st] = await Promise.all([this.http(`${GGG}/api/trade2/data/leagues`, { fresh: force }), this.http(`${NINJA}/poe2/api/data/index-state`, { fresh: force }).catch((err) => { this.log('liga: index-state falhou, liga adivinhada', { msg: err.message }); return null; })]);
    const list = (j.result || []).map((l) => ({ id: l.id, text: l.text || l.id }));
    let suggested = '';
    try {
      const cur = (st?.economyLeagues || []).find((l) => l.indexed && !l.hardcore && l.name !== 'Standard' && list.some((x) => x.id === l.name));
      suggested = cur?.name || '';
    } catch {
      /* without poe.ninja, use the first item that is neither Standard nor Hardcore */
    }
    if (!suggested) suggested = list.find((l) => !/^(HC |Hardcore|Standard|SSF)/i.test(l.id))?.id || list[0]?.id || 'Standard';
    const result = { list, suggested };
    // An incomplete answer (poe.ninja down) is not kept: the next call tries again.
    if (list.length && st) this.leagueList = result;
    return result;
  }

  /** Loads data, league and exchange prices before first use (failures here do not matter). */
  async warmUp(league, pt = false) {
    // Players with the game in Portuguese: have the translation ready (the first request to the br site takes a few seconds).
    if (pt) void this.statsPt().catch(() => null);
    const [, l] = await Promise.allSettled([this.data(), this.leagues()]);
    const id = league || (l.status === 'fulfilled' ? l.value.suggested : '');
    if (id) await this.ninja(id, 'Currency').catch(() => null);
  }

  /** Site data (stats, items, static) in English: cached on disk for 12 h. */
  async data() {
    const mem = this.cached('data', DATA_TTL_MS);
    if (mem) return mem;
    const file = path.join(this.dataDir, 'trade-data-en.json');
    try {
      const st = fs.statSync(file);
      if (Date.now() - st.mtimeMs < DATA_TTL_MS) return this.remember('data', JSON.parse(fs.readFileSync(file, 'utf8')));
    } catch {
      /* no disk cache */
    }
    let stats, items, stat;
    try {
      [stats, items, stat] = await Promise.all([this.http(`${GGG}/api/trade2/data/stats`), this.http(`${GGG}/api/trade2/data/items`), this.http(`${GGG}/api/trade2/data/static`)]);
    } catch (err) {
      // Site down: an old copy on disk is better than nothing (it is asked again next time).
      try {
        const old = JSON.parse(fs.readFileSync(file, 'utf8'));
        this.log('preço: dados do site antigos (site falhou)', { msg: err.message });
        return old;
      } catch {
        throw err;
      }
    }
    const data = { stats: stats.result, items: items.result, static: stat.result, at: Date.now() };
    try {
      fs.mkdirSync(this.dataDir, { recursive: true });
      fs.writeFileSync(file, JSON.stringify(data));
    } catch {
      /* just not saved to disk */
    }
    return this.remember('data', data);
  }

  /** Modifiers from the Portuguese (br) site: link the Portuguese text to the id, the same in both languages. Cached on disk for 12 h. */
  async statsPt() {
    const mem = this.cached('data-pt', DATA_TTL_MS);
    if (mem) return mem;
    const file = path.join(this.dataDir, 'trade-data-pt.json');
    try {
      const st = fs.statSync(file);
      if (Date.now() - st.mtimeMs < DATA_TTL_MS) return this.remember('data-pt', JSON.parse(fs.readFileSync(file, 'utf8')));
    } catch {
      /* no disk cache */
    }
    // Modifiers, items and currencies in Portuguese: same lists in the same order as the English site (same ids).
    const [stats, items, stat] = await Promise.all([this.http(`${GGG_PT}/api/trade2/data/stats`), this.http(`${GGG_PT}/api/trade2/data/items`), this.http(`${GGG_PT}/api/trade2/data/static`)]);
    const data = { stats: stats.result, items: items.result, static: stat.result };
    try {
      fs.mkdirSync(this.dataDir, { recursive: true });
      fs.writeFileSync(file, JSON.stringify(data));
    } catch {
      /* just not saved to disk */
    }
    return this.remember('data-pt', data);
  }

  async search(league, query) {
    const key = 'search:' + league + JSON.stringify(query);
    const hit = this.cached(key, CACHE_TTL_MS);
    if (hit) return hit;
    const j = await this.http(`${GGG}/api/trade2/search/poe2/${encodeURIComponent(league)}`, { method: 'POST', body: query, gate: 'search' });
    return this.remember(key, { id: j.id, result: j.result || [], total: j.total || 0, inexact: !!j.inexact });
  }

  async fetchListings(ids, queryId) {
    if (!ids.length || ids.length > 10) throw new TradeError(tr('Lote inválido', 'Invalid batch'));
    if (!/^[A-Za-z0-9_-]+$/.test(queryId) || ids.some((i) => !/^[a-f0-9]+$/i.test(i))) throw new TradeError(tr('Consulta inválida', 'Invalid query'));
    const key = 'fetch:' + ids.join(',');
    const hit = this.cached(key, CACHE_TTL_MS);
    if (hit) return hit;
    const j = await this.http(`${GGG}/api/trade2/fetch/${ids.join(',')}?query=${queryId}&realm=poe2`, { gate: 'fetch' });
    // Diagnostics (no personal data): how many listings came with a ready whisper, online or with instant buyout.
    const rs = (j.result || []).filter(Boolean);
    this.log('preço: anúncios', { n: rs.length, sussurro: rs.filter((r) => r.listing && r.listing.whisper).length, token: rs.filter((r) => r.listing && r.listing.whisper_token).length, online: rs.filter((r) => r.listing && r.listing.account && r.listing.account.online).length, imediata: rs.filter((r) => r.listing && r.listing.fee != null).length });
    return this.remember(key, (j.result || []).filter(Boolean));
  }

  async exchange(league, query) {
    const key = 'exchange:' + league + JSON.stringify(query);
    const hit = this.cached(key, CACHE_TTL_MS);
    if (hit) return hit;
    const j = await this.http(`${GGG}/api/trade2/exchange/poe2/${encodeURIComponent(league)}`, { method: 'POST', body: query, gate: 'exchange' });
    const result = Array.isArray(j.result) ? j.result : Object.values(j.result || {});
    return this.remember(key, { id: j.id, total: j.total || 0, result });
  }

  /**
   * poe.ninja exchange prices by type (Currency, Fragments...), in units of the primary currency (Divine).
   * `at` is when they were downloaded. If a new download fails, the old prices keep being used;
   * with `force` (refresh button) the failure is reported, so the player knows they were not updated.
   */
  async ninja(league, type, force = false) {
    if (!NINJA_TYPES.has(type)) return null;
    const key = `${league}:${type}`;
    let entry = this.prices.get(key);
    if (!entry) this.prices.set(key, (entry = { league, type, value: null, interest: 0, loading: null }));
    entry.interest = Date.now();
    this.watchPrices();
    if (entry.value && !force && Date.now() - entry.value.at < PRICE_AGE_MS) return entry.value;
    try {
      return await this.downloadPrices(entry);
    } catch (err) {
      if (entry.value && !force) return entry.value;
      throw err;
    }
  }

  /** One download at a time per entry: callers that arrive meanwhile wait for the same one. */
  downloadPrices(entry) {
    entry.loading ??= this.fetchPrices(entry.league, entry.type)
      .then((value) => (entry.value = value))
      .finally(() => (entry.loading = null));
    return entry.loading;
  }

  /** Background renewal while the prices are being used; stops costing anything when nobody asks for them. */
  watchPrices() {
    if (this.priceTimer) return;
    this.priceTimer = setInterval(() => {
      const now = Date.now();
      for (const e of this.prices.values()) {
        if (!e.value || now - e.value.at < PRICE_AGE_MS || now - e.interest > PRICE_INTEREST_MS) continue;
        void this.downloadPrices(e).catch(() => null);
      }
    }, PRICE_CHECK_MS);
    this.priceTimer.unref?.();
  }

  async fetchPrices(league, type) {
    // Always revalidated with the site: our memory is the cache, so `at` is the real time of the prices.
    const j = await this.http(`${NINJA}/poe2/api/economy/exchange/current/overview?league=${encodeURIComponent(league)}&type=${encodeURIComponent(type)}`, { fresh: true });
    const names = new Map((j.items || []).map((i) => [i.id, i]));
    const lines = {};
    for (const l of j.lines || []) {
      const it = names.get(l.id);
      lines[l.id] = {
        name: it?.name || l.id,
        value: l.primaryValue,
        change: l.sparkline?.totalChange ?? null,
        volume: l.volumePrimaryValue ?? null,
        detailsId: it?.detailsId || '',
        image: it?.image || '',
        spark: Array.isArray(l.sparkline?.data) ? l.sparkline.data : [],
      };
    }
    // The primary currency (Divine) has no line of its own: it enters with value 1 for the converter and the cards.
    const primary = j.core?.primary || 'divine';
    const pit = names.get(primary);
    if (pit && !lines[primary]) lines[primary] = { name: pit.name, value: 1, change: null, volume: null, detailsId: pit.detailsId || '', image: pit.image || '', spark: [] };
    return { rates: j.core?.rates || {}, primary, lines, at: Date.now() };
  }
}

module.exports = { TradeClient, TradeError };
