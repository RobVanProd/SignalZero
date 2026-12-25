// What the browser keeps between visits, on this device only. One place for the keys, so that "delete everything"
// cannot forget one.
export const PREFIX = 'signalzero.';
export const SAVE_KEY = `${PREFIX}save.v3`;
export const SETTINGS_KEY = `${PREFIX}settings.v1`;
export const LESSON_KEY = `${PREFIX}lessons.v1`;

const area = () => { try { return globalThis.localStorage || null; } catch { return null; } };

export class Store {
  constructor(storage = area()) { this.storage = storage; this.wiped = false; }

  load(key, fallback = null) {
    try { return JSON.parse(this.storage.getItem(key)) ?? fallback; } catch { return fallback; }
  }

  /** False if the browser refuses (storage full or switched off). */
  save(key, value) {
    if (this.wiped) return true;
    try { this.storage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
  }

  /**
   * Delete everything the game has stored, and only that: other pages of the same address share this storage.
   * Nothing is written afterwards, or the page would put its own copy back while it closes.
   */
  wipe() {
    this.wiped = true;
    try {
      const keys = Array.from({ length: this.storage.length }, (_, i) => this.storage.key(i));
      for (const k of keys) if (k?.startsWith(PREFIX)) this.storage.removeItem(k);
    } catch { /* nothing was stored */ }
  }
}
