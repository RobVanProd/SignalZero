import assert from 'node:assert/strict';
import { TRANSLATION_LESSON as lesson } from '../../src/content/translation-lesson.js';
import { patPlan } from '../../src/content/translation-bench.js';
import { healthUrl } from '../../src/content/service-bench.js';
import { runLessons,tab,typed } from './service-lessons.mjs';

async function send(p,expect=[true,true]) {
  await tab(p,'lesson');
  await p.locator('[data-tool=translation]').click();
  const panel=p.locator('.pt-ledger');
  await panel.locator('[data-pat=pair]').click();
  assert.deepEqual((await panel.locator('.pt-chain b').allTextContents()).map(t=>t.startsWith('Received')),expect);
  assert.ok(await panel.evaluate(el=>[el,...el.querySelectorAll('.bd,.pt-chain')].every(e=>e.scrollWidth<=e.clientWidth+2)));
  if(expect.every(Boolean)) {
    const sockets=await panel.locator('.pt-chain').evaluateAll(els=>els.map(e=>e.querySelectorAll('samp')[1].textContent));
    assert.notEqual(sockets[0],sockets[1]);
    assert.equal(sockets[0].split(':')[0],sockets[1].split(':')[0]);
  }
  await panel.locator('[data-pat=back]').click();
}

async function prepare(p,s){
  if(s.id==='ledger')await send(p);
  if(s.id==='return')await send(p,[false,false]);
  if(s.id==='scope'){
    await p.setViewportSize({width:360,height:760});
    await tab(p,'lesson');
  }
}

async function inspect(p,l,s,i){
  if(s.commands[i].text!=='end')return;
  if(s.id==='edge')await send(p,[false,false]);
  if(s.id==='restore')await send(p);
}

async function solve(p,l,s,fault) {
  if(s.id==='collision')return send(p);
  if(s.id==='scope'){
    await typed(p,'R1','enable','show access-lists');
    return send(p,[true,false]);
  }
  const v=patPlan(s.fresh?.variant || 'P');
  const edge=(...lines)=>typed(p,'R1','enable','conf t',...lines,'end');
  switch(fault || 'narrow'){
    case 'inside':await edge('int g0/0','ip nat inside');break;
    case 'outside':await edge('int g0/1','ip nat outside');break;
    case 'rule':await edge('ip nat inside source list CLINIC interface g0/1 overload');break;
    case 'route':await edge('ip route 0.0.0.0 0.0.0.0 '+v.handoff.r2);break;
    case 'gateway':await typed(p,'SRV','ip route replace default via '+v['R1-far']);break;
    case 'narrow':await edge('ip access-list standard CLINIC','no 10','10 permit '+v.lan.net+' '+v.wildcard);break;
    default:throw Error('unknown repair '+fault);
  }
  await send(p);
  await typed(p,'R1','enable','show ip nat translations');
  for(const dev of ['PC-A','PC-B'])await typed(p,dev,'curl -4 -i '+healthUrl(v));
}

export async function translationLesson(p,url) {
  await runLessons(p,url,[lesson],solve,inspect,prepare);
  console.log('PASS two live public sockets, failed return, bounded source list and new independent clinic');
}
