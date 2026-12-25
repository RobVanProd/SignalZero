// The netplan reader against the real one. docs/lab/out/netplan.json holds what netplan 1.1.2 (Ubuntu 24.04) said about 236
// files: one correct, 75 with a single slip, 160 damaged at random (docs/lab/netplan.mjs asks it again).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseNetplan } from '../../src/engine/parsers/netplan.js';
import { fmtIp, parseIp } from '../../src/engine/ipv4.js';
import { net } from '../../src/content/district.js';
import { buildHealthy, randomParams, rngFrom } from '../../src/content/challenges.js';
import { cli } from '../../src/content/missions.js';
import { saveFile } from '../../src/cli/index.js';

const PATH = '/etc/netplan/01-netcfg.yaml';
const all = JSON.parse(readFileSync(new URL('../../docs/lab/out/netplan.json', import.meta.url), 'utf8')).filter(c => !c.real.crash);
const read = c => parseNetplan(c.text, PATH, 'eth0');

test('netplan: every file is accepted or refused as the real program does, with the same address', () => {
  assert.ok(all.length > 230 && all.filter(c => !c.real.ok).length > 190, String(all.length));
  assert.deepEqual(all.filter(c => read(c).ok !== c.real.ok).map(c => c.name), []);
  for (const c of all.filter(x => x.real.ok)) {
    const r = read(c);
    assert.equal(r.cfg ? `${fmtIp(r.cfg.addr)}/${r.cfg.len}` : null, c.real.address, c.name);
  }
});

test('netplan: the message names the same line and column for every single slip, in the same words', () => {
  const slips = all.filter(c => !c.real.ok && !/^damaged/.test(c.name));
  assert.ok(slips.length >= 45, String(slips.length));
  for (const c of slips) assert.equal(read(c).error.trimEnd(), c.real.say, c.name);
  // files with several faults at once: the first one found is the same in nine of ten
  const wild = all.filter(c => !c.real.ok && /^damaged/.test(c.name));
  const same = wild.filter(c => read(c).error.trimEnd() === c.real.say).length;
  assert.ok(same >= .85 * wild.length, `${same} of ${wild.length}`);
});

test('netplan: a router outside the subnet gives an address without a default route', () => {
  const eng = buildHealthy(randomParams(rngFrom(7))), run = cli(eng), P = eng.s.params;
  const text = run('CLINIC-APP', `cat ${PATH}`).lines.join('\n') + '\n';
  assert.match(run('CLINIC-APP', 'ip route').lines.join('\n'), /^default via/m);
  saveFile(eng, 'CLINIC-APP', PATH, text.replace(`via: ${net(P, 'clinic', 1)}`, 'via: 192.168.77.1'));
  assert.deepEqual(run('CLINIC-APP', 'netplan apply').lines, []);
  const after = run('CLINIC-APP', 'ip route').lines.join('\n');
  assert.doesNotMatch(after, /default/);
  assert.match(after, /dev eth0/);
  saveFile(eng, 'CLINIC-APP', PATH, text);
  run('CLINIC-APP', 'netplan apply');
  assert.equal(fmtIp(eng.s.devices['CLINIC-APP'].ipcfg.static.gw), net(P, 'clinic', 1));
  // a file that is right but says nothing about this port leaves the server alone, and says so
  saveFile(eng, 'CLINIC-APP', PATH, text.replace('eth0:', 'eth1:'));
  assert.match(run('CLINIC-APP', 'netplan apply').lines.map(l => l.text ?? l).join(' '), /no section for eth0 \(it names eth1\)/);
  assert.equal(eng.s.devices['CLINIC-APP'].ipcfg.static.addr, parseIp(net(P, 'clinic', 20)));
});
