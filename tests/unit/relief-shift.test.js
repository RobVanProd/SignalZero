// Exercises the shipped work orders from the same ESM modules used by scripts/build.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { reliefExamples } from '../../src/relief/pocket.js';
import { reliefView } from '../../src/relief/views.js';
import { reliefMarkup, reliefSkyline } from '../../src/relief/drawings.js';
import { reliefEngine } from '../../src/relief/engine.js';
import { reliefDocument } from '../../src/relief/offline.js';
import { reliefHandsAudit, reliefTeachingAudit, reliefAudit, reliefSaveAudit, reliefFlowAudit, reliefMeterAudit, reliefDiversityAudit,
  reliefMountAudit, reliefInstallAudit, reliefTransferAudit } from '../support/relief.js';

test('Relief shift · all sites are repairable and reject shortcuts, stale readings and broken services', () => {
  const q = reliefAudit();
  assert.equal(q.orders, 120);
  assert.equal(q.focused, 96);
  assert.equal(q.mixed, 24);
  assert.equal(q.sites, 1440);
  assert.equal(q.workingRepairs, q.sites);
  assert.equal(q.latePasses, q.sites);
  assert.ok(q.validAlternatives > 0);
  assert.equal(Object.keys(q.headings).length, 25);
  assert.ok(Object.values(q.headings).every(ids => ids.length >= 2));
});

test('Relief shift · meters distinguish a pass from a fail across perturbed configurations', () => {
  const q = reliefMeterAudit();
  assert.ok(q.configurations > 50000 && q.captures > 480000);
});

test('Relief shift · changing unmeasured systems or making gratuitous edits cannot earn solo credit', () => {
  const q = reliefTransferAudit();
  assert.equal(q.old, 1440);
  assert.ok(q.blind > 0 && q.extra > 0);
  assert.equal(q.printer, 12);
});

test('Relief shift · alternate sites change which probes fail, including on mixed calls', () => {
  const q = reliefDiversityAudit();
  assert.equal(q.varied, 96);
  assert.ok(q.legacySize < 16384 && q.size < 100000);
  assert.equal(q.mixed, 24);
});

test('Relief shift · use only rendered actions, validate numeric edits and preserve unfinished attempts', () => {
  const q = reliefFlowAudit();
  assert.equal(q.solved, 1440);
  assert.equal(q.solo, 720);
  assert.equal(q.attempts, q.solved);
  assert.deepEqual(q.forecasts, ['00','01','10','11']);
});

test('Relief shift · restore all stages of an order and carry forward the evidence', () => {
  const q = reliefSaveAudit();
  assert.equal(q.resumed, 1800);
  assert.equal(q.completed, 120);
  assert.equal(q.csvRows, 240);
});

test('Relief shift · offline event handlers handle an interrupted handover and a stale tab', () => {
  const q = reliefMountAudit();
  assert.ok(q.conflictHandled && q.rehearsalRestore && q.noteEscaping);
});

test('Relief shift · integrate once, preserve both existing playtest routes and leave the room intact', () => {
  const text = readFileSync(new URL('../../src/index.html', import.meta.url), 'utf8');
  const q = reliefInstallAudit(text);
  assert.ok(q.originalPreserved);
  assert.equal(q.invalidRejected, 5);
  const doc = reliefDocument();
  assert.ok(doc.includes('data-relief-app="standalone"'));
  assert.equal((doc.match(/<\/script>/g) || []).length, 1);
  assert.ok(!/\b(?:fetch|WebSocket|XMLHttpRequest)\s*\(/.test(doc));
});

test('Relief shift · station opening needs four direct findings, a control and a viable commissioning plan', () => {
  const e = reliefEngine();
  for (let n = 0; n < e.variants; n++) {
    const m = e.prepare(119, n);
    assert.equal(m.faults.length, 4);
    const direct = m.tests.filter(t => !t.aggregate);
    const all = m.tests.find(t => t.aggregate);
    assert.ok(!m.read(m.start, all.k).ok && m.read(m.ref, all.k).ok);
    for (let group = 0; group < 4; group++) {
      const s = e.start(m, false, 50);
      const collect = t => e.pin(m, s, t.k, e.inspect(m, s, t.k).ok);
      // A downstream failure cannot stand in for checking the system that caused it.
      assert.ok(collect(all));
      for (const t of direct) if (t.g !== group || m.read(m.start, t.k).ok) assert.ok(collect(t));
      assert.equal(e.flagged(m, s), 3);
      assert.ok(!e.editPlan(m, s));
      assert.ok(collect(direct.find(t => t.g === group && !m.read(m.start, t.k).ok)));
      assert.ok(e.editPlan(m, s));
      const damaged = m.ref.map((v, j) => m.all[j].g === group ? m.start[j] : v);
      assert.ok(!m.read(damaged, all.k).ok);
    }
    const data = Object.fromEntries(m.all.map((f, j) => [f.id, m.ref[j]]));
    assert.equal((data.gw - 1) % (2 ** (32 - data.len)), 0);
    assert.ok(data.end + 2 <= 255);
    assert.equal(data.end + 2, data.gw - 1 + 2 ** (32 - data.len) - 1);
    // Include a different admissible power reserve and an extra allowed port.
    data.power += 4;
    data.ports++;
    const alternative = m.all.map(f => data[f.id]);
    assert.ok(m.check(alternative) && m.read(alternative, all.k).ok);
    data.clients = 'All clients';
    const permissive = m.all.map(f => data[f.id]);
    assert.ok(!m.check(permissive) && !m.read(permissive, all.k).ok);
    assert.ok(m.read(permissive, all.k).value.includes('Sale confirmed · guest admitted'));
    data.clients = 'Kiosk VLAN';
    data.power++;
    assert.ok(!m.check(m.all.map(f => data[f.id])));
  }
});

test('Relief shift · the original ten mixed calls keep their seven lamps when new sectors arrive', () => {
  const e = reliefEngine(), log = {};
  const view = i => reliefSkyline({m:e.prepare(i, 0), log});
  for (let i = 4; i < 50; i += 5) log[i] = {count:1};
  assert.ok(view(49).includes('7 of 7 districts lit') && view(49).includes('0 of 7 roof lights'));
  for (let i = 54; i < e.count; i += 5) {
    log[i] = {count:1};
    assert.ok(view(i).includes('7 of 7 districts lit'));
  }
  assert.ok(view(119).includes('7 of 7 roof lights'));
});

test('Relief shift · a guided experiment helps without editing, granting proof or answering in solo mode', () => {
  const q = reliefTeachingAudit();
  assert.equal(q.solved, 1440);
  assert.ok(q.experiments > q.solved && q.observations && q.paired && q.partial && q.protectedChecks);
});

test('Relief shift · teaching examples respect both sockets and the working printer', () => {
  const e = reliefEngine();
  for (let n = 0; n < e.variants; n++) {
    const m = e.prepare(0, n), s = e.start(m, true, 1);
    for (const t of m.tests) e.pin(m, s, t.k, e.inspect(m, s, t.k).ok);
    assert.ok(e.editPlan(m, s));
    for (const a of m.all[0].choices) for (const b of m.all[1].choices) {
      s.draft[0] = a;
      s.draft[1] = b;
      const tip = e.trace(m, s);
      if (tip.kind === 'clear') {
        assert.ok(m.check(s.draft));
        continue;
      }
      assert.ok(tip.sample[0] !== tip.sample[1]);
      assert.ok(m.read(tip.sample, 2).ok);
      if (!m.read(s.draft, 2).ok) assert.equal(tip.kind, 'regression');
      assert.equal(s.draft[0], a);
      assert.equal(s.draft[1], b);
    }
  }
});

test('Relief shift · a missed mixed prediction links to the focused instrument at the same site', () => {
  const e = reliefEngine();
  for (let i = 4; i < e.count; i += 5) for (let n = 0; n < e.variants; n++) {
    const m = e.prepare(i, n), s = e.start(m, false, 1);
    for (const t of m.tests) e.pin(m, s, t.k, e.inspect(m, s, t.k).ok);
    e.editPlan(m, s);
    s.draft = m.ref.slice();
    e.deploy(m, s);
    for (const k of e.need(m, s)) e.inspect(m, s, k);
    assert.ok(e.challenge(m, s));
    const q = s.question, wrong = q.answers.slice(), j = n % 2;
    wrong[j] = !wrong[j];
    e.submit(m, s, wrong);
    const tip = e.revisit(m, s);
    const goal = m.tests[q.keys[j]];
    const target = goal.aggregate ? m.all[q.edits[0]].g : goal.g;
    const drill = e.prepare(tip.order, n);
    assert.equal(drill.sector, m.sector);
    assert.equal(drill.group, target);
    assert.ok(!drill.mixed && tip.reason.includes(goal.title));
    assert.ok(!e.independent(s));
  }
});

test('Relief shift · physical controls edit only the draft and survive a reload in either mode', () => {
  const q = reliefHandsAudit();
  assert.equal(q.layoutChecks, 16 * 12 * 2);
  assert.equal(q.restored, q.layoutChecks);
  assert.equal(q.placements, 2 * 12 * 2 * 2 * 4);
  assert.ok(q.buttons > 1500 && q.blocks >= 800);
});

test('Relief shift · a worked example for every system, unavailable during a solo attempt or a prediction', () => {
  const e = reliefEngine(), seen = new Set(), terms = new Set();
  for (let i = 0; i < e.count; i++) {
    const m = e.prepare(i, 0), guide = reliefExamples(m.sector);
    assert.equal(guide.length, 4);
    const snapshot = s => ({ e, m, s, v: { pred:[null,null] }, log: {}, unfinished: {}, now:1000 });
    const guided = e.start(m, true, 5), state = snapshot(guided);
    const before = JSON.stringify(guided), html = reliefView(state);
    assert.equal(before, JSON.stringify(guided));
    const solo = e.start(m, false, 10);
    const soloHtml = reliefView(snapshot(solo));
    assert.ok(!soloHtml.includes('Pocket guide'));
    for (const g of m.mixed ? [0,1,2,3] : [m.group]) {
      const [term,concept,question,answer] = guide[g];
      const {esc} = reliefMarkup();
      assert.ok(term && concept && question.endsWith('?') && answer);
      assert.ok(html.includes(esc(term)) && html.includes(esc(question)) && html.includes(esc(answer)));
      assert.ok(!soloHtml.includes(esc(answer)));
      seen.add(question);
      terms.add(term);
    }
    for(const t of m.tests)e.pin(m,solo,t.k,e.inspect(m,solo,t.k).ok);
    assert.ok(e.editPlan(m,solo));
    assert.ok(!reliefView(snapshot(solo)).includes('Pocket guide'));
    solo.draft=m.ref.slice();
    e.deploy(m,solo);
    for(const k of e.need(m,solo))e.inspect(m,solo,k);
    assert.ok(e.challenge(m,solo));
    assert.ok(!reliefView(snapshot({...solo,coach:true})).includes('Pocket guide'));
    e.submit(m,solo,solo.question.answers);
    assert.ok(reliefView(snapshot(solo)).includes('Pocket guide'));
    assert.ok(e.independent(solo));
  }
  assert.equal(seen.size,96);
  assert.equal(terms.size,96);
});
