import assert from 'node:assert/strict';
import fs from 'node:fs';
import { REVIEW_KEY,reviewResult } from '../../src/field/review.js';
import { DAY } from '../../src/field/run.js';

const record=p=>p.evaluate(key=>JSON.parse(localStorage.getItem(key)),REVIEW_KEY);
const action=(p,name)=>p.locator('[data-review="'+name+'"]');
const go=(p,name)=>action(p,name).click();
const answer=(p,i,a)=>p.locator('[data-question="'+i+'"] [data-answer="'+a+'"]');
const useReference=async(p,job)=>{
  for(const f of job.fields) {
    const input=p.locator('#fd-'+f.id);
    if(f.options)await input.selectOption(String(f.ref));
    else await input.fill(String(f.ref));
  }
};

export async function changeReview(p,url,layout,collect) {
  await p.goto(url+'?field');
  await go(p,'open');
  await go(p,'sample');
  assert.match(await p.locator('.rv-panel').innerText(),/remote server look local/);
  assert.equal(await record(p),null);
  await p.goto(url+'?field=review');
  const seen=new Set();
  for(let round=0;round<8;round++){
    await go(p,round?'mix':'start');
    const file=await record(p);
    const jobs=file.active.items.map(reviewResult);
    for(const [i,r] of jobs.entries()){
      const id=r.m.id;
      seen.add(id);
      await p.setViewportSize((round+i)%2 ? {width:320,height:670}:{width:1280,height:720});
      assert.equal(await p.locator('.rv-paper h2').textContent(),r.m.title);
      assert.equal(await p.locator('.fd-readings,.rv-response,#fd-'+r.job.fields[0].id).count(),0);
      assert.ok(await action(p,'prepare').isDisabled());
      await layout(p,id+' proposal');
      for(const [j,c] of r.checks.entries()){
        assert.equal(await p.locator('legend').nth(j).textContent(),c.q);
        await answer(p,j,c.reading.ok?'pass':'fail').click();
      }
      await go(p,'prepare');
      await layout(p,id+' draft');
      if(!i && !round){
        await p.locator('summary').filter({hasText:'Check your predictions'}).click();
        await go(p,'revise');
        await go(p,'pause');
        await go(p,'resume');
        assert.equal(await p.locator('[data-answer][aria-pressed=true]').count(),2);
        await go(p,'prepare');
      }
      const number=r.job.fields.find(f=>f.kind==='number');
      if(number){
        const input=p.locator('#fd-'+number.id);
        await input.fill('!');
        assert.ok(await action(p,'file').isDisabled());
        await go(p,'reset');
        assert.ok(await action(p,'file').isEnabled());
      }
      await useReference(p,r.job);
      if(i===1){
        await p.reload();
        await action(p,'file').waitFor();
        for(const f of r.job.fields)assert.equal(await p.locator('#fd-'+f.id).inputValue(),String(f.ref));
      }
      await go(p,'file');
    }
    assert.deepEqual(await p.locator('.rv-scores b').allTextContents(),['10 / 10','5 / 5']);
    const saved=await record(p);
    assert.equal(saved.active,null);
    for(const [i,r] of jobs.entries()){
      await p.locator('[data-result-index="'+i+'"]').click();
      assert.equal(await p.locator('.rv-response.right').count(),2);
      assert.equal(await p.locator('.rv-panel .fd-undo').count(),1);
      if(!round && i===1) {
        await p.locator('.fd-undo summary').click();
        await p.locator('[data-undo="show"]').click();
        assert.match(await p.locator('.fd-undo-result').innerText(),/on the copy/i);
      }
      await p.locator('.rv-copy summary').first().click();
      await go(p,'test');
      await layout(p,r.m.id+' report and copy');
      assert.match(await p.locator('.rv-copy').textContent(),/All checks pass/);
    }
    assert.deepEqual(await record(p),saved);
  }
  assert.equal(seen.size,40);
  const before=await record(p);
  await go(p,'study');
  await p.locator('.fd-trial').waitFor();
  await p.keyboard.press('Escape');
  await p.locator('.rv-scores').waitFor();
  assert.equal(await p.locator('[data-result-index="4"]').getAttribute('aria-pressed'),'true');
  await go(p,'log');
  assert.equal(await p.locator('[data-round]').count(),8);
  await p.locator('[data-round="4"]').click();
  const download=p.waitForEvent('download');
  await go(p,'csv');
  const doc=await download;
  assert.match(doc.suggestedFilename(),/^signal-zero-change-review-/);
  const csv=fs.readFileSync(await doc.path(),'utf-8').trim().split('\r\n');
  assert.equal(csv.length,6);
  assert.ok(csv.slice(1).every(line=>line.startsWith('"4",')));
  await p.addInitScript(delta=>{const time=Date.now();Date.now=()=>time+delta;},DAY+5000);
  await p.reload();
  await go(p,'repeat');
  const again=await record(p);
  for(const [i,t] of again.active.items.entries()){
    const previous=before.history.at(-1).items[i];
    assert.equal(t.field,previous.field);
    assert.notEqual(t.n,previous.n);
  }
  const stale=await p.context().newPage();
  collect(stale);
  await stale.goto(url+'?field=review');
  await answer(p,0,'unsure').click();
  await answer(stale,0,'pass').click();
  await stale.locator('.fd-board').waitFor();
  assert.match(await stale.locator('.fd-notice').textContent(),/another tab/);
  await stale.close();
  for(let i=0;i<5;i++){
    if(i)await answer(p,0,'unsure').click();
    await answer(p,1,'unsure').click();
    await go(p,'prepare');
    await go(p,'defer');
    await p.locator('.ask-ov').getByRole('button',{name:'Return ticket'}).click();
  }
  assert.deepEqual(await p.locator('.rv-scores b').allTextContents(),['0 / 10','0 / 5']);
  assert.match(await p.locator('.rv-paper').textContent(),/Delayed repeat/);
  assert.deepEqual(await p.evaluate(()=>Object.keys(localStorage)),[REVIEW_KEY]);
  await p.locator('.rv-pair summary').click();
  assert.match(await p.locator('.rv-pair').innerText(),/Returned/i);
  await go(p,'plan');
  await p.locator('.fp-domains').waitFor();
  const finding=p.locator('.fp-row[open] [data-finding]');
  assert.equal(await finding.getAttribute('data-finding'),again.active.items[0].field);
  assert.match(await p.locator('.fp-row[open] .fp-finding').innerText(),/sent the ticket back/);
  await finding.click();
  assert.match(await p.locator('.rv-paper').textContent(),/Delayed repeat/);
  await go(p,'plan');
  await go(p,'open');
  assert.equal(await p.locator('[data-round]').count(),9);
  console.log('PASS change review · 40 plans across all domains, 80 forecasts, repeats, isolated retry, CSV and stale tab');
}
