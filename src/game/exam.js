// The exam course: what was answered when, what comes back when, what counts as held, the mock paper and the bar for
// "ready". Pure functions over one plain state object; the clock and the dice are always passed in. No DOM.
//
// Three rules carry it. Remembering is practiced by answering, not by reading. A question comes back after days, not
// minutes, and later each time it is known. And nothing counts on one good day: evidence needs two, at least RULES.gap
// apart. The thresholds are written down in docs/EXAM_COURSE.md before anyone has been measured against them.
import { SYLLABUS, DOMAINS, POINTS, objective, objectiveOf } from '../exam/syllabus.js';
import { rngOf, seedOf } from '../exam/rng.js';
import { present, mark } from '../exam/items.js';
import { Attempt } from '../exam/practical.js';

export const EXAM_KEY = 'signalzero.exam.v1';
export const HOUR = 3600e3;
export const DAY = 24 * HOUR;

export const RULES = {
  steps: [0, 1, 3, 7, 16, 35], // days until a question is due again, by how often it was known
  gap: 20 * HOUR, // two right answers are two pieces of evidence only this far apart
  fresh: 45 * DAY, // held, but not shown for this long: fading
  held: 0.95, // share of all points that must be held ...
  heldEach: 0.9, // ... and of every single objective
  practical: 0.9, // score that passes a practical, without help
  paper: { overall: 0.85, domain: 0.75, unseen: 2 / 3, inRow: 2 },
  tickets: 5, // Night Shift tickets without a hint
};

/** Learning order: what a later page needs comes first. Each part names the incidents that use it. */
export const COURSE = [
  { title: 'How networks talk', objectives: ['1.1', '1.7', '1.4'], play: ['L01', 'M01'] },
  { title: 'What networks are made of', objectives: ['1.5', '1.2', '1.6', '2.4'], play: [] },
  { title: 'Switches and routers', objectives: ['2.2', '2.1'], play: ['M04', 'M05', 'M06', 'M12'] },
  { title: 'Addresses, names and time', objectives: ['3.4', '3.5'], play: ['M02', 'M03', 'M11'] },
  { title: 'Radio', objectives: ['2.3'], play: [] },
  { title: 'Finding faults', objectives: ['5.1', '5.5', '5.2', '5.3', '5.4'], play: ['M07', 'M08', 'M09', 'shift'] },
  { title: 'Security', objectives: ['4.1', '4.2', '4.3'], play: ['M10'] },
  { title: 'Running it', objectives: ['3.1', '3.2', '3.3'], play: [] },
  { title: 'Cloud and what is next', objectives: ['1.3', '1.8'], play: [] },
];
export const ORDER = COURSE.flatMap(c => c.objectives);

export const emptyExam = (now = Date.now()) => ({ v: 1, created: now, items: {}, read: {}, jobs: {}, papers: [], days: {} });

/** What an entry of a paper looks like, as a number: a later version of the course may ask something else under its name. */
function looks(bank, q) {
  if (!q.job) { const item = bank.item(q.id, q.seed); return item && seedOf(JSON.stringify(item)); }
  const def = bank.practical(q.job);
  if (!def) return null;
  const at = new Attempt({ ...def, console: null }, q.seed);
  return seedOf(JSON.stringify([at.d, at.form, at.key, at.tasks.map(t => t.text)]));
}

/**
 * A stored record as this version of the course can use it. Damaged parts are left out. Answers to questions that no
 * longer exist stay on record, they just count for nothing. A paper that was made with questions that have changed
 * since can be neither continued nor shown: marking it against new answers would be wrong. `lost` tells the player.
 */
export function openRecord(saved, bank, now = Date.now()) {
  const st = { ...emptyExam(now), ...(saved?.v === 1 ? saved : null) };
  const plain = v => !!v && typeof v === 'object' && !Array.isArray(v);
  for (const k of ['items', 'read', 'jobs', 'days']) if (!plain(st[k])) st[k] = {};
  if (!Array.isArray(st.papers)) st.papers = [];
  st.papers = st.papers.filter(p => plain(p) && Number.isFinite(p.score) && Array.isArray(p.domains));
  for (const [id, r] of Object.entries(st.items)) if (!plain(r) || !Array.isArray(r.hits) || !Number.isFinite(r.due)) delete st.items[id];
  for (const [id, a] of Object.entries(st.jobs)) if (!Array.isArray(a)) delete st.jobs[id];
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
 */
export function record(st, id, { right, sure = true, first = true, now }) {
  const r = (st.items[id] ||= { n: 0, box: 0, due: 0, hits: [], miss: 0 });
  r.n++;
  r.last = now;
  tally(st, now, 'q');
  if (right) tally(st, now, 'right');
  if (!right || !sure) {
    if (first) { r.box = 0; r.miss = now; r.due = now; }
    return r;
  }
  if (first) {
    if (now >= r.due) r.box = Math.min(r.box + 1, RULES.steps.length - 1); // known early proves little: the box waits
    r.hits = [...r.hits, now].slice(-6);
    r.due = Math.max(r.due, now + RULES.steps[r.box] * DAY);
  } else if (r.box === 0) r.due = now + RULES.steps[1] * DAY / 2; // corrected today, asked again next time
  return r;
}

/**
 * What the player has shown on every point. new: never asked · seen: asked, last answer wrong or guessed · once:
 * right on one day · held: right on two days · fading: held, but not shown for a long time.
 */
export function pointStates(st, bank, now) {
  const out = new Map();
  for (const id of POINTS.keys()) out.set(id, { state: 'new', hits: [], miss: 0 });
  for (const [id, r] of Object.entries(st.items)) {
    for (const p of bank.pointsOf(id)) {
      const e = out.get(p);
      if (!e) continue;
      e.hits.push(...r.hits);
      e.miss = Math.max(e.miss, r.miss || 0);
      if (e.state === 'new') e.state = 'seen';
    }
  }
  for (const e of out.values()) {
    if (e.state === 'new') continue;
    const hits = e.hits.sort((a, b) => a - b);
    const last = hits[hits.length - 1] || 0;
    if (!last || last < e.miss) continue;
    e.state = last - hits[0] >= RULES.gap ? (now - last > RULES.fresh ? 'fading' : 'held') : 'once';
    e.last = last;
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
export function recordJob(st, id, { seed, score, aided, now, secs }) {
  (st.jobs[id] ||= []).push({ t: now, seed, score: Math.round(score * 1000) / 1000, aided: !!aided, secs });
  if (st.jobs[id].length > 12) st.jobs[id].splice(1, 1); // the first attempt stays: it is where the player started
}
export function jobState(st, id) {
  const all = st.jobs[id] || [];
  const good = all.filter(x => !x.aided && x.score >= RULES.practical).map(x => x.t).sort((a, b) => a - b);
  return { tries: all.length, best: all.length ? Math.max(...all.map(x => x.score)) : null, state: !all.length ? 'new' : !good.length ? 'seen' : good[good.length - 1] - good[0] >= RULES.gap ? 'held' : 'once' };
}

// ------------------------------------------------------------------ choosing questions
const recOf = (st, id) => st.items[id] || null;
export const isDue = (r, now) => !!r && r.n > 0 && r.due <= now;

/** Practice questions whose day has come, the longest waiting first. */
export function dueList(st, bank, now) {
  return bank.practice().filter(id => { const r = recOf(st, id); return r && r.box > 0 && r.due <= now; }).sort((a, b) => st.items[a].due - st.items[b].due);
}
export const missedList = (st, bank) => bank.practice().filter(id => { const r = recOf(st, id); return r && r.n > 0 && r.box === 0; });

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
 * The questions of one session. With an objective: its points that were never asked first, then what was missed, then
 * what is due. Without: the day's mix of due, missed and new questions from everything opened so far.
 */
export function choose(st, bank, { size = 12, objective: obj = null, now, seed = now }) {
  const rng = rngOf('session', seed);
  const states = pointStates(st, bank, now);
  const open = obj ? new Set([obj]) : new Set(SYLLABUS.filter(o => st.read[o.id] || Object.keys(st.items).some(id => bank.objectiveOf(id) === o.id)).map(o => o.id));
  const pool = bank.practice().filter(id => open.has(bank.objectiveOf(id)));
  const due = dueList(st, bank, now).filter(id => open.has(bank.objectiveOf(id)));
  const missed = rng.shuffle(missedList(st, bank).filter(id => open.has(bank.objectiveOf(id))));
  // new questions: those that open points nobody has asked about yet come first, simple ones before tricky ones
  const covered = new Set([...states].filter(([, e]) => e.state !== 'new').map(([p]) => p));
  const fresh = [];
  let rest = rng.shuffle(pool.filter(id => !recOf(st, id)));
  while (rest.length) {
    let best = -1, bestScore = -Infinity;
    rest.forEach((id, i) => {
      const news = bank.pointsOf(id).filter(p => !covered.has(p)).length;
      const s = Math.min(news, 2) * 10 - bank.level(id);
      if (s > bestScore) { bestScore = s; best = i; }
    });
    const id = rest.splice(best, 1)[0];
    fresh.push(id);
    for (const p of bank.pointsOf(id)) covered.add(p);
    if (fresh.length >= size) rest = [];
  }
  const early = rng.shuffle(pool.filter(id => { const r = recOf(st, id); return r && r.box > 0 && r.due > now; })).sort((a, b) => st.items[a].box - st.items[b].box);
  const lists = obj ? [[fresh, 1], [missed, 1], [due, 1], [early, 1]] : [[due, 0.6], [missed, 0.25], [fresh, 1], [due, 1], [missed, 1]];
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

  answer(value) {
    const c = this.cur;
    if (!c || c.result) return null;
    const res = mark(c.item, value);
    c.result = { ...res, value, first: !this.asked.has(c.id), secs: Math.round((this.clock() - c.t0) / 1000) };
    this.asked.add(c.id);
    return c.result;
  }

  /** Move on. `sure: false`: the player says the right answer was a guess, so it counts as not known. */
  next({ sure = true } = {}) {
    const c = this.cur;
    if (!c?.result) return;
    const { right, first, secs } = c.result;
    const known = right && sure;
    record(this.st, c.id, { right, sure, first, now: this.clock() });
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
  full: { name: 'Full paper', questions: 90, practicals: 5, minutes: 90 },
  half: { name: 'Half paper', questions: 45, practicals: 3, minutes: 45 },
  short: { name: 'Short paper', questions: 20, practicals: 1, minutes: 20 },
};

/** Has this question been shown to the player before, in practice or on a paper? */
export const wasSeen = (st, id) => !!st.items[id]?.n || !!st.seen?.[id];

/**
 * A paper with the exam's shape: the domains in their published weights, a few practicals first, then the questions
 * mixed. Questions kept for papers and never shown to this player come first; how many of those were left is reported.
 */
export function buildPaper(st, bank, { kind = 'full', seed, only = null }) {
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
    jobs.push({ job: p.id, obj: p.obj, domain: dom, seed: seedOf(seed, p.id), unseen: !st.jobs[p.id] });
    perDomain[dom]--;
  }
  const picked = [];
  for (const d of domains) {
    const objs = rng.shuffle(SYLLABUS.filter(o => o.domain === d.id));
    const want = split(perDomain[d.id], objs.map(o => o.points.length + 6)); // bigger objectives get somewhat more
    objs.forEach((o, k) => {
      const used = new Set();
      const rank = id => (bank.isReserve(id) ? 0 : 2) + (wasSeen(st, id) ? (bank.isGenerated(id) ? 0 : 1) : 0);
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
      for (const id of take) picked.push({ id, obj: o.id, domain: d.id, seed: seedOf(seed, id), unseen: bank.isGenerated(id) || !wasSeen(st, id) });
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
export function recordPaper(st, bank, paper, results, res, { now, secs, finished }) {
  st.seen ||= {};
  paper.list.forEach((x, i) => {
    if (x.job) return;
    st.seen[x.id] = now;
    record(st, x.id, { right: results[i] === 1, now });
  });
  st.papers.push({ t: now, kind: paper.kind, seed: paper.seed, secs, finished, score: res.score, unseen: res.unseen, unseenScore: res.unseenScore, domains: res.domains.map(d => d.score), objectives: Object.fromEntries(res.objectives.map(o => [o.id, [o.n, Math.round(o.score * o.n * 100) / 100]])), jobs: paper.list.filter(x => x.job).map(x => x.job) });
  if (st.papers.length > 40) st.papers.splice(0, st.papers.length - 40);
}

export const paperPasses = p => p.kind === 'full' && p.finished && p.score >= RULES.paper.overall && p.domains.every(d => d === null || d >= RULES.paper.domain) && p.unseen >= RULES.paper.unseen;

// ------------------------------------------------------------------ the bar for "ready", and what to do next
/** The four conditions of docs/EXAM_COURSE.md. `tickets`: Night Shift tickets closed without a hint. */
export function readiness(st, bank, { now, tickets = 0 }) {
  const all = standing(st, bank, now);
  const held = all.reduce((a, o) => a + o.n.held, 0);
  const total = all.reduce((a, o) => a + o.total, 0);
  const weak = all.filter(o => o.share < RULES.heldEach);
  const jobs = bank.practicals().map(p => jobState(st, p.id));
  const jobsHeld = jobs.filter(j => j.state === 'held').length;
  const full = st.papers.filter(p => p.kind === 'full');
  let run = 0;
  for (let i = full.length - 1; i >= 0 && paperPasses(full[i]); i--) run++;
  const need = Math.ceil(total * RULES.held);
  return [
    { id: 'points', have: held, need, ok: held >= need && !weak.length, weak: weak.map(o => o.id) },
    { id: 'practicals', have: jobsHeld, need: jobs.length, ok: jobs.length > 0 && jobsHeld === jobs.length },
    { id: 'papers', have: Math.min(run, RULES.paper.inRow), need: RULES.paper.inRow, ok: run >= RULES.paper.inRow },
    { id: 'tickets', have: Math.min(tickets, RULES.tickets), need: RULES.tickets, ok: tickets >= RULES.tickets },
  ];
}

/** One thing to do now. Reviews that have piled up come first, then the page being learned, then practicals, then papers. */
export function nextStep(st, bank, { now }) {
  const due = dueList(st, bank, now).length;
  const missed = missedList(st, bank).length;
  const all = Object.fromEntries(standing(st, bank, now).map(o => [o.id, o]));
  if (due + missed >= 15) return { do: 'review', due, missed };
  const open = ORDER.find(id => all[id].read && all[id].n.new > 0);
  if (open) return { do: 'practice', objective: open, left: all[open].n.new };
  const job = ORDER.filter(id => all[id].read).flatMap(id => all[id].jobs.map(j => ({ ...j, objective: id }))).find(j => j.state === 'new' || j.state === 'seen');
  if (job) return { do: 'practical', job: job.id, title: job.title, objective: job.objective };
  const unread = ORDER.find(id => !all[id].read);
  if (unread) return { do: 'read', objective: unread };
  if (due + missed) return { do: 'review', due, missed };
  const again = ORDER.flatMap(id => all[id].jobs.map(j => ({ ...j, objective: id }))).find(j => j.state === 'once' && now - Math.max(...st.jobs[j.id].map(x => x.t)) >= RULES.gap);
  if (again) return { do: 'practical', job: again.id, title: again.title, objective: again.objective };
  const lastPaper = st.papers[st.papers.length - 1];
  if (!lastPaper || now - lastPaper.t >= RULES.gap) return { do: 'paper' };
  return { do: 'rest', at: Math.min(...bank.practice().map(id => st.items[id]?.due ?? Infinity)) };
}
