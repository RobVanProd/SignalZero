// What stands behind the words of a command that is only noted (src/cli/ios-behind.js): a slip there is a mistake, a real line is not.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Engine } from '../../src/engine/engine.js';
import { buildDistrict } from '../../src/content/district.js';
import { buildMissionStart } from '../../src/content/missions.js';
import { iosSession, iosExecute, iosComplete, iosCommands, iosMatches } from '../../src/cli/ios.js';
import { BEHIND, variants } from '../../src/cli/ios-behind.js';
import { fill, rowFor } from '../support/ios-lines.js';

const HOST = { router: 'EDGE-RTR', switch: 'ACCESS-SW' }, eng = buildMissionStart(buildDistrict, Engine, 12);
const INTO = { exec: [], config: ['configure terminal'], if: ['configure terminal', 'interface g0/2'], line: ['configure terminal', 'line vty 0 4'], ospf: ['configure terminal', 'router ospf 1'] };
const SECTIONS = { dhcp: 'ip dhcp pool OFFICE', isakmp: 'crypto isakmp policy 10', trans: 'crypto ipsec transform-set SET esp-aes', mst: 'spanning-tree mst configuration', radius: 'radius server R1', tacacs: 'tacacs server T1', rip: 'router rip', eigrp: 'router eigrp 10' };
const at = (kind, ...first) => { const s = iosSession(eng.s.devices[HOST[kind]]); for (const l of ['enable', ...first]) iosExecute(eng, s, l); return s; };
const say = (kind, group, line) => { const r = iosExecute(eng, at(kind, ...(INTO[group] || ['configure terminal', SECTIONS[group]])), line); return r.lines.map(l => l.text ?? l).join('\n'); };
const NOTE = /is valid IOS but is not simulated here/, CARET = /^\s*\^\n% Invalid input detected/;

test('every row stands behind a command that the consoles note', () => {
  const used = new Set();
  for (const kind of ['router', 'switch']) for (const [mode, list] of Object.entries(iosCommands(kind))) for (const c of list) {
    const table = { user: 'exec', 'router-ospf': 'ospf' }[mode] ?? mode.replace('section-', ''), path = c.template.replace(/^no /, '').replace(/ \S+$/, '').replace(/<(\w+):\w+>/g, '<$1>');
    if (c.handler === 'unimpl' && rowFor(kind, table, c.template)) used.add(`${BEHIND[kind][table]?.[path] ? kind : 'both'} ${table} ${path}`);
  }
  const dead = Object.entries(BEHIND).flatMap(([set, tables]) => Object.entries(tables).flatMap(([t, rows]) => Object.keys(rows).map(p => `${set} ${t} ${p}`))).filter(k => !used.has(k));
  assert.deepEqual(dead, []);
});

test('each line of the table gets the note, and with one letter changed in one of its words it is a mistake', () => {
  let lines = 0, slips = 0;
  for (const [set, tables] of Object.entries(BEHIND)) for (const [group, rows] of Object.entries(tables)) for (const kind of set === 'both' ? ['router', 'switch'] : [set]) {
    if (SECTIONS[group] && at(kind, 'configure terminal', SECTIONS[group]).mode !== `section-${group}`) continue; // the device does not have this section: no IPsec on the switch, no MST on the router
    for (const [path, text] of Object.entries(rows)) {
      if (set === 'both' && BEHIND[kind][group]?.[path]) continue; // the device has a row of its own
      if (!(iosCommands(kind)[group === 'ospf' ? 'router-ospf' : INTO[group] ? group : `section-${group}`] || []).some(c => c.handler === 'unimpl' && rowFor(kind, group, c.template) === text)) continue;
      const all = variants(text), every = Math.ceil(all.length / 12), words = v => v.split(' '); // some rows stand for thousands of lines: a dozen of each, spread over them
      for (const v of all.filter((_, i) => i % every === 0)) {
        const line = fill(`${path} ${v}`).trim(), main = iosMatches(kind, group === 'ospf' ? 'router-ospf' : group, line)[0];
        if (main.ok && main.cmd.handler !== 'unimpl') continue; // this one is simulated
        assert.match(say(kind, group, line), NOTE, `${kind}, ${group}: ${line}`); lines++;
        const k = words(v).findIndex(w => /^[a-z][a-z-]{3,}$/.test(w)); // the first keyword of some length
        if (k < 0 || all.some(o => /^<(WORD|LINE)/.test(words(o)[k]) || words(o).slice(0, k).some(x => x.startsWith('<LINE')))) continue; // where a name can stand any word is right
        const wrong = words(v)[k].slice(0, 2) + (words(v)[k][2] === 'q' ? 'j' : 'q') + words(v)[k].slice(3);
        assert.match(say(kind, group, fill(`${path} ${[...words(v).slice(0, k), wrong, ...words(v).slice(k + 1)].join(' ')}`)), CARET, `${kind}, ${group}: "${wrong}" in ${line}`); slips++;
      }
    }
  }
  assert.ok(lines > 1200 && slips > 700, `${lines} lines, ${slips} slips`);
});

test('slips that were called valid IOS until this table stood behind them', () => {
  for (const [kind, group, wrong, right] of [
    ['router', 'config', 'ip ssh verson 2', 'ip ssh version 2'], ['router', 'config', 'ip ssh time-ot 60', 'ip ssh time-out 60'], ['router', 'config', 'snmp-server comunity public ro', 'snmp-server community public ro'],
    ['router', 'config', 'username admin privelege 15 secret X', 'username admin privilege 15 secret X'], ['switch', 'config', 'service password-encription', 'service password-encryption'], ['router', 'config', 'login block-for x attempts 3 within 60', 'login block-for 120 attempts 3 within 60'],
    ['switch', 'if', 'switchport port-security maximun 2', 'switchport port-security maximum 2'], ['switch', 'if', 'switchport port-security violaton shutdown', 'switchport port-security violation shutdown'], ['switch', 'if', 'dot1x pae authentcator', 'dot1x pae authenticator'],
    ['switch', 'if', 'power inline nevr', 'power inline never'], ['router', 'exec', 'show snmp foo', 'show snmp user'], ['router', 'exec', 'debug ip foo', 'debug ip icmp'], ['router', 'config', 'aaa authentication login default grup radius local', 'aaa authentication login default group radius local'],
    ['switch', 'config', 'errdisable recovery cause psecurity-violation', 'errdisable recovery cause psecure-violation'], ['router', 'config', 'logging buffered 100', 'logging buffered 16384'], ['switch', 'exec', 'clear port-security stiky', 'clear port-security sticky'],
    ['router', 'config', 'crypto isakmp polcy 10', 'crypto isakmp policy 10'], ['router', 'if', 'standby 1 priorty 110', 'standby 1 priority 110'], ['switch', 'if', 'standby 1 prempt', 'standby 1 preempt'], ['router', 'dhcp', 'default-router 10.0.0.x', 'default-router 10.0.0.1'],
  ]) {
    assert.match(say(kind, group, wrong), CARET, wrong);
    assert.doesNotMatch(say(kind, group, right), /% /, right);
  }
});

test('"no" takes a setting back without naming its value, and a slip behind it stays one', () => {
  for (const line of ['no ip ssh version', 'no snmp-server community public', 'no username admin', 'no crypto isakmp policy 10', 'no logging buffered', 'no enable secret', 'no banner motd', 'no snmp-server', 'no logging trap']) assert.match(say('router', 'config', line), NOTE, line);
  for (const line of ['no username', 'no service', 'no ip dhcp pool']) assert.match(say('router', 'config', line), /Incomplete command/, `${line}: the device has to be told which one`);
  for (const line of ['no ip ssh verson', 'no snmp-server comunity public']) assert.match(say('router', 'config', line), CARET, line);
});

test('what is not checked is said: the note names the part that is right', () => {
  const said = say('router', 'config', 'snmp-server enable traps and anything behind it');
  assert.match(said, /"snmp-server enable traps" is valid IOS but is not simulated here/);
  assert.match(said, /Whether the rest of the line is right was not checked\./);
  assert.doesNotMatch(say('router', 'config', 'ip ssh version 2'), /was not checked/);
});

test('"default" in front of a setting gives it its first value: valid, but not simulated', () => {
  assert.match(say('router', 'config', 'default logging buffered'), /"default logging buffered" is valid IOS but is not simulated here\. It gives a setting the value it had at first\./);
  assert.match(say('switch', 'if', 'default switchport mode'), NOTE);
  assert.match(say('router', 'config', 'default loging buffered'), CARET);
});

test('what a device takes before "enable" is taken at that prompt', () => {
  const at0 = line => iosExecute(eng, iosSession(eng.s.devices['EDGE-RTR']), line);
  for (const line of ['telnet 10.42.10.2', 'where', 'connect 10.42.10.2', 'ssh -c aes256-cbc 10.42.10.2']) assert.match(at0(line).lines.map(l => l.text ?? l).join('\n'), NOTE, line);
  assert.match(at0('enable 15').prompt, /#$/);
  assert.match(at0('enable 5').prompt, />$/);
  assert.match(at0('debug ip icmp').lines.join('\n'), /Invalid input/);
});

test('a slip in "copy" is the name of a file: the console says what a device would do with it', () => {
  assert.match(say('router', 'exec', 'copy run strat'), /"strat" is no configuration[^]*writes a file of this name to flash:\. The startup configuration stays as it is\./);
  assert.match(say('switch', 'exec', 'copy rnning-config startup-config'), /"rnning-config" is no configuration[^]*There is none\./);
  for (const line of ['copy run tftp:', 'copy tftp flash', 'copy running-config backup.cfg', 'copy start run']) assert.match(say('router', 'exec', line), NOTE, line);
});

test('"?" and Tab offer what can stand there', () => {
  const s = at('router', 'configure terminal'), rows = l => iosExecute(eng, s, `${l}?`).lines.map(x => x.text ?? x).join('\n');
  assert.match(rows('ip ssh '), /^\s+time-out\b[^]*^\s+version\b/m);
  assert.match(rows('ip ssh time-out '), /<1-120>/);
  assert.equal(iosComplete(eng, s, 'ip ssh ver'), 'ip ssh version ');
});
