// Extra instruments share the bench clock, save boundary and acceptance list.
import { h,clear,overlay } from './dom.js';
import { lightLab } from './light-lab.js';
import { powerLab } from './power-lab.js';
import { monitorLab } from './monitor-lab.js';
import { qualityLab } from './quality-lab.js';
import { identityLab } from './identity-lab.js';
import { filterLab } from './filter-lab.js';
import { tunnelLab } from './tunnel-lab.js';
import { commissionLab } from './commission-lab.js';
import { compareSockets } from '../content/translation-bench.js';

const tag=t=>h('div',{class:'eyebrow'},t);
function portLedger(bench){
  const {run}=bench,{v,eng}=run;
  const readings=h('div',{class:'pt-pairs','aria-live':'polite'});
  const note=h('p',{class:'pt-caption'});
  const last=run.ctx().events.findLast(e=>e.type==='socket-pair');
  function show(e) {
    const stale=e?.changeSeq!==eng.s.changeSeq;
    const slots=e?.calls || ['PC-A','PC-B'].map(host=>({host,inside:v[host]+':'+v.sport}));
    clear(readings).append(...slots.map(t=>h('div',{class:'pt-chain'},
      h('div',{},tag(t.host+'  /  Inside local'),h('samp',{},t.inside)),
      h('span',{'aria-hidden':'true'},'→'),
      h('div',{},tag('Source at SRV'),h('samp',{},e?t.external || 'No request':'Awaiting test')),
      h('span',{'aria-hidden':'true'},'→'),
      h('div',{},tag('TCP reply'),h('b',{class:!e?'':t.ok?'pass':'miss'},!e?'Awaiting test':
        t.ok?'Received · '+t.host:'Stopped · '+t.at)))));
    note.textContent=!e?'The test uses the service address directly. No name lookup is involved.':
      stale?'These results predate a change. Send the pair again for a new reading.':
      e.ok?'Both replies arrived. Compare the two private sockets with the two source sockets at SRV. The page still needs its own test.':
      'Compare the last place reached in each transaction. A request can get through even when the reply has no path back.';
  }
  const send=()=>{
    const e=compareSockets(eng);
    run.log('lab-ports',{lesson:run.lesson.id,step:run.step.id,ok:e.ok});
    show(e);
    bench.remember();
  };
  const close=()=>bench.closeWorksheet();
  const card=h('div',{class:'card glass pt-ledger'},
    h('div',{class:'hd'},tag('R1  /  Public handoff  /  '+v.name),h('h2',{},'Port ledger')),
    h('div',{class:'bd'},
      h('p',{},'Open two TCP connections to ',h('b',{},v.SRV+':443'),'. Both PCs use source port ',h('b',{},v.sport),
        '. The first mapping stays active while the second client connects.'),
      readings,note,
      h('button',{type:'button',class:'btn primary','data-pat':'pair',onclick:send},'Send the pair'),
      h('details',{},h('summary',{},'Reading a translation row'),
        h('p',{},'Inside local is the original client socket. Inside global is the socket used to represent it outside. Match the two using the router table. Both outside columns describe the supplier in this example. The outside server is never translated.'),
        h('p',{},'R1 removes a closed TCP row after 60 seconds. Run another pair to refresh it. The last measurements above are a record of that test.'))),
    h('div',{class:'ft'},h('button',{type:'button',class:'btn small','data-pat':'back',onclick:close},'Back to lesson')));
  show(last);
  return overlay(card,{cls:'pt-ov',onClose:close});
}

const instruments={
  commission:['Installation board',commissionLab],
  tunnel:['Remote gateway',tunnelLab],
  filter:['Policy test',filterLab],
  identity:['Access desk',identityLab],
  quality:['Call test',qualityLab],
  monitor:['Monitoring desk',monitorLab],
  power:['Transfer panel',powerLab],
  light:['Light meter',lightLab],
  translation:['Port ledger',portLedger],
};

export function practiceTool(bench) {
  const id=bench.lesson.service;
  const tool=instruments[id];
  if(!tool)return null;
  return h('button',{type:'button',class:'btn small bn-tool','data-tool':id,onclick:()=>{
    bench.pause();
    bench.worksheet=tool[1](bench);
  }},tool[0]);
}
