import test from 'node:test';
import assert from 'node:assert/strict';
import { LESSONS, lessonById } from '../../src/content/lessons.js';
import { LessonRun } from '../../src/game/lesson.js';
import { linePractice,nextLine } from '../../src/content/line-practice.js';
import { sameIosLine } from '../../src/cli/ios.js';

test('each recall prompt has a purpose and uses only operands supplied by the worked example',()=>{
  const lessons = new Set();
  for(const l of LESSONS) for(const step of l.steps) for(const cmd of step.commands||[]){
    const {values,clues,kind} = linePractice(cmd);
    assert.equal(step.support,'guided');
    assert.ok(clues.length && clues.every(t=>typeof t==='string' && t.trim()),l.id+' '+cmd.text);
    assert.ok(values.every(v=>cmd.text.split(/\s+/).includes(v)));
    assert.ok(kind);
    lessons.add(l.id);
  }
  assert.equal(lessons.size, LESSONS.length);
});

test('guide bookmarks follow accepted IOS shorthand and ignore rejected, unsimulated and wrong-device attempts',()=>{
  const lab = new LessonRun(lessonById('L05'),{ startAt:'allow' });
  if(lab.phase==='predict')lab.predict(0);
  const first=()=>nextLine(lab.flags,lab.step.commands);
  const command=s=>lab.run('SW1',s);
  assert.equal(first(),0);
  command('sh vlan br');
  assert.equal(first(),1);
  command('sh int tr');
  assert.equal(first(),1,'ambiguous shorthand');
  command('sh int tru');
  assert.equal(first(),2);
  lab.run('R1','en');
  assert.equal(first(),2);
  command('en');
  command('conf t');
  assert.equal(first(),4);
  command('switchport trunk allowed vlan add 20');
  assert.equal(first(),4);
  command('int Gi 0/4');
  assert.equal(first(),5);
  command('switchport trunk allowed vlan add 20');
  command('end');
  assert.equal(first(),7);
  assert.equal(lab.finishTask(),false,'the guide never supplies missing checks');
  const sw=lab.eng.s.devices.SW1;
  assert.ok(sameIosLine(sw,'if','do sh int tru','show interfaces trunk'));
  assert.equal(sameIosLine(sw,'if','interface g0/3','interface g0/4'),false);
  assert.equal(sameIosLine(sw,'exec','sh run | include trunk','show running-config | include Trunk'),false);
  command('show interfaces trunk');
  assert.equal(first(),8);
  const fresh = new LessonRun(lab.lesson,{resume:lab.save({dev:'SW1'})});
  assert.equal(nextLine(fresh.flags,fresh.step.commands),8);
  fresh.reset();
  assert.equal(nextLine(fresh.flags,fresh.step.commands),0);
});
