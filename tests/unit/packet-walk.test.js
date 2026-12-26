import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMissionStart, MISSIONS } from '../../src/content/missions.js';
import { buildDistrict } from '../../src/content/district.js';
import { Engine } from '../../src/engine/engine.js';
import { execute, createSession } from '../../src/cli/index.js';
import { packetWalk, walkFindings } from '../../src/game/packet-walk.js';

const desk='DISPATCH-01', core='CORE-SRV', guest='GUEST-KIOSK';
const start=n=>buildMissionStart(buildDistrict,Engine,n-1);
const run=(e,who,cmd)=>{
  const {trace:probe,frames}=execute(e,createSession(e,who),cmd);
  return {cmd,probe,frames};
};
const rows=(...args)=>packetWalk(run(...args));
const changed=s=>s.fields.filter(f=>f.changed).map(f=>f.key);
const field=(s,key)=>s.fields.find(f=>f.key===key);

test('follow the actual VLAN tags, translated public IP and independent reply without touching the network',()=>{
  const e=start(13);
  const cap=run(e,desk,'curl https://backup.example.net/health');
  const before=e.snapshot(),record=structuredClone(cap);
  const example=packetWalk(cap);
  for (const [side,leg] of [['Request',cap.probe.fwd],['Reply',cap.probe.rep]]) {
    const movement=example.filter(s=>s.side===side && s.from);
    assert.deepEqual(movement.map(s=>[s.from,s.to]),leg.hops.filter(h=>h.kind==='l2').map(h=>[h.from,h.to]));
    assert.equal(movement[0].fields.filter(f=>f.changed).length,0);
    assert.equal(movement.filter(s=>s.routed).length,2);
    const translations=movement.filter(s=>s.translated);
    assert.equal(translations.length,1);
    const tr=translations[0];
    assert.equal(tr.from.dev,'EDGE-RTR');
    const src=field(tr,'Source IP'),dst=field(tr,'Destination IP');
    const limit=field(tr,'TTL');
    assert.equal(+limit.before - +limit.value,1);
    assert.ok(field(tr,'Source MAC').changed && field(tr,'Destination MAC').changed);
    if(side==='Request') {
      assert.equal(field(movement[0],'Destination IP').value,'203.0.113.20');
      assert.equal(movement[0].nh,'10.42.10.1');
      assert.deepEqual(changed(movement[1]),['802.1Q']);
      assert.equal(movement[1].tag,'VLAN 10');
      assert.equal(src.value,'198.51.100.2');
      assert.equal(dst.changed,false);
    } else {
      assert.equal(dst.before,'198.51.100.2');
      assert.equal(dst.value,'10.42.10.100');
      assert.equal(src.changed,false);
      assert.equal(movement.at(-1).tag,'Untagged');
      assert.deepEqual(changed(movement.at(-1)),['802.1Q']);
    }
  }
  assert.match(walkFindings(cap)[1][1],/SYN\/ACK/);
  assert.deepEqual(e.snapshot(),before);
  assert.deepEqual(cap,record);
});

test('the first stopping point can be a local neighbor lookup, a router, a filter or only the reply',()=>{
  const e=start(1);
  let x=rows(e,core,'ping -c 1 10.42.10.1');
  assert.equal(x.length,1);
  assert.ok(x[0].stop);
  assert.match(x[0].note,/10\.42\.10\.1/);
  MISSIONS[0].reference(e);
  x=rows(e,core,'ping -c 1 10.42.10.1');
  assert.ok(!x.some(s=>s.stop));
  assert.equal(x.at(-1).side,'Reply');
  const router=run(start(4),desk,'ping 203.0.113.20');
  assert.equal(router.probe.status,'ok','the error report comes back');
  assert.match(packetWalk(router).find(s=>s.stop).title,/No matching route at EDGE-RTR/);
  assert.match(walkFindings(router)[1][1],/ICMP error/);
  const acl=rows(start(7),guest,'ping 10.42.10.20');
  assert.equal(acl.at(-1).side,'Request');
  assert.match(acl.at(-1).note,/GUEST-IN.*30/);
  const lost=rows(start(18),'STAFF-LAPTOP','curl https://clinic.ops.example/health');
  assert.equal(lost.find(s=>s.stop).side,'Reply');
  assert.match(lost.at(-1).note,/10\.42\.10\.254/);
  assert.match(lost.at(-2).title,/Request reached CLINIC-APP/);
});

test('neighbor discovery and IPv6 routing use hop limits and never borrow an IPv4 ARP entry',()=>{
  const cmd='ping -6 backup6.example.net';
  const good=rows(start(13),desk,cmd);
  assert.match(good[0].note,/Neighbor Discovery/);
  assert.ok(good.some(s=>s.routed));
  for(const s of good.filter(s=>s.from)){
    assert.equal(field(s,'Source MAC'),undefined);
    assert.ok(field(s,'Hop limit'));
    assert.equal(s.translated,false);
  }
  const failed=rows(start(19),desk,cmd);
  assert.match(failed.find(s=>s.stop).note,/2001:db8:ffff:1::9/);
});

test('client DHCP recording distinguishes unanswered discovery, a relay, renewal and a refusal',()=>{
  const cmd='ipconfig /renew';
  const none=rows(start(2),desk,cmd);
  assert.equal(none[0].from.dev,'0.0.0.0');
  assert.equal(none[0].to.port,'Broadcast');
  assert.ok(none.at(-1).stop);
  const e=start(13);
  run(e,guest,'ipconfig /release');
  const dora=rows(e,guest,cmd);
  assert.equal(dora.length,5);
  assert.deepEqual(dora.slice(0,4).map(r=>r.title.split(' ')[1]),['Discover','Offer','Request','ACK']);
  assert.equal(dora[1].from.dev,'10.42.30.1');
  assert.match(dora[1].note,/CORE-SRV/);
  assert.equal(dora[3].fields[2].changed,false);
  const renew=rows(e,guest,cmd);
  assert.equal(renew.length,3);
  assert.match(renew[0].note,/renew directly/);
  assert.equal(renew[0].to.dev,'10.42.10.10');
  run(e,core,'systemctl stop isc-dhcp-server');
  const refused=rows(e,guest,cmd);
  assert.match(refused.at(-1).note,/ICMP/);
  assert.ok(refused.at(-1).stop);
  assert.deepEqual(packetWalk({frames:[]}),[]);
});

test('read-only walks handle self pings, DNS, a refused TCP connection and a range of actual command traces',()=>{
  const e=start(16);
  const tcp=run(e,desk,'curl https://clinic.ops.example/health');
  assert.match(walkFindings(tcp)[1][1],/TCP reset/);
  const local=rows(e,desk,'ping 127.0.0.1');
  assert.equal(local.filter(s=>s.from).length,0);
  let count=0;
  for(const who of [desk,guest,'NURSE-STATION','STAFF-LAPTOP','BRANCH-PC']){
    for(const cmd of ['ping 10.42.10.1','ping 10.42.10.20','ping 10.43.10.50','nslookup clinic.ops.example','tracert 203.0.113.20','ping -6 backup6.example.net','curl https://clinic.ops.example/health']) {
      const cap=run(e,who,cmd);
      if(!cap.probe)continue;
      count++;
      const text=JSON.stringify(packetWalk(cap));
      assert.doesNotMatch(text,/undefined|NaN|object Object/);
      assert.ok(walkFindings(cap).length);
    }
  }
  assert.ok(count>=23);
});
