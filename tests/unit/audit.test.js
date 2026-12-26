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
  assert.match(on('DISPATCH-01', 'nslookup -type=AAAA backup6.example.net'), /AAAA IPv6 address = 2001:db8:203::20/);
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
    for (const set of [NOT_SIMULATED.both, NOT_SIMULATED[kind]]) {
      on(dev, 'end');
      for (const t of set.show) noted(`show ${sample(t)}`);
      for (const t of set.exec) noted(sample(t));
      for (const [mode, enter] of [['config', ['configure terminal']], ['if', ['interface g0/2']], ['line', ['line vty 0 4']], ['ospf', ['router ospf 1']]]) {
        if (!set[mode]) continue;
        on(dev, ...enter);
        for (const t of set[mode]) { noted(sample(t)); if (!t.startsWith('no ')) noted(`no ${sample(t)}`); }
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
