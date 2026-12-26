import assert from 'node:assert/strict';
import { QUALITY_LESSON as lab } from '../../src/content/quality-lesson.js';
import { BENCH } from '../../src/content/bench.js';
import { circuit } from '../../src/content/quality-bench.js';
import { runLessons,typed } from './service-lessons.mjs';
import { config,drawer,phone,page } from './workshop.mjs';

const measure=(p,cap,group='K')=>drawer(p,'quality',async(c,act)=>{
  if(cap){
    await c.locator('#wp-shaper').selectOption(group);
    await c.locator('#wp-ceiling').fill(String(cap));
    await act('apply');
  }
  await act('quiet');
  await act('busy');
  const rows=await c.locator('.fd-grid').first().innerText();
  assert.match(rows,/Current\s+Current/);
  if(cap===400)assert.match(rows,/600 s/);
  if(cap===1000)assert.match(rows,/-180 Mb\/s/);
  if(cap===517)assert.match(rows,/183 Mb\/s/);
});
const prepare=async(p,s)=>{
  if(s.id==='errors')await phone(p);
};
const inspect=async(p,l,s,i)=>{
  if(i===s.commands.length-1)await measure(p);
};
async function solve(p,l,s,fault) {
  if(s.id==='flood')return measure(p,1000);
  if(s.id==='throttle')return measure(p,400);
  if(s.id==='budget')return measure(p,517);
  const site=s.fresh?.variant || 'P',c=circuit(site);
  const read=()=>typed(p,'SW1','show interfaces '+c.port);
  if(s.id==='separate'){await read();return measure(p);}
  if(s.id==='dual' || ['both','mismatch'].includes(fault))
    await config(p,'SW1','int '+c.port,'speed auto','duplex auto');
  await measure(p,c.upper,c.copyId);
  await read();
  await page(p,BENCH[site],c.other);
}
export async function qualityLesson(p,url){
  await runLessons(p,url,[lab],solve,inspect,prepare);
  console.log('PASS call comparison, CRC errors, shaping and file deadlines under two different demand profiles');
}
