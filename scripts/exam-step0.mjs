// Step 0 of the test in docs/EXAM_COURSE.md: reads the files that six people have saved from the report of their mock exam
// and says which of the four registered conditions hold.
// Usage: node scripts/exam-step0.mjs <roster.json> [--missed E1] [--json]
//
// roster.json (paths are relative to it):
//   { "people": [{ "id": "E1", "group": "engineer", "file": "e1.json", "defended": [12, 40] },
//                { "id": "N1", "group": "novice", "file": null }] }
//   group:    engineer | novice, three of each
//   file:     null for somebody who has not been there yet
//   defended: the numbers of the questions, counted as in the exam, in which an engineer stands by the answer that was
//             marked wrong; [] for none, null as long as nobody has asked
// --missed prints what somebody got wrong, with their answer, the key and the reason: the sheet to go through with an engineer.
import fs from 'node:fs';
import path from 'node:path';
import { isMain } from './lib/main.mjs';
import { scoreStep0, STEP0 } from '../src/game/exam-result.js';

export function evaluate(roster, read) {
  const seen = new Set(), people = roster.people.map(p => {
    if (!['engineer', 'novice'].includes(p.group)) throw new Error(`${p.id}: group must be engineer or novice`);
    if (seen.has(p.id)) throw new Error(`${p.id} is listed twice`);
    seen.add(p.id);
    const result = p.file ? read(p.file) : null;
    if (result && result.what !== 'mock exam') throw new Error(`${p.file} was not saved from the report of a mock exam`);
    for (const n of p.defended || []) {
      const q = result?.questions[n - 1];
      if (!q) throw new Error(`${p.id}: there is no question ${n}`);
      if (q.score >= 1) throw new Error(`${p.id}: question ${n} was marked right, there is nothing to defend`);
    }
    return { ...p, result };
  });
  for (const g of ['engineer', 'novice']) if (people.filter(p => p.group === g).length > STEP0.each) throw new Error(`more than ${STEP0.each} with the group "${g}": the registered test has ${STEP0.each}. Another number belongs into docs/EXAM_COURSE.md before the first person takes part, not here`);
  return { people, ...scoreStep0(people) };
}

const pct = v => `${Math.round(v * 100)} %`;
const pad = rows => { const w = rows[0].map((_, i) => Math.max(...rows.map(r => String(r[i]).length))); return rows.map(r => `  ${r.map((c, i) => String(c).padEnd(w[i])).join('  ').trimEnd()}`).join('\n'); };

export function text(o) {
  const L = [`Step 0: ${o.verdict}`, pad([['Condition', 'Passed if', 'Result', 'Found'], ...o.gates.map(g => [g.label, g.need, g.verdict, g.found])]), ''];
  for (const g of o.gates.filter(g => g.then)) L.push(`  ${g.label} failed. ${g.then}`);
  if (o.verdict === 'passed') L.push('  Step 1 may begin. Which test it uses, and its pass mark, is written into docs/EXAM_COURSE.md first.');
  if (o.verdict !== 'open') L.push('');
  if (o.spent.length) L.push(pad([['Person', 'Group', 'Score', 'Minutes', 'of them practicals'], ...o.spent.map(p => [p.id, p.group, pct(p.score), p.minutes, p.practicals])]), '');
  if (o.warnings.length) L.push('Look at these first', ...o.warnings.map(w => `  ${w}`), '');
  return L.join('\n');
}

export function missed(p) {
  if (!p?.result) return 'Nobody with this id has handed in a file.';
  const bad = p.result.questions.filter(q => q.score < 1);
  const block = s => s.split('\n').map(l => `     ${l}`).join('\n');
  return [`${p.id}: ${bad.length} of ${p.result.questions.length} not or not fully right. Where would you stand by your answer?`, '', ...bad.flatMap(q => (q.practical ? [`${q.n}. Practical: ${q.q} (${pct(q.score)})`, '   Its fields and their marks: in the report of the mock exam, on the computer it was taken on', ''] : [
    `${q.n}. ${q.q}  [${q.id}]`, ...(q.show ? [block(q.show)] : []), `   Your answer: ${q.answer || '(none)'}`, `   Key: ${q.key}`, `   Reason: ${q.why}`, '']))].join('\n');
}

if (isMain(import.meta)) {
  const a = process.argv.slice(2), file = a.find(x => x.endsWith('.json')), who = a.includes('--missed') ? a[a.indexOf('--missed') + 1] : null;
  if (!file) { console.error('usage: node scripts/exam-step0.mjs <roster.json> [--missed <id>] [--json]'); process.exit(2); }
  const dir = path.dirname(path.resolve(file));
  try {
    const out = evaluate(JSON.parse(fs.readFileSync(file, 'utf8')), f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
    console.log(who ? missed(out.people.find(p => p.id === who)) : a.includes('--json') ? JSON.stringify(out, null, 2) : text(out));
  } catch (e) { console.error(e.message); process.exit(1); }
}
