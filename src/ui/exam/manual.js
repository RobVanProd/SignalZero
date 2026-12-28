// The manual: 25 objectives in the order of the course, one page each. Left the contents, in the middle the page on
// paper, right what the page covers and what the player holds of it.
import { h, clear } from '../dom.js';
import { icon } from '../icons.js';
import { paperMark, FORMS } from '../forms.js';
import { PLACE } from '../../brand/halden.js';
import { objective } from '../../exam/syllabus.js';
import { search } from '../../exam/search.js';
import { standing, COURSE, ORDER, previewQuestion } from '../../game/exam.js';
import { fieldFor } from '../../field/index.js';
import { gloss, abbreviations } from '../../exam/gloss.js';
import { blocks, table } from './blocks.js';
import { manualGuide } from './section.js';
import { TRAINING } from '../../content/training.js';
import { practiceExperiment } from '../practice-experiment.js';

const VERB = { explain: 'You must be able to explain this.', compare: 'You must be able to tell these apart.', summarize: 'You must know what these are and what they are for.', do: 'You must be able to do this: the exam gives you a situation and expects you to act.' };

function contents(x, cur) {
  const by = Object.fromEntries(standing(x.st, x.bank, x.now()).map(o => [o.id, o]));
  const list = h('div', { class: 'x-toc' }, COURSE.map((p, i) => h('section', {}, h('h4', {}, h('span', {}, `Part ${i + 1}`), p.title), p.objectives.map(id => h('button', { class: `x-row ${id === cur ? 'on' : ''} ${by[id].read ? 'read' : ''}`, type: 'button', 'aria-current': id === cur ? 'page' : null, onclick: () => x.show('manual', { objective: id }) }, h('b', { class: 'mono' }, id), h('span', {}, objective(id).title), h('em', { class: 'mono' }, `${by[id].n.held}/${by[id].total}`))))));
  const hits = h('div', { class: 'x-hits hidden' });
  const input = h('input', { class: 'field', type: 'search', placeholder: 'Find in the manual', 'aria-label': 'Find in the manual', oninput: () => {
    const found = search(x.bank, input.value);
    const on = input.value.trim().length > 1;
    hits.classList.toggle('hidden', !on);
    list.classList.toggle('hidden', on);
    clear(hits).append(...(found.length ? found.map(f => h('button', { class: 'x-hit', type: 'button', onclick: () => x.show('manual', { objective: f.obj, section: f.id }) }, h('b', {}, `${f.obj} · ${f.title}`), h('small', {}, f.text))) : [h('p', { class: 'small muted' }, 'Nothing found.')]));
  } });
  return h('nav', { class: 'x-side scroll', 'aria-label': 'Contents of the manual' }, input, hits, list);
}

/** The same context for one section, in which every abbreviation can be asked once. */
const asking = (ctx, id) => { const seen = new Set(); return { ...ctx, gloss: (text, whole) => gloss(id, text, seen, whole) }; };

/** All abbreviations of the page in one list, closed until somebody wants it. */
function letters(x, id, pages) {
  const rows = abbreviations(id, pages.map(s => s.body)).map(w => [w.a, w.t, w.m]);
  return h('details', { class: 'x-letters' }, h('summary', {}, `The ${rows.length} abbreviations on this page`), table({ table: { cols: ['Short', 'Long', 'What it is'], rows, cover: 1 } }, x.ctx));
}

export function manual(x, { objective: id = null, section = null, oneSection = x.oneSection } = {}) {
  x.oneSection = !!oneSection;
  id ||= x.lastPage || ORDER.find(k => !x.st.read[k]) || ORDER[0];
  x.lastPage = id;
  const o = objective(id);
  const pages = x.bank.manual(id);
  const st = standing(x.st, x.bank, x.now()).find(q => q.id === id);
  const done = () => { if (!x.st.read[id]) { x.st.read[id] = x.now(); x.log('exam-read', { objective: id }); x.save(); } };
  const practice = () => x.show('practice', { objective: id, size: 12, news: true, start: true });
  const left = [...x.desk.values()].pop();
  const jobs = x.bank.practicalsOf(id);
  const after = ORDER[ORDER.indexOf(id) + 1];
  const foot = h('div', { class: 'x-foot' }, h('h3', {}, 'Now test yourself'), h('p', {}, 'Reading feels like knowing. Put the page away and find out.'),
    x.host.field && fieldFor(id).length > 0 && h('div', { class: 'x-play' }, h('small', {}, 'Field missions'),
      fieldFor(id).map(m => h('button', { class: 'chip', type: 'button', onclick: () => x.host.field(m.id) }, m.id + ' · ' + m.title))),
    h('div', { class: 'bn-actions' }, h('button', { class: 'btn primary', type: 'button', onclick: practice }, `Practice ${id}`, icon('go')), jobs.map(j => h('button', { class: 'btn', type: 'button', onclick: () => x.show('practical', { id: j.id }) }, `Practical: ${j.title}`)), after ? h('button', { class: 'btn ghost', type: 'button', onclick: () => x.show('manual', { objective: after }) }, `Next page: ${after}`) : null));
  // An optional copy of the instrument belongs to the page. It stays
  // outside the sections counted as read and the assessment record.
  const topic = x.host.field && TRAINING.find(row => row.id === id);
  const page = h('article', { class: 'x-page sheet holes', 'aria-label': `${id} ${o.title}` },
    h('header', {}, h('div', { class: 'fh' }, h('span', { class: 'org' }, paperMark(18), PLACE.org), h('span', {}, `Form ${FORMS.manual[0]} · Manual ${id}`)), h('h2', {}, o.title), h('p', { class: 'x-verb' }, VERB[o.verb])),
    topic && practiceExperiment(topic, () => x.host.field(topic.bench), { manual: true }),
    pages.map(s => h('section', { id: `s-${s.id}`, tabindex: -1 }, h('h3', {}, s.title), blocks(s.body, asking(x.ctx, id)))), letters(x, id, pages), foot);
  const marks = h('ul', { class: 'x-points' }, st.points.map(p => h('li', { class: p.state }, h('i', { 'aria-hidden': 'true' }), p.text, h('span', { class: 'vh' }, { held: ', held', once: ', right once', seen: ', missed or guessed', fading: ', fading', new: ', not asked yet' }[p.state]))));
  const margin = h('aside', { class: 'x-margin scroll' }, left ? h('button', { class: 'btn small', type: 'button', onclick: () => x.show(left.name, left.args) }, `Back to: ${left.view.title}`) : null, h('h4', { 'aria-level': 3 }, 'On this page'), h('div', { class: 'x-jump' }, pages.map(s => h('button', { class: 'linkish', type: 'button', onclick: () => jump(s.id) }, s.title))), h('button', { class: 'btn primary small', type: 'button', onclick: practice }, `Practice ${id}`, icon('go')),
    h('h4', { 'aria-level': 3 }, `${st.n.held} of ${st.total} held`), marks);
  const mid = h('div', { class: 'x-mid scroll', tabindex: -1 }, page);
  const el = h('div', { class: 'x-manual' }, contents(x, id), mid, margin);
  // A page counts as read when all of it has been on the screen, in one visit or in several, on one day or on two. Then
  // its questions join the daily mix. Neither a jump to the last section counts nor the button beside the page: the plan
  // still leads here later. The record is compared with the sections of today: an update may have renamed one.
  const parts = new Map([...pages.map(s => [page.querySelector(`#s-${s.id}`), s.id]), [foot.querySelector('.bn-actions'), '(end)']]);
  const seen = new Set(x.st.parts[id]);
  let previewed = false;
  function showQuestion(target) {
    io.unobserve(target);
    previewQuestion(x.st,x.bank,target.dataset.question,x.now());
    previewed = true;
  }
  function note(entries) {
    for (const e of entries) if (e.isIntersecting) {
      if (parts.has(e.target)) seen.add(parts.get(e.target));
      else showQuestion(e.target);
    }
    if (x.st.read[id]) return;
    if (seen.size) x.st.parts[id] = [...seen];
    if ([...parts.values()].every(k => seen.has(k))) { delete x.st.parts[id]; done(); }
  }
  const io = new IntersectionObserver(note);
  for (const part of parts.keys()) io.observe(part);
  const jump = manualGuide(x,id,pages,section,{el,page,margin,foot,io,showQuestion});
  // Scroll and page changes can precede the first observer callback,
  // especially when rendering a room. Count only the visible intersection.
  function visible() {
    const entries = io.takeRecords();
    if (x.st.read[id]) return note(entries);
    const r = mid.getBoundingClientRect();
    if (r.height > 0 && r.width > 0) for (const target of parts.keys()) {
      const box = target.getBoundingClientRect();
      if (box.height > 0 && box.top < Math.min(r.bottom, innerHeight) && box.bottom > Math.max(r.top, 0)) {
        entries.push({ target, isIntersecting: true });
      }
    }
    note(entries);
  }
  mid.addEventListener('scroll', visible, { passive: true });
  function leave() {
    visible();
    mid.removeEventListener('scroll', visible);
    io.disconnect();
    if (previewed || x.st.parts[id]) x.save();
  }
  return { el, title: `Manual ${id}`, scroll: mid, shown: () => { if (section) jump(section); visible(); }, leave };
}
