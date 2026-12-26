import assert from 'node:assert/strict';
import { OFFERS_LESSON } from '../../src/content/offers-lesson.js';
import { deskPorts } from '../../src/content/offers-bench.js';
import { BENCH } from '../../src/content/bench.js';
import { healthUrl } from '../../src/content/service-bench.js';
import { runLessons, tab, typed } from './service-lessons.mjs';

async function mirror(p,port,direction='both') {
  await tab(p,'lesson');
  await p.locator('.bn-mirror').click();
  const panel=p.locator('.pm-panel');
  const button=k=>panel.locator('[data-monitor='+k+']');
  if(port) {
    await panel.locator('#mirror-port').selectOption(port);
    await panel.locator('#mirror-direction').selectOption(direction);
    await button('arm').click();
    assert.match(await panel.locator('.pm-state').innerText(),/Armed/);
  } else {
    const packets=panel.locator('[data-packet]');
    const names=await packets.locator('span').allTextContents();
    for (const b of await packets.all()) {
      await b.click();
      assert.equal(await b.getAttribute('aria-pressed'),'true');
      const detail=await panel.locator('.pm-detail').innerText();
      assert.match(detail,/Source MAC/);
      if (/Offer|ACK/i.test(await b.innerText())) assert.match(detail,/Server ID/);
    }
    const overflow=await panel.locator('.bd,.ft,.pm-files,.pm-controls,.pm-trace,.pm-grid,.pm-detail,.pm-rows').evaluateAll(els=>
      els.filter(x=>x.scrollWidth>x.clientWidth+2).map(x=>x.className));
    assert.deepEqual(overflow,[]);
    await button('back').click();
    return names;
  }
  await button('back').click();
}
const expects={
  baseline:['Discover','Offer','Request','ACK'],side:['Discover','Request'],
  compete:['Discover','Offer','Offer','Request','ACK'],ingress:['Offer'],
  verify:['Discover','Offer','Request','ACK'],
};
async function prepare(p,s) {
  if(expects[s.id]) await mirror(p,s.id==='ingress'?'Gi0/2':'Gi0/1',['side','ingress'].includes(s.id)?'rx':'both');
}
async function inspect(p,_,s,i) {
  if (i===s.commands.length-1 && expects[s.id]){
    if (s.id==='compete') await p.setViewportSize({width:320,height:640});
    assert.deepEqual(await mirror(p),expects[s.id]);
    if (s.id==='compete') await p.setViewportSize({width:1280,height:720});
  }
}
async function solve(p,_,s,fault) {
  const site=s.fresh?.variant || 'P';
  const d=deskPorts(site);
  const v=BENCH[site];
  if (s.id==='relay') {
    await p.setViewportSize({width:360,height:760});
    await mirror(p,d.a);
    await typed(p,'PC-A','ipconfig /renew');
    assert.deepEqual(await mirror(p),['Discover']);
    await typed(p,'SW1','enable','show ip dhcp snooping','show logging');
    return;
  }
  const cause=s.id==='admit'?'uplink':fault;
  if (s.id==='information') {
    assert.equal(await p.locator('.bn-proof li').count(),8);
    await typed(p,'R1','show ip interface Gi0/0');
  }
  await typed(p,'SW1','enable','show ip dhcp snooping');
  const repair={
    'no-helper':['int gi0/0','ip helper-address '+v.SRV],trusted:['int '+d.b,'no ip dhcp snooping trust'],
    uplink:['int '+d.uplink,'ip dhcp snooping trust'],off:['ip dhcp snooping'],
    excluded:['ip dhcp snooping vlan '+d.vlan],option:['no ip dhcp snooping information option'],
  };
  await typed(p,cause==='no-helper'?'R1':'SW1','enable','conf t',...repair[cause],'end');
  await mirror(p,d.a);
  await typed(p,'PC-A','ipconfig /release','ipconfig /renew');
  assert.deepEqual(await mirror(p),expects.verify);
  await typed(p,'SW1','show ip dhcp snooping','show logging');
  await typed(p,'PC-A','curl -i '+healthUrl(v));
  assert.equal(await p.locator('.bn-stamp').count(),0);
  await typed(p,'PC-B','curl -i '+healthUrl(v));
}

export async function offersLesson(p,url) {
  await runLessons(p,url,[OFFERS_LESSON],solve,inspect,prepare);
  console.log('PASS port and direction, competing leases, filtered replies, relay information, proof, phone and final case');
}
