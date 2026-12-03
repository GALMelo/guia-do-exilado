'use strict';
/**
 * Price check window (modeled on Exiled Exchange 2): open, place, drag and close.
 */
const { BrowserWindow, screen, ipcMain } = require('electron');
const { modifiersOf, foregroundInfo, foregroundHandle, copyItemForPrice, restoreForeground, isKeyDown } = require('../app/win32.cjs');
const shared = require('../app/shared.cjs');
const { DRAG_MS, PRELOAD } = require('../app/constants.cjs');
const { dlog } = require('../app/debug-log.cjs');
const { priceWidth, applyZoom, priceZoom } = require('./zoom.cjs');
const obsMirror = require('../server/obs-mirror.cjs');
const clipboardWatch = require('../shortcuts/clipboard-watch.cjs');
const itemWindow = require('./item-window.cjs');
const overlays = require('./overlays.cjs');
const priceTipWindow = require('./price-tip.cjs');

const priceState = { visible: false, locked: false, engaged: false, holdMods: [], anchor: { x: 0, y: 0 }, shownAt: 0, height: 400, pending: null, lastKey: 0, prevFg: null, gameHwnd: null, guardUntil: 0, pinned: false, moved: null };
let priceWatch = null;
let pricePoll = null;

function createPriceWindow() {
  shared.priceWin = new BrowserWindow({
    width: priceWidth(),
    height: priceState.height,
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
  shared.priceWin.setAlwaysOnTop(true, 'screen-saver');
  // When typing ends, give focus back to the game (the window becomes non-focusable again).
  shared.priceWin.on('blur', () => {
    if (shared.priceWin && !shared.priceWin.isDestroyed()) shared.priceWin.setFocusable(false);
  });
  shared.priceWin.loadURL(overlays.overlayUrl('price', 'price'));
  shared.priceWin.webContents.on('did-finish-load', () => applyZoom(shared.priceWin));
  shared.priceWin.on('move', () => obsMirror.obsPushOverlay('price'));
  shared.priceWin.on('closed', () => (shared.priceWin = null));
}

/**
 * Same position as Exiled Exchange 2: next to the game's side panel, opposite the cursor
 * (cursor on the right half → window left of the right panel; otherwise right of the left panel).
 * The game panel is 986/1600 of the screen height.
 */
function placePriceWindow() {
  if (!shared.priceWin) return;
  const c = priceState.anchor;
  const { bounds } = screen.getDisplayNearestPoint(c);
  const w = priceWidth();
  const h = Math.min(priceState.height, bounds.height - 12);
  const panel = Math.round(bounds.height * (986 / 1600));
  const x = c.x - bounds.x > bounds.width / 2 ? bounds.x + bounds.width - panel - w : bounds.x + panel;
  const y = bounds.y + 6;
  // Window dragged by the player: keeps its place (only the height changes) until the next check.
  if (priceState.moved) {
    const m = priceState.moved;
    const d = screen.getDisplayNearestPoint({ x: m.x, y: m.y }).bounds;
    const mh = Math.min(priceState.height, d.height - 12);
    return shared.priceWin.setBounds({ x: Math.round(Math.min(Math.max(d.x, m.x), d.x + d.width - w)), y: Math.round(Math.min(Math.max(d.y, m.y), d.y + d.height - mh)), width: w, height: mh });
  }
  shared.priceWin.setBounds({ x: Math.round(Math.max(bounds.x, x)), y, width: w, height: h });
}

/** Dragging the price window by the top bar: it follows the cursor until the button is released. */
let priceDragTimer = null;

function endPriceDrag() {
  if (!priceDragTimer) return;
  clearInterval(priceDragTimer);
  priceDragTimer = null;
}

let priceBooting = false;
let pendingPrice = null;

function showPrice(text, locked) {
  if (shared.priceWin && shared.priceWin.__ready) return doShowPrice(text, locked);
  pendingPrice = { text, locked };
  if (priceBooting) return;
  priceBooting = true;
  void (async () => {
    try {
      if (!shared.priceWin) createPriceWindow();
      if (await overlays.whenOverlayReady(shared.priceWin, 'app-price-check') && pendingPrice) doShowPrice(pendingPrice.text, pendingPrice.locked);
    } catch (err) {
      dlog('erro ao abrir a checagem de preço', String(err?.message || err));
    } finally {
      priceBooting = false;
      pendingPrice = null;
    }
  })();
}

function doShowPrice(text, locked) {
  if (!shared.priceWin) return;
  // The listing preview is only created on the first check (when the player may hover a row).
  if (!shared.priceTipWin) priceTipWindow.createPriceTipWindow();
  itemWindow.hideItem();
  priceState.anchor = screen.getCursorScreenPoint();
  priceState.shownAt = Date.now();
  priceState.visible = true;
  priceState.locked = !!locked;
  priceState.engaged = false;
  priceState.guardUntil = Date.now() + 1500;
  priceState.pinned = false;
  priceState.moved = null;
  endPriceDrag();
  priceState.holdMods = modifiersOf(locked ? shared.config?.hotkeys?.priceLocked : shared.config?.hotkeys?.priceCheck);
  startPriceWatch();
  overlays.send(shared.priceWin, 'price:show', { text, locked: !!locked });
  placePriceWindow();
  shared.priceWin.showInactive();
  if (shared.obs?.running) obsMirror.obsMirrorTick();
}

function hidePrice() {
  endPriceDrag();
  if (!shared.priceWin || !priceState.visible) return;
  priceState.visible = false;
  stopPriceWatch();
  priceTipWindow.hidePriceTip();
  // Closed while the player was typing in it (Esc, × or a click): hiding a focused window does not hand focus back
  // to the game, and hotkeys only work with the game in front ("Ctrl+Alt+D does nothing until I click the game").
  const hadFocus = shared.priceWin.isFocused();
  const back = priceState.prevFg || priceState.gameHwnd;
  priceState.prevFg = null;
  shared.priceWin.setFocusable(false);
  shared.priceWin.hide();
  if (hadFocus && back) restoreForeground(back);
}

/**
 * Two modes, like Exiled Exchange 2:
 *  - "auto-close" (default Ctrl+D): closes when the mouse moves away; holding Ctrl keeps it open;
 *  - "no auto-close" (default Ctrl+Alt+D): stays open until Esc, × or a click outside.
 * One press = one item copy and one search.
 */
function startPriceCheck(locked) {
  const now = Date.now();
  // Key auto-repeat (starts ~500 ms later): ignored while waiting for the item or right after opening.
  if (now - priceState.lastKey < 350 || priceState.pending || (priceState.visible && now - priceState.shownAt < 1200)) return;
  priceState.lastKey = now;
  const fg = foregroundInfo();
  const ours = !!shared.priceWin && !shared.priceWin.isDestroyed() && shared.priceWin.isFocused();
  if (!fg.poeFocused && !ours) {
    dlog('preço: atalho ignorado (jogo sem foco)', { cls: fg.className || '' });
    return;
  }
  if (priceState.visible && priceState.locked && locked) {
    hidePrice();
    return;
  }
  // Remembers the game window: if something steals its focus right after the price window opens, focus goes back.
  if (fg.poeFocused) priceState.gameHwnd = foregroundHandle();
  const accel = locked ? shared.config?.hotkeys?.priceLocked : shared.config?.hotkeys?.priceCheck;
  priceState.pending = { locked, until: now + 1500 };
  copyItemForPrice(accel || '', !locked);
  // Checks the clipboard every 40 ms while waiting for the item (like Exiled Exchange 2: 48 ms).
  if (pricePoll) clearInterval(pricePoll);
  pricePoll = setInterval(() => {
    if (!priceState.pending || Date.now() > priceState.pending.until) {
      // The game did not answer the item copy in time (no item under the cursor, or the keys did not reach it).
      if (priceState.pending) dlog('preço: o jogo não copiou o item a tempo', { locked: priceState.pending.locked });
      clearInterval(pricePoll);
      pricePoll = null;
      priceState.pending = null;
      return;
    }
    void clipboardWatch.clipboardTick();
  }, 40);
}

function startPriceWatch() {
  if (priceWatch) return;
  priceWatch = setInterval(priceTick, 60);
}

function stopPriceWatch() {
  if (priceWatch) clearInterval(priceWatch);
  priceWatch = null;
}

let priceKeyWasDown = false;

/** Closes on: Esc, click outside or (in "auto-close" mode) moving the mouse away without holding Ctrl. */
function priceTick() {
  if (!priceState.visible || !shared.priceWin || shared.priceWin.isDestroyed()) return stopPriceWatch();
  const p = screen.getCursorScreenPoint();
  const b = shared.priceWin.getBounds();
  const inside = p.x >= b.x && p.x <= b.x + b.width && p.y >= b.y && p.y <= b.y + b.height;
  const age = Date.now() - priceState.shownAt;
  // Safety net: if the game lost focus without the player asking (the price window must never take it), give it back.
  if (Date.now() < priceState.guardUntil && priceState.gameHwnd && !shared.priceWin.isFocused() && !foregroundInfo().poeFocused) restoreForeground(priceState.gameHwnd);
  // Left click outside the window = the "hide-on-blur" of Exiled Exchange 2.
  const click = isKeyDown(0x01);
  // Pinned: only closes with ×, Esc or unpinning (like "Require using the close button" in PoE Overlay II).
  // Meant for screenshots: neither a click outside nor a distant mouse closes the window.
  if (priceState.pinned) {
    priceKeyWasDown = click;
    return;
  }
  if (click && !priceKeyWasDown && !inside && age > 500 && !shared.priceWin.isFocused()) {
    priceKeyWasDown = true;
    return hidePrice();
  }
  priceKeyWasDown = click;
  if (priceState.locked) return;
  if (inside) {
    priceState.engaged = true;
    return;
  }
  const holding = priceState.holdMods.some((m) => isKeyDown(m === 'ctrl' ? 0x11 : m === 'alt' ? 0x12 : 0x10));
  if (holding || age < 600) return;
  // Before entering the window, distance is measured to the item spot; afterwards, to the window itself.
  const margin = Math.round(40 * priceZoom());
  let dist;
  if (priceState.engaged) {
    const dx = Math.max(b.x - p.x, 0, p.x - (b.x + b.width));
    const dy = Math.max(b.y - p.y, 0, p.y - (b.y + b.height));
    dist = Math.hypot(dx, dy);
  } else {
    dist = Math.hypot(p.x - priceState.anchor.x, p.y - priceState.anchor.y);
  }
  if (dist > margin) hidePrice();
}

function registerPriceIpc() {
  ipcMain.on('price:size', (_e, height) => {
    priceState.height = Math.max(120, Math.min(1600, Math.round((Number(height) || 400) * priceZoom())));
    if (priceState.visible) placePriceWindow();
  });
  ipcMain.on('price:close', () => hidePrice());
  ipcMain.on('price:drag-start', () => {
    if (!shared.priceWin || shared.priceWin.isDestroyed() || !priceState.visible) return;
    endPriceDrag();
    priceTipWindow.hidePriceTip();
    const cur = screen.getCursorScreenPoint();
    const b0 = shared.priceWin.getBounds();
    const off = { x: cur.x - b0.x, y: cur.y - b0.y };
    let lx = null;
    let ly = null;
    const t0 = Date.now();
    priceDragTimer = setInterval(() => {
      if (!shared.priceWin || shared.priceWin.isDestroyed() || !priceState.visible) return endPriceDrag();
      if (Date.now() - t0 > 250 && !isKeyDown(0x01)) return endPriceDrag();
      const p = screen.getCursorScreenPoint();
      const x = p.x - off.x;
      const y = p.y - off.y;
      if (x === lx && y === ly) return;
      lx = x;
      ly = y;
      // Only counts as "dragged" once the cursor really moves (a plain click does not move it).
      if (!priceState.moved && Math.hypot(p.x - cur.x, p.y - cur.y) < 4) return;
      priceState.moved = { x, y };
      priceState.engaged = true;
      const w = shared.priceWin.getBounds();
      shared.priceWin.setBounds({ x: Math.round(x), y: Math.round(y), width: w.width, height: w.height });
    }, DRAG_MS);
  });
  ipcMain.on('price:drag-end', () => endPriceDrag());
  ipcMain.on('price:pin', (_e, on) => {
    priceState.pinned = !!on;
  });
  ipcMain.on('price:focus', () => {
    // Only when the player clicks a number field: the window becomes focusable to receive the keyboard.
    if (!shared.priceWin || shared.priceWin.isDestroyed() || !priceState.visible) return;
    priceState.engaged = true;
    if (!shared.priceWin.isFocused()) priceState.prevFg = foregroundHandle();
    shared.priceWin.setFocusable(true);
    shared.priceWin.focus();
  });
  ipcMain.on('price:blur', () => {
    if (!shared.priceWin || shared.priceWin.isDestroyed()) return;
    shared.priceWin.blur();
    shared.priceWin.setFocusable(false);
    // Gives focus back to the game, otherwise hotkeys only return after a click on it.
    if (priceState.prevFg) restoreForeground(priceState.prevFg);
    priceState.prevFg = null;
    priceState.guardUntil = Date.now() + 1500;
  });
}

/** Is the price window on screen? */
function isPriceVisible() {
  return priceState.visible;
}

/** A price check is waiting for the item copy (it may already be too old to use). */
function hasPendingPrice() {
  return !!priceState.pending;
}

/** The player has just pressed the price hotkey and the item copy is still expected. */
function priceRequested() {
  return !!priceState.pending && Date.now() < priceState.pending.until;
}

/** Hands over the waiting price check (or null) and clears it. */
function takePendingPrice() {
  const pend = priceState.pending;
  priceState.pending = null;
  return pend;
}

Object.assign(exports, { createPriceWindow, isPriceVisible, hasPendingPrice, priceRequested, takePendingPrice, hidePrice, showPrice, startPriceCheck, registerPriceIpc });
