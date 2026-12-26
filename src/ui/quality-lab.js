import { h } from './dom.js';
import { workshop,settingsPanel,instrumentButton } from './workshop.js';
import { grid,tag,buttons } from './field-instruments.js';
import { callTrial,circuit } from '../content/quality-bench.js';
import { configureOps } from '../game/operations.js';
import { traffic,CIRCUIT } from '../engine/operations.js';

const number=n=>n.toFixed(1);
function results(eng) {
  const {quiet:a,busy:b}=eng.s.ops.readings;
  function row(label,reading){
    return [label,...[a,b].map(m=>m ? reading(m) : '—')];
  }
  return grid(['Trial','Paused','Copying'],[
    row('Sample',r=>r.changeSeq===eng.s.changeSeq?'Current':'Retest'),
    row('Voice · MOS',r=>number(r.metrics.mos)),
    row('Round trip',r=>number(r.metrics.latency)+' ms'),
    row('Jitter',r=>number(r.metrics.jitter)+' ms'),
    row('Loss',r=>number(r.metrics.loss)+'%'),
    row('New CRC errors',r=>r.crc),
    row('Offered',r=>r.output+' Mb/s'),
    row('Spare',r=>r.spare+' Mb/s'),
    row('Copy',r=>r.seconds?r.seconds+' s':'Paused'),
    row('Clinical rates',r=>r.protectedFlows?'Intact':'Limited'),
  ]);
}

function lanes(o){
  const {rows,output}=traffic(o);
  const used=label=>h('div',{class:'wp-load'},h('span',{},label),
    h('div',{},rows.map(row=>h('i',{title:row.to,class:'wp-group-'+row.id,style:{width:row.rate/12+'%'}},row.id)),
      h('b',{'aria-hidden':true})),h('samp',{},output+' Mb/s'));
  return h('div',{class:'wp-block'},tag('Flow export  /  60 s  /  Before shaping'),
    grid(['ID','To','Offered','Sent to queue'],rows.map(r=>[r.id,r.to,(r.bytes/1e9).toFixed(2)+' GB',r.rate+' Mb/s'])),
    used('Load'),h('p',{class:'fd-sub'},'The line in the bar marks the '+CIRCUIT+' Mb/s contract. Demand beyond that point queues or drops. The scheduler can pace one group at a time.'));
}
export function qualityLab(bench){
  const {eng,step}=bench.run,o=eng.s.ops,c=circuit(eng.s.bench);
  const editable=!['first','errors','restore','separate'].includes(step.id);
  const fields=[
    ['shaper','Limit one group',o.groups.map(g=>[g.id,g.id+' · '+g.to])],
    ['ceiling','Maximum rate',{min:1,max:1000,required:true},'Mb/s'],
  ];
  return workshop(bench,{
    title:'Call test',subtitle:c.voice+'  /  SW1 '+c.port+'  /  Voice under load',cls:'quality-lab',
    message:'Each trial measures the same link on a fresh copy for 10 seconds.',
    paint(act){
      return [
        buttons(instrumentButton(act,'quiet','Pause archive and call'),instrumentButton(act,'busy','Run copy and call',true)),
        results(eng),
        h('details',{},h('summary',{},'What the measurements mean'),
          h('p',{},'MOS estimates perceived voice quality. Aim for at least 4 out of 5. Round trip measures the delay there and back. Jitter measures variation in delay. Loss is the estimated fraction of exchanges lost.'),
          h('p',{},'New CRC errors count damaged frames at the local switch port during a 10-second trial. Compare the two columns. A negative spare value means the queue is offered more than the circuit can carry.')),
        lanes(o),
        editable && settingsPanel(o,fields,act),
        h('p',{class:'fd-sub'},'Keep '+c.reserve+' Mb/s free, both clinical groups untouched and the '+c.fileGB+' GB copy within '+c.deadline+' seconds. One decimal GB is 8,000 megabits.'),
      ];
    },
    act(key,input){
      if(key==='apply')return configureOps(eng,input)?'New limit applied. Repeat both calls.':'No change to the scheduler.';
      const r=callTrial(eng,key==='busy');
      return {ok:r.ok,text:'MOS '+number(r.metrics.mos)+' · '+r.crc+' new CRC · '+r.spare+' Mb/s spare'+
        (r.busy?' · '+r.seconds+' s to copy':'')};
    },
  });
}
