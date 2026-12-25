// Everything the course can show, looked up by id: questions, generated questions (drills), practicals, manual pages
// and figures. Built once from the content files. No DOM.
import { SYLLABUS, objectiveOf } from './syllabus.js';
import { normalize } from './items.js';
import { rngOf } from './rng.js';
import { askWord } from './words.js';
import { termsOf, askTerm } from './asks.js';
import { plain, texts } from './markup.js';

const FILLER = new Set('the and for that with this are not can you your its it one two has have was were from into they them their there then than but which what when who how why does did only all any each other more most some such will would could should may must out off over under between because been being also very just like same both many much'.split(' '));
/** The words of a text that say what it is about, without their endings. */
const stems = text => plain(text).toLowerCase().replace(/[^a-z0-9./:-]+/g, ' ').split(' ').map(w => w.replace(/^[./:-]+|[./:-]+$/g, '')).filter(w => w.length > 1 && !FILLER.has(w)).map(w => (w.length > 4 ? w.replace(/ies$/, 'y').replace(/(es|s|ed|ing)$/, '') : w));

/**
 * The last section of a page: the exam's own words for what the page has explained in plain ones. An exam is written in
 * the language of the trade, and whoever knows a thing only by its everyday name does not recognize it there.
 */
const examWords = terms => ({ id: 'exam-words', title: 'In the words of the exam', on: [], words: true, body: [
  'Exam questions are more formal than this page. These are the words they use for what you have just read.',
  { table: { cols: ['The exam says', 'It means'], rows: terms, cover: 1 } },
] });

export class Bank {
  /** contents: [{ id, manual, terms, items, drills }], practicals: { '1.7': [...] }, figures: { name: fn } */
  constructor({ contents, practicals = {}, figures = {}, words = [], asks = [] }) {
    this.items = new Map();
    this.drills = new Map();
    this.pages = new Map();
    this.terms = new Map();
    this.jobs = new Map();
    this.figures = figures;
    for (const c of contents) {
      this.terms.set(c.id, c.terms || []);
      this.pages.set(c.id, [...(c.manual || []), ...(c.terms?.length ? [examWords(c.terms)] : [])]);
      for (const raw of c.items || []) { const it = normalize(raw, c.id); this.items.set(it.id, it); }
      for (const d of c.drills || []) this.addDrill(d, c.id);
    }
    for (const [obj, list] of Object.entries(practicals)) for (const p of list) this.jobs.set(p.id, { ...p, obj, on: (p.on || []).map(x => (/^\d\.\d\./.test(x) ? x : `${obj}.${x}`)) });
    // two decks of words, asked from both sides, outside the objectives' points: the abbreviations ("word/ACL"), and the
    // language of exam questions, the general one and that of each page ("term/mitigate")
    this.decks = { short: words.map(w => ({ ...w, id: `word/${w.a}` })), asks: termsOf(asks, contents) };
    this.words = new Map([...this.decks.short, ...this.decks.asks].map(w => [w.id, w]));
    this.practiceIds = [...[...this.items.values()].filter(i => !i.exam).map(i => i.id), ...this.drills.keys()];
    this.allIds = [...this.items.keys(), ...this.drills.keys()];
  }

  /**
   * A drill makes a question from a seed. `each` splits it into one id per entry ("gen/port:dns"), so an answer
   * counts for exactly what it was about.
   */
  addDrill(d, obj) {
    const full = p => (/^\d\.\d\./.test(p) ? p : `${obj}.${p}`);
    // two chapters once had a drill with the same name, and one of them vanished from the course without a word
    const add = (id, on, arg) => { if (this.drills.has(id)) throw new Error(`the drill ${id} exists twice: in ${this.drills.get(id).obj} and in ${obj}`); this.drills.set(id, { id, obj, points: on.map(full), lv: d.lv || 1, make: rng => d.make(rng, arg) }); };
    if (d.each) for (const [k, on] of Object.entries(d.each)) add(`gen/${d.id}:${k}`, on, k);
    else add(`gen/${d.id}`, d.on, null);
  }

  /** A question ready to be asked. The seed matters only for drills. */
  item(id, seed = 0) {
    const it = this.items.get(id);
    if (it) return it;
    const w = this.words.get(id);
    if (w) return { ...normalize({ id, ...(w.a ? askWord(w, this.decks.short, rngOf(id, seed)) : askTerm(w, this.decks.asks, rngOf(id, seed))) }, null), made: true };
    const d = this.drills.get(id);
    if (!d) return null;
    return { ...normalize({ id, lv: d.lv, ...d.make(rngOf(id, seed)) }, d.obj), id, points: d.points, made: true };
  }

  has(id) { return this.items.has(id) || this.drills.has(id) || this.words.has(id); }
  isGenerated(id) { return this.drills.has(id); }
  /** What to quote when something is wrong with a question. The number behind a drill is its seed: exam-view question gen/fit --seed 123 shows it again. */
  numberOf(id, seed) { return this.isGenerated(id) ? `${id} ${seed}` : id; }
  isReserve(id) { return !!this.items.get(id)?.exam || this.drills.has(id); }
  pointsOf(id) { return this.items.get(id)?.points || this.drills.get(id)?.points || []; }
  objectiveOf(id) { return this.items.get(id)?.obj || this.drills.get(id)?.obj || null; }
  level(id) { return this.items.get(id)?.lv || this.drills.get(id)?.lv || 1; }
  /** ids of everything that may come up in practice (questions kept for papers are left out) */
  practice() { return this.practiceIds; }
  /** those of them that ask about a point */
  about(point) {
    if (!this.byPoint) { this.byPoint = new Map(); for (const id of this.practiceIds) for (const p of this.pointsOf(id)) this.byPoint.set(p, [...(this.byPoint.get(p) || []), id]); }
    return this.byPoint.get(point) || [];
  }
  all() { return this.allIds; }

  practicals() { return [...this.jobs.values()]; }
  practical(id) { return this.jobs.get(id) || null; }
  practicalsOf(obj) { return this.practicals().filter(p => p.obj === obj); }
  paperPracticals() { return this.practicals().filter(p => p.exam); }

  manual(obj) { return this.pages.get(obj) || []; }
  section(ref) { const [obj, id] = ref.split('#'); return this.manual(obj).find(s => s.id === id) || null; }
  /**
   * The manual section to read again after a question: the one it names (`see`). Without that, among the sections that
   * teach one of its points, the one that has most of its words, rare ones counting more.
   */
  sectionFor(item) {
    if (item.see) { const [obj, id] = item.see.includes('#') ? item.see.split('#') : [item.obj, item.see]; const s = this.section(`${obj}#${id}`); if (s) return { obj, id, title: s.title }; }
    const teaches = item.points.flatMap(p => { const obj = objectiveOf(p); return this.manual(obj).filter(s => (s.on || []).some(x => x === p || `${obj}.${x}` === p)).map(s => ({ obj, s })); });
    if (!teaches.length) return null;
    let best = teaches[0], bestScore = -1;
    if (new Set(teaches.map(t => t.s)).size > 1) {
      const said = [item.q, item.why, ...(item.options || []).filter(o => o.ok).map(o => o.t), ...(item.pairs || []).flat(), ...(item.steps || []), ...(item.accept || [])];
      const asked = new Set(said.filter(x => typeof x === 'string').flatMap(stems));
      for (const t of teaches) { const score = this.likeness(asked, t.obj, t.s); if (score > bestScore) { bestScore = score; best = t; } }
    }
    return { obj: best.obj, id: best.s.id, title: best.s.title };
  }

  likeness(asked, obj, section) {
    this.vocab ||= new Map();
    if (!this.vocab.has(obj)) {
      const pages = new Map(this.manual(obj).filter(s => !s.words).map(s => {
        const n = new Map();
        for (const w of [...texts(s.body)].flatMap(t => stems(t.v)).concat(stems(s.title), stems(s.title))) n.set(w, (n.get(w) || 0) + 1);
        return [s, { n, size: Math.sqrt([...n.values()].reduce((a, k) => a + (1 + Math.log(k)) ** 2, 0)) }];
      }));
      const spread = new Map();
      for (const p of pages.values()) for (const w of p.n.keys()) spread.set(w, (spread.get(w) || 0) + 1);
      this.vocab.set(obj, { pages, spread });
    }
    const { pages, spread } = this.vocab.get(obj), p = pages.get(section);
    let sum = 0;
    for (const w of asked) if (p.n.has(w)) sum += (1 + Math.log(p.n.get(w))) * Math.log(1 + pages.size / spread.get(w));
    return p.size ? sum / p.size : 0;
  }

  figure(name, args) { const f = this.figures[name]; return f ? f(args || {}) : null; }
}

export const objectives = SYLLABUS;
