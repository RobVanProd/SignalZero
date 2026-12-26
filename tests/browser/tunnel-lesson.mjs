import assert from 'node:assert/strict';
import { TUNNEL_LESSON as lab } from '../../src/content/tunnel-lesson.js';
import { profile } from '../../src/content/tunnel-bench.js';
import { BENCH } from '../../src/content/bench.js';
import { runLessons,typed } from './service-lessons.mjs';
import { page,drawer,phone } from './workshop.mjs';

const action=(p,fields,ok)=>drawer(p,'tunnel',async(c,act)=>{
  if(fields){
    for(const [id,value] of Object.entries(fields)){
      if(id==='mss')await c.locator('#wp-mss').fill(String(value));
      else await c.locator('#wp-'+id).selectOption(value);
    }
    await act('apply');
  }
  await act('trial');
  assert.equal((await c.locator('.wp-note').innerText()).includes('meets the handoff'),ok);
});
const prepare=async(p,s)=>{
  if(s.id==='base')await action(p,null,true);
  if(s.id==='full')await action(p,{route:'0.0.0.0/0'},false);
  if(s.id==='split')await action(p,{route:profile('A').split},true);
  if(['name','small'].includes(s.id))await action(p,null,false);
  if(s.id==='compare')await phone(p);
};
async function solve(p,l,s){
  if(s.id==='segment')return action(p,{mss:1380},true);
  if(s.id==='compare'){
    await typed(p,'R1','show ip route');
    await typed(p,'PC-A','ipconfig /all');
    return action(p,null,false);
  }
  const site=s.fresh?.variant || 'P',v=BENCH[site],order=profile(site);
  await action(p,{route:order.expected,peer:order.office,dns:order.dns,mss:order.max-5},true);
  await typed(p,'R1','show ip route');
  const echo=n=>'ping -4 -n 1 -f -l '+n+' '+v.SRV;
  await typed(p,'PC-A',echo(order.payload),echo(order.payload+1));
  await page(p,v);
}
export async function tunnelLesson(p,url){
  await runLessons(p,url,[lab],solve,undefined,prepare);
  console.log('PASS private DNS, split and full public exits, echo boundary, TCP overhead and new supplier');
}
