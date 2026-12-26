import assert from 'node:assert/strict';
import { POWER_LESSON as lab } from '../../src/content/power-lesson.js';
import { powerPlan } from '../../src/content/power-bench.js';
import { runLessons,typed } from './service-lessons.mjs';
import { config,drawer,phone } from './workshop.mjs';

const tool=(p,...actions)=>drawer(p,'power',async(c,act)=>{
  for(const cmd of actions)await act(cmd);
  // In the guided case the printer is plugged in to provoke a trip.
  // In two possible final cases the same control takes it OFF the UPS.
  if(actions.at(-1)==='print')assert.match(await c.locator('.wp-note').innerText(),/Outlet changed/);
  if(actions.at(-2)==='print' && actions.at(-1)==='battery')assert.match(await c.locator('.wp-note').innerText(),/Overload/);
});
const read=p=>typed(p,'SW1','show power inline','show interfaces status');
const prepare=async(p,s)=>{if(s.id==='compare')await phone(p);};
const inspect=async(p,l,s,i)=>{
  if(s.id==='on' && i===s.commands.length-1)await tool(p,'mains');
};
async function solve(p,l,s,fault){
  if(s.id==='signals')return tool(p,'mains');
  if(s.id==='load')return tool(p,'screen','battery');
  if(s.id==='startup')return tool(p,'screen','print','battery');
  if(s.id==='safety')return tool(p,'print','battery','mains');
  if(s.id==='compare'){await read(p);return tool(p,'mains','battery');}
  const ports=powerPlan(s.fresh?.variant || 'P');
  const change=(id,cmd)=>config(p,'SW1','int '+ports[id].port,cmd);
  if(s.id==='correct' || fault==='staging')await change('PHONE','switchport access vlan 1');
  if(fault==='disabled')await change('PHONE','no shut');
  if(['dark','two'].includes(fault))await change('PHONE','power inline auto');
  if(['recorder','pair'].includes(fault))await change('REC','switchport access vlan 1');
  const outlets={overload:'print',runtime:'screen',mains:'doors',camera:'camera',switch:'switch',two:'screen',pair:'print'};
  const key=s.id==='correct'?'doors':outlets[fault];
  if(key==='print')await drawer(p,'power',async(c,act)=>{
    await act('battery');
    assert.match(await c.locator('.wp-note').innerText(),/Overload/);
  });
  if(key)await tool(p,key);
  await read(p);
  await tool(p,'mains','battery');
}

export async function powerLesson(p,url){
  await runLessons(p,url,[lab],solve,inspect,prepare);
  console.log('PASS powered ports, outlet controls, startup trip, reserve, two repairs and final acceptance');
}
