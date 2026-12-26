// Entry point: loading screen, WebGL capability check, then the game.
import { App } from './game/app.js';
import { FieldDesk } from './ui/field.js';
import { Store } from './game/store.js';
import { openCourseOnly } from './game/course-only.js';
import { openLessonOnly } from './game/lesson-only.js';
import { h, clear } from './ui/dom.js';

function fail(title, msg, err, way) {
  console.error(err || msg);
  const el = document.getElementById('loading');
  if (!el) return;
  clear(el).append(h('div', { class: 'ld err', role: 'alert' }, h('div', { class: 'eyebrow' }, 'SIGNAL//ZERO could not start'), h('h1', { class: 'fail' }, title), h('p', {}, msg), err ? h('pre', {}, String(err.stack || err.message || err)) : null, way));
}

/** A field desk entered without the room can still reach its course pages. */
function fieldOnly(id, back, exitText) {
  const store = new Store();
  const open = where => new FieldDesk({
    store, course: true, lessons: true, exitText,
    exit(view, args) {
      if (!view) return back();
      if (view === 'district') return openLessonOnly(store, args, () => open(args.plan ? 'plan-' + args.plan : args.origin ? args : 'route-' + (args.stage + 1)));
      openCourseOnly(() => open(args?.objective ? 'plan-' + args.objective : null), { view, args });
    },
  }, where);
  open(id);
}

/** The exam course is text and drawings: it runs where the room does not. Not during a playtest, where it would be another test. */
function courseInstead() {
  const params = new URLSearchParams(location.search);
  if (params.has('playtest') || params.has('lesson')) return null;
  const el = document.getElementById('loading');
  const button = h('button', { class: 'btn primary', type: 'button', onclick: () => { el.hidden = true; openCourseOnly(() => { el.hidden = false; button.focus(); }); } }, 'Open the exam course');
  const desk = h('button', { class: 'btn', type: 'button', onclick: () => {
    el.hidden = true;
    fieldOnly(null, () => { el.hidden = false; desk.focus(); });
  } }, 'Field missions');
  return h('div', { class: 'instead' }, h('p', {}, 'The course for the Network+ exam works without the room. Only the Night Shift tickets of its record have to be closed on another computer.'), button, ' ', desk);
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
  if (!webgl2()) return fail('The room needs WebGL 2', 'The browser did not provide a WebGL 2 context. Use a current Chrome, Edge, Firefox or Safari, and check that hardware acceleration is switched on in its settings.', null, courseInstead());
  await fontsReady();
  requestAnimationFrame(() => {
    try {
      window.SZ = new App();
      const el = document.getElementById('loading');
      el.style.opacity = '0';
      setTimeout(() => el.remove(), 700);
    } catch (e) {
      fail('Something broke while the room was being built', 'Reloading the page may help. If it happens again, the details below tell the developers where to look.', e);
    }
  });
});
