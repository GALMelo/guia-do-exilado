'use strict';
/** Interface language in the main process (tray, dialogs, error messages). Comes from config.ui.lang. */
let lang = 'pt-BR';

/** Sets the language ('en', anything else = Portuguese). */
function setLang(l) {
  lang = l === 'en' ? 'en' : 'pt-BR';
}

/** Picks the text by interface language: tr('Portuguese text', 'English text'). */
function tr(pt, en) {
  return lang === 'en' ? en : pt;
}

module.exports = { setLang, tr, getLang: () => lang };
