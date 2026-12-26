import { h, clear } from './dom.js';
import { button, tag } from './field-instruments.js';
import { findWork } from '../field/catalog.js';

const filters = [
  ['all', 'All work'], ['new', 'New field jobs'], ['active', 'Resume drafts'],
  ['solo', 'Ready for solo'], ['due', 'Rechecks due'], ['calls', 'Dispatch calls'],
];

function entry(desk, match, status, records) {
  const { job, call, solo } = match;
  const item = job || call;
  const progress = job ? status[item.id] : records[item.id];
  const label = progress.active ? 'Resume' : call ? (progress.completed ? 'Report' : 'Take call') :
    solo ? (progress.due ? 'Recheck solo' : 'Go solo') : progress.due ? 'Recheck due' : progress.label;
  const open = () => {
    desk.search.last = item.id;
    if (call) desk.calls(call);
    else desk.open(job, solo);
  };
  return h('button', { class: 'fd-entry' + (progress.done || progress.completed ? ' done' : ''),
    type: 'button', 'data-result': item.id, onclick: open },
    h('b', { class: 'mono' }, item.id),
    h('span', {}, h('strong', {}, item.title),
      h('small', {}, job ? job.tool + '  /  ' + job.action : 'Dispatch  /  ' + call.caller)),
    h('em', { class: progress.active || progress.due ? 'due' : '' }, label),
    h('b', { 'aria-hidden': 'true' }, '→'));
}

export function catalog(desk, status, records, rail, list) {
  const state = desk.search ||= { query: '', filter: 'all' };
  const search = h('input', { id: 'fd-find', type: 'search', value: state.query, autocomplete: 'off',
    placeholder: 'DNS, show ip route, 2.3, F92…', oninput: refresh });
  const select = h('select', { 'aria-label': 'Filter field work', onchange: refresh },
    filters.map(([key, label]) => h('option', { value: key, selected: key === state.filter }, label)));
  const reset = button('Clear', restore, 'small ghost');
  const count = h('div', { class: 'fd-find-count', role: 'status' });
  const results = h('section', { class: 'fd-results glass', 'aria-label': 'Matching work', onkeydown: escape });
  function escape(e) {
    if (e.key === 'Escape' && !reset.disabled) {
      e.preventDefault();
      e.stopPropagation();
      restore();
    }
  }
  function restore() {
    search.value = '';
    select.value = 'all';
    refresh();
    search.focus();
  }
  function refresh() {
    state.query = search.value;
    state.filter = select.value;
    const show = !!state.query.trim() || state.filter !== 'all';
    rail.hidden = list.hidden = show;
    reset.disabled = results.hidden = !show;
    clear(results);
    clear(count);
    if (!show) return;
    const matches = findWork(state.query, state.filter, status, records);
    count.append(tag(matches.length + (matches.length === 1 ? ' match' : ' matches')));
    if (matches.length) results.append(...matches.map(m => entry(desk, m, status, records)));
    else results.append(h('p', {}, state.filter === 'due' ?
      'No matching rechecks. Finish a solo job and return at least 24 hours later.' :
      state.filter === 'solo' ? 'Try a guided job first. A fresh solo site follows each guided repair.' :
      'No matching work. Clear the filter or try a term, a command, an objective number or an order ID.'));
  }
  const form = h('form', { class: 'fd-find', role: 'search', 'aria-label': 'Field missions and dispatch',
    onsubmit: e => {
      e.preventDefault();
      if (results.childElementCount === 1) results.querySelector('button')?.click();
      else results.querySelector('button')?.focus();
    },
    onkeydown: escape,
  }, h('label', { for: 'fd-find' }, tag('Find field work')), search, select, reset, count);
  refresh();
  return [form, results];
}
