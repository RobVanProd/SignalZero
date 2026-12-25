// What a playtest log says, and whether a playtest passed. Pure: the export in Settings and
// scripts/playtest-report.mjs use the same definitions. The measures and thresholds are the pre-registered ones of
// docs/QA_AND_NEXT_ITERATION.md (campaign) and docs/apprenticeship/PLAYTEST.md (Lesson 1). Do not tune them here.

const MIN = 60000;
const HOUR = 60 * MIN;
export const CAMPAIGN_MIN = 45;
const STUCK_MIN = 3;
const LESSON = 'L01';
/** From this gap on, the last case of the lesson is the second one of the protocol (48-72 h after the first session). */
const NEXT_CASE = 40 * HOUR;

const isLook = e => e.type === 'command' && e.kind === 'diagnostic';
const isChange = e => (e.type === 'command' && e.kind === 'change') || ((e.type === 'patch' || e.type === 'unpatch') && e.ok) || e.type === 'edit' || e.type === 'unplug-rogue';

/** Every event of one player in order with its absolute time, and the spans in which someone was looking. */
export function timeline(raw) {
  const events = [];
  const present = [];
  let inst = null;
  let full = false;
  for (const s of raw?.sessions || []) {
    let from = s.start;
    let end = s.start + (s.last || 0);
    for (const e of s.events) {
      const at = s.start + e.dt;
      events.push({ ...e, at });
      if (e.type === 'hide' && from !== null) { present.push([from, at]); from = null; }
      if (e.type === 'show') from = at;
      end = Math.max(end, at);
    }
    if (from !== null && end > from) present.push([from, end]);
    inst = Math.min(inst ?? Infinity, s.inst || 1);
    full ||= !!s.full;
  }
  events.sort((a, b) => a.at - b.at);
  present.sort((a, b) => a[0] - b[0]);
  const spans = []; // two windows side by side: a minute is still one minute
  for (const [a, b] of present) {
    const before = spans.at(-1);
    if (before && a <= before[1]) before[1] = Math.max(before[1], b);
    else spans.push([a, b]);
  }
  return { events, present: spans, inst, full, last: spans.at(-1)?.[1] ?? null };
}

const presentBetween = (present, a, b) => present.reduce((t, [x, y]) => t + Math.max(0, Math.min(b, y) - Math.max(a, x)), 0);

/** When someone who began at `from` had been looking at the page for `ms`. Infinity if that never happened. */
function presentFor(present, from, ms) {
  let left = ms;
  for (const [a, b] of present) {
    const x = Math.max(a, from);
    if (b <= x) continue;
    if (b - x >= left) return x + left;
    left -= b - x;
  }
  return Infinity;
}

/** Minutes at the screen since "Begin night shift": the clock of the playtest. Null before that. */
export function shiftMinutes(raw) {
  const { events, present, last } = timeline(raw);
  const start = events.find(e => e.type === 'campaign-start');
  return start ? presentBetween(present, start.at, last) / MIN : null;
}

/** Whether the exam course was open before, during or after a span. It teaches the same things in other words. */
const courseOpened = (events, from, to) => ['before', 'during', 'after'].filter((_, i) => events.some(e => e.type.startsWith('exam-') && i === (e.at < from ? 0 : e.at <= to ? 1 : 2)));

/**
 * Spans in which a work order or a report lay on the screen: from the start of an incident until "Start incident", and
 * from a win until the next thing begins. Reading for four minutes is not being stuck.
 */
function reading(events, end) {
  const spans = [];
  let from = null;
  for (const e of events) {
    const opens = ['mission-start', 'replay', 'challenge-start', 'mission-win', 'challenge-win'].includes(e.type);
    if (from !== null && (opens || e.type === 'incident-go' || e.type === 'title')) { spans.push([from, e.at]); from = null; }
    if (opens) from = e.at;
  }
  if (from !== null) spans.push([from, end]);
  return spans;
}
const without = (spans, holes) => holes.reduce((all, [a, b]) => all.flatMap(([x, y]) => [[x, Math.min(y, a)], [Math.max(x, b), y]].filter(([p, q]) => q > p)), spans);

/**
 * The part of the events that belongs to incidents worked without the coach. Copying every step of the coach gives
 * exactly 2.0 diagnostic commands per change in incidents 1-4 (tests/unit/playtest.test.js), which is the threshold of
 * the evidence gate: there the ratio says what the coach asked for. What the player does alone is reported beside it.
 */
function alone(events) {
  let on = true;
  return events.filter(e => {
    if (e.type === 'mission-start' || e.type === 'replay') on = !!e.coach;
    if (e.type === 'challenge-start') on = false;
    return !on;
  });
}

/**
 * One player's campaign: the first 45 minutes from "Begin night shift", and what they did after that. A minute is a minute
 * at the screen. By the clock on the wall a break would move wins out of the window, and a log exported half an hour
 * after the player had left would pass for a whole session.
 */
export function campaignReport(raw) {
  const { events, present, inst, full, last } = timeline(raw);
  const start = events.find(e => e.type === 'campaign-start');
  if (!start) return null;
  const t0 = start.at;
  const stop = presentFor(present, t0, CAMPAIGN_MIN * MIN);
  const end = Math.min(stop, last);
  const during = events.filter(e => e.at >= t0 && e.at <= stop);
  const seen = presentBetween(present, t0, last);
  const complete = seen >= (CAMPAIGN_MIN - 1) * MIN;
  const cmds = during.filter(e => e.type === 'command' && e.kind !== 'empty');
  const look = events.find(e => e.at >= t0 && isLook(e));
  const wins = during.filter(e => e.type === 'mission-win');
  const firstWin = events.find(e => e.at >= t0 && e.type === 'mission-win');
  // a stuck period: more than 3 minutes at the screen without a diagnostic command or a completed step
  const marks = [t0, ...during.filter(e => isLook(e) || ['goal', 'coach-step', 'mission-win'].includes(e.type)).map(e => e.at), end];
  const working = without(present, reading(during, end));
  let stuckPeriods = 0;
  for (let i = 1; i < marks.length; i++) if (presentBetween(working, marks[i - 1], marks[i]) > STUCK_MIN * MIN) stuckPeriods++;
  // doing it again: an incident that was already won, or a Night Shift ticket after the first win
  const wonBefore = e => events.some(w => w.type === 'mission-win' && w.id === e.mission && w.at < e.at);
  const again = events.filter(e => e.at >= t0 && ((e.type === 'replay' && wonBefore(e)) || (e.type === 'challenge-start' && firstWin && e.at > firstWin.at)));
  const own = alone(during);
  const onwards = events.some(e => e.at > stop && (e.type === 'mission-start' || (e.type === 'replay' && !wonBefore(e))));
  return {
    instrument: inst, logFull: full, observedMin: +(seen / MIN).toFixed(1), complete,
    firstUsefulActionSec: look ? Math.round(presentBetween(present, t0, look.at) / 1000) : null,
    commands: cmds.length,
    diagnostic: cmds.filter(isLook).length,
    changes: during.filter(isChange).length,
    unknownCommands: cmds.filter(e => e.unknown).length,
    notSimulated: cmds.filter(e => e.kind === 'unsimulated').length, // real commands without an answer: neither a look nor a mistake
    helpUses: cmds.filter(e => e.kind === 'help').length,
    hints: during.filter(e => e.type === 'hint').length,
    missionsWon: [...new Set(wins.map(w => w.id))],
    coached: [...new Set(during.filter(e => e.type === 'mission-start' && e.coach).map(e => e.id))],
    uncoached: { diagnostic: own.filter(isLook).length, changes: own.filter(isChange).length }, // information, not a gate
    stuckPeriods,
    voluntaryReplays: again.length,
    startedNextAfter45: onwards,
    courseOpened: courseOpened(events, t0, stop), // it teaches outside the campaign: use the ?playtest link
    continued: again.length > 0 || onwards ? true : complete ? false : null, // null: the log ends before the free choice
  };
}

/**
 * One player's Lesson 1: the transfer case, the explanation to be scored, and the second case two or three days later.
 * The first case ends with its own "lesson finished", so that playing the lesson again does not replace what is scored.
 */
export function lessonReport(raw, lesson = LESSON) {
  const { events, inst, full } = timeline(raw);
  const ev = events.filter(e => e.lesson === lesson);
  const opened = ev.filter(e => e.type === 'lesson-step' && e.step === 'transfer');
  if (!ev.length) return null;
  const attempt = (from, to) => {
    const over = ev.find(e => e.type === 'lesson-finished' && e.at >= from && e.at < to)?.at ?? to;
    const span = ev.filter(e => e.at >= from && e.at <= over && e.at < to);
    const done = span.find(e => e.type === 'lesson-task-done' && e.step === 'transfer');
    const gaveUp = span.some(e => e.type === 'lesson-giveup');
    const end = span.find(e => e.type === 'lesson-finished');
    return {
      fault: end?.transferFault ?? span.find(e => e.type === 'lesson-giveup')?.fault ?? null,
      fixedWithoutHelp: gaveUp ? false : done ? true : null,
      minutes: done ? +((done.at - from) / MIN).toFixed(1) : null,
      explanation: span.filter(e => e.type === 'lesson-explain' && e.step === 'transfer').at(-1)?.text ?? null,
    };
  };
  const first = opened[0];
  const later = first && opened.find(e => e.at - first.at >= NEXT_CASE);
  const predictions = new Map();
  for (const e of ev) if (e.type === 'lesson-predict' && !predictions.has(e.step)) predictions.set(e.step, !!e.correct);
  return {
    instrument: inst, logFull: full, courseOpened: courseOpened(events, ev[0].at, ev.at(-1).at),
    predictionsRight: `${[...predictions.values()].filter(Boolean).length} of ${predictions.size}`,
    transfer: first ? attempt(first.at, later ? later.at : Infinity) : null,
    delayed: later ? { hoursLater: Math.round((later.at - first.at) / HOUR), ...attempt(later.at, Infinity) } : null,
  };
}

// ---------------------------------------------------------------------------------------------------------- scoring

const median = v => { const s = [...v].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const count = v => v.reduce((a, b) => a + Math.min(1, b), 0); // yes or no: one player never counts for more than one
const known = v => v.filter(x => x !== null && x !== undefined);

/**
 * pass | fail | open for a group of `n`. Missing players are filled in with the best and the worst possible result: a
 * gate is decided early only if no result that is still to come could change it.
 */
export function verdict(values, n, stat, ok) {
  const have = known(values);
  const missing = Math.max(0, n - have.length);
  const fill = x => ok(stat([...have, ...Array(missing).fill(x)]));
  const [low, high] = [fill(0), fill(Infinity)];
  return low && high ? 'pass' : !low && !high ? 'fail' : 'open';
}

export const GROUPS = { 'non-networker': 5, technician: 5 };

/** players: [{ id, group, transfer: true|false|null, campaign: campaignReport() }] → gates and the decision. */
export function scoreCampaign(players) {
  const all = Object.values(GROUPS).reduce((a, b) => a + b, 0);
  const of = g => players.filter(p => p.group === g);
  const c = f => p => (p.campaign ? f(p.campaign) : null);
  const settled = (r, v) => (v !== null ? v : r.complete ? Infinity : null); // never did it in 45 min: worse than any time
  const show = (v, digits = 0) => (known(v).length ? `${Number.isFinite(median(known(v))) ? median(known(v)).toFixed(digits) : 'never'} (n ${known(v).length})` : 'no data');
  const gate = (id, label, need, values, n, stat, ok, value = show(values)) => ({ id, label, need, n: known(values).length, of: n, value, verdict: verdict(values, n, stat, ok) });
  const med = (id, label, need, ps, n, f, ok, digits) => { const v = ps.map(c(f)); return gate(id, label, need, v, n, median, ok, show(v, digits)); };
  const num = (id, label, need, values, n, ok) => gate(id, label, need, values.map(v => (v === null || v === undefined ? null : +v)), n, count, ok, `${count(known(values).map(Number))} of ${known(values).length}`);
  const done = r => r.complete || null;
  const gates = [
    med('first-action', 'First useful action, median', '≤ 180 s', players, all, r => settled(r, r.firstUsefulActionSec), v => v <= 180),
    med('evidence', 'Diagnostic commands per change, median player', '≥ 2', players, all, r => done(r) && (r.changes ? r.diagnostic / r.changes : r.diagnostic ? Infinity : 0), v => v >= 2, 1),
    med('unknown', 'Commands the shell refused, median player', '≤ 25%', players, all, r => done(r) && (r.commands ? (100 * r.unknownCommands) / r.commands : null), v => v <= 25),
    med('progress-non', 'Incidents won in 45 min, median non-networker', '≥ 3', of('non-networker'), GROUPS['non-networker'], r => done(r) && r.missionsWon.length, v => v >= 3),
    med('progress-tech', 'Incidents won in 45 min, median technician', '≥ 5', of('technician'), GROUPS.technician, r => done(r) && r.missionsWon.length, v => v >= 5),
    med('stuck', 'Stuck periods, median player', '≤ 2', players, all, r => done(r) && r.stuckPeriods, v => v <= 2, 1),
    { ...num('repeat', 'VOLUNTARY REPEAT: continued unprompted', '≥ 6 of 10', players.map(c(r => r.continued)), all, v => v >= 6), decides: true },
    { ...num('transfer-non', 'TRANSFER at 48–72 h, non-networkers', '≥ 3 of 5', of('non-networker').map(p => p.transfer), GROUPS['non-networker'], v => v >= 3), decides: true },
    { ...num('transfer-tech', 'TRANSFER at 48–72 h, technicians', '≥ 4 of 5', of('technician').map(p => p.transfer), GROUPS.technician, v => v >= 4), decides: true },
  ];
  const key = gates.filter(g => g.decides).map(g => g.verdict);
  const decision = key.includes('fail') ? 'freeze' : key.every(v => v === 'pass') ? 'expand' : 'undecided';
  return { gates, decision };
}

/** One player's Lesson 1 against its thresholds. `explanation` (0-3) and `delayed` come from the facilitator. */
export function scoreLesson({ lesson, explanation = null, delayed = null }) {
  const say = v => (v === null || v === undefined ? 'open' : v ? 'pass' : 'fail');
  const late = lesson?.delayed?.fixedWithoutHelp ?? delayed;
  const gates = [
    { id: 'transfer', label: 'Transfer case fixed without "show me"', need: 'yes', verdict: say(lesson?.transfer?.fixedWithoutHelp) },
    { id: 'explanation', label: 'Explanation names cause and evidence', need: '≥ 2 of 3', verdict: say(explanation === null ? null : explanation >= 2) },
    { id: 'delayed', label: 'Other fault fixed without help 48–72 h later', need: 'yes', verdict: say(late) },
  ];
  const v = Object.fromEntries(gates.map(g => [g.id, g.verdict]));
  const decision = v.transfer === 'fail' || v.delayed === 'fail' ? 'change-lesson' : v.transfer === 'pass' && v.delayed === 'pass' && v.explanation !== 'open' ? (v.explanation === 'pass' ? 'build-next' : 'fix-explain') : 'undecided';
  return { gates, decision };
}
