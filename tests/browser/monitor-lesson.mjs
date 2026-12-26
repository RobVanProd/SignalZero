import assert from 'node:assert/strict';
import { MONITOR_LESSON as lab } from '../../src/content/monitor-lesson.js';
import { pastServer } from '../../src/content/monitor-bench.js';
import { BENCH } from '../../src/content/bench.js';
import { TRANSIT } from '../../src/content/network-bench.js';
import { fmtMask } from '../../src/engine/ipv4.js';
import { runLessons,typed } from './service-lessons.mjs';
import { config,drawer,phone,page } from './workshop.mjs';

const use=(p,...commands)=>drawer(p,'monitor',async(c,act)=>{
  for(const key of commands){
    if(key==='apply'){
      await c.locator('#wp-port').selectOption('161');
      await c.locator('#wp-counter').selectOption('ifHCOutOctets');
      await c.locator('#wp-threshold').fill('765');
    }
    if(key==='file'){
      const samples=await c.locator('.fd-grid').last().innerText();
      const [_,a,b]=samples.match(/(\d+) → (\d+) octets/) || [];
      assert.ok(a && b,samples);
      await c.locator('#wp-rate').fill(String((b-a)*8/60e6));
      assert.equal(await c.locator('#wp-rate').evaluate(e=>e.validationMessage),'',samples);
    }
    await act(key);
    if(key==='file')assert.match(await c.locator('.wp-note').innerText(),/Mb\/s ·/);
  }
});
const prepare=async(p,s)=>{
  if(['base','offset'].includes(s.id))await use(p,'marker');
  if(s.id==='series' || s.id==='filter')await use(p,'series');
  if(s.id==='rate')await use(p,'poll','trap','file');
  if(s.id==='short')await phone(p);
  if(s.id==='manager')await use(p,'apply','poll','trap','file');
};
const inspect=async (p,l,s,i)=>{
  if(s.commands[i].text!=='end')return;
  if(s.id==='sync')await use(p,'marker');
  if(s.id==='filter')await use(p,'series');
};
async function solve(p,l,s,fault){
  if(s.id==='short')return use(p,'poll','apply','poll');
  if(s.id==='compare')return use(p,'poll','trap');
  if(s.id==='manager')return typed(p,'R1','show interfaces Gi0/1');
  const site=s.fresh.variant,v=BENCH[site],old=pastServer(site),t=TRANSIT[site];
  const set=(...lines)=>config(p,'R1',...lines);
  if(['time','both'].includes(fault))await set('no ntp server '+old,'ntp server '+v.SRV);
  if(fault==='collector')await set('no logging host '+old,'logging host '+v.SRV);
  if(['severe','verbose'].includes(fault))await set('logging trap 5');
  if(fault==='return-route')await config(p,'R2','ip route '+v.lan.net+' '+fmtMask(v.lan.len)+' '+t.r1);
  if(fault==='no-default')await set('ip route 0.0.0.0 0.0.0.0 '+t.r2);
  await use(p,'apply','marker','series','poll','trap','file');
  await typed(p,'SRV','journalctl -u rsyslog');
  await page(p,v);
}

export async function monitorLesson(p,url){
  await runLessons(p,url,[lab],solve,inspect,prepare);
  console.log('PASS time markers, receiving journal, severity, counter width and calculated alert rate');
}
