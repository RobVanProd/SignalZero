import { parseIp as ip,fmtIp } from '../engine/ipv4.js';
import { AGENT,TRAPS,advanceWanCounters,COUNTERS } from '../engine/operations.js';
import { monitoringServices } from '../game/operations.js';
import { TRANSIT,transitKit } from './network-bench.js';
import { BENCH } from './bench.js';

const archive={A:600,P:520,C:620,D:580};
export const pastServer=site=>fmtIp(ip(BENCH[site].SRV)+3);

export function monitorKit(eng,v,fault){
  transitKit(eng,v,fault);
  const {bench,devices:{R1,SRV}}=eng.s;
  const server=ip(v.SRV),router=ip(TRANSIT[bench].r1),old=ip(pastServer(bench));
  const site={edge:'R1',core:'SRV',server,router,link:'transit',port:'Gi0/1'};
  eng.tickCounters(0);
  const o=eng.s.ops={
    site,phase:2,archiveRate:archive[bench],shaper:'K',ceiling:1000,readings:{},
    port:['reverse','practice'].includes(fault)?TRAPS:AGENT,
    counter:['small','practice'].includes(fault)?COUNTERS[0]:fault==='direction'?COUNTERS[2]:COUNTERS[1],
    threshold:['threshold','practice','both'].includes(fault)?850:765,
  };
  monitoringServices(SRV.services);
  R1.ops={
    servers:[['time','both'].includes(fault)?old:server],
    hosts:[fault==='collector'?old:server],
    level:fault==='severe'?3:fault==='verbose'?7:5,skew:300,
    manager:server,agent:router,
  };
  advanceWanCounters(R1.ports[site.port],o,0);
  eng.changed();
}

export function monitorRead(eng,host,line,out){
  const record=what=>eng.event({host,type:'report-read',what});
  if(host==='R1'){
    if(/Clock is (?:un)?synchronized/.test(out))record('clock');
    if(/address\s+ref clock\s+st/.test(out))record('peers');
    if(/Trap logging: level/.test(out) && /Logging to /.test(out))record('logs');
    if(/5 minute output rate/.test(out) && /GigabitEthernet0\/1 is /.test(out))record('interface');
  }
  if(host==='SRV'){
    const id=eng.s.ops.readings.series?.id;
    if(id && out.includes('%SYS-5-TEST: '+id+'-5'))record('series-'+id);
  }
}
