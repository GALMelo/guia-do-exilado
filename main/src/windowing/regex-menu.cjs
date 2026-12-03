'use strict';
/**
 * Quick regex menu (F6): pick a search without opening the app.
 */
const { BrowserWindow, screen, globalShortcut, clipboard, ipcMain } = require('electron');
const { foregroundInfo, sendCtrlTap } = require('../app/win32.cjs');
const shared = require('../app/shared.cjs');
const { PRELOAD } = require('../app/constants.cjs');
const { dlog } = require('../app/debug-log.cjs');
const { regexWidth, applyZoom } = require('./zoom.cjs');
const chat = require('../shortcuts/chat.cjs');
const itemWindow = require('./item-window.cjs');
const macroMenu = require('./macro-menu.cjs');
const overlays = require('./overlays.cjs');

const regexState = { visible: false, shownAt: 0, height: 400 };

const REGEX_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'Up', 'Down', 'Return'];
/** Esc registered by this menu (only with the app's ESC turned off; otherwise the global ESC closes the menu). */
let escBound = false;

function regexItems() {
  const q = shared.config?.regex?.quick || {};
  const saved = Array.isArray(shared.config?.regex?.saved) ? shared.config.regex.saved : [];
  let list = saved.filter((s) => s && Array.isArray(s.variants) && s.variants.some((v) => typeof v === 'string' && v));
  if (q.onlyFavorites !== false) {
    const favs = list.filter((s) => s.fav);
    if (favs.length) list = favs;
  }
  return list.slice(0, 9).map((s) => ({
    id: String(s.id),
    name: String(s.name || '').slice(0, 60),
    variants: s.variants.filter((v) => typeof v === 'string' && v).slice(0, 10).map((v) => v.slice(0, 500)),
  }));
}

function createRegexWindow() {
  shared.regexWin = new BrowserWindow({
    width: regexWidth(),
    height: regexState.height,
    show: false,
    frame: false,
    transparent: true,
    resizable: false,
    focusable: false,
    skipTaskbar: true,
    hasShadow: false,
    alwaysOnTop: true,
    fullscreenable: false,
    backgroundColor: '#00000000',
    webPreferences: { preload: PRELOAD, contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  shared.regexWin.setAlwaysOnTop(true, 'screen-saver');
  shared.regexWin.loadURL(overlays.overlayUrl('regex-quick', 'regex'));
  shared.regexWin.webContents.on('did-finish-load', () => applyZoom(shared.regexWin));
  shared.regexWin.on('closed', () => (shared.regexWin = null));
}

function placeRegexWindow() {
  // Always next to the mouse.
  const c = screen.getCursorScreenPoint();
  const { bounds } = screen.getDisplayNearestPoint(c);
  const w = regexWidth();
  const h = Math.min(regexState.height, bounds.height - 20);
  let x = c.x + 24;
  if (x + w > bounds.x + bounds.width - 10) x = c.x - w - 24;
  let y = c.y - Math.round(h / 3);
  x = Math.max(bounds.x + 10, Math.min(x, bounds.x + bounds.width - w - 10));
  y = Math.max(bounds.y + 10, Math.min(y, bounds.y + bounds.height - h - 10));
  shared.regexWin.setBounds({ x: Math.round(x), y: Math.round(y), width: w, height: h });
}

let regexBooting = false;

async function openRegexMenu() {
  if (regexBooting || !foregroundInfo().poeFocused) return;
  if (!shared.regexWin || !shared.regexWin.__ready) {
    regexBooting = true;
    let ok = false;
    try {
      if (!shared.regexWin) createRegexWindow();
      ok = await overlays.whenOverlayReady(shared.regexWin, '.menu');
    } finally {
      regexBooting = false;
    }
    if (!ok || !shared.regexWin || !foregroundInfo().poeFocused) return;
  }
  const items = regexItems();
  const q = shared.config?.regex?.quick || {};
  macroMenu.closeMacroMenu();
  itemWindow.hideItem();
  overlays.send(shared.regexWin, 'regex:show', { items, last: q.remember !== false ? q.lastId || null : null });
  placeRegexWindow();
  shared.regexWin.showInactive();
  regexState.visible = true;
  regexState.shownAt = Date.now();
  // While the menu is open, 1–9, arrows and Enter choose; Esc closes.
  for (const k of REGEX_KEYS) {
    try {
      globalShortcut.register(k, () => overlays.send(shared.regexWin, 'regex:key', k));
    } catch {
      /* key already taken */
    }
  }
  if (shared.config?.window?.escMenu === false) {
    try {
      escBound = globalShortcut.register('Escape', closeRegexMenu) || escBound;
    } catch {
      /* key already taken */
    }
  }
}

function closeRegexMenu() {
  if (!regexState.visible) return;
  regexState.visible = false;
  const keys = escBound ? [...REGEX_KEYS, 'Escape'] : REGEX_KEYS;
  escBound = false;
  for (const k of keys) {
    try {
      globalShortcut.unregister(k);
    } catch {
      /* ignore */
    }
  }
  shared.regexWin?.hide();
}

/** Waits (ms) before Ctrl+F and between Ctrl+F and Ctrl+V (tested by the author in game on 2026-11-30: 15 + 45 worked great). */
const PASTE_WAIT_BEFORE_FIND = 15;

const PASTE_WAIT_BEFORE_PASTE = 45;

/** One player choice = the search goes to the clipboard and into the search field. */
async function pickRegex(id, variantIndex) {
  const item = regexItems().find((s) => s.id === String(id));
  if (!item) return;
  const text = item.variants[Math.max(0, Math.min(item.variants.length - 1, Number(variantIndex) || 0))];
  const q = shared.config?.regex?.quick || {};
  shared.suppressClipUntil = Date.now() + 2000;
  // A chat message sent just before must not put the old clipboard back over the search.
  chat.cancelClipRestore();
  try {
    // The paste only goes after the search really is in the clipboard (writing is asynchronous).
    await clipboard.writeText(text);
  } catch (err) {
    dlog('regex rapida erro', String(err && err.message ? err.message : err));
    return;
  }
  if (q.remember !== false && q.lastId !== item.id) {
    shared.config.regex = { ...(shared.config.regex || {}), quick: { ...q, lastId: item.id } };
    shared.configStore.write(shared.config);
    overlays.broadcastConfig();
  }
  if (q.closeAfter !== false) closeRegexMenu();
  dlog('regex rapida', { id: item.id });
  // With PoE2 in the foreground: Ctrl+F (focuses the search field) and Ctrl+V (pastes the search).
  if (foregroundInfo().poeFocused) {
    // Waits: the 1st lets the chosen key be released; the 2nd gives the game time to focus the field before pasting.
    // They only change timing, not the number of keys: one player choice = Ctrl+F and Ctrl+V, as before.
    setTimeout(() => {
      sendCtrlTap(0x46);
      setTimeout(() => sendCtrlTap(0x56), PASTE_WAIT_BEFORE_PASTE);
    }, PASTE_WAIT_BEFORE_FIND);
  }
}

function registerRegexIpc() {
  ipcMain.on('regex:pick', (_e, id, variant) => pickRegex(id, variant));
  ipcMain.on('regex:close', () => closeRegexMenu());
  ipcMain.on('regex:size', (_e, height) => {
    regexState.height = Math.max(80, Math.min(900, Math.ceil(Number(height) || 400)));
    if (shared.regexWin && regexState.visible) placeRegexWindow();
  });
}

/** Is the quick regex menu on screen? */
function isRegexOpen() {
  return regexState.visible;
}

/** How long the quick regex menu has been open, in ms. */
function regexOpenMs() {
  return Date.now() - regexState.shownAt;
}

/** Marks the menu as shown without the usual opening (visual tests). */
function markRegexShown() {
  regexState.visible = true;
  regexState.shownAt = Date.now();
}

Object.assign(exports, { createRegexWindow, isRegexOpen, regexOpenMs, markRegexShown, closeRegexMenu, openRegexMenu, regexItems, registerRegexIpc });
