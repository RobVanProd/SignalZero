import test from 'node:test';
import assert from 'node:assert/strict';
import { COMMISSION_LESSON as lab,commissionProof } from '../../src/content/commission-lesson.js';
import { connectDesks,inspection,policyReady,matchesStartup,pathsReady } from '../../src/content/commission-bench.js';
import { LessonRun } from '../../src/game/lesson.js';
import { instructions,casesAtSites,cli,config,reload } from '../workshop.mjs';
import { build } from '../commissioning.mjs';

function work(r,steps){
  for(const [dev,...cmds] of steps) {
    if(dev==='panel')assert.ok(r.cord(...cmds).ok);
    else if(dev==='release')assert.ok(connectDesks(r.eng),JSON.stringify(inspection(r.eng)));
    else cli(r,dev,...cmds);
  }
}

instructions(lab,{
  before(r,id){
    const p=build('P');
    if(id==='patch')assert.ok(r.cord('P04','P01').ok);
    if(id==='release')assert.ok(connectDesks(r.eng));
    if(id==='switch')work(r,p.rack);
    if(id==='build')work(r,p.gateways);
    if(id==='return')work(r,[['R2','show ip route'],p.fix.visitors]);
    if(id==='handover')work(r,[...p.verify,...p.save]);
  },
});

casesAtSites(lab,(r,id)=>{
  const {rack,gateways,fix,save,verify}=build(r.variant);
  assert.ok(commissionProof(r.ctx()).every(x=>x.state==='pending'));
  assert.equal(connectDesks(r.eng),false);
  assert.deepEqual(r.eng.s.devices.R1.subifs,{});
  work(r,rack);
  assert.equal(connectDesks(r.eng),false);
  work(r,gateways);
  assert.equal(connectDesks(r.eng),false);
  work(r,[...save,...verify]);
  assert.equal(r.isDone(),false,'unfinished handoff');
  assert.equal(pathsReady(r.eng),!['exit','staff','visitors'].includes(id));
  work(r,[fix[id]]);
  assert.equal(r.isDone(),false,'stale readings');
  work(r,verify);
  assert.equal(r.isDone(),!['exit','staff','visitors'].includes(id),'save exact device changes');
  work(r,save);
  assert.ok(r.isDone());
  config(r,'SW1','int g0/2','switchport trunk encapsulation dot1q','switchport mode trunk');
  assert.equal(r.isDone(),false);
  assert.equal(matchesStartup(r.eng,'SW1'),false);
  config(r,'SW1','int g0/2','switchport mode access','no switchport trunk encapsulation');
  assert.equal(matchesStartup(r.eng,'SW1'),true);
  work(r,verify.slice(0,-1));
  cli(r,'R2','show ip route connected');
  assert.equal(r.isDone(),false,'a connected table omits the static prefixes');
  cli(r,'R2','show ip route');
});

test('local review catches overbroad lists, shadowing, host-only permits and missing tags',()=>{
  let r=new LessonRun(lab,{startAt:'transfer',seed:0});
  const {rack,gateways}=build('C');
  work(r,[...rack,gateways[0]]);
  r=reload(r);
  assert.ok(policyReady(r.eng));
  const rule=text=>config(r,'R1','ip access-list extended VISITORS',text);
  for(const line of ['permit ip any any','permit udp any any eq 53','permit tcp any host '+r.v.SRV+' range 53 54',
    'permit tcp any host 192.168.42.123 eq 443','deny udp any any']){
    rule('5 '+line);
    assert.equal(connectDesks(r.eng),false,line);
    rule('no 5');
  }
  rule('no 10');
  rule('10 permit tcp host 192.168.42.171 host '+r.v.SRV+' eq 53');
  assert.equal(policyReady(r.eng),false);
  rule('no 10');
  rule('10 permit tcp 192.168.42.160 0.0.0.31 host '+r.v.SRV+' eq domain');
  assert.ok(policyReady(r.eng));
  const kept=structuredClone(r.eng.s.devices.R1.acls);
  rule('no 10');rule('no 20');
  assert.equal(policyReady(r.eng),false,'a list without a line lets everything through');
  r.eng.s.devices.R1.acls=kept;
  const allowed=text=>config(r,'SW1','int g0/4','switchport trunk allowed vlan '+text);
  for (const x of ['all','24','24,61,30']){
    allowed(x);
    assert.equal(connectDesks(r.eng),false);
  }
  allowed('24,61');
  config(r,'SW1','int g0/3','switchport access vlan 24');
  assert.equal(connectDesks(r.eng),false);
  config(r,'SW1','int g0/3','switchport access vlan 30');
  assert.ok(connectDesks(r.eng));
  assert.equal(reload(r).eng.s.install.leads,undefined);
});
