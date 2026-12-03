'use strict';
/**
 * HUD window (act tracker): position, click-through and dragging.
 */
const { screen, BrowserWindow, ipcMain } = require('electron');
const { isKeyDown } = require('../app/win32.cjs');
const shared = require('../app/shared.cjs');
const { DRAG_MS, PRELOAD } = require('../app/constants.cjs');
const { dlog } = require('../app/debug-log.cjs');
const { hudSize, applyZoom, overlayZoom } = require('./zoom.cjs');
const obsMirror = require('../server/obs-mirror.cjs');
const mainWindow = require('./main-window.cjs');
const overlays = require('./overlays.cjs');

/** Initial position: bottom middle of the screen (the game usually runs borderless fullscreen). */
function defaultHudPosition() {
  const { bounds } = screen.getPrimaryDisplay();
  return {
    x: Math.round(bounds.x + (bounds.width - hudSize().width) / 2),
    y: Math.round(bounds.y + bounds.height - hudSize().height),
  };
}

function saveHudPosition() {
  if (!shared.hudWin) return;
  const [x, y] = shared.hudWin.getPosition();
  shared.config.hud = { ...(shared.config.hud || {}), pos: { x, y }, posH: hudSize().height, posV: 3 };
  shared.configStore.write(shared.config);
}

function createHudWindow() {
  // posV 3: positions saved with the old HUD size are discarded.
  let pos = shared.config?.hud?.posV === 3 && shared.config?.hud?.pos ? shared.config.hud.pos : defaultHudPosition();
  // If the HUD height changed since the position was saved, keep the bottom edge in the same place.
  if (shared.config?.hud?.posV === 3 && shared.config?.hud?.pos) {
    const savedH = shared.config.hud.posH || 134;
    if (savedH !== hudSize().height) pos = { x: pos.x, y: pos.y - (hudSize().height - savedH) };
  }
  shared.hudWin = new BrowserWindow({
    ...hudSize(),
    x: pos.x,
    y: pos.y,
    show: false,
    frame: false,
    transparent: true,
    resizable: false,
    movable: true,
    focusable: false, // clicking the HUD does not take focus from the game
    skipTaskbar: true,
    hasShadow: false,
    alwaysOnTop: true,
    fullscreenable: false,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: PRELOAD,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  shared.hudWin.setAlwaysOnTop(true, 'screen-saver');
  shared.hudWin.setVisibleOnAllWorkspaces(true);
  applyHudLock();
  shared.hudWin.loadURL(overlays.overlayUrl('hud'));
  shared.hudWin.webContents.on('did-finish-load', () => applyZoom(shared.hudWin));
  shared.hudWin.on('closed', () => (shared.hudWin = null));
  // Keeps the fixed size even if Windows rescales the window.
  shared.hudWin.on('resize', () => {
    const b = shared.hudWin.getBounds();
    if (b.width !== hudSize().width || b.height !== hudSize().height) shared.hudWin.setBounds({ x: b.x, y: b.y, ...hudSize() });
  });
  shared.lastEnvKey = '';
}

function applyHudLock() {
  if (!shared.hudWin) return;
  // Clicks always pass through the HUD; buttons and the drag handle release the mouse only while the cursor
  // is over them (see startHudHitTest). No "forward": forwarding mouse movement through the whole
  // transparent window made the game stutter when moving the mouse over the HUD.
  shared.hudWin.setIgnoreMouseEvents(true);
  hudHit = false;
  startHudHitTest();
}

let hudRects = [];
let hudHit = false;
let hudHitTimer = null;

/** Releases the HUD mouse only while the cursor is over a button (rectangles sent by the HUD). */
function startHudHitTest() {
  if (hudHitTimer) return;
  hudHitTimer = true;
  const loop = () => {
    // Far from the HUD an occasional check is enough; close to it, 25 ms so the first click is not lost.
    const next = hudHitNear ? 25 : 100;
    setTimeout(loop, next);
    hudHitNear = false;
    hudHitTick();
  };
  loop();
}

let hudHitNear = false;

function hudHitTick() {
  if (!shared.hudWin || shared.hudWin.isDestroyed() || shared.dragTimer || !shared.hudWin.isVisible()) return;
  const p = screen.getCursorScreenPoint();
  const b = shared.hudWin.getBounds();
  // Outside the HUD window there is nothing to test (and the click is never ours).
  if (p.x < b.x - 20 || p.x > b.x + b.width + 20 || p.y < b.y - 20 || p.y > b.y + b.height + 20) {
    if (hudHit && !isKeyDown(0x01)) {
      hudHit = false;
      shared.hudWin.setIgnoreMouseEvents(true);
    }
    return;
  }
  hudHitNear = true;
  const z = overlayZoom();
  // 8 px margin: the mouse is released a bit BEFORE reaching the button, so the first click is not lost.
  const m = 8;
  const inside = hudRects.some((r) => p.x >= b.x + r.x * z - m && p.x <= b.x + (r.x + r.w) * z + m && p.y >= b.y + r.y * z - m && p.y <= b.y + (r.y + r.h) * z + m);
  // While the mouse button is held it is not released (clicking and dragging slightly outside still completes the click).
  if (!inside && hudHit && isKeyDown(0x01)) return;
  if (inside !== hudHit) {
    hudHit = inside;
    shared.hudWin.setIgnoreMouseEvents(!inside);
    if (inside) dlog('hud-mouse', { liberado: true });
  }
}

function registerHudIpc() {
  ipcMain.on('hud:state', (_e, snapshot) => {
    overlays.send(shared.hudWin, 'hud:state', snapshot);
  });
  ipcMain.on('hud:ready', () => {
    overlays.send(shared.mainWin, 'hud:request-state', null);
  });
  ipcMain.on('hud:command', (_e, cmd) => {
    dlog('hud-clique', { tipo: String(cmd?.type || '') });
    if (cmd?.type === 'openRoute' && shared.mainWin) mainWindow.showMainOverGame();
    overlays.send(shared.mainWin, 'hud:command', cmd);
  });
  ipcMain.on('hud:rects', (_e, rects) => {
    hudRects = (Array.isArray(rects) ? rects : [])
      .slice(0, 20)
      .map((r) => ({ x: Number(r?.x) || 0, y: Number(r?.y) || 0, w: Number(r?.w) || 0, h: Number(r?.h) || 0 }));
  });
  ipcMain.on('hud:reset-position', () => {
    if (!shared.hudWin) return;
    const p = defaultHudPosition();
    shared.hudWin.setBounds({ ...p, ...hudSize() });
    saveHudPosition();
  });
  // Drag by the handle: the HUD follows the cursor until the button is released.
  function endHudDrag() {
    if (!shared.dragTimer) return;
    clearInterval(shared.dragTimer);
    shared.dragTimer = null;
    saveHudPosition();
  }
  ipcMain.on('hud:drag-start', () => {
    if (!shared.hudWin) return;
    endHudDrag(); // a stuck drag (button released outside the window) never locks the HUD
    const cur = screen.getCursorScreenPoint();
    const [wx, wy] = shared.hudWin.getPosition();
    const off = { x: cur.x - wx, y: cur.y - wy };
    shared.hudWin.setIgnoreMouseEvents(false);
    hudHit = true;
    let lx = null;
    let ly = null;
    const t0 = Date.now();
    shared.dragTimer = setInterval(() => {
      if (!shared.hudWin) return endHudDrag();
      // Left button released (the pointerup event may get lost): end the drag.
      if (Date.now() - t0 > 250 && !isKeyDown(0x01)) return endHudDrag();
      const p = screen.getCursorScreenPoint();
      const x = p.x - off.x;
      const y = p.y - off.y;
      if (x === lx && y === ly) return; // idle: nothing to move
      lx = x;
      ly = y;
      // setBounds with a fixed size: setPosition on scaled monitors (125%, 150%) makes the window grow.
      shared.hudWin.setBounds({ x, y, ...hudSize() });
      obsMirror.obsPushOverlay('hud');
    }, DRAG_MS);
  });
  ipcMain.on('hud:drag-end', () => endHudDrag());
}

Object.assign(exports, { createHudWindow, saveHudPosition, applyHudLock, registerHudIpc });
