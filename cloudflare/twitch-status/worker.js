/**
 * Cloudflare Worker: live status of the channel for the Guia do Exilado footer badge.
 *
 * Queries the official Twitch API (Helix) and returns a small JSON with public fields only:
 *   { "live": true|false, "title": "...", "game": "...", "viewers": 0, "updated": "2026-11-30T03:00:00.000Z" }
 * Same format the app already reads. The response is cached for ~45 s, so Twitch is queried
 * at most a few times per minute, no matter how many people use the app.
 *
 * Secrets (set in the Cloudflare dashboard, NEVER in the code):
 *   TWITCH_CLIENT_ID, TWITCH_CLIENT_SECRET
 * Optional variable: TWITCH_CHANNEL (default: zahduk).
 *
 * The app sends nothing to the Worker beyond a plain GET request (no user data).
 */

const CACHE_SECONDS = 45;
const DEFAULT_CHANNEL = 'zahduk';

/** Twitch token kept in Worker memory while the instance is alive. */
let token = { value: '', expires: 0 };

async function getToken(env) {
  if (token.value && Date.now() < token.expires) return token.value;
  const res = await fetch('https://id.twitch.tv/oauth2/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: env.TWITCH_CLIENT_ID,
      client_secret: env.TWITCH_CLIENT_SECRET,
      grant_type: 'client_credentials',
    }),
  });
  if (!res.ok) throw new Error('token HTTP ' + res.status);
  const data = await res.json();
  if (!data.access_token) throw new Error('token sem access_token');
  // Renews 5 min before expiry.
  token = { value: data.access_token, expires: Date.now() + Math.max(60, (data.expires_in || 3600) - 300) * 1000 };
  return token.value;
}

async function queryStatus(env) {
  const channel = (env.TWITCH_CHANNEL || DEFAULT_CHANNEL).toLowerCase().replace(/[^a-z0-9_]/g, '');
  const url = 'https://api.twitch.tv/helix/streams?user_login=' + encodeURIComponent(channel) + '&first=1';
  let res = await fetch(url, { headers: { 'Client-Id': env.TWITCH_CLIENT_ID, Authorization: 'Bearer ' + (await getToken(env)) } });
  if (res.status === 401) {
    // Token invalidated: request another one, once.
    token = { value: '', expires: 0 };
    res = await fetch(url, { headers: { 'Client-Id': env.TWITCH_CLIENT_ID, Authorization: 'Bearer ' + (await getToken(env)) } });
  }
  if (!res.ok) throw new Error('streams HTTP ' + res.status);
  const data = await res.json();
  const s = (data.data || []).find((x) => x && x.type === 'live');
  return {
    live: !!s,
    title: s ? String(s.title || '').slice(0, 140) : '',
    game: s ? String(s.game_name || '').slice(0, 80) : '',
    viewers: s ? Number(s.viewer_count) || 0 : 0,
    updated: new Date().toISOString(),
  };
}

const json = (body, status, cache) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': cache ? 'public, max-age=' + CACHE_SECONDS : 'no-store',
      'x-content-type-options': 'nosniff',
    },
  });

export default {
  async fetch(request, env, ctx) {
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method Not Allowed', { status: 405 });
    if (!env.TWITCH_CLIENT_ID || !env.TWITCH_CLIENT_SECRET) return json({ error: 'segredos nao configurados' }, 500, false);

    // A single cache key, whatever the request path/parameters.
    const cache = caches.default;
    const key = new Request('https://twitch-status.invalid/status.json');
    const hit = await cache.match(key);
    if (hit) return hit;

    try {
      const res = json(await queryStatus(env), 200, true);
      ctx.waitUntil(cache.put(key, res.clone()));
      return res;
    } catch (err) {
      // Errors are not cached; the app treats them as "offline" and retries on the next cycle.
      return json({ error: String((err && err.message) || err).slice(0, 120) }, 502, false);
    }
  },
};

// Allows testing the logic outside Cloudflare (node --test).
export { queryStatus };
