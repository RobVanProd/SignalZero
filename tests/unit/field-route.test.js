import test from 'node:test';
import assert from 'node:assert/strict';
import { FIELD_MISSIONS, primerFor } from '../../src/field/index.js';
import { MISSIONS } from '../../src/content/missions.js';
import { CALLS } from '../../src/field/calls.js';
import { ROUTE, itinerary } from '../../src/field/route.js';

const blank = () => ({
  status: Object.fromEntries(FIELD_MISSIONS.map(m => [m.id, { time: 0 }])),
  calls: Object.fromEntries(CALLS.map(c => [c.id, { completed: 0 }])),
});

test('the route uses every job and dispatch once, after its instruments, and links each incident', () => {
  const seen = new Set();
  for (const { steps } of ROUTE) {
    assert.equal(steps.filter(t => t.job).length, 15);
    assert.equal(steps.filter(t => t.call).length, 5);
    for (const {id, call} of steps) {
      assert.ok(!seen.has(id), id);
      for (const s of call?.stations || []) assert.ok(seen.has(s.field), id);
      seen.add(id);
    }
  }
  assert.deepEqual(seen, new Set([...FIELD_MISSIONS,...CALLS].map(it => it.id)));
  for (const m of MISSIONS) assert.ok(seen.has(primerFor(m.id).id), m.id);
});

test('one next action takes a novice from examples to solo work and independent evidence through all seven stages', () => {
  const { status, calls } = blank();
  const view = () => itinerary(status, calls);
  let at = 0;
  for (const {id, job} of ROUTE.flatMap(r => r.steps)) {
    const t = view().next;
    assert.equal(t.id, id);
    if (job) {
      assert.equal(t.label, 'Start');
      status[id] = { time: ++at, done: true };
      assert.equal(view().next.id, id);
      assert.equal(view().next.label, 'Try solo');
      status[id].solo = true;
    } else {
      assert.ok(t.ready);
      calls[id] = { completed: 1, last: { at: ++at, first: id !== 'D02' } };
    }
  }
  assert.ok(view().stages.every(s => s.solo === 15 && s.calls === 5));
  assert.equal(view().fresh, undefined);
  assert.equal(view().next.id, 'D02');
});

test('resume the most recent job or call before a recheck, keeping the next new activity available', () => {
  const { status, calls } = blank();
  const view = () => itinerary(status, calls);
  status.F04 = { time: 4, due: true, done: true, solo: true };
  assert.equal(view().next.id, 'F04');
  assert.equal(view().fresh.id, 'F01');
  calls.D24 = { active: { started: 5 } };
  assert.equal(view().next.id, 'D24');
  status.F32 = { time: 7, active: true };
  assert.equal(view().next.id, 'F32');
  const initial = JSON.stringify([status, calls]);
  assert.equal(view().next.label, 'Resume');
  assert.equal(JSON.stringify([status, calls]), initial);
});
