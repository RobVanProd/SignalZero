// The same apprenticeship, course and field records on a browser that cannot
// draw the room. Rebuild when a learner comes back so the next task is current.
import { h } from './dom.js';
import { lightMark, formName, paperMark } from './forms.js';
import { logo } from './screens.js';
import { icon } from './icons.js';
import { FIELD_MISSIONS } from '../field/index.js';
import { CALLS } from '../field/calls.js';
import { fieldRecord } from './field.js';
import { latestWorkshop } from '../field/workshops.js';
import { LESSONS } from '../content/lessons.js';
import { PLACE } from '../brand/halden.js';
import { cityLine } from '../exam/skyline.js';
import { bank } from '../exam/index.js';
import { EXAM_KEY,openRecord,standing } from '../game/exam.js';
import { LESSON_KEY, SAVE_KEY } from '../game/store.js';
import { PROGRESS_KEY } from '../game/progress.js';

export function dayTitle(store,go) {
  const labs=store.load(LESSON_KEY,{});
  const lab=latestWorkshop(labs);
  const done=store.load(PROGRESS_KEY)?.lessons || {};
  const field=fieldRecord(store);
  const lesson=lab || (!done.L01 && !field.active && !field.done && LESSONS[0]);
  const clock=Date.now();
  const pages=standing(openRecord(store.load(EXAM_KEY),bank,clock),bank,clock);
  const held=pages.reduce((n,o)=>n+o.n.held,0);
  const points=pages.reduce((n,o)=>n+o.total,0);
  const key=lesson?'lesson':'route';
  const action=(text,id,sub,cls='')=>h('button',{type:'button',class:'btn '+cls,'data-day':id,
    onclick:()=>go(id,lesson?.id)},text,sub?h('small',{},sub):icon('go'));
  const heading=text=>h('div',{class:'fh'},h('span',{class:'org'},paperMark(16),text));
  const message=lab?'Step '+(labs[lab.id].i+1)+' of '+lab.steps.length+'  /  '+lab.steps[labs[lab.id].i].title+'. Pick up where you left off.':
    lesson?'Start at a working desk. Send one packet across the hall and another through a router. Follow each delivery before you repair a fault.':
    field.active?'There’s a saved work order at the desk. Review your measurements and finish the repair.':
    field.done?field.done+' field jobs closed, '+field.solo+' solo. Continue with a new order or recheck a changed site.':
    'Try a guided job at the clinic, then repair a different installation on your own.';
  return h('div',{class:'day-home'},
    h('header',{},h('div',{class:'tt-top'},lightMark(28),h('span',{},PLACE.org),h('span',{},'Day shift  /  Training desk')),
      logo('h1'),
      h('p',{class:'day-lede'},'The clinic is about to open. Get the desks online, follow the first request and prove the staff can reach their records.')),
    h('main',{class:'day-main'},
      h('section',{class:'stub sheet holes'},heading(lesson?lesson.code:formName('field')),
        h('h2',{},lesson?lesson.title:'Training route'),h('p',{},message),
        action(lab?'Resume the lesson':lesson?'Start the lesson':'Continue training',key,null,'primary')),
      h('section',{class:'stub sheet holes course'},heading(formName('qualification')),
        h('h2',{},'Network+ course'),h('div',{html:cityLine(pages)}),
        h('p',{},held?held+' of '+points+' points held. Review your record and try a practical.':
          'Investigate a topic, practice with new numbers or sit a timed mock exam.'),
        action('Open the exam course','course')),
      h('nav',{class:'tt-menu','aria-label':'Day shift'},
        lesson && action('Training route','route',LESSONS.length+' console labs'),
        !lesson && action('Lesson 1','first','Next hop'),
        action('Field missions','board',FIELD_MISSIONS.length+' jobs'),
        action('Dispatch calls','dispatch',CALLS.length+' cases'),
        action('Practice plan','plan',pages.length+' objectives'),
        action('Practice sets','sets','48 calls · 120 work orders'),
        action('Change review','review','5 tickets'),
        action(store.load(SAVE_KEY)?'Resume night shift':'Begin night shift','campaign','Desk view'),
        action('Night Shift challenge','shift','New ticket'))),
    h('footer',{class:'title-foot'},
      h('b',{class:'fail'},'The room needs WebGL 2. '),
      'Play the night shift here from a desk. For the 3D view, try enabling hardware acceleration and reload. ',
      'Progress stays in this browser. Unofficial training game. No affiliation with CompTIA or Cisco.'));
}
