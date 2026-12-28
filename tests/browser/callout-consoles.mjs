// Play the same case through real console windows on a touch desk and in the WebGL room.
// After a build run node tests/browser/callout-consoles.mjs [desk|room].
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LAB_LOGIN } from '../../src/cli/ssh.js';
import { CALLS } from '../../src/content/callouts.js';
import { launchBrowser } from './portable.mjs';

const html = readFileSync(process.env.SZ_HTML || new URL('../../dist/signal-zero.html', import.meta.url));
const records = 'https://clinic.ops.example/health';

async function play(desk) {
  const browser = await launchBrowser(desk);
  try {
    const page = await browser.newPage(desk ? { viewport: { width: 360, height: 740 }, hasTouch: true } :
      { viewport: { width: 1200, height: 768 } });
    const errors = [];
    page.on('pageerror', error => errors.push(String(error.stack || error)));
    page.on('console', item => { if (item.type() === 'error') errors.push(item.text()); });
    page.setDefaultTimeout(60000);
    const button = name => page.getByRole('button', { name, exact: true });
    const command = page.locator('.cmdline input');
    const send = async (...lines) => {
      for (const line of lines) {
        await command.fill(line);
        await command.press('Enter');
      }
    };
    const station = async (id, guided = false) => {
      if (await command.isVisible()) await command.press('Escape');
      if (desk && guided) await page.locator('.dk-jump[data-to="' + id + '"]').click();
      else await page.evaluate(id => window.__SZ__.open(id), id);
      await command.waitFor();
      assert.equal(await page.evaluate(() => window.SZ.term.devId), id);
    };
    const take = async (number, guided) => {
      const call = CALLS[number - 1];
      await page.evaluate(({ call, guided }) => window.SZ.startChallenge({
        call, guided, seed: call.seeds[0], faults: call.faults.length,
      }), { call, guided });
      await page.locator('[data-take-call="' + call.id + '"]').click();
    };
    const saved = () => page.evaluate(() => localStorage.getItem('signalzero.save.v3'));
    const verify = () => page.waitForFunction(() => window.SZ.lastEval?.status === 'verify');
    const closed = () => page.locator('.proof-slip').waitFor();
    await page.route('**/*', route => {
      if (route.request().resourceType() === 'document')
        return route.fulfill({ contentType: 'text/html; charset=utf-8', body: html });
      errors.push('Unexpected request ' + route.request().url());
      return route.abort();
    });
    await page.goto('http://127.0.0.1/' + (desk ? '?desk' : '?q=low'));
    await page.waitForFunction(() => window.SZ && !document.getElementById('loading'));
    assert.equal(await page.evaluate(() => window.SZ.desk), desk);
    assert.equal(await page.locator('#view canvas').count(), desk ? 0 : 1);
    await page.evaluate(() => window.SZ.newCampaign());
    await button('Start incident').click();
    await page.evaluate(() => window.SZ.quitToTitle());
    const campaign = await saved();
    assert.equal(JSON.parse(campaign).camp.index, 0);

    await take(1, true);
    await station('NURSE-STATION', true);
    await send('ipconfig /all');
    await station('DIST-SW-B', true);
    await send('enable', 'show interfaces status', 'configure terminal', 'interface g0/2');
    assert.equal(await button('no shutdown').count(), 0);
    await send('not-a-command');
    assert.match(await page.locator('.term').innerText(), /type no shutdown/);
    await send('no shutdown', 'end');
    await verify();
    await station('DISPATCH-01');
    await send('curl ' + records);
    assert.equal(await page.evaluate(() => window.SZ.challenge.done), false);
    await station('NURSE-STATION', true);
    await send('curl -k ' + records);
    assert.match(await page.locator('.term').innerText(), /skipped certificate validation/);
    assert.equal(await page.evaluate(() => window.SZ.challenge.done), false);
    await send('curl ' + records);
    await closed();
    assert.match(await page.locator('.proof-slip').innerText(), /HTTP 200/);
    await button('Review the readings').click();
    await button('Compare after repair').click();
    await button('Back to report').click();
    assert.deepEqual(await page.evaluate(() => [window.SZ.challenge.hints, window.SZ.progress.callouts.C01.closed,
      !!window.SZ.progress.callouts.C01.firstSolo, window.SZ.progress.challenges.length]), [0, 1, false, 0]);

    await button('New layout').click();
    await button('Solo').click();
    await button('Take the ticket').click();
    assert.equal(await page.evaluate(() => window.SZ.coach.active), false);
    await station('DIST-SW-B');
    await send('enable', 'sh int stat', 'configure terminal', 'interface g0/2', 'no shutdown', 'end');
    await verify();
    await station('NURSE-STATION');
    await send('curl ' + records);
    await closed();
    const row = await page.evaluate(() => window.SZ.progress.callouts.C01);
    assert.equal(row.closed, 2);
    assert.equal(row.firstSolo.seed, CALLS[0].seeds[1]);
    await button('Title screen').click();
    assert.equal(await saved(), campaign);

    if (desk) {
      await take(48, true);
      const played = new Set();
      for (;;) {
        await page.waitForFunction(() => !window.SZ.challenge.checking);
        const step = await page.evaluate(() => {
          const app = window.SZ, current = app.coach.current();
          if (app.challenge.done) return null;
          return { id: current.id, where: current.where, text: current.text,
            active: app.term.ov && app.term.devId };
        });
        if (!step) break;
        assert.ok(!played.has(step.id), 'Coach stalled on ' + step.id);
        played.add(step.id);
        if (step.active !== step.where) await station(step.where, true);
        await send(step.text);
        if (step.text.startsWith('ssh ')) await send(LAB_LOGIN.password);
      }
      await closed();
      const readings = await page.locator('.proof-slip li').allTextContents();
      assert.equal(readings.length, 4);
      assert.match(readings[1], /CORE-SRV.*IPv6 · HTTP 200/);
      assert.match(readings[3], /BRANCH-PC.*IPv4 · HTTP 200/);
      await button('Review the readings').click();
      await button('Fault 3').click();
      await button('Compare after repair').click();
      const pane = page.locator('.duty-example .bd');
      assert.ok(await pane.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
      await button('Back to report').click();
      await button('All calls').click();
      await page.locator('[data-case="C48"].done').waitFor();
      await button('Title screen').click();
      assert.equal(await saved(), campaign);
      console.log('PASS', 'Three faults, branch session, IPv6, four readings and a free review on a narrow screen');
    }

    await take(8, false);
    await station('STAFF-LAPTOP');
    if (desk) await button('Goals').click();
    await page.locator('.hintbtn').click();
    assert.equal(await page.evaluate(() => window.SZ.coach.active), true);
    if (desk) await button('Goals').click();
    await send('ipconfig /all');
    await station('CORE-SRV', true);
    await send('cat /etc/dhcp/dhcpd.conf', 'nano /etc/dhcp/dhcpd.conf');
    const editor = page.locator('.editor textarea');
    const scope = await editor.inputValue();
    const fixed = scope.replace(/(option routers 10\.\d+\.\d+\.)254;/, (_, prefix) => prefix + '1;');
    assert.notEqual(fixed, scope);
    await editor.fill(fixed);
    await editor.press('Control+s');
    await editor.press('Control+x');
    assert.match(await page.locator('.coachside').textContent(), /Validate the file/);
    assert.equal(await page.evaluate(() => window.SZ.challenge.hints), 1);
    assert.equal(await saved(), campaign);
    assert.deepEqual(errors, []);
    console.log('PASS', desk ? 'Touch desk' : '3D room', 'guided proof, solo retry, assisted file edit and unchanged campaign');
  } finally {
    await browser.close();
  }
}

if (process.argv[2] !== 'room') await play(true);
if (process.argv[2] !== 'desk') await play(false);
