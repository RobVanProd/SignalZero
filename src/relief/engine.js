// Pure simulation and evidence rules. The same meters evaluate real attempts, trials and rehearsals.
import { patchbay } from './sites/patchbay.js';
import { concourse } from './sites/concourse.js';
import { riser } from './sites/riser.js';
import { v6ward } from './sites/v6ward.js';
import { radio } from './sites/radio.js';
import { fabric } from './sites/fabric.js';
import { quay } from './sites/quay.js';
import { remote } from './sites/remote.js';
import { dispatch } from './sites/dispatch.js';
import { recovery } from './sites/recovery.js';

import { junction } from './sites/junction.js';
import { paging } from './sites/paging.js';
import { airfield } from './sites/airfield.js';
import { crossing } from './sites/crossing.js';
import { plant } from './sites/plant.js';
import { hosting } from './sites/hosting.js';
import { rollout } from './sites/rollout.js';
import { observer } from './sites/observer.js';
import { clockroom } from './sites/clockroom.js';
import { registry } from './sites/registry.js';
import { foundry } from './sites/foundry.js';
import { witness } from './sites/witness.js';
import { continuity } from './sites/continuity.js';
import { opening } from './sites/opening.js';

export function district(n) {
  return [patchbay,concourse,riser,v6ward,radio,fabric,quay,remote,dispatch,recovery,junction,paging,airfield,crossing,plant,hosting,rollout,observer,clockroom,registry,foundry,witness,continuity,opening][n];
}

export function reliefEngine() {
  const count=120, variants=12, interval=24*3600000;
  const code=i=>'R'+String(i+1).padStart(2,'0');
  const circuits=[
    ['Patch leads','Cable register','Phone VLAN','Link bundle'],
    ['Address plan','Lease desk','ARP capture','Return route'],
    ['Fiber','Ducts','PoE','Cooling'],
    ['RA source','RA Guard','Relay','Resolver'],
    ['Spectrum','Survey','802.1X','Inventory'],
    ['Underlay','Tenant','Packet size','Controller'],
    ['Allocation','Private path','Access group','Return ACL'],
    ['Remote pool','Split tunnel','Jump host','Audit log'],
    ['Console','SNMP','Flow rates','WAN policy'],
    ['Event clock','Restore chain','Readiness','Cutover'],
    ["Virtual gateway","Routed VLAN","Route source","Spanning tree"],
    ["Phone boot","Audience","Server selection","Carrier policy"],
    ["Channel plan","Antenna","Roaming","Control plane"],
    ["Carrier","Field network","Noise","Jumbo path"],
    ["Distribution","Power","Environment","Rack plan"],
    ["Virtual edge","Data boundary","Service model","Elastic pool"],
    ["First boot","Inventory","Version history","Maintenance"],
    ["Mirror","Telemetry","Outage budget","Discovery"],
    ["Local overrides","Zone trust","Resolver transport","Time source"],
    ["Trust chain","Access decision","Key rotation","Data handling"],
    ["Device groups","Admission","Web policy","Screened subnet"],
    ["Neighbor records","Name integrity","Path evidence","Decoys"],
    ["Risk review","Handling alerts","Privacy","Tabletop"],
    ["Subnet plan","Power and ports","Application path","Cutover"]
  ];
  const checkIndex=(i,max)=>Number.isInteger(i)&&i>=0&&i<max;
  const option=(f,x)=>f.choices?f.choices.includes(x):Number.isInteger(x)&&x>=f.lo&&x<=f.hi;
  const prepare=(i,n)=>{
    if(!checkIndex(i,count)||!checkIndex(n,variants)) throw Error('This work order or site is unavailable.');
    const group=i%5, mixed=group===4, sector=Math.floor(i/5);
    const site=district(sector)(n), labels=circuits[sector];
    const pairs=[[0,1],[1,3],[0,2,3],[0,3],[1,2],[0,1,2],[2,3],[0,2],[1,2,3],[0,1,3],[1,2],[0,3]];
    const faults=mixed&&site.commission?[0,1,2,3]:mixed?pairs[(n+sector*5)%pairs.length]:[group];
    const work=site.work, title=mixed?site.order:work[group].title;
    const skills=[...new Set((mixed?work:[work[group]]).flatMap(w=>w.skills))].sort();
    const all=work.flatMap((w,g)=>w.controls.map(f=>({...f,g})));
    const edit=all.filter(f=>mixed||f.g===group);
    const tests=work.flatMap((w,g)=>w.checks.map(t=>({...t,g}))).map((t,k)=>({...t,k}));
    const ref=all.map(f=>f.normal);
    const start=all.map(f=>faults.includes(f.g)?f.broken:f.normal);
    const at=fields=>Object.fromEntries(all.map((f,j)=>[f.id,fields[j]]));
    const valid=fields=>Array.isArray(fields)&&all.length===fields.length&&all.every((f,j)=>
      option(f,fields[j])&&(mixed||f.g===group||fields[j]===f.normal));
    const read=(fields,k)=>tests[k].read(at(fields));
    const check=fields=>valid(fields)&&tests.every(t=>read(fields,t.k).ok);
    // Preserve every starting value that the order can already accept.
    // This is a demonstration plan. Passes are always judged by the meters.
    for(const f of edit){
      const j=all.indexOf(f);
      if(ref[j]===start[j])continue;
      const candidate=ref.slice();candidate[j]=start[j];
      if(check(candidate))ref[j]=start[j];
    }
    const proof=tests.filter(t=>mixed||t.g===group||!read(start,t.k).ok).map(t=>t.k);
    const broken=tests.filter(t=>!read(start,t.k).ok);
    const lead=broken.find(t=>faults.includes(t.g))||broken[0];
    const steady=tests.find(t=>t.g===lead.g&&read(start,t.k).ok)||tests.find(t=>read(start,t.k).ok);
    const dial=c=>edit.map(f=>c[all.indexOf(f)]);
    const restore=vals=>all.map(f=>edit.includes(f)?vals[edit.indexOf(f)]:f.normal);
    const face=mixed?site.brief:work[group].caller;
    return {i,n,group,sector,site,work,labels,mixed,title,skills,faults,all,edit,tests,ref,start,valid,read,check,proof,broken,lead,steady,dial,restore,face};
  };
  const bounds=[];
  const lastTest=i=>{
    const sector=Math.floor(i/5);
    if(bounds[sector]===undefined)bounds[sector]=prepare(i,0).tests.length-1;
    return bounds[sector];
  };
  // Use the actual last settings for the new exercise, including alternative repairs.
  const wouldWork=(m,dial)=>Array.isArray(dial)&&dial.length===m.edit.length&&m.check(m.restore(dial));
  const fresh=(m,prior)=>m.n!==prior.n&&!wouldWork(m,prior.values);
  function chooseSite(i,log={},now=Date.now(),{initial=0,walkthrough}={}) {
    const past=log[i]||{}, first=past.first;
    const carried=past.last||null;
    const due=first && now-first.at>=interval && !past.later;
    const previous=carried?.n??-1;
    const order=Array.from({length:variants},(_,j)=>((previous<0?initial:previous+5)+j)%variants);
    // Different site numbers sometimes share a valid repair. Check the actual
    // example from the unfinished walkthrough before offering a solo attempt.
    const guided=checkIndex(walkthrough,variants)?prepare(i,walkthrough):null;
    const example=guided?.dial(guided.ref);
    const changed=m=>(!carried||fresh(m,carried))&&(!example||!wouldWork(m,example));
    const later=m=>!due||fresh(m,first);
    const altered=m=>m.site.commission||!m.mixed || previous<0 || prepare(i,previous).faults.join()!==m.faults.join();
    for (const strict of [true,false]) {
      for(const n of order) {
        const m=prepare(i,n);
        if(changed(m)&&later(m)&&(!strict||altered(m)))return n;
      }
    }
    return order.find(n=>changed(prepare(i,n)))??order[0];
  }
  function start(m,coach=true,time=Date.now()) {
    return {i:m.i,n:m.n,begin:time,coach,phase:'survey',live:[...m.start],draft:[...m.start],
      seen:[],flags:[],safe:[],post:[],misses:0,applied:0,undo:null,clues:0,
      selected:coach?m.lead.k:null,firstRead:null,question:null,recorded:false,notes:''};
  }
  const same=(x,y)=>Array.isArray(x)&&Array.isArray(y)&&x.length===y.length&&x.every((v,j)=>v===y[j]);
  const dirty=s=>!same(s.live,s.draft);
  const faultGroups=(m,s)=>new Set(s.flags.filter(k=>!m.mixed||!m.tests[k]?.aggregate).map(k=>m.tests[k]?.g));
  const flagged=(m,s)=>faultGroups(m,s).size;
  const related=(m,s)=>m.tests.filter(t=>t.g===m.group&&!s.safe.includes(t.k)&&!s.flags.includes(t.k));
  const enough=(m,s)=>flagged(m,s)>=(m.mixed?(m.site.commission?4:2):1)&&s.safe.length>0&&(m.mixed||!related(m,s).length);
  const need=(m,s)=>[...new Set([...m.proof,...s.safe,...s.flags,...(s.applied?m.tests.filter(t=>!m.read(s.live,t.k).ok).map(t=>t.k):[])])];
  const untested=(m,s)=>need(m,s).filter(k=>!s.post.includes(k));
  const bad=(m,s)=>s.post.filter(k=>!m.read(s.live,k).ok);
  const suggested=(m,s)=>{
    if(s.phase==='survey'){
      if(!m.mixed){
        const left=related(m,s);
        if(left.length)return (left.find(t=>t.k===m.lead.k)||left[0]).k;
      }
      const groups=faultGroups(m,s);
      const untraced=m.broken.find(t=>m.faults.includes(t.g)&&!groups.has(t.g));
      if(untraced)return untraced.k;
      if(!s.safe.length)return m.steady.k;
    }
    if(s.phase==='verify')return untested(m,s)[0];
    return null;
  };
  const put=(list,k)=>{ if (!list.includes(k)) list.push(k); };
  function inspect(m,s,k) {
    if(!checkIndex(k,m.tests.length)||!['survey','verify'].includes(s.phase))return false;
    s.selected=k;
    if(s.phase==='survey') {
      if(s.firstRead===null)s.firstRead=k;
      put(s.seen,k);
    } else put(s.post,k);
    return m.read(s.live,k);
  }
  function pin(m,s,k,good) {
    if(s.phase!=='survey'||!s.seen.includes(k)||typeof good!=='boolean'||s.flags.includes(k)||s.safe.includes(k))return false;
    if(m.read(s.live,k).ok!==good){s.misses++;return false;}
    put(good?s.safe:s.flags,k);
    return true;
  }
  function editPlan(m,s) {
    if(!['survey','verify'].includes(s.phase)||!enough(m,s))return false;
    s.phase='change';
    return true;
  }
  function setField(m,s,j,val) {
    const f=m.all[j];
    if(s.phase!=='change'||!f||!m.edit.includes(f)||!option(f,val))return false;
    s.draft[j]=val;
    return true;
  }
  function backToPanel(s) {
    if(s.phase!=='change')return false;
    s.phase=s.applied?'verify':'survey';
    return true;
  }
  function discard(s) {
    if(s.phase!=='change')return false;
    s.draft=[...s.live];return true;
  }
  function deploy(m,s) {
    if(s.phase!=='change'||!enough(m,s)||!dirty(s)||!m.valid(s.draft))return false;
    s.undo=[...s.live];
    s.live=[...s.draft];s.applied++;s.post=[];s.selected=null;s.phase='verify';return true;
  }
  function rollback(m,s) {
    if(s.phase!=='verify'||!s.undo||!m.valid(s.undo)||dirty(s))return false;
    s.live=[...s.undo];s.draft=[...s.live];s.undo=null;s.applied++;s.post=[];s.selected=null;
    return true;
  }
  // A teaching experiment must genuinely change a reading. Some valid repairs
  // have redundant settings, so search single reversions before trying a group.
  function ask(m,live) {
    let deltas=m.all.flatMap((f,j)=>live[j]!==m.start[j]?[j]:[]);
    const spin=(a,k)=>a.slice(k%a.length).concat(a.slice(0,k%a.length));
    const singles=spin(deltas,m.i+m.n).map(j=>[j]);
    for(const edits of [...singles,deltas]){
      const clone=live.slice();
      for(const j of edits)clone[j]=m.start[j];
      const direct=m.tests.filter(t=>edits.some(j=>m.all[j].g===t.g));
      const exposed=direct.concat(m.tests.filter(t=>!direct.includes(t)));
      const fail=exposed.filter(t=>!m.read(clone,t.k).ok);
      const keep=exposed.filter(t=>m.read(clone,t.k).ok);
      if(!fail.length||!keep.length)continue;
      const second=fail.length>1&&(m.i+2*m.n)%4===1?fail[1]:keep[(m.i+m.n)%keep.length];
      const twoControls=(m.n*5+m.i)%7===0 && keep.length>=2 && m.i!==0;
      const keys=twoControls?[keep[0].k,keep[1].k]:[fail[0].k,second.k];
      if((m.n*3+m.i)%5<2)keys.reverse();
      return {edits,keys,anchor:fail[0].k,answers:keys.map(k=>m.read(clone,k).ok),clone};
    }
    throw Error('The rehearsal needs a changed reading.');
  }
  const ready=(m,s)=>s.phase==='verify'&&s.applied>0&&enough(m,s)&&!dirty(s)&&!untested(m,s).length&&m.check(s.live);
  function challenge(m,s) {
    if(!ready(m,s))return false;
    s.phase='forecast';s.question=ask(m,s.live);return true;
  }
  function evidence(m,s,plan=s.live){
    const marked=faultGroups(m,s);
    const changed=m.all.flatMap((f,j)=>m.start[j]!==plan[j]?[j]:[]);
    const blind=[...new Set(changed.map(j=>m.all[j].g))].filter(g=>!marked.has(g));
    return {changed,blind};
  }
  function review(m,s){
    const {changed,blind}=evidence(m,s);
    const extra=changed.filter(j=>{
      const without=s.live.slice();without[j]=m.start[j];
      return m.check(without);
    });
    return {changed,blind,extra};
  }
  // Work on a second copy, never on the live site or the player's draft. Starting with one
  // accepted plan, keep a proposed change only if removing it would lose the target or
  // break another healthy measurement. A separate unresolved fault must keep
  // its original reading. This avoids, for example, suggesting two cords on
  // one socket just because that move would free the printer port.
  function trace(m,s) {
    if(!s.coach||s.phase!=='change'||!m.valid(s.draft))return null;
    const draft=s.draft;
    const passed=m.tests.filter(t=>m.read(draft,t.k).ok);
    const failed=m.tests.filter(t=>!m.read(draft,t.k).ok);
    if(!failed.length)return {kind:'clear',tested:passed.length};
    const known=t=>s.flags.includes(t.k)||s.safe.includes(t.k)||s.post.includes(t.k);
    const lost=t=>m.read(s.live,t.k).ok;
    const priority=t=>(t.aggregate?4:0)+(lost(t)?0:2)+(known(t)?0:1);
    const target=failed.sort((a,b)=>priority(a)-priority(b))[0], k=target.k;
    if(!known(target)&&!lost(target))return {kind:'observe',k};
    const restored=failed.filter(t=>lost(t)||s.safe.includes(t.k));
    const other=failed.filter(t=>t.k!==k&&!t.aggregate).map(t=>[t.k,m.read(draft,t.k).value]);
    const sample=m.ref.slice();
    const works=()=>m.read(sample,k).ok&&passed.every(t=>m.read(sample,t.k).ok)&&
      restored.every(t=>m.read(sample,t.k).ok)&&other.every(([j,initial])=>{
      const result=m.read(sample,j);
      return result.ok||result.value===initial;
    });
    // Try to preserve locally chosen alternatives before using the example value.
    const order=m.all.map((f,j)=>j).filter(j=>sample[j]!==draft[j])
      .sort((a,b)=>Number(m.all[a].g===target.g)-Number(m.all[b].g===target.g));
    let changed;
    do {
      changed=false;
      for(const j of order) {
        if(sample[j]===draft[j])continue;
        const value=sample[j];
        sample[j]=draft[j];
        if(works())changed=true;
        else sample[j]=value;
      }
    }while(changed);
    const edits=order.filter(j=>sample[j]!==draft[j]);
    const remaining=failed.filter(t=>!m.read(sample,t.k).ok).length;
    return {kind:lost(target)?'regression':'repair',k,sample,edits,remaining};
  }
  // Tie suggested practice to a recorded decision. An end-to-end symptom can
  // come from a different group than the meter that exposed it.
  function revisit(m,s) {
    if(!m.mixed||s.phase!=='report'||!s.question?.review)return null;
    const q=s.question;
    const wrong=q.choice.findIndex((answer,i)=>answer!==q.answers[i]);
    let g,reason;
    if(wrong>=0){
      const t=m.tests[q.keys[wrong]];
      g=t.aggregate?m.all[q.edits[0]].g:t.g;
      reason='Your forecast for “'+t.title+'” differed from the rehearsal.';
    }else if(q.review.blind.length){
      g=q.review.blind[0];
      reason='You changed this system without a direct fault reading.';
    }else if(q.review.extra.length){
      const f=m.all[q.review.extra[0]];g=f.g;
      reason='The previous value of “'+f.name+'” still passed when tested by itself.';
    }else return null;
    return {order:m.sector*5+g,g,reason};
  }
  function submit(m,s,answers) {
    if(s.phase!=='forecast'||!Array.isArray(answers)||answers.length!==2||![0,1].every(j=>typeof answers[j]==='boolean'))return false;
    const q=ask(m,s.live);
    s.question={...q,choice:answers.slice(),match:same(q.answers,answers),review:review(m,s)};
    s.phase='report';
    return true;
  }
  function assist(s) {
    if(!['survey','change','verify'].includes(s.phase))return false;
    s.coach=true;s.clues++;return true;
  }
  const independent=s=>s.phase==='report'&&!s.coach&&!s.clues&&!s.misses&&s.applied===1&&s.question?.match===true&&!s.question.review.blind.length&&!s.question.review.extra.length;
  function record(m,s,log,now=Date.now()) {
    if(s.phase!=='report'||s.recorded||!s.question?.choice||!m.check(s.live)||!enough(m,s)||untested(m,s).length||dirty(s)||!s.applied)return false;
    const r=log[m.i]||{}, prev=r.last;
    if(prev?.begin===s.begin&&prev?.n===s.n)return false;
    const clean=independent(s);
    const stamp={n:m.n,values:m.dial(s.live),begin:s.begin,at:now};
    const issues={blind:s.question.review.blind.length,extra:s.question.review.extra.length};
    const attempt={...stamp,...issues,clean,coached:s.coach,forecast:s.question.match,tries:s.applied,judgments:s.misses,lead:s.firstRead};
    if(!r.opening)r.opening={n:m.n,at:now,...issues,clean,coached:s.coach,forecast:s.question.match,tries:s.applied,judgments:s.misses,lead:s.firstRead};
    r.count=(r.count||0)+1;
    r.last=attempt;
    if(clean) {
      r.solo=(r.solo||0)+1;
      if(!r.first)r.first=stamp;
      else if(!r.later&&s.begin-r.first.at>=interval&&fresh(m,r.first))r.later=now;
    }
    if(s.coach)r.guided=(r.guided||0)+1;
    log[m.i]=r;
    s.recorded=true;
    return true;
  }
  return {count,variants,interval,code,prepare,lastTest,chooseSite,wouldWork,fresh,start,same,dirty,flagged,related,enough,need,untested,bad,suggested,
    inspect,pin,editPlan,setField,backToPanel,discard,deploy,rollback,ask,ready,challenge,evidence,review,trace,revisit,submit,assist,independent,record,option};
}
