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
