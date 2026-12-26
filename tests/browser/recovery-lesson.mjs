import assert from 'node:assert/strict';
import { RECOVERY_LESSON } from '../../src/content/recovery-lesson.js';
import { RECOVERY_TESTS,examplePlan } from '../../src/content/recovery-bench.js';
import { BENCH } from '../../src/content/bench.js';
import { serviceName } from '../../src/content/service-bench.js';
import { runLessons, tab, typed } from './service-lessons.mjs';

const edits={live:{probe:'/live'},ready:{probe:'/ready'},catalog:{catalog:'No route'},
  connect:{catalog:'Private route'},balance:{east:3,west:3},copy:{interval:5},warm:{standby:'Warm'},repair:examplePlan('P')};
const tests={baseline:['sweep'],live:['sweep'],ready:['sweep'],catalog:['sweep'],connect:['sweep'],
  zonal:['east','west'],balance:['east','west'],region:['region'],copy:['region'],warm:['region']};
export async function drill(p,s,plan=s.id==='transfer'?examplePlan(s.fresh.variant):edits[s.id] || {},actions=tests[s.id] || RECOVERY_TESTS) {
  await tab(p,'lesson');
  await p.locator('.bn-drill').click();
  const panel=p.locator('.rd-panel');
  const key=k=>panel.locator('[data-drill='+k+']');
  if(s.id==='ready'){
    await panel.locator('#drill-probe').selectOption('/ready');
    assert.ok(await key('sweep').isDisabled());
    await key('discard').click();
    assert.equal(await panel.locator('#drill-probe').inputValue(),'/live');
  }
  for(const [k,v] of Object.entries(plan)) await panel.locator('#drill-'+k).selectOption(String(v));
  if(await key('apply').isVisible() && await key('apply').isEnabled()) {
    assert.ok(await key('sweep').isDisabled());
    await key('apply').click();
    assert.ok(await key('apply').isDisabled());
  }
  const report=panel.locator('.rd-report');
  for (const k of actions) {
    await key(k).click();
    const content=await report.textContent();
    if(s.id==='live') assert.match(content,/HTTP 503/);
    if(s.id==='catalog') assert.match(content,/No targets/);
    if(s.id==='balance') assert.match(content,/270 req/);
    if(s.id==='region') assert.match(content,/09:45/);
    if(s.id==='copy') assert.match(content,/09:55/);
    if(s.id==='warm') assert.match(content,/\+90 s/);
    if(s.id==='transfer') assert.match(content,/HTTP 200/);
    const overflow=await panel.locator('.bd,.ft,section,.rd-rates,.rd-map,.rd-report,.rd-fields,.rd-test').evaluateAll(els=>
      els.filter(x=>x.scrollWidth>x.clientWidth+2).map(x=>x.className));
    assert.deepEqual(overflow,[]);
  }
  await key('back').click();
}
async function solve(p,_,s) {
  if(s.id==='survey') await p.setViewportSize({width:360,height:760});
  if(s.id==='transfer') await p.setViewportSize({width:320,height:640});
  if(s.id==='proxy' || s.id==='transfer') await typed(p,'SRV','systemctl status nginx','systemctl start nginx');
  await drill(p,s);
  if(!s.proof) return;
  assert.equal(await p.locator('.bn-proof .is-pass').count(),5);
  const url='curl -i https://'+serviceName(BENCH[s.fresh?.variant || 'P'])+'/intake';
  await typed(p,'PC-A',url);
  assert.equal(await p.locator('.bn-stamp').count(),0);
  await typed(p,'PC-B',url);
}

export async function recoveryLesson(p,url) {
  await runLessons(p,url,[RECOVERY_LESSON],solve,undefined,async(p,s)=>{if(s.commands)await drill(p,s);});
  console.log('PASS load balancing, dependencies, capacity drills, standby timing, cost and desktop/phone transfer');
}
