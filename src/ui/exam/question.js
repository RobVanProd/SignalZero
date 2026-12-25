// One question on the screen, for practice and for mock papers. The caller owns the answer: `change(value)` reports
// what the player did, and the question is drawn again from item, view, answer and (in practice, after the answer) the
// result. Keys: 1 to 6 or A to F choose, Enter confirms (handled by the caller).
import { h } from '../dom.js';
import { icon } from '../icons.js';
import { solution, NUMBER } from '../../exam/items.js';
import { plain } from '../../exam/markup.js';
import { block, rich } from './blocks.js';
import { choice } from './choice.js';

export const LETTERS = 'ABCDEFGH';

function option(item, i, k, { answer, change, result, ctx }) {
  const o = item.options[i];
  const chosen = item.kind === 'many' ? (answer || []).includes(i) : answer === i;
  const verdict = result ? (o.ok ? 'right' : chosen ? 'wrong' : 'other') : '';
  const pick = () => { if (result) return; if (item.kind === 'one') change(i); else change(chosen ? answer.filter(x => x !== i) : [...(answer || []), i]); };
  return h('li', { class: `x-opt ${verdict} ${chosen ? 'sel' : ''}` },
    h('button', { type: 'button', role: item.kind === 'many' ? 'checkbox' : 'radio', 'aria-checked': String(chosen), disabled: !!result, onclick: pick },
      h('span', { class: 'x-l', 'aria-hidden': 'true' }, result && (o.ok || chosen) ? icon(o.ok ? 'check' : 'close', 14) : LETTERS[k]), h('span', { class: 'x-ot' }, rich(o.t, ctx))),
    result && !o.ok && o.why ? h('p', { class: 'x-why' }, chosen ? h('span', { class: 'vh' }, 'Your answer, and wrong: ') : null, rich(o.why, ctx)) : null,
    result && o.ok ? h('span', { class: 'vh' }, 'This is right.') : null);
}

/** Steps are put in order by tapping them one after the other; tapping again takes a step out. */
function order(item, view, { answer, change, result, ctx }) {
  const seq = answer || [];
  const list = result ? solution(item) : view.steps;
  return h('ol', { class: `x-opts x-order ${result ? 'done' : ''}`, 'aria-label': 'Steps' }, list.map(s => {
    const at = seq.indexOf(s);
    const ok = result && seq[item.steps.indexOf(s)] === s;
    return h('li', { class: `x-opt ${at >= 0 ? 'sel' : ''} ${result ? (ok ? 'right' : 'wrong') : ''}` },
      h('button', { type: 'button', disabled: !!result, 'aria-label': `${s}${at >= 0 ? `, step ${at + 1}` : ', not placed yet'}`, onclick: () => change(at >= 0 ? seq.filter(x => x !== s) : [...seq, s]) },
        h('span', { class: 'x-l' }, result ? String(item.steps.indexOf(s) + 1) : at >= 0 ? String(at + 1) : ''), h('span', { class: 'x-ot' }, rich(s, ctx), result && !ok ? h('small', {}, ` you had it at ${at + 1 || 'no place'}`) : null)));
  }));
}

function match(item, view, { answer, change, result, ctx }) {
  const now = answer || {};
  return h('div', { class: 'x-match' }, view.left.map(l => {
    const want = item.pairs.find(p => p[0] === l)[1];
    const ok = result && now[l] === want;
    const sel = choice({ list: view.right, value: now[l], label: plain(l), disabled: !!result, change: r => change({ ...now, [l]: r }) });
    return h('div', { class: `x-pair ${result ? (ok ? 'right' : 'wrong') : ''}` }, h('span', { class: 'x-left' }, rich(l, ctx)), sel, result ? h('span', { class: 'x-v' }, icon(ok ? 'check' : 'close', 14), ok ? h('span', { class: 'vh' }, 'right') : want) : null);
  }));
}

function typed(item, { answer, change, result }) {
  const input = h('input', { class: 'field', type: 'text', value: answer || '', disabled: !!result, spellcheck: 'false', autocomplete: 'off', autocapitalize: 'off', 'aria-label': 'Your answer', placeholder: item.hint || 'type your answer', oninput: e => change(e.target.value, true) });
  return h('div', { class: `x-type ${result ? (result.right ? 'right' : 'wrong') : ''}` }, input, result && !result.right ? h('p', { class: 'x-want' }, 'Right would be ', h('code', {}, item.accept[0])) : null);
}

/** The question itself, its exhibit and its answers. */
export function question(item, view, opts) {
  const { ctx } = opts;
  const body = item.kind === 'order' ? order(item, view, opts) : item.kind === 'match' ? match(item, view, opts) : item.kind === 'type' ? typed(item, opts)
    : h('ul', { class: 'x-opts', role: item.kind === 'one' ? 'radiogroup' : 'group', 'aria-label': item.kind === 'one' ? 'Answers' : `Answers, choose ${NUMBER[item.need] || item.need}` }, view.order.map((i, k) => option(item, i, k, opts)));
  return h('div', { class: 'x-q' }, h('p', { class: 'x-stem' }, rich(item.q, ctx)), item.show ? block(item.show, ctx) : null,
    item.kind === 'order' && !opts.result ? h('p', { class: 'x-how' }, 'Tap the steps one after the other, first step first. Tap again to take one out.') : null, body);
}

/** The number to quote when a question is wrong. Shown once it is answered. */
export const number = no => h('small', { class: 'x-no' }, `No. ${no}`);

/** Is there something to confirm? */
export function complete(item, answer) {
  if (item.kind === 'one') return Number.isInteger(answer);
  if (item.kind === 'many') return (answer || []).length === item.need;
  if (item.kind === 'order') return (answer || []).length === item.steps.length;
  if (item.kind === 'match') return item.pairs.every(([l]) => answer?.[l]);
  return !!String(answer || '').trim();
}

/** The option a key stands for, or null. */
export function keyChoice(item, view, key) {
  if (!view.order && !view.steps) return null;
  const k = /^[1-8]$/.test(key) ? Number(key) - 1 : /^[a-h]$/i.test(key) ? key.toLowerCase().charCodeAt(0) - 97 : -1;
  if (view.order) return k >= 0 && k < view.order.length ? view.order[k] : null;
  return k >= 0 && k < view.steps.length ? view.steps[k] : null;
}
