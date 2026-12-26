// Undo one edit on a temporary copy of the player’s repair. A change can
// affect several checks at once. No control here touches a ledger or draft.
import { h, clear } from './dom.js';
import { tag, button, buttons } from './field-instruments.js';
import { display, settings } from '../field/instruments.js';
import { reverseChange, comparePrediction } from '../field/walkthrough.js';

export function reverseExercise(job, working, proposal) {
  const previous=proposal || settings(job);
  const changes=job.fields.filter(f=>working[f.id]!==previous[f.id]);
  if (!changes.length) return null;
  const prompt=h('div',{class:'fd-undo-prompt'});
  const pick=h('select',{'aria-label':'Setting to undo',onchange:draw},
    changes.map(f=>h('option',{value:f.id},f.label)));
  const section=h('details',{class:'fd-undo'},
    h('summary',{},'Undo one change on a copy'),
    h('p',{},'Start with your working settings. Restore one value from '+(proposal?'the crew’s proposal':'the original installation')+
      '. Keep every other setting as you left it.'),
    h('label',{},'Setting to undo',pick),prompt);

  function draw() {
    const run=reverseChange(job,working,previous,pick.value);
    if (!run) return;
    const f=run.field;
    const message=h('div',{class:'fd-undo-result','aria-live':'polite',tabindex:-1});
    const check=button('Test prediction',()=>reveal(false),'small primary',{'data-undo':'check',disabled:true});
    const show=button('Show me',()=>reveal(true),'small ghost',{'data-undo':'show'});
    const checks=run.before.tests.map((t,i)=>choice(t.label,i));
    const none=choice('All checks still pass',-1);
    const inputs=[...checks,none];
    function choice(text,i) {
      const box=h('input',{type:'checkbox','data-test-index':i,onchange:()=>{
        if(box.checked) {
          if(i===-1) checks.forEach(x=>x.box.checked=false);
          else none.box.checked=false;
        }
        check.disabled=inputs.every(x=>!x.box.checked);
        clear(message);
      }});
      return {box,label:h('label',{},box,h('span',{},text))};
    }
    function reveal(demo) {
      const guess=checks.flatMap((x,i)=>x.box.checked?[i]:[]);
      const comparison=comparePrediction(run,guess);
      const result=demo?'On the copy':comparison.matched?'As predicted':'Compare your prediction';
      clear(message).append(tag(result+'  /  '+run.failed.length+' failed'),
        ...comparison.checks.map(t=>{
          const contrast=!demo && t.failed!==t.expected;
          const state=t.failed?'Fail':'Pass';
          return h('div',{class:t.failed?'miss':'pass'},
            h('b',{},state+'  ·  '+t.label),
            contrast && h('small',{},t.failed?'You expected a pass.':'You expected a failure.'),
            h('samp',{},t.before===t.after?'Unchanged  ·  '+t.after:t.before+'  →  '+t.after),
            t.failed && h('p',{},t.tip));
        }),
        run.failed.length===0?h('p',{},'That edit was optional for these requirements. Compare the readings before deciding what to keep.'):h('p',{},'Only '+f.label+' changed. The verified report stays on file.'),
        button('Try another prediction',()=>{draw();pick.focus();},'small ghost',{'data-undo':'again'}));
      message.focus({preventScroll:true});
      message.scrollIntoView({block:'nearest'});
    }
    clear(prompt).append(h('samp',{},display(f,working[f.id])+'  →  '+display(f,previous[f.id])),
      h('fieldset',{},h('legend',{},'Which checks would fail? Select all that apply.'),inputs.map(x=>x.label)),
      buttons(check,show),message);
  }
  section.addEventListener('toggle',()=>{if(section.open && !prompt.childElementCount)draw();});
  return section;
}
