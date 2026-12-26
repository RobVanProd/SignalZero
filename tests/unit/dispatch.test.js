import test from 'node:test';
import assert from 'node:assert/strict';
import { CALLS, callUsing, callFor } from '../../src/field/calls.js';
import { Dispatch, openDispatch } from '../../src/field/dispatch.js';
import { FIELD_MISSIONS } from '../../src/field/index.js';
import { SITE_COUNT, validPlan } from '../../src/field/run.js';
import { settings, healthy } from '../../src/field/instruments.js';

const reload = d => new Dispatch(d.call, JSON.parse(JSON.stringify(d.file)));
const restore = run => { for (const f of run.job.fields) run.edit(f.id, f.ref); assert.ok(run.deploy().changed); };
const miss = st => st.before.tests.findIndex(t => !t.ok);
const newCall = (c, rng = 0) => {
  const d = new Dispatch(c);
  d.start('mixed', () => rng);
  return d;
};

test('every instrument has a dispatch context and every failure has a visible measurement, on every site', () => {
  assert.equal(CALLS.length, 35);
  assert.equal(new Set(CALLS.map(c => c.id)).size, CALLS.length);
  assert.deepEqual(CALLS.flatMap(c => c.stations.map(p => p.field)).sort(), FIELD_MISSIONS.map(m => m.id).sort());
  for (const c of CALLS) {
    assert.equal(callFor(c.id), c);
    assert.ok(c.message && c.caller && c.returned);
    assert.equal(c.stations.length, 3);
    for (const p of c.stations) {
      assert.ok(p.label && p.target);
      assert.equal(callUsing(p.field), c);
    }
  }
  for (const m of FIELD_MISSIONS) for (let n = 1; n < SITE_COUNT; n++) {
    const job = m.make(n);
    const start = job.read(settings(job)), baseline = job.read(settings(job, 'ref'));
    assert.equal(healthy(start), false);
    assert.equal(healthy(baseline), true);
    assert.equal(start.tests.length, baseline.tests.length);
    for (const [i, t] of start.tests.entries()) {
      assert.equal(t.label, baseline.tests[i].label);
      if (!t.ok) assert.notEqual(t.reading, baseline.tests[i].reading, m.id + ' ' + n + ' ' + t.label);
    }
  }
});

test('every one- and two-station placement needs observation, a repair, fresh local proof and a separate callback', () => {
  for (const c of CALLS) {
    const masks = new Set();
    for (let k = 0; k < 6; k++) {
      let d = newCall(c, (k + .5) / 6);
      masks.add(d.state.mask);
      assert.equal(d.callback(), undefined);
      for (let i = 0; i < 3; i++) {
        assert.equal(d.cite(i, 0), undefined);
        const st = d.inspect(i);
        const row = miss(st);
        assert.equal(st.editable, null);
        if (row < 0) continue;
        assert.equal(d.cite(i, row), true);
        assert.equal(d.cite(i, 0), undefined);
        assert.equal(d.callback(), false);
        assert.ok(st.editable);
        assert.equal(st.proved, false);
        restore(st.editable);
        assert.equal(d.callback(), false, 'green lights are not a receipt');
        d = reload(d);
        const loaded = d.stations[i];
        assert.ok(loaded.editable);
        assert.equal(healthy(loaded.editable.test()), true);
        assert.equal(loaded.proved, true);
        assert.equal(loaded.editable, null);
        d = reload(d);
        assert.ok(d.stations[i].proved);
      }
      assert.equal(d.callback(), true, c.id);
      assert.equal(d.callback(), undefined);
      assert.equal(d.file.completed, 1);
      assert.equal(d.file.supported, 1);
      d = reload(d);
      const report = d.report();
      assert.equal(report.filter(r => r.affected).length, k < 3 ? 1 : 2);
      assert.ok(report.every(r => healthy(r.after)));
      d.start('mixed', () => k / 6);
      assert.notEqual(d.state.mask, d.file.last.mask);
      d.stations.forEach((st, i) => {
        assert.notEqual(st.slot.n, report[i].slot.n);
        assert.equal(validPlan(st.job, report[i].slot.config), false);
      });
    }
    assert.equal(masks.size, 6);
  }
});

test('a good instrument stays read-only, and a false lead cannot be replaced for credit on reload', () => {
  let d = newCall(CALLS[0]);
  const good = d.inspect(1);
  assert.equal(d.cite(1, 0), false);
  assert.equal(good.editable, null);
  assert.equal(d.callback(), false);
  const live = d.inspect(0);
  assert.equal(d.cite(0, miss(live)), true);
  d = reload(d);
  assert.equal(d.cite(1, 1), undefined);
  assert.deepEqual(d.state.leads, [1, 0]);
  const r = d.stations[0].editable;
  restore(r);
  r.undo();
  assert.ok(!healthy(r.test()));
  assert.equal(d.callback(), false);
  restore(r);
  r.test();
  assert.equal(d.callback(), true);
  assert.equal(d.file.supported, 0);
  assert.equal(d.file.last.first, false);
  assert.deepEqual(reload(d).report()[1].before, good.live);
});

test('a passing measurement on a faulty station is a recorded false lead, with the repair still available', () => {
  const d = newCall(CALLS[5], .4); // F42 still passes small transfers
  const id = 2;
  const station = d.inspect(id);
  assert.equal(station.probe.field, 'F42');
  assert.equal(station.before.tests[0].ok, true);
  assert.equal(d.cite(id, 0), false);
  const r = station.editable;
  restore(r);
  r.test();
  assert.ok(d.callback());
  assert.equal(d.file.supported, 0);
});

test('corrupt or obsolete case records cannot give proof, and an invalid draft survives a reload', () => {
  const d = newCall(CALLS[0], .2);
  const site = d.inspect(1);
  d.cite(1, miss(site));
  const input = site.job.fields.find(f => f.kind !== 'pick');
  site.editable.edit(input.id, '10.0.');
  const saved = reload(d);
  assert.equal(saved.stations[1].editable.state.draft[input.id], '10.0.');
  assert.equal(saved.callback(), false);
  saved.state.slots[1].work = { n: 115, attempts: 99, checked: 1, changes: 1 };
  assert.equal(reload(saved).callback(), false);
  saved.state.slots[1].n = 0;
  assert.equal(openDispatch(saved.file).active, null);
  assert.equal(openDispatch({ v: 4 }).completed, 0);
});
