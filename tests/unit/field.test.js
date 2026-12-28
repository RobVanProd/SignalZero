// Check the instruments against alternate repairs, changed targets, unreliable
// drafts and time. Browser tests additionally operate every job on the page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DISTRICTS } from '../../src/brand/halden.js';
import { POINTS, SYLLABUS } from '../../src/exam/syllabus.js';
import { bank } from '../../src/exam/index.js';
import { MISSIONS } from '../../src/content/missions.js';
import { FIELD_MISSIONS, CHAPTERS, fieldMission, fieldFor, primerFor } from '../../src/field/index.js';
import { configure, settings, healthy, validate, number, prefix, v6prefix } from '../../src/field/instruments.js';
import { DAY, FieldRun, newFile, openFile, nextSite, SITE_COUNT, statusOf, validPlan } from '../../src/field/run.js';
import { trialsFor, experiment } from '../../src/field/experiments.js';
import { notesFor } from '../../src/field/notes.js';

const load = file => openFile(JSON.parse(JSON.stringify(file)));
const ref = job => settings(job, 'ref');
const deploy = r => {
  for (const f of r.job.fields) r.edit(f.id, f.kind === 'number' ? String(f.ref) : f.ref);
  assert.ok(r.deploy().changed, r.spec.id);
};
const review = (id, patch, site = 0) => {
  const job = fieldMission(id).make(site);
  const c = { ...ref(job), ...patch };
  assert.deepEqual(configure(job, c).errors, {}, id);
  return job.read(c);
};
const fails = (id, patch, site) => review(id, patch, site).tests.filter(t => !t.ok).map(t => t.label);

test('field routes link to real course points and practicals without changing the course record', () => {
  assert.equal(new Set(FIELD_MISSIONS.map(j => j.id)).size, FIELD_MISSIONS.length);
  assert.equal(FIELD_MISSIONS.length, 105);
  assert.deepEqual(CHAPTERS.map(ch => ch.jobs.length), Array(21).fill(5));
  for (const o of SYLLABUS) assert.ok(fieldFor(o.id).length, 'No field order for ' + o.id);
  for (const mission of MISSIONS) assert.ok(primerFor(mission.id), 'Missing primer ' + mission.id);
  for (const [i, m] of FIELD_MISSIONS.entries()) {
    assert.equal(m.id, 'F' + String(i + 1).padStart(2, '0'));
    assert.ok(DISTRICTS[m.district] && bank.practical(m.practical), m.id);
    for (const key of m.on) assert.ok(POINTS.has(key), key);
    assert.ok(m.lesson.length && m.experiment.length && m.takeaway.length, m.id);
    const { text, terms } = notesFor(m.id);
    assert.ok(text && terms.length && terms.every(t => t?.a && t.m && t.t), m.id + ' incomplete notes');
  }
});

test('each worked example contrasts a failure with a surviving check, using valid inputs and live measurements', () => {
  for (const m of FIELD_MISSIONS) {
    const trials = trialsFor(m.id);
    const job = m.make(0), original = ref(job);
    assert.equal(trials.length, 2, m.id);
    const observations = trials.map(t => experiment(job, t));
    for (const { config, report, question, observed, why } of observations) {
      assert.match(question, /\?$/, m.id);
      assert.ok(why && observed.label && observed.reading, m.id);
      assert.deepEqual(configure(job, config), { config, errors: {} }, m.id);
      assert.deepEqual(report, job.read(config), m.id);
      assert.ok(!healthy(report), 'No fault introduced on ' + m.id);
      assert.deepEqual(ref(job), original, m.id);
    }
    assert.notEqual(observations[0].observed.ok, observations[1].observed.ok, m.id);
    assert.notDeepEqual(observations[0].config, observations[1].config, m.id);
  }
});

for (const m of FIELD_MISSIONS) test(m.id + ' · ' + m.title + ' · every site starts broken, can be repaired and has a changed successor', () => {
  const scenarios = new Set(), faults = new Set();
  for (let n = 0; n < SITE_COUNT; n++) {
    const job = m.make(n), tag = m.id + '/' + n;
    assert.equal(job.fields.length, new Set(job.fields.map(f => f.id)).size, tag);
    assert.ok(job.facts.length >= 2 && job.ticket && job.fields.length >= 2, tag);
    const start = settings(job), solved = ref(job);
    scenarios.add(JSON.stringify([job.ticket, job.facts, start]));
    faults.add(job.fields.filter(f => f.start !== f.ref).map(f => f.id).join(','));
    for (const c of [start, solved]) {
      assert.deepEqual(configure(job, c), { config: c, errors: {} }, tag);
      const r = job.read(c);
      assert.equal(healthy(r), c === solved, tag + JSON.stringify(r.tests));
      assert.ok(r.diagram.type && r.tests.length >= 2, tag);
      for (const t of r.tests) assert.ok(t.label && typeof t.ok === 'boolean' && t.reading && t.tip, tag);
      assert.doesNotMatch(JSON.stringify(r), /undefined|NaN|Infinity/);
      assert.deepEqual(job.read(c), r, 'nonrepeatable ' + tag);
    }
    // Exercise all switch positions and both ends of number controls, even
    // settings that are legal to deploy but make a measured result worse.
    for (const f of job.fields) {
      const options = f.options?.map(o => o[0]) || (f.kind === 'number' ? [f.min, f.max] : [f.start]);
      for (const v of options) {
        const c = { ...solved, [f.id]: v };
        const r = job.read(c);
        assert.doesNotMatch(JSON.stringify(r), /undefined|NaN|Infinity/, tag + f.id);
        if (healthy(r)) assert.ok(Array.from({ length: SITE_COUNT - 1 }, (_, i) => i + 1)
          .some(i => !validPlan(m.make(i), c)), tag + ' has a universal repair');
      }
    }
    const file = newFile();
    if (n) file.history.push({ n, config: solved });
    const next = nextSite(m, file, n);
    assert.ok(next && n !== next && !validPlan(m.make(next), solved), tag);
  }
  assert.equal(scenarios.size, SITE_COUNT);
  assert.ok(faults.size > 1, 'The same controls always need changes');
});

test('sites require actual deployment followed by a clean test, even across a reload', () => {
  const m = fieldMission('F03');
  let file = newFile();
  let r = new FieldRun(m, file, { solo: true });
  const start = { ...r.state.config }, report = r.live;
  assert.equal(healthy(r.test()), false);
  assert.equal(file.completed, 0);
  r.edit('first', '800');
  r.edit('relay', '10.9.');
  assert.equal(r.test(), null);
  assert.deepEqual(new Set(Object.keys(r.deploy().errors)), new Set(['first', 'relay']));
  assert.deepEqual(r.state.config, start);
  assert.deepEqual(r.live, report);
  r = new FieldRun(m, file = load(file));
  assert.equal(r.state.assisted, false);
  assert.equal(r.state.draft.relay, '10.9.');
  r.discard();
  assert.equal(r.dirty, false);
  deploy(r);
  assert.ok(healthy(r.live));
  assert.equal(file.completed, 0);
  r.undo();
  assert.deepEqual(r.live, report);
  assert.ok(!healthy(r.test()));
  r.undo();
  assert.ok(healthy(r.live));
  r.edit('relay', '10.30.1.1');
  assert.equal(r.test(), null);
  r.discard();
  assert.ok(healthy(r.test()));
  assert.equal(file.completed, 1);
  assert.equal(r.test(), null);
  assert.equal(file.active, null);
  assert.equal(file.history[0].solo, true);
  assert.equal(file.history[0].changes, 3);
});

test('asking for help sticks to that run, a solo recheck starts at least a day later and rejects the old plan', () => {
  for (const m of FIELD_MISSIONS) {
    let now = 12000000, file = newFile();
    const start = () => new FieldRun(m, file, { solo: true, clock: () => now });
    const close = r => { deploy(r); assert.ok(healthy(r.test())); assert.ok(r.closed); };
    let r = start();
    r.assist();
    file = load(file);
    r = start();
    assert.equal(r.state.assisted, true);
    close(r);
    assert.equal(statusOf(file).label, 'Guided');
    assert.equal(file.firstSolo, null);
    r = start();
    assert.ok(!validPlan(r.job, file.history[0].config));
    close(r);
    assert.equal(statusOf(file).label, 'Solo');
    now += DAY - 1;
    assert.equal(statusOf(file, now).due, false);
    r = start();
    now++;
    close(r); // a job opened yesterday is not delayed practice
    assert.equal(statusOf(file, now).due, true);
    file = load(file);
    r = start();
    assert.notEqual(r.state.n, file.firstSolo.n, m.id);
    assert.ok(!validPlan(r.job, file.firstSolo.config), m.id);
    close(r);
    assert.equal(statusOf(load(file), now).label, 'Rechecked', m.id);
  }
});

test('malformed local records cannot inject a bad value into a diagram or grant solo status on resume', () => {
  const m = fieldMission('F01');
  for (const saved of [null, { v: 9 }, { v: 1, history: [null, {}], active: { n: -1 } }]) {
    const f = openFile(saved);
    assert.equal(f.history.length, 0);
    const r = new FieldRun(m, f);
    assert.equal(r.state.assisted, true);
    assert.ok(!healthy(r.live));
  }
  const file = newFile(), run = new FieldRun(m, file, { solo: true });
  run.state.hint = 2;
  run.state.previous = { admin: 'yes' };
  const resumed = new FieldRun(m, load(file));
  assert.equal(resumed.state.assisted, true);
  assert.equal(resumed.state.previous, null);
  const v4 = prefix('p', 'p'), v6 = v6prefix('p', 'p');
  for (const bad of ['10.0.0.1/24', '10.0.0.0/33', '0.0.0.0/', '0.0.0.0/-0', '10.8.0.0/16.0', '10.8/8', null]) assert.ok(validate(v4, bad));
  assert.equal(validate(v4, '0.0.0.0/0'), null);
  assert.ok(validate(v6, '2001:db8::12/64'));
  assert.equal(validate(v6, '2001:db8::/64'), null);
  assert.ok(validate(number('n', 'n', 0, 100), '1e2'));
});

test('alternate configurations work, broad near-misses fail and a carrier alone is insufficient', () => {
  assert.ok(healthy(review('F03', { first: 20, last: 61 })));
  assert.ok(healthy(review('F04', { serial: 2026123000 })));
  assert.ok(healthy(review('F06', { net0: '10.140.50.64/26', net1: '10.140.50.0/27', net2: '10.140.50.32/29' })));
  assert.ok(healthy(review('F08', { distance: 111 })));
  assert.ok(healthy(review('F39', { subtract: 80 })));
  assert.deepEqual(fails('F01', { p0: 'Switch Gi2', p1: 'Switch Gi1' }), ['Records outlet', 'Paging outlet']);
  assert.deepEqual(fails('F03', { option: '10.30.20.62' }), ['Reach the records subnet']);
  assert.deepEqual(fails('F05', { dst: '10.61.5.0/24' }), ['Private addresses stay private']);
  assert.deepEqual(fails('F09', { east: 'PVST+', west: 'PVST+' }), ['Cut active riser']);
  assert.deepEqual(fails('F11', { port0: 'Auto' }), ['Encoder stream']);
  assert.deepEqual(fails('F13', { pad: 10 }), ['Receive margin', 'Image transfer']);
  assert.deepEqual(fails('F14', { displays: 'PoE' }), ['Cold start']);
  assert.ok(fails('F18', { mount: 5, power: 22 }).includes('Handover in B'));
  assert.deepEqual(fails('F19', { isolate: false }), ['Guest isolation']);
  assert.deepEqual(fails('F22', { b: 1 }), ['Zone A offline']);
  assert.deepEqual(fails('F24', { source: '0.0.0.0/0' }), ['Least privilege']);
  assert.deepEqual(fails('F29', { renew: false }), ['Affected desk']);
  assert.deepEqual(fails('F30', { path: 'Production' }), ['Production cut']);
  assert.deepEqual(fails('F31', { trap: 161 }), ['Unsolicited trap']);
  assert.deepEqual(fails('F34', { save: false }), ['Restore point']);
  assert.deepEqual(fails('F35', { record: 'Flow summary' }), ['Triage note']);
  assert.deepEqual(fails('F36', { exercise: 'Tabletop' }), ['Restore proof']);
  assert.ok(fails('F37', { type: 'Incremental chain', through: 3 }, 1).includes('Restore chain'));
  assert.deepEqual(fails('F38', { when: 'On failure' }), ['Worst client']);
  assert.deepEqual(fails('F39', { preempt: false }), ['Return to East']);
});

test('readings and sizes stay possible at every site', () => {
  for (let n = 0; n < 8; n++) {
    // RFC 4303 2.4: ESP pads to four bytes, so the whole outer IPv4 packet is a multiple of four.
    assert.equal(ref(fieldMission('F78').make(n)).mtu % 4, 0);
    // A differential holds no block that is missing from every incremental.
    const facts = Object.fromEntries(fieldMission('F37').make(n).facts);
    const [, count] = facts.Incrementals.match(/^(\d+) files/), [, each] = facts.Incrementals.match(/holds (\d+) GB/);
    assert.ok(+facts.Differential.match(/(\d+) GB/)[1] <= count * each);
    // An address from DHCPv6 works with a wrong on-link prefix (RFC 5942). One built from that prefix does not.
    assert.deepEqual(fails('F10', { subnet: '2001:db8:1:1::/64' }, n),
      n % 2 ? ['On-link network'] : ['On-link network', 'Retrieve records over IPv6']);
    // One MAC address in one VLAN sits on an edge port of one switch only.
    const views = review('F66', {}, n).diagram.pages.map(p => p[1]);
    assert.equal(views.filter(v => /9900  DYNAMIC  Gi0\/24/.test(v)).length, 1);
    // The connector advice names the optic of this site, not the one of its neighbor.
    assert.match(review('F50', { lead: 'SC duplex' }, n).tests.find(t => t.label === 'Patch interface').tip, n % 2 ? /LR optic.*duplex LC/ : /SR4 optic.*MPO/);
    // RFC 8446: a passive tap sees the TLS handshake and ciphertext, never the HTTP status.
    const capture = review('F68', {}, n).diagram.pages.find(p => p[0] === 'Capture')[1];
    assert.ok(/TLS handshake/.test(capture) && !/200/.test(capture));
  }
  assert.deepEqual(fails('F37', { type: 'Differential' }), ['Restore chain', 'Last valid record', 'Validated service']);
  assert.deepEqual(fails('F69', { speed: 'Force one end' }), ['Damaged frames', 'Short frames']);
});
