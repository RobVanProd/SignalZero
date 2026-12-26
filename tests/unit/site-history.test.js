import assert from 'node:assert/strict';
import test from 'node:test';
import { FIELD_MISSIONS,fieldMission } from '../../src/field/index.js';
import { settings } from '../../src/field/instruments.js';
import { FieldRun,FIELD_KEY,newFile,sitePool,nextSite,validPlan,DAY,SITE_COUNT } from '../../src/field/run.js';
import { otherSites } from '../../src/field/site-history.js';
import { Dispatch,DISPATCH_KEY } from '../../src/field/dispatch.js';
import { callUsing } from '../../src/field/calls.js';
import { ChangeReview,REVIEW_KEY } from '../../src/field/review.js';

test('going straight from a reviewed installation to its field exercise changes the site and working settings',()=>{
  const saved={};
  const visits=id=>otherSites(k=>saved[k],id,'field');
  const r=new ChangeReview();
  for(let round=0;round<8;round++) {
    r.start(false,()=>0.25);
    saved[REVIEW_KEY]=r.file;
    while(r.item) {
      const {field,n}=r.item;
      const active=visits(field);
      assert.deepEqual(active,[{n,active:true}]);
      assert.notEqual(new FieldRun(fieldMission(field),newFile(),{other:active}).state.n,n);
      if(round%2===0)r.filePlan(true);
      else{
        r.predict(0,'unsure');
        r.predict(1,'unsure');
        r.prepare();
        for(const f of r.job.fields)r.edit(f.id,f.ref);
        r.filePlan();
      }
    }
    const previous=JSON.stringify(saved);
    for(const {field,n} of r.last.items) {
      const m=fieldMission(field);
      const other=visits(field);
      const ref=settings(m.make(n),'ref');
      for(let salt=0;salt<SITE_COUNT;salt++){
        const run=new FieldRun(m,newFile(),{salt,other,solo:true});
        assert.notEqual(run.state.n,n);
        assert.equal(validPlan(run.job,ref),false);
        assert.equal(run.file.completed,0);
      }
    }
    assert.equal(JSON.stringify(saved),previous);
  }
});

test('pending field, call and review sites are avoided in the other activities',()=>{
  const saved={},load=k=>saved[k];
  const run=new ChangeReview();
  run.start(false,()=>0.23);
  const {field,n}=run.item;
  const m=fieldMission(field);
  const call=callUsing(field);
  const index=call.stations.findIndex(s=>s.field===field);
  saved[REVIEW_KEY]=run.file;
  const job=new FieldRun(m,newFile(),{other:otherSites(load,field,'field')});
  saved[FIELD_KEY+field]=job.file;
  const dispatch=new Dispatch(call);
  dispatch.start('mixed',()=>0.23,()=>[],id=>otherSites(load,id,'dispatch'));
  const slot=dispatch.file.active.slots[index];
  assert.equal(new Set([n,job.state.n,slot.n]).size,3);
  saved[DISPATCH_KEY+call.id]=dispatch.file;
  const seen=otherSites(load,field,'review');
  assert.deepEqual(seen,[{n:slot.n,active:true}]);
  const another=new ChangeReview();
  another.start(false,()=>0.23,id=>({...saved[FIELD_KEY+id],other:otherSites(load,id,'review')}));
  assert.equal(another.item.field,field);
  assert.notEqual(another.item.n,slot.n);
  assert.notEqual(another.item.n,job.state.n);
  assert.equal(job.file.completed,0);
  assert.equal(dispatch.file.completed,0);
});

test('a changed-site recheck keeps priority when choices are limited',()=>{
  for (const m of FIELD_MISSIONS) {
    const outcomes=Array.from({length:SITE_COUNT-1},(_,i)=>({n:i+1,at:i*100,config:settings(m.make(i+1),'ref')}));
    const first=outcomes[0];
    const file={...newFile(),firstSolo:first,history:[first]};
    const n=nextSite(m,file,3,DAY,outcomes.slice(1));
    assert.notEqual(n,first.n);
    assert.equal(validPlan(m.make(n),first.config),false);
    assert.deepEqual(sitePool(m,[1],[],outcomes),[1]);
  }
});
