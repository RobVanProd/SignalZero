// The glossary: every abbreviation of the objectives, what it stands for and what it means, to look up or to be asked.
import { h, clear } from '../dom.js';
import { icon } from '../icons.js';
import { paperMark, formName } from '../forms.js';
import { PLACE } from '../../brand/halden.js';
import { WORDS } from '../../exam/words.js';
import { rngOf } from '../../exam/rng.js';
import { table } from './blocks.js';

/** Abbreviations to ask next: never asked and missed ones first, then whatever is due. */
export function pickWords(st, now, n, rng) {
  const key = w => { const r = st.items[`word/${w.a}`]; return !r ? 1 : r.box === 0 ? 0 : r.due <= now ? 2 : 3 + r.box; };
  return rng.shuffle(WORDS).sort((a, b) => key(a) - key(b)).slice(0, n).map(w => `word/${w.a}`);
}

export function words(x) {
  const out = h('div', { class: 'x-words' });
  const draw = q => {
    const s = q.trim().toLowerCase();
    const rows = WORDS.filter(w => !s || `${w.a} ${w.t} ${w.m}`.toLowerCase().includes(s));
    clear(out).append(rows.length ? table({ table: { title: `${rows.length} abbreviations`, cols: ['Short', 'Long', 'What it is'], rows: rows.map(w => [w.a, w.t, w.m]), cover: 1 } }, x.ctx) : h('p', {}, 'Nothing found.'));
  };
  draw('');
  const known = WORDS.filter(w => (x.st.items[`word/${w.a}`]?.box || 0) > 0).length;
  return { title: 'Words', el: h('div', { class: 'x-setup wide' }, h('section', { class: 'card sheet holes' },
    h('div', { class: 'hd' }, h('div', { class: 'fh' }, h('span', { class: 'org' }, paperMark(18), PLACE.org), h('span', {}, formName('words'))), h('h2', {}, 'Words'), h('p', {}, `The exam uses abbreviations without spelling them out. ${known ? `${known} of ${WORDS.length} known so far.` : ''}`),
      h('div', { class: 'x-wtop' }, h('input', { class: 'field', type: 'search', placeholder: 'Find an abbreviation', 'aria-label': 'Find an abbreviation', oninput: e => draw(e.target.value) }), h('button', { class: 'btn primary', type: 'button', onclick: () => x.show('practice', { ids: pickWords(x.st, x.now(), 20, rngOf('words', x.now())), start: true }) }, 'Ask me 20', icon('go')))),
    h('div', { class: 'bd' }, out))) };
}
