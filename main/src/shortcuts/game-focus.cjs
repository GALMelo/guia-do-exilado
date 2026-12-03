'use strict';
/**
 * Environment: game focus and inactivity (AFK), and what changes on screen with them.
 */
const { BrowserWindow, powerMonitor } = require('electron');
const { foregroundInfo, restoreForeground, gameWindowExists, setExtraTitle, foregroundHandle } = require('../app/win32.cjs');
const shared = require('../app/shared.cjs');
const { dlog } = require('../app/debug-log.cjs');
const hotkeys = require('./hotkeys.cjs');
const macroMenu = require('../windowing/macro-menu.cjs');
const overlays = require('../windowing/overlays.cjs');
const overlayLifecycle = require('../windowing/overlay-lifecycle.cjs');
const regexMenu = require('../windowing/regex-menu.cjs');
const widgets = require('../windowing/widgets.cjs');

/** Turns global hotkeys on/off depending on whether the game (or the price window) is in the foreground. */
function syncHotkeys(fg = stableForeground()) {
  const priceFocused = !!shared.priceWin && !shared.priceWin.isDestroyed() && shared.priceWin.isFocused();
  // No focus detection = no hotkeys (fails closed: keys must never reach another window).
  const want = fg.poeFocused || priceFocused;
  if (want !== shared.hotkeysActive) {
    // Only the window class (never the title, which may hold personal data): used to find what steals focus from the game.
    dlog('foco', { jogo: want, via: fg.via || '', classe: fg.className || '(nenhuma)', nossa: BrowserWindow.getFocusedWindow() !== null });
    // Recognized by a tolerant strategy: logs how (never the window title, which may hold personal data).
    if (fg.via && fg.via !== 'classe+título') dlog('jogo reconhecido por estratégia alternativa', { via: fg.via, classe: fg.className });
    shared.hotkeysActive = want;
    hotkeys.registerHotkeys();
  }
  overlayLifecycle.trackGameForOverlays(fg.available && fg.poeFocused);
}

/* Last PoE2 window that was in the foreground: focus returns to it when the Guide goes away. */
let lastEnvSent = '';

let lastPoeHwnd = null;
let lastPoeAt = 0;
let returnHwnd = null;

/** Called when the Guide shows up: remembers the game (if it was focused recently) to give focus back on hide. */
function rememberGame() {
  if (lastPoeHwnd && Date.now() - lastPoeAt < 3000) returnHwnd = lastPoeHwnd;
  // Opened from elsewhere (tray, another app): an old handle would pull the game over what the player is using.
  else if (!shared.mainWin || shared.mainWin.isDestroyed() || !shared.mainWin.isVisible()) returnHwnd = null;
}

/** The player went back to the game by themselves (clicked it): nothing to give back later. */
function forgetGame() {
  returnHwnd = null;
}

/** Gives focus back to the game when the Guide is hidden/minimized (otherwise the game stayed unfocused until a click). */
function giveBackToGame() {
  const h = returnHwnd;
  returnHwnd = null;
  if (!h) return;
  setTimeout(() => {
    const fg = foregroundInfo();
    if (fg.available && !fg.poeFocused && (BrowserWindow.getFocusedWindow() === null)) restoreForeground(h);
  }, 80);
}

/**
 * Tolerant game focus: between windows, Windows reports "none" (or a passing window,
 * such as the Steam overlay) for an instant. That dropped hotkeys, hid the HUD and paused the timer
 * ("game keeps losing focus"). It only counts as lost if it lasts more than 700 ms.
 */
let fgLostSince = 0;

function stableForeground() {
  const fg = foregroundInfo();
  if (!fg.available || fg.poeFocused) {
    fgLostSince = 0;
    return fg;
  }
  if (!shared.lastFg?.poeFocused) return fg;
  if (!fgLostSince) fgLostSince = Date.now();
  return Date.now() - fgLostSince < 700 ? { ...fg, poeFocused: true } : fg;
}

let gameElevated = false;

// "Game not found": neither focused nor with an open window (PoE class) for more than 8 s. Checked every 3 s.
let gameMissing = false;

let gameSeenAt = Date.now();
let gameCheckAt = 0;

function updateGameMissing(fg) {
  const now = Date.now();
  if (!fg.available) {
    gameMissing = false;
    return;
  }
  if (fg.poeFocused) gameSeenAt = now;
  else if (now - gameCheckAt >= 3000) {
    gameCheckAt = now;
    if (gameWindowExists() !== false) gameSeenAt = now; // found the window (or could not check): no warning
  }
  const missing = now - gameSeenAt > 8000 && !process.env.GDE_SNAPSHOT_DIR;
  if (missing !== gameMissing) {
    gameMissing = missing;
    dlog('jogo não encontrado', { ausente: missing });
  }
}

function pollEnv() {
  setExtraTitle(shared.config?.window?.gameTitle);
  const fg = stableForeground();
  shared.lastFg = fg;
  if (fg.poeFocused && fg.available) {
    lastPoeHwnd = foregroundHandle();
    lastPoeAt = Date.now();
  }
  if (macroMenu.isMacroOpen() && !process.env.GDE_SNAPSHOT_DIR && (!fg.poeFocused || macroMenu.macroOpenMs() > 15000)) macroMenu.closeMacroMenu();
  if (regexMenu.isRegexOpen() && !process.env.GDE_SNAPSHOT_DIR && (!fg.poeFocused || regexMenu.regexOpenMs() > 30000)) regexMenu.closeRegexMenu();
  // Game running as administrator and the Guide not: Windows does not deliver global keys (only when the window really is the game).
  // Time without focus is not enough: the player may be reading the Guide with the game open.
  if (!fg.poeFocused && gameElevated && Date.now() - lastPoeAt > 10000 && !process.env.GDE_FAKE_ELEVATED && gameWindowExists() === false) {
    gameElevated = false; // the game was closed: the (!) warning goes away
    dlog('jogo como administrador', { elevado: false });
  }
  if (fg.poeFocused && fg.via && fg.gameElevated !== gameElevated) {
    gameElevated = !!fg.gameElevated;
    dlog('jogo como administrador', { elevado: gameElevated });
  }
  if (process.env.GDE_FAKE_ELEVATED) gameElevated = true; // only to see the (!) warning on screen without the game
  updateGameMissing(fg);
  syncHotkeys(fg);
  widgets.evalWidgets(fg);
  // The game may put itself on top again (also "topmost") when focused: raise the overlays again without stealing focus.
  if (fg.poeFocused) {
    try {
      if (shared.hudWin && !shared.hudWin.isDestroyed() && shared.hudWin.isVisible()) shared.hudWin.moveTop();
      widgets.raiseShownWidgets();
    } catch {
      /* ignore */
    }
  }
  const ours = BrowserWindow.getFocusedWindow() !== null;
  const idleSec = powerMonitor.getSystemIdleTime();
  const env = { focusDetection: fg.available, poeFocused: fg.poeFocused, appFocused: ours, idleSec, hotkeyConflicts: [...shared.hotkeyConflicts], gameElevated, gameMissing };
  // Only notifies the main window when something changed (AFK only matters per whole second).
  const envKey = `${env.focusDetection}|${env.poeFocused}|${env.appFocused}|${Math.floor(idleSec)}|${env.hotkeyConflicts.join(',')}|${gameElevated}|${gameMissing}`;
  if (envKey !== lastEnvSent) {
    lastEnvSent = envKey;
    overlays.send(shared.mainWin, 'env:update', env);
  }

  // The HUD only shows inside the game: PoE2 in the foreground and the character in an area
  // (hidden on the login/character selection screen and when another window, the app included, is in front).
  if (shared.hudWin && !shared.hudWin.isDestroyed()) {
    const wanted = shared.config?.hud?.enabled !== false;
    const onlyWithGame = shared.config?.hud?.onlyWithGame !== false;
    // Character in the atlas/endgame (campaign done): the act tracker does not show.
    const hideOutside = shared.config?.hud?.hideOutsideCampaign !== false;
    const inGame = shared.game.hasArea && !shared.game.atLogin && (!hideOutside || shared.game.campaign);
    const focusOk = !onlyWithGame || !fg.available || fg.poeFocused || shared.dragTimer !== null || (shared.overGame && !!shared.mainWin && shared.mainWin.isVisible());
    const visible = wanted && inGame && focusOk;
    const key = String(visible);
    if (key !== shared.lastEnvKey) {
      shared.lastEnvKey = key;
      if (visible) shared.hudWin.showInactive();
      else shared.hudWin.hide();
    }
  }
}

Object.assign(exports, { rememberGame, forgetGame, giveBackToGame, pollEnv, syncHotkeys });
