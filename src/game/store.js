// What the browser keeps between visits, on this device only. One place for the keys, so that "delete everything"
// cannot forget one.
export const PREFIX = 'signalzero.';
export const SAVE_KEY = `${PREFIX}save.v3`;
export const SETTINGS_KEY = `${PREFIX}settings.v1`;
export const LESSON_KEY = `${PREFIX}lessons.v1`;
/** Which tab goes on with the shift or with the lesson. The mark may vanish by itself: see claim(). */
const TAB = `${PREFIX}tab.`;
export const tabKey = what => TAB + what;
export const isTabKey = key => !!key?.startsWith(TAB);

const area = () => { try { return globalThis.localStorage || null; } catch { return null; } };

export class Store {
  constructor(storage = area()) { this.storage = storage; this.wiped = false; this.tab = Math.random().toString(36).slice(2, 12); }

  load(key, fallback = null) {
    try { return JSON.parse(this.storage.getItem(key)) ?? fallback; } catch { return fallback; }
  }

  /** False if the browser refuses (storage full or switched off). */
  save(key, value) {
    if (this.wiped) return true;
    try { this.storage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
  }

  /**
   * A shift ('shift') and a lesson ('lesson') go on in one tab: the one that opened it last. Every tab asks before it
   * writes. What the browser tells a tab about others would not be enough: a page that comes back from the memory of the
   * back button has heard nothing.
   */
  claim(what) {
    if (this.save(tabKey(what), this.tab)) return;
    try { this.storage.removeItem(tabKey(what)); } catch { /* nothing can be stored: nobody writes over anything */ }
  }

  owns(what) {
    const tab = this.load(tabKey(what));
    return tab === null || tab === this.tab;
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
