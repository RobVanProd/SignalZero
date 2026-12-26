import test from 'node:test';
import assert from 'node:assert/strict';
import { Engine } from '../../src/engine/engine.js';
import { OPTICS, fiberReport, inlineClass, batteryReport } from '../../src/engine/plant.js';
import { changePlant, plantTest, powerDrill } from '../../src/game/plant.js';
import { Campaign, restoreShift } from '../../src/game/campaign.js';
import { buildDistrict } from '../../src/content/district.js';
import { MISSIONS, buildMissionStart } from '../../src/content/missions.js';
import { createSession, execute } from '../../src/cli/index.js';

const from = MISSIONS.findIndex(m => m.id === 'M41');
const seed = buildMissionStart(buildDistrict,Engine,from);
const saved = seed.snapshot();

function start(phase) {
  const e = new Engine(structuredClone(saved));
  const c = new Campaign(e);
  c.begin(from + phase);
  assert.equal(c.evaluate().status,'open');
  return { e,c,p:e.s.plant,edit:(k,v) => {
    assert.equal(changePlant(e,k,v),true,'change ' + k);
    return c.evaluate().status;
  }};
}

test('only compatible gigabit pairs achieve two-way light on the installed medium and distance', () => {
  for (const rack of Object.keys(OPTICS)) for (const carrier of Object.keys(OPTICS)) for (const strands of [1,2]) {
    const f = { rack,carrier,strands,crossed:true,soiled:false };
    const ok = strands === 1 ? ['DU','UD'].includes(rack+carrier) : rack+carrier === 'LXLX';
    assert.equal(fiberReport(f).ok,ok,rack+' '+carrier+' '+strands);
    if (strands === 2) assert.equal(fiberReport({...f,crossed:false}).up,false);
  }
  const { e,c,p,edit } = start(0);
  assert.equal(e.linkStatus('wan').fault,'optical');
  assert.equal(e.s.flowState.clinic.ok,true);
  assert.equal(e.s.flowState.backup.ok,false);
  assert.equal(e.s.flowState.voice.ok,false);
  assert.equal(plantTest(e,'meter').ok,false);
  assert.equal(edit('rack','LX'),'verify');
  assert.ok(e.s.flowState.backup.ok);
  assert.equal(c.evidenceStatus()[0].ok,false);
  assert.ok(plantTest(e,'meter').ok);
  assert.equal(c.evidenceStatus()[0].ok,true);
  assert.equal(edit('carrier','SX'),'open');
  assert.equal(edit('undo'),'verify');
  assert.ok(c.evidenceStatus().every(v => !v.ok));
  assert.ok(!changePlant(e,'rack','__proto__'));
  assert.ok(!changePlant(e,'doors'));
  assert.ok(!changePlant(e,'undo'));
  assert.ok(p.carrierUp);
});

test('polarity restores service with insufficient spare margin. The connector is identified from the distance trace', () => {
  const {e,c,p,edit} = start(1);
  assert.equal(fiberReport(p.fiber).outward.rx,null);
  assert.equal(edit('crossed'),'open');
  assert.ok(e.linkStatus('wan').up && e.s.flowState.backup.ok);
  const { outward:a,inward:b } = fiberReport(p.fiber);
  assert.deepEqual([a.loss,a.rx,a.margin,b.loss,b.rx,b.margin],[10.4,-16.9,2.1,3.4,-9.9,9.1]);
  assert.equal(plantTest(e,'meter').ok,false);
  assert.equal(plantTest(e,'trace').ok,false);
  for (const at of [0,2440,2500]) assert.ok(!changePlant(e,'clean',at));
  const at = a.events.find(ev => ev.loss > 0.5).at * 1000;
  assert.equal(edit('clean',at),'verify');
  assert.ok(!changePlant(e,'undo'));
  assert.equal(c.evidenceStatus().filter(v=>v.ok).length,0);
  assert.ok(plantTest(e,'trace').ok && plantTest(e,'meter').ok);
  assert.deepEqual(c.evidenceStatus().map(v=>v.ok),[true,true,false]);
  const restored = restoreShift({s:e.snapshot(),camp:structuredClone(c.st)});
  assert.ok(restored.eng.s.plant.readings.trace.ok);
  assert.ok(restored.eng.linkStatus('wan').up);
  assert.equal(new Campaign(restored.eng,restored.camp).evaluate().status,'verify');
  const damaged = e.snapshot();
  damaged.plant.fiber.rack = 'invalid';
  const fresh = restoreShift({s:damaged,camp:structuredClone(c.st)});
  assert.equal(fresh.eng.linkStatus('wan').up,false);
  assert.equal(fresh.camp.okSince,null);
});

test('either orientation of complementary wavelengths works without changing the copper handoff', () => {
  for (const [end,tx] of [['rack',1490],['carrier',1310]]) {
    const {e,p,edit} = start(2);
    assert.match(fiberReport(p.fiber).inward.issue,/wavelength/);
    assert.equal(edit(end,'D'),'verify');
    assert.equal(fiberReport(p.fiber).outward.src.tx,tx);
    assert.equal(e.s.links.wan.media,'copper');
    assert.ok(e.s.flowState.voice.metric.mos >= 4);
    assert.ok(!changePlant(e,'crossed'));
  }
});

test('802.3af power, switch configuration, administrative state and data carrier are separate', () => {
  const {e,c} = start(3);
  const sw = e.s.devices['DIST-SW-B'], phone = sw.ports['Gi0/6'];
  const sess = createSession(e,sw.id);
  const cmd = (...lines) => lines.map(text => execute(e,sess,text).lines.join('\n')).join('\n');
  assert.equal(e.linkStatus('swb-phone').fault,'power');
  assert.ok(phone.adminUp && phone.poeOff);
  assert.match(cmd('en','sh power inline'),/Gi0\/6 +never +off +0.0/);
  assert.match(cmd('show running-config interface g0/6'),/power inline never/);
  cmd('conf t','int g0/6','no shut','end');
  assert.ok(!e.linkStatus('swb-phone').up);
  cmd('conf t','int g0/6','power inline auto','end');
  e.evaluateFlows({record:false});
  assert.equal(c.evaluate().status,'verify');
  assert.equal(inlineClass(e,sw,phone),2);
  assert.ok(e.linkStatus('swb-phone').up && e.s.flowState.voice.ok);
  assert.match(cmd('sh power inline'),/Gi0\/6 +auto +on +7.0/);
  cmd('conf t','int g0/6','switchport access vlan 99','end');
  assert.equal(inlineClass(e,sw,phone),2,'the VLAN cannot withhold power');
  cmd('conf t','int g0/6','power inline never','end');
  assert.ok(!e.linkStatus('swb-phone').up);
  cmd('conf t','int g0/6','no power inline never','end');
  assert.ok(e.linkStatus('swb-phone').up);
});

test('a copied mains failure distinguishes startup, coverage and steady runtime', () => {
  const {e,c,p,edit} = start(4);
  const drill = () => {
    const before = JSON.stringify(e.s);
    const result = powerDrill(e);
    assert.equal(JSON.stringify(e.s),before);
    return result;
  };
  let r = drill();
  assert.ok(!r.access && !r.cams && !r.voice);
  assert.match(r.value,/Overload/);
  assert.equal(edit('print'),'open');
  r = drill();
  assert.ok(!r.access && r.cams && r.voice);
  assert.equal(edit('doors'),'open');
  r = drill();
  assert.ok(r.access && r.cams && r.voice && !r.ok);
  assert.equal(edit('screen'),'verify');
  assert.ok(drill().ok);
  assert.ok(plantTest(e,'mains').ok);
  assert.ok(c.evidenceStatus()[0].ok);
  assert.equal(edit('clock'),'verify');
  assert.ok(!c.evidenceStatus()[0].ok);
  assert.equal(batteryReport(e,p.outlets).minutes,30);
  assert.ok(drill().ok);
  edit('camera');
  r = drill();
  assert.ok(r.access && !r.cams && r.voice);
  assert.equal(e.s.flowState.cams.metric.reach,50);
});
