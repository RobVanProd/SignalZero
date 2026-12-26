import test from 'node:test';
import assert from 'node:assert/strict';
import { practicePlan } from '../../src/field/plan.js';
import { practiceCSV } from '../../src/field/record.js';
import { recordJob } from '../../src/game/exam.js';
import { FIELD_MISSIONS } from '../../src/field/index.js';
import { EXAM_KEY, emptyExam, record } from '../../src/game/exam.js';
import { PROGRESS_KEY } from '../../src/game/progress.js';
import { POINTS } from '../../src/exam/syllabus.js';

const now = Date.UTC(2026, 11, 1);
function setUp() {
  const status = Object.fromEntries(FIELD_MISSIONS.map(m => [m.id, { time: 0 }]));
  const data = { [EXAM_KEY]: emptyExam(now), [PROGRESS_KEY]: { missions: {} } };
  const store = { load: key => structuredClone(data[key]) };
  const view = () => practicePlan(store, status, now);
  return { data, view, status, page: id => view().pages.find(p => p.id === id) };
}

test('every objective separates linked topics, additional course points, solo jobs and night calls', () => {
  const { data, status, view } = setUp();
  const saved = JSON.stringify([data,status]);
  const { domains, pages } = view();
  assert.equal(JSON.stringify([data,status]), saved, 'plans are read-only');
  assert.deepEqual(domains.map(d => d.pages.length), [8,4,5,3,5]);
  assert.equal(pages.length, 25);
  const ids = new Set(), practical = new Set();
  for (const { id, action, applied, on } of FIELD_MISSIONS) {
    assert.ok(action.length > 20 && applied.length, id);
    assert.equal(applied.length, new Set(applied).size, id);
    assert.ok(applied.every(k => on.includes(k)), id);
  }
  for (const o of pages) {
    assert.ok(o.jobs.length && o.missions.length && o.next, o.id);
    assert.equal(o.solo + o.rechecked + o.closed + o.n.held, 0);
    const associated = new Set(o.jobs.flatMap(j => j.points));
    assert.equal(associated.size, o.total);
    assert.ok(o.applied.length, o.id);
    assert.deepEqual(new Set([...o.applied, ...o.context]), associated);
    for (const p of o.context) assert.ok(!o.applied.includes(p));
    for (const p of associated) ids.add(p.id);
    for (const p of o.applied) practical.add(p.id);
  }
  assert.deepEqual(ids, new Set(POINTS.keys()));
  assert.equal(practical.size, 414);
  for (const id of ['5.5.nmap', '4.1.exploit']) assert.ok(!practical.has(id));
});

test('background links lead to the course and applied links take precedence for equal review needs', () => {
  const { data, page } = setUp();
  record(data[EXAM_KEY], 'local', { on: ['5.5.nmap'], right: false, now });
  assert.match(page('5.5').reason, /background/i);
  record(data[EXAM_KEY], 'local', { on: ['5.5.tester'], right: false, now });
  assert.ok(page('5.5').next.m.applied.includes('5.5.tester'));
});

test('a missed topic changes the recommendation without granting credit for the other activities', () => {
  const { data, status, page } = setUp();
  assert.equal(page('2.3').next.m.id, 'F16');
  record(data[EXAM_KEY], 'local', { on: ['2.3.guest'], right: false, now });
  data[PROGRESS_KEY].missions.M21 = { completions: 2 };
  assert.equal(page('2.3').next.m.id, 'F19');
  assert.equal(page('2.3').review.length, 1);
  assert.equal(page('2.3').missions.filter(m => m.done).length, 1);
  assert.equal(page('2.3').closed, 0);
  status.F18 = { solo: true, done: true, due: true };
  assert.equal(page('2.3').next.m.id, 'F18');
  status.F20.active = true;
  assert.equal(page('2.3').next.m.id, 'F20');
  assert.equal(page('2.3').n.held, 0);
  assert.equal(page('2.3').solo, 1);
});

test('practice snapshots link every lesson, call and course practical without adding progress',()=>{
  const {data,view}=setUp();
  const initial = JSON.stringify(data);
  const {pages} = view();
  assert.equal(new Set(pages.flatMap(o=>o.lessons.map(l=>l.id))).size,15);
  assert.equal(new Set(pages.flatMap(o=>o.calls.map(c=>c.id))).size,35);
  assert.equal(new Set(pages.flatMap(o=>o.practicals.map(p=>p.id))).size,47);
  for(const o of pages) {
    assert.ok(o.practicals.length && o.calls.length && o.lessons.length, o.id);
    for(const call of o.calls)
      assert.ok(call.stations.some(s=>o.jobs.some(j=>j.m.id===s.field)));
  }
  const csv = practiceCSV(pages);
  assert.equal(csv.trim().split('\r\n').length,26);
  assert.equal(JSON.stringify(data),initial);
});

test('progress record keeps separate evidence, escapes titles and exports no free text',()=>{
  const {data,status,view,page}=setUp();
  const progress=data[PROGRESS_KEY];
  const yesterday=now-24*3600000;
  const privateText='=a_private_note_with_a_command';
  progress.missions.M31={completions:3,latest:{receipt:[privateText]}};
  progress.lessons={L01:{transferExplained:privateText},L11:{firstSolo:{at:yesterday}}};
  progress.objectives={'2.3':{guided:[{t:yesterday,src:'M31'}],unguided:[{t:now,unguided:true}],transfer:{note:privateText}}};
  status.F16={time:now,solo:true,done:true,due:true};
  const task=page('2.3').practicals[0];
  for(const when of [yesterday,now]) recordJob(data[EXAM_KEY],task.id,{seed:2,score:1,aided:false,now:when,secs:15});
  const {pages}=view();
  const o=pages.find(o=>o.id==='2.3');
  assert.ok(o.night.delayed && o.night.unguided && o.night.transfer);
  const wireless=o.lessons.find(l=>l.id==='L11');
  assert.ok(wireless.solo && wireless.due && !wireless.rechecked);
  assert.equal(o.practicals[0].state,'held');
  assert.equal(o.n.held,0);
  assert.equal(o.solo,1);
  assert.equal(o.rechecked,0);
  assert.equal(o.due,1);
  const csv=practiceCSV(pages);
  assert.ok(!csv.includes(privateText));
  assert.ok(!csv.includes(String(now)));
  const row=csv.split('\r\n').find(s=>s.startsWith('"2.3",'));
  assert.ok(row.includes('"Yes","Yes","Yes","F16"'));
  assert.ok(!row.includes('undefined'));
  assert.match(practiceCSV([{...o,title:'A "test", title'}]),/"A ""test"", title"/);
});
