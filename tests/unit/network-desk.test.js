import test from 'node:test';
import assert from 'node:assert/strict';
import { Engine } from '../../src/engine/engine.js';
import { buildDistrict, patchConnect } from '../../src/content/district.js';
import { MISSIONS, buildMissionStart } from '../../src/content/missions.js';
import { STATIONS } from '../../src/world/layout.js';
import { coachSteps } from '../../src/content/coach.js';
import { Coach } from '../../src/game/coach.js';
import { deskSteps, deskTarget, linkInventory, portReading } from '../../src/game/network-desk.js';
import { SURVEY, surveyStop } from '../../src/engine/wireless.js';

const replay = n => buildMissionStart(buildDistrict,Engine,n-1);
const stations = new Map(STATIONS.map(st=>[st.id,st]));

test('desk offers every coached action except first-person movement, without changing room steps', () => {
  for(const m of MISSIONS) {
    const room=coachSteps(m.id), original=JSON.stringify(room);
    const steps=deskSteps(room);
    assert.deepEqual(steps.map(s=>s.id),room.map(s=>s.id).filter(id=>id!=='walk' && id!=='look'));
    for(const s of steps) {
      const goal=deskTarget(s);
      const slot=stations.get(goal?.station);
      assert.ok(slot,m.id+' '+s.id);
      assert.doesNotMatch(s.how,/press E\b|follow the marker|WASD/i);
      if(s.cmd) assert.equal(slot.dev,s.cmd.dev);
      if(s.open==='map:ipam') assert.equal(goal.tab,'ipam');
      if(goal.tab==='wireless') {
        assert.ok(SURVEY.some(stop=>stop.id===slot.id));
        const [x,z]=slot.stand;
        assert.equal(surveyStop({x,z}).id,slot.id);
      }
    }
    assert.equal(JSON.stringify(room),original);
  }
});

test('a desk save retains portable coaching progress without granting 3D movement experience', () => {
  const app={desk:true,mode:'campaign',settings:{},progress:{},eng:replay(1),campaign:{st:{}},
    sound:{ok(){}},hud:{say(){},coachPulse(){}},telemetry:{log(){}},saveProgress(){}};
  const coach=new Coach(app);
  coach.reset(MISSIONS[0]);
  assert.equal(coach.current().id,'map');
  coach.noteOpen('map');
  coach.update();
  assert.equal(coach.current().id,'open-sw');
  assert.deepEqual(app.campaign.st.coach.M01,['map']);
  assert.equal(app.progress.coachBasics,undefined);
  app.desk=false;
  coach.reset(MISSIONS[0],app.campaign.st.coach.M01);
  assert.equal(coach.current().id,'open-sw');
  coach.reset(MISSIONS[0]);
  assert.equal(coach.current().id,'look');
});

test('opening the live connection list at every incident leaves the simulator unchanged', () => {
  for(const [i,m] of MISSIONS.entries()) {
    const eng=replay(i+1);
    const before=JSON.stringify(eng.s);
    const {rows}=linkInventory(eng);
    assert.ok(before===JSON.stringify(eng.s),m.id+' mutated state');
    const st=eng.s;
    for (const l of Object.values(st.links)) {
      const includes=id=>rows.get(id)?.find(p=>p.id===l.id);
      const left=includes(l.a.dev),right=includes(l.b.dev);
      if([l.a,l.b].some(p=>st.devices[p.dev].powered===false)) {
        assert.ok(!left && !right,m.id+' showed an unpowered site');
        continue;
      }
      assert.ok(left && right,m.id+' lost a powered link '+l.id);
      assert.equal(left.up,eng.linkStatus(l.id).up);
      assert.equal(left.peer,l.b.dev);
      assert.equal(left.other,right.port);
      assert.equal(right.other,left.port);
      assert.equal(left.remote,right.local);
      assert.equal(right.remote,left.local);
      assert.doesNotMatch(portReading(left),/undefined|NaN/);
      if(l.media==='vpn'||l.media==='wifi') assert.doesNotMatch(portReading(left),/full|half|Mb\/s/);
    }
  }
});

test('a missing patch cable, shutdown, loop and duplex mismatch give different readings', () => {
  const first=replay(1);
  const links=e=>linkInventory(e).rows;
  const port=(rows,device,name='Gi0/1')=>rows.get(device).find(p=>p.port===name);
  const edge='EDGE-RTR', sw='ACCESS-SW';
  const rows=links(first);
  assert.equal(port(rows,edge),undefined);
  assert.equal(port(rows,sw),undefined);
  assert.equal(portReading(port(rows,edge,'Gi0/3')),'Admin down');
  assert.equal(rows.has('DIST-SW-B'),false);
  assert.ok(patchConnect(first,'P01','P04').ok);
  assert.equal(port(links(first),edge).peer,sw);
  assert.ok(links(replay(6)).get(sw).some(p=>p.up && p.state==='storm'));
  const mismatch=links(replay(9));
  assert.equal(portReading(port(mismatch,edge)),'Link up · full / half');
  assert.equal(portReading(port(mismatch,sw)),'Link up · half / full');
});
