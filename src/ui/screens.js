// Menus and cards: title, work order, incident report, record of practice, archive, Night Shift, field guide,
// settings, about, pause, and the in-world dialogs (phone, CCTV, rogue device).
// Forms (sheet) carry what people wrote; panels (glass) are the game's own controls and what devices say.
import { incidentPractice, trainingOverview } from './training.js';
import { engineerButton } from './challenge-help.js';
import { h, clear, overlay, ask, fmtDuration, segments } from './dom.js';
import { icon } from './icons.js';
import { receipt,caseNotes,relief } from './report.js';
import { sheet, stamp, skyline, lightMark, paperMark, formName } from './forms.js';
import { FIELD_MISSIONS, fieldMission, primerFor } from '../field/index.js';
import { fieldRecord } from './field.js';
import { lessonLibrary } from './lesson-library.js';
import { latestWorkshop } from '../field/workshops.js';
import { cityLine } from '../exam/skyline.js';
import { PLACE, DISTRICT_IDS, districtStates } from '../brand/halden.js';
import { MISSIONS, ACTS } from '../content/missions.js';
import { OBJECTIVES, DOMAINS } from '../content/objectives.js';
import { CHALLENGE_TOPICS, ALL_FAULTS } from '../content/challenges.js';
import { REVIEWS } from '../content/challenge-review.js';
import { evidence, recommend, TRANSFER_LABS } from '../game/progress.js';
import { shiftMinutes } from '../game/playtest.js';
import { LESSONS } from '../content/lessons.js';
import { inlineClass } from '../engine/plant.js';
import { FIELD_NOTES } from '../content/shift-coach.js';
import { BRIEF_CHECKS, briefChoices } from '../content/brief-checks.js';
import { compareButton } from './working-example.js';
import { COACH } from '../content/coach.js';
import { wallClock } from '../engine/engine.js';
import { objective as pageOf } from '../exam/syllabus.js';

const objTitle = id => OBJECTIVES.find(o => o.id === id)?.title || '';
const objShort = id => objTitle(id).split(' (')[0];
const num = m => m.id.slice(1);
/** The coached incidents in words, including consecutive ranges. */
const COACHED = Object.keys(COACH).map(k => Number(k.slice(1))).sort((a, b) => a - b)
  .reduce((runs, n) => { const r = runs[runs.length - 1]; if (r && n === r[1] + 1) r[1] = n; else runs.push([n, n]); return runs; }, [])
  .flatMap(([a, b]) => (b - a > 1 ? [`${a}–${b}`] : a === b ? [a] : [a, b])).join(', ').replace(/, ([^,]*)$/, ' and $1');
const plural = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
export const clockText = t => { const w = wallClock(t); return `${String(w.hh).padStart(2, '0')}:${String(w.mm).padStart(2, '0')}`; };
/** The pages of the exam course behind these objectives, where the course is part of the game. */
const pagesFor = (app, ids) => (app.courseOn ? h('p', { class: 'pages' }, 'In the exam course: ', ids.map((id, i) => [i ? ' · ' : '', h('button', { class: 'linkish', type: 'button', onclick: () => app.openExam('manual', { objective: id }) }, `${id} ${pageOf(id).title}`)])) : null);
const objectiveTags = (ids, after = '') => h('div', { class: 'tags' }, ids.map(o => h('span', { class: 'tag', title: objTitle(o) }, h('b', {}, o), ' ', after || objShort(o))));

/** The name. The line runs in from the left, is cut by the two strokes, and carries on as far as the city is lit. */
export function logo(tag = 'div') {
  return h(tag, { class: 'logo', role: tag === 'h1' ? null : 'img', 'aria-label': 'SIGNAL//ZERO' }, h('span', { class: 'a', 'aria-hidden': 'true' }, 'SIGNAL'), h('em', { 'aria-hidden': 'true' }, h('i'), h('i')), h('span', { class: 'b', 'aria-hidden': 'true' }, 'ZERO'));
}

export function titleScreen(app) {
  const save = app.saveInfo();
  const L = LESSONS[0];
  const lesson = app.lessonLabel(L.id);
  const lessonDone = !!app.progress.lessons?.[L.id];
  const course = app.courseInfo();
  const field = course && fieldRecord(app.store);
  const labs = course && app.lessonSaves();
  const last = labs && latestWorkshop(labs);
  const learning = course && (lessonDone || field.done || field.active || Object.keys(app.progress.lessons || {}).length);
  const item = (label, sub, onclick, cls = '') => h('button', { class: `btn ${cls}`, onclick }, label, sub ? h('small', {}, sub) : null);
  const openLesson = () => app.openLesson(L.id);
  const lead = save?.done ? 'finished' : save ? 'campaign' : last && last !== L ? 'workshop' :
    last === L ? 'lesson' : learning ? 'route' : lessonDone ? 'begin' : 'lesson';

  // One thing to do next, written on a form; everything else is a quiet list beside it.
  const stubs = {
    workshop: () => [last.code, last.title, ['Step ' + (labs[last.id].i + 1) + ' of ' + last.steps.length + '. ' +
      last.steps[labs[last.id].i].title + '. Your practice network is separate from the night shift.'], null,
      h('button', { class: 'btn primary', onclick: () => app.openLesson(last.id) }, 'Resume the lesson', icon('go'))],
    route: () => [formName('field'), 'Training route', [field.active ? 'A saved draft is waiting. Check the readings and finish the repair.' :
      field.done ? field.done + ' field jobs closed, ' + field.solo + ' solo. Pick up the next job or return for a recheck.' :
      'Take a guided job at the clinic. Repair the cable, prove the link works, then try another building solo.'], null,
      h('button', { class: 'btn primary', onclick: () => app.openField('route') }, 'Continue training', icon('go'))],
    campaign: () => [formName('workOrder'), save.mission.title, [`Incident ${num(save.mission)} of ${MISSIONS.length}. The shift clock stopped at ${clockText(save.t)}.`], skyline(save.states),
      h('button', { class: 'btn primary', onclick: () => app.continueCampaign() }, 'Continue night shift', icon('go'))],
    finished: () => [formName('shift'), 'The city is back online', [`All ${MISSIONS.length} incidents of this shift are closed. The clock stopped at ${clockText(save.t)}.`], skyline(save.states),
      h('button', { class: 'btn primary', onclick: () => app.continueCampaign() }, 'Read the shift report', icon('go'))],
    begin: () => [formName('workOrder'), MISSIONS[0].title, [`You know the next hop. Tonight's shift has ${MISSIONS.length} incidents, and the first one is a cable.`], null,
      h('button', { class: 'btn primary', onclick: () => app.newCampaign() }, 'Begin night shift', icon('go'))],
    lesson: () => ['Apprenticeship · Lesson 1', L.title, ['Start here. See a working network from the inside before you repair a broken one. About 25 minutes, with real Linux commands.'], null,
      h('button', { class: 'btn primary apprentice', onclick: openLesson }, lesson ? 'Continue the lesson' : 'Start the lesson', icon('go'))],
  };
  const [form, title, text, strip, go] = stubs[lead]();
  const stub = (label, form, title, strip, text, go, cls = '') => h('section', { class: `stub sheet holes ${cls}`, 'aria-label': label }, h('div', { class: 'fh' }, h('span', { class: 'org' }, paperMark(16), form)), h('h2', {}, title), strip, text.map(t => h('p', {}, t)), go);
  const points = course?.all.reduce((a, o) => a + o.total, 0);
  const held = course?.all.reduce((a, o) => a + o.n.held, 0);
  const el = h('div', { id: 'title' },
    h('header', {},
      h('div', { class: 'tt-top' }, lightMark(26), h('span', {}, PLACE.org), h('span', {}, app.desk ? 'Network desk · 2D' : 'Network operations simulator')),
      h('div', { style: { height: 'clamp(10px,3.4vh,44px)' } }), logo('h1'),
      h('p', { class: 'lede' }, DISTRICT_IDS.every(k => save?.states[k] === 'ok')
        ? 'The whole city is lit, and you can say why it works. Every district depends on a service you repaired and proved.'
        : app.desk ? 'Half the city is dark and you are the only engineer on shift. Pick a station to use its console. Find the fault, prove the repair and watch the districts light up.'
        : 'Half the city is dark and you are the only engineer on shift. Find the fault from evidence, fix it, and prove it works. Every district you can see from this window is lit by a service you keep alive.')),
    h('main', { class: `tt-act ${course ? 'two' : ''}` },
      stub('Next', form, title, strip, text, go),
      course ? stub('Exam course', formName('qualification'), 'Network+ course', h('div', { html: cityLine(course.all) }),
        [course.started ? `${held} of ${points} points held.${course.paper ? ' A mock exam is waiting for you.' : course.waiting ? ` ${plural(course.waiting, 'question')} came back.` : ''}` : `All ${course.all.length} objectives of the N10-009 exam, in ${points} points. Read, answer, set it up, and take a mock exam.`],
        h('button', { class: 'btn', onclick: () => app.openExam() }, course.started ? 'Continue the course' : 'Open the course', icon('go')), 'course') : null,
      h('nav', { class: 'tt-menu', 'aria-label': 'Menu' },
        course && lead !== 'route' && item('Training route', 'guided sequence', () => app.openField('route')),
        lead === 'begin' ? null : item(save ? 'New campaign' : 'Begin night shift', plural(MISSIONS.length, 'incident'), () => app.newCampaign()),
        lead === 'lesson' ? null : item('Lesson 1: Next hop', lesson || 'see it working first', openLesson, 'apprentice'),
        course && item('Practice lessons', LESSONS.length + ' live console labs', () => lessonList(app)),
        field && item('Field missions', field.due ? field.due + ' rechecks due' : field.done ? field.done + ' closed · ' + field.solo + ' solo' : FIELD_MISSIONS.length + ' guided or solo', () => app.openField()),
        course && item('Practice sets', '48 calls · 120 work orders', () => app.openPracticeSet(), 'practice-sets'),
        item('Incident replay', 'any solved incident', () => app.openMissionSelect()),
        item('Night Shift challenge', 'randomized, unguided', () => app.openChallengeSetup()),
        item('Skill evidence', 'what you have shown', () => app.openSkills()),
        item('Settings', '', () => app.openSettings()))),
    h('footer', { class: 'title-foot' }, 'Unofficial training game. Not affiliated with or endorsed by CompTIA or Cisco. Network+ is a trademark of CompTIA. Device shells imitate real output formats but are a bounded simulation. ', h('button', { onclick: () => app.openAbout() }, 'About the simulation: what is and is not real')));
  document.getElementById('ui').append(el);
  return el;
}

function radioCheck(app, id) {
  const item = BRIEF_CHECKS[id];
  const response = h('div', { class: 'radio-answer', role: 'status', 'aria-atomic': 'true' });
  const choices = briefChoices(id, app.progress.missions?.[id]?.completions || 0);
  const replies = choices.map(label => h('button', { type: 'button', 'aria-pressed': 'false', onclick: e => {
    for (const b of replies) b.setAttribute('aria-pressed', String(b === e.currentTarget));
    clear(response).append(h('b', {}, label === item.right ? 'That fits. ' : 'Check that assumption. '), item.why,
      h('p', {}, h('b', {}, 'Try it  /  '), item.tryIt));
    response.scrollIntoView({ block: 'nearest' });
  } }, label));
  return h('div', { class: 'radio-check' },
    h('div', { class: 'radio-replies', role: 'group', 'aria-label': 'Radio check · predict before you start' }, replies),
    response);
}

function lessonList(app) {
  const back = () => ov.remove();
  const card = sheet({ form: 'drill', eyebrow: 'Apprenticeship', title: 'Practice lessons', width: 870 }, [
    h('p', {}, 'Begin with Lesson 1. Follow the traffic, try a change and apply it on a new call. Pick any unit or search by command, objective or incident. Each lesson saves your place.'),
    lessonLibrary(app.lessonSaves(), app.progress.lessons, (id,startAt) => {
      back();
      app.openLesson(id, { startAt });
    }),
  ], h('button', { class: 'btn', onclick: back }, 'Back'));
  const ov = overlay(card, { onClose: back });
}

export function briefing(app, m, onGo) {
  const primer = app.courseOn && primerFor(m.id);
  const related = LESSONS.filter(L => L.prepares.includes(m.id) && (app.courseOn || (L.id === 'L01' && !app.progress.lessons?.[L.id])));
  const states = districtStates(app.eng.s);
  const dark = app.eng.s.flows.filter(f => !app.eng.s.flowState[f.id]?.ok).length;
  const teach = app.coach.active && h('div', { class: 'hintbox coachbrief' },
    h('b', {}, 'BEFORE YOU START  /  '), FIELD_NOTES[m.id],
    app.courseOn && radioCheck(app, m.id),
    app.courseOn && compareButton(app,m),
    h('p', { class: 'small' }, app.desk ?
      `Follow NEXT STEP on your work order for ${app.coach.steps.length} steps. Select the highlighted station to open it. You can turn coaching off in Settings.` :
      `Follow the orange marker and NEXT STEP for ${app.coach.steps.length} steps. You can turn coaching off in Settings.`));
  const card = sheet({
    form: 'workOrder', tone: 'canary', eyebrow: ACTS[m.act].title, title: m.title, side: skyline(states),
    info: [['Incident', `${num(m)} / ${MISSIONS.length}`], ['Area', m.code], ['Opened', clockText(app.eng.s.t)], ['Services down', String(dark)]],
  }, [
    h('p', { class: 'brief' }, m.brief),
    h('h4', {}, 'Your task'), h('p', {}, m.task),
    app.courseOn && teach,
    h('h4', {}, 'How you win'), h('ul', { class: 'clean' }, m.goals.map(g => h('li', {}, g.label)), (m.constraints || []).map(c => h('li', { class: 'muted' }, `Without breaking: ${c.label}`))),
    related.length && app.courseOn ? h('div', { class: 'hintbox' }, h('b', {}, 'Need a walkthrough? '),
      'Try a separate practice network. This call stays paused. ',
      related.map((L, i) => [i ? ' · ' : '', h('button', { type: 'button', class: 'linkish', 'data-lesson': L.id,
        onclick: () => app.openLesson(L.id, { briefing: true }) }, L.code.split('· ')[1] + ' / ' + L.title + (app.progress.lessons?.[L.id] ? ' · Review' : ''))])) :
      related.length ? h('div', { class: 'hintbox' }, 'New to this? Lesson 1 on the title screen covers the next hop. You can play this incident at any time.') : null,
    !app.courseOn && teach,
    h('p', { class: 'muted small' }, 'The simulator checks real behavior (does traffic actually flow?), not a specific command. Any correct fix works. After the fix you must verify it from where users are.'),
    primer && h('p', { class: 'pages' }, 'Practice first · ', h('button', { class: 'linkish', type: 'button', onclick: () => app.openField(primer.id) }, primer.tool + '  /  ' + primer.title), '  ·  Your shift stays paused.'),
    objectiveTags(m.objectives),
  ], h('button', { class: 'btn primary', onclick: () => { ov.remove(); onGo(); } }, 'Start incident', icon('go')));
  const ov = overlay(card, { dismissable: false });
  return ov;
}

export function debrief(app, m, res, { onNext, onReplay, last, next }) {
  const r = res.result;
  const o = r.outcome;
  const card = sheet({
    form: 'report', tone:'case-report', width: 880, eyebrow: `INCIDENT ${num(m)} RESOLVED · ${m.code}`, title: m.title, side: skyline(districtStates(app.eng.s)),
    stamp: stamp('RESOLVED', `INC ${num(m)} · ${clockText(app.eng.s.t)}`),
    info: [['Time to restore', fmtDuration(r.simSeconds)], ['Commands', String(r.commands)], ['Changes', String(r.changes)], ['Hints', String(r.hints)]],
  }, [
    o ? h('div', { class: 'sideblock', style: { margin: '4px 0 8px' } },
      h('div', { class: 'eyebrow' }, 'Your intervention'), h('p', {}, h('b', {}, o.method), o.outage !== undefined && o.outage !== null ? ` · aftershock outage: ${o.outage === 0 ? 'none' : fmtDuration(o.outage)}` : ''),
      o.compare ? h('table', { class: 'table compare' }, h('thead', {}, h('tr', {}, h('th', {}, 'Option'), h('th', {}, 'Outage when a riser fails'), h('th', {}, 'Redundancy'))), h('tbody', {}, o.compare.map(c => h('tr', { class: c.you ? 'you' : '' }, h('td', {}, c.option, c.you ? h('span', { class: 'vh' }, ' (your choice)') : null), h('td', {}, c.outage), h('td', {}, c.redundancy))))) : null) : null,
    app.courseOn && receipt(m,r),
    app.courseOn && relief(m,r),
    caseNotes(m),
    incidentPractice(app, m),
    r.changeList?.length ? h('details', {}, h('summary', {}, `Your ${plural(r.changeList.length, 'change')}`), h('ul', { class: 'clean mono small' }, r.changeList.map(c => h('li', {}, c)))) : null,
    objectiveTags(m.objectives, 'guided evidence'), pagesFor(app, m.objectives),
  ], [h('button', { class: 'btn ghost', onclick: () => { ov.remove(); onReplay(); } }, 'Replay incident'),
    h('button', { class: 'btn primary', onclick: () => { ov.remove(); onNext(); } }, next || (last ? 'Finish the shift' : 'Next incident'), icon('go'))]);
  const ov = overlay(card, { dismissable: false });
  return ov;
}

export function shiftComplete(app, results) {
  const total = results.reduce((a, r) => a + r.reputation, 0);
  const t = clockText(app.eng.s.t);
  const card = sheet({
    form: 'shift', eyebrow: `SHIFT COMPLETE · ${t}`, title: 'The city is back online', side: skyline(districtStates(app.eng.s)), stamp: stamp('SHIFT END', `${t} · DISTRICT 04`),
    info: [['Incidents', String(results.length)], ['Reputation', String(total)], ['Hints', String(results.reduce((a, r) => a + r.hints, 0))]],
  }, [
    h('p', {}, `${plural(results.length, 'incident')} resolved. That is guided practice: the incidents were scripted and hints were available.`),
    h('p', {}, 'The next step is the one that matters for real skill: Night Shift challenges reshuffle the addressing plan, inject faults you have not seen in that combination, and remove the trainer notes. Come back tomorrow for the delayed-recall evidence.'),
    app.courseOn && h('p', {}, h('button', { class: 'linkish', onclick: () => app.openField() }, 'Day shift · Field missions'), '  /  Take on wireless, cloud and recovery jobs across Halden.'),
    app.courseOn ? h('p', {}, 'Preparing for Network+? A shift cannot show you everything the exam asks for. The exam course goes through its whole list of objectives.') : null,
    h('table', { class: 'table' }, h('thead', {}, h('tr', {}, ['Incident', 'Time', 'Hints', 'Changes'].map(x => h('th', {}, x)))), h('tbody', {}, results.map(r => h('tr', {}, h('td', {}, r.title), h('td', { class: 'mono' }, fmtDuration(r.simSeconds)), h('td', { class: 'mono' }, r.hints), h('td', { class: 'mono' }, r.changes))))),
  ], [h('button', { class: 'btn', onclick: () => { ov.remove(); app.showTitle(); } }, 'Title screen'), app.courseOn ? h('button', { class: 'btn', onclick: () => { ov.remove(); app.showTitle(); app.openExam(); } }, 'Open the exam course') : null, h('button', { class: 'btn primary', onclick: () => { ov.remove(); app.openChallengeSetup(); } }, 'Try a Night Shift challenge', icon('go'))]);
  const ov = overlay(card, { dismissable: false });
}

function reviewIncident(app,m,r) {
  const close = () => ov.remove();
  const card = sheet({
    form:'report', tone:'case-report', width:880, eyebrow:'Latest report · ' + m.id + '  /  ' + m.code, title:m.title,
    info:[['Time to restore',fmtDuration(r.simSeconds)],['Hints',String(r.hints)]],
  }, [receipt(m,r),relief(m,r),caseNotes(m),incidentPractice(app,m),objectiveTags(m.objectives,'guided evidence')],
  h('button',{class:'btn primary',onclick:close},'Back to reports'));
  const ov = overlay(card,{onClose:close});
}

export function missionSelect(app) {
  const done = app.progress.missions;
  const back = () => { ov.remove(); app.showTitle(); };
  const solved = MISSIONS.filter(m => done[m.id]).length;
  const reports = MISSIONS.filter(m => done[m.id]?.latest?.receipt?.length);
  const list = h('section', {});
  const tile = (m,reading) => {
    const i = MISSIONS.indexOf(m);
    const open = reading || i === 0 || done[MISSIONS[i - 1].id] || done[m.id] || app.settings.unlockAll;
    const best = done[m.id]?.best, report = done[m.id]?.latest;
    const status = reading ? plural(report.receipt.length, 'check') + ' · ' + fmtDuration(report.simSeconds) :
      best ? 'Best ' + fmtDuration(best.simSeconds) + ', ' + plural(best.hints, 'hint') :
        open ? 'Not solved yet' : 'Solve ' + MISSIONS[i-1].id + ' first';
    return h('button', { class: 'mtile' + (open ? '' : ' locked') + (done[m.id] ? ' done' : ''),
      'data-incident': m.id, disabled: !open,
      onclick: () => { if (reading) reviewIncident(app,m,report); else { ov.remove(); app.replayMission(i); } } },
      h('span', { class: 'c' }, m.id + ' · ' + m.code), h('span', { class: 't' }, m.title),
      h('span', { class: 's' }, open ? null : icon('lock', 13), status));
  };
  function show(reading) {
    const pool = reading ? reports : MISSIONS;
    clear(list).append(h('p', { class: 'muted' }, reading ?
      'Read the last checks you performed in each incident. This leaves your shift and skill record alone.' :
      'Each replay starts from a clean copy of the network at that point in the night. Incidents unlock as you solve them in the campaign.'));
    for (const a of ACTS) {
      const rows = pool.filter(m => m.act === a.id);
      if (rows.length) list.append(h('h4', {}, a.title),h('div', { class: 'mgrid' }, rows.map(m => tile(m,reading))));
    }
  }
  show(false);
  const card = sheet({ form:'archive',width:980,eyebrow:'Incident replay',title:'Incident archive',info:[['On file',solved+' / '+MISSIONS.length]] }, [
    app.courseOn && reports.length > 0 && segments([[false,'Replay'],[true,'Read reports']],false,show,{'aria-label':'Incident archive'}),
    list,
  ], h('button',{class:'btn',onclick:back},'Back'));
  const ov = overlay(card, { onClose: back, dismissable: false });
}

export function challengeSetup(app,initial) {
  const focus = recommend(app.progress).filter(r => CHALLENGE_TOPICS.has(r.id) && r.id !== '5.1').slice(0,3).map(r => r.id);
  const topic = h('select', { id:'shift-topic', class:'shift-topic' },
    h('option', {value:'auto'},'Suggested  /  ' + focus.join(' · ')),
    h('option', {value:'any'},'Any objective'),
    Object.entries(DOMAINS).map(([id,d])=> h('optgroup', { label:d.name },
      OBJECTIVES.filter(o => String(o.domain) === id && CHALLENGE_TOPICS.has(o.id)).map(o =>
        h('option',{value:o.id},o.id + '  ·  ' + o.title)))));
  const description = h('p',{class:'muted small',role:'status'});
  function update() {
    const id = topic.value;
    const o = OBJECTIVES.find(row => row.id === id);
    const count = ALL_FAULTS.filter(f=>id==='5.1' || f.objectives.includes(id)).length;
    description.textContent = id === 'auto' ? 'One of the three objectives above will appear. These have the least evidence or are due for review.' :
      id === 'any' ? 'Draw from all ' + ALL_FAULTS.length + ' fault types. Find out which objectives you used after the repair.' :
      o.title + '  /  A matching fault is guaranteed. ' + plural(count,'fault type') + ' available.';
  }
  if (CHALLENGE_TOPICS.has(initial)) topic.value = initial;
  topic.addEventListener('change',update);
  update();
  let faults = 1;
  const seg = segments([[1, 'One fault'], [2, 'Two faults']], faults, n => { faults = n; }, { 'aria-label': 'Difficulty' });
  const back = () => { ov.remove(); app.goHome(); };
  const card = sheet({ form: 'request', eyebrow: 'Night Shift challenge', title: 'Unseen faults, new addressing' }, [
    h('p', {}, 'Take over a district with new addresses and VLAN numbers. Use the caller’s symptoms, recent changes and your own tests. The coach stays off. A requested hint changes this result to assisted.'),
    h('p', { class:'muted' }, 'The generator tests a repair on a copy before sending the ticket. A second fault can hide behind the first.'),
    h('div', { class: 'form', style: { marginTop: '14px' } }, h('span', { class: 'lab' }, 'Difficulty'), seg,
      h('label', { for:'shift-topic' }, 'Practice focus'), h('div', { class:'shift-choice' }, topic, description)),
  ], [h('button', { class: 'btn', onclick: back }, 'Back'), h('button', { class: 'btn primary', onclick: () => { ov.remove(); app.startChallenge({ faults, focus, topic:topic.value }); } }, 'Generate shift', icon('go'))]);
  const ov = overlay(card, { onClose: back, dismissable: false });
}

export function ticket(app, ch, onGo) {
  const card = sheet({ form: 'ticket', tone: 'pink', eyebrow: `Trouble ticket · INC-${String(ch.seed).slice(-6)}`, title: 'Night Shift', side: skyline(districtStates(ch.eng.s)), info: [['Received', clockText(ch.eng.s.t)], ['Hints', 'On request'], ['Notes', 'None']] }, [
    h('h4', {}, 'Reported by users'), h('ul', { class: 'clean' }, ch.ticket.map(t => h('li', {}, t))),
    ch.duty && h('p', {}, h('b', {}, 'Service wall  /  M → ' + ch.duty.wall.label), '  ·  Site records, controls and acceptance tests are on the wall.'),
    h('h4', {}, 'Recent change records'), h('ul', { class: 'clean mono small' }, ch.eng.s.changeLog.map(c => h('li', {}, c.desc))),
    h('p', { class: 'muted small' }, 'Check the new addresses in M → IPAM & docs. Restore every service. Then follow the Verify list to retest the affected users after your last change.'),
  ], h('button', { class: 'btn primary', onclick: () => { ov.remove(); onGo(); } }, 'Take the ticket', icon('go')));
  const ov = overlay(card, { dismissable: false });
}

export function challengeDone(app, res) {
  const r = res.result;
  const card = sheet({
    form: 'closure', eyebrow: 'TICKET CLOSED', title: r.unguided ? 'Solved unguided' : 'Solved with hints', side: skyline(districtStates(app.eng.s)),
    stamp: stamp('CLOSED', r.unguided ? 'NO HINTS' : plural(r.hints, 'hint').toUpperCase()),
    info: [['Time', fmtDuration(r.simSeconds)], ['Changes', String(r.changes)], ['Hints', String(r.hints)], ['Extra breakage', String(r.collateral)]],
  }, [
    h('h4', {}, 'What was broken'),
    ...app.challenge.ch.faults.map(f => {
      const [id, reason] = REVIEWS[f.id];
      return h('div', {}, h('b', {}, f.title), h('span', { class: 'muted' }, ' · ' + f.objectives.join(', ')),
        h('p', {}, reason), app.courseOn && h('button', { class: 'linkish', type: 'button', onclick: () => app.openField(id) },
          'Try it at the bench · ' + fieldMission(id).tool));
    }),
    engineerButton(app),
    h('h4', {}, 'Verified after repair'),
    h('ul', { class: 'clean mono small' }, app.challenge.evidence().map(e => h('li', {}, '✓ ' + e.label))),
    h('p', { class: 'muted' }, r.unguided ? 'Counts as unguided evidence for these objectives. An unguided success at least 24 hours after your first success on an objective, guided or not, counts as delayed recall.' : 'Hints were used, so this does not count as unguided evidence.'),
    pagesFor(app, [...new Set(app.challenge.ch.faults.flatMap(f => f.objectives))].sort()),
  ], [h('button', { class: 'btn', onclick: () => { ov.remove(); app.goHome(); } }, app.homeLabel()), h('button', { class: 'btn primary', onclick: () => { ov.remove(); app.openChallengeSetup(); } }, 'Another shift', icon('go'))]);
  const ov = overlay(card, { dismissable: false });
}

export function skills(app) {
  const p = app.progress;
  const field = app.courseOn && fieldRecord(app.store);
  const labels = { campaign: 'campaign', unguided: 'unguided', delayed: 'delayed recall', transfer: 'self-reported lab' };
  const marks = OBJECTIVES.map(o => evidence(p.objectives[o.id]));
  const rows = [];
  for (const dom of [1, 2, 3, 4, 5]) {
    rows.push(h('div', { class: 'dom' }, `Domain ${dom} · ${DOMAINS[dom].name} · ${DOMAINS[dom].weight}% of the exam`));
    for (const o of OBJECTIVES.filter(x => x.domain === dom)) {
      const entry = evidence(p.objectives[o.id]);
      const eligible = CHALLENGE_TOPICS.has(o.id);
      const recorded = Object.keys(labels).filter(k => entry[k]).map(k => labels[k]);
      const page = field && h('button', { class: 'linkish', type: 'button', onclick: () => app.openField('plan-' + o.id),
        'aria-label': 'Practice plan for ' + o.id }, 'practice');
      const description = '. Evidence: ' + (recorded.join(', ') || 'none yet') + '.' +
        (eligible ? '' : ' No randomized Night Shift ticket for this objective.');
      rows.push(h('div', { class: 'mono' }, o.id), h('div', { class: 'lv-subject', title: o.note || '' },
        h('span', {}, o.title, h('span', { class: 'vh' }, description)),
        h('span', {}, h('span', { class: 'cov ' + o.coverage }, o.coverage), page ? ' ' : null, page)));
      for (const key of Object.keys(labels)) {
        const absent = !eligible && (key === 'unguided' || key === 'delayed') && !entry[key];
        rows.push(h('div', { 'aria-hidden': 'true' }, absent
          ? h('span', { class: 'lv-skip', title: 'No matching Night Shift ticket' }, '—')
          : h('div', { class: 'lv' + (entry[key] ? ' on' : '') })));
      }
    }
  }
  const close = () => { ov.remove(); app.afterMenu(); };
  const card = sheet({ form: 'practice', width: 1000, eyebrow: 'On shift · mapped to Network+ N10-009 (unofficial)', title: 'Your practice record',
    info: [['Campaign', marks.filter(m => m.campaign).length + ' / ' + marks.length],
      ['Unguided', marks.filter(m => m.unguided).length + ' / ' + CHALLENGE_TOPICS.size]] }, [
    h('p', { class: 'muted small' }, 'Campaign marks a solved incident. Unguided marks a randomized Night Shift ticket solved without hints. Delayed marks a hint-free ticket at least a day after your first success on that objective. Transfer is a lab you report yourself. Each column stands on its own.'),
    h('p', { class: 'muted small' }, 'Use Practice focus in Night Shift challenge to draw a ticket for any objective. Core topics recur across the district. Partial topics cover selected skills. These marks record practice and cannot predict an exam score.'),
    field && h('p', {}, h('button', { class: 'linkish', type: 'button', onclick: () => app.openField() }, 'Day shift · Field missions'), '  /  Separate record  ·  ', field.done, ' closed  ·  ', field.solo, ' solo  ·  ', field.retained, ' rechecked  ·  ',
      h('button', { class: 'linkish', type: 'button', onclick: () => app.openField('plan') }, 'Network+ practice plan')),
    trainingOverview(app, id => { close(); app.openPracticeSet(id); }),
    h('div', { class: 'ladder' }, ['ID', 'Objective', 'Campaign', 'Unguided', 'Delayed', 'Transfer'].map(x => h('div', { class: 'lh' }, x)), rows),
    h('h4', {}, 'Transfer labs (outside the game)'),
    h('p', { class: 'muted small' }, 'Use an isolated lab or an emulator you control. Keep a note of what you predicted, what you measured and how you verified the result. The game cannot verify these reports.'),
    h('div', { class: 'labs' }, Object.entries(TRANSFER_LABS).map(([id, text]) => h('div', { class: 'sideblock' }, h('b', { class: 'mono' }, id), ' ', h('span', { class: 'muted' }, objTitle(id)), h('p', {}, text),
      p.objectives[id]?.transfer ? h('details', {}, h('summary', { class: 'pill ok' }, icon('check', 13), 'Self-reported · View note'), h('p', { class: 'lab-note' }, p.objectives[id].transfer.note)) : h('button', { class: 'btn small', onclick: async () => {
        const note = await ask({ title: 'What did you do?', text: 'Describe the equipment, prediction and result. Leave out sensitive details. Your note stays on this device.', ok: 'Record it', input: 'e.g. backup port took over after the cut' });
        if (note) { app.reportTransfer(id, note); ov.remove(); skills(app); }
      } }, 'I did this outside the game')))),
  ], h('button', { class: 'btn', onclick: close }, 'Close'));
  const ov = overlay(card, { onClose: close });
}

export function guide(app) {
  const close = () => { ov.remove(); app.afterMenu(); };
  const kbd = k => h('span', { class: 'kbd' }, k);
  const card = sheet({ form: 'guide', width: 880, eyebrow: 'Field guide', title: 'How engineers fix networks' }, [
    h('h4', {}, 'The method'),
    h('ol', { class: 'clean' }, h('li', {}, h('b', {}, 'Reproduce'), ' the symptom from where the user is.'), h('li', {}, h('b', {}, 'Scope'), ': who is affected, who is not? What changed? (change log, logs)'), h('li', {}, h('b', {}, 'Isolate by layer'), ': link → address → path → name → service.'), h('li', {}, h('b', {}, 'Change one thing'), ' that your evidence points to.'), h('li', {}, h('b', {}, 'Verify'), ' the user-facing service, and check you broke nothing else.')),
    h('h4', {}, 'Controls'),
    app.desk ? h('p', {}, 'Choose a station, or use ', kbd('Tab'), ' and ', kbd('Enter'), '. On smaller screens, switch between Work order, Stations and Services. ',
      kbd('M'), ' opens the map. ', kbd('T'), ' runs the clock at eight times normal speed. ', kbd('Esc'), ' closes a window or opens the menu.') :
      h('p', {}, kbd('WASD'), ' move · mouse look (without a mouse the arrow keys turn, and ', kbd('PgUp'), ' ', kbd('PgDn'), ' look up and down) · ', kbd('E'), ' use · ', kbd('M'), ' map & quick travel · ', kbd('T'), ' fast-forward time ×8 (waiting on timers) · ', kbd('Esc'), ' close / menu. Touch: left stick, drag right side to look, USE button.'),
    h('h4', {}, 'Where things are and how to use them'),
    h('table', { class: 'table' }, h('tbody', {},
      [app.desk ? ['Racks A–D', 'A houses the edge router. B holds the access switch. C is the patch panel. D houses the DHCP, DNS, records and video servers. The service wall is in Operations.'] :
        ['Racks A–F (left wall)', 'A: EDGE-RTR, the router to the internet · B: ACCESS-SW, the switch every clinic device plugs into · C: the patch panel · D: CORE-SRV (DHCP + DNS) and the app servers on a KVM screen · E: storage · F: battery power. Aim at a device and press E for its console.'],
        ['Consoles', 'Type a command and press Enter. Quick-command chips fill the prompt. On Cisco devices start with enable; "?" lists what can come next; Tab completes. Esc closes the window.'],
        ['Patch panel (RACK C)', 'Each front port is permanently wired, behind the panel, to the device on its label. A patch cord joins two front ports: click one port, then another. Click a port with a cord to unplug it. The LED shows whether the two devices made a link. CONSOLE ports have the same jack but carry serial management, not Ethernet.'],
        app.desk ? ['Links', 'Select the count beside a device. Follow a row to see the port at the far end. An empty jack has no row. Check the patch panel for missing cords.'] :
          ['Cables', 'Aim at any cable to see what it connects and whether it has a link. E on a patch-panel cable opens the panel.'],
        ['Dispatch desk', 'DISPATCH-01 is the user’s Windows PC. Start most incidents here to see what the user sees.'],
        ['Network table / map (M)', 'Live topology (lines are cables: solid = up, red dashed = down), IPAM & docs (who should have which address), services, change log, and QUICK TRAVEL to any device.'],
        app.desk ? ['Lobby and Sector B', 'Use the guest kiosk in the lobby for Wi-Fi tests. The ward, staff laptop, cameras and phone appear under Sector B. They need power at the distribution switch.'] :
          ['Lobby and Sector B', 'The guest kiosk and lobby wall jacks are in the lobby corner, to your right when the shift starts. Sector B (ward, staff laptop, cameras, phone) is through the corridor door, which unlocks once Sector B\'s switch has power.'],
        ['Editor (nano)', 'Opens from a Linux console ("nano FILE"). Ctrl+O then Enter saves (Ctrl+S saves at once), Ctrl+X exits; the buttons at the bottom do the same.']].map(([q, a]) => h('tr', {}, h('td', {}, h('b', {}, q)), h('td', {}, a))))),
    h('h4', {}, app.desk ? 'Reading the desk' : 'Reading the room'),
    app.desk ? h('ul', { class: 'clean' },
      h('li', {}, 'A link can be up at both ends while the devices disagree on duplex. If you see amber, check the two values. The first belongs to the device you selected.'),
      h('li', {}, 'Run a test such as ping or tracert. Choose Packet capture on the console to follow each hop and see where traffic stops.'),
      h('li', {}, 'Check Services. A district lights up when the services it depends on work. Verify the original symptom from the user’s station.')) :
      h('ul', { class: 'clean' },
      h('li', {}, 'Only live signal glows. Port LEDs: green = link up · flickering green = traffic · steady amber = spanning tree blocking · blinking amber = spanning tree still starting, or err-disabled · alternating green and amber = duplex mismatch or a loop · dark = no link.'),
      h('li', {}, `Packets you send (ping, tracert, nslookup, curl) ${app.calm ? 'light up' : 'fly along'} the real path. ${app.calm ? 'A red mark shows' : 'Red sparks mark'} where a packet was dropped. The PACKET CAPTURE tab of a console lists every hop of the last one and where it ended.`),
      h('li', {}, 'You can see seven city districts from the window. Each one lights up only when the services it depends on work, and wavers when they are degraded. The skyline strip at the top right shows the same seven.'),
      h('li', {}, 'The room runs on the network too: its ceiling lights need the link between EDGE-RTR and ACCESS-SW. In the dark, follow the lamps that are still on.')),
    h('h4', {}, 'How an incident is won'),
    h('ul', { class: 'clean' },
      h('li', {}, 'The simulator checks behavior (does the traffic actually flow?), never a specific command. Any correct fix works; breaking something else fails the "do not break" checks.'),
      h('li', {}, 'In Mutual Aid, open M → Remote site or use the service wall. Deploy changes and test the site over the repaired link. Test the user endpoint as well. A new deployment needs both tests again.'),
      h('li', {}, 'After the fix you must prove it from where users are, e.g. curl from the PC. The checklist shows VERIFY when that is the last thing missing.'),
      h('li', {}, `Incidents ${COACHED} have a NEXT STEP slip and ${app.desk ? 'a highlighted station' : 'an orange marker'}. Extra hints cost reputation. T fast-forwards time when something needs to wait (spanning tree, DHCP retries).`)),
    h('h4', {}, 'Which tool answers which question'),
    h('table', { class: 'table' }, h('tbody', {},
      [['Is there a link? At what speed/duplex?', 'show interfaces status · show interfaces g0/x · patch panel LEDs · TDR'],
        ['Did the client get the right address?', 'ipconfig /all (Windows) · ip a (Linux)'],
        ['Can I reach it at all?', 'ping <IP> (ICMP only — not proof the app works)'],
        ['Where does the path stop?', 'tracert / traceroute · show ip route · packet capture tab'],
        ['Does the name point to the right host?', 'nslookup / dig (ask DNS directly) · ipconfig /displaydns (client cache)'],
        ['Does the application work?', 'curl -v https://… (DNS → TCP → TLS → HTTP)'],
        ['Is a service running, and why did it stop?', 'systemctl status · journalctl -u <unit>'],
        ['Which port is a MAC on? Is there a loop?', 'show mac address-table · show spanning-tree · show logging'],
        ['Is something filtering?', 'show access-lists (watch the match counters)']].map(([q, a]) => h('tr', {}, h('td', {}, q), h('td', { class: 'mono' }, a))))),
    h('h4', {}, 'Trainer notes'),
    h('p', {}, 'Violet TRAINER notes explain what the output means. Real devices never print them. They are on in the campaign and off in Night Shift challenges; you can turn them off in Settings.'),
  ], h('button', { class: 'btn primary', onclick: close }, 'Back to work'));
  const ov = overlay(card, { onClose: close });
}

export function settingsCard(app) {
  const s = app.settings;
  const close = () => { ov.remove(); app.applySettings(); app.afterMenu(); };
  const note = h('p', { class: 'muted small' }, app.pictureNote());
  const switchView = () => {
    const url = new URL(location.href);
    url.searchParams.delete('field');
    if (app.desk) url.searchParams.delete('desk');
    else url.searchParams.set('desk', '1');
    location.assign(url.href);
  };
  const minutes = shiftMinutes(app.telemetry.data); // the clock of the playtest: whoever leads one reads it here
  let n = 0;
  const row = (label, control) => { const id = `set-${++n}`; control.setAttribute('aria-labelledby', id); return [h('span', { class: 'lab', id }, label), control]; };
  const seg = (key, options, reload = false) => segments(options, s[key], v => { s[key] = v; app.saveSettings(); if (reload) note.textContent = 'Picture and motion changes apply after reloading the page.'; });
  const range = (key, min, max, step) => { const r = h('input', { type: 'range', min, max, step, value: s[key] }); r.addEventListener('input', () => { s[key] = Number(r.value); app.saveSettings(); }); return r; };
  const card = h('div', { class: 'card glass' },
    h('div', { class: 'hd' }, h('h2', {}, 'Settings')),
    h('div', { class: 'bd' },
      h('div', { class: 'form' },
        app.courseOn && app.mode==='title' && row('Night shift view', h('div', { role:'group' },
          h('button', { class:'btn small', onclick:switchView }, app.desk ? 'Try the 3D room' : 'Use network desk'),
          h('p', {class:'muted small'}, 'Reloads the title screen. Both views use the same saved shift.'))),
        !app.desk && row('Picture quality', seg('quality', [[null, 'Auto'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']], true)),
        row('Motion', seg('motion', [[null, 'Same as system'], ['full', 'Full'], ['reduced', 'Reduced']], true)),
        !app.desk && row('Mouse sensitivity', range('sensitivity', 0.3, 2.5, 0.05)),
        !app.desk && row('Invert look Y', seg('invertY', [[false, 'Off'], [true, 'On']])),
        row(`Step-by-step coach (incidents ${COACHED})`, seg('coach', [[true, 'On'], [false, 'Off']])),
        row('Trainer notes (campaign)', seg('trainerNotes', [[true, 'On'], [false, 'Off']])),
        row('Sound volume', range('volume', 0, 1, 0.05)),
        row('Unlock all incidents', seg('unlockAll', [[false, 'No'], [true, 'Yes']])),
        row('Playtest log', h('div', { role: 'group' }, h('button', { class: 'btn small', onclick: () => app.exportTelemetry() }, 'Export JSON'), h('span', { class: 'muted small', style: { marginLeft: '10px' } }, `Local only. Nothing is uploaded.${minutes === null ? '' : ` Minutes at the screen since "Begin night shift": ${Math.floor(minutes)}.`}`))),
        row('Reset', h('div', { role: 'group' }, h('button', { class: 'btn small danger', onclick: async () => { if (await ask({ title: 'Delete everything?', text: 'This removes everything the game has stored in this browser: the saved shift, lesson, field missions, exam course, skill evidence, settings and playtest log. It cannot be undone.', ok: 'Delete it all', cancel: 'Keep it', danger: true })) app.resetAll(); } }, 'Delete all local data')))),
      note),
    h('div', { class: 'ft' }, h('button', { class: 'btn primary', onclick: close }, 'Done')));
  const ov = overlay(card, { onClose: close });
}

export function about(app) {
  const close = () => { ov.remove(); app.afterMenu(); };
  const card = sheet({ form: 'scope', width: 880, eyebrow: 'About the simulation', title: 'What is real here, and what is not' }, [
    h('h4', {}, 'Modeled'),
    h('ul', { class: 'clean' },
      h('li', {}, 'One deterministic network engine drives every console, the 3D world and every win condition.'),
      h('li', {}, 'Layer 1: links, speed/duplex auto-negotiation and parallel detection (duplex mismatch), cut cables, console vs Ethernet ports.'),
      h('li', {}, 'Layer 2: 802.1Q access/trunk ports, native VLAN, per-VLAN spanning tree (PVST+ timers, Rapid PVST+), loop/broadcast-storm detection, PortFast, BPDU guard, DHCP snooping. MAC tables are worked out from where a frame would arrive: they do not age, and they list silent hosts too.'),
      h('li', {}, 'Layer 3: connected/static routes with recursive next-hop resolution, longest-prefix match, TTL, ICMP unreachables, Cisco extended/standard ACL semantics (first match, implicit deny), PAT. A subset of OSPFv2 between the two sites (incident 12).'),
      h('li', {}, 'IPv6: router advertisements, SLAAC, link-local addresses, neighbor discovery and static routes (incident 11).'),
      h('li', {}, 'Services: ISC DHCP (scopes, relay/giaddr, NAK, pool exhaustion, T1/T2 renewal, config parsing), BIND (zone parsing, reload, forwarding), Windows DNS client cache, HTTPS with certificate name checks, nginx up/down.')),
    h('h4', {}, 'Simplified or missing'),
    h('ul', { class: 'clean' },
      h('li', {}, 'Command shells are subsets. Output imitates Cisco IOS 15/IOS-XE, Windows 11 and Ubuntu 24.04 formats closely, but is not byte-identical.'),
      h('li', {}, 'Acts V and VI use a simplified lobby radio model and managed VPN handoffs. Signal levels are estimates. The provider handles protection and identity. No real VPN connections are made.'),
      h('li', {}, 'The shift omits full NTP, SNMP, cloud, aggregation, QoS and TCP state machines. ACL denies are silent drops. Windows negative DNS caching is not modeled.'),
      h('li', {}, 'Packet loss, latency and voice MOS are modeled per link and are illustrative, not measured.'),
      h('li', {}, 'The city and the room lights are a display of service health, not a model of a power grid.'),
      app.courseOn ? h('li', {}, 'Field missions simulate selected measurements in radio planning, cloud, VPN, monitoring and recovery. Each model uses the limits printed on its site plan. The exam course adds original questions and practicals.') : null,
      h('li', {}, app.courseOn ? 'This has not been validated with learners yet. Neither finishing the shift nor meeting the bar of the exam course is proof that you will pass the Network+ exam: nobody has compared them with exam results so far.'
        : 'This has not been validated with learners yet. Finishing it is not evidence that you are ready for the Network+ exam.')),
    h('p', { class: 'muted' }, 'See docs/SIMULATION_MODEL.md and docs/QA_AND_NEXT_ITERATION.md in the repository for details and the playtest protocol.'),
    h('h4', {}, 'Credits'),
    h('p', { class: 'muted small' }, 'Rendering: three.js (MIT). Type: Big Shoulders Display, IBM Plex Mono and IBM Plex Sans Condensed, all under the SIL Open Font License 1.1. Full notices: docs/THIRD_PARTY.md.'),
  ], h('button', { class: 'btn primary', onclick: close }, 'Close'));
  const ov = overlay(card, { onClose: close });
}

export function pauseMenu(app) {
  const close = () => { ov.remove(); app.afterMenu(); };
  const go = fn => () => { ov.remove(); fn(); };
  const card = h('div', { class: 'card glass', style: { width: 'min(420px,96vw)' } },
    h('div', { class: 'hd' }, h('div', { class: 'eyebrow' }, 'Paused'), h('h2', {}, app.modeLabel())),
    h('div', { class: 'bd' }, h('div', { class: 'menu' },
      h('button', { class: 'btn primary', onclick: close }, 'Resume'),
      engineerButton(app,'btn'),
      app.mission() ? h('button', { class: 'btn', onclick: go(() => app.showBriefingAgain()) }, 'Incident briefing') : null,
      app.courseOn && h('button', { class: 'btn', onclick: () => app.openField() }, 'Field missions'),
      h('button', { class: 'btn', onclick: go(() => guide(app)) }, 'Field guide'),
      h('button', { class: 'btn', onclick: go(() => skills(app)) }, 'Skill evidence'),
      app.courseOn ? h('button', { class: 'btn', onclick: go(() => app.openExam('manual')) }, 'Look something up in the manual') : null,
      h('button', { class: 'btn', onclick: go(() => settingsCard(app)) }, 'Settings'),
      h('button', { class: 'btn ghost', onclick: go(() => app.quitToTitle()) }, app.mode === 'campaign' ? (app.elsewhere ? 'Quit to title (nothing is saved here)' : 'Save & quit to title') : `${app.mode === 'challenge' ? 'Give up the ticket' : 'Leave the incident'}, back to the ${app.back?.field ? 'training route' : app.back ? 'course' : 'title'}`))));
  const ov = overlay(card, { onClose: close });
  return ov;
}

export function phoneDialog(app) {
  const close = () => { ov.remove(); app.afterMenu(); };
  const source = app.eng.s.devices['DIST-SW-B'];
  const powered = !!inlineClass(app.eng, source, source.ports['Gi0/6']);
  const out = h('div', { class: 'mono', role: 'status', style: { margin: '10px 0', minHeight: '66px', lineHeight: 1.7, whiteSpace: 'pre-line' } }, powered ? 'Handset off hook. Press "Test call" to call the regional dispatch center.' : 'The phone has no power.');
  const call = () => {
    const r = app.testCall();
    clear(out).append(r.ok ? `Connected to sip.example.net\nMOS ${r.mos.toFixed(2)} · loss ${r.loss.toFixed(1)}% · jitter ${r.jitter.toFixed(0)} ms\n${r.mos >= 4 ? 'Clear audio.' : r.mos >= 3.6 ? 'Usable but noticeably degraded.' : 'Robotic, words dropping out.'}` : 'Call failed: no response from the SIP gateway.');
  };
  const card = h('div', { class: 'card glass', style: { width: 'min(520px,96vw)' } },
    h('div', { class: 'hd' }, h('div', { class: 'eyebrow' }, 'Ward B dispatch line'), h('h2', {}, 'SIP desk phone')),
    h('div', { class: 'bd' }, out, h('p', { class: 'muted small' }, 'Call quality is estimated with a simplified ITU-T E-model from the simulated path loss, jitter and delay. MOS 4.0+ is good; below 3.6 many people complain.')),
    h('div', { class: 'ft' }, h('button', { class: 'btn', onclick: close }, 'Hang up'), h('button', { class: 'btn primary', disabled: !powered, onclick: call }, 'Test call')));
  const ov = overlay(card, { onClose: close, cls: 'station' });
}

export function cctvDialog(app) {
  const close = () => { ov.remove(); app.afterMenu(); };
  const f = app.eng.s.flowState.cams;
  const cams = app.eng.s.devices.CAMERAS;
  const live = cams.powered === false ? 0 : f?.metric?.reach ?? 0;
  app.eng.event({ type: 'view', what: 'cctv', live: f?.metric?.reach ?? 0 });
  app.evaluate('action');
  const card = h('div', { class: 'card glass', style: { width: 'min(520px,96vw)' } },
    h('div', { class: 'hd' }, h('div', { class: 'eyebrow' }, 'Sector B · CCTV'), h('h2', {}, `${live} / ${cams.count} feeds recording`)),
    h('div', { class: 'bd' }, h('p', {}, cams.powered === false ? 'The camera bank is not installed yet.' : `${cams.leases.length} cameras hold an IP address. ${live} reach the recorder on TCP 554.`), h('p', { class: 'muted small' }, 'The wall shows NO SIGNAL for cameras that cannot stream.')),
    h('div', { class: 'ft' }, h('button', { class: 'btn primary', onclick: close }, 'OK')));
  const ov = overlay(card, { onClose: close, cls: 'station' });
}

export function rogueDialog(app) {
  const close = () => { ov.remove(); app.afterMenu(); };
  const mac = app.eng.s.devices['ROGUE-AP']?.ports.eth0.mac.match(/../g).join(':');
  const card = h('div', { class: 'card glass', style: { width: 'min(560px,96vw)' } },
    h('div', { class: 'hd' }, h('div', { class: 'eyebrow' }, 'Unknown device'), h('h2', {}, 'Pocket travel router')),
    h('div', { class: 'bd' }, h('p', {}, 'A small white travel router is plugged into a lobby wall jack. The sticker on the bottom reads:'), h('div', { class: 'slip mono hintbox' }, `MAC ${mac}\nDefault LAN 192.168.8.1 · DHCP on`), h('p', { class: 'muted small', style: { marginTop: '12px' } }, 'Unplugging it removes the immediate problem. It does not stop the next one.')),
    h('div', { class: 'ft' }, h('button', { class: 'btn', onclick: close }, 'Leave it'), h('button', { class: 'btn danger', onclick: () => { ov.remove(); app.unplugRogue(); app.afterMenu(); } }, 'Unplug it')));
  const ov = overlay(card, { onClose: close, cls: 'station' });
}
