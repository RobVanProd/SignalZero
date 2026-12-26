import test from 'node:test';
import assert from 'node:assert/strict';
import { FIELD_MISSIONS, fieldMission } from '../../src/field/index.js';
import { SITE_COUNT } from '../../src/field/run.js';
import { configure, settings, healthy } from '../../src/field/instruments.js';
import { repairStep, changesBetween } from '../../src/field/walkthrough.js';
import { rngFrom } from '../../src/content/challenges.js';

test('every step of every teaching site and work order restores a check without breaking a working one', () => {
  for (const m of FIELD_MISSIONS) for (let n = 0; n < SITE_COUNT; n++) {
    const job = m.make(n), config = settings(job);
    const name = m.id + '/' + n;
    const live = job.read(config);
    assert.ok(!healthy(live), name);
    let steps = 0;
    while (!healthy(job.read(config))) {
      const before = job.read(config);
      const current = { ...config };
      const step = repairStep(job, config);
      assert.deepEqual(config, current, name + ' rehearsal mutates nothing');
      assert.ok(step && ++steps <= live.tests.length, name);
      assert.ok(!step.before.ok && step.after.ok && step.before.tip && step.after.reading, name);
      assert.notEqual(step.before.reading, step.after.reading, name);
      for (const f of step.fields) config[f.id] = f.ref;
      const after = job.read(config);
      assert.deepEqual(after.tests[step.index], step.after, name + ' replay');
      assert.equal(changesBetween(before, after).some(d => d.before.ok && !d.test.ok), false, name);
      if (step.fields.length > 1) {
        assert.equal(step.separate.length, step.fields.length);
        assert.ok(step.separate.every(d => !d.test.ok));
      }
    }
    assert.equal(repairStep(job, config), null, name);
  }
});

test('a different correct solution has no remaining moves, even with an unrelated field far from the example', () => {
  const job = fieldMission('F08').make(2);
  const c = { ...settings(job, 'ref'), distance: 228 };
  assert.ok(healthy(job.read(c)));
  assert.equal(repairStep(job, c), null);
  c.next = '192.0.2.254';
  const step = repairStep(job, c);
  assert.deepEqual(step.fields.map(f => f.id), ['next']);
  assert.equal(c.distance, 228);
});

test('a pass and failure on one site have distinct evidence, even for incomplete combinations', () => {
  const random = rngFrom(32);
  for (const m of FIELD_MISSIONS) for (let n = 0; n < SITE_COUNT; n++) {
    const job = m.make(n), seen = new Map();
    const check = config => {
      const report = job.read(config);
      assert.equal(report.follow.every(p => p.steps.at(-1).ok), healthy(report), m.id + '/' + n + ' ' + JSON.stringify(config));
      for (const t of report.tests) {
        const key = t.label + ' · ' + t.reading;
        if (seen.has(key)) assert.equal(t.ok, seen.get(key), m.id + '/' + n + ' ' + key);
        seen.set(key, t.ok);
      }
    };
    for (let bits = 0; bits < 2 ** job.fields.length; bits++) {
      check(Object.fromEntries(job.fields.map((f,i) => [f.id, bits & (1 << i) ? f.ref : f.start])));
    }
    // Include off-plan values, for example a working SSID with the wrong VLAN.
    for (let trial = 0; trial < 120; trial++) {
      const c = settings(job, 'ref');
      for (const f of job.fields) if (random() < .55) c[f.id] = f.options ?
        f.options[Math.floor(random() * f.options.length)][0] : f.kind === 'number' ?
          Math.floor(random() * (f.max - f.min + 1)) + f.min : f.start;
      const validated = configure(job, c);
      if (!Object.keys(validated.errors).length) check(validated.config);
      if (trial < 4 && !healthy(job.read(c))) assert.ok(repairStep(job, c), m.id + ' a way back');
    }
  }
});
