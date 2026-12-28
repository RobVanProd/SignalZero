import test from 'node:test';
import assert from 'node:assert/strict';
import { promptMap } from '../../src/content/prompt-map.js';
import { lessonById } from '../../src/content/lessons.js';
import { LessonRun } from '../../src/game/lesson.js';

function send(lab, id, line) {
  const c = lab.console(id), label = promptMap(lab.eng,c.sess)?.label;
  const result = lab.run(id,line);
  c.lines.push({t:'cmd',prompt:label,text:line}, ...result.lines.filter(s=>typeof s==='string').map(text=>({t:'out',text})));
  const before = JSON.stringify([lab.eng.s,c]);
  const guide = promptMap(lab.eng,c.sess,c.lines);
  assert.equal(JSON.stringify([lab.eng.s,c]),before);
  return guide;
}

test('the guide distinguishes incomplete, wrong mode, invalid port and a working alternative', () => {
  const lab = new LessonRun(lessonById('L05'), {startAt:'allow'});
  if (lab.phase==='predict') lab.predict(0);
  const sw = line=>send(lab,'SW1',line);
  assert.match(sw('show running-config').issue[1],/enable/);
  assert.match(sw('interface g0/4').issue[1],/configure terminal/);
  assert.equal(lab.flags.tried,undefined);
  assert.equal(sw('show vlan brief').issue,undefined);
  assert.deepEqual(lab.flags.tried,[0]);
  assert.equal(sw('enable').current,'Privileged EXEC');
  assert.equal(sw('conf t').current,'Global configuration');
  assert.match(sw('switchport mode access').issue[0], /Interface/);
  assert.match(sw('interface').issue[0],/Another word/);
  assert.match(sw('interface Gi0/99').issue[0],/argument/);
  const port=sw('interface g0/4');
  assert.ok(lab.flags.tried.includes(4));
  assert.equal(port.current,'Interface · Gi0/4');
  assert.equal(port.rows.filter(r=>r.here).length,1);
  const check = sw('show interfaces trunk');
  assert.match(check.issue[1],/do before show/);
  assert.equal(sw('do show interfaces trunk').issue,undefined);
  assert.equal(sw('vlan 10').current,'VLAN · 10');
  assert.match(sw('switchport mode trunk').issue[1],/interface/);
  assert.equal(sw('no shutdown').issue,undefined,'a VLAN can be shut down too: a note says that it is not the port');
  assert.equal(sw('end').current,'Privileged EXEC');
  assert.equal(sw('configure'),null);
});

test('the guide reports the active operating system and ignores failed probes, notes and other prompts', () => {
  const lab = new LessonRun(lessonById('L02'));
  assert.match(send(lab,'PC-A','ip route').issue[1],/ipconfig/);
  assert.match(send(lab,'SRV','ipconfig').issue[1],/ip -4 addr/);
  assert.equal(send(lab,'PC-A','ping -n 1 192.0.2.1').issue,undefined);
  const {sess} = lab.console('R1');
  const notes = [{t:'cmd',prompt:'R1>',text:'interface g0/0'}, {t:'note',text:'% Invalid input detected'}];
  assert.equal(promptMap(lab.eng,sess,notes).issue,undefined);
  notes[1].t = 'out';
  assert.ok(promptMap(lab.eng,sess,notes).issue);
  send(lab,'R1','enable');
  assert.equal(promptMap(lab.eng,sess,notes).issue,undefined);
  sess.ssh = {pending:true};
  assert.equal(promptMap(lab.eng,sess,notes),null);
  sess.ssh = {sess:lab.console('SRV').sess};
  assert.equal(promptMap(lab.eng,sess).id,'SRV');
  assert.ok(promptMap(lab.eng,sess).remote);
});

test('a section that is not simulated is named as one, and its correct lines are not called mistakes', () => {
  const lab = new LessonRun(lessonById('L05'),{startAt:'allow'});
  if (lab.phase==='predict') lab.predict(0);
  const sw = line=>send(lab,'SW1',line);
  sw('enable'); sw('configure terminal');
  const there = sw('mac access-list extended M1');
  assert.equal(there.current,'Unsupported section');
  assert.equal(there.rows.filter(r=>r.here).length,1);
  assert.equal(sw('permit any any').issue,undefined);
  assert.ok(sw('prmit any any').issue);
  assert.equal(sw('exit').current,'Global configuration');
});

test('saving is ticked off when the file is written, not while the console still asks for its name', () => {
  const lab = new LessonRun(lessonById('L12'),{startAt:'commit'});
  if (lab.phase==='predict') lab.predict(0);
  const i = lab.step.commands.findIndex(c=>c.text.startsWith('copy '));
  const r1 = line=>lab.run('R1',line), ticked = () => (lab.flags.tried||[]).includes(i);
  r1('enable');
  assert.equal(r1('copy run start').prompt,'Destination filename [startup-config]? ');
  assert.equal(promptMap(lab.eng,lab.console('R1').sess),null);
  r1('backup');
  assert.equal(ticked(),false);
  r1('copy run start');
  assert.equal(ticked(),false);
  lab.run('PC-A','ipconfig');
  assert.equal(r1('').prompt,'R1#');
  assert.equal(ticked(),true);
});

test('one unknown word at an EXEC prompt is explained as a name the device could not find', () => {
  const lab = new LessonRun(lessonById('L05'),{startAt:'allow'});
  if (lab.phase==='predict') lab.predict(0);
  const sw = line=>send(lab,'SW1',line);
  sw('enable');
  assert.equal(sw('shwo').issue[0],'Check the spelling');
  assert.match(sw('shutdown').issue.join(' '),/Interface/,'a command of another mode is still told apart');
});
