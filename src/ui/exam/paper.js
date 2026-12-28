// The mock exam: a paper with the real one's shape and clock. Nothing is marked before it is handed in. A paper that is
// interrupted (closed tab, reload) goes on where it stopped, and the report says so.
import { fieldPractice } from './field-practice.js';
import { h, clear, ask, segments, keepScroll, fmtDuration, saveFile } from '../dom.js';
import { icon } from '../icons.js';
import { paperMark, stamp, formName } from '../forms.js';
import { PLACE } from '../../brand/halden.js';
import { DOMAINS, EXAM } from '../../exam/syllabus.js';
import { afterPaper, dropPaper, PAPERS, RULES, buildPaper, markPaper, recordPaper, recordJob, isNew, paperPasses, checkExposure } from '../../game/exam.js';
import { resultFile, seenBefore } from '../../game/exam-result.js';
import { mark, answered, present } from '../../exam/items.js';
import { rngOf } from '../../exam/rng.js';
import { Attempt } from '../../exam/practical.js';
import { question, keyChoice, number } from './question.js';
import { PracticalPane } from './practical.js';
import { rich } from './blocks.js';

const pct = v => `${Math.round(v * 100)}%`;
/** Nothing chosen, or everything taken back again. */
const blank = v => v === undefined || v === null || v === '' || (typeof v === 'object' && !Object.keys(v).length);
const clock = s => `${s < 0 ? '-' : ''}${Math.floor(Math.abs(s) / 60)}:${String(Math.floor(Math.abs(s) % 60)).padStart(2, '0')}`;

/** Written questions that are new to this player. A full paper takes 50 to 60 of them, the rest are drills and practicals. */
const newLeft = (st, bank, now) => [...bank.items.keys()].filter(id => isNew(st, bank, id, now)).length;

function intro(x) {
  const left = newLeft(x.st, x.bank, x.now());
  const run = x.st.running;
  let kind = 'full';
  const seg = segments(Object.entries(PAPERS).map(([k, p]) => [k, p.name]), kind, k => { kind = k; say(); }, { 'aria-label': 'Length' });
  const about = h('p', {}), pace = h('li', {});
  const say = () => { const p = PAPERS[kind]; pace.textContent = `A pace that works: five minutes for a practical, forty seconds for any other question. That leaves ${Math.floor(p.minutes - 5 * p.practicals - (p.questions - p.practicals) * 40 / 60)} minutes for what you have flagged.`; about.replaceChildren(h('b', {}, `${p.questions} questions in ${p.minutes} minutes`), `, ${p.practicals} of them practical. ${kind === 'full' ? 'This is the size of the real exam, and the only one that counts toward the bar.' : 'Good for getting used to the clock. It does not count toward the bar.'}`); };
  say();
  const lost = x.st.lost;
  delete x.st.lost;
  const begin = () => { x.st.running = { paper: buildPaper(x.st, x.bank, { kind, seed: x.now() % 1e9, now: x.now() }), answers: {}, flags: [], times: {}, used: 0, breaks: 0, i: 0, before: seenBefore(x.st) }; x.log('exam-paper-start', { kind }); x.save(); x.show('paper', { run: true }); };
  return h('div', { class: 'x-setup' }, h('section', { class: 'card sheet holes' }, h('div', { class: 'hd' }, h('div', { class: 'fh' }, h('span', { class: 'org' }, paperMark(18), PLACE.org), h('span', {}, formName('paper'))), h('h2', {}, run ? 'A mock exam is waiting' : 'Mock exam')),
    h('div', { class: 'bd' }, lost ? h('p', {}, h('b', {}, 'The mock exam you started cannot be continued.'), ' An update of the game has changed some of its questions. It was not graded.') : null, run ? h('p', {}, `${PAPERS[run.paper.kind].name}, question ${run.i + 1} of ${run.paper.list.length}, ${clock(run.paper.minutes * 60 - run.used)} left on the clock.`) : [
      h('div', { class: 'form' }, h('div', { class: 'lab' }, 'Length'), seg), about,
      h('h4', { 'aria-level': 3 }, 'As on exam day'), h('ul', { class: 'clean' }, h('li', {}, 'Practical questions come first. Stuck on one? Flag it, move on, come back: they take the most time.'), pace, h('li', {}, 'You can go back and change answers until you hand it in. An empty answer is always wrong, so guess rather than leave a blank.'), h('li', {}, 'Read the last sentence of a question twice. One word in it, such as FIRST, BEST or NOT, often decides the answer. ', h('button', { class: 'linkish', type: 'button', onclick: () => x.show('words', { set: 'asks' }) }, 'How the exam asks')), h('li', {}, 'No score, no explanations and no manual until the end.')),
      h('p', {}, `The real exam has at most ${EXAM.questions} questions in ${EXAM.minutes} minutes, and you pass with ${EXAM.pass} on a scale from ${EXAM.scale[0]} to ${EXAM.scale[1]}. How answers turn into that number is not published, so this mock exam reports a plain percentage, and our bar of ${pct(RULES.paper.overall)} is deliberately high.`),
      h('p', { class: 'small' }, `${left > 150 ? '' : 'Only '}${left} questions in this course are new to you: never asked, or not for two months. A full exam counts toward the bar if two thirds of its questions are new. ${left > 150 ? '' : 'For the next few weeks, a practice test by someone else tells you more than ours.'}`)]),
    h('div', { class: 'ft' }, x.st.last ? h('button', { class: 'btn ghost', type: 'button', onclick: () => x.show('paper', { report: true }) }, 'Last report') : null, run ? h('button', { class: 'btn danger', type: 'button', onclick: async () => { if (await ask({ title: 'Throw the exam away?', text: 'It will not be graded or recorded. The questions you have looked at no longer count as new.', ok: 'Throw away', cancel: 'Keep it', danger: true })) { dropPaper(x.st, x.now()); x.save(); x.show('paper'); } } }, 'Throw away') : null,
      h('button', { class: 'btn primary', type: 'button', onclick: run ? () => { run.breaks++; x.show('paper', { run: true }); } : begin }, run ? 'Continue' : 'Start the clock', icon('go')))));
}

function sit(x) {
  const R = x.st.running;
  const { list, minutes } = R.paper;
  const el = h('div', { class: 'x-paper' });
  const time = h('span', { class: 'x-time', role: 'timer' });
  const main = h('div', { class: 'x-main scroll' });
  const grid = h('div', { class: 'x-grid90', role: 'group', 'aria-label': 'Questions' });
  const where = h('b', {});
  const flag = h('button', { class: 'btn small', type: 'button', onclick: () => { R.flags = R.flags.includes(R.i) ? R.flags.filter(k => k !== R.i) : [...R.flags, R.i]; status(); x.save(); } });
  const back = h('button', { class: 'btn', type: 'button', onclick: () => go(R.i - 1) }, 'Back');
  const fwd = h('button', { class: 'btn primary', type: 'button', onclick: () => (R.i + 1 < list.length ? go(R.i + 1) : hand()) });
  let pane = null, last = x.now(), over = false;
  // The clock measures; it does not count ticks, because a browser slows the timers of a hidden tab. A gap of more than
  // 90 seconds means that the computer slept: that is a break, and the report says so. It ends with the time of the
  // paper: however late the last tick comes, and however long "Time is up" stands on the screen, 90 minutes are 90.
  const lap = () => {
    if (over) return;
    const now = x.now(), gap = (now - last) / 1000;
    last = now;
    if (gap > 90) { R.breaks++; return; }
    const s = Math.min(gap, Math.max(0, minutes * 60 - R.used));
    R.used += s;
    R.times[R.i] = (R.times[R.i] || 0) + s;
  };

  // Practicals stay as they are while one works on something else. Their networks are kept as text besides, for a
  // paper that goes on after a break or after the page was closed.
  const jobs = {}, panes = {}, places = {}; // places: how far each was scrolled
  R.nets ||= {};
  const attempt = i => (jobs[i] ||= new Attempt(x.bank.practical(list[i].job), list[i].seed, R.answers[i] || {}, R.nets[i]));
  const hold = () => { if (pane?.con?.used) R.nets[R.i] = JSON.stringify(pane.at.eng.s); };
  const worked = i => !!R.nets[i] || !!panes[i]?.con?.used;
  const isDone = i => { const q = list[i]; return q.job ? attempt(i).filled() && (!attempt(i).tasks.length || worked(i)) : answered(x.bank.item(q.id, q.seed), R.answers[i]); };
  const isEmpty = i => (list[i].job ? !attempt(i).touched() && !worked(i) : blank(R.answers[i]));
  const status = () => {
    where.textContent = `${R.i + 1} of ${list.length}`;
    const on = R.flags.includes(R.i);
    flag.textContent = on ? 'Flagged' : 'Flag';
    flag.setAttribute('aria-pressed', String(on));
    flag.classList.toggle('on', on);
    back.disabled = R.i === 0;
    fwd.replaceChildren(R.i + 1 < list.length ? 'Next' : 'Hand in', icon('go'));
    clear(grid).append(...list.map((q, i) => h('button', { type: 'button', class: `${i === R.i ? 'cur' : ''} ${isDone(i) ? 'done' : ''} ${R.flags.includes(i) ? 'flag' : ''}`, 'aria-label': `Question ${i + 1}${q.job ? ', practical' : ''}${isDone(i) ? ', answered' : ', open'}${R.flags.includes(i) ? ', flagged' : ''}`, onclick: () => go(i) }, String(i + 1))));
  };
  const draw = keep => {
    const q = list[R.i];
    if (q.job) {
      if (keep) { status(); return; }
      pane?.dispose();
      pane = panes[R.i] ||= new PracticalPane(x, attempt(R.i), { mode: 'paper', onChange: () => { R.answers[R.i] = pane.at.answers; status(); }, onRun: () => { hold(); status(); } }); // each command is kept at once: the page may be gone the next second
      pane.run();
      main.replaceChildren(pane.el);
    } else {
      const item = x.bank.item(q.id, q.seed);
      const focus = keep && main.contains(document.activeElement) ? [...main.querySelectorAll('button,select,input')].indexOf(document.activeElement) : -1;
      main.replaceChildren(h('article', { class: 'x-card sheet holes', tabindex: -1 }, h('div', { class: 'fh' }, h('span', { class: 'org' }, paperMark(16), 'Mock exam'), h('span', {}, `Question ${R.i + 1}`)),
        question(item, present(item, rngOf('view', q.seed)), { answer: R.answers[R.i], result: null, ctx: { ...x.ctx, quiet: true }, change: (v, quiet) => { R.answers[R.i] = v; if (quiet) status(); else draw(true); } })));
      if (focus >= 0) [...main.querySelectorAll('button,select,input')][focus]?.focus({ preventScroll: true });
    }
    if (!keep) { main.scrollTop = main.parentElement.scrollTop = 0; (main.querySelector('.x-card') || main).focus?.({ preventScroll: true }); places[R.i]?.(); }
    status();
  };
  const go = i => { if (i < 0 || i >= list.length) return; lap(); hold(); if (pane) { places[R.i] = keepScroll(main.parentElement); pane.dispose(); } pane = null; R.i = i; draw(); x.save(); };
  const hand = async () => {
    const open = list.filter((_, i) => !isDone(i)).length;
    if (!await ask({ title: 'Hand in the exam?', text: open ? `${open} ${open === 1 ? 'question has' : 'questions have'} no answer yet, and an empty answer is wrong.` : R.flags.length ? `Everything is answered. ${R.flags.length} still flagged.` : 'Everything is answered.', ok: 'Hand in', cancel: 'Back to the exam' })) return;
    finish(true);
  };
  let closed = false;
  const finish = by => {
    if (closed) return; // the clock can run out while "Hand in the paper?" is open
    closed = true;
    for (const o of document.querySelectorAll('#ui > .ask-ov')) o.remove();
    lap();
    clearInterval(tick);
    const goals = {};
    const results = list.map((q, i) => {
      if (!q.job) return mark(x.bank.item(q.id, q.seed), R.answers[i]).right ? 1 : 0;
      const at = attempt(i), m = at.mark();
      if (at.tasks.length) goals[i] = at.tasks.filter(t => m.parts.find(p => p.key === t.key).ok).map(t => t.key);
      return m.score;
    });
    const now = x.now(), empty = list.filter((_, i) => isEmpty(i)).length;
    checkExposure(x.st, x.bank, R.paper, now);
    const res = markPaper(R.paper, results);
    if (recordPaper(x.st, x.bank, R.paper, results, res, { now, secs: R.used, finished: true })) list.forEach((q, i) => { if (q.job) recordJob(x.st, q.job, { seed: q.seed, score: results[i], aided: false, now, secs: R.times[i] || 0 }); });
    x.st.last = { t: now, paper: R.paper, answers: R.answers, goals, results, empty, times: R.times, used: R.used, breaks: R.breaks, byHand: by, before: R.before };
    x.st.running = null;
    x.minutes(R.used / 60);
    x.log('exam-paper', { kind: R.paper.kind, score: Math.round(res.score * 100), unseen: Math.round(res.unseen * 100), secs: R.used });
    x.save();
    x.show('paper', { report: true });
  };
  let saved = 0;
  const tick = setInterval(() => {
    if (over) return;
    lap();
    const left = minutes * 60 - R.used;
    time.textContent = clock(Math.max(0, left));
    time.classList.toggle('low', left <= 300);
    if (R.used - saved >= 5) { saved = R.used; hold(); x.save(); }
    if (left <= 0) { over = true; ask({ title: 'Time is up', text: 'On exam day the test would end now, so yours is handed in as it is.', ok: 'See the report', cancel: null }).then(() => finish(false)); }
  }, 1000);
  time.textContent = clock(minutes * 60 - R.used);
  el.append(h('div', { class: 'x-ptop' }, where, time, flag, h('button', { class: 'btn small ghost', type: 'button', onclick: hand }, 'Hand in')), h('div', { class: 'x-pbody' }, main, h('aside', { class: 'x-pside scroll' }, h('h4', { 'aria-level': 3 }, 'All questions'), grid, h('p', { class: 'x-key small' }, h('i', { class: 'done' }), 'answered ', h('i', { class: 'flag' }), 'flagged'))), h('div', { class: 'x-pfoot' }, back, fwd));
  const keys = e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return false;
    const q = list[R.i];
    if (e.key === 'ArrowRight' || (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement))) { if (R.i + 1 < list.length) go(R.i + 1); return true; }
    if (e.key === 'ArrowLeft') { go(R.i - 1); return true; }
    if (q.job) return false;
    const item = x.bank.item(q.id, q.seed);
    const k = keyChoice(item, present(item, rngOf('view', q.seed)), e.key);
    if (k === null) return false;
    R.answers[R.i] = item.kind === 'one' ? k : (R.answers[R.i] || []).includes(k) ? R.answers[R.i].filter(y => y !== k) : [...(R.answers[R.i] || []), k];
    draw(true);
    return true;
  };
  return { el, title: 'Mock exam', keys, wide: true, shown: () => draw(), leave: () => { clearInterval(tick); hold(); pane?.dispose(); if (x.st.running) { lap(); x.save(); } }, running: true, finish, job: () => pane?.at };
}

function report(x) {
  const L = x.st.last;
  const res = markPaper(L.paper, L.results);
  const rec = x.st.papers.find(p => p.t === L.t) || x.st.papers[x.st.papers.length - 1];
  const pass = rec && paperPasses(rec);
  const P = PAPERS[L.paper.kind];
  const wrong = L.paper.list.map((q, i) => ({ q, i })).filter(({ i }) => L.results[i] < 1);
  const { ids: again, unread } = afterPaper(x.st, x.bank, wrong.map(w => w.q));
  const empty = L.empty ?? L.paper.list.filter((q, i) => blank(L.answers[i])).length; // a report of an earlier version has no count
  const jobs = L.paper.list.filter(q => q.job).length;
  const spent = job => L.paper.list.reduce((sum, q, i) => sum + (!!q.job === job ? L.times?.[i] || 0 : 0), 0);
  const detail = ({ q, i }) => h('details', { class: 'x-rev' }, h('summary', {}, h('b', { class: 'mono' }, `${i + 1}`), h('span', {}, q.job ? `Practical: ${x.bank.practical(q.job).title} (${pct(L.results[i])})` : rich(x.bank.item(q.id, q.seed).q, { quiet: true })), h('small', { class: 'mono' }, q.obj)));
  const panes = [];
  const revs = wrong.map(w => {
    const d = detail(w);
    d.addEventListener('toggle', () => {
      if (!d.open || d.childElementCount > 1) return;
      const { q, i } = w;
      if (q.job) { const pane = new PracticalPane(x, new Attempt(x.bank.practical(q.job), q.seed, L.answers[i] || {}), { mode: 'report' }); pane.mark(L.goals?.[i] || []); pane.draw(); pane.run(); panes.push(pane); d.append(pane.el, number(`${q.job} ${q.seed}`)); return; }
      const item = x.bank.item(q.id, q.seed);
      const sec = x.bank.sectionFor(item);
      d.append(h('div', {}, question(item, present(item, rngOf('view', q.seed)), { answer: L.answers[i], result: mark(item, L.answers[i]), change() {}, ctx: x.ctx }), h('div', { class: 'x-res no' }, rich(item.why, x.ctx), sec ? h('p', {}, h('button', { class: 'linkish', type: 'button', onclick: () => x.show('manual', { objective: sec.obj, section: sec.id }) }, `Look it up: ${sec.obj} ${sec.title}`)) : null, number(x.bank.numberOf(q.id, q.seed)))));
    });
    return d;
  });
  const el = h('div', { class: 'x-setup wide' }, h('section', { class: 'card sheet holes' },
    h('div', { class: 'hd' }, h('div', { class: 'fh' }, h('span', { class: 'org' }, paperMark(18, 1), PLACE.org), h('span', {}, formName('result'))), stamp(pct(res.score), P.name.toUpperCase(), !pass && res.score < RULES.paper.overall), h('div', { class: 'eyebrow' }, new Date(L.t).toLocaleString()), h('h2', {}, pass ? 'This one meets the bar' : res.score >= RULES.paper.overall ? 'A strong result' : 'Not there yet')),
    h('div', { class: 'bd' },
      h('p', {}, h('b', {}, `${Math.round(res.score * res.n * 10) / 10} of ${res.n}`), ` in ${fmtDuration(L.used)}${L.breaks ? `, with ${L.breaks === 1 ? 'one interruption' : `${L.breaks} interruptions`}` : ''}${L.byHand ? '' : ', closed by the clock'}. ${jobs ? `The ${jobs === 1 ? 'practical' : `${jobs} practicals`} took ${fmtDuration(spent(true))}, the other questions ${Math.round(spent(false) / (L.paper.list.length - jobs))} seconds each. ` : ''}${empty ? `${empty} left empty. ` : ''}`, pct(res.unseen), ' of the questions were new to you', res.unseenScore !== null ? `, and you got ${pct(res.unseenScore)} of those right` : '', '.'),
      rec?.kind === 'full' ? null : h('p', { class: 'small' }, 'Only a full exam counts toward the bar.'),
      h('table', { class: 'table x-doms' }, h('thead', {}, h('tr', {}, ['Domain', 'Questions', 'Score', ''].map(c => h('th', {}, c)))), h('tbody', {}, res.domains.filter(d => d.n).map(d => h('tr', {}, h('td', {}, DOMAINS.find(q => q.id === d.id).title), h('td', { class: 'mono' }, d.n), h('td', { class: 'mono' }, pct(d.score)), h('td', { class: 'x-dbar' }, h('div', { class: `x-meter ${d.score < RULES.paper.domain ? 'low' : ''}` }, h('i', { style: { width: pct(d.score) } }), h('u', { style: { left: pct(RULES.paper.domain) } }))))))),
      h('p', { class: 'small muted' }, `Every domain needs ${pct(RULES.paper.domain)}.`, h('span', { class: 'x-dnote' }, ' The mark in the bars shows where that is.')),
      fieldPractice(x,wrong.map(({q})=>q.job?x.bank.practical(q.job):{points:x.bank.pointsOf(q.id)})),
      wrong.length ? [h('h4', { 'aria-level': 3 }, `What went wrong (${wrong.length})`), unread ? h('p', { class: 'small muted' }, `${unread === wrong.length ? 'All of it belongs' : `${unread} of these ${unread === 1 ? 'belongs' : 'belong'}`} to pages of the manual you have not opened yet. Read those first: "Where I stand" leads you to the next one.`) : null, ...revs] : h('p', {}, 'Nothing went wrong.')),
    h('div', { class: 'ft' }, h('button', { class: 'btn ghost', type: 'button', title: 'Questions, answers and times, without a name. Nothing is sent.', onclick: () => saveFile(`signalzero-mock-exam-${new Date(L.t).toISOString().slice(0, 10)}.json`, JSON.stringify(resultFile(x.st, x.bank), null, 1)) }, 'Save as a file'), h('button', { class: `btn ${again.length ? '' : 'primary'}`, type: 'button', onclick: () => x.show('record') }, 'Where I stand'), again.length ? h('button', { class: 'btn primary', type: 'button', onclick: () => x.show('practice', { ids: again, start: true }) }, 'Practice what went wrong', icon('go')) : null)));
  return { el, title: 'Examination report', leave: () => { for (const p of panes) p.dispose(); } };
}

export function paper(x, { run = false, report: rep = false } = {}) {
  if (run && x.st.running) return sit(x);
  if (rep && x.st.last) return report(x);
  return { el: intro(x), title: 'Mock exam' };
}
