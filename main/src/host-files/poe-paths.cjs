'use strict';
/**
 * Finds the Path of Exile 2 Client.txt by looking at the disk only
 * (default GGG, Steam and Epic folders). Does not query the game process.
 */
const fs = require('node:fs');
const path = require('node:path');

const LOG_NAMES = ['LatestClient.txt', 'Client.txt', 'KakaoClient.txt'];

function drives() {
  const list = [];
  for (let c = 67; c <= 90; c++) {
    const d = String.fromCharCode(c) + ':\\';
    try {
      if (fs.existsSync(d)) list.push(d);
    } catch {
      /* ignore */
    }
  }
  return list;
}

function steamLibraries() {
  const roots = [];
  const candidates = [
    'C:\\Program Files (x86)\\Steam',
    'C:\\Program Files\\Steam',
    ...drives().map((d) => path.join(d, 'Steam')),
    ...drives().map((d) => path.join(d, 'SteamLibrary')),
  ];
  for (const root of candidates) {
    const vdf = path.join(root, 'steamapps', 'libraryfolders.vdf');
    if (fs.existsSync(path.join(root, 'steamapps'))) roots.push(root);
    if (fs.existsSync(vdf)) {
      try {
        const text = fs.readFileSync(vdf, 'utf8');
        for (const m of text.matchAll(/"path"\s+"([^"]+)"/g)) roots.push(m[1].replace(/\\\\/g, '\\'));
      } catch {
        /* ignore */
      }
    }
  }
  return [...new Set(roots)];
}

/**
 * The folder list is computed once and kept for 10 minutes: building it looks at every drive letter, and a
 * disconnected network drive can freeze the app for several seconds on each call (automatic mode calls every 15 s).
 */
let foldersCache = { at: 0, list: [] };

function gameFolders() {
  if (foldersCache.list.length && Date.now() - foldersCache.at < 10 * 60 * 1000) return foldersCache.list;
  const folders = [];
  for (const lib of steamLibraries()) folders.push(path.join(lib, 'steamapps', 'common', 'Path of Exile 2'));
  for (const d of drives()) {
    folders.push(path.join(d, 'Program Files (x86)', 'Grinding Gear Games', 'Path of Exile 2'));
    folders.push(path.join(d, 'Program Files', 'Grinding Gear Games', 'Path of Exile 2'));
    folders.push(path.join(d, 'Grinding Gear Games', 'Path of Exile 2'));
    folders.push(path.join(d, 'Games', 'Path of Exile 2'));
    folders.push(path.join(d, 'Program Files', 'Epic Games', 'PathOfExile2'));
    folders.push(path.join(d, 'Epic Games', 'PathOfExile2'));
  }
  foldersCache = { at: Date.now(), list: [...new Set(folders)] };
  return foldersCache.list;
}

/** Returns the candidates found, most recently modified first. */
function findClientLogs() {
  const found = [];
  for (const folder of gameFolders()) {
    for (const name of LOG_NAMES) {
      const file = path.join(folder, 'logs', name);
      try {
        const st = fs.statSync(file);
        if (st.isFile()) found.push({ file, mtime: st.mtimeMs, size: st.size });
      } catch {
        /* does not exist */
      }
    }
  }
  found.sort((a, b) => b.mtime - a.mtime);
  return found;
}

module.exports = { findClientLogs };
