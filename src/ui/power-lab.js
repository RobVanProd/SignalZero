import { h } from './dom.js';
import { outlets } from './plant.js';
import { workshop } from './workshop.js';
import { button,buttons,grid,tag } from './field-instruments.js';
import { changePlant } from '../game/plant.js';
import { serviceDrill,supply } from '../content/power-bench.js';

const result=(r,key)=>!r?'—':r[key]?'Replied':'No reply';
const runtime=r=>!r?'—':!r.supported?'Overload':r.minutes+' min';
export function powerLab(bench) {
  const {eng,step}=bench.run,p=eng.s.plant;
  const editable=['load','startup','safety','correct','transfer'].includes(step.id);
  return workshop(bench,{
    title:'Transfer panel',subtitle:'Equipment room  /  UPS 60 Wh',cls:'pl power-lab',
    message:editable?'Keep at least 30 minutes under load.':'Readings only. Use SW1 for port changes.',
    paint(act){
      const {port,watts,link}=supply(eng);
      const {mains:a,battery:b}=p.readings;
      const label=r=>!r?'Awaiting test':r.changeSeq===eng.s.changeSeq?'Current':'Retest';
      return [
        h('div',{class:'pl-power'},tag('Phone  /  SW1 '+port),
          h('div',{class:'pl-path'},h('b',{},'SW1'),h('samp',{class:watts?'ok':'bad'},watts+' W →'),
            h('b',{},'PHONE'),h('samp',{class:link?'ok':'bad'},'Link '+(link?'up':'down')))),
        buttons(button('Check live services',()=>act('mains'),'small',{'data-pl':'mains'}),
          button('Cut mains on a copy',()=>act('battery'),'small primary',{'data-pl':'battery'})),
        grid(['Test','Live','Battery copy'],[
          ['Sample',label(a),label(b)],
          ['Phone · SIP',result(a,'voice'),result(b,'voice')],
          ['Recorder · RTSP',result(a,'video'),result(b,'video')],
          ['Door · ICMP',result(a,'door'),result(b,'door')],
          ['Reserve','—',runtime(b)],
        ]),
        h('p',{class:'fd-sub'},'Check a reply on UDP 5060, a TCP connection to port 554 and a controller ping. Only the copy loses mains. The rack powers the switch, recorder and door controller. The phone takes power from the switch.'),
        editable && outlets(eng,p,act),
        editable && p.previous && buttons(button('Undo last change',()=>act('undo'),'small ghost',{'data-pl':'undo'})),
      ];
    },
    act(key){
      if(key==='mains'||key==='battery'){
        const e=serviceDrill(eng,key==='battery');
        const text=[e.battery?runtime(e):'Live', e.voice?'Phone up':'No phone',e.video?'Recorder up':'No recorder',
          e.door?'Door up':'No door'].join(' · ');
        return {ok:e.ok,text};
      }
      if(editable && changePlant(eng,key))return 'Outlet changed. Repeat both tests for this assignment.';
    },
  });
}
