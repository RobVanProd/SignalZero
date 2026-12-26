import assert from 'node:assert/strict';
import { fmtMask } from '../../src/engine/ipv4.js';
import { SUBNET_LESSON as L } from '../../src/content/subnet-lesson.js';
import { SUBNET_BENCHES, networkRow } from '../../src/content/subnet-plans.js';
import { healthUrl } from '../../src/content/service-bench.js';
import { record, runLessons, typed, tab } from './service-lessons.mjs';

async function solve(p, _, step, fault) {
  const v = SUBNET_BENCHES[step.fresh?.variant || 'N0'];
  const guided = step.support === 'guided';
  if (!guided) {
    await p.setViewportSize({width:360, height:780});
    await tab(p,'lesson');
    assert.equal(await p.locator('.bn-svg .bn-netlabel').filter({hasText:'/'}).count(), 2);
    assert.doesNotMatch(await p.locator('.bn-svg').textContent(),/\/2[4-9]\b/);
  }
  const open = p.locator('.bn-sheet-button');
  await open.click();
  const sheet = p.locator('.bn-sheet');
  const field = (k,f) => sheet.locator('[data-block="' + k + '-' + f + '"]');
  const submit = () => sheet.getByRole('button',{name:/Check plan/i}).click();
  assert.equal(await sheet.locator('.bn-bits b').count(),guided ? 8 : 0);
  if (step.id === 'count') {
    await field('lan','last').fill('30');
    await field('lan','end').fill('31');
    await submit();
    assert.match(await sheet.locator('[role=alert]').textContent(), /30 usable/);
    assert.equal(await field('lan','len').getAttribute('aria-invalid'),'true');
    await p.keyboard.press('Escape');
    await open.click();
    assert.equal(await field('lan','end').inputValue(),'31');
  }
  if (step.id === 'vlsm') assert.match(await sheet.locator('.bn-approved').innerText(), /Broadcast .63/);
  for (const key of ['lan','far'].slice(0,step.allocation)) {
    if (key === 'lan' && step.id === 'vlsm') continue;
    for (const [k,n] of Object.entries(networkRow(v,key))) await field(key,k).fill(String(n));
  }
  if (guided) {
    assert.match(await sheet.locator('.bn-binary').innerText(),/usable/);
    assert.equal(await sheet.locator('.bn-bits .set').count(),step.allocation + 1);
  }
  for (const [width,height] of [[320,568],[720,340],[390,820],[1280,720]]) {
    await p.setViewportSize({width,height});
    const bad = await sheet.locator('.bd,.ft,.bn-block,.bn-ruler,.bn-binary').evaluateAll(els => els.filter(el =>
      el.scrollWidth > el.clientWidth + 2 || el.clientHeight < 5).map(el=>el.className));
    assert.deepEqual(bad, [], JSON.stringify({width,height}));
  }
  if (!guided) await p.setViewportSize({width:360,height:740});
  await submit();
  await sheet.waitFor({state:'detached'});
  if (guided) return;
  assert.match(await p.locator('.bn-plan').innerText(),new RegExp(v.lan.first));
  assert.equal(await p.locator('.bn-proof .is-pass').count(),1);
  if (step.id === 'transfer') {
    await p.reload();
    await p.locator('.rt-nav button').nth(2).click();
    await p.locator('[data-lesson=L08]').click();
    await p.locator('.bn-resume').waitFor();
    assert.equal(await p.locator('.bn-sheet-button').count(),0);
    assert.match(await p.locator('.bn-plan').innerText(),new RegExp(v.lan.first));
    assert.equal(await p.locator('.bn-proof .is-pass').count(),1);
  }
  await typed(p,'R1','show ip route');
  await typed(p,'PC-A','ping -n 1 ' + v.SRV);
  await typed(p,'PC-B','ping -n 1 ' + v.SRV);
  assert.ok(await p.locator('.bn-proof .is-fail').count());
  const keys = step.id === 'practice' ? ['lan','far'] : [fault.startsWith('desk') ? 'lan' : 'far'];
  await typed(p,'R1','enable','configure terminal',...keys.flatMap(k => ['interface ' + (k === 'lan' ? 'g0/0' : 'g0/1'),
    'ip address ' + v[k].first + ' ' + fmtMask(v[k].len)]),'end','show ip route');
  await p.locator('.bn-check-link').click();
  assert.equal(await p.locator('.bn-proof .is-stale').count(),2);
  await typed(p,'PC-A','ping -n 1 ' + v.SRV, 'curl -i ' + healthUrl(v));
  assert.equal(await p.locator('.bn-stamp').count(),0);
  await typed(p,'PC-B','ping -n 1 ' + v.SRV);
}

export async function subnetLesson(p,url) {
  await runLessons(p,url,[L],solve);
  const a = await record(p,L.id);
  await p.locator('[data-repeat=L08]').click();
  await p.locator('.bn-sheet-button').waitFor();
  await p.getByRole('button',{ name:/Exit lesson/i }).click();
  const b = await record(p,L.id);
  assert.notEqual(a.transferSite,b.transferSite);
  assert.notEqual(a.transferFault,b.transferFault);
  assert.equal(b.i,L.steps.length-1);
  console.log('PASS subnet planning, bit ruler, router setup, stale tests, solo repair, phone layout and different follow-up site');
}
