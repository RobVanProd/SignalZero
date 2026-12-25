// Interface test: menus, cards, the pause, saving, the lesson's order of questions and the exam course, driven through
// the real page. Nothing of the 3D picture is checked here (run.mjs does that), so it is not drawn, and the whole run
// takes about a minute. Usage: npm run build && npm run test:ui [group ...]
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const html = fs.readFileSync(process.env.SZ_HTML || path.join(root, 'dist/signal-zero.html'));
const server = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); r.end(html); });
await new Promise(res => server.listen(0, res));
const url = `http://localhost:${server.address().port}/`;
const exe = process.env.CHROMIUM_PATH || (fs.existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);
const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const results = [];

/** One player: a browser profile of its own, in which several tabs can be opened. */
async function player(viewport = { width: 1280, height: 720 }, extra = {}) {
  const ctx = await browser.newContext({ viewport, ...extra });
  ctx.setDefaultTimeout(15000);
  const errors = [];
  const ready = async p => {
    await p.waitForFunction(() => window.__SZ__ && !document.getElementById('loading'), null, { timeout: 90000 });
    await p.evaluate(() => { window.__SZ__.app.world.frame = () => {}; });
  };
  return {
    ctx, errors, ready,
    async tab(query = '') {
      const p = await ctx.newPage();
      p.on('pageerror', e => errors.push(String(e.stack || e)));
      p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
      await p.goto(`${url}?q=low${query}`);
      await ready(p);
      return p;
    },
  };
}
const app = (p, f, a) => p.evaluate(`(${f})(window.__SZ__.app, ${JSON.stringify(a ?? null)})`);
const engineTime = p => app(p, a => a.eng.s.t);
const moves = async (p, ms = 500) => { const t = await engineTime(p); await p.waitForTimeout(ms); return (await engineTime(p)) - t; };
/** Cards and windows unroll: wait until they lie still. */
const still = p => p.evaluate(() => Promise.all(document.getAnimations().filter(a => a.effect?.getComputedTiming().iterations !== Infinity).map(a => a.finished.catch(() => {}))).then(() => {}));
const typed = async (p, sel, line) => { await p.fill(sel, line); await p.press(sel, 'Enter'); };
const wide = p => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
/** Elements that a user could not hit: something else lies over their centre. */
const covered = (p, sel) => p.evaluate(s => [...document.querySelectorAll(s)].filter(e => e.getClientRects().length).filter(e => { e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !(top && (e === top || e.contains(top) || top.contains(e))); }).map(e => e.textContent.trim().slice(0, 40)), sel);
/** Controls without a name for a screen reader. */
const nameless = (p, sel) => p.evaluate(s => [...document.querySelectorAll(`${s} button, ${s} input, ${s} select, ${s} textarea, ${s} [role=button]`)].filter(e => e.getClientRects().length && !(e.getAttribute('aria-label') || e.getAttribute('aria-labelledby') || e.textContent.trim() || e.labels?.length || e.title)).map(e => e.outerHTML.slice(0, 80)), sel);

const GROUPS = {
  async title(check) {
    const u = await player();
    const p = await u.tab();
    await check('title: everything fits and nothing lies over a button', async () => {
      assert.deepEqual(await covered(p, '#title button'), []);
      const [act, foot] = await p.evaluate(() => ['.tt-act', '.title-foot'].map(s => { const r = document.querySelector(s).getBoundingClientRect(); return [r.top, r.bottom]; }));
      assert.ok(act[1] <= foot[0], 'the menu ends above the footer');
      assert.ok(foot[1] <= 720, 'the footer is on the screen');
    });
    for (const [name, open] of [['Incident replay', 'text=Incident replay'], ['Night Shift challenge', 'text=Night Shift challenge'], ['Skill evidence', 'text=Skill evidence'], ['Settings', '.tt-menu >> text=Settings'], ['About', '.title-foot button']]) {
      await check(`card "${name}": above the title, named, holds the focus, Escape brings the title back`, async () => {
        await p.click(open);
        await still(p);
        const s = await p.evaluate(() => {
          const c = document.querySelector('#ui > .overlay > *'), r = c.getBoundingClientRect(), top = document.elementFromPoint(r.left + r.width / 2, r.top + 30);
          const by = c.getAttribute('aria-labelledby');
          return { role: c.getAttribute('role'), modal: c.getAttribute('aria-modal'), name: c.getAttribute('aria-label') || document.getElementById(by)?.textContent, over: c.contains(top), focus: c.contains(document.activeElement) };
        });
        assert.equal(s.role, 'dialog');
        assert.equal(s.modal, 'true');
        assert.ok(s.name, 'has a name');
        assert.ok(s.over && s.focus);
        assert.deepEqual(await nameless(p, '#ui > .overlay'), []);
        for (let i = 0; i < 4; i++) { await p.keyboard.press('Tab'); assert.ok(await p.evaluate(() => document.querySelector('#ui > .overlay').contains(document.activeElement)), 'Tab stays in the card'); }
        await p.keyboard.press('Escape');
        assert.deepEqual(await p.evaluate(() => [document.querySelectorAll('#ui > .overlay').length, document.querySelectorAll('#title').length]), [0, 1]);
      });
    }
    await check('settings: toggles say what is on', async () => {
      await p.click('.tt-menu >> text=Settings');
      const segs = await p.evaluate(() => [...document.querySelectorAll('.overlay .seg')].map(s => [...s.children].map(b => b.getAttribute('aria-pressed'))));
      for (const s of segs) assert.equal(s.filter(x => x === 'true').length, 1, 'exactly one choice is pressed');
      await p.click('.overlay .ft button');
    });
    await check('"delete everything" deletes what the game stored, and nothing else', async () => {
      await app(p, a => { localStorage.setItem('other.page', '1'); a.settings.volume = 0.3; a.saveSettings(); a.saveProgress(); localStorage.setItem('signalzero.old', '{}'); });
      await p.click('.tt-menu >> text=Settings');
      await p.click('text=Delete all local data');
      await Promise.all([p.waitForNavigation(), p.click('text=Delete it all')]);
      await u.ready(p);
      assert.deepEqual(await p.evaluate(() => Object.keys(localStorage).sort()), ['other.page']);
    });
    return u.errors;
  },

  async shift(check) {
    const u = await player();
    const p = await u.tab();
    await app(p, a => { a.progress.coachBasics = true; });
    await check('the shift waits while the work order is read', async () => {
      await p.click('text=Begin night shift');
      await p.waitForSelector('text=Start incident');
      assert.equal(await moves(p), 0);
      await p.keyboard.press('Escape');
      assert.equal(await p.locator('text=Start incident').count(), 1, 'a work order is not waved away');
      await p.click('text=Start incident');
      assert.ok(await moves(p) > 0);
    });
    await check('the menu pauses', async () => {
      await p.keyboard.press('Escape');
      await p.waitForSelector('text=Paused');
      assert.equal(await moves(p), 0);
      assert.equal(await p.locator('text=Save & quit to title').count(), 1);
      await p.click('text=Resume');
      assert.ok(await moves(p) > 0);
    });
    await check('the manual can be read in the middle of an incident; afterwards the shift goes on', async () => {
      await p.keyboard.press('Escape');
      await p.click('text=Look something up in the manual');
      await p.waitForSelector('.ex .x-view[data-view=manual]');
      assert.equal(await moves(p), 0);
      assert.equal(await p.locator('.ex .x-game button').count(), 0, 'no way into another incident from here');
      await p.click('.ex-top >> text=Exit');
      assert.equal(await p.locator('#ui > .overlay').count(), 0);
      assert.ok(await moves(p) > 0);
    });
    await check('Enter on a focused button presses that button and nothing else', async () => {
      await p.focus('#hud [aria-label^="Network map"]');
      await p.keyboard.press('Enter');
      await p.waitForSelector('.map-svg svg');
      assert.equal(await app(p, a => a.overlayKind), 'map');
      await p.keyboard.press('Escape');
      assert.equal(await p.locator('#ui > .overlay').count(), 0);
    });
    await check('console: Ctrl+L keeps the prompt, Shift+Tab leaves it, Escape closes the window', async () => {
      await app(p, () => window.__SZ__.open('DISPATCH-01'));
      await p.waitForFunction(() => document.activeElement?.matches('.cmdline input'));
      await typed(p, '.cmdline input', 'ipconfig /all');
      await p.keyboard.press('Control+l');
      assert.ok(await p.evaluate(() => document.activeElement.matches('.cmdline input')));
      await p.keyboard.press('Shift+Tab');
      assert.ok(!await p.evaluate(() => document.activeElement.matches('.cmdline input')));
      await p.keyboard.press('Escape');
      assert.equal(await p.locator('#ui > .overlay').count(), 0);
    });
    await check('patch panel: clicks and the keyboard both make the connection, and the focus stays on the port', async () => {
      await app(p, () => window.__SZ__.open('PATCH'));
      await p.focus('[data-port="P01"]');
      await p.keyboard.press('Enter');
      assert.equal(await p.evaluate(() => document.activeElement?.dataset?.port), 'P01');
      await p.click('[data-port="P04"]');
      assert.ok(await app(p, a => a.eng.s.patch.cords.some(c => c.includes('P01') && c.includes('P04'))));
      await p.keyboard.press('Escape');
    });
    await check('leaving during the win: the result is kept and no report comes after', async () => {
      await app(p, () => { window.__SZ__.run('ACCESS-SW', 'enable'); window.__SZ__.run('ACCESS-SW', 'show interfaces status'); });
      await p.waitForFunction(() => window.__SZ__.app.campaign?.st.results.length === 1);
      await p.waitForTimeout(1800);
      await app(p, a => a.quitToTitle());
      await p.waitForTimeout(6500);
      assert.deepEqual(await p.evaluate(() => [document.querySelectorAll('#ui > .overlay').length, document.querySelectorAll('#title').length]), [0, 1]);
      assert.equal(await app(p, a => a.progress.missions.M01.completions), 1);
      assert.match(await p.textContent('#title .stub'), /Incident 02/);
    });
    await check('a shift saved by an older version goes on from a clean copy of the incident; results stay', async () => {
      await app(p, () => { const k = 'signalzero.save.v3', s = JSON.parse(localStorage.getItem(k)); delete s.s.devices['BRANCH-RTR']; localStorage.setItem(k, JSON.stringify(s)); });
      await p.click('text=Continue night shift');
      await p.waitForSelector('text=Start incident');
      await p.click('text=Start incident');
      assert.deepEqual(await app(p, a => [a.campaign.mission.id, a.campaign.st.results.length, !!a.eng.s.devices['BRANCH-RTR'], a.lastEval.status]), ['M02', 1, true, 'open']);
      await app(p, a => a.save());
    });
    await check('two tabs: progress is shared, and an old tab does not write over a newer shift', async () => {
      const q = await u.tab();
      await app(q, a => { a.progress.missions.M09 = { completions: 1, best: null }; a.saveProgress(); });
      await p.waitForFunction(() => window.__SZ__.app.progress.missions.M09);
      await q.click('text=Continue night shift');
      await app(q, a => { a.eng.s.t += 1000; a.save(); });
      await p.waitForFunction(() => window.__SZ__.app.elsewhere);
      const kept = await app(q, a => a.store.load('signalzero.save.v3').s.t);
      await app(p, a => { a.save(); a.saveProgress(); });
      assert.equal(await app(q, a => a.store.load('signalzero.save.v3').s.t), kept);
      const ids = await app(p, a => a.store.load('signalzero.telemetry.v1').sessions.map(s => s.id));
      assert.equal(new Set(ids).size, ids.length);
      assert.ok(ids.includes(await app(q, a => a.telemetry.session.id)), 'the log of the other tab is still there');
      await q.close();
    });
    await check('a hint is counted once; asking again when all are shown costs nothing', async () => {
      await app(p, a => a.replayMission(1));
      await p.click('text=Start incident');
      const n = await app(p, a => { const m = a.campaign.mission; for (let i = 0; i < m.hints.length + 3; i++) a.useHint(); return [a.telemetry.session.events.filter(e => e.type === 'hint').length, m.hints.length]; });
      assert.equal(n[0], n[1]);
    });
    return u.errors;
  },

  async dialogs(check) {
    const u = await player();
    const p = await u.tab();
    const cards = () => p.locator('#ui > .overlay').count();
    await app(p, a => { a.progress.coachBasics = true; });
    for (const [id, i, title] of [['VOIP-PHONE', 7, 'SIP desk phone'], ['CCTV', 7, 'feeds recording'], ['ROGUE-AP', 9, 'Pocket travel router']]) {
      await check(`${title}: Escape closes it and the shift goes on`, async () => {
        await app(p, (a, i) => { if (a.campaign?.mission.id !== `M${String(i + 1).padStart(2, '0')}`) a.replayMission(i); }, i);
        if (await p.locator('text=Start incident').count()) await p.click('text=Start incident');
        await app(p, (a, id) => window.__SZ__.open(id), id);
        await p.waitForSelector(`#ui > .overlay :text("${title}")`);
        await p.keyboard.press('Escape');
        assert.equal(await cards(), 0);
        assert.ok(await moves(p) > 0);
      });
    }
    await check('a card that is open when the incident is won makes way for the report', async () => {
      await app(p, a => a.replayMission(0));
      await p.click('text=Start incident');
      await app(p, () => { const z = window.__SZ__; z.open('PATCH'); });
      await p.click('[data-port="P01"]');
      await p.click('[data-port="P04"]');
      await p.keyboard.press('Escape');
      await app(p, () => { window.__SZ__.run('ACCESS-SW', 'enable'); window.__SZ__.open('VOIP-PHONE'); window.__SZ__.run('ACCESS-SW', 'show interfaces status'); });
      await p.waitForSelector('text=INCIDENT 01 RESOLVED', { timeout: 30000 });
      assert.equal(await cards(), 1);
      assert.equal(await p.locator('text=SIP desk phone').count(), 0);
      await p.click('#ui > .overlay >> text=Title screen');
    });
    await check('a menu opened right after the win is not torn away: the report waits', async () => {
      await app(p, a => a.replayMission(0));
      await p.click('text=Start incident');
      await app(p, a => { const z = window.__SZ__; z.run('ACCESS-SW', 'enable'); a.patch('P01', 'P04'); z.run('ACCESS-SW', 'show interfaces status'); a.openMenu(); });
      await p.waitForTimeout(3200);
      assert.match(await p.textContent('#ui > .overlay'), /Paused/);
      assert.equal(await cards(), 1);
      await p.click('text=Resume');
      await p.waitForSelector('text=INCIDENT 01 RESOLVED', { timeout: 30000 });
      assert.equal(await cards(), 1);
      await p.click('#ui > .overlay >> text=Title screen');
    });
    await check('Night Shift: its hint stays with its ticket', async () => {
      await app(p, a => { a.hideTitle(); a.startChallenge({ seed: 38, faults: 1 }); });
      await p.click('text=Take the ticket');
      const said = await app(p, a => { a.useHint(); return a.currentHint().text; });
      assert.match(said, /name/i);
      await app(p, a => { a.quitToTitle(); a.replayMission(3); });
      await p.click('text=Start incident');
      assert.equal(await app(p, a => a.currentHint().text), '', 'no hint has been taken for this incident');
      const own = await app(p, a => { a.useHint(); return a.currentHint().text; });
      assert.ok(own.startsWith('1. ') && !own.includes(said.slice(0, 40)));
    });
    await check('consoles: the output is a live region that only grows', async () => {
      await app(p, () => window.__SZ__.open('EDGE-RTR'));
      await p.waitForSelector('.cmdline input');
      await typed(p, '.cmdline input', 'enable');
      await typed(p, '.cmdline input', 'show ip route');
      await p.evaluate(() => {
        const out = document.querySelector('.term'), w = (window.watch = { out, had: [...out.querySelectorAll('*')], removed: 0 });
        new MutationObserver(l => l.forEach(m => { w.removed += m.removedNodes.length; })).observe(out, { childList: true, subtree: true });
      });
      await typed(p, '.cmdline input', 'show ip interface brief');
      await p.waitForTimeout(100);
      const r = await p.evaluate(() => { const { out, had, removed } = window.watch; return { role: out.getAttribute('role'), live: out.getAttribute('aria-live'), kept: had.every(e => out.contains(e)), removed, more: out.querySelectorAll('*').length > had.length }; });
      assert.deepEqual(r, { role: 'log', live: 'polite', kept: true, removed: 0, more: true });
      await p.keyboard.press('Escape');
    });
    await check('radio, win sign and patch report are announced; ports, map and levels say in words what they show', async () => {
      assert.deepEqual(await p.evaluate(() => ['#radio', '#lower'].map(s => document.querySelector(s).getAttribute('role'))), ['status', 'status']);
      await app(p, () => window.__SZ__.open('PATCH'));
      const ports = await p.evaluate(() => [...document.querySelectorAll('[data-port]')].map(e => e.getAttribute('aria-label')));
      assert.ok(ports.length === 10 && ports.every(t => /Empty\.$|link light (on|off)\.$/.test(t)), ports.find(t => !/Empty\.$|link light (on|off)\.$/.test(t)));
      assert.equal(await p.getAttribute('.pp-out', 'role'), 'status');
      await p.keyboard.press('Escape');
      await app(p, a => a.openMap());
      const nodes = await p.evaluate(() => [...document.querySelectorAll('.map-svg .node')].map(e => e.getAttribute('aria-label')));
      assert.ok(nodes.length > 15 && nodes.every(Boolean), 'every device on the map has a name');
      await p.keyboard.press('Escape');
      await app(p, a => a.openSkills());
      const levels = await p.evaluate(() => { const c = document.querySelector('#ui > .overlay'); return { bars: [...c.querySelectorAll('.lv')].filter(e => !e.closest('[aria-hidden=true]')).length, words: c.textContent.match(/Evidence: [^.]+\./g)?.length }; });
      assert.deepEqual(levels, { bars: 0, words: 25 }, 'every level is written beside its bars');
      await p.keyboard.press('Escape');
    });
    await check('settings: every group of choices has a name', async () => {
      await app(p, a => a.openSettings());
      const names = await p.evaluate(() => [...document.querySelectorAll('.overlay [role=group], .overlay input[type=range]')].map(e => document.getElementById(e.getAttribute('aria-labelledby'))?.textContent.trim()));
      assert.ok(names.length >= 6 && names.every(Boolean), names.join(' | '));
      assert.equal(new Set(names).size, names.length, 'and no two share one');
      await p.keyboard.press('Escape');
    });
    return u.errors;
  },

  async calm(check) {
    const u = await player(undefined, { reducedMotion: 'reduce' });
    let p = await u.tab();
    const endless = () => p.evaluate(() => document.getAnimations().filter(a => a.playState === 'running').map(a => a.animationName || a.transitionProperty));
    await check('reduced motion: nothing on the page moves by itself, and the setting can say otherwise', async () => {
      assert.equal(await app(p, a => a.calm && a.world.calm), true);
      assert.deepEqual(await endless(), []);
      await p.click('text=Begin night shift');
      await p.click('text=Start incident');
      await p.waitForTimeout(300);
      assert.deepEqual(await endless(), [], 'in the shift');
      await app(p, a => { a.settings.motion = 'full'; a.saveSettings(); });
      await p.reload();
      await u.ready(p);
      assert.equal(await app(p, a => a.calm), false);
    });
    return u.errors;
  },

  async small(check) {
    const land = await player({ width: 844, height: 390 }, { isMobile: true, hasTouch: true });
    const p = await land.tab();
    const boxes = (q, sels) => q.evaluate(list => Object.fromEntries(list.map(s => { const e = document.querySelector(s), r = e?.getBoundingClientRect(); return [s, r && r.width && getComputedStyle(e).visibility !== 'hidden' ? [r.left, r.top, r.right, r.bottom].map(Math.round) : null]; })), sels);
    const meet = (a, b) => a && b && Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 2 && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 2;
    await check('phone held sideways: stick, buttons, radio and instructions do not lie over each other', async () => {
      await p.tap('text=Begin night shift');
      await p.tap('text=Start incident');
      await app(p, a => a.hud.say('A message of the usual length about what just happened in the building, so that the slip has some height.', 'RADIO', 60000));
      await still(p);
      await p.waitForTimeout(400);
      const parts = ['#hud .mission', '#touch .stick', '#touch .tbtns', '#radio', '#hud .toolbar'];
      const b = await boxes(p, parts);
      for (const x of parts) assert.ok(b[x], `${x} is shown`);
      for (let i = 0; i < parts.length; i++) for (let k = i + 1; k < parts.length; k++) assert.ok(!meet(b[parts[i]], b[parts[k]]), `${parts[i]} ${b[parts[i]]} lies over ${parts[k]} ${b[parts[k]]}`);
      for (const x of parts) assert.ok(b[x][0] >= 0 && b[x][1] >= 0 && b[x][2] <= 844 && b[x][3] <= 390, `${x} ${b[x]} is on the screen`);
      assert.ok(await wide(p) <= 0);
    });
    for (const [w, h] of [[1280, 720], [1024, 768], [901, 700], [390, 844]]) {
      await check(`lesson at ${w}×${h}: the diagram can be read and nothing runs over the edge`, async () => {
        const u = await player({ width: w, height: h });
        const q = await u.tab('&lesson=L01&start=transfer&fault=no-return');
        await q.waitForSelector('.bn-svg text', { state: 'attached' });
        if (await q.locator('.bn-tabs').isVisible()) await q.click('.bn-tab[data-tab="network"]');
        await still(q);
        const px = await q.evaluate(() => { const svg = document.querySelector('.bn-svg'), k = svg.getScreenCTM().a; return Math.min(...[...svg.querySelectorAll('text')].filter(t => t.textContent.trim()).map(t => parseFloat(getComputedStyle(t).fontSize) * k)); });
        assert.ok(px >= 8.5, `smallest text in the diagram is ${px.toFixed(1)} px`);
        assert.ok(await wide(q) <= 0);
        await u.ctx.close();
        assert.deepEqual(u.errors.filter(e => !/GPU stall|swiftshader|GL Driver|AudioContext/i.test(e)), []);
      });
    }
    return land.errors;
  },

  async lesson(check) {
    const u = await player();
    let p = await u.tab('&lesson=L01&start=transfer&fault=no-return');
    const phase = () => p.evaluate(() => window.__SZ__.lesson().phase);
    await check('lesson: Shift+Tab leaves the console', async () => {
      await p.focus('.bn-term input');
      await p.keyboard.press('Shift+Tab');
      assert.ok(!await p.evaluate(() => document.activeElement.matches('.bn-term input')));
    });
    await check('lesson: "show me" and the time spent survive a reload', async () => {
      await p.click('text=I\'m stuck: show me');
      await p.waitForSelector('.bn-hint.action');
      await p.waitForTimeout(1100);
      await p.close();
      p = await u.tab();
      await p.click('#title .btn.apprentice');
      await p.waitForSelector('.bn-hint.action');
      assert.ok(await p.evaluate(() => { const r = window.__SZ__.lesson(); return r.st.gaveUp.transfer && r.st.spent.transfer >= 1; }));
    });
    await check('lesson: the explanation is asked before the answers are shown', async () => {
      await p.click('.bn-devtab:has-text("SRV")');
      await typed(p, '.bn-term input', 'ip route add default via 10.20.31.1');
      await p.click('.bn-devtab:has-text("PC-A")');
      await typed(p, '.bn-term input', 'ping -c 1 10.20.31.25');
      await p.waitForSelector('.bn-stamp');
      await p.click('.bn-card button:has-text("Continue")');
      assert.equal(await phase(), 'explain');
      assert.equal(await p.locator('.bn-card .bn-opt').count(), 0);
      await p.fill('.bn-card textarea', 'The server had no route back; its ip route showed no default.');
      await p.click('.bn-card button:has-text("Submit")');
      assert.equal(await phase(), 'check');
      await p.click('.bn-opt:has-text("no route back")');
      await p.click('.bn-card button:has-text("Continue")');
      await p.waitForSelector('text=LESSON COMPLETE');
    });
    await check('lesson: the consoles still work after the last step', async () => {
      await typed(p, '.bn-term input', 'ip route');
      assert.match(await p.textContent('.bn-out'), /default via 10\.20\.30\.126/);
    });
    return u.errors;
  },

  async course(check) {
    const u = await player();
    let p = await u.tab();
    const st = () => p.evaluate(() => JSON.parse(localStorage.getItem('signalzero.exam.v1')));
    const view = () => p.getAttribute('.ex .x-view', 'data-view');
    await check('course: opens from the title with all 25 objectives, Escape leads back', async () => {
      await p.click('text=Open the course');
      await p.waitForSelector('.ex .x-record');
      assert.equal(await p.locator('.ex .xb').count(), 25);
      assert.equal(await p.locator('#title').count(), 0);
      assert.deepEqual(await nameless(p, '.ex'), []);
      await p.keyboard.press('Escape');
      assert.deepEqual(await p.evaluate(() => [document.querySelectorAll('#ui > .overlay').length, document.querySelectorAll('#title').length]), [0, 1]);
    });
    await check('course: questions answered with the keyboard are kept across a reload', async () => {
      await p.click('text=Open the course');
      await p.evaluate(() => { const e = window.__SZ__.exam(); e.show('practice', { ids: e.bank.practice().filter(id => e.bank.item(id, 1).kind === 'one').slice(0, 3) }); });
      for (let i = 0; i < 3; i++) {
        await p.waitForSelector('.ex .x-card');
        await p.keyboard.press('b'); // an answer by its letter; the focus moves on to "Next"
        await p.waitForSelector('.ex .x-res');
        await p.keyboard.press('Enter');
      }
      const before = Object.keys((await st()).items).length;
      assert.equal(before, 3, 'answers are recorded');
      await p.reload();
      await u.ready(p);
      assert.match(await p.textContent('#title .stub.course'), /0 of 416 points held/);
      assert.equal(Object.keys((await st()).items).length, before);
    });
    await check('course: an incident opened from a page leads back to that page', async () => {
      await p.click('text=Go on with the course');
      await p.evaluate(() => window.__SZ__.exam().show('manual', { objective: '1.4' }));
      await p.click('.ex .x-game button');
      await p.waitForSelector('text=Start incident');
      assert.equal(await app(p, a => a.mode), 'replay');
      await p.click('text=Start incident');
      await p.keyboard.press('Escape');
      await p.click('.overlay >> text=Back to the course');
      await p.waitForSelector('.ex .x-page');
      assert.match(await p.textContent('.ex .x-page h2'), /Ports/);
      await p.evaluate(() => window.__SZ__.exam().show('record'));
      await p.keyboard.press('Escape');
      assert.equal(await p.locator('#title').count(), 1);
    });
    await check('course: a console practical is judged by what the network does', async () => {
      await app(p, a => a.openExam('practical', { id: 'new-desk', seed: 7 }));
      await p.waitForSelector('.ex .cmdline input');
      const steps = await p.evaluate(() => { const { def, d } = window.__SZ__.exam().view.attempt; return def.solve(d); });
      for (const [dev, ...cmds] of steps) {
        await p.click(`.ex .bn-devtab:has-text("${dev}")`);
        for (const c of cmds) await typed(p, '.ex .cmdline input', c);
      }
      await p.click('.ex button:has-text("Check")');
      await p.waitForFunction(() => Object.keys(window.__SZ__.exam().st.jobs).length === 1);
      assert.equal(await p.evaluate(() => window.__SZ__.exam().st.jobs['new-desk'][0].score), 1);
    });
    await check('course: a short paper, handed in complete and right, is reported as such; the clock runs by itself', async () => {
      await p.evaluate(() => { const e = window.__SZ__.exam(); e.drop(); e.open('paper'); });
      await p.click('.ex .seg button:last-child');
      await p.click('text=Start the clock');
      await p.waitForSelector('.ex .x-time');
      const list = await p.evaluate(() => window.__SZ__.exam().st.running.paper.list);
      // everything right but the practicals, which stay empty
      await p.evaluate(() => { const e = window.__SZ__.exam(), R = e.st.running; R.paper.list.forEach((q, i) => { if (q.job) return; const it = e.bank.item(q.id, q.seed); const ok = (it.options || []).flatMap((o, k) => (o.ok ? [k] : [])); R.answers[i] = { one: () => ok[0], many: () => ok, order: () => [...it.steps], match: () => Object.fromEntries(it.pairs), type: () => it.accept[0] }[it.kind](); }); });
      await p.waitForTimeout(1200);
      const used = await p.evaluate(() => window.__SZ__.exam().st.running.used);
      assert.ok(used > 0.9 && used < 60, `clock at ${used}`);
      await p.click('.x-ptop >> text=Hand in');
      await p.click('.overlay.ask-ov button:has-text("Hand in")');
      await p.waitForSelector('text=/Not there yet|A strong paper|At the bar/');
      const paper = (await st()).papers[0];
      const jobs = list.filter(q => q.job).length;
      assert.ok(paper.score >= (list.length - jobs) / list.length - 1e-9, `score ${paper.score} with ${jobs} practical left empty`);
    });
    await check('course: the clock running out while "Hand in?" is open closes the paper once', async () => {
      await p.evaluate(() => window.__SZ__.exam().open('paper'));
      await p.click('.ex .seg button:last-child');
      await p.click('text=Start the clock');
      await p.waitForSelector('.ex .x-time');
      await p.click('.x-ptop >> text=Hand in');
      await p.waitForSelector('text=Hand in the paper?');
      await p.evaluate(() => { const r = window.__SZ__.exam().st.running; r.used = r.paper.minutes * 60 - 0.5; });
      await p.click('text=See the report');
      await p.waitForSelector('text=Examination report');
      assert.equal(await p.locator('.ask-ov').count(), 0, 'no question is left open');
      const s = await st();
      assert.equal(s.papers.length, 2);
      assert.equal(s.last.byHand, false);
      assert.equal(s.running, null);
    });
    await check('course: a paper begun before an update of its questions is set aside with a word about it', async () => {
      await p.evaluate(() => window.__SZ__.exam().open('paper'));
      await p.click('.ex .seg button:last-child');
      await p.click('text=Start the clock');
      await p.waitForSelector('.ex .x-time');
      await p.evaluate(() => { const e = window.__SZ__.exam(); e.st.running.paper.list[0].looks++; e.keep(); });
      await p.reload();
      await u.ready(p);
      assert.doesNotMatch(await p.textContent('#title .stub.course'), /waiting for you/);
      await p.click('text=Go on with the course');
      await p.click('.ex-nav >> text=Mock exam');
      await p.waitForSelector('text=The paper you had begun cannot go on.');
      assert.equal((await st()).papers.length, 2, 'and it is not marked');
    });
    return u.errors;
  },

  async playtest(check) {
    const u = await player();
    const p = await u.tab('&playtest');
    await check('?playtest leaves the exam course out everywhere and says so in the log', async () => {
      const course = async () => p.evaluate(() => /exam course|network\+ course|manual/i.test(document.getElementById('ui').innerText));
      assert.equal(await course(), false, 'title');
      await p.click('text=Skill evidence');
      assert.equal(await course(), false, 'skill evidence');
      await p.keyboard.press('Escape');
      await p.click('.title-foot button');
      assert.equal(await course(), false, 'about');
      await p.keyboard.press('Escape');
      await app(p, a => a.replayMission(0));
      await p.click('text=Start incident');
      await p.keyboard.press('Escape');
      assert.equal(await course(), false, 'menu');
      assert.equal(await app(p, a => { a.openExam(); return !!a.exam; }), false);
      assert.equal(await app(p, a => a.telemetry.session.playtest), true);
    });
    return u.errors;
  },

  async phone(check) {
    const u = await player({ width: 390, height: 844 }, { isMobile: true, hasTouch: true });
    const p = await u.tab();
    await check('phone: title, record, manual, practice and practical fit the width', async () => {
      assert.ok(await wide(p) <= 0, 'title');
      await p.tap('text=Open the course');
      for (const [v, a] of [['record'], ['manual', { objective: '1.4' }], ['practice', { objective: '1.4', size: 5, start: true }], ['practical', { id: 'firewall-request' }], ['words'], ['paper']]) {
        await p.evaluate(([v, a]) => { const e = window.__SZ__.exam(); e.drop(); e.open(v, a || {}); }, [v, a]);
        await p.waitForTimeout(60);
        assert.ok(await wide(p) <= 0, `${v} is wider than the screen`);
        assert.ok(await p.evaluate(() => { const v = document.querySelector('.ex .x-view'); return v.scrollWidth <= v.clientWidth + 1; }), `${v} scrolls sideways`);
      }
      assert.deepEqual(await covered(p, '.ex-top button'), []);
    });
    return u.errors;
  },
};

const wanted = process.argv.slice(2);
const names = Object.keys(GROUPS).filter(n => !wanted.length || wanted.includes(n));
const t0 = Date.now();
// two at a time: the software renderer needs a processor of its own while a page starts
const queue = [...names];
await Promise.all([0, 1].map(async () => {
  for (let n = queue.shift(); n; n = queue.shift()) {
    let failed = false;
    const check = async (name, fn) => {
      if (failed) { results.push(`SKIP ${name} (an earlier step of this group failed)`); return; }
      const t = Date.now();
      try { await fn(); results.push(`PASS ${name} (${Date.now() - t} ms)`); } catch (e) { failed = true; results.push(`FAIL ${name}: ${e.message}`); }
    };
    try {
      const errors = (await GROUPS[n](check)).filter(e => !/GPU stall|swiftshader|GL Driver|AudioContext/i.test(e));
      results.push(errors.length ? `FAIL ${n}: errors on the page: ${[...new Set(errors)].slice(0, 3).join(' | ')}` : `PASS ${n}: no errors on the page`);
    } catch (e) { results.push(`FAIL ${n}: ${e.message}`); }
  }
}));
await browser.close();
server.close();
console.log(results.join('\n'));
console.log(`${results.filter(r => r.startsWith('PASS')).length} of ${results.length} passed in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
process.exit(results.every(r => r.startsWith('PASS')) ? 0 : 1);
