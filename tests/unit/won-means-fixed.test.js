// A win has to mean that the fault is gone. Each case here is a half repair that once counted as a whole one.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Engine } from '../../src/engine/engine.js';
import { buildDistrict, zoneFile, net } from '../../src/content/district.js';
import { MISSIONS, cli, buildMissionStart, refreshFlows } from '../../src/content/missions.js';
import { generateChallenge, healthReport, buildHealthy, randomParams, rngFrom, ChallengeRun, FAULTS } from '../../src/content/challenges.js';
import { saveFile } from '../../src/cli/index.js';
import { bank } from '../../src/exam/index.js';
import { Attempt } from '../../src/exam/practical.js';

const text = r => (r.lines || []).map(l => (typeof l === 'string' ? l : l.text)).join('\n');
const goals = (m, eng) => m.goals.map(g => !!g.check(eng));

/** Mission 5 with the kiosk in the guest VLAN and one filter list on the guests' interface. */
function guests(list) {
  const eng = buildMissionStart(buildDistrict, Engine, 4), run = cli(eng);
  run('ACCESS-SW', 'enable', 'configure terminal', 'interface g0/6', 'switchport access vlan 30', 'end');
  run('GUEST-KIOSK', 'ipconfig /release', 'ipconfig /renew');
  run('EDGE-RTR', 'enable', 'configure terminal', 'ip access-list extended GUEST-IN', ...list, 'exit', 'interface g0/1.30', 'ip access-group GUEST-IN in', 'end');
  eng.evaluateFlows({ record: false });
  return { eng, goals: goals(MISSIONS[4], eng), detail: eng.s.flowState.isolation.detail };
}
const SERVICES = ['permit udp any any eq bootps', 'permit udp any host 10.42.10.10 eq domain'];

test('mission 5: a list that closes only the ports in the ticket leaves the records open over HTTP, and is no win', () => {
  const r = guests(['deny tcp any host 10.42.10.20 eq 443', 'deny tcp any host 10.42.10.10 eq 22', 'permit ip any any']);
  assert.deepEqual(r.goals, [true, false, false, true]);
  assert.match(r.detail, /^EXPOSED: clinic records, port 80$/);
});

test('mission 5: ping, the server\'s other ports and the other networks count as well', () => {
  for (const [list, door] of [
    [[...SERVICES, 'deny tcp any 10.42.0.0 0.0.255.255', 'permit ip any any'], /answers a ping/],
    [['permit ip any host 10.42.10.10', 'deny ip any 10.42.0.0 0.0.255.255', 'permit ip any any'], /SSH on CORE-SRV/],
    [[...SERVICES, 'deny ip any 10.42.10.0 0.0.0.255', 'permit ip any any'], /staff network/],
  ]) {
    const r = guests(list);
    assert.deepEqual(r.goals, [true, true, false, true], list.join(' / '));
    assert.match(r.detail, door);
  }
});

test('mission 5: every list that really shuts the house wins, whichever way it is written', () => {
  for (const list of [
    [...SERVICES, 'deny ip any 10.42.0.0 0.0.255.255', 'permit ip any any'],
    [...SERVICES, 'deny ip any 10.0.0.0 0.255.255.255', 'deny ip any 172.16.0.0 0.15.255.255', 'deny ip any 192.168.0.0 0.0.255.255', 'permit ip any any'],
    [...SERVICES, 'deny tcp any 10.42.0.0 0.0.255.255', 'deny udp any 10.42.0.0 0.0.255.255', 'deny icmp any 10.42.0.0 0.0.255.255', 'permit ip any any'],
  ]) {
    const r = guests(list);
    assert.deepEqual([...r.goals, r.detail], [true, true, true, true, 'blocked'], list.join(' / '));
  }
});

test('a shift saved with the old, narrow definition of guest isolation goes on with the new one', () => {
  const { eng } = guests(['deny tcp any host 10.42.10.20 eq 443', 'deny tcp any host 10.42.10.10 eq 22', 'permit ip any any']);
  const f = eng.s.flows.find(x => x.id === 'isolation');
  Object.assign(f, { dst: eng.s.devices['CLINIC-APP'].ipcfg?.addr ?? 170527252, proto: 'tcp', port: 443 });
  delete f.doors;
  const old = new Engine(JSON.parse(JSON.stringify(eng.s)));
  old.evaluateFlows({ record: false });
  assert.equal(old.s.flowState.isolation.ok, true, 'the old definition saw nothing');
  refreshFlows(old);
  old.evaluateFlows({ record: false });
  assert.equal(old.s.flowState.isolation.ok, false);
  assert.deepEqual(old.s.flows.map(x => x.id), eng.s.flows.map(x => x.id));
});

test('the ticket about guests and names is not closed by a list with gaps', () => {
  const ch = generateChallenge(11, { faults: 1 });
  assert.equal(ch.faults[0].id, 'acl-dns');
  const p = ch.eng.s.params, run = cli(ch.eng), at = (role, host) => net(p, role, host);
  run('EDGE-RTR', 'enable', 'configure terminal', 'no ip access-list extended GUEST-IN', 'ip access-list extended GUEST-IN', `deny tcp any host ${at('clinic', 20)} eq 443`, 'permit ip any any', 'end');
  const h = healthReport(ch.eng);
  assert.equal(h.ok, false);
  assert.match(h.flows.find(f => f.id === 'isolation').detail, /EXPOSED: clinic records, port 80/);
});

// ---- two addresses for one name
const both = (eng, first, second) => {
  const p = eng.s.params, z = zoneFile(p, net(p, 'clinic', first), 2026102001);
  const line = z.split('\n').find(l => /^clinic\s/.test(l));
  saveFile(eng, 'CORE-SRV', '/etc/bind/db.ops.example', z.replace(line, `${line}\n${line.replace(net(p, 'clinic', first), net(p, 'clinic', second))}`));
  cli(eng)('CORE-SRV', 'rndc reload');
};

test('mission 3: a second record beside the dead one is no repair, in either order, and every tool shows both', () => {
  for (const [first, second] of [[99, 20], [20, 99]]) {
    const eng = buildMissionStart(buildDistrict, Engine, 2), run = cli(eng);
    both(eng, first, second);
    run('DISPATCH-01', 'ipconfig /flushdns');
    assert.equal(goals(MISSIONS[2], eng)[0], false, `${first}, ${second}`);
    for (const cmd of ['nslookup clinic.ops.example', 'nslookup -type=A clinic.ops.example', 'curl -v http://clinic.ops.example/health', 'ipconfig /displaydns']) {
      const out = text(run('DISPATCH-01', cmd));
      for (const a of ['10.42.10.20', '10.42.10.99']) assert.ok(out.includes(a), `${cmd} shows ${a}:\n${out}`);
    }
    const lin = text(run('CORE-SRV', 'nslookup clinic.ops.example'));
    for (const a of ['10.42.10.20', '10.42.10.99']) assert.ok(lin.includes(a), lin);
  }
});

test('the ticket about the stale record stays open while one of the addresses is dead', () => {
  const ch = generateChallenge(25, { faults: 1 });
  assert.equal(ch.faults[0].id, 'dns-stale');
  both(ch.eng, 20, 99);
  for (const h of ['DISPATCH-01', 'NURSE-STATION', 'STAFF-LAPTOP']) cli(ch.eng)(h, 'ipconfig /flushdns');
  const h = healthReport(ch.eng);
  assert.equal(h.ok, false);
  assert.match(h.flows.find(f => !f.ok).detail, /^one of 2 addresses fails: .*HTTP 503$/);
});

test('a client whose first address is dead goes on to the next one', () => {
  const eng = buildMissionStart(buildDistrict, Engine, 2), run = cli(eng);
  both(eng, 77, 20); // nobody has .77
  run('DISPATCH-01', 'ipconfig /flushdns');
  const out = text(run('DISPATCH-01', 'curl -v https://clinic.ops.example/health'));
  assert.match(out, /Trying 10\.42\.10\.77:443[\s\S]*Trying 10\.42\.10\.20:443[\s\S]*Connected to clinic\.ops\.example \(10\.42\.10\.20\)/);
});

// ------------------------------------------------------------------ the rest of the same review

test('ipconfig /renew switches a released client back on, even when nobody answers', () => {
  const eng = buildHealthy(randomParams(rngFrom(6)));
  const run = cli(eng), pc = eng.s.devices['DISPATCH-01'];
  run('CORE-SRV', 'systemctl stop isc-dhcp-server');
  run('DISPATCH-01', 'ipconfig /release', 'ipconfig /renew');
  assert.equal(pc.lease, null);
  assert.ok(pc.apipa, 'an address of its own, as on Windows');
  run('CORE-SRV', 'systemctl start isc-dhcp-server');
  eng.advance(320);
  assert.ok(pc.lease, 'the next try, five minutes later, succeeds');
  // released and left alone, the client stays without an address
  run('DISPATCH-01', 'ipconfig /release');
  eng.advance(700);
  assert.equal(pc.lease, null);
});

test('IPv6 filter ticket: the filter has to stay; Neighbor Discovery has to get through it', () => {
  const ways = {
    'icmp allowed before the deny': [true, ['ipv6 access-list WAN6-IN', 'sequence 45 permit icmp any any']],
    'the deny left to the end of the list': [true, ['ipv6 access-list WAN6-IN', 'no deny ipv6 any any log']],
    'filter taken off the port': [false, ['interface g0/0', 'no ipv6 traffic-filter WAN6-IN in']],
    'list deleted': [false, ['no ipv6 access-list WAN6-IN']],
    'everything allowed': [false, ['ipv6 access-list WAN6-IN', 'sequence 45 permit ipv6 any any']],
  };
  for (const [name, [good, lines]] of Object.entries(ways)) {
    const ch = generateChallenge(7, { faults: 1 }), run = new ChallengeRun(ch);
    assert.equal(ch.faults[0].id, 'ipv6-acl-nd');
    run.evaluate(); run.markBefore();
    cli(ch.eng)('EDGE-RTR', 'enable', 'configure terminal', ...lines, 'end');
    ch.eng.advance(3);
    run.evaluate('command');
    cli(ch.eng)('CORE-SRV', 'curl -6 https://backup6.example.net/health');
    assert.equal(run.evaluate('command').status, good ? 'won' : 'open', name);
    if (!good) assert.match(healthReport(ch.eng).flows.find(f => !f.ok).detail, /EXPOSED: .* from the internet/, name);
  }
});

test('a ticket with two faults needs two repairs', () => {
  // in these two a duplex fault once sat on a riser that spanning tree had blocked: nobody could notice it
  for (const seed of [127, 3134, 871103, 879022]) {
    const ch = generateChallenge(seed, { faults: 2 });
    for (const only of [0, 1]) {
      const eng = new Engine(ch.eng.snapshot());
      eng.ensure();
      FAULTS.find(f => f.id === ch.faults[only].id).fix(eng, ch.faults[only].ctx);
      eng.advance(3);
      assert.equal(healthReport(eng).ok, false, `${seed}: ${ch.faults[only].id} alone`);
    }
  }
});

test('both faults named in a ticket are there when it is handed over', () => {
  // here the wrong gateway used to be written after the service had been stopped, which started the service again
  let seen = 0;
  for (const [seed,primary] of [[277],[299],[949],[858],[1344],[277,'dhcp-stopped'],[299,'named-stopped'],[949,'nginx-stopped']]) {
    const ch = generateChallenge(seed, { faults: 2, primary });
    const ids = ch.faults.map(f=>f.id);
    assert.equal(ids.length,2);
    if (primary) assert.ok(ids.includes(primary));
    // A scope reload starts the daemon. Pairing those together can
    // appear broken just because the next lease request has not run.
    assert.ok(!ids.includes('dhcp-stopped') || !ids.includes('dhcp-bad-router'));
    for (const [id, dev, unit] of [['dhcp-stopped', 'CORE-SRV', 'isc-dhcp-server'], ['named-stopped', 'CORE-SRV', 'named'], ['nginx-stopped', 'CLINIC-APP', 'nginx']]) {
      if (!ch.faults.some(f => f.id === id)) continue;
      seen++;
      assert.equal(ch.eng.s.devices[dev].services[unit].active, false, `${seed}: ${id}`);
    }
  }
  assert.ok(seen >= 5, String(seen));
});

test('show spanning-tree: each end names the link type by its own duplex', () => {
  const eng = buildHealthy(randomParams(rngFrom(3))), run = cli(eng);
  run('DIST-SW-B', 'enable', 'configure terminal', 'interface g0/24', 'speed 100', 'duplex full', 'end');
  eng.advance(60);
  const line = dev => text(run(dev, 'enable', 'show spanning-tree')).split('\n').find(l => l.startsWith('Gi0/24'));
  assert.match(line('DIST-SW-B'), /P2p/);
  assert.match(line('ACCESS-SW'), /Shr/);
});

test('"extra breakage" counts what the player broke, not what falls over while time passes', () => {
  const ch = generateChallenge(38, { faults: 1 }), run = new ChallengeRun(ch);
  assert.equal(ch.faults[0].id, 'named-stopped');
  run.evaluate();
  cli(ch.eng)('ACCESS-SW', 'enable', 'configure terminal', 'interface g0/3', 'description looked at', 'end'); // changes nothing for anybody
  ch.eng.advance(400);
  run.evaluate('tick');
  assert.ok(healthReport(ch.eng).flows.filter(f => !f.ok).length > ch.failing.length, 'the branch has lost its cached names too');
  assert.deepEqual([...run.hurt], []);
  cli(ch.eng)('DIST-SW-B', 'enable', 'configure terminal', 'interface g0/4', 'shutdown', 'end');
  ch.eng.advance(2);
  run.evaluate('command');
  assert.deepEqual([...run.hurt], ['cams']);
});

test('M02: a lease without the clinic gateway or our DNS server does not close the incident', () => {
  const M = MISSIONS[1], at = change => {
    const eng = buildMissionStart(buildDistrict, Engine, 1), run = cli(eng);
    M.reference(eng);
    if (change) { saveFile(eng, 'CORE-SRV', '/etc/dhcp/dhcpd.conf', change(eng.s.devices['CORE-SRV'].files['/etc/dhcp/dhcpd.conf'])); run('CORE-SRV', 'systemctl restart isc-dhcp-server'); run('DISPATCH-01', 'ipconfig /release', 'ipconfig /renew'); }
    return M.goals.map(g => g.check(eng));
  };
  assert.deepEqual(at(null), [true, true]);
  assert.deepEqual(at(t => t.replace(/option routers \S+;/, '')), [true, false]);
  assert.deepEqual(at(t => t.replace(/option routers 10\.42\.10\.1;/, 'option routers 10.42.10.254;')), [true, false]);
  assert.deepEqual(at(t => t.replace(/option domain-name-servers [^;]+;/, 'option domain-name-servers 10.42.10.99;')), [true, false]);
});

test('the debrief names what was done', () => {
  const m9 = lines => {
    const eng = buildMissionStart(buildDistrict, Engine, 8), run = cli(eng);
    for (const [dev, ...l] of lines) run(dev, 'enable', 'configure terminal', 'interface g0/1', ...l, 'end');
    eng.advance(5);
    return MISSIONS[8].outcome(eng, {}).method;
  };
  assert.match(m9([['EDGE-RTR', 'speed auto', 'duplex auto']]), /auto-negotiation/);
  assert.match(m9([['ACCESS-SW', 'speed 100', 'duplex full']]), /^Set both ends by hand \(100 Mb\/s, full duplex\)/);
  assert.match(m9([['EDGE-RTR', 'duplex half']]), /^Set one end by hand/);
  const m10 = act => { const eng = buildMissionStart(buildDistrict, Engine, 9); act(eng); return MISSIONS[9].outcome(eng, { outage: null }).method; };
  assert.match(m10(eng => cli(eng)('ACCESS-SW', 'enable', 'configure terminal', 'interface g0/9', 'shutdown', 'end')), /^Shut its port/);
  assert.match(m10(eng => { delete eng.s.links.rogue; eng.reindex(); }), /^Unplugged the travel router/);
  assert.match(m10(eng => MISSIONS[9].reference(eng)), /snooping/);
});

test('practicals: the devices have a saved configuration to compare with', () => {
  const consoles = bank.practicals().map(p => bank.practical(p.id ?? p)).filter(p => p.console);
  assert.ok(consoles.length >= 7, String(consoles.length));
  for (const def of consoles) {
    const at = new Attempt(def, 3);
    for (const d of Object.values(at.eng.s.devices).filter(x => x.os === 'ios' && x.managed !== false)) assert.ok(d.startup, `${def.id}: ${d.id}`);
  }
});

test('nothing in the district speaks of power over Ethernet that the switches do not give', () => {
  const eng = buildMissionStart(buildDistrict, Engine, 7);
  const said = [cli(eng)('DIST-SW-B', 'enable', 'show running-config'), cli(eng)('DIST-SW-B', 'show interfaces description')].flatMap(r => r.lines.map(l => l.text ?? l)).join('\n');
  // The new station bank in M23 does deliver PoE. The fifty original
  // cameras and the district switches still have separate power supplies.
  const local = m => m.hints.map(h => m.id === 'M23' ? h.split('Remote site · Central · powered sensor bank · ')[0] : h);
  assert.doesNotMatch(said + eng.s.devices.CAMERAS.role + JSON.stringify(MISSIONS.map(m => [local(m), m.brief, m.task])), /PoE/);
  const bank = MISSIONS.find(m => m.id === 'M23');
  assert.match(bank.brief, /different supplies/);
  assert.match(bank.hints.at(-1), /Remote site · Central · powered sensor bank · .*PoE/);
});
