// The exam course: what was answered when, what comes back when, what counts as held, the mock paper and the bar for
// "ready". Pure functions over one plain state object; the clock and the dice are always passed in. No DOM.
//
// Four rules carry it. Remembering is practiced by answering, not by reading. A point comes back after days, not
// minutes, and later each time it is known. It is points that come back, not questions: with another question each time
// there is one, so that the matter is learned and not the wording. And nothing counts on one good day: evidence needs
// two, at least RULES.gap apart. The thresholds are written down in docs/EXAM_COURSE.md before anyone has been measured
// against them; scripts/exam-learner.mjs plays the plan day by day.
import { SYLLABUS, DOMAINS, POINTS, objective, objectiveOf } from '../exam/syllabus.js';
import { rngOf, seedOf } from '../exam/rng.js';
import { present, mark } from '../exam/items.js';
import { Attempt } from '../exam/practical.js';

export const EXAM_KEY = 'signalzero.exam.v1';
export const HOUR = 3600e3;
export const DAY = 24 * HOUR;

export const RULES = {
  steps: [0, 1, 3, 7, 16, 35], // days until a point is asked about again, by how often it was known
  back: 2, // steps lost by a wrong answer
  gap: 20 * HOUR, // two right answers are two pieces of evidence only this far apart: a day, for people who start earlier today
  batch: 15, // so many waiting questions come before anything new
  fresh: 45 * DAY, // held, but not shown for this long: fading
  held: 0.95, // share of all points that must be held ...
  heldEach: 0.9, // ... and of every single objective
  practical: 0.9, // score that passes a practical, without help
  paper: {
    overall: 0.85, domain: 0.75, inRow: 2,
    unseen: 2 / 3, // of its questions new to the player: never shown, or ...
    rested: 60 * DAY, // ... not for so long
    confirm: 3 * DAY, again: 7 * DAY, // the wait after a first good one, and after any other
  },
  tickets: 5, // Night Shift tickets without a hint
};

/** Learning order: what a later page needs comes first. Each part names the incidents that use it. */
export const COURSE = [
  { title: 'How networks talk', objectives: ['1.1', '1.7', '1.4'], play: ['L01', 'L08', 'M01', 'M61', 'M66', 'M67'] },
  { title: 'What networks are made of', objectives: ['1.5', '1.2', '1.6', '2.4'], play: ['L06', 'L17', 'L18', 'M23', 'M41', 'M42', 'M43', 'M44'] },
  { title: 'Switches and routers', objectives: ['2.2', '2.1'], play: ['L04', 'L05', 'L10', 'L16', 'M04', 'M05', 'M06', 'M12', 'M14', 'M17', 'M19', 'M25', 'M37', 'M62'] },
  { title: 'Addresses, names and time', objectives: ['3.4', '3.5'], play: ['L02', 'L03', 'L09', 'L23', 'M02', 'M03', 'M11', 'M15', 'M18', 'M36', 'M38', 'M68'] },
  { title: 'Wireless', objectives: ['2.3'], play: ['L11', 'M21', 'M31', 'M32', 'M33', 'M34', 'M35'] },
  { title: 'Troubleshooting', objectives: ['5.1', '5.5', '5.2', '5.3', '5.4'], play: ['L07', 'L15', 'L20', 'L24', 'M07', 'M08', 'M09', 'M13', 'M16', 'M20', 'M24', 'M39', 'M64', 'shift'] },
  { title: 'Security', objectives: ['4.1', '4.2', '4.3'], play: ['L13', 'L21', 'L22', 'M10', 'M22', 'M51', 'M52', 'M53', 'M54', 'M55', 'M69'] },
  { title: 'Running the network', objectives: ['3.1', '3.2', '3.3'], play: ['L12', 'L19', 'M27', 'M29', 'M30', 'M40', 'M45', 'M46', 'M47', 'M48', 'M49', 'M50', 'M63', 'M65', 'M70'] },
  { title: 'Cloud and what is next', objectives: ['1.3', '1.8'], play: ['L14', 'M26', 'M28', 'M56', 'M57', 'M58', 'M59', 'M60'] },
];
export const ORDER = COURSE.flatMap(c => c.objectives);

/** Days of waiting on a step. Four hours short, so that an evening's questions are due the next afternoon. */
const wait = step => (step ? RULES.steps[step] * DAY - (DAY - RULES.gap) : 0);
const LAST_STEP = RULES.steps.length - 1;

/**
 * `read`: pages read to the end. `tried`: objectives practiced, with or without reading. Both open an objective.
 * `parts`: the sections of a page that have been on the screen, until all of them have and the page counts as read.
 */
export const emptyExam = (now = Date.now()) => ({ v: 1, created: now, items: {}, read: {}, tried: {}, parts: {}, jobs: {}, papers: [], days: {} });
const opened = st => new Set([...Object.keys(st.read), ...Object.keys(st.tried || {})]);

/** What an entry of a paper looks like, as a number: a later version of the course may ask something else under its name. */
function looks(bank, q) {
  if (!q.job) { const item = bank.item(q.id, q.seed); return item && seedOf(JSON.stringify(item)); }
  const def = bank.practical(q.job);
  if (!def) return null;
  const at = new Attempt({ ...def, console: null }, q.seed);
  return seedOf(JSON.stringify([at.d, at.form, at.key, at.tasks.map(t => t.text)]));
}

/**
 * A stored record as this version of the course can use it. Damaged parts are left out. A paper that was made with questions that have changed
 * since can be neither continued nor shown: marking it against new answers would be wrong. `lost` tells the player.
 */
export function openRecord(saved, bank, now = Date.now()) {
  const st = { ...emptyExam(now), ...(saved?.v === 1 ? saved : null) };
  const plain = v => !!v && typeof v === 'object' && !Array.isArray(v);
  for (const k of ['items', 'read', 'tried', 'parts', 'jobs', 'days']) if (!plain(st[k])) st[k] = {};
  if (st.seen && !plain(st.seen)) delete st.seen;
  if (!Array.isArray(st.papers)) st.papers = [];
  st.papers = st.papers.filter(p => plain(p) && Number.isFinite(p.score) && Array.isArray(p.domains));
  for (const [id, r] of Object.entries(st.items)) if (!plain(r) || !Array.isArray(r.log) || !Number.isFinite(r.due)) delete st.items[id];
  for (const k of ['jobs', 'parts']) for (const [id, a] of Object.entries(st[k])) if (!Array.isArray(a)) delete st[k][id];
  for (const [id, attempts] of Object.entries(st.jobs)) {
    st.jobs[id] = attempts.filter(a => plain(a) && Number.isFinite(a.t) && Number.isFinite(a.score) &&
      a.score >= 0 && a.score <= 1 && typeof a.aided === 'boolean');
  }
  const same = p => Array.isArray(p?.paper?.list) && p.paper.list.every(q => { try { return q.looks === looks(bank, q); } catch { return false; } });
  if (st.running && !same(st.running)) { st.running = null; st.lost = true; }
  if (st.last && !same(st.last)) st.last = null;
  return st;
}

const dayKey = t => new Date(t).toISOString().slice(0, 10);
function tally(st, now, what, n = 1) { const d = (st.days[dayKey(now)] ||= { q: 0, right: 0, min: 0 }); d[what] = (d[what] || 0) + n; }
export const addMinutes = (st, now, min) => tally(st, now, 'min', min);

// ------------------------------------------------------------------ single questions
/**
 * Record one answer. `first`: the first time it was asked in this session; only that counts as evidence, because a
 * second try minutes later shows what was just read. `sure: false` = right, but the player says it was a guess.
 * On record: `log`, the last answers that count, as times, a wrong one with a minus; `box` and `due`, the question's own
 * wait; `on`, the points it is about. The box only matters for questions that were missed (box 0) and for the
 * abbreviations: see pointPlan.
 */
export function record(st, id, answer) {
  tally(st, answer.now, 'q');
  if (answer.right) tally(st, answer.now, 'right');
  return note(st, id, answer);
}
function note(st, id, { right, sure = true, first = true, now, on }) {
  const r = (st.items[id] ||= { n: 0, box: 0, due: 0, log: [] });
  if (on?.length) r.on = on;
  r.n++;
  r.last = now;
  if (!right || !sure) {
    if (first) { r.box = 0; r.due = now; r.log = [...r.log, -now].slice(-8); }
    return r;
  }
  if (first) {
    if (now >= r.due) r.box = Math.min(r.box + 1, LAST_STEP); // known early proves little: the box waits
    r.log = [...r.log, now].slice(-8);
    r.due = Math.max(r.due, now + wait(r.box));
  } else if (r.box === 0) r.due = now + wait(1) / 2; // put right today, asked again tomorrow: until then it would only show what was just read
  return r;
}

/**
 * The answers that count to all questions about a point, put together in order of time; wrong ones with a minus. A
 * question that a later version of the course no longer has still counts for the points it was about when it was asked.
 */
function evidence(st, bank) {
  const out = new Map();
  for (const [id, r] of Object.entries(st.items)) for (const p of bank.has(id) ? bank.pointsOf(id) : r.on || []) out.set(p, [...(out.get(p) || []), ...r.log]);
  for (const log of out.values()) log.sort((a, b) => Math.abs(a) - Math.abs(b));
  return out;
}

/**
 * What the player has shown on every point. new: never asked · seen: asked, last answer wrong or guessed · once:
 * right on one day · held: right on two days · fading: held, but not shown for a long time.
 */
export function pointStates(st, bank, now) {
  const all = evidence(st, bank), out = new Map();
  for (const id of POINTS.keys()) {
    const log = all.get(id), last = log?.[log.length - 1] || 0;
    out.set(id, { state: !log ? 'new' : last <= 0 ? 'seen' : last - log.find(t => t > 0) < RULES.gap ? 'once' : now - last > RULES.fresh ? 'fading' : 'held', last: Math.abs(last) });
  }
  return out;
}

/**
 * When every point that was asked about is to be asked about again. A right answer on its day takes it one step
 * further, an early one only puts the day off, a wrong one brings it back the next day and costs RULES.back steps.
 * `from`: since when it has been waiting.
 */
export function pointPlan(st, bank) {
  const out = new Map();
  for (const [p, log] of evidence(st, bank)) {
    let step = 0, last = 0, missed = false;
    for (const t of log) {
      if (t < 0) { step = Math.max(0, step - RULES.back); last = -t; missed = true; continue; }
      if (t >= last + wait(step)) step = Math.min(step + 1, LAST_STEP);
      last = t; missed = false;
    }
    out.set(p, { step, from: last, due: last + (missed ? wait(1) / 2 : wait(step)) });
  }
  return out;
}

/** Per objective: how many points stand where. */
export function standing(st, bank, now) {
  const states = pointStates(st, bank, now);
  return SYLLABUS.map(o => {
    const n = { new: 0, seen: 0, once: 0, held: 0, fading: 0 };
    const points = o.points.map(p => { const s = states.get(p.id).state; n[s]++; return { ...p, state: s }; });
    const jobs = bank.practicalsOf(o.id).map(p => ({ id: p.id, title: p.title, ...jobState(st, p.id) }));
    return { id: o.id, domain: o.domain, title: o.title, hands: o.hands, points, n, total: o.points.length, share: n.held / o.points.length, read: st.read[o.id] || 0, jobs };
  });
}

// ------------------------------------------------------------------ practicals
function jobEvidence(log) {
  const solo = log.filter(a => !a.aided);
  const passed = solo.filter(a => a.score >= RULES.practical).sort((a, b) => a.t - b.t);
  return { first: passed[0], latest: passed.at(-1), best: solo.sort((a,b) => b.score - a.score)[0] };
}

export function recordJob(st, id, { seed, score, aided, now, secs }) {
  const log = st.jobs[id] ||= [];
  log.push({ t: now, seed, score: Math.round(score * 1000) / 1000, aided: !!aided, secs });
  if (log.length > 12) {
    // Preserve the initial attempt even if assisted, the best unaided score,
    // and the passes that establish the gap. More practice cannot evict them.
    const { first, latest, best } = jobEvidence(log);
    const keep = new Set([log[0], first, latest, best]);
    while (log.length > 12) log.splice(log.findIndex(a => !keep.has(a)), 1);
  }
}
export function jobState(st, id) {
  const all = st.jobs[id] || [];
  const { first, latest, best } = jobEvidence(all);
  const state = !all.length ? 'new' : !first ? 'seen' : latest.t - first.t >= RULES.gap ? 'held' : 'once';
  return { tries: all.length, last: all.at(-1)?.t ?? 0, best: best?.score ?? null, state,
    recheckAt: state === 'once' ? first.t + RULES.gap : null };
}

// ------------------------------------------------------------------ choosing questions
// Recognizing a prompt is easier than recalling its answer. Remember seeing
// a written question in the book or in unfinished practice without recording
// an attempt, a correct answer, a due date or an opened course objective.
export function previewQuestion(st, bank, id, now) {
  if (!bank.items.has(id)) return; // vocabulary and generated exercises vary
  (st.seen ||= {})[id] = now;
}

export function recentPreview(st, id, now) {
  const shown = st.seen?.[id];
  return !!shown && shown > (st.items[id]?.last || 0) && now - shown < RULES.gap;
}

/** Missed questions waiting to be asked again. A drill missed on a paper waits until somebody has opened its page. */
export function missedList(st, bank, now) {
  const open = opened(st);
  return bank.practice().filter(id => { const r = st.items[id]; return r && r.box === 0 && r.due <= now && open.has(bank.objectiveOf(id)); });
}

/**
 * One question for each of these points, in their order, and only from pages that have been opened. A question never
 * asked before is taken where there is one, simple ones first, then the one asked longest ago.
 */
function oneEach(st, bank, points) {
  const open = opened(st), left = new Set(points), out = [];
  for (const p of points) {
    if (!left.has(p)) continue;
    let best = null, rank = null;
    for (const id of bank.about(p)) {
      if (!open.has(bank.objectiveOf(id)) || out.includes(id)) continue;
      const r = st.items[id], also = bank.pointsOf(id).filter(q => left.has(q)).length;
      const shown = st.seen?.[id];
      const k = r || shown ? [1, Math.max(r?.last || 0, shown || 0), 0] : [0, -also, bank.level(id)];
      if (!rank || k[0] < rank[0] || (k[0] === rank[0] && (k[1] < rank[1] || (k[1] === rank[1] && k[2] < rank[2])))) { best = id; rank = k; }
    }
    if (!best) continue;
    out.push(best);
    for (const q of bank.pointsOf(best)) left.delete(q);
  }
  return out;
}

/**
 * One question for every point whose day has come, the most overdue (in proportion to its wait) first. Points that a
 * missed question asks about anyway are left to it.
 */
export function dueList(st, bank, now) {
  const open = opened(st), plan = pointPlan(st, bank);
  const late = p => { const e = plan.get(p); return (now - e.from) / (e.due - e.from || 1); };
  const due = new Set([...plan.keys()].filter(p => POINTS.has(p) && plan.get(p).due <= now && open.has(objectiveOf(p))));
  for (const id of missedList(st, bank, now)) for (const p of bank.pointsOf(id)) due.delete(p);
  return oneEach(st, bank, [...due].sort((a, b) => late(b) - late(a)));
}

/**
 * Practice right after a paper: a question for every point that something went wrong with, first those of the questions,
 * then those of the practicals. `unread`: how many of the wrong entries belong to pages nobody has opened, which come
 * first and are left out here.
 */
export function afterPaper(st, bank, wrong, size = 20) {
  const open = opened(st), known = wrong.filter(q => open.has(q.obj));
  const points = [...known.filter(q => !q.job).flatMap(q => bank.pointsOf(q.id)), ...known.filter(q => q.job).flatMap(q => bank.practical(q.job).on)];
  return { unread: wrong.length - known.length, ids: interleave(oneEach(st, bank, [...new Set(points)]).slice(0, size), bank) };
}

/** Neighbours in a session come from different objectives where that is possible: mixing is harder and lasts longer. */
export function interleave(ids, bank) {
  const left = [...ids];
  const out = [];
  while (left.length) {
    const prev = out.length ? bank.objectiveOf(out[out.length - 1]) : null;
    const i = left.findIndex(id => bank.objectiveOf(id) !== prev);
    out.push(left.splice(i < 0 ? 0 : i, 1)[0]);
  }
  return out;
}

/**
 * The questions of one session. With an objective: its points that were never asked about first, then what was missed,
 * then what is due. Without: what was missed and what is due from everything opened so far, filled up with questions
 * never asked. `news`: while there are points nobody has asked about, only as many questions as it takes to open them.
 */
export function choose(st, bank, { size = 12, objective: obj = null, news = false, now, seed = now }) {
  const rng = rngOf('session', seed);
  const states = pointStates(st, bank, now);
  const open = obj ? new Set([obj]) : opened(st);
  const pool = bank.practice().filter(id => open.has(bank.objectiveOf(id)));
  const due = dueList(st, bank, now).filter(id => open.has(bank.objectiveOf(id)));
  const missed = rng.shuffle(missedList(st, bank, now).filter(id => open.has(bank.objectiveOf(id))));
  // new questions: those that open points nobody has asked about yet come first, simple ones before tricky ones
  const covered = new Set([...states].filter(([, e]) => e.state !== 'new').map(([p]) => p));
  const opening = news && [...open].some(o => objective(o).points.some(p => !covered.has(p.id)));
  const fresh = [];
  let rest = rng.shuffle(pool.filter(id => !st.items[id]));
  while (rest.length) {
    let best = -1, bestScore = -Infinity;
    rest.forEach((id, i) => {
      const opens = bank.pointsOf(id).filter(p => !covered.has(p) && open.has(objectiveOf(p))).length;
      // Keep a recently previewed question available if it is the only
      // way to open a point. Prefer another prompt when there is a choice.
      const s = recentPreview(st, id, now) ? (opens ? 1 : -10) : Math.min(opens, 2) * 10 - bank.level(id);
      if (s > bestScore) { bestScore = s; best = i; }
    });
    if (opening && bestScore <= 0) break;
    const id = rest.splice(best, 1)[0];
    fresh.push(id);
    for (const p of bank.pointsOf(id)) covered.add(p);
    if (fresh.length >= size) rest = [];
  }
  const early = rng.shuffle(pool.filter(id => { const r = st.items[id]; return r && r.box > 0 && r.due > now; })).sort((a, b) => st.items[a].box - st.items[b].box);
  const lists = opening ? [[fresh, 1]] : obj ? [[fresh, 1], [missed, 1], [due, 1], [early, 1]] : [[missed, 0.4], [due, 1], [missed, 1], [fresh, 1], [early, 1]];
  const out = [];
  for (const [list, share] of lists) {
    let room = Math.min(size - out.length, Math.ceil(size * share));
    for (const id of list) { if (room <= 0) break; if (!out.includes(id)) { out.push(id); room--; } }
  }
  return interleave(obj ? out : rng.shuffle(out), bank);
}

/** One practice session: asks, marks, brings a missed question back a few questions later, keeps the record. */
export class Session {
  constructor(st, bank, ids, { seed = 0, clock = Date.now, kind = 'practice' } = {}) {
    Object.assign(this, { st, bank, seed, clock, kind });
    this.queue = ids.map((id, i) => ({ id, turn: 1, seed: seedOf(seed, i, id) }));
    this.i = 0;
    this.log = [];
    this.asked = new Set();
    this.load();
  }

  load() {
    const c = this.queue[this.i];
    this.cur = c ? { ...c, item: this.bank.item(c.id, c.seed), result: null } : null;
    if (this.cur) { this.cur.view = present(this.cur.item, rngOf('view', c.seed, c.turn)); this.cur.t0 = this.clock(); }
  }

  get done() { return !this.cur; }
  get left() { return this.queue.length - this.i; }

  /** The answer is on record at once: whoever goes to the manual from here, or closes the page, has given it. */
  answer(value) {
    const c = this.cur;
    if (!c || c.result) return null;
    const res = mark(c.item, value), now = this.clock(), first = !this.asked.has(c.id), obj = this.bank.objectiveOf(c.id);
    c.result = { ...res, value, first, secs: Math.round((now - c.t0) / 1000) };
    this.asked.add(c.id);
    if (obj) (this.st.tried ||= {})[obj] ||= now;
    c.before = JSON.stringify(this.st.items[c.id] || null);
    record(this.st, c.id, { right: res.right, first, now, on: this.bank.pointsOf(c.id) });
    return c.result;
  }

  /** Move on. `sure: false`: the player says the right answer was a guess, so it counts as not known. */
  next({ sure = true } = {}) {
    const c = this.cur;
    if (!c?.result) return;
    const { right, first, secs } = c.result;
    const known = right && sure;
    if (right && !sure) { // take back what was noted, and note the guess
      this.st.items[c.id] = JSON.parse(c.before) || undefined;
      note(this.st, c.id, { right, sure, first, now: this.clock(), on: this.bank.pointsOf(c.id) });
    }
    this.log.push({ id: c.id, item: c.item, right, sure, first, secs });
    if (!known && c.turn < 3) {
      const at = Math.min(this.queue.length, this.i + 4);
      this.queue.splice(at, 0, { id: c.id, turn: c.turn + 1, seed: seedOf(c.seed, 'again') }); // a generated question comes back with new numbers
    }
    this.i++;
    this.load();
  }

  summary() {
    const firsts = this.log.filter(x => x.first);
    const missed = firsts.filter(x => !x.right || !x.sure);
    return { asked: firsts.length, right: firsts.length - missed.length, missed: missed.map(x => x.item), secs: this.log.reduce((a, x) => a + x.secs, 0) };
  }
}

// ------------------------------------------------------------------ the mock paper
/** Whole numbers that add up to `total` in the given proportions (largest remainder). */
export function split(total, weights) {
  const sum = weights.reduce((a, b) => a + b, 0);
  const raw = weights.map(w => (total * w) / sum);
  const out = raw.map(Math.floor);
  const byRest = raw.map((r, i) => [r - out[i], i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (let k = 0; k < total - raw.map(Math.floor).reduce((a, b) => a + b, 0); k++) out[byRest[k][1]]++;
  return out;
}

export const PAPERS = {
  full: { name: 'Full exam', questions: 90, practicals: 5, minutes: 90 },
  half: { name: 'Half exam', questions: 45, practicals: 3, minutes: 45 },
  short: { name: 'Short exam', questions: 20, practicals: 1, minutes: 20 },
};

/** When this question was last in front of the player, in practice or on a paper. 0: never. */
const lastShown = (st, id) => Math.max((st.items[id]?.n && st.items[id].last) || 0, st.seen?.[id] || 0);
/** Does this question test knowledge, or could it just be recognised? New: never shown, or not for two months. Drills have other numbers every time. */
export const isNew = (st, bank, id, now) => bank.isGenerated(id) || now - lastShown(st, id) >= RULES.paper.rested;

/** A paused paper may contain a question since seen in the book or in
 * practice. Only remove newness, never restore it by waiting out a break. */
export function checkExposure(st, bank, paper, now) {
  for (const q of paper.list) {
    if (!q.unseen) continue;
    q.unseen = q.job ? now - jobState(st, q.job).last >= RULES.paper.rested : isNew(st, bank, q.id, now);
  }
}

/**
 * A paper with the exam's shape: the domains in their published weights, a few practicals first, then the questions
 * mixed. Questions kept for papers and never shown to this player come first, then others never shown, then those not
 * shown for the longest time; how many of them count as new is reported.
 */
export function buildPaper(st, bank, { kind = 'full', seed, now, only = null }) {
  if (!Number.isFinite(now)) throw new TypeError('buildPaper needs the time: it decides which questions are new to the player');
  const P = PAPERS[kind];
  const rng = rngOf('paper', kind, seed);
  const domains = only ? DOMAINS.filter(d => only.includes(d.id)) : DOMAINS;
  const counts = split(P.questions, domains.map(d => d.weight));
  const jobPool = rng.shuffle(bank.paperPracticals().filter(p => domains.some(d => d.id === objective(p.obj).domain)));
  const jobs = [];
  const perDomain = Object.fromEntries(domains.map((d, i) => [d.id, counts[i]]));
  // practicals: from as many different domains as possible, the ones not met on a paper before first
  const met = new Set(st.papers.flatMap(p => p.jobs || []));
  for (const p of [...jobPool].sort((a, b) => Number(met.has(a.id)) - Number(met.has(b.id)))) {
    if (jobs.length >= P.practicals) break;
    const dom = objective(p.obj).domain;
    if (jobs.filter(j => j.domain === dom).length >= Math.ceil(P.practicals / domains.length)) continue;
    jobs.push({ job: p.id, obj: p.obj, domain: dom, seed: seedOf(seed, p.id), unseen: now - jobState(st, p.id).last >= RULES.paper.rested });
    perDomain[dom]--;
  }
  const picked = [];
  for (const d of domains) {
    const objs = rng.shuffle(SYLLABUS.filter(o => o.domain === d.id));
    const want = split(perDomain[d.id], objs.map(o => o.points.length + 6)); // bigger objectives get somewhat more
    objs.forEach((o, k) => {
      const used = new Set();
      // kept for papers and never shown, then never shown, then the rest, the longest not seen first
      const rank = id => (bank.isGenerated(id) ? 0 : lastShown(st, id) ? 2 + lastShown(st, id) : bank.isReserve(id) ? 0 : 1);
      const ids = rng.shuffle(bank.all().filter(id => bank.objectiveOf(id) === o.id)).sort((a, b) => rank(a) - rank(b));
      const take = [];
      // first pass: no point twice; second pass: whatever is needed to fill
      for (const strict of [true, false]) for (const id of ids) {
        if (take.length >= want[k]) break;
        if (take.includes(id)) continue;
        if (strict && bank.pointsOf(id).every(p => used.has(p))) continue;
        if (bank.isGenerated(id) && take.filter(x => bank.isGenerated(x)).length >= Math.ceil(want[k] / 3)) continue;
        take.push(id);
        for (const p of bank.pointsOf(id)) used.add(p);
      }
      for (const id of take) picked.push({ id, obj: o.id, domain: d.id, seed: seedOf(seed, id), unseen: isNew(st, bank, id, now) });
    });
  }
  return { v: 1, kind, seed, minutes: P.minutes, list: [...jobs, ...rng.shuffle(picked)].map(q => ({ ...q, looks: looks(bank, q) })) };
}

/** Marks a finished paper. A practical gives credit per field, as the exam may; a question is right or wrong. */
export function markPaper(paper, results) {
  const by = {};
  const add = (k, got, unseen) => { const e = (by[k] ||= { n: 0, got: 0, un: 0, ungot: 0 }); e.n++; e.got += got; if (unseen) { e.un++; e.ungot += got; } };
  paper.list.forEach((x, i) => { const got = results[i] ?? 0; for (const k of ['all', `d${x.domain}`, x.obj]) add(k, got, x.unseen); });
  const pct = e => (e && e.n ? e.got / e.n : null);
  return {
    score: pct(by.all) ?? 0, n: paper.list.length, unseen: by.all ? by.all.un / by.all.n : 0, unseenScore: by.all?.un ? by.all.ungot / by.all.un : null,
    domains: DOMAINS.map(d => ({ id: d.id, n: by[`d${d.id}`]?.n || 0, score: pct(by[`d${d.id}`]) })),
    objectives: SYLLABUS.map(o => ({ id: o.id, n: by[o.id]?.n || 0, score: pct(by[o.id]) })).filter(o => o.n),
  };
}

/** Puts a marked paper on record. Its questions count as shown, right ones as evidence, wrong ones come back. */
/** @returns {boolean} false if this very paper is on record already: it was open in two tabs. */
export function recordPaper(st, bank, paper, results, res, { now, secs, finished }) {
  if (st.papers.some(p => p.kind === paper.kind && p.seed === paper.seed)) return false;
  st.seen ||= {};
  paper.list.forEach((x, i) => {
    if (x.job) return;
    st.seen[x.id] = now;
    record(st, x.id, { right: results[i] === 1, now, on: bank.pointsOf(x.id) });
  });
  st.papers.push({ t: now, kind: paper.kind, seed: paper.seed, secs, finished, score: res.score, unseen: res.unseen, unseenScore: res.unseenScore, domains: res.domains.map(d => d.score), objectives: Object.fromEntries(res.objectives.map(o => [o.id, [o.n, Math.round(o.score * o.n * 100) / 100]])), jobs: paper.list.filter(x => x.job).map(x => x.job) });
  if (st.papers.length > 40) st.papers.splice(0, st.papers.length - 40);
  return true;
}

/** The running paper is thrown away. What was looked at has been seen, or a paper could be read in advance. */
export function dropPaper(st, now) {
  const { paper, times } = st.running;
  st.seen ||= {};
  paper.list.forEach((q, i) => { if (!q.job && times?.[i]) st.seen[q.id] = now; });
  st.running = null;
}

export const paperPasses = p => p.kind === 'full' && p.finished && p.score >= RULES.paper.overall && p.domains.every(d => d === null || d >= RULES.paper.domain) && p.unseen >= RULES.paper.unseen;

/** Full papers in a row, counted back from the last one, that met the bar. */
function inRow(st) {
  const full = st.papers.filter(p => p.kind === 'full');
  let n = 0;
  while (n < full.length && paperPasses(full[full.length - 1 - n])) n++;
  return n;
}

// ------------------------------------------------------------------ the bar for "ready", and what to do next
/** The four conditions of docs/EXAM_COURSE.md. `tickets`: Night Shift tickets closed without a hint. */
export function readiness(st, bank, { now, tickets = 0 }) {
  const all = standing(st, bank, now);
  const held = all.reduce((a, o) => a + o.n.held, 0);
  const total = all.reduce((a, o) => a + o.total, 0);
  const weak = all.filter(o => o.share < RULES.heldEach);
  const jobs = bank.practicals().map(p => jobState(st, p.id));
  const jobsHeld = jobs.filter(j => j.state === 'held').length;
  const run = inRow(st);
  const need = Math.ceil(total * RULES.held);
  return [
    { id: 'points', have: held, need, ok: held >= need && !weak.length, weak: weak.map(o => o.id) },
    { id: 'practicals', have: jobsHeld, need: jobs.length, ok: jobs.length > 0 && jobsHeld === jobs.length },
    { id: 'papers', have: Math.min(run, RULES.paper.inRow), need: RULES.paper.inRow, ok: run >= RULES.paper.inRow },
    { id: 'tickets', have: Math.min(tickets, RULES.tickets), need: RULES.tickets, ok: tickets >= RULES.tickets },
  ];
}

/**
 * One thing to do now. Reviews that have piled up come first, then the page being learned, then its practicals, then the
 * next page. A practical passed once is repeated a week later, as soon as possible when there is nothing left to read.
 * After the last page come full papers, a few days apart, with reviews in between. Once the last paper is a week old, or
 * if there has been none, the paper goes before the reviews: someone who never gets to the end of them must still find
 * out where they stand.
 */
export function nextStep(st, bank, { now }) {
  const due = dueList(st, bank, now).length, missed = missedList(st, bank, now).length;
  const all = Object.fromEntries(standing(st, bank, now).map(o => [o.id, o]));
  const review = { do: 'review', due, missed };
  const open = ORDER.find(id => all[id].read && all[id].n.new > 0);
  const unread = ORDER.find(id => !all[id].read);
  const jobs = ORDER.filter(id => all[id].read).flatMap(id => all[id].jobs.map(j => ({ ...j, objective: id })));
  const last = st.papers.filter(p => p.kind === 'full').reduce((a, p) => (!a || p.t > a.t ? p : a), null);
  const good = inRow(st), paper = last ? last.t + (good && good < RULES.paper.inRow ? RULES.paper.confirm : RULES.paper.again) : 0;
  const through = !open && !unread && !jobs.some(j => j.state === 'new');
  if (through && (!last || now - last.t >= RULES.paper.again)) return { do: 'paper' };
  if (due + missed >= RULES.batch) return review;
  if (open) return { do: 'practice', objective: open, left: all[open].n.new };
  const again = { new: 0, seen: RULES.gap, once: unread ? wait(3) : RULES.gap, held: Infinity };
  const job = ['new', 'seen', 'once'].map(state => jobs.find(j => j.state === state && now - j.last >= again[state])).find(Boolean);
  if (job) return { do: 'practical', job: job.id, title: job.title, objective: job.objective, state: job.state };
  if (unread) return { do: 'read', objective: unread };
  if (now >= paper) return { do: 'paper' };
  if (due + missed) return review;
  return { do: 'rest', at: Math.min(paper, ...[...pointPlan(st, bank).values()].map(e => e.due), ...bank.practice().filter(id => st.items[id]?.box === 0).map(id => st.items[id].due), ...jobs.map(j => j.last + again[j.state])) };
}
