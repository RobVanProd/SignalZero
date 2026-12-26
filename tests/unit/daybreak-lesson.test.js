import test from 'node:test';
import assert from 'node:assert/strict';
import { DAYBREAK_LESSON as L, daybreakProof, reviewEvidence } from '../../src/content/daybreak-lesson.js';
import { DAYBREAK_CASES as combinations, ARRIVALS } from '../../src/content/daybreak-cases.js';
import { repairIPv6 } from '../../src/content/dual-lesson.js';
import { deployIntake, examplePlan, recoveryDrill, RECOVERY_TESTS } from '../../src/content/recovery-bench.js';
import { surveyPoints, sampleFloor } from '../../src/content/radio-bench.js';
import { deployRadio } from '../../src/game/wlan.js';
import { LessonRun } from '../../src/game/lesson.js';

const states=r=>daybreakProof(r.ctx()).map(row=>row.state);
const final=(seed=0,key)=>new LessonRun(L,{seed,transferFault:key,startAt:'transfer'});
const requests=(r,id,mode='-i')=>{
  for(const n of [4,6])r.run(id,'curl -'+n+' '+mode+' '+r.eng.s.continuity.url);
};
const survey=r=>surveyPoints.forEach(p=>sampleFloor(r.eng,p.id));
const drills=r=>RECOVERY_TESTS.forEach(k=>recoveryDrill(r.eng,k));
function inspect(r) {
  survey(r);
  r.run('PC-A','netsh wlan show interfaces');
  requests(r,'PC-B');
  requests(r,'PC-A');
  drills(r);
}
const fixRadio=r=>{
  const config={...r.eng.s.wlan.config,mode:'WPA2/WPA3',ssid:'HMN-Clinic',power:14,width:40};
  assert.ok(deployRadio(r.eng,config));
};
const fixRouter=(r,fault)=>{
  for(const c of repairIPv6(r.variant,fault.v6)) r.run(c.dev,c.text);
};
const fixCloud=r=>assert.ok(deployIntake(r.eng,examplePlan(r.variant)));

test('the guided clinic hands over each system, then all three together',()=>{
  const r=new LessonRun(L);
  for(const s of L.steps.slice(0,-1)) {
    assert.equal(s.id,r.step.id);
    if(s.kind==='explain') {r.next();continue;}
    if(s.predict) r.predict(1);
    assert.ok(!r.isDone(),s.id);
    if(s.id==='support') {
      inspect(r);
      assert.ok(!r.isDone());
      fixRadio(r);
      fixRouter(r,ARRIVALS.relief);
      fixCloud(r);
      inspect(r);
    }
    if(s.id==='associate')assert.ok(deployRadio(r.eng,{...r.eng.s.wlan.config,ssid:'HMN-Clinic'}));
    if(s.id==='signoff')assert.ok(deployIntake(r.eng,{interval:5}));
    if(s.survey)sampleFloor(r.eng,'desk');
    if(s.id==='outage'){
      const out=recoveryDrill(r.eng,'region');
      assert.deepEqual([out.seconds,out.loss,out.through,out.ok],[90,15,'09:45',false]);
    }
    if(s.id==='signoff')drills(r);
    for(const {dev,text} of s.commands||[])r.run(dev,text);
    assert.ok(s.done(r.ctx()),s.id);
    assert.ok(r.finishTask(),s.id);
    r.afterResult();r.next();
  }
});

test('every handover can be fixed on either floor even if the client joins after the router repair',()=>{
  const seen=new Set();
  for(let seed=0;seed<L.faults.length*2;seed++) {
    const r=final(seed),id=r.st.transferFault,f=combinations[id],label=r.variant+' '+id;
    seen.add(label);
    assert.deepEqual(states(r),Array(14).fill('pending'));
    const order=r.variant==='C'?[fixRadio,fixRouter,fixCloud]:[fixCloud,fixRouter,fixRadio];
    for(const change of order) change(r,f);
    assert.equal(r.isDone(),false,label);
    inspect(r);
    assert.deepEqual(states(r),Array(14).fill('pass'),label);
    const snapshot=JSON.stringify(r.eng.s);
    assert.ok(r.finishTask(),label);
    assert.equal(JSON.stringify(r.eng.s),snapshot);
    assert.equal(r.afterResult(),'explain');
    r.answerExplain('Two paths from each desk and a separate continuity test.');
    const options=r.step.check.options;
    assert.equal(new Set(options.map(o=>o.text)).size,8);
    assert.equal(options.filter(o=>o.fault===id).length,1);
    assert.ok(r.answerCheck(options.findIndex(o=>o.fault===id)).correct);
    assert.match(r.step.reveal[id],/Repeat every check/);
  }
  assert.equal(seen.size,280);
});

test('a single working reply cannot conceal a broken radio, family or release',()=>{
  for(const key of ['profile-length-catalog','spill-forwarding-budget','weak-unrouted-probe','overlap-silent-interval','name-silent-west']){
    const r=final(0,key),f=combinations[key];
    assert.match(reviewEvidence(r.ctx())[0],/Next time/);
    inspect(r);
    assert.ok(!r.isDone());
    assert.ok(states(r).includes('fail'));
    fixRadio(r);
    assert.deepEqual(states(r),Array(14).fill('stale'));
    inspect(r);
    assert.equal(states(r)[8],'fail');
    fixRouter(r,f);
    inspect(r);
    assert.ok(!r.isDone());
    assert.ok(states(r).slice(9).includes('fail'));
    const [floor,wire,provider]=reviewEvidence(r.ctx());
    assert.match(floor,/problem/);
    assert.match(wire,/wired desk got an HTTP response/);
    assert.match(provider,/provider tests recorded/);
    fixCloud(r);
    inspect(r);
    assert.ok(r.isDone());
    requests(r,'PC-A','-ki');
    assert.ok(!r.isDone());
    r.run('PC-A','curl -i '+r.eng.s.continuity.url);
    assert.ok(!r.isDone());
    requests(r,'PC-A');
    assert.ok(r.isDone());
    r.run('SRV','systemctl stop nginx');
    assert.deepEqual(states(r),Array(14).fill('stale'));
    inspect(r);
    assert.ok(!r.isDone());
  }
});

test('delayed handover changes all three causes even after an extra round',()=>{
  for(let seed=0;seed<L.faults.length;seed++) {
    const a=L.draw(seed),b=L.draw(seed,a);
    const c=L.draw(seed,{...a,recentFault:b.transferFault});
    for(const k of ['radio','v6','cloud']){
      const sequence=[a,b,c].map(r=>combinations[r.transferFault][k]);
      assert.equal(new Set(sequence).size,3);
    }
  }
});
