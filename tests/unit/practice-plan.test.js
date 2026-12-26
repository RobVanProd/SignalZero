import test from 'node:test';
import assert from 'node:assert/strict';
import { practicePlan } from '../../src/field/plan.js';
import { FIELD_MISSIONS } from '../../src/field/index.js';
import { EXAM_KEY, emptyExam, record } from '../../src/game/exam.js';
import { PROGRESS_KEY } from '../../src/game/progress.js';
import { POINTS } from '../../src/exam/syllabus.js';

const now = Date.UTC(2026, 11, 1);
function setUp() {
  const status = Object.fromEntries(FIELD_MISSIONS.map(m => [m.id, { time: 0 }]));
  const data = { [EXAM_KEY]: emptyExam(now), [PROGRESS_KEY]: { missions: {} } };
  const store = { load: key => structuredClone(data[key]) };
  const view = () => practicePlan(store, status, now);
  return { data, view, status, page: id => view().pages.find(p => p.id === id) };
}

test('every objective separates linked topics, additional course points, solo jobs and night calls', () => {
  const { data, status, view } = setUp();
  const saved = JSON.stringify([data,status]);
  const { domains, pages } = view();
  assert.equal(JSON.stringify([data,status]), saved, 'plans are read-only');
  assert.deepEqual(domains.map(d => d.pages.length), [8,4,5,3,5]);
  assert.equal(pages.length, 25);
  const ids = new Set();
  for (const o of pages) {
    assert.ok(o.jobs.length && o.missions.length && o.next, o.id);
    assert.equal(o.solo + o.rechecked + o.closed + o.n.held, 0);
    const associated = new Set(o.jobs.flatMap(j => j.points));
    for (const p of o.outside) assert.ok(!associated.has(p));
    const all = [...associated, ...o.outside];
    assert.equal(all.length, o.total);
    for (const p of all) ids.add(p.id);
  }
  assert.deepEqual(ids, new Set(POINTS.keys()));
});

test('a missed topic changes the recommendation without granting credit for the other activities', () => {
  const { data, status, page } = setUp();
  assert.equal(page('2.3').next.m.id, 'F16');
  record(data[EXAM_KEY], 'local', { on: ['2.3.guest'], right: false, now });
  data[PROGRESS_KEY].missions.M21 = { completions: 2 };
  assert.equal(page('2.3').next.m.id, 'F19');
  assert.equal(page('2.3').review.length, 1);
  assert.equal(page('2.3').missions.filter(m => m.done).length, 1);
  assert.equal(page('2.3').closed, 0);
  status.F18 = { solo: true, done: true, due: true };
  assert.equal(page('2.3').next.m.id, 'F18');
  status.F20.active = true;
  assert.equal(page('2.3').next.m.id, 'F20');
  assert.equal(page('2.3').n.held, 0);
  assert.equal(page('2.3').solo, 1);
});
