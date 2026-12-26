import test from 'node:test';
import assert from 'node:assert/strict';
import { LESSONS } from '../../src/content/lessons.js';
import { LessonRun } from '../../src/game/lesson.js';
import { SUBNET_SITES } from '../../src/content/subnet-plans.js';
import { changePlan } from '../../src/content/change-bench.js';
import { saveAllConfigs } from '../../src/cli/ios-show.js';
import { benchReadings, caseDebrief, compareCase } from '../../src/content/case-readings.js';

function control(r) {
  const {id}=r.lesson;
  const fresh={...r.step.fresh,fault:id==='L24'?'example':null};
  const eng=r.build({...r.step,fresh});
  if(id==='L12') {
    eng.s.devices.R1.vty={acl:changePlan(r.variant).approved,transport:['ssh']};
    saveAllConfigs(eng);
  }
  return eng;
}
const clone=x=>JSON.parse(JSON.stringify(x));

test('a handover shows the original fault even after choosing a different plausible explanation',()=>{
  for(const lesson of LESSONS) {
    const r=new LessonRun(lesson,{startAt:'transfer',seed:3});
    const options=r.step.check.options;
    const correct=options.find(o=>o.fault===r.st.transferFault);
    const wrong=options.find(o=>o!==correct);
    assert.equal(caseDebrief(r),null);
    r.eng=control(r);
    r.phase='result';
    r.afterResult();
    r.answerExplain('The written report goes here.');
    assert.equal(caseDebrief(r),null);
    r.answerCheck(options.indexOf(wrong));
    r.phase='check'; // the normal desk stays on the response until Continue
    const unchanged=clone([r.eng.s,r.st]);
    const shown=caseDebrief(r);
    assert.equal(shown.matched,false,lesson.id);
    assert.equal(shown.finding,correct.text);
    assert.equal(shown.reason,correct.why);
    assert.equal(shown.chosen,wrong.text);
    assert.equal(shown.report,'The written report goes here.');
    assert.ok(shown.readings.length,lesson.id);
    r.phase='finished';
    assert.deepEqual(caseDebrief(r),shown);
    assert.deepEqual(clone([r.eng.s,r.st]),unchanged);
    r.working=false;
    assert.equal(caseDebrief(r),null);
  }
});

test('each site and cause changes a reported value, with a reason for the actual answer',()=>{
  let trials=0;
  for(const l of LESSONS) {
    const sites=l.rechecks?['P','C','D']:l.id==='L08'?SUBNET_SITES:['C','D'];
    for(const site of sites){
      const previous=l.rechecks && site!=='P'?{transferSite:'P'}:undefined;
      const seed=Array.from({length:350},(_,i)=>i).find(i=>l.draw(i,previous).transferSite===site);
      assert.ok(seed!=null,l.id+' '+site);
      let good;
      for(const transferFault of (site!=='P' && l.rechecks || l.faults)){
        const r=new LessonRun(l,{startAt:'transfer',seed,transferFault,previous});
        const label=[l.id,site,transferFault].join(' ');
        assert.equal(r.st.transferFault,transferFault,label);
        assert.equal(r.st.transferSite,site,label);
        const answers=r.transfer.check.options.filter(o=>o.fault===transferFault);
        assert.equal(answers.length,1,label);
        assert.ok(answers[0].why?.length>20,label);
        good ||= control(r).s;
        const readings=benchReadings(l,r.st.snapshot);
        assert.equal(new Set(readings.map(t=>t.where+' '+t.label)).size,readings.length,label);
        assert.doesNotMatch(JSON.stringify(readings),/undefined|NaN|\[object Object\]/,label);
        const diff=compareCase(l,r.st.snapshot,good);
        assert.ok(diff.length>=(l.id==='L15'?3:l.id==='L07'?2:1),label);
        assert.deepEqual(compareCase(l,r.st.snapshot,r.st.snapshot),[]);
        trials++;
      }
    }
  }
  assert.ok(trials>550);
});

test('the comparison reads the actual finish and never dumps files or command history',()=>{
  const r=new LessonRun(LESSONS[0],{startAt:'transfer',transferFault:'no-return'});
  const s=clone(r.st.snapshot);
  s.devices.SRV.ipcfg.static.gw=0xc000020f;
  s.devices.SRV.files={notes:'Private handover'};
  s.events=[{type:'command',line:'Private handover'}];
  assert.deepEqual(compareCase(r.lesson,r.st.snapshot,s),[
    {where:'SRV',label:'Default gateway',before:'None',after:'192.0.2.15'},
  ]);
});

test('a narrower route can repair the site without replacing the default',()=>{
  const r=new LessonRun(LESSONS[0],{startAt:'transfer',transferFault:'no-return'});
  r.run('SRV','ip route add 10.20.30.64/26 via 10.20.31.1');
  r.run('PC-A','ping -c 1 10.20.31.25');
  assert.ok(r.isDone());
  assert.deepEqual(compareCase(r.lesson,r.st.snapshot,r.eng.s),[
    {where:'SRV',label:'Specific routes',before:'None',after:'10.20.30.64/26 via 10.20.31.1'},
  ]);
});
