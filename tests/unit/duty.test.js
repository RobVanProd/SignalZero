import test from 'node:test';
import assert from 'node:assert/strict';
import { Engine } from '../../src/engine/engine.js';
import { ALL_FAULTS, CHALLENGE_TOPICS, generateChallenge, ChallengeRun,healthReport } from '../../src/content/challenges.js';
import { DUTY_FAULTS } from '../../src/content/duty-faults.js';
import { OBJECTIVES } from '../../src/content/objectives.js';
import { observe,repair,measurements } from '../duty-repairs.mjs';

function accept(ch,hint=false) {
  const {eng} = ch;
  const run = new ChallengeRun(ch);
  assert.equal(run.evaluate().status,'open');
  if (hint) assert.ok(run.hint().length > 25);
  const checks = measurements(ch);
  // A measurement taken before the change cannot close the ticket.
  observe(eng,checks[0]);
  assert.equal(run.evaluate('command').status,'open');
  for(const [i,f] of ch.faults.entries()) {
    if(ch.faults.length > 1) {
      const copy = new Engine(eng.snapshot());
      repair(copy,f);
      copy.advance(3);
      assert.equal(healthReport(copy).ok,false,f.id+' alone solved both faults');
      assert.ok(ch.groups[i].length>0);
    }
  }
  for(const f of ch.faults) repair(eng,f);
  eng.advance(3);
  assert.equal(run.evaluate().status,'verify');
  assert.ok(run.evidence().every(row=>!row.ok));
  for(const [i,trial] of checks.entries()) {
    run.markBefore();
    observe(eng,trial);
    run.evaluate('command');
    assert.ok(run.evidence()[i].ok,run.evidence()[i].label);
  }
  for(const check of run.checks.slice(checks.length)) {
    run.markBefore();
    observe(eng,[check.device,check.line]);
    run.evaluate('command');
  }
  assert.equal(run.evaluate().status,'won',JSON.stringify(run.evidence()));
  assert.equal(run.result.unguided,!hint);
}
for(const {id} of DUTY_FAULTS) test('after hours · ' + id + ' alone and alongside a separate outage', () => {
  for (const seed of [115,212,478,573]) {
    const faults=seed===212 || seed===478 ? 2:1;
    const ch=generateChallenge(seed,{primary:id,faults});
    assert.equal(ch.faults.length,faults);
    assert.equal(ch.faults[0].id,id);
    assert.ok(ch.ticket.every(t=>typeof t === 'string' && t.length > 10));
    assert.ok(ch.ticket.length>0);
    accept(ch,seed===478);
  }
});

test('every Network+ heading can be targeted with a single or two-fault ticket', () => {
  assert.ok(generateChallenge(101,{topic:'auto',focus:['5.1']}).objectives.includes('5.1'));
  assert.equal(ALL_FAULTS.length,40);
  assert.deepEqual(new Set(OBJECTIVES.map(o=>o.id)),CHALLENGE_TOPICS);
  for(const n of [1,2]) for(const {id} of OBJECTIVES) {
    const ch=generateChallenge(801,{topic:id,faults:n});
    assert.ok(ch.objectives.includes(id),id+' '+ch.objectives);
    assert.equal(ch.faults.length,n);
    assert.equal(new ChallengeRun(ch).evaluate().status,'open');
  }
});

test('management requires approved transport in both configurations and a new session over the specified interface', () => {
  const ch = generateChallenge(31,{primary:'management-console'});
  const {eng} = ch;
  const run = new ChallengeRun(ch);
  const edge = (...commands) => observe(eng,['EDGE-RTR','enable',...commands]);
  const set = (protocol,...tail) => edge('configure terminal','line vty 0 4','transport input '+protocol,'end',...tail);
  assert.equal(run.evaluate().status,'open');
  set('all','write memory');
  assert.equal(run.evaluate().status,'open','a fallback cleartext transport violates policy');
  set('ssh');
  assert.equal(run.evaluate().status,'open','the saved policy is still wrong');
  edge('write memory');
  assert.equal(run.evaluate().status,'verify');
  edge('show startup-config | include missing-line','show running-config');
  const [check,login] = measurements(ch);
  observe(eng,login.slice(0,2));
  assert.deepEqual(run.evidence().map(r=>r.ok),[false,false]);
  observe(eng,login);
  assert.deepEqual(run.evidence().map(r=>r.ok),[false,true]);
  observe(eng,check);
  assert.equal(run.evaluate('command').status,'won');
});
