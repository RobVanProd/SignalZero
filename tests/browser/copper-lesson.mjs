import assert from 'node:assert/strict';
import { COPPER_LESSON } from '../../src/content/copper-lesson.js';
import { tab, typed, runLessons } from './service-lessons.mjs';

export async function panel(p, ...ids) {
  await tab(p,'lesson');
  await p.locator('.bn-card .bn-panel-btn').click();
  const box = p.locator('.practice-patch');
  await box.waitFor();
  assert.equal(await box.locator('.pport').count(),4);
  assert.equal(await box.evaluate(el => el.scrollWidth > el.clientWidth + 1),false);
  for (const id of ids) await box.locator('[data-port=' + id + ']').press('Enter');
  if (!ids.length || ids.length > 1) assert.equal(await box.locator('.led.up').count(),2);
  else assert.equal(await box.locator('.led.up').count(),0);
  await p.keyboard.press('Escape');
  await box.waitFor({ state: 'detached' });
  assert.equal(await p.locator('.bn-card .bn-panel-btn').evaluate(el => el === document.activeElement),true);
}

async function prepare(p, s) {
  if (s.id === 'normal') {
    await p.setViewportSize({width:320,height:640});
    await panel(p);
    await p.setViewportSize({width:1280,height:720});
  }
  if (s.id === 'lift') await panel(p,'P04');
  if (s.id === 'join') await panel(p,'P01','P04');
  if (s.id === 'negotiate') { await p.setViewportSize({width:360,height:800}); await tab(p,'lesson'); }
}

async function inspect(p,_lesson,s,i) {
  if ((s.id === 'length' && i === 2) || (s.id === 'reflect' && [1,3].includes(i))) {
    const stale = s.id === 'reflect' && i === 1;
    const open = s.id === 'reflect' && i === 3;
    assert.match(await p.locator('.bn-pairs').innerText(),open ? /14 m ± 4 m/ : /23 m ± 4 m/);
    assert.equal(await p.locator('.bn-pairs i.good').count(),open ? 0 : 4);
    assert.equal((await p.locator('.bn-fdetail').innerText()).includes('predates'),stale);
  }
  if (s.id === 'duplex' && i === 0) {
    const active = p.locator('.bn-fhead[aria-expanded=true]');
    await active.press('End');
    assert.match(await active.innerText(),/100 Mb\/s half/);
    await active.press('ArrowUp');
    assert.match(await active.innerText(),/Gi0\/3/);
  }
}

async function solve(p,_lesson,_step,fault) {
  await typed(p,'SW1','show interfaces status');
  await typed(p,'R1','show interfaces g0/0');
  switch (fault) {
    case 'missing-cord': await panel(p,'P11','P13'); break;
    case 'serial': await panel(p,'P12','P11','P13'); break;
    case 'spare': await panel(p,'P14','P11','P13'); break;
    case 'disabled': await typed(p,'SW1','en','conf t','int g0/3','no shutdown','end'); break;
    case 'forced': await typed(p,'R1','en','conf t','int g0/0','speed auto','duplex auto','end'); break;
    default: assert.fail(fault);
  }
  await typed(p,'SW1','show interfaces status');
  await typed(p,'PC-A','ping -n 1 10.20.30.100','ping -n 1 10.20.30.126');
}

export async function copperLesson(p, url) {
  await runLessons(p,url,[COPPER_LESSON],solve,inspect,prepare);
  console.log('PASS cabling lesson, patch controls, stored and fresh TDR, negotiation and unseen rack');
}
