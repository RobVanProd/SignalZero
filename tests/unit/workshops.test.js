import assert from 'node:assert/strict';
import test from 'node:test';
import { MISSIONS } from '../../src/content/missions.js';
import { COURSE } from '../../src/game/exam.js';
import { LESSONS } from '../../src/content/lessons.js';
import { FIELD_MISSIONS,fieldMission } from '../../src/field/index.js';
import { WORKSHOPS,latestWorkshop,workshopFor } from '../../src/field/workshops.js';
import { itinerary } from '../../src/field/route.js';
import { CALLS } from '../../src/field/calls.js';
import { DAY } from '../../src/field/run.js';

const open = () => Object.fromEntries(FIELD_MISSIONS.map(m=>[m.id,{}]));
const calls = () => Object.fromEntries(CALLS.map(c=>[c.id,{}]));
const finish = ids => ({lessons:Object.fromEntries(ids.map(k=>[k,{completedAt:1}]))});

test('every night incident has a walkthrough and the manual includes each assignment once', () => {
  const ids = MISSIONS.map(m=>m.id);
  const linked = new Set(LESSONS.flatMap(l=>l.prepares));
  assert.deepEqual([...linked].sort(),ids.sort());
  assert.deepEqual(COURSE.flatMap(unit=>unit.play).sort(),[...ids,...LESSONS.map(l=>l.id),'shift'].sort());
});

test('all suggested workshops refer to a real lesson and work order', () => {
  for(const [id,lessons] of Object.entries(WORKSHOPS)) {
    assert.ok(fieldMission(id));
    for(const lesson of lessons) assert.ok(LESSONS.some(l=>l.id===lesson));
  }
  const available = Object.values(WORKSHOPS).flat();
  assert.deepEqual(LESSONS.filter(l=>!available.includes(l.id)).map(l=>l.id),['L07']);
});

test('field, bench and district progress inform a suggestion, with a separate next field job', () => {
  const st=open(),c=calls(), get=(p,room=true) => workshopFor(itinerary(st,c),p,{},room);
  assert.equal(get(null).id,'L01');
  assert.equal(itinerary(st,c).next.id,'F01');
  const p=finish(['L01']);
  assert.equal(get(p),null);
  st.F01={time:4,done:true};
  assert.equal(get(p).id,'L06');
  assert.equal(itinerary(st,c).next.id,'F01');
  p.lessons.L06={completedAt:5};
  st.F01.solo=true;
  assert.equal(get(p).id,'M01');
  assert.equal(get(p,false),null);
  assert.equal(itinerary(st,c).next.id,'F02');
  p.missions={M01:{completions:1}};
  assert.equal(get(p).id,'M13');
  p.missions.M13={completions:1};
  assert.equal(get(p),null);
  assert.equal(get(finish(LESSONS.slice(0,6).map(l=>l.id))).id,'L07');
  assert.equal(get(finish(['L09','L11','L14'])).id,'L15');
  assert.equal(get(finish(['L05','L06','L07','L08','L12'])).id,'L24');
  assert.equal(get(finish(['L09','L11','L14','L15'])).id,'L06');
});

test('open work first, most recently touched lesson next, then due rechecks', () => {
  const st=open(),c=calls(), done=finish(['L01','L08']);
  done.lessons.L08.firstSolo={at:2};
  const pick = (saved,now) => workshopFor(itinerary(st,c),done,saved,false,now);
  const saved={L02:{i:4,startedAt:10,touched:30},L08:{i:5,startedAt:20},L03:{i:99,touched:40}};
  assert.equal(latestWorkshop(saved).id,'L02');
  assert.equal(pick(saved,DAY+2).id,'L02');
  assert.equal(pick(null,DAY+1),null);
  assert.equal(pick({},DAY+2).step,'transfer');
  st.F01={active:true,time:1};
  assert.equal(pick(saved,DAY+2),null);
  st.F01={due:true,solo:true,done:true,time:1};
  assert.equal(pick({},DAY+2),null);
  c.D01.active={started:3};
  assert.equal(pick(saved,DAY+2),null);
});
