// A dispatch call contains three separate local acceptance tests. The cause
// is selected at assignment, never in response to the player's first choice.
// Service is released only when a new callback can pass all three tests.
import { fieldMission } from './index.js';
import { FieldRun, SITE_COUNT, newFile, nextSite, validPlan } from './run.js';
import { healthy, settings } from './instruments.js';

export const DISPATCH_KEY = 'signalzero.dispatch.v1.';
const one = [1, 2, 4], two = [3, 5, 6];
const masks = [...one, ...two];
const validSite = n => Number.isInteger(n) && n > 0 && n < SITE_COUNT;
const index = i => Number.isInteger(i) && i >= 0 && i < 3;
const counter = n => Number.isSafeInteger(n) && n >= 0 ? n : 0;
const fault = (mask, i) => !!(mask & (1 << i));

function savedCase(s) {
  return masks.includes(s?.mask) && Number.isFinite(s.started) && Array.isArray(s.slots) &&
    s.slots.length === 3 && s.slots.every(slot => validSite(slot?.n)) && Array.isArray(s.leads);
}

export function openDispatch(raw) {
  if (raw?.v !== 1) raw = {};
  const last = savedCase(raw.last) && raw.last.slots.every(s => s.config && typeof s.config === 'object') ? raw.last : null;
  const completed = last ? Math.max(1, counter(raw.completed)) : 0;
  return { v: 1, active: savedCase(raw.active) ? raw.active : null, last, completed,
    supported: Math.min(counter(raw.supported), completed) };
}

// Keep each attempt's work out of the normal field ledger. The underlying
// instrument still handles validation, undo, the live tests and verification.
class Station {
  constructor(probe, slot, affected, clock) {
    this.probe = probe;
    this.spec = fieldMission(probe.field);
    this.job = this.spec.make(slot.n);
    this.slot = slot;
    this.before = this.job.read(settings(this.job, affected ? 'start' : 'ref'));
    this.baseline = this.job.read(settings(this.job, 'ref'));
    if (!affected) return;
    const file = newFile();
    file.active = slot.work;
    this.run = new FieldRun(this.spec, file, { site: slot.n, solo: true, clock });
    slot.work = this.run.state;
  }

  get seen() { return !!this.slot.seen; }
  get cited() { return Number.isInteger(this.slot.cite) ? this.before.tests[this.slot.cite] : undefined; }
  get live() { return this.run?.live || this.before; }
  get proved() {
    if (!this.run) return healthy(this.live);
    const s = this.run.state;
    return !!this.cited && s.changes > 0 && s.attempts > 0 && s.checked === s.changes && !this.run.dirty && healthy(this.live);
  }
  get editable() { return this.cited && this.run && !this.proved ? this.run : null; }
  get verdict() {
    if (!this.seen) return 'Not tested';
    if (!this.cited) return 'Readings ready';
    if (!this.run) return 'Within limits';
    if (this.proved) return 'Verified';
    return this.run.dirty ? 'Draft saved' : 'Repair open';
  }
}

export class Dispatch {
  constructor(call, raw, clock = Date.now) {
    this.call = call;
    this.clock = clock;
    this.file = openDispatch(raw);
    const last = this.file.last;
    if (last && !last.slots.every((s,i) => validPlan(fieldMission(call.stations[i].field).make(s.n), s.config))) {
      this.file = openDispatch({ v: 1, active: this.file.active });
    }
    if (this.file.active) this.mount();
  }

  start(mode = 'mixed', random = Math.random, history = () => [], other = () => []) {
    const f = this.file;
    if (f.active) return;
    const choices = (mode === 'one' ? one : mode === 'two' ? two : masks).filter(m => m !== f.last?.mask);
    const mask = choices[Math.floor(random() * choices.length)];
    const started = this.clock();
    const slots = this.call.stations.map((p, i) => {
      const spec = fieldMission(p.field);
      const recent = history(spec.id).slice(-7);
      const last = f.last?.slots[i];
      const seen = [...other(spec.id)];
      if (last) {
        if(recent.length) seen.push(recent.at(-1));
        recent.push({ n: last.n, config: last.config, at:f.last.at });
      }
      const n = nextSite(spec, { history: recent }, Math.floor(random() * 0x100000000), started, seen);
      return { n, seen: false, cite: null };
    });
    f.active = { mask, slots, started, selected: null, leads: [], checks: 0 };
    this.mount();
  }

  mount() {
    const s = this.state = this.file.active;
    s.checks = counter(s.checks);
    if (!index(s.selected)) s.selected = null;
    this.stations = this.call.stations.map((p, i) => new Station(p, s.slots[i], fault(s.mask, i), this.clock));
    s.leads = [...new Set(s.leads.filter(i => index(i) && this.stations[i].seen && this.stations[i].cited))];
    this.stations.forEach(({ slot }, i) => {
      if (!s.leads.includes(i)) slot.cite = null;
    });
  }

  inspect(i) {
    if (!this.file.active || !index(i)) return;
    this.state.selected = i;
    this.stations[i].slot.seen = true;
    return this.stations[i];
  }

  // The first lead is recorded once. A reading within limits never counts
  // as a finding, even if something else on that instrument did fail.
  cite(i, row) {
    const station = this.stations?.[i];
    if (!this.file.active || !station?.seen || station.cited || !Number.isInteger(row)) return;
    const t = station.before.tests[row];
    if (!t) return;
    station.slot.cite = row;
    this.state.leads.push(i);
    return !t.ok;
  }

  callback() {
    const f = this.file, s = f.active;
    if (!s || !s.leads.length) return;
    s.checks++;
    const ready = this.stations.map(st => healthy(st.live) && st.proved);
    if (!ready.every(Boolean)) return false;
    const slots = this.stations.map(st => ({
      n: st.slot.n, cite: st.slot.cite, seen: st.seen,
      config: st.run?.state.config || settings(st.job, 'ref'),
      changes: st.run?.state.changes || 0, attempts: st.run?.state.attempts || 0,
    }));
    const first = !this.stations[s.leads[0]].cited.ok;
    f.completed++;
    if (first) f.supported++;
    f.last = { ...s, slots, first, at: this.clock() };
    f.active = null;
    return true;
  }

  report() {
    const s = this.file.last;
    if (!s) return;
    return this.call.stations.map((p, i) => {
      const spec = fieldMission(p.field), slot = s.slots[i], job = spec.make(slot.n);
      const affected = fault(s.mask, i);
      const before = job.read(settings(job, affected ? 'start' : 'ref'));
      return { spec, slot, job, affected, before, after: job.read(slot.config), cited: before.tests[slot.cite] };
    });
  }
}
