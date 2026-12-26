// Rehearse the question from the relief operator. Keep two tiny readings,
// never a separate district save. The original network, clocks, random
// sequence and event log stay unchanged, even for tests that send traffic.
import { Engine } from '../engine/engine.js';
import { DISTRICT_TESTS } from '../content/relief/district.js';
import { REMOTE_TESTS } from '../content/relief/remote.js';
import { WALL_TESTS } from '../content/relief/wall.js';

export const REHEARSALS = { ...DISTRICT_TESTS, ...REMOTE_TESTS, ...WALL_TESTS };

export function rehearse(eng,id) {
  const trial = REHEARSALS[id];
  if (!trial) return;
  const copy = new Engine(eng.snapshot());
  trial.prepare?.(copy);
  const sample = tests => {
    // The initial measurements must not warm a cache or otherwise
    // alter the conditions under which the intervention is evaluated.
    const probe = new Engine(copy.snapshot());
    probe.evaluateFlows({record:false});
    return tests.map(t=>t.read(probe));
  };
  const before = sample(trial.tests);
  trial.apply(copy);
  copy.mutated('Relief · '+id,'incident');
  const after = sample(trial.tests);
  return {v:1,before,after,...(trial.extra ? {extra:sample([trial.extra])[0]} : {})};
}
