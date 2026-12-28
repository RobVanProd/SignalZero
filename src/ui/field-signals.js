import { h, clear, addChildren } from './dom.js';

// The same path can end sooner after an edit. Keep the reader at the
// selected stage where possible, and clamp to the first blocked step.
export function followPanel(paths, cursor, previous, example) {
  if (!paths?.length) return null;
  const sameStep = (a, b) => a.check != null ? a.check === b.check : a.label === b.label;
  const stop = paths.findIndex(p => !p.steps.at(-1).ok);
  const chosen = paths[cursor.path] ? cursor.path : Math.max(0, stop);
  const current = h('div', { class: 'fd-stage', 'aria-live': 'polite', 'aria-atomic': 'true' });
  const ladder = h('div', { class: 'fd-stages', role: 'group', 'aria-label': 'Trace steps' });
  const back = h('button', { type: 'button', class: 'btn small ghost', onclick: () => show(cursor.index - 1) }, '← Previous');
  const next = h('button', { type: 'button', class: 'btn small', onclick: () => show(cursor.index + 1) });
  const controls = h('div', { class: 'fd-buttons' }, back, next);
  const tabs = paths.map(({ name, steps }, i) => h('button', { type: 'button', class: 'btn small',
    onclick: () => { cursor.path = i; choose(i, 0); } }, name, !steps.at(-1).ok && ' ×'));
  let which, buttons;
  function choose(k, initial) {
    which = k;
    tabs.forEach((tab, i) => tab.setAttribute('aria-pressed', String(i === which)));
    buttons = paths[k].steps.map(({ label, ok }, i) => h('button', { type: 'button', title: label,
      class: ok ? '' : 'blocked', 'aria-label': 'Step ' + (i + 1) + ' · ' + label + (ok ? '' : ' · stopped'),
      onclick: () => show(i) }, h('span', {}, ok ? i + 1 : '×')));
    clear(ladder).append(...buttons);
    show(Math.min(initial, buttons.length - 1));
  }
  function show(i) {
    const { steps } = paths[which];
    if (i >= steps.length) i = 0;
    cursor.index = i;
    const s = steps[i];
    cursor.step = s;
    cursor.name = paths[which].name;
    const prior = previous?.find(p=>p.name===cursor.name)?.steps.find(x=>sameStep(s, x));
    const changed = prior && (prior.detail!==s.detail || prior.ok!==s.ok);
    back.disabled = i === 0;
    controls.hidden = steps.length === 1 && !jump;
    back.hidden = next.hidden = steps.length === 1;
    next.textContent = i + 1 === steps.length ? 'From the start ↺' : 'Next step →';
    buttons.forEach((b, n) => {
      b.setAttribute('aria-current', n === i ? 'step' : 'false');
      b.classList.toggle('seen', n < i);
    });
    current.classList.toggle('blocked', !s.ok);
    addChildren(clear(current),
      h('div', { class: 'fd-scope' }, (i + 1) + ' / ' + steps.length + '  ·  ' + s.label, !s.ok && '  /  STOP'),
      h('div', { class: 'fd-frame' }, h('b', {}, s.from), h('span', {}, s.ok ? '→' : '×'), h('b', {}, s.to)),
      s.working && h('div',{class:'fd-working'},s.working),
      h('samp', {}, s.detail),
      changed && h('div',{class:'fd-earlier'},example?'Working example  /  ':'Previous  /  ',prior.detail),
      h('p', {}, s.why));
  }
  const jump = stop < 0 ? null : h('button', { class: 'btn small ghost', type: 'button',
    onclick: () => { cursor.path = stop; choose(stop, paths[stop].steps.length - 1); } }, 'First stop');
  if (jump) controls.append(jump);
  // A repaired route can insert a next-hop decision before ARP. Follow
  // the same measurement even when that moves it to a different position.
  const matching = paths[chosen].name === cursor.name && cursor.step
    ? paths[chosen].steps.findIndex(step => sameStep(cursor.step, step)) : -1;
  choose(chosen, matching >= 0 ? matching : cursor.index || 0);
  return h('details', { class: 'fd-follow', open: cursor.open, ontoggle: e => { cursor.open = e.target.open; } },
    h('summary', {}, paths.some(p=>p.steps.some(s=>s.check!=null)) ? 'Walk the checks' : 'Follow the signal', h('span', {}, stop < 0 ? 'Step by step' : 'Check ' + paths[stop].name)),
    paths.length > 1 && h('div', { class: 'fd-buttons', role: 'group', 'aria-label': 'Select a path' }, tabs),
    ladder, current, controls);
}
