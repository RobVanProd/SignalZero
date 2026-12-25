// What a console says beside the real output. In Night Shift the trainer is silent, but the simulator is not: a router
// that prints nothing has accepted the command, so "not simulated here" must never be a trainer's remark.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createSession, execute } from '../../src/cli/index.js';
import { NOT_SIMULATED } from '../../src/cli/ios-known.js';
import { buildHealthy, randomParams, rngFrom } from '../../src/content/challenges.js';

const eng = buildHealthy(randomParams(rngFrom(5)));
const last = () => eng.s.events.filter(e => e.type === 'command').at(-1);
const run = (dev, ...lines) => { const s = createSession(eng, dev); let r; for (const l of lines) r = execute(eng, s, l); return r; };
/** What is on the screen where the trainer's notes are off (src/ui/terminal.js). */
const seen = r => (r.lines || []).filter(l => typeof l === 'string' || l.sim).map(l => l.text ?? l);

test('a command that is not simulated says so without the trainer as well', () => {
  const cfg = ['enable', 'configure terminal'];
  for (const [dev, ...lines] of [
    ['EDGE-RTR', 'enable', 'debug ip packet'], ['EDGE-RTR', 'enable', 'show processes'], ['EDGE-RTR', 'enable', 'configure memory'], ['EDGE-RTR', 'enable', 'show ip route | tee x'],
    ['EDGE-RTR', ...cfg, 'interface vlan 10'], ['EDGE-RTR', ...cfg, 'router bgp 65000'], ['EDGE-RTR', ...cfg, 'router ospf 1', 'maximum-paths 2'], ['EDGE-RTR', ...cfg, 'ip nat pool A 1.1.1.1 1.1.1.2 netmask 255.255.255.0'],
    ['DIST-SW-B', ...cfg, 'interface g0/1', 'no switchport mode'], ['DISPATCH-01', 'ipconfig /renew6'], ['DISPATCH-01', 'route add 1.1.1.1 1.1.1.1'], ['CORE-SRV', 'tcpdump -n'],
  ]) assert.ok(seen(run(dev, ...lines)).some(t => /training image|simulator/.test(t)), `${dev}: ${lines.at(-1)}`);
  const all = NOT_SIMULATED.both.exec.map(t => t.replace(/<(\w+)[^>]*>/g, (_, kind) => ({ NUM: '1', IP: '10.42.10.1' }[kind] || 'x')));
  assert.ok(all.length > 30, `${all.length} commands`);
  for (const t of all) assert.ok(seen(run('EDGE-RTR', 'enable', t)).some(x => /^training image: /.test(x)), t);
});

test('the log knows a command without an answer from a refused one', () => {
  const flags = (dev, ...lines) => { run(dev, ...lines); const e = last(); return [e.unknown, !!e.unsimulated]; };
  assert.deepEqual(flags('EDGE-RTR', 'enable', 'show processes'), [false, true]);
  assert.deepEqual(flags('EDGE-RTR', 'enable', 'show processez'), [true, false]);
  assert.deepEqual(flags('EDGE-RTR', 'enable', 'show ip route'), [false, false]);
  assert.deepEqual(flags('EDGE-RTR', 'enable'), [false, false], 'silence is not an answer about the simulator');
  assert.deepEqual(flags('CORE-SRV', 'ethtool eth0'), [false, true]);
  assert.deepEqual(flags('CORE-SRV', 'nmap 10.42.10.1'), [true, false], 'nmap is not installed: the shell refused it');
  assert.deepEqual(flags('CORE-SRV', 'ipconfig'), [true, false]);
  assert.deepEqual(flags('CORE-SRV', 'ping -c 1 10.42.10.1'), [false, false]);
});

test('cmd.exe ends the name of a command at a slash', () => {
  const text = (...l) => run('DISPATCH-01', ...l).lines.map(x => x.text ?? x).join('\n');
  assert.equal(text('ipconfig/all'), text('ipconfig /all'));
  assert.equal(text('ping/n 1 127.0.0.1'), text('ping /n 1 127.0.0.1'));
  assert.equal(text('ipconfig /all | findstr/i dhcp'), text('ipconfig /all | findstr /i dhcp'));
  assert.match(text('http://clinic.ops.example/'), /^'http:' is not recognized/);
  assert.match(text('"ipconfig/all"'), /not recognized/, 'in quotes it is the name of a program');
});
