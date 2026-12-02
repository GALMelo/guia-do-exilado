/** Search of the permanent rewards: every word typed must appear, ignoring case and accents. */

const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export type RewardKind = 'passive' | 'spirit' | 'resist' | 'life' | 'mana' | 'choice' | 'other';

/** Words that find a whole type of reward in either language, whatever the game language (never shown). */
export const KIND_WORDS: Record<RewardKind, string> = {
  passive: 'pontos passivos passive points',
  spirit: 'espirito spirit',
  resist: 'resistencia resistance',
  life: 'vida life',
  mana: 'mana',
  choice: 'bonus escolha choice',
  other: 'outros other',
};

/** "act 3", "ato 3": filters by act number (a lone digit would also match "+2", "30%"...). 5 to 7 are the interludes. */
const ACT = /\b(?:ato|act)\s*([1-7])\b/;
/** Interlude number as typed: 1 to 3, or I to III as the act bar writes it. */
const NUM = '([1-3]|i{1,3})(?![\\p{L}\\d])';
/**
 * "interlude", "interlúdios", "int. II", "int 2": one interlude, or the three of them (acts 5 to 7 of the guide).
 * "int" alone is left as a word: it is how players shorten Intelligence.
 */
const INTERLUDE = new RegExp(`\\b(?:interlud(?:io|e)s?(?!\\p{L})(?:\\s*${NUM})?|int\\.(?:\\s*${NUM})?|int(?:\\s+|(?=\\d))${NUM})`, 'u');

export function rewardMatcher(query: string): (act: number, texts: (string | undefined)[]) => boolean {
  let rest = plain(query);
  const interlude = INTERLUDE.exec(rest);
  const act = interlude ? null : ACT.exec(rest);
  let acts: number[] | null = null;
  const typed = interlude?.slice(1).find(Boolean);
  if (interlude) acts = typed ? [4 + (Number(typed) || typed.length)] : [5, 6, 7];
  else if (act) acts = [Number(act[1])];
  rest = rest.replace((interlude ?? act)?.[0] ?? '', ' ');
  // A lone "int" is Intelligence: as a loose substring it would also match "points" and "interact".
  const words = rest.split(/\s+/).filter(Boolean).map((w) => (w === 'int' ? 'intelligence' : w));
  return (itemAct, texts) => {
    if (acts && !acts.includes(itemAct)) return false;
    const all = plain(texts.filter(Boolean).join(' '));
    return words.every((w) => all.includes(w));
  };
}
