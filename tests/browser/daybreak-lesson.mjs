import assert from 'node:assert/strict';
import { DAYBREAK_LESSON as L } from '../../src/content/daybreak-lesson.js';
import { DAYBREAK_CASES, ARRIVALS } from '../../src/content/daybreak-cases.js';
import { repairIPv6 } from '../../src/content/dual-lesson.js';
import { examplePlan } from '../../src/content/recovery-bench.js';
import { BENCH } from '../../src/content/bench.js';
import { serviceName } from '../../src/content/service-bench.js';
import { runLessons, tab, typed } from './service-lessons.mjs';
import { meet } from './radio-lesson.mjs';
import { drill } from './recovery-lesson.mjs';

const stops=['desk','wall','dispatch','street'];
const settings={name:{ssid:'HMN-Clinic'},profile:{mode:'WPA2/WPA3'},overlap:{width:40},weak:{power:14},spill:{power:14}};
async function prepare(p,s) {
  if(s.id==='control')await meet(p,{},['desk']);
  if(s.id==='associate')await meet(p,settings.name,['desk']);
  if(s.id==='outage')await drill(p,s,{},['region']);
  if(s.id==='signoff'){
    await drill(p,s,{interval:5});
    await meet(p,{},['desk']);
  }
}
async function solve(p,_,s,id) {
  if(s.support==='guided')return;
  const site=s.fresh.variant,f=DAYBREAK_CASES[id] || ARRIVALS[id];
  const addr=' -i https://'+serviceName(BENCH[site])+'/intake';
  const requests=dev=>typed(p,dev,'curl -4'+addr,'curl -6'+addr);
  if(s.id==='transfer')await p.setViewportSize({width:360,height:760});
  await requests('PC-B');
  await meet(p,{},stops);
  await tab(p,'lesson');
  const list=p.locator('.bn-proof');
  assert.equal(await list.locator('li').count(),14);
  assert.ok(await list.locator('.is-fail').count()>=2);
  await meet(p,settings[f.radio]);
  await typed(p,'R1',...repairIPv6(site,f.v6).map(x=>x.text));
  await drill(p,s,examplePlan(site));
  assert.equal(await list.locator('.is-pass').count(),5);
  assert.equal(await list.locator('.is-stale').count(),6);
  await meet(p,{},stops);
  await typed(p,'PC-A','netsh wlan show interfaces');
  await requests('PC-A');
  assert.equal(await list.locator('.is-pass').count(),12);
  await requests('PC-B');
  assert.match(await p.locator('.bn-learned').textContent(),/wired desk got an HTTP response/);
}
export async function daybreakLesson(p,url) {
  await runLessons(p,url,[L],solve,undefined,prepare,async(p,l,result)=>{
    assert.ok(result.diagnosisRight && result.firstSolo);
    assert.match(await p.locator('.bn-rounds').textContent(),/all three causes/);
  });
  console.log('PASS final handover · wired control, separate families, radio, loss drills and a solo clinic on mobile');
}
