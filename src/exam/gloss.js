// The abbreviations a page uses. The exam never spells them out, and a page of the manual often needs one before the
// page that explains it. So every page says what its letters stand for: at the first use in a section, on a tap, and in
// a list at its end. Questions do not: there the letters have to be known.
import { WORDS } from './words.js';
import { plain, texts } from './markup.js';

const BY = new Map(WORDS.map(w => [w.a, w]));
/** One spelling, two meanings: what a page means where it is not the usual one. */
const HERE = {
  '1.1': { PDU: BY.get('PDU (layers)') },
  '1.5': { STP: BY.get('STP (cable)') },
  '5.2': { STP: BY.get('STP (cable)') },
  '2.1': { SPF: { t: 'Shortest Path First', m: 'the calculation by which OSPF finds the best path; in DNS the same letters mean something else' } },
};

/** Whole words, capitals as they are, a plural s allowed: what stands before one, the word, the s. "A" alone is an article. */
const FIND = new RegExp(`(^|[^A-Za-z0-9/.-])(${[...BY.keys()].filter(a => a.length > 1 && !a.includes('(')).sort((a, b) => b.length - a.length).map(a => a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(s?)(?![A-Za-z0-9-])`, 'g');

const flat = s => s.toLowerCase().replace(/[-–]/g, ' ');

/** What the letters stand for on the page of this objective. */
export const meaning = (id, a) => { const w = HERE[id]?.[a] || BY.get(a); return w && { a, t: w.t, m: w.m }; };

/**
 * A text cut where an abbreviation needs its meaning: strings, and { text, a, t, m } for the first use of each.
 * `whole` is the paragraph around it: what is spelled out there needs no help. `seen` belongs to the section.
 */
export function gloss(id, text, seen, whole = text) {
  const out = [];
  let at = 0;
  for (const { index, 0: all, 1: before, 2: a, 3: s } of text.matchAll(FIND)) {
    if (seen.has(a)) continue;
    seen.add(a);
    const w = meaning(id, a), from = index + before.length;
    if (flat(whole).includes(flat(w.t))) continue;
    if (from > at) out.push(text.slice(at, from));
    out.push({ text: a + s, ...w });
    at = index + all.length;
  }
  if (at < text.length) out.push(text.slice(at));
  return out;
}

/** @returns {{a:string, t:string, m:string}[]} the abbreviations in the blocks of a page, in the order of the alphabet */
export function abbreviations(id, body) {
  const found = new Set();
  for (const { v } of texts(body)) for (const m of plain(v).matchAll(FIND)) found.add(m[2]);
  return [...found].sort((a, b) => a.localeCompare(b, 'en')).map(a => meaning(id, a));
}
