import { h, clear } from './dom.js';
import { tag, button, letterhead, buttons } from './field-instruments.js';
import { primerFor } from '../field/index.js';
import { MISSIONS } from '../content/missions.js';
import { LESSONS } from '../content/lessons.js';
import { PROGRESS_KEY } from '../game/progress.js';

export function nextTask(desk, step, cls = 'primary') {
  return button(step.label + '  /  ' + step.id + '  ·  ' + step.title + ' →',
    () => desk.take(step), cls, { 'data-take': step.id });
}

// A practice replay has the same progress rules as one opened from the
// existing course. It cannot replace the player's live campaign.
function district(desk, stage, progress) {
  const incidents = MISSIONS.filter(m => stage.steps.some(t => t.job && primerFor(m.id)?.id === t.id));
  const done = m => !!progress?.missions?.[m.id]?.completions;
  return h('details', { class: 'rt-night' },
    h('summary', {}, 'Night shift practice  ·  ' + incidents.filter(done).length + ' / ' + incidents.length + ' solved'),
    h('p', {}, desk.host.room ? 'Try an incident on a separate copy of the district. Your saved shift stays in place.' :
      'For a separate copy of a night incident, open this route from Field missions on the main title screen in a browser with WebGL.'),
    ...incidents.map(m => {
      const title = m.id + '  /  ' + m.title + (done(m) ? '  ·  Solved' : '');
      return h('div', {}, tag('After ' + primerFor(m.id).id), desk.host.room ?
        button(title, () => desk.exit('district', { id: m.id, stage: stage.index }), 'small ghost', { 'data-room': m.id }) :
        h('span', {}, title));
    }));
}

export function trainingRoute(desk, { stages, next, fresh, overdue }, requested) {
  const progress = desk.store.load(PROGRESS_KEY);
  let selected;
  const pick = h('nav', { class: 'fd-rail rt-nav', 'aria-label': 'Training stages' });
  const list = h('section', { class: 'glass rt-list', 'aria-label': 'Training route' });
  function select(index, scroll = false) {
    selected = index;
    const stage = stages[index];
    [...pick.children].forEach((b,i) => b.setAttribute('aria-pressed', String(index === i)));
    const head = h('div', { class: 'fd-led' },
      tag('Stage ' + (index + 1) + '   /   ' + stage.solo + ' solo  ·  ' + stage.calls + (stage.calls === 1 ? ' call closed' : ' calls closed')),
      h('h3', {}, stage.name), h('p', {}, stage.goal),
      district(desk, stage, progress));
    const rows = stage.steps.map(t => {
      const state = t.active ? 'Resume' : t.due ? 'Recheck' : t.job ? t.state : t.done ? 'Report' : 'Take call';
      return h('button', { type: 'button', onclick: () => desk.take(t), 'data-route': t.id,
        class: 'fd-entry' + (t.done ? ' done' : '') + (t.call ? ' rt-call' : ''), 'aria-current': next.id === t.id ? 'step' : 'false' },
        h('b', { class: 'mono' }, t.id), h('span', {},
          h('strong', {}, (t.call ? 'Dispatch  /  ' : '') + t.title),
          h('small', {}, t.job ? t.job.action : 'Combine ' + t.call.stations.map(s => s.field).join(' · '))),
        h('em', { class: t.active || t.due ? 'due' : '' }, state));
    });
    clear(list).append(head, ...rows);
    if (scroll && matchMedia('(max-width: 760px), (max-height: 669px)').matches) list.scrollIntoView({ block: 'start' });
    else if (scroll) desk.scroll.scrollTop = 0;
  }
  for (const s of stages) pick.append(h('button', { type: 'button', onclick: () => select(s.index, true) },
    h('span', {}, '0' + (s.index + 1)), s.name, h('small', {}, s.solo + s.calls, '/', s.steps.length)));
  const complete = !fresh;
  const intro = h('section', { class: 'slip canary holes rt-intro' }, letterhead('field'),
    h('h2', {}, 'Training route'),
    h('p', {}, 'Start with an example. Try the guided repair, then a new site solo. After three related solo jobs, answer a call where you choose what to test.'),
    h('aside', {}, tag(complete ? 'All stages complete  /  Keep practicing' : 'Next  /  ' + stages[next.index].name),
      h('p', {}, next.purpose), buttons(nextTask(desk, next)),
      fresh && fresh.id !== next.id && buttons(button('New work  /  ' + fresh.id + ' · ' + fresh.title, () => desk.take(fresh), 'small ghost'))),
    h('p', { class: 'fd-sub' }, overdue.length ? overdue.length + ' solo rechecks due. Each uses a changed site.' :
      'Pick any step. Return after 24 hours for a different solo site. Night incidents and course records stay separate.'),
    (desk.host.room || desk.host.lessons) && h('aside', {}, tag('Practice lessons  /  Live consoles'),
      buttons(...LESSONS.map((L, i) => button((progress?.lessons?.[L.id] ? 'Replay' : 'Start') +
        ' Lesson ' + (i + 1) + ' · ' + ['Next hop','DHCP','DNS'][i],
        () => desk.exit('district', { id: L.id, stage: selected }), 'small', { 'data-lesson': L.id })))));
  select(stages[requested] ? Number(requested) : next.index);
  return h('div', { class: 'fp-layout rt-layout' }, h('div', { class: 'fp-left' }, intro, pick), list);
}
