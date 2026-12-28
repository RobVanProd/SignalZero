// Entry point: loading screen, WebGL capability check, then the game.
import { dayTitle } from './ui/day-title.js';
import { App } from './game/app.js';
import { FieldDesk } from './ui/field.js';
import { Store } from './game/store.js';
import { openCourseOnly } from './game/course-only.js';
import { openLessonOnly } from './game/lesson-only.js';
import { lessonById } from './content/lessons.js';
import { MISSIONS } from './content/missions.js';
import { TRAINING } from './content/training.js';
import { h, clear } from './ui/dom.js';

function fail(title, msg, err) {
  console.error(err || msg);
  const el = document.getElementById('loading');
  if (!el) return;
  clear(el).append(h('div', { class: 'ld err', role: 'alert' }, h('div', { class: 'eyebrow' }, 'SIGNAL//ZERO could not start'), h('h1', { class: 'fail' }, title), h('p', {}, msg), err ? h('pre', {}, String(err.stack || err.message || err)) : null));
}

// A browser without a renderer starts lightly. Start the same district
// engine as the room only if a learner actually enters the night shift.
function launchDesk(id, back, topic) {
  const app = window.SZ = new App({ desk:true });
  document.getElementById('loading')?.remove();
  app.back = back;
  if (id === 'sets') return app.openPracticeSet(topic);
  if (id === 'shift') return app.openChallengeSetup(topic);
  if (id === 'campaign') return app.hasSave() ? app.continueCampaign() : app.newCampaign();
  const index = MISSIONS.findIndex(m => m.id === id);
  if (index >= 0) app.replayMission(index);
}

/** A field desk entered without the room can still reach its course pages. */
function fieldOnly(id, back, exitText) {
  const store = new Store();
  const open = where => new FieldDesk({
    store, course: true, lessons: true, room: true, exitText,
    exit(view, args) {
      if (!view) return back();
      if (view === 'sets') return launchDesk('sets',null,args?.topic);
      if (view === 'ticket') return launchDesk('shift',{ field:'plan-'+args.topic },args.topic);
      if (view === 'district') {
        const field = args.plan ? 'plan-' + args.plan : args.origin ? args : 'route-' + (args.stage + 1);
        return lessonById(args.id) ? openLessonOnly(store,args,()=>open(field)) : launchDesk(args.id,{field});
      }
      const field = args?.backTo || (args?.objective ? 'plan-' + args.objective : null);
      openCourseOnly(() => open(field), {view,args}, (id,at)=>launchDesk(id,{...at,plan:args?.backTo || args?.objective}));
    },
  }, where);
  open(id);
}

/** Offer a full day shift when the 3D room is unavailable. */
function dayShift() {
  const el=document.getElementById('loading');
  const store=new Store();
  el.classList.add('day');
  const show=focus=>{
    el.hidden=false;
    clear(el).append(dayTitle(store,open));
    if(focus)(el.querySelector('[data-day="'+focus+'"]') || el.querySelector('.primary'))?.focus();
  };
  const open=(view,id)=>{
    el.hidden=true;
    const back=()=>show(view);
    if(view==='course')return openCourseOnly(back,undefined,launchDesk);
    if(view==='campaign' || view==='shift' || view==='sets')return launchDesk(view);
    if(view==='lesson' || view==='first')return openLessonOnly(store,{id:id || 'L01'},()=>fieldOnly('route',back,'Back to title'));
    fieldOnly(view==='board'?null:view,back,'Back to title');
  };
  show();
}

function webgl2() {
  try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; }
}

// The embedded fonts must be ready before canvas textures (signs, screens) are drawn with them.
function fontsReady() {
  const faces = ['900 40px "Big Shoulders Display"', '800 40px "Big Shoulders Display"', '600 40px "Big Shoulders Display"', '400 14px "IBM Plex Mono"', '600 14px "IBM Plex Mono"', '400 14px "IBM Plex Sans Condensed"', '600 14px "IBM Plex Sans Condensed"'];
  const all = Promise.all(faces.map(f => document.fonts?.load(f).catch(() => null)));
  return Promise.race([all, new Promise(r => setTimeout(r, 2500))]);
}

window.addEventListener('DOMContentLoaded', async () => {
  const url = new URL(location.href);
  const params = url.searchParams;
  if (params.has('field') && !params.has('lesson') && !params.has('playtest')) {
    const id = params.get('field');
    params.delete('field');
    await fontsReady();
    document.getElementById('loading').remove();
    fieldOnly(id, () => location.replace(url.href), 'Main game');
    return;
  }
  // A shared objective link opens a choice of work. Only starting a task saves a selection.
  const practice = !['lesson', 'playtest', 'relief'].some(k => params.has(k)) &&
    TRAINING.find(t => t.id === params.get('practice'));
  const desk = params.has('desk') && !params.has('lesson') && !params.has('playtest');
  if (!desk && !webgl2()) {
    if (params.has('playtest') || params.has('lesson')) return fail('The room needs WebGL 2',
      'The browser did not provide a WebGL 2 context. Use a current browser with hardware acceleration for this playtest.');
    await fontsReady();
    if (practice) return launchDesk('sets', null, practice.id);
    return dayShift();
  }
  await fontsReady();
  requestAnimationFrame(() => {
    try {
      window.SZ = new App({desk});
      if (practice) window.SZ.openPracticeSet(practice.id);
      const el = document.getElementById('loading');
      el.style.opacity = '0';
      setTimeout(() => el.remove(), 700);
    } catch (e) {
      fail('Something broke while the room was being built', 'Reloading the page may help. If it happens again, the details below tell the developers where to look.', e);
    }
  });
});
