import test from 'node:test';
import assert from 'node:assert/strict';
import { Engine } from '../../src/engine/engine.js';
import { BOARD,TIMETABLE,GATES,NAT_SOURCE,pool,servicePlan,recovery } from '../../src/engine/station-cloud.js';
import { boardRequest,cloudTest,deployCloud,regionCut } from '../../src/game/station-cloud.js';
import { Campaign,restoreShift } from '../../src/game/campaign.js';
import { MISSIONS,buildMissionStart } from '../../src/content/missions.js';
import { buildDistrict } from '../../src/content/district.js';
import { cli } from '../../src/content/faults.js';

const begin = MISSIONS.findIndex(m=>m.id==='M56');
const snapshot = buildMissionStart(buildDistrict,Engine,begin).snapshot();
const lobby = 'GUEST-KIOSK', desk = 'DISPATCH-01';
const v4 = 'curl -4 -i ' + TIMETABLE, v6 = 'curl -6 -i ' + TIMETABLE;

function start(phase) {
  const e = new Engine(structuredClone(snapshot)), c = new Campaign(e);
  c.begin(begin+phase);
  assert.equal(c.evaluate().status,'open');
  const site = e.s.cloud;
  assert.equal(site.phase,phase);
  const run = cli(e);
  const cmd = (dev,...lines)=>run(dev,...lines).lines.map(l=>l.text??l).join('\n');
  const check = () => { e.evaluateFlows({record:false}); return c.evaluate().status; };
  return {e,site,c,cmd,check,set:cfg=>deployCloud(e,{...site.config,...cfg})};
}

test('the public listener and a lucky 200 cannot mask a warming target', () => {
  const {e,site,c,cmd,check,set} = start(0);
  assert.match(cmd(lobby,'curl -i https://' + BOARD + '/health'),/200 OK/);
  assert.match(cmd(lobby,v4),/503 Service/);
  assert.equal(cloudTest(e,'sweep').ok,false);
  assert.equal(cloudTest(e,'feed'),undefined);
  assert.equal(set({target:22}),false);
  assert.ok(set({probe:8080,path:'/ready'}));
  assert.equal(pool(site).picked,4);
  assert.equal(pool(site).serving,0);
  assert.ok(set({target:8443,path:'/live'}));
  const original = e.snapshot();
  assert.ok(boardRequest(e).ok);
  assert.deepEqual(e.snapshot(),original);
  assert.equal(check(),'open');
  assert.match(cloudTest(e,'sweep').value,/4 \/ 5 targets/);
  assert.ok(set({path:'/ready'}));
  assert.equal(check(),'verify');
  assert.ok(!c.evidenceStatus()[0].ok);
  assert.match(cloudTest(e,'sweep').value,/4 \/ 4 targets/);
  assert.match(cmd(lobby,v4),/Data Quay/);
  assert.equal(check(),'won');
});

test('a registered NAT source and a private worker are separate requirements', () => {
  const {e,site,cmd,check,set} = start(1);
  assert.equal(pool(site).source.source,'203.0.113.94');
  set({privateRoute:'NAT gateway'});
  assert.notEqual(pool(site).source.source,NAT_SOURCE);
  set({address:NAT_SOURCE});
  assert.ok(boardRequest(e).ok);
  assert.equal(check(),'open');
  assert.ok(!cloudTest(e,'feed').ok);
  set({mapWorker:'Private',publicRoute:'Drop'});
  assert.equal(pool(site).source.source,null);
  assert.match(cmd(lobby,v4),/503 Service/);
  set({publicRoute:'Internet gateway'});
  assert.equal(check(),'verify');
  assert.ok(cloudTest(e,'feed').ok);
  cmd(lobby,v4);
  assert.equal(check(),'won');
});

test('the peer needs a private path and a stateless reply to both halls, with no grant for the next subnet', () => {
  const {e,site,c,cmd,check,set} = start(2);
  const paths = () => pool(site).peer.routes.map(r=>r.ok);
  set({reply:'49152–65535'});
  assert.deepEqual(paths(),[false,false,false]);
  set({peer:'Peering link'});
  assert.deepEqual(paths(),[true,false,false]);
  set({grant:'10.62.16.0/22'});
  assert.deepEqual(paths(),[true,true,true]);
  assert.ok(boardRequest(e).ok);
  assert.equal(check(),'open');
  assert.equal(cloudTest(e,'catalog').ok,false);
  set({grant:'10.62.16.0/23',reply:'443'});
  assert.deepEqual(paths(),[false,false,false]);
  set({reply:'49152–65535'});
  assert.deepEqual(paths(),[true,true,false]);
  assert.equal(check(),'verify');
  assert.ok(cloudTest(e,'catalog').ok);
  cmd(desk,v4);
  assert.ok(!c.evidenceStatus()[1].ok);
  cmd(desk,v6);
  assert.equal(check(),'won');
});

test('each zone must sustain the entire rush alone. Both valid placements and a budget apply', () => {
  const {e,site,c,cmd,check,set} = start(3);
  assert.ok(boardRequest(e).ok);
  const config = structuredClone(site.config);
  const down = cloudTest(e,'east'), up = cloudTest(e,'west');
  assert.equal(down.capacity,90);
  assert.equal(down.sample.status,503);
  assert.equal(up.capacity,450);
  assert.ok(up.ok);
  assert.equal(site.cut,undefined);
  assert.deepEqual(site.config,config);
  for (let east=0;east<=7;east++) for (let west=0;west<=7;west++) {
    const plan = servicePlan({...site,config:{...config,east,west}});
    assert.equal(plan.ok,east>=3 && west>=3 && east+west<=7,east+' east / '+west+' west');
  }
  set({east:4,west:3});
  assert.equal(check(),'verify');
  assert.ok(c.evidenceStatus().every(x=>!x.ok));
  assert.ok(cloudTest(e,'east').ok);
  set({east:3,west:4});
  assert.equal(check(),'verify');
  assert.ok(!c.evidenceStatus()[0].ok);
  assert.ok(cloudTest(e,'east').ok);
  assert.ok(cloudTest(e,'west').ok);
  cmd(lobby,v4);
  assert.equal(check(),'won');
});

test('a region loss exposes cached answers, independent A and AAAA moves and separate recovery targets', () => {
  const {e,site,cmd,check,set} = start(4);
  assert.equal(recovery(site.config).seconds,570);
  set({standby:'Warm',ttl:30,interval:5});
  cmd(lobby,v4);
  cmd(desk,v6);
  e.s.t+=0.937814;
  for (const [records,moved] of [['A',[true,false]],['AAAA',[false,true]],['A + AAAA',[true,true]]]) {
    set({records});
    const original=e.snapshot();
    const drill=regionCut(e);
    assert.deepEqual(e.snapshot(),original);
    assert.equal(drill.seconds,105);
    assert.deepEqual(drill.before.map(x=>x.at),[GATES.PORTAL.v4,GATES.PORTAL.v6]);
    assert.ok(drill.before.every(x=>x.status===200 && !x.cache));
    assert.ok(drill.stale.every(x=>x.cache && x.status===503));
    assert.ok(drill.after.every(x=>!x.cache));
    assert.deepEqual(drill.after.map(x=>x.region==='BACKUP'),moved);
    assert.deepEqual(drill.after.map(x=>x.ok),moved);
    assert.equal(drill.ok,moved.every(Boolean));
  }
  set({interval:15});
  assert.equal(check(),'open');
  assert.ok(!regionCut(e).ok);
  set({interval:5,ttl:60});
  assert.equal(check(),'open');
  assert.ok(!regionCut(e).ok);
  set({standby:'Hot'});
  assert.equal(check(),'verify');
  assert.ok(regionCut(e).ok);
});

test('a rehearsal follows the actual backup listener, survives resume and never replaces live client evidence', () => {
  const {e,c,cmd,check,set} = start(4);
  set({standby:'Warm',ttl:30,interval:5,records:'A + AAAA'});
  assert.equal(check(),'verify');
  e.s.devices.BACKUP.services.nginx.active=false;
  assert.ok(!cloudTest(e,'region').ok);
  e.s.devices.BACKUP.services.nginx.active=true;
  assert.ok(cloudTest(e,'region').ok);
  const {eng,camp}=restoreShift({s:e.snapshot(),camp:structuredClone(c.st)});
  assert.ok(eng.s.cloud.readings.region.ok);
  assert.equal(eng.s.internet.names[BOARD],GATES.PORTAL.v4);
  assert.equal(eng.s.internet.names6[BOARD],GATES.PORTAL.v6);
  const resumed = new Campaign(eng,camp);
  assert.deepEqual(resumed.evidenceStatus().map(x=>x.ok),[true,false,false]);
  const run=cli(eng);
  run(lobby,v4);
  run(desk,'curl -6 -k -i '+TIMETABLE);
  assert.equal(resumed.evaluate().status,'verify');
  assert.deepEqual(resumed.evidenceStatus().map(x=>x.ok),[true,true,false]);
  run(desk,v6);
  assert.equal(resumed.evaluate().status,'won');
  assert.equal(resumed.st.results.at(-1).id,'M60');
});
