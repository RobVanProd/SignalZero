// Visuals share their data with the text report. No part of a job depends on
// interpreting colour or dragging a wire with a pointer.
import { h, clear } from './dom.js';
import { paperMark, formName } from './forms.js';
import { PLACE } from '../brand/halden.js';
import { display, configure, healthy } from '../field/instruments.js';
import { changesBetween } from '../field/walkthrough.js';
import { packetWalk, linkPlan, rackElevation, recordsPanel } from './field-diagrams.js';
import { followPanel } from './field-signals.js';

export const button = (text, action, cls = '', attrs = {}) =>
  h('button', { type: 'button', class: 'btn ' + cls, onclick: action, ...attrs }, text);

export function grid(columns, rows) {
  return h('div', { class: 'fd-grid scroll' }, h('table', {},
    h('thead', {}, h('tr', {}, columns.map(v => h('th', { scope: 'col' }, v)))),
    h('tbody', {}, rows.map(row => h('tr', {}, row.map((value, i) =>
      i === 0 ? h('th', { scope: 'row' }, value) : h('td', {}, value)))))));
}

export function drawing(d) {
  if (d.type === 'rack') return rackElevation(d);
  if (d.type === 'records') return recordsPanel(d);
  if (d.type === 'headers') return packetWalk(d);
  if (d.type === 'links') return linkPlan(d);
  if (d.type === 'path') return h('ol', { class: 'fd-path' }, d.nodes.map(([label, reading, up]) =>
    h('li', { class: up ? 'pass' : 'miss' }, h('b', {}, up ? '✓ ' : '× ', label), h('span', {}, reading))));
  if (d.type === 'bars') return h('div', { class: 'fd-bars' }, d.rows.map(([name, value, limit]) =>
    h('div', {}, h('b', {}, name), h('div', { class: 'fd-meter', 'aria-hidden': 'true' },
      h('i', { style: { width: Math.min(100, Math.max(0, 100 * value / limit)) + '%' }, class: value > limit ? 'over' : '' })),
    h('span', {}, value, ' / ', limit, ' ', d.unit))));
  if (d.type === 'spectrum') return h('div', { class: 'fd-spectrum fd-slots-' + d.total },
    h('div', {}, h('span', {}, 'Channel'), Array.from({ length: d.total }, (_, i) => h('b', {}, d.first + i * d.step))),
    d.rows.map(([site, start, end, label]) => h('div', {}, h('span', {}, site),
      h('i', { style: { gridColumn: (start + 2) + ' / ' + (end + 3) } }, label))),
    h('small', {}, d.legend));
  if (d.type === 'floor') return h('div', { class: 'fd-floor' }, d.cells.map(([name, reading, ap, ok]) =>
    h('div', { class: ok ? 'pass' : 'miss' }, h('b', {}, name, ap && ' · AP ' + ap),
      h('span', {}, ok ? '✓ ' : '× ', reading))));
  return grid(d.columns, d.rows);
}

export function readings(report, before, tips) {
  return h('ul', { class: 'fd-readings' }, report.tests.map((t, i) => {
    const prior = before?.tests[i];
    const changed = prior && (prior.reading !== t.reading || prior.ok !== t.ok);
    return h('li', { class: t.ok ? 'pass' : 'miss' },
      h('b', {}, h('span', { 'aria-hidden': 'true' }, t.ok ? '✓' : '×'),
        h('span', { class: 'vh' }, t.ok ? 'Pass. ' : 'Fail. '), t.label),
      h('div', {}, changed && h('del', {}, prior.reading), changed ? ' → ' : '', t.reading),
      !t.ok && tips && h('p', {}, t.tip));
  }));
}

// Keep the form mounted during typing, including half an IPv6 address. The
// model is fed only a whole, validated configuration.
export function controls(job, draft, change, assisted, prefix = 'fd-') {
  const items = job.fields.map(f => {
    const id = prefix + f.id;
    const label = h('label', { for: id }, f.label);
    const note = assisted && f.note ? h('small', { id: id + '-note' }, f.note) : null;
    const error = h('small', { class: 'fd-error', id: id + '-error' });
    const attr = { id, name: f.id, autocomplete: 'off', 'aria-describedby': (note ? note.id + ' ' : '') + error.id };
    let el;
    if (f.options) {
      el = h('select', { ...attr, onchange: () => change(f.id, f.options[el.selectedIndex][0]) },
        f.options.map(([v, text]) => h('option', { value: String(v), selected: v === draft[f.id] }, text)));
    } else {
      el = h('input', { ...attr, type: 'text', value: draft[f.id], spellcheck: 'false', autocapitalize: 'off',
        inputmode: f.kind === 'number' ? 'numeric' : 'text', maxlength: 80, oninput: () => change(f.id, el.value) });
    }
    const wrap = h('div', { class: 'fd-setting' }, label,
      h('div', {}, el, f.unit ? h('b', {}, f.unit) : null), note, error);
    return { wrap, el, error, f };
  });
  return {
    el: h('div', { class: 'fd-settings' }, items.map(item => item.wrap)),
    show(errors, live, baseline = 'In service') {
      for (const { el, f, error, wrap } of items) {
        clear(error).append(errors[f.id] || '');
        el.setAttribute('aria-invalid', String(!!errors[f.id]));
        const pending = live && String(live[f.id]) !== String(el.value);
        wrap.classList.toggle('pending', !!pending);
        let tag = wrap.querySelector('.fd-current');
        if (!pending) tag?.remove();
        else {
          if (!tag) wrap.append(tag = h('small', { class: 'fd-current' }));
          tag.textContent = baseline + ' · ' + display(f, live[f.id]);
        }
      }
    },
  };
}

export const tag = text => h('div', { class: 'fd-tag' }, text);
export const buttons = (...items) => h('div', { class: 'fd-buttons' }, items);
export const facts = items => h('dl', { class: 'fd-facts' }, items.map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v))));
export const letterhead = form => h('div', { class: 'fd-letter' }, paperMark(16), PLACE.org, h('span', {}, formName(form)));

export function monitor(report, before, tips, example = false, trace) {
  const passed = report.tests.filter(t => t.ok).length;
  return h('div', { class: 'fd-monitor' }, drawing(report.diagram),
    trace && followPanel(report.follow, trace, before?.follow, example),
    h('div', { class: 'fd-result ' + (healthy(report) ? 'pass' : 'miss'), role: 'status' },
      example ? 'Example · Service readings' : 'Deployed · Service readings', h('strong', {}, passed, ' / ', report.tests.length, ' pass')),
    readings(report, before, tips));
}

// Rehearsals intentionally use a separate panel and no FieldRun actions.
// The evidence below always comes from the deployed system.
function rehearsal(job, live) {
  const output = h('div', { class: 'fd-preview' });
  const el = h('details', { class: 'fd-rehearse' },
    h('summary', {}, 'Rehearse this draft on a copy'), output);
  const update = config => {
    el.hidden = !config;
    if (!config) { el.open = false; clear(output); return; }
    const sample = job.read(config);
    const delta = changesBetween(live, sample);
    const loss = delta.some(d => d.before.ok && !d.test.ok);
    const gain = delta.some(d => !d.before.ok && d.test.ok);
    const text = loss ? 'A working service would fail. Check the affected settings before deploying.' :
      healthy(sample) ? 'All checks would pass. Deploy and verify the live service.' :
      gain ? 'Some checks would recover. You can deploy this step and continue.' :
      'No failed check would recover yet. Compare the site plan with the draft.';
    clear(output).append(tag('Rehearsal  /  Live service unchanged'),
      h('p', { class: loss ? 'fd-error' : '' }, text),
      ...delta.map(({ before, test }) => h('div', {},
        h('b', { class: test.ok ? 'pass' : 'miss' }, test.label, ' · ', test.ok ? 'Pass' : 'Fail'),
        h('samp', {}, before.reading, ' → ', test.reading))));
  };
  return { el, update };
}

// Field work and the service wall operate the same instruments. The caller
// owns the installation and decides what counts as evidence there.
export function deploymentPanel({ run, live, save, act, message, coached, tips, remote = false }) {
  const job = run.job, s = run.state;
  const before = s.previous ? job.read(s.previous) : null;
  const note = h('div', { class: 'fd-note', role: 'status' });
  const flag = h('div', { class: 'fd-tag' });
  const deploy = button('Deploy settings', () => act('deploy'), 'primary');
  const verify = button(remote ? 'Test site' : 'Verify service', () => act('test'));
  const rollback = button('Roll back', () => act('undo'), 'small ghost');
  const discard = button('Discard draft', () => act('discard'), 'small ghost');
  const preview = coached && !remote && rehearsal(job, live);
  const refresh = () => {
    const { config, errors } = configure(job, s.draft);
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
    if (preview) preview.update(dirty && !invalid ? config : null);
    note.textContent = invalid ? 'Correct the marked fields. The deployed network is unchanged.' :
      dirty ? 'Draft only. Deploy to change the network, then verify.' :
      message || (healthy(live) ? 'Service looks healthy. Verify the deployed settings.' :
        'Inspect the readings. Edit settings, deploy, then verify from the user side.');
  };
  const ctl = controls(job, s.draft, (id, val) => {
    message = '';
    run.edit(id, val);
    if (save()) refresh();
  }, coached);
  refresh();
  return h('section', { class: 'glass fd-instrument' },
    h('div', { class: 'fd-meterhead' }, h('h3', {}, run.spec.tool), flag), ctl.el, preview && preview.el, note,
    buttons(deploy, verify, discard, rollback),
    monitor(live, before, tips, false, coached && !remote && {}),
    h('div', { class: 'fd-keys' }, 'Revisions ', s.changes, '  /  User checks ', s.attempts,
      s.changes > s.checked ? '  /  Awaiting verification' : s.attempts && !remote ? '  /  Failed' : ''));
}
