// End-to-end browser test with REAL WebGL (Chromium + SwiftShader), not a mocked Three.js.
// Usage: npm run build && npm run test:browser
// Screenshots are written to tests/browser/out/ for human review.
const { chromium } = await import(process.env.SZ_ENGINE ? './engines.mjs' : 'playwright'); // Firefox and WebKit: see engines.mjs
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = path.join(root, 'tests/browser/out');
fs.mkdirSync(OUT, { recursive: true });
const html = fs.readFileSync(process.env.SZ_HTML || path.join(root, 'dist/signal-zero.html'));
const server = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); r.end(html); });
await new Promise(res => server.listen(0, res));
const url = `http://localhost:${server.address().port}/`;
const exe = process.env.CHROMIUM_PATH || undefined;
const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const results = [];
const step = async (name, fn) => {
  const t0 = Date.now();
  try { await fn(); results.push(`PASS ${name} (${Date.now() - t0} ms)`); } catch (e) { results.push(`FAIL ${name}: ${e.message}`); throw e; }
};

async function page(viewport, query, extra = {}) {
  const ctx = await browser.newContext({ viewport, ...extra });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', e => errors.push(String(e.stack || e)));
  p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await p.goto(url + query);
  await p.waitForFunction(() => window.__SZ__ && !document.getElementById('loading'), null, { timeout: 180000 });
  return { p, errors, ctx };
}

try {
  // SwiftShader renders on the CPU: close each page before opening the next so they do not compete.
  const { p, errors, ctx: desk } = await page({ width: 1366, height: 800 }, '?q=medium');
  await step('real WebGL2 context (not a mock)', async () => {
    const info = await p.evaluate(() => { const gl = document.querySelector('#view canvas').getContext('webgl2'); return { ok: !!gl, three: !!window.__SZ__.app.world.ctx.renderer.capabilities.isWebGL2 }; });
    assert.ok(info.three, 'renderer is WebGL2');
  });
  await step('title screen renders', async () => {
    await p.waitForSelector('#title .logo');
    await p.screenshot({ path: path.join(OUT, '01-title.png') });
  });
  await step('title: the name, the sentence and the small print can be read with the whole city lit', async () => {
    // ui.mjs measures every text that has a pane behind it; these stand on the picture, so the pixels decide
    const texts = await p.evaluate(() => {
      const a = window.__SZ__.app, lit = Object.fromEntries(Object.keys(a.world.city.states).map(k => [k, 'ok']));
      a.titleCity = lit; a.world.city.setDistricts(lit); a.world.city.settle();
      const out = [];
      for (const s of ['.tt-top span', '.logo .a', '.logo .b', '.lede', '.title-foot']) for (const e of document.querySelectorAll(`#title ${s}`)) {
        const r = document.createRange(), c = getComputedStyle(e);
        r.selectNodeContents(e);
        for (const b of r.getClientRects()) out.push({ text: e.textContent.trim().slice(0, 24), x: b.x, y: b.y, w: b.width, h: b.height, color: c.color.match(/[\d.]+/g).slice(0, 3).map(Number), need: parseFloat(c.fontSize) >= 24 ? 3 : 4.5 });
      }
      document.head.append(Object.assign(document.createElement('style'), { id: 'bare', textContent: '#title *{color:transparent!important} #title svg,#title i{visibility:hidden}' }));
      return out;
    });
    await p.waitForTimeout(900);
    const png = (await p.screenshot({ path: path.join(OUT, '01b-title-lit-no-text.png') })).toString('base64');
    const low = await p.evaluate(async ([png, texts]) => {
      const im = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob());
      const g = new OffscreenCanvas(im.width, im.height).getContext('2d');
      g.drawImage(im, 0, 0);
      const f = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }, lum = (r, y, b) => 0.2126 * f(r) + 0.7152 * f(y) + 0.0722 * f(b);
      const out = [];
      for (const t of texts) {
        const d = g.getImageData(Math.max(0, t.x), Math.max(0, t.y), Math.max(1, t.w), Math.max(1, t.h)).data, L = [];
        for (let i = 0; i < d.length; i += 4) L.push(lum(d[i], d[i + 1], d[i + 2]));
        L.sort((a, b) => a - b);
        const got = (lum(...t.color) + 0.05) / (L[Math.floor(L.length * 0.9)] + 0.05); // light letters: the brightest tenth behind them
        if (!(got >= t.need)) out.push(`"${t.text}" ${got.toFixed(2)} instead of ${t.need}`);
      }
      document.getElementById('bare').remove();
      return { n: texts.length, out };
    }, [png, texts]);
    assert.ok(low.n >= 8, `${low.n} pieces of text`);
    assert.deepEqual(low.out, []);
  });
  await step('campaign starts with a briefing', async () => {
    await p.evaluate(() => { window.__SZ__.app.progress.coachBasics = true; }); // a returning player: skip the controls lesson
    await p.click('text=Begin night shift');
    await p.waitForSelector('text=BEFORE YOU START');
    assert.match(await p.textContent('.coachbrief'), /link light/);
    await p.waitForSelector('text=THE BROKEN LINK');
    await p.evaluate(() => Promise.all(document.getAnimations().filter(a => a.effect?.getComputedTiming().iterations !== Infinity).map(a => a.finished.catch(() => {}))));
    await p.screenshot({ path: path.join(OUT, '02-briefing.png') });
    await p.click('text=Start incident');
  });
  await step('coach: next-step card, waypoint, and a coaching note for a rejected command', async () => {
    await p.waitForSelector('#hud .coach:not(.hidden)');
    assert.match(await p.textContent('#hud .coach'), /OPEN THE SWITCH CONSOLE/i);
    await p.waitForSelector('#waypoint:not(.hidden)', { timeout: 15000 });
    await p.evaluate(() => window.__SZ__.open('ACCESS-SW'));
    await p.waitForSelector('.coachside .line-note');
    assert.match(await p.textContent('.coachside .line-note'), /privileged/);
    await p.fill('.cmdline input', 'show cable-diagnostics tdr'); await p.press('.cmdline input', 'Enter');
    await p.waitForSelector('.term .note.coach');
    assert.match(await p.textContent('.term .note.coach'), /Type enable first/);
    await p.screenshot({ path: path.join(OUT, '03a-coach.png') });
    await p.keyboard.press('Escape');
  });
  await step('M01 solved through the patch panel UI and a show command', async () => {
    await p.evaluate(() => window.__SZ__.travel('PATCH'));
    await p.evaluate(() => window.__SZ__.open('PATCH'));
    await p.click('[data-port="P01"]');
    await p.click('[data-port="P04"]');
    await p.waitForTimeout(400);
    await p.screenshot({ path: path.join(OUT, '03-patch.png') });
    await p.keyboard.press('Escape');
    await p.evaluate(() => window.__SZ__.open('ACCESS-SW'));
    for (const c of ['enable', 'show interfaces status']) { await p.fill('.cmdline input', c); await p.press('.cmdline input', 'Enter'); }
    await p.screenshot({ path: path.join(OUT, '04-terminal.png') });
    assert.equal(await p.evaluate(() => window.__SZ__.app.coach.current()?.id), 'verify', 'coach followed the fix to its last step');
    await p.waitForSelector('text=INCIDENT 01 RESOLVED', { timeout: 30000 });
    await p.screenshot({ path: path.join(OUT, '05-debrief.png') });
  });
  await step('a win is debriefed and recorded exactly once', async () => {
    await p.waitForTimeout(3500); // the game loop keeps evaluating every simulated second
    assert.equal(await p.locator('.overlay').count(), 1, 'one debrief overlay');
    assert.equal(await p.evaluate(() => window.__SZ__.app.campaign.st.results.length), 1, 'one recorded result');
  });
  await step('M02 briefing follows; Windows console shows APIPA', async () => {
    await p.click('text=Next incident');
    await p.waitForSelector('text=NO ONE HAS AN ADDRESS');
    await p.click('text=Start incident');
    const out = await p.evaluate(() => window.__SZ__.run('DISPATCH-01', 'ipconfig /all'));
    assert.ok(out.some(l => l.includes('169.254.')), 'APIPA address shown');
  });
  await step('packet path animation + capture data for a failing ping', async () => {
    await p.evaluate(() => window.__SZ__.open('DISPATCH-01'));
    await p.fill('.cmdline input', 'ping 10.42.10.1');
    await p.press('.cmdline input', 'Enter');
    await p.click('text=Packet capture');
    await p.waitForSelector('.capture .eyebrow');
    await p.screenshot({ path: path.join(OUT, '06-capture.png') });
    await p.keyboard.press('Escape');
  });
  await step('map window with live topology and IPAM', async () => {
    await p.keyboard.press('KeyM');
    await p.waitForSelector('.map-svg svg');
    await p.screenshot({ path: path.join(OUT, '07-map.png') });
    await p.click('text=IPAM & docs');
    await p.waitForSelector('text=DECOMMISSIONED');
    await p.keyboard.press('Escape');
  });
  await step('world view of the NOC', async () => {
    await p.evaluate(() => window.__SZ__.cam(0, 6.5, 0, -0.04));
    await p.waitForTimeout(1500);
    await p.screenshot({ path: path.join(OUT, '08-noc.png') });
  });
  await step('a real campaign save survives moving to the network desk and back to the 3D room', async () => {
    const read = () => p.evaluate(() => {
      const a = window.SZ, s = a.campaign.st;
      return [a.mission().id, s.results.map(r=>r.id), a.eng.s.changeSeq,
        a.eng.s.patch.cords, s.coach?.M01, a.consoles['DISPATCH-01']?.hist];
    });
    const before = await read();
    assert.equal(before[0], 'M02');
    for (const desk of [true, false]) {
      await p.keyboard.press('Escape');
      await p.getByRole('button',{ name:/save .*quit to title/i }).click();
      await p.locator('#title .tt-menu').getByText('Settings').click();
      const name = desk ? 'Use network desk' : 'Try the 3D room';
      await Promise.all([
        p.waitForURL(u=>u.searchParams.has('desk')===desk),
        p.getByRole('button',{name}).click(),
      ]);
      await p.waitForFunction(desk => window.SZ?.desk===desk && !document.getElementById('loading'), desk, {timeout:120000});
      assert.equal(await p.locator('#view canvas').count(), desk ? 0 : 1);
      await p.getByRole('button',{name:/continue night shift/i}).click();
      await p.waitForFunction(()=>window.SZ.mode==='campaign');
      assert.deepEqual(await read(), before);
    }
  });
  await step('no uncaught page errors (desktop)', async () => assert.deepEqual(errors, []));
  await desk.close();

  const c = await page({ width: 1366, height: 800 }, '?q=low');
  await step('Night Shift challenge: ticket, unguided fix from the consoles, closed once', async () => {
    // Seed 38 injects a single 'named-stopped' fault (asserted below, so a generator change fails loudly; the Act II
    // faults added to the pool moved it from seed 27).
    await c.p.evaluate(() => window.__SZ__.app.startChallenge({ faults: 1, seed: 38 }));
    await c.p.waitForSelector('text=Take the ticket');
    await c.p.screenshot({ path: path.join(OUT, '11-ticket.png') });
    assert.deepEqual(await c.p.evaluate(() => window.__SZ__.app.challenge.ch.faults.map(f => f.id)), ['named-stopped']);
    await c.p.click('text=Take the ticket');
    await c.p.evaluate(() => window.__SZ__.open('DISPATCH-01'));
    for (const cmd of ['nslookup clinic.ops.example']) { await c.p.fill('.cmdline input', cmd); await c.p.press('.cmdline input', 'Enter'); }
    await c.p.screenshot({ path: path.join(OUT, '12-challenge-console.png') });
    await c.p.keyboard.press('Escape');
    await c.p.evaluate(() => window.__SZ__.open('CORE-SRV'));
    await c.p.fill('.cmdline input', 'sudo systemctl start named'); await c.p.press('.cmdline input', 'Enter');
    await c.p.keyboard.press('Escape');
    await c.p.evaluate(() => window.__SZ__.open('DISPATCH-01'));
    await c.p.fill('.cmdline input', 'curl https://clinic.ops.example/health'); await c.p.press('.cmdline input', 'Enter');
    await c.p.waitForSelector('text=TICKET CLOSED', { timeout: 30000 });
    await c.p.waitForTimeout(3500);
    assert.equal(await c.p.locator('.overlay').count(), 1, 'one ticket-closed overlay');
    assert.equal(await c.p.evaluate(() => JSON.parse(localStorage.getItem('signalzero.progress.v1') || '{}').challenges?.length ?? -1), 1, 'one recorded challenge');
    await c.p.screenshot({ path: path.join(OUT, '13-ticket-closed.png') });
  });
  await step('no uncaught page errors (challenge)', async () => assert.deepEqual(c.errors, []));
  await c.ctx.close();

  const m = await page({ width: 412, height: 860 }, '?q=low', { isMobile: true, hasTouch: true });
  await step('mobile: title, campaign, touch controls, console', async () => {
    await m.p.waitForSelector('#title .logo');
    await m.p.screenshot({ path: path.join(OUT, '09-mobile-title.png') });
    await m.p.click('text=Begin night shift');
    await m.p.click('text=Start incident');
    assert.ok(await m.p.isVisible('#touch .use'), 'USE button visible');
    await m.p.evaluate(() => window.__SZ__.open('DISPATCH-01'));
    await m.p.fill('.cmdline input', 'ipconfig');
    await m.p.press('.cmdline input', 'Enter');
    await m.p.screenshot({ path: path.join(OUT, '10-mobile-console.png') });
  });
  await step('no uncaught page errors (mobile)', async () => assert.deepEqual(m.errors, []));
} finally {
  console.log(results.join('\n'));
  await browser.close();
  server.close();
}
