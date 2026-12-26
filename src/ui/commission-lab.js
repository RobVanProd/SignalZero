import { h } from './dom.js';
import { grid,tag,buttons } from './field-instruments.js';
import { workshop,instrumentButton } from './workshop.js';
import { connectDesks,inspection,interfaceFor,matchesStartup } from '../content/commission-bench.js';
import { fmtIp } from '../engine/ipv4.js';

const marker=(ok,on,off)=>h('span',{class:ok?'pass':'miss'},ok?on:off);
function lead(eng,i){
  const port=eng.s.devices.SW1.ports['Gi0/'+i],s=interfaceFor(eng,i===1);
  return h('div',{class:'wp-desk'},
    tag(i===1?'PC-A  /  Staff':'PC-B  /  Visitors'),
    h('samp',{},'SW1  '+port.name),
    h('span',{},port.mode==='access'?'Access VLAN '+port.accessVlan:'Trunk'),
    h('samp',{},s?'R1  '+s.name:'No gateway port'),
    h('span',{},s?.vlan?'Tag '+s.vlan:'No tag'),
    h('b',{},s?.ip?fmtIp(s.ip.addr)+'/'+s.ip.len:'No address'));
}

export function commissionLab(bench) {
  const {eng}=bench.run;
  return workshop(bench,{
    title:'Installation board',subtitle:'Installer  /  Local review',cls:'commission-lab',
    message:'This review covers the local build. Check the branch and the desks separately.',
    paint(act){
      const held=!!eng.s.install.leads,items=inspection(eng);
      const open=items.every(([,ok])=>ok);
      return [
        h('div',{class:'wp-crew'},h('b',{'data-crew':'',tabindex:-1},held?'Desk leads held':'Both desk leads connected'),
          held && buttons(instrumentButton(act,'release','Connect desks',true))),
        h('div',{class:'wp-desks'},lead(eng,1),lead(eng,2)),
        grid(['Local work','Inspection'],items.map(([name,ok])=>[name,marker(ok,'Met','Review')])),
        h('p',{},open?'Both desk networks meet the local plan.':
          'Compare any row marked Review with the site plan. The installer holds loose leads until every local item passes.'),
        grid(['Device','Startup copy'],['SW1','R1','R2'].map(id=>[id,marker(matchesStartup(eng,id),'Matches','Changes pending')])),
        h('p',{},'A matching startup copy tells you what a device will load. Prove that it works before saving.'),
      ];
    },
    act(){
      const ok=connectDesks(eng);
      return {ok,text:ok?'Both desks connected. Renew PC-A and test from both sides.':'Leads held. Check the local installation first.',focus:ok?'[data-crew]':null};
    },
  });
}
