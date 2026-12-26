// An equipment drawer is another view of the live bench. Keep this
// separate from the night incident UI and share its measuring tools.
import { h,clear,overlay,addChildren } from './dom.js';
import { button,tag } from './field-instruments.js';

export function workshop(bench,{title,subtitle,paint,act,cls='',message=''}) {
  const run=bench.run;
  const content=h('div',{class:'wp-content'});
  const note=h('div',{class:'wp-note',role:'status'},message);
  const back=()=>bench.closeWorksheet();
  const card=h('div',{class:'card glass wp-lab '+cls},
    h('div',{class:'hd'},tag(run.v.name+'  /  '+subtitle),h('h2',{},title)),
    h('div',{class:'bd scroll'},
      h('div',{class:'wp-goal'},run.step.goal),content),
    h('div',{class:'ft'},note,
      button('Back to lesson',back,'small',{'data-lab':'back'})));
  const refresh=()=>addChildren(clear(content),paint(change));
  function change(key,value) {
    const focused=document.activeElement;
    const {id}=focused;
    const action=focused.getAttribute('data-pl');
    const reply=act(key,value);
    if(!reply)return;
    const {ok,text,focus,keep}=typeof reply==='string'?{text:reply}:reply;
    run.log('lesson-tool',{lesson:run.lesson.id,step:run.step.id,key,ok});
    note.textContent=text;
    note.className='wp-note '+(ok==null?'':ok?'pass':'miss');
    if(!keep)refresh();
    const el=focus ? content.querySelector(focus) : id ? content.querySelector('#'+CSS.escape(id)) :
      action ? content.querySelector('[data-pl="'+CSS.escape(action)+'"]') : null;
    if(el){
      el.focus({preventScroll:true});
      el.scrollIntoView({block:'nearest'});
    }
    bench.remember();
  }
  refresh();
  return overlay(card,{cls:'wp-ov',onClose:back});
}

// Keep a proposed form separate from the settings on the equipment.
// A test always sees the saved configuration, even during edits.
export function settingsPanel(values,fields,act,key='apply') {
  const controls={};
  const make=([id,label,items,units])=>{
    const tag='wp-'+id,number=typeof values[id]==='number';
    const input=controls[id]=Array.isArray(items)?
      h('select',{id:tag},items.map(x=>{
        const [value,name]=Array.isArray(x)?x:[x,x];
        return h('option',{value,selected:values[id]===value},name);
      })):h('input',{id:tag,type:number?'number':'text',value:values[id],...(items || {})});
    const row=h('div',{class:'fd-setting'},h('label',{for:tag},label),h('div',{},input,units && h('b',{},units)));
    input.oninput=()=>{
      const pending=String(values[id])!==input.value;
      row.classList.toggle('pending',pending);
      if(form.querySelector('.pending'))message.textContent='Edits pending. Apply before measuring.';
      else message.textContent='';
    };
    return row;
  };
  const message=h('p',{class:'fd-current',role:'status'});
  const form=h('form',{class:'wp-settings',onsubmit:e=>{
    e.preventDefault();
    const next=Object.fromEntries(Object.entries(controls).map(([id,el])=>[id,
      typeof values[id]==='number'?el.value===''?NaN:Number(el.value):el.value]));
    act(key,next);
  }},h('div',{class:'fd-settings'},fields.map(make)),
  h('div',{class:'fd-buttons'},h('button',{type:'submit',class:'btn primary small','data-pl':key},'Apply settings'),message));
  return form;
}

export const instrumentButton=(act,key,label,primary=false)=>
  button(label,()=>act(key),primary?'small primary':'small',{'data-pl':key});
