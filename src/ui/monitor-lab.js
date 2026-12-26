import { h } from './dom.js';
import { workshop,settingsPanel,instrumentButton } from './workshop.js';
import { grid,tag,buttons } from './field-instruments.js';
import { opsTest,configureOps } from '../game/operations.js';
import { LEVELS,COUNTERS,POLL,CIRCUIT } from '../engine/operations.js';

const manager=[
  ['port','Agent destination',[161,162],'UDP'],
  ['counter','Octet counter',COUNTERS],
  ['threshold','Alert at 85% of the circuit',{required:true,min:1,max:1000},'Mb/s'],
];

export function monitorLab(bench){
  const {eng,step}=bench.run,o=eng.s.ops;
  const timing=!['rate','short','compare','manager'].includes(step.id);
  const counters=['rate','short','compare','manager','transfer'].includes(step.id);
  return workshop(bench,{
    title:'Monitoring desk',subtitle:'SRV  /  R1 Gi0/1  /  '+CIRCUIT+' Mb/s',cls:'pl monitor-lab',
    message:'Tests use the live configuration. Compare the sender with the receiver.',
    paint(act){
      const button=(key,label)=>instrumentButton(act,key,label);
      const result=key=>{
        const r=o.readings[key];
        return !r?'Awaiting test':(r.changeSeq===eng.s.changeSeq?'':'Retest · ')+r.value;
      };
      const section=(label,content)=>h('div',{class:'wp-block'},tag(label),content);
      const ntp=section('01  /  Clock and collector',[
        h('p',{},'R1 sends an event stamp and a severity series. SRV keeps only what it receives. Check its journal for the same marker ID.'),
        buttons(button('marker','Send time marker'),button('series','Send levels 4, 5, 6')),
        grid(['Test','At SRV'],[['UTC',result('marker')],['Syslog',result('series')]]),
        h('div',{class:'op-levels'},LEVELS.map((name,i)=>h('div',{class:i<=eng.s.devices.R1.ops.level?'on':''},h('b',{},i),h('span',{},name),h('samp',{},i<=eng.s.devices.R1.ops.level?'Send':'Local')))),
        h('p',{class:'fd-sub'},'Highlighted levels are allowed by the trap setting on R1. Receipt also depends on the configured host and route.'),
      ]);
      const input=h('input',{id:'wp-rate',type:'number',inputmode:'numeric',required:true,min:0,max:1000});
      const snmp=section('02  /  Simple Network Management Protocol (SNMP)',[
        h('p',{},'SRV asks R1 for a counter twice, '+POLL+' seconds apart. R1 can also notify SRV independently. The managed circuit is '+CIRCUIT+' Mb/s.'),
        settingsPanel(o,manager,act),
        buttons(button('poll','Poll twice'),button('trap','Send test trap')),
        grid(['Test','At SRV'],[['Counter',result('poll')],['Trap',result('trap')],['Rate',result('file')]]),
        h('form',{class:'wp-numbers',onsubmit:e=>{e.preventDefault();act('file',Number(input.value));}},
          h('label',{},'Measured output (Mb/s)',input),
          h('button',{type:'submit',class:'btn primary small','data-pl':'file'},'File rate')),
        h('details',{},h('summary',{},'Converting octets to Mb/s'),
          h('p',{},'Use the same outgoing counter twice. Subtract the earlier reading, multiply by 8 bits per octet, divide by 60 seconds, then by 1,000,000. Multiple wraps of a short counter can hide whole blocks of data.')),
      ]);
      return [timing && ntp,counters && snmp];
    },
    act(key,input){
      if(key==='apply')return configureOps(eng,input)?'Manager updated. Repeat any earlier checks.':'The manager is already using those settings.';
      const e=opsTest(eng,key,input);
      return {ok:e.ok,text:e.value};
    },
  });
}
