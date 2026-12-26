import test from 'node:test';
import assert from 'node:assert/strict';
import { CHALLENGE_TOPICS, ALL_FAULTS as FAULTS } from '../../src/content/challenges.js';
import { OBJECTIVES } from '../../src/content/objectives.js';
import { emptyProgress, recordChallenge, recordMission, recordTransfer, evidence, level, TRANSFER_LABS } from '../../src/game/progress.js';

test('the night shift has challenge evidence only for the objectives found in its fault library and method', () => {
  assert.deepEqual(CHALLENGE_TOPICS, new Set(['5.1', ...FAULTS.flatMap(f => f.objectives)]));
  assert.equal(CHALLENGE_TOPICS.size, OBJECTIVES.length);
  assert.deepEqual(Object.keys(TRANSFER_LABS), OBJECTIVES.map(o => o.id));
  for (const o of OBJECTIVES.filter(o => o.coverage === 'core')) assert.ok(CHALLENGE_TOPICS.has(o.id));
});

test('each kind of evidence stands on its own, including self-reports and delayed tickets without a campaign', () => {
  const p = emptyProgress();
  const id = '1.7', read = () => evidence(p.objectives[id]);
  const ticket = { objectives: [id], unguided: true, seed: 17, hints: 0 };
  const day = 86400000;
  assert.deepEqual(read(), { campaign: false, unguided: false, delayed: false, transfer: false });
  recordTransfer(p, id, 'Observed delivery in two emulated LANs', 11);
  assert.deepEqual(read(), { campaign: false, unguided: false, delayed: false, transfer: true });
  assert.equal(level(p.objectives[id]), 0);
  recordChallenge(p, ticket, day + 101);
  assert.deepEqual(read(), { campaign: false, unguided: true, delayed: false, transfer: true });
  recordChallenge(p, ticket, day * 2 + 100);
  assert.equal(read().delayed, false);
  recordChallenge(p, { ...ticket, unguided: false, hints: 1 }, day * 2 + 101);
  assert.equal(read().delayed, false);
  recordChallenge(p, ticket, day * 2 + 102);
  assert.deepEqual(read(), { campaign: false, unguided: true, delayed: true, transfer: true });
  recordMission(p, { id: 'mock', objectives: [id] }, { simSeconds: 240, hints: 1 }, day * 3);
  assert.deepEqual(read(), { campaign: true, unguided: true, delayed: true, transfer: true });
  assert.equal(level(p.objectives[id]), 4);
});
