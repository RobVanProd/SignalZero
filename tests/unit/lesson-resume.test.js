import assert from 'node:assert/strict';
import test from 'node:test';
import { LESSONS } from '../../src/content/lessons.js';
import { OSPF_LESSON } from '../../src/content/ospf-lesson.js';
import { CLINIC_LESSON, clinicProof } from '../../src/content/clinic-lesson.js';
import { PANELS } from '../../src/content/copper-bench.js';
import { LessonRun } from '../../src/game/lesson.js';
import { prompt } from '../../src/cli/index.js';

const reload = (r, view = {}) => new LessonRun(r.lesson,{resume:JSON.parse(JSON.stringify(r.save(view)))});

test('resume preserves the live device, prompt and evidence boundary, reset returns to the same clinic case', () => {
  let r = new LessonRun(CLINIC_LESSON,{seed:0,startAt:'transfer',transferFault:'A1'});
  const panel = PANELS[r.variant];
  assert.match(r.showMe(), /missing/);
  assert.equal(r.eng.s.patch.cords.length,0);
  assert.ok(r.cord(panel.switch,panel.router).ok);
  r.run('SW1','show interfaces status');
  for (const cmd of ['enable','configure terminal','interface g0/2']) r.run('SW1', cmd);
  const savedTime = r.st.transferStartedAt;
  const states = () => clinicProof(r.ctx()).map(row => row.state);
  const before = states();
  assert.equal(before[1], 'pass');
  r = reload(r,{dev:'SW1'});
  assert.deepEqual(states(),before);
  assert.equal(r.restored.dev,'SW1');
  assert.match(prompt(r.eng,r.console('SW1').sess), /config-if/);
  assert.ok(r.eng.s.patch.cords.length);
  r.run('SW1','shutdown');
  assert.equal(states()[1],'stale');
  r = reload(r);
  assert.equal(states()[1],'stale');
  r.reset();
  assert.equal(r.eng.s.patch.cords.length,0);
  assert.deepEqual(states(),Array(5).fill('pending'));
  assert.equal(r.st.transferStartedAt,savedTime);
  assert.match(r.revealed, /missing/);
  assert.equal(r.restored,null);
});

test('clock, time-bound transition log and displayed samples survive closing and reopening', () => {
  let r = new LessonRun(OSPF_LESSON,{startAt:'sync'});
  r.predict(1);
  r.elapse(60);
  r.run('R1','show ip ospf neighbor');
  r.run('R1','show ip route');
  const rows = structuredClone(r.history);
  r = reload(r);
  assert.equal(r.eng.s.t,43);
  assert.deepEqual(r.history,rows);
  assert.equal(r.elapse(10),0);
  assert.equal(r.isDone(),false);
  r.run('R2','show ip ospf neighbor');
  r.run('PC-B','ping -n 1 ' + r.v.SRV);
  assert.ok(r.finishTask());
  const capture = JSON.stringify(r.lastFrames);
  r = reload(r,{dev:'PC-B',frame:2});
  assert.equal(JSON.stringify(r.lastFrames),capture);
  assert.equal(r.phase,'result');
  assert.ok(r.isDone());
  r.next();
  assert.equal(r.history.length,1);
  assert.equal(r.restored,null);
  assert.equal(r.ctx().events.length,0);
  assert.equal(r.isDone(),false);
  r.elapse(10);
  r = reload(r);
  assert.equal(r.history.at(-1).time,48);
  r.reset();
  assert.equal(r.eng.s.t,43);
});

test('a restored stamp still requires fresh proof, and the study can opt out of live resume', () => {
  const lesson = LESSONS[0], opts = { startAt:'transfer', transferFault:'gateway-is-host' };
  const r = new LessonRun(lesson,opts);
  r.run('PC-A','ip route replace default via ' + r.v['R1-lan']);
  r.run('PC-A','ping -c 1 ' + r.v.SRV);
  assert.ok(r.finishTask());
  const win = r.save({});
  assert.equal(new LessonRun(lesson,{resume:win}).phase, 'result');
  assert.equal(new LessonRun(lesson,{resume:win,working:false}).phase, 'task');
  assert.equal(new LessonRun(lesson,{resume:r.save()}).isDone(),false);
  r.run('PC-A','ip route del default');
  const broken = reload(r);
  assert.equal(broken.phase,'task');
  assert.equal(broken.isDone(),false);
  assert.equal(new LessonRun(lesson,{resume:win}).phase,'result','a save cannot alias subsequent changes');
});

test('all lesson cases fit side by side, old and mismatched working copies fall back to the saved step', () => {
  const saves = {};
  for (const l of LESSONS) {
    const r = new LessonRun(l,{startAt:'transfer'});
    for (let i=0;i<80;i++) {
      r.console('PC-A').lines.push({t:'out',text:'line '+i});
      r.console('PC-A').hist.push('command '+i);
    }
    r.run('PC-A','ping ' + r.v.SRV);
    const file = r.save({dev:'PC-A'});
    saves[l.id] = file;
    assert.equal(file.live.consoles['PC-A'].lines.length,75);
    assert.equal(file.live.consoles['PC-A'].hist.length,24);
    const again = new LessonRun(l,{resume:file});
    assert.equal(again.variant,r.variant);
    assert.equal(again.cmdsInStep,1);
    assert.equal(again.ctx().events.length, r.ctx().events.length);
    const wrong = new LessonRun(l,{resume:{...file,live:{...file.live,step:'other'}}});
    assert.equal(wrong.cmdsInStep,0);
    assert.equal(wrong.st.transferFault,r.st.transferFault);
    r.next();
    assert.equal(r.save({}).snapshot,undefined);
  }
  assert.ok(JSON.stringify(saves).length < 500000,'all in-progress cases fit in half a million characters');
});

test('a fresh step reconstitutes the same rollback point from its plan after a live save',()=>{
  for (const l of LESSONS) for (const s of l.steps.filter(s=>s.fresh)) {
    const r=new LessonRun(l,{seed:11,startAt:s.id});
    const file=r.save({});
    assert.equal(file.snapshot,undefined);
    const next=new LessonRun(l,{resume:JSON.parse(JSON.stringify(file))});
    assert.deepEqual(next.st.snapshot,r.st.snapshot,l.id+' / '+s.id);
  }
});

test('a continuing task keeps the actual configuration of the preceding step for reset',()=>{
  const r=new LessonRun(CLINIC_LESSON,{startAt:'compare'});
  for (const cmd of ['enable','conf t','int gi0/0','description operator checkpoint','end']) r.run('R1',cmd);
  r.next();
  assert.equal(r.step.id,'first');
  const checkpoint=r.st.snapshot;
  assert.equal(checkpoint.devices.R1.ports['Gi0/0'].description,'operator checkpoint');
  r.run('PC-A','ping '+r.v.SRV);
  const resumed=reload(r);
  assert.deepEqual(resumed.st.snapshot,checkpoint);
  resumed.reset();
  assert.deepEqual(resumed.eng.snapshot(),checkpoint);
});
