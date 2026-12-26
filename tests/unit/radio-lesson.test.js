import test from 'node:test';
import assert from 'node:assert/strict';
import { RADIO_LESSON as L,radioProof } from '../../src/content/radio-lesson.js';
import { sampleFloor, surveyPoints } from '../../src/content/radio-bench.js';
import { healthUrl } from '../../src/content/service-bench.js';
import { deployRadio } from '../../src/game/wlan.js';
import { LessonRun } from '../../src/game/lesson.js';

const site = (seed=0) => new LessonRun(L,{startAt:'transfer',seed});
const testBoth = r => {
  r.run('PC-A','netsh wlan show interfaces');
  for(const id of ['PC-A','PC-B']) r.run(id,'curl -i '+healthUrl(r.v));
};
const survey = r => surveyPoints.map(p=>sampleFloor(r.eng,p.id));
const change = (r,fields) => assert.ok(deployRadio(r.eng,{...r.eng.s.wlan.config,...fields}));
const api = r => radioProof(r.ctx()).map(t=>t.state);

test('radio changes reach the wireless path and leave the wired control alone',()=>{
  const r = site(), c=r.ctx();
  assert.equal(c.eng.s.devices['PC-A'].nic,'wlan0');
  assert.equal(c.eng.s.devices['PC-B'].nic,'eth0');
  assert.equal(c.reaches('PC-A','SRV'),false);
  assert.equal(c.reaches('PC-B','SRV'),true);
  assert.match(r.run('PC-A','netsh wlan show interfaces').lines.join('\n'),/disconnected/);
  change(r,{mode:'WPA2'});
  assert.equal(c.reaches('PC-A','SRV'),true);
  testBoth(r);survey(r);
  assert.equal(api(r)[1],'fail','WPA2 alone drops support for modern clients');
  assert.equal(r.isDone(),false);
  change(r,{mode:'WPA2/WPA3'});
  assert.ok(api(r).every(t=>t==='stale'));
  survey(r);testBoth(r);
  assert.ok(r.isDone());
});

test('a draft moves no traffic, produces no readings and cannot pass the step',()=>{
  const r=site(2), cell=r.eng.s.wlan;
  const before=sampleFloor(r.eng,'desk');
  assert.equal(before.width,80);
  assert.ok(before.phy>400 && before.busy>75 && before.payload<45);
  cell.draft.width=40;
  assert.equal(sampleFloor(r.eng,'desk'),undefined);
  assert.equal(cell.config.width,80);
  assert.ok(deployRadio(r.eng));
  const after=sampleFloor(r.eng,'desk');
  assert.ok(after.phy<before.phy && after.payload>before.payload && after.ok);
  assert.equal(after.payload,117);
  survey(r);testBoth(r);
  assert.ok(r.isDone());
  cell.draft.power=22;
  assert.equal(r.isDone(),false);
  r.reset();
  assert.equal(r.eng.s.wlan.config.width,80);
  assert.ok(api(r).every(t=>t==='pending'));
});

test('raising AP power cannot improve the client’s return power and still has to meet the outdoor limit',()=>{
  const r=site(3);
  const weak=survey(r);
  assert.equal(weak[2].down,-73);
  assert.equal(weak[2].ok,false);
  change(r,{power:22});
  const loud=survey(r);
  assert.equal(loud[2].down,-57);
  assert.equal(loud[2].up,weak[2].up);
  assert.equal(loud[2].ok,true);
  assert.equal(loud[3].ok,false);
  assert.equal(loud[3].up,null);
  change(r,{power:14});
  assert.ok(survey(r).every(e=>e.ok));
});

for (const [s,key] of ['C','D'].entries()) for (const [i,id] of L.faults.entries()) {
  test('floor acceptance needs both clients and fresh measurements · '+key+' / '+id,()=>{
    const r=site(s*L.faults.length+i);
    assert.equal(r.st.transferFault,id);
    assert.equal(r.variant,key);
    assert.ok(api(r).every(t=>t==='pending'));
    survey(r);testBoth(r);
    assert.ok(api(r).includes('fail'));
    if (id==='dns-off') {
      assert.ok(api(r).slice(0,5).every(t=>t==='pass'));
      assert.deepEqual(api(r).slice(5),['fail','fail']);
      r.run('SRV','systemctl start named');
    } else {
      const fields = {profile:{mode:'WPA2/WPA3'},name:{ssid:'HMN-Clinic'},overlap:{channel:s?40:48,width:40},weak:{power:14},spill:{power:14}};
      change(r,fields[id]);
    }
    assert.ok(api(r).every(t=>t==='stale'));
    testBoth(r);
    assert.equal(r.isDone(),false);
    survey(r);
    assert.ok(r.finishTask());
  });
}
