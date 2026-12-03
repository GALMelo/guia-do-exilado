'use strict';
const os = require('node:os');
const path = require('node:path');
const { app } = require('electron');
const fs = require('node:fs');

/* Diagnostic log (userData/debug.log), to investigate reported problems. */
let debugFile = null;

/**
 * The player sends this file for support: the Windows user folder (which holds the account name) becomes "~",
 * in any spelling it may take in a line (C:\Users\Name, C:/Users/Name or the JSON-escaped C:\\Users\\Name), any letter case.
 */
let homePatterns = null;
function scrubPersonal(line) {
  if (!homePatterns) {
    const home = os.homedir() || '';
    const spellings = home ? [...new Set([JSON.stringify(home).slice(1, -1), home, home.split('\\').join('/')])] : [];
    homePatterns = spellings.map((h) => new RegExp(h.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'));
  }
  let out = line;
  for (const re of homePatterns) out = out.replace(re, '~');
  return out;
}

function dlog(...args) {
  try {
    if (!debugFile) debugFile = path.join(app.getPath('userData'), 'debug.log');
    if (fs.existsSync(debugFile) && fs.statSync(debugFile).size > 512 * 1024) fs.renameSync(debugFile, debugFile + '.old');
    const line = args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' ');
    fs.appendFileSync(debugFile, new Date().toISOString() + ' ' + scrubPersonal(line) + '\n');
  } catch {
    /* ignore */
  }
}

Object.assign(exports, { dlog, scrubPersonal });
