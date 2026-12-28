// A learner's first objective, including the return visit. Use only on-screen
// controls and a test clock so the two fresh sites and the course case are repeatable.
import assert from 'node:assert/strict';
import { launchBrowser, noRenderer } from './portable.mjs';
import { at } from './practice-site.mjs';
import { firstOrder } from './first-order.mjs';

const browser = await launchBrowser(true);
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.setDefaultTimeout(22000);
const click = name => page.getByRole('button', { name, exact: true }).click();
const tile = id => page.locator('[data-training="' + id + '"]');
const field = page.frameLocator('dialog[aria-label="Relief shift"] iframe');
const press = (key, value = '') => field.locator('button[data-do="' + key + '"][data-v="' + value + '"]:visible').first().click();
const receipt = () => field.getByRole('button', { name: 'Continue practice set 1.1' }).click();
const fit = async selector => {
  const overflow = await page.locator(selector).evaluate(el => el.scrollWidth - el.clientWidth);
  assert.ok(overflow <= 1, selector + ' overflowed by ' + overflow);
};

try {
  await noRenderer(page);
  await page.clock.setFixedTime(new Date('2026-12-28T02:17:09Z'));
  await page.goto(at() + '?desk&practice=1.1');
  await click('Read 1.1');
  const example = page.locator('.x-page .set-example');
  await example.locator('summary').first().click();
  await example.locator('[data-predict="null"]').click();
  await example.locator('.fd-follow summary').click();
  await example.getByRole('button', { name: 'First stop' }).click();
  await fit('.x-page');
  await example.locator('select').selectOption('Switch Gi1');
  await example.locator('[data-apply-example]').click();
  await example.getByRole('button', { name: /Open field job/ }).click();
  await page.getByRole('button', { name: /Back to course/i }).first().click();
  await example.getByRole('button', { name: /Back to the page/ }).click();
  await click('Exit');
  assert.equal(await page.locator('[data-training].done').count(), 0);
  console.log('PASS Manual experiment, field bench, return to reading, no grades for practice');
  await tile('R01').click();
  await firstOrder(field);
  await receipt();
  await tile('R03').click();
  await field.getByText('R03 / 01', { exact: true }).waitFor();
  for (const k of [5, 6, 2]) {
    await press('measure', k);
    await press(k === 2 ? 'control' : 'problem', k);
  }
  await press('prepare');
  await field.locator('[data-field="3"]').fill('21');
  await field.locator('[data-field="4"]').fill('111');
  await press('deploy');
  for (const k of [5, 6, 2]) await press('measure', k);
  await press('sign');
  // Putting the PC back on the wrong VLAN has no effect on the printer.
  await press('judge', 0);
  await press('judge', 3);
  await press('submit');
  await field.getByText('Independent repair', { exact: true }).first().waitFor();
  await receipt();
  await page.getByText(/Both repairs are on file/).waitFor();
  assert.equal(await page.locator('[data-training].done').count(), 2);
  console.log('PASS Guided patching then a new solo site with voice and PC VLANs');

  await tile('frame-by-hop').click();
  const practical = page.locator('.ex .x-job');
  await practical.waitFor();
  assert.match(await practical.innerText(), /points 3 and 4/i);
  // The reply is on the server LAN at 4, then crosses the transit link at
  // 3. Both IPs survive, the router rebuilds the frame and subtracts one TTL.
  const mac = ['27:1e', '34:2b', '1e:59', '20:8f'];
  const ip = ['10.84.78.66', '10.84.78.66', '10.84.1.24', '10.84.1.24'];
  for (const [i, address] of [...mac, ...ip].entries()) {
    await practical.locator('select').nth(i).selectOption(address);
  }
  await practical.locator('input').nth(0).fill('63');
  await practical.locator('input').nth(1).fill('64');
  await click('Check my work');
  await page.getByText(/10 of 10 right/).first().waitFor();
  await click('Exit');
  await page.getByText(/All three tasks are on file/).waitFor();
  assert.equal(await page.locator('[data-training].done').count(), 3);
  console.log('PASS Course practical with fresh addresses and three tasks on file');

  await page.clock.setFixedTime(new Date('2026-12-30T02:17:09Z'));
  await page.reload();
  await page.getByText(/Take R03 solo again/).waitFor();
  await tile('R03').click();
  const repeat = await field.getByText(/^R03 \/ \d+$/).innerText();
  assert.equal(repeat, 'R03 / 06');
  // The PC is already working this time. The phone also needs the
  // advertised policy, so reusing the first repair would fail here.
  for (const k of [5, 6]) {
    await press('measure', k);
    await press(k === 5 ? 'control' : 'problem', k);
  }
  await press('prepare');
  assert.equal(await field.locator('[data-field="3"]').inputValue(), '26');
  await field.locator('[data-field="4"]').fill('116');
  await field.locator('[data-field="5"]').selectOption('Send');
  await press('deploy');
  for (const k of [5, 6]) await press('measure', k);
  await press('sign');
  // Suppressing the voice policy affects the phone, not the bundled uplink.
  await press('judge', 0);
  await press('judge', 3);
  await press('submit');
  await receipt();
  await page.getByText(/All three tasks and your delayed solo repair/).waitFor();
  await page.reload();
  await page.getByText(/Repeated on another day/).waitFor();
  assert.deepEqual(errors, []);
  console.log('PASS Delayed recheck on another layout · ' + repeat);
} catch (e) {
  if (errors.length) console.error(errors);
  throw e;
} finally {
  await browser.close();
}
