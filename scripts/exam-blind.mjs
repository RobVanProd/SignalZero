// A second reader's tool: the questions of a chapter as the player sees them, without the key, and afterwards the
// comparison of the reader's answers with the key. Someone who knows the subject and disagrees with a key has found
// a wrong key, a second right answer, or a question that says something else than its author meant.
//
//   node scripts/exam-blind.mjs ask 1.4 [1.5 ...] [--seed 1] [--out file]     questions, drills (two variants each) and
//                                                                              practicals without consoles
//                              ... --only questions | drills | jobs           with another seed, drills and practicals
//                                                                              come with other numbers
//   node scripts/exam-blind.mjs mark answers.json [1.4 ...] [--seed 1]         what differs from the key, and the score;
//                                                                              with --only as for `ask`
//
// Each question carries a number such as 1.4-k3f9 and not its name in the source: names like "rootguard" give the
// answer away (found on 28 December 2026 by readers who had been shown the names).
//
// answers.json: { "1.4-k3f9": "b", "1.4-0c2x": "a,d" for "choose two", "1.4-77ab": "c,a,b,d" for an order, "1.4-m20q":
// "1=c,2=a,3=b" for pairs, "1.4-9d1e": "text" to type, "job:subnet-plan": { "fieldKey": "one of its options, or text" } }.
// An answer may also be { "a": "b", "note": "c is just as true, because ..." }. Use the same seed for both commands.
import { readFileSync, writeFileSync } from 'node:fs';
import { isMain } from './lib/main.mjs';
import { loadBank, whereIs, drillIs } from './lib/exam-load.mjs';
import { rngOf, seedOf } from '../src/exam/rng.js';
import { present, mark, solution } from '../src/exam/items.js';
import { Attempt } from '../src/exam/practical.js';
import { plain } from '../src/exam/markup.js';

const LET = 'abcdefghijklmnopqrstuvwxyz';

// ------------------------------------------------------------------ blocks and forms as text
const cell = v => plain(String(v ?? '')).replace(/\n/g, ' ');
function drawing(markup) {
  const label = /aria-label="([^"]*)"/.exec(markup)?.[1] ?? '';
  const words = [...markup.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map(m => m[1]);
  return `[drawing: ${label}]\n[its labels: ${words.join(' | ')}]`.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');
}
export function blockText(b, bank) {
  if (b === null || b === undefined) return '';
  if (typeof b === 'string') return plain(b);
  if (Array.isArray(b)) return b.map(x => blockText(x, bank)).join('\n');
  if (b.body) return `[${b.title}]\n${blockText(b.body, bank)}`;
  if (b.table) return [b.table.title ? `(${b.table.title})` : null, `| ${b.table.cols.join(' | ')} |`, ...b.table.rows.map(r => `| ${r.map(cell).join(' | ')} |`), b.table.note ? plain(b.table.note) : null].filter(Boolean).join('\n');
  if (b.term !== undefined) return `${b.title ? `(${b.title})\n` : ''}\`\`\`\n${b.term.replace(/\{\{([\s\S]*?)\}\}/g, '«$1»')}\n\`\`\`${b.note ? `\n${plain(b.note)}` : ''}`;
  if (b.fig || b.svg) return drawing(b.svg || bank.figure(b.fig, b.args));
  for (const k of ['h', 'trap', 'rule', 'text', 'note', 'cap']) if (typeof b[k] === 'string') return plain(b[k]);
  for (const k of ['ul', 'ol']) if (b[k]) return b[k].map(x => `- ${plain(x)}`).join('\n');
  return JSON.stringify(b);
}
const fieldText = (f, name) => `{${f.key}} ${name ? `${name}: ` : ''}${plain(f.label || '')} ${f.pick ? `<one of: ${f.pick.join(' / ')}>` : f.many ? `<any of: ${f.many.join(' / ')}>` : f.order ? `<put in order: ${f.order.join(' / ')}>` : `<text${f.hint ? `, ${f.hint}` : ''}>`}`;
export function formText(form, bank) {
  return form.map(e => {
    if (typeof e === 'string') return plain(e);
    if (e.grid) return e.grid.rows.map(r => r.map((c, i) => (c && typeof c === 'object' ? fieldText(c, [typeof r[0] === 'object' ? '' : cell(r[0]), e.grid.cols[i]].filter(Boolean).join(', ')) : i ? `(${e.grid.cols[i]}: ${cell(c)})` : cell(c))).join('\n   ')).join('\n');
    if (e.spots) return `${drawing(e.svg || bank.figure(e.fig, e.args))}\n${e.spots.map(s => fieldText(s)).join('\n')}`;
    if (e.key) return fieldText(e);
    return blockText(e, bank);
  }).join('\n');
}

// ------------------------------------------------------------------ what is asked, the same for both commands
/** Every question of the chapters, drills in two variants (their id gets "#2" the second time). */
const labelOf = (name, obj) => { let h = 2166136261; for (const c of name) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return `${obj}-${(h % 36 ** 4).toString(36).padStart(4, '0')}`; };
export function asked(bank, objs, seed = 1) {
  const list = [];
  for (const id of bank.all()) {
    if (id.startsWith('word/') || !objs.includes(bank.objectiveOf(id))) continue;
    for (const n of bank.isGenerated(id) ? [1, 2] : [1]) {
      const item = bank.item(id, seedOf(seed, id, n));
      const name = n === 1 ? id : `${id}#${n}`;
      list.push({ name, label: labelOf(name, bank.objectiveOf(id)), gen: bank.isGenerated(id), item, view: present(item, rngOf('blind', seed, id, n)) });
    }
  }
  return list;
}
const jobs = (bank, objs, seed = 1) => objs.flatMap(o => bank.practicalsOf(o)).filter(p => !p.console).map(def => ({ name: `job:${def.id}`, def, at: new Attempt(def, seedOf(seed, def.id)) }));

export function askText({ name, label = name, item, view }, bank) {
  const L = [`### ${label}`];
  if (item.show) L.push(blockText(item.show, bank));
  L.push(plain(item.q));
  if (item.kind === 'one' || item.kind === 'many') view.order.forEach((i, n) => L.push(`${LET[n]}) ${plain(item.options[i].t)}`));
  if (item.kind === 'order') { L.push('Put in order:'); view.steps.forEach((s, n) => L.push(`${LET[n]}) ${plain(s)}`)); }
  if (item.kind === 'match') { view.left.forEach((s, n) => L.push(`${n + 1}. ${plain(s)}`)); view.right.forEach((s, n) => L.push(`${LET[n]}) ${plain(s)}`)); }
  if (item.kind === 'type') L.push(`Type the answer.${item.hint ? ` (${plain(item.hint)})` : ''}`);
  return L.join('\n');
}

/** The reader's letters turned into what mark() takes. */
export function read({ item, view }, a) {
  const s = String(a ?? '').trim();
  const at = c => LET.indexOf(c.trim().toLowerCase()[0]);
  if (item.kind === 'one') return view.order[at(s)] ?? null;
  if (item.kind === 'many') return s.split(/[,\s]+/).filter(Boolean).map(c => view.order[at(c)]);
  if (item.kind === 'order') return s.split(/[,\s]+/).filter(Boolean).map(c => view.steps[at(c)]);
  if (item.kind === 'match') return Object.fromEntries(s.split(/[,\s]+/).filter(Boolean).map(p => { const [l, r] = p.split('='); return [view.left[Number(l) - 1], view.right[at(r || '?')]]; }));
  return s;
}
/** Which of these choices a line of text names, however they are separated. */
export function ticked(choices, text) {
  let rest = text;
  return [...choices].sort((a, b) => b.length - a.length).filter(c => { const at = rest.indexOf(c); if (at < 0) return false; rest = rest.slice(0, at) + '\n' + rest.slice(at + c.length); return true; });
}
/** The key in the reader's notation. */
export function keyOf({ item, view }) {
  const k = solution(item);
  if (item.kind === 'one') return LET[view.order.indexOf(k)];
  if (item.kind === 'many') return k.map(i => LET[view.order.indexOf(i)]).join(',');
  if (item.kind === 'order') return k.map(s => LET[view.steps.indexOf(s)]).join(',');
  if (item.kind === 'match') return view.left.map((l, i) => `${i + 1}=${LET[view.right.indexOf(k[l])]}`).join(',');
  return k;
}
const keyText = q => (q.item.options ? `${keyOf(q)}) ${[solution(q.item)].flat().map(i => plain(q.item.options[i].t)).join(' + ')}` : q.item.kind === 'type' ? q.item.accept.join(' / ') : keyOf(q));

async function main(argv) {
  const opt = (name, dflt) => { const i = argv.indexOf(`--${name}`); if (i < 0) return dflt; const v = argv[i + 1]; argv.splice(i, 2); return v; };
  const seed = Number(opt('seed', 1));
  const out = opt('out', null);
  const only = opt('only', null);
  const wanted = q => !only || (only === 'jobs' ? false : (only === 'drills') === !!q.gen);
  const some = (bank, objs) => asked(bank, objs, seed).filter(wanted);
  const work = (bank, objs) => (only && only !== 'jobs' ? [] : jobs(bank, objs, seed));
  const [what, ...rest] = argv;
  if (what === 'ask' && rest.length) {
    const bank = await loadBank(rest);
    const L = [];
    for (const q of some(bank, rest)) L.push(askText(q, bank), '');
    for (const { name, def, at } of work(bank, rest)) L.push(`### ${name}   (practical: ${def.title}, ${def.minutes} min)`, ...at.brief().map(b => blockText(b, bank)), ...at.shows().map(b => blockText(b, bank)), ...(def.live ? ['Drawn while you answer (empty so far):', ...[def.live(at.d, at.answers)].flat().map(b => blockText(b, bank))] : []), 'Answer form:', formText(at.form, bank), '');
    if (out) { writeFileSync(out, L.join('\n')); console.log(`${some(bank, rest).length} questions, ${work(bank, rest).length} practicals: ${out}`); } else console.log(L.join('\n'));
  } else if (what === 'mark' && rest.length) {
    const answers = JSON.parse(readFileSync(rest[0], 'utf8'));
    const objs = [...new Set(await Promise.all(Object.keys(answers).map(async k => (k.startsWith('job:') ? whereIs(k.slice(4)) : k.startsWith('gen/') ? drillIs(k.split('#')[0]) : /^\d\.\d/.test(k) ? k.slice(0, 3) : null))))].filter(Boolean);
    const wantObjs = rest.slice(1).length ? rest.slice(1) : objs;
    const bank = await loadBank(wantObjs);
    let n = 0, right = 0;
    const missing = [];
    for (const q of some(bank, wantObjs)) {
      const a = answers[q.label] ?? answers[q.name];
      if (a === undefined) { missing.push(q.name); continue; }
      n++;
      const ok = mark(q.item, read(q, a?.a ?? a)).right;
      if (ok) right++;
      if (ok && !a?.note) continue;
      console.log(`${ok ? 'agrees, with a note' : 'DIFFERS'}  ${q.name}  reader: ${a?.a ?? a}   key: ${keyText(q)}${a?.note ? `\n   note: ${a.note}` : ''}\n   why: ${plain(q.item.why)}`);
    }
    for (const { name, at } of work(bank, wantObjs)) {
      const a = answers[name];
      if (!a) { missing.push(name); continue; }
      for (const f of at.fields) if (f.kind !== 'order' || a[f.key]) at.answers[f.key] = f.kind === 'many' && typeof a[f.key] === 'string' ? ticked(f.many, a[f.key]) : f.kind === 'order' && typeof a[f.key] === 'string' ? a[f.key].split(' / ') : a[f.key];
      const m = at.mark();
      n += m.total; right += m.right;
      for (const p of m.parts) if (!p.ok) console.log(`DIFFERS  ${name} {${p.key}}  reader: ${JSON.stringify(a[p.key])}   key: ${p.want}\n   why: ${plain(p.why || '')}`);
      if (a.note) console.log(`note on ${name}: ${a.note}`);
    }
    console.log(`\n${right} of ${n} as in the key${missing.length ? `; not answered: ${missing.join(' ')}` : ''}`);
  } else { console.error('usage: node scripts/exam-blind.mjs ask 1.4 [1.5 ...] [--seed 1] [--out file] | mark answers.json  (options: --seed 1 --only questions|drills|jobs --out file)'); process.exit(2); }
}

if (isMain(import.meta)) await main(process.argv.slice(2));
