// Final case debrief. Read the actual start and finish, without executing
// commands or comparing the player's work to a single "correct" solution.
// Only named measurements belong here. Never dump files or console history.
import { fmtIp } from '../engine/ipv4.js';
import { fmtIp6 } from '../engine/ipv6.js';
import { isPassive } from '../engine/ospf.js';
import { fiberReport } from '../engine/plant.js';
import { FACTORS, ROLES, SCOPES } from '../engine/badges.js';
import { aceText } from '../cli/ios-show.js';
import { ace6Text } from '../cli/ios-show6.js';
import { powerPlan } from './power-bench.js';
import { circuit } from './quality-bench.js';
import { vtyBlock } from './change-bench.js';
import { BENCH } from './bench.js';
import { LEASE_FILE, ZONE, serviceName } from './service-bench.js';
import { PANELS } from './copper-bench.js';
import { FLOORS } from './network-bench.js';

const none='None';
const ip=n=>Number.isInteger(n)?fmtIp(n):none;
const ips=a=>a?.map(ip).join(', ') || none;
const on=b=>b?'On':'Off';
const entries=acl=>[...(acl?.entries || [])].sort((a,b)=>a.seq-b.seq);
const routes=rows=>rows?.map(r=>ip(r.net)+'/'+r.len+' via '+(r.nh!=null?ip(r.nh):r.iface || r.out || 'interface')).join('\n') || none;

function network(s,put,id) {
  const {devices:d,bench}=s, {R1:r,R2:q,SW1:w,SRV:srv}=d;
  const v=s.benchPlan || BENCH[bench];
  const active=name=>srv.services[name]?.active?'Running':'Stopped';
  const lan=r.ports['Gi0/0'], wan=r.ports['Gi0/1'];
  const floor=FLOORS[bench], panel=PANELS[bench];
  const has=(...ns)=>ns.includes(id);

  if(id===1) {
    put('PC-A','Default gateway',ip(d['PC-A'].ipcfg.static.gw));
    for(const host of ['PC-A','SRV']) put(host,'Specific routes',routes(d[host].ipcfg.static?.routes));
  }
  if(has(1,16)) put('SRV','Default gateway',ip(srv.ipcfg.static.gw));

  if(has(2,7,24)) {
    put('SRV','DHCP service',active('isc-dhcp-server'));
    const line=srv.files[LEASE_FILE]?.split('\n').find(t=>/^\s*range\s/.test(t));
    put('SRV','DHCP range line',line?.trim());
  }
  if(has(2,7,13)) {
    const face=id===7?r.subifs['Gi0/0.'+floor.staff]:lan;
    put('R1','DHCP relay targets',ips(face?.helpers));
    if(id===2) put('PC-A','Router in lease',ip(d['PC-A'].lease?.gw));
  }
  if(has(3,7,11,24)) put('SRV','DNS service',active('named'));
  if(has(3,7,14,24)) put('SRV','HTTPS service',active('nginx'));
  if(has(3,7)) {
    const name=serviceName(v);
    const record=srv.services.named?.loaded?.[ZONE]?.records.find(t=>t.type==='A' && t.name===name);
    put('SRV','A record for '+name,ip(record?.addr));
    if(id===3) {
      const cached=d['PC-A'].dnsCache[name];
      put('PC-A','Cached address',ip(cached?.expires>s.t?cached.addr:null));
    }
  }
  if(has(4,7,10,16,19,24)) put('R1','Static routes',routes(r.routes));
  if(has(4,7,17,19,24)) put('R2','Static routes',routes(q?.routes));

  if(has(5,7,24)) {
    const trunk=id===5?'Gi0/4':panel.uplink;
    const p=w.ports[trunk];
    put('SW1','Gi0/2 access VLAN',w.ports['Gi0/2'].accessVlan);
    put('SW1',trunk+' carries',p.mode==='trunk'?'Trunk · '+(p.allowed?.join?.(', ') || 'all VLANs'):'Access VLAN '+p.accessVlan);
    const name=r.subifs['Gi0/0.'+floor.guest]?.aclIn;
    put('R1','Inbound visitor filter',name);
    if(id!==24) {
      const acl=r.acls[name || 'VISITORS'];
      const first=entries(acl).find(e=>!e.remark);
      put('R1','First visitor rule',first && first.seq+' '+aceText(acl,first));
    }
  }
  if(has(6,7)) {
    put('Panel','Patch cords',s.patch.cords.map(p=>p.join(' to ')).join(', '));
    put('SW1',panel.uplink+' enabled',on(w.ports[panel.uplink].adminUp));
    put('R1','Gi0/0 settings',lan.speed+' / '+lan.duplex);
  }
  if(id===8) for(const [name,p] of [['Gi0/0',lan],['Gi0/1',wan]])
    put('R1',name+' address',p.ip && ip(p.ip.addr)+'/'+p.ip.len);

  if(has(9,15)) {
    put('R1','IPv6 forwarding',on(r.ipv6Routing));
    put('R1','Suppress advertisements',lan.ipv6.raSuppress || 'No');
    for(const [name,p] of [['Gi0/0',lan],['Gi0/1',wan]])
      put('R1',name+' IPv6',p.ipv6.addrs.map(a=>fmtIp6(a.addr)+'/'+a.len).join('\n'));
  }
  if(id===10) {
    const timers=[wan,q.ports['Gi0/0']].map(p=>p.ospf?.hello??10);
    put('R1 / R2','Hello interval',timers.join(' s / ')+' s');
    put('R1','Passive interfaces',r.ospf && ['Gi0/0','Gi0/1'].filter(name=>isPassive(r.ospf,name)).join(', '));
    // R2 can include the LAN by network statement or directly on the port.
    // Keep the cause separate from what R1 learned. A static route may still win.
    put('R2','OSPF network statements',q.ospf?.nets.map(n=>ip(n.addr)+' '+ip(n.wild)+' area '+n.area).join('\n'));
    const area=q.ports['Gi0/1'].ospf?.area;
    put('R2','Server LAN · Gi0/1 interface command',area && 'ip ospf '+area.pid+' area '+(area.text ?? area.area));
    put('R1','Routes learned through OSPF',routes(s.ospf?.R1?.rib));
  }
  if(id===12) {
    put('R1','Live access list',r.vty.acl);
    put('R1','Live input protocols',r.vty.transport.join(', '));
    put('R1','Saved remote access',vtyBlock(r.startup).slice(1).map(line=>line.trim()).join('\n'));
  }
  if(id===13) {
    put('SW1','DHCP snooping',on(w.snoop.enabled));
    put('SW1','Protected VLANs',w.snoop.vlans.join(', '));
    put('SW1','Insert option 82',on(w.snoop.opt82));
    for(const port of ['Gi0/1','Gi0/2']) put('SW1',port+' trusted',on(w.ports[port].snoopTrust));
  }
  if(id===16) {
    put('R1','Gi0/0 NAT role',lan.nat);
    put('R1','Gi0/1 NAT role',wan.nat);
    put('R1','Translation rule',r.nat.map(n=>n.acl+' → '+n.iface+(n.overload?' overload':'')).join('\n'));
    const acl=r.acls.CLINIC;
    put('R1','CLINIC source filter',entries(acl).map(e=>aceText(acl,e)).join('\n'));
  }
  if(id===22) {
    put('R1','Gi0/1 IPv6 inbound',wan.ipv6.filterIn);
    const rules=entries(r.acls6.REPLIES);
    const allow=type=>rules.filter(e=>e.icmpType===type).map(e=>e.seq+' '+e.action).join(', ');
    put('R1','Neighbor solicitation',allow('nd-ns'));
    put('R1','Neighbor advertisement',allow('nd-na'));
    put('R1','TCP and catch-all rules',rules.filter(e=>['tcp','ipv6'].includes(e.proto)).map(e=>e.seq+' '+ace6Text(e)).join('\n'));
  }
}

function equipment(s,put,id) {
  if(id===11 || id===15) {
    const a=s.wlan.config;
    put('AP','SSID',a.ssid);
    put('AP','Security mode',a.mode);
    put('AP','Channel / width',a.channel+' / '+a.width+' MHz');
    put('AP','Transmit power',a.power+' dBm');
  }
  if(id===14 || id===15) {
    const c=s.continuity.config;
    put('Proxy','Worker health probe',c.probe);
    put('Cloud','Catalog path',c.catalog);
    put('Cloud','East / West workers',c.east+' / '+c.west);
    put('Cloud','Regional standby',c.standby);
    put('Cloud','Copy interval',c.interval+' min');
  }
  if(id===17) {
    const f=s.plant.fiber, light=fiberReport(f);
    put('R1','Gi0/1 enabled',on(s.devices.R1.ports['Gi0/1'].adminUp));
    put('Fiber','Rack / carrier optics',f.rack+' / '+f.carrier);
    for(const [end,reading] of [['Rack',light.inward],['Carrier',light.outward]]) {
      put(end,'Receiver',reading.rx==null?reading.issue:reading.rx+' dBm · margin '+reading.margin+' dB');
    }
  }
  if(id===18) {
    const plan=powerPlan(s.bench);
    for(const device of ['PHONE','REC']) {
      const {port}=plan[device], p=s.devices.SW1.ports[port];
      put('SW1',port+' · '+device, (p.adminUp?'Enabled':'Shut')+' · VLAN '+p.accessVlan+
        (device==='PHONE'?' · PoE '+(p.poeOff?'off':'auto'):''));
    }
    const loads={switch:'SW1',doors:'Door controller',camera:'Recorder',clock:'Clock',screen:'Display',print:'Printer'};
    put('UPS','Protected loads',Object.keys(loads).filter(k=>s.plant.outlets[k]).map(k=>loads[k]).join(', '));
  }
  if(id===19) {
    const {devices:{R1:r},ops}=s;
    put('R1','NTP servers',ips(r.ops.servers));
    put('R1','Syslog collectors',ips(r.ops.hosts));
    put('R1','Forwarded severities','0 to '+r.ops.level);
    put('Poller','Agent port','UDP '+ops.port);
    put('Poller','SNMP counter',ops.counter);
    put('Poller','Alarm threshold',ops.threshold+' Mb/s');
  }
  if(id===20) {
    const {port,voice}=circuit(s.bench);
    const p=s.devices.SW1.ports[port], o=s.ops;
    put('SW1',voice+' · '+port,p.speed+' / '+p.duplex);
    put('R1','Limited flow',o.groups.find(g=>g.id===o.shaper)?.to || none);
    put('R1','Rate ceiling',o.ceiling+' Mb/s');
  }
  if(id===21) {
    const {config:c,site}=s.badges;
    put('RADIUS','Authentication','UDP '+c.auth);
    put('RADIUS','Accounting','UDP '+c.acct);
    put(site.staff,'Role',ROLES[c.staff]);
    put(site.nurse,'Role',ROLES[c.nurse]);
    put('Access','Sign-in factors',FACTORS[c.factors]);
    put('Access','Revoked credentials',SCOPES[c.revoked]);
    put('Access','Closed sessions',SCOPES[c.closed]);
    put('SRV','Certificate bundle',c.bundle);
  }
  if(id===23) {
    const c=s.vpn.config;
    put('VPN','Distant peer',c.peer);
    put('VPN','Resolver',c.dns);
    put('VPN','Traffic sent through tunnel',c.route);
    put('VPN','TCP maximum segment',c.mss+' bytes');
  }
}

// Keep the order independent of the cause. Where a valid workaround
// leaves a setting untouched, the debrief never claims it was edited.
export function benchReadings(lesson,s) {
  const rows=[];
  const put=(where,label,value)=>rows.push({where,label,value:String(value==null || value===''?none:value)});
  const id=Number(lesson.id.slice(1));
  network(s,put,id);
  equipment(s,put,id);
  return rows;
}

export function compareCase(lesson,original,current) {
  const before=benchReadings(lesson,original), after=benchReadings(lesson,current);
  return before.flatMap(({where,label,value},i)=>value===after[i].value?[]:
    [{where,label,before:value,after:after[i].value}]);
}

// The selected distractor may have a perfectly valid explanation for a
// different ticket. Resolve the actual finding only after both responses.
export function caseDebrief(run) {
  const {st,transfer,phase}=run;
  if(!run.working || !transfer || !['check','finished'].includes(phase) ||
     st.explains.transfer==null || st.checks.transfer==null || !st.snapshot || !run.eng) return null;
  const options=transfer.check.options;
  const answer=options.find(o=>o.fault===st.transferFault), chosen=options[st.checks.transfer];
  if(!chosen || !answer) return null;
  return {
    matched:chosen===answer, chosen:chosen.text, finding:answer.text,
    reason:answer.why || '', report:st.explains.transfer.trim(),
    readings:compareCase(run.lesson,st.snapshot,run.eng.s),
  };
}
