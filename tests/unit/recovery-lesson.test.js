import test from 'node:test';
import assert from 'node:assert/strict';
import { LessonRun } from '../../src/game/lesson.js';
import { RECOVERY_LESSON as L, recoveryProof } from '../../src/content/recovery-lesson.js';
import { deployIntake, recoveryDrill, RECOVERY_TESTS, cost, examplePlan, RELEASES } from '../../src/content/recovery-bench.js';
import { intakePool } from '../../src/engine/intake.js';
import { healthUrl } from '../../src/content/service-bench.js';

const final=(seed=0)=>new LessonRun(L,{seed,startAt:'transfer'});
const state=r=>r.eng.s.continuity;
const apply=(r,c)=>deployIntake(r.eng,c);
const measure=(r,test)=>recoveryDrill(r.eng,test);
const sweep=r=>RECOVERY_TESTS.map(test=>measure(r,test));
function clients(r) {
  for(const id of ['PC-A','PC-B']) r.run(id,'curl -i '+state(r).url);
}
const checks=r=>recoveryProof(r.ctx()).map(x=>x.state);
const clean=r=>{
  if(r.st.transferFault==='web-off') r.run('SRV','systemctl start nginx');
  else assert.ok(apply(r,examplePlan(r.variant)));
};

test('follow the clinic from a normal intake through the handover and a stopped proxy',()=>{
  const r=new LessonRun(L);
  const edits={live:{probe:'/live'},ready:{probe:'/ready'},catalog:{catalog:'No route'},
    connect:{catalog:'Private route'},balance:{east:3,west:3},copy:{interval:5},warm:{standby:'Warm'},repair:examplePlan('P')};
  const actions={baseline:['sweep'],live:['sweep'],ready:['sweep'],catalog:['sweep'],connect:['sweep'],
    zonal:['east','west'],balance:['east','west'],region:['region'],copy:['region'],warm:['region']};
  for(const s of L.steps) {
    if(s.id==='transfer')break;
    assert.equal(s.id,r.step.id);
    if(s.kind==='explain') {r.next();continue;}
    if(s.predict)r.predict(0);
    assert.ok(!r.isDone(),s.id);
    if(edits[s.id])assert.ok(apply(r,edits[s.id]));
    if(s.id==='proxy')r.run('SRV','systemctl start nginx');
    for(const {dev,text} of s.commands||[])r.run(dev,text);
    if(s.proof)clients(r);
    for(const name of actions[s.id]||RECOVERY_TESTS)measure(r,name);
    assert.ok(r.finishTask(),s.id);
    r.afterResult();r.next();
  }
});

test('the frontend answers with a broken internal route but the application fails',()=>{
  const r=final(1);
  assert.equal(intakePool(state(r)).picked,0);
  for(const url of [healthUrl(r.v),state(r).url])r.run('PC-A','curl -i '+url);
  const responses=r.ctx().events.filter(e=>e.type==='http');
  assert.deepEqual(responses.map(e=>e.status),[200,503]);
  assert.equal(responses[1].intake.reason,'No targets passed the probe');
  assert.equal(measure(r,'sweep').list[0].status,503);
  clean(r);
  clients(r);
  assert.deepEqual(checks(r),['pass','pass','stale','pending','pending','pending','stale']);
  assert.ok(!r.isDone());
  sweep(r);
  assert.ok(r.isDone());
  r.run('SRV','systemctl stop nginx');
  assert.deepEqual(checks(r),Array(7).fill('stale'));
  clients(r);
  sweep(r);
  assert.deepEqual(checks(r),['fail','fail','fail','fail','fail','fail','pass']);
});

test('the readiness sweep visits every slot, including a starting worker',()=>{
  const r=final();
  const {list,picked,good}=measure(r,'sweep');
  assert.equal(picked,7);
  assert.equal(good,6);
  assert.equal(list.filter(t=>t.status===503).length,1);
  assert.equal(new Set(list.filter(t=>t.status===200).map(t=>t.zone+t.worker)).size,6);
  clean(r);
  assert.ok(sweep(r).every(e=>e.ok));
  r.run('PC-A','curl -ki '+state(r).url);
  r.run('PC-B','curl -i '+healthUrl(r.v));
  assert.ok(!r.isDone());
  clients(r);
  assert.ok(r.isDone());
});

test('both region targets come from live requests on a copy with an unchanged source network',()=>{
  const r=new LessonRun(L,{startAt:'intro'});
  const eng=r.eng;
  const before=eng.snapshot();
  const trials=sweep(r);
  assert.deepEqual(trials.map(e=>e.ok),[true,false,true,false]);
  assert.equal(trials[1].capacity,180);
  const cut=trials.at(-1);
  assert.equal(cut.seconds,285);
  assert.equal(cut.loss,15);
  assert.equal(cut.through,'09:45');
  assert.deepEqual([cut.down,cut.switching,...cut.recovered].map(x=>x.status),[503,503,200,200]);
  assert.equal(eng.s.eventSeq,before.eventSeq+4);
  const after=eng.snapshot();
  delete after.events;delete before.events;
  delete after.eventSeq;delete before.eventSeq;
  assert.deepEqual(after,before);
  assert.ok(apply(r,{interval:5}));
  const recent=measure(r,'region');
  assert.deepEqual([recent.seconds,recent.loss,recent.ok],[285,5,false]);
  assert.ok(apply(r,{standby:'Warm',interval:15}));
  const fast=measure(r,'region');
  assert.deepEqual([fast.seconds,fast.loss,fast.ok],[90,15,false]);
  assert.ok(apply(r,{interval:5}));
  const both=measure(r,'region');
  assert.deepEqual([both.seconds,both.loss,both.ok],[90,5,true]);
});

test('cost and invalid plans, alternatives, no-op changes and stale trial evidence',()=>{
  const r=final(L.faults.length+6);
  assert.equal(r.variant,'D');
  const cfg=state(r).config;
  assert.ok(!apply(r,{east:1,west:99}));
  assert.ok(!apply(r,{price:0}));
  assert.ok(!apply(r,{probe:'/ready'}));
  assert.equal(r.eng.s.changeSeq,0);
  assert.equal(measure(r,'bogus'),undefined);
  assert.ok(sweep(r).every(e=>e.ok));
  clients(r);
  assert.deepEqual(checks(r),[...Array(6).fill('pass'),'fail']);
  assert.ok(!r.isDone());
  assert.ok(cost(cfg)>RELEASES.D.budget);
  assert.ok(apply(r,{east:2,interval:2}));
  assert.deepEqual(checks(r),Array(7).fill('stale'));
  assert.equal(cost(cfg),RELEASES.D.budget);
  clients(r);
  sweep(r);
  assert.ok(r.isDone());
  assert.deepEqual(checks(r),Array(7).fill('pass'));
  assert.ok(apply(r,examplePlan('D')));
  assert.ok(!r.isDone(),'a valid alternative still needs proof of its own');
});

for(const [i,site] of ['C','D'].entries()) for(const [j,fault] of L.faults.entries()) {
  test('diagnose and retest '+site+' / '+fault,()=>{
    const r=final(i*L.faults.length+j);
    assert.equal(r.variant,site);
    assert.equal(r.st.transferFault,fault);
    const [pool,east,west,region]=sweep(r);
    clients(r);
    assert.ok(!r.isDone());
    if(fault==='web-off')assert.equal(pool.list[0].stage,'connect');
    if(fault==='east'||fault==='west') {
      assert.ok(pool.ok);
      assert.equal(east.ok,fault==='east');
      assert.equal(west.ok,fault==='west');
    }
    if(fault==='interval')assert.ok(!region.ok && region.seconds<=RELEASES[site].rto);
    if(fault==='standby')assert.ok(!region.ok && region.loss<=RELEASES[site].rpo);
    clean(r);
    assert.deepEqual(checks(r),Array(7).fill('stale'));
    clients(r);
    for (const key of ['sweep','east','west'])measure(r,key);
    assert.ok(!r.isDone());
    const next=new LessonRun(L,{resume:r.save({})});
    measure(next,'region');
    assert.deepEqual(checks(next),Array(7).fill('pass'));
    assert.ok(next.isDone());
  });
}
