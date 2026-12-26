// Day shift. The bench is a working copy of the installation, on different
// equipment. In the field the forms are drafts until deployment.
import { h, clear, overlay, ask } from './dom.js';
import { paperMark, lightMark, stamp, skyline, formName } from './forms.js';
import { button, drawing, grid, readings, controls } from './field-instruments.js';
import { DISTRICTS, DISTRICT_IDS, PLACE } from '../brand/halden.js';
import { objective } from '../exam/syllabus.js';
import { CHAPTERS, FIELD_MISSIONS, fieldMission } from '../field/index.js';
import { FieldRun, openFile, FIELD_KEY, statusOf, DAY } from '../field/run.js';
import { display, configure, settings, healthy } from '../field/instruments.js';

const tag = text => h('div', { class: 'fd-tag' }, text);
const buttons = (...items) => h('div', { class: 'fd-buttons' }, items);
const facts = items => h('dl', { class: 'fd-facts' }, items.map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v))));
const letterhead = form => h('div', { class: 'fd-letter' }, paperMark(16), PLACE.org, h('span', {}, formName(form)));
const load = (store, m) => openFile(store.load(FIELD_KEY + m.id));
const statuses = (store, now = Date.now()) => Object.fromEntries(FIELD_MISSIONS.map(m => [m.id, statusOf(load(store, m), now)]));
const count = (list, st, key) => list.filter(m => st[m.id][key]).length;

export function fieldRecord(store) {
  const st = statuses(store);
  return Object.fromEntries(['done', 'solo', 'retained', 'due', 'active'].map(key => [key, count(FIELD_MISSIONS, st, key)]));
}

function recommend(st) {
  const latest = FIELD_MISSIONS.filter(m => st[m.id].active).sort((a, b) => st[b.id].time - st[a.id].time)[0];
  return latest || FIELD_MISSIONS.find(m => st[m.id].due) || FIELD_MISSIONS.find(m => !st[m.id].done) ||
    FIELD_MISSIONS.find(m => !st[m.id].solo) || [...FIELD_MISSIONS].sort((a, b) => st[a.id].time - st[b.id].time)[0];
}

export class FieldDesk {
  constructor(host, id) {
    this.host = host;
    this.store = host.store;
    this.volatile = new Map();
    this.root = h('div', { class: 'fd', 'aria-label': 'Day shift · Field missions' });
    this.ov = overlay(this.root, { cls: 'fd-ov', dismissable: false, onClose: () => this.m ? this.board() : this.exit() });
    this.open(fieldMission(id));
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
      this.notice.textContent = 'This work order changed in another tab. Reopen it to see the latest copy.';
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
    const back = this.m && button('← Board', () => this.board(), 'small ghost');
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

  board() {
    this.m = this.run = null;
    const st = statuses(this.store);
    for (const [k, file] of this.volatile) st[k.slice(FIELD_KEY.length)] = statusOf(file);
    const next = recommend(st), district = id => FIELD_MISSIONS.filter(m => m.district === id);
    const states = Object.fromEntries(DISTRICT_IDS.map(id => {
      const jobs = district(id);
      return [id, jobs.length && jobs.every(m => st[m.id].solo) ? 'ok' : jobs.some(m => st[m.id].done) ? 'degraded' : 'unknown'];
    }));
    const key = next.id, todo = st[key].active ? 'Resume' : st[key].due ? 'Recheck' : st[key].done ? 'Try solo' : 'Start';
    const intro = h('section', { class: 'slip canary holes fd-intro' }, letterhead('field'),
      h('div', { class: 'fd-introline' }, h('h2', {}, 'Field missions'), skyline(states)),
      h('p', {}, 'Start on a working network. Break one thing and watch what changes. Then take a work order at another site and prove the repair from the user’s end.'),
      button(todo + '  /  ' + key + '  ·  ' + next.title + '  →', () => this.open(next, st[key].done), 'primary'));
    const indicators = h('section', { class: 'glass fd-record', 'aria-label': 'Field progress' }, tag('Service record  /  This device'),
      h('div', { class: 'fd-numbers' }, [['done', 'Closed'], ['solo', 'Solo'], ['retained', 'Rechecked']].map(([k, label]) =>
        h('div', {}, h('b', {}, count(FIELD_MISSIONS, st, k)), h('span', {}, ' / ', FIELD_MISSIONS.length), h('div', {}, label)))),
      h('p', {}, 'A solo job uses no coaching. Recheck on a different site at least 24 hours later. This record stays separate from the exam course.'));
    const rail = h('nav', { class: 'fd-rail', 'aria-label': 'Field chapters' });
    const list = h('section', { class: 'fd-list glass', 'aria-label': 'Work orders', 'aria-live': 'polite' });
    const fill = (i, clicked = false) => {
      this.chapter = i;
      const chapter = CHAPTERS[i];
      [...rail.children].forEach((el, j) => el.setAttribute('aria-pressed', String(j === i)));
      clear(list).append(h('div', { class: 'fd-led' }, tag('Route  /  ' + chapter.no),
        h('h3', {}, chapter.title), h('p', {}, chapter.blurb)), ...chapter.jobs.map(m => {
        const s = st[m.id];
        const state = s.active ? 'Resume' : s.due ? 'Recheck due' : s.label;
        return h('button', { class: 'fd-entry' + (s.done ? ' done' : ''), type: 'button', onclick: () => this.open(m), 'data-field': m.id },
          h('b', { class: 'mono' }, m.id), h('span', {}, h('strong', {}, m.title), h('small', {}, m.tool, '  /  ', DISTRICTS[m.district].place)),
          h('em', { class: s.active || s.due ? 'due' : '' }, state), h('b', { 'aria-hidden': 'true' }, '→'));
      }));
      if (clicked && matchMedia('(max-width: 760px)').matches) list.scrollIntoView({ block: 'nearest' });
    };
    CHAPTERS.forEach((ch, i) => rail.append(h('button', { type: 'button', onclick: () => fill(i, true) },
      h('span', {}, ch.no), ch.title, h('small', {}, count(ch.jobs, st, 'done'), '/', ch.jobs.length))));
    fill(this.chapter ?? next.chapter);
    this.page(h('div', { class: 'fd-board' }, intro, indicators, rail, list));
  }

  open(m, solo = false) {
    if (!m) return this.board();
    this.m = m;
    this.chapter = m.chapter;
    this.key = FIELD_KEY + m.id;
    const raw = this.store.load(this.key);
    this.snapshot = JSON.stringify(raw);
    this.file = this.volatile.get(this.key) || openFile(raw);
    if (this.file.active || solo) return this.start(solo);
    this.bench();
  }

  start(solo) {
    this.run = new FieldRun(this.m, this.file, { solo, salt: Math.floor(Math.random() * 0x100000000) });
    if (!this.save()) return;
    this.site();
  }

  ticket(job, kind, heading, ...rest) {
    return h('article', { class: 'fd-ticket slip holes ' + (this.run ? 'canary' : '') }, letterhead('field'),
      tag(kind), h('h2', {}, this.m.title), h('p', {}, heading), ...rest,
      h('div', { class: 'fd-keys' }, 'Network+ N10-009  /  ', this.m.objectives.join(' · ')));
  }

  bench() {
    const m = this.m, job = m.make(0), active = this.file.active;
    this.run = null;
    const working = settings(job, 'ref'), original = job.read(working);
    const draft = { ...working };
    const ticket = this.ticket(job, '01  /  Working example', m.lesson,
      h('aside', {}, tag('Try it'), m.experiment),
      h('details', {}, h('summary', {}, 'Example site plan'), h('p', {}, job.ticket), facts(job.facts)),
      h('p', { class: 'fd-sub' }, 'Changes here are instant and safe. The work order uses different equipment or targets.'),
      buttons(button(active ? 'Resume work order →' : 'Take guided job →', () => this.start(false), 'primary'),
        !active && button('Go solo', () => this.start(true))),
      !active && this.file.firstSolo && h('small', {}, this.whenDue()));
    const out = h('div', { class: 'fd-out' });
    const form = h('div', {});
    const update = () => {
      const { config, errors } = configure(job, draft);
      ctl.show(errors);
      if (Object.keys(errors).length) {
        clear(out).append(h('p', { class: 'fd-error', role: 'status' }, 'Complete the highlighted settings to run the example.'));
        return;
      }
      const report = job.read(config);
      clear(out).append(this.monitor(report, original, true));
    };
    let ctl;
    const reset = ref => {
      Object.assign(draft, settings(job, ref));
      ctl = controls(job, draft, (id, v) => { draft[id] = v; update(); }, true);
      clear(form).append(ctl.el);
      update();
    };
    reset('ref');
    const instrument = h('section', { class: 'glass fd-instrument' },
      this.meterHead('Example · Live'), form,
      buttons(button('Introduce fault', () => reset('start'), 'small'), button('Restore example', () => reset('ref'), 'small')), out);
    this.page(h('div', { class: 'fd-desk' }, ticket, instrument));
  }

  meterHead(state) {
    return h('div', { class: 'fd-meterhead' }, h('h3', {}, this.m.tool), tag(state));
  }

  monitor(report, before, tips) {
    const passed = report.tests.filter(t => t.ok).length;
    return h('div', { class: 'fd-monitor' }, drawing(report.diagram),
      h('div', { class: 'fd-result ' + (healthy(report) ? 'pass' : 'miss'), role: 'status' },
        this.run ? 'Deployed · Service readings' : 'Example · Service readings', h('strong', {}, passed, ' / ', report.tests.length, ' pass')),
      readings(report, before, tips));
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

  site(keep = false, message = '') {
    const run = this.run, job = run.job, s = run.state, m = this.m;
    const initial = job.read(settings(job)), live = run.live;
    const before = s.previous ? job.read(s.previous) : null;
    const mode = s.assisted ? 'Guided' : 'Solo';
    const step = () => {
      s.hint = Math.min(2, s.hint + 1);
      if (this.save()) this.site(true);
    };
    const wrong = live.tests.find(t => !t.ok);
    const coach = s.assisted ? h('aside', {}, tag('Coach  /  ' + m.tool),
      h('p', {}, m.lesson),
      h('b', {}, wrong ? 'Check ' + wrong.label.toLowerCase() + '. ' : 'All services respond. '),
      wrong ? wrong.tip : 'Verify from the user side to sign off.',
      s.hint >= 1 && wrong && h('div', { class: 'fd-hints' }, live.tests.filter(t => !t.ok && t !== wrong).map(t =>
        h('p', {}, h('b', {}, t.label, ' · '), t.tip))),
      s.hint === 2 && wrong && h('div', {}, h('p', {}, 'One working setup. Apply the changes yourself and watch the readings.'), facts(job.fields.map(f => [f.label, display(f, f.ref)]))),
      buttons(wrong && s.hint < 2 && button(s.hint === 1 ? 'Show one solution' : 'Explain all faults', step, 'small'),
        button('Back to example', () => this.bench(), 'small ghost'))) :
      h('aside', {}, tag('Solo repair'), 'Use the instruments and site plan. Asking the coach changes this attempt to guided.',
        buttons(button('Request coaching', () => this.coaching(), 'small')));
    const ticket = this.ticket(job, '02  /  Work order  ·  ' + m.id + '–' + s.n + '  ·  ' + mode,
      job.ticket, facts(job.facts), coach);
    const note = h('div', { class: 'fd-note', role: 'status' });
    const flag = h('div', { class: 'fd-tag' });
    const deploy = button('Deploy settings', () => {
      const r = run.deploy();
      if (this.save()) this.site(true, r.changed ? 'Deployed revision ' + s.changes + '. Compare the readings below and verify service.' : 'These settings are already live.');
    }, 'primary');
    const verify = button('Verify service', () => {
      const report = run.test();
      if (!report || !this.save()) return;
      if (run.closed) return this.closure(initial, report);
      const failed = report.tests.filter(t => !t.ok).map(t => t.label);
      this.site(true, 'Verification ' + s.attempts + ' failed. Check ' + failed.join(', ') + '.');
    }, '');
    const rollback = button('Roll back', () => {
      run.undo();
      if (this.save()) this.site(true, 'Restored the previous revision. Verify the result.');
    }, 'small ghost');
    const discard = button('Discard draft', () => {
      run.discard();
      if (this.save()) this.site(true);
    }, 'small ghost');
    const refresh = () => {
      const { errors } = configure(job, s.draft);
      ctl.show(errors, s.config);
      const invalid = Object.keys(errors).length > 0;
      const dirty = run.dirty;
      flag.textContent = (dirty ? 'Draft' : 'Live') + '  /  Rev ' + s.changes;
      verify.disabled = dirty;
      verify.classList.toggle('primary', !dirty && healthy(live));
      deploy.disabled = invalid || !dirty;
      deploy.classList.toggle('primary', !deploy.disabled);
      rollback.disabled = !s.previous || dirty;
      discard.disabled = !dirty;
      note.textContent = invalid ? 'Correct the marked fields. The deployed network is unchanged.' :
        dirty ? 'Draft only. Deploy to change the network, then verify.' :
        message || (healthy(live) ? 'Service looks healthy. Verify the deployed settings to close the order.' :
          'Inspect the readings. Edit settings, deploy, then verify from the user side.');
    };
    const ctl = controls(job, s.draft, (id, val) => {
      message = '';
      run.edit(id, val);
      if (this.save()) refresh();
    }, s.assisted);
    refresh();
    const instrument = h('section', { class: 'glass fd-instrument' },
      h('div', { class: 'fd-meterhead' }, h('h3', {}, m.tool), flag), ctl.el, note,
      buttons(deploy, verify, discard, rollback),
      this.monitor(live, before, s.assisted && s.hint > 0),
      h('div', { class: 'fd-keys' }, 'Revisions ', s.changes, '  /  User checks ', s.attempts,
        s.changes > s.checked ? '  /  Awaiting verification' : s.attempts ? '  /  Failed' : ''));
    this.page(h('div', { class: 'fd-desk' }, ticket, instrument), keep);
  }

  closure(initial, report) {
    const m = this.m, run = this.run, r = run.closed;
    const next = FIELD_MISSIONS[FIELD_MISSIONS.indexOf(m) + 1];
    const marked = this.file.retained === r ? 'Rechecked' : r.solo ? 'Solo' : 'Guided';
    const edits = run.job.fields.filter(f => r.config[f.id] !== f.start);
    const receipt = h('article', { class: 'slip holes fd-ticket' }, letterhead('fieldDone'),
      tag('03  /  Verified  ·  ' + m.id + '–' + r.n), h('h2', {}, m.title),
      h('div', { class: 'fd-seal' }, stamp(marked, 'Service restored')),
      h('p', {}, m.takeaway),
      h('aside', {}, tag('Next call'), this.file.firstSolo ? this.whenDue() :
        'This repair was guided. Try a solo call at a site where the same settings will fail.'),
      buttons(button('New solo site →', () => this.start(true), 'primary'),
        next && button('Next · ' + next.id, () => this.open(next)), button('Board', () => this.board(), 'ghost')),
      this.host.course && h('details', {}, h('summary', {}, 'Continue in the Network+ course'),
        h('p', {}, 'The course keeps its own record. Use these pages for the full objectives.'),
        buttons(...m.objectives.map(id => button(id + ' ' + objective(id).title, () => this.exit('manual', { objective: id }), 'small')),
          button('Related practical →', () => this.exit('practical', { id: m.practical }), 'small primary'))));
    const record = h('section', { class: 'glass fd-instrument' }, this.meterHead('Closed  /  Site ' + r.n),
      grid(['Setting', 'Before', 'After'], edits.map(f => [f.label, display(f, f.start), display(f, r.config[f.id])])),
      h('div', { class: 'fd-note' }, r.changes, ' deployed revision', r.changes === 1 ? '' : 's', '  /  ', r.attempts, ' user check', r.attempts === 1 ? '' : 's'),
      this.monitor(report, initial, false));
    this.page(h('div', { class: 'fd-desk' }, receipt, record));
  }
}
