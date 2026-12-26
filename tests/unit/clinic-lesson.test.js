import test from 'node:test';
import assert from 'node:assert/strict';
import { CLINIC_LESSON as L, clinicProof } from '../../src/content/clinic-lesson.js';
import { CLINIC_SITES, clinicDraw } from '../../src/content/clinic-cases.js';
import { PANELS } from '../../src/content/copper-bench.js';
import { LessonRun, lessonRecord } from '../../src/game/lesson.js';
import { actions, trials, faults } from '../clinic-repairs.mjs';

const states = r => clinicProof(r.ctx()).map(t => t.state);
const start = (site,fault) => new LessonRun(L,{seed: 10 * CLINIC_SITES.indexOf(site), startAt:'transfer', transferFault:fault});
function perform(r, steps) {
  let editor;
  for (const [device,...commands] of steps) {
    if (device === 'panel') {
      if (commands.length === 3) assert.ok(r.cord(commands.shift()).ok);
      assert.ok(r.cord(...commands).ok);
    } else if (device === 'edit') {
      const changed = editor.text.replace(r.v['PC-B'],r.v.SRV).replace('47 ; serial','48 ; serial');
      assert.notEqual(changed,editor.text);
      r.saveFile(editor.dev,editor.path,changed);
    } else for (const line of commands) {
      const response = r.run(device,line);
      assert.doesNotMatch(response.lines.join('\n'), /% (Invalid|Incomplete|Ambiguous)/, device + ' · ' + line);
      editor = response.editor;
    }
  }
}

function restore(r, fault) {
  perform(r, actions(fault,r.variant));
}
function accept(r) {
  const before = JSON.stringify(r.eng.s);
  assert.deepEqual(states(r),Array(5).fill('pass'));
  assert.equal(r.finishTask(),true);
  assert.equal(JSON.stringify(r.eng.s),before,'checking must not change the wire or warm caches');
}

for (const site of CLINIC_SITES) for (const fault of L.faults) {
  test('two independent clinic failures, both repair orders · ' + site + ' ' + fault, () => {
    for (const reversed of [false,true]) {
      const r = start(site,fault);
      assert.equal(r.variant,site);
      assert.equal(r.step.support,'independent');
      assert.deepEqual(states(r),Array(5).fill('pending'));
      assert.equal(r.revealed,null);
      assert.equal(r.hint(),null);
      const opts = r.step.check.options;
      assert.equal(new Set(opts.map(o => o.text)).size,4);
      assert.equal(opts.filter(o => o.fault === fault).length,1);
      const pair = faults(fault);
      if (reversed) pair.reverse();
      const checks = trials(r.v);
      perform(r,checks);
      assert.ok(states(r).includes('fail'));
      assert.ok(!r.finishTask());
      restore(r,pair[0]);
      perform(r,checks);
      assert.ok(states(r).includes('fail'),'remaining ' + pair[1]);
      assert.ok(!r.finishTask());
      restore(r,pair[1]);
      assert.equal(r.isDone(),false,'prior checks invalidated');
      assert.ok(states(r).includes('stale'));
      perform(r,checks.slice(0,-1));
      assert.equal(r.isDone(),false,'missing negative test');
      perform(r,checks.slice(-1));
      accept(r);
      assert.equal(r.afterResult(),'explain');
      r.answerExplain('My evidence for the two faults was recorded at the desk and router.');
      assert.equal(r.phase,'check');
      assert.equal(r.answerCheck(opts.findIndex(o => o.fault === fault)).correct,true);
      r.next();
      assert.equal(r.summary().diagnosisRight,true);
      assert.equal(r.summary().transferSite,site);
      assert.equal(r.summary().skipped,L.steps.length-1);
    }
  });
}

test('baseline, split the failures, two coached repairs, independent clinic with reloads', () => {
  let r = new LessonRun(L,{seed:12});
  while (!r.finished) {
    if (r.phase === 'read') { r.next(); continue; }
    r = new LessonRun(L, {resume:r.save()});
    const s = r.step;
    if (s.predict) r.predict(s.predict.options.findIndex(o => o.correct));
    assert.ok(!r.isDone());
    if (s.commands) {
      for (const cmd of s.commands) {
        assert.ok(!r.isDone(),cmd.text);
        perform(r,[[cmd.dev,cmd.text]]);
      }
      if (s.id === 'compare') assert.deepEqual(states(r),['pass','pass','fail','fail','pending'],'a DNS timeout is a failed test');
    } else {
      if (s.support === 'supported') assert.equal(r.hint().kind,'concept');
      for (const fault of faults(s.id === 'transfer' ? r.st.transferFault : s.fresh.fault)) restore(r,fault);
      perform(r,trials(r.v));
    }
    if (s.proof) accept(r);
    else assert.ok(r.finishTask(),s.id);
    r.afterResult();
    if (r.phase === 'explain') r.answerExplain('Two distinct root causes');
    if (r.phase === 'check') assert.ok(r.answerCheck(s.check.options.findIndex(o => o.fault === r.st.transferFault)).correct);
    r.next();
  }
  assert.equal(r.summary().completed,L.steps.length);
  assert.equal(r.summary().hints,2);
  assert.deepEqual(r.summary().gaveUp,[]);
});

test('a fresh address or a late disconnect expires the proof, restarting keeps the case and help', () => {
  let r = start('C','A1');
  const checks = trials(r.v);
  assert.match(r.showMe(),/missing/);
  for (const fault of faults('A1')) restore(r,fault);
  perform(r,checks);
  assert.ok(r.isDone());
  perform(r,checks.slice(0,1));
  assert.deepEqual(states(r),['pass','stale','stale','stale','stale']);
  perform(r,checks.slice(1));
  assert.ok(r.isDone());
  assert.ok(r.cord(PANELS.C.router).ok);
  assert.ok(!r.isDone());
  r.reset();
  assert.deepEqual(states(r),Array(5).fill('pending'));
  r = new LessonRun(L,{resume:r.save()});
  assert.equal(r.variant,'C');
  assert.equal(r.st.transferFault,'A1');
  assert.match(r.revealed,/missing/);
  assert.deepEqual(r.eng.s.patch.cords,[]);
});

test('repeat work draws a different plan and shares neither fault with the preceding call', () => {
  const draws = new Set();
  for (let seed=0;seed<20;seed++) {
    const first = clinicDraw(seed);
    draws.add(JSON.stringify(first));
    for (let next=0;next<12;next++) {
      const other = clinicDraw(next, first);
      assert.notEqual(first.transferSite,other.transferSite);
      assert.ok(!faults(first.transferFault).some(f => faults(other.transferFault).includes(f)));
    }
  }
  assert.equal(draws.size,20);
});

test('clinic record separates repair, cause identification, help and later transfer', () => {
  const summary = start('C','A2').summary();
  assert.equal(summary.diagnosisRight,false);
  const log = (old,ms,updates) => lessonRecord(old,{...summary,transferStartedAt:ms,...updates},ms + 200);
  let rec = log(null,1000,{});
  assert.equal(rec.firstSolo,null);
  const clean = {diagnosisRight:true,transferExplained:'Observed link speed and route'};
  rec = log(rec,2000,{...clean,gaveUp:['transfer']});
  assert.equal(rec.firstSolo,null);
  rec = log(rec,3000,clean);
  assert.equal(rec.firstSolo.wrote,true);
  assert.equal(rec.rounds.length,3);
  assert.equal(log(rec,3000,clean),rec);
  const other = {...clean,transferFault:'A1',transferSite:'D'};
  rec = log(rec,3200+86400000-1,other);
  assert.equal(rec.recheck,null);
  rec = log(rec,3200+86400000,{...other,transferSite:'C'});
  assert.equal(rec.recheck,null);
  rec = log(rec,3400+86400000,{...other,gaveUp:['transfer']});
  assert.equal(rec.recheck,null);
  rec = log(rec,3600+86400000,other);
  assert.equal(rec.recheck.site,'D');
  for (let i=0;i<15;i++) rec = log(rec,2*86400000+i,{});
  assert.equal(rec.rounds.length,12);
  assert.equal(rec.firstSolo.start,3000);
  assert.equal(rec.recheck.site,'D');
});
