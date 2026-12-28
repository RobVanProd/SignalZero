import test from 'node:test';
import assert from 'node:assert/strict';
import { Engine } from '../../src/engine/engine.js';
import { buildDistrict } from '../../src/content/district.js';
import { buildMissionStart } from '../../src/content/missions.js';
import { iosSession, iosExecute, iosComplete, iosTemplates, iosMatches, promptFor } from '../../src/cli/ios.js';
import { ALSO_VALID, ALSO_SECTIONS } from '../../src/cli/ios-also.js';
import { linesFor, rowFor } from '../support/ios-lines.js';

const HOST = { router: 'EDGE-RTR', switch: 'ACCESS-SW' };
const eng = buildMissionStart(buildDistrict, Engine, 7);
/** A fresh console of the router or the switch: run(line) types it and gives [device output, notes of the game, prompt]. */
function at(kind, ...before) {
  const dev = eng.s.devices[HOST[kind]], sess = iosSession(dev);
  const run = line => {
    const lines = iosExecute(eng, sess, line)?.lines || [];
    return [lines.filter(l => typeof l === 'string').join('\n'), lines.filter(l => typeof l !== 'string').map(l => l.text).join('\n'), promptFor(dev, sess)];
  };
  for (const line of ['enable', ...before]) run(line);
  return run;
}
const MODE = { show: 'exec', exec: 'exec', config: 'config', if: 'if', line: 'line', vlan: 'vlan', ospf: 'router-ospf', 'if-ghost': 'if-ghost' };
const INTO = { show: [], exec: [], config: ['configure terminal'], if: ['configure terminal', 'interface g0/1'], line: ['configure terminal', 'line vty 0 4'], vlan: ['configure terminal', 'vlan 10'], ospf: ['configure terminal', 'router ospf 1'], 'if-ghost': ['configure terminal', 'interface Tunnel0'] };
/** Every entry: [kind, group, entry as it is written, the command without the section it opens, a line for it]. */
const entries = Object.entries(ALSO_VALID).flatMap(([set, groups]) => (set === 'both' ? ['router', 'switch'] : [set]).flatMap(kind => Object.entries(groups).flatMap(([group, list]) => list.split(', ').map(e => {
  const line = e.replace(/>[a-z0-9]+$/, '');
  const lines = linesFor(kind, group, line); // where a table stands behind it, one of its lines that the main list does not take
  return [kind, group, e, (group === 'show' ? 'show ' : '') + line, lines.find(l => !iosMatches(kind, MODE[group], l)[0].ok) ?? lines[0]];
}))));

test('a * stands only behind words that the image does not know there or at another prompt: it must never call a mistyped or misplaced command valid', () => {
  const words = t => t.replace(/<(\w+):\w+>/g, '<$1>').toLowerCase().split(' '), known = {};
  for (const kind of ['router', 'switch']) known[kind] = Object.entries(iosTemplates(kind)).filter(([m]) => !['user', 'if-ghost'].includes(m) && !m.startsWith('section-')).map(([m, list]) => [m, list.map(words)]);
  for (const [kind, group, e, command, line] of entries) {
    if (group !== 'if-ghost') assert.ok(!iosMatches(kind, MODE[group], line)[0].ok, `${kind}, ${group}: the main list takes "${line}" already`);
    if (!command.endsWith(' *') || rowFor(kind, group === 'show' ? 'exec' : group, command)) continue; // its table says what may stand there
    const open = words(command.slice(0, -2));
    for (const [mode, list] of known[kind]) for (const k of list) assert.ok(k.length <= open.length || !open.every((x, i) => x === k[i]), `${kind}, ${group}: "${e}" would hide mistakes in "${k.join(' ')}" at ${mode}`);
  }
});

test('each of these commands gets the note, not the ^, and opens the section it names', () => {
  const seen = new Map(), twice = new Set();
  for (const [kind, group, e, , line] of entries) {
    const run = at(kind, ...INTO[group]), [out, note, prompt] = run(line), opens = />([a-z0-9]+)$/.exec(e)?.[1], key = `${kind} ${group} ${e}`;
    assert.ok(!twice.has(key), `${key} stands there twice`); twice.add(key);
    assert.equal(out, '', `${kind}: ${line}`);
    assert.match(note, /is valid IOS but is not simulated here/, `${kind}: ${line}`);
    if (ALSO_SECTIONS[opens]) seen.set(opens, [kind, prompt]);
  }
  for (const [key, [kind, prompt]] of seen) assert.equal(prompt, `${HOST[kind]}(${ALSO_SECTIONS[key][0]})#`, key);
  assert.deepEqual(Object.keys(ALSO_SECTIONS).filter(k => !seen.has(k) && !['isaprof', 'ipsecprof', 'ikepeer', 'vrfaf', 'eigrpaf', 'eigrpif', 'eigrptop'].includes(k)), [], 'sections that nothing opens'); // the first two are opened by the main list, the others by a line of a section
});

test('a mistyped command stays a mistake, in the lists and in the sections', () => {
  const sw = at('switch', 'configure terminal', 'interface g0/1'), r = at('router');
  const refused = (run, line) => assert.match(run(line)[0], /\^\n% Invalid input detected at '\^' marker\./, line);
  for (const line of ['switchport mode acess', 'switchport accss vlan 10', 'ip igmpp snooping', 'spanning-tree portfst', 'storm-control brodcast level 5']) refused(sw, line);
  for (const line of ['show ip rout', 'show ip rip database', 'show ip ospf border-routers', 'traceroute 10.42.10.10 source g0/1.10']) assert.doesNotMatch(r(line)[0], /Invalid input/, line);
  for (const line of ['show ip rip databse', 'show ip ospf boarder-routers', 'show crypto sesion', 'show ip natt translations']) refused(r, line);
  r('configure terminal');
  for (const line of ['ip nat insde source list 1 interface g0/0 overload', 'router opsf 1', 'crypto ikev3 proposal X']) refused(r, line);
  assert.equal(r('aaa group server radius RAD')[2], 'EDGE-RTR(config-sg-radius)#');
  assert.match(r('server name ISE')[1], /is valid IOS/);
  refused(r, 'sever name ISE');
  assert.equal(r('exit')[2], 'EDGE-RTR(config)#');
  assert.equal(r('hostname EDGE-RTR')[2], 'EDGE-RTR(config)#');
});

test('"?" does not list them, and says so where it has nothing else', () => {
  const r = at('router');
  assert.doesNotMatch(r('show ip ?')[0], /^ {2}rip\b/m);
  const [out, note] = r('show ip rip ?');
  assert.match(out, /^ {2}database$/m);
  assert.match(note, /valid IOS but are not simulated here, so their help texts are missing/);
  const sess = iosSession(eng.s.devices['EDGE-RTR']);
  assert.equal(iosComplete(eng, sess, 'show ip rip da'), 'show ip rip database ');
});

test('an interface that is not modelled keeps its prompt: a line for it is read before global configuration', () => {
  const run = at('router', 'configure terminal', 'interface Tunnel0');
  for (const line of ['ip tcp adjust-mss 1360', 'ip nhrp network-id 1', 'ip mtu 1400', 'ip ospf 1 area 0']) assert.equal(run(line)[2], 'EDGE-RTR(config-if)#', line);
  assert.equal(run('router ospf 1')[2], 'EDGE-RTR(config-router)#');
  assert.equal(run('interface Dialer 1')[2], 'EDGE-RTR(config-if)#');
});

test('traceroute takes a source, as ping does; the switch shows its own VLAN interface alone; one line of the terminal can be named', () => {
  const r = at('router'), sw = at('switch');
  assert.match(r('traceroute 10.42.10.10 source 10.42.20.1')[0], /^Type escape sequence to abort\.\nTracing the route to 10\.42\.10\.10\n/);
  assert.equal(r('traceroute 10.42.10.10 source 192.168.77.1')[0], '% Invalid source address- IP address not on any of our up interfaces');
  assert.equal(r('traceroute 10.42.10.10 source g0/2')[0], '% Invalid source interface - IP not enabled or interface is down');
  for (const line of ['show running-config interface vlan 1', 'show running-config interface vlan1']) assert.match(sw(line)[0], /^Building configuration\.\.\.\n\nCurrent configuration : 46 bytes\n!\ninterface Vlan1\n no ip address\n shutdown\nend$/, line);
  for (const line of ['show running-config interface vlan 99', 'show running-config interface vlan99']) assert.match(sw(line)[0], /% Invalid input detected/, line);
  sw('configure terminal');
  for (const line of ['line vty 0', 'line vty 5 15', 'line con 0', 'line console 0']) assert.deepEqual(sw(line), ['', '', 'ACCESS-SW(config-line)#'], line);
  for (const line of ['line vty 16', 'line vty 3 1', 'line console 1']) assert.match(sw(line)[0], /% Invalid input detected/, line);
});
