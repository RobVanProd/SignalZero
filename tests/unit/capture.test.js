// The packet capture may only say what the frames show, and every command it names has to leave something in it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateChallenge, buildHealthy, randomParams, rngFrom } from '../../src/content/challenges.js';
import { cli } from '../../src/content/missions.js';
import { leaseRemark, RECORDED } from '../../src/ui/capture.js';

const frames = r => r.frames.map(f => `${f.proto} ${f.info.split(' - ')[0].replace(/ \(renewing [\d.]+\)$/, ', renewing')}`);
const healthy = seed => buildHealthy(randomParams(rngFrom(seed)));

test('a renewal goes straight to the server, and a server without a DHCP service refuses it', () => {
  const run = cli(generateChallenge(36, { faults: 1 }).eng); // the fault of this ticket: the DHCP service is stopped
  const r = run('DISPATCH-01', 'ipconfig /renew');
  assert.deepEqual(frames(r), ['DHCP DHCP Request, renewing', 'ICMP Destination unreachable (Port unreachable)']);
  assert.equal(r.frames[1].src, r.frames[0].dst);
  assert.equal(leaseRemark(r.frames), `The request went straight to ${r.frames[0].dst}, the server that gave out the lease. That machine is up, but it refused the request.`);
  run('DISPATCH-01', 'ipconfig /release');
  const all = run('DISPATCH-01', 'ipconfig /renew');
  assert.ok(all.frames.every(f => f.dst === '255.255.255.255' && /Discover/.test(f.info)));
  assert.equal(leaseRemark(all.frames), "Only the client's broadcast left its network card: nothing answered.");
});

test('a server that is cut off refuses nothing', () => {
  const eng = healthy(5), run = cli(eng), d = eng.s.devices['CORE-SRV'];
  run('DISPATCH-01', 'ipconfig /renew');
  d.ports[d.nic].adminUp = false;
  eng.mutated('test: CORE-SRV without a link');
  const r = run('DISPATCH-01', 'ipconfig /renew');
  assert.deepEqual(frames(r).slice(0, 1), ['DHCP DHCP Request, renewing']);
  assert.ok(!r.frames.some(f => f.proto === 'ICMP'));
  assert.match(leaseRemark(r.frames), /Nothing answered\.$|nothing answered\.$/);
});

test('once a server has answered there is nothing to remark', () => {
  const run = cli(healthy(5));
  assert.equal(leaseRemark(run('DISPATCH-01', 'ipconfig /renew').frames), '');
  run('DISPATCH-01', 'ipconfig /release');
  const r = run('DISPATCH-01', 'ipconfig /renew');
  assert.deepEqual(r.frames.map(f => f.info.split(' ')[1]), ['Discover', 'Offer', 'Request', 'ACK']);
  assert.equal(leaseRemark(r.frames), '');
  assert.equal(leaseRemark([]), '');
});

test('every command that the empty capture names leaves a path or frames', () => {
  const eng = healthy(5), run = cli(eng), web = 'clinic.ops.example';
  run('EDGE-RTR', 'enable');
  const on = { windows: ['DISPATCH-01', web, `https://${web}/health`], linux: ['CCTV-NVR', web, `http://${web}/`], ios: ['EDGE-RTR', '203.0.113.10'] };
  let n = 0;
  for (const [os, [dev, target, url]] of Object.entries(on)) for (const c of RECORDED[os].split(/, | or /)) {
    const line = c.includes('/') ? c : `${c} ${c === 'curl' ? url : target}`;
    const r = run(dev, line);
    assert.ok(r.frames?.length || r.trace?.fwd?.hops?.length, `${dev}: "${line}" leaves nothing in the capture`);
    n++;
  }
  assert.equal(n, 14);
  assert.ok(run('EDGE-RTR', 'ping 1.2.3.4').trace.fwd, 'a ping that fails shows where it ended');
});
