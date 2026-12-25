// The manual: 25 objectives in the order of the course, one page each. Left the contents, in the middle the page on
// paper, right what the page covers and what the player holds of it.
import { h, clear } from '../dom.js';
import { icon } from '../icons.js';
import { paperMark, FORMS } from '../forms.js';
import { PLACE } from '../../brand/halden.js';
import { objective, SYLLABUS } from '../../exam/syllabus.js';
import { texts, plain, unmarked } from '../../exam/markup.js';
import { standing, COURSE, ORDER } from '../../game/exam.js';
import { blocks } from './blocks.js';

const VERB = { explain: 'You must be able to explain this.', compare: 'You must be able to tell these apart.', summarize: 'You must know what these are and what they are for.', do: 'You must be able to do this: the exam gives you a situation and expects you to act.' };

/** Sections whose text contains every word of the query, best first. */
export function search(bank, query, max = 14) {
  const words = query.toLowerCase().split(/\s+/).filter(w => w.length > 1);
  if (!words.length) return [];
  const out = [];
  for (const o of SYLLABUS) {
    for (const s of bank.manual(o.id)) {
      const all = [...texts(s.body)].map(t => (t.in === 'term' ? unmarked(t.v) : plain(t.v)));
      const hay = `${s.title} ${all.join(' ')}`.toLowerCase();
      if (!words.every(w => hay.includes(w))) continue;
      const line = all.find(t => t.toLowerCase().includes(words[0])) || '';
      const at = Math.max(0, line.toLowerCase().indexOf(words[0]) - 40);
      out.push({ obj: o.id, id: s.id, title: s.title, score: (s.title.toLowerCase().includes(words[0]) ? 100 : 0) + hay.split(words[0]).length, text: `${at ? '…' : ''}${line.slice(at, at + 110)}…` });
    }
  }
  return out.sort((a, b) => b.score - a.score).slice(0, max);
}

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

export function manual(x, { objective: id = null, section = null } = {}) {
  id ||= x.lastPage || ORDER.find(k => !x.st.read[k]) || ORDER[0];
  x.lastPage = id;
  const o = objective(id);
  const pages = x.bank.manual(id);
  const st = standing(x.st, x.bank, x.now()).find(q => q.id === id);
  const done = () => { if (!x.st.read[id]) { x.st.read[id] = x.now(); x.log('exam-read', { objective: id }); x.save(); } };
  const practice = () => { done(); x.show('practice', { objective: id, size: 12, news: true, start: true }); };
  const jobs = x.bank.practicalsOf(id);
  const after = ORDER[ORDER.indexOf(id) + 1];
  const foot = h('div', { class: 'x-foot' }, h('h3', {}, 'Now answer for it'), h('p', {}, 'Reading feels like knowing. Close the page in your head and find out.'),
    h('div', { class: 'bn-actions' }, h('button', { class: 'btn primary', type: 'button', onclick: practice }, `Practice ${id}`, icon('go')), jobs.map(j => h('button', { class: 'btn', type: 'button', onclick: () => { done(); x.show('practical', { id: j.id }); } }, `Practical: ${j.title}`)), after ? h('button', { class: 'btn ghost', type: 'button', onclick: () => { done(); x.show('manual', { objective: after }); } }, `Next page: ${after}`) : null));
  const page = h('article', { class: 'x-page sheet holes', 'aria-label': `${id} ${o.title}` },
    h('header', {}, h('div', { class: 'fh' }, h('span', { class: 'org' }, paperMark(18), PLACE.org), h('span', {}, `Form ${FORMS.manual[0]} · Manual ${id}`)), h('h2', {}, o.title), h('p', { class: 'x-verb' }, VERB[o.verb])),
    pages.length ? pages.map(s => h('section', { id: `s-${s.id}`, tabindex: -1 }, h('h3', {}, s.title), blocks(s.body, x.ctx))) : h('p', {}, 'This page is still being written.'), foot);
  const marks = h('ul', { class: 'x-points' }, st.points.map(p => h('li', { class: p.state }, h('i', { 'aria-hidden': 'true' }), p.text, h('span', { class: 'vh' }, { held: ', held', once: ', shown once', seen: ', missed or guessed', fading: ', fading', new: ', not asked yet' }[p.state]))));
  const margin = h('aside', { class: 'x-margin scroll' }, h('h4', {}, 'On this page'), h('div', { class: 'x-jump' }, pages.map(s => h('button', { class: 'linkish', type: 'button', onclick: () => jump(s.id) }, s.title))), h('button', { class: 'btn primary small', type: 'button', onclick: practice }, `Practice ${id}`, icon('go')),
    h('h4', {}, `${st.n.held} of ${st.total} held`), marks);
  const mid = h('div', { class: 'x-mid scroll' }, page);
  const el = h('div', { class: 'x-manual' }, contents(x, id), mid, margin);
  const jump = sid => { const t = page.querySelector(`#s-${sid}`); if (t) { mid.scrollTop += t.getBoundingClientRect().top - mid.getBoundingClientRect().top - 14; t.focus({ preventScroll: true }); } };
  // reached the end of the page: it counts as opened, so its questions join the daily mix
  const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) done(); }, { root: null, threshold: 0.6 });
  io.observe(foot);
  return { el, title: `Manual ${id}`, shown: () => { if (section) jump(section); }, leave: () => io.disconnect() };
}
