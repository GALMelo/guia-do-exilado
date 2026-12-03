'use strict';
const path = require('node:path');
const { app } = require('electron');
const fs = require('node:fs');

/* Diagnostic log (userData/debug.log), to investigate reported problems. */
let debugFile = null;

function dlog(...args) {
  try {
    if (!debugFile) debugFile = path.join(app.getPath('userData'), 'debug.log');
    if (fs.existsSync(debugFile) && fs.statSync(debugFile).size > 512 * 1024) fs.renameSync(debugFile, debugFile + '.old');
    fs.appendFileSync(debugFile, new Date().toISOString() + ' ' + args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' ') + '\n');
  } catch {
    /* ignore */
  }
}

Object.assign(exports, { dlog });
