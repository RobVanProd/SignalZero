// The trouble ticket names the service that needs releasing. Players choose
// what to measure and which reading to cite before they get repair controls.
import { h } from './dom.js';
import { reverseExercise } from './reverse-change.js';
import { stamp } from './forms.js';
import { tag, buttons, button, letterhead, grid, facts, deploymentPanel, readings, drawing } from './field-instruments.js';
import { Dispatch, DISPATCH_KEY, openDispatch } from '../field/dispatch.js';
import { CALLS } from '../field/calls.js';
import { FIELD_KEY, openFile } from '../field/run.js';
import { display } from '../field/instruments.js';

const load = (desk, key) => desk.volatile.get(key) || desk.store.load(key);
export const callRecords = desk => Object.fromEntries(CALLS.map(c => [c.id, openDispatch(load(desk, DISPATCH_KEY + c.id))]));
const count = (files, k) => files.filter(f => f[k]).length;
const code = i => String.fromCharCode(65 + i);
const stationName = (p, i) => code(i) + '  /  ' + p.label;

export function dispatchLabel(records) {
  const files = Object.values(records);
  const active = count(files, 'active'), done = count(files, 'completed');
  return 'Dispatch calls  ·  ' + (active ? active + ' open' : done ? done + ' / ' + CALLS.length + ' closed' : 'Find the fault  →');
}

export class DispatchScreen {
  constructor(desk) {
    this.desk = desk;
    this.mode = 'mixed';
  }

  roster() {
    this.current = null;
    this.desk.fromRoute = null;
    const files = Object.values(callRecords(this.desk));
    const closed = count(files, 'completed'), resumed = count(files, 'active');
    const attempts = files.reduce((n, f) => n + f.completed, 0);
    const supported = files.reduce((n, f) => n + f.supported, 0);
    const modes = ['mixed', 'one', 'two'];
    const choices = buttons(...['Surprise me', 'One station', 'Two stations'].map((text, i) =>
      button(text, () => {
        this.mode = modes[i];
        [...choices.children].forEach((el, j) => el.setAttribute('aria-pressed', String(i === j)));
      }, 'small', { 'aria-pressed': String(this.mode === modes[i]) })));
    const intro = h('section', { class: 'slip holes pink fd-ticket' }, letterhead('ticket'),
      tag('Day shift  /  Independent practice'), h('h2', {}, 'Dispatch calls'),
      h('p', {}, 'The caller tells you what needs to work. You decide where to look. Each call has three stations. One or two need a repair.'),
      h('ol', {}, h('li', {}, 'Choose a test and compare readings with the site plan.'),
        h('li', {}, 'Flag the reading that points to a fault. Deploy a fix and test it.'),
        h('li', {}, 'Call back to repeat all three checks.')),
      h('p', { class: 'fd-sub' }, 'The first reading you flag stays on the report, even if it was healthy. These calls have their own record.'),
      h('aside', {}, tag('Affected stations  /  New calls only'), choices),
      h('div', { class: 'fd-keys' }, closed, ' / ', CALLS.length, ' closed  ·  ', resumed, ' open',
        attempts > 0 && h('div', {}, 'First finding confirmed on ', supported, ' of ', attempts, ' attempts')));
    const list = h('section', { class: 'glass dp-list', 'aria-label': 'Dispatch calls' },
      h('div', { class: 'fd-led' }, tag('Day desk  /  Incoming'), h('h3', {}, 'Call queue')));
    const ordered = CALLS.map((c, i) => ({ c, f: files[i] })).sort((a,b) => (b.f.active?.started || 0) - (a.f.active?.started || 0));
    for (const { c, f } of ordered) {
      list.append(h('button', { type: 'button', class: 'fd-entry dp-entry', 'data-call': c.id, onclick: () => this.open(c) },
        h('b', { class: 'mono' }, c.id), h('span', {}, h('strong', {}, c.title), h('small', {}, c.caller)),
        h('em', { class: f.active ? 'due' : '' }, f.active ? 'Resume' : f.last ? 'Report' : 'Take call'), h('b', { 'aria-hidden': 'true' }, '→')));
    }
    this.desk.page(h('div', { class: 'fd-desk dp-roster' }, intro, list));
  }

  open(call, fresh = false) {
    const desk = this.desk;
    desk.key = DISPATCH_KEY + call.id;
    const raw = desk.store.load(desk.key);
    desk.snapshot = JSON.stringify(raw);
    const d = this.current = new Dispatch(call, desk.volatile.get(desk.key) || raw);
    desk.file = d.file;
    if (!d.file.active && d.file.last && !fresh) return this.receipt();
    if (!d.file.active) {
      d.start(this.mode, Math.random, id => openFile(load(desk, FIELD_KEY + id)).history,
        id => desk.otherSites(id,'dispatch'));
      if (!desk.save()) return;
    }
    this.ticket();
  }

  ticket(message = '', jump = false) {
    const d = this.current, s = d.state;
    const st = d.stations[s.selected];
    if (st?.editable) return this.repair(st, s.selected);
    const select = i => {
      d.inspect(i);
      if (this.desk.save()) this.ticket('', true);
    };
    const callback = () => {
      const ok = d.callback();
      if (!this.desk.save()) return;
      if (ok) return this.receipt();
      this.ticket('Hold the release. At least one station still needs a repair or a fresh test. Check the other local readings too.');
    };
    const order = h('section', { class: 'slip holes pink fd-ticket dp-order' }, letterhead('ticket'),
      tag(d.call.id + '  /  ' + d.call.caller), h('h2', {}, d.call.title),
      h('p', {}, '“' + d.call.message + '”'),
      h('div', { class: 'dp-tests' }, d.stations.map((site, i) =>
        h('button', { type: 'button', onclick: () => select(i), 'aria-pressed': String(i === s.selected), 'data-probe': i },
          h('b', {}, code(i)), h('span', {}, h('strong', {}, site.probe.label), h('small', {}, site.verdict)), h('b', {}, '→')))),
      h('p', { class: 'fd-sub' }, 'Each test runs locally at its own station. A callback checks all three again.'),
      message && h('div', { role: 'alert', class: 'dp-hold' }, message),
      buttons(button('Call back  /  Verify all', callback, 'primary', { disabled: !s.leads.length })),
      h('div', { class: 'fd-keys' }, s.leads.length, ' flagged  /  ', s.checks, ' callbacks'));
    const panel = !st ? h('section', { class: 'glass fd-instrument dp-idle' },
      tag('Test desk  /  Awaiting selection'), h('h3', {}, 'Choose a test'),
      h('p', {}, 'Run any local check. Compare the readings to the requirement and the last known good values. A change can still be within limits.'),
      h('p', {}, 'Flag a reading when you have a reason to investigate. A station that passes is protected from changes. The first finding goes on your report.')) :
      this.probe(st, s.selected);
    this.desk.page(h('div', { class: 'fd-desk dp-active' }, order, panel));
    if (jump) {
      panel.tabIndex = -1;
      panel.focus({ preventScroll: true });
      if (matchMedia('(max-width: 760px)').matches) panel.scrollIntoView({ block: 'start' });
    }
  }

  probe(st, i) {
    const d = this.current;
    const flag = row => {
      d.cite(i, row);
      if (this.desk.save()) this.ticket('', true);
    };
    const meter = h('section', { class: 'glass fd-instrument dp-probe' },
      h('div', { class: 'fd-meterhead' }, h('h3', {}, st.probe.label), tag('Station ' + code(i))),
      h('p', {}, st.probe.target));
    if (st.cited) {
      meter.append(h('div', { class: 'dp-response', role: 'status' },
        tag(st.run ? 'Repair verified' : 'Within limits  /  No change'),
        h('p', {}, st.run ? 'Local check passed on the deployed settings. Review the other stations or call back.' :
          st.cited.label + ' was within limits. The whole station passes. Look for the cause elsewhere.')),
      readings(st.live, st.before, false));
    } else {
      if (['records','rack'].includes(st.before.diagram.type)) meter.append(drawing(st.before.diagram));
      meter.append(h('details', {}, h('summary', {}, 'Site plan and limits'), facts(st.job.facts)),
        h('div', { class: 'dp-readings' }, st.before.tests.map((t, j) =>
          h('div', {}, h('div', {}, h('b', {}, t.label), h('samp', {}, t.reading),
            h('small', {}, 'Last good  ·  ', st.baseline.tests[j].reading)),
          button('Flag', () => flag(j), 'small', { 'aria-label': 'Flag ' + t.label, 'data-reading': j })))));
    }
    meter.append(buttons(button('↑ Return to call', () => {
      const order = this.desk.root.querySelector('.dp-order');
      order.scrollIntoView({ block: 'start' });
      order.querySelector('[aria-pressed=true]').focus({ preventScroll: true });
    }, 'small ghost')));
    return meter;
  }

  returnToCall(note) {
    this.current.state.selected = null;
    if (this.desk.save()) this.ticket(note);
  }

  repair(st, i, message = '', keep = false) {
    const desk = this.desk, d = this.current, run = st.editable;
    const order = h('section', { class: 'fd-ticket slip canary holes' }, letterhead('field'),
      tag(d.call.id + '  /  ' + stationName(st.probe, i)), h('h2', {}, st.spec.title),
      h('aside', {}, tag(st.cited.ok ? 'Within limits' : 'Finding confirmed'),
        h('b', {}, st.cited.label), '  ·  ', st.cited.reading,
        st.cited.ok && h('p', {}, 'Your reading was within limits. A different check on this station failed. Review the results below the controls.')),
      h('p', {}, st.job.ticket), facts(st.job.facts),
      buttons(button('← Return to call', () => this.returnToCall(), 'small')),
      h('p', { class: 'fd-sub' }, 'Your draft stays here if you inspect another station. Test this repair before calling back.'));
    const act = kind => {
      if (kind === 'test') {
        if (!run.test()) return;
        if (st.proved) return this.returnToCall('Station ' + code(i) + ' verified. Inspect another station or call back for release.');
        message = 'This station did not pass. Compare the deployed readings with the site plan.';
      } else {
        const result = run[kind]();
        message = kind === 'discard' ? 'Draft discarded.' : kind === 'undo' ? 'Rolled back. Test the restored settings.' :
          result.changed ? 'Changes deployed. Test this station.' : 'Settings unchanged.';
      }
      if (desk.save()) this.repair(st, i, message, true);
    };
    const panel = deploymentPanel({ run, live: run.live, save: () => desk.save(), act, message, remote: true });
    desk.page(h('div', { class: 'fd-desk dp-repair' }, order, panel), keep);
  }

  receipt() {
    const d = this.current, last = d.file.last, report = d.report();
    const lead = report[last.leads[0]];
    const next = CALLS[CALLS.indexOf(d.call) + 1];
    const slip = h('section', { class: 'fd-ticket slip holes' }, letterhead('closure'),
      tag(d.call.id + '  /  ' + d.call.caller), h('h2', {}, d.call.title),
      h('div', { class: 'fd-seal' }, stamp('Released', '3 stations passed')),
      h('p', {}, '“' + d.call.returned + '”'),
      h('aside', {}, tag(last.first ? 'First finding confirmed' : 'First reading within limits'),
        lead?.cited && h('p', {}, h('b', {}, lead.cited.label), '  ·  ', lead.cited.reading),
        h('p', {}, last.first ? 'Your first observation showed a real failure. Check the other readings below to see what stayed healthy.' :
          'That reading alone did not support a repair. Compare the failures with the measurements that stayed within limits.')),
      this.desk.afterCall(),
      buttons(button('New assignment →', () => this.open(d.call, true), this.desk.fromRoute == null ? 'primary' : ''),
        next && this.desk.fromRoute == null && button('Next · ' + next.id, () => this.open(next)), button('All calls', () => this.roster(), 'ghost')),
      h('p', { class: 'fd-sub' }, 'A new assignment changes the affected stations and the site plans. Choose the number of faulty stations from All calls.'),
      h('div', { class: 'fd-keys' }, last.checks, ' callbacks  ·  ', last.leads.length, ' readings flagged  ·  ', d.file.completed, ' closed'));
    const record = h('section', { class: 'glass fd-instrument dp-report' }, tag('Incident record  /  Local checks'), h('h3', {}, 'What changed'));
    report.forEach(({ spec, slot, job, before, after, affected, cited }, i) => {
      const edited = job.fields.filter(f => f.start !== slot.config[f.id]);
      record.append(h('div', { class: 'dp-log' }, tag(code(i) + '  /  ' + spec.tool),
        h('p', {}, h('b', {}, affected ? 'Repaired and verified' : 'No repair needed'),
          !cited ? '  ·  Checked on callback' : '  ·  Flagged ' + cited.label + (cited.ok ? ' (within limits)' : '')),
        affected && grid(['Setting', 'Before', 'After'], edited.map(f => [f.label, display(f, f.start), display(f, slot.config[f.id])])),
        affected && h('p', {}, spec.takeaway),
        h('details', {}, h('summary', {}, 'Compare measurements'), readings(after, before, false)),
        affected && reverseExercise(job, slot.config),
        buttons(button('Practice  ·  ' + spec.id + '  /  ' + spec.title, () => this.desk.open(spec), 'small ghost'))));
    });
    this.desk.page(h('div', { class: 'fd-desk dp-done' }, slip, record));
  }
}
