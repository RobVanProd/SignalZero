import assert from 'node:assert/strict';
import test from 'node:test';
import { LessonRun } from '../../src/game/lesson.js';
import { OFFERS_LESSON as L, offersProof } from '../../src/content/offers-lesson.js';
import { deskPorts, policyReady, selectedOffer, watchDiscovery, inspectOffer } from '../../src/content/offers-bench.js';
import { healthUrl } from '../../src/content/service-bench.js';

const final=(seed=0)=>new LessonRun(L,{startAt:'transfer',seed});
const ports=r=>deskPorts(r.variant);
const commands=(r,dev,...lines)=>lines.forEach(l=>r.run(dev,l));
const sw=(r,...lines)=>commands(r,'SW1','enable',...lines);
const client=(r,...lines)=>commands(r,'PC-A',...lines);
const sample=r=>r.eng.s.mirror.history[0];
const proof=r=>offersProof(r.ctx()).map(p=>p.state);
const read=(r,what)=>{const s=sample(r); s.rows.forEach((x,i)=>{if (!what || x.name===what) inspectOffer(r.eng,s.n,i);});};
function capture(r,port=ports(r).a,dir='both') {
  assert.ok(watchDiscovery(r.eng,port,dir));
  client(r,'ipconfig /release','ipconfig /renew');
  return sample(r).rows;
}
function correct(r,fault=r.st.transferFault) {
  const p=ports(r);
  const plan={
    off:['ip dhcp snooping'],excluded:['ip dhcp snooping vlan '+p.vlan],
    trusted:['int '+p.b,'no ip dhcp snooping trust'],
    uplink:['int '+p.uplink,'ip dhcp snooping trust'],
    option:['no ip dhcp snooping information option'],
    'no-helper':['int g0/0','ip helper-address '+r.v.SRV],
  };
  commands(r,fault==='no-helper'?'R1':'SW1','enable','conf t',...plan[fault],'end');
}
function check(r,withAck=true) {
  capture(r);
  if(withAck) read(r,'ACK');
  sw(r,'show ip dhcp snooping','show logging');
  for(const id of ['PC-A','PC-B']) r.run(id,'curl -i '+healthUrl(r.v));
}

test('read the actual desk traffic, locate the source, and repair two different over-restrictive policies',()=>{
  const r=new LessonRun(L);
  for (const s of L.steps) {
    if(s.id==='transfer') break;
    assert.equal(s.id,r.step.id);
    if(s.kind==='explain') {r.next();continue;}
    if(s.predict) r.predict(0);
    assert.ok(!r.isDone(),s.id);
    if (s.support==='guided') {
      if(!['locate','guard'].includes(s.id)) watchDiscovery(r.eng,s.id==='ingress'?'Gi0/2':'Gi0/1',
        ['ingress','side'].includes(s.id)?'rx':'both');
      for (const {dev,text} of s.commands) r.run(dev,text);
      if (s.id==='compete') {
        assert.equal(selectedOffer(r.eng),r.v['PC-B']);
        assert.deepEqual(sample(r).rows.map(x=>x.from),['0.0.0.0',r.v['PC-B'],r.v['R1-lan'],'0.0.0.0',r.v['PC-B']]);
        assert.equal(sample(r).rows[3].serverIP,r.v['PC-B']);
        read(r,'Offer');
        assert.ok(!r.isDone());
      }
      if (s.id==='guard') assert.equal(selectedOffer(r.eng),r.v['PC-B']);
      if (s.id==='ingress') assert.equal(sample(r).rows[0].filtered,true);
      if(!['locate','guard'].includes(s.id)) read(r);
    } else if(s.id==='relay') {
      const rows=capture(r);
      assert.deepEqual(rows.map(x=>x.name),['Discover']);
      sw(r,'show ip dhcp snooping','show logging');
    } else if(s.id==='admit') {
      correct(r,'uplink');
      check(r);
    } else {
      r.run('R1','show ip int g0/1');
      assert.equal(s.proof(r.ctx())[0].state,'pending');
      r.run('R1','show ip int g0/0');
      correct(r,'option');
      check(r);
      assert.equal(s.proof(r.ctx())[0].state,'pass');
    }
    assert.ok(r.finishTask(),s.id);
    r.afterResult();r.next();
  }
});

test('renewing a previous lease cannot consume the armed discovery or prove new policy',()=>{
  const r=final();
  capture(r);
  correct(r);
  assert.equal(selectedOffer(r.eng),r.v['PC-B']);
  assert.equal(watchDiscovery(r.eng,'Gi0/999','both'),undefined);
  watchDiscovery(r.eng,ports(r).a,'both');
  client(r,'ipconfig /renew');
  assert.equal(sample(r).n,1);
  assert.equal(r.eng.s.mirror.renewal,true);
  assert.equal(selectedOffer(r.eng),r.v['PC-B']);
  assert.ok(!r.isDone());
  client(r,'ipconfig /release','ipconfig /renew');
  assert.equal(selectedOffer(r.eng),r.v.SRV);
  assert.equal(sample(r).n,2);
  const {rows}=sample(r);
  assert.deepEqual(rows.map(x=>[x.dir,x.name]),[['rx','Discover'],['tx','Offer'],['rx','Request'],['tx','ACK']]);
  assert.equal(rows[1].from,r.v['R1-lan']);
  assert.equal(rows[1].mac,rows[3].mac);
  assert.deepEqual(rows.slice(1).map(x=>x.serverIP),Array(3).fill(r.v.SRV));
  assert.equal(rows[1].gateway,r.v['R1-lan']);
});

test('viewpoint, retention and revision constrain what a participant can prove',()=>{
  const r=final();
  capture(r);
  correct(r);
  const p=ports(r);
  assert.deepEqual(capture(r,p.a,'rx').map(x=>x.name),['Discover','Request']);
  assert.deepEqual(capture(r,p.a,'tx').map(x=>x.name),['Offer','ACK']);
  assert.ok(!r.isDone());
  const blocked=capture(r,p.b,'rx');
  assert.equal(blocked.length,1);
  assert.equal(blocked[0].filtered,true);
  assert.equal(blocked[0].serverIP,r.v['PC-B']);
  assert.deepEqual(capture(r,p.uplink,'rx').map(x=>x.name),['Offer','ACK']);
  const last=sample(r).n;
  check(r,false);
  inspectOffer(r.eng,last,1);
  assert.ok(!r.isDone(),'old ACK');
  read(r,'ACK');
  assert.ok(r.isDone());
  sw(r,'conf t','interface '+p.b,'ip dhcp snooping trust','end');
  assert.deepEqual(proof(r),Array(7).fill('stale'));
  assert.ok(!r.isDone());
  capture(r);
  assert.equal(r.eng.s.mirror.history.length,6);
  assert.equal(inspectOffer(r.eng,1,0),undefined);
});

test('do not credit closing a desk, skipping the readout or trusting a spare port',()=>{
  const r=final();
  correct(r);
  const p=ports(r);
  const spare=Object.keys(r.eng.s.devices.SW1.ports).find(n=>![p.b,p.a,p.uplink].includes(n));
  sw(r,'conf t','int '+spare,'ip dhcp snooping trust','end');
  check(r);
  assert.ok(!policyReady(r.eng));
  assert.ok(!r.isDone());
  sw(r,'conf t','int '+spare,'no ip dhcp snooping trust','int '+p.b,'shutdown','end');
  check(r);
  assert.equal(proof(r).at(-1),'fail');
  assert.ok(!r.isDone());
  sw(r,'conf t','int '+p.b,'no shutdown','end');
  capture(r);
  sw(r,'show ip dhcp snooping | include enabled','show logging | include DHCPACK');
  assert.deepEqual(proof(r).slice(3,5),['stale','stale']);
  check(r);
  assert.ok(r.isDone());
});

for(const [i,site] of ['C','D'].entries()) for(const [j,fault] of L.faults.entries()) {
  test('recover fresh service and capture it on '+site+' / '+fault,()=>{
    const r=final(i*L.faults.length+j);
    assert.equal(r.variant,site);
    assert.equal(r.st.transferFault,fault);
    check(r);
    assert.ok(!r.isDone());
    if (j<3) assert.equal(selectedOffer(r.eng),r.v['PC-B']);
    else assert.ok(!selectedOffer(r.eng));
    correct(r);
    check(r,false);
    assert.ok(!r.isDone());
    const restored=new LessonRun(L,{resume:r.save({})});
    read(restored,'ACK');
    assert.deepEqual(proof(restored),Array(7).fill('pass'));
    assert.ok(restored.isDone());
  });
}
