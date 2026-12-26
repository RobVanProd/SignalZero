import assert from 'node:assert/strict';
import { RADIO_LESSON } from '../../src/content/radio-lesson.js';
import { BENCH } from '../../src/content/bench.js';
import { healthUrl } from '../../src/content/service-bench.js';
import { runLessons, tab, typed } from './service-lessons.mjs';

const press = (p,key)=>p.locator('[data-air="'+key+'"]').click();
const select = (p,key,val)=>p.locator('#air-'+key).selectOption(String(val));
const survey = ['desk','wall','dispatch','street'];
export async function meet(p,edits={},measure=[],plot=false) {
  await tab(p,'lesson');
  await p.locator('.bn-survey').click();
  const card=p.locator('.rl-window');
  await card.waitFor();
  for(const [key,val] of Object.entries(edits)) await select(p,key,val);
  if (Object.keys(edits).length) {
    assert.ok(await card.locator('[data-air=desk]').isDisabled());
    await press(p,'apply');
    assert.ok(await card.locator('[data-air=desk]').evaluate(el=>document.activeElement===el));
  }
  for(const stop of measure) await press(p,stop);
  if(plot){
    await card.locator('.rl-plot summary').click();
    assert.ok(await card.locator('.wl-floor svg').isVisible());
    await select(p,'channel',6);
    await select(p,'width',80);
    assert.ok(await card.locator('[data-air=apply]').isDisabled());
    await press(p,'discard');
  }
  const bad=await card.locator('.bd,.ft,.rl-body,.rl-settings,.wl-band,.rl-row').evaluateAll(els=>els.filter(x=>x.scrollWidth>x.clientWidth+2).map(x=>x.className));
  assert.deepEqual(bad,[]);
  await press(p,'back');
}
async function prepare(p,s) {
  if(s.id==='disconnect') await meet(p,{mode:'WPA3'});
  if(s.id==='restore') await meet(p,{mode:'WPA2/WPA3'});
  if(s.id==='share') await meet(p,{},['desk']);
  if(s.id==='narrow') await meet(p,{channel:6},['desk']);
  if(s.id==='width') await meet(p,{},['desk']);
  if(s.id==='clear') await meet(p,{width:40},['desk']);
  if(s.id==='edge') {
    await p.setViewportSize({width:360,height:760});
    await meet(p,{},['wall','dispatch'],true);
  }
  if(s.id==='loud') await meet(p,{power:22},['dispatch','street']);
}
async function solve(p,_,s,fault) {
  if (s.support==='guided') return; // The two sensor exercises finish on their last reading.
  const v=BENCH[s.fresh?.variant || 'P'];
  const url='curl -i '+healthUrl(v);
  const tests=async()=>{
    await typed(p,'PC-A','netsh wlan show interfaces',url);
    await typed(p,'PC-B',url);
  };
  if (s.id==='shared') {
    await tests();
    await typed(p,'SRV','systemctl status named');
    return;
  }
  if(s.id==='transfer') {
    await meet(p,{},survey);
    await tests();
    assert.ok(await p.locator('.bn-proof .is-fail').count());
  }
  const fixes = {balance:{power:14},weak:{power:14},spill:{power:14},name:{ssid:'HMN-Clinic'},
    profile:{mode:'WPA2/WPA3'},overlap:{width:40}};
  if(fault==='dns-off' || s.id==='service') await typed(p,'SRV','systemctl start named');
  await meet(p,fixes[s.id]||fixes[fault],survey);
  if (s.id==='transfer') assert.equal(await p.locator('.bn-proof .is-stale').count(),3);
  await tests();
}

export async function radioLesson(p,url) {
  await runLessons(p,url,[RADIO_LESSON],solve,undefined,prepare);
  console.log('PASS wireless desk, two-way survey, shared DNS outage, unassisted new floor and mobile controls');
}
