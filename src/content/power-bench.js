import { addPort,device,link } from '../engine/model.js';
import { parseIp as ip,fmtIp } from '../engine/ipv4.js';
import { INLINE,inlineClass,batteryReport } from '../engine/plant.js';
import { batteryCopy,outletsForLesson } from '../game/plant.js';
import { BENCH } from './bench.js';

// The three local devices share a switch. The service router and the
// remote server have independent supplies outside this transfer test.
const ports={
  A:[6,7,5],P:[5,6,7],C:[7,5,6],D:[6,5,7],
};
export function powerPlan(site) {
  const v=BENCH[site];
  const ids=['PHONE','REC','DOOR'];
  return Object.fromEntries(ids.map((id,i)=>[id,{port:'Gi0/'+ports[site][i],addr:fmtIp(ip(v.lan.net)+30+i)}]));
}
const service=(kind,proto,port)=>({kind,unit:kind,active:true,listen:[{proto,port}]});
export function powerKit(eng,v,cause) {
  const {devices,links,bench}=eng.s, sw=devices.SW1;
  const plan=powerPlan(bench);
  Object.assign(sw,{os:'ios',managed:true,role:'Access switch',model:'WS-C3560G-24PS',vlans:{1:'default',30:'STAGING'}});
  for(let i=5;i<=7;i++)addPort(sw,'Gi0/'+i);
  for(const [id,{addr,port}] of Object.entries(plan)){
    const d=devices[id]=device(id,'host','linux',{ipcfg:{dhcp:false,v6Disabled:true,static:{
      addr:ip(addr),len:v.lan.len,gw:ip(v['R1-lan']),routes:[],dns:[],proto:null,
    }}});
    addPort(d,'eth0');
    d.firewall={icmp:true,drop:[]};
    Object.assign(sw.ports[port],{portfast:true,description:id});
    links[id]=link(id,['SW1',port],[id,'eth0'],{lengthM:12});
  }
  devices.PHONE.poe=2;
  devices.PHONE.lldp=true;
  devices.REC.services.rec=service('rec','tcp',554);
  devices.SRV.services.sip=service('sip','udp',5060);
  const phone=sw.ports[plan.PHONE.port];
  if(cause==='dark' || cause==='two')phone.poeOff=true;
  if(cause==='disabled')phone.adminUp=false;
  if(cause==='staging' || cause==='practice')phone.accessVlan=30;
  if(cause==='recorder' || cause==='pair')sw.ports[plan.REC.port].accessVlan=30;
  const changes={
    overload:{print:true},runtime:{screen:true},mains:{doors:false},camera:{camera:false},
    practice:{doors:false},two:{screen:true},pair:{print:true},switch:{switch:false},
  };
  eng.s.plant=outletsForLesson({switch:'SW1',camera:'REC',doors:'DOOR'},changes[cause]);
  eng.reindex();
  eng.ensure();
}

export function supply(eng) {
  const sw=eng.s.devices.SW1,plan=powerPlan(eng.s.bench);
  const cls=inlineClass(eng,sw,sw.ports[plan.PHONE.port]);
  return {port:plan.PHONE.port,cls,watts:INLINE[cls] || 0,link:eng.linkStatus('PHONE').up};
}

export function observePower(eng,host,line,out){
  if(host!=='SW1')return;
  const {port,cls,watts}=supply(eng);
  const rows=out.split('\n');
  const phone=rows.find(t=>t.startsWith(port+' '));
  if(!phone)return;
  if(/^Gi\S+\s+(?:auto|never)\s+(?:on|off)\s+\d/.test(phone)){
    eng.event({type:'inline',host,port,watts,cls,admin:phone.trim().split(/\s+/)[1]});
  }
  const members=Object.entries(powerPlan(eng.s.bench)).map(([id,{port}])=>{
    const row=rows.find(t=>t.startsWith(port+' '));
    const match=row?.match(/\s(connected|notconnect|disabled|err-disabled)\s+(\S+)\s/);
    return match ? {id,port,status:match[1],vlan:match[2]} : null;
  });
  if(members.every(Boolean))eng.event({type:'supply-ports',host,members,ok:members.every(m=>m.vlan==='1' && m.status==='connected')});
}

export function serviceDrill(eng,battery=false) {
  const {shadow:net,b}=battery?batteryCopy(eng):{shadow:eng,b:batteryReport(eng,eng.s.plant.outlets)};
  const target=id=>net.s.devices[id].ipcfg.static.addr;
  const test=(from,to,proto,dport,answer)=>{
    const r=net.probe({from,dst:target(to),proto,dport,sport:52320,record:false});
    return r.status==='ok' && r.kind===answer;
  };
  const voice=test('PHONE','SRV','udp',5060,'udp-reply');
  const video=test('SRV','REC','tcp',554,'syn-ack');
  const door=test('SRV','DOOR','icmp',undefined,'reply');
  const ok=voice && video && door && (!battery || b.ok);
  const e=eng.event({type:'supply-test',host:'SW1',battery,voice,video,door,ok,
    supported:b.supported,minutes:b.minutes,missing:b.missing.map(item=>item.key),watts:b.w});
  eng.s.plant.readings[battery?'battery':'mains']=e;
  return e;
}
