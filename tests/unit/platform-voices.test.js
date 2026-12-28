import test from 'node:test';
import assert from 'node:assert/strict';
import { Engine } from '../../src/engine/engine.js';
import { ARCHIVE, AUDIO_URL, BUFFER, LINK, delivery, membership, measurements, audioPlan, rush, failover } from '../../src/engine/platform-voices.js';
import { TIMETABLE } from '../../src/engine/station-cloud.js';
import { AUDIO_FIELDS, audioTest, deployAudio } from '../../src/game/platform-voices.js';
import { Campaign, restoreShift } from '../../src/game/campaign.js';
import { buildDistrict } from '../../src/content/district.js';
import { MISSIONS, buildMissionStart } from '../../src/content/missions.js';
import { cli } from '../../src/content/faults.js';
import { checkFeedback } from '../../src/game/signoff.js';

const first=MISSIONS.findIndex(m=>m.id==='M61');
const station=buildMissionStart(buildDistrict,Engine,first-1);
MISSIONS[first-1].reference(station);
station.advance(5);
const base=station.snapshot();
const kiosk='GUEST-KIOSK',desk='DISPATCH-01';
const v4='curl -4 -i '+AUDIO_URL,v6='curl -6 -i '+AUDIO_URL;
const quay='239.42.2.4',clinic='239.42.3.7';

function start(phase) {
  const e=new Engine(structuredClone(base)),c=new Campaign(e);
  c.begin(first+phase);
  assert.equal(c.evaluate().status,'open');
  const site=e.s.announcements;
  const run=cli(e);
  const cmd=(device,line)=>run(device,line).lines.map(l=>l.text??l).join('\n');
  const check=()=>{e.evaluateFlows({record:false});return c.evaluate().status;};
  const set=delta=>deployAudio(e,delta);
  return {e,c,site,cmd,check,set};
}

test('the end of The First Train stays playable, including an old completed shift',()=>{
  assert.equal(first,60);
  assert.equal(base.announcements,undefined);
  const old=new Engine(structuredClone(base)),run=cli(old);
  assert.match(run(desk,'curl -6 -i '+TIMETABLE).lines.join('\n'),/200 OK/);
  assert.match(run(desk,v6).lines.join('\n'),/404 Not Found/);
  const camp={index:59,done:true,phase:'complete',hints:{M01:1},results:[{id:'M60',reputation:440}]};
  const {eng,camp:saved}=restoreShift({s:old.snapshot(),camp:structuredClone(camp)});
  const c=new Campaign(eng,saved);
  assert.equal(c.done,true);
  assert.equal(c.mission.id,'M60');
  assert.ok(c.next().radio);
  assert.equal(c.done,false);
  assert.equal(c.mission.id,'M61');
  assert.equal(c.evaluate().status,'open');
  assert.deepEqual(saved.results,camp.results);
  assert.deepEqual(saved.hints,camp.hints);
  assert.equal(c.reputation,440);
  assert.ok(eng.s.announcements.baseline.includes('cloud'));
  assert.equal(eng.s.flows.filter(f=>f.id==='announcements').length,1);
});

test('six unicast streams overrun the trunk, broadcast reaches desks and a different group reaches no decoder',()=>{
  const {e,c,site,cmd,check,set}=start(0);
  const r=delivery(site);
  assert.deepEqual([r.copies,r.demand,r.full,r.total,r.captions],[6,13,false,0,true]);
  assert.ok(r.plays.every(p=>p.onWire && !p.heard));
  assert.match(cmd(kiosk,v4),/503 Service/);
  assert.match(audioTest(e,'taps').value,/No complete call/);
  assert.ok(set({mode:'Broadcast'}));
  assert.equal(check(),'open');
  assert.equal(audioTest(e,'speakers').ok,true);
  assert.equal(audioTest(e,'taps').ok,false);
  assert.deepEqual(delivery(site).taps,[true,true]);
  assert.match(cmd(kiosk,v4),/"east":3,"west":3,"captions":true/);
  assert.deepEqual(c.evaluate().goals.map(g=>g.ok),[false,true]);
  assert.ok(set({mode:'Multicast'}));
  assert.equal(site.config.group,clinic);
  assert.equal(check(),'open');
  assert.ok(delivery(site).plays.every(p=>p.reason==='Different group' && !p.onWire));
  assert.match(cmd(kiosk,v4),/"east":0,"west":0/);
  assert.ok(set({group:quay}));
  assert.ok(delivery(site).plays.every(p=>p.onWire && !p.heard && p.reason==='Wrong UDP port'));
  assert.equal(delivery(site).port,5005);
  assert.match(audioTest(e,'speakers').value,/E1 Wrong UDP port/);
  assert.match(cmd(kiosk,v4),/503 Service/);
  assert.equal(check(),'open');
  assert.ok(set({port:5004}));
  const fixed=delivery(site);
  assert.deepEqual([fixed.copies,fixed.demand,fixed.total,fixed.isolated],[1,3,6,true]);
  assert.equal(check(),'verify');
  assert.ok(c.evidenceStatus().every(r=>!r.ok));
  assert.ok(audioTest(e,'taps').ok);
  assert.ok(audioTest(e,'speakers').ok);
  assert.equal(check(),'verify');
  assert.match(cmd(kiosk,v4),/Service 04 to Data Quay from track 2/);
  assert.equal(check(),'won');
  const receipt=c.st.results[0].receipt;
  assert.equal(receipt.length,3);
  assert.match(receipt[2].result,/IPv4 · HTTP 200 · line 04 · East 3 · West 3 · captions live/);
});

test('West tags, untagged access and the excluded workshop remain independent controls',()=>{
  const {e,site,cmd,set,check}=start(1);
  assert.match(cmd(desk,v6),/"east":3,"west":0,"captions":true/);
  assert.ok(set({westTags:'12,42'}));
  assert.equal(delivery(site).total,5);
  assert.equal(delivery(site).plays.at(-1).reason,'Wrong access VLAN');
  assert.ok(audioTest(e,'tags').ok);
  assert.ok(!audioTest(e,'speakers').ok);
  for (const westTags of AUDIO_FIELDS[1].westTags[1]) for (const westVlan of AUDIO_FIELDS[1].westVlan[1]) {
    set({westTags,westVlan});
    const r=delivery(site);
    assert.equal(r.east,3);
    assert.equal(r.west,westTags==='12'?0:westVlan===42?3:2);
    assert.equal(r.captions,westTags!=='42');
    assert.equal(audioTest(e,'tags').ok,westTags==='12,42');
    assert.equal(check(),westTags==='12,42' && westVlan===42?'verify':'open');
  }
  set({westTags:'12,42,99',westVlan:42});
  assert.match(cmd(desk,v6),/200 OK/);
  assert.match(audioTest(e,'tags').value,/99 passed/);
  assert.equal(check(),'open');
  set({westTags:'42'});
  assert.match(cmd(desk,v6),/"east":3,"west":3,"captions":false/);
});

test('IGMP refreshes the correct VLAN and checks the other two listeners before pruning West',()=>{
  const {e,site,check,set,cmd}=start(2);
  assert.match(cmd(kiosk,v4),/200 OK/);
  assert.equal(membership(site,89).active,true);
  assert.equal(membership(site,90).active,false);
  assert.equal(delivery(site,{at:95}).total,0);
  set({querier:'VLAN 12'});
  assert.equal(audioTest(e,'age').ok,false);
  set({querier:'VLAN 42'});
  assert.equal(membership(site,95).last,90);
  assert.equal(delivery(site,{at:95}).total,6);
  const after=at=>delivery(site,{at,depart:true});
  assert.equal(after(14).total,6);
  assert.equal(after(16).west,0);
  assert.equal(after(29).west,0);
  assert.equal(after(30).west,2);
  assert.equal(audioTest(e,'age').ok,true);
  assert.equal(audioTest(e,'leave').ok,false);
  assert.equal(check(),'open');
  set({forward:'Flood',querier:'Off'});
  assert.equal(delivery(site,{at:95}).total,6);
  assert.equal(after(16).total,5);
  assert.deepEqual(after(16).taps,[true,true]);
  assert.equal(audioTest(e,'leave').ok,false);
  assert.equal(audioTest(e,'age').ok,false);
  assert.equal(check(),'open');
  set({forward:'Snoop',leave:'Check group'});
  assert.equal(audioTest(e,'leave').ok,true);
  assert.equal(check(),'open');
  set({querier:'VLAN 42'});
  const r=after(16);
  assert.deepEqual([r.east,r.west,r.wanted,r.isolated],[3,2,5,true]);
  assert.equal(r.plays.at(-1).joined,false);
  assert.equal(r.plays.at(-1).onWire,false);
  assert.equal(check(),'verify');
  const before=e.snapshot();
  measurements(site); audioPlan(site); after(30);
  assert.deepEqual(e.snapshot(),before);
  assert.equal(delivery(site).total,6);
});

test('queue accounting conserves every packet, including archive traffic held at the sender',()=>{
  const {e,site,check,set,cmd}=start(3);
  assert.match(cmd(desk,v6),/200 OK/);
  const initial=rush(site);
  assert.deepEqual(initial.chart.map(p=>p.waiting),[5,10,15,15,15,8,1,0,0,0]);
  assert.deepEqual([initial.voice.late,initial.captions.late,initial.archive.dropped],[80,50,40]);
  assert.throws(()=>{initial.chart[0].waiting=0;},TypeError);
  const winners=[];
  for (const priority of AUDIO_FIELDS[3].priority[1]) for (const limit of AUDIO_FIELDS[3].limit[1]) {
    set({priority,limit});
    const r=rush(site);
    assert.ok(r.peak<=BUFFER);
    assert.ok(r.chart.every(p=>p.offer<=limit && p.waiting<=BUFFER));
    assert.equal(r.voice.sent+r.voice.dropped,200);
    assert.equal(r.captions.sent+r.captions.dropped,100);
    assert.equal(r.archive.sent+r.archive.dropped+r.backlog,ARCHIVE);
    assert.ok(r.voice.sent+r.captions.sent+r.archive.sent<=LINK*100);
    assert.equal(check(),r.ok?'verify':'open');
    if (r.ok) winners.push([priority,limit]);
  }
  assert.deepEqual(winners,[['Audio + captions',8],['Audio + captions',9]]);
  assert.ok(audioTest(e,'rush').ok);
  assert.ok(!audioTest(e,'archive').ok);
  set({limit:4});
  assert.equal(rush(site).peak,0);
  assert.match(audioTest(e,'archive').value,/400 \/ 600 backup packets · 200 held · 0 dropped/);
  set({priority:'Audio first',limit:8});
  assert.ok(rush(site).sound);
  assert.ok(!rush(site).text);
  assert.ok(rush(site).copy);
});

test('a different valid shaper setting needs new measurements and stays in service on the next order',()=>{
  const {e,c,cmd,set,check}=start(3);
  set({priority:'Audio + captions',limit:8});
  assert.equal(check(),'verify');
  assert.ok(audioTest(e,'archive').ok);
  cmd(desk,v6);
  assert.deepEqual(c.evidenceStatus().map(r=>r.ok),[false,true,true]);
  assert.ok(set({limit:9}));
  assert.equal(check(),'verify');
  assert.ok(c.evidenceStatus().every(r=>!r.ok));
  assert.ok(audioTest(e,'rush').ok);
  const {eng,camp}=restoreShift({s:e.snapshot(),camp:structuredClone(c.st)});
  const resumed=new Campaign(eng,camp);
  assert.deepEqual(resumed.evidenceStatus().map(r=>r.ok),[true,false,false]);
  assert.equal(eng.s.announcements.config.limit,9);
  assert.equal(eng.s.announcements.readings.rush.changeSeq,eng.s.changeSeq);
  assert.notEqual(eng.s.announcements.readings.archive.changeSeq,eng.s.changeSeq);
  assert.ok(audioTest(eng,'archive').ok);
  assert.equal(resumed.evaluate().status,'verify');
  cli(eng)(desk,v6);
  assert.equal(resumed.evaluate().status,'won');
  resumed.next();
  assert.equal(resumed.mission.id,'M65');
  assert.equal(eng.s.announcements.config.limit,9);
  assert.equal(eng.s.announcements.config.group,clinic);
  assert.equal(eng.s.announcements.config.spareGroup,quay);
  assert.deepEqual(eng.s.announcements.readings,{});
  assert.equal(resumed.evaluate().status,'open');
});

test('one missed heartbeat and a real failure are separate trials on the River Clinic program',()=>{
  const {e,c,site,cmd,set,check}=start(4);
  assert.match(cmd(desk,v6),/Service 07 to River Clinic from track 3/);
  assert.ok(failover(site,false).promote);
  assert.equal(failover(site,false).overlap,0);
  assert.equal(audioTest(e,'gap').ok,false);
  assert.equal(failover(site,true).heard,0);
  set({spareTags:'12,42'});
  assert.equal(delivery(site,{reserve:true}).plays[0].reason,'Different group');
  set({spareGroup:clinic});
  const control=delivery(site,{reserve:true});
  assert.equal(control.port,5005);
  assert.ok(control.plays.every(p=>p.onWire && !p.heard));
  assert.match(audioTest(e,'cut').value,/Main down.*E1 Wrong UDP port/);
  set({sparePort:5004});
  assert.equal(failover(site,false).overlap,6);
  assert.equal(audioTest(e,'cut').ok,true);
  assert.equal(check(),'open');
  set({misses:0});
  assert.ok(audioTest(e,'gap').ok);
  assert.match(audioTest(e,'cut').value,/No promotion/);
  set({misses:5});
  assert.equal(failover(site,true).seconds,6);
  assert.equal(failover(site,true).heard,6);
  assert.ok(!audioTest(e,'cut').ok);
  set({misses:2,spareTags:'12,42,99'});
  assert.match(audioTest(e,'cut').value,/6 \/ 6 clear · captions live · 99 passed/);
  assert.equal(check(),'open');
  const options=AUDIO_FIELDS[4],winners=[];
  for (const spareGroup of options.spareGroup[1]) for (const spareTags of options.spareTags[1]) {
    for (const misses of options.misses[1]) for (const sparePort of options.sparePort[1]) {
      const trial={...site,config:{...site.config,spareGroup,sparePort,spareTags,misses}};
      if (audioPlan(trial).ok) winners.push([spareGroup,sparePort,spareTags,misses]);
    }
  }
  assert.deepEqual(winners,[[clinic,5004,'12,42',2],[clinic,5004,'12,42',3]]);
  set({misses:3,spareTags:'12,42'});
  assert.equal(check(),'verify');
  const before=e.snapshot();
  assert.equal(failover(site,true).seconds,4);
  assert.deepEqual(e.snapshot(),before);
  assert.ok(audioTest(e,'cut').ok);
  assert.ok(audioTest(e,'gap').ok);
  assert.equal(check(),'verify');
  cmd(desk,v6);
  assert.equal(check(),'won');
  assert.equal(c.st.results.at(-1).receipt.length,3);
  assert.match(c.st.results.at(-1).receipt.at(-1).result,/IPv6 · HTTP 200 · line 07/);
});

test('headers, hidden bodies, insecure reads, wrong clients and alternate paths cannot certify the transcript',()=>{
  const {e,c,cmd,set,check}=start(1);
  set({westTags:'12,42',westVlan:42});
  assert.equal(check(),'verify');
  assert.ok(audioTest(e,'tags').ok);
  assert.ok(audioTest(e,'speakers').ok);
  for (const [where,line] of [[kiosk,v4],[desk,v4],[desk,'curl -6 -i '+TIMETABLE],
    [desk,'curl -6 -I '+AUDIO_URL],[desk,'curl -6 -o NUL '+AUDIO_URL],
    [desk,'curl -6 -k -i '+AUDIO_URL]]) {
    c.markBefore();
    cmd(where,line);
    assert.equal(c.evaluate('command').status,'verify',line);
    assert.equal(e.s.events.findLast(ev=>ev.type==='http').status,200);
    assert.match(checkFeedback(c).text,/announcements|certificate validation/);
  }
  assert.deepEqual(c.evidenceStatus().map(r=>r.ok),[true,true,false]);
  c.markBefore();
  assert.match(cmd(desk,'curl -6 -s '+AUDIO_URL),/"line":"04"/);
  assert.equal(checkFeedback(c).accepted,true);
  assert.equal(c.evaluate('command').status,'won');
});

test('the public listener and all previously healthy services must still work after a local fix',()=>{
  const {e,c,set,check,cmd}=start(4);
  set({spareGroup:clinic,sparePort:5004,spareTags:'12,42',misses:2});
  assert.equal(check(),'verify');
  assert.ok(audioTest(e,'gap').ok);
  const nginx=e.s.devices.PORTAL.services.nginx;
  nginx.active=false;
  assert.equal(check(),'open');
  assert.ok(audioPlan(e.s.announcements).ok);
  assert.equal(e.s.flowState.announcements.transcript,false);
  assert.equal(e.s.flowState.announcements.ok,false);
  assert.match(e.s.flowState.announcements.detail,/transcript service/);
  assert.doesNotMatch(cmd(desk,v6),/200 OK/);
  nginx.active=true;
  assert.equal(check(),'verify');
  assert.ok(c.evidenceStatus().every(r=>!r.ok));
  const clinicServer=e.s.devices['CLINIC-APP'].services.nginx;
  clinicServer.active=false;
  assert.equal(check(),'open');
  assert.equal(e.s.flowState.announcements.ok,true);
  assert.equal(c.evaluate().constraints[0].ok,false);
});

test('drafts are atomic, tests belong to this order and damaged saved controls restart safely',()=>{
  const {e,c,set,check}=start(2);
  const before=e.snapshot();
  assert.equal(set({leave:'Check group',group:clinic}),false);
  assert.equal(set({leave:'Check group',querier:'VLAN 99'}),false);
  assert.equal(set({querier:'Off'}),false);
  assert.equal(audioTest(e,'speakers'),undefined);
  assert.equal(audioTest(e,'cut'),undefined);
  assert.deepEqual(e.snapshot(),before);
  set({querier:'VLAN 42',leave:'Check group'});
  assert.equal(check(),'verify');
  audioTest(e,'age');
  for (const change of [{westTags:'12'},{querier:'VLAN 99'}]) {
    const s=e.snapshot();
    Object.assign(s.announcements.config,change);
    const {eng,camp}=restoreShift({s,camp:structuredClone(c.st)});
    const resumed=new Campaign(eng,camp);
    assert.equal(resumed.evaluate().status,'open');
    assert.ok(resumed.evidenceStatus().every(r=>!r.ok));
    assert.deepEqual(eng.s.announcements.readings,{});
    assert.equal(eng.s.announcements.config.westTags,'12,42');
    assert.ok(deployAudio(eng,{querier:'VLAN 42',leave:'Check group'}));
    assert.equal(resumed.evaluate().status,'verify');
  }
});
