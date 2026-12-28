// Run with node tests/browser/relief.mjs after npm run build and npx playwright install chromium.
import assert from 'node:assert/strict';
import { launchBrowser } from './portable.mjs';
import { at } from './practice-site.mjs';

const browser = await launchBrowser();
const errors = [];
try {
  for (const width of [320, 768, 1366]) {
    const ctx = await browser.newContext({ viewport: { width, height: 760 } });
    const p = await ctx.newPage();
    p.on('pageerror', err => errors.push(String(err)));
    const click = (action, key = '') => p.locator(`button[data-do="${action}"][data-v="${key}"]:visible`).first().click();
    async function fits() {
      const overflow = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert.ok(overflow <= 1, width + 'px screen overflowed by ' + overflow);
    }
    await p.goto(at('relief-shift.html'));
    await p.getByRole('heading', {name:'Two green lights'}).waitFor();
    await fits();
    const guide = p.locator('[data-fold="concept0"]');
    await guide.locator('summary').first().click();
    await guide.getByText('Check your reasoning').click();
    await guide.getByText(/Trace it to the port assigned/).waitFor();
    await fits();
    await guide.locator('summary').first().click();
    for (const k of [0,1,2]) {
      await click('measure', k);
      await click(k === 2 ? 'control' : 'problem', k);
    }
    await click('prepare');
    await click('trace');
    await click('demonstrate', 0);
    await p.getByText(/One experiment/).first().waitFor();
    await fits();
    await click('cord', 0);
    await click('socket', '01');
    assert.equal(await p.locator('[data-field="0"]').inputValue(), '01');
    await p.getByText(/Two cords share a socket/).waitFor();
    await p.locator('[data-field="1"]').selectOption('02');
    assert.equal(await p.getByText(/One experiment/).count(), 0);
    assert.equal(await p.getByText(/Two cords share a socket/).count(), 0);
    await click('trace');
    await p.getByText(/The copy passes/).first().waitFor();
    await fits();
    await click('deploy');
    for (const k of [0,1,2]) await click('measure', k);
    await click('sign');
    await click('judge', 0);
    await p.reload();
    await p.locator('[data-choice="0"][aria-pressed="true"]').waitFor();
    await click('judge', 2);
    await click('submit');
    await p.getByText('Site restored', {exact:false}).first().waitFor();
    await fits();
    await click('board');
    await p.locator('[data-area]').selectOption('9');
    await click('solo', 49);
    await p.getByRole('heading', {name:'The departure board'}).waitFor();
    assert.equal(await p.getByText(/Pocket guide/).count(),0);
    await fits();
    await click('board');
    await p.locator('[data-area]').selectOption('23');
    await click('guide', 119);
    await p.getByRole('heading', {name:'The first train home'}).waitFor();
    await p.getByText(/minimum 4/).first().waitFor();
    await fits();
    await p.reload();
    await p.getByRole('heading', {name:'The first train home'}).waitFor();
    await ctx.close();
  }
  const p = await browser.newPage();
  p.on('pageerror', err => errors.push(String(err)));
  // Simulate an offline browser which permits the campaign save but blocks field storage.
  await p.addInitScript(() => {
    const get = Storage.prototype.getItem;
    Storage.prototype.getItem = function (key) {
      if (key === 'signalzero.relief.v1') throw new DOMException('Storage blocked', 'SecurityError');
      return get.call(this, key);
    };
  });
  await p.goto(at('signal-zero.html'));
  await p.getByRole('button', {name:/Practice sets/}).click();
  const launch = p.locator('[data-relief-launch]:visible').first();
  await launch.click();
  const relief = p.frameLocator('dialog[aria-label="Relief shift"] iframe');
  await relief.getByRole('heading', {name:'Work board'}).waitFor();
  await relief.getByRole('button', {name:'Resume R01'}).click();
  await relief.getByRole('heading', {name:'Two green lights'}).waitFor();
  await relief.getByText(/Progress is kept in this window only/).waitFor();
  await relief.locator('button[data-do="measure"][data-v="0"]:visible').first().click();
  await relief.getByRole('button', { name: 'Mark a fault' }).waitFor();
  await p.getByRole('button', {name:/Return to SIGNAL/}).click();
  await launch.click();
  await relief.getByRole('button', {name:'Resume R01'}).click();
  await relief.getByRole('button', { name: 'Mark a fault' }).waitFor();
  await p.getByRole('button', {name:/Return to SIGNAL/}).click();
  await launch.waitFor();
  assert.equal(await p.locator('dialog[aria-label="Relief shift"]').count(), 0);
  await p.goto(at('signal-zero.html') + '?playtest=relief');
  await p.waitForSelector('#title, #loading .fail');
  assert.equal(await p.locator('[data-relief-launch]').count(), 0);
  assert.deepEqual(errors, []);
  console.log('Relief shift · standalone, resume, mobile and title checks passed.');
} finally {
  await browser.close();
}
