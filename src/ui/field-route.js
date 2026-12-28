import { h, clear } from './dom.js';
import { tag, button, letterhead, buttons } from './field-instruments.js';
import { primerFor } from '../field/index.js';
import { MISSIONS } from '../content/missions.js';
import { LESSONS } from '../content/lessons.js';
import { PROGRESS_KEY } from '../game/progress.js';
import { LESSON_KEY } from '../game/store.js';
import { lessonLibrary } from './lesson-library.js';
import { WORKSHOPS, workshopFor } from '../field/workshops.js';

// A console walkthrough is optional, even for a first visit. A particular
// instrument can borrow the bench and get the learner back to this order.
const available = desk => desk.host.room || desk.host.lessons;
export function labLink(desk) {
  const ids = WORKSHOPS[desk.m.id];
  if (!available(desk) || !ids) return null;
  const saved = desk.store.load(LESSON_KEY);
  return buttons(...LESSONS.filter(l => ids.includes(l.id)).map(lesson => {
    const index = saved?.[lesson.id]?.i;
    const action = index == null ? 'Try' : index < lesson.steps.length ? 'Resume' : 'Replay';
    return button(action + ' console lab  /  ' + lesson.title,
      () => desk.exit('district', { id: lesson.id, origin: desk.m.id, stage: desk.fromRoute }),
      'small ghost', { 'data-lab': lesson.id });
  }));
}

export function workshopNote(desk, route, stage, closure = false) {
  if (!available(desk) || desk.volatile.size || desk.warning) return null;
  const item = workshopFor(route,desk.store.load(PROGRESS_KEY),desk.store.load(LESSON_KEY),desk.host.room);
  if (!item) return null;
  const { lesson, incident, id, reason, step } = item;
  // A receipt only suggests the lab or call associated with this job.
  if (closure && (incident ? primerFor(id)?.id !== desk.m.id : !WORKSHOPS[desk.m.id]?.includes(id))) return null;
  const action = incident ? 'Practice' : step === 'transfer' ? 'Recheck' : step === 'resume' ? 'Resume' : 'Try';
  const label = action + '  /  ' + id + ' · ' + (lesson || incident).title;
  const type = incident ? 'Night shift practice' : step === 'resume' ? 'Unfinished lesson' :
    step === 'transfer' ? 'Different site' : 'Console lesson  ·  About ' + lesson.minutes + ' min';
  return h('aside', { class:'rt-workshop' }, tag(type),
    h('p', {}, reason),
    buttons(button(label, () => desk.exit('district',{ id, stage:stage(), startAt:step === 'transfer' ? step : null }),
      'small', { 'data-workshop': id })));
}

function practice(desk, progress, stage) {
  if (!available(desk)) return null;
  const saved = desk.store.load(LESSON_KEY, {});
  const start = (id, startAt) => desk.exit('district', { id, stage: stage(), startAt });
  return h('aside', {},
    button('Jump to field jobs ↓', () => {
      const list = desk.scroll.querySelector('.rt-list');
      list.querySelector('h3').focus({ preventScroll: true });
      list.scrollIntoView({ block:'start' });
    }, 'small ghost rt-jump'),
    tag('Practice lessons  /  Live consoles'),
    lessonLibrary(saved, progress?.lessons, start, true));
}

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
      'To practice on a separate copy of the district, leave the current session and choose Training route on the title screen.'),
    ...incidents.map(m => {
      const title = m.id + '  /  ' + m.title + (done(m) ? '  ·  Solved' : '');
      return h('div', {}, tag('After ' + primerFor(m.id).id), desk.host.room ?
        button(title, () => desk.exit('district', { id: m.id, stage: stage.index }), 'small ghost', { 'data-room': m.id }) :
        h('span', {}, title));
    }));
}

export function trainingRoute(desk, route, requested) {
  const { stages, next, fresh, overdue } = route;
  const progress = desk.store.load(PROGRESS_KEY);
  let selected;
  const pick = h('nav', { class: 'fd-rail rt-nav', 'aria-label': 'Training stages' });
  const stageLabel = h('div',{class:'rt-stage-label','aria-live':'polite'});
  const list = h('section', { class: 'glass rt-list', 'aria-label': 'Training route' });
  function select(index, scroll = false) {
    selected = index;
    const stage = stages[index];
    stageLabel.textContent = 'Stage ' + (index+1) + '  /  ' + stage.name + '  ·  ' + (stage.solo+stage.calls)+'/'+stage.steps.length;
    [...pick.children].forEach((b,i) => b.setAttribute('aria-pressed', String(index === i)));
    const head = h('div', { class: 'fd-led' },
      tag('Stage ' + (index + 1) + '   /   ' + stage.solo + ' solo  ·  ' + stage.calls + (stage.calls === 1 ? ' call closed' : ' calls closed')),
      h('h3', {tabindex:-1}, stage.name), h('p', {}, stage.goal),
      button('Choose stage ↑',()=>{pick.children[index].focus({preventScroll:true});desk.scroll.scrollTop=0;},'small ghost rt-up'),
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
    if (scroll && matchMedia('(max-width: 760px), (max-height: 669px)').matches) {
      head.querySelector('h3').focus({preventScroll:true});
      list.scrollIntoView({ block: 'start' });
    }
    else if (scroll) desk.scroll.scrollTop = 0;
  }
  for (const s of stages) pick.append(h('button', { type: 'button', onclick: () => select(s.index, true),
    'aria-label':'Stage '+(s.index+1)+' · '+s.name+' · '+(s.solo+s.calls)+' of '+s.steps.length },
    h('span', {}, '0' + (s.index + 1)), h('b',{},s.name), h('small', {}, s.solo + s.calls, '/', s.steps.length)));
  const complete = !fresh;
  const intro = h('section', { class: 'slip canary holes rt-intro' }, letterhead('field'),
    h('h2', {}, 'Training route'),
    h('p', {}, 'Follow a working example, try a guided repair, then take a new site solo. After three related jobs, choose the tests on a dispatch call.'),
    h('aside', {}, tag(complete ? 'All stages complete  /  Keep practicing' : 'Next  /  ' + stages[next.index].name),
      h('p', {}, next.purpose), buttons(nextTask(desk, next)),
      fresh && fresh.id !== next.id && buttons(button('New work  /  ' + fresh.id + ' · ' + fresh.title, () => desk.take(fresh), 'small ghost'))),
    workshopNote(desk, route, () => selected),
    h('p', { class: 'fd-sub' }, overdue.length ? overdue.length + ' solo rechecks due. Each uses a changed site.' :
      'Pick any step. Return after 24 hours for a different solo site. Night incidents and course records stay separate.'),
    practice(desk, progress, () => selected),
    desk.host.room && buttons(button('Practice sets by objective', () => desk.exit('sets'), 'small ghost', { 'data-sets': true })));
  select(stages[requested] ? Number(requested) : next.index);
  return h('div', { class: 'rt-route' }, pick, stageLabel,
    h('div', { class: 'fp-layout rt-layout' }, h('div', { class: 'fp-left' }, intro), list));
}
