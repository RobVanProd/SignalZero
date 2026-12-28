// One approved change on R1. The console stays available independently of
// the network. The simulated desks stop at the SSH service, before login.
import { saveAllConfigs, runningConfig } from '../cli/ios-show.js';
import { sshConnect } from '../cli/ssh.js';
import { parseIp } from '../engine/ipv4.js';
import { Engine } from '../engine/engine.js';

export const DESKS = ['PC-A','PC-B'];
const plans = {
  A:['CH-114','PC-B','23','36'],
  P:['CH-208','PC-A','54','41'],
  C:['CH-312','PC-A','72','17'],
  D:['CH-405','PC-B','46','28'],
};
export function changePlan(site) {
  const [ticket,operator,a,b] = plans[site];
  const lists = {'PC-A':a,'PC-B':b};
  const clerk = DESKS.find(id=>id!==operator);
  return {ticket,operator,clerk,lists,approved:lists[operator],old:lists[clerk]};
}
export const WINDOW_FAULTS = {
  'old-list':'The old operator was still authorized',
  'both-desks':'There was no source filter on the remote lines',
  'ssh-off':'Remote access was disabled',
  'left-open':'Another transport was also configured',
  'boot-only':'The old operator would regain access after a restart',
};

// Compare the entire rendered router configuration outside the approved
// VTY block. Ignore the generated timestamp and byte count.
const scope = lines => {
  const i=lines.indexOf('line vty 0 4'),n=vtyBlock(lines).length;
  return JSON.stringify(lines.filter((l,k)=>(k<i || k>=i+n) && !/^(Current configuration|! Last configuration)/.test(l))
    .map(l=>l.replace(/^( |access-list \d+ )(permit|deny) host (\S+)$/,'$1$2 $3')));
};
// A lesson saved by an earlier version holds the VTY lines in its baseline and
// the word host in its standard lists. Read it the way a new one is written.
const inBaseline = (lines,order) => scope(lines)===scope(JSON.parse(order.baseline));
const live = eng => runningConfig(eng,eng.s.devices.R1).slice(2);
export const vtyBlock = lines => {
  const i = lines.indexOf('line vty 0 4');
  if (i < 0) return [];
  const end = lines.indexOf('!',i);
  return lines.slice(i,end<0 ? lines.length : end);
};
function readBlock(lines) {
  const vty=vtyBlock(lines);
  const transport=vty.find(l=>l.startsWith(' transport input '))?.trim().split(' ').slice(2);
  const acl=vty.find(l=>l.startsWith(' access-class '))?.trim().split(' ')[1] || null;
  if (!transport) return null;
  const all=transport[0]==='all',timeout=vty.find(l=>l.startsWith(' exec-timeout '))?.trim().slice(13);
  return {acl,transport:transport[0]==='none'?[]:all?['ssh','telnet']:transport,
    ...(all && {all}),...(timeout && {timeout}),...(vty.includes(' logging synchronous') && {sync:true})};
}
const config = (acl,transport=['ssh'])=>({acl,transport});
const approved = (vty,acl) => vty?.acl===acl && vty.transport.length===1 && vty.transport[0]==='ssh';

export function changeKit(eng,v,fault='old-list',url) {
  const plan=changePlan(eng.s.bench), router=eng.s.devices.R1;
  for(const id of DESKS) router.acls[plan.lists[id]]={kind:'standard',entries:[
    {seq:10,action:'permit',proto:'ip',src:{addr:parseIp(v[id]),wild:0}},
  ]};
  const policy = {
    'old-list':config(plan.old), 'both-desks':config(null), 'boot-only':config(plan.old),
    'ssh-off':config(plan.approved,[]),'left-open':config(plan.approved,['ssh','telnet']),
  };
  router.vty=policy[fault] || policy['old-list'];
  saveAllConfigs(eng);
  if (fault==='boot-only') router.vty=config(plan.approved);
  eng.s.changeOrder={baseline:scope(router.startup),host:v['R1-lan'],sources:DESKS.map(id=>v[id]),
    url,server:parseIp(v.SRV),checkpoint:null,saves:0};
}

export function windowReport(eng) {
  const a=live(eng), b=eng.s.devices.R1.startup;
  const p=changePlan(eng.s.bench), order=eng.s.changeOrder;
  const now=readBlock(a), boot=readBlock(b);
  const inScope=inBaseline(a,order), savedScope=inBaseline(b,order);
  return {
    running:vtyBlock(a),saved:vtyBlock(b),inScope,savedScope,
    liveOK:inScope && approved(now,p.approved), bootOK:savedScope && approved(boot,p.approved),
    original:inScope && approved(now,p.old), saves:order.saves,
  };
}

// The console may be filtered or abbreviated. A report needs the VTY
// policy actually displayed. A save replaces boot evidence only.
export function changeReading(eng,dev,line,out,seq) {
  if (dev!=='R1') return;
  const order=eng.s.changeOrder, p=changePlan(eng.s.bench);
  const events=eng.s.events.filter(e=>e.seq>seq && e.host==='R1');
  if (events.some(e=>e.type==='save')) {
    order.saves++;
    // Preserve the sequence at the first save. Repeating the tests after
    // saving proves service, but cannot make an earlier save a tested one.
    if (order.saves===1) {
      const recent=eng.s.events.filter(e=>e.changeSeq===eng.s.changeSeq && e.seq<=seq);
      const calls=recent.findLast(e=>e.type==='window-action' && e.action==='call');
      const page=recent.findLast(e=>e.type==='http' && e.host===p.clerk && e.url===order.url);
      order.release={
        captured:order.capturedAt===0, service:page?.status===200 && page.ip===order.server && !page.insecure,
        calls:!!calls?.ok, policy:windowReport(eng).liveOK && recent.some(e=>e.type==='window-read' && e.what==='running'),
      };
    }
  }
  const show=(what) => eng.event({type:'window-read',host:dev,what,saves:order.saves});
  if (Object.values(p.lists).every((n,i)=>out.includes('Standard IP access list '+n+'\n') &&
      out.includes('permit '+order.sources[i]))) show('lists');
  const source=events.some(e=>e.type==='show' && e.what==='startup')?'saved':'running';
  const block=windowReport(eng)[source];
  if (block.length && out.includes(block.join('\n'))) show(source);
}

function call(eng,id) {
  const test=sshConnect(eng,eng.s.devices[id],{client:'openssh',host:eng.s.changeOrder.host});
  if (test.ok && test.open.target==='R1') return 'offered';
  if (test.sourceDenied) return 'filtered';
  return test.stage==='refused'?'refused':'unreachable';
}
function both(eng) {
  const p=changePlan(eng.s.bench);
  const calls=Object.fromEntries(DESKS.map(id=>[id,call(eng,id)]));
  const ok=calls[p.operator]==='offered' && calls[p.clerk]==='filtered';
  return {calls,ok};
}

export function measureWindow(eng,action) {
  const {changeOrder:order,devices:{R1:r}}=eng.s;
  const report=windowReport(eng);
  const finish = result => eng.event({type:'window-action',host:'R1',action,saves:order.saves,...result});
  if (action==='call') return finish(both(eng));
  if (action==='boot') {
    // Rehydrate only the authorized section on a copy. If anything else
    // differs, refuse the scoped rehearsal instead of claiming a full boot.
    const saved=readBlock(r.startup);
    if (!report.inScope || !report.savedScope || !saved) return finish({ok:false,blocked:true});
    const copy=new Engine(eng.snapshot());
    copy.s.devices.R1.vty=saved;
    const test=both(copy);
    return finish({...test,ok:test.ok && report.bootOK,lines:report.saved});
  }
  if (action==='capture' && !order.checkpoint && report.inScope) {
    order.checkpoint=readBlock(live(eng));
    order.capturedAt=eng.s.changeSeq;
    return finish({ok:true,lines:report.running});
  }
  if (action==='rollback' && order.checkpoint) {
    r.vty=structuredClone(order.checkpoint);
    r.cfgAt=eng.s.t;
    eng.mutated('R1 · restore the captured VTY section');
    return finish({ok:true,lines:windowReport(eng).running});
  }
}
