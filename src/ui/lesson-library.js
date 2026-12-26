// The same index is available to a room player and at the day desk.
// A final-case button is an explicit alternative to repeating a full lab.
import { h, clear } from './dom.js';
import { lessonIndex } from '../game/lesson-index.js';

export function lessonLibrary(saved, records, start, compact = false) {
  const search = h('input', { type: 'search', 'aria-label': 'Find a console lesson',
    placeholder: compact ? 'DNS, ping, 2.3, M01…' : 'DNS, show ip route, 2.3, M01…', autocomplete: 'off', oninput: render });
  const filter = h('select', { 'aria-label': 'Filter console lessons', onchange: render },
    [['all','All lessons'],['new','New'],['active','In progress'],['solo','Try solo'],['due','Recheck due']]
      .map(([id, text]) => h('option', { value: id }, text)));
  const reset = h('button', { type: 'button', class: 'btn small ghost', onclick: restore }, 'Clear');
  const status = h('div', { class: 'll-status', role: 'status' });
  const list = h('div', { class: 'lesson-list' });
  const root = h('section', { class: 'll-index' + (compact ? ' ll-compact' : ''), 'aria-label': 'Console lessons',
    onkeydown: e => {
      if (e.key === 'Escape' && !reset.disabled) {
        e.preventDefault();
        e.stopPropagation();
        restore();
      }
    } },
    h('div', { class: 'll-filter' }, search, filter, reset), status, list);

  function restore() {
    search.value = '';
    filter.value = 'all';
    render();
    search.focus();
  }

  function item({ lesson:l, record, resume, step, done, repeat, due }) {
    const action = resume ? 'Resume' : done ? 'Replay' : 'Start';
    const label = action + ' Lesson ' + Number(l.id.slice(1)) + ' · ' + l.short;
    const open = h('button', { type: 'button', class: compact ? 'btn small' : 'mtile' + (done ? ' done' : ''),
      'data-lesson': l.id, 'aria-label': compact ? label : null, title: l.subtitle, onclick: () => start(l.id) },
      compact ? [h('span', {}, l.id.slice(1), ' · ', l.short), action !== 'Start' && h('small', {}, action)] :
        [h('span', { class: 'c' }, l.id, '  /  ', resume ? 'Resume step ' + (step+1) : action, '  ·  ~', l.minutes, ' min'),
          h('span', { class: 't' }, l.title), h('span', { class: 's' }, l.subtitle)]);
    const repeatLabel = l.id === 'L07' ? 'New clinic' : 'Final case';
    const state = record?.recheck ? 'Rechecked' : due ? 'Recheck due' : record?.firstSolo ? 'Solo' : 'Try solo';
    return h('div', { class: 'll-card' }, open,
      repeat && h('button', { type: 'button', class: 'btn small ll-repeat' + (due ? ' primary' : ' ghost'),
        'data-repeat': l.id, 'aria-label': repeatLabel + ' · ' + l.id + ' · ' + l.short + ' · ' + state,
        onclick: () => start(l.id, 'transfer') }, repeatLabel, h('small', {}, state)));
  }

  function render() {
    const units = lessonIndex(saved, records, search.value, filter.value);
    const rows = units.flatMap(u => u.rows);
    reset.disabled = !search.value && filter.value === 'all';
    status.textContent = !rows.length ? 'No matches. Try a command, incident number or objective.' :
      !reset.disabled ? (rows.length + (rows.length === 1 ? ' lesson' : ' lessons') + ' found') :
      rows.filter(r => r.done).length + ' / ' + rows.length + ' complete  ·  ' +
      rows.filter(r => r.record?.firstSolo).length + ' solo  ·  ' + rows.filter(r => r.due).length + ' due';
    clear(list);
    if (rows.some(r => r.repeat)) list.append(h('p', { class: 'll-tip' },
      'Final case skips to a new ticket. Diagnose it without Show me. Recheck on a different site at least 24 hours later.'));
    for (const unit of units) {
      list.append(h('section', { class: 'll-unit' },
        h('div', { class: 'll-head' }, h('h3', {}, String(unit.number).padStart(2,'0') + '  /  ' + unit.title),
          h('span', { class: 'mono', 'aria-label': unit.done + ' of ' + unit.ids.length + ' complete' }, unit.done + '/' + unit.ids.length)),
        h('p', {}, unit.goal),
        h('div', { class: compact ? 'rt-labs' : 'll-labs' }, unit.rows.map(item))));
    }
  }
  render();
  return root;
}
