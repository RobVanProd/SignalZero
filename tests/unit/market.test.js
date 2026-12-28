import test from 'node:test';
import assert from 'node:assert/strict';
import { Engine } from '../../src/engine/engine.js';
import { parseIp,fmtIp,inSubnet } from '../../src/engine/ipv4.js';
import { MARKET,marketUrl,allocate,ANNEX,leaseReport,installedLeases,policy,opening,ROUTES } from '../../src/engine/market.js';
import { counterProbe,openingSample,marketChecks } from '../../src/engine/market-checks.js';
import { MARKET_FIELDS,deployMarket,marketError,marketTest,renewMarket } from '../../src/game/market.js';
import { Campaign,restoreShift } from '../../src/game/campaign.js';
import { checkFeedback } from '../../src/game/signoff.js';
import { buildDistrict } from '../../src/content/district.js';
import { MISSIONS,buildMissionStart } from '../../src/content/missions.js';
import { cli } from '../../src/content/faults.js';

const first=MISSIONS.findIndex(m=>m.id==='M66');
const station=buildMissionStart(buildDistrict,Engine,first-1);
MISSIONS[first-1].reference(station);
station.advance(5);
const base=station.snapshot();
const kiosk='GUEST-KIOSK',desk='DISPATCH-01';
const v4=phase=>'curl -4 -i '+marketUrl(phase);
const v6=phase=>'curl -6 -i '+marketUrl(phase);
const layout={
  stallNet:'10.81.12.0/25',stallGw:'10.81.12.126',
  tillNet:'10.81.12.128/26',tillGw:'10.81.12.190',
  coldNet:'10.81.12.224/28',coldGw:'10.81.12.238',
};
const annex={
  boothNet:'10.81.19.128/27',boothGw:'10.81.19.158',
  printNet:'10.81.19.160/28',printGw:'10.81.19.174',
};
const route={reserve:'E',relay:'R8',boothMode:'Private'};
const protect={protectA:'Private',protectB:'Private',protectC:'Private'};

function start(phase) {
  const e=new Engine(structuredClone(base)),c=new Campaign(e);
  c.begin(first+phase);
  assert.equal(c.evaluate().status,'open');
  const run=cli(e);
  const cmd=(where,line)=>run(where,line).lines.map(v=>v.text??v).join('\n');
  const check=()=>{e.evaluateFlows({record:false});return c.evaluate().status;};
  return {e,c,cmd,check,site:e.s.market,set:cfg=>deployMarket(e,cfg)};
}

test('a completed M65 shift gains an empty commission without losing the station or its history',()=>{
  assert.equal(first,65);
  assert.equal(base.market,undefined);
  assert.equal(base.internet.names[MARKET],undefined);
  const old={index:64,done:true,phase:'complete',hints:{M08:2},results:[{id:'M65',reputation:440}]};
  const {eng,camp}=restoreShift({s:structuredClone(base),camp:structuredClone(old)});
  const c=new Campaign(eng,camp);
  assert.equal(c.done,true);
  assert.equal(c.mission.id,'M65');
  c.next();
  assert.equal(c.evaluate().status,'open');
  assert.equal(c.mission.id,'M66');
  assert.equal(c.done,false);
  assert.equal(eng.s.market.config.stallNet,'');
  assert.equal(c.reputation,440);
  assert.deepEqual(camp.results,old.results);
  assert.deepEqual(camp.hints,old.hints);
  assert.ok(eng.s.market.baseline.includes('announcements'));
  assert.equal(eng.s.devices.PORTAL.services.nginx.sites.filter(s=>s.market).length,1);
  assert.equal(eng.s.flows.filter(f=>f.kind==='market').length,1);
});

test('the register commissions any free aligned chiller block and skips the router in each allocation',()=>{
  for (const start of [192,208,224]) for (const gw of [1,3,14]) {
    const r=allocate({...layout,coldNet:'10.81.12.'+start+'/28',coldGw:'10.81.12.'+(start+gw)});
    assert.equal(r.ok,true);
    assert.equal(r.unique,143);
    assert.deepEqual(r.rows.map(row=>row.room),[125,61,13]);
    for (const row of r.rows) {
      assert.equal(row.leases.length,row.clients);
      for (const ip of row.leases) {
        assert.ok(ip>=row.range.first && ip<=row.range.last);
        assert.notEqual(ip,row.gw);
        assert.ok(!inSubnet(ip,r.keep.ip,r.keep.len));
      }
    }
  }
  const plan=allocate(annex,ANNEX);
  assert.equal(plan.ok,true);
  assert.deepEqual(plan.rows.map(row=>row.room),[29,13]);
  assert.equal(plan.unique,29);
});

test('capacity, boundaries, reserved blocks and router usability have distinct failure readings',()=>{
  for (const [delta,issue] of [
    [{coldNet:'10.81.12.227/28'},/Host bits/],
    [{coldNet:'10.81.12.224/29',coldGw:'10.81.12.225'},/Short by 6/],
    [{coldNet:'10.81.12.192/27',coldGw:'10.81.12.200'},/smaller block/],
    [{coldGw:'10.81.12.224'},/Router must/],
    [{coldGw:'10.81.12.239'},/Router must/],
    [{coldGw:'10.81.12.200'},/Router must/],
    [{coldNet:'10.81.12.224/31'},/inside/],
    [{coldNet:'10.81.13.224/28'},/inside/],
  ]) {
    const r=allocate({...layout,...delta});
    assert.equal(r.ok,false);
    assert.match(r.rows[2].issue,issue);
  }
  const {e,cmd,set,check}=start(0);
  set({...layout,coldNet:'10.81.12.144/28',coldGw:'10.81.12.145'});
  assert.equal(marketTest(e,'size').ok,true);
  assert.match(marketTest(e,'register').value,/overlaps Chillers/);
  assert.equal(check(),'open');
  set({coldNet:'10.81.12.240/28',coldGw:'10.81.12.241'});
  assert.equal(marketTest(e,'size').ok,true);
  assert.match(marketTest(e,'register').value,/overlaps Signal crew/);
  assert.match(cmd(kiosk,v4(0)),/503 Service/);
  assert.equal(check(),'open');
});

test('only a fresh, readable, secure bulletin from the requested station can complete the register',()=>{
  const {e,c,cmd,set,check}=start(0);
  const before=e.snapshot();
  assert.ok(marketError(0,{stallNet:'10.81.12.256/25'}));
  assert.equal(set({...layout,path:'/basket'}),false);
  assert.equal(set({...layout,stallGw:'10.81.12.01'}),false);
  assert.equal(marketTest(e,'basket'),undefined);
  assert.equal(renewMarket(e),false);
  assert.deepEqual(e.snapshot(),before);
  assert.ok(set(layout));
  assert.equal(check(),'verify');
  assert.ok(marketTest(e,'register').ok);
  assert.match(cmd(kiosk,v4(0)),/"clients":143/);
  assert.ok(set({stallGw:'10.81.12.100'}));
  assert.equal(check(),'verify');
  assert.ok(c.evidenceStatus().every(r=>!r.ok));
  assert.ok(marketTest(e,'size').ok);
  assert.ok(marketTest(e,'register').ok);
  for (const [where,line] of [[desk,v4(0)],[desk,v6(0)],[kiosk,v4(1)],
    [kiosk,'curl -4 -I '+marketUrl(0)],[kiosk,'curl -4 -o NUL '+marketUrl(0)],[kiosk,'curl -4 -k -i '+marketUrl(0)]]) {
    c.markBefore();
    cmd(where,line);
    assert.equal(e.s.events.findLast(ev=>ev.type==='http').status,200);
    assert.equal(c.evaluate('command').status,'verify');
    assert.match(checkFeedback(c).text,/market page|certificate validation/);
  }
  assert.match(cmd(kiosk,'curl -4 -s '+marketUrl(0)),/Register ready/);
  assert.equal(check(),'won');
  assert.match(c.st.results[0].receipt.at(-1).result,/IPv4 · HTTP 200 · Register ready · 143/);
  c.next();
  assert.equal(c.mission.id,'M67');
  assert.equal(e.s.market.config.stallGw,'10.81.12.100');
  assert.equal(fmtIp(counterProbe(e).gateway),'10.81.12.190');
});

test('the till needs the correct switch, local network, listener, identity and basket',()=>{
  const {e,set,cmd,check}=start(1);
  const probe=()=>counterProbe(e);
  assert.match(cmd(desk,v6(1)),/Basket F17/);
  assert.equal(probe().link,true);
  assert.equal(probe().port.neighbor,'DEMO');
  assert.equal(probe().local,false);
  set({patch:'P2'});
  assert.equal(probe().link,false);
  set({patch:'P4'});
  assert.equal(probe().port.neighbor,'MARKET');
  assert.equal(probe().local,false);
  set({patch:'P3'});
  assert.equal(probe().local,true);
  assert.equal(probe().socket,false);
  assert.equal(check(),'open');
  set({tcp:'443'});
  assert.equal(probe().socket,true);
  assert.equal(probe().secure,true);
  assert.match(marketTest(e,'basket').value,/HTTP 200 · Counter ready/);
  assert.equal(check(),'open');
  set({path:'/missing'});
  assert.match(marketTest(e,'basket').value,/404/);
  assert.equal(check(),'open');
  set({path:'/basket'});
  assert.equal(check(),'verify');
  const before=e.snapshot();
  assert.equal(probe().ok,true);
  assert.deepEqual(e.snapshot(),before);
  const cert=e.s.devices.PORTAL.services.nginx.sites.find(s=>s.market).cert;
  cert.names=['board.example.net'];
  assert.equal(probe().socket,true);
  assert.equal(probe().secure,false);
  assert.match(marketTest(e,'basket').value,/Certificate rejected/);
  assert.equal(check(),'open');
  cert.names=[MARKET];
  assert.equal(check(),'verify');
  delete e.s.internet.names[MARKET];
  assert.match(marketTest(e,'basket').value,/Name lookup failed/);
  assert.equal(check(),'open');
});

test('future offers, a reservation and the two leases in use have independent state',()=>{
  const {e,c,site,set,check,cmd}=start(2);
  const planned=()=>leaseReport(site.config),installed=()=>installedLeases(site);
  assert.deepEqual(planned().candidates.map(d=>d.offers.map(o=>o.ms)),[[3,9],[4,12]]);
  assert.deepEqual(site.held.map(h=>h.server),['192.168.44.1','10.81.0.8']);
  assert.equal(site.held[1].ip,planned().pinned);
  const stale=structuredClone(site.held);
  set({u2:'Offline',owner:'scale'});
  assert.equal(planned().authorized,true);
  assert.equal(planned().links,false);
  assert.equal(marketTest(e,'sources').ok,false);
  set({u2:'Edge',u3:'Server'});
  assert.equal(planned().authorized,true);
  assert.match(marketTest(e,'sources').value,/extra trust/);
  set({u3:'Edge'});
  assert.equal(marketTest(e,'sources').ok,true);
  assert.deepEqual(site.held,stale);
  assert.equal(installed().ok,false);
  assert.equal(check(),'open');
  assert.ok(renewMarket(e));
  assert.equal(check(),'verify');
  assert.ok(c.evidenceStatus().every(r=>!r.ok));
  assert.equal(site.held[0].ip,planned().pinned);
  assert.equal(installed().label,true);
  assert.equal(renewMarket(e),false);
  const good=structuredClone(site.held);
  set({u2:'Server'});
  assert.equal(installed().ok,true);
  assert.equal(planned().authorized,false);
  assert.match(cmd(kiosk,v4(2)),/200 OK/);
  assert.equal(check(),'open');
  assert.deepEqual(site.held,good);
  assert.ok(renewMarket(e));
  assert.equal(installed().scale,false);
  assert.equal(installed().label,true);
  assert.match(cmd(kiosk,v4(2)),/"devices":1/);
});

test('a stale scale survives a save and no port setting silently grants a new address',()=>{
  const {e,c,set,check}=start(2);
  set({u1:'Edge',u2:'Edge'});
  assert.ok(renewMarket(e));
  assert.deepEqual(e.s.market.held,[null,null]);
  set({u1:'Server',owner:'scale'});
  assert.equal(check(),'open');
  const {eng,camp}=restoreShift({s:e.snapshot(),camp:structuredClone(c.st)});
  const resumed=new Campaign(eng,camp);
  assert.deepEqual(eng.s.market.held,[null,null]);
  assert.equal(resumed.evaluate().status,'open');
  assert.ok(renewMarket(eng));
  assert.equal(resumed.evaluate().status,'verify');
  assert.ok(marketTest(eng,'sources').ok);
  assert.ok(marketTest(eng,'renewals').ok);
  cli(eng)(kiosk,v4(2));
  assert.equal(resumed.evaluate().status,'won');
  resumed.next();
  assert.equal(resumed.mission.id,'M69');
  assert.ok(installedLeases(eng.s.market).ok);
  assert.deepEqual(eng.s.market.readings,{});
});

test('server approvals include silent ports and require every packing service to stay connected',()=>{
  const {site}=start(2);
  const {u1,u2,u3,owner}=MARKET_FIELDS[2],passing=[];
  for (const a of u1[1]) for (const b of u2[1]) for (const c of u3[1]) for (const holder of owner[1]) {
    const config={...site.config,u1:a,u2:b,u3:c,owner:holder};
    const r=leaseReport(config);
    if (r.ok && installedLeases({config,held:r.leases}).ok) passing.push([a,b,c,holder]);
  }
  assert.deepEqual(passing,[['Server','Edge','Edge','scale']]);
});

test('an exact routed filter still leaves adjacent stall traffic on the switch',()=>{
  const {e,site,cmd,set,check}=start(3);
  const read=()=>policy(site.config);
  assert.match(cmd(desk,v6(3)),/"reachable":2/);
  assert.equal(read().local.leaks.length,6);
  assert.ok(read().routes.every(r=>r.pass));
  assert.equal(read().exact,false);
  set({ruleA:'10.81.0.20/31'});
  assert.ok(read().routed);
  assert.equal(check(),'open');
  assert.deepEqual(read().routes.map(t=>t.pass),[true,true,false,false,false]);
  set({protectA:'Private',protectB:'Private'});
  assert.equal(read().local.leaks.length,4);
  assert.equal(marketTest(e,'neighbors').ok,false);
  set({protectC:'Private'});
  assert.equal(read().local.leaks.length,0);
  assert.equal(check(),'verify');
  set({ruleB:'10.81.250.0/24'});
  assert.deepEqual(read().routes.map(t=>t.pass),[true,true,false,false,false]);
  assert.equal(read().exact,false,'a permit outside the sampled destinations is still excess access');
  assert.equal(check(),'open');
  set({ruleA:'10.81.0.21/31',ruleB:''});
  assert.equal(read().valid,false);
  assert.match(marketTest(e,'routed').value,/network boundaries/);
  set({ruleA:'10.81.0.20/32',ruleB:'10.81.0.21'});
  assert.equal(check(),'verify');
  set({servicePort:'80'});
  assert.equal(read().reached,0);
  assert.match(cmd(desk,v6(3)),/503 Service/);
  assert.equal(check(),'open');
});

test('either host order or a two-address grant keeps the service reachable',()=>{
  const {site}=start(3);
  for (const [ruleA,ruleB] of [['10.81.0.20/31',''],['','10.81.0.20/31'],
    ['10.81.0.20','10.81.0.21'],['10.81.0.21/32','10.81.0.20/32']]) {
    const c={...site.config,...protect,ruleA,ruleB};
    assert.equal(policy(c).ok,true);
    assert.equal(policy({...c,protectA:'Shared'}).ok,false);
  }
});

test('the opening drill repeats the entire population on the surviving route and enforces local isolation',()=>{
  const {e,site,cmd,set,check}=start(4);
  set(annex);
  assert.equal(opening(site.config).receipts.length,29);
  assert.equal(opening(site.config).privacy.leaks.length,420);
  assert.match(cmd(kiosk,v4(4)),/200 OK/);
  assert.equal(check(),'open');
  set({boothMode:'Private'});
  assert.ok(marketTest(e,'normal').ok);
  assert.match(marketTest(e,'duct').value,/Shared duct down/);
  set({reserve:'C',relay:'R4'});
  const before=e.snapshot();
  for (const size of [1,2,20,21,22,29]) {
    const preview=openingSample(e,true,size);
    assert.equal(preview.count,Math.min(size,21));
    assert.equal(preview.ok,size<=21);
    assert.equal(preview.requested,size);
  }
  assert.deepEqual(e.snapshot(),before);
  assert.equal(marketTest(e,'duct').ok,false);
  const limited=openingSample(e,true);
  assert.equal(limited.leases.length,29);
  assert.equal(limited.count,21);
  assert.equal(limited.ok,false);
  set({reserve:'D'});
  assert.equal(openingSample(e,true).leases.length,0);
  assert.match(marketTest(e,'duct').value,/No trusted relay/);
  const options=MARKET_FIELDS[4],valid=[];
  for (const reserve of options.reserve[1]) for (const relay of options.relay[1]) for (const boothMode of options.boothMode[1]) {
    const candidate={...site.config,reserve,relay,boothMode};
    const cut=opening(candidate,true);
    const line=ROUTES.find(r=>r.id===reserve);
    assert.equal(cut.up,line.duct!=='Canal');
    if (cut.ok) valid.push([reserve,relay,boothMode]);
  }
  assert.deepEqual(valid,[['D','R7','Private'],['E','R8','Private']]);
  set(route);
  assert.equal(check(),'verify');
  const copy=e.snapshot();
  const cut=openingSample(e,true);
  assert.ok(cut.ok);
  assert.equal(new Set(cut.receipts).size,29);
  assert.ok(cut.receipts.every(ip=>inSubnet(ip,parseIp('10.81.19.128'),26)));
  assert.ok(cut.receipts.every(ip=>!inSubnet(ip,parseIp('10.81.19.176'),28)));
  assert.deepEqual(e.snapshot(),copy,'the rehearsal leaves the live population and clock alone');
  e.s.devices.PORTAL.services.nginx.active=false;
  assert.equal(openingSample(e,true).count,0);
  assert.equal(marketTest(e,'normal').ok,false);
  assert.equal(check(),'open');
});

test('the final order resumes only current proof and retains the forecourt after an equivalent circuit change',()=>{
  const {e,c,set,check,cmd}=start(4);
  set({...annex,...route});
  assert.equal(check(),'verify');
  assert.ok(marketTest(e,'normal').ok);
  cmd(kiosk,v4(4));
  assert.deepEqual(c.evidenceStatus().map(r=>r.ok),[true,false,true]);
  set({reserve:'D',relay:'R7'});
  assert.equal(check(),'verify');
  assert.ok(c.evidenceStatus().every(r=>!r.ok));
  assert.ok(marketTest(e,'duct').ok);
  const {eng,camp}=restoreShift({s:e.snapshot(),camp:structuredClone(c.st)});
  const resumed=new Campaign(eng,camp);
  assert.equal(resumed.evaluate().status,'verify');
  assert.deepEqual(resumed.evidenceStatus().map(r=>r.ok),[false,true,false]);
  assert.equal(eng.s.market.readings.duct.changeSeq,eng.s.changeSeq);
  assert.notEqual(eng.s.market.readings.normal.changeSeq,eng.s.changeSeq);
  assert.equal(eng.s.market.config.reserve,'D');
  assert.equal(eng.s.market.config.boothGw,annex.boothGw);
  assert.equal(policy(eng.s.market.config).ok,true);
  assert.ok(marketTest(eng,'normal').ok);
  cli(eng)(kiosk,v4(4));
  assert.equal(resumed.evaluate().status,'won');
  assert.equal(resumed.st.results[0].receipt.length,3);
  assert.match(resumed.st.results[0].receipt.at(-1).result,/Opening receipts · 29/);
  assert.ok(resumed.next().done);
});

test('a working market cannot certify an outage elsewhere, or carry evidence from a broken saved configuration',()=>{
  const {e,c,check,set}=start(4);
  set({...annex,...route});
  assert.equal(check(),'verify');
  e.s.devices['CLINIC-APP'].services.nginx.active=false;
  assert.equal(check(),'open');
  assert.equal(e.s.flowState.market.ok,true);
  assert.equal(c.evaluate().constraints[0].ok,false);
  e.s.devices['CLINIC-APP'].services.nginx.active=true;
  assert.equal(check(),'verify');
  assert.ok(marketTest(e,'normal').ok);
  const s=e.snapshot();
  s.market.config.stallNet='10.81.12.128/25';
  const {eng,camp}=restoreShift({s,camp:structuredClone(c.st)});
  const resumed=new Campaign(eng,camp);
  assert.equal(resumed.evaluate().status,'open');
  assert.ok(resumed.evidenceStatus().every(r=>!r.ok));
  assert.deepEqual(eng.s.market.readings,{});
  assert.ok(allocate(eng.s.market.config).ok);
  assert.ok(deployMarket(eng,{...annex,...route}));
  assert.ok(Object.values(marketChecks(eng)).every(v=>v.ok));
  assert.equal(resumed.evaluate().status,'verify');
});
