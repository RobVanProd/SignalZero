// npm run build && node tests/browser/upgrade.mjs [--legacy]
// SZ_HTML selects the new HTML. SZ_PREVIOUS_HTML can supply the original
// 60-incident HTML if git history is unavailable. --legacy also exercises
// the 65-incident desk and three older room-only builds from git.
// Set CHROMIUM_PATH if needed.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { launchBrowser } from './portable.mjs';
import { finishRelease } from '../upgrade-shift.mjs';
import { MISSIONS } from '../../src/content/missions.js';
import { firstOrder } from './first-order.mjs';

const artifact = 'dist/signal-zero.html';
const root = new URL('../../', import.meta.url);
const current = readFileSync(process.env.SZ_HTML || new URL(artifact, root));
const archive = ref => execFileSync('git', ['show', ref + ':' + artifact],
  { cwd: root, maxBuffer: 32 * 1024 * 1024 });
const previous = process.env.SZ_PREVIOUS_HTML ? readFileSync(process.env.SZ_PREVIOUS_HTML) : archive('c6d2215');
const saveKey = 'signalzero.save.v3', progressKey = 'signalzero.progress.v1';
const lessonKey = 'signalzero.lessons.v1', jobKey = 'signalzero.field.v1.F01';
const load = (p, key) => p.evaluate(k => JSON.parse(localStorage.getItem(k)), key);
const click = (p, name) => p.getByRole('button', { name }).click();
const quit = async p => {
  await p.keyboard.press('Escape');
  await click(p, /save .*quit to title/i);
  await p.locator('#title').waitFor();
};

// Only the document response changes. Both builds run at the same origin
// in a new, disposable browser profile. Never write or inject storage.
async function profile(browser, initial, test, room = false) {
  // A null initial build means exercise a completed shift in this release across two reloads.
  if (initial) assert.ok(!current.equals(initial), 'Select a new build in SZ_HTML');
  const ctx = await browser.newContext({
    viewport: { width: 1366, height: 820 }, reducedMotion: 'reduce', serviceWorkers: 'block',
  });
  try {
    const url = 'http://127.0.0.1/signal-zero.html';
    const p = await ctx.newPage();
    p.setDefaultTimeout(30000);
    const errors = [];
    p.on('pageerror', e => errors.push(e.stack || e.message));
    p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    let body = initial || current;
    await ctx.route('**/*', route => {
      const r = route.request();
      if (r.resourceType() === 'document' && r.url().split('?')[0] === url)
        return route.fulfill({ contentType: 'text/html; charset=utf-8', body });
      errors.push('Unexpected request ' + r.url().slice(0, 90));
      return route.abort();
    });
    const open = async desk => {
      const destination = url + (desk ? '?desk' : '?q=low');
      if (p.url() === destination) await p.reload();
      else await p.goto(destination);
      await p.waitForFunction(() => window.__SZ__ && !document.getElementById('loading'));
      assert.equal(await p.locator('#view canvas').count(), desk ? 0 : 1);
      if (desk) assert.equal(await p.evaluate(() => window.SZ.desk), true);
      assert.deepEqual(errors, []);
    };
    await open(!room);
    assert.equal(await load(p, saveKey), null);
    await test(p, async () => { body = current; await open(true); });
    assert.deepEqual(errors, []);
  } finally {
    await ctx.close();
  }
}

const completed = count => async (p, upgrade) => {
  await p.evaluate(() => window.__SZ__.app.newCampaign());
  await p.evaluate(finishRelease, count);
  const { camp, consoles } = await load(p, saveKey);
  const progress = await load(p, progressKey);
  const id = n => 'M' + String(n).padStart(2, '0');
  const final = id(count);
  assert.equal(camp.done, true);
  assert.equal(camp.phase, 'complete');
  assert.equal(camp.index, count - 1);
  assert.deepEqual(camp.results.map(r => r.id), Array.from({ length: count }, (_, i) => id(i + 1)));
  assert.equal(camp.hints.M01, 1);
  assert.deepEqual(consoles['DISPATCH-01'].hist, ['ipconfig /all']);
  assert.equal(progress.missions[final].completions, 1);
  if (count >= 60) assert.ok(camp.results.every(r => r.receipt?.length));

  await upgrade();
  const total = await p.evaluate(() => window.__SZ__.missionCount);
  assert.equal(total, MISSIONS.length, 'The built desk must include every campaign incident');
  assert.ok(total >= Math.max(count, 60));
  const continues = total > count, expected = continues ? id(count + 1) : final;
  for (let visit = 0; visit < 2; visit++) {
    const title = await p.locator('#title .stub').first().innerText();
    if (continues) {
      assert.match(title, new RegExp('Incident ' + (count + 1) + ' of ' + total, 'i'));
      await click(p, /continue night shift/i);
      if (!visit) await click(p, /^start incident/i);
      await p.locator('.dk-order').waitFor();
      assert.equal(await p.evaluate(() => window.SZ.lastEval.status), 'open');
    } else {
      assert.match(title, new RegExp('all ' + count + ' incidents.*closed', 'i'));
      await click(p, /read the shift report/i);
      await p.locator('.overlay table tbody').waitFor();
      assert.equal(await p.locator('.overlay table tbody tr').count(), count);
      const focus = p.locator('[data-shift-practice="hints"]');
      assert.match(await focus.innerText(), /M01/);
      if (!visit) {
        await focus.locator('[data-follow-up="R01-guide"]').click();
        const field = p.frameLocator('dialog[aria-label="Relief shift"] iframe');
        await firstOrder(field);
        await field.getByRole('button', { name: 'Compare with M01' }).click();
        assert.ok(await focus.locator('details').evaluate(d => d.open));
      }
      await focus.getByText('Compare the two repairs').waitFor();
      assert.ok(await focus.locator('[data-follow-up="R01-solo"]').isVisible());
    }
    const live = await p.evaluate(() => {
      const a = window.SZ;
      return { id: a.mission().id, state: a.campaign.st, history: a.consoles['DISPATCH-01'].hist };
    });
    assert.equal(live.id, expected);
    assert.equal(live.state.phase, continues ? 'main' : 'complete');
    assert.equal(live.state.done, !continues);
    assert.deepEqual(live.state.results, camp.results);
    assert.deepEqual(live.state.hints, camp.hints);
    assert.deepEqual(live.history, consoles['DISPATCH-01'].hist);
    if (continues) await quit(p);
    else await click(p, /^title screen$/i);
    const saved = await load(p, saveKey);
    assert.deepEqual(saved.camp.results, camp.results);
    assert.equal(saved.camp.index, continues ? count : count - 1);
    assert.equal(saved.camp.done, !continues);
    const credit = await load(p, progressKey);
    assert.deepEqual(credit.missions, progress.missions);
    assert.deepEqual(credit.objectives, progress.objectives);
    assert.deepEqual(credit.challenges, progress.challenges);
    if (!visit) await upgrade();
  }
  console.log('PASS', final, '→', continues ? expected : 'shift report',
    '· all results, hints, progress and command history survive a second save and reload');
};

// Save three distinct kinds of unfinished work in the same old profile.
// A repaired link still needs proof, an edited field order still needs
// deployment, and a console lesson has its own command history and network.
async function active(p, upgrade) {
  const send = async (selector, ...lines) => {
    const prompt = p.locator(selector);
    for (const s of lines) { await prompt.fill(s); await prompt.press('Enter'); }
  };
  const jump = id => p.locator('.dk-jump[data-to="' + id + '"]').click();
  const close = () => p.keyboard.press('Escape');
  const lesson = () => p.locator('#title .apprentice').click();
  const field = async () => {
    await click(p.locator('#title'), /field missions/i);
    await p.locator('[data-field=F01]').click();
  };
  const next = () => click(p.locator('.bn-card'), /^continue/i);

  await click(p.locator('#title'), /begin night shift/i);
  await click(p, /^start incident/i);
  await jump('HOLO');
  await close();
  await jump('ACCESS-SW');
  await p.locator('.hintbtn').click();
  await send('.cmdline input', 'enable', 'show interfaces status',
    'test cable-diagnostics tdr interface g0/1', 'show cable-diagnostics tdr interface g0/1');
  await close();
  await jump('PATCH');
  await p.locator('[data-port=P01]').click();
  await p.locator('[data-port=P04]').click();
  await close();
  await p.waitForFunction(() => window.SZ.lastEval.status === 'verify');
  await quit(p);
  const before = await load(p, saveKey);
  assert.equal(before.camp.hints.M01, 1);
  assert.ok(before.camp.coach.M01.length > 2);
  assert.equal(before.camp.results.length, 0);
  assert.ok(before.s.links['patch:P01-P04']);

  await lesson();
  await click(p, /start lesson now/i);
  await send('.bn-term input', 'ip -4 addr');
  await next();
  await p.locator('.bn-opt').filter({ hasText: '192.168.10.200' }).click();
  await next();
  await p.locator('.bn-opt').filter({ hasText: /PC-B is on the same network/i }).click();
  await send('.bn-term input', 'ping -c 3 192.168.10.12');
  await next();
  await p.locator('.bn-opt').filter({ hasText: /MAC is still in its neighbor table/i }).click();
  // The cache task needs all three readings. Leave the failed lookup for
  // the new build so restoring console text alone would fail this test.
  await send('.bn-term input', 'ip neigh', 'ping -c 1 192.168.10.12');
  await click(p, /exit lesson/i);
  const lab = (await load(p, lessonKey)).L01;
  assert.equal(lab.live.step, 'cache');
  assert.equal(lab.live.phase, 'task');
  assert.deepEqual(lab.live.consoles['PC-A'].hist.slice(-2), ['ip neigh', 'ping -c 1 192.168.10.12']);
  assert.ok(lab.completed.includes('local'));

  await field();
  await click(p, /take guided/i);
  await click(p, /^verify service$/i);
  const changes = await p.evaluate(() => window.SZ.fieldDesk.run.job.fields.map(f => [f.id, String(f.ref)]));
  for (const [key, choice] of changes) await p.locator('#fd-' + key).selectOption(choice);
  await click(p, /leave desk/i);
  const draft = await load(p, jobKey);
  assert.notDeepEqual(draft.active.config, draft.active.draft);
  assert.equal(draft.active.attempts, 1);
  assert.equal(draft.completed, 0);
  assert.deepEqual(await load(p, saveKey), before);
  await upgrade();

  await lesson();
  await p.locator('.bn-resume').waitFor();
  assert.deepEqual(await p.evaluate(() => {
    const r = window.__SZ__.lesson();
    return [r.step.id, r.phase, r.st.completed, r.st.predictions, r.consoles['PC-A'].hist];
  }), [lab.live.step, lab.live.phase, lab.completed, lab.predictions, lab.live.consoles['PC-A'].hist]);
  await send('.bn-term input', 'ping -c 2 192.168.10.99');
  await next();
  await p.locator('.bn-opt').filter({ hasText: /PC-A broadcast an ARP request/i }).click();
  await next();
  assert.equal(await p.evaluate(() => window.__SZ__.lesson().step.id), 'offnet');
  await click(p, /exit lesson/i);
  const advanced = (await load(p, lessonKey)).L01;
  assert.ok(advanced.completed.includes('cache'));

  await field();
  await p.locator('.fd-settings').waitFor();
  assert.deepEqual(await load(p, jobKey), draft);
  for (const [key, value] of changes) assert.equal(await p.locator('#fd-' + key).inputValue(), value);
  assert.ok(await p.getByRole('button', { name: /^verify service$/i }).isDisabled());
  await click(p, /^deploy settings$/i);
  await click(p, /^verify service$/i);
  await p.locator('.fd-seal').waitFor();
  await click(p, /leave desk/i);
  const closed = await load(p, jobKey);
  assert.equal(closed.active, null);
  assert.equal(closed.completed, 1);
  assert.equal(closed.history[0].n, draft.active.n);
  assert.equal(closed.history[0].solo, false);
  assert.equal(closed.history[0].attempts, 2);
  assert.deepEqual(await load(p, saveKey), before);

  await click(p, /continue night shift/i);
  await p.locator('.dk-order').waitFor();
  assert.deepEqual(await p.evaluate(() => {
    const a = window.SZ, st = a.campaign.st;
    return [a.mission().id, a.lastEval.status, st.hints, st.coach.M01, st.results,
      a.eng.s.links['patch:P01-P04'], a.consoles['ACCESS-SW'].hist];
  }), ['M01', 'verify', before.camp.hints, before.camp.coach.M01, [],
    before.s.links['patch:P01-P04'], before.consoles['ACCESS-SW'].hist]);
  await jump('ACCESS-SW');
  await send('.cmdline input', 'show interfaces status');
  await p.waitForFunction(() => performance.now() > window.SZ.scene?.skippableAt);
  await p.keyboard.press('Space');
  await click(p, /^next incident/i);
  await click(p, /^start incident/i);
  await quit(p);
  await upgrade();
  const { camp } = await load(p, saveKey);
  assert.equal(camp.index, 1);
  assert.deepEqual(camp.results.map(r => [r.id, r.hints, r.receipt[0].at]), [['M01', 1, 'ACCESS-SW']]);
  assert.deepEqual((await load(p, lessonKey)).L01, advanced);
  assert.deepEqual(await load(p, jobKey), closed);
  console.log('PASS M01 pending verification, L01 console and F01 draft resume, advance and save independently');
}

const browser = await launchBrowser(true);
try {
  await profile(browser, previous, active);
  await profile(browser, previous, completed(60));
  if (process.argv.includes('--legacy')) await profile(browser, archive('0278455'), completed(65));
  await profile(browser, null, completed(MISSIONS.length));
} finally {
  await browser.close();
}
if (process.argv.includes('--legacy')) {
  const room = await launchBrowser();
  try {
    for (const [ref, count] of [['4e8b8e2', 12], ['85b3662', 20], ['e352cdc', 40]])
      await profile(room, archive(ref), completed(count), true);
  } finally {
    await room.close();
  }
}
