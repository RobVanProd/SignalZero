// Practicals: the course's performance-based questions. A practical is made from a seed, so every attempt is a new
// problem with the same skill in it, and it is marked field by field, as on the exam. No DOM.
//
//   { id, title, on, minutes, exam, make(rng) -> d, brief(d), shows(d), form(d), key(d), why(d) }
// A practical with consoles adds { console: ['ACCESS-SW'], net(d) -> engine, tasks(d) -> [{ key, text, check(eng, d),
// why, keep }], solve(d) }: the network is the real simulator, and tasks are checked against its state, not against
// what was typed. `keep: true` marks a task that is true from the start ("the others still work").
// live(d, answers) -> blocks: a drawing that follows the answers. It is shown on mock papers too, so it may show what
// was chosen, never whether that is right.
import { norm, tight, sameNumber } from './items.js';
import { rngOf } from './rng.js';
import { Engine } from '../engine/engine.js';
import { saveAllConfigs } from '../cli/ios-show.js';

/** Seconds the network gets before it is checked: a port that was just moved needs half a minute of spanning tree. */
const SETTLE = 45;

const kindOf = f => (f.pick ? 'pick' : f.many ? 'many' : f.order ? 'order' : 'text');

/** Every field of a form that takes an answer, in reading order. */
export function fieldsOf(form) {
  const out = [];
  const walk = x => {
    if (!x || typeof x !== 'object') return;
    if (Array.isArray(x)) { x.forEach(walk); return; }
    if (x.key) out.push({ ...x, kind: kindOf(x) });
    if (x.grid) walk(x.grid.rows);
    if (x.spots) walk(x.spots);
  };
  walk(form);
  return out;
}

const tidy = s => tight(norm(s)).replace(/\s*([/:,.-])\s*/g, '$1');
const sameSet = (a, b) => a.length === b.length && a.every(x => b.includes(x));

/**
 * Does this answer satisfy what the key wants? want: text | list of accepted texts | { test(answer, all, typed), show }.
 * `all` are the answers of the whole form, for a field whose right answer depends on another one. `typed` is the text
 * as it was entered, for the few places where a dot at the end or capitals matter.
 */
export function accepts(field, want, got, all = {}) {
  if (field.kind === 'many') return sameSet([...(got || [])], want);
  if (field.kind === 'order') return Array.isArray(got) && got.length === want.length && want.every((w, i) => w === got[i]);
  if (got === null || got === undefined || got === '') return false;
  if (field.kind === 'pick') return [want].flat().includes(got);
  if (typeof want === 'object' && !Array.isArray(want)) return !!want.test(tidy(got), all, String(got).trim());
  return [want].flat().some(w => tidy(w) === tidy(got) || (field.type === 'number' && sameNumber(w, got, field.hint)));
}

/** The answer to print when a field was wrong. */
export function wanted(field, want) {
  if (field.kind === 'many') return want.length ? want.join(', ') : 'none of them';
  if (field.kind === 'order') return want.map((w, i) => `${i + 1}. ${w}`).join('  ');
  if (typeof want === 'object' && !Array.isArray(want)) return want.show;
  return String([want].flat()[0]);
}

/** One attempt: the problem for a seed, its answers so far and its marking. `net`: its network as text, if work on it was put aside. */
export class Attempt {
  constructor(def, seed, answers = {}, net = null) {
    this.def = def;
    this.saved = net;
    this.seed = seed;
    this.d = def.make(rngOf(def.id, seed));
    this.answers = answers;
    this.form = def.form ? def.form(this.d) : [];
    this.fields = fieldsOf(this.form);
    this.key = def.key ? def.key(this.d) : {};
    this.why = def.why ? def.why(this.d) : {};
    this.tasks = def.tasks ? def.tasks(this.d) : [];
    // the order in which a list is handed over: never the right one. What was sorted before a break stays sorted.
    this.start = {};
    for (const f of this.fields.filter(q => q.kind === 'order')) {
      const first = rngOf(def.id, seed, f.key).shuffle(f.order);
      this.start[f.key] = accepts(f, this.key[f.key], first) ? first.reverse() : first;
      this.answers[f.key] ||= [...this.start[f.key]];
    }
  }

  /** The network behind the consoles, built when it is first needed: a whole healthy district takes a quarter of a second. */
  get eng() { return (this.net ??= this.def.console ? this.restored() || this.fresh() : null); }
  /** Whoever set these devices up saved the configuration: `show startup-config` has something to show, and a comparison means something. */
  fresh() { const eng = this.def.net(this.d); if (eng instanceof Engine) saveAllConfigs(eng); return eng; }
  restored() { try { return this.saved && new Engine(JSON.parse(this.saved)); } catch { return null; } }

  brief() { return [this.def.brief(this.d)].flat(); }
  shows() { return this.def.shows ? [this.def.shows(this.d)].flat() : []; }

  /**
   * `goals`: which goals on the network were met, if that was found out earlier and the network is gone (a report).
   * @returns {{ right:number, total:number, score:number, parts:{ key, label, ok, want, why }[] }}
   */
  mark(goals = null) {
    if (!goals) this.eng?.advance(SETTLE);
    const state = this.tasks.map(t => (goals ? goals.includes(t.key) : !!t.check(this.eng, this.d)));
    // "nothing else broke" is worth something only once something was done
    const worked = this.tasks.some((t, i) => !t.keep && state[i]);
    const parts = [
      ...this.tasks.map((t, i) => ({ key: t.key, label: t.text, ok: state[i] && (!t.keep || worked), want: null, why: t.why })),
      ...this.fields.map(f => ({ key: f.key, label: f.label || f.key, ok: accepts(f, this.key[f.key], this.answers[f.key], this.answers), want: wanted(f, this.key[f.key]), why: this.why[f.key] })),
    ];
    const right = parts.filter(p => p.ok).length;
    return { right, total: parts.length, score: parts.length ? right / parts.length : 0, parts };
  }

  /** Every field that one can leave empty has something in it. */
  filled() { return this.fields.every(f => f.kind === 'many' || f.kind === 'order' || !!String(this.answers[f.key] ?? '').trim()); }
  /** Is anything on the form that was not there at the start? What was taken back again does not count. */
  touched() { return this.fields.some(f => { const v = this.answers[f.key]; return f.kind === 'order' ? v.join() !== this.start[f.key].join() : v !== undefined && v !== null && v.length !== 0; }); }
}
