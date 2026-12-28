import test from 'node:test';
import assert from 'node:assert/strict';
import { Engine } from '../../src/engine/engine.js';
import { EDGE,CORE,SERVER,ROUTER,LEVELS,clockReport,logReport,pollReport,traffic } from '../../src/engine/operations.js';
import { configureOps,opsTest,configDiff,startupDrill } from '../../src/game/operations.js';
import { Campaign,restoreShift } from '../../src/game/campaign.js';
import { MISSIONS,buildMissionStart } from '../../src/content/missions.js';
import { buildDistrict } from '../../src/content/district.js';
import { cli } from '../../src/content/faults.js';

const startAt = MISSIONS.findIndex(m => m.id === 'M46');
const saved = buildMissionStart(buildDistrict,Engine,startAt).snapshot();
const read = r => r.lines.map(l=>l.text??l).join('\n');
function start(phase) {
  const e = new Engine(structuredClone(saved)), c = new Campaign(e);
  c.begin(startAt+phase);
  assert.equal(c.evaluate().status,'open');
  const run = cli(e);
  const cmd = (dev,...lines) => read(run(dev,...lines));
  const check = () => {
    e.evaluateFlows({record:false});
    return c.evaluate().status;
  };
  cmd(EDGE,'enable');
  return { e,c,cmd,check,o:e.s.ops,conf:(...lines)=>cmd(EDGE,'conf t',...lines,'end') };
}

test('time, transport and the approved source are separate checks. A clock correction preserves the old timestamp', () => {
  const {e,c,cmd,conf,check} = start(0);
  assert.match(cmd(EDGE,'sh ntp ass'),/10\.42\.10\.12.*16.*0/);
  assert.match(cmd(EDGE,'show clock'),/^\*/);
  assert.match(cmd(CORE,'ss -ulnp'),/0\.0\.0\.0:123.*chronyd/);
  const before = e.s.devices[EDGE].logging.at(-1).text;
  assert.equal(clockReport(e).offset,300);
  assert.equal(opsTest(e,'marker').ok,false);
  conf('ntp server 10.42.10.10');
  assert.equal(check(),'open');
  assert.match(cmd(EDGE,'sh ntp ass'),/\*~\s+10\.42\.10\.10/);
  assert.doesNotMatch(cmd(EDGE,'show clock'),/^\*/);
  conf('no ntp server 10.42.10.12');
  assert.equal(check(),'verify');
  assert.match(cmd(EDGE,'show ntp status'),/synchronized, stratum 3/);
  assert.match(cmd(EDGE,'sh log'), /Maintenance marker/);
  assert.ok(e.s.devices[EDGE].logging.some(l=>l.text===before));
  assert.equal(c.evidenceStatus()[0].ok,true);
  cmd(CORE,'systemctl stop chrony');
  assert.equal(check(),'open');
  assert.equal(c.evidenceStatus()[0].ok,false);
  assert.equal(clockReport(e).synced,false);
  cmd(CORE,'systemctl start chrony');
  assert.equal(check(),'verify');
  assert.equal(opsTest(e,'marker').ok,true);
  assert.match(cmd(CORE,'journalctl -u rsyslog -n 1'),/Time marker/);
  cmd(EDGE,'show ntp status');
  assert.equal(check(),'won');
});

test('syslog threshold is inclusive. Need both markers in the current remote journal, not just a local log line', () => {
  const {e,c,cmd,conf,check} = start(1);
  assert.match(cmd(EDGE,'show log'),/level errors[\s\S]+10\.42\.10\.12/);
  conf('logging host 10.42.10.10','logging trap notifications');
  assert.equal(logReport(e).reached,true);
  assert.equal(check(),'open');
  conf('no logging host 10.42.10.12');
  for (let level=0;level<8;level++) {
    conf('logging trap ' + (level % 2 ? LEVELS[level] : level));
    assert.equal(logReport(e).level,level);
    const series = opsTest(e,'series');
    assert.deepEqual(series.shots,[4,5,6].filter(k => k <= level));
    assert.equal(series.ok,level===5);
  }
  conf('logging trap notifications');
  assert.equal(check(),'verify');
  cmd(CORE,'journalctl -u rsyslog');
  assert.ok(c.evidenceStatus().every(x=>!x.ok));
  const shot = opsTest(e,'series');
  assert.ok(shot.ok);
  assert.match(cmd(EDGE,'show logging'),new RegExp(shot.id+'-6'));
  cmd(CORE,'journalctl -u rsyslog -n 1');
  assert.equal(check(),'verify');
  cmd(CORE,'systemctl stop rsyslog');
  assert.equal(check(),'open');
  assert.deepEqual(opsTest(e,'series').shots,[]);
  cmd(CORE,'systemctl start rsyslog');
  assert.equal(check(),'verify');
  const id = opsTest(e,'series').id;
  const read = cmd(CORE,'journalctl -u rsyslog -n 6');
  for (const suffix of [4,5]) assert.ok(read.includes(id+'-'+suffix));
  assert.ok(!read.includes(id+'-6'));
  assert.equal(check(),'won');
});

test('SNMP manager needs the agent, the right directional counter and the trap listener. Gates survive reload, reset on edit', () => {
  const {e,c,cmd,o,check} = start(2);
  const poll = {port:161,threshold:765,counter:'ifHCOutOctets'};
  assert.equal(pollReport(e).answered,false);
  assert.ok(opsTest(e,'trap').ok);
  assert.notEqual(e.probe({from:'DISPATCH-01',dst:ROUTER,proto:'udp',dport:161}).kind,'udp-reply');
  for (const bad of [{port:123},{threshold:0},{threshold:1.5},{counter:'constructor'},{counter:undefined}])
    assert.ok(!configureOps(e,{...poll,...bad}));
  assert.ok(configureOps(e,{...poll,counter:'ifOutOctets'}));
  const snapshot = e.snapshot();
  const narrow = pollReport(e);
  assert.deepEqual(e.snapshot(),snapshot);
  assert.ok(narrow.answered && !narrow.ok);
  assert.equal(narrow.samples[1]-narrow.samples[0],6e9 - 2 * 2 ** 32);
  assert.ok(configureOps(e,{...poll,counter:'ifHCInOctets'}));
  assert.equal(pollReport(e).rate,120);
  assert.equal(check(),'open');
  assert.ok(configureOps(e,poll));
  const p = pollReport(e);
  assert.ok(p.ok);
  assert.equal(p.samples[1]-p.samples[0],6e9);
  assert.equal(check(),'verify');
  assert.equal(opsTest(e,'file',800).ok,false);
  const first = opsTest(e,'poll');
  assert.ok(first.ok);
  assert.equal(opsTest(e,'file',100).ok,false);
  assert.equal(opsTest(e,'file',800).ok,true);
  const restored = restoreShift({s:e.snapshot(),camp:structuredClone(c.st)});
  assert.deepEqual(restored.eng.s.ops.readings.poll.samples,first.samples);
  assert.ok(opsTest(restored.eng,'trap').ok);
  assert.equal(new Campaign(restored.eng,restored.camp).evaluate().status,'won');
  cmd(CORE,'systemctl stop snmptrapd');
  assert.ok(pollReport(e).answered && !pollReport(e).traps);
  assert.equal(check(),'open');
  assert.ok(!opsTest(e,'trap').ok);
  cmd(CORE,'systemctl start snmptrapd');
  assert.equal(check(),'verify');
  assert.equal(opsTest(e,'file',800).ok,false);
  assert.equal(o.threshold,765);
  const allowed = e.s.devices[EDGE].ops;
  assert.equal(allowed.manager,SERVER);
});

test('live counters, accelerated poll and interface rates share one workload. Console clear keeps the SNMP total', () => {
  const {e,cmd} = start(2);
  configureOps(e,{port:161,threshold:765,counter:'ifHCOutOctets'});
  const firstPair = pollReport(e).samples;
  assert.match(cmd(EDGE,'show interfaces g0/0'),/output rate 800000000 bits/);
  e.advance(60);
  assert.equal(pollReport(e).samples[0],firstPair[1]);
  cmd(EDGE,'clear counters g0/0'); cmd(EDGE,'');
  assert.match(cmd(EDGE,'show interfaces g0/0'),/0 packets output, 0 bytes/);
  assert.equal(pollReport(e).samples[0],firstPair[1]);
  e.advance(1);
  assert.match(cmd(EDGE,'show interfaces g0/0'),/100000 packets output, 100000000 bytes/);
  assert.equal(pollReport(e).samples[0]-firstPair[1],1e8);
});

test('an archive ceiling must preserve clinical flows, hit the deadline and leave capacity. It changes real call quality', () => {
  const {e,c,o,check} = start(3);
  const before = e.s.flowState.voice.metric;
  assert.ok(before.jitter > 30 && before.mos < 4);
  assert.equal(traffic(o).output,1080);
  assert.ok(!configureOps(e,{shaper:'K',ceiling:0}));
  assert.ok(!configureOps(e,{shaper:'__proto__',ceiling:500}));
  for (const [shaper,ceiling,ok] of [['B',1,false],['R',1,false],['K',499,false],['K',500,true],['K',611,false],['K',610,true]]) {
    assert.ok(configureOps(e,{shaper,ceiling}));
    assert.equal(traffic(o).ok,ok,shaper+' '+ceiling);
    assert.equal(check(),ok?'verify':'open');
    assert.equal(opsTest(e,'copy').ok,ok);
  }
  assert.ok(e.s.flowState.voice.metric.mos >= 4);
  assert.ok(c.evidenceStatus()[0].ok);
  assert.ok(configureOps(e,{shaper:'K',ceiling:580}));
  assert.equal(check(),'verify');
  assert.equal(c.evidenceStatus()[0].ok,false);
  e.event({type:'voip-test',mos:e.s.flowState.voice.metric.mos});
  assert.equal(check(),'verify');
  opsTest(e,'copy');
  assert.equal(check(),'won');
});

test('startup rehearsal reloads saved management, checks live policy and does not change the actual district', () => {
  const {e,cmd,conf,check} = start(4);
  assert.equal(configDiff(e).matches,true);
  assert.equal(configDiff(e).ok,false);
  conf('no ntp server 10.42.10.12','ntp server 10.42.10.10','logging trap notifications');
  assert.equal(check(),'open');
  assert.ok(e.s.flowState.ops.ok);
  assert.equal(configDiff(e).matches,false);
  const before = e.snapshot();
  const first = startupDrill(e);
  assert.ok(!first.ok && !first.clock && !first.logs);
  assert.deepEqual(e.snapshot(),before);
  assert.match(cmd(EDGE,'show startup-config | include ntp|logging'),/10\.42\.10\.12[\s\S]+logging trap debugging/);
  cmd(EDGE,'write memory');
  assert.equal(check(),'verify');
  assert.ok(opsTest(e,'rehearse').ok);
  conf('int g0/0','description replacement');
  assert.equal(check(),'open');
  assert.ok(!startupDrill(e).ok);
  cmd(EDGE,'copy running-config startup-config');
  assert.equal(check(),'open','the question for the file name stands open');
  cmd(EDGE,'');
  assert.equal(check(),'verify');
  assert.ok(opsTest(e,'rehearse').ok);
  assert.match(cmd(EDGE,'show startup-config | include ntp|logging'),/10\.42\.10\.10[\s\S]+logging trap notifications/);
  assert.equal(check(),'won');
});
