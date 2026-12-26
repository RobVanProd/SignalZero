import test from 'node:test';
import assert from 'node:assert/strict';
import { Engine } from '../../src/engine/engine.js';
import { Campaign } from '../../src/game/campaign.js';
import { checkFeedback,signoff } from '../../src/game/signoff.js';
import { MISSIONS,buildMissionStart,cli } from '../../src/content/missions.js';
import { buildDistrict } from '../../src/content/district.js';

function restored(index) {
  const eng = buildMissionStart(buildDistrict,Engine,index);
  const camp = new Campaign(eng);
  Object.assign(camp.st,{index,startT:eng.s.t,startEvent:eng.s.eventSeq,startChange:eng.s.changeSeq});
  const m = camp.mission;
  m.reference(eng);
  assert.equal(camp.evaluate().status,'verify',m.id);
  const run = cli(eng);
  const measure = (dev,line) => {
    camp.markBefore();
    run(dev,line);
    return checkFeedback(camp);
  };
  const rows = () => signoff(eng,m,camp.st);
  return {eng,camp,measure,rows};
}
const sw='ACCESS-SW',desk='DISPATCH-01',core='CORE-SRV',guest='GUEST-KIOSK';
const records = 'https://clinic.ops.example/health';

test('M01 accepts the displayed up state on either peer, including abbreviations. An unrelated show and an empty filter do not pass',()=>{
  const {eng,camp,measure,rows}=restored(0);
  measure(sw,'enable');
  for (const line of ['show version','sh int g0/2','show interfaces status | include Gi0/2']) {
    assert.match(measure(sw,line)?.text,/Gi0\/1/);
    assert.equal(camp.evaluate().status,'verify');
  }
  for (const [dev,line] of [['EDGE-RTR','sh ip int br'],['EDGE-RTR','show interfaces gi0/1'],[sw,'sh int stat']]) {
    measure(dev,'enable');
    assert.ok(measure(dev,line)?.accepted);
    assert.equal(rows()[0].at,dev);
    assert.equal(rows()[0].result,'Link up');
  }
  assert.ok(eng.s.events.at(-1).linksUp.includes('Gi0/1'));
  assert.equal(camp.evaluate().status,'won');
});

test('a DNS cache dump cannot confirm a lease and a working lease is recorded without the input line',()=>{
  const {camp,measure,rows}=restored(1);
  assert.match(measure(desk,'ipconfig /displaydns')?.text,/ipconfig \/all/);
  assert.equal(camp.evaluate().status,'verify');
  assert.ok(measure(desk,'ipconfig /renew')?.accepted);
  assert.match(rows()[0].result,/^10\.42\.10\./);
  assert.match(rows()[0].test,/10\.42\.10\.10/);
  assert.equal(camp.evaluate('command').status,'won');
});

test('the endpoint, path and certificate all belong to an HTTPS test',()=>{
  const {camp,measure}=restored(2);
  assert.match(measure(desk,'ping clinic.ops.example')?.text,/reachability/);
  assert.match(measure(core,'curl '+records)?.text,/workstation/);
  assert.match(measure(desk,'curl -k '+records)?.text,/certificate/);
  assert.equal(camp.evaluate().status,'verify');
  assert.ok(measure(desk,'curl -i '+records)?.accepted);
  assert.equal(camp.evaluate().status,'won');
  assert.ok(!MISSIONS[3].evidence[0].match({type:'http',host:desk,url:'https://backup.example.net/',status:200}));
});

test('guest policy needs an actual denied attempt and both proofs on the same revision, in either order',()=>{
  const {eng,camp,measure}=restored(4);
  const portal = 'curl https://portal.example.net';
  assert.match(measure(guest,'curl https://unknown.clinic.ops.example/')?.text,/DNS/);
  assert.ok(measure(guest,'curl '+records)?.accepted);
  assert.deepEqual(camp.evidenceStatus().map(r=>r.ok),[true,false]);
  eng.mutated('Refine the policy');
  assert.ok(measure(guest,portal)?.accepted);
  assert.deepEqual(camp.evidenceStatus().map(r=>r.ok),[false,true]);
  assert.ok(measure(guest,'ping 10.42.10.20')?.accepted);
  const {receipt}=camp.evaluate().result;
  assert.match(receipt[0].result,/200/);
  assert.equal(receipt[1].result,'No echo reply');
  assert.ok(receipt[0].seq<receipt[1].seq);
});

test('M08 counts the camera rows actually shown after a filter. Journal entries do not prove all 50 leases',()=>{
  const {camp,measure,rows}=restored(7);
  for (const line of ['journalctl -u named','dhcp-lease-list | head -n 6']) {
    assert.match(measure(core,line)?.text,/50 camera/);
    assert.equal(camp.evaluate().status,'verify');
  }
  assert.ok(measure(core,'dhcp-lease-list | grep CAMERAS')?.accepted);
  assert.equal(rows()[0].result,'50 listed');
  assert.equal(camp.evaluate().status,'won');
});

test('M09 requires a loss measurement across the actual uplink',()=>{
  const {camp,measure,rows}=restored(8);
  assert.match(measure(desk,'pathping 10.42.10.10')?.text,/missed the uplink/);
  assert.equal(camp.evaluate().status,'verify');
  assert.ok(measure(desk,'pathping backup.example.net')?.accepted);
  assert.equal(rows()[0].result,'0% loss');
  assert.equal(camp.evaluate().status,'won');
});

test('M12 cannot certify a route across the branch with a ping inside it',()=>{
  const {camp,measure}=restored(11);
  const router='BRANCH-RTR';
  measure(router,'enable');
  assert.match(measure(router,'ping 10.43.10.50 source g0/2')?.text,/return route/);
  assert.ok(!camp.evidenceStatus()[0].ok);
  assert.ok(measure(router,'ping 10.42.10.20 source g0/2')?.accepted);
  assert.ok(measure(desk,'ping 10.43.10.50')?.accepted);
  assert.equal(camp.evaluate().status,'won');
});
