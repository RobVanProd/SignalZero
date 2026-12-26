import assert from 'node:assert/strict';
import test from 'node:test';
import { FIELD_MISSIONS,fieldMission } from '../../src/field/index.js';
import { healthy,settings } from '../../src/field/instruments.js';
import { comparePrediction,reverseChange } from '../../src/field/walkthrough.js';
import { SITE_COUNT } from '../../src/field/run.js';

test('each changed setting at every installation can be undone independently on a copy of a repair',()=>{
  let multi=0;
  for (const m of FIELD_MISSIONS)for(let n=1;n<SITE_COUNT;n++){
    const job=m.make(n);
    const working=Object.freeze(settings(job,'ref')),original=Object.freeze(settings(job));
    for (const f of job.fields){
      const run=reverseChange(job,working,original,f.id);
      if(f.ref===f.start){
        assert.equal(run,null);
        continue;
      }
      assert.deepEqual(run.after,job.read({...working,[f.id]:f.start}));
      assert.ok(healthy(run.before));
      assert.deepEqual(run.before.tests.map(t=>t.label),run.after.tests.map(t=>t.label));
      const expected=run.after.tests.flatMap((t,i)=>t.ok?[]:[i]);
      assert.deepEqual(run.failed,expected);
      const result=comparePrediction(run,expected);
      assert.ok(result.matched && result.checks.every(t=>!t.failed || t.tip));
      if (expected.length>1) {
        multi++;
        const partial=comparePrediction(run,[expected[0]]);
        assert.equal(partial.matched,false);
        assert.equal(partial.missed.length,expected.length-1);
      }
    }
    assert.equal(reverseChange(job,original,working,job.fields[0].id),null);
  }
  assert.ok(multi>0);
});

test('an extra address in an otherwise valid DHCP pool can be removed without causing an outage',()=>{
  const job=fieldMission('F03').make(1);
  const working=Object.freeze({...settings(job,'ref'),last:33});
  const result=reverseChange(job,working,settings(job),'last');
  assert.ok(healthy(result.after));
  assert.deepEqual(result.failed,[]);
  assert.ok(comparePrediction(result,[]).matched);
  const wrong=comparePrediction(result,[0]);
  assert.equal(wrong.matched,false);
  assert.equal(wrong.protectedChecks.length,1);
  assert.equal(working.last,33);
});
