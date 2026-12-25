// The words of the exam, to look up or to be asked: every abbreviation of the objectives, and the language exam
// questions are written in, from FIRST and BEST to the terms of each page.
import { h, clear, segments } from '../dom.js';
import { icon } from '../icons.js';
import { paperMark, formName } from '../forms.js';
import { PLACE } from '../../brand/halden.js';
import { WORDS } from '../../exam/words.js';
import { ASKS } from '../../exam/asks.js';
import { table } from './blocks.js';

const waits = (r, now) => !!r && r.box === 0 && r.due <= now;
/** The two decks. A term of a page is asked only once that page has been opened. */
export const SETS = { short: 'Abbreviations', asks: 'How the exam asks' };
export const askable = (st, deck) => deck.filter(w => !w.page || st.read[w.page] || st.parts[w.page] || st.tried[w.page]);
/**
 * Words of a deck to ask next: missed ones that are due again, then those never asked, the general ones before those of
 * the pages, then whatever else is due. One that was missed an hour ago stands further back: asked now, it would only
 * show what has just been read.
 */
export function pickWords(st, deck, now, n, rng) {
  const key = w => { const r = st.items[w.id]; return !r ? (w.page ? 1.5 : 1) : waits(r, now) ? 0 : r.due <= now ? 2 : 3 + r.box; };
  return rng.shuffle(deck).sort((a, b) => key(a) - key(b)).slice(0, n).map(w => w.id);
}

/** The terms of all pages in one list, each with its page. */
const terms = bank => [...bank.terms].flatMap(([obj, list]) => list.map(([t, m]) => [t, m, `[[${obj}|page ${obj}]]`])).sort((a, b) => a[0].localeCompare(b[0], 'en', { sensitivity: 'base' }));

export function words(x, { set = x.wordSet || 'short' } = {}) {
  const out = h('div', {});
  let query = '';
  const hits = rows => rows.filter(r => !query || r.slice(0, 3).join(' ').toLowerCase().includes(query));
  const list = {
    short() {
      const rows = hits(WORDS.map(w => [w.a, w.t, w.m]));
      return rows.length ? [table({ table: { title: `${rows.length} abbreviations`, cols: ['Short', 'Long', 'What it is'], rows, cover: 1 } }, x.ctx)] : [];
    },
    asks() {
      const cols = ['The exam says', 'It means'], own = hits(terms(x.bank));
      const parts = ASKS.map(g => ({ ...g, rows: hits(g.rows) })).filter(g => g.rows.length).map(g => table({ table: { title: g.title, cols, rows: g.rows, cover: 1, note: g.note } }, x.ctx));
      return own.length ? [...parts, table({ table: { title: `${own.length} terms from the pages`, cols: [...cols, 'Where'], rows: own, cover: 1 } }, x.ctx)] : parts;
    },
  };
  const draw = () => { const found = list[set](); out.className = `x-words ${set}`; clear(out).append(...(found.length ? found : [h('p', {}, 'Nothing found.')])); };
  const about = h('p', {}), find = h('input', { class: 'field', type: 'search', oninput: e => { query = e.target.value.trim().toLowerCase(); draw(); } });
  const askMe = h('button', { class: 'btn primary', type: 'button', onclick: () => x.show('practice', { words: set, start: true }) }, 'Ask me 20', icon('go'));
  const turn = k => {
    x.wordSet = set = k;
    const deck = x.bank.decks[k], now = x.now(), known = deck.filter(w => (x.st.items[w.id]?.box || 0) > 0).length, missed = deck.filter(w => waits(x.st.items[w.id], now)).length;
    about.textContent = [k === 'short' ? 'The exam uses abbreviations without spelling them out.' : 'An exam question is a short story and one last sentence that says what is wanted. Both are in the formal language of the trade. You are asked about the terms of a page once you have opened it.',
      known ? `${known} of ${deck.length} known so far.` : '', missed ? `${missed} that you missed ${missed === 1 ? 'comes' : 'come'} first now.` : ''].filter(Boolean).join(' ');
    find.placeholder = k === 'short' ? 'Find an abbreviation' : 'Find a word';
    find.setAttribute('aria-label', find.placeholder);
    draw();
  };
  const seg = segments(Object.entries(SETS), set, turn, { 'aria-label': 'Which words' });
  turn(set);
  return { title: 'Words', el: h('div', { class: 'x-setup wide' }, h('section', { class: 'card sheet holes' },
    h('div', { class: 'hd' }, h('div', { class: 'fh' }, h('span', { class: 'org' }, paperMark(18), PLACE.org), h('span', {}, formName('words'))), h('h2', {}, 'Words'), seg, about,
      h('div', { class: 'x-wtop' }, find, askMe)),
    h('div', { class: 'bd' }, out))) };
}
