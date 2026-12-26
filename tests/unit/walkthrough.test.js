import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_FAULTS, generateChallenge, ChallengeRun } from '../../src/content/challenges.js';
import { walkthrough } from '../../src/game/challenge-help.js';
import { observe, repair } from '../duty-repairs.mjs';
import { net } from '../../src/content/district.js';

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
