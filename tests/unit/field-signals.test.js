import test from 'node:test';
import assert from 'node:assert/strict';
import { FIELD_MISSIONS, fieldMission } from '../../src/field/index.js';
import { settings, healthy } from '../../src/field/instruments.js';

function inspect(id, patch = {}) {
  const job = fieldMission(id).make(0);
  return job.read({ ...settings(job, 'ref'), ...patch });
}

test('each guided trace stops at the first failed step, across the bench and all sites', () => {
  for (const m of FIELD_MISSIONS) for (let n = 0; n <= 7; ++n) {
    const job = m.make(n);
    const good=settings(job,'ref'), bad=settings(job);
    const changes=job.fields.flatMap(f=>(f.options?.map(([v])=>v) || [f.start]).map(v=>({...good,[f.id]:v})));
    for (const plan of [bad, good,...changes]) {
      const report = job.read(plan);
      const paths=report.follow,label=m.id+' · '+n+' '+JSON.stringify(plan);
      assert.ok(paths.length, label);
      assert.equal(new Set(paths.map(p=>p.name)).size, paths.length, label);
      assert.equal(paths.every(p=>p.steps.at(-1).ok),healthy(report),label);
      if (+m.id.slice(1)>10 && healthy(report)) {
        assert.deepEqual(new Set(paths.flatMap(p=>p.steps.map(s=>s.check).filter(i=>i!=null))),
          new Set(report.tests.map((t,i)=>i)),label);
      }
      for (const { name, steps } of paths) {
        assert.ok(name && steps.length);
        assert.ok(steps.slice(0, -1).every(s => s.ok));
        assert.ok(steps.every(s => s.from && s.to && s.why && s.label && s.detail && typeof s.ok === 'boolean'));
        for(const s of steps) {
          assert.doesNotMatch([s.from,s.to,s.why,s.detail,s.working].join(' '),/undefined|\bNaN\b|\[object Object\]/,label);
          if(s.check!=null){
            assert.equal(s.detail,report.tests[s.check].reading,label);
            assert.equal(s.ok,report.tests[s.check].ok,label);
          }
        }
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

test('a delivered request, correct root or leased address alone need not satisfy a site plan', () => {
  const [page, boundary] = inspect('F05', { dst: '10.61.5.0/24' }).follow;
  assert.ok(page.steps.at(-1).ok);
  assert.equal(boundary.steps.at(-1).ok, false);
  assert.match(boundary.steps.at(-1).detail, /256 addresses/);
  const [normal, cut] = inspect('F08', { match: '10.100.32.0/23' }).follow;
  assert.ok(normal.steps.at(-1).ok);
  assert.equal(cut.steps.at(-1).label, 'Provider scope');
  assert.equal(cut.steps.at(-1).ok, false);
  const [riser, plan] = inspect('F09', { priority: 8192 }).follow;
  assert.ok(riser.steps.at(-1).ok);
  assert.match(plan.steps.at(-1).why, /MAC address/);
  assert.equal(plan.steps.at(-1).ok, false);
  const flags = inspect('F10', { managed: true }).follow[0].steps;
  assert.match(flags.at(-2).detail, /HTTPS 200/);
  assert.equal(flags.at(-1).label, 'Address policy');
  assert.equal(flags.at(-1).ok, false);
  const managed = fieldMission('F10').make(1);
  assert.equal(managed.read({ ...settings(managed, 'ref'), auto: true }).follow[0].steps.at(-1).ok, false);
});

test('the walkthrough uses changed readings and stops each affected check independently', () => {
  const steps = (id, patch) => inspect(id, patch).follow.map(p => p.steps);
  const last = (id, patch) => steps(id, patch)[0].at(-1);
  assert.equal(last('F13', {clean: false}).working, '-4 − 7.4 = -11.4 dBm');
  const radio = steps('F18', {mount: 0, power: 22})[0];
  assert.match(radio[0].detail, /-41 dBm/);
  assert.match(radio[1].detail, /-49 dBm/);
  assert.match(radio.at(-1).working, /F -95/);
  assert.equal(last('F31', {index: 8}).label, 'Poll uplink');
  assert.match(steps('F31')[0][1].detail, /680 Mb\/s/);
  assert.equal(last('F39', {track: false}).working, '102 − 0 = 102');
  assert.equal(last('F41', {ttl: 2}).detail, 'Time exceeded at router 2');
  assert.match(steps('F45', {lease: 5})[1].at(-1).detail, /exhausted/);
  const incidents = steps('F103', {holdB: 'Return to approved service'});
  assert.ok(incidents[0].at(-1).ok);
  assert.equal(incidents[1].at(-1).ok, false);
});
