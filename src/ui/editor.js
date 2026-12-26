// GNU nano look-alike for editing config files on Linux hosts. As in nano 7: Ctrl+O asks for the file name (Enter
// confirms), Ctrl+S writes at once, and Ctrl+X asks what to do with unsaved changes: Y, N or Ctrl+C.
import { h, clear, overlay, focusSoon } from './dom.js';

/** As nano counts: an empty last line, behind the final line break, is none. */
export const countLines = text => { const n = text.split('\n').length - (/(^|\n)$/.test(text) ? 1 : 0); return `${n} line${n === 1 ? '' : 's'}`; };

export function openEditor(app, { dev, path, text, isNew }, onDone) {
  let dirty = false;
  let asking = null; // the question on the message line: { keys: { y: fn, n: fn, c: fn, Enter: fn } }
  const ta = h('textarea', { spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off', 'aria-label': `editing ${path}` });
  ta.value = text;
  const gutter = h('div', { class: 'ed-gutter', 'aria-hidden': 'true' });
  const status = h('span', {}, isNew ? '[ New File ]' : '');
  const msg = h('div', { class: 'ed-msg', role: 'status' }, isNew ? '[ New File ]' : `[ Read ${countLines(text)} ]`);
  const top = h('div', { class: 'ed-top' }, h('span', {}, 'GNU nano 7.2'), h('span', {}, path), status);
  const lines = () => { gutter.textContent = ta.value.split('\n').map((_, i) => String(i + 1)).join('\n'); };
  lines();
  ta.addEventListener('scroll', () => { gutter.scrollTop = ta.scrollTop; });
  ta.addEventListener('input', () => { dirty = true; status.textContent = 'Modified'; lines(); });
  const keys = h('div', { class: 'ed-keys' });
  const key = (k, label, fn) => h('button', { type: 'button', onclick: () => { fn(); if (app.editorOpen) ta.focus(); } }, h('b', {}, k), label);
  const plainKeys = () => clear(keys).append(key('^O', 'Write Out', writeOut), key('^S', 'Save', save), key('^X', 'Exit', exit), h('span', { class: 'tip' }, 'Edits take effect only when the service reloads or restarts.'));
  const answer = () => { asking = null; ta.readOnly = false; plainKeys(); };
  const question = (q, opts) => {
    asking = Object.fromEntries(opts.map(([k, , , fn]) => [k, fn]));
    ta.readOnly = true;
    msg.textContent = q;
    clear(keys).append(...opts.map(([, shown, label, fn]) => key(shown, label, fn)));
  };
  const cancelled = () => { answer(); msg.textContent = '[ Cancelled ]'; };
  const save = () => {
    app.saveFile(dev, path, ta.value);
    dirty = false;
    status.textContent = '';
    msg.textContent = `[ Wrote ${countLines(ta.value)} ]`;
  };
  const writeOut = (then = null) => question(`File Name to Write: ${path}`, [['enter', 'Enter', 'Write this file', () => { answer(); save(); then?.(); }], ['c', '^C', 'Cancel', cancelled]]);
  const exit = () => {
    if (!dirty) return close();
    question('Save modified buffer?', [['y', ' Y', 'Yes', () => writeOut(close)], ['n', ' N', 'No', close], ['c', '^C', 'Cancel', cancelled]]);
  };
  const close = () => { app.editorOpen = false; ov.remove(); onDone?.(); app.focusTerminal(); };
  const ed = h('div', { class: 'editor', role: 'dialog', 'aria-label': 'Text editor' }, top, h('div', { class: 'ed-body' }, gutter, ta), msg, keys);
  ed.addEventListener('keydown', e => {
    e.stopPropagation();
    const k = e.key.toLowerCase();
    if (asking) {
      if (e.key === 'Shift' || e.key === 'Control' || (e.target.tagName === 'BUTTON' && (k === 'enter' || k === ' ' || k === 'tab'))) return;
      e.preventDefault();
      if (k === 'c' && !e.ctrlKey) return;
      asking[k]?.();
      return;
    }
    if (e.ctrlKey && k === 'o') { e.preventDefault(); writeOut(); }
    else if (e.ctrlKey && k === 's') { e.preventDefault(); save(); }
    else if (e.ctrlKey && k === 'x') { e.preventDefault(); exit(); }
    else if (e.key === 'Tab' && e.target === ta && !e.shiftKey) { e.preventDefault(); ta.setRangeText('    ', ta.selectionStart, ta.selectionEnd, 'end'); ta.dispatchEvent(new Event('input')); }
    else if (e.key === 'Escape') e.preventDefault();
  });
  plainKeys();
  const ov = overlay(ed, { dismissable: false, cls: 'editor-ov' });
  ov.style.zIndex = 25;
  app.editorOpen = true;
  focusSoon(ov, ta, () => { ta.setSelectionRange(0, 0); ta.scrollTop = 0; });
  return ov;
}
