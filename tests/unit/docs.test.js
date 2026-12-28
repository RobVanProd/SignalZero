// The documents say what the game contains; here the numbers and names they give are held against the code.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MISSIONS } from '../../src/content/missions.js';
import { LESSONS } from '../../src/content/lessons.js';
import { CHAPTERS, FIELD_MISSIONS } from '../../src/field/index.js';
import { CALLS } from '../../src/field/calls.js';
import { trialsFor } from '../../src/field/experiments.js';
import { ALL_FAULTS as FAULTS } from '../../src/content/challenges.js';
import { COACH } from '../../src/content/coach.js';
import { OBJECTIVES } from '../../src/content/objectives.js';
import { SYLLABUS, POINTS } from '../../src/exam/syllabus.js';
import { bank, CONTENTS } from '../../src/exam/index.js';
import { RULES, PAPERS, DAY, HOUR } from '../../src/game/exam.js';
import { compareTools } from '../../scripts/tools-compare.mjs';
import { fieldGuide, crosswalk } from '../../scripts/field-guide.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const flat = s => s.toLowerCase().replace(/[‘’]/g, "'").replace(/\s+/g, ' ');
const files = (dir, out = []) => { for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) { const f = path.join(dir, e.name); if (e.isDirectory()) files(f, out); else if (f.endsWith('.md')) out.push(f); } return out; };

test('the README counts what there is', () => {
  const t = read('README.md');
  assert.ok(t.includes(LESSONS.length + ' console lessons'));
  assert.match(t, new RegExp(`\\(${MISSIONS.length} incidents,`));
  assert.match(t, new RegExp(`${MISSIONS.length} missions,`));
  assert.match(t, new RegExp(`from a library of ${FAULTS.length},`));
  assert.match(t, new RegExp(`All ${SYLLABUS.length} exam objectives, split into ${POINTS.size} points`));
  assert.match(t, new RegExp(`on all ${compareTools().length} recorded commands`));
  assert.match(read('docs/SIMULATION_MODEL.md'), new RegExp(`all ${compareTools().length} commands`));
  const coached = MISSIONS.map((m, i) => (COACH[m.id] ? i + 1 : 0)).filter(Boolean);
  assert.match(t, /optional step-by-step coaching throughout/);
  assert.deepEqual(coached, MISSIONS.map((_, i) => i + 1));
  const pkg = JSON.parse(read('package.json'));
  for (const s of Object.keys(pkg.scripts)) assert.ok(t.includes(s === 'test' ? 'npm test' : `npm run ${s}`), `npm run ${s} is not in the README`);
  for (const d of fs.readdirSync(path.join(ROOT, 'src'), { withFileTypes: true }).filter(e => e.isDirectory())) assert.ok(t.includes(`src/${d.name}/ `), `src/${d.name} is not in the README's tree`);
});

test('the field guide lists every instrument, experiment, objective and linked response from the shipped registry', () => {
  const t = read('docs/FIELD_MISSIONS.md'), summary = read('README.md');
  const n = FIELD_MISSIONS.length;
  const linked = new Set(FIELD_MISSIONS.flatMap(m => m.applied)).size;
  assert.equal(t, fieldGuide());
  const csv = read('docs/FIELD_CROSSWALK.csv');
  assert.equal(csv, crosswalk());
  assert.equal(csv.trim().split('\n').length, POINTS.size + 1);
  assert.equal(csv.split('"Background only"').length - 1, POINTS.size - linked);
  for (const {id,title} of SYLLABUS) {
    const row=t.split('\n').find(l=>l.startsWith('| '+id+' · '+title+' |'));
    const [name,lab,field,practicals,count]=row.slice(2,-2).split(' | ');
    assert.ok(name && lab.startsWith(LESSONS.find(l=>l.objectives.includes(id)).id));
    assert.ok(field.startsWith('F') && practicals.length);
    assert.equal(+count, FAULTS.filter(f=>id==='5.1' || f.objectives.includes(id)).length);
    assert.ok(+count>0);
  }
  for (const task of bank.practicals()) assert.ok(csv.includes(task.id));
  assert.ok(summary.includes(CALLS.length + ' cases that combine the ' + n + ' instruments'));
  assert.ok(summary.includes(n + ' interactive work orders across ' + CHAPTERS.length + ' chapters'));
  assert.ok(summary.includes(FIELD_MISSIONS.reduce((sum, m) => sum + trialsFor(m.id).length, 0) + ' changes on working equipment'));
  assert.ok(t.includes(n + ' different instruments'));
  assert.ok(t.includes(linked + ' of the course’s ' + POINTS.size + ' study points'));
  assert.ok(read('docs/CURRICULUM.md').includes(linked + ' of the ' + POINTS.size + ' points'));
  const entries = t.split('\n').filter(line => /^\| F\d{2,3} ·/.test(line));
  assert.equal(entries.length, n);
  for (const [i, m] of FIELD_MISSIONS.entries()) {
    const night = MISSIONS.find(t => t.response?.field === m.id)?.id || '—';
    assert.deepEqual(entries[i].slice(2, -2).split(' | '), [m.id + ' · ' + m.title, m.action, m.tool, m.experiment, m.objectives.join(', '), night]);
  }
  const cases = t.split('\n').filter(line => /^\| D\d\d ·/.test(line));
  assert.equal(cases.length, CALLS.length);
  for (const [i, c] of CALLS.entries()) assert.deepEqual(cases[i].slice(2, -2).split(' | '),
    [c.id + ' · ' + c.title, ...c.stations.map(p => p.field + ' · ' + p.label)]);
});

test('the document about the course counts what there is and gives the bar as the code has it', () => {
  const t = read('docs/EXAM_COURSE.md');
  const says = s => assert.ok(t.includes(s), `docs/EXAM_COURSE.md does not say: ${s}`);
  const items = [...bank.items.values()], jobs = bank.practicals();
  const spare = items.filter(i => i.exam).length, sum = items.length + bank.drills.size;
  const figures = new Set(CONTENTS.flatMap(c => JSON.stringify(c).match(/"fig":"[^"]+"/g) || [])).size;
  const consoles = jobs.filter(j => j.console).length;
  const row = (name, text) => { const l = t.split('\n').find(x => x.startsWith(`| ${name} | `)); assert.ok(l?.slice(name.length + 5).startsWith(text), `${name}: ${text}, not: ${l}`); };
  row('Exam objectives', `${SYLLABUS.length}, `);
  row('Points', `${POINTS.size}, `);
  row('Manual', `${CONTENTS.length} pages in ${CONTENTS.reduce((n, c) => n + c.manual.length, 0)} sections, with ${figures} drawings `);
  row('Questions for practice', `${(items.length - spare).toLocaleString('en-US')} written ones, and ${bank.drills.size} drills `);
  row('Questions kept for mock exams', `${spare}, `);
  row('Practicals', `${jobs.length}, with a new problem at every attempt, ${consoles} of them on the game's own consoles `);
  row('Words of the exam', `${bank.decks.short.length} abbreviations, and ${bank.decks.asks.length} words `);
  const R = RULES, pct = x => `${Math.round(x * 100)} %`, days = x => `${x / DAY} days`, WORD = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven'];
  says(`asked about again after ${R.steps.slice(1, -1).join(', ')} and ${R.steps.at(-1)} days`);
  says(`| ${pct(R.held)} of the ${POINTS.size} points held, and at least ${pct(R.heldEach)} of every objective. Held means correct twice at least ${R.gap/HOUR} hours apart, with the most recent check correct and within the last ${days(R.fresh)} |`);
  says(`| Every practical passed twice, at least ${R.gap/HOUR} hours apart, without help, with at least ${pct(R.practical)} |`);
  assert.equal(R.paper.unseen, 2 / 3);
  says(`| Two full mock exams in a row with at least ${pct(R.paper.overall)}, no domain below ${pct(R.paper.domain)}, and two thirds of the questions new. New: never shown, or not for ${days(R.paper.rested)} |`);
  assert.equal(R.paper.inRow, 2);
  says(`| ${WORD[R.tickets][0].toUpperCase()}${WORD[R.tickets].slice(1)} Night Shift tickets closed without a hint |`);
  assert.equal(R.paper.again, 7 * DAY);
  says(`Mock exams come a week apart, the one after a good one after ${WORD[R.paper.confirm / DAY]} days`);
  says(`${PAPERS.full.questions} questions in ${PAPERS.full.minutes} minutes`);
  // step 0: none of 270 answers defended still leaves room for this many wrong ones among all
  assert.equal(3 * PAPERS.full.questions, 270);
  says(`up to ${Math.floor(sum * (1 - 0.05 ** (1 / 270)))} of ${sum.toLocaleString('en-US')}`);
});

test('the curriculum lists every incident with its objectives, and every fault', () => {
  const t = read('docs/CURRICULUM.md');
  const rows = new Map(t.split('\n').filter(l => /^\| M\d\d \|/.test(l)).map(l => { const c = l.split(' | ').map(x => x.replace(/^\| | \|$/g, '')); return [c[0], c]; }));
  assert.equal(rows.size, MISSIONS.length);
  for (const m of MISSIONS) {
    assert.equal(flat(rows.get(m.id)[1]), flat(m.title));
    assert.equal(rows.get(m.id).at(-1), m.objectives.join(', '), m.id);
  }
  assert.match(t, new RegExp(`^${FAULTS.length} faults, `, 'm'));
  const lib = flat(t.slice(t.indexOf('## Night Shift fault library'), t.indexOf('The generator randomizes the site octet')));
  for (const f of FAULTS) assert.ok(lib.includes(flat(f.title)), `fault "${f.title}" is missing`);
  const table = { core: 'Core', partial: 'Partial', none: 'Not simulated' };
  for (const [k, label] of Object.entries(table)) {
    const row = t.split('\n').find(l => l.startsWith(`| ${label}`));
    assert.deepEqual(row.match(/\b\d\.\d\b/g) ?? [], OBJECTIVES.filter(o => o.coverage === k).map(o => o.id), label);
  }
});

test('the script stays readable for an iPhone that stopped at iOS 15', () => {
  assert.match(read('scripts/build.mjs'), /target: \[[^\]]*'safari15\.4'/, 'the bundler translates what this Safari cannot read');
  // it cannot translate a regular expression that looks behind: that one stops the whole script, before the title appears
  const scripts = fs.readdirSync(path.join(ROOT, 'src'), { recursive: true }).filter(f => f.endsWith('.js')).map(f => path.join('src', f));
  assert.ok(scripts.length > 100);
  assert.deepEqual(scripts.filter(f => /\(\?<[=!]/.test(read(f))), []);
  // nor can it mix colors: a shape whose only fill is a mixed one turns black, and what is written on it is gone
  const css = read('src/ui/exam/exam.css'), plain = css.match(/@supports not \(color:color-mix[^{]*\{([\s\S]*?)\n\}/)[1];
  const mixed = [...css.matchAll(/^\.xf \.(\w+)[^{\n]*\{[^}\n]*fill:color-mix/gm)].map(m => m[1]);
  assert.equal(mixed.length, 7);
  assert.deepEqual(mixed.filter(c => !new RegExp(`\\.${c}\\b`).test(plain)), []);
});

test('every link from one document to another leads somewhere', () => {
  const bad = [];
  for (const f of ['README.md', ...files('docs')]) {
    for (const [, to] of read(f).replace(/```[\s\S]*?```/g, '').matchAll(/\]\(([^)\s]+)\)/g)) {
      if (/^[a-z]+:/.test(to) || to.startsWith('#')) continue;
      if (!fs.existsSync(path.join(ROOT, path.dirname(f), to.split('#')[0]))) bad.push(`${f}: ${to}`);
    }
  }
  assert.deepEqual(bad, []);
});
