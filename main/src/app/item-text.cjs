'use strict';
/**
 * Pure checks on text copied from the game (no Electron, no other app module).
 */

/** True when the text is an item copied in the game: English ("Item Class:" / "Rarity:") or Portuguese ("Classe do Item:" / "Raridade:"). */
function looksLikeItem(text) {
  return (/^Item Class: /m.test(text) && /^Rarity: /m.test(text)) || (/^Classe do Item: /m.test(text) && /^Raridade: /m.test(text));
}

Object.assign(exports, { looksLikeItem });
