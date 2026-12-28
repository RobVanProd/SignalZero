import assert from 'node:assert/strict';
import test from 'node:test';
import { LessonRun } from '../../src/game/lesson.js';
import { CHANGE_LESSON as L, changeProof } from '../../src/content/change-lesson.js';
import { changePlan, measureWindow, windowReport, WINDOW_FAULTS } from '../../src/content/change-bench.js';
import { healthUrl } from '../../src/content/service-bench.js';

const final=(seed=0)=>new LessonRun(L,{startAt:'transfer',seed});
const consoleR=(r,...lines)=>lines.forEach(l=>{r.run('R1',l);if(l.startsWith('copy '))r.run('R1','');}); // Enter: the name in brackets
const proof=r=>changeProof(r.ctx()).map(p=>p.state);
const measure=(r,what)=>measureWindow(r.eng,what);
const run='show running-config | section line vty', saved='show startup-config | section line vty';
function check(r) {
  consoleR(r,'enable','show access-lists',run,saved);
  measure(r,'call');
  const p=changePlan(r.variant);
  r.run(p.clerk,'curl -i '+healthUrl(r.v));
  measure(r,'boot');
}
function fix(r) {
  const p=changePlan(r.variant);
  consoleR(r,'enable','conf t','line vty 0 4','access-class '+p.approved+' in','transport input ssh','end');
}

test('walk the guided window, including rollback and a stale startup policy',()=>{
  const r=new LessonRun(L);
  for (const s of L.steps) {
    if(s.id==='transfer') break;
    assert.equal(s.id,r.step.id);
    if(s.kind==='explain') {r.next();continue;}
    if(s.predict) r.predict(0);
    assert.ok(!r.isDone(),s.id);
    for(const {dev,text} of s.commands||[]) dev==='R1' ? consoleR(r,text) : r.run(dev,text);
    switch(s.id) {
      case 'capture': measure(r,'capture');break;
      case 'reverse':measure(r,'rollback');measure(r,'call');break;
      case 'baseline':case 'switch':case 'stop':measure(r,'call');break;
      case 'restart':case 'commit':measure(r,'boot');break;
      case 'audit':consoleR(r,'enable','show access-lists',run);measure(r,'call');break;
      case 'secure':measure(r,'capture');fix(r);consoleR(r,'wr mem');check(r);break;
    }
    assert.ok(r.finishTask(),s.id);
    r.afterResult();r.next();
  }
});

test('old sessions and a working application cannot close an open management policy',()=>{
  const r=final(1);
  check(r);
  assert.deepEqual(proof(r),['pass','fail','fail','pass','fail','fail']);
  fix(r);
  assert.deepEqual(proof(r),Array(6).fill('stale'));
  check(r);
  assert.deepEqual(proof(r),['pass','pass','pass','pass','fail','fail']);
  consoleR(r,'write memory');
  assert.deepEqual(proof(r),['pass','pass','pass','pass','stale','stale']);
  consoleR(r,saved);
  assert.ok(!r.isDone());
  measure(r,'boot');
  assert.ok(r.isDone());
});

test('rehearse saved VTY in isolation and restore a separate checkpoint',()=>{
  const r=final(0);
  measure(r,'capture');
  const initial=measure(r,'call');
  fix(r);
  const current=measure(r,'call');
  assert.notDeepEqual(initial.calls,current.calls);
  const evs=r.eng.s.eventSeq;
  const boot=measure(r,'boot');
  assert.equal(boot.seq,evs+1,'no test connections leaked into live event stream');
  assert.deepEqual(boot.calls,initial.calls);
  assert.deepEqual(measure(r,'call').calls,current.calls);
  assert.equal(measure(r,'capture'),undefined);
  consoleR(r,'copy run start');
  assert.equal(windowReport(r.eng).bootOK,true);
  assert.deepEqual(measure(r,'boot').calls,current.calls);
  measure(r,'rollback');
  assert.equal(windowReport(r.eng).liveOK,false);
  assert.equal(windowReport(r.eng).bootOK,true);
  assert.deepEqual(measure(r,'call').calls,initial.calls);
  assert.deepEqual(measure(r,'boot').calls,current.calls);
});

test('rehearsal rejects an out-of-scope edit even if it was saved and all permissions work',()=>{
  const r=final();
  fix(r);
  consoleR(r,'conf t','int gi0/1','description maintenance','end','write memory');
  check(r);
  assert.equal(windowReport(r.eng).liveOK,false);
  assert.equal(measure(r,'boot').blocked,true);
  assert.ok(!r.isDone());
  consoleR(r,'conf t','int gi0/1','no description','end','write memory');
  check(r);
  assert.ok(r.isDone());
});

test('proof needs the actual VTY blocks and permitted addresses in the output',()=>{
  const r=final();
  fix(r);
  consoleR(r,'wr mem','show run | include hostname','show start | include access-class','show access-lists | include Standard');
  assert.deepEqual(proof(r),Array(6).fill('pending'));
  consoleR(r,'sh run','sh start','sh access-lists');
  assert.deepEqual(proof(r),['pass','pass','pending','pending','pass','pending']);
});

for(const [siteIndex,site] of ['C','D'].entries()) for(const [i,fault] of Object.keys(WINDOW_FAULTS).entries()){
  test('approve only a complete handover on '+site+' / '+fault,()=>{
    const r=final(siteIndex*L.faults.length+i);
    assert.equal(r.variant,site);
    assert.equal(r.st.transferFault,fault);
    check(r);
    assert.ok(!r.isDone());
    if(fault==='left-open') {
      assert.ok(measure(r,'call').ok,'an SSH test alone misses the extra transport');
      assert.equal(proof(r)[1],'fail');
    }
    if(fault==='boot-only'){
      assert.deepEqual(proof(r),['pass','pass','pass','pass','fail','fail']);
    } else fix(r);
    consoleR(r,'write memory');
    check(r);
    assert.deepEqual(proof(r),Array(6).fill('pass'));
    assert.ok(r.finishTask());
    assert.equal(r.afterResult(),'explain');
    r.answerExplain('I compared the VTY settings against the ticket, including the saved and live sessions.');
    assert.ok(r.answerCheck(i).correct);
  });
}

test('review distinguishes an approved release from saving early then repeating the same checks',()=>{
  const good=final(),late=final();
  measure(good,'capture');
  for(const r of [good,late]){
    fix(r);
    if(r===good) check(r);
    consoleR(r,'write memory');
    check(r);
    assert.ok(r.isDone());
  }
  assert.match(good.step.review(good.ctx())[0],/Before saving, you kept/);
  consoleR(late,'write memory');
  check(late);
  assert.match(late.step.review(late.ctx())[0],/before the first save/);
  assert.match(late.step.review(late.ctx())[0],/Test the clinic desk/);
});

test('a second transport and other settings of the remote lines survive a save, a rehearsal and a rollback',()=>{
  const r=final(0);
  consoleR(r,'enable','conf t','line vty 0 4','transport input telnet ssh','exec-timeout 5 0','end');
  assert.ok(windowReport(r.eng).inScope);
  measure(r,'capture');
  consoleR(r,'wr mem','conf t','line vty 0 4','transport input ssh','exec-timeout 10 0','end');
  assert.equal(windowReport(r.eng).bootOK,false);
  const {lines}=measure(r,'rollback');
  assert.deepEqual(lines.slice(-3),[' exec-timeout 5 0',' login local',' transport input telnet ssh']);
  assert.deepEqual(windowReport(r.eng).running,windowReport(r.eng).saved);
});

test('a lesson saved by an earlier version goes on: its baseline still holds the remote lines and the word host',()=>{
  const r=new LessonRun(L,{startAt:'commit'}), s=r.eng.s;
  const older=JSON.parse(s.changeOrder.baseline).map(l=>l.replace(/^(access-list \d+ permit) /,'$1 host '));
  assert.ok(older.some(l=>/permit host /.test(l)));
  older.splice(older.lastIndexOf('!'),0,'line vty 0 4',' login local');
  s.changeOrder.baseline=JSON.stringify(older);
  s.devices.R1.startup=s.devices.R1.startup.map(l=>l.replace(/^(access-list \d+ permit) /,'$1 host '));
  const {inScope,savedScope}=windowReport(r.eng);
  assert.deepEqual([inScope,savedScope],[true,true]);
  consoleR(r,'enable','conf t','interface g0/0','description other work','end');
  assert.equal(windowReport(r.eng).inScope,false,'other changes still count');
});
