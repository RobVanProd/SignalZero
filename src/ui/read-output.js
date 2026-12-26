import { overlay, h, clear, addChildren } from './dom.js';
import { latestReadings } from '../content/console-readings.js';

const tag=text=>h('div',{class:'eyebrow'},text);
const excerpt=r=>h('pre',{class:'ro-lines',tabindex:0},r.evidence.join('\n'));
const same=(a,b)=>a.command===b.command && a.prompt===b.prompt;

// Decoupled from the CLI and judge. Opening an explanation cannot repeat
// a command, consume hints, change a probe or grant course credit.
export class ReadOutput {
  constructor() {
    this.el=h('button',{type:'button',class:'ro-open',hidden:true,onclick:()=>this.show()},
      h('b',{},'Read the output'),h('span',{}));
  }
  refresh(lines,allowed) {
    this.rows=allowed?latestReadings(lines):[];
    this.el.hidden=!this.rows.length;
    if(this.rows.length) this.el.lastElementChild.textContent=this.rows[0].title+' →';
  }
  close() {
    this.ov?.remove();
    this.ov=null;
  }
  show() {
    const rows=this.rows;
    if (!rows.length || this.ov) return;
    const view=h('div',{class:'ro-view'});
    const picker=h('select',{'aria-label':'Recent console result',onchange:()=>draw(picker.selectedIndex)},
      rows.map((r,i)=>h('option',{value:i},(i?'−'+i:'Latest')+'  /  '+r.prompt+' '+r.command)));
    const draw=index=>{
      const r=rows[index];
      const earlier=rows.slice(index+1).find(prior=>same(prior,r));
      const receipt=h('section',{class:'ro-answer','aria-live':'polite'});
      const show=h('button',{type:'button',class:'btn small ghost','data-read':'show',onclick:()=>reveal()},'Explain it');
      const list=[r.right,r.trap];
      // Keep the order stable within this reading, with no fixed answer side.
      if ([...r.title+r.command].reduce((n,ch)=>n+ch.codePointAt(0),index)%2) list.reverse();
      const options=list.map(text=>h('button',{type:'button',class:'ro-choice',onclick:()=>reveal(text)},text));
      function reveal(answer) {
        const chosen=answer!==undefined;
        for(const b of options){
          b.classList.toggle('right',b.textContent===r.right);
          b.classList.toggle('try',answer===b.textContent && answer===r.trap);
          if(chosen) b.setAttribute('aria-pressed',String(answer===b.textContent));
        }
        addChildren(clear(receipt),tag(!chosen?'What it shows':answer===r.right?'Supported by this output':'That goes beyond this reading'),
          h('p',{},h('strong',{},r.right)),
          r.example && h('dl',{},r.example.map(([k,v])=>[h('dt',{},k),h('dd',{},v)])),
          h('p',{},r.reason));
        receipt.scrollIntoView({block:'nearest'});
      }
      addChildren(clear(view),h('div',{class:'ro-top'},tag(r.title),h('samp',{},r.prompt+' '+r.command)),
        excerpt(r),earlier && h('details',{class:'ro-before'},h('summary',{},'Compare the previous run on this console'),excerpt(earlier)),
        h('h3',{},'Which conclusion does this support?'),h('div',{class:'ro-choices'},options),
        h('div',{class:'ro-skip'},h('span',{},'Optional practice · No score'),show),receipt,
        r.terms.length>0 && h('details',{class:'ro-terms'},h('summary',{},'Terms  /  '+r.terms.map(w=>w.a).join(' · ')),
          r.terms.map(w=>h('div',{},h('b',{},w.a+' · '+w.t),h('p',{},w.m)))));
    };
    const box=h('div',{class:'card glass ro-panel'},
      h('div',{class:'hd'},tag('Console notes  /  Excerpts from this session'),h('h2',{},'Read the output')),
      h('div',{class:'bd'},h('label',{},'Recent results',picker),view),
      h('div',{class:'ft'},h('button',{type:'button',class:'btn primary small',onclick:()=>this.close()},'Back to console')));
    this.ov=overlay(box,{cls:'ro-ov',onClose:()=>this.close()});
    draw(0);
  }
}
