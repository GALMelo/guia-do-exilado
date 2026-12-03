/**
 * The other way round of item-lang.ts: game text the price window builds in English (modifier filters, pseudo mods,
 * properties, currency names) shown in Portuguese when the game language is Portuguese. Uses the same lists as the
 * item translation (trade site in both languages). Whatever has no Portuguese version stays in English.
 */
import { LABELS, statKey, templateRegex, type PtDicts, type StatTexts } from './item-lang';

export interface GameDicts {
  /** Normalized English text → modifier texts (Portuguese and English) of the same id. */
  stats: Map<string, { pt: string; en: string }[]>;
  byId?: StatTexts;
  /** English → Portuguese names of the trade lists (currencies, runes, gems, items). */
  names: Map<string, string>;
  /** English → Portuguese property labels ("Armour" → "Armadura"). */
  labels: Map<string, string>;
}

/** Labels of the app's own filters that the item does not bring as a "Key: value" line. */
const EXTRA_LABELS: Record<string, string> = {
  'Total DPS': 'DPS Total',
  'Elemental DPS': 'DPS Elemental',
  'Physical DPS': 'DPS Físico',
  Block: 'Chance de Bloqueio',
  'Pack Size': 'Tamanho de Grupos de Monstros',
  'Gold Found': 'Ouro Encontrado',
  'Evasion Rating': 'Evasão',
  Requires: 'Requer',
};

export function buildGameDicts(d: PtDicts): GameDicts {
  // Pseudo mods share some English texts with real modifiers ("#% increased Movement Speed"): a text without a trade
  // id is a modifier of the item, so the pseudo wording goes last.
  const pseudo = new Set<string>();
  for (const [id, text] of d.byId?.pt ?? []) if (id.startsWith('pseudo.')) pseudo.add(text);
  const stats = new Map<string, { pt: string; en: string }[]>();
  for (const list of d.statPtToEn.values()) {
    for (const c of list) {
      const k = statKey(c.en);
      const known = stats.get(k) ?? [];
      if (known.some((x) => x.pt === c.pt)) continue;
      const own = known.filter((x) => !pseudo.has(x.pt));
      const sums = known.filter((x) => pseudo.has(x.pt));
      const cand = { pt: c.pt, en: c.en };
      stats.set(k, pseudo.has(c.pt) ? [...own, ...sums, cand] : [...own, cand, ...sums]);
    }
  }
  const names = new Map<string, string>();
  for (const [pt, en] of d.names) if (!names.has(en)) names.set(en, pt);
  const labels = new Map<string, string>();
  for (const [pt, en] of Object.entries(LABELS)) if (!labels.has(en)) labels.set(en, pt);
  for (const [en, pt] of Object.entries(EXTRA_LABELS)) if (!labels.has(en)) labels.set(en, pt);
  return { stats, byId: d.byId, names, labels };
}

const MAX_CACHED = 4000;
const regexCache = new Map<string, RegExp>();

function cachedRegex(template: string): RegExp {
  let re = regexCache.get(template);
  if (!re) {
    if (regexCache.size > MAX_CACHED) regexCache.clear();
    re = templateRegex(template);
    regexCache.set(template, re);
  }
  return re;
}

/**
 * Puts the numbers of an English text (filled from the template `en`) into the Portuguese template `pt`.
 * Null when the text is not that template or the two templates do not have the same number of "#".
 */
function fillTemplate(en: string, pt: string, text: string): string | null {
  const m = cachedRegex(en).exec(text.replace(/ㅤ/g, '').replace(/\s+/g, ' ').trim());
  if (!m) return null;
  const values = m.slice(1);
  if ((pt.match(/#/g) ?? []).length !== values.length) return null;
  let i = 0;
  const done = pt.replace(/([+-]?)#/g, (_, sign: string) => {
    const v = values[i++] ?? '#';
    return /^[+-]/.test(v) ? v : sign + v;
  });
  // The site writes some texts in the singular ("Tem # espaço de patuá"); with more than one, the game uses the plural.
  return values.length === 1 && Math.abs(parseFloat(values[0])) > 1 ? done.replace(/\bespaço de patuá/, 'espaços de patuá') : done;
}

/** Modifier or pseudo mod text in Portuguese: first by the trade id, then by the text itself. */
export function gameStat(text: string, tradeId: string | undefined, g: GameDicts): string {
  const en = tradeId ? g.byId?.en.get(tradeId) : undefined;
  const pt = tradeId ? g.byId?.pt.get(tradeId) : undefined;
  if (en && pt) {
    // Multi-line modifier: the filter holds one of its lines.
    const el = en.split('\n');
    const pl = pt.split('\n');
    if (el.length === pl.length) {
      for (let i = 0; i < el.length; i++) {
        const done = fillTemplate(el[i], pl[i], text);
        if (done) return done;
      }
    }
  }
  for (const c of g.stats.get(statKey(text)) ?? []) {
    const done = fillTemplate(c.en, c.pt, text);
    if (done) return done;
  }
  // "50% reduced Projectile Range": the site only has the "increased" text of it.
  if (/\breduced\b/.test(text)) {
    const inc = gameStat(text.replace(/\breduced\b/, 'increased'), undefined, g);
    if (inc !== text.replace(/\breduced\b/, 'increased')) return inc.replace(/\baumentad([oa]s?)\b/, 'reduzid$1');
  }
  return text;
}

/** "Armour: 147" → "Armadura: 147". */
export function gameProp(text: string, g: GameDicts): string {
  const m = /^([^:]+):\s*(.*)$/.exec(text);
  const label = m ? g.labels.get(m[1].trim()) : undefined;
  return label ? `${label}: ${m![2]}` : text;
}
