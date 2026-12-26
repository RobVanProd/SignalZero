import { h, clear } from './dom.js';
import { BENCH } from '../content/bench.js';

// The plan is available even on an unassisted ticket. It describes the
// required service, never the actual state of the switches or the server.
export function sitePlan(run, open) {
  return h('details', { class: 'bn-plan', open },
    h('summary', {}, 'Site plan  /  ' + run.v.name),
    h('dl', {}, ...run.lesson.plan(run.variant).map(([label, detail]) =>
      [h('dt', {}, label), h('dd', {}, detail)])));
}

const state = { pending: 'Pending', fail: 'Failed', stale: 'Retest', pass: 'Passed' };

export function showProof(run, list, shortcut) {
  if (shortcut) shortcut.hidden = !run.step?.proof || run.phase !== 'task';
  if (!list?.isConnected || !run.step?.proof) return;
  const rows = run.step.proof(run.ctx());
  const n = rows.filter(row => row.state === 'pass').length;
  const label = n + ' / ' + rows.length + ' passed';
  if (shortcut) shortcut.textContent = 'Checks  ·  ' + label;
  const key = JSON.stringify(rows);
  if (key === list.dataset.readings) return;
  list.dataset.readings = key;
  clear(list).append(h('strong', { class: 'eyebrow' }, 'Acceptance  /  ' + label),
    h('ol', {}, ...rows.map(r => h('li', { class: 'is-' + r.state },
      h('span', {}, h('b', {}, r.host), '  ·  ', r.label), h('em', {}, state[r.state]),
      r.detail && h('small', {}, r.detail)))));
}

export function roundReport(record, retry) {
  const { rounds, firstSolo, recheck, diagnosisRight, gaveUp } = record;
  const message = recheck ? 'Rechecked on a different site at least a day later.' : firstSolo ?
    'For a recheck, start a different site at least 24 hours after your first unaided diagnosis.' :
    'To record an unaided diagnosis, restore both services without Show me and select the correct pair of causes.';
  return h('section', { class: 'bn-rounds' }, h('h4', {}, 'Clinic record'),
    h('p', {}, diagnosisRight ? 'You identified both causes.' : 'Service is back. Review which causes matched the evidence.',
      gaveUp.includes('transfer') ? ' You used Show me.' : ' You worked without Show me.'),
    h('p', { class: 'small' }, message + ' Your written explanation is saved for reflection and is not graded.'),
    h('details', {}, h('summary', {}, 'Recent calls  /  ' + rounds.length),
      h('ul', { class: 'clean' }, ...rounds.slice().reverse().map(r =>
        h('li', {}, BENCH[r.site].name, '  ·  ', r.matched ? 'Both causes identified' : 'Review diagnosis', r.helped ? '  ·  Help used' : '')))),
    retry && h('div', { class: 'bn-actions' }, h('button', { class: 'btn', type: 'button', onclick: retry },
      'Another clinic  /  New faults')));
}
