// A simulated learner who does what the course suggests, day after day, until the bar in docs/EXAM_COURSE.md is met.
//   node scripts/exam-learner.mjs [--learners 3] [--minutes 60] [--json]
//
// What it can show: that the plan never gets stuck, that the bar can be reached, and what it costs under the assumptions
// below. What it cannot show: that people learn like this. Memory follows FSRS-5 with its published default parameters,
// which describe how people remember flashcards; everything else in LEARNERS is an estimate. Nobody has compared either
// with a player of this course.
import { isMain } from './lib/main.mjs';
import { SYLLABUS, DOMAINS } from '../src/exam/syllabus.js';
import { solution, mark, present } from '../src/exam/items.js';
import { plain, texts } from '../src/exam/markup.js';
import { rngOf } from '../src/exam/rng.js';
import * as X from '../src/game/exam.js';

const DAY = X.DAY;

// ------------------------------------------------------------------ memory: FSRS-5
// Formulas and parameters: github.com/open-spaced-repetition/awesome-fsrs/wiki/The-Algorithm (FSRS-5, and FSRS-4.5
// where that page refers to it). s: days until the chance to remember has fallen to 90%. d: difficulty, 1 to 10.
const W = [0.40255, 1.18385, 3.173, 15.69105, 7.1949, 0.5345, 1.4604, 0.0046, 1.54575, 0.1192, 1.01925, 1.9395, 0.11, 0.29605, 2.2698, 0.2315, 2.9898, 0.51655, 0.6621];
const AGAIN = 1, HARD = 2, GOOD = 3;
const within = d => Math.min(10, Math.max(1, d));
const difficulty = grade => within(W[4] - Math.exp(W[5] * (grade - 1)) + 1);
export const firstTime = grade => ({ s: W[grade - 1], d: difficulty(grade) });
export const chance = (m, days) => (1 + ((19 / 81) * days) / m.s) ** -0.5;
export function review(m, grade, days) {
  const r = chance(m, days);
  let s;
  if (days < 0.5) s = m.s * Math.exp(W[17] * (grade - 3 + W[18])); // the same day
  else if (grade === AGAIN) s = Math.min(m.s, W[11] * m.d ** -W[12] * ((m.s + 1) ** W[13] - 1) * Math.exp(W[14] * (1 - r)));
  else s = m.s * (1 + Math.exp(W[8]) * (11 - m.d) * m.s ** -W[9] * (Math.exp(W[10] * (1 - r)) - 1) * (grade === HARD ? W[15] : 1));
  const d = m.d - (W[6] * (grade - 3) * (10 - m.d)) / 9;
  return { s, d: within(W[7] * difficulty(4) + (1 - W[7]) * d) };
}

// ------------------------------------------------------------------ the learner
/**
 * learn     share of a page's points that one reading leaves behind until the questions come
 * hard      share of remembered points that come back only with trouble: they gain much less from it
 * transfer  chance that knowing a point is enough for a question about it never seen before
 * slip      chance of a wrong answer in spite of knowing it
 * unsure    chance that a lucky guess is reported as one ("I guessed")
 * wpm       words read per minute; think: seconds before answering, by level of the question
 */
export const LEARNERS = {
  steady: { learn: 0.75, hard: 0.1, transfer: 0.9, slip: 0.03, unsure: 0.5, wpm: 160, think: { 1: 6, 2: 14, 3: 25 } },
  slow: { learn: 0.5, hard: 0.5, transfer: 0.85, slip: 0.05, unsure: 0.3, wpm: 120, think: { 1: 10, 2: 22, 3: 40 } },
};

const count = v => plain(String(v)).split(/\s+/).filter(Boolean).length;
const blockWords = b => [...texts(b)].reduce((a, t) => a + (t.in === 'term' ? Math.min(60, count(t.v)) : count(t.v)), 0);

export class Learner {
  constructor(bank, { kind = 'steady', seed = 1, minutes = 60, start = Date.UTC(2027, 0, 4, 18) } = {}) {
    Object.assign(this, { bank, p: LEARNERS[kind], minutes, now: start, start, rng: rngOf('learner', kind, seed) });
    this.st = X.emptyExam(start);
    this.mind = new Map(); // point -> { s, d, last, read }
    this.odd = new Map(); // question -> it needs something that knowing the point does not give
    this.spent = { read: 0, practice: 0, practicals: 0, papers: 0 };
    this.trail = [];
  }

  days(m) { return (this.now - m.last) / DAY; }
  recalls(point) { const m = this.mind.get(point); return !!m && this.rng.next() < chance(m, this.days(m)); }

  /** After the answer the explanation is read: what was known lasts longer, what was not is learned (again). */
  learned(point, knew) {
    const m = this.mind.get(point), grade = !knew ? AGAIN : this.rng.next() < this.p.hard ? HARD : GOOD;
    this.mind.set(point, { ...(!m || m.read ? firstTime(grade) : review(m, grade, this.days(m))), last: this.now });
  }

  knows(id) {
    if (!this.odd.has(id)) this.odd.set(id, this.rng.next() > this.p.transfer);
    const each = this.bank.pointsOf(id).map(p => [p, this.recalls(p)]);
    return { each, all: each.every(e => e[1]) && !this.odd.get(id) };
  }

  /** Answers one question. Returns the answer, whether the learner knew it, and the seconds it took. */
  respond(id, item, view) {
    const k = this.knows(id);
    const words = count(item.q) + (item.options || []).reduce((a, o) => a + count(o.t), 0) + (item.show ? blockWords(item.show) : 0) + (item.steps || item.pairs || []).flat().reduce((a, s) => a + count(s), 0);
    let value;
    if (k.all && this.rng.next() >= this.p.slip) value = solution(item);
    else if (item.kind === 'one') value = this.rng.int(0, item.options.length - 1);
    else if (item.kind === 'many') value = this.rng.some(item.options.map((_, i) => i), item.options.filter(o => o.ok).length);
    else if (item.kind === 'order') value = this.rng.shuffle(item.steps);
    else if (item.kind === 'match') value = Object.fromEntries(view.left.map(l => [l, this.rng.pick(view.right)]));
    else value = '';
    return { value, k, secs: this.p.think[item.lv || 1] + (words / this.p.wpm) * 60 };
  }

  explain(id, item, k, right) {
    for (const [p, knew] of k.each) this.learned(p, knew);
    this.odd.set(id, false);
    const words = count(item.why || '') + (item.options || []).filter(o => !o.ok).reduce((a, o) => a + count(o.why || ''), 0) * (right ? 0.3 : 1);
    return (words / this.p.wpm) * 60;
  }

  pass(what, secs) { this.now += secs * 1000; this.spent[what] += secs / 60; this.today += secs / 60; }

  session(ids) {
    const s = new X.Session(this.st, this.bank, ids, { seed: this.rng.int(0, 1e9), clock: () => this.now });
    while (!s.done) {
      const { id, item, view, turn } = s.cur;
      const a = this.respond(id, item, view);
      this.pass('practice', a.secs);
      const res = s.answer(a.value);
      this.pass('practice', this.explain(id, item, a.k, res.right) + (turn > 1 ? 2 : 4));
      s.next({ sure: a.k.all || this.rng.next() >= this.p.unsure });
    }
  }

  read(obj) {
    const words = this.bank.manual(obj).reduce((a, s) => a + count(s.title) + s.body.reduce((n, b) => n + blockWords(b), 0), 0);
    this.pass('read', (words / this.p.wpm) * 60 * 1.3); // drawings and console output take their time
    this.st.read[obj] = this.now;
    for (const p of SYLLABUS.find(o => o.id === obj).points) if (!this.mind.has(p.id) && this.rng.next() < this.p.learn) this.mind.set(p.id, { ...firstTime(AGAIN), last: this.now, read: true });
  }

  /** Share of a practical's fields that come out right: those whose points the learner has present, minus slips. */
  job(def) {
    const known = def.on.map(p => this.recalls(p));
    const share = known.filter(Boolean).length / known.length;
    const fields = Array.from({ length: 8 }, () => this.rng.next() < share * (1 - this.p.slip) + 0.25 * (1 - share));
    def.on.forEach((p, i) => this.learned(p, known[i]));
    return fields.filter(Boolean).length / fields.length;
  }

  practical(id) {
    const def = this.bank.practical(id);
    const score = this.job(def);
    this.pass('practicals', def.minutes * 60);
    X.recordJob(this.st, id, { seed: this.rng.int(0, 1e6), score, aided: false, now: this.now, secs: def.minutes * 60 });
  }

  paper() {
    const paper = X.buildPaper(this.st, this.bank, { kind: 'full', seed: this.rng.int(0, 1e9), now: this.now });
    const results = paper.list.map(q => {
      if (q.job) return this.job(this.bank.practical(q.job));
      const item = this.bank.item(q.id, q.seed);
      const a = this.respond(q.id, item, present(item, rngOf('view', q.seed)));
      const right = mark(item, a.value).right;
      this.explain(q.id, item, a.k, right); // the report is read afterwards
      return right ? 1 : 0;
    });
    this.pass('papers', 90 * 60 + 25 * 60); // the time allowed, and going through the report
    const res = X.markPaper(paper, results);
    X.recordPaper(this.st, this.bank, paper, results, res, { now: this.now, secs: 5400, finished: true });
  }

  ready() { return X.readiness(this.st, this.bank, { now: this.now, tickets: X.RULES.tickets }).every(c => c.ok); }
  mark() { return JSON.stringify([this.st.read, Object.keys(this.st.items).length, this.st.papers.length, Object.values(this.st.jobs).flat().length, this.st.days]); }

  /** Does the one thing the course suggests. False: enough for today. */
  step() {
    const step = X.nextStep(this.st, this.bank, { now: this.now });
    this.trail.push(step.do + (step.objective ? ` ${step.objective}` : ''));
    const some = { now: this.now, seed: this.now };
    if (step.do === 'read') this.read(step.objective);
    else if (step.do === 'practice') this.session(X.choose(this.st, this.bank, { objective: step.objective, news: true, ...some }));
    else if (step.do === 'review') this.session(X.choose(this.st, this.bank, { size: Math.min(X.RULES.batch, step.due + step.missed), ...some }));
    else if (step.do === 'practical') this.practical(step.job);
    else if (step.do === 'paper' && this.today <= 30) this.paper(); // takes the evening, whatever was planned
    else return false;
    return step;
  }

  /** Study until the bar is met. Throws if a suggestion leads nowhere. */
  run({ days = 400 } = {}) {
    for (let day = 0; day < days; day++) {
      this.now = this.start + day * DAY;
      this.today = 0;
      this.trail.push('|');
      let still = 0;
      while (this.today < this.minutes) {
        const before = this.mark(), step = this.step();
        if (!step) break;
        still = this.mark() === before ? still + 1 : 0;
        if (still > 2) throw new Error(`day ${day + 1}: "${step.do} ${step.objective || step.job || ''}" is suggested again and again and changes nothing`);
        if (this.ready()) return this.report(day + 1);
      }
    }
    return this.report(null);
  }

  /** What a paper of questions never seen would bring so many days from now without any more study, in expectation. */
  expected(later) {
    const at = this.now + later * DAY;
    const knows = id => this.bank.pointsOf(id).reduce((a, p) => { const m = this.mind.get(p); return a * (m ? chance(m, (at - m.last) / DAY) : 0); }, 1) * this.p.transfer * (1 - this.p.slip);
    return DOMAINS.reduce((sum, d) => {
      const ids = this.bank.all().filter(id => this.bank.items.get(id)?.exam && this.bank.objectiveOf(id)[0] === String(d.id));
      return sum + (d.weight / 100) * (ids.reduce((a, id) => { const k = knows(id); return a + k + (1 - k) * 0.22; }, 0) / ids.length);
    }, 0);
  }

  /** `above`: by how much the two papers that opened the bar were better than what is to be expected of the next one. */
  report(days) {
    const expected = [1, 14, 30].map(n => Math.round(this.expected(n) * 1000) / 10), last = this.st.papers.slice(-2).map(p => p.score * 100);
    const hours = Object.fromEntries(Object.entries(this.spent).map(([k, v]) => [k, Math.round(v / 6) / 10]));
    return {
      days, hours, total: Math.round(Object.values(this.spent).reduce((a, b) => a + b, 0) / 6) / 10, papers: this.st.papers.map(p => Math.round(p.score * 100)),
      answers: Object.values(this.st.days).reduce((a, d) => a + (d.q || 0), 0), different: Object.values(this.st.items).filter(r => r.n).length,
      held: X.standing(this.st, this.bank, this.now).reduce((a, o) => a + o.n.held, 0), expected, above: days ? Math.round((last[0] + last[1]) * 5 - expected[0] * 10) / 10 : null,
    };
  }
}

export const inWords = (kind, r) => `${kind}: ${r.days ? `ready on day ${r.days}` : `not ready, ${r.held} points held`}, ${r.total} h ${JSON.stringify(r.hours)}, ${r.answers} answers to ${r.different} questions, papers ${r.papers.join(' ')}; unseen questions 1, 14, 30 days later: ${r.expected.join(' ')}%${r.above === null ? '' : `, the last two papers ${r.above} points above that`}`;

if (isMain(import.meta)) {
  const opt = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : Number(process.argv[i + 1]); };
  const { bank } = await import('../src/exam/index.js');
  const out = {};
  for (const kind of Object.keys(LEARNERS)) out[kind] = Array.from({ length: opt('learners', 3) }, (_, i) => new Learner(bank, { kind, seed: i + 1, minutes: opt('minutes', 60) }).run());
  if (process.argv.includes('--json')) console.log(JSON.stringify(out));
  else for (const [kind, rs] of Object.entries(out)) for (const r of rs) console.log(inWords(kind, r));
}
