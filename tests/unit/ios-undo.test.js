// The Cisco shell where players undo, correct and tidy up. Every case here once failed: correct lines were refused, or the
// device showed something other than what it did (review of December 2026).
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDistrict } from '../../src/content/district.js';
import { Engine } from '../../src/engine/engine.js';
import { MISSIONS, buildMissionStart } from '../../src/content/missions.js';
import { createSession, execute, prompt } from '../../src/cli/index.js';

const start = code => buildMissionStart(buildDistrict, Engine, MISSIONS.findIndex(m => m.id === code));
const words = r => r.lines.map(l => l.text ?? l).join('\n');
/** A console on one device: say(...lines) returns what the last line printed; at() is its prompt. */
function console_(eng, dev) {
  const s = createSession(eng, dev);
  const say = (...lines) => { let r = { lines: [] }; for (const l of lines) r = execute(eng, s, l); return words(r); };
  say('enable', 'configure terminal');
  return { say, at: () => prompt(eng, s), run: () => say('do show running-config') };
}
const REFUSED = /% (Invalid input|Incomplete command|Ambiguous command|Unknown)|is valid IOS but is not simulated/;
const block = (text, head) => { const L = text.split('\n'), i = L.indexOf(head); return i < 0 ? null : L.slice(i + 1, L.findIndex((l, k) => k > i && !l.startsWith(' '))).join('\n'); };

test('switch: every configured line can be taken back, with or without its value', () => {
  const eng = start('M06'), sw = console_(eng, 'ACCESS-SW');
  const pairs = [
    ['description Lobby jack', 'no description Lobby jack', /description Lobby jack/], ['description Lobby jack', 'no description', /description Lobby jack/],
    ['speed 100', 'no speed 100', /speed 100/], ['speed 100', 'no speed', /speed 100/], ['duplex full', 'no duplex full', /duplex full/],
    ['switchport access vlan 20', 'no switchport access vlan 20', /switchport access vlan 20/], ['switchport access vlan 20', 'no switchport access vlan', /switchport access vlan 20/],
    ['spanning-tree portfast', 'no spanning-tree portfast', /portfast/], ['shutdown', 'no shutdown', /^ shutdown/m],
  ];
  for (const [on, off, seen] of pairs) {
    sw.say('interface g0/12');
    assert.doesNotMatch(sw.say(on), REFUSED, on);
    assert.match(block(sw.run(), 'interface GigabitEthernet0/12'), seen, on);
    sw.say('interface g0/12');
    assert.doesNotMatch(sw.say(off), REFUSED, off);
    assert.doesNotMatch(block(sw.run(), 'interface GigabitEthernet0/12'), seen, off);
  }
  sw.say('exit');
  for (const l of ['vlan 50,60', 'name SPARE', 'exit', 'no vlan 50,60', 'vlan 70-72', 'exit', 'no vlan 70-72', 'hostname LAB', 'no hostname LAB']) assert.doesNotMatch(sw.say(l), REFUSED, l);
  assert.doesNotMatch(sw.say('do show vlan brief'), /^(50|60|70|71|72) /m);
});

test('router: addresses, encapsulation, routes, lists and subinterfaces come off again', () => {
  const eng = start('M07'), r = console_(eng, 'EDGE-RTR');
  const own = '10.42.20.1 255.255.255.0';
  r.say('interface g0/1.20');
  assert.match(r.say('no ip address 10.9.9.9 255.255.255.0'), /10\.42\.20\.1|does not match|no such address/i); // another address stays where it is
  assert.match(block(r.run(), 'interface GigabitEthernet0/1.20'), new RegExp(` ip address ${own}`));
  r.say('interface g0/1.20', `no ip address ${own}`);
  assert.doesNotMatch(block(r.run(), 'interface GigabitEthernet0/1.20'), / ip address \d/);
  r.say('interface g0/1.20', `ip address ${own}`, 'exit');
  // a named, floating route: with its name and distance on both lines
  assert.doesNotMatch(r.say('ip route 10.99.0.0 255.255.0.0 10.42.10.20 200 name SPARE'), REFUSED);
  assert.match(r.run(), /^ip route 10\.99\.0\.0 255\.255\.0\.0 10\.42\.10\.20 200 name SPARE$/m);
  assert.doesNotMatch(r.say('no ip route 10.99.0.0 255.255.0.0 10.42.10.20 200 name SPARE'), REFUSED);
  assert.doesNotMatch(r.run(), /10\.99\.0\.0/);
  // a subinterface can be deleted, a port cannot
  r.say('interface g0/1.77', 'encapsulation dot1q 77', 'exit');
  assert.match(r.say('no interface g0/1.77'), /Not all config may be removed and may reappear after reactivating the logical-interface\/sub-interfaces/);
  assert.equal(block(r.run(), 'interface GigabitEthernet0/1.77'), null);
  assert.match(r.say('no interface g0/2'), /Removal of physical interfaces is not permitted/i);
  // a numbered list goes as a whole, and a note says so
  r.say('access-list 150 permit tcp any any eq www', 'access-list 150 permit tcp any any eq 443');
  assert.match(r.say('no access-list 150 permit tcp any any eq www'), /whole list/i);
  assert.doesNotMatch(r.run(), /access-list 150|extended 150/);
});

test('router: a console that stands inside something deleted goes on working', () => {
  const eng = start('M12'), r = console_(eng, 'EDGE-RTR'), other = console_(eng, 'EDGE-RTR');
  r.say('router ospf 1');
  assert.match(r.at(), /\(config-router\)#$/);
  r.say('no router ospf 1');
  assert.match(r.at(), /\(config\)#$/);
  r.say('ip access-list extended SPARE', 'permit ip any any');
  other.say('no ip access-list extended SPARE');
  assert.doesNotThrow(() => r.say('permit tcp any any eq 443'));
  assert.match(r.say('do show access-lists SPARE'), /permit tcp any any eq 443/);
  r.say('exit', 'interface g0/1.88', 'encapsulation dot1q 88');
  other.say('no interface g0/1.88');
  assert.doesNotThrow(() => r.say('description gone'));
  assert.match(r.at(), /\(config/);
});

test('access lists take the words IOS prints and say what "http" should have been', () => {
  const eng = start('M05'), r = console_(eng, 'EDGE-RTR');
  r.say('ip access-list extended SPARE');
  for (const l of ['permit tcp any any eq www', 'permit udp any any eq domain', 'permit udp any any eq bootps', 'permit tcp any any range 20 21', 'permit icmp any any 8', 'permit icmp any any echo-reply', 'permit gre any any', 'permit esp any any']) assert.doesNotMatch(r.say(l), REFUSED, l);
  const said = r.say('permit tcp any any eq http');
  assert.match(said, /% Invalid input/);
  assert.match(said, /www/);
  assert.match(r.say('do show access-lists SPARE'), /eq www/);
});

test('an IPv6 route whose distance is changed is judged anew at once, and two distances for one prefix never share traffic', () => {
  const eng = start('M12'), r = console_(eng, 'EDGE-RTR');
  const before = r.say('do show ipv6 route static');
  assert.match(before, /S\s+::\/0 \[1\/0\]/);
  const via = /via (\S+)/.exec(before)[1];
  r.say('ipv6 route ::/0 2001:db8:ffff:1::9 250');
  assert.doesNotMatch(r.say('do show ipv6 route static'), /::9/); // the backup waits outside the table
  r.say(`no ipv6 route ::/0 ${via}`);
  assert.match(r.say('do show ipv6 route static'), /\[250\/0\][\s\S]*::9/);
  r.say(`ipv6 route ::/0 ${via}`);
  assert.doesNotMatch(r.say('do show ipv6 route static'), /::9/);
});

test('show interfaces: the storm leaves the five-minute average within half an hour; bandwidth follows the speed', () => {
  const eng = start('M06'), a = console_(eng, 'ACCESS-SW'), b = console_(eng, 'DIST-SW-B');
  const rate = () => Number(/5 minute input rate (\d+) bits/.exec(a.say('do show interfaces g0/23'))[1]);
  eng.advance(240);
  const storm = rate();
  assert.ok(storm > 1e8, `${storm} bits/s in a storm`);
  a.say('spanning-tree vlan 1-4094'); b.say('spanning-tree vlan 1-4094');
  eng.advance(60);
  const soon = rate();
  assert.ok(soon < storm && soon > storm / 20, `one minute later still visible: ${soon}`);
  eng.advance(1800);
  assert.ok(rate() < storm / 100, `half an hour later: ${rate()}`);
  a.say('interface g0/2', 'speed 10');
  assert.match(a.say('do show interfaces g0/2'), /BW 10000 Kbit/);
});

test('a gigabit link never reports half duplex', () => {
  const eng = start('M06'), a = console_(eng, 'ACCESS-SW');
  a.say('interface g0/2', 'duplex half');
  const t = a.say('do show interfaces g0/2');
  assert.match(t, /Half-duplex, 100Mb\/s/i);
  assert.doesNotMatch(t, /Half-duplex, 1000Mb\/s/i);
});

test('CDP: one neighbour in detail, by port and by name', () => {
  const eng = start('M06'), a = console_(eng, 'ACCESS-SW');
  const one = a.say('do show cdp neighbors g0/1 detail');
  assert.match(one, /Device ID: EDGE-RTR/);
  assert.match(one, /Platform: .*3925/i);
  assert.match(one, /IP address: 10\.42\./);
  assert.doesNotMatch(one, /DIST-SW-B/);
  assert.match(a.say('do show cdp entry EDGE-RTR'), /Device ID: EDGE-RTR/);
});

test('equal routes stand under one another, and count as one subnet', () => {
  const eng = start('M07'), r = console_(eng, 'EDGE-RTR');
  const n = Number(/variably subnetted, (\d+) subnets/.exec(r.say('do show ip route'))[1]);
  r.say('ip route 0.0.0.0 0.0.0.0 10.42.10.99', 'ip route 10.99.0.0 255.255.0.0 10.42.10.20', 'ip route 10.99.0.0 255.255.0.0 10.42.10.30');
  const t = r.say('do show ip route');
  assert.match(t, /^S\* {4}0\.0\.0\.0\/0 \[1\/0\] via \S+\n {16}\[1\/0\] via \S+$/m);
  assert.match(t, /^S {8}10\.99\.0\.0\/16 \[1\/0\] via 10\.42\.10\.20\n {22}\[1\/0\] via 10\.42\.10\.30$/m);
  assert.equal(Number(/variably subnetted, (\d+) subnets/.exec(t)[1]), n + 1);
});
