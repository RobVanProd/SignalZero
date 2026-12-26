// Start with an older unaided result, then take a final case on another
// plan through the actual worksheet. The fixture contains no solved lab.
import assert from 'node:assert/strict';
import { LESSON_KEY } from '../../src/game/store.js';
import { PROGRESS_KEY } from '../../src/game/progress.js';
import { LESSONS } from '../../src/content/lessons.js';
import { BENCH } from '../../src/content/bench.js';
import { tab, typed } from './service-lessons.mjs';

export async function checkRepeats(p,url) {
  await p.goto(url+'?field=route');
  await p.evaluate(([key,ids])=>{
    const old=Date.now()-90000000;
    const row={at:old,start:old-50000,site:'P',fault:'gateway-is-host',matched:true,wrote:true};
    const lessons=Object.fromEntries(ids.map(id=>[id,{completedAt:old,rounds:[],transferSite:'P'}]));
    Object.assign(lessons.L01,{firstSolo:row,rounds:[row],transferFault:row.fault});
    localStorage.setItem(key,JSON.stringify({lessons}));
  },[PROGRESS_KEY,LESSONS.map(l=>l.id)]);
  await p.reload();
  const menu=p.locator('.rt-route');
  await menu.waitFor();
  assert.equal(await menu.locator('[data-repeat]').count(),LESSONS.length);
  assert.match(await menu.locator('[data-repeat=L01]').innerText(),/recheck due/i);
  const filter = menu.getByRole('combobox',{name:'Filter console lessons'});
  await filter.selectOption('due');
  assert.equal(await menu.locator('[data-repeat]').getAttribute('data-repeat'),'L01');
  await filter.selectOption('solo');
  assert.equal(await menu.locator('[data-repeat]').count(),LESSONS.length-1);
  await filter.selectOption('all');
  for(const [width,height] of [[320,640],[767,470],[820,850],[1024,900],[1366,780]]){
    await p.setViewportSize({width,height});
    assert.deepEqual(await menu.locator('.rt-intro,.rt-nav,.rt-steps,.rt-labs,button').evaluateAll(els=>
      els.filter(e=>e.clientWidth && e.scrollWidth>e.clientWidth+2).map(e=>e.innerText)),[]);
  }
  await p.setViewportSize({width:360,height:760});
  await menu.locator('.rt-nav button').nth(3).click();
  await menu.locator('.rt-up').click();
  await p.goto(url+'?field=plan-1.7');
  const topic=p.locator('[data-obj="1.7"]');
  await topic.locator('.fp-labs summary').click();
  const launch=topic.locator('[data-repeat=L01]');
  assert.match(await launch.innerText(),/recheck due/i);
  await launch.click();
  await p.locator('.bn-proof').waitFor();
  const {transferSite:site,transferFault:fault}=await p.evaluate(k=>JSON.parse(localStorage.getItem(k)).L01,LESSON_KEY);
  assert.ok(['C','D'].includes(site));
  assert.notEqual(fault,'gateway-is-host');
  const v=BENCH[site], card=p.locator('.bn-card');
  await typed(p,'PC-A','ip route','ping -c 1 '+v.SRV);
  assert.equal(await p.locator('.bn-term .pg-open').count(),0);
  assert.ok(await p.locator('.bn-term .pg-issue').isHidden());
  await tab(p,'lesson');
  assert.equal(await card.locator('.bn-proof .is-fail').count(),1);
  if(fault==='no-return') await typed(p,'SRV','ip route','ip route add default via '+v['R1-far']);
  else await typed(p,'PC-A','ip route replace default via '+v['R1-lan']);
  await typed(p,'PC-A','ping -c 1 '+v.SRV);
  await tab(p,'lesson');
  await card.locator('.bn-stamp').waitFor();
  const next=()=>card.getByRole('button',{name:/continue/i}).click();
  await next();
  assert.equal(await card.locator('.bn-opt').count(),0);
  await card.locator('textarea').fill('I checked the route on each host before verifying from the desk.');
  await card.getByRole('button',{name:/submit/i}).click();
  const options=LESSONS[0].makeTransfer(site,fault).check.options;
  await card.locator('.bn-opt').nth(options.findIndex(o=>o.fault===fault)).click();
  await next();
  assert.match(await card.locator('.bn-rounds').innerText(),/rechecked/i);
  await card.getByRole('button',{name:/back to the practice plan/i}).click();
  await topic.locator('.fp-labs summary').click();
  assert.match(await launch.innerText(),/rechecked/i);
  const result=await p.evaluate(k=>JSON.parse(localStorage.getItem(k)).lessons.L01,PROGRESS_KEY);
  assert.equal(result.recheck.fault,fault);
  assert.equal(result.recheck.site,site);
  assert.equal(result.rounds.length,2);
  console.log('PASS delayed new case from the plan, full stage navigation, terminal diagnosis and recorded return');
}
