// Looking something up in the manual by the words one would type.
import { SYLLABUS } from './syllabus.js';
import { texts, plain, unmarked } from './markup.js';

/** What a typed word matches: "cat6" also "Cat 6", "rj-45" also "RJ45", "wifi" also "Wi-Fi". `stem`: "subnetting" and "subnets" find "subnet". */
function source(word, stem) {
  let w = word.replace(/^wifi$/, 'wi-fi').replace(/^e-?mail$/, 'mail');
  if (stem) w = w.replace(/^(.{4,})ing$/, '$1').replace(/([a-z])\1$/, '$1').replace(/^(.{3,}[a-z])s$/, '$1');
  w = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/-/g, '[- ]?').replace(/([a-z])(?=\d)|(\d)(?=[a-z])/g, '$&[- ]?');
  return w.replace(/^mail/, '(?:e-?)?mail');
}

/** Sections whose text contains every word of the query, best first. */
export function search(bank, query, max = 14, stem = false) {
  const typed = query.toLowerCase().split(/\s+/).filter(w => w.length > 1).map(w => source(w, stem));
  if (!typed.length) return [];
  const start = '(?:^|[^a-z0-9])'; // the character before a word belongs to the match: Safari before 16.4 cannot look behind
  const words = typed.map(w => ({ some: new RegExp(`${start}${w}`, 'gi'), whole: new RegExp(`${start}${w}s?(?![a-z0-9])`, 'gi') }));
  const phrase = { some: new RegExp(`${start}${typed.join('[\\s-]+')}`, 'gi') };
  const n = (text, re) => (text.match(re) || []).length;
  // a whole word says more than the beginning of a longer one: "nat" means NAT before it means native
  const count = (text, w) => n(text, w.some) + 4 * n(text, w.whole);
  const worth = text => words.reduce((a, w) => a + count(text, w), 0) / words.length + (words.length > 1 ? 10 * n(text, phrase.some) : 0);
  const out = [];
  for (const o of SYLLABUS) {
    for (const s of bank.manual(o.id)) {
      const all = [...texts(s.body)].map(t => (t.in === 'term' ? unmarked(t.v) : plain(t.v)));
      const hay = `${s.title} ${all.join(' ')}`;
      if (!words.every(w => n(hay, w.some))) continue;
      const line = all.reduce((best, t) => (worth(t) > worth(best) ? t : best), '');
      const at = Math.max(0, line.search(n(line, phrase.some) ? phrase.some : words[0].some) - 39);
      out.push({ obj: o.id, id: s.id, title: s.title, score: 40 * worth(s.title) + worth(hay), text: `${at ? '…' : ''}${line.slice(at, at + 110)}…` });
    }
  }
  return out.length || stem ? out.sort((a, b) => b.score - a.score).slice(0, max) : search(bank, query, max, true);
}
