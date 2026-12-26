// A managed remote gateway has two paths, its local provider uplink
// and a protected site handoff into the clinic. The underlying public
// routers have no routes to the site's private addresses.
import { BENCH } from './bench.js';
import { TRANSIT,transitKit } from './network-bench.js';
import { addPort,device,link } from '../engine/model.js';
import { parseIp as ip,parseCidr,fmtIp } from '../engine/ipv4.js';
import { VPN,carriesVPN,payloadCheck,innerMtu } from '../engine/vpn.js';
import { lookup } from '../engine/routing.js';
import { httpRequest } from '../engine/services.js';
import { healthUrl } from './service-bench.js';

const full='0.0.0.0/0';
const services={
  A:[0,80,'local'], P:[8,100,'office'], C:[16,72,'office'], D:[24,92,'local'],
};
export function profile(site) {
  const v=BENCH[site];
  const [n,envelope,exit]=services[site];
  const home='198.51.100.'+(n+2),near='198.51.100.'+(n+1);
  const office='198.51.100.'+(n+6),far='198.51.100.'+(n+5);
  const portal='203.0.113.'+(n+20);
  const dns=fmtIp(ip(v.far.net)+153);
  const split=v.far.net+'/'+v.far.len,half=v.far.net+'/25';
  const expected=exit==='local'?split:full;
  const mtu=innerMtu({envelope}),max=mtu-40;
  return {home,near,office,far,dns,portal,envelope,exit,split,full,half,expected,
    wrongPeer:'198.51.100.'+(n+10),wrongDNS:fmtIp(ip(v.far.net)+6),
    mtu,max,min:max-16,payload:mtu-28,transit:TRANSIT[site]};
}

function provision(eng,cfg) {
  const {devices:{R1},bench}=eng.s,p=profile(bench);
  const route=parseCidr(cfg.route);
  // Keep the outer peer outside the tunnel, even with a full default.
  R1.routes=[{net:ip(p.office),len:32,nh:ip(p.near)},
    {net:route.ip,len:route.len,nh:ip(p.transit.r2)}];
  if(route.len)R1.routes.push({net:0,len:0,nh:ip(p.near)});
  for(const id of ['PC-A','PC-B']){
    const d=eng.s.devices[id];
    d.ipcfg.static.dns=[ip(cfg.dns)];
    d.dnsCache={};
  }
  eng.s.vpn.config={...cfg};
}

export function tunnelKit(eng,v,fault){
  const {bench,devices:d,links}=eng.s,p=profile(bench);
  transitKit(eng,v);
  links[VPN.site]={...links.transit,media:'vpn',id:VPN.site,cut:false};
  delete links.transit;
  const provider=d.ISP=device('ISP','router','ios',{role:'Public carrier'});
  const add=(router,slot,addr,len=30)=>addPort(router,slot,{ip:{addr:ip(addr),len},proxyArp:false});
  add(d.R1,'Gi0/2',p.home);add(d.R2,'Gi0/2',p.office);
  add(provider,'Gi0/0',p.near);add(provider,'Gi0/1',p.far);add(provider,'Gi0/2','203.0.113.1',24);
  const host=(name,addr,gw,role)=>{
    const h=d[name]=device(name,'host','linux',{role,hostname:name,
      ipcfg:{dhcp:false,v6Disabled:true,static:{addr:ip(addr),len:24,gw:ip(gw),routes:[],dns:[],proto:null}}});
    addPort(h,'eth0');
    h.firewall={icmp:true,drop:[]};
    return h;
  };
  const portal=host('PUB',p.portal,'203.0.113.1','Public video service');
  portal.services.video={kind:'video',active:true,listen:[{proto:'tcp',port:443}]};
  const dns=host('DNS',p.dns,v['R1-far'],'Private resolver');
  dns.services.named=d.SRV.services.named;
  dns.files={...d.SRV.files};
  delete d.SRV.services.named;
  for (const [k,x,y] of [
    ['near',['R1','Gi0/2'],['ISP','Gi0/0']],['remote',['R2','Gi0/2'],['ISP','Gi0/1']],
    ['video',['ISP','Gi0/2'],['PUB','eth0']],['names',['SW2','Gi0/2'],['DNS','eth0']],
  ])links[k]=link(k,x,y,{lengthM:3});
  for(const router of [d.R1,d.R2]){
    router.ports['Gi0/0'].nat='inside';router.ports['Gi0/2'].nat='outside';
    router.nat=[{acl:'CLIENTS',iface:'Gi0/2',overload:true}];
    router.acls.CLIENTS={kind:'standard',entries:[{seq:10,action:'permit',proto:'ip',
      src:{addr:ip(v.lan.net),wild:2**(32-v.lan.len)-1}}]};
  }
  d.R2.routes.push({net:0,len:0,nh:ip(p.far)});
  eng.s.vpn={site:true,handoff:{west:'R1',east:'R2',home:p.home,office:p.office},
    envelope:p.envelope,readings:{}};
  const opposite=p.expected===full?p.split:p.full;
  const changes={
    local:{route:p.split},central:{route:p.full},peer:{peer:p.wrongPeer},partial:{route:p.half},
    resolver:{dns:p.wrongDNS},exit:{route:opposite},large:{mss:1460},tiny:{mss:1200},
    coupled:{route:p.half,mss:1460},moved:{peer:p.wrongPeer,dns:p.wrongDNS},
    practice:{route:p.split,dns:p.wrongDNS,mss:1460},
  };
  provision(eng,{peer:p.office,dns:p.dns,route:p.expected,mss:p.max,...changes[fault]});
  eng.reindex();
  eng.mutated('Provision the managed private handoff','incident');
  eng.evaluateFlows({record:false});
}

export function updateProfile(eng,data){
  const p=profile(eng.s.bench),old=eng.s.vpn.config;
  if(!data || ![p.office,p.wrongPeer].includes(data.peer) || ![p.dns,p.wrongDNS].includes(data.dns) ||
    ![p.half,p.split,full].includes(data.route) || !Number.isInteger(data.mss) || data.mss<576 || data.mss>1460)return false;
  const config={peer:data.peer,dns:data.dns,route:data.route,mss:data.mss};
  if(Object.keys(config).every(k=>config[k]===old[k]))return false;
  provision(eng,config);
  eng.mutated('Apply managed handoff');
  eng.evaluateFlows({record:false});
  return true;
}

export function testProfile(eng){
  const v=BENCH[eng.s.bench],p=profile(eng.s.bench);
  const vpn=eng.s.vpn,config=vpn.config;
  eng.evaluateFlows({record:false});
  const table=eng.routes('R1').table;
  const route=addr=>lookup(table,ip(addr))?.iface==='Gi0/1'?'Tunnel':'Local';
  const application=httpRequest(eng,eng.s.devices['PC-A'],healthUrl(v),{family:4,record:true,noCache:true});
  const dns=application.resolve?.ok && route(config.dns)==='Tunnel' && config.dns===p.dns;
  const page=!!dns && application.status===200 && application.ip===ip(v.SRV) && carriesVPN(application.connect);
  const video=eng.probe({from:'PC-B',dst:ip(p.portal),proto:'tcp',dport:443,sport:55120,record:true});
  const connected=video.status==='ok' && video.kind==='syn-ack';
  const source=connected?fmtIp(video.fwd.pkt.src):null;
  const path=carriesVPN(video)?'Tunnel':'Local';
  const correct=p.exit==='office'?p.office:p.home;
  const exit=connected && source===correct;
  const copy=payloadCheck(vpn);
  const up=eng.linkStatus(VPN.site).up;
  const ok=page && up && exit && copy.ok && config.route===p.expected;
  const result=eng.event({type:'profile-test',host:'R1',ok,up,dns:!!dns,page,source,path,
    exit,copy,routeOK:config.route===p.expected,viaDNS:route(config.dns),viaPage:route(v.SRV)});
  vpn.readings.trial=result;
  return result;
}
