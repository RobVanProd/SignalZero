import assert from 'node:assert/strict';
import { POWER_LESSON as lab,powerProof } from '../../src/content/power-lesson.js';
import { changePlant } from '../../src/game/plant.js';
import { powerPlan,serviceDrill,supply } from '../../src/content/power-bench.js';
import { cli,config,casesAtSites,instructions } from '../workshop.mjs';

const read=r=>cli(r,'SW1','sh power inline','sh int status');
const live=r=>serviceDrill(r.eng);
const cut=r=>serviceDrill(r.eng,true);
const check=r=>{read(r);live(r);cut(r);};
const move=(r,...keys)=>keys.forEach(k=>assert.ok(changePlant(r.eng,k)));
const edit=(r,id,cmd)=>config(r,'SW1','interface '+powerPlan(r.variant)[id].port,cmd);

instructions(lab,{
  after(r,id){
    switch(id){
      case 'signals':case 'on':assert.ok(live(r).ok);break;
      case 'off':assert.equal(supply(r.eng).watts,0);break;
      case 'load':move(r,'screen');assert.equal(cut(r).minutes,27);break;
      case 'startup':move(r,'screen','print');assert.equal(cut(r).supported,false);assert.ok(live(r).ok);break;
      case 'safety':move(r,'print');assert.ok(cut(r).ok);assert.ok(live(r).ok);break;
      case 'compare':check(r);assert.equal(supply(r.eng).watts,7);assert.equal(live(r).voice,false);break;
      case 'correct':move(r,'doors');edit(r,'PHONE','switchport access vlan 1');check(r);break;
    }
  },
});

casesAtSites(lab,(r,fault)=>{
  check(r);
  assert.equal(r.isDone(),false);
  const e=cut(r);
  assert.equal(r.eng.s.devices.SW1.powered!==false,true);
  assert.ok(['PHONE','DOOR','REC'].every(id=>r.eng.s.devices[id].powered!==false));
  assert.equal(e.ok,false);
  if(fault==='overload')assert.ok(!e.supported && !e.voice && !e.video && !e.door && live(r).ok);
  if(fault==='runtime')assert.ok(e.supported && e.minutes<30 && e.voice && e.video && e.door);
  if(fault==='mains')assert.ok(e.voice && e.video && !e.door && live(r).ok);
  if(fault==='switch')assert.ok(e.supported && !e.voice && !e.video && !e.door);
  if(fault==='disabled')edit(r,'PHONE','no shutdown');
  if(['dark','two'].includes(fault))edit(r,'PHONE','power inline auto');
  if(fault==='staging')edit(r,'PHONE','switchport access vlan 1');
  if(['recorder','pair'].includes(fault))edit(r,'REC','switchport access vlan 1');
  if(['two','pair'].includes(fault)){
    assert.ok(live(r).ok);
    assert.equal(cut(r).ok,false);
    assert.equal(r.isDone(),false);
  }
  const outlets={overload:'print',runtime:'screen',mains:'doors',camera:'camera',switch:'switch',two:'screen',pair:'print'};
  if(outlets[fault])move(r,outlets[fault]);
  assert.ok(powerProof(r.ctx()).every(t=>t.state==='stale'));
  if(fault==='camera')move(r,'clock'); // also acceptable, 117 W
  check(r);
});
