import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDistrict, DEFAULT_PARAMS } from '../../src/content/district.js';
import { Engine } from '../../src/engine/engine.js';
import { buildMissionStart, MISSIONS } from '../../src/content/missions.js';

// Supplying explicit parameters goes through the original full build. A
// reused checkpoint must produce the same network, logs, clocks and RNG.
test('fast replays are isolated from the player and reproduce the full baseline', () => {
  const last = MISSIONS.length - 1;
  const replay = index => buildMissionStart(buildDistrict,Engine,index);
  const first = replay(last);
  const original = first.snapshot();
  first.s.devices['EDGE-RTR'].ports['Gi0/0'].description = 'custom';
  first.s.params.vlans.guest = 987;
  first.s.flows.length = 0;
  assert.deepEqual(replay(last).snapshot(),original);
  for (const i of [5,11,17,25,31,36,40,last]) {
    const slow = buildMissionStart(buildDistrict,Engine,i,structuredClone(DEFAULT_PARAMS));
    const fast = replay(i);
    const a = slow.snapshot(), b = fast.snapshot();
    for (const k of Object.keys(a)) assert.deepEqual(b[k],a[k],MISSIONS[i].id + ' · ' + k);
  }
});
