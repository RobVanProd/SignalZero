import { h, addChildren, clear, overlay } from './dom.js';
import { icon } from './icons.js';
import { packetWalk, walkFindings } from '../game/packet-walk.js';

const button=(key,title,onclick,tone='')=>h('button',{class:'btn '+tone,type:'button','data-packet-step':key,onclick},title);
const label=text=>h('span',{class:'eyebrow'},text);
const node=ep=>h('div',{class:'pw-node'},h('b',{},ep.dev),h('samp',{},ep.port));
const wire=step=>h('div',{class:'pw-segment'},node(step.from),
  h('div',{class:'pw-wire'},h('samp',{},step.tag),h('span',{'aria-hidden':true},h('i'),icon('next',16))),node(step.to));
const findings=(title,rows)=>h('div',{class:'pw-findings'},label(title),
  rows.map(([k,v])=>h('div',{},h('b',{},k),h('span',{},v))));

function headers(step) {
  const answer=h('p',{class:'pw-note','aria-live':'polite'});
  const fields=step.fields;
  const rows=fields.map((f,i)=>{
    const before=f.before!=null;
    const title=f.changed?'Changed':before?'Same':'';
    return h('button',{type:'button',class:f.changed?'changed':'','data-compare':f.key,'aria-pressed':'false',onclick:()=>{
      const close=rows[i].getAttribute('aria-pressed')==='true';
      rows.forEach((r,j)=>r.setAttribute('aria-pressed',String(!close && i===j)));
      if(close){clear(answer);return;}
      rows[i].after(answer);
      clear(answer).append(h('b',{},f.key+'  /  '),f.why);
      answer.scrollIntoView({block:'nearest'});
    }},h('b',{},f.key),h('samp',{},f.changed?[h('span',{},f.before), ' → ', f.value]:f.value),
    before && h('small',{},title));
  });
  const hasPrior=fields.some(f=>f.before!=null);
  return h('div',{class:'pw-headers'},
    h('div',{class:'pw-table-head'},label(step.side==='DHCP'?(hasPrior?'Since last message':'This message'):hasPrior?'Across this device':'On this link'),
      h('small',{},'Select a field to explain it')),
    rows,answer);
}

export function walkButton(cap,host) {
  const steps=packetWalk(cap);
  if(!steps.length) return null;
  const title=cap.frames?.length?'Follow the exchange':'Follow the packet';
  return h('div',{class:'pw-start'},button('open',[icon('play',15),title],
    ()=>show(steps,title,cap,host),'small'),h('span',{},cap.previous?'Compare with the previous run':'Step through this recording'));
}

function show(steps,title,cap,host) {
  const view=h('section',{class:'pw-view'});
  const body=h('div',{class:'bd'},view);
  const foot=h('div',{class:'ft'});
  const picker=h('div',{class:'pw-picker',role:'group','aria-label':'Packet direction'});
  const card=h('div',{class:'card glass pw-card'},h('div',{class:'hd'},
    h('div',{class:'pw-heading'},h('h2',{},title),label('Paused  /  '+host)),
    h('samp',{class:'pw-command'},cap.cmd),picker),body,foot);
  const back=()=>ov.remove();
  const ov=overlay(card,{onClose:back,cls:'packet-tutor'});
  const groups=[...new Set(steps.map(s=>s.side))];
  const jump=groups.map(g=>button(g,g,()=>draw(steps.findIndex(s=>s.side===g)),'small'));
  const fail=steps.findIndex(s=>s.stop);
  const compare=steps.length;
  if(fail>=0)jump.push(button('stop','First stop',()=>draw(fail),'small'));
  jump.push(button('findings','Findings',()=>draw(compare),'small'));
  picker.append(...jump);
  const current=walkFindings(cap);
  function draw(index,focus=true) {
    const s=steps[index];
    jump.forEach(b=>{
      const key=b.dataset.packetStep;
      b.setAttribute('aria-pressed',String(key==='findings'?!s:key===s?.side));
    });
    clear(view);
    if(!s) {
      const help=cap.frames?.length?'These messages were seen on the client side. A relay can carry a separate conversation on a different network.':
        'This replay follows one probe from the command. The simulator can see across devices. A real capture at one port normally shows only the traffic visible there.';
      const last=steps.at(-1), first=steps[fail];
      addChildren(view,h('h3',{},cap.previous?'Compare the two runs':'What this recording proves'),
        cap.previous && findings('Previous run',cap.previous),findings('This run',current),
        h('p',{},(first || last).note),
        first && first!==last && h('p',{},last.note),
        h('p',{class:'pw-tip'},help+' Repeat the command as your next capture on this device to compare results.'));
    } else {
      const order=index-steps.findIndex(row=>row.side===s.side)+1;
      const total=steps.filter(row=>row.side===s.side).length;
      addChildren(view,h('div',{class:'pw-stage'},label(s.side+'  /  '+order+' of '+total),
        s.stop && h('span',{class:'pill bad'},'STOP')),
        h('h3',{},s.title),
        s.fields && wire(s),
        h('p',{class:'pw-explanation'},s.note),
        s.fields ? headers(s) :
          h('div',{class:'pw-path'},label('Recorded path'),
            h('p',{},s.side==='DHCP' ? steps.filter(r=>r.from).map(r=>r.title).join(' → '):
              [...steps.filter(r=>r.side===s.side && r.from).map(r=>r.from.dev+' → '),s.at])));
    }
    const next=steps[index+1];
    const nextLabel=next?(s.side!==next.side?'Follow reply':'Next'):'Findings';
    addChildren(clear(foot),button('close','Back to capture',back,'ghost'),
      index>0 && button('prev','Previous',()=>draw(index-1)),
      s?button('next',[nextLabel,icon('next',14)],()=>draw(index+1),'primary'):
        button('again','Replay',()=>draw(0),'primary'));
    body.scrollTop=0;
    if(focus) {
      const title=view.querySelector('h3');
      title.tabIndex=-1;
      title.focus({preventScroll:true});
    }
  }
  draw(0,false);
}
