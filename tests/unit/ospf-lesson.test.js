import assert from 'node:assert/strict';
import test from 'node:test';
import { LessonRun } from '../../src/game/lesson.js';
import { OSPF_LESSON as L, ospfProof } from '../../src/content/ospf-lesson.js';
import { ospfSample, serves } from '../../src/content/ospf-bench.js';
import { ospfRepair, ospfTests } from '../ospf-repairs.mjs';
import { TRANSIT } from '../../src/content/network-bench.js';
import { caseDebrief, compareCase } from '../../src/content/case-readings.js';

const doList = (run, [dev,...cmds]) => cmds.forEach(text => run.run(dev,text));
const checkAll = run => ospfTests(run.v).forEach(cmds => doList(run,cmds));

test('bench clock captures protocol milestones and never upgrades an earlier measurement when the route appears', () => {
  const r = new LessonRun(L,{startAt:'sync'});
  assert.equal(r.elapse(60),0);
  r.predict(1);
  assert.equal(r.elapse(3600),0);
  assert.equal(r.elapse(10),10);
  assert.equal(r.elapse(60),33);
  assert.equal(r.elapse(1),0);
  assert.deepEqual(r.history.map(s=>s.R1.neighbor),['—','2WAY','2WAY','EXSTART','EXCHANGE','LOADING','FULL']);
  assert.equal(r.history.at(-1).R2.route,'—');
  assert.ok(!r.ctx().reaches('PC-B','SRV'));
  doList(r,['R1','show ip ospf neighbor','show ip route']);
  r.run('R2','show ip ospf neighbor');
  r.run('PC-B','ping -n 1 ' + r.v.SRV);
  assert.ok(r.finishTask());
  r.afterResult();
  r.next();
  doList(r,['R1','show ip route','show ip ospf neighbor']);
  assert.equal(r.elapse(10),10);
  assert.equal(r.history.at(-1).time,48);
  assert.ok(r.ctx().reaches('PC-B','SRV'));
  assert.ok(serves(r.eng,'R1'));
  assert.equal(ospfProof(r.ctx())[2].state,'fail','R1 only inspected before the route appeared');
  r.run('R2','show ip route');
  r.run('PC-B','ping -n 1 ' + r.v.SRV);
  assert.equal(r.isDone(),false);
  r.run('R1','show ip route | include absent');
  assert.equal(r.isDone(),false);
  r.run('R1','show ip route ospf');
  assert.ok(r.isDone());
  r.reset();
  assert.equal(r.eng.s.t,43);
  assert.equal(r.history.length,1);
  assert.ok(!r.isDone());
});

test('every step of the OSPF workshop works after reset or resume', () => {
  let r = new LessonRun(L);
  for(;r.step.id !== 'transfer';r.next()) {
    r = new LessonRun(L,{resume:r.save()});
    const t=r.step;
    if(t.kind === 'explain') continue;
    if(t.predict) r.predict(t.predict.options.findIndex(o=>o.correct));
    assert.ok(!r.isDone(),t.id);
    if(t.id==='sync') r.elapse(60);
    if(t.id==='spf') r.elapse(10);
    for(const {dev,text,words} of t.commands || []) {
      assert.ok(words.length);
      r.run(dev,text);
      if(t.id==='align' && text==='end') r.elapse(60);
    }
    if(t.support === 'supported') {
      doList(r,ospfRepair(r.v,t.fresh.fault));
      r.elapse(60);
      checkAll(r);
    }
    assert.ok(r.finishTask(),t.id);
  }
});

for (const [n,site] of ['C','D'].entries()) for (const [i,fault] of L.faults.entries()) {
  test('OSPF ticket requires the peer, learned prefix, selected route, application and LAN discipline · ' + site + ' ' + fault, () => {
    const r = new LessonRun(L,{startAt:'transfer',seed:4*n+i});
    assert.equal(r.st.transferFault,fault);
    assert.equal(r.variant,site);
    assert.ok(ospfProof(r.ctx()).every(row=>row.state==='pending'));
    const before=ospfSample(r.eng);
    if(fault==='static') {
      assert.equal(before.R1.next,r.v['PC-B']);
      assert.equal(before.R1.learned,TRANSIT[site].r2);
    }
    if(fault==='missing') {
      assert.equal(before.R1.neighbor,'FULL');
      assert.equal(before.R1.learned,null);
      assert.equal(before.R2.route,'O');
    }
    assert.ok(!r.ctx().reaches('PC-A','SRV'));
    checkAll(r);
    assert.equal(r.isDone(),false);
    assert.equal(r.elapse(60),60);
    assert.ok(!r.ctx().reaches('PC-A','SRV'));
    doList(r,ospfRepair(r.v,fault));
    r.elapse(60);
    assert.ok(ospfProof(r.ctx()).every(row=>row.state==='stale'));
    checkAll(r);
    assert.ok(r.isDone());
    const changed=compareCase(L,r.st.snapshot,r.eng.s);
    assert.ok(changed.length);
    const learned=changed.find(row=>row.label==='Routes learned through OSPF');
    if (fault==='static') {
      assert.equal(learned,undefined, 'removing a static route does not teach R1 a new prefix');
    } else {
      assert.equal(learned.before,'None');
      assert.equal(learned.after,r.v.far.net+'/'+r.v.far.len+' via '+TRANSIT[site].r2);
    }
    if (fault==='missing') {
      assert.deepEqual(changed.filter(row=>row.where==='R2'),[
        {where:'R2',label:'Server LAN · Gi0/1 interface command',before:'None',after:'ip ospf 27 area 0'},
      ]);
    }
    for (const cmd of ['enable','configure terminal','router ospf 11','no passive-interface g0/0','end']) r.run('R1',cmd);
    r.elapse(60);
    checkAll(r);
    assert.ok(r.ctx().reaches('PC-B','SRV'));
    assert.ok(!r.isDone(),'advertising Hellos onto the desk LAN violates the plan');
    doList(r,['R1','configure terminal','router ospf 11','passive-interface g0/0','end']);
    r.elapse(60);
    checkAll(r);
    assert.ok(r.finishTask());
    assert.equal(r.afterResult(),'explain');
    r.answerExplain('The neighbor and route readings show different things.');
    r.answerCheck(r.step.check.options.findIndex(o=>o.fault===fault));
    r.next();
    assert.ok(r.summary().diagnosisRight);
    assert.deepEqual(caseDebrief(r).readings,changed);
    const next=L.draw(43,r.st);
    assert.notEqual(next.transferSite,site);
    assert.notEqual(next.transferFault,fault);
  });
}

test('OSPF handover shows a network statement when the player used one instead of an interface command',()=>{
  const r=new LessonRun(L,{startAt:'transfer',seed:2,transferFault:'missing'});
  const statement=r.v['R1-far']+' 0.0.0.0 area 0';
  doList(r,['R2','enable','configure terminal','router ospf 27','network '+statement,'end']);
  r.elapse(60);
  checkAll(r);
  assert.ok(r.finishTask());
  const diff=compareCase(L,r.st.snapshot,r.eng.s);
  assert.deepEqual(diff.map(d=>d.label),['OSPF network statements','Routes learned through OSPF']);
  assert.ok(diff[0].after.split('\n').includes(statement));
  assert.ok(!diff[0].before.includes(statement));
});
