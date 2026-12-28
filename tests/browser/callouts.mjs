// Run with node tests/browser/callouts.mjs after a build and npx playwright install chromium.
import assert from 'node:assert/strict';
import { launchBrowser } from './portable.mjs';
import { at } from './practice-site.mjs';

// Test the menus on the 2D desk as well as the default room.
const game = at() + (process.env.SZ_DESK ? '?desk' : '?q=low');

async function smokeFollowUp(page) {
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  await page.goto(game);
  await page.locator('#title').waitFor({ timeout: 60000 });
  await page.getByRole('button', { name: /Begin night shift/ }).click();
  await page.getByRole('button', { name: 'Start incident' }).click();
  await page.evaluate(() => {
    const app = window.SZ;
    app.patch('P01', 'P04');
    const console = app.testApi();
    console.run('ACCESS-SW', 'enable');
    console.run('ACCESS-SW', 'show interfaces status');
  });
  const guided = page.locator('[data-follow-up="R01-guide"]');
  await guided.waitFor({ timeout: 60000 });
  const snapshot = () => page.evaluate(() => [window.SZ.campaign.mission.id,
    window.SZ.campaign.st.results.length, window.SZ.progress.missions.M01.completions]);
  assert.deepEqual(await snapshot(), ['M01', 1, 1]);
  for (const mode of ['guide', 'solo']) {
    const link = page.locator('[data-follow-up="R01-' + mode + '"]');
    await link.click();
    const field = page.frameLocator('dialog[aria-label="Relief shift"] iframe');
    await field.getByRole('heading', { name: 'Two green lights' }).waitFor();
    assert.equal(await field.locator('html').getAttribute('data-relief-open'), 'R01-' + mode);
    if (mode === 'guide') {
      const press = (key, value = '') => field.locator(`button[data-do="${key}"][data-v="${value}"]:visible`).first().click();
      for (const k of [0, 1, 2]) {
        await press('measure', k);
        await press(k === 2 ? 'control' : 'problem', k);
      }
      await press('prepare');
      await press('cord', 0);
      await press('socket', '01');
      await press('cord', 1);
      await press('socket', '02');
      await press('deploy');
      for (const k of [0, 1, 2]) await press('measure', k);
      await press('sign');
      // The label printer is still online while the visitor loses its port.
      await press('judge', 1);
      await press('judge', 2);
      await press('submit');
      await field.getByText('Both predictions held', { exact: false }).first().waitFor();
    }
    await page.getByRole('button', { name: /Return to SIGNAL/ }).click();
    await link.waitFor();
    await page.getByText('Compare the two repairs').waitFor();
    assert.deepEqual(await snapshot(), ['M01', 1, 1]);
  }
  await page.getByRole('button', { name: 'Next incident' }).click();
  await page.getByRole('button', { name: 'Start incident' }).waitFor();
  assert.deepEqual(await snapshot(), ['M02', 1, 1]);
  assert.deepEqual(errors, []);
}

async function smokeCallDesk(page) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const url = game;
  await page.goto(url);
  await page.locator('#title').waitFor({timeout: 60000});
  await page.getByRole('button', {name: /Skill evidence/}).click();
  const summary = page.locator('[data-training-summary]');
  assert.match(await summary.innerText(), /0 \/ 168 files repaired/);
  await summary.locator('summary').click();
  assert.equal(await summary.locator('[data-train-topic]').count(), 25);
  await summary.locator('[data-train-topic="1.3"]').click();
  assert.equal(await page.getByRole('combobox', {name: 'Network+ objective'}).inputValue(), '1.3');
  await page.getByRole('button', {name: 'Title screen', exact: true}).click();
  await page.getByRole('button', {name: /Practice sets/}).click();
  const picker = page.getByRole('combobox', { name: 'Network+ objective' });
  assert.equal(await picker.locator('option').count(), 25);
  await picker.selectOption('5.1');
  await page.locator('summary').filter({hasText:'More practice for 5.1'}).click();
  await page.locator('[data-more="R120-Guided"]').click();
  const finalCall = page.frameLocator('dialog[aria-label="Relief shift"] iframe');
  await finalCall.getByRole('heading', {name:'The first train home'}).waitFor();
  await page.getByRole('button', {name:/Return to SIGNAL/}).click();
  assert.equal(await picker.inputValue(), '5.1');
  await picker.selectOption('1.1');
  await page.locator('[data-training="R01"]').click();
  const desk = page.frameLocator('dialog[aria-label="Relief shift"] iframe');
  await desk.getByRole('heading', { name: 'Two green lights' }).waitFor();
  await desk.locator('[data-do="measure"][data-v="0"]').first().click();
  await page.getByRole('button', { name: /Return to SIGNAL/ }).click();
  await picker.selectOption('2.1');
  await page.locator('[data-training="C21"]').click();
  await page.locator('[data-take-call="C21"]').waitFor();
  await page.getByRole('button', { name: 'Practice sets', exact: true }).click();
  assert.equal(await picker.inputValue(), '2.1');
  await page.getByRole('button', { name: 'Title screen', exact: true }).click();
  await page.getByRole('button', {name: /Practice sets/}).click();
  await page.locator('[data-call-desk]').click();
  await page.locator('[data-case="C01"]').click();
  await page.locator('[data-guided="yes"]').click();
  await page.locator('[data-take-call="C01"]').click();
  assert.equal(await page.evaluate(() => window.SZ.coach.current().text), 'ipconfig /all');
  const consoleAt = async host => {
    await page.evaluate(dev => {
      const app = window.SZ;
      if (app.term.ov) app.closeOverlay();
      app.testApi().open(dev);
    }, host);
    return page.getByRole('textbox', {name: 'command', exact: true});
  };
  const send = async (box, text) => { await box.fill(text); await box.press('Enter'); };
  const ward = await consoleAt('NURSE-STATION');
  await send(ward, 'ipconfig /all');
  const floor = await consoleAt('DIST-SW-B');
  for (const line of ['enable', 'show interfaces status', 'configure terminal', 'interface g0/2']) await send(floor, line);
  assert.equal(await page.getByRole('button', {name: 'no shutdown', exact: true}).count(), 0);
  await send(floor, 'no shutdown');
  await page.waitForFunction(() => window.SZ.lastEval?.status === 'verify');
  await send(await consoleAt('DISPATCH-01'), 'curl https://clinic.ops.example/health');
  assert.equal(await page.evaluate(() => window.SZ.challenge.done), false);
  await send(await consoleAt('NURSE-STATION'), 'curl https://clinic.ops.example/health');
  await page.getByRole('button', {name: 'New layout', exact: true}).waitFor();
  const first = await page.evaluate(() => window.SZ.challenge.ch.seed);
  const check = await page.evaluate(() => ({
    record: window.SZ.progress.callouts.C01, tickets: window.SZ.progress.challenges.length,
  }));
  assert.equal(check.record.closed, 1);
  assert.equal(check.record.firstSolo, undefined);
  assert.equal(check.tickets, 0);
  await page.getByRole('button', {name: 'New layout', exact: true}).click();
  await page.locator('[data-guided="no"]').click();
  await page.locator('[data-take-call="C01"]').click();
  assert.notEqual(await page.evaluate(() => window.SZ.challenge.ch.seed), first);
  assert.equal(await page.evaluate(() => window.SZ.coach.active), false);
  await consoleAt('NURSE-STATION');
  await page.getByRole('button', { name: /Call the coach/ }).click();
  assert.equal(await page.evaluate(() => window.SZ.coach.active), true);
  await page.goto(at() + '?playtest=1');
  await page.locator('#title').waitFor();
  assert.equal(await page.getByRole('button', {name: /Call desk/}).count(), 0);
  assert.equal(await page.getByRole('button', {name: /Practice sets|Training route/}).count(), 0);
  assert.deepEqual(errors, []);
}

const browser = await launchBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 820 } });
  await smokeFollowUp(page);
  await page.close();
  const cases = await browser.newPage({ viewport: { width: 1366, height: 820 } });
  await smokeCallDesk(cases);
  console.log('Call desk · room consoles, user proof, guided and solo records and facilitator isolation passed.');
} finally {
  await browser.close();
}
