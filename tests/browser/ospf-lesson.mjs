import assert from 'node:assert/strict';
import { OSPF_LESSON } from '../../src/content/ospf-lesson.js';
import { BENCH } from '../../src/content/bench.js';
import { ospfRepair, ospfTests } from '../ospf-repairs.mjs';
import { runLessons, tab, typed } from './service-lessons.mjs';

const advance = (p,n) => p.locator('[data-tick="' + n + '"]').click();
async function prepare(p,step) {
  if (step.id === 'sync') {
    await advance(p,10);
    assert.match(await p.locator('.bn-time').textContent(),/T\+10 s/);
    await advance(p,60);
    assert.match(await p.locator('.bn-time').textContent(),/T\+43 s.*Held at FULL/);
    assert.ok(await p.locator('[data-tick="1"]').isDisabled());
    await p.locator('.bn-log summary').click();
    assert.match(await p.locator('.bn-log-body').innerText(),/EXCHANGE/);
    assert.match(await p.locator('.bn-log-body').innerText(),/No matching route/);
    await p.locator('.bn-log summary').click();
  }
  if (step.id === 'spf') {
    await advance(p,10);
    assert.match(await p.locator('.bn-log summary').innerText(),/FULL \/ O/);
  }
  if (step.id === 'choice') {
    await p.setViewportSize({width:360,height:760});
    await tab(p,'network');
    await p.locator('.bn-log summary').click();
    assert.match(await p.locator('.bn-log-body').innerText(),/Static via .* OSPF offered/);
    await p.locator('.bn-log summary').click();
    await tab(p,'lesson');
  }
  if (step.support !== 'guided') {
    assert.ok(await p.locator('.bn-log').isHidden());
  }
  const bad = await p.locator('.bn-time,.bn-log,.bn-top').evaluateAll(els => els.filter(el =>
    el.scrollWidth > el.clientWidth+1).map(el=>el.className));
  assert.deepEqual(bad,[]);
}
async function inspect(p,_,step,i) {
  if (step.id==='align' && step.commands[i].text==='end') await advance(p,60);
}
async function solve(p,_,step,fault) {
  const v = BENCH[step.fresh.variant];
  for(const cmd of ospfTests(v)) await typed(p,...cmd);
  assert.ok(await p.locator('.bn-proof .is-fail').count());
  await typed(p,...ospfRepair(v,fault));
  await advance(p,60);
  assert.equal(await p.locator('.bn-proof .is-stale').count(),6);
  for(const cmd of ospfTests(v)) await typed(p,...cmd);
}
export async function ospfLesson(p,url) {
  await runLessons(p,url,[OSPF_LESSON],solve,inspect,prepare);
  console.log('PASS OSPF clock, FULL before route installation, selected static route, protocol repairs, mobile and independent case');
}
