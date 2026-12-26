import assert from 'node:assert/strict';
import { COMMISSION_LESSON as lab } from '../../src/content/commission-lesson.js';
import { build } from '../commissioning.mjs';
import { panel } from './copper-lesson.mjs';
import { tab,typed,runLessons } from './service-lessons.mjs';
import { drawer,phone } from './workshop.mjs';

async function release(p,ok) {
  await drawer(p,'commission',async (card,act)=>{
    assert.match(await card.innerText(),/Desk leads held/i);
    await act('release');
    assert.match(await card.locator('.wp-note').innerText(),ok?/Both desks connected/i:/Leads held/i);
  });
}

async function work(p,commands) {
  for(const [dev,...cmd] of commands){
    if(dev==='panel')await panel(p,...cmd);
    else if(dev==='release')await release(p,true);
    else await typed(p,dev,...cmd);
  }
}

export async function commissionLesson(p,url) {
  const solve=async (p,l,s,fault)=>{
    const b=build(s.fresh?.variant || 'P');
    if(s.id==='switch')await work(p,b.rack);
    if(s.id==='build')await work(p,b.gateways);
    if(s.id==='return')await work(p,[['R2','show ip route'],b.fix.visitors]);
    if(s.id==='handover')await work(p,[...b.verify,...b.save]);
    if(s.id==='transfer') {
      assert.equal(await p.locator('.bn-proof .is-pending').count(),9);
      await work(p,[...b.rack,...b.gateways,b.fix[fault],...b.verify]);
      await tab(p,'lesson');
      assert.equal(await p.locator('.bn-proof .is-pass').count(),8);
      assert.equal(await p.locator('.bn-stamp').count(),0);
      await work(p,b.save);
    }
  };
  const prepare=async (p,s)=>{
    if(s.id==='patch'){
      await phone(p);
      await release(p,false);
      await panel(p,'P01','P04');
      await p.setViewportSize({width:1280,height:720});
    }
    if(s.id==='release')await release(p,true);
    if(s.id==='switch')await phone(p);
    if(s.id==='build')await release(p,false);
    if(s.id==='store')await drawer(p,'commission',async card=>{
      assert.equal(await card.getByText('Changes pending',{exact:true}).count(),2);
    });
  };
  const inspect=async (p,l,s,i)=>{
    if(s.id==='staff' && i===s.commands.length-1){
      assert.match(await p.locator('.bn-svg [data-dev=R1]').textContent(),/Gi0\/0\.10 192.168.10.1/);
    }
  };
  await runLessons(p,url,[lab],solve,inspect,prepare);
  console.log('PASS clinic build from a plan, gated desk leads, application checks, startup, new uplink and independent handoff');
}
