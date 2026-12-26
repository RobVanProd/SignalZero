import test from 'node:test';
import assert from 'node:assert/strict';
import { COPPER_LESSON as L } from '../../src/content/copper-lesson.js';
import { PANELS, uplinkReady } from '../../src/content/copper-bench.js';
import { lessonById } from '../../src/content/lessons.js';
import { LessonRun } from '../../src/game/lesson.js';

const status = 'show interfaces status';
const start = 'test cable-diagnostics tdr interface g0/4';
const read = 'show cable-diagnostics tdr interface g0/4';
const independent = f => new LessonRun(L,{startAt:'transfer',transferFault:f});

function restore(r, f) {
  if (['disabled','forced'].includes(f)) {
    const commands = f === 'forced' ? ['interface g0/0','speed auto','duplex auto'] : ['interface g0/3','no shutdown'];
    for (const cmd of ['enable','configure terminal', ...commands,'end']) r.run(f === 'forced' ? 'R1' : 'SW1', cmd);
  } else {
    if (f !== 'missing-cord') assert.ok(r.cord(f === 'spare' ? 'P14' : 'P12').ok);
    assert.ok(r.cord('P11','P13').ok);
  }
}

function prove(r) {
  r.run('SW1',status);
  r.run('PC-A','ping -n 1 10.20.30.126');
  assert.equal(r.isDone(),false,'need the local test too');
  r.run('PC-A','ping -n 1 10.20.30.100');
}

for (const f of L.faults) test('patch panel to changed site with independent ' + f + ' repair', () => {
  assert.equal(lessonById(L.id), L);
  let r = new LessonRun(L,{ transferFault: f });
  while (!r.finished) {
    if (r.phase === 'read') { r.next(); continue; }
    r = new LessonRun(L, { resume: r.save() });
    const s = r.step;
    if (s.predict) r.predict(s.predict.options.findIndex(o => o.correct));
    assert.ok(!r.isDone(), s.id);
    if (s.commands) {
      if (s.id === 'lift') assert.ok(r.cord('P04').ok);
      if (s.id === 'join') assert.ok(r.cord('P04','P01').ok);
      for (const cmd of s.commands) {
        assert.ok(cmd.words?.length);
        assert.ok(!r.isDone(), 'last command matters in ' + s.id);
        const out = r.run(cmd.dev, cmd.text);
        assert.doesNotMatch(out.lines.join('\n'), /% (Invalid|Incomplete|Ambiguous)/, cmd.text);
      }
    } else {
      const fault = s.id === 'transfer' ? f : s.fresh.fault;
      if (s.id === 'transfer') assert.ok(L.cases[f] && s.reveal[f]);
      else assert.equal(r.hint().kind,'concept');
      assert.ok(!uplinkReady(r.eng));
      prove(r);
      assert.equal(r.isDone(),false);
      restore(r,fault);
      assert.ok(uplinkReady(r.eng));
      assert.equal(r.isDone(),false,'old readings are stale');
      prove(r);
    }
    const before = JSON.stringify(r.eng.s);
    assert.ok(r.finishTask(),s.id);
    assert.equal(JSON.stringify(r.eng.s),before);
    r.afterResult();
    if (r.phase === 'explain') r.answerExplain('I compared peer, port, speed and the local and gateway tests.');
    if (r.phase === 'check') assert.ok(r.answerCheck(s.check.options.findIndex(o => o.fault === f)).correct);
    r.next();
  }
  assert.equal(r.summary().completed,L.steps.length);
  assert.equal(r.summary().hints,1);
  assert.deepEqual(r.summary().gaveUp,[]);
});

test('TDR shows a saved sample until explicitly retested, including over a step restore', () => {
  const r = new LessonRun(L);
  r.run('SW1','enable');
  r.run('SW1',start);
  const first = r.run('SW1',read);
  assert.equal(first.frames[0].cable.meters,23);
  assert.ok(r.cord('P01').ok);
  r.eng.advance(62);
  const old = r.run('SW1',read);
  assert.deepEqual(old.lines, first.lines);
  assert.match(old.frames[0].detail,/predates/);
  r.enter(L.steps.findIndex(s => s.id === 'reflect'));
  const q = new LessonRun(L,{ resume:r.save() });
  q.run('SW1','enable');
  assert.deepEqual(q.run('SW1',read).lines,first.lines);
  assert.equal(q.isDone(),false);
  q.run('SW1',start);
  const now = q.run('SW1',read);
  assert.equal(now.frames[0].cable.meters,14);
  assert.equal(now.frames[0].cable.status,'Open');
  assert.ok(q.isDone());
  assert.ok(q.cord('P01','P04').ok);
  assert.equal(q.isDone(),false);
  // A save predating persistent samples had a numeric timestamp.
  q.eng.s.devices.SW1.tdrRun['Gi0/4'] = 0;
  assert.match(q.run('SW1',read).lines.join('\n'),/Normal/);
});

test('empty, serial, wrong network and healthy links produce different evidence', () => {
  const r = independent('missing-cord');
  const sw = PANELS.P;
  assert.ok(!r.cord('P01','P04').ok);
  assert.ok(r.cord(sw.switch,sw.serial).ok);
  const test = id => r.eng.linkStatus(r.eng.linkAt('SW1',id).id);
  assert.equal(test(sw.uplink).fault,'incompatible');
  assert.equal(r.cord(sw.switch,sw.router).ok, false, 'one cord per jack');
  assert.ok(r.cord(sw.serial).ok);
  assert.ok(r.cord(sw.extra,sw.router).ok);
  assert.ok(test(sw.spare).up);
  assert.equal(r.ctx().reaches('PC-A',r.v['R1-lan']),false);
  assert.ok(r.ctx().reaches('PC-A','PC-B'));
  r.reset();
  assert.deepEqual(r.eng.s.patch.cords,[]);
  restore(r,'missing-cord');
  r.run('SW1','show interfaces g0/4');
  r.run('PC-A','ping -n 1 10.20.30.126');
  r.run('PC-A','ping -n 1 10.20.30.100');
  assert.ok(!r.isDone(),'wrong switch interface');
  r.run('SW1','sh int g0/3');
  assert.ok(r.isDone());
  assert.ok(r.cord('P11').ok);
  assert.ok(!r.isDone(),'credit revoked after a late disconnect');
});
