// The documents say what the game contains; here the numbers and names they give are held against the code.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MISSIONS } from '../../src/content/missions.js';
import { FAULTS } from '../../src/content/challenges.js';
import { COACH } from '../../src/content/coach.js';
import { OBJECTIVES } from '../../src/content/objectives.js';
import { SYLLABUS, POINTS } from '../../src/exam/syllabus.js';
import { compareTools } from '../../scripts/tools-compare.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const flat = s => s.toLowerCase().replace(/[‘’]/g, "'").replace(/\s+/g, ' ');
const files = (dir, out = []) => { for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) { const f = path.join(dir, e.name); if (e.isDirectory()) files(f, out); else if (f.endsWith('.md')) out.push(f); } return out; };

test('the README counts what there is', () => {
  const t = read('README.md');
  assert.match(t, new RegExp(`\\(${MISSIONS.length} incidents,`));
  assert.match(t, new RegExp(`${MISSIONS.length} missions,`));
  assert.match(t, new RegExp(`from a library of ${FAULTS.length},`));
  assert.match(t, new RegExp(`All ${SYLLABUS.length} exam objectives, split into ${POINTS.size} points`));
  assert.match(t, new RegExp(`on all ${compareTools().length} recorded commands`));
  assert.match(read('docs/SIMULATION_MODEL.md'), new RegExp(`all ${compareTools().length} commands`));
  const coached = MISSIONS.map((m, i) => (COACH[m.id] ? i + 1 : 0)).filter(Boolean);
  assert.deepEqual(coached, [1, 2, 3, 4, 11, 12], 'the README says "incidents 1–4, 11 and 12 come with a step-by-step coach"');
  const pkg = JSON.parse(read('package.json'));
  for (const s of Object.keys(pkg.scripts)) assert.ok(t.includes(s === 'test' ? 'npm test' : `npm run ${s}`), `npm run ${s} is not in the README`);
  for (const d of fs.readdirSync(path.join(ROOT, 'src'), { withFileTypes: true }).filter(e => e.isDirectory())) assert.ok(t.includes(`src/${d.name}/ `), `src/${d.name} is not in the README's tree`);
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
  const lib = flat(t.slice(t.indexOf('## Night Shift fault library'), t.indexOf('Each challenge:')));
  for (const f of FAULTS) assert.ok(lib.includes(flat(f.title)), `fault "${f.title}" is missing`);
  const table = { core: 'Core', partial: 'Partial', none: 'Not simulated' };
  for (const [k, label] of Object.entries(table)) {
    const row = t.split('\n').find(l => l.startsWith(`| ${label}`));
    assert.deepEqual(row.match(/\b\d\.\d\b/g), OBJECTIVES.filter(o => o.coverage === k).map(o => o.id), label);
  }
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
