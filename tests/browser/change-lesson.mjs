import assert from 'node:assert/strict';
import { CHANGE_LESSON } from '../../src/content/change-lesson.js';
import { changePlan } from '../../src/content/change-bench.js';
import { BENCH } from '../../src/content/bench.js';
import { healthUrl } from '../../src/content/service-bench.js';
import { runLessons, tab, typed } from './service-lessons.mjs';

async function visit(p,...actions) {
  await tab(p,'lesson');
  await p.locator('.bn-window').click();
  const panel=p.locator('.cw-panel');
  const button=k=>panel.locator('[data-window='+k+']');
  for (const a of actions) {
    await button(a).click();
    if (a==='capture') {
      assert.ok(await button('capture').isDisabled());
      const captureStep=await p.locator('.bn-card h2').innerText();
      assert.equal(await button('rollback').isDisabled(),/keep the way back/i.test(captureStep));
      assert.match(await panel.locator('.cw-backup').innerText(),/line vty/);
    }
  }
  const rows=await panel.locator('tbody tr').allTextContents();
  const overflow=await panel.locator('.bd,.ft,.cw-body,section,pre,.cw-report').evaluateAll(els=>
    els.filter(x=>x.scrollWidth>x.clientWidth+2).map(x=>x.className));
  assert.deepEqual(overflow,[]);
  await button('back').click();
  return rows;
}
async function inspect(p,_,s,i) {
  if (i!==s.commands.length-1) return;
  if (['baseline','stop','switch'].includes(s.id)) {
    const [live]=await visit(p,'call');
    if (s.id==='stop') assert.match(live,/SSH closedSSH closed/);
    else if (s.id==='switch') assert.match(live,/Source deniedSSH prompt/);
    else assert.match(live,/SSH promptSource denied/);
  }
  if (['restart','commit'].includes(s.id)) {
    const [live,copy]=await visit(p,'boot');
    assert.match(live,/Source deniedSSH prompt/);
    assert.match(copy,s.id==='restart'?/SSH promptSource denied/:/Source deniedSSH prompt/);
  }
}
async function solve(p,_,s,fault) {
  if (s.id==='capture') return visit(p,'capture');
  if (s.id==='reverse') return visit(p,'rollback','call');
  const show='show running-config | section line vty';
  if (s.id==='audit') {
    await p.setViewportSize({width:360,height:760});
    await typed(p,'R1','enable','show access-lists',show);
    const [live]=await visit(p,'call');
    assert.match(live,/SSH promptSSH prompt/);
    return;
  }
  const site=s.fresh?.variant || 'P';
  const plan=changePlan(site);
  await visit(p,'capture','call','boot');
  await typed(p,'R1','enable','show access-lists',show,'show startup-config | section line vty');
  if (s.id==='transfer') assert.ok(await p.locator('.bn-proof .is-fail').count());
  if(fault!=='boot-only') await typed(p,'R1','conf t','line vty 0 4','access-class '+plan.approved+' in','transport input ssh','end');
  await typed(p,'R1','show access-lists',show);
  await typed(p,plan.clerk,'curl -i '+healthUrl(BENCH[site]));
  await visit(p,'call');
  await typed(p,'R1','copy run start','');
  assert.equal(await p.locator('.bn-proof .is-pass').count(),4);
  assert.equal(await p.locator('.bn-proof .is-stale').count(),2);
  await typed(p,'R1','show startup-config | section line vty');
  await visit(p,'boot');
}

export async function changeLesson(p,url) {
  await runLessons(p,url,[CHANGE_LESSON],solve,inspect);
  console.log('PASS change window, rollback, scope, saved vs live, final review, release and mobile controls');
}
