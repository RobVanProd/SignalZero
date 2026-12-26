// Paired readings from private copies of a completed shift. Each rehearsal
// describes an intervention and two observations. It has no answer key.
import { parseIp } from '../../engine/ipv4.js';
import { fmtAddr } from '../../engine/ipv6.js';
import { httpRequest,dhcpDryRun,resolveName } from '../../engine/services.js';
import { cli,FAULTS } from '../faults.js';

export const CORE='CORE-SRV', APP='CLINIC-APP', EDGE='EDGE-RTR', KIOSK='GUEST-KIOSK';
export const DESK='DISPATCH-01', WARD='NURSE-STATION', STAFF='STAFF-LAPTOP';
export const CLINIC='https://clinic.ops.example/health', BACKUP='https://backup.example.net/health';
export const scenario = (change,apply,a,b,why,prepare) => ({change,apply,tests:[a,b],why,prepare});
export const test = (name,read) => ({name,read});
export const result = (ok,on,off) => ({ok:!!ok,text:ok || off===undefined ? on : off});
export const fault = id => e => FAULTS.find(f=>f.id===id).inject(e,()=>0);
export const ios = (dev,...lines) => e => cli(e)(dev,'enable','configure terminal',...lines,'end');
export const device = (e,id) => e.s.devices[id];
export const flow = (name,id) => test(name,e=>{
  const r=e.s.flowState[id];
  return result(r.ok && !r.degraded,r.detail || (r.ok?'Online':'Offline'));
});
export const carrier = (name,id,port) => test(name,e=>result(e.portUp(id,port),'Link up','No carrier'));
export const ping = (name,from,to) => test(name,e=>{
  const r=e.probe({from,dst:parseIp(to),proto:'icmp',record:false});
  return result(r.kind==='reply' && r.status==='ok','Echo reply','No echo reply');
});
export const socket = (name,from,to,dport=443) => test(name,e=>{
  const r=e.probe({from,dst:parseIp(to),proto:'tcp',dport,record:false});
  return result(r.kind==='syn-ack' && r.status==='ok','SYN/ACK',r.kind==='rst'?'TCP reset':'No connection');
});
export const http = (name,from,url=CLINIC,family=4,status=200) => test(name,e=>{
  const r=httpRequest(e,device(e,from),url,{record:false,sport:52104,family});
  const problem={resolve:'Name lookup failed',connect:'No connection',tls:'Certificate rejected'};
  return result(r.status===status, r.status ? 'HTTP '+r.status : problem[r.stage] || 'No response');
});
export const lookup = (name,from,host='clinic.ops.example') => test(name,e=>{
  const r=resolveName(e,device(e,from),host,{useCache:false,record:false});
  return result(r.ok,r.ok ? fmtAddr(r.addr) : 'No answer');
});
export const lease = (name,from,renew=false) => test(name,e=>{
  const d=device(e,from);
  const r=dhcpDryRun(e,d,renew ? {mode:'renew',current:d.lease} : {});
  return result(r.ok && r.lease?.serverDev===CORE,r.ok ? 'From '+fmtAddr(r.lease.server) : 'No lease');
});
