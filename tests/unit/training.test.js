import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { campaignTable, practiceTables } from '../../scripts/practice-map.mjs';
import { fieldMission } from '../../src/field/index.js';
import { experiment, trialsFor } from '../../src/field/experiments.js';
import { settings, healthy, configure } from '../../src/field/instruments.js';
import { MISSIONS } from '../../src/content/missions.js';
import { TRAINING, FOLLOW_UP } from '../../src/content/training.js';
import { CALLS } from '../../src/content/callouts.js';
import { FAULTS } from '../../src/content/challenges.js';
import { SYLLABUS } from '../../src/exam/syllabus.js';
import { bank } from '../../src/exam/index.js';
import { afterShift, routeProgress, suggestTopic, trainingSummary } from '../../src/game/training.js';
import { reliefEngine } from '../../src/relief/engine.js';

test('Practice sets · every topic links to two real tasks and a course practical on the same objective', () => {
  assert.deepEqual(TRAINING.map(t => t.id), SYLLABUS.map(t => t.id));
  assert.equal(new Set(TRAINING.map(t => t.solo)).size, TRAINING.length);
  const e = reliefEngine();
  const linked = new Set();
  for (const topic of TRAINING) {
    assert.ok(topic.lesson && topic.ask.endsWith('?') && topic.focus !== topic.solo);
    assert.ok(topic.explain.length > 80 && topic.explain !== topic.lesson);
    assert.ok(bank.practicalsOf(topic.id).some(j => j.id === topic.practical));
    const paths = [topic.focus, topic.solo, ...topic.more.map(([key]) => key)];
    assert.equal(paths.length, new Set(paths).size);
    assert.ok(topic.more.length && topic.more.every(([key, task]) => key && task));
    for (const key of paths) {
      linked.add(key);
      if (key.startsWith('R')) {
        const m = e.prepare(Number(key.slice(1)) - 1, 0);
        assert.equal(e.code(m.i), key);
        assert.ok(m.skills.includes(topic.id), key + ' has no link to ' + topic.id);
        // In mixed calls an on-topic device might only be a healthy control.
        // A core assignment must require repairing this objective on every layout.
        if (key === topic.focus || key === topic.solo) {
          for (let variant = 0; variant < e.variants; variant++) {
            const site = e.prepare(m.i, variant);
            assert.ok(site.broken.some(b => site.work[b.g].skills.includes(topic.id)),
              key + ' layout ' + variant + ' has no fault for ' + topic.id);
          }
        }
      } else {
        const call = CALLS.find(c => c.id === key);
        const tags = new Set(['5.1']);
        for (const id of call.faults) {
          for (const tag of FAULTS.find(f => f.id === id).objectives) tags.add(tag);
          if (id.startsWith('ospf-')) tags.add('3.5');
        }
        assert.ok(tags.has(topic.id), key + ' has no link to ' + topic.id);
      }
    }
  }
  for (let i = 0; i < e.count; i++) assert.ok(linked.has(e.code(i)));
  for (const call of CALLS) assert.ok(linked.has(call.id));
});

test('Practice sets · a guided closure alone cannot finish a topic or supply course credit', () => {
  const course = { all: TRAINING.map(t => ({ id: t.id, jobs: [{ id: t.practical, state: 'new' }] })) };
  const now = 86400001, field = [1, {}], p = { callouts: {} };
  const list = () => routeProgress(course, p, field, now);
  assert.equal(suggestTopic(list()).topic.id, '1.1');
  const focus = TRAINING[0].focus, solo = TRAINING[0].solo;
  const guided = [1, 1, 0, null, 0, null, null, 1, []];
  const side = TRAINING[0].more[0][0];
  field[1][Number(side.slice(1)) - 1] = guided;
  assert.ok(list()[0].more[0].closed);
  assert.deepEqual(list()[0].done, [false, false, false]);
  field[1][Number(focus.slice(1)) - 1] = guided;
  field[1][Number(solo.slice(1)) - 1] = guided;
  assert.deepEqual(list()[0].done, [true, false, false]);
  field[1][Number(solo.slice(1)) - 1] = [1, 0, 1, [1, 0, 1, []], 0, null, null, 1, []];
  assert.equal(list()[0].next, 2);
  course.all[0].jobs[0].state = 'once';
  assert.ok(list()[0].complete && list()[0].due);
  assert.equal(suggestTopic(list(), '1.2').topic.id, '1.2');
  assert.equal(suggestTopic(list()).topic.id, '1.1');
  const repeat = field[1][Number(solo.slice(1)) - 1];
  repeat[4] = now;
  assert.ok(list()[0].due, 'one solo result cannot supply delayed evidence');
  repeat[0] = repeat[2] = 2;
  assert.equal(suggestTopic(list()).topic.id, '1.2');
  const t = TRAINING.find(k => k.focus.startsWith('C') && k.solo.startsWith('C'));
  p.callouts[t.focus] = { closed: 1 };
  p.callouts[t.solo] = { closed: 1, firstSolo: { at: now } };
  const changed = list().find(o => o.topic === t);
  assert.deepEqual(changed.done, [true, true, false]);
  assert.equal(changed.job.state, 'new');
  assert.ok(!changed.due);
});

test('The final report recommends a fresh repair from the shift and respects the day between solo attempts', () => {
  const now = 3 * 86400000;
  const played = [{ id: 'M01', hints: 2 }, { id: 'M02', hints: 1 }, { id: 'M70', hints: 0 }];
  const book = [1, {}];
  const record = (i, first, later = 0) => {
    const order = FOLLOW_UP[played[i].id].order;
    const n = later ? 2 : 1;
    book[1][Number(order.slice(1)) - 1] = [n, first ? 0 : 1, first ? n : 0, first ? [1, 0, first, []] : null, later, null, null, 1, []];
  };
  const pick = () => afterShift(played, {}, book, now);
  assert.equal(afterShift([], {}, null, now), null);
  assert.deepEqual(pick(), { result: played[0], reason: 'hints' });
  record(0, now - 86400000 + 1);
  assert.deepEqual(pick(), { result: played[1], reason: 'hints' });
  record(1, now);
  assert.deepEqual(pick(), { result: played[2], reason: 'fresh' });
  record(2, 0);
  assert.deepEqual(pick(), { result: played[2], reason: 'guided' });
  record(0, now - 86400000);
  assert.equal(pick().reason, 'due');
  record(2, now - 2 * 86400000);
  assert.equal(pick().result, played[2], 'oldest pending repeat comes first');
  record(2, now - 2 * 86400000, now);
  assert.equal(pick().result, played[0]);
  record(0, now - 86400000, now);
  assert.equal(pick(), null, 'skip credited rechecks and avoid a premature solo repeat');
});

test('Skill evidence · a repair counts once even when several topics use it', () => {
  const course = { all: TRAINING.map(t => ({ id: t.id, jobs: [{ id: t.practical, state: 'new' }] })) };
  const p = { objectives: {}, callouts: { C01: { closed: 1, firstSolo: { at: 1 } } } };
  const field = [1, {
    0: [1, 1, 0, null, 0, null, null, 1, []],
    [Number(TRAINING[0].solo.slice(1)) - 1]: [2, 0, 2, [1, 0, 1, []], 86400001, null, null, 1, []],
  }];
  const rows = routeProgress(course, p, field, 86400002);
  const totals = trainingSummary(rows);
  assert.deepEqual(totals, { total: 168, closed: 3, independent: 2, delayed: 1, completed: 0 });
  assert.deepEqual(trainingSummary(rows.concat(rows)), totals);
  assert.deepEqual(rows[0].done, [true, true, false]);
  assert.deepEqual(p.objectives, {});
  assert.equal(course.all[0].jobs[0].state, 'new');
  const noField = trainingSummary(routeProgress(course, p, null));
  assert.equal(noField.closed, 1);
  assert.equal(noField.delayed, 0);
});

test('Every incident report offers a different focused repair on an objective it shares with the campaign', () => {
  const engine = reliefEngine(), orders = new Set();
  assert.deepEqual(Object.keys(FOLLOW_UP), MISSIONS.map(m => m.id));
  for (const m of MISSIONS) {
    const next = FOLLOW_UP[m.id];
    assert.ok(next.ask.endsWith('?') && next.compare.length > 80);
    assert.ok(!orders.has(next.order));
    orders.add(next.order);
    for (let n = 0; n < engine.variants; n++) {
      const field = engine.prepare(Number(next.order.slice(1)) - 1, n);
      assert.equal(engine.code(field.i), next.order);
      assert.equal(field.mixed, false);
      assert.equal(field.title, next.title);
      assert.ok(field.skills.some(tag => m.objectives.includes(tag)), m.id);
    }
  }
});

test('Each objective has two experiments that can be fixed from their visible controls alone', () => {
  const seen = new Set();
  for (const topic of TRAINING) {
    const m = fieldMission(topic.bench);
    assert.ok(m.objectives.includes(topic.id), topic.id + ' and ' + topic.bench);
    assert.ok(!seen.has(m.id));
    seen.add(m.id);
    assert.equal(topic.tasks.length, 2);
    assert.ok(topic.tasks.every(label => label.length > 10));
    const job = m.make(0), standard = settings(job, 'ref');
    const checks = trialsFor(m.id).map(trial => {
      const { config, observed, report } = experiment(job, trial);
      const visible = job.fields.filter(f => Object.hasOwn(trial[0], f.id));
      assert.equal(visible.length, Object.keys(trial[0]).length);
      assert.ok(!healthy(report));
      assert.ok(report.tests.every(t => t.ok || t.tip));
      for (const f of visible) config[f.id] = f.ref;
      assert.deepEqual(configure(job, config), { config:standard, errors:{} });
      assert.ok(healthy(job.read(config)));
      return observed.ok;
    });
    assert.deepEqual(checks.sort(), [false, true]);
  }
});

test('Practice assignments, point-level references and all campaign handoffs match the shipped registries', () => {
  const read = name => readFileSync(new URL('../../docs/' + name, import.meta.url), 'utf8');
  const map = read('PRACTICE_MAP.md');
  assert.equal(campaignTable(map), map, 'Regenerate the follow-ups with node scripts/practice-map.mjs');
  for (const [name, data] of Object.entries(practiceTables())) {
    assert.equal(read(name), data, 'Regenerate ' + name + ' with node scripts/practice-map.mjs');
  }
  for (const t of TRAINING) assert.ok(map.includes('| ' + t.focus + ' → ' + t.solo + ' |'), t.id);
});
