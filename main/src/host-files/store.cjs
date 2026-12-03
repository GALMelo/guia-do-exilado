'use strict';
/**
 * Simple JSON persistence inside the user data folder.
 *
 * Protects the player's data: a file that cannot be read is kept aside (name.corrupt-<time>.json) and the last good copy
 * (name.bak.json) is used instead; a write that fails is reported through onProblem instead of being lost silently.
 */
const fs = require('node:fs');
const path = require('node:path');

class JsonStore {
  /**
   * @param {string} dir
   * @param {string} name
   * @param {(problem: { kind: 'corrupt' | 'write', file: string, restored?: boolean, error?: string }) => void} [onProblem]
   */
  constructor(dir, name, onProblem) {
    this.file = path.join(dir, name + '.json');
    this.backup = path.join(dir, name + '.bak.json');
    this.onProblem = onProblem || (() => {});
    fs.mkdirSync(dir, { recursive: true });
  }

  read() {
    let text;
    try {
      text = fs.readFileSync(this.file, 'utf8');
    } catch (err) {
      if (err && err.code === 'ENOENT') return null; // first launch
      this.onProblem({ kind: 'write', file: this.file, error: String((err && err.code) || err) });
      return this.readBackup();
    }
    try {
      return JSON.parse(text);
    } catch {
      // Keeps the damaged file for the player (or for support) and falls back to the last good copy.
      const aside = this.file.replace(/\.json$/, `.corrupt-${Date.now()}.json`);
      try {
        fs.renameSync(this.file, aside);
      } catch {
        /* the copy aside is a courtesy: the backup below still protects the data */
      }
      const restored = this.readBackup();
      this.onProblem({ kind: 'corrupt', file: this.file, restored: restored !== null });
      return restored;
    }
  }

  readBackup() {
    try {
      return JSON.parse(fs.readFileSync(this.backup, 'utf8'));
    } catch {
      return null;
    }
  }

  /** @returns {boolean} false when the data could not be saved (disk full, file locked, no permission). */
  write(data) {
    const tmp = this.file + '.tmp';
    try {
      fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
      // The previous version becomes the backup; it is only replaced by a file that was written completely.
      if (fs.existsSync(this.file)) fs.copyFileSync(this.file, this.backup);
      fs.renameSync(tmp, this.file);
      return true;
    } catch (err) {
      this.onProblem({ kind: 'write', file: this.file, error: String((err && err.code) || err) });
      return false;
    }
  }
}

module.exports = { JsonStore };
