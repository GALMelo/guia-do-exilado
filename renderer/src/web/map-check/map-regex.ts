import type { MapModDef } from '../../parser/map-parser';

/** Game client language (the search compares with the text the client shows). */
export type MapLang = 'en' | 'pt';

/**
 * Waystone search for the stash/vendor (idea from poe2.re/waystone; tokens computed here).
 *
 * PoE2 search syntax: quoted terms separated by a space = AND; "a|b" = OR;
 * "!a|b" = NOT (neither a nor b). 250 character limit.
 *
 * For each modifier we pick the shortest snippet of the English text that does not appear in
 * any other modifier, in the lines every waystone has, or in the extra lines that
 * current mods bring ("#% more Waystones found in Area", "#% more Pack size"...).
 */

export const SEARCH_LIMIT = 250;

/** Text that appears on (almost) every waystone and that a token must not hit by mistake. */
const COMMON = [
  'waystone tier',
  'waystone drop chance',
  'item quantity',
  'item rarity',
  'monster pack size',
  'monster rarity',
  'monster effectiveness',
  'revives available',
  'item level',
  'corrupted',
  'unidentified',
  'waystone',
  'can be used in a map device',
  'allowing you to enter a map',
  // Extra lines of the current mods (poe2db, Waystones):
  '# more waystones found in area',
  '# more rarity of items found in this area',
  '# more pack size',
  '# more magic and rare monsters',
  'rare monsters have # more chance of monster modifiers',
  'monsters have # more effectiveness',
  '# increased rare monsters',
  '# increased waystones found in area',
];

/** The same, in the Portuguese client text (only so the token does not hit these lines by mistake). */
const COMMON_PT = [
  'nível da pedra-guia',
  'chance de obtenção de pedra-guia',
  'quantidade de itens',
  'raridade de itens',
  'tamanho de grupos de monstros',
  'raridade de monstros',
  'efetividade do monstro',
  'renascimentos disponíveis',
  'nível do item',
  'corrompido',
  'não identificado',
  'pedra-guia',
  'pedras-guia encontradas na área',
  'raridade de itens encontrados nesta área',
  'tamanho de grupos',
  'monstros mágicos e raros',
  'modificadores de monstros',
  'efetividade',
  'monstros raros',
];

/** Pattern text in lowercase; "#" marks where the item has a number. */
function plain(pattern: string): string {
  return pattern.toLowerCase().replace(/\s+/g, ' ').trim();
}

/** Snippets without a number: the token cannot cross the "#" (e.g. "have 1 additional"). */
function segments(line: string): string[] {
  return line
    .split('#')
    .map((p) => p.trim())
    .filter(Boolean);
}

/**
 * Token of each modifier in the Portuguese client text: same method, but accented letters become "." (the game
 * search accepts regex, so the token does not depend on accents) and the check is done as a regex against the other lines.
 * Tokens of at least 4 characters (Portuguese words are long and short ones hit too much text).
 */
function buildMapTokensPt(defs: MapModDef[]): Map<string, string> {
  const texts = defs.map((d) => ({ id: d.id, lines: (d.ptPatterns ?? []).map((p) => p.map(plain)).flat() }));
  const out = new Map<string, string>();
  const dotted = (seg: string) => seg.replace(/[^a-z' #-]/g, '.');
  for (const { id, lines } of texts) {
    if (!lines.length) continue;
    const banned = [...texts.filter((t) => t.id !== id).flatMap((t) => t.lines), ...COMMON_PT].map((b) => b.replace(/#/g, ' '));
    const ok = (tok: string) => {
      if (!/^[a-z][a-z.' -]*[a-z]$/.test(tok) || (tok.match(/\./g) ?? []).length > 2) return false;
      // Snippet that crosses a space: each piece with at least 2 letters ("da d" hits too much text).
      if (tok.split(' ').some((w) => w.length === 1)) return false;
      const rx = new RegExp(tok);
      return lines.every((l) => segments(l).some((s) => rx.test(s))) && !banned.some((b) => rx.test(b));
    };
    const segs = segments(lines[0]);
    const pick = (allowSpace: boolean) => {
      for (let len = 4; len <= 24; len++) {
        for (const seg of segs) {
          const d = dotted(seg);
          for (let i = 0; i + len <= d.length; i++) {
            const tok = d.slice(i, i + len);
            if (!allowSpace && tok.includes(' ')) continue;
            if (ok(tok)) return tok;
          }
        }
      }
      return '';
    };
    const best = pick(false) || pick(true);
    if (best) out.set(id, best);
  }
  return out;
}

/** Token of each modifier (id → short snippet). Mods without a unique token are left out. */
export function buildMapTokens(defs: MapModDef[], lang: MapLang = 'en'): Map<string, string> {
  if (lang === 'pt') return buildMapTokensPt(defs);
  const texts = defs.map((d) => ({ id: d.id, lines: d.patterns.map((p) => p.map(plain)).flat() }));
  const out = new Map<string, string>();
  for (const { id, lines } of texts) {
    if (!lines.length) continue;
    const banned = [...texts.filter((t) => t.id !== id).flatMap((t) => t.lines), ...COMMON].map((b) => b.replace(/#/g, ' '));
    const ok = (tok: string) =>
      /^[a-z][a-z' ]*[a-z]$/.test(tok) &&
      // must appear in ALL variations of the modifier (e.g. "increased" and "additional")
      lines.every((l) => segments(l).some((s) => s.includes(tok))) &&
      !banned.some((b) => b.includes(tok));
    const segs = segments(lines[0]);
    const pick = (allowSpace: boolean) => {
      for (let len = 3; len <= 24; len++) {
        for (const seg of segs) {
          for (let i = 0; i + len <= seg.length; i++) {
            const tok = seg.slice(i, i + len);
            if (!allowSpace && tok.includes(' ')) continue;
            if (ok(tok)) return tok;
          }
        }
      }
      return '';
    };
    // We prefer a piece of a word ("enf"); if there is none, we accept crossing a space ("re ch").
    const best = pick(false) || pick(true);
    if (best) out.set(id, best);
  }
  return out;
}

/* ---------------- Waystone properties with a minimum value ---------------- */

/** Properties that can have a minimum: label on the item (Ctrl+C) and the start of the search. */
export const MAP_PROPS: { key: string; label: string; prefix: string; ptPrefix: string }[] = [
  { key: 'rarity', label: 'Item Rarity', prefix: 'em rarity: \\+?', ptPrefix: 'raridade de itens: \\+?' },
  { key: 'quantity', label: 'Item Quantity', prefix: 'tity: \\+?', ptPrefix: 'quantidade de itens: \\+?' },
  { key: 'pack', label: 'Monster Pack Size', prefix: 'ck size: \\+?', ptPrefix: 'grupos de monstros: \\+?' },
  { key: 'monsterRarity', label: 'Monster Rarity', prefix: 'er rarity: \\+?', ptPrefix: 'raridade de monstros: \\+?' },
  { key: 'waystones', label: 'Waystone Drop Chance', prefix: 'op chance: \\+?', ptPrefix: 'o de pedra-guia: \\+?' },
  { key: 'effectiveness', label: 'Monster Effectiveness', prefix: 'ness: \\+?', ptPrefix: 'efetividade do monstro: \\+?' },
];

/** Integers >= n (1..199), including 3 digits: 45 → "(4[5-9]|[5-9]\d|\d{3})". */
export function atLeastNum(n: number): string {
  n = Math.max(1, Math.min(199, Math.floor(n)));
  const parts: string[] = [];
  if (n < 100) {
    const t = Math.floor(n / 10);
    const u = n % 10;
    if (t === 0) parts.push(u === 1 ? '[1-9]' : `[${u}-9]`, '[1-9]\\d');
    else {
      parts.push(u === 0 ? `${t}\\d` : u === 9 ? `${t}9` : `${t}[${u}-9]`);
      if (t < 9) parts.push(t + 1 === 9 ? '9\\d' : `[${t + 1}-9]\\d`);
    }
    parts.push('\\d{3}');
  } else {
    const r = n - 100;
    const t = Math.floor(r / 10);
    const u = r % 10;
    parts.push(u === 0 ? `1${t}\\d` : u === 9 ? `1${t}9` : `1${t}[${u}-9]`);
    if (t < 9) parts.push(t + 1 === 9 ? '19\\d' : `1[${t + 1}-9]\\d`);
    parts.push('[2-9]\\d\\d');
  }
  return parts.length === 1 ? parts[0] : `(${parts.join('|')})`;
}

/** Search for a property with a minimum: "em rarity: \+?(5\d|[6-9]\d|\d{3})%". */
export function minTerm(key: string, min: number, lang: MapLang = 'en'): string {
  const p = MAP_PROPS.find((x) => x.key === key);
  return p && min > 0 ? `"${lang === 'pt' ? p.ptPrefix : p.prefix}${atLeastNum(min)}%"` : '';
}

/* ---------------- Building the search ---------------- */

export type FindMode = 'priority' | 'any' | 'all';

export interface MapSearchInput {
  avoid: string[]; // ids to avoid
  want: string[]; // desired ids (already filtered by "priority only", if that is the case)
  findMode: FindMode;
  mins: Record<string, number>;
  useAvoid: boolean;
  useFind: boolean;
}

export interface MapSearch {
  /** Search ready to paste in the game. */
  text: string;
  avoidUsed: string[];
  wantUsed: string[];
  /** Ids without a unique token (they do not enter the search). */
  noToken: string[];
  /** Ids that did not fit in the 250 characters. */
  cut: string[];
  minsUsed: string[];
}

export function buildMapSearch(input: MapSearchInput, tokens: Map<string, string>): MapSearch {
  const res: MapSearch = { text: '', avoidUsed: [], wantUsed: [], noToken: [], cut: [], minsUsed: [] };
  const terms: string[] = [];
  const total = (extra: string[]) => [...terms, ...extra].filter(Boolean).join(' ').length;

  // Minimums first (they are short and the player chose them one by one).
  if (input.useFind) {
    for (const p of MAP_PROPS) {
      const t = minTerm(p.key, input.mins[p.key] ?? 0);
      if (!t) continue;
      if (total([t]) > SEARCH_LIMIT) continue;
      terms.push(t);
      res.minsUsed.push(p.key);
    }
  }

  // Avoid: a single term, "!a|b|c".
  if (input.useAvoid) {
    const parts: string[] = [];
    for (const id of input.avoid) {
      const tok = tokens.get(id);
      if (!tok) {
        res.noToken.push(id);
        continue;
      }
      const next = '"!' + [...parts, tok].join('|') + '"';
      if (total([next]) > SEARCH_LIMIT) {
        res.cut.push(id);
        continue;
      }
      parts.push(tok);
      res.avoidUsed.push(id);
    }
    if (parts.length) terms.push('"!' + parts.join('|') + '"');
  }

  // Find: "a|b" (at least one) or "a" "b" (all).
  if (input.useFind) {
    const parts: string[] = [];
    const fits = (cand: string[]) => {
      const t = input.findMode === 'all' ? cand.map((p) => `"${p}"`) : cand.length ? ['"' + cand.join('|') + '"'] : [];
      return total(t) <= SEARCH_LIMIT;
    };
    for (const id of input.want) {
      const tok = tokens.get(id);
      if (!tok) {
        res.noToken.push(id);
        continue;
      }
      if (!fits([...parts, tok])) {
        res.cut.push(id);
        continue;
      }
      parts.push(tok);
      res.wantUsed.push(id);
    }
    if (parts.length) {
      if (input.findMode === 'all') terms.push(...parts.map((p) => `"${p}"`));
      else terms.push('"' + parts.join('|') + '"');
    }
  }

  res.text = terms.join(' ');
  return res;
}
