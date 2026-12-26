import assert from 'node:assert/strict';
import { LIGHT_LESSON as lab } from '../../src/content/light-lesson.js';
import { BENCH } from '../../src/content/bench.js';
import { TRANSIT } from '../../src/content/network-bench.js';
import { fmtMask } from '../../src/engine/ipv4.js';
import { runLessons,typed } from './service-lessons.mjs';
import { config,page,drawer,phone } from './workshop.mjs';

const tool=(p,f)=>drawer(p,'light',f);
const both=async p=>{
  for(const id of ['R1','R2'])await typed(p,id,'sh ip int br');
};
async function prepare(p,s) {
  if(s.id==='black')await tool(p,async(c,act)=>{assert.ok(await c.locator('#pl-rack').isDisabled());await act('meter');});
  if(s.id==='marginal')await tool(p,async(c,act)=>{
    await act('crossed');await act('meter');
    assert.match(await c.locator('.wp-note').innerText(),/2.1 dB/);
  });
  if(s.id==='locate')await phone(p);
}

async function solve(p,l,s,fault){
  if(s.id==='calculate')return tool(p,async(c,act)=>{
    await c.locator('#pl-level').fill('-9.9');
    await c.locator('#pl-margin').fill('-28.9');
    await act('calculate');
    assert.match(await c.locator('.wp-note').innerText(),/Subtracting/);
    await c.locator('#pl-margin').fill('9.1');await act('calculate');
    assert.match(await c.locator('.wp-note').innerText(),/Correct/);
  });
  if(s.id==='normal')return tool(p,async(c,act)=>{
    await act('meter');await c.locator('#pl-rack').selectOption('SX');await act('meter');
    assert.match(await c.locator('.wp-note').innerText(),/No signal/);
    await c.locator('#pl-rack').selectOption('LX');await act('meter');
  });
  if(s.id==='locate')return tool(p,async(c,act)=>{
    await act('trace');await act('clean');
    assert.match(await c.locator('.wp-note').innerText(),/passed/);
    await c.locator('#pl-visit').selectOption('30');await act('clean');await act('trace');await act('meter');
  });
  if(s.id==='single'){
    await tool(p,async(c,act)=>act('meter'));return both(p);
  }
  const site=s.fresh?.variant || 'P',v=BENCH[site];
  if(fault==='disabled')await config(p,'R1','int g0/1','no shut');
  if(fault==='return-route')await config(p,'R2','ip route '+v.lan.net+' '+fmtMask(v.lan.len)+' '+TRANSIT[site].r1);
  await tool(p,async(c,act)=>{
    if(s.id==='complement')await c.locator('#pl-carrier').selectOption('D');
    if(fault==='reach')await c.locator('#pl-rack').selectOption('LX');
    if(fault==='remote')await c.locator('#pl-carrier').selectOption('LX');
    if(fault==='cross')await act('crossed');
    if(fault==='dust'){await act('trace');await c.locator('#pl-visit').selectOption('30');await act('clean');}
    if(['wrong-end','strands'].includes(fault))await c.locator('#pl-rack').selectOption('U');
    await act('meter');
  });
  await both(p);
  await page(p,v);
}

export async function lightLesson(p,url){
  await runLessons(p,url,[lab],solve,undefined,prepare);
  console.log('PASS receiver math, module swap, polarity, 30 m connector trace, single strand and handoff');
}
