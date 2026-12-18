'use strict';
const fs = require('fs');
const path = require('path');

// Tiny JSON store with debounced, atomic writes.
class Store {
  constructor(dir) {
    this.dir = dir;
    this.file = path.join(dir, 'library.json');
    this.data = null;
    this.timer = null;
  }

  load(defaultSettings) {
    try {
      this.data = JSON.parse(fs.readFileSync(this.file, 'utf8'));
    } catch {
      this.data = {};
    }
    this.data.settings = { ...defaultSettings, ...(this.data.settings || {}) };
    this.data.games = Array.isArray(this.data.games) ? this.data.games : [];
    return this.data;
  }

  save() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), 300);
  }

  flush() {
    clearTimeout(this.timer);
    fs.mkdirSync(this.dir, { recursive: true });
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2));
    fs.renameSync(tmp, this.file);
  }
}

module.exports = Store;
