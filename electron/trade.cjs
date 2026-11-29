'use strict';
/**
 * Checagem de preço: acesso ao site de trade da GGG e ao poe.ninja (somente o processo principal fala com a rede).
 *
 * Segue o modelo do Exiled Exchange 2 (MIT): consulta pública do site de trade, um pedido por ação do jogador,
 * limites de taxa lidos dos cabeçalhos `X-Rate-Limit-*` (se a espera passar de 1,5 s, não enfileira: avisa),
 * cache de 5 minutos e lista fechada de hosts. Nada do jogo é enviado, só a consulta de busca do item.
 */
const { app, net } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const GGG = 'https://www.pathofexile.com';
const NINJA = 'https://poe.ninja';
/** Só estes hosts são acessados. */
const ALLOWED_HOSTS = new Set(['www.pathofexile.com', 'poe.ninja']);
const MAX_WAIT_MS = 1500;
const CACHE_TTL_MS = 5 * 60 * 1000;
const NINJA_TTL_MS = 30 * 60 * 1000;
/** Stats, itens e estáticos do site: atualizados no máximo 1x por dia. */
const DATA_TTL_MS = 24 * 60 * 60 * 1000;
/** Tipos do poe.ninja que têm preços de câmbio (o id do grupo "static" do trade é o mesmo nome). */
const NINJA_TYPES = new Set(['Currency', 'Fragments', 'Abyss', 'UncutGems', 'LineageSupportGems', 'Essences', 'SoulCores', 'Idols', 'Runes', 'Ritual', 'Expedition', 'Delirium', 'Breach']);

class TradeError extends Error {
  constructor(message, extra = {}) {
    super(message);
    Object.assign(this, extra);
  }
}

/**
 * Limites de uma família de pedidos (search, fetch, exchange). Como o RateLimiter do Exiled Exchange 2,
 * cada regra tem a PRÓPRIA lista de pedidos: uma lista única fazia os pedidos que o servidor já contava
 * numa janela longa (6 h) parecerem pedidos "de agora" nas janelas curtas e bloqueava por minutos.
 */
class RateGate {
  constructor(rules) {
    this.rules = rules.map((r) => ({ max: r.max, period: r.period, hits: [] })); // o servidor corrige a cada resposta
    this.blockedUntil = 0;
  }

  prune(r, now) {
    r.hits = r.hits.filter((t) => now - t < r.period * 1000);
  }

  /** Quantos ms faltam para poder enviar mais um pedido. */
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

  /** Ajusta limites e contagem ao que o servidor informou (ex.: "5:10:60,15:60:300" e o estado "1:10:0,1:60:0"). */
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
        // Folga de 1 s na janela para a diferença de relógio entre nós e o servidor.
        const key = `${max}:${period + 1}`;
        const r = old.get(key) ?? { max, period: period + 1, hits: [] };
        next.push(r);
        this.prune(r, now);
        const [hits, , restricted] = (states[i] || '').split(':').map(Number);
        // O servidor conta também pedidos de outros programas na mesma rede: soma o que faltar só nesta regra.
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
    this.dataDir = path.join(app.getPath('userData'), 'price-data');
  }

  userAgent() {
    const base = (app.userAgentFallback || '').replace(/\s+Electron\/\S+/i, '').replace(/\s+guia-do-exilado\/\S+/i, '');
    // Identifica o app e o contato público do projeto (pedido da GGG para ferramentas de terceiros).
    return `${base} GuiaDoExilado/${app.getVersion()} (+https://github.com/zahduk/guia-do-exilado)`.trim();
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

  async http(url, { method = 'GET', body, gate } = {}) {
    const host = new URL(url).host;
    if (!ALLOWED_HOSTS.has(host)) throw new TradeError('Host não permitido');
    const g = gate ? this.gates[gate] : null;
    if (g) {
      const wait = g.waitMs();
      // Como o Exiled Exchange 2: não enfileira quando a espera é longa; avisa o jogador.
      if (wait > MAX_WAIT_MS) throw new TradeError(`Aguarde ${Math.ceil(wait / 1000)} s para pesquisar de novo.`, { retry: Math.ceil(wait / 1000) });
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      g.record();
    }
    let res;
    const t0 = Date.now();
    try {
      res = await net.fetch(url, {
        method,
        headers: { Accept: 'application/json', 'User-Agent': this.userAgent(), ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch (err) {
      throw new TradeError('Sem conexão com o site de trade.', { network: true, detail: String(err && err.message) });
    }
    this.log('preço: pedido', { path: new URL(url).pathname.slice(0, 40), ms: Date.now() - t0, status: res.status });
    if (g) g.sync(res.headers);
    if (res.status === 429) {
      const retry = Number(res.headers.get('retry-after')) || 10;
      if (g) g.blockedUntil = Date.now() + retry * 1000;
      throw new TradeError(`Limite de pesquisas atingido. Aguarde ${retry} s.`, { retry });
    }
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      /* resposta que não é JSON (ex.: página do Cloudflare) */
    }
    if (!res.ok || json === null) {
      const msg = json?.error?.message || (res.status === 403 ? 'O site de trade recusou o acesso (403).' : `Resposta inesperada do site (${res.status}).`);
      throw new TradeError(msg, { status: res.status });
    }
    if (json.error) throw new TradeError(json.error.message || 'Erro do site de trade.', { code: json.error.code });
    return json;
  }

  /* ---------------------------------------------------------------- */

  async leagues() {
    const hit = this.cached('leagues', 30 * 60 * 1000);
    if (hit) return hit;
    // Os dois pedidos saem juntos (o poe.ninja diz qual é a liga corrente).
    let j;
    let st;
    try {
      [j, st] = await Promise.all([this.http(`${GGG}/api/trade2/data/leagues`), this.http(`${NINJA}/poe2/api/data/index-state`).catch(() => null)]);
      this.writeDisk('trade-leagues.json', j);
    } catch (err) {
      // Sem o site: a última lista guardada em disco (sem prazo), para a busca continuar funcionando.
      j = this.readDisk('trade-leagues.json', 0, true);
      if (!j) throw err;
      st = null;
      this.log('preço: ligas indisponíveis, usando cache antigo');
    }
    const list = (j.result || []).map((l) => ({ id: l.id, text: l.text || l.id }));
    let suggested = '';
    try {
      const cur = (st?.economyLeagues || []).find((l) => l.indexed && !l.hardcore && l.name !== 'Standard' && list.some((x) => x.id === l.name));
      suggested = cur?.name || '';
    } catch {
      /* sem o poe.ninja, usa o primeiro item que não é Standard nem Hardcore */
    }
    // Sem o poe.ninja: a primeira liga de desafio (mesma regra de `defaultLeague` em core/waystone-trade.ts).
    if (!suggested) suggested = list.find((l) => !/standard|hardcore|ruthless|ssf|\bhc\b/i.test(l.id))?.id || list[0]?.id || 'Standard';
    return this.remember('leagues', { list, suggested });
  }

  /** Carrega dados, liga e preços de câmbio antes do primeiro uso (falhas aqui não importam). */
  async warmUp(league) {
    const [, l] = await Promise.allSettled([this.data(), this.leagues()]);
    const id = league || (l.status === 'fulfilled' ? l.value.suggested : '');
    if (id) await this.ninja(id, 'Currency').catch(() => null);
  }

  /** Arquivo em disco: fresco (dentro do prazo) ou, com `stale`, o que houver (fallback quando o site falha). */
  readDisk(name, ttl, stale = false) {
    const file = path.join(this.dataDir, name);
    try {
      const st = fs.statSync(file);
      if (stale || Date.now() - st.mtimeMs < ttl) return JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch {
      /* sem cache em disco */
    }
    return undefined;
  }

  writeDisk(name, value) {
    try {
      fs.mkdirSync(this.dataDir, { recursive: true });
      fs.writeFileSync(path.join(this.dataDir, name), JSON.stringify(value));
    } catch {
      /* só não guarda em disco */
    }
  }

  /** Dados do site (stats, items, static) em inglês: baixados no máximo 1x por dia; se o site falhar, usa o cache antigo. */
  async data() {
    const mem = this.cached('data', DATA_TTL_MS);
    if (mem) return mem;
    const name = 'trade-data-en.json';
    const fresh = this.readDisk(name, DATA_TTL_MS);
    if (fresh) return this.remember('data', fresh);
    try {
      const [stats, items, stat] = await Promise.all([this.http(`${GGG}/api/trade2/data/stats`), this.http(`${GGG}/api/trade2/data/items`), this.http(`${GGG}/api/trade2/data/static`)]);
      const data = { stats: stats.result, items: items.result, static: stat.result, at: Date.now() };
      this.writeDisk(name, data);
      return this.remember('data', data);
    } catch (err) {
      const old = this.readDisk(name, DATA_TTL_MS, true);
      if (!old) throw err;
      this.log('preço: dados do site indisponíveis, usando cache antigo', { at: old.at });
      return this.remember('data', old);
    }
  }

  async search(league, query) {
    const key = 'search:' + league + JSON.stringify(query);
    const hit = this.cached(key, CACHE_TTL_MS);
    if (hit) return hit;
    const j = await this.http(`${GGG}/api/trade2/search/poe2/${encodeURIComponent(league)}`, { method: 'POST', body: query, gate: 'search' });
    return this.remember(key, { id: j.id, result: j.result || [], total: j.total || 0, inexact: !!j.inexact });
  }

  async fetchListings(ids, queryId) {
    if (!ids.length || ids.length > 10) throw new TradeError('Lote inválido');
    if (!/^[A-Za-z0-9_-]+$/.test(queryId) || ids.some((i) => !/^[a-f0-9]+$/i.test(i))) throw new TradeError('Consulta inválida');
    const key = 'fetch:' + ids.join(',');
    const hit = this.cached(key, CACHE_TTL_MS);
    if (hit) return hit;
    const j = await this.http(`${GGG}/api/trade2/fetch/${ids.join(',')}?query=${queryId}&realm=poe2`, { gate: 'fetch' });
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

  /** Preços de câmbio do poe.ninja por tipo (Currency, Fragments...), em unidades da moeda primária (Divine). */
  async ninja(league, type) {
    if (!NINJA_TYPES.has(type)) return null;
    const key = `ninja:${league}:${type}`;
    const hit = this.cached(key, NINJA_TTL_MS);
    if (hit) return hit;
    const j = await this.http(`${NINJA}/poe2/api/economy/exchange/current/overview?league=${encodeURIComponent(league)}&type=${encodeURIComponent(type)}`);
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
    // A moeda primária (Divine) não tem linha própria: entra com valor 1 para o conversor e os cartões.
    const primary = j.core?.primary || 'divine';
    const pit = names.get(primary);
    if (pit && !lines[primary]) lines[primary] = { name: pit.name, value: 1, change: null, volume: null, detailsId: pit.detailsId || '', image: pit.image || '', spark: [] };
    return this.remember(key, { rates: j.core?.rates || {}, primary: j.core?.primary || 'divine', lines });
  }
}

module.exports = { TradeClient, TradeError };
