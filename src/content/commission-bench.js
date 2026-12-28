// Build the access layer behind closed doors. A second engineer can
// connect the desk leads only after the local installation is safe.
import { runningConfig,saveAllConfigs } from '../cli/ios-show.js';
import { parseIp as ip } from '../engine/ipv4.js';
import { evalAcl,lookup } from '../engine/routing.js';
import { dhcpdStop } from '../engine/services.js';
import { BENCH } from './bench.js';
import { PANELS,removeCord,uplinkReady } from './copper-bench.js';
import { FLOORS,TRANSIT } from './network-bench.js';

export function commissionKit(eng,v,fault) {
  const {bench,devices,links}=eng.s;
  const {SW1:sw,R1:r,R2,SRV}=devices,f=FLOORS[bench],p=PANELS[bench];
  eng.s.install={};
  if(fault!=='example'){
    // Keep the spare circuit and the WAN. The desk leads are coiled
    // beside the patch panel and the router has no LAN configuration.
    removeCord(eng,p.switch);
    eng.s.install.leads=[links.pca,links.pcb];
    delete links.pca;
    delete links.pcb;
    delete sw.vlans[f.staff];
    delete sw.vlans[f.guest];
    for (const port of ['Gi0/1','Gi0/2',p.uplink])
      Object.assign(sw.ports[port],{mode:'access',accessVlan:1,allowed:'all'});
    r.acls={};
    r.subifs={};
    if(fault==='exit')r.routes=[];
    if(fault==='staff')R2.routes=R2.routes.filter(x=>x.net!==ip(v.lan.net));
    if(fault==='visitors')R2.routes=R2.routes.filter(x=>x.net!==ip(f.net));
    if(fault==='address')dhcpdStop(eng,SRV);
    if(fault==='name')SRV.services.named.active=false;
    if(fault==='page')SRV.services.nginx.active=false;
    eng.reindex();
    eng.changed();
  }
  saveAllConfigs(eng);
}

export const namesReady=eng=>{
  const f=FLOORS[eng.s.bench],sw=eng.s.devices.SW1;
  return sw.vlans[f.staff]?.toUpperCase()==='STAFF' && sw.vlans[f.guest]?.toUpperCase()==='VISITORS';
};
export const desksReady=eng=>{
  const f=FLOORS[eng.s.bench],sw=eng.s.devices.SW1;
  return [f.staff,f.guest].every((v,i)=>{
    const p=sw.ports['Gi0/'+(i+1)];
    return p.mode==='access' && p.adminUp && !p.errDisabled && p.accessVlan===v;
  });
};
export const tagsReady=eng=>{
  const f=FLOORS[eng.s.bench],p=eng.s.devices.SW1.ports[PANELS[eng.s.bench].uplink];
  return p.mode==='trunk' && p.native===1 && p.allowed.length===2 &&
    [f.staff,f.guest].every(id=>p.allowed.includes(id));
};
export function interfaceFor(eng,staff) {
  const f=FLOORS[eng.s.bench];
  return eng.s.devices.R1.subifs['Gi0/0.'+(staff?f.staff:f.guest)];
}
export function gatewayReady(eng,staff) {
  const {bench,devices}=eng.s;
  const v=BENCH[bench],f=FLOORS[bench],s=interfaceFor(eng,staff);
  return !devices.R1.ports['Gi0/0'].ip && !!s?.adminUp && s.parent==='Gi0/0' && !s.native &&
    s.vlan===(staff?f.staff:f.guest) && s.ip?.addr===ip(staff?v['R1-lan']:f.gateway) &&
    s.ip.len===(staff?v.lan.len:f.len) && (staff?s.helpers.length===1 && s.helpers[0]===ip(v.SRV):!s.helpers.length);
}

// Check the configured scope as well as today's one visitor. An extra
// permit to a different destination or port is outside this work order.
export function policyReady(eng) {
  const {bench,devices:{R1:r}}=eng.s,f=FLOORS[bench];
  const dns=ip(BENCH[bench].SRV),name=interfaceFor(eng,false)?.aclIn,acl=r.acls[name];
  if(name!=='VISITORS' || acl?.kind!=='extended' || !acl.entries.some(e=>!e.remark))return false; // a list without lines filters nothing
  for (const e of acl.entries) {
    if(e.remark || e.action!=='permit')continue;
    if(!['tcp','udp'].includes(e.proto) || e.sop || e.established || e.dst.addr!==dns || e.dst.wild!==0 ||
      !['eq','range'].includes(e.dop?.op) || !e.dop.ports.every(p=>p===53))return false;
  }
  // Test both transports from each usable visitor address. A rule for
  // PC-B alone would strand the next person in the waiting room.
  const first=ip(f.net)+1,last=ip(f.net)+2**(32-f.len)-2;
  for(let src=first;src<=last;src++){
    if(src===ip(f.gateway))continue;
    for(const proto of ['tcp','udp']){
      if(!evalAcl(r,name,{proto,src,dst:dns,sport:51522,dport:53},false).permit)return false;
    }
  }
  return true;
}

function spareReady(eng) {
  const p=PANELS[eng.s.bench],sw=eng.s.devices.SW1,port=sw.ports[p.spare];
  return sw.vlans[30]==='SPARE' && port.mode==='access' && port.accessVlan===30 &&
    port.adminUp && !eng.peerOf('SW1',p.spare);
}
export const inspection=eng=>[
  ['Uplink to R1',uplinkReady(eng)],
  ['VLAN names',namesReady(eng)],
  ['Desk ports',desksReady(eng)],
  ['Spare circuit',spareReady(eng)],
  ['Tagged uplink',tagsReady(eng)],
  ['Staff gateway and relay',gatewayReady(eng,true)],
  ['Visitor gateway',gatewayReady(eng,false)],
  ['Visitor DNS policy',policyReady(eng)],
];

export function connectDesks(eng) {
  const {links,install}=eng.s;
  if(!install.leads || !inspection(eng).every(([,ok])=>ok))return false;
  for(const l of install.leads)links[l.id]=l;
  delete install.leads;
  eng.mutated('Connected the two desk leads after installation review','installer');
  return true;
}

export function matchesStartup(eng,id){
  const d=eng.s.devices[id];
  // Ignore the byte count and timestamps, which are not configuration.
  const directives=rows=>rows.filter(l=>!l.startsWith('!') && !l.startsWith('Current configuration')).join('\n');
  return !!d.startup && directives(d.startup)===directives(runningConfig(eng,d).slice(2));
}

export function pathsReady(eng,device){
  const v=BENCH[eng.s.bench],f=FLOORS[eng.s.bench],t=TRANSIT[eng.s.bench];
  const out=eng.routes('R1').table,back=eng.routes('R2').table;
  const outbound=out.some(r=>r.len===0 && r.nh===ip(t.r2)) && lookup(out,ip(v.SRV))?.nh===ip(t.r2);
  if(device==='R1')return outbound;
  if(!device && !outbound)return false;
  for(const {net,len} of [v.lan,f]){
    for(let a=ip(net)+1;a<ip(net)+2**(32-len)-1;a++)if(lookup(back,a)?.nh!==ip(t.r1))return false;
  }
  return true;
}
