import assert from 'node:assert/strict';
import test from 'node:test';
import { Engine } from '../../src/engine/engine.js';
import { buildDistrict } from '../../src/content/district.js';
import { buildMissionStart, MISSIONS } from '../../src/content/missions.js';
import { BRIEF_CHECKS } from '../../src/content/brief-checks.js';
import { PATTERNS } from '../../src/content/briefing/notes.js';
import { workingExample, EXAMPLES } from '../../src/game/working-example.js';
import { deployCloud } from '../../src/game/station-cloud.js';

test('all night briefings include a working control, a visible failure and a test the learner can take into the room',()=>{
  const ids=MISSIONS.map(m=>m.id);
  assert.deepEqual(Object.keys(EXAMPLES),ids);
  assert.deepEqual(Object.keys(PATTERNS),ids);
  assert.equal(new Set(Object.values(PATTERNS)).size,ids.length);
  const eng=buildMissionStart(buildDistrict,Engine,0);
  const groups=new Set();
  for(const [i,m] of MISSIONS.entries()) {
    if(i) m.setup?.(eng);
    eng.evaluateFlows({record:false});
    const before=eng.snapshot(), seq=eng.rev;
    const rows=workingExample(eng,m);
    assert.equal(rows.length,3,m.id);
    assert.equal(new Set(rows.map(o=>o.name)).size,3,m.id);
    assert.ok(PATTERNS[m.id].length>75 && BRIEF_CHECKS[m.id].tryIt,m.id);
    assert.ok(rows.some(o=>!o.caller.ok),m.id+' should expose an observable issue');
    assert.ok(rows.some(o=>o.caller.ok),m.id+' should include a working control');
    groups.add(rows.map(o=>o.where+'/'+o.name).join('|'));
    for(const r of rows) {
      const msg=m.id+' '+r.name;
      assert.ok(r.where && r.why.length>=60,msg);
      assert.equal(r.demo.ok,true,msg+' example should work');
      assert.equal(typeof r.caller.ok,'boolean',msg);
      for (const value of [r.caller.text,r.demo.text]) {
        assert.equal(typeof value,'string',msg);
        assert.ok(value.length>=2,msg);
        assert.doesNotMatch(value,/undefined|NaN|null|object Object/i,msg);
      }
      if(!r.caller.ok) assert.notEqual(r.caller.text,r.demo.text,msg+' must show the difference');
    }
    assert.deepEqual(eng.snapshot(),before,m.id+' changed the actual call');
    assert.equal(eng.rev,seq,m.id);
    m.reference(eng);
    eng.advance(5);
  }
  assert.equal(groups.size,MISSIONS.length,'each call needs a distinct set of observations');
});

test('readings come from the caller’s own equipment, even when part of the issue has already changed',()=>{
  const e=buildMissionStart(buildDistrict,Engine,59);
  const first=workingExample(e,MISSIONS[59]);
  assert.equal(first[1].caller.ok,false);
  deployCloud(e,{...e.s.cloud.config,interval:5});
  const before=e.snapshot();
  const second=workingExample(e,MISSIONS[59]);
  assert.equal(second[1].caller.ok,true);
  assert.equal(second[2].caller.ok,false);
  assert.match(second[2].caller.text,/5 min/);
  assert.deepEqual(e.snapshot(),before);
});
