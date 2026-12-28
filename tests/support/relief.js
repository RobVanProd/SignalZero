// Deterministic test players. These are software checks, not learner trials.
import { reliefEngine } from '../../src/relief/engine.js';
import { reliefProgress, reliefController } from '../../src/relief/progress.js';
import { reliefMarkup } from '../../src/relief/drawings.js';
import { reliefView } from '../../src/relief/views.js';
import { reliefInstall, reliefRoot, reliefDocument, reliefProgram } from '../../src/relief/offline.js';

export function reliefAudit(e=reliefEngine()) {
  const results={orders:0,sites:0,focused:0,mixed:0,evidenceChecks:0,badStarts:0,workingRepairs:0,latePasses:0,priorPlanRejected:0,sideEffects:0,validAlternatives:0,cleanRecords:0,rollback:0,confidentGuess:0,headings:{}};
  const insist=(v,where)=>{if(!v)throw Error(where);};
  const get=(m,s)=>{
    // Look at the readings and classify observations before editing.
    for(const t of m.tests){
      const r=e.inspect(m,s,t.k);
      insist(typeof r.ok==='boolean'&&r.note&&r.value&&!/undefined|NaN|\[object Object\]/.test(r.value),'Unreadable meter '+t.title);
      insist(e.pin(m,s,t.k,r.ok),'Could not classify '+t.title);
    }
    insist(e.editPlan(m,s),'Missing lead');
  };
  const fix=(m,s,values=m.ref)=>{
    for(const f of m.edit) {
      const j=m.all.indexOf(f);
      insist(e.setField(m,s,j,values[j]),'Rejected setting '+f.name);
    }
    insist(e.deploy(m,s),'Valid plan failed to deploy');
  };
  const retest=(m,s)=>{
    for(const k of e.need(m,s)){
      insist(!e.challenge(m,s),'Passed before running '+m.tests[k].title);
      insist(e.inspect(m,s,k).ok,'Proof failed '+m.tests[k].title);
    }
    insist(e.challenge(m,s),'No rehearsal');
    return e.ask(m,s.live);
  };
  function success(m,time,log,careful=true) {
    const s=e.start(m,false,time);
    if(!careful){
      const first=e.inspect(m,s,0);
      insist(!e.pin(m,s,0,!first.ok)&&s.misses===1,'Wrong judgment accepted');
    }
    get(m,s);fix(m,s);
    const q=retest(m,s),snapshot=JSON.stringify(s.live);
    insist(!e.record(m,s,log,time+200),'Credit before answering');
    insist(!m.read(q.clone,q.anchor).ok&&!e.same(q.clone,s.live),'No meaningful reversal');
    const choice=q.keys.map(k=>m.read(q.clone,k).ok);
    if(!careful)choice[0]=!choice[0];
    insist(e.submit(m,s,choice)&&JSON.stringify(s.live)===snapshot,'Damaged live settings');
    insist(e.record(m,s,log,time+300)&&e.independent(s)===careful,'Record does not distinguish help or error');
    insist(!e.submit(m,s,q.answers)&&!e.record(m,s,log,time+310),'Receipt replay');
    return s;
  }
  for(let i=0;i<e.count;i++){
    results.orders++;
    if(i%5===4)results.mixed++;else results.focused++;
    for(let n=0;n<e.variants;n++){
      const m=e.prepare(i,n),where=e.code(i)+' plan '+(n+1);
      try{
        const {start,tests,all,ref}=m;
        results.sites++;
        if(!m.mixed&&!n)for(const obj of m.skills)(results.headings[obj]??=[]).push(e.code(i));
        insist(m.valid(start)&&m.valid(ref)&&m.check(ref)&&!m.check(start),'Initial/reference state');
        insist(new Set(all.map(f=>f.id)).size===all.length,'Duplicate control');
        insist(m.steady&&m.lead&&(!m.mixed||new Set(m.broken.map(t=>t.g)).size>=2),'No comparison');
        for(const g of m.faults)insist(m.broken.some(t=>t.g===g),'Hidden correction for '+g);
        for(const t of tests){
          for(const c of [start,ref]){
            const a=m.read(c,t.k), b=m.read(c,t.k);
            insist(JSON.stringify(a)===JSON.stringify(b)&&a.value&&a.note&&typeof a.ok==='boolean'&&!/undefined|NaN|\[object Object\]/.test(a.value+a.note),'Inconsistent measure');
            results.evidenceChecks++;
          }
        }
        // The visitor looks around, selects nothing, and tries to sign off.
        const look=e.start(m,true,2);
        for(const t of tests)e.inspect(m,look,t.k);
        insist(!e.editPlan(m,look)&&!e.deploy(m,look)&&!e.challenge(m,look)&&!e.record(m,look,{}),'Looking earned credit');
        for(const f of m.edit)insist(!e.setField(m,look,all.indexOf(f),f.normal),'Edited before investigation');
        results.badStarts++;
        const copy=e.start(m,false,3);get(m,copy);
        insist(!e.deploy(m,copy),'Deployed unchanged state');
        insist(!e.setField(m,copy,0,undefined)&&!e.setField(m,copy,-1,4),'Undefined or missing field accepted');
        for(const f of m.edit) {const j=all.indexOf(f);e.setField(m,copy,j,f.normal);}
        insist(e.dirty(copy)&&!e.challenge(m,copy)&&!e.record(m,copy,{})&&e.same(copy.live,start),'Draft earned credit');
        insist(e.backToPanel(copy)&&e.editPlan(m,copy)&&e.discard(copy)&&e.same(copy.draft,start),'Discard failed');
        fix(m,copy);
        for(const k of e.need(m,copy))e.inspect(m,copy,k);
        insist(e.ready(m,copy),'Proof incomplete');
        insist(e.rollback(m,copy)&&!copy.post.length&&!e.ready(m,copy)&&e.same(copy.live,start),'Rollback credited stale readings');
        results.rollback++;
        // Partial repairs and neighboring settings probe collateral failures.
        const change=e.start(m,true,4);
        get(m,change);fix(m,change);
        const q=e.ask(m,ref);
        for(const k of e.need(m,change))e.inspect(m,change,k);
        insist(e.editPlan(m,change),'Could not revise');
        fix(m,change,q.clone);
        insist(!change.post.length&&!e.challenge(m,change),'Reused proof');
        for(const t of tests)e.inspect(m,change,t.k);
        insist(!e.challenge(m,change)&&!e.record(m,change,{}),'Accepted regression');
        results.sideEffects++;
        let alternate;
        for(const f of m.edit) {
          const j=all.indexOf(f);
          const opts=f.choices||[f.normal-1,f.normal+1,f.lo,f.hi,f.normal-10,f.normal+10];
          for(const v of opts)if(v!==f.normal&&e.option(f,v)){
            const plan=ref.slice();plan[j]=v;
            if(m.check(plan)&&!alternate)alternate=plan;
          }
        }
        if(alternate){
          const alt=e.start(m,false,3);get(m,alt);fix(m,alt,alternate);
          const seen=retest(m,alt);
          insist(e.submit(m,alt,seen.answers)&&e.record(m,alt,{},7),'Valid alternative rejected');
          results.validAlternatives++;
        }
        const guessed={};
        success(m,5,guessed,false);
        insist(!guessed[i].first,'Guess counted as independent');results.confidentGuess++;
        const log={};success(m,1000,log);
        insist(log[i].first.n===n&&!log[i].later,'First counted as later');results.workingRepairs++;
        const early=e.prepare(i,e.chooseSite(i,log,1000+e.interval));
        insist(early.n!==n&&!e.wouldWork(early,log[i].first.values),'Old settings still pass');
        results.priorPlanRejected++;
        success(early,log[i].first.at+e.interval-1,log);
        insist(!log[i].later,'Early attempt counted as delayed');
        const time=log[i].first.at+2*e.interval;
        const next=e.prepare(i,e.chooseSite(i,log,time));
        insist(next.n!==n&&next.n!==early.n&&!e.wouldWork(next,log[i].first.values)&&!e.wouldWork(next,log[i].last.values),'No independent change after two visits');
        success(next,time,log);insist(log[i].later&&log[i].solo===3,'Lost delayed pass');
        results.latePasses++;results.cleanRecords++;
      }catch(err){throw Error(where+' · '+err.message);}
    }
  }
  return results;
}

export function reliefSaveAudit(e=reliefEngine()) {
  const p=reliefProgress(e), assert=(v,msg)=>{if(!v) throw Error(msg)};
  const log={};let resumed=0, largest=0;
  function play(i,n,at,coach,trial) {
    let m=e.prepare(i,n), s=e.start(m,coach,at);
    function check(){
      const raw=JSON.stringify(p.encode(s,log,false,m.sector));
      largest=Math.max(largest,raw.length);
      // Full log checks are expensive. One order suffices for the active ticket.
      const state=p.decode(JSON.parse(JSON.stringify(p.encode(s,log[i]?{[i]:log[i]}:{},false,m.sector))));
      assert(state&&!state.invalid&&state.s.phase===s.phase&&e.same(state.s.live,s.live)&&e.same(state.s.post,s.post),'Resume at '+i+'/'+n+'/'+s.phase);
      s=state.s;m=state.m;resumed++;
    }
    for(const t of m.tests){e.inspect(m,s,t.k);e.pin(m,s,t.k,m.read(m.start,t.k).ok);}
    check();assert(e.editPlan(m,s),'open');s.draft=[...m.ref];check();
    assert(e.deploy(m,s),'deploy');e.inspect(m,s,m.lead.k);check();
    for(const k of e.need(m,s))e.inspect(m,s,k);
    assert(e.challenge(m,s),'challenge');check();
    assert(e.submit(m,s,s.question.answers),'submit');assert(e.record(m,s,log,at+1200000),'record');check();
    assert(!!log[i].first===!coach,'Coach incorrectly credited');
    if(trial)assert(log[i].later,'Lost recheck');
  }
  let time=1798400000013;
  for(let i=0;i<e.count;i++){
    for(let k=0;k<3;k++)play(i,e.chooseSite(i,log,time+k*2*e.interval),time+k*2*e.interval,k===0,k===2);
  }
  const m=e.prepare(49,11),s=e.start(m,false,time);
  s.notes='A'.repeat(450);
  const x=p.encode(s,log,true,9),str=JSON.stringify(x);
  const full=p.decode(JSON.parse(str));
  assert(!full.invalid&&Object.keys(full.log).length===e.count&&Object.values(full.log).every(r=>r.later),'Full log');
  const round=p.csv(log);
  assert(p.csv(full.log)===round&&round.split('\r\n').length===1+e.count*2,'CSV');
  const broken=JSON.parse(str);broken[2].phase='report';
  assert(p.decode(broken).invalid,'Bad phase accepted');
  broken[2].phase='survey';broken[2].flags=[14];assert(p.decode(broken).invalid,'Forged observation accepted');
  const corrupt=JSON.parse(str);corrupt[1][0][8]=['wrong'];
  assert(Object.keys(p.decode(corrupt).log).length===e.count-1,'Receipt recovery');
  return {resumed,completed:Object.keys(full.log).length,max:Math.max(str.length,largest),csvRows:round.split('\r\n').length-1};
}

export function reliefFlowAudit(e=reliefEngine(),start=0,end=e.count,plans=e.variants){
  let draws=0,solved=0,interactions=0,judgments=0,attempts=0,changeTests=0,solo=0,forecasts=new Set();
  const insist=(v,msg)=>{if(!v)throw Error(msg);};
  const p=reliefProgress(e);
  for(let i=start;i<end;i++){
    for(let n=0;n<plans;n++){
      let m=e.prepare(i,n),guided=(n+i)%2===0;
      const ctl=reliefController(e,p.encode(e.start(m,guided,2000),{},false,m.sector),()=>5000);
      m=ctl.state().m;
      const {s,v,log}=ctl.state();
      const where=e.code(i)+' plan '+(n+1)+' ';
      const html=()=>{
        const out=reliefView(ctl.state());
        insist(!/undefined|NaN|\[object Object\]|Infinity|<script/.test(out),where+'unnamed value');
        insist(out.includes('data-section="ticket"')||v.board,where+'no ticket');
        draws++;
        return out;
      };
      function click(action,key=''){
        const doc=html();
        const buttons=doc.match(/<button\b[^>]*>/g)||[];
        const allowed=buttons.find(t=>t.includes('data-do="'+action+'"')&&t.includes('data-v="'+key+'"')&&!t.includes(' disabled'));
        insist(allowed,where+s.phase+' no enabled '+action+' / '+key);
        ctl.act(action,String(key));interactions++;
      }
      function inspect(k){
        click('measure',k);
        const r=m.read(s.live,k);
        insist(html().includes(reliefMarkup().esc(r.value)),where+'reading unavailable');
        if(s.phase==='survey'){
          click(r.ok?'control':'problem',k);
          judgments++;
        }
      }
      const okay=k=>s.flags.includes(k)||s.safe.includes(k);
      let guard=0;
      while(e.suggested(m,s)!=null){
        const next=e.suggested(m,s);
        insist(Number.isInteger(next)&&!okay(next)&&guard++<m.tests.length,where+'blocked investigation');
        inspect(next);
      }
      click('prepare');
      for(const f of m.edit){
        const j=m.all.indexOf(f),current=html();
        insist(current.includes('data-field="'+j+'"'),where+'input '+f.name);
        if(f.choices)insist(current.includes('value="'+reliefMarkup().esc(f.normal)+'"'),where+'missing choice');
        if(!f.choices){
          const x=s.draft[j];
          for(const raw of ['', '3.1',String(f.hi+1),String(f.lo-1),'0e2','123xyz']){
            insist(!ctl.entry(j,raw)&&x===s.draft[j],where+'invalid entry');
            changeTests++;
          }
        }
        insist(ctl.entry(j,String(m.ref[j])),where+'field edit '+f.name);
      }
      if(guided){
        click('try',m.lead.k);
        insist(v.copy===m.lead.k&&e.same(s.live,m.start)&&!s.post.length,where+'trial edited site');
      }
      click('deploy');
      insist(s.phase==='verify',where+'deployment');
      while(e.untested(m,s).length)inspect(e.untested(m,s)[0]);
      click('sign');
      const {keys,answers,clone}=s.question;
      const unanswered=html();
      insist(!unanswered.includes('data-do="hint"')&&!unanswered.includes('data-do="try"'),where+'rehearsal assistance');
      answers.forEach((a,j)=>{
        const k=2*j+Number(a);
        click('judge',k);
        insist(html().includes('aria-pressed="true" data-choice="'+k+'"'),where+'choice missing');
      });
      forecasts.add(answers.map(Number).join(''));
      click('submit');
      insist(s.phase==='report'&&s.question.match&&s.recorded&&!!log[i]&&e.independent(s)===!guided,where+'receipt');
      const receipt=html();
      for(const k of keys)insist(receipt.includes(reliefMarkup().esc(m.read(clone,k).value)),where+'no explanation');
      insist(!s.coach===!!log[i].first,where+'assistance credit');
      solved++;
      if(!s.coach)solo++;
      click('solo',i);
      const next=ctl.state().m;
      insist(i===next.i&&n!==next.n&&!e.wouldWork(next,log[i].last.values),where+'old fix repeats');
      click('measure',next.lead.k);click('board');click('area',m.sector===e.count/5-1?m.sector-1:m.sector+1);click('area',m.sector);click('guide',i);
      insist(ctl.state().v.confirm,where+'abandon confirmation');
      click('replace');
      insist(ctl.state().unfinished[i][0]===1&&ctl.csv().includes('first unfinished'),where+'lost incomplete attempt');
      attempts++;
    }
  }
  return {solved,solo,draws,interactions,judgments,changeTests,attempts,forecasts:[...forecasts].sort()};
}

export function reliefMountAudit(){
  const script=reliefProgram();
  const insist=(v,m)=>{if(!v)throw Error(m);};
  const props=s=>s.replace(/-([a-z])/g,(_,k)=>k.toUpperCase());
  class Node {
    constructor(tag='div',attrs=''){
      this.tagName=tag.toUpperCase();this.attrs={};this.dataset={};this.events={};this.elements=[];this.children=[];
      this.disabled=/\sdisabled(\s|>)/.test(attrs+' ');this.open=/\sopen(\s|>)/.test(attrs+' ');
      for(const x of attrs.matchAll(/\s([\w-]+)(?:="([^"]*)")?/g))this.setAttribute(x[1],x[2]||'');
    }
    setAttribute(k,v){this.attrs[k]=v;if(k.startsWith('data-'))this.dataset[props(k.slice(5))]=v;}
    getAttribute(k){return this.attrs[k]??null;}
    hasAttribute(k){return k in this.attrs;}
    matches(q){
      const tag=q.match(/^[a-z]+/)?.[0];
      if(tag&&tag.toUpperCase()!==this.tagName)return false;
      if(q.includes(':not(:disabled)')&&this.disabled)return false;
      for(const x of q.matchAll(/\[([\w-]+)(?:="([^"]*)")?\]/g)){
        if(!this.hasAttribute(x[1])||x[2]!==undefined&&this.getAttribute(x[1])!==x[2])return false;
      }
      return true;
    }
    querySelectorAll(q){return this.elements.filter(k=>q.split(',').some(x=>k.matches(x)));}
    querySelector(q){return this.querySelectorAll(q)[0]||null;}
    closest(q){return this.matches(q)?this:null;}
    append(...els){this.children.push(...els);}
    appendChild(el){this.append(el);}
    focus(){this.focused=true;}
    scrollIntoView(){this.scrolled=true;}
    set innerHTML(html){
      this.html=html;
      this.elements=Array.from(html.matchAll(/<([a-z0-9]+)\b([^>]*?)>/gi),x=>new Node(x[1],x[2]));
    }
    get innerHTML(){return this.html;}
    addEventListener(name,action){this.events[name]=action;}
    fire(name,params){insist(this.events[name],'Missing '+name+' handler');this.events[name](params);}
  }
  const run=(mode='standalone',raw=null,noDisk=false,target='',book=null)=>{
    const root=new Node(),head=new Node(),html=new Node();
    root.innerHTML=reliefRoot();
    const el=root.querySelector('[data-work]');
    if(mode)html.setAttribute('data-relief-app',mode);
    if(target)html.setAttribute('data-relief-open',target);
    const document={getElementById:id=>id==='sz-relief'?root:null,documentElement:html,createElement:t=>new Node(t),head};
    const win=new Node();
    if(book)win.frameElement={szReliefBook:book};
    const disk={saved:JSON.stringify(raw),edits:0};
    win.localStorage={getItem(){if(noDisk)throw Error();return disk.saved;},setItem(key,text){if(noDisk)throw Error();disk.saved=text;disk.edits++;}};
    const calls=[];
    const action=(q,name,raw)=>{
      const node=el.querySelector(q);insist(node&&!node.disabled,'No '+q);
      if(raw!=null)node.value=String(raw);
      el.fire(name,{target:node});calls.push(q);
    };
    const click=(name,k='')=>action(`button[data-do="${name}"][data-v="${k}"]`,'click');
    const field=(j,val,type='change')=>action(`[data-field="${j}"]`,type,val);
    new Function('document','window',script)(document,win);
    const show=txt=>el.innerHTML.includes(txt);
    const snapshot=()=>JSON.parse(disk.saved);
    return {click,field,action,el,root,win,disk,show,calls,head,snapshot};
  };
  const mountPlan=i=>{
    const engine=reliefEngine(),m=engine.prepare(i,0),s=engine.start(m,true,1000);
    for(const t of m.tests)engine.pin(m,s,t.k,engine.inspect(m,s,t.k).ok);
    engine.editPlan(m,s);
    return run('standalone',reliefProgress(engine).encode(s,{},false,m.sector));
  };
  const wire=mountPlan(0);
  wire.click('cord',0);wire.click('socket','01');
  insist(wire.show('Two cords share a socket')&&wire.snapshot()[2].live[0]==='02','Patch collision missing');
  wire.click('cord',1);wire.click('socket','02');
  insist(!wire.show('Two cords share a socket')&&wire.snapshot()[2].draft[1]==='02','Patch collision stayed');
  const split=mountPlan(5);
  split.click('adjust','1|27');
  insist(split.show('255.255.255.224')&&split.snapshot()[2].draft[1]===27&&split.snapshot()[2].live[1]===28,'Prefix canvas');
  const dish=mountPlan(61);
  dish.click('dial','2|0');
  insist(dish.snapshot()[2].draft[2]==='Panel'&&dish.snapshot()[2].live[2]==='Dish','Antenna selector');
  dish.click('adjust','3|80');
  insist(dish.show('Bearing 80°')&&dish.snapshot()[2].draft[3]===80,'Antenna turn');
  const dst=run('joined',null,false,'R25-solo');
  insist(dst.snapshot()[2].i===24&&!dst.snapshot()[2].coach&&!dst.snapshot()[4],'Direct case did not open solo');
  dst.click('measure',0);
  const back=run('joined',dst.snapshot(),false,'R25-solo');
  insist(back.snapshot()[2].seen[0]===0&&!back.snapshot()[4],'Direct case lost a live reading');
  const swap=run('joined',back.snapshot(),false,'R03-guide');
  insist(swap.show('Replace order')&&swap.snapshot()[2].i===24,'A direct case silently discarded open work');
  swap.click('replace');
  insist(swap.snapshot()[2].i===2&&swap.snapshot()[2].coach,'Confirmed order not opened guided');
  const p=run();
  insist(p.show('Two green lights')&&!p.disk.edits,'Initial load saved or missing');
  const {click,field,show,el,snapshot,action}=p;
  const take=(k,pass=false)=>{click('measure',k);click(pass?'control':'problem',k);};
  take(0);take(1);take(2,true);click('prepare');
  insist(show('Plan the repair'),'Plan missing');
  click('trace');click('demonstrate',0);
  insist(show('One experiment')&&snapshot()[2].applied===0,'Bench applied itself');
  field(0,'04');
  click('trace');
  insist(show('A change in your draft would break it'),'Missed printer displacement');
  click('deploy');click('measure',2);click('rethink');
  insist(show('Trace one reading')&&snapshot()[2].phase==='change','No guided return from a failed test');
  click('back');click('revert');click('prepare');
  field(0,'01');field(1,'02');
  click('trace');
  insist(show('The copy passes')&&snapshot()[2].post.length===0,'Draft proof leaked');
  click('untrace');
  insist(!el.querySelector('[data-do="deploy"]').disabled,'Good patch blocked');
  action('[data-notes]','input','Learn <tag> & "measure" before </textarea>');
  click('try',0);
  insist(show('Learn &lt;tag&gt;')&&!show('</textarea></textarea>'),'Unescaped notes');
  click('deploy');click('measure',0);click('measure',1);click('measure',2);click('sign');
  const cut=snapshot();
  const q=reliefProgress(reliefEngine()).decode(cut).s.question;
  click('judge',Number(q.answers[0]));
  const half=snapshot();
  const restore=run('standalone',half);
  insist(restore.show('aria-pressed="true"')&&!restore.disk.edits,'Interrupted prediction');
  restore.click('judge',2+Number(q.answers[1]));restore.click('submit');
  insist(restore.show('Both predictions held'),'Receipt not restored');
  const finish=restore.snapshot();
  insist(finish[2].phase==='report','Did not persist after reloading a prediction');
  const previous=p.disk.edits;
  p.disk.saved=JSON.stringify(finish);click('judge',3);
  insist(p.disk.edits===previous&&p.root.querySelector('[data-save]').textContent.includes('another window'),'Stale tab overwrote the current record');
  const off=run('standalone',finish);
  insist(off.show('Site restored')&&!off.disk.edits,'Bad standalone initialization');
  off.click('board');off.action('[data-area]','change',1);off.click('guide',5);
  const e=reliefEngine(),m=e.prepare(5,0),s=e.start(m);
  while(!e.enough(m,s)){
    const k=e.suggested(m,s),yes=e.inspect(m,s,k).ok;
    e.pin(m,s,k,yes);off.click('measure',k);off.click(yes?'control':'problem',k);
  }
  off.click('prepare');
  off.field(0,'','input');
  insist(off.el.querySelector('[data-do="deploy"]').disabled&&off.el.querySelector('[data-warning]').textContent,'Empty input accepted');
  off.field(0,'0','input');off.field(1,'27','input');off.click('deploy');
  const z=run('joined',JSON.parse(off.disk.saved));
  insist(z.show('Prove the repair')&&z.show('Revision')===false&&z.show('revision 1'),'Local save recovery');
  const book={temporary:true,data:null,read(){return this.data;},write(text){this.data=text;}};
  const closed=run('joined',null,true,'R01-guide',book);
  closed.click('measure',0);
  insist(JSON.parse(book.data)[2].seen[0]===0&&!closed.disk.edits,'Field frame failed to use the tab record');
  const reopened=run('joined',null,true,'R01-guide',book);
  insist(reopened.show('Mark a fault')&&reopened.root.querySelector('[data-save]').textContent.includes('Save progress'),'Readings or warning lost when reopening');
  reopened.click('problem',0);
  closed.click('problem',0);
  insist(closed.root.querySelector('[data-save]').textContent.includes('another window'),'Late frame overwrote new progress');
  const fail=run('standalone',null,true);
  fail.click('measure',0);
  insist(fail.root.querySelector('[data-save]').textContent.includes('this window'),'Missing storage warning');
  return {interactions:p.calls.length+restore.calls.length+off.calls.length,localWrites:p.disk.edits+off.disk.edits+restore.disk.edits,conflictHandled:true,rehearsalRestore:true,noteEscaping:true};
}

export function reliefInstallAudit(base='<!doctype html><html><head><title>SIGNAL//ZERO: Night Shift</title></head><body><div id="ui"></div><div id="loading"></div><script>const test="İ";<'+'/script></body></html>'){
  const must=(v,m)=>{if(!v)throw Error(m);};
  const frame=reliefDocument(true),build=reliefInstall(base,frame);
  const start='<script data-sz-relief="1">',end='<'+'/script>\n';
  const a=build.lastIndexOf(start),b=build.indexOf(end,a);
  must(a>0&&b>a&&build.slice(0,a)+build.slice(b+end.length)===base,'Changed original game bytes');
  const host=build.slice(a+start.length,b);
  must(!host.toLowerCase().includes('</script>'),'Inlined tag ended its parent script');
  class Sim {
    constructor(name){this.tagName=name;this.style={};this.attrs={};this.handlers={};this.children=[];this.isConnected=true;}
    setAttribute(name,v){this.attrs[name]=v;}
    hasAttribute(name){return Object.hasOwn(this.attrs,name);}
    addEventListener(name,fn){this.handlers[name]=fn;}
    appendChild(child){this.children.push(child);}
    append(...list){this.children.push(...list);}
    querySelector(){return this.children.find(x=>x?.attrs&&'data-relief-launch' in x.attrs);}
    focus(){this.focused=true;}
    showModal(){this.open=true;}
    close(){this.open=false;}
    remove(){this.isConnected=false;}
  }
  function check(path,menu,native=false){
    let observer;
    const hooks={};
    const ui=new Sim('ui');
    if(native)ui.setAttribute('data-practice-sets','');
    const doc={addEventListener:(k,fn)=>{hooks[k]=fn;},body:new Sim('body'),getElementById:id=>id==='ui'?ui:new Sim(id),createElement:n=>new Sim(n),querySelector:n=>n===menu?q:null};
    const disk={value:'old',full:false};
    doc.defaultView={localStorage:{
      getItem:key=>{must(key==='signalzero.relief.v1','Unexpected read');return disk.value;},
      setItem:(key,value)=>{if(disk.full)throw Error('Full');must(key==='signalzero.relief.v1','Unexpected write');disk.value=value;},
    }};
    let q=new Sim('nav');
    class Watch {constructor(update){observer=update;}observe(){}}
    class Query {constructor(s){this.query=s;}has(word){return this.query.split('&').includes(word);}}
    new Function('document','location','MutationObserver','URLSearchParams',host)(doc,{search:path},Watch,Query);
    if(path==='lesson'||path==='playtest'){must(!observer&&!q.children.length&&!doc.szReliefBook,'Attached during '+path);return;}
    if(native){
      must(!observer&&!q.children.length,'Duplicate menu on native game');
      let accepted=false;
      hooks['sz-relief-order']({detail:{board:true},preventDefault:()=>{accepted=true;}});
      const chosen=doc.body.children.at(-1);
      must(accepted&&chosen.children[1].srcdoc.includes('data-relief-open="board"'),'Missing work board');
      return;
    }
    observer([{addedNodes:[{}]}]);
    if(menu){
      must(q.children.length===1,'Launcher count');
      q.children[0].handlers.click();
    }
    const d=doc.body.children[0];
    must(d?.open&&d.children[1]?.srcdoc===frame,'Wrong game copy');
    const book=doc.szReliefBook;
    must(book===d.children[1].szReliefBook&&book.read()==='old','Progress at title differs from frame');
    book.write('first');
    must(!book.temporary&&disk.value==='first','Persistent storage unavailable');
    disk.full=true;
    book.write('second');
    must(book.temporary&&book.read()==='second'&&disk.value==='first','Full disk did not retain tab progress');
    disk.full=false;
    disk.value='another tab';
    book.write('third');
    must(book.read()==='third'&&disk.value==='another tab','Temporary field record overwrote a newer save');
    d.children[0].children[0].handlers.click();
    must(!d.isConnected&&!d.open,'Menu did not return');
    if(menu){
      must(q.children[0].focused,'Keyboard focus lost at title');
      let returned=false,accepted=false;
      const order=hooks['sz-relief-order'];
      const send=value=>order({detail:{order:value,mode:'solo',after:()=>{returned=true;}},preventDefault:()=>{accepted=true;}});
      send('R01\" onload=\"oops');must(!accepted,'Unexpected order crossed the frame');
      send('R25');const chosen=doc.body.children.at(-1);
      must(accepted&&chosen.children[1].srcdoc.includes('data-relief-open="R25-solo"'),'Missed direct order');
      must(chosen.children[1].szReliefBook.read()==='third','Temporary record lost on return');
      chosen.children[0].children[0].handlers.click();must(returned,'Did not return to the route');
      q=new Sim('nav');
      observer([{addedNodes:[{}]}]);must(q.children.length===1,'Lost launcher after title redraw');
    }
  }
  check('','#title .tt-menu',true);check('','#title .tt-menu');check('','#loading .instead');check('relief',null);check('playtest','#title .tt-menu');check('lesson','#title .tt-menu');
  let rejected=0;
  for(const value of [build,'<html>','',base.slice(0,base.lastIndexOf('</body>')),base.replace(/<title>/i,'<title>Other ')]) {
    try{reliefInstall(value,frame);}catch{rejected++;}
  }
  must(rejected===5,'Accepted unrelated, incomplete or repeated install');
  return {templateLength:base.length,originalPreserved:true,launcherCases:6,invalidRejected:rejected,documentLength:frame.length};
}

export function reliefMeterAudit(e=reliefEngine()){
  let configurations=0,captures=0;
  for(let i=0;i<e.count;i++)for(let n=0;n<e.variants;n++){
    const m=e.prepare(i,n);
    const store=m.tests.map(()=>new Map());
    function test(a) {
      configurations++;
      for(const t of m.tests){
        const r=m.read(a,t.k),last=store[t.k].get(r.value);
        captures++;
        if(last!==undefined&&last!==r.ok)throw Error(e.code(i)+' '+(n+1)+' identical reading graded differently '+t.title);
        if(/\b(?:NaN|undefined|Infinity)\b|\[object Object\]/.test(r.value+r.note))throw Error('Missing instrument data '+t.title);
        store[t.k].set(r.value,r.ok);
      }
    }
    for(const base of [m.start,m.ref]){
      test(base);
      for(const f of m.edit){
        const j=m.all.indexOf(f);
        const options=f.choices||[f.lo,f.hi,f.normal-1,f.normal+1,f.normal+3,f.normal-3,f.broken,f.normal,0,1,2,-1,12,255,127,32];
        for(const v of new Set(options)){
          if(!e.option(f,v)||base[j]===v)continue;
          const a=base.slice();a[j]=v;test(a);
        }
      }
    }
  }
  return {configurations,captures};
}

export function reliefTransferAudit(e=reliefEngine()){
  let extra=0,blind=0,old=0,observed=0,unrelated=0,short=0,controls=0;
  const must=(v,msg)=>{if(!v)throw Error(msg);};
  for(let i=0;i<e.count;i++)for(let n=0;n<e.variants;n++){
    const m=e.prepare(i,n),id=e.code(i)+' / '+n;
    function repair(plan,trace=()=>true){
      const s=e.start(m,false,100);
      for(const t of m.tests)if(trace(t)){
        const r=e.inspect(m,s,t.k);
        e.pin(m,s,t.k,r.ok);
      }
      if(!e.editPlan(m,s))return;
      s.draft=plan.slice();
      must(e.deploy(m,s),id+' deployment failed');
      for(const k of e.need(m,s))e.inspect(m,s,k);
      if(!e.ready(m,s))return;
      must(e.challenge(m,s)&&e.submit(m,s,s.question.answers),id+' confirmation');
      return s;
    }
    const clean=repair(m.ref);
    must(clean&&e.independent(clean),id+' sample edits a working control');
    const log={};e.record(m,clean,log,200);
    const next=e.prepare(i,e.chooseSite(i,log,300));
    must(!e.wouldWork(next,m.dial(m.ref)),id+' copied settings');old++;
    if(m.faults.length===3){
      const skipped=m.faults[2],attempt=repair(m.ref,t=>t.g!==skipped);
      if(attempt){
        must(!e.independent(attempt)&&attempt.question.review.blind.includes(skipped),id+' blind edit earned credit');blind++;
      }
    }
    let seenExtra=false;
    for(const f of m.edit){
      const j=m.all.indexOf(f);
      if(seenExtra||m.ref[j]!==m.start[j])continue;
      const opts=f.choices||[f.lo,f.hi,f.normal-1,f.normal+1];
      for(const x of opts){
        const plan=m.ref.slice();
        if(!e.option(f,x)||plan[j]===x)continue;
        plan[j]=x;
        if(!m.check(plan))continue;
        const unneeded=repair(plan);
        must(unneeded&&!e.independent(unneeded)&&unneeded.question.review.extra.includes(j),id+' excess change credited');
        seenExtra=true;extra++;break;
      }
    }
    const q=clean.question;
    const compare=new Set(q.keys);
    must(compare.size===2&&!m.check(q.clone)&&!m.read(q.clone,q.anchor).ok,id+' rehearsal too easy');
    if(q.answers[0]===q.answers[1])short++;
    if(!compare.has(q.anchor))unrelated++;
    if(!m.mixed&&m.group===0&&m.sector===0){
      const delta=m.ref.slice();delta[0]=['01','02','03','04'][(n+3)%4];
      const label=m.tests.find(t=>t.title==='Print a label');
      must(!m.read(delta,label.k).ok&&m.read(m.start,label.k).ok&&!m.check(delta),'Displaced printer still passing');
      controls++;
    }
    observed++;
  }
  return {observed,old,blind,extra,matchingOutcomes:short,extraRehearsalEvidence:unrelated,printer:controls};
}

export function reliefDiversityAudit(e=reliefEngine()){
  const signature=[],log={},drops={};
  let varied=0,mixed=0,inspections=0,replays=0;
  for(let i=0;i<e.count;i++){
    const patterns=new Set(),set=new Set();
    for(let n=0;n<e.variants;n++){
      const m=e.prepare(i,n),keys=m.broken.filter(t=>m.mixed||t.g===m.group).map(t=>t.title);
      patterns.add(keys.join('|'));set.add(JSON.stringify(m.dial(m.ref)));
      if(m.tests.length!==e.lastTest(i)+1)throw Error('Inconsistent data '+e.code(i));
      const s=e.start(m,false,1798401000000+e.interval*n*2);
      const need=new Set();
      while(e.suggested(m,s)!=null){
        const k=e.suggested(m,s);
        if(need.has(k)||!e.pin(m,s,k,e.inspect(m,s,k).ok))throw Error('Suggestion failed');
        need.add(k);inspections++;
      }
      if(!e.editPlan(m,s))throw Error('No repair after suggestion');
      s.draft=m.ref.slice();e.deploy(m,s);
      for(const k of e.need(m,s))e.inspect(m,s,k);
      if(!e.challenge(m,s)||!e.submit(m,s,s.question.answers)||!e.independent(s))throw Error('Missed handover');
      if(!e.record(m,s,log,s.begin+300000))throw Error('Receipt failed');
      drops[i]=[2,n,s.begin,0,s.firstRead,2,2,1];
      replays++;
    }
    if(patterns.size<(i%5===4?8:2)||set.size<3)throw Error('Insufficient variety '+e.code(i));
    if(i%5===4)mixed++;else varied++;
    signature.push({order:e.code(i),distinctReadings:patterns.size,distinctPlans:set.size});
  }
  const p=reliefProgress(e),s=e.start(e.prepare(49,11),false);
  const enc=x=>encodeURIComponent(x).replace(/%[0-9A-F]{2}/g,'x').length;
  s.notes='現'.repeat(450);
  const pack=p.encode(s,log,true,9,drops);
  const bytes=data=>enc(JSON.stringify({modelContent:{order:e.code(s.i),phase:s.phase},privateContent:data}));
  // The original 50 orders also run inside the small private-content host. The expanded
  // browser game uses local storage and rejects backup files larger than 200,000 bytes.
  const original=map=>Object.fromEntries(Object.entries(map).filter(([k])=>Number(k)<50));
  const old=p.encode(s,original(log),true,9,original(drops));
  const legacySize=bytes(old),size=bytes(pack);
  const loaded=p.decode(JSON.parse(JSON.stringify(old)));
  if(legacySize>=16384||!loaded||loaded.invalid||Object.keys(loaded.log).length!==50||
     Object.keys(loaded.open).length!==50||loaded.m.i!==49)throw Error('Original receipt restoration '+legacySize);
  const after=p.decode(JSON.parse(JSON.stringify(pack)));
  if(size>=100000||!after||after.invalid||Object.keys(after.log).length!==e.count||Object.keys(after.open).length!==e.count)throw Error('State size or restoration '+size);
  return {varied,mixed,inspections,replays,size,legacySize,signature};
}

export function reliefTeachingAudit(e=reliefEngine()) {
  let solved=0, experiments=0, observations=0, paired=0, partial=0, protectedChecks=0;
  const p=reliefProgress(e);
  for(let i=0;i<e.count;i++)for(let n=0;n<e.variants;n++){
    const site=e.prepare(i,n);
    const ctl=reliefController(e,p.encode(e.start(site,true,500),{},false,site.sector),()=>1000);
    const {m,s,v}=ctl.state();
    const require=(ok,msg)=>{if(!ok)throw Error(e.code(i)+' layout '+(n+1)+' · '+msg);};
    function classify(k) {
      ctl.act('measure',k);
      ctl.act(m.read(s.live,k).ok?'control':'problem',k);
    }
    for(const t of m.tests){
      if(e.enough(m,s))break;
      classify(t.k);
    }
    ctl.act('prepare');
    require(s.phase==='change','missing change panel');
    if(n===0)require(reliefView(ctl.state()).includes('data-do="trace"'),'no guided tool');
    const live=s.live.slice();
    // Stop gathering as soon as the change panel opens. The tutor must send us
    // back to the actual instrument when another system has no recorded evidence.
    for(let round=0;round<=2*m.tests.length+1;round++){
      const draft=s.draft.slice(),bad=m.tests.filter(t=>!m.read(draft,t.k).ok);
      const evidence=()=>JSON.stringify([s.post,s.seen,s.safe,s.flags,s.applied,s.draft,s.live]);
      const before=evidence();
      ctl.act('trace');
      const q=v.trace;
      require(q&&before===evidence(),'trace wrote into the site, draft or evidence');
      if(!bad.length){
        require(q.kind==='clear'&&m.check(s.draft)&&e.same(live,s.live),'bad success claim');
        require(!e.challenge(m,s)&&!s.recorded&&!s.applied&&!s.post.length,'proof from a copy');
        solved++;break;
      }
      require(q.kind!=='clear'&&bad.some(t=>t.k===q.k),'tip unrelated to a failure');
      if(q.kind==='observe'){
        require(!q.sample&&!q.edits,'revealed an unobserved fix');
        ctl.act('observe',q.k);
        require(s.phase==='survey'&&s.seen.includes(q.k)&&s.selected===q.k,'wrong instrument');
        ctl.act('problem',q.k);ctl.act('prepare');
        require(s.phase==='change'&&e.same(s.draft,draft),'lost draft while investigating');
        observations++;continue;
      }
      require(q.edits.length&&m.valid(q.sample)&&m.read(q.sample,q.k).ok,'example does not work');
      if(q.edits.length>1)paired++;
      if(q.remaining)partial++;
      const good=m.tests.filter(t=>m.read(draft,t.k).ok);
      for(const t of good){require(m.read(q.sample,t.k).ok,'example broke a healthy system');protectedChecks++;}
      const preserves=a=>bad.every(t=>m.read(a,t.k).ok||(!m.read(s.live,t.k).ok&&!s.safe.includes(t.k)&&
        (t.aggregate||m.read(a,t.k).value===m.read(draft,t.k).value)));
      require(preserves(q.sample),'made an unrelated failure look different');
      for(const j of q.edits){
        const without=q.sample.slice();without[j]=draft[j];
        require(!m.read(without,q.k).ok||!preserves(without)||good.some(t=>!m.read(without,t.k).ok),'example included a removable edit');
      }
      require(q.remaining===m.tests.filter(t=>!m.read(q.sample,t.k).ok).length&&q.remaining<bad.length,'no progress on example');
      ctl.act('demonstrate',q.k);
      require(v.experiment&&before===evidence(),'example counted as player work');
      if(n===0)require(reliefView(ctl.state()).includes('One experiment'),'invisible example');
      for(const j of q.edits)require(ctl.entry(j,String(q.sample[j])),'manual example input rejected');
      require(!v.trace&&e.same(s.draft,q.sample)&&e.same(s.live,live),'stale example or unintended edit');
      experiments++;
    }
    require(m.check(s.draft)&&!s.recorded,'guided example loop');
    ctl.act('deploy');
    require(!e.ready(m,s)&&!s.post.length,'copy closed an order');
    for(const k of e.need(m,s))ctl.act('measure',k);
    require(e.ready(m,s),'real proof failed');
    const solo=e.start(m,false,500);
    for(const t of m.tests)e.pin(m,solo,t.k,e.inspect(m,solo,t.k).ok);
    require(e.editPlan(m,solo)&&!e.trace(m,solo),'assistance leaked to solo');
    const bare=reliefController(e,p.encode(solo,{},false,m.sector));
    bare.act('trace');
    require(!bare.state().v.trace&&!bare.state().s.clues,'hidden action exposed answer');
    if(n===0)require(!reliefView(bare.state()).includes('data-do="trace"'),'solo can see example');
  }
  return {solved,experiments,observations,paired,partial,protectedChecks};
}

export function reliefHandsAudit(e=reliefEngine()) {
  let placements=0,buttons=0,layoutChecks=0,blocks=0,restored=0,siteStarts=0;
  const p=reliefProgress(e);
  const expect=(ok,msg)=>{if(!ok)throw Error(msg);};
  for(const i of [0,4,5,9,20,24,30,34,61,64,73,74,85,89,115,119]){
    for(let n=0;n<e.variants;n++)for(const guided of [true,false]){
      const base=e.prepare(i,n);
      const s=e.start(base,guided,300);
      const c=reliefController(e,p.encode(s,{},false,base.sector),()=>1000);
      const d=c.state(),m=d.m,tag=e.code(i)+' site '+(n+1);
      const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
      const html=()=>reliefView(d);
      const call=(op,k)=>c.act(op,String(k));
      const original=d.s.live.slice();
      call('adjust','0|10');call('dial','0|1');call('cord',0);call('socket','04');
      expect(same(d.s.draft,original)&&!html().includes('data-do="cord"'),tag+' editable outside draft');
      for(const t of m.tests){
        call('measure',t.k);
        call(m.read(original,t.k).ok?'control':'problem',t.k);
      }
      c.act('prepare');
      const screen=html();
      const enabled=Array.from(screen.matchAll(/<button [^>]*data-do="(adjust|dial)" data-v="([^"]+)"([^>]*)>/g))
        .filter(x=>!x[3].includes('disabled'));
      expect(!/NaN|undefined|\[object Object\]|Infinity/.test(screen),tag+' missing figure');
      if(m.sector===0){
        expect(screen.includes('data-section="leads"')&&screen.includes('data-section="sockets"'),tag+' missing jack');
        for(let j=0;j<2;j++)for(const dest of m.all[j].choices){
          call('cord',j);
          expect(d.v.cord===j,tag+' wrong cord');
          call('socket',dest);
          expect(d.s.draft[j]===dest&&d.v.cord===null&&html().includes('Printer fixed on'),tag+' cord lost');
          placements++;
        }
        for(let j=0;j<2;j++){call('cord',j);call('socket',m.ref[j]);}
        expect(m.read(d.s.draft,0).ok&&m.read(d.s.draft,1).ok&&m.read(d.s.draft,2).ok,tag+' cable controls cannot repair');
      }else{
        expect(enabled.length,tag+' no usable instruments');
        for(const [,op,k] of enabled){
          const [j,v]=k.split('|').map(Number);
          const f=m.all[j];
          expect(m.edit.includes(f),tag+' bad control');
          const val=f.choices?f.choices[v]:v,copy=d.s.draft.slice();
          copy[j]=val;
          call(op,k);
          expect(same(d.s.draft,copy)&&m.valid(copy),tag+' control '+k+' touched the wrong setting');
          expect(!/NaN|undefined|\[object Object\]|Infinity/.test(html()),tag+' invalid display');
          buttons++;
        }
      }
      const old=d.s.draft.slice();
      for(const k of ['999|1','0|-9999','0|5555555','0|1.2','0|NaN','-1|1','x','']){
        call('adjust',k);call('dial',k);
        expect(same(old,d.s.draft),tag+' accepted invalid control '+k);
      }
      if(m.site.block){
        const spec=m.site.block,j=m.all.findIndex(f=>f.id===spec.id),f=m.all[j];
        for(let len=f.lo;len<=f.hi;len++){
          call('adjust',j+'|'+len);
          const x=html(),size=2**(32-len);
          expect(x.includes('255.255.255.'+(256-size))&&x.includes((32-len)+' host bits'),tag+' mask display');
          expect(x.includes(' = '+(size-spec.held)+' usable')===guided,tag+' guided calculation scope');
          blocks++;
        }
      }
      if(m.site.capture){
        const source=m.all.findIndex(f=>f.id==='source'),direction=m.all.findIndex(f=>f.id==='dir');
        call('dial',source+'|'+m.all[source].choices.indexOf(m.ref[source]));
        call('dial',direction+'|'+m.all[direction].choices.indexOf('Both'));
        const capture=html();
        expect(capture.includes('ms · service →')&&capture.includes('→ service · request'),tag+' missing reply');
      }
      if(m.site.radioPlot){
        const j=m.all.findIndex(f=>f.id==='setting'),f=m.all[j];
        for(const x of [f.lo,f.hi,f.normal]){
          call('adjust',j+'|'+x);
          expect(html().includes('class="rz-polar"')&&!html().includes('NaN'),tag+' antenna projection');
        }
      }
      const valid=p.decode(JSON.parse(JSON.stringify(c.snapshot())));
      expect(valid&&!valid.invalid&&same(valid.s.draft,d.s.draft)&&same(valid.s.live,original),tag+' failed to restore');
      restored++;
      expect(!d.s.applied&&!d.s.post.length&&!d.s.recorded&&same(d.s.live,original),tag+' instrument edited live data');
      c.act('discard');
      expect(same(d.s.draft,d.s.live),tag+' clear failed');
      if(!m.mixed)siteStarts++;
      layoutChecks++;
    }
  }
  return {placements,buttons,layoutChecks,blocks,restored,siteStarts};
}
