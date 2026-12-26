import assert from 'node:assert/strict';
import { CLINIC_LESSON as L } from '../../src/content/clinic-lesson.js';
import { BENCH } from '../../src/content/bench.js';
import { actions, trials, faults } from '../clinic-repairs.mjs';
import { tab, typed, edit, record, runLessons } from './service-lessons.mjs';
import { panel } from './copper-lesson.mjs';

async function prepare(p, step) {
  if (step.id === 'baseline') {
    assert.equal(await p.locator('.bn-devtab').count(),6);
    assert.equal(await p.locator('.bn-proof .is-pending').count(),5);
    await p.locator('.bn-plan summary').click();
    assert.match(await p.locator('.bn-plan').innerText(),/Gi0\/0.10/);
  }
  if (step.id === 'wiring') {
    await p.setViewportSize({width:360,height:800});
    await tab(p,'lesson');
  }
}

async function inspect(p,_lesson,step,i) {
  if (step.id === 'baseline' && i === 3) {
    await p.locator('.bn-check-link').click();
    assert.equal(await p.locator('.bn-proof .is-pass').count(),4);
    assert.ok(await p.locator('.bn-proof').evaluate(el => document.activeElement === el));
  }
  if (step.id === 'compare' && i === 3) assert.match(await p.locator('.bn-flist').textContent(), /ARP/);
}

async function resumeClinic(p) {
  await p.getByRole('button',{ name:/exit lesson/i }).click();
  await p.locator('[data-lesson=L07]').click();
}

async function solve(p,lesson,step,ticket) {
  const site = step.fresh.variant, v = BENCH[site];
  const report = p.locator('.bn-proof');
  await tab(p,'lesson');
  if (step.id === 'transfer') {
    assert.equal(await p.locator('.bn-plan[open]').count(),1);
    assert.match(await p.locator('.bn-plan').innerText(),new RegExp(v.SRV));
    assert.equal(await p.locator('.bn-card .chip, .bn-card .bn-opt').count(),0);
  }
  const test = async items => {
    for (const [dev,...lines] of items) {
      if (dev === 'panel') await panel(p,...lines);
      else if (dev === 'edit') await edit(p,v);
      else await typed(p,dev,...lines);
    }
  };
  const [a,b] = faults(ticket);
  const verify = trials(v);
  await test(verify);
  await p.locator('.bn-check-link').click();
  assert.ok(await report.locator('.is-fail').count());
  if (step.id === 'wiring') {
    assert.equal(await report.locator('.is-fail').count(),5);
    assert.equal(await report.locator('.is-pending').count(),0);
  }
  await test(actions(a,site));
  assert.ok(await report.locator('.is-stale').count());
  await test(verify);
  assert.ok(await report.locator('.is-fail').count());
  await test(actions(b,site));
  await test(verify.slice(0,-1));
  assert.equal(await report.locator('.is-pass').count(),4);
  if (step.id === 'transfer') {
    await resumeClinic(p);
    await p.locator('.bn-resume').waitFor();
    assert.equal(await report.locator('.is-pass').count(),4);
    assert.match(await p.locator('.bn-devtab.on').textContent(), /PC-B/);
    assert.match(await p.locator('.bn-out').textContent(), /nslookup/);
    assert.equal(await p.locator('.bn-stamp').count(),0);
  }
  await test(verify.slice(-1));
}

async function repeat(p,lesson,result) {
  const card = p.locator('.bn-card');
  assert.equal(result.rounds.length,1);
  assert.ok(result.firstSolo);
  await card.getByRole('button',{ name:/another clinic/i }).click();
  await p.locator('.bn-plan[open]').waitFor();
  await p.setViewportSize({width:1366,height:768});
  // The independent retry is saved as soon as the learner asks for help.
  await card.getByRole('button',{name:/stuck/i}).click();
  const draw = await record(p,lesson.id);
  assert.notEqual(result.transferSite,draw.transferSite);
  assert.ok(faults(draw.transferFault).every(f => !faults(result.transferFault).includes(f)));
  assert.ok(draw.gaveUp.transfer);
  const step = lesson.makeTransfer(draw.transferSite,draw.transferFault);
  assert.equal(await card.locator('h2').textContent(),step.title);
  await solve(p,lesson,step,draw.transferFault);
  await card.getByRole('button',{ name:/continue/i }).click();
  await card.locator('textarea').fill('I took the repair hint on this call.');
  await resumeClinic(p);
  assert.equal(await card.locator('textarea').inputValue(),'I took the repair hint on this call.');
  await card.getByRole('button',{ name:/submit/i }).click();
  await card.locator('.bn-opt').nth(step.check.options.findIndex(o => o.fault !== draw.transferFault)).click();
  await resumeClinic(p);
  assert.equal(await card.locator('.bn-opt.wrong').count(),1);
  assert.equal(await card.locator('.bn-opt:enabled').count(),0);
  assert.equal(await card.locator('.bn-comparison strong').textContent(),step.check.options.find(o=>o.fault===draw.transferFault).text);
  assert.equal(await card.locator('.bn-quote').innerText(),'I took the repair hint on this call.');
  assert.ok(await card.locator('.bn-pair').count()>=2);
  await card.getByRole('button',{ name:/continue/i }).click();
  const report = await card.locator('.bn-rounds').innerText();
  assert.match(report,/used Show me/);
  assert.match(report,/Recent calls\s+\/\s+2/i);
  assert.match(report,/Review which causes/);
}

export async function clinicLesson(p, url) {
  await runLessons(p,url,[L],solve,inspect,prepare,repeat);
  await p.getByRole('button',{name:/new clinic/i}).click();
  await p.locator('.bn-plan[open]').waitFor();
  assert.match(await p.locator('.bn-card h2').innerText(),/sign off/i);
  await p.getByRole('button',{name:/exit lesson/i}).click();
  await p.getByRole('button',{name:/resume lesson 7/i}).waitFor();
  assert.equal(await p.getByRole('button',{name:/new clinic/i}).count(),0);
  console.log('PASS clinic capstone across two sites, two independent faults, five readings and assisted retry');
}
