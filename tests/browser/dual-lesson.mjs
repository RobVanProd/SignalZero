import assert from 'node:assert/strict';
import { DUAL_LESSON } from '../../src/content/dual-lesson.js';
import { commands, checks } from '../dual-repairs.mjs';
import { runLessons, tab, typed } from './service-lessons.mjs';

async function prepare(p, step) {
  if (step.id === 'addresses') {
    assert.match(await p.locator('.bn-svg').textContent(),/via fe80::1/);
    await p.locator('.bn-stacks button').first().click();
    assert.match(await p.locator('.bn-svg').textContent(),/192\.168\.10\.11/);
    await p.locator('.bn-stacks button').last().click();
    assert.equal(await p.locator('.bn-stacks button').last().getAttribute('aria-pressed'),'true');
  }
  if (step.id === 'no-ads') {
    assert.match(await p.locator('.bn-svg').textContent(),/Link-local only/);
    assert.match(await p.locator('.bn-svg').textContent(),/no default router/);
  }
  if (step.id === 'scope') {
    await p.setViewportSize({width:360,height:800});
    await tab(p,'network');
    const collision = await p.locator('.bn-svg').evaluate(svg => {
      const labels = [...svg.querySelectorAll('.bn-netlabel,.nb,.nm,.pt,.gw,.ad')].filter(e=>e.textContent.length);
      return labels.flatMap((a,i)=>labels.slice(i+1).filter(b=>{
        const x=a.getBoundingClientRect(), y=b.getBoundingClientRect();
        return x.left<y.right && x.right>y.left && x.top<y.bottom-1 && x.bottom>y.top+1;
      }).map(b=>a.textContent + ' x ' + b.textContent));
    });
    assert.deepEqual(collision,[]);
    assert.match(await p.locator('.bn-svg').textContent(),/via fe80::1/);
    assert.match(await p.locator('.bn-svg').textContent(),/Link-local only/);
    await tab(p,'lesson');
  }
}
async function inspect(p,_,step,i) {
  if (step.id === 'neighbor' && i === 1) {
    await p.locator('.bn-fhead').first().click();
    assert.match(await p.locator('.bn-fdetail').innerText(),/Neighbor Discovery.*fe80::1/);
    assert.match(await p.locator('.bn-fdetail').innerText(),/Hop limit 128/);
    await p.locator('.bn-fhead').nth(1).click();
    assert.match(await p.locator('.bn-fdetail').innerText(),/Hop limit 127/);
  }
  if (step.id === 'scope' && i === 3) {
    await tab(p,'network');
    await p.locator('.bn-fhead').nth(1).click();
    assert.match(await p.locator('.bn-fdetail').innerText(),/link-local source/);
    assert.match(await p.locator('.bn-flist').innerText(),/ICMPv6 error/);
  }
}
async function solve(p,_,step,fault) {
  const site=step.fresh.variant;
  assert.equal(await p.locator('.bn-proof .is-pending').count(),5);
  if (step.id==='transfer') assert.doesNotMatch(await p.locator('.bn-svg').textContent(),/via fe80::1|Link-local only/);
  await typed(p,'PC-A','ipconfig /all','route print -6');
  await typed(p,'R1','show ipv6 route','show ipv6 interface g0/0',...commands(site,fault));
  for (const [id,line] of checks(site)) await typed(p,id,line);
}
export async function dualLesson(p,url) {
  await runLessons(p,url,[DUAL_LESSON],solve,inspect,prepare);
  console.log('PASS dual-stack diagram, IPv6 exchange, scope error, forced family tests and independent repair');
}
