import test from 'node:test';
import assert from 'node:assert/strict';
import { cli } from '../../src/content/faults.js';
import { ChallengeRun, ALL_FAULTS as FAULTS, generateChallenge, healthReport } from '../../src/content/challenges.js';
import { proofFor } from '../../src/content/challenge-proof.js';
import { REVIEWS } from '../../src/content/challenge-review.js';
import { fieldMission } from '../../src/field/index.js';
import { deployRadio, shiftRadio } from '../../src/game/wlan.js';

function fix(ch) {
  for (const f of ch.faults) FAULTS.find(x => x.id === f.id).fix(ch.eng, f.ctx);
  ch.eng.advance(3);
  assert.ok(healthReport(ch.eng).ok);
}
const kiosk = 'GUEST-KIOSK';
const portal = 'curl https://portal.example.net/';

test('each randomized fault closes with a reason and a working follow-up exercise', () => {
  assert.deepEqual(Object.keys(REVIEWS).sort(), FAULTS.map(f => f.id).sort());
  for (const [field, reason] of Object.values(REVIEWS)) {
    assert.ok(fieldMission(field));
    assert.ok(reason.length > 60);
  }
});

test('wireless tickets vary the channel plan and protect modern clients when a legacy kiosk works', () => {
  const clear = new Set();
  for (let site = 16; site < 30; site++) {
    const cell = shiftRadio({ site });
    clear.add(cell.config.channel);
    assert.ok(cell.nearby.every(n => n.channel !== cell.config.channel));
  }
  assert.deepEqual(clear, new Set([1, 6, 11]));
  const ch = generateChallenge(10);
  const eng = ch.eng;
  assert.equal(ch.faults[0].id, 'wifi-profile');
  assert.equal(eng.s.wlan.previous, null);
  const run = new ChallengeRun(ch);
  assert.equal(run.evaluate().status, 'open');
  deployRadio(eng, { ...eng.s.wlan.config, ssid: 'HMN-Guest', mode: 'WPA2' });
  eng.advance(4);
  assert.ok(eng.s.flowState.guest.ok);
  assert.equal(run.evaluate().status, 'open');
  assert.match(run.hint(), /netsh wlan/);
  fix(ch);
  assert.equal(run.evaluate().status, 'verify');
  cli(eng)(kiosk, portal);
  assert.equal(run.evaluate('command').result.unguided, false);
});

test('two independent repairs require two fresh user tests and a later deployment invalidates an old test', () => {
  const ch = generateChallenge(10, { faults: 2 });
  assert.deepEqual(ch.groups, [['guest'], ['staff']]);
  const eng = ch.eng;
  const run = new ChallengeRun(ch);
  assert.equal(run.evaluate().status, 'open');
  fix(ch);
  assert.equal(run.evaluate().status, 'verify');
  const checks = () => run.evidence().map(e => e.ok);
  const send = cli(eng);
  const act = (dev, cmd) => { run.markBefore(); send(dev, cmd); return run.evaluate('command').status; };
  assert.equal(act(kiosk, 'ping 203.0.113.80'), 'verify');
  assert.equal(act('DISPATCH-01', 'curl https://clinic.ops.example/health'), 'verify');
  assert.deepEqual(checks(), [false, false]);
  assert.equal(act(kiosk, portal), 'verify');
  assert.deepEqual(checks(), [true, false]);
  send('ACCESS-SW', 'enable', 'configure terminal', 'interface g0/3', 'description Newly documented', 'end');
  assert.equal(act('STAFF-LAPTOP', 'curl https://clinic.ops.example/health'), 'verify');
  assert.deepEqual(checks(), [false, true]);
  assert.equal(act(kiosk, portal), 'won');
  assert.deepEqual(checks(), [true, true]);
});

test('every monitored user check names a real endpoint and accepts its successful observation', () => {
  const ch = generateChallenge(1);
  fix(ch);
  const { eng } = ch;
  assert.equal(proofFor(eng, [['guest'], ['guest']]).length, 1);
  assert.equal(proofFor(eng, [['clinic','guest'], ['clinic']]).length, 2);
  assert.deepEqual(proofFor(eng, [[], ['clinic']]), []);
  const send = cli(eng);
  for (const id of ['clinic','guest','nurse','staff','backup','branch','branch-share','ipv6','voice','cams']) {
    const [check] = proofFor(eng, [[id]]);
    const seq = eng.s.eventSeq;
    if (id === 'voice') eng.event({ type: 'voip-test', host: 'VOIP-PHONE', mos: eng.s.flowState.voice.metric.mos });
    else if (id === 'cams') eng.event({ type: 'view', what: 'cctv', live: eng.s.flowState.cams.metric.reach });
    else send(check.device, check.line);
    assert.ok(eng.s.events.some(e => e.seq > seq && check.match(e)), check.label);
  }
});

test('IPv4 route proof checks the IPv4 path even if external DNS also stopped the IPv6 backup', () => {
  const ch = generateChallenge(384,{primary:'default-route'});
  const run = new ChallengeRun(ch);
  assert.ok(ch.failing.includes('backup'));
  assert.equal(run.evaluate().status,'open');
  fix(ch);
  assert.equal(run.evaluate().status,'verify');
  const [check] = run.checks;
  assert.equal(check.device,kiosk);
  assert.equal(check.line,'curl -4 https://portal.example.net/');
  assert.equal(check.match({ type:'http',host:kiosk,ok:true,status:200,family:6,url:portal.split(' ')[1] }),false);
  cli(ch.eng)('CORE-SRV','curl -6 https://backup6.example.net/health');
  assert.equal(run.evaluate('command').status,'verify');
  cli(ch.eng)(kiosk,check.line);
  assert.equal(run.evaluate('command').status,'won');
});

for (const id of ['nat-inside-missing','duplex']) test(id+' gets a real phone retest after the repair', () => {
  const ch = generateChallenge(81,{primary:id});
  const run = new ChallengeRun(ch);
  assert.equal(run.evaluate().status,'open');
  assert.equal(run.checks[0].device,'VOIP-PHONE');
  fix(ch);
  assert.equal(run.evaluate().status,'verify');
  const call = mos => ch.eng.event({type:'voip-test',host:'VOIP-PHONE',mos});
  call(3.5);
  assert.equal(run.evaluate().status,'verify');
  call(ch.eng.s.flowState.voice.metric.mos);
  assert.equal(run.evaluate().status,'won');
});

test('one IPv4 portal visit cannot fill two proof slots on a DNS filter and route ticket', () => {
  const ch = generateChallenge(366877,{primary:'default-route',faults:2});
  assert.deepEqual(ch.faults.map(f=>f.id),['default-route','acl-dns']);
  const run = new ChallengeRun(ch);
  assert.deepEqual(run.checks.map(t=>t.device),[kiosk,'VOIP-PHONE']);
  fix(ch);
  assert.equal(run.evaluate().status,'verify');
  cli(ch.eng)(kiosk,'curl -4 https://portal.example.net/');
  assert.equal(run.evaluate('command').status,'verify');
  assert.deepEqual(run.evidence().map(t=>t.ok),[true,false]);
  ch.eng.event({type:'voip-test',host:'VOIP-PHONE',mos:ch.eng.s.flowState.voice.metric.mos});
  assert.equal(run.evaluate('action').status,'won');
});
