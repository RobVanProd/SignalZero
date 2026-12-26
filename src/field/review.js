// One proposed change per exam domain. The crew proposal and the reviewer's
// release run on separate copies of the same site. Keep both, even when a
// better answer is obvious after the report. No writes to other modes.
import { configure, healthy, settings } from './instruments.js';
import { fieldMission } from './index.js';
import { TRAYS,reviewTicket } from './review-tickets.js';
import { DAY, SITE_COUNT, sitePool, validPlan } from './run.js';

export const REVIEW_KEY='signalzero.review.v1';
export const ANSWERS=['pass','fail','unsure'];
const choose=(pool,rand)=>pool[Math.floor(rand()*pool.length)];
const complete=t=>!!(t.release || t.returned);
const validAnswers=a=>Array.isArray(a) && a.length===2 && a.every(x=>x===null || ANSWERS.includes(x));
const positive=n=>Number.isSafeInteger(n) && n>0;
const validTime=t=>Number.isFinite(t) && t>=0;

function cleanRound(raw,done) {
  if (!positive(raw?.id) || !validTime(raw.started) || (done && !validTime(raw.at)) ||
    !Array.isArray(raw.items) || raw.items.length!==TRAYS.length) return null;
  const items=[];
  let pending=false;
  for (const [idx,t] of raw.items.entries()) {
    if(!TRAYS[idx].some(k=>k.field===t?.field) || !positive(t.n) || t.n>=SITE_COUNT || !validAnswers(t.answers))return null;
    const job=fieldMission(t.field).make(t.n);
    const read=value=>{
      if (!value || typeof value!=='object')return null;
      const {config,errors}=configure(job,value);
      return Object.keys(errors).length?null:config;
    };
    const proposal=read(t.proposal),release=read(t.release);
    if (!proposal || (t.release && !release) || (release && (t.answers.includes(null)||t.returned)))return null;
    if(done && !complete(t) || pending && complete(t))return null;
    pending ||= !complete(t);
    const item={field:t.field,n:t.n,answers:[...t.answers],proposal,reverse:!!t.reverse};
    if(release) item.release=release;
    else if(t.returned) item.returned=true;
    else {
      item.editing=!!t.editing && !t.answers.includes(null);
      item.draft={...proposal};
      for(const f of job.fields){
        const v=t.draft?.[f.id];
        if(f.options?f.options.some(([k])=>k===v):typeof v==='string' && v.length<=80 || Number.isFinite(v))item.draft[f.id]=v;
      }
    }
    items.push(item);
  }
  return !done && !pending?null:{id:raw.id,started:raw.started,at:done?raw.at:null,
    repeatOf:positive(raw.repeatOf)?raw.repeatOf:null,items};
}
export function openReview(raw) {
  if(raw?.v!==1)raw={};
  const history=(Array.isArray(raw.history)?raw.history:[]).slice(-10).map(r=>cleanRound(r,true)).filter(Boolean);
  const used=Array.isArray(raw.used)?[...new Set(raw.used.filter(k=>reviewTicket(k)))]:[];
  return {v:1,active:cleanRound(raw.active,false),history,used};
}

// Use each of the eight instruments in a tray before recycling the set.
// A repeated review draws the same five skills at new installations and
// leaves that rotation alone.
function draw(pool,file,prev,repeat,rand) {
  if(repeat)return prev.field;
  let fresh=pool.filter(x=>!file.used.includes(x.field));
  if(!fresh.length) {
    file.used=file.used.filter(id=>!pool.some(x=>x.field===id));
    fresh=pool.filter(x=>x.field!==prev?.field);
  }
  const field=choose(fresh,rand).field;
  file.used.push(field);
  return field;
}

function newSite(m,history,ledger,rand) {
  const past=history.flatMap(r=>r.items.filter(t=>t.field===m.id).map(t=>({...t,at:r.at})));
  const prev=past.at(-1);
  const prior=prev?prev.release && validPlan(m.make(prev.n),prev.release)?prev.release:settings(m.make(prev.n),'ref'):
    ledger?.history?.at(-1)?.config || settings(m.make(0),'ref');
  // A different label is insufficient if the old settings still work.
  const sites=Array.from({length:SITE_COUNT-1},(_,k)=>k+1).filter(n=>n!==prev?.n);
  const changed=sites.filter(n=>!validPlan(m.make(n),prior));
  const viable=changed.length?changed:sites;
  const related=[...(ledger?.other || [])];
  if (ledger?.active) related.push({n:ledger.active.n,active:true});
  const labs=ledger?.history || [];
  if (prev && labs.length) related.push(labs.at(-1));
  return choose(sitePool(m,viable,[...labs,...past],related),rand);
}

// A plausible proposal can fix some things while missing another requirement.
// Build variants by retaining subsets of the old settings. Only the simulated
// result determines which of these are safe to release.
function proposalFor(job,checks,safe,rand) {
  const changed=job.fields.filter(f=>f.start!==f.ref);
  const alternatives=[];
  for(let bits=0;bits<2**changed.length;bits++) {
    const proposal=settings(job,'ref');
    changed.forEach((f,i)=>{if(bits & 1<<i)proposal[f.id]=f.start;});
    const report=job.read(proposal);
    if(healthy(report)!==safe)continue;
    const visible=checks.filter(c=>!report.tests[c.i].ok).length;
    const partial=report.tests.some(t=>t.ok);
    // Include cases where both forecasts pass but a third check would fail.
    // Prefer changes that meet some requirements over a total outage.
    const weight=(partial?2:1)*(visible===1?2:1);
    for(let i=0;i<weight;i++)alternatives.push(proposal);
  }
  return choose(alternatives,rand);
}

export function questionsFor(item) {
  const {checks}=reviewTicket(item.field);
  return item.reverse?[...checks].reverse():checks;
}

// The field work order can ask one caller at a time, then revise its plan.
// A reviewer needs all the original interviews before committing a decision.
export function reviewRecords(field,job) {
  const first=settings(job);
  const d=job.read(first).diagram;
  if (field==='F67') {
    return {type:'records',title:'Call recorder · original interviews',
      pages:job.fields.find(f=>f.id==='ask').options.map(([ask])=>
        [ask,job.read({...first,ask}).diagram.pages[0][1]])};
  }
  return d.type==='records'?{...d,commands:null}:d;
}

export function reviewResult(item) {
  const {field,n,proposal,release,answers}=item;
  const t=reviewTicket(field),m=fieldMission(field),job=m.make(n);
  const before=job.read(proposal);
  const after=release?job.read(release):null;
  const checks=questionsFor(item).map(({i,q},idx)=>{
    const reading=before.tests[i],answer=answers[idx];
    return {q,reading,answer,correct:answer===(reading.ok?'pass':'fail')};
  });
  return {m,job,checks,topic:t.topic,before,after,ok:!!after && healthy(after),
    right:checks.filter(c=>c.correct).length,unsure:answers.filter(a=>a==='unsure').length,
    changed:!!release && job.fields.some(f=>release[f.id]!==proposal[f.id])};
}

export function reviewTotals(round) {
  const rows=round.items.map(reviewResult);
  return {rows,ready:rows.filter(row=>row.ok).length,
    right:rows.reduce((n,r)=>n+r.right,0),unsure:rows.reduce((n,r)=>n+r.unsure,0),
    returned:rows.filter(row=>!row.after).length};
}

export class ChangeReview {
  constructor(raw,clock=Date.now) {
    this.file=openReview(raw);
    this.clock=clock;
  }
  get last(){return this.file.history.at(-1);}
  get active(){return this.file.active;}
  get item(){return this.active?.items.find(t=>!complete(t));}
  get job(){return this.item && fieldMission(this.item.field).make(this.item.n);}
  get due(){return !!this.last && this.clock()>=this.last.at+DAY;}

  start(repeat=false,rand=Math.random,ledger=()=>null) {
    if(this.active || repeat && !this.last)return false;
    const {file,last}=this;
    const safe=new Set();
    const count=1+Math.floor(rand()*3);
    const pool=TRAYS.map((_,i)=>i);
    for(let k=0;k<count;k++) safe.add(...pool.splice(Math.floor(rand()*pool.length),1));
    const items=TRAYS.map((tray,i)=>{
      const field=draw(tray,file,last?.items[i],repeat,rand),m=fieldMission(field);
      const n=newSite(m,file.history,ledger(field),rand);
      const proposal=proposalFor(m.make(n),reviewTicket(field).checks,safe.has(i),rand);
      return {field,n,proposal,answers:[null,null],draft:{...proposal},editing:false,reverse:rand()<0.5};
    });
    file.active={id:(last?.id||0)+1,started:this.clock(),at:null,repeatOf:repeat?last.id:null,items};
    return true;
  }
  predict(index,answer) {
    const t=this.item;
    if(!t || t.editing || ![0,1].includes(index) || !ANSWERS.includes(answer))return false;
    t.answers[index]=answer;
    return true;
  }
  prepare(yes=true) {
    if(!this.item || yes && this.item.answers.includes(null))return false;
    this.item.editing=yes;
    return true;
  }
  edit(id,value) {
    if(!this.item?.editing || !this.job.fields.some(f=>f.id===id))return false;
    this.item.draft[id]=value;
    return true;
  }
  reset() {
    if(!this.item?.editing)return false;
    this.item.draft={...this.item.proposal};
    return true;
  }
  filePlan(sendBack=false) {
    const t=this.item;
    if(!t)return false;
    if(sendBack) t.returned=true;
    else {
      if(!t.editing || t.answers.includes(null))return false;
      const {config,errors}=configure(this.job,t.draft);
      if(Object.keys(errors).length)return false;
      t.release=config;
    }
    delete t.draft;
    delete t.editing;
    if(!this.item) {
      this.active.at=this.clock();
      this.file.history.push(this.active);
      this.file.history=this.file.history.slice(-10);
      this.file.active=null;
    }
    return true;
  }
}

// A trainer can compare two rounds without collecting typed addresses,
// choices, answer keys, notes, or a browser's local save file.
export function reviewCSV(round,previous) {
  const quote=v=>'"'+String(v).replaceAll('"','""')+'"';
  const rows=[['Round','Repeats','At least 24 hours later','Domain','Objective','Field instrument','Site',
    'Forecasts correct of 2','Unsure','Filed plan','All requirements met']];
  for(const t of round.items){
    const r=reviewResult(t);
    const later=previous && previous.id===round.repeatOf ? round.started>=previous.at+DAY?'Yes':'No':'';
    rows.push([round.id,round.repeatOf || '',later,r.topic[0],r.topic,t.field,t.n,r.right,r.unsure,
      t.returned?'Returned':r.changed?'Amended':'Approved',!r.after?'':r.ok?'Yes':'No']);
  }
  return rows.map(row=>row.map(quote).join(',')).join('\r\n')+'\r\n';
}

// The first filed result on each site stays intact. Use only the newest
// encounter per instrument to suggest follow-up work in the practice plan.
export function reviewNotes(raw, status) {
  const {history}=openReview(raw);
  const notes=new Map();
  for(const round of [...history].reverse()) round.items.forEach((item,index)=>{
    if(notes.has(item.field))return;
    const row=reviewResult(item);
    const record=status[item.field]?.lastSolo;
    const practiced=record && record.at>round.at && record.n!==item.n;
    const needsPractice=(!row.ok || row.right<2) && !practiced;
    const concern=practiceAdvice(row);
    notes.set(item.field,{field:item.field,id:round.id,index,site:item.n,at:round.at,topic:row.topic,
      ready:row.ok,right:row.right,returned:!!item.returned,needsPractice,concern});
  });
  return notes;
}

export function practiceAdvice(row) {
  if(!row.after)return 'You sent the ticket back. Use the working example to build a plan, then try a new installation.';
  if(!row.ok){
    const failed=row.after.tests.find(t=>!t.ok);
    return (row.right===2?'Both predictions were correct. Your plan still missed a requirement. ':
      healthy(row.before)?'The proposed settings worked. A change caused a new failure. ':'The release missed a requirement. ')+
      'Check “'+failed.label+'” against the site plan.';
  }
  if(row.right!==2) {
    const missed=row.checks.find(check=>!check.correct);
    return 'Your plan worked. Predict “'+missed.reading.label+'” again before changing the crew’s settings.';
  }
  return 'Both predictions matched and every requirement passed. Try a new site with different constraints.';
}
