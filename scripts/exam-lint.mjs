// Checks the exam course while it is being written:  node scripts/exam-lint.mjs 2.2 2.3   (without arguments: all)
// Exit code 1 if something is wrong. See docs/exam/AUTHORING.md for the rules behind the messages.
import { lint } from './lib/exam-lint.mjs';
import { loadBank } from './lib/exam-load.mjs';

const only = process.argv.slice(2).filter(a => /^\d\.\d$/.test(a));
const bank = only.length ? await loadBank(only) : (await import('../src/exam/index.js')).bank;
const reports = lint(bank, { only: only.length ? only : null });
let wrong = 0;
for (const r of reports) {
  const n = r.n;
  console.log(`${r.bad.length ? 'FIX' : 'ok '} ${r.obj} ${r.title}: ${n.sections} sections (${n.words} words), ${n.practice} practice, ${n.reserve} for papers, ${n.drills} drills, ${n.practicals} practicals, ${n.terms} terms, ${n.points} points; right answer longest ${n.longest}%, beyond recall ${n.deep}%`);
  for (const b of r.bad) console.log(`     ✗ ${b}`);
  for (const w of r.warn) console.log(`     · ${w}`);
  wrong += r.bad.length;
}
process.exitCode = wrong ? 1 : 0;
