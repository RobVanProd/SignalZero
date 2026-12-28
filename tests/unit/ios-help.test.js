// "?" on the Cisco consoles: every word has the text of its own place, entries of access lists explain themselves word by word,
// and what a device shortens is read here too.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Engine } from '../../src/engine/engine.js';
import { buildDistrict } from '../../src/content/district.js';
import { MISSIONS, buildMissionStart } from '../../src/content/missions.js';
import { iosPlaces, iosSession, iosExecute, iosComplete } from '../../src/cli/ios.js';
import { HELP, ARGS, placeOf, helpText } from '../../src/cli/ios-help.js';
import { PORT_TEXT } from '../../src/cli/ace-help.js';
import { BEHIND, variants } from '../../src/cli/ios-behind.js';
import { helpScreen } from '../../src/cli/parser.js';
import { aceMatches } from '../../src/engine/routing.js';
import { portNumber, portWords } from '../../src/cli/ios-show.js';
import { interpret } from '../../src/content/console-readings.js';
import { sameIosLine } from '../../src/cli/ios.js';

const eng = buildMissionStart(buildDistrict, Engine, MISSIONS.findIndex(m => m.id === 'M12'));
const at = (dev, ...lines) => {
  const s = iosSession(eng.s.devices[dev]); let r = { lines: [] };
  for (const l of ['enable', 'configure terminal', ...lines]) r = iosExecute(eng, s, l);
  return { s, lines: r.lines.map(l => (typeof l === 'string' ? l : l.text)), text: r.lines.map(l => (typeof l === 'string' ? l : l.text)).join('\n') };
};
const row = (r, word) => { // its text; a row that was broken is put together again
  const i = r.lines.findIndex(l => l.trim().split(/ {2,}/)[0] === word); if (i < 0) return undefined;
  let text = r.lines[i].trim().split(/ {2,}/)[1]; for (let j = i + 1; /^ {5,}\S/.test(r.lines[j] ?? ''); j++) text += ' ' + r.lines[j].trim();
  return text;
};

test('every word that "?" can print has been given a text for its own place, and no text is left without a place', () => {
  const seen = new Set();
  for (const kind of ['router', 'switch']) for (const [mode, before, word] of iosPlaces(kind)) {
    const [m, path] = placeOf(mode, before), own = HELP[m]?.[path] && word in HELP[m][path] ? m : 'config';
    assert.notEqual(helpText(kind, mode, before, word), undefined, `${kind}, ${mode}: ${[...before, word].join(' ')}`);
    seen.add(`${own}|${path}|${word}`);
  }
  for (const [m, paths] of Object.entries(HELP)) for (const [path, words] of Object.entries(paths)) for (const word of Object.keys(words)) assert.ok(seen.has(`${m}|${path}|${word}`), `no command has ${m}: ${path} ${word}`);
});

test('one word, two places, two texts', () => {
  assert.notEqual(helpText('router', 'exec', ['undebug'], 'all'), helpText('router', 'if', ['ipv6', 'nd', 'ra', 'suppress'], 'all'));
  assert.notEqual(helpText('router', 'exec', ['show'], 'clock'), helpText('router', 'exec', [], 'clock'));
  assert.equal(helpText('router', 'user', ['show'], 'clock'), helpText('router', 'exec', ['show'], 'clock'), 'user EXEC says the same as privileged EXEC');
  assert.equal(helpText('router', 'config', ['no', 'ip'], 'route'), helpText('router', 'config', ['ip'], 'route'), '"no" changes nothing about what a word means');
});

test('a long text is broken where a switch broke it', () => { // both screens as they were printed
  assert.deepEqual(helpScreen([['allowed', 'Set allowed VLAN characteristics when interface is in trunking mode'], ['encapsulation', 'Set trunking encapsulation when interface is in trunking mode'], ['native', 'Set trunking native characteristics when interface is in trunking mode']]), [
    '  allowed        Set allowed VLAN characteristics when interface is in trunking', '                 mode',
    '  encapsulation  Set trunking encapsulation when interface is in trunking mode',
    '  native         Set trunking native characteristics when interface is in', '                 trunking mode']);
  assert.deepEqual(helpScreen([['dot1q', 'Interface uses only 802.1q trunking encapsulation when trunking'], ['negotiate', 'Device will negotiate trunking encapsulation with peer on interface']]), [
    '  dot1q      Interface uses only 802.1q trunking encapsulation when trunking', '  negotiate  Device will negotiate trunking encapsulation with peer on', '             interface']);
});

test('the table of arguments names only places that exist', () => {
  const places = new Set(['router', 'switch'].flatMap(k => iosPlaces(k)).map(([mode, before]) => placeOf(mode, before).join('|')));
  const reach = new Set(places); for (const kind of ['router', 'switch']) for (const [mode, before, word] of iosPlaces(kind)) reach.add(placeOf(mode, [...before, word]).join('|'));
  for (const tables of Object.values(BEHIND)) for (const [mode, rows] of Object.entries(tables)) for (const [path, text] of Object.entries(rows)) for (const v of variants(text)) { // and those behind commands that are only noted
    const words = `${path} ${v}`.trim().split(' '); for (let i = path.split(' ').length; i <= words.length; i++) reach.add(placeOf(mode === 'ospf' ? 'router-ospf' : mode, words.slice(0, i)).join('|'));
  }
  const missing = Object.entries(ARGS).flatMap(([m, p]) => Object.keys(p).filter(path => path && !path.includes('<') && !reach.has(`${m}|${path}`)).map(path => `${m}|${path}`));
  assert.deepEqual(missing, []);
});

test('an argument is shown the way IOS writes it, with its range', () => {
  assert.equal(row(at('EDGE-RTR', 'router ospf ?'), '<1-65535>'), 'Process ID');
  assert.equal(row(at('ACCESS-SW', 'spanning-tree vlan 10 priority ?'), '<0-61440>'), 'bridge priority in increments of 4096');
  assert.equal(row(at('EDGE-RTR', 'access-list ?'), '<100-199>'), 'IP extended access list');
  assert.equal(row(at('EDGE-RTR', 'interface gigabitEthernet ?'), '<0-9>'), 'GigabitEthernet interface number', 'the port still needs its number');
  assert.deepEqual(at('EDGE-RTR', 'interface g0/1', 'description to the riser ?').lines, ['  LINE    <cr>']);
  assert.match(at('EDGE-RTR', 'event manager applet ?').text, /not listed/, 'where we do not know what follows, we say so');
});

// Printed by a Cisco 2611 (IOS 12.2) and by a switch, read on 28 December 2026; the sources stand in docs/SIMULATION_MODEL.md.
const DEVICE = {
  'permit ?': { '<0-255>': 'An IP protocol number', icmp: 'Internet Control Message Protocol', ip: 'Any Internet Protocol', tcp: 'Transmission Control Protocol', udp: 'User Datagram Protocol', ospf: 'OSPF routing protocol' },
  'permit tcp ?': { 'A.B.C.D': 'Source address', any: 'Any source host', host: 'A single source host' },
  'permit tcp any ?': { 'A.B.C.D': 'Destination address', any: 'Any destination host', eq: 'Match only packets on a given port number', host: 'A single destination host', range: 'Match only packets in the range of port numbers' },
  'permit tcp any 192.168.168.0 ?': { 'A.B.C.D': 'Destination wildcard bits' },
  'permit tcp any 192.168.168.0 0.0.0.255 ?': { eq: 'Match only packets on a given port number', established: 'Match established connections', log: 'Log matches against this entry' },
  'permit tcp any 192.168.168.0 0.0.0.255 eq ?': { '<0-65535>': 'Port number', domain: 'Domain Name Service (53)', smtp: 'Simple Mail Transport Protocol (25)', www: 'World Wide Web (HTTP, 80)', telnet: 'Telnet (23)' },
  'permit udp any any eq ?': { bootps: 'Bootstrap Protocol (BOOTP) server (67)', domain: 'Domain Name Service (DNS, 53)', tftp: 'Trivial File Transfer Protocol (69)' },
  'permit icmp any any ?': { echo: 'Echo (ping)', 'echo-reply': 'Echo reply', unreachable: 'All unreachables', 'ttl-exceeded': 'TTL exceeded' },
};
test('"?" inside an entry of an access list prints what a device printed there', () => {
  for (const [line, rows] of Object.entries(DEVICE)) for (const open of [['ip access-list extended T'], []]) {
    const r = at('EDGE-RTR', ...open, open.length ? line : `access-list 150 ${line}`);
    for (const [word, text] of Object.entries(rows)) assert.equal(row(r, word), text, `${line} ${word}`);
  }
  assert.equal(row(at('EDGE-RTR', 'access-list 10 permit ?'), 'Hostname or A.B.C.D'), 'Address to match');
  assert.match(at('EDGE-RTR', 'access-list 10 permit 10.0.0.1 ?').text, /Wildcard bits[\s\S]*<cr>/);
  assert.match(at('EDGE-RTR', 'access-list 150 permit tcp any any ?').text, /<cr>$/);
  assert.doesNotMatch(at('EDGE-RTR', 'access-list 150 permit tcp any ?').text, /<cr>/, 'no destination yet');
  assert.doesNotMatch(at('EDGE-RTR', 'access-list 150 permit udp any any ?').text, /established/, 'only TCP has connections');
  assert.equal(at('EDGE-RTR', 'access-list 150 permit tcp any any eq w?').text, 'whois  www');
  assert.equal(at('EDGE-RTR', 'access-list 150 permit tcp any anyy ?').text, '% Unrecognized command');
  assert.equal(at('EDGE-RTR', 'access-list 150 r?').text, 'remark'); assert.equal(at('EDGE-RTR', 'access-list 150 d?').text, 'deny');
  const named = 'ip access-list extended T';
  assert.equal(at('EDGE-RTR', named, 'd?').text, 'deny  do', 'in a named list "do" begins with the same letter');
  assert.equal(at('EDGE-RTR', named, 'd ?').text, '% Ambiguous command:  "d "'); assert.equal(at('EDGE-RTR', 'i ?').text, '% Ambiguous command:  "i "'); assert.equal(at('EDGE-RTR', 'zz ?').text, '% Unrecognized command');
  assert.equal(row(at('EDGE-RTR', named, 'do ?'), 'show'), row(at('EDGE-RTR', 'do ?'), 'show')); assert.match(at('EDGE-RTR', named, 'do show ip access-l?').text, /^access-lists$/);
});

test('the text of every port names the number that the entry gets', () => {
  for (const proto of ['tcp', 'udp']) {
    assert.deepEqual(Object.keys(PORT_TEXT[proto]).sort(), portWords(proto).sort());
    for (const [word, text] of Object.entries(PORT_TEXT[proto])) assert.equal(Number(/(\d+)\)$/.exec(text)[1]), portNumber(proto, word), `${proto} ${word}`);
  }
});

test('IPv6 entries explain themselves too', () => {
  const open = ['ipv6 access-list T6'];
  assert.equal(row(at('EDGE-RTR', ...open, 'permit ?'), 'ipv6'), 'Any IPv6');
  assert.equal(row(at('EDGE-RTR', ...open, 'permit tcp ?'), 'X:X:X:X::X/<0-128>'), 'IPv6 source prefix x:x::y/<z>');
  assert.equal(row(at('EDGE-RTR', ...open, 'permit tcp any host ?'), 'X:X:X:X::X'), 'IPv6 destination address x:x::y');
  assert.equal(row(at('EDGE-RTR', ...open, 'permit icmp any any ?'), 'nd-ns'), 'Neighbor discovery neighbor solicitations');
  assert.ok(row(at('EDGE-RTR', ...open, 'permit icmp any any ?'), 'destination-unreachable'), "Cisco's word; address-unreachable is not one");
});

test('a protocol may be given as a number and is kept as the word IOS has for it', () => {
  const open = 'ip access-list extended NUMBERS', acl = () => eng.s.devices['EDGE-RTR'].acls.NUMBERS;
  at('EDGE-RTR', open, 'permit 50 any any', 'permit 51 any any', 'permit 47 any any', 'permit 89 any any', 'permit 6 any any eq 443', 'permit 17 any any eq domain', 'deny 132 any any', 'permit 0 any any');
  assert.deepEqual(acl().entries.map(e => e.proto), ['esp', 'ahp', 'gre', 'ospf', 'tcp', 'udp', '132', 'ip']);
  assert.match(at('EDGE-RTR', 'do show ip access-lists NUMBERS').text, /10 permit esp any any\n[\s\S]*deny 132 any any/);
  assert.match(at('EDGE-RTR', open, 'permit 256 any any').text, /\^/); assert.equal(acl().entries.length, 8);
  const pkt = { proto: 'tcp', src: 1, dst: 2, sport: 1, dport: 443 }; assert.ok(!aceMatches(acl(), acl().entries[6], pkt)); assert.ok(aceMatches(acl(), acl().entries[4], pkt));
  at('EDGE-RTR', 'ipv6 access-list NUMBERS6', 'permit 58 any any', 'permit 50 any any'); assert.deepEqual(eng.s.devices['EDGE-RTR'].acls6.NUMBERS6.entries.map(e => e.proto), ['icmp', '50']);
  assert.equal(row(at('EDGE-RTR', 'ipv6 access-list NUMBERS6', 'permit ?'), '<0-255>'), 'An IPv6 protocol number');
});

test('words of an entry may be shortened, as everywhere in IOS', () => {
  const list = name => eng.s.devices['EDGE-RTR'].acls[name].entries.map(({ seq, ...e }) => e);
  at('EDGE-RTR', 'ip access-list extended SHORT', 'per tcp an h 10.0.0.1 eq dom lo', 'den udp 10.1.0.0 0.0.255.255 an ran 20 30', 'per icmp any any echo-r', 'rem the last line', 'per tcp any any est');
  at('EDGE-RTR', 'ip access-list extended LONG', 'permit tcp any host 10.0.0.1 eq domain log', 'deny udp 10.1.0.0 0.0.255.255 any range 20 30', 'permit icmp any any echo-reply', 'remark the last line', 'permit tcp any any established');
  assert.deepEqual(list('SHORT'), list('LONG')); assert.equal(list('LONG').length, 5);
  const wrong = at('EDGE-RTR', 'ip access-list extended SHORT', 'permit tcp any any e'); // eq or established
  assert.match(wrong.text, /\^/); assert.equal(list('SHORT').length, 5, 'two words begin like this: nothing is stored');
  at('EDGE-RTR', 'acc 77 per 10.9.9.9 log'); assert.deepEqual(list('77'), [{ action: 'permit', src: { addr: list('77')[0].src.addr, wild: 0 }, log: true }]);
  at('EDGE-RTR', 'ip access-list extended SHORT', 'no per tcp any any est'); assert.equal(list('SHORT').length, 4);
});

test('the list for "?" stands under the heading of its mode and names no command of another', () => {
  // the list of an extended access list as a router printed it: only "default", "dynamic" and "evaluate" are missing here
  const ext = at('EDGE-RTR', 'ip access-list extended T', '?').lines.filter(l => /^\S.*:$|^ {2}\S/.test(l)).map(l => l.trim().split(/ {2,}/)[0]);
  assert.deepEqual(ext, ['Ext Access List configuration commands:', '<1-2147483647>', 'deny', 'exit', 'no', 'permit', 'remark']);
  assert.equal(at('EDGE-RTR', '?').lines[0], 'Configure commands:');
  const r = at('EDGE-RTR', 'interface g0/1', '?');
  assert.equal(r.lines[0], 'Interface configuration commands:'); assert.equal(row(r, 'interface'), undefined); assert.equal(row(r, 'end'), undefined);
  assert.match(r.lines.at(-1), /^trainer: .*"end"/, 'they work all the same, and that is said once');
  assert.doesNotMatch(iosExecute(eng, r.s, '?').lines.map(l => l.text ?? l).join('\n'), /trainer/);
  assert.equal(iosExecute(eng, r.s, 'end').prompt, 'EDGE-RTR#');
});

test('a list of words is never read as what the network says', () => {
  const lines = new Set();
  for (const dev of ['EDGE-RTR', 'ACCESS-SW']) for (const [mode, before] of iosPlaces(eng.s.devices[dev].kind)) {
    const line = [...before.filter(w => !w.startsWith('<')), '?'].join(' '), key = `${dev} ${mode} ${line}`;
    if (lines.has(key)) continue;
    lines.add(key); const s = iosSession(eng.s.devices[dev]); s.mode = mode;
    assert.equal(interpret(line, iosExecute(eng, s, line).lines), undefined, key);
  }
  assert.ok(lines.size > 300, `${lines.size} screens`);
});

test('the guide of a lesson knows an entry again, however short its words are', () => {
  const dev = eng.s.devices['EDGE-RTR'], same = (a, b, mode = 'acl-ext') => sameIosLine(dev, mode, a, b);
  assert.ok(same('per tcp an an eq 443', 'permit tcp any any eq 443')); assert.ok(same('permit tcp any any eq 80', 'permit tcp any any eq www'));
  assert.ok(same('acc 100 per ip an an', 'access-list 100 permit ip any any', 'config'));
  assert.ok(!same('10 per ip any any', 'permit ip any any')); assert.ok(!same('no per ip any any', 'permit ip any any')); assert.ok(!same('acc 101 per ip any any', 'access-list 100 permit ip any any', 'config'));
});

test('Tab completes inside an entry when only one word is left', () => {
  const { s } = at('EDGE-RTR'), tab = l => iosComplete(eng, s, l);
  assert.equal(tab('access-list 100 per'), 'access-list 100 permit ');
  assert.equal(tab('access-list 100 permit tcp an'), 'access-list 100 permit tcp any ');
  assert.equal(tab('access-list 100 permit tcp any any eq ww'), 'access-list 100 permit tcp any any eq www ');
  assert.equal(tab('access-list 100 permit tcp any any e'), null, 'eq or established');
  assert.equal(tab('interface gi'), 'interface gigabitEthernet ', 'what was typed stays, the rest is added as the device writes it');
});

test('a routing MTU that is not simulated is called valid, not wrong', () => {
  assert.match(at('ACCESS-SW', 'system mtu routing 1600').text, /valid IOS but is not simulated/);
  assert.equal(at('ACCESS-SW', 'system mtu routing 1500').text, '', 'the line that the configuration shows');
  assert.match(at('ACCESS-SW', 'no system mtu routing').text, /valid IOS/);
});
