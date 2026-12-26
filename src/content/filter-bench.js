// A stateless inbound list on R1's server-facing interface. Distinct
// measurements check the active path and the policy on sample headers.
import { parseAce6 } from '../cli/ios-ipv6.js';
import { parseIp6 as ip6, solicitedNode } from '../engine/ipv6.js';
import { evalAcl6 } from '../engine/net6.js';
import { dualKit,V6_FLOORS } from './dual-bench.js';

const LIST='REPLIES',errors=['unreachable','packet-too-big','time-exceeded','parameter-problem'];
const control=['nd-ns','nd-na',...errors];
export function returnOrder(site) {
  const {srv,lan,far}=V6_FLOORS[site];
  const [low,high]=['A','C'].includes(site)?[49152,65535]:[51000,59999];
  const source='permit tcp host '+srv+' eq 443 '+lan+'/64';
  return {srv,lan,far,low,high,source,rule:source+' range '+low+' '+high+' established'};
}
const ace=(seq,text)=>{
  const {ace:spec}=parseAce6(text.split(' '));
  if(!spec)throw Error('Invalid training rule '+text);
  return {...spec,seq};
};

export function filterKit(eng,v,cause){
  dualKit(eng);
  const {devices:{R1},bench}=eng.s;
  const {rule,source,low,high,srv,far}=returnOrder(bench);
  const filter={
    reversed:source+' eq 443 established',
    flag:rule.replace(' established',''),
    narrow:source+' range '+low+' '+(high-100)+' established',
    address:rule.replace(srv,far+'7'),
    broad:'permit tcp any any',
  };
  const entries=errors.map((type,i)=>ace(i+1,'permit icmp any any '+type));
  if(!['discovery','ns'].includes(cause))entries.push(ace(10,'permit icmp any any nd-ns'));
  if(!['discovery','na'].includes(cause))entries.push(ace(11,'permit icmp any any nd-na'));
  if(cause==='early')entries.push(ace(15,'deny ipv6 any any'));
  entries.push(ace(20,filter[cause] || rule),ace(90,'deny ipv6 any any'));
  R1.acls6={REPLIES:{entries}};
  R1.ports['Gi0/1'].ipv6.filterIn=cause==='detached'?null:LIST;
  eng.changed();
}
export function filterRead(eng,host,line,out){
  if(host!=='R1')return;
  if(out.includes('IPv6 access list REPLIES') && out.includes('sequence 90'))
    eng.event({type:'filter-read',host,what:'order'});
  if(/GigabitEthernet0\/1 is /.test(out) && out.includes('Inbound access list REPLIES'))eng.event({type:'filter-read',host,what:'port'});
}

// The change order permits a split of the ephemeral range into adjacent
// intervals. Each permit must stay in scope, and all intervals must be
// reachable before the explicit catch-all deny.
export function scoped(eng){
  const R=eng.s.devices.R1,list=R.acls6?.[LIST];
  const p=returnOrder(eng.s.bench);
  if(!list || R.ports['Gi0/1'].ipv6.filterIn!==LIST)return false;
  const rules=[...list.entries].filter(e=>!e.remark).sort((a,b)=>a.seq-b.seq);
  const last=rules.pop();
  if(last?.action!=='deny' || last.proto!=='ipv6' || !last.src.any || !last.dst.any)return false;
  const allowed=new Set(),ranges=[];
  for(const r of rules){
    if(r.action!=='permit')return false;
    if(r.proto==='icmp' && r.src.any && r.dst.any && control.includes(r.icmpType)){allowed.add(r.icmpType);continue;}
    if(r.proto!=='tcp' || r.src.len!==128 || r.src.addr!==ip6(p.srv) || r.dst.len!==64 || r.dst.addr!==ip6(p.lan) ||
      !r.established || r.sop?.op!=='eq' || r.sop.ports.length!==1 || r.sop.ports[0]!==443 || r.dop?.op!=='range')return false;
    const [lo,hi]=r.dop.ports;
    if(lo>hi || lo<p.low || hi>p.high)return false;
    ranges.push([lo,hi]);
  }
  let needed=p.low;
  for(const [lo,hi] of ranges.sort((a,b)=>a[0]-b[0])){
    if(lo>needed)return false;
    needed=Math.max(needed,hi+1);
  }
  return needed>p.high && allowed.size===control.length;
}

export function policyTrial(eng){
  const p=returnOrder(eng.s.bench),R=eng.s.devices.R1,filter=R.ports['Gi0/1'].ipv6.filterIn;
  const reply={proto:'tcp',src:ip6(p.srv),dst:ip6(p.lan+'42'),sport:443,dport:p.low,flags:['syn','ack']};
  function row(label,packet,want) {
    const r=filter?evalAcl6(R,filter,packet,false):{permit:true};
    const rule=r.entry?'Seq '+r.entry.seq:r.implicitNd?'Implicit ND':r.implicit?'Implicit deny':'No active list';
    return {label,rule,want,permit:r.permit,ok:r.permit===want};
  }
  const rows=[
    ...[['nd-ns','Solicitation'],['nd-na','Advertisement'],['packet-too-big','Packet Too Big']].map(([icmpType,text])=>
      row(text,{proto:'icmp',src:ip6(p.srv),dst:icmpType==='nd-ns'?solicitedNode(ip6(p.far+'1')):ip6(p.far+'1'),icmpType},true)),
    row('443 → '+p.low+' · SYN ACK',reply,true),
    row('443 → '+p.high+' · SYN ACK',{...reply,dport:p.high},true),
    row('New connection · SYN',{...reply,flags:['syn']},false),
    row('Reply to port 443',{...reply,dport:443},false),
    row('Other server',{...reply,src:ip6(p.far+'8')},false),
  ];
  const calls=['PC-A','PC-B'].map((from,i)=>{
    const sport=i?p.high:p.low;
    const r=eng.probe({from,dst:ip6(p.srv),proto:'tcp',sport,dport:443,record:true});
    const ok=r.status==='ok' && r.kind==='syn-ack';
    return {from,sport,ok,value:ok?'SYN ACK':r.fwd?.nd?.blocked?.what || r.rep?.nd?.blocked?.what || 'No reply'};
  });
  const safe=scoped(eng);
  return eng.event({type:'policy-test',host:'R1',rows,calls,safe,ok:safe&&rows.every(t=>t.ok)&&calls.every(t=>t.ok)});
}
