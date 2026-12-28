// Play every objective's experiments using only the visible instrument controls.
// SZ_BROWSER=firefox or webkit runs the same suite on another renderer.
import assert from 'node:assert/strict';
import { launchBrowser, noRenderer } from './portable.mjs';
import { firstOrder } from './first-order.mjs';
import { at } from './practice-site.mjs';
import { TRAINING } from '../../src/content/training.js';
import { fieldMission } from '../../src/field/index.js';
import { experiment, trialsFor } from '../../src/field/experiments.js';
import { FIELD_KEY } from '../../src/field/run.js';
import { PROGRESS_KEY } from '../../src/game/progress.js';
import { EXAM_KEY } from '../../src/game/exam.js';
import { SAVE_KEY } from '../../src/game/store.js';

const browser = await launchBrowser(true);
const errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 375, height: 780 }, reducedMotion: 'reduce' });
  page.setDefaultTimeout(15000);
  page.on('pageerror', e => errors.push(e.stack));
  await noRenderer(page);
  const button = name => page.getByRole('button', { name, exact: true });
  const picker = page.getByRole('combobox', { name: 'Network+ objective' });
  const lab = page.locator('.set-lab');
  const records = () => page.evaluate(keys => keys.map(k => localStorage.getItem(k)),
    [SAVE_KEY, FIELD_KEY, EXAM_KEY, PROGRESS_KEY, 'signalzero.relief.v1']);
  const fits = async () => {
    const bad = await page.locator('.card .bd,.set-lab,.set-example,.set-shelves,.mgrid').evaluateAll(els =>
      els.filter(el => el.offsetWidth && el.scrollWidth > el.clientWidth + 1).map(el => el.className));
    assert.deepEqual(bad, [], 'Horizontal overflow in ' + bad);
  };

  // Start in the no-WebGL lead-in, then use the same practice set from the 2D desk.
  await page.goto(at());
  await page.locator('[data-day="sets"]').click();
  await picker.waitFor();
  const original = await records();
  assert.equal(await picker.locator('option').count(), TRAINING.length);
  for (const topic of TRAINING) {
    await picker.selectOption(topic.id);
    assert.equal(await picker.inputValue(), topic.id);
    assert.equal(await page.locator('[data-training]').count(), 3);
    const m = fieldMission(topic.bench), job = m.make(0);
    assert.equal(await lab.getAttribute('data-experiment'), topic.bench);
    await page.locator('.set-example > summary').click();
    await fits();
    for (const [i, trial] of trialsFor(m.id).entries()) {
      const result = experiment(job, trial);
      const trace = lab.locator('.fd-follow');
      await trace.locator('summary').click();
      assert.equal(await trace.locator('.blocked').count(), 0, 'Working path should start healthy');
      await fits();
      const correct = i === 1;
      const guess = correct ? result.observed.ok : !result.observed.ok;
      await lab.locator('[data-predict="' + guess + '"]').click();
      assert.match(await lab.innerText(), correct ? /as predicted/i : /different result/i);
      assert.ok((await lab.textContent()).includes(result.why));
      const broken = result.report.follow.find(path => !path.steps.at(-1).ok).steps.at(-1);
      await trace.locator('summary').click();
      await trace.getByRole('button', { name: 'First stop' }).click();
      assert.equal(await trace.locator('.fd-stage.blocked samp').textContent(), broken.detail);
      assert.match(await trace.locator('.fd-earlier').innerText(), /working example/i);
      await lab.evaluate(el => el.scrollIntoView({ block: 'start' }));
      const offset = await page.locator('.card.compact').evaluate(el => el.scrollTop);
      assert.ok(Math.abs(offset) <= 1, 'Only the body of a printed form should scroll');
      await fits();
      // A prediction alone leaves real faults in the copy.
      await lab.locator('[data-apply-example]').click();
      assert.match(await lab.innerText(), /still failing/i);
      assert.ok(await lab.locator('.miss').count() > 0);
      for (const f of job.fields.filter(f => Object.hasOwn(trial[0], f.id))) {
        const control = lab.locator('[name="' + f.id + '"]');
        if (f.options) await control.selectOption(String(f.ref));
        else {
          await control.fill('bad');
          await lab.locator('[data-apply-example]').click();
          assert.equal(await control.getAttribute('aria-invalid'), 'true');
          await control.fill(String(f.ref));
        }
      }
      await lab.locator('[data-apply-example]').click();
      assert.match(await lab.innerText(), /restored/i);
      const answer = lab.locator('.set-answer');
      assert.ok(!(await answer.locator('p').isVisible()));
      await answer.locator('summary').click();
      assert.equal(await answer.locator('p').innerText(), topic.explain);
      await fits();
      assert.equal(await lab.locator('.pass').count(), result.report.tests.length);
      assert.equal(await lab.locator('.miss').count(), 0);
      assert.equal(await trace.locator('.blocked').count(), 0);
      assert.ok(await trace.locator('.fd-stage').isVisible());
      assert.ok((await trace.locator('.fd-earlier').innerText()).includes(broken.detail),
        'Same step should show the old fault after the repair');
      await fits();
      if (!i) await button('Try a second change').click();
      else await button('Back to the set').click();
    }
    console.log('PASS', topic.id, m.id, 'two predictions and repairs');
  }
  assert.deepEqual(await records(), original, 'Warm-ups should never update graded or saved work');
  // A four-button footer must leave enough room to read and operate the instrument.
  await picker.selectOption('1.7');
  for (const [width, height] of [[320, 568], [640, 360], [390, 844]]) {
    await page.setViewportSize({ width, height });
    await fits();
    const [available, footer] = await page.locator('.card').evaluate(card => [
      card.querySelector('.bd').clientHeight, card.querySelector('.ft').getBoundingClientRect().bottom,
    ]);
    assert.ok(available > height / 2, 'Too little space for the instrument on ' + width);
    assert.ok(footer <= height + 1);
  }
  await picker.selectOption('1.1');
  await page.locator('[data-training="R01"]').click();
  const field = page.frameLocator('dialog[aria-label="Relief shift"] iframe');
  await firstOrder(field);
  await field.getByRole('button', { name: 'Continue practice set 1.1' }).click();
  assert.equal(await picker.inputValue(), '1.1');
  await page.locator('[data-training="R01"].done').waitFor();
  assert.equal(await page.locator('.mtile.set-next').getAttribute('data-training'), 'R03');
  await page.getByText('Take R03 solo.', { exact: false }).waitFor();
  await page.locator('.set-bridge .set-answer summary').click();
  assert.equal(await page.locator('.set-bridge .set-answer p').innerText(), TRAINING[0].explain);
  assert.deepEqual((await records()).slice(0, 3), original.slice(0, 3), 'R01 cannot grade another mode');
  console.log('PASS Narrow and landscape phones, guided R01 receipt and solo R03 handoff');
  await picker.selectOption('2.3');
  await page.locator('[data-open-plan]').click();
  await page.locator('[data-set-topic="2.3"]').click();
  assert.equal(await picker.inputValue(), '2.3');
  await button('Read 2.3').click();
  await button('Exit').click();
  assert.equal(await picker.inputValue(), '2.3');
  await page.locator('[data-training="wifi-survey"]').click();
  await button('Exit').click();
  if (await button('Leave').isVisible()) await button('Leave').click();
  assert.equal(await picker.inputValue(), '2.3');
  await button('Title screen').click();
  await page.getByRole('button', { name: /^Training route/ }).click();
  await page.locator('[data-sets]').click();
  await picker.waitFor();
  assert.deepEqual(errors, []);
  console.log('PASS Practice plan, manual, practical and Training route links');

  for (const query of ['?practice=1.7', '?desk&practice=1.7']) {
    await page.goto(at() + query);
    await picker.waitFor();
    assert.equal(await picker.inputValue(), '1.7');
    await button('Title screen').click();
    await page.locator('#title').waitFor();
  }
  await page.goto(at() + '?practice=invalid');
  await page.locator('[data-day="sets"]').waitFor();
  assert.equal(await picker.count(), 0);
  assert.deepEqual(errors, []);
  console.log('PASS Practice links on a desk, a browser without WebGL and an unknown topic');
} catch (e) {
  if (errors.length) console.error(errors);
  throw e;
} finally {
  await browser.close();
}
