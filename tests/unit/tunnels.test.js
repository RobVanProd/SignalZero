import assert from 'node:assert/strict';
import test from 'node:test';
import { VPN, adapter, clientReadings, branchReadings, payloadCheck } from '../../src/engine/vpn.js';
import { draftVpn, validVpn, pendingVpn, deployVpn, repairProfile, cutDrill, testVpn } from '../../src/game/tunnels.js';
import { TUNNEL_COMMANDS, DISTANCE, tunnelProof } from '../../src/content/long-distance.js';
import { buildMissionStart, MISSIONS, cli } from '../../src/content/missions.js';
import { buildDistrict } from '../../src/content/district.js';
import { Engine } from '../../src/engine/engine.js';
import { Campaign, restoreShift } from '../../src/game/campaign.js';
import { parseIp as ip } from '../../src/engine/ipv4.js';

const edge = 'EDGE-RTR', desk = 'DISPATCH-01';
const start = MISSIONS.findIndex(m => m.id === DISTANCE[0].id);
const states = [];
const seed = buildMissionStart(buildDistrict, Engine, start);
for (const t of DISTANCE) {
  const m = MISSIONS[start + t.phase];
  if (t.phase) m.setup(seed);
  seed.evaluateFlows();
  states.push(seed.snapshot());
  m.reference(seed);
  seed.advance(5);
}
function visit(phase) {
  const e = new Engine(structuredClone(states[phase]));
  e.ensure();
  const c = new Campaign(e);
  c.st.index = start + phase;
  c.st.startEvent = e.s.eventSeq;
  assert.equal(c.evaluate().status, 'open');
  const apply = data => {
    assert.equal(deployVpn(e, { ...e.s.vpn.config, ...data }), true);
    e.evaluateFlows({ record: false });
    return c.evaluate().status;
  };
  return { e, c, v: e.s.vpn, send: cli(e), apply };
}

test('the two laptop adapters select a resolver and public exit by destination', () => {
  const { e, c, apply, v } = visit(0);
  assert.equal(adapter(v.config, VPN.dns), VPN.home);
  assert.equal(testVpn(e, 'name').value, 'NXDOMAIN');
  assert.equal(testVpn(e, 'egress').ok, true);
  assert.equal(apply({ dns: VPN.dns }), 'open');
  assert.match(testVpn(e, 'name').value, /No reply|TIMEOUT/i);
  assert.equal(apply({ route: VPN.local }), 'verify');
  assert.equal(adapter(v.config, VPN.dns), VPN.tunnel);
  assert.equal(adapter(v.config, VPN.portal), VPN.home);
  assert.equal(testVpn(e, 'name').ok, true);
  assert.equal(testVpn(e, 'health').value, 'HTTP 200');
  assert.match(testVpn(e, 'egress').value, /203\.0\.113\.200/);
  assert.deepEqual(c.evidenceStatus().map(t => t.ok), [true,true,true,false]);
  assert.equal(apply({ route: VPN.full }), 'open', 'a working exit can still be the wrong one');
  assert.equal(clientReadings(e).egress.ok, false);
  assert.equal(deployVpn(e, v.previous), true);
  e.evaluateFlows();
  assert.equal(c.evaluate().status, 'verify');
  assert.ok(c.evidenceStatus().every(t => !t.ok));
  assert.ok(DISTANCE[0].tests.every(t => testVpn(e, t).ok));
  assert.equal(c.evaluate().status, 'won');
});

test('a severed public path cannot produce either a virtual connection or a management denial', () => {
  const { e, apply } = visit(0);
  apply({ route: VPN.local, dns: VPN.dns });
  const home = e.s.links['home-isp'];
  home.cut = true;
  e.mutated('Home ISP lost');
  e.evaluateFlows();
  assert.equal(e.s.vpn.pulse.home, false);
  assert.equal(e.linkStatus(VPN.client).up, false);
  const checks = clientReadings(e);
  assert.ok(Object.values(checks).every(t => !t.ok));
  assert.equal(checks.guard.value, 'No filter proof');
  home.cut = false;
  e.mutated('Home ISP restored');
  e.evaluateFlows();
  assert.equal(e.linkStatus(VPN.client).up, true);
  assert.equal(testVpn(e, 'guard').ok, true);
  e.s.devices[edge].ports['Gi0/5'].aclIn = null;
  e.mutated('Filter disconnected');
  e.evaluateFlows();
  assert.equal(testVpn(e, 'guard').ok, false);
  assert.equal(e.s.flowState.oncall.ok, false);
});

test('a full route needs the inside PAT role on the actual edge handoff', () => {
  const { e, c, apply, send } = visit(1);
  assert.equal(apply({ route: VPN.full }), 'open');
  const bad = clientReadings(e);
  assert.equal(bad.health.ok, true);
  assert.equal(bad.egress.ok, false);
  assert.match(bad.egress.value, /No TCP reply/);
  send(edge, 'enable', 'configure terminal', 'interface Gi0/5', 'ip nat inside', 'end');
  e.evaluateFlows();
  assert.equal(c.evaluate().status, 'verify');
  assert.match(testVpn(e, 'egress').value, /source 198\.51\.100\.2/);
  assert.equal(c.evidenceStatus()[1].ok, true);
  e.mutated('A later router change');
  assert.equal(c.evaluate().status, 'verify');
  assert.equal(c.evidenceStatus()[1].ok, false);
});

test('a healthy public path, the correct peer, and a narrowly scoped return route are distinct checks', () => {
  const { e, v, apply } = visit(2);
  assert.equal(v.pulse.office && v.pulse.annex, true);
  assert.equal(e.linkStatus(VPN.site).up, false);
  assert.equal(apply({ peer: VPN.annex }), 'open');
  assert.equal(e.linkStatus(VPN.site).up, true);
  assert.equal(branchReadings(e).service.ok, false);
  for (const returnNet of ['10.42.10.0/25', '10.42.0.0/16']) {
    assert.equal(apply({ returnNet }), 'open', 'first host reachable is weaker than exact coverage');
  }
  assert.equal(apply({ returnNet: VPN.local }), 'verify');
  assert.equal(branchReadings(e).site, true);
  e.s.links['branch-inet'].cut = true;
  e.mutated('Branch public line outage');
  e.evaluateFlows();
  assert.equal(e.linkStatus(VPN.site).up, false);
  assert.equal(testVpn(e, 'branch').ok, false);
  assert.equal(testVpn(e, 'cut'), undefined);
  assert.equal(testVpn(e, 'upload'), undefined);
});

test('DF echo sizes follow the actual routed path and distinguish unrelated failures', () => {
  const { e, c, send, apply } = visit(3);
  const ping = (command, id = desk) => {
    send(id, command);
    return e.s.events.filter(ev => ev.type === 'ping').at(-1);
  };
  assert.equal(ping(TUNNEL_COMMANDS.limit).ok, true);
  assert.equal(apply({ mss: 1380 }), 'verify');
  assert.equal(c.evidenceStatus()[0].ok, false, 'earlier echo does not count');
  const ordinary = ping('ping -f -l 1393 10.42.10.20');
  assert.equal(ordinary.limit, 1500);
  assert.equal(ordinary.ok, true);
  for (const ev of [ordinary, ping('ping -l 1393 10.43.10.50'), ping('ping -f -l 1400 10.43.10.50')]) {
    assert.equal(tunnelProof('over').match(ev), false);
  }
  const upper = ping(TUNNEL_COMMANDS.over);
  assert.equal(upper.tooBig, true);
  assert.equal(upper.ok, false);
  assert.equal(tunnelProof('over').match(upper), true);
  assert.equal(tunnelProof('over').match({ ...upper, tooBig: false }), false);
  assert.equal(tunnelProof('over').match({ ...upper, host: 'BRANCH-PC' }), false);
  const lower = ping(TUNNEL_COMMANDS.limit);
  assert.equal(lower.limit, 1420);
  assert.equal(lower.ok, true);
  assert.equal(testVpn(e, 'upload').ok, true);
  assert.equal(c.evaluate().status, 'won');
});

test('a valid MSS is a range bounded by two different constraints, with changes clearing old proof', () => {
  const { e, c, v, apply } = visit(3);
  for (const [mss, ok] of [[1381,false],[1363,false],[1364,true],[1380,true]]) {
    assert.equal(apply({ mss }), ok ? 'verify' : 'open');
    assert.equal(payloadCheck(v).ok, ok);
    assert.equal(c.evidenceStatus()[2].ok, false);
    assert.equal(testVpn(e, 'upload').ok, ok);
    assert.equal(c.evidenceStatus()[2].ok, ok);
  }
  const before = e.s.changeSeq;
  for (const value of ['123x', '1340.5', '1e3', '-1', '', '535', '1461']) {
    v.draft.mss = value;
    assert.equal(pendingVpn(v), true);
    assert.equal(validVpn(v, draftVpn(v)), false);
    assert.equal(deployVpn(e), false);
    assert.equal(testVpn(e, 'upload'), undefined);
    assert.equal(c.evaluate().status, 'open');
    assert.equal(e.s.changeSeq, before);
  }
  v.draft.mss = '1377';
  assert.equal(validVpn(v, draftVpn(v)), true);
  assert.equal(deployVpn(e), true);
  assert.deepEqual(v.readings, {});
  assert.equal(pendingVpn(v), false);
});

test('the rehearsal runs the exact network on a copy and exposes failures hidden by the primary', () => {
  const { e, apply, send } = visit(4);
  assert.equal(branchReadings(e).metro, false);
  assert.equal(cutDrill(e).ok, false);
  send(edge, 'enable', 'configure terminal', ...DISTANCE[4].lines);
  e.advance(5);
  apply({ route: VPN.full });
  assert.equal(branchReadings(e).metro, true);
  assert.equal(e.s.flowState['vpn-export'].ok, true);
  const before = e.snapshot();
  const reading = cutDrill(e);
  assert.deepEqual(e.snapshot(), before);
  assert.equal(reading.ok, false);
  assert.match(reading.value, /exceeds 1400 B/);
  assert.equal(apply({ mss: 1360 }), 'verify');
  assert.equal(testVpn(e, 'cut').ok, true);
  assert.equal(branchReadings(e).metro, true);
  assert.equal(e.s.links['carrier-b'].cut, false);
  assert.equal(e.s.links['carrier-a'].cut, false);
  // Losing just the standby must invalidate the cut test on the next run.
  const r = e.s.devices[edge];
  r.routes = r.routes.filter(t => t.nh !== ip(VPN.transitB));
  e.mutated('Removed backup');
  e.advance(5);
  assert.equal(branchReadings(e).metro, true);
  assert.equal(testVpn(e, 'cut').ok, false);
});

test('restoring a working profile retains only live tests, and resumes an unfinished draft independently', () => {
  const { e, c, v } = visit(3);
  repairProfile(e);
  e.evaluateFlows();
  assert.equal(c.evaluate().status, 'verify');
  testVpn(e, 'upload');
  const save = () => ({ s: e.snapshot(), camp: structuredClone(c.st) });
  let loaded = restoreShift(save());
  assert.equal(loaded.eng.s.vpn.readings.upload.ok, true);
  assert.equal(new Campaign(loaded.eng, loaded.camp).evidenceStatus()[2].ok, true);
  v.draft.mss = '';
  assert.equal(c.evaluate().status, 'open');
  loaded = restoreShift(save());
  assert.equal(loaded.eng.s.vpn.draft.mss, '');
  assert.equal(loaded.eng.s.vpn.config.mss, 1380);
  assert.equal(loaded.eng.s.vpn.previous.mss, 1460);
  assert.equal(new Campaign(loaded.eng, loaded.camp).evidenceStatus()[2].ok, false);
  e.mutated('Changed after test');
  const damaged = save();
  damaged.s.vpn.draft.peer = 'impossible';
  loaded = restoreShift(damaged);
  assert.equal(pendingVpn(loaded.eng.s.vpn), false);
  assert.deepEqual(loaded.eng.s.vpn.readings, {});
});

test('a saved district from before the provider handoffs can continue into the new act', () => {
  const old = buildMissionStart(buildDistrict, Engine, start - 1);
  MISSIONS[start - 1].reference(old);
  old.advance(5);
  const res = [{ id: 'M35' }];
  const { eng, camp } = restoreShift({ s: old.snapshot(), camp: { index: start - 1, phase: 'complete', done: true, results: res } });
  const c = new Campaign(eng, camp);
  c.next();
  assert.equal(c.mission.id, 'M36');
  assert.equal(c.done, false);
  assert.equal(c.st.results.length, 1);
  assert.equal(eng.s.vpn.phase, 0);
  assert.equal(eng.s.flows.filter(f => f.id === 'oncall').length, 1);
});
