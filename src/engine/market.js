// The market is a closed commissioning bench. IPv4 ranges, port forwarding,
// leases and queue limits all derive from the submitted installation sheet.
// Only the public counter and bulletin use the district service engine.
import {parseCidr,parseIp,fmtIp,fmtCidr,networkOf,broadcastOf,hostRange,overlaps,inSubnet} from './ipv4.js';

export const MARKET='market.example.net';
export const PATHS=['/register','/basket','/leases','/shared','/annex'];
export const marketUrl=phase=>'https://'+MARKET+PATHS[phase];

export const FORECOURT={
  name:'Forecourt',pool:'10.81.12.0/24',keep:'10.81.12.240/28',
  groups:[['stall','Stalls',90],['till','Tills',42],['cold','Chillers',11]],
};
export const ANNEX={
  name:'Annex',pool:'10.81.19.128/26',keep:'10.81.19.176/28',
  groups:[['booth','Booths',21],['print','Printers',8]],
};
const inside=(a,b)=>a.len>=b.len && inSubnet(a.ip,b.ip,b.len);
const touches=(a,b)=>overlaps(a.ip,a.len,b.ip,b.len);
const hosts=(range,gw,n)=>{
  const out=[];
  for (let ip=range.first;ip<=range.last && out.length<n;++ip) if (ip!==gw) out.push(ip);
  return out;
};

// The router consumes one ordinary host address in every LAN. A /31
// point-to-point link or a host route cannot commission a client LAN.
export function allocate(c,plan=FORECOURT) {
  const pool=parseCidr(plan.pool), keep=parseCidr(plan.keep);
  const rows=plan.groups.map(([key,name,clients])=>{
    const net=parseCidr(c[key+'Net']),gw=parseIp(c[key+'Gw']);
    const row={key,name,clients,net,gw};
    if (!net) return {...row,issue:'Enter the network and /prefix'};
    if (!inside(net,pool) || net.len>30) return {...row,issue:'Use a LAN inside '+plan.pool};
    if (net.ip!==networkOf(net.ip,net.len))
      return {...row,issue:'Host bits set · block starts at '+fmtCidr(net.ip,net.len)};
    row.aligned=true;
    const range=row.range=hostRange(net.ip,net.len);
    row.room=range.count-1;
    const fits=clients<=row.room;
    const smallest=32-Math.ceil(Math.log2(clients+3)); // network, broadcast and one router
    const valid=gw!==null && gw>=range.first && gw<=range.last;
    row.leases=valid?hosts(range,gw,clients):[];
    row.issue=!fits?'Short by '+(clients-row.room)+' client addresses' :
      net.len<smallest?'A smaller block can hold this group' :
      !valid?'Router must be a usable address in this LAN':'';
    return row;
  });
  for (const r of rows) if (r.aligned) {
    const other=rows.find(o=>o!==r && o.aligned && touches(r.net,o.net));
    r.conflict=touches(r.net,keep)?'Signal crew':other?.name;
  }
  const boundaries=rows.every(r=>r.aligned && !r.conflict);
  const addresses=rows.every(r=>!r.issue);
  const required=rows.reduce((n,r)=>n+r.clients,0);
  const assigned=rows.flatMap(r=>r.leases || []);
  const unique=new Set(assigned).size;
  return {plan,rows,pool,keep,required,unique,addresses,boundaries,
    ok:boundaries && addresses && unique===required};
}

export const SOCKETS=[
  {id:'P1',neighbor:'DEMO',vlan:14},
  {id:'P2'},
  {id:'P3',neighbor:'MARKET',vlan:22},
  {id:'P4',neighbor:'MARKET',vlan:21},
];

export function counterLink(c) {
  const port=SOCKETS.find(p=>p.id===c.patch);
  const plan=allocate(c),till=plan.rows[1];
  const link=!!port?.neighbor;
  const local=link && port.neighbor==='MARKET' && port.vlan===22 && plan.ok;
  return {port,link,local,address:till.leases?.[0],gateway:till.gw};
}

// Packets are observed at the switch before filtering. In this exercise
// clients take their first admitted offer. Correcting the switch leaves
// existing bindings untouched until the operator requests a fresh exchange.
export const CLIENTS=[
  {id:'scale',name:'Scale S7',mac:'02:81:12:04:00:17'},
  {id:'label',name:'Label printer',mac:'02:81:12:04:00:71'},
];
export const HANDOFFS=[
  {key:'u1',name:'U1',asset:'Till relay',server:'10.81.0.8',times:[9,4]},
  {key:'u2',name:'U2',asset:'Packing table',server:'192.168.44.1',times:[3,12]},
  {key:'u3',name:'U3',asset:'Sign writer'},
];

export function leaseReport(c) {
  const plan=allocate(c),till=plan.rows[1];
  const pinned=till.range && (till.range.last===till.gw?till.range.last-1:till.range.last);
  const candidates=CLIENTS.map((client,i)=>{
    const offers=HANDOFFS.filter(h=>h.server && c[h.key]!=='Offline').map(h=>{
      const approved=h.key==='u1';
      return {...h,approved,admitted:c[h.key]==='Server',ms:h.times[i],
        ip:approved?(c.owner===client.id?pinned:till.leases?.[i+2]):parseIp('192.168.44.'+(60+i)),
        gateway:approved?till.gw:parseIp(h.server)};
    }).sort((a,b)=>a.ms-b.ms);
    const pick=offers.find(o=>o.admitted);
    return {...client,offers,lease:pick?{server:pick.server,gateway:pick.gateway,ip:pick.ip}:null};
  });
  const leases=candidates.map(d=>d.lease);
  const authorized=candidates.every(d=>d.offers.filter(o=>o.admitted).length===1 &&
    d.lease?.server===HANDOFFS[0].server);
  const links=HANDOFFS.every(h=>c[h.key]!=='Offline');
  const trusted=HANDOFFS.filter(h=>c[h.key]==='Server').map(h=>h.name);
  const bound=c.owner===CLIENTS[0].id;
  return {pinned,candidates,leases,trusted,links,authorized,bound,
    ok:plan.ok && links && authorized && trusted.length===1 && bound};
}

export function installedLeases(site) {
  const next=leaseReport(site.config);
  const till=allocate(site.config).rows[1];
  const ok=next.candidates.map((_,i)=>{
    const actual=site.held?.[i];
    return !!till.range && actual?.server===HANDOFFS[0].server && actual.gateway===till.gw &&
      actual.ip>=till.range.first && actual.ip<=till.range.last && actual.ip!==till.gw &&
      (i===0 ? actual.ip===next.pinned : actual.ip!==next.pinned);
  });
  return {ok:ok.every(Boolean),scale:ok[0],label:ok[1],next};
}

// Protected access ports cannot forward directly to one another. Traffic
// leaving this LAN reaches a separate stateful, default-deny TCP policy.
// A /31 in the filter denotes two addresses, not a client LAN.
export const SHARED=['10.81.0.20','10.81.0.21'];
export const STALL_PORTS=['A','B','C'];
const rule=text=>typeof text==='string' && text?parseCidr(text.includes('/')?text:text+'/32'):null;
export function isolation(ports) {
  const attempts=ports.flatMap((a,i)=>ports.flatMap((b,j)=>i===j?[]:[{i,j,blocked:a && b}]));
  const leaks=attempts.filter(t=>!t.blocked);
  return {attempts,leaks,ok:!leaks.length};
}

export function policy(c) {
  const local=isolation(STALL_PORTS.map(name=>c['protect'+name]==='Private'));
  const prefixes=[c.ruleA,c.ruleB].filter(Boolean).map(rule);
  const valid=prefixes.every(r=>r && networkOf(r.ip,r.len)===r.ip);
  const allow=(ip,port=443)=>valid && Number(c.servicePort)===port &&
    prefixes.some(r=>inSubnet(parseIp(ip),r.ip,r.len));
  const reached=SHARED.filter(ip=>allow(ip)).length;
  // The two adjacent hosts are the complete grant. Check every rule's
  // extent too, so a second, unrelated permit cannot hide between probes.
  const exact=valid && prefixes.every(r=>r.ip>=parseIp(SHARED[0]) && broadcastOf(r.ip,r.len)<=parseIp(SHARED[1]));
  const lan=allocate(c);
  const targets=[['Orders',SHARED[0]],['Labels',SHARED[1]],['Next tenant','10.81.0.22'],
    ['Tills',fmtIp(lan.rows[1].leases?.[0])],['Chillers',fmtIp(lan.rows[2].leases?.[0])]];
  const routes=targets.map(([name,ip])=>({name,ip,pass:allow(ip)}));
  const routed=lan.ok && valid && reached===2 && exact;
  return {local,valid,exact,reached,routes,routed,ok:local.ok && routed};
}

// Two handoffs can share a duct. Each working relay grants the entire
// requested population, then accepts at most its published transactions
// in a one-second opening interval.
export const ROUTES=[
  {id:'A',duct:'Canal',rate:40,relay:'R1'},
  {id:'B',duct:'Canal',rate:36,relay:'R8'},
  {id:'C',duct:'Bridge',rate:21,relay:'R4'},
  {id:'D',duct:'Tunnel',rate:30,relay:'R7'},
  {id:'E',duct:'Roof',rate:32,relay:'R8'},
];
export function opening(c,cut=false,demand=Infinity) {
  const plan=allocate(c,ANNEX);
  // The monitor can vary the offered load. The two proof runs always
  // use the default, which asks every commissioned client for a receipt.
  const requested=Math.min(plan.required,Math.max(1,Math.floor(demand) || 1));
  const line=ROUTES.find(r=>r.id===(cut?c.reserve:'A'));
  const up=!!line && (!cut || line.duct!==ROUTES[0].duct);
  const authorized=up && (!cut || c.relay===line.relay);
  const leases=plan.ok && authorized ? plan.rows.flatMap(r=>r.leases).slice(0,requested) : [];
  const routed=policy(c).routed;
  const receipts=routed?leases.slice(0,line?.rate || 0):[];
  const privacy=isolation(Array(plan.rows[0].clients).fill(c.boothMode==='Private'));
  const complete=receipts.length===requested;
  return {plan,line,up,authorized,requested,leases,receipts,privacy,complete,ok:complete && privacy.ok};
}

// A read-only public bulletin. It publishes service counts, never tenant
// addresses, identities, private offers or details of the cut rehearsal.
export function marketResponse(site,path) {
  const reply=(status,reading,extra={})=>({
    status,market:{phase:site.phase,path,reading,...extra},
    body:JSON.stringify({market:site.phase===4?'Annex':'Forecourt',reading,...extra}),
  });
  if (path==='/health') return reply(200,'Counter ready');
  if (path==='/basket') return reply(200,'Basket F17',{items:2});
  if (path!==PATHS[site.phase]) return reply(404,'No posted bulletin');
  const c=site.config;
  if (site.phase===0) {
    const r=allocate(c);
    return reply(r.ok?200:503,r.ok?'Register ready':'Address review',{clients:r.unique});
  }
  if (site.phase===2) {
    const r=installedLeases(site);
    return reply(r.ok?200:503,r.ok?'Weighing desk ready':'Check the two leases',{devices:Number(r.scale)+Number(r.label)});
  }
  if (site.phase===3) {
    const r=policy(c);
    return reply(r.reached===2?200:503,'Shared services',{reachable:r.reached});
  }
  const r=opening(c);
  return reply(r.complete?200:503,'Opening receipts',{receipts:r.receipts.length});
}
