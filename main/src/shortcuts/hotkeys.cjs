'use strict';
/**
 * Global hotkeys (registered only while PoE2 is in the foreground).
 */
const { globalShortcut } = require('electron');
const { foregroundInfo, sendAdvancedCopy } = require('../app/win32.cjs');
const shared = require('../app/shared.cjs');
const { dlog } = require('../app/debug-log.cjs');
const chat = require('./chat.cjs');
const escapeKey = require('./escape-key.cjs');
const gameFocus = require('./game-focus.cjs');
const macroMenu = require('../windowing/macro-menu.cjs');
const overlays = require('../windowing/overlays.cjs');
const priceWindow = require('../windowing/price-window.cjs');
const regexMenu = require('../windowing/regex-menu.cjs');

function tryRegister(accel, fn) {
  try {
    // register() returns false (without an error) when another program already uses the combination.
    if (globalShortcut.register(accel, fn)) return true;
    dlog('atalho NÃO registrado (outro programa usa a tecla?)', { key: accel });
  } catch (err) {
    dlog('atalho falhou', { key: accel, err: err.message });
  }
  shared.hotkeyConflicts.add(accel);
  return false;
}

function registerHotkeys() {
  macroMenu.closeMacroMenu();
  regexMenu.closeRegexMenu();
  globalShortcut.unregisterAll();
  if (!shared.hotkeysActive) return;
  shared.hotkeyConflicts = new Set(); // only rebuilt on a real registration: the warning stays visible when the player opens the Guide
  const hk = shared.config?.hotkeys || {};
  // Chat macros: only work after the player chooses a key.
  const bindFn = (accel, fn) => {
    if (accel) tryRegister(accel, fn);
  };
  bindFn(hk.hideout, () => chat.sendChatCommand('/hideout', hk.hideout).catch((err) => dlog('hideout: erro', { msg: err.message })));
  if (shared.config?.window?.escMenu !== false) bindFn('Escape', escapeKey.onEscHotkey);
  bindFn(hk.macroMenu, () => (macroMenu.isMacroOpen() ? macroMenu.closeMacroMenu() : macroMenu.openMacroMenu()));
  bindFn(hk.regexMenu, () => (regexMenu.isRegexOpen() ? regexMenu.closeRegexMenu() : regexMenu.openRegexMenu()));
  if (shared.config?.price?.enabled !== false) {
    if (hk.priceLocked && hk.priceLocked === hk.priceCheck) dlog('atalhos de preço iguais: só o primeiro vale', { key: hk.priceLocked });
    bindFn(hk.priceLocked, () => priceWindow.startPriceCheck(true));
    bindFn(hk.priceCheck, () => priceWindow.startPriceCheck(false));
  }
  const bind = (accel, cmd) => {
    if (accel) tryRegister(accel, () => overlays.send(shared.mainWin, 'hud:command', cmd));
  };
  bind(hk.prev, { type: 'prev' });
  bind(hk.next, { type: 'next' });
  bind(hk.pause, { type: 'pause' });
  const omnikey = hk.omnikey ?? 'Capslock';
  if (omnikey && shared.config?.itemInfo?.omnikey !== false) {
    const ok = tryRegister(omnikey, () => {
      // Only acts with PoE2 in the foreground: one player key = one Ctrl+Alt+C.
      const fg = foregroundInfo();
      dlog('omnikey', { poeFocused: fg.poeFocused, cls: fg.className });
      if (!fg.poeFocused) return;
      shared.forceShowUntil = Date.now() + 1500;
      sendAdvancedCopy();
    });
    dlog('omnikey registrada', { key: omnikey, ok });
  }
  if (hk.toggleHud) {
    tryRegister(hk.toggleHud, () => {
      shared.config.hud = { ...(shared.config.hud || {}), enabled: shared.config?.hud?.enabled === false };
      shared.configStore.write(shared.config);
      overlays.broadcastConfig();
      shared.lastEnvKey = '';
      gameFocus.pollEnv();
    });
  }
}

Object.assign(exports, { registerHotkeys });
