'use strict';
/**
 * Chat messages sent to the game: one player choice = one message.
 */
const { foregroundInfo, sendChatPaste } = require('../app/win32.cjs');
const { clipboard } = require('electron');
const shared = require('../app/shared.cjs');
const { dlog } = require('../app/debug-log.cjs');
const clipboardWatch = require('./clipboard-watch.cjs');

/** Pending restore of the player's clipboard after a chat message. */
let clipRestore = null;

function cancelClipRestore() {
  if (clipRestore) clearTimeout(clipRestore.timer);
  clipRestore = null;
}

/** One player choice = one chat message (Enter, Ctrl+V, Enter). */
async function sendChatCommand(command) {
  // One key = one message: only the first line counts (a line break in the text would send more than one message).
  const text = String(command || '').split(/\r?\n/)[0].trim().slice(0, 256);
  if (!text || !foregroundInfo().poeFocused) return;
  shared.suppressClipUntil = Date.now() + 2000;
  // A second message right after another: the clipboard still holds the first one, so keeps what was saved before it.
  const previous = clipRestore ? clipRestore.text : await clipboardWatch.readClipboardText();
  cancelClipRestore();
  await clipboard.writeText(text);
  sendChatPaste();
  // A whisper starts with the other player's name, which does not go to the log.
  dlog('chat macro', { command: text.startsWith('@') ? 'whisper' : text.split(' ')[0] });
  // Restores what was in the clipboard.
  const timer = setTimeout(() => {
    clipRestore = null;
    void clipboard.writeText(previous);
  }, 500);
  clipRestore = { text: previous, timer };
}

Object.assign(exports, { sendChatCommand, cancelClipRestore });
