// Two desks at a clinic cross an edge translator. The provider knows its
// handoff and the service subnet. It has no routes to RFC 1918 addresses.
import { BENCH } from './bench.js';
import { transitKit } from './network-bench.js';
import { fmtIp,hostRange,networkOf,parseIp as ip } from '../engine/ipv4.js';
import { evalAcl,lookup } from '../engine/routing.js';
import { natRows } from '../engine/nat.js';

const offices={
  A:['198.51.100.0/30','198.51.100.2','198.51.100.1','203.0.113.0','203.0.113.1','203.0.113.18','orders',51020],
  P:['192.0.2.8/30','192.0.2.9','192.0.2.10','198.51.100.64','198.51.100.126','198.51.100.100','billing',52220],
  C:['203.0.113.48/30','203.0.113.50','203.0.113.49','192.0.2.128','192.0.2.129','192.0.2.171','supplies',53100],
  D:['198.51.100.120/30','198.51.100.121','198.51.100.122','203.0.113.192','203.0.113.254','203.0.113.203','deliveries',54040],
};
export const PAT_CASES={
  inside:'The client interface had no inside role',
  outside:'The carrier interface had no outside role',
  rule:'The overload rule was missing',
  narrow:'The source list covered only part of the clinic',
  gateway:'The server was sending replies to a retired gateway',
  route:'The edge had lost its default route',
};
export const desks=['PC-A','PC-B'];

export function patPlan(site){
  const [cidr,r1,r2,net,gateway,SRV,record,sport]=offices[site];
  const v=BENCH[site];
  return {...v,'PC-B':site==='A'?'192.168.10.170':v['PC-B'],far:{net,len:26},'R1-far':gateway,SRV,record,sport,handoff:{cidr,r1,r2},
    wildcard:fmtIp(2**(32-v.lan.len)-1),wrong:fmtIp(ip(net)+3)};
}

export function translationKit(eng,v,fault) {
  eng.s.handoff=v.handoff;
  transitKit(eng,v,'return-route');
  const {R1,SRV}=eng.s.devices;
  if(fault==='route') R1.routes=[];
  if(fault!=='inside') R1.ports['Gi0/0'].nat='inside';
  if(fault!=='outside') R1.ports['Gi0/1'].nat='outside';
  if(fault!=='rule') R1.nat=[{acl:'CLINIC',iface:'Gi0/1',overload:true}];
  R1.acls.CLINIC={kind:'standard',entries:[{seq:10,action:'permit',proto:'ip',
    src:{addr:ip(v.lan.net),wild:fault==='narrow'?ip(v.wildcard)>>>1:ip(v.wildcard)}}]};
  if(fault==='gateway') SRV.ipcfg.static.gw=ip(v.wrong);
  eng.changed('translation');
}

// The simultaneous test fixes only the two source ports. Routing, PAT
// allocation, ACLs and replies all go through the normal packet engine.
export function compareSockets(eng) {
  const v=eng.s.benchPlan;
  const calls=desks.map(host=>{
    const r=eng.probe({from:host,dst:ip(v.SRV),proto:'tcp',sport:v.sport,dport:443,record:true});
    const w=r.fwd?.pkt;
    const mapping=r.fwd?.nat?.find(n=>n.router==='R1');
    const arrived=r.fwd?.outcome==='delivered' && r.fwd?.at==='SRV';
    const external=arrived && w ? fmtIp(w.src)+':'+w.sport : null;
    const ok=r.kind==='syn-ack' && r.status==='ok';
    return {host,inside:v[host]+':'+v.sport,external,translated:mapping?.outside===ip(v.handoff.r1),
      ok,at:ok?host:r.lostAt || r.rep?.at || r.fwd?.at || host};
  });
  const distinct=calls[0].external!==calls[1].external;
  return eng.event({type:'socket-pair',host:'R1',calls,ok:distinct && calls.every(c=>c.ok && c.translated)});
}

export function observeTranslation(eng,host,line,out) {
  const v=eng.s.benchPlan;
  const record=what=>eng.event({type:'pat-read',host,what});
  if(host==='R2' && [v.handoff.cidr,v.far.net+'/'+v.far.len].every(prefix=>out.includes(prefix+' is directly connected')))record('carrier');
  if(host==='SRV' && /^default via \S+ dev eth0/m.test(out))record('gateway');
  if(host==='R1'){
    if(out.includes('Standard IP access list CLINIC') && out.includes('permit '+v.lan.net+', wildcard bits'))record('selector');
    if(/^ ip nat inside$/m.test(out) && /^ ip nat outside$/m.test(out) &&
      out.includes('ip nat inside source list CLINIC interface GigabitEthernet0/1 overload'))record('boundary');
  }
  if(host!=='R1' || !/Inside global\s+Inside local/.test(out))return;
  const rows=natRows(eng,'R1').filter(r=>r.proto==='tcp' && r.remote===ip(v.SRV) && r.remotePort===443 &&
    r.insidePort===v.sport && r.outside===ip(v.handoff.r1));
  const displayed=desks.every(host=>rows.some(r=>r.inside===ip(v[host]) && out.split('\n').some(l=>
    l.trim().split(/\s+/).slice(0,4).join(' ')===['tcp',v.handoff.r1+':'+r.port,v[host]+':'+v.sport,v.SRV+':443'].join(' '))));
  const pair=eng.s.events.findLast(e=>e.type==='socket-pair' && e.changeSeq===eng.s.changeSeq);
  eng.event({type:'socket-table',host,displayed,pairSeq:pair?.seq || 0});
}

// Reject a broad permit even when it makes both test clients work. Accept
// a split list if its entries stay in the assigned LAN and cover all hosts.
export function patScope(eng) {
  const v=eng.s.benchPlan,{R1,R2}=eng.s.devices;
  const local=ip(v.lan.net),len=v.lan.len;
  const range=hostRange(local,len);
  const selector=R1.acls.CLINIC;
  if(!selector || R1.nat.length!==1 || R1.nat[0].acl!=='CLINIC' || R1.nat[0].iface!=='Gi0/1' ||
    !R1.nat[0].overload || selector.kind!=='standard')return false;
  for(const {src,action} of selector.entries){
    if(action!=='permit')continue;
    if(src.any || networkOf(src.addr,len)!==local || networkOf(src.wild,len)!==0)return false;
  }
  const carrier=eng.routes('R2').table;
  for(let addr=range.first;addr<=range.last;addr++){
    const r=evalAcl(R1,'CLINIC',{src:addr},false);
    if(!r.permit || r.empty || lookup(carrier,addr))return false;
  }
  return R2.routes.length===0 && R1.ports['Gi0/0'].nat==='inside' && R1.ports['Gi0/1'].nat==='outside' &&
    eng.routes('R1').table.some(r=>r.len===0 && r.nh===ip(v.handoff.r2));
}
