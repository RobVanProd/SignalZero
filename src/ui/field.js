// Day shift. The bench is a working copy of the installation, on different
// equipment. In the field the forms are drafts until deployment.
import { h, clear, overlay, ask } from './dom.js';
import { lightMark, stamp, skyline } from './forms.js';
import { button, grid, controls, deploymentPanel, monitor, tag, buttons, facts, letterhead } from './field-instruments.js';
import { DISTRICTS, DISTRICT_IDS } from '../brand/halden.js';
import { objective } from '../exam/syllabus.js';
import { CHAPTERS, FIELD_MISSIONS, fieldMission } from '../field/index.js';
import { FieldRun, openFile, FIELD_KEY, statusOf, DAY, validPlan } from '../field/run.js';
import { otherSites } from '../field/site-history.js';
import { display, configure, settings } from '../field/instruments.js';
import { reverseExercise } from './reverse-change.js';
import { repairStep } from '../field/walkthrough.js';
import { experimentCard } from './bench-experiments.js';
import { fieldNotes } from './field-notes.js';
import { trainingPlan } from './field-plan.js';
import { DispatchScreen, dispatchLabel, callRecords } from './field-dispatch.js';
import { callFor, callUsing } from '../field/calls.js';
import { itinerary } from '../field/route.js';
import { trainingRoute, nextTask, labLink, workshopNote } from './field-route.js';
import { catalog } from './field-catalog.js';
import { ReviewScreen,reviewLink } from './field-review.js';

const load = (store, m) => openFile(store.load(FIELD_KEY + m.id));
const statuses = (store, now = Date.now()) => Object.fromEntries(FIELD_MISSIONS.map(m => [m.id, statusOf(load(store, m), now)]));
const count = (list, st, key) => list.filter(m => st[m.id][key]).length;

export function fieldRecord(store) {
  const st = statuses(store);
  return Object.fromEntries(['done', 'solo', 'retained', 'due', 'active'].map(key => [key, count(FIELD_MISSIONS, st, key)]));
}

export class FieldDesk {
  constructor(host, id) {
    this.host = host;
    this.store = host.store;
    this.volatile = new Map();
    this.root = h('div', { class: 'fd', 'aria-label': 'Day shift · Field missions' });
    this.ov = overlay(this.root, { cls: 'fd-ov', dismissable: false, onClose: () => this.back() });
    if (id?.origin) {
      this.fromRoute = id.stage;
      this.fromPlan = id.plan;
      this.open(fieldMission(id.origin),false,id.receipt);
    } else if (id === 'dispatch' || callFor(id)) this.calls(callFor(id));
    else if (id === 'review') this.review();
    else if (id === 'plan' || id?.startsWith('plan-')) this.plan(id.slice(5));
    else if (id === 'route' || id?.startsWith('route-')) this.route(id === 'route' ? null : +id.slice(6) - 1);
    else this.open(fieldMission(id));
  }

  back() {
    if (this.fromReview) return this.review(this.fromReview.id,this.fromReview.index);
    if (this.fromPlan) return this.plan(this.fromPlan);
    if (this.fromRoute != null) return this.route(this.fromRoute);
    if (this.search?.last && this.dispatch?.current) return this.board();
    if (this.dispatch?.current) return this.dispatch.roster();
    if (this.m || this.inPlan || this.dispatch || this.inRoute || this.inReview) return this.board();
    this.exit();
  }

  review(report,selected) {
    this.m=this.run=this.dispatch=this.fromRoute=this.fromPlan=this.fromReview=null;
    this.inPlan=this.inRoute=false;
    this.inReview=true;
    new ReviewScreen(this,report,selected);
  }

  calls(call) {
    this.m = this.run = null;
    this.inPlan = false;
    this.dispatch = new DispatchScreen(this);
    if (call) this.dispatch.open(call);
    else this.dispatch.roster();
  }

  exit(view, args) {
    this.ov.remove();
    this.host.exit(view, args);
  }

  // A different tab may have closed the work order while this one was away.
  // Compare against the saved snapshot before each write, including on resume.
  save() {
    const current = JSON.stringify(this.store.load(this.key));
    if (current !== this.snapshot || this.store.wiped) {
      this.volatile.delete(this.key);
      this.board();
      this.notice.textContent = 'This assignment changed in another tab. Reopen it to see the latest copy.';
      return false;
    }
    if (!this.store.save(this.key, this.file)) {
      this.volatile.set(this.key, this.file);
      this.warning = 'Storage unavailable. Field progress lasts until you leave this desk.';
      if (this.notice) this.notice.textContent = this.warning;
    } else {
      this.volatile.delete(this.key);
      this.snapshot = JSON.stringify(this.file);
    }
    return true;
  }

  page(body, keep = false) {
    const back = (this.m || this.inPlan || this.dispatch || this.inRoute || this.inReview) &&
      button(this.fromReview ? '← Review' : this.fromPlan ? '← Plan' : this.fromRoute != null ? '← Route' : this.search?.last ? '← Results' :
        this.dispatch?.current ? '← Calls' : '← Board', () => this.back(), 'small ghost');
    this.notice = h('div', { class: 'fd-notice', role: 'alert' }, this.warning || '');
    const top = h('header', { class: 'fd-head' },
      h('div', { class: 'fd-brand' }, lightMark(31), h('div', {}, h('b', {}, 'Day shift'), tag('Field missions'))),
      back, this.m && h('div', { class: 'fd-location' }, this.m.id, '  /  ', DISTRICTS[this.m.district].sign),
      h('div', { class: 'fd-spacer' }), button(this.host.exitText || 'Leave desk', () => this.exit(), 'small'));
    const old = this.scroll?.scrollTop;
    this.scroll = h('main', { class: 'fd-scroll scroll' }, h('div', { class: 'fd-inner' }, this.notice, body));
    clear(this.root).append(top, this.scroll);
    if (keep) this.scroll.scrollTop = old || 0;
    this.root.focus({ preventScroll: true });
  }

  statuses() {
    const st = statuses(this.store);
    for (const [k, file] of this.volatile) if (k.startsWith(FIELD_KEY)) st[k.slice(FIELD_KEY.length)] = statusOf(file);
    return st;
  }

  plan(id) {
    this.inReview=false;
    this.fromReview=null;
    this.m = this.run = this.dispatch = this.fromPlan = this.fromRoute = null;
    this.inPlan = true;
    this.inRoute = false;
    this.page(trainingPlan(this, this.statuses(), id, callRecords(this)));
    if (id) {
      const row = this.root.querySelector('.fp-row[open]');
      row?.scrollIntoView({ block: 'nearest' });
      row?.querySelector('summary').focus({ preventScroll: true });
    }
  }

  itinerary(st = this.statuses()) { return itinerary(st, callRecords(this)); }

  route(index) {
    this.m = this.run = this.dispatch = this.fromRoute = null;
    this.inPlan = false;
    this.inRoute = true;
    this.page(trainingRoute(this, this.itinerary(), index));
  }

  take(t) {
    this.inRoute = false;
    this.fromPlan = null;
    this.fromRoute = t.index;
    if (t.call) return this.calls(t.call);
    this.open(t.job, t.solo);
  }

  afterCall() {
    return this.fromRoute == null ? null : buttons(nextTask(this, this.itinerary().next));
  }

  board() {
    this.inReview=false;
    this.fromReview=null;
    this.m = this.run = this.dispatch = this.fromRoute = this.fromPlan = null;
    this.inPlan = this.inRoute = false;
    const st = this.statuses();
    const records = callRecords(this), { next } = itinerary(st, records);
    const district = id => FIELD_MISSIONS.filter(m => m.district === id);
    const states = Object.fromEntries(DISTRICT_IDS.map(id => {
      const jobs = district(id);
      return [id, jobs.length && jobs.every(m => st[m.id].solo) ? 'ok' : jobs.some(m => st[m.id].done) ? 'degraded' : 'unknown'];
    }));
    const calls = dispatchLabel(records);
    const intro = h('section', { class: 'slip canary holes fd-intro' }, letterhead('field'),
      h('div', { class: 'fd-introline' }, h('h2', {}, 'Field missions'), skyline(states)),
      h('p', {}, 'Start on a working network. Break one thing and watch what changes. Then take a work order at another site and prove the repair from the user’s end.'),
      buttons(nextTask(this, next), button('Training route', () => this.route()),
        button('Network+ practice plan', () => this.plan(), 'small'),
        reviewLink(this),
        button(calls, () => this.calls(), 'small dp-link')));
    const indicators = h('section', { class: 'glass fd-record', 'aria-label': 'Field progress' }, tag('Service record  /  This device'),
      h('div', { class: 'fd-numbers' }, [['done', 'Closed'], ['solo', 'Solo'], ['retained', 'Rechecked']].map(([k, label]) =>
        h('div', {}, h('b', {}, count(FIELD_MISSIONS, st, k)), h('span', {}, ' / ', FIELD_MISSIONS.length), h('div', {}, label)))),
      h('p', {}, 'A solo job uses no coaching. Recheck on a different site at least 24 hours later.'),
      button(calls, () => this.calls(), 'small dp-link'));
    const rail = h('nav', { class: 'fd-rail', 'aria-label': 'Field chapters' });
    const list = h('section', { class: 'fd-list glass', 'aria-label': 'Work orders', 'aria-live': 'polite' });
    const fill = (i, clicked = false) => {
      this.chapter = i;
      const chapter = CHAPTERS[i];
      [...rail.children].forEach((el, j) => el.setAttribute('aria-pressed', String(j === i)));
      clear(list).append(h('div', { class: 'fd-led' }, tag('Chapter  /  ' + chapter.no),
        h('h3', {}, chapter.title), h('p', {}, chapter.blurb)), ...chapter.jobs.map(m => {
        const s = st[m.id];
        const state = s.active ? 'Resume' : s.due ? 'Recheck due' : s.label;
        return h('button', { class: 'fd-entry' + (s.done ? ' done' : ''), type: 'button', onclick: () => this.open(m), 'data-field': m.id },
          h('b', { class: 'mono' }, m.id), h('span', {}, h('strong', {}, m.title), h('small', {}, m.tool, '  /  ', DISTRICTS[m.district].place)),
          h('em', { class: s.active || s.due ? 'due' : '' }, state), h('b', { 'aria-hidden': 'true' }, '→'));
      }));
      if (clicked && matchMedia('(max-width: 760px), (max-height: 669px)').matches) list.scrollIntoView({ block: 'nearest' });
    };
    CHAPTERS.forEach((ch, i) => rail.append(h('button', { type: 'button', onclick: () => fill(i, true) },
      h('span', {}, ch.no), ch.title, h('small', {}, count(ch.jobs, st, 'done'), '/', ch.jobs.length))));
    fill(this.chapter ?? next.job?.chapter ?? fieldMission(next.call.stations[0].field).chapter);
    const finder = catalog(this, st, records, rail, list);
    this.page(h('div', { class: 'fd-board' }, intro, indicators, finder, rail, list));
    if (this.search.last) {
      const row = this.root.querySelector('[data-result="' + this.search.last + '"]');
      (row || this.root.querySelector('#fd-find')).focus();
      this.search.last = null;
    }
  }

  open(m, solo = false, receipt = null) {
    if (!m) return this.board();
    this.inPlan = false;
    this.inReview=false;
    this.dispatch = null;
    this.m = m;
    this.chapter = m.chapter;
    this.key = FIELD_KEY + m.id;
    const raw = this.store.load(this.key);
    this.snapshot = JSON.stringify(raw);
    this.file = this.volatile.get(this.key) || openFile(raw);
    if (this.file.active || solo) return this.start(solo);
    // Returning from a course round can coincide with an edit in another
    // tab. Re-read storage, favor an open draft and never award the job again.
    if (receipt!=null) {
      const closed=this.file.history.find(r=>r.at===receipt);
      const job=closed && m.make(closed.n);
      if (job && validPlan(job,closed.config)) {
        this.run={job,closed};
        return this.closure(job.read(settings(job)),job.read(closed.config));
      }
    }
    this.bench();
  }

  otherSites(id,mode) {
    return otherSites(key => this.volatile.get(key) || this.store.load(key),id,mode);
  }

  start(solo) {
    this.run = new FieldRun(this.m, this.file, { solo, salt: Math.floor(Math.random() * 0x100000000),
      other:this.otherSites(this.m.id,'field') });
    if (!this.save()) return;
    this.site();
  }

  ticket(kind, heading, ...rest) {
    return h('article', { class: 'fd-ticket slip holes ' + (this.run ? 'canary' : '') }, letterhead('field'),
      tag(kind), h('h2', {}, this.m.title), h('p', {}, heading), ...rest,
      h('div', { class: 'fd-keys' }, 'Network+ N10-009  /  ', this.m.objectives.join(' · ')));
  }

  bench() {
    const m = this.m, job = m.make(0), active = this.file.active;
    this.run = null;
    const working = settings(job, 'ref'), original = job.read(working);
    const draft = { ...working };
    const trace = { open: true };
    const trials = experimentCard(m, job, (config, report) => reset(config || working, report));
    const ticket = this.ticket('01  /  Working example', h('b', {}, m.action),
      h('p', {}, m.lesson),
      fieldNotes(m),
      trials.el,
      h('details', {}, h('summary', {}, 'Example site plan'), h('p', {}, job.ticket), facts(job.facts)),
      h('p', { class: 'fd-sub' }, 'Step through the readings. Change a setting and look for the first stop. This example is unscored.'),
      buttons(button(active ? 'Resume work order →' : 'Take guided job →', () => this.start(false), 'primary'),
        !active && button('Go solo', () => this.start(true))),
      !active && labLink(this),
      !active && this.file.firstSolo && h('small', {}, this.whenDue()));
    const out = h('div', { class: 'fd-out' });
    const form = h('div', {});
    const update = report => {
      const { config, errors } = configure(job, draft);
      ctl.show(errors, working, 'Example');
      if (Object.keys(errors).length) {
        clear(out).append(h('p', { class: 'fd-error', role: 'status' }, 'Complete the highlighted settings to run the example.'));
        return;
      }
      clear(out).append(monitor(report || job.read(config), original, true, true, trace));
    };
    let ctl;
    const reset = (config, report) => {
      Object.assign(draft, config);
      ctl = controls(job, draft, (id, v) => { draft[id] = v; trials.manual(); update(); }, true);
      clear(form).append(ctl.el);
      update(report);
    };
    reset(working, original);
    const instrument = h('section', { class: 'glass fd-instrument' },
      this.meterHead('Example · Live'), form,
      buttons(button('Introduce fault', () => { trials.manual(); reset(settings(job)); }, 'small'),
        button('Restore example', () => { trials.restart(); reset(working, original); }, 'small')), out);
    this.page(h('div', { class: 'fd-desk' }, ticket, instrument));
  }

  meterHead(state) {
    return h('div', { class: 'fd-meterhead' }, h('h3', {}, this.m.tool), tag(state));
  }

  whenDue() {
    const s = statusOf(this.file);
    return s.retained ? 'A later solo repair is already on file.' : s.due ? 'A different site is ready for your solo recheck.' :
      'Recheck solo from ' + new Date(this.file.firstSolo.at + DAY).toLocaleString() + '.';
  }

  async coaching() {
    if (!await ask({ title: 'Bring the coach in?', text: 'You can keep working on this site. This attempt will count as guided. Take a different site later for solo credit.', ok: 'Use coaching', cancel: 'Stay solo' })) return;
    this.run.assist();
    if (this.save()) this.site(true);
  }

  // These links only point at controls. A deployment and a separate
  // measurement by the player are still required to close the order.
  nextRepair(move, s) {
    if (!move) return h('p', {}, h('b', {}, 'All checks pass. '), 'Verify the live service to sign off.');
    const { fields, before, after } = move;
    const find = id => {
      const input = this.root.querySelector('#fd-' + id);
      input.focus({ preventScroll: true });
      input.closest('.fd-setting').scrollIntoView({ block: 'center' });
    };
    return h('div', { class: 'fd-next' },
      tag('Next check  /  ' + before.label),
      h('samp', {}, 'In service · ' + before.reading),
      h('p', {}, before.tip),
      h('b', {}, fields.length > 1 ? 'Check these settings together' : 'Find the setting'),
      buttons(...fields.map(f => button(f.label + ' →', () => find(f.id), 'small ghost', { 'aria-controls': 'fd-' + f.id }))),
      move.separate && h('details', {}, h('summary', {}, 'Why change them together?'),
        h('p', {}, 'The coach tried each proposed change alone on a copy. These checks would fail.'),
        facts(move.separate.map(({ field, test }) => [field, test.label + ' · ' + test.reading]))),
      s.hint < 2 && h('details', { class: 'fd-step' }, h('summary', {}, 'Show this step'),
        h('p', {}, 'One way to restore this check while keeping the working services up.'),
        facts(fields.map(f => [f.label, display(f, s.config[f.id]) + ' → ' + display(f, f.ref)])),
        h('p', {}, h('b', {}, 'Expected reading · '), after.reading),
        h('p', {}, 'Edit the settings. Rehearse the draft, then deploy and compare the live reading.')));
  }

  site(keep = false, message = '') {
    const run = this.run, job = run.job, s = run.state, m = this.m;
    const initial = job.read(settings(job)), live = run.live;
    const mode = s.assisted ? 'Guided' : 'Solo';
    const step = () => {
      s.hint = Math.min(2, s.hint + 1);
      if (this.save()) this.site(true);
    };
    const move = s.assisted && repairStep(job, s.config);
    const wrong = move && live.tests[move.index];
    const coach = s.assisted ? h('aside', {}, tag('Coach  /  ' + m.tool),
      h('p', {}, job.lesson || m.lesson),
      fieldNotes(m),
      this.nextRepair(move, s),
      s.hint >= 1 && wrong && h('div', { class: 'fd-hints' }, live.tests.filter(t => !t.ok && t !== wrong).map(t =>
        h('p', {}, h('b', {}, t.label, ' · '), t.tip))),
      s.hint === 2 && wrong && h('div', {}, h('p', {}, 'One working setup. Apply the changes yourself and watch the readings.'), facts(job.fields.map(f => [f.label, display(f, f.ref)]))),
      buttons(wrong && s.hint < 2 && button(s.hint === 1 ? 'Show one solution' : 'Explain all faults', step, 'small'),
        button('Back to example', () => this.bench(), 'small ghost'))) :
      h('aside', {}, tag('Solo repair'), 'Use the instruments and site plan. Asking the coach changes this attempt to guided.',
        buttons(button('Request coaching', () => this.coaching(), 'small')));
    const ticket = this.ticket('02  /  Work order  ·  ' + m.id + '–' + s.n + '  ·  ' + mode,
      job.ticket, facts(job.facts), coach);
    const act = kind => {
      if (kind === 'test') {
        const report = run.test();
        if (!report || !this.save()) return;
        if (run.closed) return this.closure(initial, report);
        const failed = report.tests.filter(t => !t.ok).map(t => t.label);
        return this.site(true, 'Verification ' + s.attempts + ' failed. Check ' + failed.join(', ') + '.');
      }
      const r = run[kind]();
      if (this.save()) this.site(true, kind === 'discard' ? '' : kind === 'undo' ? 'Restored the previous revision. Verify the result.' :
        r.changed ? 'Deployed revision ' + s.changes + '. Compare the readings below and verify service.' : 'These settings are already live.');
    };
    const instrument = deploymentPanel({ run, live, message, save: () => this.save(), act, coached: s.assisted, tips: s.assisted && s.hint > 0 });
    const expanded = keep && this.root.querySelector('.fd-notes')?.open;
    this.page(h('div', { class: 'fd-desk' }, ticket, instrument), keep);
    if (expanded && coach.querySelector('.fd-notes')) coach.querySelector('.fd-notes').open = true;
  }

  closure(initial, report) {
    const m = this.m, run = this.run, r = run.closed;
    const next = FIELD_MISSIONS[FIELD_MISSIONS.indexOf(m) + 1];
    const marked = this.file.retained?.at === r.at ? 'Rechecked' : r.solo ? 'Solo' : 'Guided';
    const edits = run.job.fields.filter(f => r.config[f.id] !== f.start);
    const call = callUsing(m.id);
    const receipt = h('article', { class: 'slip holes fd-ticket' }, letterhead('fieldDone'),
      tag('03  /  Verified  ·  ' + m.id + '–' + r.n), h('h2', {}, m.title),
      h('div', { class: 'fd-seal' }, stamp(marked, 'Service restored')),
      h('p', {}, m.takeaway),
      h('aside', {}, tag('Next call'), this.file.firstSolo ? this.whenDue() :
        'This repair was guided. Try a solo call at a site where the same settings will fail.'),
      r.solo && this.afterCall(),
      buttons(button('New solo site →', () => this.start(true), r.solo && this.fromRoute != null ? '' : 'primary'),
        this.fromRoute == null && next && button('Next · ' + next.id, () => this.open(next)),
        this.fromRoute == null ? button('Board', () => this.board(), 'ghost') :
          button('Training route', () => this.route(this.fromRoute), 'ghost')),
      this.fromRoute != null && workshopNote(this, this.itinerary(), () => this.fromRoute, true),
      this.host.course && h('aside',{},tag('Recall  /  Network+ course'),
        h('p',{},'Answer three questions about this work. Only your course record changes.'),
        buttons(button('Try three questions',()=>this.exit('practice',{
          order:m.id,start:true,backTo:{origin:m.id,receipt:r.at,stage:this.fromRoute,plan:this.fromPlan},
        }),'small',{'data-recall':m.id}))),
      call && r.solo && this.fromRoute == null && buttons(button('Dispatch  /  ' + call.title + ' →', () => this.calls(call), 'small')),
      this.host.course && h('details', {}, h('summary', {}, 'Continue in the Network+ course'),
        h('p', {}, 'The course keeps its own record. Use these pages for the full objectives.'),
        buttons(...m.objectives.map(id => button(id + ' ' + objective(id).title, () => this.exit('manual', { objective: id }), 'small')),
          button('Related practical →', () => this.exit('practical', { id: m.practical }), 'small primary'))));
    const record = h('section', { class: 'glass fd-instrument' }, this.meterHead('Closed  /  Site ' + r.n),
      grid(['Setting', 'Before', 'After'], edits.map(f => [f.label, display(f, f.start), display(f, r.config[f.id])])),
      h('div', { class: 'fd-note' }, r.changes, ' deployed revision', r.changes === 1 ? '' : 's', '  /  ', r.attempts, ' user check', r.attempts === 1 ? '' : 's'),
      reverseExercise(run.job, r.config),
      monitor(report, initial, false));
    this.page(h('div', { class: 'fd-desk' }, receipt, record));
  }
}
