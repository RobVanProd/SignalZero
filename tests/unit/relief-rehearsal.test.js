import test from 'node:test';
import assert from 'node:assert/strict';
import { Engine } from '../../src/engine/engine.js';
import { buildDistrict } from '../../src/content/district.js';
import { MISSIONS,buildMissionStart } from '../../src/content/missions.js';
import { rehearse,REHEARSALS } from '../../src/game/relief.js';
import { deployCloud } from '../../src/game/station-cloud.js';
import { emptyProgress,recordMission } from '../../src/game/progress.js';

// Outcomes for the standard repairs only. A different plan must yield
// the actual readings of that plan, even when it changes these answers.
const expected = [
  'A B B A B A A B A none',
  'B A B A A B B A A none',
  'A B B none A both B A A B',
  'A B A B A A B B A A',
  'B A none B A B A A B B',
  'A A B A B A A B A A',
  'A B A B A',
  'A B A B A',
].flatMap(row=>row.split(' '));
const outcome = ([a,b]) => a.ok ? b.ok ? 'both' : 'A' : b.ok ? 'B' : 'none';

test('each night incident has a different paired measurement. Both sides run on copies without touching the district',()=>{
  assert.deepEqual(Object.keys(REHEARSALS),MISSIONS.map(m=>m.id));
  const es=Object.values(REHEARSALS);
  assert.equal(new Set(es.map(t=>t.change)).size,es.length);
  const eng=buildMissionStart(buildDistrict,Engine,0);
  for (const [i,m] of MISSIONS.entries()) {
    if (i>0) m.setup?.(eng);
    m.reference(eng);
    if (m.aftershock) {
      eng.advance(m.aftershock.delay);
      m.aftershock.trigger(eng);
      eng.advance(50);
    }
    eng.evaluateFlows({record:false});
    const before=eng.snapshot(),seq=eng.rev;
    const trial=REHEARSALS[m.id];
    assert.equal(trial.tests.length,2);
    assert.notEqual(trial.tests[0].name,trial.tests[1].name);
    assert.ok(trial.why.length>60);
    const x=rehearse(eng,m.id);
    assert.deepEqual(eng.snapshot(),before,m.id+' changed the district');
    assert.equal(eng.rev,seq);
    for (const entry of [...x.before,...x.after]) {
      assert.equal(typeof entry.ok,'boolean');
      assert.ok(typeof entry.text==='string' && entry.text,m.id+' missing a reading');
      assert.doesNotMatch(entry.text,/undefined|NaN|nightshift|\[object/);
    }
    assert.equal(outcome(x.before),'both',m.id+' before '+JSON.stringify(x.before));
    assert.equal(outcome(x.after),expected[i],m.id+' after '+JSON.stringify(x.after));
    if (m.id==='M26') assert.equal(x.extra.ok,false);
    eng.advance(5);
  }
});

test('the zone rehearsal reflects alternate deployments and stores only the readings in the latest report',()=>{
  const index=MISSIONS.findIndex(m=>m.id==='M59'),m=MISSIONS[index];
  const eng=buildMissionStart(buildDistrict,Engine,index);
  assert.ok(deployCloud(eng,{east:3,west:4}));
  const x=rehearse(eng,m.id);
  assert.match(x.before[1].text,/360/);
  assert.match(x.after[1].text,/180/);
  assert.deepEqual(x,rehearse(eng,m.id));
  const p=emptyProgress();
  const record=(seconds,rehearsal)=>recordMission(p,m,{simSeconds:seconds,hints:0,receipt:[{at:'WALL'}],
    rehearsal,changeList:['do not persist here'],commands:42,completedAt:seconds});
  record(40,x);
  deployCloud(eng,{east:3,west:3});
  const y=rehearse(eng,m.id);
  record(60,y);
  const {best,latest}=p.missions[m.id];
  assert.equal(best.simSeconds,40);
  assert.equal(latest.simSeconds,60);
  assert.equal(latest.rehearsal.before[1].text,'270 requests/s');
  assert.equal(latest.changeList,undefined);
  assert.ok(JSON.stringify(latest).length<1024);
  assert.doesNotMatch(JSON.stringify(latest),/devices|do not persist/);
});
