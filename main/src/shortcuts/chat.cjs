'use strict';
/**
 * Chat messages sent to the game: one player choice = one message.
 */
const { foregroundInfo, sendChatPaste, clipboardSequence } = require('../app/win32.cjs');
const { clipboard } = require('electron');
const shared = require('../app/shared.cjs');
const { dlog } = require('../app/debug-log.cjs');
const clipboardWatch = require('./clipboard-watch.cjs');

/**
 * Time before the player's clipboard comes back. Long enough for a game hitch: if the queued Ctrl+V ran after the
 * restore, the game would paste (and send) whatever the player had copied before.
 */
const RESTORE_MS = 1500;

/** Pending restore of the player's clipboard after a chat message. */
let clipRestore = null;

function cancelClipRestore() {
  if (clipRestore) clearTimeout(clipRestore.timer);
  clipRestore = null;
}

/** What the player had copied: text, or else an image (other formats, such as files, cannot be kept). */
async function saveClipboard() {
  const text = await clipboardWatch.readClipboardText();
  if (text) return { text, image: null };
  const image = clipboard.readImage();
  return { text: '', image: image && !image.isEmpty() ? image : null };
}

/** Messages go one after the other: a second key press waits for the first message to be pasted. */
let sending = Promise.resolve();

/**
 * One player choice = one chat message (Enter, Ctrl+V, Enter).
 * @param {string} command text of the message
 * @param {string} [heldAccelerator] hotkey that triggered it (its modifiers may still be held down)
 */
function sendChatCommand(command, heldAccelerator = '') {
  const next = sending.then(() => sendOne(command, heldAccelerator));
  // A failed message does not block the next ones; the caller logs the error.
  sending = next.catch(() => {});
  return next;
}

async function sendOne(command, heldAccelerator) {
  // One key = one message: only the first line counts (a line break in the text would send more than one message).
  const text = String(command || '').split(/\r?\n/)[0].trim().slice(0, 256);
  if (!text || !foregroundInfo().poeFocused) return;
  shared.suppressClipUntil = Date.now() + RESTORE_MS + 1000;
  // A second message right after another: the clipboard still holds the first one, so keeps what was saved before it.
  const saved = clipRestore ? clipRestore.saved : await saveClipboard();
  cancelClipRestore();
  clipboard.writeText(text);
  const ourSeq = clipboardSequence();
  sendChatPaste(heldAccelerator);
  // A whisper starts with the other player's name, which does not go to the log.
  dlog('chat macro', { command: text.startsWith('@') ? 'whisper' : text.split(' ')[0] });
  // Restores what was in the clipboard, unless the player copied something else meanwhile.
  const timer = setTimeout(() => {
    clipRestore = null;
    // Nothing was copied before: the message stays in the clipboard rather than wiping it.
    if (!saved.text && !saved.image) return;
    // The player copied something else meanwhile (without the sequence number, compares the text).
    if (ourSeq !== null ? clipboardSequence() !== ourSeq : clipboard.readText() !== text) return;
    if (saved.image) clipboard.writeImage(saved.image);
    else clipboard.writeText(saved.text);
  }, RESTORE_MS);
  clipRestore = { saved, timer };
}

Object.assign(exports, { sendChatCommand, cancelClipRestore });
