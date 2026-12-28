// Drive every field order through the shipped HTML. No helper reaches into the
// running game to set a field, supply proof, or close an order.
import { engine, launchBrowser, noRenderer } from './portable.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { pathToFileURL } from 'node:url';
import { FIELD_MISSIONS, fieldMission, primerFor } from '../../src/field/index.js';
import { MISSIONS } from '../../src/content/missions.js';
import { FIELD_KEY, DAY, validPlan } from '../../src/field/run.js';
import { CALLS } from '../../src/field/calls.js';
import { DISPATCH_KEY } from '../../src/field/dispatch.js';
import { settings } from '../../src/field/instruments.js';
import { trialsFor, experiment } from '../../src/field/experiments.js';
import { reverseChange,repairStep } from '../../src/field/walkthrough.js';
import { firstWatch } from './first-watch.mjs';
import { copperLesson } from './copper-lesson.mjs';
import { clinicLesson } from './clinic-lesson.mjs';
import { subnetLesson } from './subnet-lesson.mjs';
import { changeReview } from './change-review.mjs';
import { checkRepeats } from './rechecks.mjs';
import { lightLesson } from './light-lesson.mjs';
import { powerLesson } from './power-lesson.mjs';
import { monitorLesson } from './monitor-lesson.mjs';
import { qualityLesson } from './quality-lesson.mjs';
import { identityLesson } from './identity-lesson.mjs';
import { filterLesson } from './filter-lesson.mjs';
import { tunnelLesson } from './tunnel-lesson.mjs';
import { commissionLesson } from './commission-lesson.mjs';
import { translationLesson } from './translation-lesson.mjs';
import { daybreakLesson } from './daybreak-lesson.mjs';
import { recoveryLesson } from './recovery-lesson.mjs';
import { offersLesson } from './offers-lesson.mjs';
import { changeLesson } from './change-lesson.mjs';
import { radioLesson } from './radio-lesson.mjs';
import { ospfLesson } from './ospf-lesson.mjs';
import { dualLesson } from './dual-lesson.mjs';
import { networkLessons } from './network-lessons.mjs';
import { serviceLessons, inspectReadings, recallLines } from './service-lessons.mjs';

const artifact = process.env.SZ_HTML ? pathToFileURL(process.env.SZ_HTML) : new URL('../../dist/signal-zero.html', import.meta.url);
const html = fs.readFileSync(artifact);
const server = http.createServer((_, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(html);
});
await new Promise(done => server.listen(0, done));
const url = 'http://localhost:' + server.address().port + '/';
const browser = await launchBrowser();
const errors = [];
const laptop = { width: 1280, height: 720 }, mobile = { width: 360, height: 800 };
const collect = (p, allowed = url) => {
  p.setDefaultTimeout(12000);
  p.on('pageerror', e => errors.push(String(e.stack || e)));
  p.on('request', r => { if (!r.url().startsWith(allowed) && !/^(data|blob):/.test(r.url())) errors.push('External request ' + r.url()); });
};
const btn = (p, re, scope = '.fd') => p.locator(scope).getByRole('button', { name: re });
const record = (p, m) => p.evaluate(key => JSON.parse(localStorage.getItem(key)), FIELD_KEY + m.id);
async function layout(p, stage) {
  const issues = await p.locator('.fd').evaluate(el => {
    const tests = [el, ...el.querySelectorAll('.fd-scroll, .fd-inner, .fd-head, .fd-instrument, .fd-ticket, .fd-entry, .fd-rail, .fd-find, .fd-results, .fd-settings, .fd-buttons, .fd-floor, .fd-spectrum, .fd-path, .fd-bars, .fd-rack, .fd-records, .fd-records pre, .fp-inside')];
    return tests.filter(e => e.scrollWidth > e.clientWidth + 2).map(e => [e.className, e.scrollWidth, e.clientWidth]);
  });
  assert.deepEqual(issues, [], stage);
}

async function solve(p, m, solo) {
  const file = await record(p, m), active = file.active;
  assert.equal(active.assisted, !solo, m.id);
  const job = m.make(active.n);
  const last = file.history.at(-1)?.config || settings(m.make(0), 'ref');
  assert.equal(validPlan(job, last), false);
  await layout(p, m.id + ' order');
  for (const field of job.fields) {
    const input = p.locator('#fd-' + field.id);
    if (field.options) await input.selectOption(String(field.ref));
    else await input.fill(String(field.ref));
  }
  assert.ok(await btn(p, /^Verify service$/i).isDisabled(), m.id + ' dirty draft');
  if (solo) assert.equal(await p.locator('.fd-rehearse,.fd-next,.fd-follow').count(), 0, m.id);
  else {
    await p.locator('.fd-rehearse summary').click();
    assert.match(await p.locator('.fd-preview').innerText(), /All checks would pass/);
    await layout(p, 'draft rehearsal ' + m.id);
    assert.ok(await p.locator('.fd-readings .miss').count(), 'live fault still present');
  }
  await btn(p, /^Deploy settings$/i).click();
  assert.equal((await record(p, m)).completed, file.completed);
  assert.equal(await p.locator('.fd-readings .miss').count(), 0, m.id);
  await btn(p, /^Verify service$/i).click();
  await p.locator('.fd-seal').waitFor();
  await layout(p, m.id + ' closed');
  const closed = await record(p, m);
  assert.equal(closed.active, null);
  assert.equal(closed.completed, file.completed + 1);
  assert.equal(closed.history.at(-1).solo, solo);
}

async function questions() {
  const p=await browser.newPage({viewport:mobile});
  collect(p);
  const m=fieldMission('F01');
  await p.goto(url+'?field=route');
  await p.locator('[data-route=F01]').click();
  await btn(p,/^go solo$/i).click();
  await solve(p,m,true);
  const before=await record(p,m);
  await p.click('[data-recall=F01]');
  await p.locator('.x-session .x-card').waitFor();
  assert.match(await p.locator('.x-card .fh').innerText(),/F01/);
  assert.equal(await p.locator('.x-prog i').count(),3);
  assert.equal(await p.locator('[data-related]').count(),0,'no answers supplied');
  await btn(p,/^exit$/i,'.ex-top').click();
  await p.locator('.fd-seal').waitFor();
  assert.deepEqual(await record(p,m),before,'returning to a receipt must not award it twice');
  assert.ok(await btn(p,/^training route$/i).count());
  await layout(p,'back from the recall round');
  await btn(p,/^training route$/i).click();
  await p.locator('[data-route=F02]').waitFor();
  await p.context().close();
  console.log('PASS optional course round on a completed field job, phone return to unchanged receipt and stage');
}

async function reverse() {
  const p=await browser.newPage({viewport:laptop});
  collect(p);
  for(const [id,size] of [['F04',laptop],['F09',mobile],['F101',mobile]]){
    const m=fieldMission(id);
    await p.setViewportSize(size);
    await p.goto(url+'?field='+id);
    await btn(p,/^go solo$/i).click();
    await solve(p,m,true);
    const saved=await record(p,m), {config,n}=saved.history[0], job=m.make(n);
    const box=p.locator('.fd-undo');
    await box.locator('summary').click();
    const act=x=>box.locator('[data-undo="'+x+'"]');
    const predict=i=>box.locator('[data-test-index="'+i+'"]');
    const result=box.locator('.fd-undo-result');
    for(const f of job.fields.filter(f=>f.ref!==f.start)){
      await box.locator('select').selectOption(f.id);
      assert.ok(await act('check').isDisabled());
      const {failed}=reverseChange(job,config,settings(job),f.id);
      await predict(-1).check();
      await act('check').click();
      assert.match(await result.innerText(),/compare your prediction/i);
      for(const i of failed)await predict(i).check();
      assert.ok(!await predict(-1).isChecked());
      assert.equal(await result.innerText(),'');
      await act('check').click();
      assert.match(await result.innerText(),/as predicted/i);
      assert.equal(await result.locator('.miss').count(),failed.length);
      await layout(p,id+' reversal '+f.id);
      await act('again').click();
      await act('show').click();
      assert.match(await result.innerText(),/on the copy/i);
      await act('again').click();
    }
    assert.deepEqual(await record(p,m),saved);
  }
  await p.context().close();
  console.log('PASS reverse one setting on a copy, partial predictions, multiple outages, keyboard reset and unchanged receipts');
}

async function walkthrough() {
  const p = await (await browser.newContext({ viewport: mobile })).newPage();
  collect(p);
  for (const id of ['F01', 'F06', 'F10', 'F19', 'F24', 'F39', 'F51', 'F59', 'F92', 'F103']) {
    const m = fieldMission(id);
    await p.goto(url + '?field=' + id);
    await btn(p, /Take guided job/i).click();
    let file = await record(p, m);
    const job = m.make(file.active.n);
    if (id === 'F01') {
      // A cord can already be on the correct jack while its port is
      // disabled. Unplug a service that is actually healthy at this site.
      const working = job.read(file.active.config).tests.findIndex(t => t.ok);
      const good = job.fields.find(f => f.id === 'p' + working);
      const input = p.locator('#fd-' + good.id);
      await input.selectOption('Empty');
      await p.locator('.fd-rehearse summary').click();
      assert.match(await p.locator('.fd-preview').innerText(), /working service would fail/);
      assert.ok(await btn(p, /^Verify service$/i).isDisabled());
      await btn(p, /^Discard draft$/i).click();
      assert.equal((await record(p, m)).active.changes, 0);
    }
    let step;
    while ((step = repairStep(job, file.active.config))) {
      assert.equal(await p.locator('.fd-next samp').first().textContent(), 'In service · ' + step.before.reading);
      if (step.separate) {
        await p.getByText('Why change them together?').click();
        assert.ok((await p.locator('.fd-next').textContent()).includes(step.separate[0].test.reading));
      }
      await p.getByText('Show this step', { exact: true }).click();
      assert.ok((await p.locator('.fd-step').textContent()).includes(step.after.reading));
      await layout(p, id + ' guidance');
      for (const f of step.fields) {
        const input = p.locator('#fd-' + f.id);
        await p.locator('.fd-next [aria-controls="fd-' + f.id + '"]').click();
        assert.ok(await input.evaluate(el => document.activeElement === el));
        if (f.options) await input.selectOption(String(f.ref));
        else await input.fill(String(f.ref));
      }
      const before = file.active;
      await p.locator('.fd-rehearse summary').click();
      assert.ok((await p.locator('.fd-preview').innerText()).includes(step.after.reading));
      assert.deepEqual((await record(p, m)).active.config, before.config);
      await btn(p, /^Deploy settings$/i).click();
      file = await record(p, m);
      assert.equal(file.active.changes, before.changes + 1);
      assert.equal(file.active.attempts, 0);
      assert.ok((await p.locator('.fd-readings').textContent()).includes(step.after.reading));
    }
    await btn(p, /^Verify service$/i).click();
    await p.locator('.fd-seal').waitFor();
    assert.equal((await record(p, m)).history[0].solo, false);
    console.log('PASS step-by-step guided repair ' + id);
  }
  assert.deepEqual(errors, []);
  await p.context().close();
}

async function exercise() {
  const p = await (await browser.newContext({ viewport: laptop })).newPage();
  collect(p);
  await p.goto(url + '?field');
  await p.locator('.fd-intro').waitFor();
  await layout(p, 'board');
  for (const [i, m] of FIELD_MISSIONS.entries()) {
    await p.setViewportSize(i % 2 ? mobile : laptop);
    await p.locator('.fd-rail button').nth(m.chapter).click();
    await p.locator('[data-field=' + m.id + ']').click();
    await p.locator('.fd-monitor').waitFor();
    await layout(p, m.id + ' example');
    await p.locator('.fd-notes summary').click();
    await layout(p, m.id + ' notes');
    assert.ok(await p.locator('.fd-notes dd').count());
    if (m.id === 'F02') {
      const ruler = p.locator('.fd-ruler');
      assert.match(await ruler.innerText(), /62 usable/);
      await ruler.locator('select').selectOption('29');
      await ruler.locator('input').press('End');
      assert.match(await ruler.innerText(), /255\/29.*Broadcast/);
      assert.match(await ruler.innerText(), /6 usable/);
      assert.equal(await p.locator('#fd-bits').inputValue(), '26');
    }
    await p.locator('.fd-notes summary').click();
    assert.equal(await p.locator('.fd-readings .miss').count(), 0);
    if (m.id === 'F41') {
      const headers = p.locator('.fd-headers');
      const addrs = await headers.locator('.fd-ip .fd-ends').textContent();
      const first = await headers.locator(':scope > .fd-ends').textContent();
      await btn(p, /Next hop/i, '.fd-walk').click();
      assert.equal(await headers.locator('.fd-ip .fd-ends').textContent(), addrs);
      assert.notEqual(await headers.locator(':scope > .fd-ends').textContent(), first);
      assert.match(await headers.innerText(), /TTL 2/);
    }
    if (m.id === 'F46' || m.id === 'F47') {
      await p.locator('.fd-network button').nth(1).click();
      assert.ok(await p.locator('.fd-network line.cut').count());
      assert.match(await p.locator('.fd-linkinfo').textContent(), /Cut/);
      assert.ok(await p.locator('.fd-network line.live').count());
      await layout(p, m.id + ' offline');
    }
    const trials = trialsFor(m.id);
    for (const [k, prediction] of [/^yes$/i, /^show me$/i].entries()) {
      const t = experiment(m.make(0), trials[k]);
      await btn(p, prediction, '.fd-trial').click();
      assert.equal(await p.locator('.fd-trial samp').innerText(), t.observed.reading);
      const text = await p.locator('.fd-trial').textContent();
      assert.ok(text.includes(t.why) && text.includes(t.observed.label), m.id);
      assert.ok(text.includes(k ? 'Observed' : t.observed.ok ? 'As predicted' : 'Different result'));
      for (const id of Object.keys(trials[k][0])) assert.equal(await p.locator('#fd-' + id).inputValue(), String(t.config[id]));
      await layout(p, m.id + ' prediction ' + k);
      if (!k) await btn(p, /compare another/i).click();
    }
    await btn(p, /introduce fault/i).click();
    assert.equal(await p.locator('.fd-trial samp').count(), 0);
    assert.ok(await p.locator('.fd-readings .miss').count());
    await btn(p, /restore example/i).click();
    assert.equal(await record(p, m), null);
    await btn(p, /take guided/i).click();
    await solve(p, m, false);
    await p.setViewportSize(i % 2 ? laptop : mobile);
    await btn(p, /new solo site/i).click();
    assert.equal(await p.locator('.fd-notes,.fd-trial').count(), 0);
    assert.equal(await btn(p, /explain all faults|back to example/i).count(), 0);
    await solve(p, m, true);
    await p.keyboard.press('Escape');
    await p.locator('.fd-rail').waitFor();
    assert.deepEqual(errors, []);
    if ((i + 1) % 5 === 0) console.log('PASS guided and solo through ' + m.id);
  }
  assert.deepEqual(await p.locator('.fd-numbers b').allTextContents(), [String(FIELD_MISSIONS.length), String(FIELD_MISSIONS.length), '0']);
  assert.equal(await p.evaluate(() => localStorage.getItem('signalzero.exam.v1') || localStorage.getItem('signalzero.progress.v1')), null);
  // Start the recheck from the board with a later clock and restore an
  // invalid half-typed address. A stale tab must not undo a signed receipt.
  await p.addInitScript(gap => { const now = Date.now(); Date.now = () => now + gap; }, DAY + 3000);
  await p.reload();
  await p.locator('.fd-intro').waitFor();
  await btn(p, /recheck.*F01/i).click();
  await solve(p, FIELD_MISSIONS[0], true);
  assert.match(await p.locator('.fd-seal').textContent(), /rechecked/i);
  await p.goto(url + '?field=F03');
  await btn(p, /go solo/i).click();
  await p.locator('#fd-relay').fill('10.15.');
  assert.ok(await btn(p, /deploy settings/i).isDisabled());
  await p.reload();
  assert.equal(await p.locator('#fd-relay').inputValue(), '10.15.');
  await btn(p, /discard draft/i).click();
  await btn(p, /request coaching/i).click();
  await btn(p, /stay solo/i, '.ask-ov').click();
  assert.equal((await record(p, FIELD_MISSIONS[2])).active.assisted, false);
  await btn(p, /request coaching/i).click();
  await btn(p, /use coaching/i, '.ask-ov').click();
  await btn(p, /explain all faults/i).click();
  await btn(p, /show one solution/i).click();
  await p.reload();
  assert.match(await p.locator('.fd-ticket').textContent(), /one working setup/i);
  const stale = await p.context().newPage();
  collect(stale);
  await stale.goto(url + '?field=F03');
  await stale.locator('#fd-relay').waitFor();
  await solve(p, FIELD_MISSIONS[2], false);
  await stale.locator('#fd-relay').fill('10.0.0.1');
  await stale.locator('.fd-board').waitFor();
  assert.match(await stale.locator('.fd-notice').textContent(), /another tab/i);
  assert.equal((await record(p, FIELD_MISSIONS[2])).active, null);
  console.log('PASS delayed recheck, invalid draft, coaching conversion, stale tab');
  await p.context().close();
}

async function welcome() {
  for (const viewport of [laptop, mobile]) {
    const p = await browser.newPage({ viewport });
    collect(p);
    await firstWatch(p, url);
    await p.context().close();
  }
  console.log('PASS two live pings, diagram keyboard, packet comparison and clean start on laptop and phone');
}

async function connections() {
  const p = await browser.newPage({ viewport: laptop });
  collect(p);
  await p.goto(url + (engine === 'chromium' ? '?q=low' : '?desk'));
  await p.waitForFunction(() => window.SZ && !document.getElementById('loading'), null, { timeout: 90000 });
  await p.evaluate(() => { window.SZ.world.frame = () => {}; });
  await btn(p, /skill evidence/i, '#title').click();
  await btn(p, /practice plan for 2\.3/i, '.ladder').click();
  await p.locator('.fp-row[data-obj="2.3"][open]').waitFor();
  await btn(p, /leave desk/i).click();
  await p.locator('.ladder').waitFor();
  await p.keyboard.press('Escape');
  await btn(p, /field missions/i, '#title').click();
  await p.locator('.fd-intro').waitFor();
  await btn(p, /network\+ practice plan/i).click();
  await p.locator('[data-domain="3"]').click();
  const page = p.locator('[data-obj="3.1"]');
  await page.locator('.fp-course summary').click();
  await page.locator('[data-practical]').first().click();
  await btn(p,/check my work/i,'.ex').waitFor();
  await btn(p,/^exit$/i,'.ex-top').click();
  await page.locator('.fp-night summary').click();
  await page.locator('[data-night="3.1"]').click();
  assert.equal(await p.locator('#shift-topic').inputValue(),'3.1');
  await p.keyboard.press('Escape');
  await p.locator('[data-obj="3.1"][open]').waitFor();
  await p.keyboard.press('Escape');
  await btn(p, /training route/i).click();
  await btn(p, /start lesson 1\b/i).waitFor();
  await p.locator('[data-workshop=L01]').click();
  await btn(p, /exit lesson/i, '.bench').click();
  await btn(p, /resume lesson 1\b/i).waitFor();
  assert.match(await p.locator('[data-workshop=L01]').innerText(), /resume/i);
  await p.locator('[data-route=F03]').click();
  await p.locator('[data-lab=L02]').click();
  await btn(p, /exit lesson/i, '.bench').click();
  await btn(p, /resume console lab/i).waitFor();
  await p.keyboard.press('Escape');
  await p.locator('.rt-night summary').click();
  await p.locator('[data-room=M01]').click();
  await btn(p, /start incident/i, '.overlay').click();
  await p.keyboard.press('Escape');
  await btn(p, /back to the training route/i, '.overlay').click();
  await p.locator('.rt-layout').waitFor();
  assert.equal(await p.evaluate(() => localStorage.getItem('signalzero.save.v3')), null);
  await p.keyboard.press('Escape');
  await p.keyboard.press('Escape');
  await btn(p, /begin night shift/i, '#title').click();
  await p.locator('.pages button').filter({ hasText: 'Follow the cord' }).click();
  await p.locator('.fd-monitor').waitFor();
  const before = await p.evaluate(() => JSON.stringify(window.SZ.eng.s));
  await btn(p, /take guided/i).click();
  await solve(p, FIELD_MISSIONS[0], false);
  assert.equal(await p.evaluate(s => JSON.stringify(window.SZ.eng.s) === s, before), true, 'paused shift changed');
  await btn(p, /back to shift/i).click();
  assert.ok(await btn(p, /start incident/i, '.overlay').isVisible());
  await p.reload();
  await btn(p, /open the course/i, '#title').click({ timeout: 90000 });
  await p.locator('.ex .x-course .x-row').first().click();
  await btn(p, /F01.*Follow the cord/i, '.ex .x-foot').click();
  await p.locator('.fd-monitor').waitFor();
  await btn(p, /back to course/i).click();
  assert.ok(await p.locator('.ex .x-page').isVisible());
  await p.context().close();
  console.log('PASS title → work order → original briefing, course manual round trip');
}

async function flat() {
  const p = await browser.newPage({ viewport: mobile });
  collect(p);
  await noRenderer(p);
  await p.goto(url);
  const home=p.locator('.day-home');
  await home.waitFor();
  await p.evaluate(()=>document.fonts.ready);
  for(const size of [laptop,{width:921,height:600},{width:1152,height:691},{width:1366,height:800},
    {width:1600,height:841},{width:320,height:568},{width:844,height:390},mobile]){
    await p.setViewportSize(size);
    const bad=await home.evaluate(el=>[...el.querySelectorAll('section, nav, button, h1, header, footer')].filter(e=>{
      const rect=e.getBoundingClientRect();
      return rect.left<0 || rect.right>innerWidth+1 || (e.tagName==='BUTTON' && e.scrollWidth>e.clientWidth+1);
    }).map(e=>e.className));
    assert.deepEqual(bad,[]);
    if(size.width>920) {
      const clipped=await p.locator('#loading').evaluate(el=>el.scrollHeight-el.clientHeight);
      assert.ok(clipped<=1,'Day shift overflowed by '+clipped+'px at '+size.width+'×'+size.height);
    }
  }
  const day=id=>home.locator('[data-day="'+id+'"]');
  await day('lesson').click();
  await p.locator('.bn-tour').waitFor();
  await btn(p,/exit lesson/i,'.bench').click();
  await p.locator('.rt-route').waitFor();
  await btn(p,/back to title/i).click();
  assert.match(await day('lesson').innerText(),/resume/i);
  await day('review').click();
  await p.locator('.rv-panel').waitFor();
  await btn(p,/back to title/i).click();
  await btn(p, /field missions/i, '#loading').click();
  await p.locator('.fd-intro').waitFor();
  await p.keyboard.press('Escape');
  await btn(p, /open the exam course/i, '#loading').click();
  await btn(p,/start reading/i,'.x-next').click();
  const parts=p.locator('.x-page > section:visible');
  assert.equal(await parts.count(),1);
  await p.locator('.x-recall .x-opt button').first().click();
  const reply=await p.locator('.x-recall .x-res').textContent();
  await p.locator('.x-try-job').click();
  await btn(p, /back to course/i).click();
  assert.equal(await p.locator('.x-recall .x-res').textContent(),reply);
  assert.deepEqual(await p.evaluate(()=>window.__SZ__.exam().st.items),{});
  await p.locator('.x-next-part').click();
  await p.locator('.x-next-part').click();
  assert.equal(await parts.getAttribute('id'),'s-hops');
  await btn(p,/open the lesson/i,'.ex .x-game').first().click();
  await p.locator('.bench').waitFor();
  await btn(p,/exit lesson/i,'.bench').click();
  await p.locator('.ex [data-view="manual"]').waitFor();
  assert.match(await p.locator('.ex .x-view').innerText(),/seven OSI layers/i);
  assert.equal(await parts.count(),1);
  assert.equal(await parts.getAttribute('id'),'s-hops');
  await btn(p,/whole page/i,'.x-guide').click();
  assert.ok(await parts.count()>1);
  await btn(p,/manual/i,'.ex-nav').click();
  await btn(p,/record/i,'.ex-nav').click();
  await btn(p, /day shift.*field missions/i, '.ex').click();
  await btn(p, /back to course/i).click();
  await p.locator('.ex .x-record').waitFor();
  await p.goto(url + '?field=F01&playtest');
  assert.equal(await p.locator('.fd').count(), 0);
  await p.context().close();
  console.log('PASS WebGL-free missions, course and playtest isolation');
}

async function lessons() {
  const p = await browser.newPage({ viewport: laptop });
  collect(p);
  try { await serviceLessons(p, url); }
  finally { await p.context().close(); }
}

async function copper() {
  const p = await browser.newPage({ viewport: laptop });
  collect(p);
  try { await copperLesson(p, url); }
  finally { await p.context().close(); }
}

async function clinic() {
  const p = await browser.newPage({ viewport: laptop });
  collect(p);
  try { await clinicLesson(p, url); }
  finally { await p.context().close(); }
}

async function subnets() {
  const p = await browser.newPage({ viewport: laptop });
  collect(p);
  try { await subnetLesson(p, url); }
  finally { await p.context().close(); }
}

async function review() {
  const context=await browser.newContext({viewport:laptop});
  const p=await context.newPage();
  collect(p);
  try { await changeReview(p,url,layout,collect); }
  finally { await p.context().close(); }
}

async function rechecks() {
  const p = await browser.newPage({ viewport: laptop });
  collect(p);
  try { await checkRepeats(p, url); }
  finally { await p.context().close(); }
}

async function light() {
  const p = await browser.newPage({ viewport: laptop });
  collect(p);
  try { await lightLesson(p,url); }
  finally { await p.context().close(); }
}

async function power() {
  const p = await browser.newPage({ viewport: laptop });
  collect(p);
  try { await powerLesson(p,url); }
  finally { await p.context().close(); }
}

async function monitor() {
  const p = await browser.newPage({ viewport: laptop });
  collect(p);
  try { await monitorLesson(p,url); }
  finally { await p.context().close(); }
}

async function quality() {
  const p = await browser.newPage({ viewport: laptop });
  collect(p);
  try { await qualityLesson(p,url); }
  finally { await p.context().close(); }
}

async function identity() {
  const p = await browser.newPage({ viewport: laptop });
  collect(p);
  try { await identityLesson(p,url); }
  finally { await p.context().close(); }
}

async function filter() {
  const p = await browser.newPage({ viewport: laptop });
  collect(p);
  try { await filterLesson(p,url); }
  finally { await p.context().close(); }
}

async function tunnel() {
  const p = await browser.newPage({ viewport: laptop });
  collect(p);
  try { await tunnelLesson(p,url); }
  finally { await p.context().close(); }
}

async function commission() {
  const p = await browser.newPage({ viewport: laptop });
  collect(p);
  try { await commissionLesson(p,url); }
  finally { await p.context().close(); }
}

async function translation() {
  const p = await browser.newPage({ viewport: laptop });
  collect(p);
  try { await translationLesson(p,url); }
  finally { await p.context().close(); }
}

async function daybreak() {
  const p = await browser.newPage({ viewport: laptop });
  collect(p);
  try { await daybreakLesson(p,url); }
  finally { await p.context().close(); }
}

async function recovery() {
  const p = await browser.newPage({ viewport: laptop });
  collect(p);
  try { await recoveryLesson(p, url); }
  finally { await p.context().close(); }
}

async function recall() {
  const p = await browser.newPage({ viewport: laptop });
  collect(p);
  try { await recallLines(p,url); }
  finally { await p.context().close(); }
}

async function reading() {
  const p = await browser.newPage({ viewport: laptop });
  collect(p);
  try { await inspectReadings(p,url); }
  finally { await p.context().close(); }
}

async function offers() {
  const p = await browser.newPage({ viewport: laptop });
  collect(p);
  try { await offersLesson(p, url); }
  finally { await p.context().close(); }
}

async function change() {
  const p = await browser.newPage({ viewport: laptop });
  collect(p);
  try { await changeLesson(p, url); }
  finally { await p.context().close(); }
}

async function radio() {
  const p = await browser.newPage({ viewport: laptop });
  collect(p);
  try { await radioLesson(p, url); }
  finally { await p.context().close(); }
}

async function ospf() {
  const p = await browser.newPage({ viewport: laptop });
  collect(p);
  try { await ospfLesson(p, url); }
  finally { await p.context().close(); }
}

async function dual() {
  const p = await browser.newPage({ viewport: laptop });
  collect(p);
  try { await dualLesson(p, url); }
  finally { await p.context().close(); }
}

async function networks() {
  const p = await browser.newPage({ viewport: laptop });
  collect(p);
  try { await networkLessons(p, url); }
  finally { await p.context().close(); }
}

async function offline() {
  // WebKit's offline switch rejects even file: documents. Block every HTTP
  // request explicitly there. Firefox can open a local file when offline
  // but rejects a fulfilled HTTP route. Chromium can use either path.
  const direct = process.env.SZ_TEST_FILE || engine !== 'chromium';
  const p = await browser.newPage({ viewport: laptop, offline: engine !== 'webkit' });
  const entry = (direct ? artifact.href : url) + '?field=route';
  collect(p, entry);
  if (direct) await p.route(/^https?:/, route => route.abort());
  else await p.route(entry, route => route.fulfill({ contentType: 'text/html; charset=utf-8', body: html }));
  const first = FIELD_MISSIONS[0];
  await p.goto(entry);
  await p.locator('[data-take=F01]').click();
  await btn(p, /take guided/i).click();
  const started = await record(p, first);
  await p.reload();
  await p.locator('[data-take=F01]').click();
  await p.locator('.fd-settings').waitFor();
  assert.deepEqual((await record(p, first)).active, started.active);
  await solve(p, first, false);
  await p.reload();
  await p.locator('[data-take=F01]').click();
  await solve(p, first, true);
  assert.deepEqual(errors, []);
  await p.context().close();
  console.log('PASS offline HTML resumes a draft and advances to a separate solo site');
}

async function catalog() {
  const p = await browser.newPage({ viewport: { width: 320, height: 680 } });
  collect(p);
  await p.goto(url + '?field');
  const input = p.getByRole('searchbox', { name: /find field work/i });
  const filter = p.getByRole('combobox', { name: /filter field work/i });
  const rows = p.locator('[data-result]');
  await input.fill('DHCP');
  await layout(p, 'narrow search');
  assert.equal(await rows.first().getAttribute('data-result'), 'F03');
  await input.fill('show ip route');
  await input.press('Enter');
  assert.equal(await p.locator(':focus').getAttribute('data-result'), 'F92');
  await p.keyboard.press('Enter');
  await p.locator('.fd-ticket').waitFor();
  await p.keyboard.press('Escape');
  assert.equal(await input.inputValue(), 'show ip route');
  assert.equal(await p.locator(':focus').getAttribute('data-result'), 'F92');
  await p.keyboard.press('Escape');
  assert.equal(await input.inputValue(), '');
  await input.fill('zzzzz');
  await input.press('Enter');
  assert.equal(await rows.count(), 0);
  await input.press('Escape');
  await filter.selectOption('calls');
  assert.equal(await rows.count(), CALLS.length);
  await layout(p, 'narrow call search');
  assert.deepEqual(await p.evaluate(() => Object.keys(localStorage)), []);
  await input.fill('D1');
  await input.press('Enter');
  await p.locator('.dp-idle').waitFor();
  await btn(p, /Results/i, '.fd-head').click();
  assert.equal(await rows.count(), 1);
  await btn(p, /^Clear$/i, '.fd-find').click();
  await p.setViewportSize(laptop);
  await input.fill('F1');
  await rows.click();
  await btn(p, /take guided/i).click();
  await p.keyboard.press('Escape');
  await input.clear();
  await filter.selectOption('active');
  assert.equal(await rows.count(), 2);
  await p.locator('[data-result=F01]').click();
  await solve(p, FIELD_MISSIONS[0], false);
  await p.keyboard.press('Escape');
  await filter.selectOption('solo');
  await rows.click();
  await solve(p, FIELD_MISSIONS[0], true);
  await p.keyboard.press('Escape');
  assert.equal(await rows.count(), 0);
  await filter.selectOption('due');
  assert.equal(await rows.count(), 0);
  await p.addInitScript(gap => { const now = Date.now(); Date.now = () => now + gap; }, DAY + 3000);
  await p.reload();
  await filter.selectOption('due');
  await rows.click();
  await solve(p, FIELD_MISSIONS[0], true);
  assert.match(await p.locator('.fd-seal').textContent(), /rechecked/i);
  await p.context().close();
  console.log('PASS field search by command, ID and progress, keyboard return, calls and rechecks');
}

async function route() {
  const p = await browser.newPage({ viewport: mobile });
  collect(p);
  await p.goto(url + '?field=route');
  const stages = p.locator('.rt-nav button');
  assert.equal(await stages.count(), 7);
  const find = p.getByRole('searchbox', { name:'Find a console lesson' });
  await find.fill('show ip nat translations');
  assert.equal(await p.locator('.ll-index [data-lesson]').getAttribute('data-lesson'), 'L16');
  assert.match(await p.locator('.ll-index h3').innerText(), /05/);
  await find.press('Escape');
  assert.equal(await p.locator('.ll-unit').count(), 6);
  await p.locator('.rt-jump').click();
  assert.ok(await p.locator('.rt-list h3').evaluate(el=>document.activeElement===el));
  const found = new Set(), incidents = [];
  for (let i = 6; i >= 0; i--) {
    await stages.nth(i).click();
    const items = await p.locator('[data-route]').evaluateAll(els => els.map(e => e.dataset.route));
    assert.equal(items.length, 20);
    items.forEach(id => found.add(id));
    await p.locator('.rt-night summary').click();
    const replays=await p.locator('.rt-night button').evaluateAll(els=>els.map(e=>e.dataset.room));
    const expected=MISSIONS.filter(m=>items.includes(primerFor(m.id)?.id)).map(m=>m.id);
    assert.deepEqual(replays,expected,'desk replays match the field jobs in this stage');
    incidents.push(...replays);
    await layout(p, 'stage ' + i);
  }
  assert.equal(found.size, 140);
  assert.deepEqual(incidents.sort(),MISSIONS.map(m=>m.id).sort());
  assert.equal(await p.locator('#view canvas').count(),0,'browsing the route needs no renderer');
  assert.deepEqual(await p.evaluate(() => Object.keys(localStorage)), []);
  for (const id of ['F01','F02','F03','F04','F05','F12']) {
    await p.locator('[data-take=' + id + ']').click();
    const m = fieldMission(id);
    if (id === 'F01') {
      await p.locator('[data-lab=L06]').click();
      await btn(p, /exit lesson/i, '.bench').click();
      assert.match(await p.locator('.fd-ticket h2').innerText(), /follow the cord/i);
      await btn(p, /resume console lab/i).waitFor();
      await p.keyboard.press('Escape');
      await p.locator('[data-take=F01]').click();
      await btn(p, /take guided/i).click();
      await solve(p, m, false);
      await p.locator('[data-workshop=L06]').waitFor();
      await p.reload();
      await p.locator('[data-take=F01]').click();
    } else await btn(p, /go solo/i).click();
    await solve(p, m, true);
  }
  await p.locator('[data-take=D01]').click();
  await p.locator('.dp-idle').waitFor();
  const d = CALLS[0];
  const s = await p.evaluate(key => JSON.parse(localStorage.getItem(key)).active, DISPATCH_KEY + d.id);
  await p.keyboard.press('Escape');
  await p.locator('.rt-layout [data-take=D01]').click();
  for (const [i, station] of d.stations.entries()) {
    if (!(s.mask & (1 << i))) continue;
    const job = fieldMission(station.field).make(s.slots[i].n);
    await p.locator('[data-probe="' + i + '"]').click();
    const missed = job.read(settings(job)).tests.findIndex(t => !t.ok);
    await p.locator('[data-reading="' + missed + '"]').click();
    for (const f of job.fields) {
      const input = p.locator('#fd-' + f.id);
      if (f.options) await input.selectOption(String(f.ref));
      else await input.fill(String(f.ref));
    }
    await btn(p, /^deploy settings$/i).click();
    await btn(p, /^test site$/i).click();
  }
  await btn(p, /call back.*verify all/i).click();
  await p.locator('.dp-done [data-take=F06]').click();
  await p.locator('#fd-net0').waitFor();
  await p.keyboard.press('Escape');
  assert.match(await p.locator('.rt-list .fd-led').innerText(), /6 solo.*1 calls? closed/i);
  assert.equal(await p.evaluate(() => localStorage.getItem('signalzero.exam.v1')), null);
  await p.context().close();
  console.log('PASS route from example to solo, mixed call and onward after a reload');
}

async function signals() {
  const p = await browser.newPage({ viewport: { width: 320, height: 680 } });
  collect(p);
  const pane = p.locator('.fd-follow');
  for (const m of FIELD_MISSIONS) {
    await p.goto(url + '?field=' + m.id);
    await pane.waitFor();
    const job = m.make(0), paths = job.read(settings(job, 'ref')).follow;
    for (const path of paths) {
      if (paths.length > 1) await pane.getByRole('button', { name: path.name, exact: true }).click();
      const last = path.steps.at(-1);
      await pane.locator('.fd-stages button').last().click();
      assert.equal(await pane.locator('samp').textContent(), last.detail);
      assert.equal(await pane.locator('.fd-stage p').textContent(),last.why);
      assert.doesNotMatch(await pane.locator('.fd-stage').innerText(),/undefined|\[object Object\]|\bNaN\b/);
      if(last.working)assert.equal(await pane.locator('.fd-working').textContent(),last.working);
      await layout(p, m.id + ' · ' + path.name);
    }
    await btn(p, /introduce fault/i).click();
    const failure = job.read(settings(job)).follow.find(t => !t.steps.at(-1).ok);
    assert.ok(failure);
    const jump = btn(p, /^first stop$/i, '.fd-follow');
    if (await jump.isVisible()) await jump.click();
    assert.equal(await pane.locator('samp').textContent(), failure.steps.at(-1).detail);
    assert.match(await pane.locator('.fd-scope').innerText(), /STOP/);
    if(+m.id.slice(1)>10)assert.ok(await pane.locator('.fd-earlier').isVisible(),m.id+' · prior reading');
    if (m.id === 'F03') {
      await btn(p, /previous/i, '.fd-follow').click();
      await btn(p, /next step/i, '.fd-follow').click();
      assert.match(await pane.locator('samp').textContent(), /No Discover/);
      await p.locator('#fd-relay').fill('10.30.10.10');
      assert.match(await pane.locator('samp').textContent(), /giaddr/);
    }
    assert.equal(await record(p,m), null);
    await btn(p, /take guided job/i).click();
    await pane.locator('summary').click();
    assert.ok(await pane.locator('.fd-stage').isVisible());
    await layout(p, 'guided ' + m.id);
  }
  await p.context().close();
  console.log('PASS guided field traces, service stops and live edits');
}

async function instruments() {
  const p = await browser.newPage({ viewport: mobile });
  collect(p);
  await p.goto(url + '?field=F63');
  const rack = p.locator('.fd-rack');
  assert.equal(await rack.locator('div').count(), 14);
  assert.ok(await rack.locator('.placed').count());
  await p.locator('#fd-base').fill('1');
  await rack.locator('.collision').first().waitFor();
  await layout(p, 'shelf conflict');
  for (const m of FIELD_MISSIONS) {
    const job = m.make(0), { diagram } = job.read(settings(job, 'ref'));
    if (diagram?.type !== 'records') continue;
    await p.goto(url + '?field=' + m.id);
    const panel = p.locator('.fd-records');
    await panel.waitFor();
    for (const [name, output] of diagram.pages) {
      const b = panel.getByRole('button', { name, exact: true });
      await b.click();
      assert.equal(await b.getAttribute('aria-pressed'), 'true');
      assert.equal(await panel.locator('[aria-pressed=true]').count(), 1);
      assert.equal(await panel.locator('pre').textContent(), output);
      await layout(p, m.id + ' ' + name);
    }
    if (diagram.commands) {
      const input = panel.getByRole('textbox', { name: 'Test kit command' });
      const readout = panel.locator('pre');
      await input.fill('missing tool');
      await input.press('Enter');
      assert.match(await panel.locator('.fd-kit-msg').textContent(), /No matching/);
      assert.equal(await readout.textContent(), diagram.pages.at(-1)[1]);
      for (const [i, [cmd, why]] of diagram.commands.entries()) {
        await input.fill(' ' + cmd.toUpperCase().replaceAll(' ', '  ') + ' ');
        await input.press('Enter');
        assert.equal(await panel.locator('.fd-kit-msg').textContent(), '');
        assert.equal(await readout.textContent(), diagram.pages[i][1]);
        assert.equal(await panel.locator('.fd-sub').textContent(), why);
      }
      await panel.locator('summary').click();
      assert.equal(await panel.locator('.fd-kit samp').count(), diagram.commands.length);
      await layout(p, m.id + ' tool kit');
    }
    assert.equal(await record(p,m), null);
  }
  await p.context().close();
  console.log('PASS live rack placement and mobile evidence panels');
}

async function plan() {
  const p = await browser.newPage({ viewport: laptop });
  collect(p);
  await p.goto(url + '?field');
  await btn(p, /network\+ practice plan/i).click();
  await p.locator('.fp-download summary').click();
  const download = p.waitForEvent('download',{timeout:9000});
  await p.locator('[data-download=practice]').click();
  const file = await download;
  assert.match(file.suggestedFilename(),/^signal-zero-practice-.*\.csv$/);
  const csv = fs.readFileSync(await file.path(),'utf8');
  assert.equal(csv.trim().split('\r\n').length,26);
  assert.match(csv,/Hint-free night ticket/);
  const domains = p.locator('.fp-domains button');
  assert.equal(await domains.count(), 5);
  const seen = new Set(), practicals = new Set();
  for (let i = 0; i < 5; ++i) {
    await p.setViewportSize(i % 2 ? mobile : laptop);
    await domains.nth(i).click();
    const rows = p.locator('.fp-row');
    for (let j = 0; j < await rows.count(); ++j) {
      const row = rows.nth(j);
      const id = await row.getAttribute('data-obj');
      seen.add(id);
      if (j) await row.locator(':scope > summary').click();
      const first = await row.locator('button[data-order]').first().getAttribute('data-order');
      assert.ok(FIELD_MISSIONS.find(item => item.id === first)?.objectives.includes(id), id);
      assert.equal(await row.locator('.fp-action').innerText(), fieldMission(first).action);
      for (const group of await row.locator('.fp-points').all()) await group.locator('summary').click();
      const applied = await row.locator('.fp-points').first().locator('[data-point]').evaluateAll(els => els.map(e => e.dataset.point));
      assert.deepEqual(new Set(applied), new Set(FIELD_MISSIONS.flatMap(m => m.applied.filter(k => k.startsWith(id + '.')))));
      for(const details of await row.locator('.fp-course,.fp-labs,.fp-calls').all())
        await details.locator('summary').click();
      for(const item of await row.locator('[data-practical]').all()) practicals.add(await item.getAttribute('data-practical'));
      await layout(p, 'plan ' + id);
    }
  }
  assert.equal(seen.size, 25);
  assert.equal(practicals.size,47);
  assert.deepEqual(await p.evaluate(() => Object.keys(localStorage)), []);
  await p.setViewportSize(mobile);
  await p.goto(url + '?field=plan-2.3');
  const target = p.locator('.fp-row[data-obj="2.3"][open]');
  await target.waitFor();
  await target.locator('.fp-course summary').click();
  await target.locator('button[data-practical]').first().click();
  await btn(p,/check my work/i,'.ex').waitFor();
  await btn(p,/^exit$/i,'.ex-top').click();
  await target.waitFor();
  await target.locator('.fp-calls summary').click();
  await target.locator('[data-call]').first().click();
  await p.locator('.dp-idle').waitFor();
  await p.keyboard.press('Escape');
  await target.waitFor();
  await target.getByRole('button', { name: /read 2\.3/i }).click();
  await p.locator('.ex .x-page').waitFor();
  assert.match(await p.locator('.ex .x-page').innerText(), /wireless/i);
  await btn(p, /^exit$/i, '.ex-top').click();
  await target.waitFor();
  await target.locator('button[data-order]').first().click();
  assert.match(await p.locator('.fd-location').textContent(), /F16/);
  await p.keyboard.press('Escape');
  await target.waitFor();
  await p.goto(url+'?field=plan-1.1');
  await p.locator('.fp-row[open] .fp-labs summary').click();
  await p.locator('.fp-row[open] [data-lab=L01]').click();
  await btn(p,/exit lesson/i,'.bench').click();
  await p.locator('.fp-row[data-obj="1.1"][open]').waitFor();
  await p.goto(url + '?field=plan-2.3');
  await target.getByRole('button', { name: /practice questions/i }).click();
  await p.locator('.x-session .x-card').waitFor();
  assert.equal(await p.evaluate(() => Object.keys(localStorage).some(k => k.startsWith('signalzero.field.'))), false);
  await p.context().close();
  console.log('PASS all 25 objectives, saved links to workbench, course and practice');
}

async function dispatch() {
  const p = await (await browser.newContext({ viewport: laptop })).newPage();
  collect(p);
  await p.goto(url + '?field');
  await btn(p, /dispatch calls/i).click();
  const file = id => p.evaluate(key => JSON.parse(localStorage.getItem(key)), DISPATCH_KEY + id);
  const probe = i => p.locator('[data-probe="' + i + '"]').click();
  const flag = j => p.locator('[data-reading="' + j + '"]').click();
  const callBack = () => btn(p, /call back.*verify all/i).click();
  await p.locator('.dp-roster').waitFor();
  await layout(p, 'Dispatch desk');
  await btn(p, /two stations/i).click();
  let stale;
  for (const [k, c] of CALLS.entries()) {
    await p.setViewportSize(k % 2 ? laptop : mobile);
    await p.locator('[data-call=' + c.id + ']').click();
    await p.locator('.dp-idle').waitFor();
    assert.equal(await p.locator('.fd-settings,.fd-monitor,.fd-trial,.fd-notes').count(), 0);
    const s = (await file(c.id)).active;
    await layout(p, c.id + ' ticket');
    const indices = [0, 1, 2];
    const bad = indices.filter(i => s.mask & (1 << i));
    assert.equal(bad.length, 2, c.id);
    if (k === 0) {
      await probe(indices.find(i => !bad.includes(i)));
      await flag(0);
      await p.locator('.dp-response').waitFor();
      assert.equal(await p.locator('.fd-settings').count(), 0);
      await callBack();
      assert.match(await p.locator('.dp-hold').innerText(), /Hold/);
    }
    for (const [a, i] of bad.entries()) {
      await probe(i);
      await p.locator('.dp-probe').getByText('Site plan and limits', { exact: true }).click();
      await layout(p, c.id + ' measurements');
      assert.equal(await p.locator('.fd-settings,.fd-readings').count(), 0);
      const m = fieldMission(c.stations[i].field), job = m.make(s.slots[i].n);
      const report = job.read(settings(job));
      assert.deepEqual(await p.locator('.dp-readings samp').allTextContents(), report.tests.map(t => t.reading));
      await flag(report.tests.findIndex(t => !t.ok));
      await p.locator('.dp-repair').waitFor();
      await layout(p, c.id + ' repair');
      for (const f of job.fields) {
        const input = p.locator('#fd-' + f.id);
        if (f.options) await input.selectOption(String(f.ref));
        else await input.fill(String(f.ref));
      }
      if (!k && !a) {
        // Reopen this exact work order from its URL without losing its draft.
        await p.goto(url + '?field=' + c.id);
        await p.locator('.dp-repair').waitFor();
        for (const f of job.fields) assert.equal(await p.locator('#fd-' + f.id).inputValue(), String(f.ref));
        stale = await p.context().newPage();
        collect(stale);
        await stale.goto(url + '?field=' + c.id);
        await stale.locator('.dp-repair').waitFor();
      }
      assert.ok(await btn(p, /test site/i).isDisabled());
      await btn(p, /^Deploy settings$/i).click();
      assert.equal((await file(c.id)).completed, 0);
      await btn(p, /^Test site$/i).click();
      await p.locator('.dp-idle').waitFor();
      if (!a) {
        await callBack();
        assert.match(await p.locator('.dp-hold').innerText(), /Hold/);
      }
    }
    await callBack();
    await p.locator('.dp-done').waitFor();
    assert.equal((await file(c.id)).supported, k ? 1 : 0);
    assert.equal(await p.locator('.dp-log').count(), 3);
    const saved=await file(c.id);
    assert.equal(await p.locator('.dp-log .fd-undo').count(),saved.last.slots.filter(slot=>slot.changes).length);
    if(!k) {
      const copy=p.locator('.dp-log .fd-undo').first();
      await copy.locator('summary').click();
      await copy.locator('[data-undo="show"]').click();
      assert.deepEqual(await file(c.id),saved);
    }
    await p.locator('.dp-log summary').first().click();
    await layout(p, c.id + ' report');
    if (!k) {
      await btn(stale, /^deploy settings$/i).click();
      await stale.locator('.fd-board').waitFor();
      assert.match(await stale.locator('.fd-notice').textContent(), /another tab/i);
      assert.equal((await file(c.id)).active, null);
      await stale.close();
    }
    await btn(p, /^all calls$/i).click();
    await btn(p, /two stations/i).click();
    if ((k + 1) % 5 === 0) console.log('PASS dispatch through ' + c.id);
  }
  await btn(p, /one station$/i).click();
  const last = (await file('D01')).last;
  await p.locator('[data-call=D01]').click();
  await btn(p, /new assignment/i).click();
  const next = (await file('D01')).active;
  assert.ok([1,2,4].includes(next.mask));
  assert.ok(next.slots.every((s,i) => s.n !== last.slots[i].n));
  assert.ok(await p.evaluate(key => Object.keys(localStorage).every(k => k.startsWith(key)), DISPATCH_KEY));
  await p.keyboard.press('Escape');
  await p.locator('.dp-roster').waitFor();
  await p.keyboard.press('Escape');
  await p.locator('.fd-board').waitFor();
  await p.context().close();
  console.log('PASS dispatch rollback protection, drafts, replay and credit isolation');
}

try {
  for (const test of [offline, catalog, welcome, reading, recall, lessons, networks, copper, clinic, subnets, dual, ospf, radio, change, offers, recovery, daybreak, translation, light, power, monitor, quality, identity, filter, tunnel, commission, rechecks, plan, review, route, signals, instruments, questions, reverse, walkthrough, exercise, dispatch, flat, connections]) {
    if (process.argv.length === 2 || process.argv.slice(2).includes(test.name)) await test();
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  server.close();
}
