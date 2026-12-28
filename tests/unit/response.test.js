// Follow a remote installation across power cycles, regressions and a second
// successful deployment. Neither the saved lights nor the reference plan is proof.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Engine } from '../../src/engine/engine.js';
import { buildDistrict } from '../../src/content/district.js';
import { MISSIONS, buildMissionStart, cli } from '../../src/content/missions.js';
import { Campaign, restoreShift } from '../../src/game/campaign.js';
import { commissionSite, deploySite, remoteRun, verifySite } from '../../src/field/remote.js';
import { primerFor } from '../../src/field/index.js';

function start(id) {
  const i = MISSIONS.findIndex(m => m.id === id);
  const eng = buildMissionStart(buildDistrict, Engine, i);
  const c = new Campaign(eng);
  c.st.index = i;
  assert.deepEqual(c.evaluate().goals.map(g => g.ok), [false, false]);
  return c;
}
function reload(c, change = () => {}) {
  const save = JSON.parse(JSON.stringify({ s: c.eng.s, camp: c.st }));
  change(save.s);
  const restored = restoreShift(save);
  return new Campaign(restored.eng, restored.camp);
}

test('a remote deployment cannot replace the district repair and user proof', () => {
  const c = start('M21'), eng = c.eng;
  commissionSite(eng);
  assert.deepEqual(c.evaluate().goals.map(g => g.ok), [false, true]);
  assert.equal(verifySite(eng), false);
  cli(eng)('EDGE-RTR', 'enable', 'configure terminal', 'ip access-list extended GATE-21',
    '20 permit udp 10.42.30.0 0.0.0.255 host 10.42.10.10 eq domain', 'end');
  assert.equal(c.evaluate().status, 'verify');
  cli(eng)('GUEST-KIOSK', 'curl https://portal.example.net/');
  assert.equal(c.evaluate('action').status, 'verify');
  assert.deepEqual(c.evidenceStatus().map(t => t.ok), [false, true]);
  assert.equal(verifySite(eng), true);
  assert.equal(c.evaluate().status, 'won');
  const old = remoteRun(eng);
  c.next();
  assert.equal(eng.s.remote.id, 'M22');
  assert.equal(eng.s.flows.filter(f => f.id === 'remote').length, 1);
  old.edit('lobby', 7);
  assert.equal(deploySite(eng, old).changed, false);
  assert.equal(eng.s.remote.active.changes, 0);
});

test('a different, fully working power budget requires fresh sign-off and survives a save', () => {
  let c = start('M23');
  c.mission.reference(c.eng);
  assert.equal(c.evaluate().status, 'verify');
  verifySite(c.eng);
  assert.deepEqual(c.evaluate().evidence.map(e => e.ok), [true, false]);
  let run = remoteRun(c.eng);
  run.edit('standard', 60);
  assert.equal(verifySite(c.eng), false, 'a draft has no evidence');
  c = reload(c);
  run = remoteRun(c.eng);
  assert.equal(run.dirty, true);
  assert.equal(run.state.config.standard, 30);
  assert.equal(run.state.draft.standard, 60);
  assert.equal(deploySite(c.eng, run).changed, true);
  assert.deepEqual(c.evaluate().evidence.map(e => e.ok), [false, false]);
  c.eng.event({ type: 'view', what: 'cctv', live: c.eng.s.flowState.cams.metric.reach });
  assert.equal(c.evaluate().status, 'verify');
  c = reload(c);
  assert.deepEqual(c.evaluate().evidence.map(e => e.ok), [false, true]);
  assert.equal(verifySite(c.eng), true);
  assert.equal(c.evaluate().status, 'won');
  assert.equal(c.st.results.length, 1);
});

test('rolling back breaks a live service and erases verification even on a second undo', () => {
  const c = start('M24');
  c.mission.reference(c.eng);
  c.evaluate();
  const run = remoteRun(c.eng);
  assert.equal(verifySite(c.eng), true);
  assert.equal(c.evaluate().evidence[0].ok, true);
  assert.equal(deploySite(c.eng, run, true).changed, true);
  assert.equal(c.eng.s.flowState.remote.ok, false);
  assert.equal(c.evaluate().status, 'open');
  assert.equal(deploySite(c.eng, run, true).changed, true);
  assert.equal(c.eng.s.flowState.remote.ok, true);
  assert.deepEqual(c.evaluate().evidence.map(t => t.ok), [false, false]);
  assert.equal(c.eng.s.remote.history, undefined);
});

test('damaged site data restores the same installation and cannot reuse earlier proof', () => {
  const c = start('M27');
  c.mission.reference(c.eng);
  c.evaluate();
  verifySite(c.eng);
  c.evaluate();
  for (const corrupt of [
    s => { delete s.remote; },
    s => { delete s.remote.active; },
    s => { s.remote.active.n = 2; },
    s => { s.remote.active.config = {}; },
    s => { s.remote.spec = 'F00'; },
  ]) {
    const saved = reload(c, corrupt);
    assert.deepEqual(saved.evaluate().goals.map(g => g.ok), [true, false]);
    assert.equal(saved.eng.s.remote.active.n, saved.mission.response.n);
    assert.equal(saved.eng.s.flowState.remote.ok, false);
    assert.equal(saved.evidenceStatus()[0].ok, false);
  }
});

test('the IPv6 incident needs both backup service and inbound protection', () => {
  const c = start('M28'), eng = c.eng;
  commissionSite(eng);
  cli(eng)('EDGE-RTR', 'enable', 'configure terminal', 'interface g0/0', 'no ipv6 traffic-filter WAN6-IN in', 'end');
  assert.equal(c.evaluate().status, 'open');
  assert.equal(eng.s.flowState.backup.ok, true);
  assert.equal(eng.s.flowState.inbound6.ok, false);
  assert.equal(c.evidenceStatus()[0].ok, false);
});

test('briefing examples use the same type of instrument as the remote job at a different site', () => {
  const used = new Set();
  for (const { id, response } of MISSIONS.filter(m => m.response)) {
    const primer = primerFor(id);
    assert.equal(primer.id, response.field);
    assert.notEqual(primer.make(0).facts.join(), primer.make(response.n).facts.join());
    assert.ok(!used.has(primer.id));
    used.add(primer.id);
  }
});

test('a finished shift report does not require reattaching a live site', () => {
  const s = buildMissionStart(buildDistrict, Engine, 0).s;
  const camp = { done: true, phase: 'complete', index: MISSIONS.length - 1, results: [{ id: 'M30' }] };
  const report = restoreShift({ s, camp });
  assert.deepEqual(report.camp.results, camp.results);
  assert.equal(report.eng.s.remote, undefined);
});

test('the M21 report teaches the channel rules of its own site', () => {
  const [text] = MISSIONS.find(m => m.id === 'M21').debrief.pitfalls;
  assert.match(text, /channel 13 is available/);
  assert.doesNotMatch(text, /1, 6 and 11 make/);
});

test('M15 opens with a DNS service that stopped just now, as its journal says', () => {
  const eng = buildMissionStart(buildDistrict, Engine, MISSIONS.findIndex(m => m.id === 'M15'));
  const out = cli(eng)('CORE-SRV', 'systemctl status named').lines.join('\n');
  const [, day] = /inactive \(dead\) since \w+ [\d-]+ (\d\d:\d\d:\d\d)/.exec(out);
  assert.match(out, new RegExp(day + ' core-srv systemd\\[1\\]: named.service: Deactivated successfully'));
});
