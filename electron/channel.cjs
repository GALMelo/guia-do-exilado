'use strict';
/**
 * Live status of the author (footer badge).
 *
 * Twitch is queried by a GitHub Actions bot of this repository
 * (.github/workflows/twitch-status.yml), which writes a small JSON to the "status" branch.
 * The app only reads that file (raw.githubusercontent.com): it does not talk to Twitch, sends
 * no user data and uses no keys. Can be turned off in Settings.
 */
const { net } = require('electron');

/**
 * Address of the author's Cloudflare Worker (cloudflare/twitch-status/): queries Twitch on demand and caches the answer
 * for ~45 s. Published on 2026-11-30 (see cloudflare/twitch-status/README.md). Empty = GitHub only.
 */
const WORKER_URL = 'https://guia-twitch-status.zahduk.workers.dev/';
/** Fallback: public file written by the GitHub Actions bot (updates now and then, may lag by hours). */
const GITHUB_URL = 'https://raw.githubusercontent.com/zahduk/guia-do-exilado/status/twitch.json';
const STATUS_URLS = [WORKER_URL, GITHUB_URL].filter(Boolean);
/**
 * With the Worker, polls every 3 minutes (Cloudflare's free plan allows 100k requests per day: 3 min per user
 * is ~480/day, enough for hundreds of people; if it runs out, the app falls back to the GitHub file). GitHub only: 5 min.
 */
const POLL_MS = WORKER_URL ? 3 * 60 * 1000 : 5 * 60 * 1000;
/** A status older than this is ignored (the bot stopped or GitHub is late). */
const MAX_AGE_MS = 40 * 60 * 1000;

function clean(v, max) {
  return typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max) : '';
}

class ChannelWatcher {
  /**
   * @param {(status: object) => void} emit
   * @param {(msg: string, data?: object) => void} log
   * @param {() => boolean} enabled
   */
  constructor(emit, log, enabled) {
    this.emit = emit;
    this.log = log;
    this.enabled = enabled;
    this.timer = null;
    /** @type {{live: boolean, title: string, game: string, viewers: number} | null} */
    this.status = null;
  }

  start() {
    // Visual tests only: GDE_FAKE_LIVE=1 simulates a live stream.
    if (process.env.GDE_FAKE_LIVE) {
      setTimeout(() => this.set({ live: true, title: 'Campanha do zero', game: 'Path of Exile 2', viewers: 128 }), 1500);
      return;
    }
    void this.check();
    this.timer = setInterval(() => void this.check(), POLL_MS);
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  async check() {
    if (!this.enabled() || process.env.GDE_FAKE_LIVE) return this.status;
    try {
      let raw = null;
      let lastError = null;
      for (const url of STATUS_URLS) {
        const ctl = new AbortController();
        const t = setTimeout(() => ctl.abort(), 10000);
        try {
          const res = await net.fetch(url, { signal: ctl.signal, headers: { 'Cache-Control': 'no-cache' } });
          if (!res.ok) throw new Error('HTTP ' + res.status);
          const parsed = JSON.parse((await res.text()).slice(0, 4000));
          if (typeof parsed.live !== 'boolean') throw new Error('resposta sem "live"');
          raw = parsed;
          break;
        } catch (err) {
          lastError = err;
        } finally {
          clearTimeout(t);
        }
      }
      if (!raw) throw lastError || new Error('sem endereço de status');
      const updated = Date.parse(raw.updated);
      const fresh = Number.isFinite(updated) && Date.now() - updated < MAX_AGE_MS;
      this.set({
        live: fresh && raw.live === true,
        title: clean(raw.title, 140),
        game: clean(raw.game, 80),
        viewers: Math.max(0, Math.min(10_000_000, Number(raw.viewers) || 0)),
      });
    } catch (err) {
      // No network or file not there yet: stays "offline" (shows YouTube).
      this.log?.('channel-status', { error: String(err?.message || err).slice(0, 120) });
      this.set({ live: false, title: '', game: '', viewers: 0 });
    }
    return this.status;
  }

  set(next) {
    const same = this.status && JSON.stringify(this.status) === JSON.stringify(next);
    this.status = next;
    if (!same) this.emit(next);
  }
}

module.exports = { ChannelWatcher };
