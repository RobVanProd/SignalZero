import { clear,h } from '../dom.js';
import { mark } from '../../exam/items.js';
import { sectionCheck,sectionPoints } from '../../exam/section.js';
import { relatedOrders } from '../../field/recall.js';
import { question,number } from './question.js';
import { rich } from './blocks.js';

const action=(text,on,cls='')=>h('button',{type:'button',class:'btn small '+cls,onclick:on},text);

function exercise(x,id,section,io,showQuestion) {
  const body=h('div',{class:'x-recall'});
  const points=sectionPoints(id,section);
  const work=h('div',{class:'x-apply'});
  const ctx={...x.ctx,quiet:true};
  function draw(previous) {
    const check=sectionCheck(x.bank,id,section,x.now(),previous);
    if(!check) return;
    const {item,view,more}=check;
    const stem=h('div',{class:'x-recall-body',tabindex:-1});
    const answer=value=>{
      if(!item.made) showQuestion(prompt);
      const result=mark(item,value);
      const message=h('div',{class:'x-res '+(result.right?'ok':'no'),role:'status',tabindex:-1},
        h('b',{},result.right?'Right. ':'Look again. '),rich(item.why,ctx),number(item.id));
      clear(stem).append(question(item,view,{ctx,answer:value,result}),message);
      if(more) stem.append(action('Try another',()=>draw(item.id),'x-again'));
      message.focus({preventScroll:true});
      message.scrollIntoView({block:'nearest'});
    };
    stem.append(question(item,view,{ctx,change:answer}));
    // Drawing a long section puts the question below the fold. Count only
    // an actual view or a submitted answer, including on a previously read page.
    const prompt=stem.querySelector('.x-stem');
    if(!item.made) {
      prompt.dataset.question=item.id;
      io.observe(prompt);
    }
    clear(body).append(h('div',{class:'eyebrow'},'Quick check  /  Unscored'),stem);
    if(x.host.field && points.length) {
      const shared=item.points.filter(p=>points.includes(p));
      const job=(relatedOrders([{points:shared}],1)[0] || relatedOrders([{points}],1)[0])?.m;
      if(job) clear(work).append(h('div',{class:'eyebrow'},'Try it on the equipment'),
        h('p',{},job.action),action(job.id+' · '+job.title,()=>x.host.field(job.id),'x-try-job'));
    }
    if(previous) { stem.focus({preventScroll:true}); body.scrollIntoView({block:'start'}); }
  }
  draw();
  return h('div',{class:'x-exercise'},body,work);
}

// Split the existing page, keeping its links, scroll observer and section
// IDs. A quick check in an open book never enters the spaced recall record.
export function manualGuide(x,id,pages,section,{el,page,margin,foot,io,showQuestion}) {
  const entries=pages.map(s=>page.querySelector('#s-'+s.id));
  const menu=el.querySelector('.x-side');
  const checks=new Map();
  const marks=x.manualSpots ||= {};
  const seen=new Set(x.st.parts[id]);
  const unread=pages.findIndex(p=>!seen.has(p.id));
  let pos=pages.findIndex(p=>p.id===(section || marks[id]));
  if(pos<0) pos=Math.max(0,unread);
  const index=h('select',{'aria-label':'Current section',onchange:()=>move(+index.value,'select')},
    pages.map((s,i)=>h('option',{value:i},(i+1)+' / '+pages.length+' · '+s.title)));
  const toggle=action('',()=>{
    x.oneSection=!x.oneSection;
    move(pos);
  },'x-split');
  const contents=action('Find in manual',()=>showMenu(true),'x-contents');
  const back=action('Back to reading',()=>showMenu(false),'x-contents');
  let place=0;
  function showMenu(show) {
    if(show) place=el.scrollTop;
    el.classList.toggle('show-contents',show);
    if(show) {
      el.scrollTop=0;
      menu.querySelector('input').focus({preventScroll:true});
    } else {
      el.scrollTop=place;
      contents.focus({preventScroll:true});
    }
  }
  menu.prepend(back);
  const bar=h('nav',{class:'x-guide','aria-label':'Reading mode'},contents,toggle,index);
  page.querySelector('header').after(bar);
  const end=h('div',{class:'x-step-end'});
  foot.before(end);
  const nav=[...margin.querySelectorAll('.x-jump button')];
  function move(i,focus='heading') {
    const single=!!x.oneSection;
    pos=i;
    if(single) marks[id]=pages[i].id;
    if(single || focus) x.rememberReading(id,pages[i].id,single);
    toggle.textContent=single?'Whole page':'One section at a time';
    toggle.setAttribute('aria-pressed',String(single));
    index.hidden=!single;
    index.value=String(i);
    for(let j=0;j<entries.length;j++) {
      entries[j].hidden=single && j!==i;
      if(single && j===i) nav[j].setAttribute('aria-current','step');
      else nav[j].removeAttribute('aria-current');
    }
    foot.hidden=single && i<pages.length-1;
    clear(end);
    if(single) {
      if(!checks.has(i)) checks.set(i,exercise(x,id,pages[i],io,showQuestion));
      end.append(checks.get(i),h('nav',{class:'bn-actions','aria-label':'Read another section'},
        i>0 && action('← Previous section',()=>move(i-1),'x-prev-part'),
        i<pages.length-1 && action('Next  /  '+pages[i+1].title+' →',()=>move(i+1),'primary x-next-part')));
    }
    if(focus) {
      const target=single?bar:entries[i];
      target.scrollIntoView({block:'start'});
      // Keep native arrow and type-to-select behavior when browsing by keyboard.
      if(focus!=='select') entries[i].focus({preventScroll:true});
    }
  }
  move(pos,false);
  return sid=>{
    const i=pages.findIndex(s=>s.id===sid);
    if(i>=0) move(i);
  };
}
