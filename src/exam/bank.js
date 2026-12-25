// Everything the course can show, looked up by id: questions, generated questions (drills), practicals, manual pages
// and figures. Built once from the content files. No DOM.
import { SYLLABUS, objectiveOf } from './syllabus.js';
import { normalize } from './items.js';
import { rngOf } from './rng.js';
import { askWord } from './words.js';

export class Bank {
  /** contents: [{ id, manual, items, drills }], practicals: { '1.7': [...] }, figures: { name: fn } */
  constructor({ contents, practicals = {}, figures = {}, words = [] }) {
    this.items = new Map();
    this.drills = new Map();
    this.pages = new Map();
    this.jobs = new Map();
    this.figures = figures;
    for (const c of contents) {
      this.pages.set(c.id, c.manual || []);
      for (const raw of c.items || []) { const it = normalize(raw, c.id); this.items.set(it.id, it); }
      for (const d of c.drills || []) this.addDrill(d, c.id);
    }
    for (const [obj, list] of Object.entries(practicals)) for (const p of list) this.jobs.set(p.id, { ...p, obj, on: (p.on || []).map(x => (/^\d\.\d\./.test(x) ? x : `${obj}.${x}`)) });
    // the abbreviations are a deck of their own: "word/ACL", asked from both sides, outside the objectives' points
    this.words = new Map(words.map(w => [`word/${w.a}`, w]));
    this.practiceIds = [...[...this.items.values()].filter(i => !i.exam).map(i => i.id), ...this.drills.keys()];
    this.allIds = [...this.items.keys(), ...this.drills.keys()];
  }

  /**
   * A drill makes a question from a seed. `each` splits it into one id per entry ("gen/port:dns"), so an answer
   * counts for exactly what it was about.
   */
  addDrill(d, obj) {
    const full = p => (/^\d\.\d\./.test(p) ? p : `${obj}.${p}`);
    const add = (id, on, arg) => this.drills.set(id, { id, obj, points: on.map(full), lv: d.lv || 1, make: rng => d.make(rng, arg) });
    if (d.each) for (const [k, on] of Object.entries(d.each)) add(`gen/${d.id}:${k}`, on, k);
    else add(`gen/${d.id}`, d.on, null);
  }

  /** A question ready to be asked. The seed matters only for drills. */
  item(id, seed = 0) {
    const it = this.items.get(id);
    if (it) return it;
    if (this.words.has(id)) return { ...normalize({ id, ...askWord(this.words.get(id), [...this.words.values()], rngOf(id, seed)) }, null), made: true };
    const d = this.drills.get(id);
    if (!d) return null;
    return { ...normalize({ id, lv: d.lv, ...d.make(rngOf(id, seed)) }, d.obj), id, points: d.points, made: true };
  }

  has(id) { return this.items.has(id) || this.drills.has(id) || this.words.has(id); }
  isGenerated(id) { return this.drills.has(id); }
  isReserve(id) { return !!this.items.get(id)?.exam || this.drills.has(id); }
  pointsOf(id) { return this.items.get(id)?.points || this.drills.get(id)?.points || []; }
  objectiveOf(id) { return this.items.get(id)?.obj || this.drills.get(id)?.obj || null; }
  level(id) { return this.items.get(id)?.lv || this.drills.get(id)?.lv || 1; }
  /** ids of everything that may come up in practice (questions kept for papers are left out) */
  practice() { return this.practiceIds; }
  all() { return this.allIds; }

  practicals() { return [...this.jobs.values()]; }
  practical(id) { return this.jobs.get(id) || null; }
  practicalsOf(obj) { return this.practicals().filter(p => p.obj === obj); }
  paperPracticals() { return this.practicals().filter(p => p.exam); }

  manual(obj) { return this.pages.get(obj) || []; }
  section(ref) { const [obj, id] = ref.split('#'); return this.manual(obj).find(s => s.id === id) || null; }
  /** The manual section to read again after a question: the one it names (`see`), or the one most about its points. */
  sectionFor(item) {
    if (item.see) { const [obj, id] = item.see.includes('#') ? item.see.split('#') : [item.obj, item.see]; const s = this.section(`${obj}#${id}`); if (s) return { obj, id, title: s.title }; }
    let best = null, bestScore = 0;
    for (const point of item.points) {
      const obj = objectiveOf(point);
      for (const s of this.manual(obj)) {
        const on = (s.on || []).map(p => (/^\d\.\d\./.test(p) ? p : `${obj}.${p}`));
        const score = on.length ? on.filter(p => item.points.includes(p)).length / on.length : 0;
        if (score > bestScore) { bestScore = score; best = { obj, id: s.id, title: s.title }; }
      }
    }
    return best;
  }

  figure(name, args) { const f = this.figures[name]; return f ? f(args || {}) : null; }
}

export const objectives = SYLLABUS;
