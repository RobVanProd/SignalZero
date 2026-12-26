import { optical } from './plant.js';
import { workshop } from './workshop.js';
import { button,buttons,grid,tag } from './field-instruments.js';
import { h } from './dom.js';
import { measureLight } from '../content/light-lesson.js';
import { changePlant,plantTest } from '../game/plant.js';
import { fiberReport } from '../engine/plant.js';

const field=(id,label)=>h('label',{},label,
  h('input',{id,type:'text',inputmode:'text',autocomplete:'off',spellcheck:'false',maxlength:12}));
const number=text=>/^[+−-]?\d+(?:[.,]\d+)?$/.test(text.trim())?Number(text.replace('−','-').replace(',','.')):null;

function calculation(eng,act) {
  const {outward:r}=fiberReport(eng.s.plant.fiber);
  const rx=field('pl-level','Received at carrier (dBm)');
  const reserve=field('pl-margin','Spare at carrier (dB)');
  const submit=e=>{
    e.preventDefault();
    act('calculate',[rx.lastChild,reserve.lastChild].map(el=>number(el.value)));
  };
  return [tag('Rack C → Carrier  /  1310 nm'),
    grid(['Path','Reading'],[
      ['TX launch',r.src.dbm+' dBm'],['2.5 km × 0.4 dB/km','1 dB'],['4 connections × 0.5 dB','2 dB'],
      ['4 splices × 0.1 dB','0.4 dB'],['Total loss',r.loss+' dB'],['Receiver minimum',r.dst.min+' dBm'],
    ]),
    h('form',{class:'wp-numbers',onsubmit:submit},
      h('p',{},'Received level = launch − total loss. Spare = received level − receiver minimum.'),
      rx,reserve,h('button',{type:'submit',class:'btn primary small','data-pl':'calculate'},'Check the budget'))];
}

export function lightLab(bench) {
  const {run}=bench,{eng,step}=run,p=eng.s.plant;
  const sheet=step.id==='calculate';
  const readOnly=['black','single'].includes(step.id);
  const trace=()=>p.readings.trace?.changeSeq===eng.s.changeSeq;
  return workshop(bench,{
    title:sheet?'Light budget':'Light meter',subtitle:'Rack C  /  OS2  /  2.5 km',cls:'pl light-lab',
    message:sheet?'Round to one decimal place.':readOnly?'Before work · inspection only':'Minimum reserve 3 dB each way.',
    paint(act){
      if(sheet)return calculation(eng,act);
      const panel=optical(p,act,trace());
      const firstLX=run.ctx().events.some(e=>e.type==='plant-test' && e.test==='meter' && e.ok && e.rack==='LX');
      for(const control of panel.querySelectorAll('button,select')){
        if(readOnly)control.disabled=true;
        if(step.id==='normal' && (control.id!=='pl-rack' || !firstLX))control.disabled=true;
        if(step.id==='marginal' && control.dataset.pl!=='crossed')control.disabled=true;
        if(step.id==='locate' && ['pl-rack','pl-carrier'].includes(control.id))control.disabled=true;
        if(control.dataset.pl==='clean' && (!trace() || step.id==='marginal'))control.disabled=true;
      }
      return [
        readOnly && h('p',{class:'fd-sub'},'This inspection records the original path. Module changes are available in the next step.'),
        step.id==='normal' && !firstLX && h('p',{class:'fd-sub'},'Measure the original pair first to enable the rack slot.'),
        buttons(button('Measure both ways',()=>act('meter'),'small primary',{'data-pl':'meter'}),
          p.phase===1 && button('Take trace',()=>act('trace'),'small',{'data-pl':'trace'}),
          !readOnly && p.previous && button('Undo last change',()=>act('undo'),'small ghost',{'data-pl':'undo'})),
        panel,
        h('p',{class:'fd-sub'},'The crew isolates the fiber before a trace, swap or inspection. A connector visit requires a fresh trace from the rack. Never look into a fiber end.'),
      ];
    },
    act(key,value){
      if(key==='calculate'){
        const e=measureLight(eng,...value);
        return {keep:true,ok:e.ok,text:e.ok?'Correct. The carrier has 9.1 dB spare. Return to the lesson.':
          value.includes(null)?'Use numbers only, including a minus sign for negative dBm.':
          !e.level?'Start at −6.5 dBm and subtract the path loss. The result should be more negative.':
          'Received level is correct. Subtracting a negative minimum is the same as adding its magnitude.'};
      }
      if(key==='meter' || key==='trace'){
        const result=plantTest(eng,key);
        return {ok:result.ok,text:result.value,focus:key==='trace'?'.pl-trace':undefined};
      }
      if(readOnly)return;
      if(key==='clean' && value!==30)return {keep:true,text:'That connector passed. Compare the losses at the four distances.',ok:false};
      if(!changePlant(eng,key,value))return;
      return 'Crew finished. Measure the changed path again.';
    },
  });
}
