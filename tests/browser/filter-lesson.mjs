import assert from 'node:assert/strict';
import { FILTER_LESSON as lab } from '../../src/content/filter-lesson.js';
import { returnOrder } from '../../src/content/filter-bench.js';
import { healthUrl } from '../../src/content/service-bench.js';
import { BENCH } from '../../src/content/bench.js';
import { runLessons,typed } from './service-lessons.mjs';
import { config,drawer,phone,page } from './workshop.mjs';

const check=(p,ok=true)=>drawer(p,'filter',async(c,act)=>{
  await act('policy');
  assert.equal(await c.locator('.fd-grid').count(),2);
  const note=await c.locator('.wp-note').innerText();
  assert.equal(note.includes('Scope matches'),ok,note);
});
const prepare=async(p,s)=>{
  if(s.id==='excess')await phone(p);
  if(['ports','blocked'].includes(s.id))await check(p,false);
};
const inspect=async(p,l,s,i)=>{
  if(i===s.commands.length-1 && ['restore','return'].includes(s.id))await check(p);
};
async function solve(p,l,s,fault) {
  if(s.id==='pair')return check(p);
  const site=s.fresh?.variant || 'P',v=BENCH[site],order=returnOrder(site);
  const show=()=>typed(p,'R1','show ipv6 access-list REPLIES');
  const v6=dev=>typed(p,dev,'curl -6 -i '+healthUrl(v));
  if(s.id==='excess'){await show();await v6('PC-A');return check(p,false);}
  const edit=(...cmd)=>config(p,'R1','ipv6 access-list REPLIES',...cmd);
  if(['ns','na','discovery'].includes(fault)){
    const cmds=[];
    if(fault!=='na')cmds.push('sequence 10 permit icmp any any nd-ns');
    if(fault!=='ns')cmds.push('sequence 11 permit icmp any any nd-na');
    await edit(...cmds);
  }else if(fault==='early')await edit('no sequence 15');
  else if(fault==='detached')await config(p,'R1','interface gi0/1','ipv6 traffic-filter REPLIES in');
  else await edit('no sequence 20','sequence 20 '+order.rule);
  await check(p);await show();await v6('PC-A');await v6('PC-B');await page(p,v);
}
export async function filterLesson(p,url){
  await runLessons(p,url,[lab],solve,inspect,prepare);
  console.log('PASS inbound ACL order, IPv6 discovery, return socket, controls and negative tests');
}
