import { transitKit } from './network-bench.js';
import { parseIp as ip } from '../engine/ipv4.js';
import { Engine } from '../engine/engine.js';
import { traffic,CIRCUIT,advanceWanCounters } from '../engine/operations.js';

// File sizes are decimal and include the overhead allowance in this
// exercise. Leave some room for interactive traffic and short bursts.
const rooms={
  A:['PC-A','K',30,480,90,120,80],
  P:['PC-B','R',36,450,80,80,70],
  C:['PC-B','B',24,480,100,160,140],
  D:['PC-A','R',33,440,100,100,60],
};
export function circuit(site) {
  const [voice,copyId,fileGB,deadline,reserve,charts,images]=rooms[site];
  const other=voice==='PC-A'?'PC-B':'PC-A';
  const ids=['B','K','R'].filter(k=>k!==copyId);
  const groups=[
    {id:ids[0],from:'Clinic',to:'Chart service',dst:'TCP 443',demand:charts},
    {id:copyId,from:'Vault',to:'Archive',dst:'TCP 443',demand:880},
    {id:ids[1],from:'Imaging',to:'Reading room',dst:'TCP 443',demand:images},
  ].sort((a,b)=>a.id<b.id?-1:1);
  const port=voice==='PC-A'?'Gi0/1':'Gi0/2';
  const lower=Math.ceil(fileGB*8000/deadline);
  const upper=CIRCUIT-reserve-charts-images;
  return {voice,other,port,copyId,fileGB,deadline,reserve,charts,images,groups,lower,upper};
}
export function qualityKit(eng,v,cause) {
  transitKit(eng,v);
  const {devices,bench}=eng.s, {SW1,SRV}=devices;
  const c=circuit(bench);
  Object.assign(SW1,{os:'ios',managed:true,model:'WS-C3560G-24PS',role:'Access switch',vlans:{1:'default'}});
  SW1.ports[c.port].description='DISPATCH';
  if(['mismatch','both','practice'].includes(cause))Object.assign(SW1.ports[c.port],{speed:100,duplex:'full'});
  const cap=Math.floor((c.lower+c.upper)/2);
  const edits={
    queue:1000,both:1000,practice:1000,
    slow:c.lower-100,busy:c.upper+30,wrong:50,
  };
  SRV.services.sip={kind:'sip',unit:'sip',active:true,listen:[{proto:'udp',port:5060}]};
  eng.s.flows.push({id:'voice',from:c.voice,dst:ip(v.SRV),kind:'voice',port:5060,label:'Dispatch call',district:'clinic'});
  eng.changed();
  eng.tickCounters(12);
  const site={edge:'R1',core:'SRV',server:ip(v.SRV),link:'transit',port:'Gi0/1'};
  const o=eng.s.ops={
    site,phase:3,shaper:cause==='wrong'?c.groups.find(g=>g.id!==c.copyId).id:c.copyId,ceiling:edits[cause] || cap,
    groups:c.groups,copyId:c.copyId,fileGB:c.fileGB,deadline:c.deadline,reserve:c.reserve,readings:{},
  };
  advanceWanCounters(devices.R1.ports[site.port],o,0);
  eng.evaluateFlows({record:false});
}

// Keep the live shaper untouched. Rehearse the same call under two
// conditions. The entire access link (including a mismatch) persists.
export function callTrial(eng,busy) {
  const sim=new Engine(eng.snapshot()),o=sim.s.ops;
  const {port}=circuit(sim.s.bench),p=sim.s.devices.SW1.ports[port];
  const before=p.counters.crc;
  if(!busy)o.groups=o.groups.map(g=>g.id===o.copyId?{...g,demand:0}:g);
  const load=traffic(o);
  sim.tickCounters(10);
  sim.evaluateFlows({record:false});
  const voice=sim.s.flowState.voice;
  const auto=p.speed==='auto' && p.duplex==='auto';
  const metrics=voice.metric;
  const ok=auto && metrics.mos>=4 && (!busy || load.ok);
  const reading=eng.event({host:circuit(sim.s.bench).voice,type:'quality-test',busy,ok,auto,metrics,
    output:load.output,spare:load.spare,seconds:busy?load.seconds:null,protectedFlows:load.protectedFlows,
    crc:Math.round(p.counters.crc-before)});
  eng.s.ops.readings[busy?'busy':'quiet']=reading;
  return reading;
}

export function qualityRead(eng,host,line,out){
  const {port}=circuit(eng.s.bench);
  if(host!=='SW1' || !out.includes(port.replace('Gi','GigabitEthernet')+' is ') || !out.includes('input errors'))return;
  const p=eng.s.devices.SW1.ports[port];
  eng.event({type:'quality-port',host,auto:p.speed==='auto' && p.duplex==='auto',
    crc:Number(out.match(/(\d+) CRC/)?.[1] || 0),up:eng.linkStatus(port==='Gi0/1'?'pca':'pcb').up});
}
