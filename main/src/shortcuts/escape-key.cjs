'use strict';
/**
 * ESC with the game focused.
 */
const { isKeyDown, sendKeyTap } = require('../app/win32.cjs');
const { globalShortcut } = require('electron');
const shared = require('../app/shared.cjs');
const itemWindow = require('../windowing/item-window.cjs');
const macroMenu = require('../windowing/macro-menu.cjs');
const mainWindow = require('../windowing/main-window.cjs');
const priceWindow = require('../windowing/price-window.cjs');
const regexMenu = require('../windowing/regex-menu.cjs');

/**
 * ESC with PoE2 focused, like Exile-UI (Hotkeys_ESC):
 * - Held for 250 ms: opens the Guide over the game; the game does not receive ESC (no pause).
 * - Quick tap: first closes whatever is ours (macro menu, item info); if there is nothing,
 *   forwards ONE ESC to the game.
 */
let escWatch = null;

function onEscHotkey() {
  if (escWatch) return; // auto-repeat while the key is held down
  const started = Date.now();
  const holdMs = shared.config?.window?.escHoldMs || 250;
  let opened = false;
  shared.escHeld = true;
  escWatch = setInterval(() => {
    const down = isKeyDown(0x1b);
    if (down && !opened && Date.now() - started >= holdMs) {
      opened = true;
      itemWindow.hideItem();
      priceWindow.hidePrice();
      if (macroMenu.isMacroOpen()) macroMenu.closeMacroMenu();
      if (regexMenu.isRegexOpen()) regexMenu.closeRegexMenu();
      mainWindow.showMainOverGame();
    }
    if (!down || Date.now() - started > 10000) {
      clearInterval(escWatch);
      escWatch = null;
      shared.escHeld = false;
      if (opened) return;
      if (macroMenu.isMacroOpen()) macroMenu.closeMacroMenu();
      else if (regexMenu.isRegexOpen()) regexMenu.closeRegexMenu();
      else if (itemWindow.isItemVisible()) itemWindow.hideItem();
      else if (priceWindow.isPriceVisible()) priceWindow.hidePrice();
      else passEscToGame();
    }
  }, 20);
}

/** Forwards ESC to the game: releases the hotkey, sends the key and registers it again. */
function passEscToGame() {
  try {
    globalShortcut.unregister('Escape');
  } catch {
    /* ignore */
  }
  sendKeyTap(0x1b);
  setTimeout(() => {
    if (shared.hotkeysActive && shared.config?.window?.escMenu !== false) {
      try {
        globalShortcut.register('Escape', onEscHotkey);
      } catch {
        /* ignore */
      }
    }
  }, 60);
}

Object.assign(exports, { onEscHotkey });
