import test from 'node:test';
import assert from 'node:assert/strict';
import { generateChallenge, ChallengeRun, healthReport, primaryFaults, FAULTS } from '../../src/content/challenges.js';
import { cli } from '../../src/content/faults.js';
import { net } from '../../src/content/district.js';
import { fmtIp } from '../../src/engine/ipv4.js';
import { pollReport } from '../../src/engine/operations.js';
import { saveFile } from '../../src/cli/index.js';
import { configureOps, opsTest } from '../../src/game/operations.js';
import { walkthrough } from '../../src/game/challenge-help.js';
import { repair } from '../duty-repairs.mjs';

test('new faults are selectable by subject while the original bare-seed pool stays intact', () => {
  assert.equal(FAULTS.length,24);
  for (const [id,topic] of [['server-mask','1.7'],['snmp-poll','3.2']]) {
    assert.ok(!FAULTS.some(f => f.id === id));
    for (const key of [topic,'any','auto']) assert.ok(primaryFaults(key,[topic]).some(f => f.id === id));
  }
});

test('each monitoring profile has a live notification path and a different outbound measurement', () => {
  const modes = new Set(), rates = new Set(), alarm = new Set();
  for (const seed of [573,101,115,28]) {
    const ch = generateChallenge(seed,{primary:'snmp-poll'}), {eng,params} = ch;
    const run = new ChallengeRun(ch), {site,port,counter} = eng.s.ops;
    assert.deepEqual(ch.failing,['ops']);
    assert.equal(fmtIp(site.server),net(params,'clinic',10));
    assert.equal(fmtIp(site.router),net(params,'clinic',1));
    assert.equal(eng.s.devices[site.edge].ops.manager,site.server);
    assert.equal(eng.s.devices[site.edge].ops.agent,site.router);
    assert.equal(run.evaluate().status,'open');
    const before = walkthrough(run,0);
    assert.match(before.before,/Trap · UDP 162 · received/);
    assert.equal(opsTest(eng,'trap').ok,true);
    const initial = opsTest(eng,'poll');
    assert.equal(!!initial.samples,port===161);
    assert.equal(initial.ok,port===161 && counter==='ifHCOutOctets');
    modes.add(before.question.choices[before.question.answer]);
    // The M48 campaign answer cannot repair a new policy, even when the
    // manager gets a reply and the operator supplies the measured rate.
    const profile = {port:161,counter:'ifHCOutOctets',threshold:765};
    configureOps(eng,profile);
    assert.equal(run.evaluate().status,'open');
    assert.ok(opsTest(eng,'poll').ok);
    assert.equal(opsTest(eng,'file',pollReport(eng).rate).ok,false);
    profile.threshold = site.contract*85/100;
    configureOps(eng,profile);
    assert.equal(run.evaluate().status,'verify');
    assert.ok(!opsTest(eng,'file',pollReport(eng).rate).ok,'stale sample');
    assert.deepEqual(run.evidence().map(t=>t.ok),[false,false,false]);
    const {samples:[a,b]} = opsTest(eng,'poll');
    const rate = (b-a)*8/60/1e6;
    assert.ok(b-a > 2**32 && rate < site.contract);
    assert.ok(!opsTest(eng,'file',800).ok);
    const filing = opsTest(eng,'file',rate);
    assert.ok(filing.ok);
    assert.match(filing.value,rate>=profile.threshold ? /high utilization/ : /below threshold/);
    assert.ok(before.adjustment.includes('File '+rate+' Mb/s'));
    assert.ok(before.after.includes('alarm at '+profile.threshold+' Mb/s'));
    assert.equal(run.evaluate().status,'verify');
    assert.deepEqual(run.evidence().map(t=>t.ok),[true,true,false]);
    assert.ok(opsTest(eng,'trap').ok);
    assert.equal(run.evaluate().status,'won');
    rates.add(rate);
    alarm.add(rate>=profile.threshold);
  }
  assert.equal(modes.size,4);
  assert.equal(rates.size,4);
  assert.equal(alarm.size,2);
});

test('a local application works while the server treats staff as on-link, and a one-host workaround cannot close it', () => {
  const ch = generateChallenge(115,{primary:'server-mask'}), {eng,params} = ch;
  const app = 'CLINIC-APP', staff = 'STAFF-LAPTOP', file = '/etc/netplan/01-netcfg.yaml';
  const run = new ChallengeRun(ch), cmd = cli(eng), desk = fmtIp(eng.s.clinicPlan.staff);
  const route = 'ip route get '+desk, page = 'curl https://clinic.ops.example/health';
  const gateway = net(params,'clinic',1), server = eng.s.devices[app], original = server.files[file];
  assert.equal(run.evaluate().status,'open');
  assert.equal(eng.s.flowState.clinic.ok,true);
  assert.equal(eng.s.flowState.staff.ok,false);
  const example = walkthrough(run,0);
  assert.ok(example.instrument.includes(route));
  assert.ok(example.before.includes(desk+' dev eth0'));
  assert.ok(example.after.includes(desk+' via '+gateway));
  assert.ok(example.instructions[0].lines.some(l=>l.startsWith('+ ') && l.includes('/24')));
  assert.ok(cmd(app,'ip route').lines.some(l=>l.startsWith('default via '+gateway)));
  cmd(app,'ip route add '+desk+'/32 via '+gateway,route);
  eng.advance(2);
  assert.ok(!healthReport(eng).ok && eng.s.flowState.staff.ok);
  assert.equal(run.evaluate().status,'open');
  cmd(app,'ip route del '+desk+'/32');
  const fixed = original.replace('/16','/24');
  saveFile(eng,app,file,fixed);
  assert.equal(run.evaluate().status,'open','saved but not applied');
  cmd(app,'netplan apply');
  assert.equal(run.evaluate().status,'verify');
  assert.ok(run.evidence().every(x=>!x.ok),'the workaround reading cannot count');
  cmd(app,route);
  assert.deepEqual(run.evidence().map(x=>x.ok),[true,false]);
  saveFile(eng,app,file,original);
  assert.equal(run.evaluate().status,'open','active but wrong on disk');
  saveFile(eng,app,file,fixed);
  assert.equal(run.evaluate().status,'verify');
  cmd('DISPATCH-01',page);
  cmd(app,'ip route get '+net(params,'clinic',10));
  assert.ok(run.evidence().every(x=>!x.ok));
  cmd(staff,page);
  assert.equal(run.evaluate().status,'verify');
  cmd(app,route);
  assert.equal(run.evaluate().status,'won');
});

test('a combined server and client fault still requires a return route observation and an application result', () => {
  const ch = generateChallenge(212,{primary:'server-mask',faults:2});
  assert.deepEqual(ch.faults.map(f=>f.id),['server-mask','dhcp-bad-router']);
  const run = new ChallengeRun(ch), cmd = cli(ch.eng);
  repair(ch.eng,ch.faults[0]);
  ch.eng.advance(3);
  assert.equal(run.evaluate().status,'open');
  repair(ch.eng,ch.faults[1]);
  ch.eng.advance(3);
  assert.equal(run.evaluate().status,'verify');
  assert.deepEqual(run.checks.map(t=>t.device),['CLINIC-APP','STAFF-LAPTOP']);
  for(const check of run.checks) cmd(check.device,check.line);
  assert.equal(run.evaluate().status,'won');
});
