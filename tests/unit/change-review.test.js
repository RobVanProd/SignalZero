import assert from 'node:assert/strict';
import test from 'node:test';
import { TRAYS } from '../../src/field/review-tickets.js';
import { ChangeReview,openReview,reviewResult,reviewRecords,reviewCSV,reviewTotals } from '../../src/field/review.js';
import { fieldMission } from '../../src/field/index.js';
import { healthy,settings } from '../../src/field/instruments.js';
import { validPlan,DAY } from '../../src/field/run.js';
import { SYLLABUS } from '../../src/exam/syllabus.js';

const clone=v=>JSON.parse(JSON.stringify(v));
const random=seed=>()=>((seed=(1664525*seed+1013904223)>>>0)/2**32);

function forecast(r) {
  const {checks}=reviewResult(r.item);
  for(const [i,c] of checks.entries())assert.ok(r.predict(i,c.reading.ok?'pass':'fail'));
  assert.ok(r.prepare());
}
function repair(r) {
  for(const f of r.job.fields)assert.ok(r.edit(f.id,f.ref));
}
function solve(r) {
  while(r.item){
    forecast(r);
    repair(r);
    assert.ok(r.filePlan());
  }
  assert.equal(reviewTotals(r.last).ready,5);
  assert.equal(reviewTotals(r.last).right,10);
}

test('two predictions per instrument reference distinct measurements at all 280 sites',()=>{
  assert.equal(TRAYS.flat().length,40);
  assert.equal(new Set(TRAYS.flat().map(t=>t.field)).size,40);
  assert.deepEqual(new Set(TRAYS.flat().map(t=>t.topic)),new Set(SYLLABUS.map(s=>s.id)));
  for (const [i,tray] of TRAYS.entries())for(const t of tray) {
    const m=fieldMission(t.field);
    assert.ok(m.applied.some(k=>k.startsWith(t.topic+'.')));
    assert.equal(+t.topic[0],i+1);
    assert.notEqual(t.checks[0].i,t.checks[1].i);
    for(let n=1;n<=7;n++) {
      const job=m.make(n),good=settings(job,'ref'),bad=settings(job);
      const entry={field:t.field,n,proposal:good,answers:['pass','fail'],release:bad};
      const row=reviewResult(entry);
      assert.equal(row.ok,false);
      assert.equal(row.right,1);
      assert.ok(row.checks.every(c=>c.reading.ok && c.reading.label && c.q.endsWith('?')));
      const wrong=reviewResult({...entry,reverse:true,proposal:bad,release:good});
      assert.deepEqual(wrong.checks.map(c=>c.reading),t.checks.map(c=>job.read(bad).tests[c.i]).reverse());
      assert.equal(wrong.ok,true);
      assert.ok(!healthy(wrong.before));
      const records=reviewRecords(t.field,job);
      assert.equal(records.commands??null,null);
      if(t.field==='F67'){
        const caller=records.pages.find(([id])=>id===good.ask);
        assert.ok(caller[1].includes(good.job),'interview supplies the missing action');
      }
    }
  }
});

test('an eight-round rotation reaches all forty instruments, with working and flawed crew plans',()=>{
  const next=random(773);
  let r=new ChangeReview();
  for(let cycle=0;cycle<3;cycle++){
    const used=new Set();
    for(let i=0;i<8;i++){
      assert.ok(r.start(false,next));
      assert.ok(!r.start(false,next));
      const drafts=r.active.items.map(reviewResult);
      const passing=drafts.filter(x=>healthy(x.before)).length;
      assert.ok(passing>=1 && passing<=3);
      for(const {m} of drafts){
        assert.ok(!used.has(m.id));
        used.add(m.id);
      }
      solve(r);
      r=new ChangeReview(clone(r.file));
    }
    assert.equal(used.size,40);
  }
  assert.equal(r.file.history.length,10);
  assert.equal(r.last.id,24);
  assert.ok(JSON.stringify(r.file).length<30000);
});

test('repeating the same skills changes the sites and makes yesterday’s repair inadequate',()=>{
  let time=5000;
  const r=new ChangeReview(null,()=>time),next=random(940);
  assert.equal(r.start(true),false);
  for(let i=0;i<8;i++){
    r.start(false,next);
    solve(r);
    const {last}=r;
    const rotation=clone(r.file.used);
    time+=DAY-1;
    assert.equal(r.due,false);
    time++;
    assert.equal(r.due,true);
    assert.ok(r.start(true,next));
    assert.deepEqual(r.file.used,rotation);
    assert.equal(r.active.repeatOf,last.id);
    for (const [k,t] of r.active.items.entries()){
      const prior=last.items[k];
      assert.equal(t.field,prior.field);
      assert.notEqual(t.n,prior.n);
      assert.ok(!validPlan(fieldMission(t.field).make(t.n),prior.release),t.field);
    }
    solve(r);
    const csv=reviewCSV(r.last,last);
    assert.equal(csv.trim().split('\r\n').length,6);
    assert.equal(csv.match(/"Yes"/g).length,10);
    assert.ok(!csv.includes('10.0.') && !csv.includes('draft') && !csv.includes('gateway'));
  }
});

test('files only the first decision and distinguishes unsure forecasts, returns and releases',()=>{
  const r=new ChangeReview();
  r.start(false,random(4));
  assert.equal(r.filePlan(),false);
  assert.equal(r.predict(2,'pass'),false);
  assert.equal(r.predict(0,'invalid'),false);
  assert.equal(r.prepare(),false);
  r.predict(0,'unsure');r.predict(1,'unsure');
  assert.ok(r.prepare());
  assert.equal(r.predict(0,'pass'),false);
  const {item}=r;
  repair(r);
  assert.ok(r.filePlan());
  assert.deepEqual(item.answers,['unsure','unsure']);
  assert.ok(r.filePlan(true));
  while(r.item){
    forecast(r);
    for(const f of r.job.fields)r.edit(f.id,f.start);
    r.filePlan();
  }
  const before=JSON.stringify(r.file);
  const stats=reviewTotals(r.last);
  assert.equal(stats.ready,1);
  assert.equal(stats.right,6);
  assert.equal(stats.unsure,2);
  assert.equal(stats.returned,1);
  assert.ok(!r.prepare() && !r.reset() && !r.filePlan() && !r.filePlan(true));
  assert.equal(JSON.stringify(r.file),before);
  assert.deepEqual(openReview(clone(r.file)),r.file);
});

test('resuming preserves incomplete input and the original forecast, while corrupted records fail closed',()=>{
  const r=new ChangeReview();
  r.start(false,()=>0.82);
  const field=r.job.fields.find(f=>f.kind==='ip');
  assert.ok(field);
  forecast(r);
  assert.ok(r.edit(field.id,'10.'));
  assert.ok(!r.filePlan());
  const resumed=new ChangeReview(clone(r.file));
  assert.equal(resumed.item.draft[field.id],'10.');
  assert.equal(resumed.item.editing,true);
  assert.ok(resumed.reset());
  assert.deepEqual(resumed.item.draft,r.item.proposal);
  assert.ok(resumed.prepare(false));
  assert.deepEqual(resumed.item.answers,r.item.answers);
  assert.equal(resumed.edit(field.id,0),false);
  const broken=clone(r.file);
  broken.active.items[0].proposal[field.id]='bad';
  assert.equal(openReview(broken).active,null);
  broken.active.items=null;
  assert.equal(openReview(broken).active,null);
  assert.equal(openReview({v:1,history:[[],null]}).history.length,0);
});
