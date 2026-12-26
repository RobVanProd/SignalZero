import { link,device,addPort } from '../engine/model.js';
import { parseIp as ip,fmtIp } from '../engine/ipv4.js';
import { practiceBadges } from '../game/badges.js';
import { BENCH } from './bench.js';
import { serviceName } from './service-bench.js';

export function clinicRoles(site) {
  const v=BENCH[site],first=['A','D'].includes(site);
  return {
    staff:first?'PC-A':'PC-B',nurse:first?'PC-B':'PC-A',app:'SRV',core:'AUTH',name:serviceName(v),
    addr:fmtIp(ip(v.SRV)+4),
  };
}
export function identityKit(eng,v,cause) {
  const plan=clinicRoles(eng.s.bench);
  const d=eng.s.devices.AUTH=device('AUTH','host','linux',{role:'RADIUS accounting server',hostname:'AUTH',
    ipcfg:{dhcp:false,v6Disabled:true,static:{addr:ip(plan.addr),len:v.far.len,gw:ip(v['R1-far']),routes:[],dns:[ip(v.SRV)],proto:null}}});
  addPort(d,'eth0');
  d.firewall={icmp:true,drop:[]};
  eng.s.links.auth=link('auth',['AUTH','eth0'],['SW2','Gi0/2'],{lengthM:3});
  eng.reindex();
  const changes={
    silent:{acct:1812},login:{auth:1813},swapped:{staff:'ward',nurse:'front'},lead:{nurse:'lead'},
    pin:{factors:'words'},lost:{revoked:'none',closed:'none'},open:{closed:'none'},lockout:{revoked:'all',closed:'all'},
    expired:{bundle:'B'},trust:{bundle:'C'},name:{bundle:'A'},
    rehearsal:{bundle:'A',factors:'words',revoked:'none',closed:'none'},
    review:{bundle:'B',staff:'ward'},handover:{acct:1812,closed:'none'},
  };
  practiceBadges(eng,plan,changes[cause]);
}

export function identityRead(eng,host,line,out){
  if(host!=='AUTH')return;
  const {staff}=eng.s.badges.site;
  if(out.includes('-- No entries --') && /freeradius/i.test(line))eng.event({type:'empty-journal',host});
  const expected=staff+' /rota · granted · Reception · revision '+eng.s.changeSeq;
  if(out.split('\n').some(l=>l.endsWith(expected)))eng.event({type:'receipt-read',host});
}
