import { test } from 'node:test';
import { LessonRun } from '../../src/game/lesson.js';
import { pollReport } from '../../src/engine/operations.js';
import assert from 'node:assert/strict';
import { MONITOR_LESSON as lab,monitorProof } from '../../src/content/monitor-lesson.js';
import { pastServer } from '../../src/content/monitor-bench.js';
import { TRANSIT } from '../../src/content/network-bench.js';
import { fmtMask } from '../../src/engine/ipv4.js';
import { opsTest,configureOps } from '../../src/game/operations.js';
import { cli,config,page,casesAtSites,instructions } from '../workshop.mjs';

const act=(r,key,value)=>opsTest(r.eng,key,value);
const apply=r=>configureOps(r.eng,{port:161,counter:'ifHCOutOctets',threshold:765});
const journal=r=>cli(r,'SRV','journalctl -u rsyslog');
const calculate=r=>{
  const {samples}=act(r,'poll');
  act(r,'trap');
  const rate=samples && (samples[1]-samples[0])*8/60e6;
  return act(r,'file',rate);
};
const check=r=>{act(r,'marker');act(r,'series');journal(r);calculate(r);page(r);};

instructions(lab,{
  before(r,id){
    if(['base','offset'].includes(id))act(r,'marker');
    if(['series','filter'].includes(id))act(r,'series');
    if(id==='short'){
      const narrow=act(r,'poll');
      assert.equal(narrow.ok,false);
      assert.ok(Math.abs(narrow.samples[1]-narrow.samples[0])<2**32);
      apply(r);
      const wide=act(r,'poll');
      assert.equal(wide.samples[1]-wide.samples[0],6e9);
    }
    if(id==='compare'){act(r,'trap');act(r,'poll');}
    if(id==='manager'){
      apply(r);
      assert.match(calculate(r).value,/720 Mb\/s · below threshold/);
      cli(r,'R1','show interfaces g0/1');
    }
  },
  inspect(r,id,text){
    if(text==='end' && id==='filter')assert.ok(act(r,'series').ok);
    if(text==='end' && id==='sync')assert.ok(act(r,'marker').ok);
  },
  after(r,id){
    if(id==='rate')assert.match(calculate(r).value,/800 Mb\/s · high utilization alert/);
  },
});

casesAtSites(lab,(r,fault)=>{
  const old=pastServer(r.variant),v=r.v,t=TRANSIT[r.variant];
  r.eng.advance(6);
  check(r);
  const before=monitorProof(r.ctx());
  assert.equal(r.isDone(),false);
  if(fault==='return-route'){
    assert.equal(before.filter(t=>t.state==='pass').length,6);
    assert.equal(before.at(-1).state,'fail');
  }
  if(fault==='verbose')assert.ok(before[0].state==='pass' && before[1].state==='fail');
  if(fault==='reverse')assert.ok(before[3].state==='pass' && before[4].state==='fail');
  if(fault==='direction')assert.equal(r.eng.s.ops.readings.poll.samples[1]-r.eng.s.ops.readings.poll.samples[0],900000000);
  if(['time','both'].includes(fault))config(r,'R1','no ntp server '+old,'ntp server '+v.SRV);
  if(fault==='collector')config(r,'R1','no logging host '+old,'logging host '+v.SRV);
  if(['severe','verbose'].includes(fault))config(r,'R1','logging trap 5');
  if(fault==='return-route')config(r,'R2','ip route '+v.lan.net+' '+fmtMask(v.lan.len)+' '+t.r1);
  if(fault==='no-default')config(r,'R1','ip route 0.0.0.0 0.0.0.0 '+t.r2);
  apply(r);
  assert.equal(r.isDone(),false);
  assert.equal(monitorProof(r.ctx()).some(t=>t.state==='pass'),false);
  check(r);
  assert.ok(r.isDone());
  act(r,'series');
  assert.equal(r.isDone(),false,'an earlier marker cannot verify a fresh series');
  journal(r);
  assert.ok(r.isDone());
  act(r,'poll');
  assert.equal(r.isDone(),false,'rate has to match the latest poll');
  act(r,'file',800);
  assert.equal(r.isDone(),false,'the guided rate does not transfer');
  calculate(r);
});

test('a fractional live tick cannot add a phantom octet across an integer-width boundary',()=>{
  const r=new LessonRun(lab,{startAt:'rate'});
  r.eng.s.devices.R1.ports['Gi0/1'].counters.outOctets=7999999999.999999;
  const {samples}=pollReport(r.eng);
  assert.equal(samples[1]-samples[0],6e9);
});
