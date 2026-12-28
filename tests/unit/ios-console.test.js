// IOS console behaviour a technician would notice: output filters, prompts, ranges, lines, version, and a device's
// own configuration being accepted when it is pasted back.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Engine } from '../../src/engine/engine.js';
import { buildDistrict } from '../../src/content/district.js';
import { createSession, execute } from '../../src/cli/index.js';
import { buildMissionStart, MISSIONS } from '../../src/content/missions.js';

const text = r => r.lines.filter(l => typeof l === 'string').join('\n');
const notes = r => r.lines.filter(l => typeof l !== 'string').map(l => l.text).join('\n');

function consoleOn(dev, mission = 0, solved = true) {
  const eng = buildMissionStart(buildDistrict, Engine, mission);
  if (solved) { MISSIONS[mission].reference(eng); eng.advance(60); }
  const sess = createSession(eng, dev);
  const run = (...cmds) => { let r; for (const c of cmds) r = execute(eng, sess, c); return r; };
  return { eng, sess, run };
}

test('a device accepts every line of its own running-config when it is pasted back', () => {
  for (const [dev, mission] of [['EDGE-RTR', 11], ['ACCESS-SW', 11], ['DIST-SW-B', 11], ['BRANCH-RTR', 11]]) {
    const { eng, sess, run } = consoleOn(dev, mission);
    const config = text(run('enable', 'show running-config')).split('\n').slice(4);
    const before = text(run('show running-config')).split('\n').slice(6).join('\n');
    run('configure terminal');
    const refused = [];
    for (const line of config) {
      if (line === 'end') break;
      const r = execute(eng, sess, line);
      if (/%|\^/.test(text(r).replace(/%Warning: portfast[\s\S]*/, ''))) refused.push(`${line} -> ${text(r)}`);
    }
    run('end');
    assert.deepEqual(refused, [], `${dev} refuses lines it printed itself`);
    assert.equal(text(run('show running-config')).split('\n').slice(6).join('\n'), before, `${dev}: pasting the configuration changes nothing`);
  }
});

test('a switch port keeps the lines of its other mode in the configuration', () => {
  const { run } = consoleOn('ACCESS-SW');
  run('enable', 'configure terminal', 'interface gi0/9', 'switchport trunk allowed vlan 10,20', 'switchport trunk native vlan 99', 'switchport access vlan 20', 'switchport mode access', 'end');
  const said = () => text(run('show running-config interface gi0/9')).split('\n').filter(l => /switchport/.test(l)).map(l => l.trim());
  assert.deepEqual(said(), ['switchport access vlan 20', 'switchport trunk native vlan 99', 'switchport trunk allowed vlan 10,20', 'switchport mode access']);
  run('configure terminal', 'interface gi0/9', 'switchport trunk encapsulation dot1q', 'switchport mode trunk', 'no switchport trunk native vlan', 'end');
  assert.deepEqual(said(), ['switchport access vlan 20', 'switchport trunk encapsulation dot1q', 'switchport trunk allowed vlan 10,20', 'switchport mode trunk']);
});

test('output filters are case-sensitive, abbreviate, count, and say so when only the case differs', () => {
  const { run } = consoleOn('ACCESS-SW');
  run('enable');
  assert.equal(text(run('show running-config | include hostname')), 'hostname ACCESS-SW');
  assert.equal(text(run('sh run | i ^hostname')), 'hostname ACCESS-SW');
  const miss = run('show running-config | include HOSTNAME');
  assert.equal(text(miss), '');
  assert.match(notes(miss), /case-sensitive/);
  assert.equal(notes(run('show running-config | include nothing-like-this')), '');
  assert.match(text(run('show running-config | count ^interface')), /^Number of lines which match regexp = 25$/);
  assert.match(text(run('show running-config | section interface GigabitEthernet0\\/9$')), /^interface GigabitEthernet0\/9\n [\s\S]*switchport access vlan/);
  assert.match(text(run('show running-config | begin line con')), /^line con 0\n[\s\S]*end$/);
  assert.match(text(run('show running-config | incl')), /% Incomplete command/);
  const bad = run('show vlan brief | foo x').lines;
  assert.equal(bad[0].indexOf('^'), 'ACCESS-SW#show vlan brief | foo'.indexOf('foo'), 'the caret stands under the unknown word');
  assert.match(text(run('show vlan brief | ?')), /include {3}Include lines that match/);
});

test('configure without a word asks where from; Enter means terminal', () => {
  const { sess, run } = consoleOn('ACCESS-SW');
  run('enable');
  assert.equal(run('configure').prompt, 'Configuring from terminal, memory, or network [terminal]? ');
  assert.match(text(run('')), /one per line/);
  assert.equal(sess.mode, 'config');
  run('end', 'configure');
  assert.match(notes(run('network')), /only "configure terminal"/);
  assert.equal(sess.mode, 'exec');
});

test('interface range takes commas and single ports, and refuses ports that do not exist', () => {
  const { eng, sess, run } = consoleOn('ACCESS-SW');
  run('enable', 'configure terminal', 'interface range g0/9 , g0/11 - 12,g0/14', 'description SPARE');
  const named = Object.values(eng.s.devices['ACCESS-SW'].ports).filter(p => p.description === 'SPARE').map(p => p.name);
  assert.deepEqual(named, ['Gi0/9', 'Gi0/11', 'Gi0/12', 'Gi0/14']);
  run('exit');
  for (const bad of ['interface range g0/22 - 30', 'interface range g0/9 - ', 'interface range g0/12 - 9', 'interface range g0/9 ,, g0/10']) {
    assert.match(text(run(bad)), /% Invalid input detected/, bad);
    assert.equal(sess.mode, 'config', `${bad}: the mode does not change`);
  }
});

test('switches have line con 0 and line vty too', () => {
  const { sess, run } = consoleOn('ACCESS-SW');
  run('enable', 'configure terminal');
  assert.equal(text(run('line vty 0 4')), '');
  assert.equal(sess.mode, 'line');
  assert.equal(text(run('transport input ssh')), '');
  assert.equal(text(run('interface g0/9')), '', 'an interface line leaves line mode');
  assert.equal(sess.mode, 'if');
});

test('interface Vlan1 is not modelled: its lines are accepted, and never reach the port configured before it', () => {
  const { eng, sess, run } = consoleOn('ACCESS-SW');
  run('enable', 'configure terminal', 'interface g0/24');
  const r = run('interface Vlan1');
  assert.match(notes(r), /not simulated here/);
  assert.equal(r.prompt, 'ACCESS-SW(config-if)#');
  assert.equal(text(run('no ip address', 'shutdown')), '');
  assert.equal(eng.s.devices['ACCESS-SW'].ports['Gi0/24'].adminUp, true, 'Riser B stays up');
  run('exit', 'interface vlan 10', 'description MGMT', 'interface g0/9', 'shutdown');
  assert.equal(sess.ctx.iface, 'Gi0/9');
  assert.equal(eng.s.devices['ACCESS-SW'].ports['Gi0/9'].adminUp, false);
});

test('a port whose VLAN was deleted disappears from show vlan and is inactive', () => {
  const { run } = consoleOn('ACCESS-SW', 5);
  run('enable', 'configure terminal', 'no vlan 30', 'end');
  const vlan = run('show vlan brief');
  assert.doesNotMatch(text(vlan), /Gi0\/6\b/);
  assert.match(notes(vlan), /Gi0\/6 \(VLAN 30\)/);
  assert.match(text(run('show interfaces status')), /^Gi0\/6 .* inactive +30 /m);
});

test('show interfaces: the status heading as a Catalyst prints it, and the trunk view of a single port', () => {
  const { run } = consoleOn('ACCESS-SW', 3);
  run('enable');
  const [head, first] = text(run('show interfaces status')).split('\n');
  assert.equal(head, 'Port      Name               Status       Vlan       Duplex  Speed Type');
  assert.equal(first.indexOf('10/100'), head.indexOf('Type'), 'the last column stands under its heading');
  const one = text(run('show interfaces g0/1 trunk'));
  assert.match(one, /^Gi0\/1 +on +802\.1q +trunking +1$/m);
  assert.equal(one.match(/^Gi/gm).length, 4, 'its four tables, and no other port');
  assert.match(text(run('show interfaces g0/6 trunk')), /^Gi0\/6 +off +negotiate +not-trunking +1\n\nPort +Vlans allowed on trunk\nGi0\/6 +10$/m, 'an access port: its own VLAN');
});

test('a switch that loses a link reports the line protocol first, then the link; on the way up it is the other way round', () => {
  const { eng } = consoleOn('ACCESS-SW', 3);
  const log = eng.s.devices['ACCESS-SW'].logging;
  const link = Object.values(eng.s.links).find(l => [l.a, l.b].some(e => e.dev === 'ACCESS-SW' && e.port === 'Gi0/6'));
  const far = [link.a, link.b].find(e => e.dev !== 'ACCESS-SW');
  const since = log.length, other = eng.s.devices[far.dev].ports[far.port];
  for (const up of [false, true]) { other.adminUp = up; eng.mutated('test'); }
  const codes = log.slice(since).filter(l => /GigabitEthernet0\/6/.test(l.text)).map(l => `${l.text.match(/%([A-Z]+)/)[1]} ${l.text.match(/(up|down)$/)[1]}`);
  assert.deepEqual(codes, ['LINEPROTO down', 'LINK down', 'LINK up', 'LINEPROTO up']);
});

test('show version names hardware that really has these ports', () => {
  assert.match(text(consoleOn('EDGE-RTR').run('show version')), /C3900e-UNIVERSALK9-M[\s\S]*4 Gigabit Ethernet interfaces[\s\S]*0x2102/);
  assert.match(text(consoleOn('BRANCH-RTR', 11).run('show version')), /C2900-UNIVERSALK9-M[\s\S]*3 Gigabit Ethernet interfaces/);
  assert.match(text(consoleOn('ACCESS-SW').run('show version')), /C3560-IPSERVICESK9-M[\s\S]*0xF/);
  assert.match(text(consoleOn('ACCESS-SW').run('show clock')), /^\*02:\d\d:\d\d\.\d{3} UTC Thu Oct 15 2026$/);
});

test('show version has the lines people look for, and says of a device what its neighbors hear from it', () => {
  const sw = consoleOn('ACCESS-SW'), v = text(sw.run('show version')), r = text(consoleOn('EDGE-RTR').run('show version'));
  assert.match(v, /15\.0\(2\)SE11, RELEASE SOFTWARE \(fc3\)[\s\S]*uptime is[\s\S]*returned to ROM by power-on[\s\S]*c3560-ipservicesk9-mz\.150-2\.SE11\.bin[\s\S]*131072K bytes of memory[\s\S]*\* {4}1 24 {4}WS-C3560G-24PS/);
  assert.match(r, /15\.7\(3\)M8, RELEASE SOFTWARE \(fc1\)[\s\S]*c3900e-universalk9-mz[\s\S]*bytes of memory\.[\s\S]*\nipbase +ipbasek9 +Permanent +ipbasek9\nsecurity +None/);
  const mac = /Address +: ([0-9A-F:]{17})/.exec(v)[1].replace(/:/g, '').toLowerCase();
  assert.match(text(sw.run('show spanning-tree vlan 10')), new RegExp(`Bridge ID[\\s\\S]*Address +${mac.match(/..../g).join('\\.')}`), 'the same address as in the spanning tree');
  const cdp = text(sw.run('show cdp neighbors detail'));
  for (const line of r.split('\n').slice(0, 4)) assert.ok(cdp.includes(line), line);
});

test('an uptime leaves out what is zero, except the minutes', () => {
  const up = minutes => { const { eng, run } = consoleOn('EDGE-RTR'); eng.s.t = (minutes - 41 * 10080 - 3 * 1440 - 137) * 60; return /uptime is (.*)/.exec(text(run('show version')))[1]; };
  assert.equal(up(41 * 10080 + 3 * 1440 + 137), '41 weeks, 3 days, 2 hours, 17 minutes');
  assert.equal(up(42 * 10080 + 61), '42 weeks, 1 hour, 1 minute');
  assert.equal(up(42 * 10080 + 1440), '42 weeks, 1 day, 0 minutes');
});

test('show access-lists lists IPv4 and IPv6 lists; show ip access-lists only IPv4', () => {
  const { run } = consoleOn('EDGE-RTR', 10);
  run('enable', 'configure terminal', 'ipv6 access-list LAB6', 'permit icmp any any', 'end');
  assert.match(text(run('show access-lists')), /IP access list[\s\S]*IPv6 access list/);
  assert.doesNotMatch(text(run('show ip access-lists')), /IPv6/);
});

test('show ip route static keeps the true gateway of last resort; show ip route connected does not invent S*', () => {
  const { run } = consoleOn('EDGE-RTR', 3);
  assert.match(text(run('show ip route connected')), /Gateway of last resort is 198\.51\.100\.1 to network 0\.0\.0\.0/);
  assert.doesNotMatch(text(run('show ip route connected')), /S\*/);
  assert.match(text(run('show ip route static')), /S\* {4}0\.0\.0\.0\/0 \[1\/0\] via 198\.51\.100\.1/);
});

test('traceroute from IOS uses UDP: the last hop answers with port unreachable, and an ACL on UDP hides it', () => {
  const { eng, run } = consoleOn('EDGE-RTR', 3);
  run('enable');
  assert.match(text(run('traceroute 203.0.113.20')), /203\.0\.113\.20 \d+ msec/);
  assert.equal(eng.traffic.at(-1).req.proto, 'udp');
});

test('an access-list line that already exists is ignored, and "no" plus the line removes it', () => {
  const { eng, run } = consoleOn('EDGE-RTR', 10);
  const seqs = () => eng.s.devices['EDGE-RTR'].acls['GUEST-IN'].entries.map(e => e.seq);
  run('enable', 'show access-lists', 'configure terminal', 'ip access-list extended GUEST-IN');
  assert.deepEqual(seqs(), [10, 20, 30, 40]);
  run('permit udp any any eq bootps', 'permit udp any any eq 67');
  assert.deepEqual(seqs(), [10, 20, 30, 40], 'the same rule, also with the port as a number');
  assert.match(text(run('20 permit tcp any any')), /% Duplicate sequence number/);
  run('no permit udp any any eq bootps');
  assert.deepEqual(seqs(), [20, 30, 40]);
});

test('LLDP is off until somebody turns it on, on both sides; a phone introduces itself', () => {
  const { eng, run } = consoleOn('DIST-SW-B', 11);
  const cable = Object.values(eng.s.links).find(l => [l.a, l.b].every(x => ['DIST-SW-B', 'ACCESS-SW'].includes(x.dev)) && eng.linkStatus(l.id).up);
  const port = (cable.a.dev === 'ACCESS-SW' ? cable.a : cable.b).port;
  run('enable');
  assert.equal(text(run('show lldp neighbors')), '% LLDP is not enabled');
  run('configure terminal', 'lldp run', 'end');
  assert.match(text(run('show lldp')), /Status: ACTIVE/);
  assert.match(text(run('show lldp neighbors')), /^VOIP-PHONE +Gi0\/6 +\d+ +B,T +[0-9a-f.]{14}\n\nTotal entries displayed: 1$/m);
  const other = createSession(eng, 'ACCESS-SW');
  for (const c of ['enable', 'configure terminal', 'lldp run']) execute(eng, other, c);
  assert.match(text(run('show lldp neighbors')), new RegExp(`^ACCESS-SW +Gi0/\\d+ +\\d+ +B +${port}$`, 'm'));
  assert.match(text(run('show running-config')), /^lldp run$/m);
  assert.doesNotMatch(text(run('show startup-config')), /^lldp run$/m, 'not saved yet');
  run('configure terminal', 'no lldp run', 'end');
  assert.equal(text(run('show lldp neighbors')), '% LLDP is not enabled');
});

test('the exam writes some commands in its own way: the console answers as a device does and names its own spelling', () => {
  const sw = consoleOn('ACCESS-SW'), rtr = consoleOn('EDGE-RTR');
  sw.run('enable'); rtr.run('enable');
  for (const [on, line, answer, real] of [[sw, 'show mac-address-table', /% Invalid input/, 'show mac address-table'], [sw, 'show power', /% Incomplete command/, 'show power inline'], [rtr, 'show route', /% Invalid input/, 'show ip route']]) {
    const r = on.run(line);
    assert.match(text(r), answer, line);
    assert.ok(notes(r).endsWith(`the command is: ${real}`), `${line}: ${notes(r)}`);
    assert.doesNotMatch(notes(on.run('show nonsense')), /the command is/);
  }
  assert.match(text(rtr.run('do show route')), /% Invalid/);
  const saved = rtr.run('configure terminal', 'hostname NEW', 'end', 'show config');
  assert.match(text(saved), /^Using \d+ out of 262136 bytes\n[\s\S]*^hostname EDGE-RTR$/m, 'show config shows what is saved');
  assert.match(notes(saved), /show running-config/);
  assert.equal(notes(rtr.run('show startup-config')), '');
  assert.match(text(sw.run('show startup-config')), /^Using \d+ out of 524288 bytes$/m);
  assert.match(text(sw.run('show lldp ?')), /neighbors +LLDP neighbor entries/);
  assert.match(text(sw.run('show cdp ?')), /neighbors +CDP neighbor entries/);
});

test('show power inline: the desk phone takes class 2 from the switch, and nothing once its port is down', () => {
  const { run } = consoleOn('DIST-SW-B', 11);
  const power = () => text(run('show power inline'));
  assert.match(power(), /^Available:370\.0\(w\) {2}Used:7\.0\(w\) {2}Remaining:363\.0\(w\)$/m);
  assert.match(power(), /^Gi0\/6 {5}auto {3}on {9}7\.0 {5}Ieee PD {13}2 {5}15\.4$/m);
  assert.equal(power().match(/ off /g).length, 23);
  run('enable', 'configure terminal', 'interface g0/6', 'shutdown', 'end');
  assert.match(power(), /Used:0\.0\(w\)/);
  assert.match(power(), /^Gi0\/6 {5}auto {3}off/m);
});

test('show arp on a switch without an address is empty, and says who has the answer', () => {
  const r = consoleOn('ACCESS-SW').run('show arp');
  assert.match(text(r), /^Protocol +Address[^\n]*Interface$/);
  assert.match(notes(r), /router/);
});

test('trunk encapsulation: a 3560 wants to hear 802.1Q before it accepts trunk mode, and a trunk cannot go back to negotiating it', () => {
  const { eng, run } = consoleOn('ACCESS-SW');
  const conf = () => text(run('do show running-config interface g0/14')), port = eng.s.devices['ACCESS-SW'].ports['Gi0/14'];
  run('enable', 'configure terminal', 'interface g0/14');
  const no = run('switchport mode trunk');
  assert.equal(text(no), 'Command rejected: An interface whose trunk encapsulation is "Auto" can not be configured to "trunk" mode.');
  assert.match(notes(no), /switchport trunk encapsulation dot1q/);
  assert.equal(port.mode, 'access', 'the refused command changes nothing');
  assert.equal(text(run('interface range g0/14 - 15', 'switchport mode trunk')).match(/Command rejected/g).length, 2, 'once per port');
  assert.match(notes(run('interface g0/14', 'switchport trunk encapsulation isl')), /only 802\.1Q is simulated/);
  assert.equal(text(run('switchport trunk encapsulation dot1q')), '');
  assert.equal(text(run('switchport mode tr')), '', 'an abbreviation is a trunk too');
  assert.match(conf(), /\n switchport trunk encapsulation dot1q\n switchport mode trunk\n/);
  for (const line of ['no switchport trunk encapsulation', 'switchport trunk encapsulation negotiate']) assert.match(text(run(line)), /^Command rejected: A port which is configured to "trunk" mode/);
  run('switchport mode access');
  assert.match(conf(), /encapsulation dot1q/, 'the line stays when the mode changes');
  run('no switchport trunk encapsulation');
  assert.doesNotMatch(conf(), /encapsulation/);
  assert.match(text(run('do show interfaces g0/14 switchport')), /Administrative Trunking Encapsulation: negotiate/);
});

test('an old save has no encapsulation field: its trunks are 802.1Q trunks all the same, also after they became access ports', () => {
  const { eng, run } = consoleOn('ACCESS-SW', 11);
  assert.ok(!('encap' in eng.s.devices['ACCESS-SW'].ports['Gi0/23']));
  run('enable');
  assert.match(text(run('show running-config interface g0/23')), /encapsulation dot1q/);
  assert.match(text(run('configure terminal', 'interface g0/23', 'switchport mode access', 'do show running-config interface g0/23')), /encapsulation dot1q/);
  assert.equal(text(run('switchport mode trunk')), '');
});

test('switchport nonegotiate is kept, printed and shown', () => {
  const { run } = consoleOn('ACCESS-SW', 11);
  run('enable', 'configure terminal', 'interface g0/6');
  assert.match(text(run('do show interfaces g0/6 switchport')), /^Negotiation of Trunking: Off$/m, 'an access port does not negotiate');
  run('interface g0/23');
  assert.match(text(run('do show interfaces g0/23 switchport')), /^Negotiation of Trunking: On$/m);
  run('switchport nonegotiate');
  assert.match(text(run('do show interfaces g0/23 switchport')), /^Negotiation of Trunking: Off$/m);
  assert.match(text(run('do show running-config interface g0/23')), /\n switchport nonegotiate\n/);
  run('no switchport nonegotiate');
  assert.doesNotMatch(text(run('do show running-config interface g0/23')), /nonegotiate/);
});

test('gigabit and half duplex exclude each other on a switch; the refusal is the simulator\'s, not an invented IOS line', () => {
  const { eng, run } = consoleOn('ACCESS-SW');
  const port = eng.s.devices['ACCESS-SW'].ports['Gi0/12'];
  run('enable', 'configure terminal', 'interface g0/12', 'speed 1000');
  const no = run('duplex half');
  assert.equal(text(no), '');
  assert.match(notes(no), /^simulator: "duplex half" was not applied to Gi0\/12/);
  assert.equal(port.duplex, 'auto');
  run('speed 100', 'duplex h');
  assert.equal(port.duplex, 'half');
  assert.match(notes(run('speed 1000')), /was not applied/);
  assert.equal(port.speed, 100);
  run('speed a');
  assert.equal(port.speed, 'auto');
});

test('no trunk is up: "show interfaces trunk" is empty, and the trainer says why', () => {
  const { eng, run } = consoleOn('ACCESS-SW');
  for (const p of Object.values(eng.s.devices['ACCESS-SW'].ports)) if (p.mode === 'trunk') p.adminUp = false;
  eng.mutated('test');
  const r = run('enable', 'show interfaces trunk');
  assert.equal(text(r), '');
  assert.match(notes(r), /no port of this switch is up as a trunk/);
});

test('a trunk without link shows its access VLAN in the status and in show vlan; a trunk that is up is in no VLAN', () => {
  const { eng, run } = consoleOn('ACCESS-SW', 11);
  run('enable');
  assert.match(text(run('show interfaces status')), /^Gi0\/23 .* connected +trunk /m);
  assert.doesNotMatch(text(run('show vlan brief')), /Gi0\/23/);
  eng.s.devices['ACCESS-SW'].ports['Gi0/23'].adminUp = false;
  eng.mutated('test');
  assert.match(text(run('show interfaces status')), /^Gi0\/23 .* disabled +1 /m);
  assert.match(text(run('show vlan brief')).split('\n10 ')[0], /Gi0\/23/, 'in the row of VLAN 1');
});

test('show interfaces: a dead port shows its fixed duplex and speed, and when it was last heard', () => {
  const { eng, run } = consoleOn('ACCESS-SW', 11);
  run('enable', 'configure terminal', 'interface g0/12', 'speed 10', 'duplex half', 'end');
  assert.match(text(run('show interfaces g0/12')), /^  Half-duplex, 10Mb\/s, media type/m);
  assert.match(text(run('show interfaces g0/13')), /^  Auto-duplex, Auto-speed, media type/m);
  assert.match(text(run('show interfaces g0/13')), /^  Last input never, output never, output hang never$/m);
  assert.match(text(run('show interfaces g0/2')), /^  Last input never, output 00:00:0\d, /m, 'a switch forwards the frames of a PC, it does not receive them itself');
  const up = text(run('show interfaces g0/23'));
  assert.match(up, /^  Last input 00:00:0\d, output 00:00:0\d, /m, 'another Cisco device sends CDP and BPDUs');
  assert.match(up, /fifo\n  Output queue: 0\/40 \(size\/max\)\n/);
  assert.equal(/\((\d+) multicasts\)/.exec(up)[1], /watchdog, (\d+) multicast/.exec(up)[1]);
  assert.match(up, /pause input\n     0 input packets with dribble condition detected\n/);
  eng.s.devices['ACCESS-SW'].ports['Gi0/2'].adminUp = false;
  eng.mutated('test');
  eng.advance(600);
  assert.match(text(run('show interfaces g0/2')), /^  Last input never, output 00:10:0\d, /m, 'silent since the link went down');
});

test('show spanning-tree: Shr on a half-duplex port; the summary counts port states and names the root as ranges', () => {
  const { eng, run } = consoleOn('ACCESS-SW');
  run('enable', 'configure terminal', 'interface g0/2', 'speed 100', 'duplex half', 'end');
  eng.advance(60);
  assert.match(text(run('show spanning-tree vlan 10')), /^Gi0\/2 .* Shr/m);
  assert.match(text(run('show spanning-tree vlan 10')), /^Gi0\/3 .* P2p/m);
  const sum = text(run('show spanning-tree summary')).split('\n');
  assert.match(sum[1], /^Root bridge for: VLAN0010, VLAN0020, VLAN0030, VLAN0040-VLAN0041$/);
  assert.ok(sum.includes('EtherChannel misconfig guard is enabled') && sum.includes('UplinkFast                   is disabled'));
  const head = sum.find(l => l.startsWith('Name ')), row = sum.find(l => l.startsWith('VLAN0010 ')), total = sum.at(-1);
  assert.equal(row.length, head.length - 1, 'the numbers end one column before their headings, as printed on a 2960');
  const active = (text(run('show spanning-tree vlan 10')).match(/^Gi\S+ .*FWD/gm)).length;
  assert.deepEqual(row.trim().split(/\s+/).slice(1).map(Number), [0, 0, 0, active, active]);
  assert.match(total, /^5 vlans /);
  run('configure terminal', 'no spanning-tree vlan 1-4094', 'end');
  const none = run('show spanning-tree summary');
  assert.match(text(none), /^Root bridge for: none$/m);
  assert.doesNotMatch(text(none), /VLAN00|disabled for VLANs/);
  assert.match(notes(none), /no VLAN has a running spanning tree/);
});

test('show spanning-tree summary: under Rapid PVST+ a port that is not yet learning counts as blocking', () => {
  const { eng, run } = consoleOn('ACCESS-SW', 11);
  run('enable', 'configure terminal', 'interface g0/23', 'shutdown', 'no shutdown', 'end');
  const dev = eng.s.devices['ACCESS-SW'];
  assert.equal(dev.stp.mode, 'rapid-pvst');
  const cols = () => text(run('show spanning-tree summary')).split('\n').at(-1).trim().split(/\s+/).slice(2).map(Number);
  assert.equal(cols()[1], 0, 'no port is "listening"');
  assert.equal(cols().slice(0, 4).reduce((a, b) => a + b), cols()[4]);
});

test('cable test: the pair table names the speed of the link that was measured, also from a sample of an older save', () => {
  const { eng, run } = consoleOn('ACCESS-SW');
  const table = port => text(run(`show cable-diagnostics tdr interface ${port}`));
  assert.doesNotMatch(text(run('enable', 'test cable-diagnostics tdr interface g0/5')), /will affect/);
  run('test cable-diagnostics tdr interface g0/12');
  eng.advance(10);
  assert.match(table('g0/5'), /^Gi0\/5 +1000M Pair A +3 +\+\/- 10 meters Pair A +Normal$/m);
  assert.match(table('g0/12'), /^Gi0\/12 +auto +Pair A +\d+ +\+\/- 4  meters /m);
  for (const s of Object.values(eng.s.devices['ACCESS-SW'].tdrRun)) delete (s.sample || s).speed;
  assert.match(table('g0/5'), /^Gi0\/5 +auto +Pair A/m);
  run('configure terminal', 'interface g0/5', 'speed 100', 'end');
  assert.match(text(run('test cable-diagnostics tdr interface g0/5')), /^TDR test on Gi0\/5 will affect link state and traffic\nTDR test started/);
  eng.advance(10);
  assert.match(table('g0/5'), /^Gi0\/5 +100M +Pair A +3 +\+\/- 4  meters /m);
});

test('leaving configuration mode is logged, with the user and address of a remote session; exec mode logs nothing', () => {
  const { eng, run } = consoleOn('ACCESS-SW', 11);
  const log = eng.s.devices['ACCESS-SW'].logging, since = log.length;
  const lines = () => log.slice(since).map(l => l.text.replace(/^.*?: /, ''));
  run('enable', 'configure terminal', 'interface g0/12', 'exit');
  assert.deepEqual(lines(), [], '"exit" from an interface stays in configuration mode');
  run('exit');
  run('configure terminal', 'interface g0/12', 'end');
  assert.deepEqual(lines(), Array(2).fill('%SYS-5-CONFIG_I: Configured from console by console'));
  assert.match(text(run('show logging | include CONFIG_I')), /by console$/);
  const pc = createSession(eng, 'DISPATCH-01'), router = eng.s.devices['EDGE-RTR'].logging;
  for (const c of ['ssh admin@10.42.10.1', 'nightshift', 'configure terminal', 'end']) execute(eng, pc, c);
  assert.match(router.at(-1).text, /%SYS-5-CONFIG_I: Configured from console by admin on vty0 \(10\.42\.10\.100\)$/);
});

test('show logging: the head of the printout, and how many messages each target got', () => {
  const { eng, run } = consoleOn('ACCESS-SW', 5);
  const out = text(run('enable', 'show logging')).split('\n'), n = eng.s.devices['ACCESS-SW'].logging.length;
  assert.equal(out[1], `    Console logging: level debugging, ${n} messages logged`);
  assert.equal(out[3], `    Buffer logging: level debugging, ${n} messages logged`);
  assert.equal(out[5], `    Trap logging: level informational, ${n} message lines logged`);
  assert.deepEqual(out.slice(6, 9), ['', 'Log Buffer (4096 bytes):', '']);
  assert.equal(out.length, 9 + n);
});

test('show processes cpu: the rows add up to what the interrupts leave of the total; a router has no processes of a switch', () => {
  for (const [dev, mission] of [['ACCESS-SW', 0], ['EDGE-RTR', 0], ['ACCESS-SW', 5]]) {
    const { run } = consoleOn(dev, mission, mission === 0);
    const out = text(run('enable', 'show processes cpu'));
    const [, total, irq] = /five seconds: (\d+)%\/(\d+)%/.exec(out).map(Number);
    const rows = [...out.matchAll(/^ *\d+ +\d+ +\d+ +\d+ +([\d.]+)% /gm)].reduce((n, m) => n + Number(m[1]), 0);
    assert.ok(Math.abs(total - irq - rows) < 0.6, `${dev}: ${total}% / ${irq}%, rows ${rows}`);
    if (mission) { assert.equal(total, 99); assert.match(out.split('\n')[2], /ARP Input$/); }
    assert.equal(/Hulc|HLFM|hpm|Spanning/.test(out), dev !== 'EDGE-RTR');
  }
});

test('PortFast says where it has an effect: one port by name, a range by number, the trunk form not at all', () => {
  const { run } = consoleOn('ACCESS-SW');
  run('enable', 'configure terminal', 'interface g0/14');
  assert.match(text(run('spanning-tree portfast')), /CAUTION\n\n%Portfast has been configured on GigabitEthernet0\/14 but will only\n have effect when the interface is in a non-trunking mode\.$/);
  assert.match(text(run('spanning-tree portfast trunk')), /CAUTION$/);
  assert.match(text(run('interface range g0/14 - 16', 'spanning-tree portfast')), /\n\n%Portfast will be configured in 3 interfaces due to the range command\n but will only have effect when the interfaces are in a non-trunking mode\.$/);
});

test('show mac address-table begins with the 20 addresses of the switch itself; "dynamic" leaves them out', () => {
  const { run } = consoleOn('ACCESS-SW');
  run('enable');
  const own = line => (text(run(line)).match(/STATIC +CPU$/gm) || []).length, total = line => Number(/criterion: (\d+)/.exec(text(run(line)))[1]);
  assert.equal(own('show mac address-table'), 20);
  assert.match(text(run('show mac address-table')), /^ All    0100\.0ccc\.cccc    STATIC      CPU$/m);
  assert.match(text(run('show mac address-table vlan 10')), /^  10    ffff\.ffff\.ffff    STATIC      CPU$/m);
  for (const filter of ['dynamic', 'interface g0/2', 'address 0242.1a00.0901', 'dynamic vlan 10']) assert.equal(own(`show mac address-table ${filter}`), 0, filter);
  assert.equal(total('show mac address-table'), total('show mac address-table dynamic') + 20);
});

test('show vlan adds the type table to the brief one; the reserved VLANs and VLAN 1 keep their names', () => {
  const { eng, run } = consoleOn('ACCESS-SW');
  const long = text(run('enable', 'show vlan'));
  assert.ok(long.startsWith(text(run('show vlan brief'))));
  assert.match(long, /^10   enet  100010     1500  -      -      -        -    -        0      0$/m);
  assert.match(long, /^1004 fdnet 101004     1500  -      -      -        ieee -        0      0$/m);
  assert.match(long, /\nRemote SPAN VLANs\n-{78}\n\nPrimary Secondary Type +Ports\n/);
  run('configure terminal', 'vlan 1002');
  assert.match(notes(run('name OURS')), /VLAN 1002 keeps its name/);
  assert.equal(text(run('no vlan 1002')), '%Default VLAN 1002 may not be deleted.');
  assert.match(notes(run('vlan 1', 'name OURS')), /VLAN 1 keeps its name/);
  const brief = text(run('do show vlan brief'));
  assert.equal(brief.match(/^1002 /gm).length, 1);
  assert.match(brief, /^1    default /m);
  assert.match(notes(run('interface g0/12', 'switchport access vlan 1003')), /VLAN 1003 is reserved/);
  assert.equal(text(run('do show vlan brief')).match(/^1003 /gm).length, 1, 'an access port does not create it a second time');
  assert.match(text(run('switchport access vlan 1006', 'do show interfaces g0/12 switchport')), /Access Mode VLAN: 1006 /);
  eng.s.devices['ACCESS-SW'].vlans[1002] = 'VLAN1002';
  assert.equal(text(run('exit', 'no vlan 1002', 'do show vlan brief')).match(/^1002 /gm).length, 1, 'the second VLAN 1002 of an older save can be deleted');
});

test('a VLAN with its default name has no name line in the configuration', () => {
  const { run } = consoleOn('ACCESS-SW');
  const conf = text(run('enable', 'configure terminal', 'vlan 60', 'end', 'show running-config'));
  assert.match(conf, /\nvlan 60\n!\n/);
  assert.match(conf, /\nvlan 10\n name CLINIC\n!\n/);
  assert.match(text(run('show vlan brief')), /^60   VLAN0060 /m);
});

test('a switch prints its configuration in the order of a Catalyst', () => {
  const conf = text(consoleOn('ACCESS-SW', 11).run('enable', 'show running-config')).split('\n');
  const order = ['version 15.0', 'no service pad', 'hostname ACCESS-SW', 'boot-start-marker', 'boot-end-marker', 'no aaa new-model', 'system mtu routing 1500', 'vtp mode transparent', 'no ip domain-lookup', 'spanning-tree extend system-id',
    'vlan internal allocation policy ascending', 'vlan 10', 'ip ssh version 2', 'interface GigabitEthernet0/1', 'interface Vlan1', 'no ip http server', 'no ip http secure-server', 'line con 0', 'end'].map(l => conf.indexOf(l));
  assert.ok(!order.includes(-1), String(order));
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  assert.match(conf.join('\n'), /secret 5 \$1\$\w{4}\$[./\w]{22}\n/, 'the shape of a type 5 hash');
});

test('neighbors by CDP: the letters stand at the right edge of their column, a switch prints no total and a router does', () => {
  const { run } = consoleOn('ACCESS-SW', 11);
  const out = text(run('enable', 'show cdp neighbors')), detail = text(run('show cdp neighbors detail'));
  assert.match(out, /^DIST-SW-B +Gig 0\/23 +\d+ +S I   WS-C3560G Gig 0\/23$/m);
  assert.doesNotMatch(out + detail, /Total cdp/);
  assert.match(detail, /advertisement version: 2\nProtocol Hello:  OUI=0x00000C, Protocol ID=0x0112; payload len=27, value=0{8}F{8}010221FF0{12}[\dA-F]{12}FF0000\nVTP/);
  assert.match(text(consoleOn('EDGE-RTR').run('enable', 'show cdp neighbors')), /\n\nTotal cdp entries displayed : 1$/);
});

test('show vtp status and show ip dhcp snooping: the lines of a Catalyst', () => {
  const { run } = consoleOn('ACCESS-SW', 11);
  const vtp = text(run('enable', 'show vtp status'));
  assert.match(vtp, /\n\nFeature VLAN:\n-{14}\nVTP Operating Mode {16}: Transparent\nMaximum VLANs supported locally   : 1005\nNumber of existing VLANs          : \d+\nConfiguration Revision            : 0\n/);
  const snoop = text(run('show ip dhcp snooping'));
  assert.doesNotMatch(snoop, /gleaning/);
  assert.match(snoop, /\nDHCP snooping is configured on the following L3 Interfaces:\nInsertion of option 82/);
});
