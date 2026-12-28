// Versioned practice records and transitions. Campaign saves and exam credit are deliberately separate.

export function reliefProgress(e) {
  const validInt=(x,max)=>Number.isSafeInteger(x)&&x>=0&&x<=max;
  const safeTime=x=>validInt(x,8640000000000000);
  const stamp = t=>t?[t.n,t.begin,t.at,t.values]:null;
  const attempt = t=>t?[t.n,t.at,+t.clean,+t.coached,+t.forecast,t.tries,t.judgments,t.lead,t.blind||0,t.extra||0]:null;
  const logEntry=r=>[r.count,r.guided||0,r.solo||0,stamp(r.first),r.later||0,attempt(r.opening),attempt(r.last),r.last?.begin,r.last?.values];
  const readAttempt=a=>({n:a[0],at:a[1],clean:!!a[2],coached:!!a[3],forecast:!!a[4],tries:a[5],judgments:a[6],lead:a[7],blind:a[8]||0,extra:a[9]||0});
  function unpackLog(raw) {
    const log={};
    if(!raw||typeof raw!=='object')return log;
    for(let i=0;i<e.count;i++){
      const r=raw[i];if(!Array.isArray(r)||r.length!==9)continue;
      try{
        const [count,guided,solo,f,later,op,la,begin,values]=r;
        const okay=t=>Array.isArray(t)&&t.length===10&&validInt(t[8],4)&&validInt(t[9],20)&&validInt(t[0],e.variants-1)&&safeTime(t[1])&&
          [2,3,4].every(j=>validInt(t[j],1))&&validInt(t[5],100000)&&validInt(t[6],100000)&&validInt(t[7],e.lastTest(i));
        const good=(n,v)=>e.wouldWork(e.prepare(i,n),v);
        if(!okay(op)||!okay(la)||!safeTime(begin)||!safeTime(later)||!validInt(count,100000)||!count||!validInt(guided,count)||!validInt(solo,count-guided)||!good(la[0],values))continue;
        const entry={count,guided,solo,opening:readAttempt(op),last:{...readAttempt(la),begin,values}};
        if(solo){
          if(!Array.isArray(f)||!safeTime(f[1])||!safeTime(f[2])||!good(f[0],f[3]))continue;
          entry.first={n:f[0],begin:f[1],at:f[2],values:f[3]};
          if(later>=f[2]+e.interval && solo>1)entry.later=later;
        }
        log[i]=entry;
      }catch{ /* An invalid receipt must not hide other valid work. */ }
    }
    return log;
  }
  function pullOut(raw){
    const out={};
    for(let i=0;i<e.count;i++){
      const t=raw?.[i];
      if(!Array.isArray(t)||t.length!==8||!validInt(t[0],100000)||!t[0]||!validInt(t[1],e.variants-1)||!safeTime(t[2])||!validInt(t[3],1)||!validInt(t[4],e.lastTest(i))||!validInt(t[5],100000)||!validInt(t[6],100000)||!validInt(t[7],3))continue;
      out[i]=t.slice();
    }
    return out;
  }
  function encode(s,log,board,section,open={},pred=null,walkthroughs={}) {
    const packed=Object.fromEntries(Object.entries(log).map(([i,r])=>[i,logEntry(r)]));
    const {question,...work}=s;
    const packet=[1,packed,work,question?.choice||null,!!board,section,open,s.phase==='forecast'?pred:null];
    // Preserve the first unfinished attempt for the CSV. The latest guided
    // site is separate and optional so old saves retain their original shape.
    if(Object.keys(walkthroughs).length)packet.push({...walkthroughs});
    return packet;
  }
  function decode(raw) {
    if(!Array.isArray(raw)||raw[0]!==1)return null;
    const log=unpackLog(raw[1]),open=pullOut(raw[6]),walkthroughs={};
    for(const i of Object.keys(open))if(validInt(raw[8]?.[i],e.variants-1))walkthroughs[i]=raw[8][i];
    const fallback=()=>({log,open,walkthroughs,m:e.prepare(0,0),s:e.start(e.prepare(0,0)),board:true,section:0,invalid:true});
    try {
      const s=raw[2],m=e.prepare(s.i,s.n);
      if(!s||!safeTime(s.begin)||!['survey','change','verify','forecast','report'].includes(s.phase))return fallback();
      if(!m.valid(s.live)||!m.valid(s.draft)||s.undo!==null&&!m.valid(s.undo))return fallback();
      for(const k of ['applied','clues','misses'])if(!validInt(s[k],100000))return fallback();
      if(typeof s.coach!=='boolean'||typeof s.recorded!=='boolean'||typeof s.notes!=='string'||s.notes.length>450)return fallback();
      for(const list of [s.flags,s.safe,s.seen,s.post]){
        if(!Array.isArray(list)||list.length!==new Set(list).size||!list.every(j=>validInt(j,m.tests.length-1)))return fallback();
      }
      if(s.firstRead!==(s.seen[0]??null)||!(s.selected===null||validInt(s.selected,m.tests.length-1)))return fallback();
      if(s.flags.some(k=>!s.seen.includes(k)||m.read(m.start,k).ok)||s.safe.some(k=>!s.seen.includes(k)||!m.read(m.start,k).ok))return fallback();
      if(s.phase!=='survey'&&!e.enough(m,s))return fallback();
      if(!s.applied&&(!e.same(m.start,s.live)||s.post.length||s.undo))return fallback();
      if(s.phase==='survey'&&s.applied||s.phase==='verify'&&!s.applied)return fallback();
      if(s.phase==='report'&&!s.recorded||s.phase!=='report'&&s.recorded)return fallback();
      if(s.phase==='forecast'||s.phase==='report'){
        const done=s.phase==='report';
        s.phase='verify';
        if(!e.challenge(m,s)||(done&&(!e.submit(m,s,raw[3])||log[s.i]?.last?.begin!==s.begin)))return fallback();
      }
      const pred=s.phase==='forecast'&&Array.isArray(raw[7])&&raw[7].length===2&&raw[7].every(x=>x===null||typeof x==='boolean')?raw[7].slice():[null,null];
      return {m,s,log,open,walkthroughs,pred,board:!!raw[4],section:validInt(raw[5],e.count/5-1)?raw[5]:m.sector};
    }catch{return fallback();}
  }
  function csv(log,open={},s=null) {
    const head=['order','work_area','exercise','record','site','UTC','used_coach','first_probe','classification_errors','deployments','forecast_correct','independent','first_independent_UTC','delayed_UTC','total_closed','total_left_open','last_stage','unmeasured_systems','unneeded_settings'];
    const rows=[head];
    const iso=t=>t?new Date(t).toISOString():'';
    for(let i=0;i<e.count;i++){
      const r=log[i],o=open[i];
      function incomplete(kind,stamp){
        const [,n,at,coached,lead,misses,tries,stage]=stamp;
        const m=e.prepare(i,n);
        rows.push([e.code(i),m.site.topic,m.title,kind,n+1,iso(at),coached,m.tests[lead].title,misses,tries,'','','','',r?.count||0,o?.[0]||0,['measure','change','verify','predict'][stage],'','']);
      }
      if(o)incomplete('first unfinished',o);
      if(s?.i===i&&s.phase!=='report'&&s.firstRead!==null)incomplete('in progress',[1,s.n,s.begin,+s.coach,s.firstRead,s.misses,s.applied,['survey','change','verify','forecast'].indexOf(s.phase)]);
      if(!r)continue;
      for(const [kind,a] of [['first close',r.opening],['latest close',r.last]]) {
        if(r.count===1&&kind==='latest close')continue;
        const m=e.prepare(i,a.n);
        rows.push([e.code(i),m.site.topic,m.title,kind,a.n+1,iso(a.at),+a.coached,m.tests[a.lead]?.title||'',a.judgments,a.tries,+a.forecast,+a.clean,iso(r.first?.at),iso(r.later),r.count,o?.[0]||0,'handover',a.blind||0,a.extra||0]);
      }
    }
    return rows.map(row=>row.map(col=>'"'+String(col).replace(/"/g,'""')+'"').join(',')).join('\r\n');
  }
  return {encode,decode,csv};
}

export function reliefController(e,received,clock=()=>Date.now()) {
  const progress=reliefProgress(e),a=progress.decode(received)||{};
  let m=a.m||e.prepare(0,0),s=a.s||e.start(m,true,clock()),log=a.log||{},unfinished=a.open||{};
  const walkthroughs=a.walkthroughs||{};
  const v={board:!!a.board,section:a.section??0,notice:a.invalid?'Recovered the valid receipts. This unfinished case could not be restored.':'',
    problem:false,confirm:null,showHelp:false,cord:null,trace:null,experiment:false,copy:null,pred:a.pred||[null,null],reveal:false,focus:null};
  const note=(msg='',issue=false)=>{v.notice=msg;v.problem=issue;};
  function snapshot(){return progress.encode(s,log,v.board,v.section,unfinished,v.pred,walkthroughs);}
  function hasWork(){return s.phase!=='report'&&(s.seen.length>0||s.applied||s.notes.trim()||e.dirty(s));}
  function open(i,solo,approved=false) {
    if(!Number.isInteger(i)||i<0||i>=e.count)return;
    if(hasWork()&&!approved){v.confirm={i,solo};return;}
    const now=clock(),old=log[i]?.last;
    if(approved&&s.firstRead!==null&&s.phase!=='report') {
      if(s.coach)walkthroughs[s.i]=s.n;
      if(unfinished[s.i])unfinished[s.i][0]++;
      else unfinished[s.i]=[1,s.n,s.begin,+s.coach,s.firstRead,s.misses,s.applied,['survey','change','verify','forecast'].indexOf(s.phase)];
    }
    let initial=!old&&solo?(Math.floor(now/1000)+i*7+1)%e.variants:0;
    if(i===s.i&&hasWork()&&s.n===initial&&!old)initial=(initial+5)%e.variants;
    const n=e.chooseSite(i,log,now,{initial,walkthrough:solo?walkthroughs[i]:undefined});
    m=e.prepare(i,n);
    s=e.start(m,!solo,Math.max(now,(old?.begin||0)+1));
    Object.assign(v,{confirm:null,board:false,section:m.sector,showHelp:false,cord:null,trace:null,experiment:false,copy:null,pred:[null,null],reveal:false,focus:'ticket'});
  }
  function act(action,value) {
    const k=Number(value);
    note();v.focus='status';
    switch(action){
      case 'board':v.board=true;v.section=m.sector;v.confirm=null;v.focus='board';break;
      case 'resume':v.board=false;v.confirm=null;v.focus='ticket';break;
      case 'area':if(Number.isInteger(k)&&k>=0&&k<e.count/5){v.section=k;v.confirm=null;v.focus='area';}break;
      case 'guide':case 'solo':open(k,action==='solo');if(v.confirm)v.focus='confirmation';break;
      case 'cancel':v.confirm=null;v.focus='board';break;
      case 'replace':if(v.confirm)open(v.confirm.i,v.confirm.solo,true);break;
      case 'mystery':{
        const ids=Array.from({length:e.count/5},(_,i)=>5*i+4).filter(i=>i!==s.i);
        ids.sort((i,j)=>(log[i]?.solo||0)-(log[j]?.solo||0)||(log[i]?.count||0)-(log[j]?.count||0));
        const pool=ids.filter(i=>(log[i]?.count||0)===(log[ids[0]]?.count||0)&&(log[i]?.solo||0)===(log[ids[0]]?.solo||0));
        open(pool[Math.floor(clock()/1000)%pool.length],true);if(v.confirm)v.focus='confirmation';break;
      }
      case 'measure': {
        const r=e.inspect(m,s,k);
        if(r) {v.showHelp=false;v.focus='reading';}
        break;
      }
      case 'problem':case 'control':{
        if(s.phase!=='survey'||!s.seen.includes(k))break;
        const marked=e.pin(m,s,k,action==='control');
        if(!marked) {
          const requested=action==='control'?'a working control':'a fault';
          note(s.coach?'You chose '+requested+'. Check the target again. '+m.tests[k].target+'. '+m.read(s.live,k).note:
            'Compare the measured values with the order. You can try again.',true);
        } else {
          const r=m.read(s.live,k);
          note((r.ok?'Control saved. ':'Fault marked. ')+(s.coach?r.note:''));
          v.showHelp=false;
          s.selected=null;
        }
        break;
      }
      case 'aid':if(!s.coach&&e.assist(s))note('The coach is on. This attempt counts as guided.');break;
      case 'example':if(s.coach)v.showHelp=!v.showHelp;break;
      case 'prepare':
        if(e.editPlan(m,s)){v.cord=null;v.trace=null;v.copy=null;v.reveal=false;v.focus='change';}
        else note(m.mixed&&m.site.commission?'Mark a fault on each system and preserve a working control. The combined platform test alone cannot identify a cause.':'Classify the readings for this repair, or two different faults on a mixed call. Protect at least one working service.',true);
        break;
      case 'back':if(e.backToPanel(s)){v.copy=null;v.focus='survey';}break;
      case 'rethink':
        if(s.coach&&s.phase==='verify'&&e.bad(m,s).length&&e.editPlan(m,s)){
          v.copy=null;v.reveal=false;v.trace=e.trace(m,s);v.experiment=false;s.clues++;v.focus='trace';
        }
        break;
      case 'cord':
        if(s.phase==='change'&&m.sector===0&&m.edit.includes(m.all[k])&&(k===0||k===1)){
          v.cord=v.cord===k?null:k;
          v.focus=v.cord===null?'leads':'sockets';
        }
        break;
      case 'socket':
        if(s.phase==='change'&&m.sector===0&&(v.cord===0||v.cord===1)&&entry(v.cord,String(value))){
          v.cord=null;v.focus='leads';
        }
        break;
      case 'dial':case 'adjust':{
        if(s.phase!=='change'||typeof value!=='string'||!/^\d+\|-?\d+$/.test(value))break;
        const [index,raw]=value.split('|'),j=Number(index),field=m.all[j];
        if(!field||!m.edit.includes(field)||!!field.choices!==(action==='dial'))break;
        const data=field.choices?field.choices[Number(raw)]:raw;
        if(data!==undefined&&entry(j,data))v.focus='gear'+field.g;
        break;
      }
      case 'trace':
        if(s.coach&&s.phase==='change'){
          v.trace=e.trace(m,s);
          v.experiment=false;s.clues++;v.focus='trace';
        }
        break;
      case 'demonstrate':
        if(s.coach&&s.phase==='change'&&v.trace?.sample&&k===v.trace.k){
          v.experiment=true;v.focus='trace';
        }
        break;
      case 'untrace':v.trace=null;v.experiment=false;v.focus='change';break;
      case 'observe':
        if(s.coach&&s.phase==='change'&&v.trace?.kind==='observe'&&v.trace.k===k&&e.backToPanel(s)){
          e.inspect(m,s,k);v.copy=null;v.trace=null;v.focus='reading';
        }
        break;
      case 'discard':if(e.discard(s)){v.cord=null;v.trace=null;v.copy=null;note('Draft cleared. The live site stayed as it was.');}break;
      case 'hint':if(s.coach&&s.phase==='change'){v.reveal=!v.reveal;if(v.reveal){s.clues++;v.focus='example';}}break;
      case 'try':if(s.coach&&s.phase==='change'&&m.tests[k]&&e.dirty(s)) {v.copy=k;v.focus='trial';}break;
      case 'deploy':
        if(e.deploy(m,s)){note('Revision '+s.applied+' is live on the simulation. Collect new readings before you sign.');v.focus='survey';v.copy=null;v.reveal=false;}
        else note('Change and validate a setting before applying it.',true);break;
      case 'revert':if(e.rollback(m,s)){note('Previous settings restored. Rerun the relevant checks.');v.focus='survey';}break;
      case 'sign':
        if(e.challenge(m,s)){v.pred=[null,null];v.focus='forecast';}
        else note('Test every required measurement on the current revision. The live site must meet the whole order.',true);break;
      case 'judge':if(s.phase==='forecast'&&[0,1,2,3].includes(k)) {v.pred[Math.floor(k/2)]=!!(k%2);v.focus='choice'+k;}break;
      case 'submit':
        if(e.submit(m,s,v.pred)){
          if(e.record(m,s,log,clock()))delete walkthroughs[m.i];
          v.focus='receipt';
        }
        else note('Make both predictions before running the rehearsal.',true);break;
    }
  }
  function entry(j,raw) {
    const f=m.all[j];if(!f)return false;
    if(!f.choices&&!/^-?\d+$/.test(String(raw).trim()))return false;
    const value=f.choices?raw:Number(raw);
    const set=e.setField(m,s,j,value);
    v.cord=null;v.trace=null;v.experiment=false;if(set){v.copy=null;note();}
    return set;
  }
  const memo=value=>{s.notes=String(value).slice(0,450);};
  const state=()=>({e,m,s,v,log,unfinished,now:clock()});
  return {state,entry,act,memo,snapshot,csv:()=>progress.csv(log,unfinished,s)};
}
