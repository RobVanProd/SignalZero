// One saved file per field mission. No exam marks or Night Shift tickets live here.
// Only deployment changes the plant. A separate test on that revision supplies proof.
import { configure, healthy, settings } from './instruments.js';

export const FIELD_KEY = 'signalzero.field.v1.';
export const DAY = 86400000;
export const SITE_COUNT = 8; // site zero belongs to the teaching bench
export const newFile = () => ({ v: 1, active: null, history: [], completed: 0, firstSolo: null, retained: null });

export function openFile(raw) {
  if (raw?.v !== 1 || !Array.isArray(raw.history)) return newFile();
  const record = r => Number.isInteger(r?.n) && r.n > 0 && r.n < SITE_COUNT && Number.isFinite(r.at) &&
    typeof r.solo === 'boolean' && r.config && typeof r.config === 'object';
  const history = raw.history.filter(record).slice(-12);
  const firstSolo = record(raw.firstSolo) && raw.firstSolo.solo ? raw.firstSolo : history.find(h => h.solo) || null;
  const retained = firstSolo && record(raw.retained) && raw.retained.solo &&
    raw.retained.n !== firstSolo.n && raw.retained.at >= firstSolo.at + DAY ? raw.retained : null;
  const completed = Number.isSafeInteger(raw.completed) && raw.completed >= history.length ? raw.completed : history.length;
  return { v: 1, active: raw.active && typeof raw.active === 'object' ? raw.active : null, history, completed, firstSolo, retained };
}

export function validPlan(job, config) {
  if (!config) return false;
  const v = configure(job, config);
  return !Object.keys(v.errors).length && healthy(job.read(v.config));
}

// Preserve the requirements of the current mode first. Within that pool,
// prefer sites outside open assignments and where the most recent working
// solution from another mode fails. Use the least recently seen sites.
export function sitePool(spec, candidates, history, other = []) {
  let pool = candidates;
  if (other.length) {
    const free = pool.filter(n => !other.some(t => t.active && t.n === n));
    if (free.length) pool = free;
    const last = other.filter(t => t.config).sort((a,b) => b.at - a.at)[0];
    if (last) {
      const different = pool.filter(n => n !== last.n);
      if (different.length) pool = different;
      const changed = pool.filter(n => !validPlan(spec.make(n),last.config));
      if (changed.length) pool = changed;
    }
  }
  const visited = [...history,...other].sort((a,b) => (a.at ?? Infinity) - (b.at ?? Infinity)).map(t => t.n);
  const age = n => visited.lastIndexOf(n);
  const oldest = Math.min(...pool.map(age));
  return pool.filter(n => age(n) === oldest);
}

// Avoid the copy-last-ticket shortcut. A changed address printed on the form is
// insufficient if deploying the previous solution still makes every service work.
export function nextSite(spec, file, salt, now = Date.now(), other = []) {
  const last = file.history.at(-1);
  const prior = last?.config || settings(spec.make(0), 'ref');
  const viable = [];
  for (let n = 1; n < SITE_COUNT; n++) {
    if (last?.n === n || validPlan(spec.make(n), prior)) continue;
    viable.push(n);
  }
  if (!viable.length) throw new Error('No different site for ' + spec.id);
  if (statusOf(file, now).due) {
    const fresh = viable.filter(n => n !== file.firstSolo.n && !validPlan(spec.make(n), file.firstSolo.config));
    if (fresh.length) viable.splice(0, viable.length, ...fresh);
  }
  const pool = sitePool(spec, viable, file.history, other);
  return pool[(salt >>> 0) % pool.length];
}

export function statusOf(file, now = Date.now()) {
  const last = file.history.at(-1);
  const solo = file.firstSolo;
  return {
    active: !!file.active, done: !!last, solo: !!solo, retained: !!file.retained,
    lastSolo: file.history.findLast(h=>h.solo) || solo,
    due: !!solo && !file.retained && now >= solo.at + DAY,
    label: file.retained ? 'Rechecked' : solo ? 'Solo' : last ? 'Guided' : 'Open',
    time: Math.max(last?.at || 0, file.active?.at || 0),
  };
}

export function workOrder(spec, n, started, assisted) {
  const start = settings(spec.make(n));
  return {
    n, config: start, draft: { ...start }, previous: null, started, at: started, assisted,
    changes: 0, attempts: 0, checked: 0, hint: 0,
  };
}

export class FieldRun {
  constructor(spec, file, { solo = false, salt = 0, clock = Date.now, site = null, other = [] } = {}) {
    this.spec = spec;
    this.file = file;
    this.clock = clock;
    // The service wall is wired to a single site. A damaged shift save
    // reopens that installation, never a random field assignment.
    let active = site == null || file.active?.n === site ? file.active : null;
    if (active) {
      const n = active.n;
      const job = Number.isInteger(n) && n > 0 && n < SITE_COUNT && spec.make(n);
      const state = job && active.config && configure(job, active.config);
      if (!state || Object.keys(state.errors).length || !active.draft || typeof active.draft !== 'object' ||
          typeof active.assisted !== 'boolean' || ![active.changes, active.attempts, active.checked, active.hint, active.started, active.at]
            .every(v => Number.isSafeInteger(v) && v >= 0)) active = null;
      else {
        active.config = state.config;
        const prior = active.previous && configure(job, active.previous);
        active.previous = prior && !Object.keys(prior.errors).length ? prior.config : null;
        active.draft = Object.fromEntries(job.fields.map(f => {
          const v = active.draft[f.id];
          return [f.id, (f.options ? f.options.some(o => o[0] === v) : typeof v === 'string' || Number.isFinite(v)) ? v : state.config[f.id]];
        }));
        if (active.hint) active.assisted = true;
      }
    }
    if (!active) {
      const started = clock();
      const n = site ?? nextSite(spec, file, salt, started, other);
      active = workOrder(spec, n, started, !solo);
    }
    this.state = file.active = active;
    this.job = spec.make(active.n);
  }

  get live() { return this.job.read(this.state.config); }
  get dirty() {
    const s = this.state;
    return this.job.fields.some(f => String(s.config[f.id]) !== String(s.draft[f.id]));
  }

  assist() { if (this.closed) return; this.state.assisted = true; this.state.at = this.clock(); }
  edit(id, v) {
    if (this.closed || !this.job.fields.some(f => f.id === id)) return;
    this.state.draft[id] = v;
    this.state.at = this.clock();
  }
  discard() { this.state.draft = { ...this.state.config }; }
  deploy() {
    const s = this.state;
    if (this.closed || !this.dirty) return { changed: false, errors: {} };
    const { config, errors } = configure(this.job, s.draft);
    if (Object.keys(errors).length) return { changed: false, errors };
    s.draft = { ...config };
    if (!this.dirty) return { changed: false, errors };
    s.previous = s.config;
    s.config = config;
    s.changes++;
    s.at = this.clock();
    return { changed: true, errors };
  }
  undo() {
    if (!this.state.previous || this.closed) return;
    this.state.draft = { ...this.state.previous };
    return this.deploy();
  }
  test() {
    if (this.closed || this.dirty) return null;
    const s = this.state;
    s.attempts++;
    s.checked = s.changes;
    s.at = this.clock();
    const report = this.live;
    if (!s.changes || !healthy(report)) return report;
    const f = this.file;
    const result = { n: s.n, at: s.at, config: s.config, changes: s.changes, attempts: s.attempts, solo: !s.assisted };
    if (result.solo) {
      if (!f.firstSolo) f.firstSolo = result;
      else if (s.started >= f.firstSolo.at + DAY && s.at >= s.started && s.n !== f.firstSolo.n && !validPlan(this.job, f.firstSolo.config)) f.retained ||= result;
    }
    f.completed++;
    f.history = [...f.history.slice(-11), result];
    f.active = null;
    this.closed = result;
    return report;
  }
}
