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

/** "act 3", "ato 3": filters by act number, 1 to 6 (a lone digit would also match "+2", "30%"...). */
const ACT = /\b(?:ato|act)\s*([1-6])\b/;

export function rewardMatcher(query: string): (act: number, texts: (string | undefined)[]) => boolean {
  let rest = plain(query);
  const act = ACT.exec(rest);
  const acts = act ? [Number(act[1])] : null;
  rest = rest.replace(act?.[0] ?? '', ' ');
  // A lone "int" is Intelligence: as a loose substring it would also match "points" and "interact".
  const words = rest.split(/\s+/).filter(Boolean).map((w) => (w === 'int' ? 'intelligence' : w));
  return (itemAct, texts) => {
    if (acts && !acts.includes(itemAct)) return false;
    const all = plain(texts.filter(Boolean).join(' '));
    return words.every((w) => all.includes(w));
  };
}
