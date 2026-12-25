// Does the course speak the exam's language? Counts how many texts use each word of docs/exam/exam-language.txt. For
// papers only what is printed on them counts, not the reasons that are read after the answer.
//   node scripts/exam-words.mjs            the whole course: words that fewer than 4 questions for papers use
//   node scripts/exam-words.mjs 2.3        one chapter: which of the words its papers use, and which only its page does
//   node scripts/exam-words.mjs --below 8  another limit
import { readFileSync } from 'node:fs';
import { bank } from '../src/exam/index.js';
import { texts, plain } from '../src/exam/markup.js';
import { SYLLABUS } from '../src/exam/syllabus.js';
import { says, words, printed } from './lib/exam-lint.mjs';

const args = process.argv.slice(2), at = args.indexOf('--below'), limit = at < 0 ? 4 : Number(args[at + 1]);
const only = args.filter((a, i) => /^\d\.\d+$/.test(a) && (at < 0 || i !== at + 1));
const groups = readFileSync(new URL('../docs/exam/exam-language.txt', import.meta.url), 'utf8').split(/^\[/m).slice(1).map(g => [g.slice(0, g.indexOf(']')), g.slice(g.indexOf(']') + 1).split(/[,\n]/).map(t => t.trim()).filter(Boolean)]);
const objectives = SYLLABUS.map(o => o.id).filter(id => !only.length || only.includes(id));
const items = [...bank.items.values()].filter(i => objectives.includes(i.obj));
const paper = items.filter(i => i.exam).map(printed), practice = items.filter(i => !i.exam).map(words);
const page = objectives.flatMap(id => bank.manual(id).map(s => plain([s.title, ...[...texts(s.body)].map(t => t.v)].join(' · '))));
const count = (list, t) => { const r = says(t); return list.filter(x => r.test(x)).length; };
let few = 0, all = 0;
for (const [name, terms] of groups) {
  const rows = terms.map(t => ({ t, p: count(paper, t), x: count(practice, t), m: count(page, t) }));
  all += rows.length;
  const low = rows.filter(r => r.p < limit);
  few += low.length;
  if (only.length) {
    console.log(`\n${name}\n  on papers: ${rows.filter(r => r.p).map(r => `${r.t} ${r.p}`).join(', ') || 'none'}`);
    const rest = rows.filter(r => !r.p && (r.x || r.m)).map(r => r.t);
    if (rest.length) console.log(`  only on the page or in practice: ${rest.join(', ')}`);
  } else if (low.length) console.log(`\n${name}: ${low.map(r => `${r.t} ${r.p}`).join(', ')}`);
}
if (!only.length) console.log(`\n${few} of ${all} words come up in fewer than ${limit} of ${paper.length} questions for papers. (Practice has ${practice.length}, the pages ${page.length} sections.)`);
