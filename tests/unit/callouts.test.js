// Run with node --test tests/unit/callouts.test.js. Set ALL_CALL_SITES=1 to walk every layout.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CALLS } from '../../src/content/callouts.js';
import { CalloutRun, nextCallSite, recordCallout } from '../../src/game/callouts.js';
import { generateChallenge, FAULTS, healthReport } from '../../src/content/challenges.js';
import { patchDisconnect } from '../../src/content/district.js';
import { createSession, execute, saveFile } from '../../src/cli/index.js';
import { LAB_LOGIN } from '../../src/cli/ssh.js';

function operator(number, guided = true, site = 0) {
  const call = CALLS[number - 1], seed = call.seeds[site];
  const ch = generateChallenge(seed, { faults: call.faults.length });
  const eng = ch.eng, run = new CalloutRun(ch, call, guided);
  const sessions = {};
  const send = (host, ...lines) => {
    let reply;
    for (const line of lines) {
      const session = sessions[host] ??= createSession(eng, host);
      run.markBefore();
      reply = execute(eng, session, line);
      run.evaluate('command');
    }
    return reply;
  };
  const wait = seconds => { eng.advance(seconds); return run.evaluate('tick'); };
  const step = () => {
    const s = run.focus();
    assert.ok(s, call.id + ' no guidance before closure');
    const before = eng.s.eventSeq;
    if (run.checking) {
      wait(65);
      assert.ok(!run.checking, call.id + ' did not converge');
      return;
    }
    if (s.where === 'VOIP-PHONE') {
      eng.evaluateFlows();
      const mos = eng.s.flowState.voice?.metric?.mos || 0;
      eng.event({ type: 'voip-test', host: s.where, mos, ok: mos >= 4 });
      run.evaluate('action');
    } else {
      const reply = send(s.where, s.text);
      if (reply.secretNext) send(s.where, LAB_LOGIN.password);
      if (s.path) {
        const file = eng.s.devices[s.host].files[s.path];
        const ip = (area, n) => '10.' + ch.params.site + '.' + ch.params.octets[area] + '.' + n;
        const edit = file.replace('option routers ' + ip('staff', 254), 'option routers ' + ip('staff', 1))
          .replace('via: ' + ip('clinic', 254), 'via: ' + ip('clinic', 1))
          .replace(ip('clinic', 99), ip('clinic', 20)).replace('2026101509', '2026101510');
        assert.ok(edit !== file && s.how.includes(s.path.includes('dhcp') ? ip('staff', 1) : s.path.includes('bind') ? ip('clinic', 20) : ip('clinic', 1)));
        saveFile(eng, s.host, s.path, edit);
        run.evaluate('action');
      }
    }
    const events = eng.s.events.filter(e => e.seq > before);
    assert.ok(events.some(s.match), s.id + ' rejected the recommended action');
    assert.ok(!events.some(e => e.unknown || e.unsimulated), s.id + ' suggested an unavailable command');
    wait(2);
    assert.ok(run.focus()?.id !== s.id, s.id + ' stalled');
  };
  const finish = () => {
    for (let i = 0; i < run.plan.steps.length + 6 && !run.done; i++) step();
    assert.ok(run.done && healthReport(eng).ok, call.id + ' still open');
    return run.result;
  };
  const begin = run.evaluate('action');
  assert.equal(begin.status, 'open');
  return { run, eng, send, wait, step, finish };
}

test('Call desk · one file per distinct fault set, three separate sites per file', () => {
  assert.equal(CALLS.length, 48);
  assert.equal(new Set(CALLS.map(c => c.id)).size, 48);
  assert.equal(new Set(CALLS.map(c => [...c.faults].sort().join('/'))).size, 48);
  assert.equal(new Set(CALLS.flatMap(c => c.seeds)).size, 144);
  assert.deepEqual([1, 2, 3].map(n => CALLS.filter(c => c.faults.length === n).length), [22, 20, 6]);
  for (const f of FAULTS) {
    const cases = CALLS.filter(c => c.faults.includes(f.id));
    assert.ok(cases.some(c => c.faults.length === 1) && cases.some(c => c.faults.length > 1), f.id);
  }
});

test('Call desk · carry out the displayed steps using real simulator events for each case', () => {
  for (let number = 1; number <= CALLS.length; number++) {
    const sites = new Set();
    for (let slot = 0; slot < (process.env.ALL_CALL_SITES === '1' ? 3 : 1); slot++) {
      const actor = operator(number, true, slot);
      const { run } = actor;
      assert.ok(!sites.has(run.ch.params.site));
      sites.add(run.ch.params.site);
      const result = actor.finish();
      assert.ok(result.guided && result.early && !result.independent && !result.unguided);
      assert.ok(run.observations().every(o => o.ok) && run.evidence().every(p => p.ok));
      assert.equal(actor.wait(2).result, result);
    }
  }
});

test('Call desk · a healthy network and a successful unrelated ping do not prove a ward ticket', () => {
  const { eng, run, send, wait } = operator(1, false);
  send('DIST-SW-B', 'enable', 'sh int stat', 'configure terminal', 'interface g0/2', 'no shutdown', 'end');
  wait(4);
  assert.ok(healthReport(eng).ok);
  send('DISPATCH-01', 'ping 10.' + eng.s.params.site + '.' + eng.s.params.octets.clinic + '.20');
  assert.ok(eng.s.events.some(e => e.type === 'ping' && e.ok));
  send('DISPATCH-01', 'curl https://clinic.ops.example/health');
  assert.ok(!run.done);
  send('NURSE-STATION', 'curl https://clinic.ops.example/health');
  assert.ok(run.done && run.result.independent);
});

test('Call desk · a late inspection permits closure and records the missed baseline', () => {
  const { run, send, wait } = operator(1, false);
  send('DIST-SW-B', 'enable', 'configure terminal', 'interface g0/2', 'no shutdown', 'end');
  wait(3);
  send('NURSE-STATION', 'curl https://clinic.ops.example/health');
  assert.ok(!run.done);
  send('DIST-SW-B', 'show interfaces status');
  assert.ok(run.done && !run.result.early && !run.result.independent);
});

test('Call desk · protect the spare riser even if disconnecting it stops the loop', () => {
  const { run, eng, send, wait } = operator(4, false);
  send('ACCESS-SW', 'enable', 'show spanning-tree');
  send('DIST-SW-B', 'enable', 'show spanning-tree');
  assert.ok(patchDisconnect(eng, 'P08').ok);
  wait(65);
  send('NURSE-STATION', 'curl https://clinic.ops.example/health');
  send('STAFF-LAPTOP', 'curl https://clinic.ops.example/health');
  assert.ok(!run.guards[0].ok && !run.done);
});

test('Call desk · changing a healthy configuration invalidates the guest proof and both tests must be fresh', () => {
  const { run, step, send, wait } = operator(15, false);
  for (let n = 0; n < 20 && run.index < run.plan.testsAt; n++) step();
  step();
  assert.deepEqual(run.evidence().map(p => p.ok), [true, false]);
  send('EDGE-RTR', 'end', 'configure terminal', 'interface g0/3', 'description carrier handover', 'end');
  wait(3);
  assert.deepEqual(run.evidence().map(p => p.ok), [false, false]);
  send('GUEST-KIOSK', 'curl https://clinic.ops.example/health');
  assert.ok(!run.done);
  send('GUEST-KIOSK', 'curl -4 https://portal.example.net/health');
  assert.ok(run.done);
});

test('Call desk · a hint can rescue a solo run but it cannot award independent or random credit', () => {
  const { run, finish } = operator(11, false);
  run.requestHelp();
  const result = finish();
  assert.ok(result.guided && !result.independent && !result.unguided && result.hints === 1);
  const progress = { challenges: [], objectives: {} };
  const row = recordCallout(progress, result);
  assert.ok(row.closed && !row.firstSolo);
  assert.deepEqual(progress.challenges, []);
  assert.deepEqual(progress.objectives, {});
});

test('Call desk · the next day and a different layout are both required for delayed credit', () => {
  const c = CALLS[0], p = {}, day = 86400000;
  const write = (seed, completedAt) => recordCallout(p, { call: c.id, seed, completedAt, independent: true });
  const first = nextCallSite(c), row = write(first, 123);
  write(c.seeds[1], 123 + day - 1);
  write(first, 123 + day);
  assert.ok(!row.later);
  const next = nextCallSite(c, p.callouts, 123 + day);
  assert.ok(next !== first);
  write(next, 123 + day + 1);
  assert.ok(row.later && row.later.seed === next);
});

test('Call desk · a detached edge policy cannot trade protection for connectivity', () => {
  const { run, eng, wait } = operator(18, false);
  const wan = eng.s.devices['EDGE-RTR'].ports['Gi0/0'];
  // Set up an incorrectly restored configuration directly in the simulator.
  wan.ipv6.filterIn = null;
  eng.mutated('restored incomplete policy');
  wait(4);
  assert.ok(!run.guards[0].ok);
  assert.ok(!run.done && !run.ready());
  assert.ok(!healthReport(eng).flows.find(flow => flow.id === 'inbound6').ok);
});
