// Visuals share their data with the text report. No part of a job depends on
// interpreting colour or dragging a wire with a pointer.
import { h, clear } from './dom.js';
import { display } from '../field/instruments.js';

export const button = (text, action, cls = '', attrs = {}) =>
  h('button', { type: 'button', class: 'btn ' + cls, onclick: action, ...attrs }, text);

export function grid(columns, rows) {
  return h('div', { class: 'fd-grid scroll' }, h('table', {},
    h('thead', {}, h('tr', {}, columns.map(v => h('th', { scope: 'col' }, v)))),
    h('tbody', {}, rows.map(row => h('tr', {}, row.map((value, i) =>
      i === 0 ? h('th', { scope: 'row' }, value) : h('td', {}, value)))))));
}

export function drawing(d) {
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
export function controls(job, draft, change, assisted) {
  const items = job.fields.map(f => {
    const id = 'fd-' + f.id;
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
    show(errors, live) {
      for (const { el, f, error, wrap } of items) {
        clear(error).append(errors[f.id] || '');
        el.setAttribute('aria-invalid', String(!!errors[f.id]));
        const pending = live && String(live[f.id]) !== String(el.value);
        wrap.classList.toggle('pending', !!pending);
        let tag = wrap.querySelector('.fd-current');
        if (!pending) tag?.remove();
        else {
          if (!tag) wrap.append(tag = h('small', { class: 'fd-current' }));
          tag.textContent = 'In service · ' + display(f, live[f.id]);
        }
      }
    },
  };
}
