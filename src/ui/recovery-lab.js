// The cloud console is attached to the clinic proxy. Reading a plan or
// previewing its cost does not run a test. Only an applied revision can
// supply a reading and every outage test uses a fresh copy.
import { h, clear, overlay, addChildren } from './dom.js';
import { RECOVERY_FIELDS, RECOVERY_TESTS, COPIES, RESERVE, SWITCH, cost, deployIntake, recoveryDrill } from '../content/recovery-bench.js';
import { BOOT, RPS, DETECT, ZONES } from '../engine/station-cloud.js';

const tag=text=>h('div',{class:'eyebrow'},text);
const button=(text,key,action,style='')=>h('button',{type:'button',class:'btn small '+style,'data-drill':key,onclick:action},text);
const names={sweep:'Sweep pool',east:'Lose East',west:'Lose West',region:'Lose region'};
const status=r=>r.status?'HTTP '+r.status:r.reason || 'No response';
const label=z=>z==='east'?'East':'West';
const format=(key,val)=>key==='interval'?val+' min':String(val);

function readout(e) {
  if(e.test==='region') return e.worked?e.seconds+' s to reopen · '+e.loss+' min lost':'Reserve check incomplete';
  const n=e.list.filter(r=>!r.status).length;
  if (n) return n+' failed connection'+(n===1?'':'s')+' · '+e.list.find(r=>!r.status).stage;
  if(!e.picked) return 'No eligible workers · '+status(e.list[0]);
  return e.good+'/'+e.picked+' served · '+e.capacity+' req/s';
}

// A text diagram stays legible at 320px. Missing paths and removed
// workers use symbols and captions as well as color.
function diagram(c,e) {
  const regional=e?.test==='region';
  const front=h('div',{class:'rd-front'},'Desks → SRV  /  Load balancer',
    h('small',{},'North-south · HTTPS'));
  const lanes=ZONES.map(z=>{
    const lost=e?.test===z || regional;
    const n=c[z];
    const dots=Array.from({length:n},()=>h('i',{},lost?'×':''));
    if(z==='east') dots.push(h('i',{class:'warming'},lost?'×':'+'));
    return h('div',{class:'rd-zone'+(lost?' off':'')},
      h('b',{},label(z)),h('div',{'aria-hidden':'true'},dots),
      h('samp',{},lost?'Offline':n+' × '+RPS));
  });
  const path=regional?e.worked:c.catalog==='Private route';
  return h('div',{class:'rd-map'},front,
    h('div',{class:'rd-fork','aria-hidden':'true'}),h('div',{class:'rd-lanes'},lanes),
    h('div',{class:'rd-catalog'+(path?regional?' up':'':' off')},
      regional?'Reserve  /  '+c.standby:'Catalog  /  '+c.catalog,
      h('small',{},regional?e.worked?'Serving both desks':'Service unverified':'East-west · VPC')));
}

function detail(e,order,previous) {
  const summary=tag(names[e.test]+'  /  Revision '+e.changeSeq);
  const compare=previous && h('p',{class:'rd-compare'},'Previous · '+readout(previous)+' · Rev '+previous.changeSeq);
  if(e.test==='region') {
    const blocks=[[DETECT,'Detect'],[BOOT[e.config.standby],'Activate'],[SWITCH,'Switch']];
    return [summary,
      h('div',{class:'rd-timeline','aria-hidden':'true'},blocks.map(([s])=>h('i',{style:{flex:String(s)}}))),
      h('div',{class:'rd-times'},blocks.map(([s,t])=>h('span',{},t+' '+s+' s'))),
      h('p',{},'Outage 10:00 · '+status(e.down)+' → '+status(e.switching)+' before switch.'),
      h('p',{},'At +'+e.seconds+' s · '+e.recovered.map(r=>r.id+' '+status(r)).join(' · ')),
      e.worked && h('p',{},'Records through '+e.through+' · '+e.loss+' min lost.'),
      !e.worked && h('p',{},'Neither recovery limit can be verified until both desks can reach the reserve.'),
      compare];
  }
  const failures=[...new Set(e.list.filter(r=>r.status!==200).map(r=>status(r)+(r.status && r.reason?' · '+r.reason:'')))];
  const pct=100*e.capacity/Math.max(order.peak,e.capacity,1);
  return [summary,h('div',{class:'rd-bar','aria-hidden':'true'},
    h('i',{style:{width:pct+'%'}}),h('span',{style:{left:100*order.peak/Math.max(order.peak,e.capacity,1)+'%'}})),
    h('div',{class:'rd-times'},h('span',{},e.capacity+' req/s available'),h('span',{},order.peak+' peak')),
    h('p',{},e.lanes.map(l=>label(l.zone)+' · '+(l.present?l.picked+' selected / '+l.serving+' ready':'offline')).join('    ')),
    h('p',{},e.list.filter(r=>r.status===200).length+' × HTTP 200',failures.length?'   /   '+failures.join(' · '):''),
    compare];
}

export function recoveryLab(bench) {
  const run=bench.run, eng=run.eng, site=eng.s.continuity, {order,config}=site;
  const settings=run.step.settings || [];
  const draft=site.editStep===run.step.id && site.draft ? site.draft : {...config};
  const changed=()=>settings.some(k=>draft[k]!==config[k]);
  site.draft=draft;
  site.editStep=run.step.id;
  const close=()=>bench.closeWorksheet();
  const back=button('Back to lesson','back',close,'primary');
  const area=h('div',{class:'rd-report','aria-live':'polite'});
  const fields=h('div',{class:'rd-fields'});
  const budget=h('samp',{class:'rd-price'});
  const map=h('div');
  const note=h('div',{class:'rd-message',role:'status'});
  const controls={};
  const latest=()=>eng.s.events.filter(e=>e.type==='intake-drill');
  for (const [key,[name,values]] of Object.entries(RECOVERY_FIELDS)){
    if (!settings.includes(key)) {
      fields.append(h('div',{},name,h('samp',{},format(key,config[key]))));
      continue;
    }
    const select=h('select',{id:'drill-'+key,onchange:()=>{
      draft[key]=values[select.selectedIndex];refresh();
    }},values.map(value=>h('option',{value:String(value),selected:value===draft[key]},format(key,value))));
    controls[key]=select;
    fields.append(h('label',{},name,select));
  }
  const apply=button('Apply plan','apply',()=>{
    const edit=Object.fromEntries(settings.map(k=>[k,draft[k]]));
    if(!deployIntake(eng,edit)) return;
    run.log('lab-release',{lesson:run.lesson.id,step:run.step.id});
    refresh('Applied. Repeat readings on the new plan.');
    tests[0].trigger.focus({preventScroll:true});
  },'primary');
  const discard=button('Discard','discard',()=>{
    for(const k of settings){controls[k].value=String(config[k]);draft[k]=config[k];}
    refresh();
    tests[0].trigger.focus({preventScroll:true});
  });
  const tests=RECOVERY_TESTS.map(test=>{
    const value=h('samp',{});
    const trigger=button(names[test],test,()=>{
      if (changed()) return;
      const e=recoveryDrill(eng,test);
      run.log('lab-drill',{lesson:run.lesson.id,step:run.step.id,test,ok:e.ok});
      refresh(names[test]+' · '+readout(e));
    });
    const row=h('div',{class:'rd-test'},trigger,value);
    return {test,row,value,trigger};
  });

  function refresh(message) {
    const events=latest(), last=events.at(-1);
    const active=last?.changeSeq===eng.s.changeSeq && last.seq>run.start.event && !changed();
    const prev=events.slice(0,-1).findLast(e=>e.test===last.test && e.changeSeq!==last.changeSeq);
    clear(map).append(diagram(draft,active?last:null));
    budget.textContent=(changed()?'Draft':'Rev '+eng.s.changeSeq)+' · '+cost(draft)+' / '+order.budget+' credits';
    budget.classList.toggle('over',cost(draft)>order.budget);
    apply.disabled=discard.disabled=!changed();
    for(const {test,row,value,trigger} of tests) {
      const e=events.findLast(read=>read.test===test);
      const old=e && (e.changeSeq!==eng.s.changeSeq || e.seq<=run.start.event);
      value.textContent=e?(old?'Retest · ':'')+readout(e):'No reading';
      row.classList.toggle('old',!!old);
      row.classList.toggle('current',active && e===last);
      trigger.disabled=changed();
    }
    clear(area);
    if (active) addChildren(area,...detail(last,order,prev));
    else area.append(tag('Test bench  /  Independent copies'),h('p',{},'Sweep pool sends one request per selected worker. Each outage starts from the applied plan. No test interrupts the live clinic.'));
    note.textContent=message || (changed()?'Draft only. Apply or discard before testing.':'Tests use independent copies of the current plan.');
    back.textContent=run.isDone()?'See result →':'Back to lesson';
    bench.remember();
  }

  const price=h('details',{class:'rd-rates'},h('summary',{},'Costs and activation times'),
    h('p',{},'Each regular worker costs 4 credits. The extra worker starting in East (+) is temporary. The provider covers its cost.'),
    Object.keys(BOOT).map(k=>h('div',{},k+' · '+BOOT[k]+' s · '+RESERVE[k]+' credits')),
    h('p',{},'Allow '+DETECT+' s to detect the outage and '+SWITCH+' s to switch traffic.'),
    h('div',{},'Copy plans'),h('p',{},Object.entries(COPIES).map(([m,v])=>m+' min = '+v).join(' · ')+' credits.'));
  const panel=h('div',{class:'card glass rd-panel'},
    h('div',{class:'hd'},tag('SRV  /  '+run.v.name+'  /  Provider console'),h('h2',{},'Recovery drill')),
    h('div',{class:'bd'},h('p',{class:'rd-goal'},run.step.goal),
      h('div',{class:'rd-layout'},
        h('section',{},tag('Provider plan'),fields,budget,
          settings.length>0 && h('div',{class:'rd-actions'},apply,discard),price),
        h('section',{},tag('Outage tests  /  Copies'),h('div',{class:'rd-targets'},
          'Peak '+order.peak+' req/s · RTO '+order.rto+' s · RPO '+order.rpo+' min'),
          tests.map(t=>t.row),note,area),
        h('section',{class:'rd-flow'},tag('Request path'),map,h('p',{},'Each worker handles '+RPS+' requests/s. The + marks one extra worker still starting.')))),
    h('div',{class:'ft'},back));
  const ov=overlay(panel,{cls:'rd-ov',onClose:close});
  refresh();
  return ov;
}
