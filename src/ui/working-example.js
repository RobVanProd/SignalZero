import { addChildren, clear, h, overlay } from './dom.js';
import { icon } from './icons.js';
import { workingExample } from '../game/working-example.js';
import { PATTERNS } from '../content/briefing/notes.js';
import { BRIEF_CHECKS } from '../content/brief-checks.js';

const button=(key,label,onclick,tone='')=>h('button',{
  type:'button','data-line':key,class:'btn '+tone,onclick,
},label);
const status=r=>h('span',{class:'wl-light '+(r.ok?'good':'bad')},r.ok?'Pass':'Fail');
const place=(title,r)=>h('div',{class:'wl-display'},h('div',{},h('b',{},title),r && status(r)),
  r?h('samp',{},r.text):h('span',{class:'wl-wait'},'Awaiting test'));
const spot=(row,i)=>h('div',{class:'wl-stop'},
  h('span',{},'0'+(i+1)),h('div',{},row.name,h('samp',{},row.caller.text)),status(row.caller));

export function compareButton(app,m) {
  return h('div',{class:'wl-start'},
    button('open',['Compare a working line',icon('go')],()=>walk(app.eng,m),'small'),
    h('span',{},'3 readings · Practice on a copy'));
}

function walk(eng,m) {
  const rows=workingExample(eng,m), predictions=[];
  const back=()=>ov.remove();
  const name=h('h2',{},'Compare a working line');
  const head=h('div',{class:'hd'},h('div',{class:'eyebrow'},'Incident '+m.id.slice(1)+'  /  '+m.title),name);
  const content=h('section',{class:'wl-view'});
  const body=h('div',{class:'bd'},content);
  const foot=h('div',{class:'ft'});
  const card=h('div',{class:'card glass wl-card'},head,body,foot);
  const ov=overlay(card,{onClose:back});

  function draw(i,focus=true) {
    clear(content);
    addChildren(clear(foot),button('back','Back to order',back,'ghost'),
      i>0 && button('prev','Previous',()=>draw(i-1)));
    const summary=i===rows.length;
    if(summary) {
      const failed=rows.filter(r=>!r.caller.ok).length;
      content.append(h('div',{class:'eyebrow'},'Caller  /  '+failed+' of '+rows.length+' checks failed'),
        h('h3',{},'Read the pattern'),
        h('div',{class:'wl-print'},rows.map(spot)),
        h('p',{},PATTERNS[m.id]),
        h('div',{class:'wl-take'},h('b',{},'On the floor'),h('p',{},BRIEF_CHECKS[m.id].tryIt)));
      foot.append(button('again','Try again',()=>{predictions.length=0;draw(0);}));
      foot.firstChild.classList.replace('ghost','primary');
    } else {
      const row=rows[i];
      const steps=h('div',{class:'wl-track'},rows.map((r,j)=>h('span',{
        class:j<i?'done':j===i?'now':'', 'aria-hidden':true,
      })),h('b',{},'Check '+(i+1)+' / '+rows.length));
      const title=h('h3',{},row.name);
      const panel=h('div',{class:'wl-pair'},place('Working line',row.demo));
      const learn=h('div',{class:'wl-learn'});
      const clue=h('details',{class:'wl-clue'},h('summary',{},'Read the call again'),h('p',{},m.brief));
      content.append(steps,title,h('div',{class:'wl-where'},row.where),h('p',{},row.why),panel,learn,clue);
      function reveal(answer,move=true) {
        predictions[i]=answer;
        const reply=place('Caller',row.caller);
        panel.lastChild.replaceWith(reply);
        const match=answer===row.caller.ok;
        const feedback=answer===null?'Reading taken':match?'As predicted':'A different result';
        const detail=row.caller.ok?
          (row.caller.text===row.demo.text?'This check works on both lines. Keep it as a comparison.':'The values differ, but both meet this requirement.'):
          'This check failed on the caller’s equipment. Compare the other readings before deciding why.';
        const note=h('div',{class:'wl-result',tabindex:-1},h('b',{},feedback+'. '),detail);
        clear(learn).append(note);
        const last=i===rows.length-1;
        foot.append(button('next',last?'Read the pattern':'Next check',()=>draw(i+1),'primary'));
        if(move){
          note.focus({preventScroll:true});
          note.scrollIntoView({block:'nearest'});
        }
      }
      panel.append(place('Caller'));
      if(i<predictions.length) reveal(predictions[i],false);
      else learn.append(h('b',{},'Will this check pass for the caller?'),
        h('div',{class:'wl-predict'},
          button('pass','Predict pass',()=>reveal(true)),
          button('fail','Predict fail',()=>reveal(false)),
          button('read','Show me',()=>reveal(null),'ghost')));
    }
    body.scrollTop=0;
    if(focus) {
      const title=content.querySelector('h3');
      title.tabIndex=-1;
      title.focus({preventScroll:true});
    }
  }
  draw(0,false);
}
