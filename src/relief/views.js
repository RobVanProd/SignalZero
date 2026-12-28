// Render the current stage. Measurement, editing and acceptance each have their own controls.
import { reliefMarkup, reliefFormat, reliefSketch, reliefTools, reliefSkyline } from './drawings.js';
import { reliefExamples } from './pocket.js';
import { PLACE } from '../brand/halden.js';

export function reliefTicket({e,m,s,v,log}){
  const {esc,button,tag,para,lead,row,detail,pad,badge,names,phase,head,region,strip,sub,ids}=reliefFormat();
  const step=phase(s);
  const primary=m.mixed?[0,1,2,3]:ids([m.group,...({5:[1],6:[0],15:[1],16:[2],17:[0],46:[0]}[m.i]||[])]);
  const full=[0,1,2,3].filter(g=>!primary.includes(g));
  const facts=g=>`<div>${strip(m,g)}</div>`;
  const path=m.site.route.map((x,j)=>`<span>${esc((j?'→ ':'')+x)}</span>`).join(' ');
  const order=primary.map(facts).join('')+(full.length?detail('Other services at this site',full.map(facts).join(''),false,'services'):'');
  const slips=`<div class="rz-stages" aria-label="Repair sequence">${names.map((x,i)=>`<div class="${i<step?'rz-past':''}"${i===step?' aria-current="step"':''}>${esc(i<step?'✓ ':i+1+' ')}${esc(x)}</div>`).join('')}</div>`;
  const ticket=`<div class="rz-ticket rz-stack">${tag(m.site.place+'   /   '+m.site.site)}
    ${head(m.title,1)}${para(m.face)}<div class="rz-route">${path}</div></div>`;
  const banner=row(badge(e.code(m.i)+' / '+pad(m.n+1)),badge(m.mixed?'Mixed call':'Focused repair'),badge(s.coach?'Guided':'Solo'));
  const info=step===0||step===1;
  const record=log?.[m.i];
  const repeat=info&&!s.coach&&record?.first&&!record.later&&s.begin-record.first.at>=e.interval&&!e.fresh(m,record.first);
  return region('ticket',banner+(info?ticket:head(m.title,1))+slips+
    (repeat?para('This practice round can count as an independent repair. Finish it and take a new solo site for the delayed check.'):'')+
    (info&&!m.mixed?order:detail('Signed work order',(!info?para(m.face):'')+order,info&&m.mixed&&step===0&&!s.seen.length,'order'))+
    (s.coach&&step<3?reliefPocket(m):'')+
    (!s.coach&&step<3?row(button('Ask for a walkthrough','aid','','ghost'),sub('Switches this attempt to guided.')):''));
}

export function reliefEvidenced({m,s},showAll=false){
  const {row,lead,pre,para,chip,detail,tag,comparison,sub,ids}=reliefFormat();
  const ix=ids([...s.seen,...s.post]);
  if(!ix.length)return '';
  const tape=ix.map(k=>{
    const t=m.tests[k],known=s.seen.includes(k),post=s.post.includes(k);
    const current=post&&m.read(s.live,k);
    return `<div class="rz-evidence">${row(lead(t.title),
      s.flags.includes(k)?chip('Fault',false):s.safe.includes(k)?chip('Control',true):known?sub('Unclassified'):'',
      post?chip(current.ok?'Now meets target':'Now outside target',current.ok):'')}${sub(t.target)}`+
      (post&&known?comparison(m,t,m.start,s.live):tag(post?'Revision '+s.applied:'Intake')+pre(m.read(post?s.live:m.start,k).value))+
      (post&&showAll?para(current.note):'')+'</div>';
  }).join('');
  return detail((showAll?'Handover readings':'Field notebook')+' · '+ix.length,tape,false,'notebook');
}

export function reliefRead(state){
  const {m,s,v,e}=state;
  const {button,tag,lead,row,para,detail,pre,chip,head,region,picked,result,sub}=reliefFormat();
  const survey=s.phase==='survey',done=survey?e.enough(m,s):e.ready(m,s);
  const k=s.selected,t=m.tests[k];
  const measured=t&&(survey?s.seen:s.post).includes(k);
  const waiting=survey&&measured&&!picked(s,k);
  const next=s.coach&&!waiting?e.suggested(m,s):null;
  const proof=e.need(m,s),left=e.untested(m,s),bad=e.bad(m,s);
  const byGroup=g=>m.work[g];
  const action=(idx,type='',suffix='')=>{
    const tt=m.tests[idx];
    const flag=survey?(s.flags.includes(idx)?'× ':s.safe.includes(idx)?'✓ ':s.seen.includes(idx)?'· ':''):
      s.post.includes(idx)?(m.read(s.live,idx).ok?'✓ ':'× '):'';
    return button(flag+tt.title+suffix,'measure',idx,type,false,'aria-label="'+reliefMarkup().esc('Measure '+tt.title)+'"');
  };
  const total=m.work[m.group]?.checks.length;
  const need=survey?(m.mixed?
    `Systems with faults · ${e.flagged(m,s)} (minimum ${m.site.commission?4:2}) · ${s.safe.length?'control recorded':'find one working control'}`:
    `${total-e.related(m,s).length} of ${total} readings classified · ${s.safe.length?'control recorded':'find one working control'}`):
    `${proof.length-left.length} of ${proof.length} retested · ${bad.length} outside target`;
  const objective=survey?m.mixed?
    m.site.commission?'Mark one fault directly on each of the four systems. The combined platform test is a final check. Keep a working reading as a control.':'Find faults on at least two different systems. Tag one healthy reading as a control. Check for additional faults before you make a change.':
    'Classify the readings under “'+m.labels[m.group]+'”. Mark one working measurement as a control so you can prove it still works.':
    'Measure again on revision '+s.applied+'. A working service you protected must still pass.';
  const g=(waiting?t:m.tests[next])?.g??(m.mixed?0:m.group);
  const help=s.coach&&survey&&(!done||next!=null)?`<div class="rz-coach rz-stack">${tag('On the line  /  '+m.labels[g])}
    ${para(byGroup(g).idea)}
    ${detail('Walk me through it',para(byGroup(g).walk),false,'walk'+g)}</div>`:'';
  let reading='';
  if(measured){
    const r=m.read(s.live,k);
    const why=survey?(picked(s,k)?row(chip(r.ok?'Control saved':'Fault marked',r.ok))+(s.coach?para(r.note):''):
      row(button('Mark a fault','problem',k),button('Keep as control','control',k))+
      (s.coach?detail('How to compare',para('Read the target alongside the instrument. If this reading meets it, keep it as a control. A failed requirement is a fault.')+para(r.note),false,'compare'+k):'')):
      row(chip(r.ok?'✓ Meets target':'× Outside target',r.ok))+(s.coach||!r.ok?para(r.note):'');
    reading=region('reading',tag(t.method)+head(t.title,3)+lead('Target · '+t.target)+pre(r.value)+why+
      detail('See this connection',reliefSketch(m,t.g,s.live)+para(m.site.contract[t.g]),false,'connection'+t.g)+
      (!survey&&s.seen.includes(k)?detail('Before the repair',pre(m.read(m.start,k).value)):''),
      'rz-reading');
  }
  let shortcut='';
  if(next!=null){
    const n=m.tests[next];
    shortcut=region('suggestion',tag(survey?'Next measurement':'Retest  /  '+m.labels[n.g])+sub(n.method)+row(action(next,'primary',survey?'  →':'  ↻')));
  }
  const sections=m.work.map((w,g)=>{
    const set=m.tests.filter(t=>t.g===g&&(survey||proof.includes(t.k)));
    if(!set.length)return '';
    return `<div class="rz-stack">${tag(m.labels[g])}${row(...set.map(t=>action(t.k)))}</div>`;
  }).join('');
  const tools=s.coach?detail(survey?'All instruments':'Required checks',sections,false,'instruments'):sections;
  const issues=bad.length?sub('Revisit '+bad.map(k=>m.tests[k].title).join(' · ')):'';
  const revision=!survey?row(
    s.coach&&bad.length?button('Trace a failed check','rethink'):'',
    button(e.dirty(s)?'Return to draft':'Revise settings','prepare','',bad.length||e.dirty(s)?'primary':''),
    s.undo?button('Roll back','revert','','ghost',e.dirty(s)):''):'';
  const path=done?row(survey?button(e.dirty(s)?'Return to draft':'Plan the repair','prepare','','primary'):button('Rehearse a change','sign','','primary')):'';
  const nextTask=survey?'Record evidence':'Prove the repair';
  return region('survey',head(nextTask)+sub(need)+(!done&&!measured?para(objective):'')+help+reading+shortcut+path+issues+revision+tools+
    (measured&&!done?sub(objective):'')+reliefEvidenced(state));
}

export function reliefBench({m,s,v,e}){
  if(!s.coach||s.phase!=='change')return '';
  const {button,tag,lead,para,row,head,region,sub,comparison,changeList,pre}=reliefFormat();
  const trace=v.trace;
  if(!trace)return '';
  const dismiss=button('Close tip','untrace','','ghost');
  if(trace.kind==='clear'){
    return region('trace',lead('The copy passes all '+trace.tested+' checks.')+
      para(e.dirty(s)?'Apply the draft when you are ready. Take fresh readings after deployment.':'The live settings already match the draft. Return to the meters to collect proof.')+
      row(dismiss,e.dirty(s)?'':button('Back to meters','back','','ghost')),'rz-reading');
  }
  const t=m.tests[trace.k],w=m.work[t.g];
  const intro=tag(m.labels[t.g]+'  /  '+t.method)+head(t.title,3)+lead('Target · '+t.target);
  if(trace.kind==='observe')return region('trace',intro+
    para('There is a separate symptom here. Read the live instrument before choosing a control. Your draft will stay on file.')+
    row(button('Measure '+t.title,'observe',t.k,'primary'),dismiss),'rz-reading');
  const {edits,sample,remaining}=trace;
  const which=edits.map(j=>m.all[j].name).join(' · ');
  const test=m.read(s.draft,t.k),trial=m.read(sample,t.k);
  const before=trace.kind==='regression'?para('This reading worked on the live site. A change in your draft would break it.')+
    comparison(m,t,s.live,s.draft,'Live','Draft'):tag('Your draft')+pre(test.value);
  const names=lead((edits.length===1?'Check this control':'Check these controls together')+' · '+which);
  const task=para(w.walk)+para('Predict which reading will change. Try an edit below or run the example on a separate copy.');
  const example=tag('One experiment · the draft stays as you left it')+
    changeList(m,s.draft,sample,edits)+comparison(m,t,s.draft,sample,'Your draft','Example')+
    para(trial.note)+sub(remaining?'Other readings still outside target on the example · '+remaining:'All targets hold in this example.')+
    para('Set the controls yourself. Test the draft again before you apply it.');
  return region('trace',intro+(v.experiment?names+example:before+para(test.note)+names+task)+
    row(v.experiment?'':button('Run the example','demonstrate',t.k),dismiss),'rz-reading');
}

export function reliefChange(state){
  const {e,m,s,v}=state;
  const {esc,button,tag,lead,row,para,pre,detail,head,region,sub,value,changeList,comparison,result}=reliefFormat();
  const groups=m.mixed?[0,1,2,3]:[m.group];
  const can=e.dirty(s),inactive=!can;
  function input(f){
    const j=m.all.indexOf(f);
    const attrs=`data-field="${j}" aria-describedby="rz-field-note-${j}"`;
    const options=(f.choices||[]).map(o=>`<option value="${esc(o)}" ${o===s.draft[j]?'selected':''}>${esc(o)}</option>`).join('');
    const range=f.choices?'':' · '+f.lo+' to '+f.hi+(f.unit?' '+f.unit:'');
    const field=f.choices?`<select class="form-select" ${attrs}>${options}</select>`:
      `<input class="form-control" type="number" min="${f.lo}" max="${f.hi}" step="1" ${f.lo>=0?'inputmode="numeric"':''} required value="${esc(s.draft[j])}" ${attrs}>`;
    return `<label class="form-label">${esc(f.name)}${field}<span id="rz-field-note-${j}" class="rz-sub">${esc('Live · '+value(f,s.live[j])+range)}</span></label>`;
  }
  const kit=groups.map(g=>{
    const w=m.work[g],captured=m.tests.filter(t=>t.g===g&&(s.seen.includes(t.k)||s.post.includes(t.k)));
    const tape=captured.map(t=>tag(t.title)+pre(m.read(s.post.includes(t.k)?s.live:m.start,t.k).value)).join('');
    const hint=s.coach?para(w.walk):'';
    const show=!m.mixed||s.flags.some(k=>m.tests[k].g===g)||s.post.some(k=>m.tests[k].g===g&&!m.read(s.live,k).ok)||m.all.some((f,j)=>f.g===g&&s.draft[j]!==s.live[j]);
    const body=(m.mixed?para(m.site.contract[g]):'')+hint+(tape?detail('Measured values',tape,!m.mixed&&!s.applied,'tape'+g):'')+
      `<div class="viz-controls">${m.edit.filter(f=>f.g===g).map(input).join('')}</div>`+
      `<div data-sketch="${g}">${reliefTools(m,g,s,v)}</div>`;
    return m.mixed?detail(m.labels[g],body,show,'kit'+g):body;
  }).join('');
  const preview=()=>{
    if(!s.coach)return '';
    const t=m.tests[v.copy];
    const trial=t?result(m.read(s.draft,t.k),t)+comparison(m,t,s.live,s.draft,'Live','Trial')+para(m.read(s.draft,t.k).note):'';
    const tests=m.tests.filter(t=>m.mixed||t.g===m.group||s.flags.includes(t.k)||s.safe.includes(t.k)||s.post.includes(t.k));
    return detail('Try the draft on a copy',para('Experiment here first. Only fresh live readings can close the call.')+
        row(...tests.map(t=>button(t.title,'try',t.k,'',inactive)))+`<div data-section="trial" aria-live="polite">${trial}</div>`,!!t,'test')+
      row(button(v.reveal?'Hide example':'Show one working plan','hint','','ghost'))+
      (v.reveal?region('example',tag('One possible repair')+para('Compare it to your draft. You still have to set the controls and measure the result.')+changeList(m,s.live,m.ref)):'');
  };
  return region('change',head('Plan the repair')+para('Edit the draft. The live readings stay put until you apply it.')+
    (s.coach?row(button('Trace one reading','trace','','ghost'),sub('Find what to check next on a copy.'))+`<div data-bench>${reliefBench(state)}</div>`:'')+
    kit+`<div data-warning role="alert"></div>`+
    `<div data-delta aria-live="polite">${reliefDelta(state)}</div>`+
    row(button('Apply to site','deploy','','primary',inactive),button('Clear draft','discard','','',inactive),button('Back to meters','back','','ghost'))+
    preview()+reliefEvidenced(state));
}

export function reliefDelta({e,m,s}){
  if(!e.dirty(s))return '';
  const {sub,changeList}=reliefFormat(),gap=e.evidence(m,s,s.draft).blind;
  const why=gap.length?sub('You have no fault reading for '+gap.map(g=>m.labels[g]).join(', ')+'. Go back to the meters to investigate, or continue for practice.'):'';
  return changeList(m,s.live,s.draft)+why;
}

export function reliefSign({m,s,v}){
  const {esc,button,tag,lead,row,para,detail,head,region,sub,pre,changeList}=reliefFormat();
  const q=s.question;
  const guesses=q.keys.map((k,j)=>{
    const t=m.tests[k];
    const option=(yes)=>{
      const p=2*j+Number(yes),chosen=v.pred[j]===yes;
      return button((chosen?'✓ ':'')+(yes?'Meets target':'Misses target'),'judge',p,'',false,`aria-pressed="${chosen}" data-choice="${p}"`);
    };
    return `<fieldset><legend>${esc(t.title)}</legend><div class="rz-stack">${para(t.target)}${sub(t.method)}${row(option(true),option(false))}
      ${detail('Verified reading',pre(m.read(s.live,k).value),false,'verified'+k)}</div></fieldset>`;
  }).join('');
  return region('forecast',head('What would break?')+para('The site is working. On a separate copy we’ll undo just the change below. Predict which readings would still meet their targets. They may agree or differ.')+
    tag('Verified → rehearsal')+changeList(m,s.live,q.clone,q.edits)+guesses+
    row(button('Run the rehearsal','submit','','primary',v.pred.some(x=>x===null)))+sub('The copy cannot affect the repaired site.'));
}

export function reliefReport(state){
  const {e,m,s,log,now}=state;
  const {button,tag,lead,row,para,detail,head,region,pre,sub,changeList,comparison,chip,ids,badge}=reliefFormat();
  const q=s.question,r=log[m.i],clean=e.independent(s),last=m.i===e.count-1;
  const keys=ids([...q.keys,q.anchor]);
  const checks=keys.map(k=>{
    const t=m.tests[k],j=q.keys.indexOf(k),answer=q.choice[j],test=m.read(q.clone,k),target=test.ok?'Meets target':'Misses target';
    const note=j<0?lead('The change affected this reading'):(answer===test.ok?chip('Correct prediction',true):chip('Prediction missed',false))+
      sub('You predicted '+(answer?'the target would hold.':'the target would fail.'));
    return `<div class="rz-evidence rz-stack">${head(t.title,3)}${note}${row(lead(target),sub(t.target))}`+
      comparison(m,t,s.live,q.clone,'Repaired site','Rehearsal copy')+para(test.note)+'</div>';
  }).join('');
  const {extra,blind}=q.review;
  const audit=(blind.length?para('No fault was recorded before changing '+blind.map(g=>m.labels[g]).join(', ')+'. Measure those systems before touching them next time.'):'')+
    (extra.length?para('The order would still pass with the previous value for each of these settings tested individually — '+extra.map(j=>m.all[j].name).join(', ')+'. Leave working settings alone when possible.'):'');
  const why=s.coach?'The walkthrough was on. Try a different site without the coach.':
    [s.misses?'Compare each reading with the target before tagging it.':'',s.applied!==1?'Aim to restore everything in one deployment.':'',!q.match?'Explain what each change would affect.':''].filter(Boolean).join(' ');
  const mark=clean?'Independent repair':s.coach?'Guided repair':'Practice repair';
  const after=r?.first?.at+e.interval;
  const follow=!r?.first?'':r.later?'You also solved this order independently at a different site at least a day later.':
      now>=after?'A delayed check is available. Take a new site solo.':'For a delayed check, take a different site solo after '+new Date(after).toLocaleString()+'.';
  const review=e.revisit(m,s);
  const practice=review?region('follow-up',tag('Practice one part  /  '+m.labels[review.g])+
    para(review.reason+' Work through the smaller problem, then return to '+e.code(m.i)+' on a new site.')+
    row(button(e.code(review.order)+' · '+m.work[review.g].title,'guide',review.order,'primary')),'rz-coach'):'';
  const mixed=m.sector*5+4;
  const returnToArea=!m.mixed?row(button('Try '+e.code(mixed)+' solo · '+m.site.order,'solo',mixed,'ghost')):'';
  const tasks=row(state.returnTo?button(state.returnTo,'return','','primary'):'',
    button('New site solo','solo',m.i,clean||state.returnTo?'':'primary'),
    state.returnTo?'':last?button('Mixed call','mystery','','primary'):button('Next · '+e.code(m.i+1),'guide',m.i+1,clean?'primary':''),
    button('Work board','board','','ghost'));
  const notes=s.notes.trim()?detail('Your notes',pre(s.notes),true,'memo'):'';
  const key=ids(s.flags.map(k=>m.tests[k].g)).map(g=>tag(m.labels[g])+para(m.work[g].idea)).join('');
  return region('receipt',row(chip('✓ Site restored',true),badge(mark))+head(q.match?'Both predictions held':'See what the rehearsal changed')+
    sub(`${s.applied} deployment${s.applied===1?'':'s'} · ${s.post.length} fresh checks · ${s.misses} classification errors`)+
    audit+(why?para(why):'')+(follow?para(follow):'')+practice+tasks+
    tag('The rehearsal changed only these settings')+changeList(m,s.live,q.clone,q.edits)+checks+tag('What you repaired')+changeList(m,m.start,s.live)+
    key+reliefEvidenced(state,true)+reliefPocket(m)+notes+returnToArea+sub('Related N10-009 objectives · '+m.skills.join(' · ')));
}

export function reliefBoard(state){
  const {e,m,s,v,log,unfinished,now}=state;
  const {esc,button,head,row,badge,tag,lead,para,detail,region,pad,sub}=reliefFormat();
  const ids=Array.from({length:e.count},(_,i)=>i);
  const due=i=>log[i]?.first&&!log[i].later&&now-log[i].first.at>=e.interval;
  const waiting=ids.filter(due);
  const count=f=>ids.filter(i=>f(log[i])).length;
  const entry=i=>!log[i]?.count?'Open':log[i].later?'Delayed pass':due(i)?'Recheck due':log[i].first?'Independent':log[i].last.coached?'Guided':'Repaired';
  const options=Array.from({length:e.count/5},(_,area)=>{
    const h=area*5,t=e.prepare(h,0),n=ids.slice(h,h+5).filter(i=>log[i]?.count).length;
    return `<option ${v.section===area?'selected':''} value="${area}">${esc(pad(area+1)+'  '+t.site.topic+'   ·   '+n+'/5')}</option>`;
  }).join('');
  const set=`<label class="form-label">Work area<select class="form-select" data-area>${options}</select></label>`;
  const left=v.section*5,local=ids.slice(left,left+5);
  const listing=local.map(i=>{
    const n=e.prepare(i,0);
    const r=log[i];
    const btns=row(button('Guided','guide',i,'',false,`aria-label="${esc('Guided · '+n.title)}"`),
      button(due(i)?'Recheck solo':'Solo','solo',i,'',false,`aria-label="${esc('Solo · '+n.title)}"`));
    return `<div class="rz-job"><div class="rz-stack">${tag(e.code(i)+'   /   '+(n.mixed?'Mixed call':n.labels[n.group]))}${head(n.title,3)}
      ${sub(entry(i)+(r?.count?' · '+r.count+' closed':'')+(unfinished[i]?' · '+unfinished[i][0]+' left open':'')+(i===s.i&&s.phase!=='report'?' · in progress':''))}</div>${btns}</div>`;
  }).join('');
  const alert=v.confirm?region('confirmation',lead('Leave '+m.title+'?')+para('Starting '+e.code(v.confirm.i)+' replaces your unfinished work and notes. The board keeps the first unfinished attempt and all completion counts.')+
    row(button('Keep working','resume','','primary'),button('Replace order','replace'),button('Stay on board','cancel','','ghost')),'rz-reading'):'';
  const dueNow=waiting.length?region('due',lead('Ready for a delayed check')+row(...waiting.slice(0,3).map(i=>button(e.code(i)+' solo','solo',i)))):'';
  const how=detail('How practice is recorded',
    para('Each area has four individual repairs and one mixed call. On a mixed call two or three systems have faults. R120 requires direct evidence on all four systems. Investigate each symptom before you apply a change.')+
    para('Use Guided to learn an instrument. Try Solo at a new site when you can explain it. You can ask for help at any time before the rehearsal.')+
    para('An independent repair means a verified solo fix, correct classifications, one deployment, a fault reading for each system changed, no unnecessary edits and both predictions correct. A delayed pass is a second independent repair, begun at least 24 hours later on a site where the first settings fail.')+
    para('Leaving after your first reading records an unfinished attempt. All calls are open. Repair history is a practice record. It cannot predict a certification score.'),false,'how');
  const stats=row(badge(count(r=>r?.count)+' / '+e.count+' closed'),badge(count(r=>r?.first)+' independent'),badge(count(r=>r?.later)+' delayed'));
  const download=button('Export repair log','csv','','ghost',!count(r=>r?.count)&&!Object.keys(unfinished).length&&s.firstRead===null);
  return region('board',head('Work board',1)+stats+row(button('Resume '+e.code(s.i),'resume','','primary'),button('Surprise mixed call','mystery'),download)+
    alert+how+dueNow+region('area',set+listing+row(button('Previous area','area',v.section-1,'',!left),button('Next area','area',v.section+1,'',left+5>=e.count))));
}

export function reliefView(state){
  const {m,s,v,e}=state;
  const {esc,button,row,head,tag,detail,note,region,sub}=reliefFormat();
  const back=v.board?'':button('Work board','board','','ghost');
  const title=`<div class="rz-mast"><div class="rz-mark"><span aria-hidden="true">╱╱</span> SIGNAL<span>//</span>ZERO</div>${sub('Relief shift  /  '+PLACE.org)}${back}</div>`;
  const skyline=v.board?reliefSkyline(state):'';
  const dir=region('status',note(v.notice,v.problem));
  if(v.board)return title+skyline+dir+reliefBoard(state);
  const steps={survey:reliefRead,verify:reliefRead,change:reliefChange,forecast:reliefSign,report:reliefReport};
  const notes=s.phase!=='report'?detail('Shift notes'+(s.notes.trim()?' · saved in this order':''),
    `<label class="form-label">What would rule out a second cause?<textarea class="form-control" rows="3" data-notes maxlength="450" placeholder="Record the reading and what it tells you.">${esc(s.notes)}</textarea></label>`+
    sub('Notes clear when you open another order. They stay out of the CSV.'),false,'notes'):'';
  return title+reliefTicket(state)+dir+steps[s.phase](state)+notes;
}

export function reliefPocket(m) {
  const {tag,para,detail,sub}=reliefFormat();
  const cards=reliefExamples(m.sector);
  function entry(g) {
    const [term,idea,question,answer]=cards[g];
    const body=para(idea)+tag('Try it at another site')+para(question)+
      detail('Check your reasoning',para(answer),false,'worked'+g);
    const label=m.mixed?m.labels[g]+' · '+term:'Pocket guide · '+term;
    return detail(label,body,false,'concept'+g);
  }
  if(!m.mixed)return entry(m.group);
  return detail('Pocket guide · four systems',sub('Review one concept, predict the result and compare with a worked example.')+
    m.work.map((w,g)=>entry(g)).join(''),false,'concepts');
}
