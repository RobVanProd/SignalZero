// Regression tests for the findings of the December 2026 audit: what a player reads on a console, in a hint, in a
// ticket or from the coach has to be true in this simulator and on the equipment it stands for.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Engine } from '../../src/engine/engine.js';
import { buildDistrict, patchConnect, zoneFile, net } from '../../src/content/district.js';
import { MISSIONS, buildMissionStart } from '../../src/content/missions.js';
import { FAULTS, ChallengeRun, buildHealthy, generateChallenge, healthReport, randomParams, rngFrom } from '../../src/content/challenges.js';
import { Campaign } from '../../src/game/campaign.js';
import { Coach } from '../../src/game/coach.js';
import { createSession, execute, prompt, saveFile } from '../../src/cli/index.js';
import { NOT_SIMULATED } from '../../src/cli/ios.js';
import { hostAddr } from '../../src/engine/routing.js';
import { hostAddr6 } from '../../src/engine/net6.js';

const at = (n, solved = false) => {
  const eng = buildMissionStart(buildDistrict, Engine, n - 1);
  if (solved) { MISSIONS[n - 1].reference(eng); eng.advance(60); }
  return eng;
};
const textOf = r => (r.lines || []).map(l => (typeof l === 'string' ? l : l.text)).join('\n');
/** What the device itself printed, without the trainer's notes. */
const printed = r => (r.lines || []).filter(l => typeof l === 'string').join('\n');

/** The consoles of one network: `on(device, ...lines)` types the lines and gives what the last one printed. */
function consoles(eng) {
  const S = {};
  const on = (dev, ...lines) => {
    let r;
    for (const line of lines) { S[dev] ||= createSession(eng, dev); r = execute(eng, S[dev], line); }
    return textOf(r);
  };
  on.raw = (dev, line) => { S[dev] ||= createSession(eng, dev); return execute(eng, S[dev], line); };
  on.prompt = dev => prompt(eng, S[dev]);
  return on;
}

const campaignOf = (eng, n) => new Campaign(eng, { index: n - 1, phase: 'main', okSince: null, startT: eng.s.t, startChange: eng.s.changeSeq, startEvent: eng.s.eventSeq, hints: {}, results: [], done: false });

// ------------------------------------------------------------------ what the consoles say

test('a router without a route answers "host unreachable", and both Windows tools say who said so', () => {
  const on = consoles(at(4));
  assert.match(on('DISPATCH-01', 'ping -n 1 203.0.113.20'), /^Reply from 10\.42\.10\.1: Destination host unreachable\.$/m);
  const t = on('DISPATCH-01', 'tracert 203.0.113.20');
  assert.match(t, /^ {2}2 {2}10\.42\.10\.1 {2}reports: Destination host unreachable\.$/m);
  assert.doesNotMatch(t, /net unreachable/i);
});

test('a cord from console port to console port gives no link light, and neither does console to Ethernet', () => {
  for (const [a, b] of [['P03', 'P06'], ['P03', 'P04']]) {
    const eng = at(1);
    const r = patchConnect(eng, a, b);
    assert.equal(r.ok, true, 'it fits: the same connector');
    assert.equal(eng.linkStatus(r.id).up, false, `${a} to ${b}`);
    assert.equal(eng.linkStatus(r.id).fault, 'incompatible');
  }
});

test('IOS takes a global command inside a submode; what the submode owns stays there', () => {
  const on = consoles(at(4, true));
  on('EDGE-RTR', 'enable', 'configure terminal', 'interface g0/1.10', 'hostname LAB');
  assert.equal(on.prompt('EDGE-RTR'), 'LAB(config)#', 'a global command leaves the submode, as on IOS');
  on('EDGE-RTR', 'interface g0/1.10', 'ip route 192.0.2.0 255.255.255.0 198.51.100.1');
  on('EDGE-RTR', 'end');
  assert.match(on('EDGE-RTR', 'show ip route static'), /192\.0\.2\.0/);
});

test('incident 10: the last hint works when typed in its own order', () => {
  const eng = at(10);
  const on = consoles(eng);
  const quoted = [...MISSIONS[9].hints[2].matchAll(/"([^"]+)"/g)].map(m => m[1]);
  on('ACCESS-SW', 'enable', 'configure terminal', 'interface g0/9', 'shutdown');
  const cut = quoted.indexOf('ipconfig /release');
  for (const line of quoted.slice(0, cut)) assert.doesNotMatch(on('ACCESS-SW', line), /^%/m, line);
  eng.advance(5);
  for (const line of quoted.slice(cut)) on('GUEST-KIOSK', line);
  const got = on('GUEST-KIOSK', 'ipconfig /all');
  assert.match(got, /DHCP Server[ .]*: 10\.42\.10\.10/);
  assert.match(got, /Default Gateway[ .]*: 10\.42\.30\.1/);
});

test('every command that a hint quotes is accepted, and one that shows something shows it', () => {
  const words = new Set(['notconnect', 'Open', 'up', 'clinic', 'static', 'no free leases', 'wrong network', 'DHCP Server', 'Default Gateway', 'Autoconfiguration IPv4 Address', 'Timer intervals configured', 'Destination host unreachable', 'flapping between Gi0/23 and Gi0/24', ';', '}', 'g0/10', 'EDGE-RTR Gi0/1 · LAN', 'ACCESS-SW Gi0/1 · uplink']);
  const inFile = /^(subnet|range|option) /; // lines for dhcpd.conf
  const refused = /% (Invalid|Incomplete|Ambiguous|Unknown)|not recognized as an internal|command not found|is valid IOS but is not simulated|does not simulate/;
  let n = 0;
  MISSIONS.forEach((m, i) => {
    m.hints.forEach((hint, k) => {
      const eng = at(i + 1);
      const on = consoles(eng);
      const devices = Object.values(eng.s.devices).filter(d => ['ios', 'windows', 'linux'].includes(d.os) && d.powered !== false);
      for (const [, line] of hint.matchAll(/"([^"]+)"/g)) {
        if (words.has(line) || inFile.test(line)) continue;
        n++;
        const look = /^(show|journalctl|cat|ipconfig( \/all)?$|ip -6|dig|nslookup|tracert|systemctl status)/.test(line) && line !== 'ipconfig';
        const ok = devices.some(d => {
          // exec, then configuration, then an interface: wherever the hint means it
          for (const way of d.os === 'ios' ? [['end', 'enable'], ['end', 'enable', 'configure terminal'], ['end', 'enable', 'configure terminal', 'interface g0/1'], ['end', 'enable', 'configure terminal', 'ip access-list extended GUEST-IN'], ['end', 'enable', 'configure terminal', 'interface g0/0']] : [[]]) {
            for (const w of way) on.raw(d.id, w);
            const r = on.raw(d.id, line);
            if (refused.test(textOf(r))) continue;
            if (!look || printed(r).trim() || (line === 'show ip ospf neighbor' && i === 11)) return true;
          }
          return false;
        });
        assert.ok(ok, `${m.id} hint ${k + 1}: ${line}`);
      }
    });
  });
  assert.ok(n > 60, `${n} commands tried`);
});

test('incident 10: a new address clears the neighbour table, and the DHCP answer fills it', () => {
  const arp = consoles(at(10))('GUEST-KIOSK', 'arp -a');
  assert.match(arp, /192\.168\.8\.1\s+02-42-1a-00-5a-01\s+dynamic/, 'the unknown router has introduced itself');
  assert.doesNotMatch(arp, /10\.42\.30\.1\b/, 'the gateway of the old address is gone');
});

test('systemctl start says nothing about a service that dies a moment later, and the journal is whole', () => {
  const on = consoles(at(2));
  assert.equal(on('CORE-SRV', 'systemctl start isc-dhcp-server').trim(), '');
  assert.match(on('CORE-SRV', 'systemctl status isc-dhcp-server'), /Active: failed/);
  assert.ok(Number(on('CORE-SRV', 'journalctl -u isc-dhcp-server | grep -c dhcpd').trim()) > 30, 'grep sees more than one screenful');
  assert.match(on('CORE-SRV', 'journalctl -u isc-dhcp-server | grep semicolon'), /line 14: semicolon expected/);
});

test('a router lists the neighbours it has talked to, routers included, and a next hop that never answered', () => {
  const on = consoles(at(12));
  on('EDGE-RTR', 'enable', 'ping 172.16.42.2', 'ping 10.43.10.50');
  const arp = on('EDGE-RTR', 'show ip arp');
  assert.match(arp, /172\.16\.42\.2\s+0\s+0242\.1a00\.3d01\s+ARPA\s+GigabitEthernet0\/3/);
  assert.match(arp, /10\.42\.10\.254\s+0\s+Incomplete\s+ARPA/);
  assert.doesNotMatch(arp, /10\.42\.10\.99\b/, 'nobody has talked to CLINIC-OLD');
  assert.equal(on('EDGE-RTR', 'show arp 172.16.42.2').split('\n').length, 2, 'one address: the heading and its row');
});

test('incident 6: while a VLAN loops, the MAC table moves as the log says; it is a derived table and says so', () => {
  const eng = at(6);
  const on = consoles(eng);
  eng.advance(3);
  on('ACCESS-SW', 'enable');
  assert.match(on('ACCESS-SW', 'show logging'), /Host 0242\.1a00\.0901 in vlan 10 is flapping between port Gi0\/23 and port Gi0\/24/);
  const seen = new Set();
  for (let k = 0; k < 6; k++) { seen.add(/DYNAMIC\s+(\S+)/.exec(on('ACCESS-SW', 'show mac address-table address 0242.1a00.0901'))[1]); eng.advance(1); }
  assert.deepEqual([...seen].sort(), ['Gi0/23', 'Gi0/24']);
  on('DIST-SW-B', 'enable', 'configure terminal', 'interface g0/24', 'shutdown', 'end');
  eng.advance(2);
  assert.match(on('ACCESS-SW', 'show mac address-table address 0242.1a00.0901'), /DYNAMIC\s+Gi0\/2\n/, 'and stays where the PC is once the loop is cut');
});

test('PAT: the router lists the web connection, the PC only ever knew its own address', () => {
  const on = consoles(at(4, true));
  on('DISPATCH-01', 'curl https://backup.example.net/health');
  const nat = /^tcp 198\.51\.100\.2:(\d+)\s+10\.42\.10\.100:\1\s+203\.0\.113\.20:443\s+203\.0\.113\.20:443$/m.exec(on('EDGE-RTR', 'enable', 'show ip nat translations'));
  assert.ok(nat, 'inside global, inside local, outside');
  const own = on('DISPATCH-01', 'netstat -an');
  assert.match(own, new RegExp(`10\\.42\\.10\\.100:${nat[1]}\\s+203\\.0\\.113\\.20:443\\s+TIME_WAIT`));
  assert.doesNotMatch(own, /198\.51\.100\.2/);
  assert.match(on('CORE-SRV', 'curl -s https://backup.example.net/health', 'ss -tan'), /TIME-WAIT 0\s+0\s+10\.42\.10\.10:\d+\s+203\.0\.113\.20:443/);
});

test('DNS: a reverse lookup asks for a PTR record, and the record type is honoured', () => {
  const on = consoles(at(4, true));
  assert.match(on('DISPATCH-01', 'nslookup 10.42.10.20'), /can't find 10\.42\.10\.20: Non-existent domain/);
  const mx = on('DISPATCH-01', 'nslookup -type=MX ops.example');
  assert.match(mx, /primary name server = core-srv\.ops\.example/);
  assert.doesNotMatch(mx, /10\.42\.10\.20/);
  assert.match(on('DISPATCH-01', 'nslookup -type=AAAA backup6.example.net'), /^Address: {2}2001:db8:203::20$/m);
  assert.match(on('CORE-SRV', 'dig -x 10.42.10.20'), /status: NXDOMAIN/);
});

test('plain PortFast does nothing on a trunk; "portfast trunk" does, and the port view tells them apart', () => {
  const eng = at(6, true);
  const on = consoles(eng);
  const pf = p => on('ACCESS-SW', `do show spanning-tree interface ${p} portfast`);
  on('ACCESS-SW', 'enable', 'configure terminal', 'interface g0/1', 'no spanning-tree portfast', 'spanning-tree portfast');
  assert.match(pf('g0/1'), /^VLAN0010 +disabled$/m);
  on('ACCESS-SW', 'spanning-tree portfast trunk');
  assert.match(pf('g0/1'), /^VLAN0010 +enabled$/m);
  on('ACCESS-SW', 'interface g0/2', 'spanning-tree portfast');
  assert.equal(pf('g0/2'), 'VLAN0010            enabled', 'an access port is in one VLAN');
});

test('a real IOS command is never called a mistake: more than 400 of them get a labelled note, a made-up one does not', () => {
  const sample = t => t.replace(/<IF>/g, 'g0/2').replace(/<MASK>/g, '255.255.255.0').replace(/<NH>/g, '10.42.10.9').replace(/<AREA(:\w+)?>/g, '1').replace(/<IP(:\w+)?>/g, '10.0.0.1').replace(/<(NUM|VLAN|VLIST)(:\w+)?>/g, '10').replace(/<WORD(:\w+)?>/g, 'x1').replace(/<LINE(:\w+)?>/g, 'x y');
  const eng = at(12, true);
  let n = 0;
  for (const [kind, dev] of [['switch', 'ACCESS-SW'], ['router', 'EDGE-RTR']]) {
    const on = consoles(eng);
    const noted = line => { n++; assert.match(on(dev, line), /is valid IOS but is not simulated here/, `${dev}: ${line}`); };
    on(dev, 'enable');
    const own = kind === 'switch' ? ['aaa new-model', 'ip http server', 'ip http secure-server'] : []; // their "no" forms stand in the switch's own configuration: accepted without a word
    for (const set of [NOT_SIMULATED.both, NOT_SIMULATED[kind]]) {
      on(dev, 'end');
      for (const t of set.show) noted(`show ${sample(t)}`);
      for (const t of set.exec) noted(sample(t));
      for (const [mode, enter] of [['config', ['configure terminal']], ['if', ['interface g0/2']], ['line', ['line vty 0 4']], ['ospf', ['router ospf 1']]]) {
        if (!set[mode]) continue;
        on(dev, ...enter);
        for (const t of set[mode]) { noted(sample(t)); if (!t.startsWith('no ') && !own.includes(t)) noted(`no ${sample(t)}`); }
      }
    }
    on(dev, 'end');
    assert.match(on(dev, 'show frobnicate'), /% Invalid input detected at '\^' marker/);
  }
  assert.ok(n > 300, `${n} commands`);
});

test('an unknown option is called an unknown option, not a network fault; known ones are taken', () => {
  const on = consoles(at(4, true));
  assert.match(on('DISPATCH-01', 'ping -x host'), /^Bad option -x\.$/m);
  assert.match(on('DISPATCH-01', 'tracert -x 1.1.1.1'), /^-x is not a valid command option\.$/m);
  assert.match(on('DISPATCH-01', 'tracert -d 203.0.113.20'), /3 .*203\.0\.113\.20/);
  assert.match(on('DISPATCH-01', 'curl --max-time 5 https://clinic.ops.example/health'), /"healthy"/);
  assert.match(on('CORE-SRV', 'ping -Z x'), /^ping: invalid option -- 'Z'$/m);
  assert.match(on('CORE-SRV', 'ping -c 1 -W 1 10.42.10.20'), /1 received, 0% packet loss/);
  assert.match(on('CORE-SRV', 'curl --nonsense http://x'), /option --nonsense: is unknown/);
  assert.match(on('CORE-SRV', 'netstat -tulpn'), /apt install net-tools[\s\S]*ss -tulpn/);
});

test('startup-config is what was saved; a route lookup for one address never answers with the default route', () => {
  const on = consoles(at(4, true));
  on('EDGE-RTR', 'enable', 'configure terminal', 'hostname LAB', 'end');
  assert.match(on('EDGE-RTR', 'show startup-config | include hostname'), /^hostname EDGE-RTR$/m);
  on('EDGE-RTR', 'write memory');
  assert.match(on('EDGE-RTR', 'show startup-config | include hostname'), /^hostname LAB$/m);
  assert.match(on('EDGE-RTR', 'show ip route 10.42.10.20'), /Known via "connected"/);
  assert.equal(on('EDGE-RTR', 'show ip route 203.0.113.20'), '% Network not in table');
});

test('a PC and a server answer their own loopback address themselves', () => {
  const on = consoles(at(2)); // before it has a lease
  const pc = on('DISPATCH-01', 'ping 127.0.0.1');
  assert.match(pc, /Reply from 127\.0\.0\.1: bytes=32 time<1ms TTL=128/);
  assert.match(pc, /Lost = 0 \(0% loss\)/);
  assert.match(on('DISPATCH-01', 'ping -6 localhost'), /Reply from ::1: time<1ms/);
  assert.match(on('CORE-SRV', 'ping -c 1 localhost'), /64 bytes from localhost \(127\.0\.0\.1\): icmp_seq=1 ttl=64/);
  assert.match(on('CORE-SRV', 'dig @127.0.0.1 core-srv.ops.example +short'), /^10\.42\.10\.10$/m);
});

test('"show ip route ospf" keeps the true line about the gateway of last resort', () => {
  const r = consoles(at(12, true))('EDGE-RTR', 'enable', 'show ip route ospf');
  assert.match(r, /^Gateway of last resort is 198\.51\.100\.1 to network 0\.0\.0\.0$/m);
  assert.match(r, /^O IA\s+10\.43\.10\.0\/24 \[110\/2\] via 172\.16\.42\.2/m);
});

// ------------------------------------------------------------------ campaign and coach

/** The coach beside a real campaign, with a stand-in for the screen. */
function coached(n) {
  const eng = at(n);
  const camp = campaignOf(eng, n);
  const app = { eng, campaign: camp, mode: 'campaign', settings: { coach: true }, progress: { coachBasics: true }, touch: false, saveProgress() {}, telemetry: { log() {} }, sound: { ok() {} }, hud: { say() {}, coachPulse() {} } };
  const coach = new Coach(app);
  coach.reset(MISSIONS[n - 1]);
  const on = consoles(eng);
  const settle = () => { for (let i = 0; i < 4; i++) coach.update(); }; // one step per evaluation; the game evaluates all the time
  const type = (dev, ...lines) => { for (const line of lines) { const r = on.raw(dev, line); coach.onCommand(dev, line, r); settle(); } };
  return { eng, camp, coach, type, settle, at: () => coach.current()?.id };
}
const goodZone = eng => zoneFile(eng.s.params, net(eng.s.params, 'clinic', 20), 2026101402);

test('the coach never ticks a repair that was not made: flushing or checking first leaves it waiting', () => {
  const h = coached(3);
  h.type('DISPATCH-01', 'ipconfig /flushdns');
  h.type('CORE-SRV', 'named-checkzone ops.example /etc/bind/db.ops.example');
  assert.ok(!['reload', 'flush', 'verify'].includes(h.at()), `still before the repair, at "${h.at()}"`);
  h.type('DISPATCH-01', 'curl https://clinic.ops.example/health'); // remembers the old address again
  saveFile(h.eng, 'CORE-SRV', '/etc/bind/db.ops.example', goodZone(h.eng));
  h.type('CORE-SRV', 'rndc reload');
  assert.equal(h.at(), 'flush', 'the PC still has the old address');
  h.type('DISPATCH-01', 'ipconfig /flushdns');
  assert.equal(h.at(), 'verify');
});

test('the coach accepts other ways to load the zone, and a CNAME as the repair', () => {
  for (const load of ['systemctl restart named', 'systemctl reload named', 'rndc reload ops.example']) {
    const h = coached(3);
    saveFile(h.eng, 'CORE-SRV', '/etc/bind/db.ops.example', goodZone(h.eng));
    h.type('CORE-SRV', load);
    h.type('DISPATCH-01', 'ipconfig /flushdns');
    assert.equal(h.at(), 'verify', load);
  }
  const h = coached(3);
  const zone = goodZone(h.eng).split('\n').flatMap(l => (/^clinic\s/.test(l) ? ['clinic  IN CNAME app.ops.example.', `app     IN A     ${net(h.eng.s.params, 'clinic', 20)}`] : [l])).join('\n');
  assert.match(zone, /CNAME/);
  saveFile(h.eng, 'CORE-SRV', '/etc/bind/db.ops.example', zone);
  h.type('CORE-SRV', 'rndc reload');
  h.type('DISPATCH-01', 'ipconfig /flushdns');
  assert.equal(h.at(), 'verify');
});

test('incident 11: the default route before the LAN address does not skip the LAN address', () => {
  const h = coached(11);
  h.type('EDGE-RTR', 'enable', 'configure terminal', 'ipv6 unicast-routing', 'interface g0/0', 'ipv6 address 2001:db8:ffff:1::2/64', 'exit', 'ipv6 route ::/0 2001:db8:ffff:1::1');
  assert.equal(h.at(), 'lan');
  h.type('EDGE-RTR', 'interface g0/1.10', 'ipv6 address 2001:db8:42:10::1/64', 'end');
  assert.equal(h.at(), 'slaac', 'and the default route that was there already counts');
});

test('incident 3: the goal for the dispatch PC is met only when the PC itself gets through', () => {
  const eng = at(3);
  const on = consoles(eng);
  const goal = () => MISSIONS[2].goals.map(g => g.check(eng));
  on('DISPATCH-01', 'curl https://clinic.ops.example/health'); // the old answer is in the PC's cache now
  saveFile(eng, 'CORE-SRV', '/etc/bind/db.ops.example', goodZone(eng));
  on('CORE-SRV', 'rndc reload');
  assert.equal(goal()[0], true, 'the server is right');
  assert.equal(goal()[1], false, 'the PC still uses what it remembers');
  assert.doesNotMatch(on('DISPATCH-01', 'curl https://clinic.ops.example/health'), /"healthy"/);
  on('DISPATCH-01', 'ipconfig /flushdns');
  assert.equal(goal()[1], true);
});

test('incident 6: the report marks exactly the way the player took, whichever of seven it was', () => {
  const both = (...x) => ['ACCESS-SW', 'DIST-SW-B'].map(sw => [sw, ...x]);
  const ways = [
    ['Rapid PVST+ on both switches', both('spanning-tree mode rapid-pvst', 'spanning-tree vlan 1-4094')],
    ['PVST+ (802.1D timers)', both('spanning-tree vlan 1-4094')],
    ['Mixed modes (one switch still PVST+)', [['ACCESS-SW', 'spanning-tree mode rapid-pvst', 'spanning-tree vlan 1-4094'], ['DIST-SW-B', 'spanning-tree vlan 1-4094']]],
    ['PVST+ (802.1D timers)', [['DIST-SW-B', 'spanning-tree vlan 1-4094']]],
    ['PVST+ (802.1D timers)', [['DIST-SW-B', 'spanning-tree mode rapid-pvst', 'spanning-tree vlan 1-4094']]],
    ['PVST+ (802.1D timers)', [['ACCESS-SW', 'spanning-tree mode rapid-pvst', 'spanning-tree vlan 1-4094']]],
    ['Shut / unplug one riser', [['DIST-SW-B', 'interface g0/24', 'shutdown']]],
  ];
  for (const [option, typed] of ways) {
    const eng = at(6);
    const camp = campaignOf(eng, 6);
    const on = consoles(eng);
    camp.markBefore();
    for (const [sw, ...lines] of typed) on(sw, 'enable', 'configure terminal', ...lines, 'end');
    let ev = camp.evaluate('command');
    for (let i = 0; i < 60 && ev.status === 'open'; i++) { eng.advance(1); ev = camp.evaluate('tick'); }
    camp.markBefore();
    on('NURSE-STATION', 'curl https://clinic.ops.example/health');
    ev = camp.evaluate('command');
    for (let i = 0; i < 240 && ev?.status !== 'won'; i++) {
      eng.advance(1);
      ev = camp.tick() ?? ev;
      if (i === 80 && /unplug/.test(option)) on('DIST-SW-B', 'configure terminal', 'interface g0/24', 'no shutdown', 'end');
    }
    assert.equal(ev.status, 'won', option);
    assert.deepEqual(ev.result.outcome.compare.filter(c => c.you).map(c => c.option), [option], JSON.stringify(typed));
  }
});

test('incident 11: the report says that the clinic is now reachable from outside, and its advice works', () => {
  assert.ok(MISSIONS[10].debrief.pitfalls.some(p => /reached from the internet/.test(p) && /nd-na, nd-ns/.test(p)));
  assert.deepEqual(MISSIONS[10].objectives.filter(o => o === '1.7'), [], 'IPv6 work is not credited to IPv4 addressing');
  const eng = at(11, true);
  const on = consoles(eng);
  const outside = [['CORE-SRV', 22], ['CLINIC-APP', 443]];
  const v6 = id => hostAddr6(eng, eng.s.devices[id]).addrs[0].addr;
  const opens = dst => outside.map(([id, dport]) => eng.probe({ from: 'PORTAL', dst: dst(id), proto: 'tcp', dport }).kind === 'syn-ack');
  const goals = () => MISSIONS[10].goals.every(g => g.check(eng));
  assert.ok(goals());
  assert.deepEqual(opens(v6), [true, true], 'over IPv6 anyone can connect');
  assert.deepEqual(opens(id => hostAddr(eng, eng.s.devices[id]).addr), [false, false], 'over IPv4 nobody can');
  on('EDGE-RTR', 'enable', 'configure terminal', 'ipv6 access-list WAN6-IN', 'permit tcp any any established', 'permit icmp any any nd-na', 'permit icmp any any nd-ns', 'permit icmp any any unreachable', 'permit icmp any any time-exceeded', 'permit udp any eq domain any', 'interface g0/0', 'ipv6 traffic-filter WAN6-IN in', 'end');
  eng.advance(2);
  assert.deepEqual(opens(v6), [false, false], 'the filter of the report closes both');
  assert.ok(goals(), 'and the clinic still gets out');
});

test('a campaign finished before incidents 11 and 12 existed can win them', () => {
  const eng = at(11);
  const camp = new Campaign(eng, { index: 9, phase: 'done', okSince: null, startT: 0, startChange: 0, startEvent: 0, hints: {}, results: [], done: true });
  camp.begin(10);
  assert.equal(camp.st.done, false);
  camp.markBefore();
  MISSIONS[10].reference(camp.eng);
  camp.eng.advance(5);
  camp.evaluate('command');
  camp.markBefore();
  consoles(camp.eng)('CORE-SRV', 'curl -6 https://backup6.example.net/health');
  let ev = camp.evaluate('command');
  for (let i = 0; i < 60 && ev?.status !== 'won'; i++) { camp.eng.advance(1); ev = camp.tick() ?? ev; }
  assert.equal(ev.status, 'won');
});

test('the game checking a goal leaves no trace on any device', () => {
  for (const n of [3, 4, 5, 9]) {
    const eng = at(n, true);
    const state = () => JSON.stringify(Object.values(eng.s.devices).map(d => [d.id, d.neigh ?? null, d.dnsCache ?? null, d.acls ? Object.values(d.acls).map(a => (a.entries || []).map(e => e.hits)) : null])) + JSON.stringify(eng.s.natLog ?? null) + eng.traffic.length;
    const before = state();
    for (let k = 0; k < 3; k++) { for (const g of MISSIONS[n - 1].goals) g.check(eng); healthReport(eng); }
    assert.equal(state(), before, `incident ${n}`);
  }
});

// ------------------------------------------------------------------ Night Shift

/** One ticket per fault class, on its own addressing plan. */
const healthy = buildHealthy(randomParams(rngFrom(4242)));
const broken = f => {
  const eng = new Engine(healthy.snapshot());
  eng.ensure();
  const ctx = f.inject(eng, rngFrom(11));
  eng.advance(2);
  return { eng, ctx };
};

test('Night Shift: the hint of every fault points at the place that is broken', () => {
  const place = {
    'wifi-profile': /wireless profile/i, 'wifi-airtime': /channel overlap/i,
    'port-shut': /interface status/i, 'wrong-access-vlan': /VLAN membership/i, 'trunk-pruned': /trunks/i, 'helper-missing': /address the affected client actually has/i, 'dhcp-stopped': /service that should have given it/i, 'dhcp-bad-router': /address the affected client actually has/i,
    'dns-stale': /resolves to|name of the application/i, 'named-stopped': /resolves names/i, 'default-route': /routing table/i, 'nat-inside-missing': /NAT/, 'acl-dns': /ACL hit counters/i, 'stp-off': /spanning tree/i, duplex: /duplex/i, 'nginx-stopped': /curl -v/i,
    'server-gateway': /way back/i, 'ra-suppressed': /router advertise/i, 'ipv6-default-route': /IPv6 routes/i, 'ipv6-acl-nd': /IPv6 access lists/i, 'ospf-area-mismatch': /routing table/i, 'ospf-passive-wan': /routing table/i, 'ospf-stale-static': /routing table/i, 'ospf-network-gap': /routing table/i,
  };
  assert.deepEqual(Object.keys(place).sort(), FAULTS.map(f => f.id).sort(), 'every fault class is listed here');
  for (const f of FAULTS) {
    const run = new ChallengeRun({ eng: broken(f).eng, seed: 1, faults: [{ id: f.id, objectives: f.objectives }], failing: ['x'], objectives: f.objectives });
    assert.match(run.hint(), place[f.id], f.id);
  }
});

test('Night Shift: what a ticket complains about is what the network does', () => {
  const seen = new Map();
  const known = [22, 8, 2, 65, 36, 5, 25, 38, 30, 15, 11, 37, 61, 3, 62, 9, 4, 7, 21, 40, 13, 14, 10, 1]; // one for each class today; any seed will do
  for (const seed of new Set([...known, ...Array.from({ length: 120 }, (_, i) => i + 1)])) {
    if (seen.size === FAULTS.length) break;
    const ch = generateChallenge(seed, { faults: 1 });
    if (seen.has(ch.faults[0].id)) continue;
    seen.set(ch.faults[0].id, seed);
    ch.failing.forEach((id, i) => {
      const said = ch.ticket[i];
      const st = ch.eng.s.flowState[id];
      const works = id === 'voice' ? st.metric?.mos > 1 : st.ok;
      const slow = /slow|choppy|stutter|far behind/i.test(said);
      if (id !== 'isolation') assert.equal(slow, !!works, `${ch.faults[0].id}, ${id}: "${said}" while it ${works ? 'works badly' : 'does not work'}`);
      assert.doesNotMatch(said, /No Internet/, 'the staff laptops are watched for clinic records, not for the internet');
    });
    // and the configuration that was saved is the one that runs
    const on = consoles(ch.eng);
    for (const d of Object.values(ch.eng.s.devices).filter(x => x.os === 'ios')) {
      const body = c => on(d.id, 'enable', c).split('\n').filter(l => !/^(Building|Current|Using|!)/.test(l)).join('\n').trim();
      assert.equal(body('show startup-config'), body('show running-config'), `${ch.faults[0].id}: ${d.id}`);
    }
  }
  assert.equal(seen.size, FAULTS.length, `fault classes met: ${[...seen.keys()].join(' ')}`);
});

test('Night Shift: a ticket closes on a test where the service is used, not on a ping from the router or to oneself', () => {
  const f = FAULTS.find(x => x.id === 'named-stopped');
  const { eng } = broken(f);
  const run = new ChallengeRun({ eng, seed: 1, faults: [{ id: f.id, objectives: f.objectives }], failing: ['clinic'], objectives: f.objectives });
  const on = consoles(eng);
  const type = (dev, ...lines) => { run.markBefore(); on(dev, ...lines); return run.evaluate('command').status; };
  assert.equal(run.evaluate().status, 'open');
  assert.equal(type('CORE-SRV', 'systemctl start named'), 'verify');
  assert.equal(type('EDGE-RTR', 'ping 198.51.100.1'), 'verify', 'the router proves nothing about a user');
  assert.equal(type('DISPATCH-01', 'ping 127.0.0.1'), 'verify', 'nor does a PC talking to itself');
  assert.equal(type('DISPATCH-01', `ping ${net(eng.s.params, 'clinic', 100)}`), 'verify');
  assert.equal(type('DISPATCH-01', 'curl https://clinic.ops.example/health'), 'won');
});

// ------------------------------------------------------------------ Windows, curl and ssh against the real programs

const WEB = '10.42.10.20';
const unplug = (eng, dev) => {
  delete eng.s.links[Object.values(eng.s.links).find(l => l.a.dev === dev || l.b.dev === dev).id];
  eng.reindex();
  eng.changed();
};

test('ssh and curl say what the system says when nobody answers: Windows waits, Linux names the reason', () => {
  const eng = at(12, true), on = consoles(eng);
  const win = on('DISPATCH-01', 'ssh admin@10.42.10.77');
  assert.match(win, /^ssh: connect to host 10\.42\.10\.77 port 22: Connection timed out\ntrainer: nobody on the local network answered the ARP request for 10\.42\.10\.77\.$/);
  assert.match(on('CORE-SRV', 'ssh admin@10.42.10.77'), /^ssh: connect to host 10\.42\.10\.77 port 22: No route to host\ntrainer: nobody on the local network/);
  assert.match(on('DISPATCH-01', 'ssh admin@192.0.2.1'), /port 22: Connection timed out\ntrainer: 198\.51\.100\.1 reported "host unreachable"\.$/);
  assert.match(on('CORE-SRV', 'ssh admin@192.0.2.1'), /port 22: No route to host\n/);
  for (const to of ['10.42.10.77', '192.0.2.1']) {
    assert.match(on('DISPATCH-01', `curl http://${to}/`), /^curl: \(28\) Failed to connect to \S+ port 80 after 21\d{3} ms: Could not connect to server$/m, to);
    const ev = eng.s.events.filter(e => e.type === 'http').at(-1);
    assert.equal(ev.code, 28, 'the evidence carries the code that was shown');
    assert.match(on('CORE-SRV', `curl http://${to}/`), /^curl: \(7\) /, `Linux, ${to}`);
  }
  // a missing route is the one case that fails at once
  const none = consoles(at(1));
  assert.match(none('DISPATCH-01', 'ssh admin@10.42.10.10'), /^ssh: connect to host 10\.42\.10\.10 port 22: Unknown error\ntrainer: DISPATCH-01 has no route to 10\.42\.10\.10\.$/);
  assert.match(none('DISPATCH-01', 'curl http://10.42.10.10/'), /^curl: \(7\) Failed to connect to 10\.42\.10\.10 port 80 after 0 ms: Could not connect to server/);
});

test('ssh -p really tries that port, and a port with another service is not called a login', () => {
  const eng = at(12, true), on = consoles(eng);
  assert.match(on('DISPATCH-01', 'ssh -p 2222 admin@10.42.10.10'), /port 2222: Connection refused\ntrainer: .* no SSH server listens on port 2222\.$/);
  assert.match(on('DISPATCH-01', `ssh -p 443 admin@${WEB}`), /^simulator: TCP port 443 on 10\.42\.10\.20 is open, but what listens there is not an SSH server/);
  assert.match(on('CORE-SRV', `ssh -p 443 admin@${WEB}`), /^Connection closed by 10\.42\.10\.20 port 443\ntrainer: port 443 is open, but a web server/);
  assert.equal(on.raw('DISPATCH-01', `ssh -p 443 admin@${WEB}`).sshOpen, undefined);
  assert.match(on('DISPATCH-01', 'ssh -p 22 admin@10.42.10.10'), /password:|^$/);
  // an sshd on another port: login, and the session stays alive on the port it was opened on
  const other = at(12, true);
  Object.values(other.s.devices['CLINIC-APP'].services).find(x => x.kind === 'ssh').listen[0].port = 2222;
  const o = consoles(other);
  assert.match(o('DISPATCH-01', `ssh admin@${WEB}`), /port 22: Connection refused/);
  o('DISPATCH-01', `ssh -p 2222 admin@${WEB}`);
  assert.match(o('DISPATCH-01', 'nightshift', 'hostname'), /^clinic-app$/i);
});

test('ssh to an IPv6 address says that only IPv4 is simulated, and ssh -V gives the version', () => {
  const on = consoles(at(12, true));
  for (const line of ['ssh admin@2001:db8:42:10::20', 'ssh -6 admin@core-srv', 'ssh admin@fe80::1%7']) assert.match(on('DISPATCH-01', line), /^simulator: ssh works over IPv6 as well, but here only over IPv4/, line);
  assert.match(on('DISPATCH-01', 'ssh -V'), /^OpenSSH_for_Windows_8\.6p1, LibreSSL 3\.4\.3$/m);
  assert.equal(on('CORE-SRV', 'ssh -V'), 'OpenSSH_9.6p1 Ubuntu-3ubuntu13.5, OpenSSL 3.0.13 30 Jan 2024');
});

test('a Windows PC knows its own name without DNS', () => {
  const eng = at(12, true), on = consoles(eng);
  const me = /IPv4 Address[ .]*: (\S+)/.exec(on('DISPATCH-01', 'ipconfig'))[1].replace(/\./g, '\\.');
  assert.match(on('DISPATCH-01', 'ping dispatch-01'), /^Pinging DISPATCH-01 \[fe80::[\da-f:]+%7\] with 32 bytes of data:\nReply from fe80::/m);
  assert.match(on('DISPATCH-01', 'ping -4 Dispatch-01.ops.example'), new RegExp(`^Pinging DISPATCH-01 \\[${me}\\]`, 'm'));
  assert.match(on('DISPATCH-01', 'tracert -4 dispatch-01'), new RegExp(`^Tracing route to DISPATCH-01 \\[${me}\\]`, 'm'));
  assert.match(on('DISPATCH-01', 'ssh admin@dispatch-01'), /host dispatch-01 port 22: Connection refused/);
  assert.match(on('DISPATCH-01', 'curl http://dispatch-01/'), /^curl: \(7\) Failed to connect to dispatch-01 port 80/m);
  assert.match(on('DISPATCH-01', 'nslookup dispatch-01'), /can't find dispatch-01: Non-existent domain/, 'the DNS server still does not know it');
  assert.match(consoles(at(1))('DISPATCH-01', 'ping dispatch-01'), /Received = 4/, 'without a lease as well');
});

test('http and https to the wrong port: the real web server answers 400, and a plain port breaks TLS', () => {
  const on = consoles(at(12, true));
  for (const dev of ['DISPATCH-01', 'CORE-SRV']) {
    const page = on(dev, `curl -i http://${WEB}:443/`);
    assert.match(page, /^HTTP\/1\.1 400 Bad Request\nServer: nginx\/1\.24\.0 \(Ubuntu\)\n[\s\S]*^Content-Length: 264\nConnection: close\n\n<html>\n<head><title>400 The plain HTTP request was sent to HTTPS port<\/title>/m, dev);
    assert.match(on(dev, `curl -s -o /dev/null -w "%{http_code} %{size_download}" http://${WEB}:443/`), /^400 264$/m);
    assert.match(on(dev, `curl -s -w "%{http_code}" http://${WEB}:443/`), /<\/html>\n400/, 'the page ends its last line');
  }
  assert.match(on('DISPATCH-01', `curl https://${WEB}:80/`), /^curl: \(35\) schannel: next InitializeSecurityContext failed: SEC_E_INVALID_TOKEN .*\ntrainer: .*speaks plain HTTP, not TLS\. Use http:\/\/ for this port\.$/);
  assert.match(on('CORE-SRV', `curl https://${WEB}:80/`), /^curl: \(35\) OpenSSL\/3\.0\.13: error:0A00010B:SSL routines::wrong version number$/m);
});

test('curl -v on Windows: no resolver lines for an address, the reason of a failure, the name as it was typed', () => {
  const on = consoles(at(12, true));
  const v = on('DISPATCH-01', 'curl -v http://10.42.10.10/');
  assert.match(v, /^\* {3}Trying 10\.42\.10\.10:80\.\.\.\n\* connect to 10\.42\.10\.10 port 80 from 0\.0\.0\.0 port \d+ failed: Connection refused\n\* Failed to connect to 10\.42\.10\.10 port 80 after \d+ ms: Could not connect to server\n\* closing connection #0\ncurl: \(7\)/);
  assert.match(on('DISPATCH-01', 'curl -v http://10.42.10.77/'), /from 0\.0\.0\.0 port \d+ failed: Timed out\n/);
  const named = on('DISPATCH-01', 'curl -v http://Clinic.OPS.example/');
  assert.match(named, /^\* Host Clinic\.OPS\.example:80 was resolved\.$/m);
  assert.match(named, /^> Host: Clinic\.OPS\.example$/m);
  assert.match(named, /^>\n\* Request completely sent off\n< HTTP\/1\.1 200 OK$/m);
  for (const dev of ['DISPATCH-01', 'CORE-SRV']) {
    assert.match(on(dev, 'curl http://NoSuch.OPS.example/'), /^curl: \(6\) Could not resolve host: NoSuch\.OPS\.example$/m);
    assert.match(on(dev, 'curl http://[2001:db8:42:10::1]:81/'), /Failed to connect to 2001:db8:42:10::1 port 81 /, 'no brackets, as in curl');
  }
  assert.match(on('CORE-SRV', 'curl -v http://10.42.10.77/'), /^\* connect to 10\.42\.10\.77 port 80 from 10\.42\.10\.10 port \d+ failed: No route to host$/m);
});

test('curl --version and --help answer like the program', () => {
  const on = consoles(at(12, true));
  assert.match(on('DISPATCH-01', 'curl --version'), /^curl 8\.9\.1 \(Windows\) libcurl\/8\.9\.1 Schannel\nsimulator: /);
  assert.match(on('CORE-SRV', 'curl -V'), /^curl 8\.5\.0 \(x86_64-pc-linux-gnu\) libcurl\/8\.5\.0 OpenSSL\/3\.0\.13\nsimulator: /);
  assert.match(on('DISPATCH-01', 'curl -v http://clinic.ops.example/'), /^> User-Agent: curl\/8\.9\.1$/m, 'the same version');
  for (const dev of ['DISPATCH-01', 'CORE-SRV']) assert.match(on(dev, 'curl --help'), /^Usage: curl \[options\.\.\.\] <url>\n -d, --data <data> +HTTP POST data\n/, dev);
});

test('ping takes no port: a second word is a bad parameter and nothing is sent', () => {
  const eng = at(12, true), on = consoles(eng);
  const n = eng.s.events.filter(e => e.type === 'ping').length;
  const r = on.raw('DISPATCH-01', 'ping clinic.ops.example 443');
  assert.match(textOf(r), /^Bad parameter 443\.\ntrainer: nothing was sent\. /);
  assert.equal(r.code, 1);
  assert.equal(eng.s.events.filter(e => e.type === 'ping').length, n);
});

test('Windows nslookup: a server given by name, a record type, a missing record and a time-out', () => {
  const eng = at(12, true), on = consoles(eng);
  assert.match(on('DISPATCH-01', 'nslookup clinic.ops.example core-srv'), /^Server: {2}core-srv\.ops\.example\nAddress: {2}10\.42\.10\.10\n\nName: {4}clinic\.ops\.example\n/);
  assert.match(on('DISPATCH-01', 'nslookup nope.ops.example core-srv'), /^\*\*\* core-srv\.ops\.example can't find nope\.ops\.example: Non-existent domain$/m);
  const before = eng.s.events.length;
  assert.match(on('DISPATCH-01', 'nslookup clinic.ops.example nosuch'), /^simulator: the address of the DNS server "nosuch" could not be found/);
  assert.equal(eng.s.events.slice(before).filter(e => e.type === 'dns').length, 0, 'no question was asked');
  assert.match(on('DISPATCH-01', 'nslookup -type=A clinic.ops.example'), /^Name: {4}clinic\.ops\.example\nAddress: {2}10\.42\.10\.20$/m);
  assert.match(on('DISPATCH-01', 'nslookup -type=AAAA backup.example.net'), /^\*\*\* No IPv6 address \(AAAA\) records available for backup\.example\.net$/m);
  assert.match(on('DISPATCH-01', 'nslookup -type=A backup6.example.net'), /^simulator: backup6\.example\.net exists, but has no A record/m);
  assert.match(on('DISPATCH-01', 'nslookup -type=SRV clinic.ops.example'), /^simulator: nslookup knows the type SRV/);
  assert.match(on('DISPATCH-01', 'nslookup -type=NONSENSE clinic.ops.example'), /^unknown query type: NONSENSE$/m);
  assert.match(on('DISPATCH-01', 'nslookup -type=SOA ops.example'), /^\trefresh = 3600 \(1 hour\)$/m);
  // the PC has a DNS suffix, so Windows asks four times: with it and without it, for A and for AAAA
  const waits = on('DISPATCH-01', 'nslookup clinic.ops.example 10.42.10.77');
  assert.equal(waits.match(/DNS request timed out\./g).length, 5, 'one for the name of the server, four for the question');
  assert.match(waits, /\*\*\* Request to UnKnown timed-out$/m);
});

test('without a DNS server Windows shows three placeholders, and nslookup waits for the first', () => {
  const eng = at(1), on = consoles(eng);
  const all = on('DISPATCH-01', 'ipconfig /all');
  assert.match(all, /^ {3}DNS Servers[ .]*: fec0:0:0:ffff::1%1\n {39}fec0:0:0:ffff::2%1\n {39}fec0:0:0:ffff::3%1\n {3}NetBIOS/m);
  assert.match(all, /^trainer: the fec0 addresses are placeholders\. Windows shows them when it has no DNS server\.$/m);
  const ns = on('DISPATCH-01', 'nslookup clinic.ops.example');
  assert.match(ns, /^DNS request timed out\.\n {4}timeout was 2 seconds\.\nServer: {2}UnKnown\nAddress: {2}fec0:0:0:ffff::1\n/);
  assert.deepEqual(eng.s.events.filter(e => e.type === 'dns').map(e => [e.ok, e.error]).at(-1), [false, 'timeout']);
  assert.match(on('DISPATCH-01', 'nslookup'), /^Default Server: {2}UnKnown\nAddress: {2}fec0:0:0:ffff::1$/m);
  assert.doesNotMatch(consoles(at(12, true))('DISPATCH-01', 'ipconfig /all'), /fec0/);
  // without a link there is nothing to wait for
  const off = at(1), away = consoles(off);
  unplug(off, 'DISPATCH-01');
  assert.doesNotMatch(away('DISPATCH-01', 'ipconfig /all'), /fec0/);
  assert.match(away('DISPATCH-01', 'nslookup clinic.ops.example'), /^\*\*\* Default servers are not available$/m);
  assert.doesNotMatch(away('DISPATCH-01', 'nslookup'), /can't find/, 'no name, no failed search');
  assert.match(away('DISPATCH-01', 'getmac'), /^02-42-[\dA-F-]+ {3}Media disconnected$/m);
});

test('ipconfig /release and /renew take the name of an adapter, with wildcards', () => {
  const eng = at(12, true), on = consoles(eng);
  const lease = () => eng.s.devices['DISPATCH-01'].lease;
  assert.match(on('DISPATCH-01', 'ipconfig /release Wi*'), /^simulator: no adapter of this PC has the name "Wi\*", so nothing was changed\. Its adapter is called "Ethernet"\.$/m);
  assert.ok(lease());
  on('DISPATCH-01', 'ipconfig /release eth*');
  assert.equal(lease(), null);
  on('DISPATCH-01', 'ipconfig /renew "Ethernet"');
  assert.ok(lease());
  assert.match(on('DISPATCH-01', 'ipconfig /allcompartments /all'), /Host Name[\s\S]*\nsimulator: .*a heading for each network compartment/);
  assert.match(on('DISPATCH-01', 'ipconfig /showclassid *'), /^simulator: /);
  assert.match(on('DISPATCH-01', 'ipconfig /nonsense'), /^ {33}\/renew \[adapter\] \| \/release \[adapter\] \|$/m);
});

test('/? is help and no mistake, and hostname and getmac refuse what they do not know', () => {
  const on = consoles(at(12, true));
  for (const [cmd, first] of [['ping', 'Usage: ping'], ['tracert', 'Usage: tracert'], ['pathping', 'Usage: pathping'], ['getmac', 'GETMAC [/S'], ['hostname', 'Prints the name'], ['nslookup', '   nslookup [-opt ...]']]) {
    for (const ask of ['/?', '-?']) {
      const r = on.raw('DISPATCH-01', `${cmd} ${ask}`);
      assert.ok(printed(r).includes(first), `${cmd} ${ask}`);
      assert.doesNotMatch(printed(r), /Bad option|not a valid/);
      assert.equal(r.code ?? 0, 0);
    }
  }
  assert.match(on('DISPATCH-01', 'hostname x'), /^sethostname: Use the Network Control Panel Applet to set hostname\.\nhostname -s is not supported\.$/);
  assert.match(on('DISPATCH-01', 'getmac -help'), /^ERROR: Invalid argument\/option - '-help'\.$/m);
});

test('netsh: a real context is not called unknown', () => {
  const on = consoles(at(12, true));
  for (const line of ['netsh', 'netsh winsock reset', 'netsh advfirewall show allprofiles', 'netsh int ip show config', 'netsh interface ipv6 show interfaces']) {
    assert.match(on('DISPATCH-01', line), /^simulator: .*is real/, line);
    assert.doesNotMatch(on('DISPATCH-01', line), /not found/);
  }
  assert.match(on('DISPATCH-01', 'netsh frobnicate'), /^The following command was not found: frobnicate\.$/m);
});

test('route print lists what Windows lists, in order, and filters by destination', () => {
  const eng = at(12, true), on = consoles(eng);
  const active = t => t.split('Persistent Routes:')[0].split('\n').filter(l => /^ +\d+\.\d+\.\d+\.\d+ /.test(l));
  const rows = active(on('DISPATCH-01', 'route print -4'));
  const dst = rows.map(l => l.trim().split(/ +/)[0]);
  assert.deepEqual(dst.filter((x, i) => x !== dst[i - 1]).slice(-5), ['127.0.0.0', '127.0.0.1', '127.255.255.255', '224.0.0.0', '255.255.255.255']);
  assert.equal(dst.filter(x => x === '224.0.0.0').length, 2, 'loopback and adapter');
  assert.equal(dst[0], '0.0.0.0');
  assert.ok(rows.includes('        127.0.0.0        255.0.0.0         On-link         127.0.0.1    331'));
  const some = on('DISPATCH-01', 'route print 10.*');
  assert.ok(active(some).length && active(some).every(l => l.trim().startsWith('10.')));
  assert.match(on('DISPATCH-01', 'route print 99*'), /^simulator: no route matches "99\*"\.$/m);
  assert.match(on('DISPATCH-01', 'route print -6 fe80*'), /^ +7 +281 fe80::\/64/m);
  assert.match(on('DISPATCH-01', 'route print'), /^ {2}None$/m);
  // a gateway typed in by hand: metric 281, and stored as a persistent route
  const d = eng.s.devices['DISPATCH-01'], a = hostAddr(eng, d);
  d.ipcfg = { ...d.ipcfg, dhcp: false, static: { addr: a.addr, len: a.len, gw: a.gw, dns: a.dns } };
  const fixed = on('DISPATCH-01', 'route print -4');
  assert.match(fixed, /^ {10}0\.0\.0\.0 {10}0\.0\.0\.0 {7}10\.42\.10\.1 +\S+ +281$/m);
  assert.match(fixed, /^Persistent Routes:\n {2}Network Address {10}Netmask {2}Gateway Address {2}Metric\n {10}0\.0\.0\.0 {10}0\.0\.0\.0 {7}10\.42\.10\.1 {2}Default\n={75}$/m);
});

test('pathping: columns of the real table, -n without names, and IPv6', () => {
  const on = consoles(at(12, true));
  const p = on('DISPATCH-01', 'pathping -n clinic.ops.example');
  assert.match(p, /^ {2}0 {2}10\.42\.10\.\d+$/m, '-n: no host name');
  assert.match(p, /^ {30} +\d+\/ *100 = +\d+% {3}\|$/m);
  assert.match(p, /^ {2}1 +\d+ms +0\/ 100 = +0% +0\/ 100 = +0% {2}10\.42\.10\.20$/m);
  const six = on('DISPATCH-01', 'pathping -6 dispatch-01');
  assert.match(six, /^Tracing route to DISPATCH-01 \[fe80::/m);
  assert.match(on('DISPATCH-01', 'pathping 2001:db8:42:10::1'), /^ {2}1 {2}2001:db8:42:10::1$/m);
});

test('arp, getmac and netstat in the details', () => {
  const eng = at(12, true), on = consoles(eng);
  on('DISPATCH-01', 'ping 10.42.10.20', 'ping 10.42.10.10', 'curl http://clinic.ops.example/');
  const ips = [...on('DISPATCH-01', 'arp -a').matchAll(/^ {2}(\d+)\.(\d+)\.(\d+)\.(\d+) /gm)].map(m => m.slice(1).reduce((n, x) => n * 256 + Number(x), 0));
  assert.ok(ips.length > 4);
  assert.deepEqual(ips, [...ips].sort((x, y) => x - y));
  assert.match(on('DISPATCH-01', 'arp -s 10.42.10.9 00-00-00-00-00-01'), /^simulator: arp -s is real/);
  assert.match(on('DISPATCH-01', 'arp -d'), /^trainer: .*administrator\.$/);
  assert.match(on('DISPATCH-01', 'netstat'), /10\.42\.10\.20:http +TIME_WAIT/);
  assert.match(on('DISPATCH-01', 'netstat -n'), /10\.42\.10\.20:80 +TIME_WAIT/);
  assert.match(on('DISPATCH-01', 'getmac'), /\\Device\\Tcpip_/);
});

test('ssh reads its options as the real program does: values attached, no usage for a bad port', () => {
  const on = consoles(at(12, true));
  for (const dev of ['DISPATCH-01', 'CORE-SRV']) {
    assert.match(on(dev, 'ssh -p2222 admin@10.42.10.20'), /port 2222: Connection refused/, dev);
    assert.match(on(dev, 'ssh -oStrictHostKeyChecking=no -vp 2222 -ladmin 10.42.10.20'), /port 2222: Connection refused/, dev);
    assert.equal(on(dev, 'ssh -p 0 admin@10.42.10.20'), "Bad port '0'", dev);
    assert.match(on(dev, 'ssh -p'), /^option requires an argument -- p\nusage: ssh [\s\S]*\n {7}ssh \[-Q query_option\]$/, dev);
    assert.match(on(dev, 'ssh -Z a@b'), /^unknown option -- Z\nusage: ssh /, dev);
    assert.match(on(dev, 'ssh -L 8080:10.42.10.20:80 admin@10.42.10.10'), /^simulator: ssh -L is real/, dev);
    assert.match(on(dev, 'ssh -p 2222 admin@10.42.10.20 ls -Z'), /port 2222: Connection refused/, `${dev}: the words after the host are the command`);
  }
});

test('beyond the NAT router a tool still names the address of the PC itself', () => {
  const on = consoles(at(12, true));
  assert.match(on('DISPATCH-01', 'pathping backup.example.net'), /^ {2}0 {2}DISPATCH-01 \[10\.42\.10\.\d+\]$/m);
  assert.match(on('DISPATCH-01', 'pathping -n 192.0.2.1'), /^ {2}0 {2}10\.42\.10\.\d+$/m);
  assert.match(on('CORE-SRV', 'curl -v http://203.0.113.20:81/'), /^\* connect to 203\.0\.113\.20 port 81 from 10\.42\.10\.10 port \d+ failed: Connection refused$/m);
});

test('Windows curl names the router that reported a target unreachable, and arp -a is empty without a link', () => {
  const eng = at(12, true), on = consoles(eng);
  const t = on('DISPATCH-01', 'curl http://192.0.2.1/');
  assert.match(t, /^trainer: 198\.51\.100\.1 reported "host unreachable", but Windows keeps trying until its time is up\.$/m);
  assert.doesNotMatch(t, /no answer at all/);
  assert.match(on('DISPATCH-01', 'curl --manual'), /^simulator: curl --manual/);
  unplug(eng, 'DISPATCH-01');
  assert.equal(on('DISPATCH-01', 'arp -a'), 'No ARP Entries Found.');
});

test('Windows ping cuts the average down, and route print numbers a Wi-Fi adapter like arp -a', () => {
  const on = consoles(at(9)); // incident 9: the round trips vary
  let halves = 0;
  for (let i = 0; i < 12; i++) {
    const t = on('DISPATCH-01', 'ping backup.example.net');
    const ms = [...t.matchAll(/ time=(\d+)ms/g)].map(m => Number(m[1])), mean = ms.reduce((a, b) => a + b, 0) / ms.length;
    assert.equal(Number(/Average = (\d+)ms/.exec(t)[1]), Math.floor(mean));
    halves += mean % 1 >= 0.5;
  }
  assert.ok(halves, 'at least one mean that rounding would have raised');
  assert.match(on('GUEST-KIOSK', 'route print'), /^ {2}9\.\.\./m);
  assert.match(on('GUEST-KIOSK', 'arp -a'), /--- 0x9$/m);
});

test('nslookup writes a time in every unit that is not zero', () => {
  const eng = at(12, true), on = consoles(eng);
  eng.s.devices['CORE-SRV'].services.named.loaded['ops.example'].soa.refresh = 2466;
  assert.match(on('DISPATCH-01', 'nslookup -type=SOA ops.example'), /= 2466 \(41 mins 6 secs\)$/m);
});

test('tracert and pathping say that a port behind the target was not used, and an empty route table says None', () => {
  const on = consoles(at(12, true));
  for (const tool of ['tracert', 'pathping -q 4']) {
    assert.match(on('DISPATCH-01', `${tool} 10.42.10.20 443`), /Trace complete\.\ntrainer: only 10\.42\.10\.20 was traced, "443" was not used\./);
    assert.doesNotMatch(on('DISPATCH-01', `${tool} 10.42.10.20`), /was not used/);
  }
  const none = on('DISPATCH-01', 'route print 169*');
  assert.equal(none.match(/^Active Routes:\n {2}None$/gm).length, 2, 'both tables');
  assert.doesNotMatch(none, /Network Destination/);
  assert.match(on('DISPATCH-01', 'route print -4 10.42*'), /^Active Routes:\nNetwork Destination .*\n +10\.42\.10\.0 /m);
  for (const c of ['show helper', 'dump', '-c interface']) assert.match(on('DISPATCH-01', `netsh ${c}`), /^simulator: netsh is real/);
  assert.match(on('DISPATCH-01', 'netsh foo'), /The following command was not found: foo\./);
});
