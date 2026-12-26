import assert from 'node:assert/strict';
import { tab,typed } from './service-lessons.mjs';
import { webCommand } from '../../src/content/workshop-case.js';

export const drawer=async (p,name,exercise)=>{
  await tab(p,'lesson');
  await p.locator('[data-tool='+name+']').click();
  const card=p.locator('.wp-lab');
  const check=async()=>{
    const wide=await card.evaluate(el=>[el,...el.querySelectorAll('.bd,.wp-content,.wp-goal,.wp-note,.ft')].filter(
      e=>e.scrollWidth>e.clientWidth+2).map(e=>[e.className,e.clientWidth,e.scrollWidth]));
    assert.deepEqual(wide,[],name);
    assert.ok(await card.evaluate(e=>e.getBoundingClientRect().bottom<=innerHeight+1));
  };
  await card.waitFor();
  await check();
  const act=key=>card.locator('[data-pl="'+key+'"]').click();
  await exercise(card,act);
  await check();
  await card.locator('[data-lab=back]').click();
};
export const phone=async p=>{
  await p.setViewportSize({width:360,height:760});
  await tab(p,'lesson');
};
export const config=(p,id,...commands)=>typed(p,id,'enable','conf t',...commands,'end');
export const page=(p,v,id='PC-A')=>typed(p,id,webCommand(v,id).text);
