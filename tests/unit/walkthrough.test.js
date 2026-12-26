import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_FAULTS, generateChallenge, ChallengeRun } from '../../src/content/challenges.js';
import { walkthrough } from '../../src/game/challenge-help.js';
import { observe, repair } from '../duty-repairs.mjs';
import { net } from '../../src/content/district.js';
import { readingQuestion } from '../../src/content/shift-questions.js';

test('every duty engineer reading changes on isolated copies without leaving events or changing live service', () => {
  for (const {id} of ALL_FAULTS) {
    const ch = generateChallenge(589,{primary:id,faults:2});
    const run = new ChallengeRun(ch);
    const start = JSON.stringify(ch.eng.s);
    const i = ch.faults.findIndex(f=>f.id===id);
    const v = walkthrough(run,i);
    assert.ok(v.before && v.after && v.before!==v.after,id);
    assert.doesNotMatch(JSON.stringify(v),/invalid input|undefined|\*{8}|\bNaN\b/i);
    assert.ok(v.prompt.length>35 && v.instrument.length>4,id);
    const q=v.question;
    assert.equal(q.choices.length,2,id);
    assert.notEqual(q.choices[0],q.choices[1],id);
    assert.ok(q.choices[q.answer] && q.why.length>50,id);
    assert.ok(v.adjustment?.length>20 || v.instructions.length,id);
    assert.deepEqual(v.verify,run.evidence().map(t=>t.label));
    assert.ok(start===JSON.stringify(ch.eng.s));
    assert.equal(run.hints,0);
    assert.equal(run.evaluate().status,'open');
    assert.ok(run.evidence().every(t=>!t.ok));
  }
});

test('walkthrough keeps the starting addresses after changes, costs one hint, and retains method hints', () => {
  const ch = generateChallenge(301,{primary:'dns-stale'});
  const run = new ChallengeRun(ch);
  const original = walkthrough(run,0);
  assert.ok(original.before.includes(net(ch.params,'clinic',99)));
  assert.ok(original.after.includes(net(ch.params,'clinic',20)));
  assert.ok(original.instructions[0].edit);
  assert.ok(original.instructions[0].lines.some(t=>t.startsWith('+ clinic') && t.includes(net(ch.params,'clinic',20))));
  assert.ok(run.useWalkthrough());
  assert.equal(run.useWalkthrough(),false);
  assert.equal(run.hints,1);
  assert.equal(run.methodHints,0);
  assert.match(run.hint(),/nslookup/);
  assert.equal(run.hints,2);
  assert.equal(run.methodHints,1);
  repair(ch.eng,ch.faults[0]);
  ch.eng.advance(3);
  assert.equal(run.evaluate().status,'verify');
  assert.deepEqual(walkthrough(run,0),original);
  assert.equal(run.evaluate().status,'verify');
  for(const c of run.checks) observe(ch.eng,[c.device,c.line]);
  assert.equal(run.evaluate().status,'won');
  assert.equal(run.result.unguided,false);
  assert.equal(run.result.hints,2);
});

test('a report review cannot retroactively charge a hint or mix in player command history',()=>{
  const ch=generateChallenge(19,{primary:'port-shut'});
  const run=new ChallengeRun(ch);
  repair(ch.eng,ch.faults[0]);
  observe(ch.eng,['DIST-SW-B','something-I-typed']);
  ch.eng.advance(3);
  assert.equal(run.evaluate().status,'verify');
  for(const c of run.checks) observe(ch.eng,[c.device,c.line]);
  assert.equal(run.evaluate().status,'won');
  assert.equal(run.useWalkthrough(),false);
  assert.doesNotMatch(JSON.stringify(walkthrough(run,0)),/something-I-typed/);
  assert.equal(run.hints,0);
  assert.equal(run.result.unguided,true);
});

test('a scope change that restarts the DHCP server cannot double as a separate server outage', () => {
  const ch=generateChallenge(760099,{primary:'dhcp-stopped',faults:2});
  assert.equal(ch.faults.length,2);
  assert.ok(ch.faults.some(f=>f.id==='dhcp-stopped'));
  assert.ok(!ch.faults.some(f=>f.id==='dhcp-bad-router'));
  const run = new ChallengeRun(ch);
  const reading = walkthrough(run,ch.faults.findIndex(f=>f.id==='dhcp-stopped'));
  assert.match(reading.before,/inactive/);
  assert.match(reading.after,/active \(running\)/);
});

test('the engineer distinguishes an unpowered phone from a port disabled in software',()=>{
  const {eng,faults:[f]}=generateChallenge(15,{primary:'handset'});
  const port=eng.s.devices['DIST-SW-B'].ports['Gi0/6'];
  for(const [adminUp,poeOff,match] of [
    [true,true,/policy first/i],
    [false,false,/auto allows/i],
    [false,true,/both settings/i],
  ]){
    Object.assign(port,{adminUp,poeOff});
    const first=readingQuestion(eng,f,12);
    const next=readingQuestion(eng,f,13);
    assert.match(first.why,match);
    assert.notEqual(first.answer,next.answer,'the correct choice need not come first');
    assert.equal(first.choices[first.answer],next.choices[next.answer]);
  }
});

test('the same installed head count and a viable failover are different conclusions',()=>{
  const {eng,faults:[f]}=generateChallenge(27,{primary:'zone-reserve'});
  const cfg=eng.s.cloud.config;
  for(const [east,west,match] of [
    [1,6,/90 requests/],[4,4,/360 requests/],[2,2,/180 requests/],[5,0,/is 0 requests/],
  ]){
    Object.assign(cfg,{east,west});
    const q=readingQuestion(eng,f,101);
    assert.match(q.why,match);
    assert.match(q.choices[q.answer],east===4?/too high/:/cannot carry/);
  }
});

test('DNS feedback names the planned server for this site and costs no extra hint',()=>{
  const ch=generateChallenge(535,{primary:'dns-stale',faults:2});
  const run=new ChallengeRun(ch);
  run.useWalkthrough();
  const first=walkthrough(run,0);
  const second=walkthrough(run,0);
  assert.deepEqual(first.question,second.question);
  assert.ok(first.question.why.includes(net(ch.params,'clinic',20)));
  assert.ok(first.after.includes(net(ch.params,'clinic',20)));
  assert.ok(first.before.includes(net(ch.params,'clinic',99)));
  assert.equal(run.hints,1);
  assert.equal(run.evidence().some(c=>c.ok),false);
});
