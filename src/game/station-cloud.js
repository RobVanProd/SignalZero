// Tenant controls and isolated outage rehearsals. Both the success and
// failure cases use DNS, HTTPS and the clinic and lobby clients.
import { Engine } from '../engine/engine.js';
import { httpRequest,aaaaKey } from '../engine/services.js';
import { BOARD,TIMETABLE,GATES,ZONES,BOOT,NAT_SOURCE,pool,recovery,servicePlan } from '../engine/station-cloud.js';
import { fmtAddr } from '../engine/ipv6.js';

const routes = ['Internet gateway','NAT gateway','Drop'];
export const CLOUD_FIELDS = [
  {probe:['Probe port',[443,8080,8443]],path:['Probe path',['/live','/health','/ready']],target:['Request port',[443,8080,8443]]},
  {publicRoute:['Public default',routes],privateRoute:['Private default',routes],
    address:['NAT public address',[NAT_SOURCE,'198.51.100.43']], mapWorker:['Worker mapping',['Private','Public']]},
  {peer:['Route to catalog',['Public NAT','Peering link','Drop']],
    grant:['Peer return prefix',['10.62.16.0/24','10.62.17.0/24','10.62.16.0/23','10.62.16.0/22']],
    reply:['Reply destination ports',['443','8443','49152–65535']]},
  {east:['East workers',[0,1,2,3,4,5,6,7]],west:['West workers',[0,1,2,3,4,5,6,7]]},
  {standby:['Reserve region',Object.keys(BOOT)],interval:['Copy interval · min',[1,5,15,30]],
    records:['Move records',['A','AAAA','A + AAAA']],ttl:['Prepared TTL · s',[30,60,120,300]]},
];

const fault = [
  {probe:8443,path:'/live',target:8080},
  {privateRoute:'Internet gateway',address:'198.51.100.43',mapWorker:'Public'},
  {peer:'Public NAT',grant:'10.62.16.0/24',reply:'443'},
  {east:5,west:1},
  {standby:'Cold',interval:15,records:'A',ttl:300},
];
const baseline = {
  probe:8080,path:'/ready',target:8443,
  publicRoute:'Internet gateway',privateRoute:'NAT gateway',address:NAT_SOURCE,mapWorker:'Private',
  peer:'Peering link',grant:'10.62.16.0/23',reply:'49152–65535',
  east:3,west:3,standby:'Warm',interval:5,records:'A + AAAA',ttl:30,
};

function publish(s,region,both='A + AAAA') {
  if (both!=='AAAA') s.internet.names[BOARD] = GATES[region].v4;
  if (both!=='A') s.internet.names6[BOARD] = GATES[region].v6;
  (s.internet.ttl ||= {})[BOARD] = s.cloud.config.ttl;
}

const valid = (c,phase) => c && Object.entries(CLOUD_FIELDS[phase]).every(([key,[,choices]]) => choices.includes(c[key]));
export function beginCloud(eng,phase) {
  const s = eng.s;
  eng.evaluateFlows({record:false});
  const active = s.flows.filter(f=>f.id!=='cloud' && s.flowState[f.id]?.ok).map(f=>f.id);
  const config = {...baseline,...(phase<3?{east:2,west:2}:{}),...fault[phase]};
  s.cloud = {phase,config,baseline:active,readings:{}};
  for (const region of Object.keys(GATES)) {
    const sites = s.devices[region].services.nginx.sites;
    if (!sites.some(x=>x.station)) sites.push({station:true,names:[BOARD],cert:{names:[BOARD]},routes:{}});
  }
  publish(s,'PORTAL');
  if (!s.flows.some(f=>f.id==='cloud')) s.flows.push({
    id:'cloud',label:'Central Station departures',from:'GUEST-KIOSK',kind:'cloud',district:'public',
  });
  eng.mutated('Central Station · rehearsal ' + (phase+1),'incident');
  eng.evaluateFlows({record:false});
}

export function restoreCloud(eng,phase,camp) {
  const s = eng.s, site = s.cloud;
  if (site?.phase!==phase || !CLOUD_FIELDS.every((_,i)=>valid(site.config,i)) || !s.flows.some(f=>f.id==='cloud')) {
    beginCloud(eng,phase);
    camp.okSince = null;
    return;
  }
  if (!Array.isArray(site.baseline)) site.baseline = s.flows.filter(f=>f.id!=='cloud').map(f=>f.id);
  site.readings = {};
  for (const e of s.events) if (e.type==='station-test' && e.seq>camp.startEvent) site.readings[e.test] = e;
  eng.changed();
  eng.evaluateFlows({record:false});
}

export function deployCloud(eng,draft) {
  const s = eng.s, site = s.cloud;
  if (!site || !valid(draft,site.phase)) return false;
  const delta = Object.keys(CLOUD_FIELDS[site.phase]).filter(k=>site.config[k]!==draft[k]);
  if (!delta.length) return false;
  for (const k of delta) site.config[k] = draft[k];
  publish(s,'PORTAL');
  eng.mutated('Station tenant · ' + delta.map(k=>k+' '+draft[k]).join(' · '));
  eng.evaluateFlows({record:false});
  return true;
}

export function boardRequest(eng,from='GUEST-KIOSK',family=4,sport=52120,record=false) {
  const rng=eng.s.rngState;
  try {
    const r = httpRequest(eng,eng.s.devices[from],TIMETABLE,{record,sport,family});
    return {ok:r.status===200 && !!r.board,region:r.board?.region,zone:r.board?.zone,
      status:r.status,error:r.error?.msg,at:r.ip===undefined?null:fmtAddr(r.ip),cache:!!r.lookup?.fromCache};
  } finally { if (!record) eng.s.rngState=rng; }
}

function zoneCut(eng,cut) {
  const shadow = new Engine(eng.snapshot());
  const site = shadow.s.cloud;
  site.cut = cut;
  shadow.mutated('Rehearsal · cut ' + cut,'incident');
  const sample = boardRequest(shadow);
  const {capacity,peak} = pool(site);
  const ok = servicePlan(site).ok && sample.ok && sample.zone!==cut;
  const value = (sample.status?'HTTP '+sample.status:sample.error) + ' · ' + capacity + ' / ' + peak + ' requests/s';
  return {ok,value,cut,capacity,sample};
}

// Practice moving both records on a copy. Start after a preparation window
// in which the old TTL has elapsed. Prime each Windows cache just before the
// promotion, then test just before and at expiry of the fresh old answer.
// Only the test clock moves here. No live leases or caches are touched.
export function regionCut(eng) {
  const copy = new Engine(eng.snapshot());
  const s = copy.s, site = s.cloud,c=site.config;
  const plan = recovery(c);
  const clients = [['GUEST-KIOSK',4],['DISPATCH-01',6]];
  const read = () => clients.map(([from,family])=>boardRequest(copy,from,family,53011,true));
  s.t += plan.promotion;
  for (const [id] of clients) {
    delete s.devices[id].dnsCache[BOARD];
    delete s.devices[id].dnsCache[aaaaKey(BOARD)];
  }
  const before = read();
  site.promoted = true;
  publish(s,'BACKUP',c.records);
  copy.mutated('Rehearsal · move station hostname','incident');
  // Use the same addition as the DNS cache, even when the live clock
  // carries a fractional tick across a floating-point boundary.
  const expiry = s.t + c.ttl;
  s.t = expiry - 1;
  const stale = read();
  s.t = expiry;
  const after = read();
  const observed = before.every(r=>r.ok && r.region==='PORTAL') &&
    stale.every(r=>r.cache && r.status===503 && r.region==='PORTAL') &&
    after.every(r=>r.ok && !r.cache && r.region==='BACKUP');
  const value = ['Max data age ' + c.interval + ' min',plan.seconds + ' s at expiry',
    ...after.map((r,i)=>(i?'AAAA':'A') + ' ' + (r.ok?GATES[r.region].name:r.status||'failed'))].join(' · ');
  return {ok:plan.ok && observed,value,before,stale,after,seconds:plan.seconds};
}

export function cloudTest(eng,test) {
  const site = eng.s.cloud;
  if (!site) return;
  const {lanes,source,peer,picked} = pool(site);
  let result;
  if (test==='sweep' && site.phase===0) {
    const probes = Array.from({length:picked},(_,i)=>boardRequest(eng,'GUEST-KIOSK',4,52500+i));
    const healthy = probes.filter(r=>r.ok).length;
    result = {ok:healthy===picked && picked>0 && lanes.every(l=>l.picked===l.ready),
      value:picked ? healthy+' / '+picked+' targets served the departures page':'No targets to test'};
  } else if (test==='feed' && site.phase===1) {
    result = {ok:source.ok,value:(source.source?'Feed sees '+source.source:'No outbound connection') +
      ' · worker ' + (source.privateOnly?'private':'public')};
  } else if (test==='catalog' && site.phase===2) {
    result = {ok:peer.ok,value:['East','West','Adjacent'].map((name,i)=>name+(peer.routes[i].ok?' allowed':' blocked')).join(' · ')};
  } else if (ZONES.includes(test) && site.phase===3) result = zoneCut(eng,test);
  else if (test==='region' && site.phase===4) result = regionCut(eng);
  else return;
  const ev = eng.event({type:'station-test',test,...result});
  site.readings[test] = ev;
  return ev;
}
