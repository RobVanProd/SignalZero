// Central Station is a tenant on two managed public endpoints. Only
// tenant traffic enters this model. District clients, DNS, transport
// and hostname checks use the ordinary packet and service engines.
import { inSubnet,parseCidr,parseIp } from './ipv4.js';

export const BOARD = 'board.example.net';
export const TIMETABLE = 'https://' + BOARD + '/departures';
export const GATES = {
  PORTAL:{name:'Central', v4:'203.0.113.80', v6:'2001:db8:203::80'},
  BACKUP:{name:'Riverside',v4:'203.0.113.20',v6:'2001:db8:203::20'},
};
export const ZONES = ['east','west'];
export const RPS = 90;
export const DETECT = 30; // seconds
export const BOOT = { Cold:240,Warm:45,Hot:10 };
export const NAT_SOURCE = '198.51.100.42';
export const DEPARTURES = [
  {service:'04',destination:'Data Quay',track:2,minutes:6},
  {service:'07',destination:'River Clinic',track:3,minutes:12},
];

// The provider permits two worker subnets. Test real source addresses in
// each, plus the adjacent tenant. A broad return route is outside the grant.
export function peerPaths(c) {
  const network = parseCidr(c.grant);
  const includes = addr => !!network && inSubnet(parseIp(addr),network.ip,network.len);
  const reply = c.reply === '49152–65535';
  const routes = ['10.62.16.21','10.62.17.21','10.62.18.21'].map(addr => ({
    addr,forward:c.peer==='Peering link',route:includes(addr),
    reply,ok:c.peer==='Peering link' && includes(addr) && reply,
  }));
  const [east,west,adjacent] = routes;
  return {east,west,adjacent,routes,ok:east.ok && west.ok && !adjacent.route};
}

export function updateSource(c) {
  const internet = c.publicRoute==='Internet gateway';
  const source = internet && c.privateRoute==='NAT gateway' ? c.address :
    internet && c.privateRoute==='Internet gateway' && c.mapWorker==='Public' ? '203.0.113.94' : null;
  const privateOnly = c.mapWorker==='Private';
  return {internet,source,privateOnly,ok:source===NAT_SOURCE && privateOnly};
}

export function recovery(c) {
  const promotion = DETECT + BOOT[c.standby];
  // Worst case in this exercise: a fresh old answer just before the
  // switch. Detection and promotion happen before the address change.
  const seconds = promotion + c.ttl;
  const both = c.records === 'A + AAAA';
  return {promotion,seconds,both,ok:seconds <= 120 && c.interval <= 5 && both};
}

// The health listener is independent of the request listener. A warming
// process answers /live long before it can accept its first passenger query.
export function pool(site,cut=site.cut) {
  const c = site.config, peak = site.phase >= 3 ? 250 : 125;
  const source = updateSource(c), peer = peerPaths(c);
  const lanes = ZONES.map(zone=>{
    const present = cut!==zone;
    const warm = present && site.phase===0 && zone==='east' ? 1 : 0;
    const ready = present ? c[zone] : 0;
    const candidates = ready + warm;
    const probe = c.probe===8080 && ['/live','/ready'].includes(c.path);
    const picked = probe ? ready + (c.path==='/live'?warm:0) : 0;
    const routed = c.target===8443 && peer[zone].ok && source.source===NAT_SOURCE;
    const serving = routed ? Math.min(ready,picked) : 0;
    return {zone,present,warm,ready,candidates,picked,serving,capacity:serving*RPS};
  });
  const sum = key => lanes.reduce((n,z)=>n+z[key],0);
  const picked = sum('picked'), serving = sum('serving'), capacity = sum('capacity');
  const healthy = picked===serving && capacity>=peak && source.internet;
  return {lanes,source,peer,peak,picked,serving,capacity,healthy};
}

export function servicePlan(site) {
  const c = site.config, live = pool(site);
  if (!live.source.internet) return {ok:false,detail:'Public gateway has no return path'};
  if (!live.picked) return {ok:false,detail:'No targets passed the probe'};
  if (!live.source.ok) return {ok:false,detail:!live.source.privateOnly?'Public mapping on worker':'Timetable feed unavailable'};
  if (!live.peer.ok) return {ok:false,detail:live.peer.adjacent.route?'Return policy too broad':'Private catalog path incomplete'};
  if (!live.healthy) return {ok:false,detail:live.serving+' / '+live.picked+' targets ready · '+live.capacity+' requests/s'};
  if (site.phase>=3 && c.east+c.west>7) return {ok:false,detail:'Instance budget exceeded'};
  if (site.phase>=3 && !site.cut && ZONES.some(zone=>!pool(site,zone).healthy))
    return {ok:false,detail:'Insufficient capacity after a zone loss'};
  if (site.phase===4 && !recovery(c).ok) return {ok:false,detail:'Regional recovery outside targets'};
  return {ok:true,detail:live.capacity+' requests/s · board ready'};
}

// Both the clinic bench and station use the same stable assignment. A
// sweep can cover every eligible slot with consecutive source ports.
export function workerFor(p,sport) {
  if (!p.picked) return;
  let slot = sport % p.picked;
  for (const lane of p.lanes) {
    if (slot<lane.picked) return {zone:lane.zone,index:slot,ready:slot<lane.serving};
    slot-=lane.picked;
  }
}

export function boardResponse(site,region,path,sport) {
  const response = (status,body) => ({status,board:{region,zone:body.zone},body:JSON.stringify({region:GATES[region].name,...body})});
  const failed = reason => response(503,{reason});
  if (region!==(site.promoted?'BACKUP':'PORTAL')) return failed('Region inactive');
  const p = pool(site);
  if (!p.source.internet) return failed('Gateway unavailable');
  if (path==='/health') return response(200,{front:'ready'});
  if (path!=='/departures') return response(404,{reason:'Use /departures'});
  if (!p.picked) return failed('No targets passed the probe');
  const lane = workerFor(p,sport);
  if (!lane?.ready) return failed('Target not ready');
  if (p.capacity<p.peak) return failed('Peak demand exceeds capacity');
  return response(200,{zone:lane.zone,departures:DEPARTURES});
}
