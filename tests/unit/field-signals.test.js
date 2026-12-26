import test from 'node:test';
import assert from 'node:assert/strict';
import { FIELD_MISSIONS, fieldMission } from '../../src/field/index.js';
import { settings, healthy } from '../../src/field/instruments.js';

function inspect(id, patch = {}) {
  const job = fieldMission(id).make(0);
  return job.read({ ...settings(job, 'ref'), ...patch });
}

test('each foundation trace stops at the first failed step, across the bench and all sites', () => {
  for (const m of FIELD_MISSIONS.slice(0, 10)) for (let n = 0; n <= 7; ++n) {
    const job = m.make(n);
    for (const plan of [settings(job), settings(job, 'ref')]) {
      const report = job.read(plan);
      assert.ok(report.follow.length, m.id);
      for (const { name, steps } of report.follow) {
        assert.ok(name && steps.length);
        assert.ok(steps.slice(0, -1).every(s => s.ok));
        assert.ok(steps.every(s => s.from && s.to && s.why && s.label && s.detail && typeof s.ok === 'boolean'));
        if (healthy(report)) assert.ok(steps.at(-1).ok, m.id + ' ' + name);
      }
    }
  }
});

test('a cord on the wrong network still carries traffic, an empty one cannot', () => {
  const { follow } = inspect('F01', {p0: 'Switch Gi2', p1: 'Switch Gi1'});
  assert.deepEqual(follow.map(({steps}) => steps.at(-1).ok), [false, false, true]);
  assert.match(follow[0].steps[2].detail, /Gb/);
  assert.equal(inspect('F01', { p0: 'Console' }).follow[0].steps.at(-1).label, 'Patch lead');
  assert.equal(inspect('F02', { bits: 24 }).follow[1].steps.at(-1).to, '10.60.8.67');
  assert.equal(inspect('F02', { gateway: '10.60.9.1' }).follow[1].steps.at(-1).label, 'Next hop');
});

test('a failed relay has no offer, a bad gateway can arrive in a valid lease', () => {
  const tour = patch => inspect('F03', patch).follow[0].steps;
  assert.deepEqual(tour({ relay: '10.30.10.99' }).map(s => s.label), ['Discover', 'Relay']);
  assert.equal(tour({ first: 5 }).at(-1).label, 'Offer');
  const lease = tour({ option: '10.30.20.254' });
  assert.match(lease.find(s => s.label === 'ACK').detail, /254/);
  assert.equal(lease.at(-1).label, 'Off-site request');
  assert.equal(tour({ last: 15 }).at(-1).label, 'Fleet check');
});

test('direct DNS and a cached browser disagree, and transport errors stop before the application', () => {
  const [dns, browser] = inspect('F04', { flush: 'Keep cached answer' }).follow;
  assert.ok(dns.steps.at(-1).ok);
  assert.ok(!browser.steps.some(s => s.label === 'Fresh query'));
  assert.equal(browser.steps.at(-1).ok, false);
  const stop = patch => inspect('F05', patch).follow[0].steps.at(-1).label;
  assert.equal(stop({protocol: 'UDP'}), 'TCP SYN');
  assert.equal(stop({listener: 443}), 'TCP reply');
  assert.equal(stop({cert: 'old.ops.example'}), 'TLS identity');
  assert.equal(stop({}), 'HTTPS');
});

test('a partial fallback route steals only the lower half, and a cut changes the lookup', () => {
  const pairs = inspect('F08', { match: '10.100.32.0/25' }).follow;
  assert.deepEqual(pairs.map(p => p.steps.at(-1).to), ['Backup', 'Backup', 'OSPF', 'Hub']);
  assert.equal(inspect('F08', {distance: 110}).follow[0].steps.at(-1).label, 'Distance');
  assert.equal(inspect('F07', {data: false}).follow[0].steps.at(-1).label, 'Allowed list');
  assert.equal(inspect('F10', {nd: false}).follow[0].steps.length, 1);
});
