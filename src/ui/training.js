import { h, overlay } from './dom.js';
import { sheet } from './forms.js';
import { compareReasoning, practiceExperiment } from './practice-experiment.js';
import { CALLS } from '../content/callouts.js';
import { nextCallSite } from '../game/callouts.js';
import { FOLLOW_UP } from '../content/training.js';
import { afterShift, routeProgress, suggestTopic, trainingSummary, trainingReceipt } from '../game/training.js';

function readField() {
  let receipts = null, warning = '';
  try {
    const book = document.szReliefBook;
    receipts = JSON.parse((book ? book.read() : window.localStorage.getItem('signalzero.relief.v1')) || 'null');
    if (book?.temporary) warning = 'Field progress is temporary. In Relief shift, save a progress file before closing or reloading this tab.';
    if (receipts !== null && (!Array.isArray(receipts) || receipts[0] !== 1 || !receipts[1] || typeof receipts[1] !== 'object')) {
      throw Error('Invalid receipt book');
    }
  } catch {
    receipts = null;
    warning = 'Field records unavailable. Save a progress file in Relief shift before leaving.';
  }
  return { receipts, warning };
}

function readTraining(app) {
  const { receipts, warning } = readField();
  const rows = routeProgress(app.courseInfo(), app.progress, receipts);
  return { rows, warning, chosen: suggestTopic(rows, app.progress.trainingTopic) };
}

function openFieldOrder(order, independent, after, note, returnTo) {
  const ev = new CustomEvent('sz-relief-order', {
    cancelable: true,
    detail: order ? { order, mode: independent ? 'solo' : 'guide', after, returnTo } : { board: true, after },
  });
  if (document.dispatchEvent(ev)) note.textContent = 'This copy lacks the workbench. Open the combined game to start ' + (order || 'Relief shift') + '.';
}

export function shiftPractice(app, results) {
  if (!app.courseOn) return null;
  const choice = afterShift(results, app.progress, readField().receipts);
  if (!choice) return null;
  const { result, reason } = choice;
  const { order } = FOLLOW_UP[result.id];
  const prompt = {
    due: 'Your first solo repair of ' + order + ' was at least a day ago. Try a fresh layout without the coach.',
    hints: 'You used hints here. Try the related job solo, then compare your evidence. Guided help is available.',
    guided: 'You finished the related job with help. Try it on your own at another site.',
    fresh: 'Use what you learned here on a different site. Gather evidence before making your first change.',
  }[reason];
  return incidentPractice(app, result, { prompt, reason });
}

export function incidentPractice(app, mission, recommendation = null) {
  const exercise = FOLLOW_UP[mission.id];
  if (!app.courseOn || !exercise) return null;
  const { order, title, ask, compare } = exercise;
  const note = h('p', { class: 'small muted', role: 'status' });
  const review = h('details', {}, h('summary', { style: { cursor: 'pointer' } }, 'Compare the two repairs'), h('p', {}, compare));
  function refresh(compareNow = false) {
    const { receipts, warning } = readField();
    const receipt = trainingReceipt(order, app.progress, receipts);
    const state = receipt?.later ? 'Repeated independently after a day.' : receipt?.first ? 'Independent repair on file.' :
      receipt?.closed ? 'Repaired. Try another layout solo.' : recommendation ? 'The completed shift stays on file.' :
        'Return to this report whenever you like. Your shift stays paused.';
    note.textContent = warning ? state + ' ' + warning : state;
    review.hidden = !receipt?.closed;
    if (compareNow && !review.hidden) {
      review.open = true;
      review.querySelector('summary').focus();
    }
  }
  refresh();
  const start = solo => h('button', {
    type: 'button', class: 'btn small', 'data-follow-up': order + (solo ? '-solo' : '-guide'),
    onclick: () => openFieldOrder(order, solo, refresh, note, 'Compare with ' + mission.id),
  }, (solo ? 'Solo' : 'Guided') + ' · ' + order);
  return h('div', { class: 'sideblock', style: { margin: '12px 0' },
    ...(recommendation && { 'data-shift-practice': recommendation.reason }) },
    h('h4', {}, recommendation ? 'Practice after ' + mission.id + ' · ' + mission.title : 'Try it at another site · ' + title),
    recommendation && h('p', {}, recommendation.prompt),
    recommendation && h('b', {}, order + ' · ' + title),
    h('p', {}, ask),
    h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '8px' } },
      recommendation ? [start(true), start(false)] : [start(false), start(true)]),
    note, review);
}

export function trainingOverview(app, open) {
  if (!app.courseOn || app.mode !== 'title') return null;
  const { rows, chosen, warning } = readTraining(app);
  const totals = trainingSummary(rows);
  const resume = chosen.due ? 'Repeat solo' : chosen.complete ? 'Review' : 'Practice';
  return h('div', { class: 'sideblock', 'data-training-summary': true },
    h('h4', {}, 'Practice sets · ' + totals.completed + ' / ' + rows.length + ' complete'),
    h('p', {}, totals.closed + ' / ' + totals.total + ' files repaired · ' + totals.independent +
      ' independently · ' + totals.delayed + ' repeated independently after a day'),
    warning ? h('p', { class: 'small', role: 'status' }, warning) : null,
    h('button', { type: 'button', class: 'btn primary small', 'data-resume-topic': chosen.topic.id,
      onclick: () => open(chosen.topic.id) }, resume + ' · ' + chosen.topic.id + ' · ' + chosen.topic.title),
    h('details', { style: { marginTop: '10px' } },
      h('summary', { style: { cursor: 'pointer' } }, 'Practice by objective'),
      h('p', { class: 'small' }, 'Each set includes a coached repair, a solo assignment and a course practical. A file can belong to several topics. The totals count each file once.'),
      h('div', { class: 'mgrid' }, rows.map(row =>
        h('button', { type: 'button', class: 'mtile' + (row.complete ? ' done' : ''),
          'data-train-topic': row.topic.id, onclick: () => open(row.topic.id) },
        h('span', { class: 'c' }, row.topic.id + (row.due ? ' · Repeat solo' : row.complete ? ' · Complete' : '')),
        h('span', { class: 't' }, row.part.title),
        h('span', { class: 's' }, row.done.filter(Boolean).length + '/3 tasks · ' +
          row.more.filter(item => item.closed).length + '/' + row.more.length + ' extra files repaired'))))));
}

export function trainingRoute(app, request = null) {
  if (!app.courseOn || app.mode !== 'title') return;
  const { rows, chosen, warning } = readTraining(app);
  const row = rows.find(r => r.topic.id === request) || chosen;
  const { topic, job, part, focus, solo, done, next } = row;
  const index = rows.indexOf(row);
  const button = (name, fn, cls = '', attrs = {}) => h('button', { type: 'button', class: 'btn ' + cls, onclick: fn, ...attrs }, name);
  const close = () => { ov.remove(); app.goHome(); };
  const change = id => { ov.remove(); trainingRoute(app, id); };
  const remember = () => { app.progress.trainingTopic = topic.id; app.saveProgress(); };
  const note = h('p', { role: 'status', class: 'muted small' }, warning);
  function launch(id, independent) {
    remember();
    if (id.startsWith('R')) {
      openFieldOrder(id, independent, () => change(topic.id), note, 'Continue practice set ' + topic.id);
      return;
    }
    const call = CALLS.find(c => c.id === id);
    const seed = nextCallSite(call, app.progress.callouts);
    ov.remove();
    app.startChallenge({ seed, faults: call.faults.length, call, guided: !independent, topic: topic.id });
  }
  const openStudy = (manual, exercise = topic.practical) => {
    remember();
    ov.remove();
    app.openExam(manual ? 'manual' : 'practical', manual ? { objective: topic.id } : { id: exercise }, { practiceSet: topic.id });
  };
  const picker = h('select', { 'aria-label': 'Network+ objective', style: { width: '100%', padding: '8px', font: 'inherit',
    background: 'var(--panel2)', color: 'var(--paper)', border: '1.5px solid var(--rule2)' },
    onchange: e => change(e.target.value) },
    rows.map(r => h('option', { value: r.topic.id, selected: r === row },
      r.topic.id + ' · ' + r.part.title + (r.due ? ' · Due' : r.complete ? ' · Done' : ''))));
  const routeTitle = id => id.startsWith('R') ? 'Relief shift' : 'Call desk';
  const status = (r, test) => r.later ? 'Repeated on another day' : r.first ? 'Independent repair' :
    r.closed ? (test ? 'Repaired · try independently' : 'Repaired') : (test ? 'No help · collect readings first' : 'Coach available');
  const tile = (n, title, instructions, start, file) => h('button', {
    type: 'button', class: 'mtile' + (done[n] ? ' done' : next === n ? ' set-next' : ''), 'data-training': file, onclick: start,
  }, h('span', { class: 'c' }, String(n + 1) + ' · ' + (done[n] ? 'ON FILE' : next === n ? 'NEXT' : 'OPEN')),
  h('span', { class: 't' }, title),
  h('span', { class: 'set-task' }, n === 2 ? job.title : topic.tasks[n]),
  h('span', { class: 's' }, instructions));
  const labs = part.jobs.filter(j => j.id !== topic.practical);
  const related = h('details', { style: { margin: '8px 0 0' } },
    h('summary', { style: { cursor: 'pointer', fontWeight: 'bold' } },
      'More practice for ' + topic.id + ' · ' + row.more.filter(r => r.closed).length + ' / ' + row.more.length + ' repaired'),
    h('p', { class: 'small' }, 'Pick a skill to work on. A guided attempt still lets you retry solo at a different site. These files keep their own records.'),
    row.more.map(item => {
      const { id, task } = item;
      const mixed = id.startsWith('R') && Number(id.slice(1)) % 5 === 0;
      const buttons = [false, true].map(independent => {
        const mode = independent ? 'Solo' : 'Guided';
        return button(mode, () => launch(id, independent), 'small', {
          'data-more': id + '-' + mode, 'aria-label': mode + ' · ' + id + ' · ' + task,
        });
      });
      return h('div', { style: { display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px',
        padding: '10px 0', borderTop: '1px solid var(--rule2)' } },
        h('div', { style: { flex: '1 1 260px', minWidth: 0 } },
          h('strong', {}, id + ' · ' + task),
          h('div', { class: 'muted small' }, (mixed ? 'Mixed call' : routeTitle(id)) + ' · ' + (item.closed ? status(item, false) : 'Open'))),
        buttons);
    }),
    labs.length ? h('p', { class: 'small' }, 'Other practicals in the course') : null,
    labs.map(j => button(j.title + (j.state === 'held' ? ' · Held' : j.state === 'once' ? ' · Passed once' : ''),
      () => openStudy(false, j.id), 'small', { 'data-lab': j.id })));
  const counts = rows.filter(r => r.complete).length;
  const extra = row.complete ? rows.slice(index + 1).find(r => !r.complete) || rows.find(r => !r.complete) : null;
  const card = sheet({ compact: true, form: 'practice', width: 920, eyebrow: 'Practice sets · Network+ ' + topic.id, title: topic.title,
    info: [['Topic', (index + 1) + ' / ' + rows.length], ['Tasks here', done.filter(Boolean).length + ' / 3'], ['Sets done', counts + ' / ' + rows.length]] }, [
    picker, h('p', {}, topic.lesson),
    practiceExperiment(topic, () => launch(topic.focus, false)),
    next === 1 ? h('div', { class: 'set-bridge' }, compareReasoning(topic)) : null,
    h('div', { class: 'mgrid' },
      tile(0, 'Guided · ' + topic.focus, routeTitle(topic.focus) + ' · ' + status(focus, false),
        () => launch(topic.focus, false), topic.focus),
      tile(1, 'Solo · ' + topic.solo, routeTitle(topic.solo) + ' · ' + status(solo, true),
        () => launch(topic.solo, true), topic.solo),
      tile(2, 'Practical', 'Course · ' + ({ new: 'Try it', seen: 'Try fresh numbers', once: 'Passed once', held: 'Held' }[job.state] || 'Open'),
        () => openStudy(false), topic.practical)),
    h('p', { class: 'small' }, row.due ? 'A day has passed since your independent repair. Take ' + topic.solo + ' solo again on a changed site.' :
      row.complete ? solo.later ? 'All three tasks and your delayed solo repair are on file.' :
        'All three tasks are on file. Come back after a day for a fresh solo site.' :
      next === 2 ? 'Both repairs are on file. Try the course practical without help.' :
      next === 1 ? 'Take ' + topic.solo + ' solo. Gather evidence before editing, protect the working services and test again after the repair.' :
      'Start with help. On the solo job, gather evidence before changing anything. Finish with an unaided course practical.'),
    h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '8px' } },
      button('Read ' + part.id, () => openStudy(true), 'small'),
      button('Retry ' + topic.focus + ' solo', () => launch(topic.focus, true), 'small'),
      button('Get help with ' + topic.solo, () => launch(topic.solo, false), 'small')),
    related, note,
    h('div', { class: 'set-shelves' },
      button('Call desk · 48 console cases', () => { ov.remove(); app.openCallDesk(); }, 'small', { 'data-call-desk': true }),
      button('Relief shift · 120 work orders', () => openFieldOrder(null, false, () => change(topic.id), note), 'small', { 'data-relief-launch': true }),
      button('Practice plan · ' + topic.id, () => { ov.remove(); app.showTitle(); app.openField('plan-' + topic.id); }, 'small', { 'data-open-plan': true })),
  ], [
    button('Title screen', close),
    index > 0 ? button('Previous topic', () => change(rows[index - 1].topic.id)) : null,
    extra ? button('Next open topic · ' + extra.topic.id, () => change(extra.topic.id), 'primary') :
      index + 1 < rows.length ? button('Next topic', () => change(rows[index + 1].topic.id)) : null,
    chosen !== row && !extra ? button('Recommended · ' + chosen.topic.id, () => change(chosen.topic.id), 'primary') : null,
  ]);
  app.hideTitle();
  const ov = overlay(card, { onClose: close, dismissable: false });
}
