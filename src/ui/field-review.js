// A five-ticket change review. Before filing, every measurement belongs
// to the original site. Do not draw the proposed plan's results early.
import { h,clear,ask } from './dom.js';
import { button,buttons,controls,drawing,facts,grid,letterhead,readings,tag } from './field-instruments.js';
import { reverseExercise } from './reverse-change.js';
import { saveCSV } from './save-csv.js';
import { DOMAINS } from '../content/objectives.js';
import { objective } from '../exam/syllabus.js';
import { fieldMission } from '../field/index.js';
import { configure,display,healthy,settings } from '../field/instruments.js';
import { DAY,FIELD_KEY,openFile } from '../field/run.js';
import { ANSWERS,ChangeReview,questionsFor,REVIEW_KEY,reviewCSV,reviewRecords,reviewTotals,practiceAdvice } from '../field/review.js';

const label={pass:'Pass',fail:'Fail',unsure:'Unsure'};
const b=(text,key,fn,style='small')=>button(text,fn,style,{'data-review':key});
const header=(title,code)=>h('div',{class:'fd-meterhead'},h('h3',{},title),tag(code));
const receipt=(...parts)=>h('article',{class:'slip holes fd-ticket canary rv-paper'},letterhead('field'),parts);
const panel=(...parts)=>h('section',{class:'glass fd-instrument rv-panel'},parts);
const table=(job,config,name)=>grid(['Setting',name],job.fields.map(f=>[f.label,display(f,config[f.id])]));
const load=(desk,key)=>desk.volatile.get(key)||desk.store.load(key);
const title=r=>'Round '+r.id;
const result=r=>!r.after?'Returned':r.ok?'Ready':'Needs work';
const verdict=t=>t.ok?'Pass':'Fail';

export function reviewLink(desk) {
  const raw=load(desk,REVIEW_KEY);
  const note=raw?.active?'Resume':raw?.history?.length?'Reports':'5 tickets';
  return b('Change review  ·  '+note,'open',()=>desk.review());
}

function example() {
  const m=fieldMission('F02'),job=m.make(0);
  const config={...settings(job,'ref'),bits:24};
  const out=h('div',{'aria-live':'polite'});
  const test=b('Test the proposal','sample',()=>{
    const reading=job.read(config);
    const fixed=job.read(settings(job,'ref'));
    clear(out).append(grid(['Check','Proposed /24','Revised /26'],[1,3].map(i=>[
      reading.tests[i].label,reading.tests[i].reading,fixed.tests[i].reading])),
    h('p',{},'The printer works with either mask. The /24 makes the remote server look local. The desk asks for it on this wire and never hears back.'),
    h('p',{},'Keep the gateway and restore /26. The local range ends at .63, so traffic for .67 goes to the router.'));
    test.remove();
  });
  return panel(header('A desk on the move','Worked example'),
    h('p',{},'A crew proposes this setup. The desk should print locally and fetch a remote chart. Predict each result.'),
    facts(job.facts),table(job,config,'Crew proposal'),buttons(test),out);
}

function observations(field,job) {
  const d=reviewRecords(field,job);
  // The switch log and original command output are part of the problem.
  // The kit's instruction text is reserved for the teaching bench.
  return h('details',{class:'rv-records',open:d.type==='records'||['F17','F29'].includes(field)},
    h('summary',{},'Before the crew’s proposal  /  Site records'),
    h('p',{},'These are the original readings. The crew has not applied its proposal.'),
    drawing(d));
}

export class ReviewScreen {
  constructor(desk,report,selected) {
    this.desk=desk;
    desk.key=REVIEW_KEY;
    const raw=desk.store.load(REVIEW_KEY);
    desk.snapshot=JSON.stringify(raw);
    this.run=new ChangeReview(desk.volatile.get(REVIEW_KEY)||raw);
    desk.file=this.run.file;
    const old=desk.file.history.find(r=>r.id===report);
    if(old)this.report(old,selected);
    else if(this.run.active)this.ticket();
    else this.intro();
  }

  page(left,right) {
    this.desk.page(h('div',{class:'fd-desk rv'},left,right));
  }
  start(repeat) {
    const ledger=id=>({...openFile(load(this.desk,FIELD_KEY+id)),other:this.desk.otherSites(id,'review')});
    if(this.run.start(repeat,Math.random,ledger) && this.desk.save())this.ticket();
  }

  intro(){
    const {last,active,file,due}=this.run;
    const start=active?b('Resume  /  Ticket '+(active.items.indexOf(this.run.item)+1)+' →','resume',()=>this.ticket(),'primary'):
      b('Start five tickets →','start',()=>this.start(false),'primary');
    const again=last && !active && b('Same skills, new sites','repeat',()=>this.start(true));
    const paper=receipt(tag('Day shift  /  Independent practice'),h('h2',{},'Change review'),
      h('p',{},'The crews have sent five plans for approval, one from each Network+ domain. Some can go ahead as written.'),
      h('ol',{},h('li',{},'Read the order. Predict two results of the crew’s proposal.'),
        h('li',{},'Keep the plan or correct it. Check every requirement. You have one submission per ticket.'),
        h('li',{},'After all five, compare the two versions on copies of the sites. See what to practice next.')),
      buttons(start,again),
      last && h('aside',{},tag('Most recent  /  '+title(last)),
        h('p',{},due?'A day has passed. Try the same skills at different sites.':'Come back at least a day later to try these skills again on new sites.'),
        buttons(b('Read latest report','latest',()=>this.report(last)))),
      h('small',{},'You can pause between decisions. Scores here stay separate from field orders and the course. Five tickets cannot predict an exam score.'));
    const list=panel(header('Review log','Last 10 rounds'),
      [...file.history].reverse().map(r=>{
        const score=reviewTotals(r);
        return h('button',{type:'button',class:'fd-entry rv-log','data-round':r.id,onclick:()=>this.report(r)},
            h('b',{},title(r)),h('span',{},h('strong',{},new Date(r.at).toLocaleDateString()),
              h('small',{},score.right+' / 10 forecasts  ·  '+score.ready+' / 5 plans ready')),
            h('em',{},r.repeatOf?'Repeat':'Mixed'));
      }),
      h('details',{},h('summary',{},'See a worked example'),example()));
    this.page(paper,last?list:example());
  }

  ticket(jump=false){
    const r=this.run,t=r.item,i=r.active.items.indexOf(t),m=fieldMission(t.field),job=r.job;
    const paper=receipt(tag(title(r.active)+'  /  '+(i+1)+' of 5  /  '+DOMAINS[i+1].name),
      h('div',{class:'rv-progress','aria-hidden':'true'},r.active.items.map((x,k)=>h('span',{class:k<i?'done':k===i?'now':''}))),
      h('h2',{},m.title),h('p',{},job.ticket),facts(job.facts),
      h('small',{},'This ticket tests your first plan. The reports open together after all five.'),
      buttons(b('Pause review','pause',()=>this.intro(),'small ghost')));
    const action=t.editing?this.edit(job,t,i):this.forecast(job,t);
    const records=observations(t.field,job);
    const instrument=panel(header(m.tool,'Site '+t.n+'  /  '+(t.editing?'Your plan':'Crew proposal')),
      records.open && records,action,!records.open && records);
    this.page(paper,instrument);
    if(jump){
      action.tabIndex=-1;
      action.focus({preventScroll:true});
      action.scrollIntoView({block:'nearest'});
    }
  }

  forecast(job,t) {
    const r=this.run;
    const prepare=b('Prepare release →','prepare',()=>{
      if(r.prepare() && this.desk.save())this.ticket(true);
    },'primary');
    prepare.disabled=t.answers.includes(null);
    const entries=questionsFor(t).map(({q},i)=>{
      const opts=ANSWERS.map(a=>button(label[a],()=>{
        if(!r.predict(i,a) || !this.desk.save())return;
        opts.forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.answer===a)));
        prepare.disabled=t.answers.includes(null);
      },'small',{'data-answer':a,'aria-pressed':String(t.answers[i]===a)}));
      return h('fieldset',{'data-question':i},h('legend',{},q),buttons(...opts));
    });
    return h('div',{class:'rv-predict'},table(job,t.proposal,'Crew proposal'),
      h('p',{},'Predict the results if the crew applies these settings unchanged.'),...entries,
      buttons(prepare),h('small',{},'Choose Unsure if you need more evidence. You can review your predictions before filing.'));
  }

  edit(job,t,index) {
    const {run,desk}=this;
    const release=b('','file',()=>{
      if(run.filePlan() && desk.save())this.advance();
    },'primary');
    const defer=b('Return without a plan','defer',async()=>{
      if(!await ask({title:'Return this ticket?',text:'The crew will receive no release plan. Your predictions will stay on file. You can review the solution at the end.',
        ok:'Return ticket',cancel:'Keep working'}))return;
      if(run.filePlan(true) && desk.save())this.advance();
    },'small ghost');
    const update=()=>{
      const {config,errors}=configure(job,t.draft);
      form.show(errors,t.proposal,'Crew');
      const changed=job.fields.some(f=>t.proposal[f.id]!==config[f.id]);
      release.disabled=!!Object.keys(errors).length;
      release.textContent=(changed?'File amended plan':'Approve as proposed')+(index===4?'  /  Results →':'  /  Next →');
    };
    const form=controls(job,t.draft,(id,value)=>{if(run.edit(id,value) && desk.save())update();},false);
    update();
    return h('div',{},
      h('p',{},'Check the entire order. Keep a working proposal or change the settings needed to meet the plan.'),
      form.el,buttons(release,b('Restore proposal','reset',()=>{if(run.reset() && desk.save())this.ticket(true);},'small ghost')),
      h('details',{},h('summary',{},'Check your predictions'),
        grid(['Crew proposal','Prediction'],questionsFor(t).map(({q},i)=>[q,label[t.answers[i]]])),
        buttons(b('Revise predictions','revise',()=>{if(run.prepare(false) && desk.save())this.ticket(true);}))),
      buttons(defer),h('small',{},'Filing locks this ticket for the report. No change affects your active field work.'));
  }

  advance(){
    if(this.run.active)this.ticket();
    else this.report(this.run.last);
  }

  report(round,selected) {
    const {run,desk}=this;
    const stats=reviewTotals(round),{rows,ready,right,unsure,returned}=stats;
    const old=run.file.history.find(r=>r.id===round.repeatOf);
    const last=old && reviewTotals(old);
    const detail=panel();
    const menu=h('nav',{class:'rv-nav','aria-label':'Ticket results'});
    const show=(i,jump=false)=>{
      const row=rows[i],item=round.items[i];
      [...menu.children].forEach((el,k)=>el.setAttribute('aria-pressed',String(i===k)));
      const study=()=>{
        desk.fromReview={id:round.id,index:i};
        desk.open(row.m);
      };
      clear(detail).append(header(row.m.title,row.topic+'  /  Site '+item.n),
        h('p',{},row.m.takeaway),
        last && old.items[i]?.field===item.field && h('details',{class:'rv-pair'},
          h('summary',{},'Compare the two sites'),
          grid(['Reading',title(old),title(round)],[
            ['Site',old.items[i].n,item.n],
            ['Correct of 2',last.rows[i].right,row.right],
            ['Unsure',last.rows[i].unsure,row.unsure],
            ['Release',result(last.rows[i]),result(row)]]),
          h('p',{},'Both sites use this instrument. The site plan and crew settings can differ.')),

        h('details',{},h('summary',{},'Original order and settings'),
          h('p',{},row.job.ticket),facts(row.job.facts),observations(row.m.id,row.job)),
        tag('Your forecasts  /  Crew proposal'),
        ...row.checks.map(({q,reading:r,answer,correct})=>h('div',{class:'rv-response '+(correct?'right':'wrong')},
          h('b',{},q),
          h('samp',{},'You · '+(label[answer] || 'No answer')+'   /   Observed · '+verdict(r)),
          h('p',{},r.reading),!r.ok && h('p',{},r.tip))),
        tag('Your plan  /  '+(item.returned?'Returned':row.changed?'Amended':'Approved as proposed')),
        grid(['Setting','Crew','Filed'],row.job.fields.map(f=>[f.label,display(f,item.proposal[f.id]),item.returned?'—':display(f,item.release[f.id])])),
        h('p',{},row.after?row.ok?healthy(row.before)?'The crew’s plan met the brief. Your release did too.':
          'Your edits brought all checks inside the site limits.':'Check the failed requirements below. The two forecasts cover only part of the order.':
          'You returned the plan. These readings show what the crew’s proposal would have done.'),
        readings(row.after || row.before,row.changed?row.before:null,true),
        row.ok && reverseExercise(row.job,item.release,row.changed ? item.proposal : null),
        this.tryAgain(row,item),
        h('aside',{},tag('Review  /  '+row.topic+'  /  '+objective(row.topic).title),
          h('p',{},practiceAdvice(row)),
          buttons(b('Study '+row.m.id+'  /  '+row.m.title,'study',study,'small primary'),
            b('Practice plan','plan',()=>desk.plan(row.topic),'small ghost'))));
      if(jump && matchMedia('(max-width:760px)').matches)detail.scrollIntoView({block:'start'});
      else if(jump)desk.scroll.scrollTop=0;
    };
    rows.forEach((r,i)=>menu.append(h('button',{type:'button','data-result-index':i,onclick:()=>show(i,true)},
      h('span',{},h('b',{},r.m.title),h('small',{},r.topic+'  /  '+r.right+' of 2 forecasts')),
      h('strong',{},result(r)))));
    const paper=receipt(tag(title(round)+'  /  '+new Date(round.at).toLocaleDateString()),h('h2',{},'Change report'),
      h('div',{class:'rv-scores'},h('div',{},h('b',{},right+' / 10'),'Correct forecasts'),
        h('div',{},h('b',{},ready+' / 5'),'Plans ready')),
      h('p',{},unsure+' marked unsure  ·  '+returned+' returned without a plan.'),
      old && h('aside',{},tag((round.started>=old.at+DAY?'Delayed repeat':'New sites')+'  /  Same five skills'),
        h('p',{},title(old)+' had '+last.right+' correct forecasts and '+last.ready+' plans ready.')),
      h('small',{},'Select a ticket to compare the forecasts and try the settings again. Each round samples one job per domain.'),
      menu,buttons(b('Review log','log',()=>this.intro()),b('Download round CSV','csv',()=>saveCSV('change-review',reviewCSV(round,old)),'small ghost')),
      !run.active && round===run.last && buttons(b('New mix','mix',()=>this.start(false)),b('Same skills, new sites','repeat',()=>this.start(true))));
    const priority=rows.findIndex(r=>!r.ok || r.right<2);
    show(rows[selected]?selected:Math.max(0,priority));
    this.page(paper,detail);
  }

  // Rehearse the missed case on a copy. Edits and tests here are temporary.
  tryAgain(row,item) {
    const {job}=row,baseline=item.release || item.proposal;
    const draft={...baseline},out=h('div',{'aria-live':'polite'});
    const check=b('Test on copy','test',()=>{
      const {config,errors}=configure(job,draft);
      if(Object.keys(errors).length)return;
      const r=job.read(config);
      clear(out).append(h('p',{},healthy(r)?'All checks pass on this copy.':'Some checks still fail on this copy.'),
        drawing(r.diagram),readings(r,row.after||row.before,true));
    },'small primary');
    const form=controls(job,draft,(id,v)=>{
      draft[id]=v;
      const {errors}=configure(job,draft);
      form.show(errors,baseline,item.returned?'Crew':'Filed');
      check.disabled=!!Object.keys(errors).length;
      clear(out);
    },false);
    return h('details',{class:'rv-copy'},h('summary',{},'Try again on a copy'),
      h('p',{},'Test as often as you like. Your original result stays on file. These practice edits last until you leave this ticket.'),
      form.el,buttons(check),out,h('details',{},h('summary',{},'Show a working plan'),
        table(job,settings(job,'ref'),'Example'),h('p',{},job.lesson || row.m.lesson)));
  }
}
