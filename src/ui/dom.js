// Minimal DOM helpers (no framework): elements, modal overlays with keyboard handling, and in-game dialogs.
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'html') el.innerHTML = v;
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  return addChildren(el, ...children);
}

// Native append stringifies null, false and arrays of elements. Treat a
// conditional UI group the same when appending as when first building it.
export function addChildren(el, ...children) {
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

export function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }

export function esc(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),summary,[tabindex]:not([tabindex="-1"])';
let dialogs = 0;

/** What goes on below the lower edge of `box` says so: `host` gets the class "more" (styles.css). */
export function saysMore(box, host = box) {
  const more = () => host.classList.toggle('more', box.scrollHeight - box.scrollTop - box.clientHeight > 8);
  const watch = new ResizeObserver(more);
  watch.observe(box);
  for (const el of box.children) watch.observe(el);
  box.addEventListener('scroll', more, { passive: true });
  more();
  return watch;
}

/**
 * A modal layer. The dialog itself takes the focus (never its main button: a key pressed for the console must not
 * confirm a card that has just appeared), Tab stays inside, Escape closes it if it can be closed, and the focus
 * returns to where it was. Remove it with `ov.remove()`.
 */
export function overlay(content, { onClose, dismissable = true, cls = '' } = {}) {
  const before = document.activeElement;
  const ov = h('div', { class: `overlay ${cls}` }, content);
  if (!content.hasAttribute('role')) content.setAttribute('role', 'dialog');
  content.setAttribute('aria-modal', 'true');
  const head = content.querySelector('h2');
  if (head && !content.hasAttribute('aria-label')) { head.id ||= `dlg-${++dialogs}`; content.setAttribute('aria-labelledby', head.id); }
  content.tabIndex = -1;
  ov.closeByUser = onClose || null;
  if (dismissable) ov.addEventListener('pointerdown', e => { if (e.target === ov && onClose) onClose(); });
  ov.addEventListener('keydown', e => {
    if (e.defaultPrevented) return;
    if (e.key === 'Escape' && onClose) { e.preventDefault(); e.stopPropagation(); onClose(); return; }
    if (e.key !== 'Tab') return;
    const els = [...content.querySelectorAll(FOCUSABLE)].filter(el => el.getClientRects().length);
    if (!els.length) { e.preventDefault(); return; }
    const at = els.indexOf(document.activeElement);
    if (e.shiftKey ? at <= 0 : at === els.length - 1) { e.preventDefault(); els[e.shiftKey ? els.length - 1 : 0].focus(); }
  });
  document.getElementById('ui').append(ov);
  content.focus({ preventScroll: true });
  const bd = content.querySelector(':scope > .bd');
  const watch = bd && saysMore(bd, content);
  const rm = ov.remove.bind(ov);
  ov.remove = () => { watch?.disconnect(); rm(); if (before && before !== document.body && before.isConnected) before.focus({ preventScroll: true }); };
  return ov;
}

/**
 * Put the cursor into a field of a window that has just been opened: a moment later, or the key that opened the window
 * would be typed into it. If a question has come up on top of it by then, or whoever plays has already gone to another
 * control of the window, the keyboard stays there.
 */
export function focusSoon(ov, field, then) {
  // A fast Tab or pointer press may already have chosen another control.
  // The overlay only owns the default focus while its dialog is selected.
  const initial = document.activeElement;
  setTimeout(() => {
    if (initial === document.activeElement && initial === ov.firstElementChild && ov.isConnected) {
      field.focus();
      then?.();
    }
  }, 30);
}

/** Hand a text to the player as a file. It stays on this computer. */
export function saveFile(name, text) {
  const a = h('a', { href: URL.createObjectURL(new Blob([text], { type: 'application/json' })), download: name });
  document.body.append(a);
  a.click();
  a.remove();
}

/**
 * Ask in the game's own voice instead of a browser dialog. Resolves to true/false, or with `input` (a placeholder)
 * to the text or null. `cancel: null` makes it a plain message.
 */
export function ask({ title, text, ok = 'OK', cancel = 'Cancel', danger = false, input = null }) {
  return new Promise(resolve => {
    const field = input === null ? null : h('input', { class: 'field', type: 'text', maxlength: 400, 'aria-label': title, placeholder: input });
    const no = cancel ? h('button', { class: 'btn', type: 'button', onclick: () => done(false) }, cancel) : null;
    const yes = h('button', { class: `btn ${danger ? 'danger' : 'primary'}`, type: 'submit' }, ok);
    const form = h('form', { class: 'card glass ask', onsubmit: e => { e.preventDefault(); done(true); } },
      h('div', { class: 'hd' }, h('h2', {}, title)), h('div', { class: 'bd' }, text ? h('p', {}, text) : null, field), h('div', { class: 'ft' }, no, yes));
    const ov = overlay(form, { onClose: () => done(false), cls: 'ask-ov' });
    const done = v => { ov.remove(); resolve(field ? (v && field.value.trim()) || null : v); };
    (field || no || yes).focus();
  });
}

/** One line of console output. Lines in columns keep them on a phone and scroll sideways there. */
export const outLine = text => h('div', { class: /\S {2,}\S/.test(text) ? 'ln columnar' : 'ln' }, text);

/**
 * What a console has printed. It is a live region, so only new lines are added: a screen reader announces the answer to
 * a command and not the whole session again. A line is an object that stays the same between two calls of show();
 * `draw` makes its element, or null for a line that is not shown.
 */
export class Transcript {
  constructor(cls, draw, max = 400) {
    this.el = h('div', { class: `term scroll ${cls}`, role: 'log', 'aria-live': 'polite' });
    this.draw = draw;
    this.max = max;
    this.nodes = new Map();
  }

  show(lines) {
    const list = lines.slice(-this.max);
    const keep = new Set(list);
    for (const [l, el] of this.nodes) if (!keep.has(l)) { el?.remove(); this.nodes.delete(l); }
    for (const l of list) {
      if (this.nodes.has(l)) continue;
      const el = this.draw(l);
      this.nodes.set(l, el);
      if (el) this.el.append(el);
    }
    this.el.scrollTop = this.el.scrollHeight;
  }
}

/** The line a command was typed on. */
export const cmdLine = l => h('div', { class: 'ln cmd' }, h('span', { class: 'pr' }, `${l.prompt} `), l.text);
/** A note beside a console's output. The label in front of it says who speaks, so the text does not say it a second time. */
export const noteLine = l => h('span', { class: ['note', ...['coach', 'sim', 'lesson'].filter(k => l[k])].join(' ') }, l.text.replace(/^(?:trainer|simulator|training image): +(.)/, (all, c) => c.toUpperCase()));

/**
 * What is taken off the page forgets how far it was scrolled. Remember it for `root` and everything in it that scrolls;
 * the function returned puts it back.
 */
export function keepScroll(root) {
  const at = [root, ...root.querySelectorAll('.scroll')].filter(e => e.scrollTop || e.scrollLeft).map(e => [e, e.scrollTop, e.scrollLeft]);
  return () => { for (const [e, top, left] of at) e.scrollTo({ top, left, behavior: 'instant' }); };
}

/** One out of a few: a row of buttons, the chosen one pressed. The buttons stay, so the keyboard keeps its place on them. */
export function segments(options, value, onPick, attrs = {}) {
  const btns = options.map(([v, label]) => h('button', { type: 'button', onclick: () => { mark(v); onPick(v); } }, label));
  const mark = v => btns.forEach((b, i) => { b.classList.toggle('on', options[i][0] === v); b.setAttribute('aria-pressed', String(options[i][0] === v)); });
  mark(value);
  return h('div', { class: 'seg', role: 'group', ...attrs }, btns);
}

/** A strip of tabs (arrow keys move along it). onShow(name) runs for every choice; call select(name) to mark it. */
export function tabBar(defs, onShow, label) {
  const btns = {};
  const el = h('div', { class: 'tabs', role: 'tablist', 'aria-label': label }, defs.map(([k, text]) => (btns[k] = h('button', { class: 'tab', role: 'tab', onclick: () => onShow(k) }, text))));
  el.addEventListener('keydown', e => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const names = Object.keys(btns);
    const k = names[(names.findIndex(n => btns[n] === document.activeElement) + step + names.length) % names.length];
    onShow(k);
    btns[k].focus();
  });
  const select = name => {
    for (const [k, b] of Object.entries(btns)) {
      b.classList.toggle('on', k === name);
      b.setAttribute('aria-selected', String(k === name));
      b.tabIndex = k === name ? 0 : -1;
    }
  };
  return { el, btns, select };
}

export function fmtDuration(sec) {
  sec = Math.max(0, Math.round(sec));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m ? `${m}m ${String(s).padStart(2, '0')}s` : `${s}s`;
}
