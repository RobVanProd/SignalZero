// Entry point: loading screen, WebGL capability check, then the game.
import { App } from './game/app.js';
import { h, clear } from './ui/dom.js';

function fail(title, msg, err) {
  console.error(err || msg);
  const el = document.getElementById('loading');
  if (!el) return;
  clear(el).append(h('div', { class: 'ld err', role: 'alert' }, h('div', { class: 'eyebrow' }, 'SIGNAL//ZERO could not start'), h('h1', { class: 'fail' }, title), h('p', {}, msg), err ? h('pre', {}, String(err.stack || err.message || err)) : null));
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
  if (!webgl2()) return fail('This needs WebGL 2', 'The browser did not provide a WebGL 2 context. Use a current Chrome, Edge, Firefox or Safari, and check that hardware acceleration is switched on in its settings.');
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
