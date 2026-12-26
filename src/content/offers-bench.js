// SW1 receives replies from the approved relay and a workstation with
// accidental address sharing. Only PC-A is a DHCP client. The analyzer
// mirrors the next discovery, never a previous or hypothetical exchange.
import { macCisco } from '../engine/model.js';
import { parseIp, fmtIp } from '../engine/ipv4.js';

const layout = {
  A:[12,1,2,4], P:[27,2,4,3], C:[38,3,2,1], D:[51,4,1,2],
};
export function deskPorts(site) {
  const [vlan,a,b,uplink]=layout[site];
  const port=n=>'Gi0/'+n;
  return {vlan,a:port(a),b:port(b),uplink:port(uplink)};
}
export const OFFER_FAULTS={
  off:'DHCP snooping was off on the switch',
  excluded:'The desk VLAN was outside the inspection list',
  trusted:'A workstation port was trusted for server replies',
  uplink:'The legitimate relay was on an untrusted port',
  option:'The relay rejected the inserted relay information',
  'no-helper':'The relay destination was missing',
};

export function offersKit(eng,v,fault) {
  const {devices,links,bench}=eng.s;
  const {vlan,a,b,uplink}=deskPorts(bench);
  const sw=devices.SW1;
  Object.assign(sw,{os:'ios',managed:true,model:'WS-C3560G-24PS',role:'Access switch',
    vlans:{1:'default',[vlan]:'ADMISSIONS'},
    snoop:{enabled:fault!=='off',vlans:fault==='excluded'?[]:[vlan],opt82:fault==='option'}});
  for(const [id,p,label] of [['pca',a,'PC-A'],['pcb',b,'PC-B'],['r1-lan',uplink,'R1 LAN']]){
    links[id].b.port=p;
    Object.assign(sw.ports[p],{accessVlan:vlan,description:label,portfast:true});
  }
  sw.ports[uplink].snoopTrust=fault!=='uplink';
  sw.ports[b].snoopTrust=fault==='trusted';
  const desk=devices['PC-B'];
  desk.services['rogue-dhcp']={kind:'dhcp',unit:'sharing',active:fault!=='baseline',
    listen:[{proto:'udp',port:67}],first:parseIp(v.lan.net)+38,len:v.lan.len,gw:parseIp(v['PC-B']),
    dns:[parseIp(v.SRV)],leases:{}};
  eng.s.mirror={armed:null,history:[],serial:0,selector:{port:a,direction:'both'}};
  eng.reindex();
  eng.changed('offer desk');
}

export function watchDiscovery(eng,port,direction) {
  const m=eng.s.mirror;
  if (!m || !Object.hasOwn(eng.s.devices.SW1.ports,port) || !['rx','tx','both'].includes(direction)) return;
  m.selector={port,direction};
  m.armed={...m.selector};
  m.renewal=false;
  return true;
}

function capture(eng,e) {
  const m=eng.s.mirror;
  if (!m.armed) return;
  if (e.mode!=='discover' || !e.arrivals) {m.renewal=true;return;}
  const {port,direction}=m.armed;
  const {a,b,uplink}=deskPorts(eng.s.bench);
  const sw=eng.s.devices.SW1;
  const client=eng.s.devices['PC-A'];
  const mac=macCisco(client.ports[client.nic].mac);
  const visible=dir=>direction===dir || direction==='both';
  const rows=[];
  const broadcast=(name,f)=>{
    const dir=port===a?'rx':'tx';
    const reached=eng.flood(client.id,client.nic,null).endpoints.some(end=>
      end.dev===(port===b?'PC-B':port===uplink?'R1':null));
    if (visible(dir) && (dir==='rx' || reached)) rows.push({
      name,dir,mac,from:f.src,address:f.address,serverIP:f.serverIP,
    });
  };
  const answer=(name,f)=>{
    const source=f.source==='R1'?uplink:b;
    if (port===source && visible('rx')) rows.push({name,dir:'rx',...f});
    if (port===a && visible('tx') && f.reached) rows.push({name,dir:'tx',...f});
  };
  const find=verb=>e.frames.find(f=>f.info.startsWith('DHCP '+verb));
  broadcast('Discover',find('Discover'));
  for(const offer of e.arrivals) answer('Offer',offer);
  const request=find('Request'),ack=find('ACK');
  if (request) broadcast('Request',request);
  if (ack) answer('ACK',{...ack,from:ack.src,reached:true});
  const entry={n:++m.serial,port,direction,rows,xid:e.xid,vlan:sw.ports[port].accessVlan,revision:e.changeSeq};
  m.history=[entry,...m.history].slice(0,6);
  m.armed=null;
  m.renewal=false;
  eng.event({type:'mirror-sample',host:'SW1',n:entry.n,port,direction,packets:rows.length});
}

export function inspectOffer(eng,number,index) {
  const entry=eng.s.mirror?.history.find(item=>item.n===number);
  const row=entry?.rows[index];
  if (!row) return;
  return eng.event({type:'mirror-open',host:'SW1',n:number,index,port:entry.port,direction:entry.direction,
    name:row.name,xid:entry.xid,serverIP:row.serverIP,mac:row.mac,filtered:row.filtered,revision:entry.revision});
}

export function offersReading(eng,id,line,out,seq) {
  if (id==='PC-A') {
    const e=eng.s.events.findLast(e=>e.type==='dhcp' && e.host===id && e.seq>seq);
    if (e) capture(eng,e);
  }
  if (id==='R1' && /^GigabitEthernet0\/0 is /m.test(out) && /Helper address is /.test(out)) {
    eng.event({type:'desk-read',host:id,what:'helper',target:out.match(/Helper address is (\S+)/)?.[1]});
  }
  if (id!=='SW1') return;
  const sw=eng.s.devices.SW1, {b}=deskPorts(eng.s.bench);
  if (out.includes('Switch DHCP snooping is ') && out.includes('Insertion of option 82 is ') &&
    out.includes('DHCP snooping trust/rate is configured') &&
    Object.values(sw.ports).filter(p=>p.snoopTrust).every(p=>out.includes(p.name.replace('Gi','GigabitEthernet')))) {
    eng.event({type:'desk-read',host:id,what:'inspection'});
  }
  const desk=eng.s.devices['PC-B'];
  const row=out.split('\n').find(l=>l.includes(macCisco(desk.ports[desk.nic].mac)) && l.includes('DYNAMIC'));
  if(row?.trim().endsWith(b)) eng.event({type:'desk-read',host:id,what:'mac',port:b});
  if(out.split('\n').some(l=>l.includes('DHCP_SNOOPING drop message') && l.includes('DHCPOFFER') && l.includes(macCisco(desk.ports[desk.nic].mac)))) {
    eng.event({type:'desk-read',host:id,what:'drop'});
  }
}

export function policyReady(eng) {
  const sw=eng.s.devices.SW1, {vlan,uplink,a,b}=deskPorts(eng.s.bench);
  return sw.snoop.enabled && sw.snoop.vlans.includes(vlan) && sw.snoop.opt82===false &&
    Object.values(sw.ports).every(p=>!!p.snoopTrust===(p.name===uplink)) &&
    [a,b,uplink].every(p=>sw.ports[p].accessVlan===vlan && eng.portUp('SW1',p));
}

export function selectedOffer(eng) {
  const lease=eng.s.devices['PC-A'].lease;
  return lease && fmtIp(lease.server);
}
