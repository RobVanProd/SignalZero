// Runtime for an apprenticeship lesson (content in src/content/lessons.js). No DOM: the bench UI and the unit tests
// drive it the same way. It owns the bench network, runs commands through the real CLI, derives the frame view
// from what the engine recorded, judges steps by live network state, and records predictions, answers, hints and
// remediation for the playtest.
import { packNetwork, unpackNetwork } from './lesson-save.js';
import { Engine } from '../engine/engine.js';
import { parseIp, fmtIp, networkOf, broadcastOf } from '../engine/ipv4.js';
import { parseIp6 } from '../engine/ipv6.js';
import { hostAddr } from '../engine/routing.js';
import { framesFor } from '../engine/frames.js';
import { createSession, activeSession, execute, saveFile, complete as completeCmd } from '../cli/index.js';
import { sameIosLine } from '../cli/ios.js';
import { buildBench, BENCH, BENCH_FAULTS, benchReaches } from '../content/bench.js';
import { serviceBench } from '../content/service-bench.js';
import { connectCord, removeCord } from '../content/copper-bench.js';
import { assessAllocation } from '../content/subnet-plans.js';
import { serviceFrames } from './service-frames.js';
import { MISCONCEPTIONS } from '../content/lessons.js';

export const TRANSFER_FAULTS = ['gateway-is-host', 'no-return'];
const STRUGGLE_COMMANDS = 6;

// A new case normally avoids the last site and fault. A delayed recheck
// must differ from the first independent result, even if the learner
// attempted several more cases in between.
export function lessonDue(record,now=Date.now()) {
  return !!(record?.firstSolo && !record.recheck && now>=record.firstSolo.at+86400000);
}
export function priorCase(saved,record,now=Date.now()) {
  const recent=saved?.transferSite?saved:record || saved;
  if (!lessonDue(record,now)) return recent;
  return {transferSite:record.firstSolo.site,transferFault:record.firstSolo.fault,
    recentSite:recent?.transferSite,recentFault:recent?.transferFault};
}

const clone = o => JSON.parse(JSON.stringify(o));
const textOf = r => (r.lines || []).map(l => (typeof l === 'string' ? l : l.text || '')).join('\n');

// The closed clinic, choice of causes and use of help are separate pieces
// of evidence. Drawing the same result screen again never creates a trial.
export function lessonRecord(old, summary, now = Date.now()) {
  const record = { completedAt: now, ...summary };
  if (!summary.transferSite) return record;
  const { transferSite: site, transferFault: fault, transferStartedAt: start, diagnosisRight: matched } = summary;
  if (old?.transferStartedAt === start && old.transferSite === site && old.transferFault === fault) return old;
  const helped = summary.gaveUp.includes('transfer');
  const row = { start, site, fault, matched, helped, at: now, wrote: !!summary.transferExplained?.trim() };
  record.rounds = [...(old?.rounds || []), row].slice(-12);
  record.firstSolo = old?.firstSolo || (!helped && matched ? row : null);
  const first = record.firstSolo;
  record.recheck = old?.recheck || (first && !helped && matched && first.site !== site && first.fault !== fault &&
    start >= first.at + 86400000 ? row : null);
  return record;
}

export class LessonRun {
  /** opts: { log(type, data), seed, resume: saved state } */
  constructor(lesson, opts = {}) {
    this.lesson = lesson;
    this.working = opts.working !== false;
    this.log = opts.log || (() => {});
    const seed = opts.seed ?? 1;
    const faults = lesson.faults || TRANSFER_FAULTS;
    const study = lesson.rechecks && opts.working === false;
    this.st = opts.resume ? clone(opts.resume) : {
      i: 0, transferFault: faults[Math.abs(seed) % faults.length], predictions: {}, checks: {}, explains: {},
      ...lesson.draw?.(Math.abs(seed), study ? null : opts.previous),
      hints: {}, misconceptions: {}, taught: [], completed: [], skipped: [], gaveUp: {}, placement: null, startedAt: Date.now(),
      stepTimes: {}, spent: {}, commands: 0,
    };
    this.st.spent ||= {}; // saved by an earlier version
    if (lesson.rechecks) this.st.transferSite ??= 'P';
    const pool = !study && this.st.transferSite !== 'P' && lesson.rechecks || faults;
    if (!opts.resume && opts.transferFault && pool.includes(opts.transferFault)) this.st.transferFault = opts.transferFault;
    // The original facilitator links keep their first-case UI and record.
    this.transfer = study && this.st.transferSite === 'P' ? null : lesson.makeTransfer?.(this.st.transferSite, this.st.transferFault);
    if (!opts.resume && opts.startAt) { const k = lesson.steps.findIndex(s => s.id === opts.startAt); if (k > 0) { this.st.i = k; this.st.skipped.push(...lesson.steps.slice(0, k).map(s => s.id)); this.st.facilitated = opts.startAt; } }
    this.consoles = {};
    const live = this.st.live;
    delete this.st.live;
    this.enter(this.st.i, { restore: true });
    if (live && opts.working !== false) this.restoreWork(live);
  }

  get step() {
    const step = this.lesson.steps[this.st.i];
    return this.transfer && step?.id === 'transfer' ? this.transfer : step;
  }
  get variant() { return this.eng.s.bench; }
  get v() { return this.eng.s.benchPlan || BENCH[this.variant]; }
  get finished() { return this.st.i >= this.lesson.steps.length; }

  // ------------------------------------------------------------------ bench
  build(step) {
    if (this.lesson.service) return serviceBench(this.lesson.service, step, this.st.transferFault, this.lesson.kit);
    const variant = step.fresh?.variant ?? step.bench ?? 'A';
    const eng = buildBench(variant, { gw: step.fresh?.gw });
    const f = step.fresh?.fault === 'transfer' ? this.st.transferFault : step.fresh?.fault;
    if (f) BENCH_FAULTS[f].apply(eng, variant);
    eng.s.changeLog = [];
    return eng;
  }

  /** Enter step i. A step with `fresh` (or a different bench) gets a newly built network; others continue. */
  enter(i, { restore = false } = {}) {
    this.restored = null;
    this.st.i = i;
    if (this.finished) { this.phase = 'finished'; return; }
    const step = this.step;
    if (step.id === 'transfer') this.st.transferStartedAt ??= Date.now();
    const needNew = !this.eng || step.fresh || (step.bench && this.eng.s.bench !== step.bench);
    if (restore && this.st.snapshot && this.st.snapshotStep === i) this.eng = new Engine(clone(this.st.snapshot));
    else if (needNew) this.eng = this.build(step);
    if (needNew || restore) this.consoles = {};
    this.st.snapshot = clone(this.eng.s);
    this.st.snapshotStep = i;
    this.mark();
    this.phase = step.kind === 'explain' ? 'read' : step.predict && this.st.predictions[step.id] === undefined ? 'predict' : 'task';
    this.hintIdx = this.st.hints[step.id] || 0;
    this.flags = {};
    this.cmdsInStep = 0;
    this.errorsInStep = 0;
    this.lastFrames = null;
    this.t0 = Date.now();
    this.log('lesson-step', { lesson: this.lesson.id, step: step.id, variant: this.eng.s.bench });
  }

  mark() {
    this.start = { event: this.eng.s.eventSeq, traffic: this.eng.trafficSeq };
    this.history = [];
    this.lesson.clock?.record(this.history,this.eng);
  }

  /** Put the bench back the way this step started (the learner's own changes are undone). */
  reset() {
    this.restored = null;
    this.eng = new Engine(clone(this.st.snapshot));
    this.consoles = {};
    this.mark();
    this.flags = {};
    this.lastFrames = null;
    this.log('lesson-reset', { lesson: this.lesson.id, step: this.step.id });
  }

  console(dev) {
    return (this.consoles[dev] ||= { sess: createSession(this.eng, dev), lines: [], hist: [] });
  }

  // ------------------------------------------------------------------ commands
  run(dev, line) {
    const c = this.console(dev);
    const before = this.eng.trafficSeq;
    const seq = this.eng.s.eventSeq;
    const mode = c.sess.mode;
    const r = execute(this.eng, c.sess, line);
    // "copy running-config startup-config" is done when the question after it is answered and the file is written.
    const asked = this.flags.asked?.[dev], asking = activeSession(c.sess).confirm?.kind === 'copy-start';
    if (asking) (this.flags.asked ||= {})[dev] = { line, mode };
    else if (asked) delete this.flags.asked[dev];
    if (this.working && this.phase === 'task' && this.step?.commands && !asking) {
      const typed = asked && this.eng.s.events.some(e => e.seq > seq && e.type === 'save') ? asked : { line, mode };
      const event = this.eng.s.events.at(-1);
      if (event?.type === 'command' && event.seq > seq && event.host === dev && !event.secret &&
          !event.unknown && !event.unsimulated) {
        const tried = this.flags.tried ||= [];
        const device = this.eng.s.devices[dev];
        const matches = cmd => cmd.dev === dev && (cmd.text === typed.line.trim() ||
          device.os === 'ios' && sameIosLine(device,typed.mode,typed.line,cmd.text) ||
          device.os === 'windows' && !cmd.text.includes('://') && cmd.text.toLowerCase() === typed.line.trim().toLowerCase());
        const i = this.step.commands.findIndex((cmd,k) => !tried.includes(k) && matches(cmd));
        if (i >= 0) tried.push(i);
      }
    }
    const probes = this.eng.traffic.filter(x => x.seq > before);
    const frames = this.lesson.service ? serviceFrames(this.eng, probes, this.eng.s.events.filter(e => e.seq > seq)) :
      probes.length ? framesFor(this.eng, probes) : null;
    if (frames || /^\s*ping\b/.test(line)) this.lastFrames = { dev, line, frames: frames || [], at: Date.now() };
    this.st.commands++;
    this.cmdsInStep++;
    const out = textOf(r);
    this.lesson.read?.(this.eng,dev,line,out,seq);
    if (this.lesson.clock) {
      this.lesson.clock.record(this.history,this.eng);
      this.lesson.clock.read(this.eng,dev,line,out);
    }
    if (/Error:|RTNETLINK answers|Unreachable|not found|unknown, try/.test(out)) this.errorsInStep++;
    this.observe(dev, line, out);
    const tips = !this.step || this.step.support === 'independent' ? [] : this.remediation(dev, line, out); // the bench stays usable after the last step
    this.log('lesson-cmd', { lesson: this.lesson.id, step: this.step?.id, dev, line: line.slice(0, 80), err: /Error:|RTNETLINK|Unreachable/.test(out) });
    return { ...r, frames, tips };
  }

  complete(dev, line) { return completeCmd(this.eng, this.console(dev).sess, line); }

  // Labs with a clock pause between actions. Step through the engine rather
  // than assigning a destination time so intermediate protocol states appear.
  elapse(seconds) {
    if (this.phase !== 'task' || !this.lesson.clock || ![1,10,60].includes(seconds)) return 0;
    let ticks = 0;
    while (ticks < seconds && !this.step.hold?.(this.eng)) {
      this.eng.advance(1);
      this.lesson.clock.record(this.history,this.eng);
      ticks++;
    }
    if (ticks) {
      this.eng.event({ type:'lab-clock',seconds:ticks });
      this.log('lesson-clock',{lesson:this.lesson.id,step:this.step.id,seconds:ticks});
    }
    return ticks;
  }

  submitAllocation(draft) {
    const count = this.step?.allocation;
    if (!count || this.phase !== 'task') return { ok: false, reason: 'This step has no open allocation.' };
    const result = assessAllocation(this.v, draft, count);
    this.log('lesson-subnet', { step: this.step.id, ok: result.ok, segment: result.key, field: result.field });
    if (result.ok) this.eng.s.approvedBlocks = count;
    return result;
  }

  cord(a, b) {
    if (this.eng.s.patch?.rack !== 'PRACTICE') return { ok: false, msg: 'No practice panel on this bench.' };
    const r = b ? connectCord(this.eng, a, b) : removeCord(this.eng, a);
    if (r.ok) this.lastFrames = null;
    this.log('lesson-patch', { lesson: this.lesson.id, step: this.step?.id, a, b, ok: r.ok });
    return r;
  }

  saveFile(dev, path, text) {
    saveFile(this.eng, dev, path, text);
    this.log('lesson-edit', { lesson: this.lesson.id, step: this.step?.id, dev, path });
  }

  /** State the step needs to remember between commands. */
  observe(dev, line, out) {
    if (this.step?.id === 'return' && dev === 'PC-A' && /ping/.test(line) && /100% packet loss/.test(out) && !/Unreachable/.test(out)) {
      const srv = this.eng.s.devices.SRV.ipcfg.static;
      if (srv.gw === null && !(srv.routes || []).length) this.flags.sawNoReturn = true;
    }
  }

  /** Short notes that teach the idea behind a rejected or failed command (guided and supported steps only). */
  remediation(dev, line, out) {
    const tips = [];
    const d = this.eng.s.devices[dev];
    const a = d?.kind === 'host' ? hostAddr(this.eng, d) : null;
    const range = a && a.addr !== null ? `${fmtIp(networkOf(a.addr, a.len))} to ${fmtIp(broadcastOf(a.addr, a.len))}` : '';
    const r1 = this.eng.s.devices.R1;
    const local = a && a.addr !== null ? Object.values(r1.ports).find(p => p.ip && networkOf(p.ip.addr, p.ip.len) === networkOf(a.addr, a.len)) : null;
    if (/Nexthop has invalid gateway/.test(out)) {
      tips.push({ concept: 'mask', text: `A gateway must be on ${dev}'s own network, ${fmtIp(networkOf(a.addr, a.len))}/${a.len} (${range}), because ${dev} reaches it with one ARP and one frame. ${local && this.step.support === 'guided' ? `R1's address on that network is ${fmtIp(local.ip.addr)}.` : 'Which of R1\'s two addresses (on the diagram) is inside that range?'}` });
      this.bump('mask');
    }
    if (/RTNETLINK answers: File exists/.test(out) && /\badd\s+default\b/.test(line)) tips.push({ text: `${dev} already has a default route, and a host uses one. "ip route" shows it. Change it with "ip route replace default via …", or delete it first with "ip route del default".` });
    if (/RTNETLINK answers: No such process/.test(out)) tips.push({ text: 'There is no such route to delete. "ip route" lists the routes that exist.' });
    if (/ping: connect: Network is unreachable/.test(out) && this.st.i > this.indexOf('offnet')) tips.push({ text: `"Network is unreachable": no route on ${dev} matched the destination, so nothing was sent. Which route would cover it? (ip route)` });
    if (a && a.addr !== null && new RegExp(`From ${fmtIp(a.addr).replace(/\./g, '\\.')} icmp_seq=\\d+ Destination Host Unreachable`).test(out) && this.step.support === 'supported' && this.step.id !== 'fault') {
      tips.push({ concept: 'error-means-remote', text: `That message comes from ${dev}'s own address: ${dev} got no ARP answer from its next hop. "ip route get <destination>" shows which next hop it chose.` });
    }
    if (this.step.id === 'practice' && dev !== 'PC-B' && /^\s*ip\s+r\w*\s+(add|replace|del)/.test(line)) tips.push({ text: 'This ticket is about PC-B. Open PC-B\'s console tab to change PC-B.' });
    // struggling: offer the idea this step depends on, once
    const m = this.step.struggle || (this.step.id === 'practice' ? 'mask' : this.step.id === 'fault' ? 'error-means-remote' : null);
    if (m && !this.flags.offered && this.cmdsInStep >= STRUGGLE_COMMANDS && !this.isDone()) {
      this.flags.offered = true;
      tips.push({ concept: m, offer: true, text: `Stuck? A one-minute refresher: "${MISCONCEPTIONS[m].title}".` });
    }
    return tips;
  }

  indexOf(id) { return this.lesson.steps.findIndex(s => s.id === id); }

  // ------------------------------------------------------------------ judging
  ctx() {
    const eng = this.eng;
    const evs = eng.s.events.filter(e => e.seq > this.start.event);
    const ipOf = x => typeof x === 'number' ? x : x?.includes(':') ? parseIp6(x) : parseIp(x);
    const lastCmd = (dev, re) => [...evs].reverse().find(e => e.type === 'command' && e.host === dev && !e.unknown && re.test(e.line || ''));
    return {
      eng,
      events: evs,
      fault: this.st.transferFault,
      v: this.v,
      ran: (dev, re) => evs.some(e => e.type === 'command' && e.host === dev && !e.unknown && re.test((e.line || '').trim())),
      pinged: (dev, dst, ok, opt = {}) => {
        const after = opt.after === 'neigh' ? lastCmd(dev, /^ip\s+(-4\s+)?n/)?.seq ?? Infinity : 0;
        return evs.some(e => e.type === 'ping' && e.host === dev && e.ip === ipOf(dst) && (ok === undefined || e.ok === ok) && e.seq > after);
      },
      pingFailed: (dev, dst, error) => evs.some(e => e.type === 'ping' && e.host === dev && e.ip === ipOf(dst) && !e.ok && (!error || e.error === error)),
      // a successful ping after the last configuration change: the learner checked the network as it is now
      verified: (dev, dst) => evs.some(e => e.type === 'ping' && e.host === dev && e.ip === ipOf(dst) && e.ok && e.changeSeq === eng.s.changeSeq),
      reaches: (from, to) => benchReaches(eng, from, to),
      flag: name => !!this.flags[name],
    };
  }

  /** Does the network, right now, satisfy this step? */
  isDone() {
    const s = this.step;
    if (!s || s.kind === 'explain') return true;
    try { return !!s.done(this.ctx()); } catch { return false; }
  }

  // ------------------------------------------------------------------ the learner's answers
  predict(k) {
    const s = this.step;
    const o = s.predict.options[k];
    this.st.predictions[s.id] = k;
    if (!o.correct && o.misconception) this.bump(o.misconception);
    this.phase = 'task';
    this.log('lesson-predict', { lesson: this.lesson.id, step: s.id, choice: k, correct: !!o.correct });
    return o;
  }

  /** The task is complete only if the network really is in the required state now. */
  finishTask() {
    if (!this.isDone()) return false;
    const s = this.step;
    this.keepTime();
    this.st.stepTimes[s.id] = Math.round(this.st.spent[s.id]);
    this.phase = 'result';
    this.log('lesson-task-done', { lesson: this.lesson.id, step: s.id, sec: this.st.stepTimes[s.id], cmds: this.cmdsInStep, hints: this.hintIdx });
    return true;
  }

  /**
   * After the result: first in their own words, then the multiple-choice question, then the next step. The other way
   * round the options would dictate the explanation, and the playtest scores the explanation.
   */
  afterResult() {
    const s = this.step;
    if (s.explain && this.st.explains[s.id] === undefined) this.phase = 'explain';
    else if (s.check && this.st.checks[s.id] === undefined) this.phase = 'check';
    else this.phase = 'next';
    return this.phase;
  }

  answerCheck(k) {
    const s = this.step;
    const o = s.check.options[k];
    this.st.checks[s.id] = k;
    const correct = s.id === 'transfer' ? o.fault === this.st.transferFault : !!o.correct;
    if (!correct && o.misconception) this.bump(o.misconception);
    this.log('lesson-check', { lesson: this.lesson.id, step: s.id, choice: k, correct });
    this.afterResult();
    return { option: o, correct };
  }

  answerExplain(text) {
    const s = this.step;
    this.st.explains[s.id] = String(text).slice(0, 600);
    this.log('lesson-explain', { lesson: this.lesson.id, step: s.id, text: this.st.explains[s.id] });
    this.afterResult();
  }

  bump(m) { this.st.misconceptions[m] = (this.st.misconceptions[m] || 0) + 1; }

  /** A misconception seen twice and not yet addressed: teach it before moving on. */
  pendingRemedy() {
    for (const [m, n] of Object.entries(this.st.misconceptions)) if (n >= 2 && !this.st.taught.includes(m) && MISCONCEPTIONS[m]) return m;
    return null;
  }

  taught(m) { if (!this.st.taught.includes(m)) this.st.taught.push(m); this.log('lesson-remedy', { lesson: this.lesson.id, concept: m }); }

  hint() {
    const s = this.step;
    const h = s?.support === 'supported' ? s.hints?.[this.hintIdx] : null;
    if (!h) return null; // nothing to give, or all given
    this.hintIdx++;
    this.st.hints[s.id] = this.hintIdx;
    this.log('lesson-hint', { lesson: this.lesson.id, step: s.id, n: this.hintIdx, kind: h.kind });
    return h;
  }

  /** Transfer only: explain the case (recorded as a give-up). */
  showMe() {
    const s = this.step;
    if (!this.st.gaveUp[s.id]) this.log('lesson-giveup', { lesson: this.lesson.id, step: s.id, fault: this.st.transferFault });
    this.st.gaveUp[s.id] = true;
    return this.revealed;
  }

  next() {
    const s = this.step;
    if (s && !this.st.completed.includes(s.id)) this.st.completed.push(s.id);
    this.enter(this.st.i + 1);
    if (this.finished) this.log('lesson-finished', { lesson: this.lesson.id, ...this.summary() });
  }

  /** Placement check: all correct -> skip to the troubleshooting steps (the learner still has to demonstrate). */
  placement(answers) {
    const qs = this.lesson.placement;
    const right = qs.map((q, i) => !!q.options[answers[i]]?.correct);
    const passed = right.every(Boolean);
    this.st.placement = { answers, right, passed };
    this.log('lesson-placement', { lesson: this.lesson.id, right, passed });
    if (passed) {
      const to = this.indexOf('fault');
      for (let k = this.st.i; k < to; k++) this.st.skipped.push(this.lesson.steps[k].id);
      this.enter(to);
    }
    return { passed, right };
  }

  summary() {
    const st = this.st;
    const preds = Object.entries(st.predictions).map(([id, k]) => !!this.lesson.steps.find(s => s.id === id)?.predict.options[k]?.correct);
    return {
      completed: st.completed.length, skipped: st.skipped.length, commands: st.commands,
      predictionsRight: preds.filter(Boolean).length, predictions: preds.length,
      hints: Object.values(st.hints).reduce((a, b) => a + b, 0), gaveUp: Object.keys(st.gaveUp),
      transferFault: st.transferFault, transferExplained: st.explains.transfer ?? null,
      ...(this.transfer ? { transferSite: st.transferSite, transferStartedAt: st.transferStartedAt,
        diagnosisRight: this.transfer.check.options[st.checks.transfer]?.fault === st.transferFault } : {}),
      misconceptions: st.misconceptions, stepTimes: st.stepTimes, placement: st.placement,
    };
  }

  /** Seconds spent on this step so far, across page loads. */
  keepTime() {
    const now = Date.now();
    if (this.step) this.st.spent[this.step.id] = (this.st.spent[this.step.id] || 0) + (now - this.t0) / 1000;
    this.t0 = now;
  }

  /** The explanation of the last case, if the learner has asked for it. */
  get revealed() { return this.step && this.st.gaveUp[this.step.id] ? this.step.reveal?.[this.st.transferFault] || null : null; }

  /**
   * The rollback point stays frozen. The regular course can also save work
   * in progress. Keep the event boundary from the beginning of this step so
   * that an earlier exercise can never supply evidence on the new ticket.
   */
  save(view) {
    this.keepTime();
    const state = clone(this.st);
    // Fresh steps have a deterministic starting point (including the
    // saved site and fault). Recreate it on entry instead of storing a
    // second network. Continuing steps need the player's own checkpoint.
    if (this.finished || (view && this.step.fresh)) {
      delete state.snapshot;
      delete state.snapshotStep;
    }
    if (!this.finished && view && this.step.kind === 'task' && this.phase !== 'predict') {
      const consoles = {};
      for (const [dev,c] of Object.entries(this.consoles)) {
        consoles[dev] = { sess:c.sess, lines:c.lines.slice(-75), hist:c.hist.slice(-24) };
      }
      const capture = JSON.stringify(this.lastFrames);
      state.live = clone({
        ...packNetwork(this.st.snapshot,this.eng.s), lesson: this.lesson.id, step: this.step.id, phase:this.phase,
        consoles, view, flags:this.flags, history:this.history,
        commands:this.cmdsInStep, errors:this.errorsInStep,
        lastFrames: capture.length <= 32000 ? this.lastFrames : null,
      });
    }
    return state;
  }

  restoreWork(work) {
    const s = this.step;
    if (!s || s.kind !== 'task' || work.lesson !== this.lesson.id || work.step !== s.id) return;
    const state = unpackNetwork(this.st.snapshot,work);
    if (state?.bench !== this.variant || !Array.isArray(state.events) ||
        !state.links || !Object.keys(this.eng.s.devices).every(id => state.devices?.[id]) ||
        state.eventSeq < this.start.event || state.changeSeq < this.eng.s.changeSeq) return;
    this.eng = new Engine(state);
    this.flags = work.flags || {};
    this.history = work.history || [];
    this.consoles = work.consoles || {};
    this.cmdsInStep = work.commands || 0;
    this.errorsInStep = work.errors || 0;
    this.lastFrames = work.lastFrames || null;
    this.restored = work.view || {};
    // A player can change settings while reading the explanation. Check the
    // network afresh before restoring a result or inviting a diagnosis.
    if (['result','explain','check','next'].includes(work.phase) && this.isDone()) {
      this.phase = work.phase === 'result' ? 'result' : this.afterResult();
      if (work.phase === 'check' && s.check) this.phase = 'check';
    }
  }
}
