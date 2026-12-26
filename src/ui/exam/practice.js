// Practice: questions one at a time, an explanation for every answer, and what was missed comes back a few questions
// later and again on another day.
import { h, segments, fmtDuration } from '../dom.js';
import { icon } from '../icons.js';
import { paperMark, formName } from '../forms.js';
import { PLACE } from '../../brand/halden.js';
import { objective, SYLLABUS } from '../../exam/syllabus.js';
import { choose, Session, dueList, missedList, standing, RULES, previewQuestion } from '../../game/exam.js';
import { seedOf, rngOf } from '../../exam/rng.js';
import { answered } from '../../exam/items.js';
import { question, keyChoice, number } from './question.js';
import { rich } from './blocks.js';
import { pickWords, askable, SETS } from './words.js';
import { fieldMission } from '../../field/index.js';
import { recallRound } from '../../field/recall.js';
import { fieldPractice } from './field-practice.js';

const SIZES = [10, 20, 40];

/** What to practice: the day's mix, one objective, or one kind of generated question. */
function setup(x) {
  const now = x.now();
  const due = dueList(x.st, x.bank, now).length, missed = missedList(x.st, x.bank, now).length;
  const open = standing(x.st, x.bank, now).filter(o => o.read || x.st.tried[o.id]);
  let size = x.st.size || 20;
  const seg = segments(SIZES.map(n => [n, String(n)]), size, n => { size = x.st.size = n; }, { 'aria-label': 'Number of questions' });
  const begun = x.desk.get('practice');
  const weak = open.filter(o => o.n.seen > 0).sort((a, b) => b.n.seen / b.total - a.n.seen / a.total).slice(0, 4);
  return h('div', { class: 'x-setup' },
    h('section', { class: 'card sheet holes' }, h('div', { class: 'hd' }, h('div', { class: 'fh' }, h('span', { class: 'org' }, paperMark(18), PLACE.org), h('span', {}, formName('drill'))), h('h2', {}, 'Practice')),
      h('div', { class: 'bd' },
        h('p', {}, due || missed ? `${due} ${due === 1 ? 'question is' : 'questions are'} due, ${missed} ${missed === 1 ? 'was' : 'were'} missed. The mix takes those first and fills up with new ones from the pages you have opened.` : open.length ? 'Nothing is due. The mix brings new questions from the pages you have opened.' : 'You have not opened a page of the manual yet. You can still start: pick an objective below and find out what you already know.'),
        h('div', { class: 'form' }, h('div', { class: 'lab' }, 'Questions'), seg),
        weak.length ? h('div', {}, h('h4', { 'aria-level': 3 }, 'Where you missed the most'), h('div', { class: 'chips' }, weak.map(o => h('button', { class: 'chip', type: 'button', onclick: () => x.show('practice', { objective: o.id, size, start: true }) }, `${o.id} ${o.title}`)))) : null,
        h('h4', { 'aria-level': 3 }, 'One objective'), h('div', { class: 'x-pick' }, SYLLABUS.map(o => h('button', { type: 'button', class: 'x-row', onclick: () => x.show('practice', { objective: o.id, size, start: true }) }, h('b', { class: 'mono' }, o.id), h('span', {}, o.title))))),
      h('div', { class: 'ft' }, h('button', { class: `btn ${begun ? '' : 'primary'}`, type: 'button', disabled: !open.length, onclick: () => x.show('practice', { size, start: true }) }, 'Start the mix', begun ? null : icon('go')),
        begun ? h('button', { class: 'btn primary', type: 'button', onclick: () => x.show('practice', begun.args) }, `Continue: ${begun.view.session.left} to go`, icon('go')) : null)));
}

/** `ids`: just these questions. `words`: a deck of words ('short' or 'asks') instead of questions about the points. */
export function practice(x, { objective: obj = null, size = 20, news = false, start = false, ids = null, words = null, order = null } = {}) {
  if (!start && !ids) return { el: setup(x), title: 'Practice' };
  const now = x.now();
  const job = fieldMission(order);
  const list = job ? recallRound(job,x.bank,x.st,now) : words ? pickWords(x.st, askable(x.st, x.bank.decks[words]), now, size, rngOf('words', now)) : ids || choose(x.st, x.bank, { size, objective: obj, news, now });
  if (!list.length) return { el: h('div', { class: 'x-setup' }, h('section', { class: 'card sheet holes' }, h('div', { class: 'hd' }, h('h2', {}, 'No questions here yet')), h('div', { class: 'bd' }, h('p', {}, 'Open a page of the manual first.')), h('div', { class: 'ft' }, h('button', { class: 'btn primary', type: 'button', onclick: () => x.show('manual') }, 'Open the manual')))), title: 'Practice' };
  const s = new Session(x.st, x.bank, list, { seed: seedOf(now), clock: x.now });
  x.log('exam-practice', { objective: obj, n: list.length });
  let since = now, left = 0;
  let answer = null;
  const el = h('div', { class: 'x-session' });
  const name = job ? job.id+' · '+job.title : words ? SETS[words] : obj ? `${obj} ${objective(obj).title}` : 'Mixed practice';

  const submit = () => {
    if (!s.cur || s.cur.result || !answered(s.cur.item, answer)) return;
    const r = s.answer(answer);
    x.save();
    x.sound?.(r.right ? 'ok' : 'miss');
    draw();
  };
  const go = sure => { s.next({ sure }); answer = null; x.save(); draw(); };
  const change = (v, quiet) => {
    answer = v;
    if (s.cur.item.kind === 'one') { submit(); return; }
    if (quiet) { el.querySelector('.x-submit').disabled = !answered(s.cur.item, answer); return; }
    draw(true);
  };

  function draw(keep) {
    const held = keep && el.contains(document.activeElement) ? [...el.querySelectorAll('button,select,input')].indexOf(document.activeElement) : -1;
    if (s.done) { x.st.read ||= {}; finish(); return; }
    const c = s.cur;
    const { item, view, result } = c;
    if (!keep && !result) previewQuestion(x.st, x.bank, c.id, x.now());
    const miss = result && !result.right;
    const sec = x.bank.sectionFor(item);
    el.replaceChildren(
      h('div', { class: 'x-prog', role: 'img', 'aria-label': `${s.i} done, ${s.left} to go` }, s.log.map(q => h('i', { class: q.right && q.sure ? (q.first ? 'ok' : 'late') : 'no' })), h('i', { class: 'cur' }), Array.from({ length: s.left - 1 }, () => h('i'))),
      h('article', { class: 'x-card sheet holes', tabindex: -1, 'aria-label': 'Question' },
        h('div', { class: 'fh' }, h('span', { class: 'org' }, paperMark(16), name), h('span', {}, c.turn > 1 ? 'Once more' : `${s.i + 1} of ${s.queue.length}`)),
        question(item, view, { answer: result ? result.value : answer, change, result, ctx: { ...x.ctx, quiet: !result } }),
        result ? h('div', { class: `x-res ${miss ? 'no' : 'ok'}`, role: 'status' }, h('b', {}, miss ? 'Not yet.' : 'Right.'), ' ', rich(item.why, x.ctx),
          sec ? h('p', {}, h('button', { class: 'linkish', type: 'button', onclick: () => x.show('manual', { objective: sec.obj, section: sec.id }) }, `Look it up: ${sec.obj} ${sec.title}`)) : null, number(x.bank.numberOf(c.id, c.seed))) : null,
        h('div', { class: 'bn-actions' },
          result ? [h('button', { class: 'btn primary x-next', type: 'button', onclick: () => go(true) }, s.left > 1 || miss ? 'Next' : 'Finish', icon('go')), miss ? null : h('button', { class: 'btn ghost x-guess', type: 'button', title: 'Counts as not known, and comes back', onclick: () => go(false) }, 'I guessed')]
            : item.kind === 'one' ? h('p', { class: 'x-how' }, x.host.touch ? 'Tap an answer.' : 'Click an answer, or press its letter.') : h('button', { class: 'btn primary x-submit', type: 'button', disabled: !answered(item, answer), onclick: submit }, 'Answer'))));
    if (held >= 0) [...el.querySelectorAll('button,select,input')][held]?.focus({ preventScroll: true });
    else if (result) { el.querySelector('.x-next').focus({ preventScroll: true }); el.querySelector('.x-res').scrollIntoView({ block: 'nearest', behavior: x.host.calm ? 'auto' : 'smooth' }); }
    else { el.querySelector('.x-card').focus({ preventScroll: true }); el.closest('.x-view')?.scrollTo(0, 0); if (item.kind === 'type' && !x.host.touch) el.querySelector('.field').focus(); }
  }

  function finish() {
    const sum = s.summary();
    if (!s.closed) { s.closed = true; x.log('exam-session', { objective: obj, asked: sum.asked, right: sum.right, secs: sum.secs }); }
    const now2 = x.now();
    const o = obj ? standing(x.st, x.bank, now2).find(q => q.id === obj) : null;
    el.replaceChildren(h('section', { class: 'card sheet holes x-card' }, h('div', { class: 'hd' }, h('div', { class: 'fh' }, h('span', { class: 'org' }, paperMark(18, 1), name), h('span', {}, formName('drill'))), h('h2', {}, `${sum.right} of ${sum.asked} on the first try`)),
      h('div', { class: 'bd' }, h('p', {}, `${fmtDuration(Math.max(sum.secs, 1))} of answering${sum.asked ? `, ${Math.round(sum.secs / Math.max(1, s.log.length))} seconds a question. The exam leaves you 60 on average, and its practical questions take more` : ''}.`),
        o && o.n.new ? h('p', {}, `${o.n.new} of ${o.total} points of ${obj} have not been asked yet.`) : null,
        fieldPractice(x,sum.missed),
        sum.missed.length ? h('div', {}, h('h4', { 'aria-level': 3 }, 'To look at again'), h('ul', { class: 'clean' }, sum.missed.map(i => { const sec = x.bank.sectionFor(i); return h('li', {}, rich(i.q, { quiet: true }), sec ? [' ', h('button', { class: 'linkish', type: 'button', onclick: () => x.show('manual', { objective: sec.obj, section: sec.id }) }, `${sec.obj} ${sec.title}`)] : null); }))) : h('p', {}, 'Nothing missed. The real test is whether you still know it in a few days.'),
        h('p', { class: 'small muted' }, words ? `What you missed comes first in the rounds from tomorrow on. What you knew comes back once you have been asked all of them.` : `What you missed comes back tomorrow. What you knew is asked again after ${RULES.steps[1]} day at first, then after ${RULES.steps.slice(2, -1).join(', ')} and ${RULES.steps[RULES.steps.length - 1]} days, with another question where there is one.`)),
      h('div', { class: 'ft' }, h('button', { class: 'btn', type: 'button', onclick: () => x.show('record') }, 'Where I stand'), h('button', { class: 'btn primary', type: 'button', onclick: () => x.show('practice', { objective: obj, words, size: Math.max(size, 10), news, order, start: true }) }, job?'Three more':'Another round', icon('go')))));
    el.querySelector('.x-card').tabIndex = -1;
    el.querySelector('.x-card').focus({ preventScroll: true });
  }

  const keys = e => {
    if (s.done || e.ctrlKey || e.metaKey || e.altKey) return false;
    const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement;
    const c = s.cur;
    if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) { if (c.result) go(true); else submit(); return true; }
    if (typing || c.result) return false;
    const k = keyChoice(c.item, c.view, e.key);
    if (k === null) return false;
    if (c.item.kind === 'one') change(k);
    else change((answer || []).includes(k) ? answer.filter(q => q !== k) : [...(answer || []), k]);
    return true;
  };
  return {
    el, title: name, keys, session: s, desk: 'practice', back: { on: 'practice' },
    // back from the manual: the time spent there is no time for answering
    shown: () => { since = x.now(); if (left && s.cur) s.cur.t0 += since - left; draw(); },
    leave: () => { left = x.now(); x.minutes((left - since) / 60000); x.save(); },
    busy: () => !s.done && (s.i > 0 || !!s.cur.result),
  };
}
