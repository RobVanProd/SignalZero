// Interface test: menus, cards, the pause, saving, the lesson's order of questions and the exam course, driven through
// the real page. Nothing of the 3D picture is checked here (run.mjs does that), so it is not drawn, and the whole run
// takes about three minutes. Usage: npm run build && npm run test:ui [group ...]
const { chromium } = await import(process.env.SZ_ENGINE ? './engines.mjs' : 'playwright'); // Firefox and WebKit: see engines.mjs
import { AsyncLocalStorage } from 'node:async_hooks';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { bank as course } from '../../src/exam/index.js';
import { buildPaper, emptyExam } from '../../src/game/exam.js';
import { RESPONSES } from '../../src/content/response.js';
import { LESSONS } from '../../src/content/lessons.js';
import { MISSIONS } from '../../src/content/missions.js';
import { AIRWAVES, ADAPTER, PORTAL } from '../../src/content/airwaves.js';
import { DISTANCE, TUNNEL_COMMANDS } from '../../src/content/long-distance.js';
import { dutyGroup } from './duty.mjs';
import { POWER_LIGHT } from '../../src/content/power-light.js';
import { LOGBOOK } from '../../src/content/logbook.js';
import { FIRST_TRAIN } from '../../src/content/first-train.js';
import { PLATFORM_VOICES } from '../../src/content/platform-voices.js';
import { MORNING_MARKET } from '../../src/content/market.js';
import { BADGES } from '../../src/content/badges.js';
import { SURVEY } from '../../src/engine/wireless.js';
import { lobbyCell, controlsFor, shiftRadio } from '../../src/game/wlan.js';
import { fieldMission } from '../../src/field/index.js';
import { WORDS } from '../../src/exam/words.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const html = fs.readFileSync(process.env.SZ_HTML || path.join(root, 'dist/signal-zero.html'));
const server = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); r.end(html); });
await new Promise(res => server.listen(0, res));
const url = `http://localhost:${server.address().port}/`;
const exe = process.env.CHROMIUM_PATH || (fs.existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);
const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const results = [];
// Each of the two runners has its own profiles. Leave tabs open for that
// group's cross-tab checks, then stop their timers and software renderers.
const profiles = new AsyncLocalStorage();

/** One player: a browser profile of its own, in which several tabs can be opened. */
async function player(viewport = { width: 1280, height: 720 }, extra = {}) {
  const ctx = await browser.newContext({ viewport, ...extra });
  profiles.getStore()?.push(ctx);
  ctx.setDefaultTimeout(15000);
  const errors = [], refused = [];
  const ready = async p => {
    await p.waitForFunction(() => window.__SZ__ && !document.getElementById('loading'), null, { timeout: 90000 });
    await p.evaluate(() => { window.__SZ__.app.world.frame = () => {}; });
  };
  return {
    ctx, errors, refused, ready,
    async tab(query = '') {
      const p = await ctx.newPage();
      p.on('pageerror', e => errors.push(String(e.stack || e)));
      p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); else if (/AudioContext/.test(m.text())) refused.push(m.text()); });
      await p.goto(`${url}?q=low${query}`);
      await ready(p);
      return p;
    },
  };
}
const app = (p, f, a) => p.evaluate(`(${f})(window.__SZ__.app, ${JSON.stringify(a ?? null)})`);
const engineTime = p => app(p, a => a.eng.s.t);
const moves = async (p, ms = 500) => {
  const t = await engineTime(p);
  // Give the app at least two frames, including when another profile is
  // compiling shaders on a software renderer. A paused clock stays still.
  await Promise.all([p.waitForTimeout(ms), p.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))]);
  return (await engineTime(p)) - t;
};
/** Cards and windows unroll: wait until they lie still. */
const still = p => p.evaluate(() => Promise.all(document.getAnimations().filter(a => a.effect?.getComputedTiming().iterations !== Infinity).map(a => a.finished.catch(() => {}))).then(() => {}));
const typed = async (p, sel, line) => { await p.fill(sel, line); await p.press(sel, 'Enter'); };
const wide = p => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
/** Elements that a user could not hit: something else lies over their centre. */
const covered = (p, sel) => p.evaluate(s => [...document.querySelectorAll(s)].filter(e => e.getClientRects().length).filter(e => { e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !(top && (e === top || e.contains(top) || top.contains(e))); }).map(e => e.textContent.trim().slice(0, 40)), sel);
/** Runs in the page: a field to type or choose in that makes Safari on an iPhone zoom in when it is tapped. */
const SMALL = e => /^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName) && !/^(checkbox|radio|range|button|submit|file)$/.test(e.type) && parseFloat(getComputedStyle(e).fontSize) < 16;
/** Controls without a name for a screen reader. */
const nameless = (p, sel) => p.evaluate(s => [...document.querySelectorAll(`${s} button, ${s} input, ${s} select, ${s} textarea, ${s} [role=button]`)].filter(e => e.getClientRects().length && !(e.getAttribute('aria-label') || e.getAttribute('aria-labelledby') || e.textContent.trim() || e.labels?.length || e.title)).map(e => e.outerHTML.slice(0, 80)), sel);
/**
 * Text that is too faint for its size (WCAG 2.2, 1.4.3: 4.5 to 1, or 3 to 1 from 24 px or 18.7 px bold), measured on the
 * page: the colour of the letters against everything that is painted behind them. A gradient counts as its worst
 * stop, and a half-transparent pane as lying over the brightest sky. Controls that are switched off do not count.
 * Text without any pane between it and the 3D picture is returned as "bare": run.mjs measures that against pixels.
 */
const faint = (p, sel) => p.evaluate(s => {
  const rgba = c => { const m = (c.match(/-?[\d.]+(e-?\d+)?/g) || [0, 0, 0, 0]).map(Number); const k = /^color\(/.test(c) ? 255 : 1; return [m[0] * k, m[1] * k, m[2] * k, m[3] ?? 1]; };
  const over = (f, b) => [0, 1, 2].map(i => f[i] * f[3] + b[i] * (1 - f[3])).concat(1);
  const lum = c => { const f = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  const out = new Map();
  const bare = new Set();
  for (const root of document.querySelectorAll(s)) {
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const el = n.parentElement;
      if (!n.data.trim() || !el.getClientRects().length || el.closest('[disabled],script,style,option')) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden') continue;
      let alpha = 1;
      const layers = [];
      let solid = false;
      for (let e = el; e && e !== document.body && !solid; e = e.parentElement) { // behind the body there is the 3D picture
        const c = getComputedStyle(e);
        alpha *= +c.opacity;
        if (e instanceof SVGElement && !(e instanceof SVGSVGElement)) { // a box drawn behind the text in the same group
          const box = [...e.children].find(x => x.tagName === 'rect' && !x.contains(el) && getComputedStyle(x).fill !== 'none');
          if (box) { const f = rgba(getComputedStyle(box).fill); f[3] *= +getComputedStyle(box).fillOpacity; layers.push([f]); solid = f[3] === 1; }
          continue;
        }
        const stops = c.backgroundImage.match(/(rgba?|color)\([^)]*\)/g);
        if (stops && !/radial/.test(c.backgroundImage)) layers.push(stops.map(rgba));
        const b = rgba(c.backgroundColor);
        if (b[3] > 0) { layers.push([b]); solid = b[3] === 1; }
      }
      if (!solid) {
        if (!layers.some(l => l.length === 1 && l[0][3] >= 0.8)) { bare.add(el.closest('[class]').className); continue; }
        layers.push([rgba('rgb(232,149,63)')]);
      }
      let grounds = [layers.pop()[0]];
      while (layers.length) { const top = layers.pop(); grounds = grounds.flatMap(g => top.map(t => over(t, g))); }
      const ink = rgba(el instanceof SVGElement ? cs.fill : cs.color);
      ink[3] *= alpha;
      const px = parseFloat(cs.fontSize) * (el instanceof SVGElement ? el.ownerSVGElement.getScreenCTM().a : 1);
      const need = px >= 24 || (px >= 18.66 && +cs.fontWeight >= 700) ? 3 : 4.5;
      const got = Math.min(...grounds.map(g => ratio(over(ink, g), g)));
      if (got < need - 0.005) { const k = `${el.tagName.toLowerCase()}.${[...el.classList].join('.')} "${n.data.trim().slice(0, 28)}"`; if (!out.has(k)) out.set(k, `${k} ${got.toFixed(2)} (${px.toFixed(0)} px)`); }
    }
  }
  return { faint: [...out.values()], bare: [...bare] };
}, sel);

// Continue a saved shift at the end of an older release. Use the real
// consoles and service wall for each repair and its fresh sign-off tests.
function wallAct(orders, work) {
  const first = MISSIONS.findIndex(m=>m.id===orders[0].id);
  const {label,key} = MISSIONS[first].wall;
  const previous = MISSIONS[first-1].id;
  return async check => {
    const u=await player(),p=await u.tab();
    const open = id=>app(p,(_,dev)=>window.__SZ__.open(dev),id);
    const close = ()=>p.keyboard.press('Escape');
    const panel=p.locator('.fd-live.'+key);
    const press = id=>panel.locator('[data-pl="'+id+'"]').click();
    const command = s=>typed(p,'.cmdline input',s);
    const visit = async () => {
      await p.keyboard.press('m');
      await p.getByRole('tab',{name:label,exact:true}).click();
      await panel.waitFor();
    };
    await check(label+' continues a shift completed at '+previous,async()=>{
      await app(p,(a,index)=>{
        a.replayMission(index);
        a.clearDesk();
        const m = a.campaign.mission;
        m.reference(a.eng);
        a.eng.advance(5);
        const camp={...a.campaign.st,coach:{},index,done:true,phase:'complete',
          results:[{id:m.id,title:m.title,hints:0,simSeconds:1,changes:2,reputation:500}]};
        localStorage.setItem('signalzero.save.v3',JSON.stringify({v:3,s:a.eng.s,camp,consoles:{}}));
        a.showTitle();
      },first-1);
      await p.click('text=Continue night shift');
      await p.waitForSelector('.coachbrief');
      assert.deepEqual(await app(p,a=>[a.mission().id,a.campaign.st.results[0].id,a.lastEval.status]),[orders[0].id,previous,'open']);
    });
    for (const t of orders) await check(t.id+' checks both ends and preserves other services',async()=>{
      await p.click('text=Start incident');
      if (key!=='plant') {
        await open('WALL');
        await panel.waitFor();
        assert.match(await panel.textContent(),new RegExp(t.id));
      }
      await work({t,p,open,close,command,visit,panel,press});
      if (key==='plant' ? [1,4].includes(t.phase) : key==='market' || t.phase>=1) {
        await panel.locator('.fd-incident-hints summary').click();
        for (const width of [320,390,950,1280]) {
          await p.setViewportSize({width,height:740});
          await still(p);
          assert.deepEqual(await covered(p,'.fd-live button,.fd-live select,.fd-live input'),[],'controls at '+width);
          if (key==='market' && [0,4].includes(t.phase)) {
            const fits=await panel.locator('.mk-axis').evaluate(axis=>{
              const box=axis.getBoundingClientRect();
              let x=box.left;
              return [...axis.children].every(mark=>{
                const r=mark.getBoundingClientRect();
                const clear=r.left>=x-1 && r.right<=box.right+1 && r.bottom<=box.bottom+1;
                x=r.right;
                return clear;
              });
            });
            assert.ok(fits,'Each subnet ruler label stays on its own tick at '+width);
          }
          assert.equal(await wide(p),0);
          assert.equal(await panel.locator('.fd-scroll').evaluate(el=>el.scrollWidth>el.clientWidth+1),false);
        }
      }
      assert.equal(await app(p,a=>a.lastEval.status),'verify');
      for (const item of t.tests) {
        if (item.test) {
          if (!await panel.isVisible()) { await close(); await open('WALL'); }
          if (item.test==='file') await panel.locator('#op-rate').fill('800');
          await press(item.test);
          if (item.test==='trace') assert.doesNotMatch(await panel.locator('.pl-trace').innerText(),/7.5 dB/);
          if (item.test==='region') assert.match(await panel.locator('.tr-after').innerText(),/2001:db8:203::20/);
          continue;
        }
        await close();
        await open(item.where);
        if (item.cmd) await command(item.cmd);
        else await p.getByRole('button',{name:'Test call'}).click();
      }
      await p.waitForFunction(()=>{
        const a=window.__SZ__.app;
        return a.overlayKind==='scene' && performance.now()>a.scene.skippableAt;
      });
      await p.keyboard.press('Space');
      await p.waitForSelector('.proof-slip');
      assert.equal(await p.locator('.proof-slip li').count(),t.tests.length,t.id+' complete report');
      assert.equal(await p.locator('.relief-pick').count(),4,t.id+' has a relief question');
      if (t.id==='M60') {
        const saved = () => app(p, a=>[a.eng.s.changeSeq,a.eng.s.eventSeq,a.campaign.st.results.length,a.progress.missions.M60]);
        const before=await saved();
        await p.setViewportSize({width:360,height:740});
        const exercise=p.locator('.relief');
        await exercise.getByRole('button',{name:'Both',exact:true}).click();
        assert.match(await exercise.innerText(),/HTTP 503/);
        assert.match(await exercise.textContent(),/Only A passed/);
        assert.ok(await exercise.evaluate(e=>e.scrollWidth<=e.clientWidth));
        await exercise.getByRole('button',{name:'Try again'}).press('Enter');
        await exercise.getByRole('button',{name:'A only',exact:true}).press('Enter');
        assert.match(await exercise.textContent(),/That fits/);
        assert.ok(await p.locator('.relief-result').evaluate(el=>el===document.activeElement));
        assert.deepEqual(await saved(),before,'rehearsing does not write to the shift');
        await p.setViewportSize({width:1280,height:720});
      }
      await p.getByRole('button',{name:t.id===MISSIONS.at(-1).id?'Finish the shift':'Next incident'}).click();
    });
    await check('the saved shift includes the '+label+' incidents',async()=>{
      assert.deepEqual(await app(p,()=>JSON.parse(localStorage.getItem('signalzero.save.v3')).camp.results.map(r=>r.id)),
        [previous,...orders.map(t=>t.id)]);
    });
    return u.errors;
  };
}

const GROUPS = {
  duty:dutyGroup(player,app,typed),
  async title(check) {
    const u = await player();
    const p = await u.tab();
    await check('title: everything fits and nothing lies over a button', async () => {
      assert.deepEqual(await covered(p, '#title button'), []);
      const [act, foot] = await p.evaluate(() => ['.tt-act', '.title-foot'].map(s => { const r = document.querySelector(s).getBoundingClientRect(); return [r.top, r.bottom]; }));
      assert.ok(act[1] <= foot[0], 'the menu ends above the footer');
      assert.ok(foot[1] <= 720, 'the footer is on the screen');
    });
    await check('title: on a small laptop or a tablet held sideways nothing has to be scrolled either', async () => {
      const wrong = [];
      for (const [width, height] of [[1024, 640], [1024, 768], [1060, 600], [1060, 841], [1061, 600], [1180, 620], [1180, 701], [1366, 650], [1366, 768], [1600, 801], [900, 700]]) {
        await p.setViewportSize({ width, height });
        const hidden = await p.evaluate(() => { const t = document.querySelector('#title'); return t.scrollHeight - t.clientHeight; });
        if (hidden > 0) wrong.push(`${width}×${height}: ${hidden} px`);
      }
      await p.setViewportSize({ width: 1280, height: 720 });
      assert.deepEqual(wrong, []);
    });
    await check('nothing asks for sound before the first click, and the first click starts it', async () => {
      assert.deepEqual(u.refused, [], 'what is asked for earlier would all sound at once at the first click');
      await p.mouse.click(4, 4);
      await p.waitForFunction(() => window.__SZ__.app.sound.ctx?.state === 'running', null, { timeout: 5000 }); // Firefox needs half a second to open the sound device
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

  async mutual(check) {
    const u = await player();
    const p = await u.tab();
    const wall = () => app(p, () => window.__SZ__.open('WALL'));
    const close = () => p.keyboard.press('Escape');
    const site = p.locator('.fd-live');
    const deploy = site.getByRole('button', { name: 'Deploy settings' });
    const verify = site.getByRole('button', { name: 'Test site' });
    const phase = () => app(p, a => a.campaign.st.phase);
    await check('Mutual Aid follows an old completed twenty-incident shift without erasing it', async () => {
      await app(p, a => {
        a.replayMission(19);
        a.clearDesk();
        a.campaign.mission.reference(a.eng);
        a.eng.advance(5);
        const camp = { ...a.campaign.st, coach: {}, index: 19, done: true, phase: 'complete',
          results: [{ id: 'M20', title: 'TWO CALLS', hints: 0, simSeconds: 1, changes: 2, reputation: 500 }] };
        localStorage.setItem('signalzero.save.v3', JSON.stringify({ v: 3, s: a.eng.s, camp, consoles: {} }));
        a.showTitle();
      });
      assert.ok((await p.textContent('#title .stub')).includes('Incident 21 of ' + MISSIONS.length));
      await p.click('text=Continue night shift');
      await p.waitForSelector('.coachbrief');
      assert.deepEqual(await app(p, a => [a.mission().id, a.campaign.st.results[0].id, a.lastEval.status]), ['M21', 'M20', 'open']);
    });
    for (const t of RESPONSES) await check(t.id + ' repairs, both proofs and debrief through the real service wall', async () => {
      const first = t === RESPONSES[0];
      await p.click('text=Start incident');
      assert.deepEqual(await app(p, a => a.lastEval.goals.map(g => g.ok)), [false, false]);
      if (first) {
        await p.keyboard.press('m');
        await p.getByRole('tab', { name: 'Remote site' }).click();
        await still(p);
        await p.screenshot({ path: path.join(root, 'tests/browser/out/remote.png') });
        await site.locator('.fd-incident-hints summary').click();
        assert.deepEqual(await nameless(p, '.fd-live'), []);
        assert.deepEqual((await faint(p, '.fd-live')).faint, []);
        for (const [width, height] of [[380, 760], [1280, 720]]) {
          await p.setViewportSize({ width, height });
          await still(p);
          if (width < 500) await p.screenshot({ path: path.join(root, 'tests/browser/out/remote-narrow.png') });
          assert.deepEqual(await covered(p, '.fd-live button, .fd-live input, .fd-live select'), [], 'unreachable controls at ' + width);
          assert.equal(await wide(p), 0);
        }
      } else await wall();
      await site.waitFor();
      assert.match(await site.textContent(), new RegExp(t.id));
      const job = fieldMission(t.field).make(t.n);
      for (const f of job.fields) {
        const el = site.locator('#fd-' + f.id);
        if (f.options) await el.selectOption(String(f.ref));
        else await el.fill(String(f.ref));
      }
      assert.ok(await verify.isDisabled(), 'a draft cannot prove anything');
      if (first) {
        await app(p, a => a.save());
        await p.reload();
        await u.ready(p);
        await p.click('text=Continue night shift');
        await wall();
        assert.ok(await verify.isDisabled());
        for (const f of job.fields) assert.equal(await site.locator('#fd-' + f.id).inputValue(), String(f.ref));
      }
      await deploy.click();
      await verify.click();
      assert.match(await site.locator('.fd-note').innerText(), /Site test failed/);
      assert.equal(await phase(), 'main');
      assert.deepEqual(await app(p, a => a.lastEval.goals.map(g => g.ok)), [false, true]);
      await close();
      for (const [dev, steps] of t.fixes) {
        const ios = await app(p, (a, id) => a.eng.s.devices[id].os === 'ios', dev);
        await app(p, (_, id) => window.__SZ__.open(id), dev);
        const lines = [...(ios ? ['enable', 'configure terminal'] : []), ...steps.split(' · ')];
        for (const line of lines) await typed(p, '.cmdline input', line);
        await close();
      }
      await app(p, (a, delay) => { a.eng.advance(delay); a.evaluate('action'); }, t.wait ? 55 : 5);
      assert.equal(await app(p, a => a.lastEval.status), 'verify');
      await wall();
      await verify.click();
      assert.match(await site.locator('.fd-status').innerText(), /Site verified/);
      await close();
      for (const proof of t.tests) {
        await app(p, (_, dev) => window.__SZ__.open(dev), proof.dev);
        if (proof.line) await typed(p, '.cmdline input', proof.line);
        else if (proof.dev === 'VOIP-PHONE') await p.getByRole('button', { name: 'Test call' }).click();
        if (proof !== t.tests.at(-1)) {
          assert.equal(await phase(), 'main');
          await close();
        }
      }
      assert.equal(await phase(), 'complete');
      await p.waitForFunction(() => {
        const a = window.__SZ__.app;
        return a.overlayKind === 'scene' && performance.now() > a.scene.skippableAt;
      });
      await p.keyboard.press('Space');
      await p.getByRole('button', { name: 'Next incident' }).click();
    });
    await check('closing the act starts Airwaves and grants no independent field credit', async () => {
      assert.deepEqual(await app(p, a => {
        const { camp } = JSON.parse(localStorage.getItem('signalzero.save.v3'));
        return [camp.done, a.mission().id, camp.results.map(r => r.id), Object.keys(localStorage).filter(k => k.startsWith('signalzero.field.'))];
      }), [false, 'M31', ['M20', ...RESPONSES.map(t => t.id)], []]);
    });
    await u.ctx.close();
    return u.errors;
  },

  market: wallAct(MORNING_MARKET,async ({t,p,open,close,command,visit,panel,press})=>{
    await close();
    await open(t.inspect[0]);
    await command(t.inspect[1]);
    await close();
    await visit();
    const editor=()=>panel.locator('.mk-editor').innerText();
    const note=()=>panel.locator('.fd-note').innerText();
    const choose=(key,value)=>panel.locator('[data-field="'+key+'"][data-choice="'+value+'"]').click();
    const fill=async fields=>{
      for (const [key,value] of Object.entries(fields)) await panel.locator('#op-'+key).fill(value);
    };
    const apply=async fields=>{await fill(fields);await press('apply');};
    const state=()=>app(p,a=>[a.eng.s.changeSeq,a.lastEval.status]);
    assert.deepEqual(await nameless(p,'.fd-live'),[]);
    if (t.phase===0) {
      const before=await state();
      await apply({stallNet:'10.81.12.999/25'});
      assert.match(await note(),/format/);
      await fill({stallNet:'10.81.12.0/25',stallGw:'10.81.12.126',
        tillNet:'10.81.12.128/26',tillGw:'10.81.12.190',
        coldNet:'10.81.12.160/28',coldGw:'10.81.12.161'});
      assert.match(await editor(),/Overlaps Tills/);
      await press('register');
      assert.match(await note(),/Apply or reset/);
      assert.deepEqual(await state(),before,'an address preview never deploys or certifies');
      await apply({coldNet:'10.81.12.240/28',coldGw:'10.81.12.241'});
      await press('register');
      assert.match(await note(),/Signal crew/);
      assert.equal((await state())[1],'open');
      await apply({coldNet:'10.81.12.224/28',coldGw:'10.81.12.238'});
      assert.match(await editor(),/125 client slots/);
    }
    if (t.phase===1) {
      assert.match(await editor(),/10\.81\.12\.190 unreachable/);
      await choose('patch','P2');
      await press('apply');
      assert.match(await editor(),/No neighbor/);
      await choose('patch','P4');
      await press('apply');
      assert.match(await editor(),/MARKET · VLAN 21/);
      await choose('patch','P3');
      await press('apply');
      assert.match(await editor(),/No connection/);
      await apply({tcp:'443'});
      await press('basket');
      assert.match(await note(),/HTTP 200 · Counter ready/);
      assert.equal((await state())[1],'open');
      await apply({path:'/basket'});
      assert.match(await editor(),/Basket F17/);
    }
    if (t.phase===2) {
      assert.match(await editor(),/10\.81\.12\.189/,'retains the customized router');
      await choose('u2','Offline');
      await choose('owner','scale');
      await press('apply');
      await press('sources');
      assert.match(await note(),/disconnected/);
      await choose('u2','Edge');
      await press('apply');
      await press('sources');
      assert.match(await note(),/one approved source/);
      await press('renewals');
      assert.match(await note(),/check address/);
      assert.equal((await state())[1],'open');
      await press('renew');
      assert.match(await editor(),/10\.81\.12\.189 via 10\.81\.0\.8/);
    }
    if (t.phase===3) {
      await apply({ruleA:'10.81.0.20/31'});
      await press('neighbors');
      assert.match(await note(),/6 \/ 6 local paths exposed/);
      for (const port of ['A','B','C']) await choose('protect'+port,'Private');
      await apply({ruleA:'10.81.0.20/30'});
      await press('routed');
      assert.match(await note(),/extra destinations/);
      assert.equal((await state())[1],'open');
      await apply({ruleA:'10.81.0.21',ruleB:'10.81.0.20'});
    }
    if (t.phase===4) {
      await choose('boothMode','Private');
      await apply({boothNet:'10.81.19.128/27',boothGw:'10.81.19.158',printNet:'10.81.19.160/28',printGw:'10.81.19.174'});
      await press('normal');
      assert.match(await note(),/29 \/ 29/);
      await press('duct');
      assert.match(await note(),/Shared duct down/);
      await choose('reserve','C');
      await choose('relay','R4');
      await press('apply');
      const before=await state();
      await panel.locator('#mk-load').press('Home');
      assert.match(await editor(),/1 \/ 1 · Booths isolated/);
      assert.deepEqual(await state(),before,'light-load previews do not make a circuit pass');
      await press('duct');
      assert.equal(await panel.locator('#mk-load').inputValue(),'29');
      assert.match(await note(),/21 \/ 29/);
      await choose('reserve','E');
      await press('apply');
      await press('duct');
      assert.match(await note(),/No trusted relay/);
      assert.equal((await state())[1],'open');
      await choose('relay','R8');
      await press('apply');
      assert.match(await editor(),/29 \/ 29 · Booths isolated/);
    }
    assert.ok(await app(p,a=>a.campaign.evidenceStatus().every(test=>!test.ok)));
  }),

  announcements: wallAct(PLATFORM_VOICES,async ({t,p,open,close,command,visit,panel,press})=>{
    await close();
    await open(t.inspect[0]);
    await command(t.inspect[1]);
    await close();
    await visit();
    const report=()=>panel.locator('.pa-report').innerText();
    const note=()=>panel.locator('.fd-note').innerText();
    const select=(k,v)=>panel.locator('#op-'+k).selectOption(String(v));
    const preview=i=>panel.locator('[data-preview="'+i+'"]').click();
    const deploy=async delta=>{
      for (const [key,value] of Object.entries(delta)) await select(key,value);
      await press('apply');
    };
    const state=()=>app(p,a=>[a.eng.s.changeSeq,a.eng.s.events.filter(e=>e.type==='audio-test').length,a.lastEval.status]);
    assert.deepEqual(await nameless(p,'.fd-live'),[]);
    assert.equal(await panel.locator('.pa-sign').count(),1);
    if (t.phase===0) {
      assert.match(await report(),/13 Mb/);
      await select('mode','Broadcast');
      await press('speakers');
      assert.match(await note(),/Apply or reset/);
      await press('apply');
      await press('speakers');
      await press('taps');
      assert.match(await note(),/2 \/ 2 desk ports/);
      assert.equal((await state())[2],'open');
      await deploy({mode:'Multicast'});
      assert.match(await report(),/Different group/);
      await deploy({group:'239.42.2.4'});
      assert.match(await report(),/Frames on UDP 5005 · Wrong UDP port/);
      assert.equal((await state())[2],'open');
      await deploy({port:5004});
    }
    if (t.phase===1) {
      await deploy({westTags:'12,42'});
      await panel.locator('[data-tap="W2"]').click();
      assert.match(await report(),/W2 \/ VLAN 42/);
      await panel.locator('[data-tap="W3"]').press('Enter');
      assert.match(await report(),/W3 \/ VLAN 99/);
      await deploy({westVlan:42,westTags:'12,42,99'});
      await press('tags');
      assert.match(await note(),/99 passed/);
      assert.equal((await state())[2],'open');
      await deploy({westTags:'12,42'});
    }
    if (t.phase===2) {
      const before=await state();
      await preview(1);
      assert.match(await report(),/No entry/);
      await preview(2);
      assert.match(await report(),/East only/);
      assert.match(await report(),/16 s · 3 \/ 5 clear/);
      assert.match(await panel.locator('.fd-status').innerText(),/First failing check.*95 s · 0 \/ 6 clear/);
      assert.deepEqual(await state(),before,'a preview does not record proof or alter the plant');
      await deploy({querier:'VLAN 42'});
      await press('age');
      assert.match(await note(),/6 \/ 6/);
      await press('leave');
      assert.match(await note(),/3 \/ 5/);
      await deploy({leave:'Check group'});
    }
    if (t.phase===3) {
      await deploy({priority:'Audio first',limit:8});
      await press('rush');
      assert.match(await note(),/0 late audio · 80 late captions/);
      await deploy({priority:'Audio + captions',limit:4});
      await press('archive');
      assert.match(await note(),/400 \/ 600/);
      await deploy({limit:9});
    }
    if (t.phase===4) {
      await preview(2);
      assert.match(await report(),/Source tag blocked/);
      await deploy({spareTags:'12,42',spareGroup:'239.42.3.7'});
      assert.match(await report(),/Wrong UDP port/);
      await deploy({sparePort:5004});
      await press('gap');
      assert.match(await note(),/6 duplicate/);
      await deploy({misses:5});
      await press('cut');
      assert.match(await note(),/6 s to start/);
      assert.equal((await state())[2],'open');
      await deploy({misses:3,spareTags:'12,42,99'});
      await press('cut');
      assert.match(await note(),/99 passed/);
      assert.match(await report(),/Workshop VLAN 99\s+Passed/);
      assert.equal((await state())[2],'open');
      await deploy({spareTags:'12,42'});
    }
    assert.ok(await app(p,a=>a.campaign.evidenceStatus().every(r=>!r.ok)));
  }),

  cloud: wallAct(FIRST_TRAIN, async ({t,open,close,command,visit,panel,press})=>{
    await close();
    await open(t.inspect[0]);
    await command(t.inspect[1]);
    await close();
    await visit();
    const deploy=async changes=>{
      for (const [key,val] of Object.entries(changes)) await panel.locator('#op-'+key).selectOption(String(val));
      await press('apply');
    };
    if (t.phase===0) {
      assert.match(await panel.locator('.tr-board').innerText(),/503/);
      await deploy({probe:8080,target:8443});
      await press('sweep');
      assert.match(await panel.innerText(),/4 \/ 5 targets/);
      await deploy({path:'/ready'});
    }
    if (t.phase===1) {
      await deploy({privateRoute:'NAT gateway'});
      await press('feed');
      assert.match(await panel.locator('.fd-note').innerText(),/198.51.100.43/);
      await deploy({mapWorker:'Private',address:'198.51.100.42'});
    }
    if (t.phase===2) {
      await deploy({peer:'Peering link',grant:'10.62.16.0/22',reply:'49152–65535'});
      await press('catalog');
      assert.match(await panel.locator('.fd-note').innerText(),/Adjacent allowed/);
      await deploy({grant:'10.62.16.0/23'});
    }
    if (t.phase===3) {
      await press('east');
      assert.match(await panel.locator('.fd-note').innerText(),/HTTP 503/);
      await deploy({east:3,west:4});
    }
    if (t.phase===4) {
      await deploy({standby:'Warm',interval:5,ttl:30});
      await press('region');
      assert.match(await panel.locator('.fd-note').innerText(),/AAAA 503/);
      await deploy({records:'A + AAAA'});
      assert.equal(await panel.locator('.tr-after').count(),0);
    }
    assert.match(await panel.locator('.tr-board').innerText(),/HTTP 200/);
  }),

  badges: wallAct(BADGES, async ({t,p,open,close,command,visit,panel,press})=>{
    await close();
    await open(t.inspect[0]);
    if (t.phase===3) await command('enable');
    await command(t.inspect[1]);
    await close();
    await visit();
    const select = (key,val) => panel.locator('#op-'+key).selectOption(val);
    if (t.phase===0) {
      await select('auth','1812');
      await press('apply');
      await press('audit');
      assert.match(await panel.innerText(),/no accounting receipt/);
      await select('acct','1813');
      await press('apply');
    }
    if (t.phase===1) {
      assert.match(await panel.locator('.ac-grid').first().innerText(),/403/);
      await press('matrix');
      assert.match(await panel.innerText(),/3 \/ 6/);
      await select('staff','front');
      await select('nurse','ward');
      await press('apply');
    }
    if (t.phase===2) {
      await select('revoked','previous');
      await select('factors','cards');
      await press('apply');
      await press('revoke');
      assert.match(await panel.innerText(),/Old session active/);
      await select('closed','previous');
      await select('factors','badge');
      await press('apply');
    }
    if (t.phase===3) {
      await press('HM-21');
      assert.match(await panel.locator('.fd-note').innerText(),/active installation/);
      await press('ST-19');
      assert.match(await panel.locator('.fd-note').innerText(),/Isolate/);
      await close();
      await open('ACCESS-SW');
      for (const line of ['conf t','int g0/11','shutdown','end']) await command(line);
      await close();
      await visit();
      await press('survey');
      assert.match(await panel.innerText(),/2 on air/);
      await press('ST-19');
    }
    if (t.phase===4) {
      const bundles = [['B',/Validity period ended/],['C',/Untrusted issuer/],['E',/Identity accepted/]];
      for (const [id,msg] of bundles) {
        await select('bundle',id);
        await press('apply');
        assert.match(await panel.innerText(),msg);
      }
    }
  }),

  operations: wallAct(LOGBOOK, async ({t,p,open,close,command,visit,panel,press})=>{
    if (t.phase === 0) {
      assert.match(await panel.innerText(),/\+300 s/);
      await press('marker');
      assert.match(await panel.locator('.vpn-checks').innerText(),/Failed/);
    }
    if (t.phase === 1) {
      await press('series');
      assert.match(await panel.innerText(),/No records/);
    }
    if (t.phase === 4) {
      await press('rehearse');
      assert.match(await panel.innerText(),/Clock fault/);
    }
    if (t.lines) {
      await close();
      await open('EDGE-RTR');
      if (t.phase === 0) await command('enable');
      await command(t.inspect[1]);
      await command('conf t');
      for (const line of t.lines) {
        if (line.startsWith('copy')) {
          assert.equal(await app(p,a=>a.lastEval.status),'open');
          await close();
          await visit();
          await press('rehearse');
          assert.match(await panel.innerText(),/Unsaved changes/);
          await close();
          await open('EDGE-RTR');
        }
        await command(line);
        if (line.startsWith('copy')) await command(''); // Enter takes the file name
      }
      await close();
      await visit();
    }
    if (t.phase === 2) {
      await press('poll');
      assert.match(await panel.innerText(),/No reply/);
      await panel.locator('#op-port').selectOption('161');
      await press('poll');
      assert.match(await panel.innerText(),/Apply your changes/);
      await press('apply');
      await press('poll');
      assert.match(await panel.innerText(),/ifOutOctets/);
      await panel.locator('#op-counter').selectOption('ifHCOutOctets');
      await panel.locator('#op-threshold').fill('765');
      await press('apply');
      await press('file');
      assert.match(await panel.innerText(),/Poll the high-capacity/);
      await press('poll');
      assert.match(await panel.innerText(),/After 60 s/i);
      await panel.locator('#op-rate').fill('100');
      await press('file');
      assert.match(await panel.innerText(),/Recheck the units/);
    }
    if (t.phase === 3) {
      assert.match(await panel.innerText(),/1[,.]?080/);
      await panel.locator('#op-ceiling').fill('400');
      await press('apply');
      await press('copy');
      assert.match(await panel.innerText(),/600 s/);
      assert.equal(await app(p,a=>a.lastEval.status),'open');
      await panel.locator('#op-ceiling').fill('600');
      await press('apply');
    }
  }),

  plant: wallAct(POWER_LIGHT, async ({t,p,open,close,command,visit,panel,press})=>{
    if (t.inspect) {
      await open(t.inspect[0]);
      await command('enable');
      await command(t.inspect[1]);
      await close();
    }
    if (t.phase === 0) {
      await open('PATCH');
      await p.getByRole('button',{ name:/Open plant/i }).click();
    } else if (t.phase === 2) await visit();
    else await open('WALL');
    await panel.waitFor();
    assert.match(await panel.textContent(),new RegExp(t.id));
    if (t.phase === 0) {
      await press('meter');
      assert.match(await panel.locator('.vpn-checks').innerText(),/Failed/);
      await panel.locator('#pl-rack').selectOption('LX');
      await press('meter');
      await press('undo');
      assert.equal(await app(p,a=>a.lastEval.status),'open');
      await panel.locator('#pl-rack').selectOption('LX');
    }
    if (t.phase === 1) {
      await press('crossed');
      await press('trace');
      assert.match(await panel.locator('.pl-trace').innerText(),/7.5 dB/);
      assert.equal(await app(p,a=>a.eng.linkStatus('wan').up),true);
      assert.equal(await app(p,a=>a.lastEval.status),'open');
      await press('clean');
      assert.match(await panel.locator('.fd-note').innerText(),/passed inspection/);
      await panel.locator('#pl-visit').selectOption('30');
      await press('clean');
      assert.equal(await panel.locator('.pl-trace').count(),0);
    }
    if (t.phase === 2) await panel.locator('#pl-rack').selectOption('D');
    if (t.phase === 3) {
      await close();
      await open('VOIP-PHONE');
      assert.ok(await p.getByRole('button',{ name:'Test call' }).isDisabled());
      await p.getByRole('button',{ name:/hang up/i }).click();
      await open('DIST-SW-B');
      for (const cmd of ['conf t','int g0/6','power inline auto','end']) await command(cmd);
      await close();
      await visit();
    }
    if (t.phase === 4) {
      await press('mains');
      assert.match(await panel.innerText(),/Overload at startup/);
      for (const k of ['print','doors','screen','clock']) await press(k);
      assert.match(await panel.locator('.pl-estimate').innerText(),/30 min/);
    }
  }),

  async tunnels(check) {
    const u = await player();
    const p = await u.tab();
    const open = id => app(p, (_, dev) => window.__SZ__.open(dev), id);
    const close = () => p.keyboard.press('Escape');
    const panel = p.locator('.fd-live.vpn');
    const deploy = panel.getByRole('button', { name: 'Apply profile' });
    const action = key => panel.locator('[data-vpn-test="' + key + '"]');
    const command = s => typed(p, '.cmdline input', s);
    const map = async () => {
      await p.keyboard.press('m');
      await p.getByRole('tab', { name: 'Tunnels' }).click();
      await panel.waitFor();
    };
    await check('Long Distance starts after a completed M35 save and keeps its results', async () => {
      await app(p, a => {
        a.replayMission(34);
        a.clearDesk();
        a.campaign.mission.reference(a.eng);
        a.eng.advance(5);
        const camp = { ...a.campaign.st, coach: {}, index: 34, done: true, phase: 'complete',
          results: [{ id: 'M35', title: a.campaign.mission.title, hints: 0, simSeconds: 1, changes: 2, reputation: 500 }] };
        localStorage.setItem('signalzero.save.v3', JSON.stringify({ v: 3, s: a.eng.s, camp, consoles: {} }));
        a.showTitle();
      });
      assert.ok((await p.textContent('#title .stub')).includes('Incident 36 of ' + MISSIONS.length));
      await p.click('text=Continue night shift');
      await p.waitForSelector('.coachbrief');
      assert.deepEqual(await app(p, a => [a.mission().id, a.campaign.st.results[0].id, a.lastEval.status]), ['M36', 'M35', 'open']);
    });
    for (const t of DISTANCE) await check(t.id + ' virtual handoffs, real console repairs and live proof', async () => {
      await p.click('text=Start incident');
      if (t.inspect) {
        await open(t.desk ? 'DISPATCH-01' : 'EDGE-RTR');
        if (!t.desk) await command('enable');
        await command(t.inspect);
        await close();
      }
      if (t.phase === 0) await map();
      else await open('WALL');
      await panel.waitFor();
      assert.match(await panel.textContent(), new RegExp(t.id));
      const choose = (key, value) => panel.locator('#vpn-' + key).selectOption(value);
      const mss = panel.locator('#vpn-mss');
      if (!t.phase) {
        await action('name').click();
        assert.match(await panel.textContent(), /NXDOMAIN/);
        await choose('dns', '10.42.10.10');
        assert.ok(await action('name').isDisabled());
        await deploy.click();
        await action('name').click();
        assert.doesNotMatch(await panel.textContent(), /NXDOMAIN/);
        assert.equal(await app(p, a => a.lastEval.status), 'open', 'DNS server alone is insufficient');
        await choose('route', '10.42.10.0/24');
        await app(p, a => a.save());
        await p.reload();
        await u.ready(p);
        await p.click('text=Continue night shift');
        await open('WALL');
        assert.equal(await panel.locator('#vpn-route').inputValue(), '10.42.10.0/24');
        assert.ok(await action('name').isDisabled());
        assert.match(await panel.textContent(), /Unapplied draft restored/);
      }
      if (t.phase === 1 || t.phase === 4) await choose('route', '0.0.0.0/0');
      if (t.phase === 2) {
        await choose('peer', '198.51.100.10');
        await deploy.click();
        await action('branch').click();
        assert.match(await panel.locator('.vpn-reading.miss .vpn-info').textContent(), /failed/);
        await choose('returnNet', '10.42.10.0/24');
      }
      if (t.phase >= 3) {
        await mss.fill('1500');
        assert.ok(await deploy.isDisabled());
        assert.match(await panel.locator('.fd-error').textContent(), /536/);
        await mss.fill(t.phase === 3 ? '1380' : '1360');
        assert.ok(await mss.evaluate(el => el === document.activeElement));
        assert.match(await panel.locator('.vpn-math').textContent(), /1500 B/);
      }
      if (t.phase === 4) {
        await still(p);
        await p.screenshot({ path: path.join(root, 'tests/browser/out/tunnels.png') });
        await panel.locator('.fd-incident-hints summary').click();
        assert.deepEqual(await nameless(p, '.vpn'), []);
        assert.deepEqual((await faint(p, '.vpn')).faint, []);
        for (const [width, height] of [[360, 760], [1280, 720]]) {
          await p.setViewportSize({ width, height });
          await still(p);
          assert.deepEqual(await covered(p, '.vpn button, .vpn select, .vpn input'), [], 'unreachable controls at ' + width);
          assert.equal(await wide(p), 0);
        }
      }
      await deploy.click();
      if (t.lines) {
        assert.equal(await app(p, a => a.lastEval.status), 'open', 'the profile cannot repair the router');
        await close();
        await open('EDGE-RTR');
        for (const line of ['configure terminal', ...t.lines]) await command(line);
        await close();
        await map();
      }
      assert.equal(await app(p, a => a.lastEval.status), 'verify');
      if (t.phase === 0) {
        await action('name').click();
        assert.match(await panel.textContent(), /Logged/);
        const undo = panel.getByRole('button', { name: 'Roll back' });
        await undo.click();
        assert.equal(await app(p, a => a.lastEval.status), 'open');
        await undo.click();
        assert.doesNotMatch(await panel.textContent(), /Logged/);
      }
      if (t.phase === 4) {
        assert.equal(await panel.locator('.vpn-route').filter({ hasText: 'AD 110' }).count(), 2);
        await p.getByRole('tab', { name: 'Topology' }).click();
        assert.equal(await p.locator('.map-svg .edge.vpn').count(), 2);
        await p.locator('[data-dev="ONCALL-WIFI"]').click();
        assert.match(await p.locator('.wside').textContent(), /home adapter/);
        await p.getByRole('tab', { name: 'Services' }).click();
        await p.getByRole('button', { name: 'Open tunnels' }).click();
      }
      let inPanel = true;
      for (const test of t.tests) {
        const line = TUNNEL_COMMANDS[test];
        if (line && inPanel) { await close(); await open('DISPATCH-01'); inPanel = false; }
        if (!line && !inPanel) { await close(); await map(); inPanel = true; }
        if (line) await command(line);
        else await action(test).click();
      }
      await p.waitForFunction(() => {
        const a = window.__SZ__.app;
        return a.overlayKind === 'scene' && performance.now() > a.scene.skippableAt;
      });
      await p.keyboard.press('Space');
      await p.getByRole('button', { name: t.id === MISSIONS.at(-1).id ? 'Finish the shift' : 'Next incident' }).click();
    });
    await check('all five VPN incidents are saved after the shift', async () => {
      assert.deepEqual(await app(p, () => {
        const { camp } = JSON.parse(localStorage.getItem('signalzero.save.v3'));
        return [camp.done, camp.results.map(r => r.id)];
      }), [MISSIONS.at(-1).id === 'M40', ['M35', ...DISTANCE.map(t => t.id)]]);
    });
    return u.errors;
  },

  async wireless(check) {
    const u = await player();
    const p = await u.tab();
    const open = id => app(p, (_, dev) => window.__SZ__.open(dev), id);
    const close = () => p.keyboard.press('Escape');
    const panel = p.locator('.fd-live.wl');
    const deploy = panel.getByRole('button', { name: 'Apply settings' });
    const sample = panel.getByRole('button', { name: 'Take sample here' });
    const command = line => typed(p, '.cmdline input', line);
    const map = async () => {
      await p.keyboard.press('m');
      await p.getByRole('tab', { name: 'Wireless' }).click();
      await panel.waitFor();
    };
    await check('Airwaves follows an old completed thirty-incident shift', async () => {
      await app(p, a => {
        a.replayMission(29);
        a.clearDesk();
        a.campaign.mission.reference(a.eng);
        a.eng.advance(5);
        const camp = { ...a.campaign.st, coach: {}, index: 29, done: true, phase: 'complete',
          results: [{ id: 'M30', title: a.campaign.mission.title, hints: 0, simSeconds: 1, changes: 2, reputation: 500 }] };
        localStorage.setItem('signalzero.save.v3', JSON.stringify({ v: 3, s: a.eng.s, camp, consoles: {} }));
        a.showTitle();
      });
      assert.ok((await p.textContent('#title .stub')).includes('Incident 31 of ' + MISSIONS.length));
      await p.click('text=Continue night shift');
      await p.waitForSelector('.coachbrief');
      assert.deepEqual(await app(p, a => [a.mission().id, a.campaign.st.results[0].id, a.lastEval.status]), ['M31', 'M30', 'open']);
    });
    for (const t of AIRWAVES) await check(t.id + ' controller, live link and fresh kiosk checks', async () => {
      await p.click('text=Start incident');
      await open('GUEST-KIOSK');
      await command(ADAPTER);
      await close();
      if (t.wired) {
        await open('ACCESS-SW');
        for (const line of ['enable', 'configure terminal', 'interface g0/6', 'no shutdown', 'end']) await command(line);
        await close();
      }
      if (t.phase === 0) await map();
      else await open('WALL');
      await panel.waitFor();
      assert.match(await panel.textContent(), new RegExp(t.id));
      const target = lobbyCell(t.phase, t.repair);
      if (t.phase === 2) {
        await panel.locator('#wl-channel').selectOption('6');
        assert.ok(await deploy.isDisabled());
        assert.match(await panel.locator('.fd-error').textContent(), /80 MHz/);
      }
      if (t.phase === 3) {
        await still(p);
        await p.screenshot({ path: path.join(root, 'tests/browser/out/wireless.png') });
        await panel.locator('.fd-incident-hints summary').click();
        assert.deepEqual(await nameless(p, '.wl'), []);
        assert.deepEqual((await faint(p, '.wl')).faint, []);
        for (const [width, height] of [[380, 760], [1280, 720]]) {
          await p.setViewportSize({ width, height });
          await still(p);
          assert.deepEqual(await covered(p, '.wl button, .wl select'), [], 'unreachable controls at ' + width);
          assert.equal(await wide(p), 0);
        }
      }
      for (const [id] of controlsFor(target)) await panel.locator('#wl-' + id).selectOption(String(target.config[id]));
      assert.equal(await app(p, a => a.lastEval.status), 'open');
      if (t.walk) assert.ok(await sample.isDisabled());
      if (t.phase === 0) {
        await app(p, a => a.save());
        await p.reload();
        await u.ready(p);
        await p.click('text=Continue night shift');
        await open('WALL');
        assert.equal(await panel.locator('#wl-ssid').inputValue(), target.config.ssid);
        assert.match(await panel.locator('.fd-status').textContent(), /Disconnected/);
      }
      await deploy.click();
      await app(p, a => { a.eng.advance(5); a.evaluate('action'); });
      assert.equal(await app(p, a => a.lastEval.status), 'verify');
      assert.ok(await deploy.isDisabled());
      if (t.walk) for (const stop of SURVEY) {
        await panel.getByRole('button', { name: 'Go to ' + stop.name }).click();
        await p.waitForFunction(s => {
          const a = window.__SZ__.app, pos = a.world.controls.pos;
          return !a.scene && !a.overlayKind && Math.hypot(pos.x - s.x, pos.z - s.z) < 1.5;
        }, stop);
        await map();
        await sample.click();
        assert.match(await panel.locator('.wl-stop').filter({ hasText: stop.name }).textContent(), /Logged/);
      }
      await close();
      await open('GUEST-KIOSK');
      await command(PORTAL);
      assert.equal(await app(p, a => a.campaign.st.phase), 'main', 'association from before the repair is stale');
      await command(ADAPTER);
      await p.waitForFunction(() => {
        const a = window.__SZ__.app;
        return a.overlayKind === 'scene' && performance.now() > a.scene.skippableAt;
      });
      await p.keyboard.press('Space');
      await p.getByRole('button', { name: t.id === MISSIONS.at(-1).id ? 'Finish the shift' : 'Next incident' }).click();
    });
    await check('the shift records the full act and retains the prior results', async () => {
      assert.deepEqual(await app(p, () => {
        const { camp } = JSON.parse(localStorage.getItem('signalzero.save.v3'));
        return [camp.done, camp.results.map(r => r.id)];
      }), [MISSIONS.at(-1).id === 'M35', ['M30', ...AIRWAVES.map(t => t.id)]]);
    });
    await check('an unguided wireless ticket must be verified at the kiosk, and closes with a related experiment', async () => {
      await app(p, a => { a.clearDesk(); a.startChallenge({ seed: 1, faults: 1 }); });
      await p.click('text=Take the ticket');
      const ch = await app(p, a => ({ id: a.challenge.ch.faults[0].id, params: a.eng.s.params }));
      assert.equal(ch.id, 'wifi-airtime');
      await map();
      assert.equal(await panel.locator('aside').count(), 0);
      assert.ok(await panel.getByRole('button', { name: 'Roll back' }).isDisabled());
      await panel.locator('#wl-channel').selectOption(String(shiftRadio(ch.params).config.channel));
      await deploy.click();
      await close();
      await open('DISPATCH-01');
      await command('curl https://clinic.ops.example/health');
      assert.equal(await app(p, a => a.lastEval.status), 'verify');
      await close();
      await open('GUEST-KIOSK');
      await command(PORTAL);
      await p.waitForSelector('text=TICKET CLOSED', { timeout: 30000 });
      assert.match(await p.textContent('.overlay'), /GUEST-KIOSK.*portal\.example/);
      assert.match(await p.textContent('.overlay'), /strong radio/);
      assert.equal(await app(p, a => a.challenge.result.unguided), true);
      await p.getByRole('button', { name: /Try it at the bench/ }).click();
      await p.locator('.fd-ticket').waitFor();
      await p.getByRole('button', { name: /Back to shift/ }).click();
      await p.waitForSelector('text=TICKET CLOSED');
    });
    await u.ctx.close();
    return u.errors;
  },

  async handover(check) {
    const u = await player();
    const p = await u.tab();
    await check('a completed 12-incident save reopens at handover and keeps its results', async () => {
      await app(p, a => {
        a.replayMission(12);
        a.clearDesk();
        window.__SZ__.run('DIST-SW-B', 'enable');
        window.__SZ__.run('DIST-SW-B', 'configure terminal');
        window.__SZ__.run('DIST-SW-B', 'interface g0/2');
        window.__SZ__.run('DIST-SW-B', 'no shutdown');
        a.eng.advance(5);
        const camp = { ...a.campaign.st, coach: {}, index: 11, done: true, phase: 'complete', results: [{ id: 'M12', reputation: 500 }] };
        localStorage.setItem('signalzero.save.v3', JSON.stringify({ v: 3, s: a.eng.s, camp, consoles: {} }));
        a.showTitle();
      });
      assert.match(await p.textContent('#title .stub'), /Incident 13/);
      await p.click('text=Continue night shift');
      await p.waitForSelector('.coachbrief');
      assert.match(await p.textContent('.coachbrief'), /unplugged cord/);
      await p.click('text=Start incident');
      assert.deepEqual(await app(p, a => [a.mission().id, a.campaign.st.results[0].id, a.lastEval.status]), ['M13', 'M12', 'open']);
    });
    await check('M13 walkthrough moves from switch evidence to user verification', async () => {
      await app(p, () => window.__SZ__.open('DIST-SW-B'));
      const input = '.cmdline input';
      await typed(p, input, 'enable');
      for (const line of ['show interfaces status', 'show interfaces g0/2', 'configure terminal', 'interface g0/2', 'no shutdown']) {
        await p.locator('.coachside').getByRole('button', { name: line, exact: true }).click();
        assert.equal(await p.inputValue(input), line);
        await p.press(input, 'Enter');
      }
      await typed(p, input, 'end');
      await p.waitForFunction(() => window.__SZ__.app.lastEval.status === 'verify');
      await p.waitForSelector('.coachside .elsewhere');
      assert.match(await p.textContent('.coachside'), /NURSE-STATION/);
      await p.keyboard.press('Escape');
      await app(p, () => window.__SZ__.open('NURSE-STATION'));
      await p.click('.coachside button');
      await p.press(input, 'Enter');
      assert.equal(await app(p, a => a.campaign.st.results.at(-1).id), 'M13');
    });
    await u.ctx.close();
    return u.errors;
  },

  async packet(check) {
    const u=await player(), p=await u.tab();
    const select=key=>p.locator('[data-packet-step="'+key+'"]');
    const step=async key=>select(key).click();
    const start=async(i,id)=>{
      await app(p,(a,i)=>{a.worked=false;a.quitToTitle();a.replayMission(i-1);},i);
      await p.getByText('Start incident').click();
      await app(p,(a,id)=>window.__SZ__.open(id),id);
    };
    const capture=async cmd=>{
      await typed(p,'.cmdline input',cmd);
      await p.click('.tab:has-text("Packet capture")');
      await step('open');
    };
    await check('walk a recorded link and its return, explain changed fields and repeat without touching the clock',async()=>{
      await start(13,'DISPATCH-01');
      const cmd='curl https://backup.example.net/health';
      await capture(cmd);
      await p.waitForFunction(()=>window.__SZ__.app.still);
      assert.equal(await moves(p,200),0);
      const before=await app(p,a=>[a.eng.s.eventSeq,a.eng.s.changeSeq,a.eng.s.t]);
      await step('next');
      assert.match(await p.textContent('.pw-view h3'),/VLAN tag/);
      assert.equal(await p.locator('.pw-headers .changed').count(),1);
      await step('next');
      assert.match(await p.textContent('[data-compare="Source IP"]'),/10\.42\.10\.100 → 198\.51\.100\.2/);
      await p.click('[data-compare="TTL"]');
      assert.match(await p.textContent('.pw-note'),/Time to Live/);
      assert.deepEqual(await nameless(p,'.pw-card'),[]);
      await step('Reply');
      assert.match(await p.textContent('.pw-view h3'),/separate reply/);
      await step('findings');
      assert.match(await p.textContent('.pw-findings'),/SYN\/ACK/);
      assert.deepEqual(await app(p,a=>[a.eng.s.eventSeq,a.eng.s.changeSeq,a.eng.s.t]),before);
      await p.keyboard.press('Escape');
      assert.equal(await select('open').evaluate(el=>el===document.activeElement),true);
      await p.click('.tab:has-text("Console")');
      await capture(cmd);
      await step('findings');
      assert.equal(await p.locator('.pw-findings').count(),2);
      await step('close');
      await p.keyboard.press('Escape');
    });
    await check('a phone can trace a missing reply, a DHCP discovery and an IPv6 packet',async()=>{
      await p.setViewportSize({width:320,height:568});
      const fit=async()=>{
        assert.ok(await p.locator('.pw-card').evaluate(c=>[...c.children].every(b=>b.clientWidth+1>=b.scrollWidth)
          && c.getBoundingClientRect().bottom<=innerHeight+1));
      };
      await start(18,'STAFF-LAPTOP');
      await capture('curl https://clinic.ops.example/health');
      await step('stop');
      assert.match(await p.textContent('.pw-view'),/Reply.*10\.42\.10\.254/s);
      await fit();
      await step('findings');
      await fit();
      await step('close');await p.keyboard.press('Escape');
      await start(2,'DISPATCH-01');
      await capture('ipconfig /renew');
      assert.match(await p.textContent('.pw-view'),/DHCP Discover/);
      await fit();
      await step('next');
      assert.match(await p.textContent('.pw-view'),/No answer recorded/);
      await step('close');await p.keyboard.press('Escape');
      await start(13,'DISPATCH-01');
      await capture('ping -6 backup6.example.net');
      await p.click('[data-compare="Hop limit"]');
      assert.match(await p.textContent('.pw-note'),/IPv6/);
      await fit();
      await p.setViewportSize({width:720,height:360});
      await step('next');
      await fit();
      await app(p,a=>a.closeOverlay());
      assert.equal(await p.locator('.pw-card').count(),0);
    });
    return u.errors;
  },

  async lines(check) {
    const u=await player({width:320,height:568},{isMobile:true,hasTouch:true});
    const p=await u.tab();
    await check('the line tester walks all three readings on every order at phone width',async()=>{
      const r=await p.evaluate(()=>{
        const a=window.__SZ__.app;
        a.settings.unlockAll=true;
        a.tick=()=>{};
        document.head.append(Object.assign(document.createElement('style'),{textContent:'*{animation:none!important;transition:none!important}'}));
        const errors=[];
        const go=key=>document.querySelector('[data-line="'+key+'"]').click();
        function fit(id) {
          const c=document.querySelector('.wl-card');
          const body=c.querySelector('.bd'), foot=c.querySelector('.ft');
          const b=c.getBoundingClientRect();
          if (b.right>innerWidth+1 || b.left<0 || b.bottom>innerHeight+1 || body.clientHeight<90 ||
            body.scrollWidth>body.clientWidth+1 || foot.scrollWidth>foot.clientWidth+1) errors.push(id+' overflow');
        }
        for (let i=0;i<window.__SZ__.missionCount;i++) {
          a.replayMission(i);
          const id=a.campaign.mission.id, before=JSON.stringify(a.eng.snapshot());
          go('open');
          for(const key of ['pass','fail','read']){
            fit(id);
            go(key);
            fit(id);
            go('next');
          }
          const panel=document.querySelector('.wl-print');
          if(panel.querySelectorAll('samp').length!==3 || !panel.querySelector('.good') || !panel.querySelector('.bad')) errors.push(id+' report');
          fit(id);
          go('back');
          if(document.querySelector('.wl-card') || JSON.stringify(a.eng.snapshot())!==before) errors.push(id+' changed shift');
          document.querySelectorAll('.overlay').forEach(o=>o.remove());
        }
        return errors;
      });
      assert.deepEqual(r,[]);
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
      const before = () => app(p, a => [a.eng.s.changeSeq, a.campaign.st.results.length, a.campaign.st.hints, a.coach.current()?.id]);
      const start = await before();
      await p.getByRole('button', { name: 'Two affected workstations' }).click();
      assert.match(await p.locator('.radio-answer').innerText(), /Check that assumption.*workstation lights/s);
      const answer = p.getByRole('button', { name: 'Both ends of the shared link' });
      await answer.press('Enter');
      assert.match(await p.locator('.radio-answer').innerText(), /That fits.*Gi0\/1/s);
      assert.equal(await answer.getAttribute('aria-pressed'), 'true');
      const tester=k=>p.locator('[data-line="'+k+'"]');
      await tester('open').press('Enter');
      assert.equal(await p.locator('.wl-display samp').count(),1,'only the example at first');
      await tester('fail').click();
      assert.match(await p.locator('.wl-result').textContent(), /different result/);
      await tester('next').click();
      await tester('fail').click();
      assert.match(await p.locator('.wl-result').textContent(), /As predicted/);
      assert.equal(await p.locator('.wl-display samp').last().textContent(),'No carrier');
      await tester('next').click();
      await tester('read').click();
      await tester('next').click();
      assert.equal(await p.locator('.wl-print .bad').count(),2);
      assert.match(await p.locator('.wl-take').textContent(), /Gi0\/1/);
      await tester('prev').click();
      assert.match(await p.locator('.wl-result').textContent(), /Reading taken/);
      await tester('next').click();
      await tester('again').click();
      assert.equal(await p.locator('.wl-display samp').count(),1);
      await p.keyboard.press('Escape');
      assert.ok(await tester('open').evaluate(e=>e===document.activeElement));
      assert.equal(await answer.getAttribute('aria-pressed'), 'true');
      assert.deepEqual(await before(), start, 'predictions are unscored and cannot solve the incident');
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
      const before=await p.locator('.window .term').innerText();
      await p.locator('.window .pg-open').click();
      assert.match(await p.locator('.pg-location').innerText(),/Windows/);
      await p.keyboard.press('Escape');
      assert.equal(await p.locator('.pg-window').count(),0);
      await p.locator('.window .ro-open').click();
      await p.locator('.ro-choice').first().click();
      assert.ok(await p.locator('.ro-answer strong').isVisible());
      await p.keyboard.press('Escape');
      assert.equal(await p.locator('.ro-panel').count(),0);
      assert.equal(await p.locator('.window .term').innerText(),before);
      await p.focus('.cmdline input');
      await p.keyboard.press('Control+l');
      assert.ok(await p.locator('.window .ro-open').isHidden());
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
      const tip = await app(p, () => {
        const g=window.__SZ__;
        g.run('ACCESS-SW', 'enable');
        return g.run('ACCESS-SW','show version').join(' ');
      });
      assert.match(tip,/repaired port/);
      assert.equal(await app(p,a=>a.lastEval.status),'verify');
      await app(p, () => window.__SZ__.run('ACCESS-SW', 'show interfaces status'));
      await p.waitForFunction(() => window.__SZ__.app.campaign?.st.results.length === 1);
      await p.waitForTimeout(1800);
      await app(p, a => a.quitToTitle());
      await p.waitForTimeout(6500);
      assert.deepEqual(await p.evaluate(() => [document.querySelectorAll('#ui > .overlay').length, document.querySelectorAll('#title').length]), [0, 1]);
      assert.equal(await app(p, a => a.progress.missions.M01.completions), 1);
      assert.match(await p.textContent('#title .stub'), /Incident 02/);
    });
    await check('the incident archive recovers the operator’s actual sign-off and keeps the next incident intact', async () => {
      const saved=()=>p.evaluate(()=>localStorage.getItem('signalzero.save.v3'));
      const before=await saved();
      await p.getByRole('button',{name:/Incident replay/}).click();
      await p.getByRole('button',{name:'Read reports'}).press('Enter');
      assert.equal(await p.locator('.mtile').count(),1);
      await p.locator('[data-incident="M01"]').click();
      assert.match(await p.locator('.proof-slip').innerText(),/ACCESS-SW.*Gi0\/1.*Link up/s);
      await p.locator('.relief').getByRole('button',{name:'Show me'}).click();
      assert.match(await p.locator('.relief').textContent(),/No echo reply.*Only A passed/s);
      await p.keyboard.press('Escape');
      assert.ok(await p.locator('[data-incident="M01"]').evaluate(el=>el===document.activeElement));
      await p.getByRole('button',{name:'Back',exact:true}).click();
      assert.equal(await saved(),before);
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
      await p.waitForFunction(() => window.__SZ__.app.elsewhere);
      await app(q, a => { a.eng.s.t += 1000; a.save(); });
      const kept = await app(q, a => a.store.load('signalzero.save.v3').s.t);
      await app(p, a => { a.save(); a.saveProgress(); });
      assert.equal(await app(q, a => a.store.load('signalzero.save.v3').s.t), kept);
      const ids = await app(p, a => a.store.load('signalzero.telemetry.v1').sessions.map(s => s.id));
      assert.equal(new Set(ids).size, ids.length);
      assert.ok(ids.includes(await app(q, a => a.telemetry.session.id)), 'the log of the other tab is still there');
      await q.close();
      await p.bringToFront(); // whoever returns to the old tab is asked what to do; Chromium does not report the return to a page under test
      if (await p.locator('.ask-ov').count()) await p.click('.ask-ov >> text=Load the newer one');
    });
    await check('any key ends the restoration scene early, not the one that proved the fix; the report comes once', async () => {
      await app(p, a => a.startChallenge({ faults: 1, seed: 38 }));
      await p.click('text=Take the ticket');
      await p.evaluate(() => { const g = window.__SZ__; g.run('CORE-SRV', 'sudo systemctl start named'); g.run('DISPATCH-01', 'curl https://clinic.ops.example/health'); });
      await p.waitForFunction(() => window.__SZ__.app.overlayKind === 'scene');
      await p.keyboard.press('Enter');
      assert.equal(await app(p, a => a.scene.skipped), false, 'the key was still on its way when the scene began');
      await p.waitForTimeout(900);
      const t = Date.now();
      await p.keyboard.press('Space');
      await p.waitForSelector('text=TICKET CLOSED');
      assert.ok(Date.now() - t < 2500, 'the report comes at once');
      await p.waitForTimeout(1200);
      assert.deepEqual(await app(p, a => [document.querySelectorAll('.overlay').length, a.progress.challenges.length, !!a.scene]), [1, 1, false]);
      await p.click('text=Title screen');
    });
    await check('a hint is counted once; asking again when all are shown costs nothing', async () => {
      await app(p, a => a.replayMission(1));
      await p.click('text=Start incident');
      const n = await app(p, a => { const m = a.campaign.mission; for (let i = 0; i < m.hints.length + 3; i++) a.useHint(); return [a.telemetry.session.events.filter(e => e.type === 'hint').length, m.hints.length]; });
      assert.equal(n[0], n[1]);
    });
    return u.errors;
  },

  async tabs(check) {
    const u = await player();
    let a = await u.tab();
    let b;
    const SHIFT = 'signalzero.save.v3', LESSON = 'signalzero.lessons.v1';
    const stored = (p, k = SHIFT) => p.evaluate(k => localStorage.getItem(k), k);
    /** The window gets the focus back. (Headless pages always have it.) */
    const look = p => p.evaluate(() => { dispatchEvent(new Event('focus')); });
    const away = p => p.waitForFunction(() => window.__SZ__.app.elsewhere);
    await app(a, x => { x.progress.coachBasics = true; });
    await check('closing an old tab does not stop the saving in the one that goes on', async () => {
      await a.click('text=Begin night shift');
      await a.click('text=Start incident');
      b = await u.tab();
      await b.click('text=Continue night shift');
      await away(a);
      const before = await stored(b);
      await app(a, x => { window.__SZ__.run('ACCESS-SW', 'enable'); x.saveAll(); });
      await a.close();
      assert.ok(await stored(b) === before, 'the old tab has written nothing');
      await app(b, () => { window.__SZ__.run('ACCESS-SW', 'show clock'); });
      await b.waitForFunction(k => localStorage.getItem(k).includes('show clock'), SHIFT, { timeout: 45000 });
      assert.equal(await app(b, x => !!x.elsewhere), false);
    });
    await check('an old tab that is looked at again asks; without an answer the newer shift is loaded, open windows and all', async () => {
      a = await u.tab();
      await a.click('text=Continue night shift');
      await away(b);
      await app(a, x => { window.__SZ__.run('ACCESS-SW', 'show vlan brief'); x.save(); });
      await app(b, x => { window.__SZ__.open('CORE-SRV'); x.openEditor({ dev: 'CORE-SRV', path: '/etc/hosts', text: 'old', isNew: false }); });
      await look(b); // at once: the editor is about to take the keyboard, and must leave it to the question
      await b.waitForSelector('.ask-ov :text("This shift continued in another tab")');
      await look(b);
      assert.equal(await b.locator('.ask-ov').count(), 1, 'asked once');
      await b.waitForTimeout(60);
      assert.ok(await b.evaluate(() => !!document.activeElement.closest('.ask-ov')));
      await b.keyboard.press('Escape');
      await b.waitForFunction(() => !document.querySelector('#ui > .overlay'));
      assert.deepEqual(await app(b, x => [!!x.elsewhere, !!x.editorOpen, x.overlayKind, x.eng.s.events.some(e => e.line === 'show vlan brief'), x.world.controls.enabled]), [false, false, null, true, true]);
      await away(a);
    });
    await check('"Continue from here" keeps this tab\'s shift, and the other one steps back; the menu never promises to save where nothing is saved', async () => {
      await app(a, x => { window.__SZ__.run('ACCESS-SW', 'show spanning-tree'); x.openMenu(); });
      assert.match(await a.textContent('#ui > .overlay'), /Quit to title \(nothing is saved here\)/);
      await a.click('text=Resume');
      await look(a);
      await a.click('.ask-ov >> text=Continue from here');
      await away(b);
      assert.ok((await stored(a)).includes('show spanning-tree'));
      await app(a, x => x.openMenu());
      assert.match(await a.textContent('#ui > .overlay'), /Save & quit to title/);
      await a.click('text=Save & quit to title');
      await b.close();
    });
    await check('a page that comes back with the back button takes over what it was never told', async () => {
      const back = () => a.evaluate(() => { dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })); });
      // written by this very page, so no event is sent to it
      await app(a, x => { const k = 'signalzero.progress.v1', now = x.store.load(k); now.missions.M07 = { completions: 1, best: null }; localStorage.setItem(k, JSON.stringify(now)); });
      assert.equal(await app(a, x => !!x.progress.missions.M07), false);
      await back();
      assert.equal(await app(a, x => !!x.progress.missions.M07), true);
      await a.click('text=Continue night shift');
      await app(a, x => { window.__SZ__.run('ACCESS-SW', 'show version'); localStorage.setItem('signalzero.tab.shift', '"another"'); x.save(); });
      assert.ok(!(await stored(a)).includes('show version'), 'it asks before it writes');
      await back();
      await a.click('.ask-ov >> text=Continue from here');
      assert.ok((await stored(a)).includes('show version'));
      await app(a, x => x.quitToTitle());
    });
    await check('the mark of a tab may vanish; only when the rest is gone was everything deleted, and then nothing is written back', async () => {
      const c = await player(), [p, q] = [await c.tab(), await c.tab()];
      await app(p, x => { x.newCampaign(); window.stays = 1; });
      await q.evaluate(() => { localStorage.removeItem('signalzero.tab.shift'); }); // what a full storage leads to
      await p.waitForTimeout(400);
      assert.deepEqual(await p.evaluate(() => [window.stays, !!window.__SZ__.app.elsewhere]), [1, false], 'not loaded anew, and it goes on saving');
      await p.evaluate(() => { const x = window.__SZ__.app; x.saveAll(); for (const k of Object.keys(localStorage)) localStorage.removeItem(k); dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })); });
      // This is another full WebGL boot. Allow it the same time as ready().
      await p.waitForFunction(() => !window.stays && window.__SZ__ && !document.getElementById('loading'), null, { timeout: 90000 });
      assert.equal(await p.evaluate(() => localStorage.getItem('signalzero.save.v3')), null);
      assert.deepEqual(c.errors, []);
      await c.ctx.close();
    });
    await check('a lesson in two tabs: the old one writes nothing, and takes over the newer one when it is looked at', async () => {
      await app(a, x => x.openLesson('L01'));
      b = await u.tab();
      await app(b, x => { x.openLesson('L01'); x.bench.run.next(); x.bench.after(); });
      const at = p => p.evaluate(() => window.__SZ__.lesson().st.i);
      const [i, before] = [await at(b), await stored(b, LESSON)];
      assert.ok(i > await at(a));
      await app(a, x => x.saveAll());
      assert.ok(await stored(b, LESSON) === before);
      await look(a);
      await a.waitForSelector('.ask-ov :text("This lesson continued in another tab")');
      await a.keyboard.press('Escape');
      await a.waitForFunction(i => window.__SZ__.lesson()?.st.i === i, i);
      assert.equal(await a.locator('.bench').count(), 1);
      await b.close();
      await app(a, x => x.bench.exit());
    });
    await check('the title shows what other tabs have done when it is looked at again', async () => {
      b = await u.tab();
      await app(b, x => { x.progress.lessons = { L01: { completedAt: 1 } }; x.saveProgress(); });
      await a.waitForFunction(() => window.__SZ__.app.titleOld);
      await look(a);
      assert.ok(await app(a, x => !!x.progress.lessons.L01 && !x.titleOld));
      await b.close();
    });
    await check('a ticket or replay with work in it is not left without a question, one without work is', async () => {
      const ticket = async () => { await app(a, x => { x.hideTitle(); x.startChallenge({ seed: 38, faults: 1 }); }); await a.click('text=Take the ticket'); };
      const leave = async () => { await a.keyboard.press('Escape'); await a.click('.overlay >> text=Give up the ticket, back to the title'); };
      await ticket();
      await leave();
      assert.equal(await a.locator('#title').count(), 1, 'nothing was done');
      await ticket();
      await app(a, () => { window.__SZ__.run('CORE-SRV', 'systemctl status named'); });
      await leave();
      await a.click('.ask-ov >> text=Stay');
      assert.equal(await app(a, x => x.mode), 'challenge');
      assert.ok(await moves(a) > 0, 'and it goes on');
    });
    await check('a ticket says what a hint costs before it is taken, and what it is afterwards', async () => {
      const hud = () => a.textContent('#hud .mission');
      assert.match(await hud(), /UNGUIDED/);
      await app(a, () => window.__SZ__.open('CORE-SRV'));
      await typed(a,'.cmdline input','systemctl status named');
      assert.ok(await a.locator('.ro-open').isHidden());
      await a.click('.overlay button:has-text("the ticket then no longer counts as unguided")');
      assert.equal(await a.locator('.overlay button:has-text("All hints shown")').count(), 1, 'one fault, one hint');
      await a.click('.overlay button:has-text("All hints shown")');
      assert.deepEqual(await app(a, x => [x.challenge.hints, x.telemetry.session.events.filter(e => e.type === 'hint').length]), [1, 1]);
      await a.keyboard.press('Escape');
      assert.match(await hud(), /WITH HINTS/);
      await a.keyboard.press('Escape');
      await a.click('.overlay >> text=Give up the ticket, back to the title');
      await a.click('.ask-ov button:has-text("Leave")');
      assert.equal(await a.locator('#title').count(), 1);
    });
    await check('a finished shift offers its report, not to go on; Settings show the minutes at the screen', async () => {
      await app(a, x => { x.continueCampaign(); x.campaign.st.index = window.__SZ__.missionCount - 1; x.campaign.st.phase = 'complete'; x.advanceCampaign(); });
      await a.click('.overlay >> text=Title screen');
      assert.equal(await a.locator('text=Continue night shift').count(), 0);
      assert.match(await a.textContent('#title .stub'), new RegExp('All ' + await a.evaluate(() => window.__SZ__.missionCount) + ' incidents of this shift are closed'));
      await a.click('text=Read the shift report');
      await a.waitForSelector('text=SHIFT END');
      await a.click('.overlay >> text=Title screen');
      await a.click('.tt-menu >> text=Settings');
      assert.match(await a.textContent('.overlay'), /Minutes at the screen since "Begin night shift": \d+\./);
      await a.keyboard.press('Escape');
    });
    await check('a browser that stores nothing says so once, in the lesson as well', async () => {
      const v = await player();
      await v.ctx.addInitScript(() => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; });
      const p = await v.tab();
      await p.click('#title .btn.apprentice');
      await app(p, x => { x.bench.run.next(); x.bench.after(); });
      await p.click('.ask-ov:has-text("Nothing can be saved") >> text=Understood');
      await app(p, x => { x.bench.exit(); });
      await app(p, x => { x.newCampaign(); });
      await p.click('text=Start incident');
      await app(p, () => { window.__SZ__.run('ACCESS-SW', 'enable'); });
      assert.deepEqual(await app(p, x => [document.querySelectorAll('.ask-ov').length, !!x.elsewhere]), [0, false]);
      assert.deepEqual(v.errors, []);
      await v.ctx.close();
    });
    await check('a script that cannot be read leaves a message instead of the loading screen', async () => {
      const text = html.toString();
      const at = text.indexOf('<script>', text.indexOf('</script>')) + '<script>'.length;
      const p = await u.ctx.newPage();
      await p.route('**/*', r => r.fulfill({ contentType: 'text/html; charset=utf-8', body: `${text.slice(0, at)}throw new Error("cannot be read");${text.slice(at)}` }));
      await p.goto(url);
      await p.waitForSelector('#loading .fail');
      assert.match(await p.textContent('#loading'), /The game did not load.*cannot be read/s);
      await p.close();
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
      assert.equal(await p.locator('.lv-skip').count(), 0, 'all 25 objectives can earn night challenge evidence');
      assert.equal(await p.locator('.ladder .lv').count(),100);
      assert.equal(await p.locator('.labs .sideblock').count(), 25);
      await p.keyboard.press('Escape');
    });
    await check('settings: every group of choices has a name', async () => {
      await app(p, a => a.openSettings());
      const names = await p.evaluate(() => [...document.querySelectorAll('.overlay [role=group], .overlay input[type=range]')].map(e => document.getElementById(e.getAttribute('aria-labelledby'))?.textContent.trim()));
      assert.ok(names.length >= 6 && names.every(Boolean), names.join(' | '));
      assert.equal(new Set(names).size, names.length, 'and no two share one');
      await p.keyboard.press('Escape');
    });
    await check('a choice made with the keyboard keeps its place: settings, ticket setup, hint', async () => {
      const on = () => p.evaluate(() => { const e = document.activeElement; return `${e.textContent} ${e.getAttribute('aria-pressed') ?? ''}`.trim(); });
      await app(p, a => a.openSettings());
      await p.focus('.overlay .seg button:text-is("Low")');
      await p.keyboard.press('Enter');
      assert.equal(await on(), 'Low true');
      assert.equal(await app(p, a => a.settings.quality), 'low');
      assert.equal(await p.locator('.overlay .seg').first().locator('[aria-pressed=true]').count(), 1);
      await p.keyboard.press('Escape');
      await app(p, a => { a.worked = false; a.quitToTitle(); });
      await app(p, a => { a.hideTitle(); a.openChallengeSetup(); });
      await p.focus('.overlay .seg button:text-is("Two faults")');
      await p.keyboard.press('Enter');
      assert.equal(await on(), 'Two faults true');
      await p.click('.overlay >> text=Back');
      await app(p, a => a.replayMission(4));
      await p.click('text=Start incident');
      // whoever is quicker than the prompt (it takes the keyboard 30 ms after the window opens) stays where they went
      assert.equal(await app(p, async () => { window.__SZ__.open('EDGE-RTR'); document.querySelector('.wside .hintbtn').focus(); await new Promise(r => setTimeout(r, 90)); return document.activeElement.className; }), 'btn small hintbtn');
      await p.keyboard.press('Enter');
      const hint = await p.evaluate(() => { const e = document.activeElement; return [e.className, document.getElementById(e.getAttribute('aria-describedby'))?.textContent.slice(0, 3)]; });
      assert.deepEqual(hint, ['btn small hintbtn', '1. ']);
      await p.keyboard.press('Escape');
    });
    return u.errors;
  },

  /** What stands in the room can be reached, aimed at and used. The picture is not drawn, but the aim is computed as always. */
  async room(check) {
    const u = await player(undefined, { reducedMotion: 'reduce' });
    const p = await u.tab();
    await p.evaluate(() => {
      const a = window.__SZ__.app, w = a.world;
      a.settings.unlockAll = true;
      window.aim = () => { w.controls.update(0); w.camera.updateMatrixWorld(); const k = w.pick(); return !k ? 'nothing' : k.cable ? 'a cable' : k.station; };
      window.begin = i => { a.replayMission(i); document.querySelectorAll('.overlay').forEach(o => o.remove()); w.controls.enabled = true; w.sync(a.eng, a.view()); };
    });
    await check('quick travel ends in front of the chosen device, in every incident', async () => {
      const r = await p.evaluate(() => {
        const wrong = [];
        let n = 0;
        for (let i = 0; i < window.__SZ__.missionCount; i++) {
          window.begin(i);
          const a = window.__SZ__.app;
          a.openMap();
          a.mapWin.show('travel');
          const ids = [...document.querySelectorAll('.mtile:not(:disabled) .t')].map(e => e.textContent);
          a.closeOverlay();
          for (const id of ['DISPATCH-01', 'EDGE-RTR', 'ACCESS-SW', 'PATCH', 'CORE-SRV', 'CLINIC-APP', 'CCTV-NVR', 'HOLO', 'WALL', 'GUEST-KIOSK', 'ROGUE-AP', 'DIST-SW-B', 'NURSE-STATION', 'VOIP-PHONE', 'STAFF-LAPTOP', 'CCTV']) {
            if (id === 'ROGUE-AP' && !a.world.rogue.visible) continue;
            window.__SZ__.travel(id);
            n++;
            if (window.aim() !== id) wrong.push(`incident ${i + 1}, ${id}: ${window.aim()}`);
          }
          if (ids.length < 10) wrong.push(`incident ${i + 1}: only ${ids.length} places offered`);
        }
        return { wrong, n };
      });
      assert.deepEqual(r.wrong, []);
      assert.ok(r.n > 180, `${r.n} places`);
    });
    await check('servers above each other: the plate in the aim is the one that opens, from close and from afar', async () => {
      const got = await p.evaluate(() => {
        window.begin(9);
        const c = window.__SZ__.app.world.controls, out = [];
        for (const x of [-6.6, -6.05]) for (const [id, y] of [['CORE-SRV', 1.6], ['CLINIC-APP', 1.42], ['CLINIC-OLD', 1.26], ['CCTV-NVR', 1.06]]) {
          c.teleport(x, -3.6, Math.PI / 2, 0);
          c.teleport(x, -3.6, Math.PI / 2, Math.atan2(y - c.height, x + 7.69));
          out.push([`${id} from ${x}`, window.aim()]);
        }
        return out;
      });
      for (const [want, is] of got) assert.equal(is, want.split(' ')[0], want);
    });
    await check('the old server: the prompt says what it is and offers nothing', async () => {
      await p.evaluate(() => { window.begin(2); const c = window.__SZ__.app.world.controls; c.teleport(-6.6, -3.6, Math.PI / 2, Math.atan2(1.26 - c.height, 1.09)); window.aim(); });
      await p.waitForFunction(() => /CLINIC-OLD/.test(document.querySelector('#prompt.on b')?.textContent));
      assert.deepEqual(await p.evaluate(() => [document.querySelector('#prompt small').textContent.slice(0, 14), document.querySelector('#prompt .act').textContent]), ['Decommissioned', '']);
      await p.keyboard.press('e');
      await p.waitForSelector('#radio.on :text("Decommissioned")');
      assert.equal(await p.locator('#ui > .overlay').count(), 0);
    });
    await check('incident 10: the unknown device can be travelled to, aimed at and unplugged, wherever the visitor has put it', async () => {
      for (const jack of ['Gi0/9', 'Gi0/10']) {
        await p.evaluate(j => {
          window.begin(9);
          const a = window.__SZ__.app, s = a.eng.s;
          if (j === 'Gi0/10') { s.links.rogue2 = { ...s.links.rogue, id: 'rogue2', a: { ...s.links.rogue.a, port: j } }; delete s.links.rogue; a.eng.mutated('test: moved to the other jack'); a.world.sync(a.eng, a.view()); }
        }, jack);
        await p.keyboard.press('m');
        await p.click('.tab:has-text("Quick travel")');
        await p.click('.mtile:has-text("UNKNOWN DEVICE")');
        await p.evaluate(() => { window.aim(); });
        await p.waitForFunction(() => { window.aim(); return /UNKNOWN DEVICE/.test(document.querySelector('#prompt.on b')?.textContent); });
        assert.equal(await p.evaluate(() => window.__SZ__.app.world.controls.pos.z > 6.5), jack === 'Gi0/10', 'in front of that jack');
        assert.match(await p.textContent('#prompt .act'), /PRESS E/);
        await p.keyboard.press('e');
        await p.click('.overlay >> text=Unplug it');
        assert.ok(await app(p, a => !a.eng.s.links.rogue && !a.eng.s.links.rogue2 && a.world.controls.enabled), jack);
      }
    });
    return u.errors;
  },

  /** The map window while it is open, and what every incident starts with. */
  async map(check) {
    const u = await player(undefined, { reducedMotion: 'reduce' });
    const p = await u.tab();
    const start = async i => { await app(p, (a, i) => { a.settings.unlockAll = true; a.replayMission(i); }, i); await p.click('text=Start incident'); };
    const side = () => p.evaluate(() => document.querySelector('.wside').innerText.replace(/\s+/g, ' ').trim());
    await start(11);
    await check('map: services and drawing follow the network while the window is open', async () => {
      await p.keyboard.press('m');
      await p.click('.tab:has-text("Services")');
      const branch = () => p.evaluate(() => [...document.querySelectorAll('.wmain tbody tr')].filter(r => /ranch/.test(r.textContent)).map(r => r.children[2].textContent));
      assert.deepEqual(await branch(), ['DOWN', 'DOWN']);
      await app(p, a => { a.mission().reference(a.eng); });
      await p.waitForFunction(() => [...document.querySelectorAll('.wmain tbody tr')].filter(r => /ranch/.test(r.textContent)).every(r => r.children[2].textContent === 'OK'));
      await p.click('.tab:has-text("Topology")');
      assert.equal(await p.locator('.map-svg .edge.down').count(), 0);
      await p.focus('[data-dev="ACCESS-SW"]');
      await p.keyboard.press('Enter');
      await app(p, () => { for (const l of ['enable', 'configure terminal', 'interface gi0/1', 'shutdown']) window.__SZ__.run('ACCESS-SW', l); });
      await p.waitForSelector('.map-svg .edge.down', { state: 'attached' });
      assert.equal(await p.evaluate(() => document.activeElement.dataset.dev), 'ACCESS-SW', 'the chosen device keeps the focus');
      assert.match(await side(), /^SWITCH ACCESS-SW .*GO TO THIS DEVICE$/i);
    });
    await check('map: as long as nothing changes, nothing is drawn anew', async () => {
      await p.evaluate(() => { document.querySelector('[data-dev="EDGE-RTR"]').mark = 1; });
      await p.waitForTimeout(1300);
      assert.ok(await p.evaluate(() => document.querySelector('[data-dev="EDGE-RTR"]').mark === 1), 'a press on a device can never fall between two drawings');
      await p.click('.tab:has-text("IPAM")');
      await p.evaluate(() => { document.querySelector('.wmain .scroll').scrollTop = 90; });
      await p.waitForTimeout(1100);
      assert.equal(await p.evaluate(() => document.querySelector('.wmain .scroll').scrollTop), 90);
      await p.keyboard.press('Escape');
    });
    await check('every incident starts at normal speed, with nothing chosen on the map', async () => {
      await p.keyboard.press('t');
      assert.equal(await app(p, a => a.warp), true);
      await p.keyboard.press('m');
      await p.click('[data-dev="NURSE-STATION"]');
      assert.match(await side(), /NURSE-STATION/);
      await p.keyboard.press('Escape');
      await app(p, a => { a.worked = false; a.quitToTitle(); });
      await start(0);
      assert.equal(await app(p, a => a.warp), false);
      await p.keyboard.press('m');
      assert.match(await side(), /^SELECT A DEVICE/);
      // the next incident of a shift does not go through the title
      await p.keyboard.press('Escape');
      const next = await app(p, async a => { a.worked = false; await a.quitToTitle(); await a.newCampaign(); document.querySelectorAll('.overlay').forEach(o => o.remove()); a.toggleWarp(); a.mapWin.sel = 'ACCESS-SW'; a.beginMission(1); return [a.warp, a.mapWin.sel]; });
      assert.deepEqual(next, [false, null]);
      await p.click('text=Start incident');
    });
    await check('map: nobody is sent behind the locked door', async () => {
      await p.keyboard.press('m');
      assert.equal(await app(p, a => a.world.doorUnlocked), false);
      await p.evaluate(() => { const w = window.__SZ__.app.mapWin; w.sel = 'DIST-SW-B'; w.refresh(); });
      assert.match(await side(), /DIST-SW-B.*door there is still locked\.$/);
      assert.equal(await p.locator('.wside >> text=Go to this device').count(), 0);
      await p.keyboard.press('Escape');
    });
    await check('nobody walks while the work order is read, and a key held when a window opens is let go', async () => {
      await app(p, a => { a.worked = false; a.quitToTitle(); });
      await app(p, a => a.replayMission(0));
      assert.equal(await app(p, a => a.world.controls.enabled), false);
      await p.click('text=Start incident');
      assert.equal(await app(p, a => a.world.controls.enabled), true);
      await p.keyboard.down('w');
      await p.keyboard.press('m');
      await p.waitForSelector('.map-svg svg');
      await p.keyboard.press('Escape');
      assert.equal(await app(p, a => !!a.world.controls.keys.KeyW), false);
      await p.keyboard.up('w');
    });
    await check('packet capture: a refused renewal is not called a broadcast', async () => {
      await app(p, a => { a.worked = false; a.quitToTitle(); });
      await app(p, a => { a.hideTitle(); a.startChallenge({ seed: 36, faults: 1 }); }); // the DHCP service is stopped
      await p.click('text=Take the ticket');
      await app(p, () => window.__SZ__.open('DISPATCH-01'));
      await typed(p, '.cmdline input', 'ipconfig /renew');
      await p.click('.tab:has-text("Packet capture")');
      const said = await p.textContent('.capture');
      assert.equal(await p.locator('.pw-start').count(),0,'challenge captures have no guided playback');
      assert.match(said, /The request went straight to 10\.[\d.]+, the server that gave out the lease\. That machine is up, but it refused the request\./);
      assert.match(said, /Port unreachable/);
      await p.keyboard.press('Escape');
    });
    return u.errors;
  },

  /** Order, message and prompt share a small room: no step of the coached incidents may put one over another. */
  async cards(check) {
    for (const [w, h, touch] of [[1366, 650], [1024, 640], [390, 844, 1], [375, 667, 1], [844, 390, 1]]) {
      await check(`${w}×${h}${touch ? ' (touch)' : ''}: order, message and prompt lie side by side in every step of the coached incidents`, async () => {
        const u = await player({ width: w, height: h }, touch ? { isMobile: true, hasTouch: true } : {});
        const p = await u.tab();
        const r = await p.evaluate(async () => {
          const z = window.__SZ__, a = z.app, $ = s => document.querySelector(s);
          a.settings.unlockAll = true;
          a.progress.coachBasics = false;
          a.tick = () => {};
          document.head.append(Object.assign(document.createElement('style'), { textContent: '*{transition:none!important;animation:none!important}' }));
          const box = e => { const r = e?.getBoundingClientRect(); return r?.width && getComputedStyle(e).visibility !== 'hidden' ? r : null; };
          const wrong = [];
          let looked = 0, cut = 0;
          for (let i = 0; i < z.missionCount; i++) {
            a.replayMission(i);
            const brief = $('.coachbrief');
            if (brief) {
              const replies = brief.querySelectorAll('.radio-replies button');
              if (replies.length !== 2) wrong.push([i, 'no prediction']);
              for (const reply of replies) {
                reply.click();
                if (!$('.radio-answer').textContent.includes('Try it') || brief.scrollWidth > brief.clientWidth + 1)
                  wrong.push([i, 'prediction does not fit']);
              }
            }
            document.querySelectorAll('.overlay').forEach(o => o.remove());
            const c = a.coach;
            for (const [k, step] of c.steps.entries()) {
              c.done = new Set(c.steps.slice(0, k).map(s => s.id));
              a.hud.coachKey = null;
              a.hud.setCoach(c);
              for (const say of [false, true]) {
                a.hud.radio.classList.remove('on');
                if (say) { const l = c.steps[k - 1]?.learned; a.hud.say((typeof l === 'function' ? l(c.ctx()) : l) || a.mission().radioStart, 'COACH', 60000); }
                a.hud.setPrompt({ type: 'console', label: 'NURSE-STATION', sub: 'Clinic workstation in Sector B, Windows 11' }, null);
                a.hud.setLookHint(!a.touch);
                await new Promise(r => requestAnimationFrame(() => setTimeout(r))); // the slip learns its size with the next picture
                looked++;
                const parts = Object.entries({ order: $('#hud .mission'), message: say ? $('#radio') : null, prompt: $('#prompt.on'), hint: $('#lookhint:not(.hidden)'), keys: $('.hint-bar'), tools: $('.toolbar'), stick: $('#touch .stick'), use: $('#touch .use') }).map(([n, e]) => [n, box(e)]).filter(x => x[1]);
                for (const [n, r] of parts) if (r.left < 0 || r.top < 0 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5) wrong.push(`${step.id}: ${n} is off the screen`);
                for (let x = 0; x < parts.length; x++) for (let y = x + 1; y < parts.length; y++) { const [m, q] = [parts[x][1], parts[y][1]]; if (Math.min(m.right, q.right) - Math.max(m.left, q.left) > 2 && Math.min(m.bottom, q.bottom) - Math.max(m.top, q.top) > 2) wrong.push(`incident ${i + 1}, ${step.id}${say ? ', message on' : ''}: ${parts[x][0]} over ${parts[y][0]}`); }
                if (!say) { const slip = $('#hud .coach'), last = [...slip.querySelectorAll('.how,.cmd')].at(-1); if (last.getBoundingClientRect().bottom > slip.getBoundingClientRect().bottom + 1) { cut++; if (!slip.classList.contains('more')) wrong.push(`${step.id}: the instruction is cut off and nothing says so`); } }
              }
            }
          }
          return { wrong: [...new Set(wrong)], looked, cut };
        });
        await u.ctx.close();
        assert.deepEqual(r.wrong, []);
        assert.ok(r.looked > 60, `${r.looked} situations looked at`);
        assert.equal(touch ? r.cut < r.looked / 12 : r.cut === 0, true, `${r.cut} of ${r.looked / 2} instructions need scrolling`);
        assert.deepEqual(u.errors.filter(e => !/GPU stall|swiftshader|GL Driver|AudioContext/i.test(e)), []);
      });
    }
    return [];
  },

  async contrast(check) {
    const u = await player();
    const p = await u.tab();
    const bad = [];
    const bare = new Set();
    let texts = 0;
    const look = async (name, sel = '#ui') => { await still(p); texts += await p.evaluate(s => document.querySelector(s).innerText.length, sel); const r = await faint(p, sel); r.bare.forEach(b => bare.add(b)); for (const f of r.faint) bad.push(`${name}: ${f}`); };
    await app(p, a => { a.progress.coachBasics = false; });
    await look('title');
    for (const [name, open] of [['replay', a => a.openMissionSelect()], ['challenge', a => a.openChallengeSetup()], ['skills', a => a.openSkills()], ['settings', a => a.openSettings()], ['about', a => a.openAbout()], ['guide', a => a.openGuide()]]) {
      await app(p, open);
      if (!await p.locator('#ui > .overlay').count()) throw new Error(`card ${name} did not open`);
      await look(name, '#ui > .overlay');
      await p.evaluate(() => { document.querySelectorAll('#ui > .overlay').forEach(o => o.remove()); });
      await app(p, a => a.quitToTitle());
    }
    await app(p, a => a.replayMission(1));
    await look('work order', '#ui > .overlay');
    await p.click('text=Start incident');
    await look('instruments');
    const type = async (dev, ...lines) => { await app(p, (a, d) => window.__SZ__.open(d), dev); for (const l of lines) await typed(p, '.cmdline input', l); await look(`console ${dev}`, '#ui > .overlay'); };
    await type('CORE-SRV', 'systemctl status isc-dhcp-server', 'dhcpd -t -cf /etc/dhcp/dhcpd.conf', 'nano /etc/dhcp/dhcpd.conf');
    await p.waitForSelector('.ed-gutter');
    await look('editor');
    await app(p, a => { document.querySelectorAll('#ui > .overlay').forEach(o => o.remove()); a.editorOpen = false; a.closeOverlay(); });
    await type('DISPATCH-01', 'ipconfig /all', 'nonsense', 'ping 10.42.10.1');
    await p.click('text=Packet capture');
    await look('capture', '#ui > .overlay');
    await p.click('text=Field notes');
    await look('field notes', '#ui > .overlay');
    await p.keyboard.press('Escape');
    await type('ACCESS-SW', 'enable', 'show vlan brief', 'show port-security', 'configure terminal', 'mls qos');
    await p.keyboard.press('Escape');
    await app(p, () => window.__SZ__.open('PATCH'));
    await look('patch panel', '#ui > .overlay');
    await p.keyboard.press('Escape');
    await app(p, a => a.openMap());
    await look('map', '#ui > .overlay');
    await p.click('text=IPAM & docs');
    await look('documents', '#ui > .overlay');
    await p.keyboard.press('Escape');
    await app(p, a => a.openMenu());
    await look('menu', '#ui > .overlay');
    await p.click('text=Resume');
    await app(p, a => { a.startChallenge({ seed: 38, faults: 1 }); });
    await look('ticket', '#ui > .overlay');
    await check('every text on the game\'s screens can be read against what lies behind it', () => { assert.deepEqual(bad, []); assert.ok(texts > 9000, `${texts} characters looked at`); });
    await check('only the name, the title\'s sentence and its small print stand on the picture itself', () => assert.deepEqual([...bare].sort(), ['a', 'b', 'brand', 'lede', 'title-foot', 'tt-top']));
    texts = 0;
    let q = await u.tab('&lesson=L01');
    const lookAt = async (page, name, sel) => { await still(page); texts += await page.evaluate(s => document.querySelector(s).innerText.length, sel); for (const f of (await faint(page, sel)).faint) bad.push(`${name}: ${f}`); };
    const steps = await q.evaluate(() => window.__SZ__.bench().lesson.steps.length);
    for (let i = 0; i <= steps; i++) {
      await q.evaluate(k => { const b = window.__SZ__.bench(); b.run.enter(k); b.renderAll(); }, i);
      await lookAt(q, `lesson step ${i + 1}`, '.bench');
    }
    await check('the same in the lesson', () => { assert.deepEqual(bad, []); assert.ok(texts > 4000, `${texts} characters looked at`); });
    texts = 0;
    q = await u.tab(); // ?lesson leaves the course out
    await app(q, a => a.openExam());
    await lookAt(q, 'record', '.ex');
    const open = (view, args) => q.evaluate(([v, a]) => { const e = window.__SZ__.exam(); e.drop(); e.open(v, a); }, [view, args]);
    const jobs = await q.evaluate(() => window.__SZ__.exam().bank.practicals().map(j => j.id));
    for (const [view, args] of [['manual', {}], ['manual', { objective: '1.4' }], ['practice', {}], ['practical', {}], ...jobs.map(id => ['practical', { id, seed: 7 }]), ['paper', {}], ['words', {}]]) { await open(view, args); await lookAt(q, `course ${view} ${Object.values(args).join(' ')}`, '.ex'); }
    const ids = await q.evaluate(() => { const b = window.__SZ__.exam().bank; const seen = new Set(); return b.practice().filter(id => { const k = b.item(id, 1).kind; return !seen.has(k) && seen.add(k); }); });
    for (const id of ids) {
      await open('practice', { ids: [id] });
      await lookAt(q, `question ${id}`, '.ex');
      await q.evaluate(() => { // the first answer that comes along, whatever the kind of question
        for (let i = 0; i < 12 && !document.querySelector('.ex .x-res'); i++) {
          const go = document.querySelector('.ex .x-submit'), sel = [...document.querySelectorAll('.ex .x-sel')].find(e => !e.value), field = document.querySelector('.ex .x-type .field');
          if (go && !go.disabled) go.click();
          else if (sel) { sel.value = sel.options[1].value; sel.dispatchEvent(new Event('change')); } else if (field) { field.value = 'x'; field.dispatchEvent(new Event('input')); } else document.querySelector('.ex .x-opts .x-opt:not(.sel) button').click();
        }
      });
      await q.waitForSelector('.ex .x-res');
      await lookAt(q, `answer to ${id}`, '.ex');
    }
    await check('the same in the course: record, manual, questions, answers, practicals, paper', () => { assert.deepEqual(bad, []); assert.ok(texts > 12000, `${texts} characters looked at`); });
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
    await check('reduced motion in the room: a still view stays still, the player\'s own packet is a lit path with a mark where it was lost', async () => {
      const look = async motion => {
        const v = await player({ width: 480, height: 300 }, { reducedMotion: motion });
        const q = await v.tab();
        const r = await q.evaluate(async () => {
          const z = window.__SZ__, a = z.app, w = a.world, draw = (dt, o) => Object.getPrototypeOf(w).frame.call(w, dt, o);
          a.settings.unlockAll = true;
          a.tick = () => {};
          a.replayMission(8); // a duplex mismatch between EDGE-RTR and ACCESS-SW
          document.querySelectorAll('.overlay').forEach(o => o.remove());
          w.settle();
          const canvas = w.ctx.renderer.domElement, k = Object.assign(document.createElement('canvas'), { width: 240, height: 150 }), g = k.getContext('2d', { willReadFrequently: true });
          const grab = () => { g.drawImage(canvas, 0, 0, 240, 150); return g.getImageData(0, 0, 240, 150).data; };
          const moved = {};
          for (const [name, at] of [['window', [0, -4.5, 0, 0.02]], ['table', [0, 5.2, 0, -0.35]]]) {
            z.cam(...at);
            for (let i = 0; i < 40; i++) draw(0.1, { draw: false });
            draw(0.05);
            const before = grab();
            for (let i = 0; i < 5; i++) draw(0.1, { draw: false });
            draw(0.05);
            const after = grab();
            let n = 0;
            for (let i = 0; i < before.length; i += 4) if (Math.abs(before[i] - after[i]) + Math.abs(before[i + 1] - after[i + 1]) + Math.abs(before[i + 2] - after[i + 2]) > 6) n++;
            moved[name] = Math.round(100 * n / (before.length / 4));
          }
          const colours = {}, set = w.leds.set;
          w.leds.set = function (key, c) { (colours[w.ledState.get(key)] ||= {})[key] ||= new Set(); colours[w.ledState.get(key)][key].add(c.getHexString()); return set.call(this, key, c); };
          for (let i = 0; i < 20; i++) draw(0.125);
          w.leds.set = set;
          const lights = Object.fromEntries(['up', 'mismatch'].map(s => [s, [...new Set(Object.values(colours[s]).map(c => c.size))]]));
          w.packets.items = [];
          z.run('GUEST-KIOSK', 'ping 10.42.10.10');
          const shown = [];
          for (let i = 0; i < 24; i++) { draw(0.2); const now = w.packets.items.map(x => (x.kind === 'path' ? (x.at.length > 20 ? 'path' : 'mark') : x.kind)).join(); if (now !== shown.at(-1)) shown.push(now); }
          return { moved, lights, shown };
        });
        await v.ctx.close();
        return r;
      };
      const [calm, full] = [await look('reduce'), await look('no-preference')];
      assert.deepEqual(calm.moved, { window: 0, table: 0 }, 'per cent of the picture that changes within half a second');
      assert.ok(full.moved.window > 3 && full.moved.table > 3, `the measure sees motion where there is some: ${JSON.stringify(full.moved)}`);
      assert.deepEqual(calm.lights, { up: [1], mismatch: [2] }, 'a mismatch still shows two colours, a healthy port one');
      assert.deepEqual(calm.shown, ['path', 'mark', '']);
      assert.ok(full.shown[0].includes('travel'));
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

  async practice(check) {
    const u = await player();
    const p = await u.tab();
    await check('practice lessons open on their own and return to the title', async () => {
      await p.locator('#title').getByText('Practice lessons').click();
      assert.deepEqual(await p.locator('.lesson-list button').evaluateAll(list => list.map(el => el.dataset.lesson)), LESSONS.map(l => l.id));
      const find = p.getByRole('searchbox', { name:'Find a console lesson' });
      await find.fill('M01');
      assert.equal(await p.locator('.lesson-list button').getAttribute('data-lesson'), 'L06');
      await find.fill('no-such-lesson');
      assert.match(await p.locator('.ll-status').textContent(), /No matches/);
      await find.press('Escape');
      assert.equal(await p.locator('.lesson-list button').count(), LESSONS.length);
      await p.locator('[data-lesson=L03]').click();
      await p.locator('.bn-service').waitFor();
      assert.equal(await app(p, a => a.bench.lesson.id), 'L03');
      await p.getByText('Exit lesson').click();
      await p.locator('#title').waitFor();
    });
    await check('a live lesson from a briefing edits a different network and leaves the original ticket paused', async () => {
      await app(p, a => a.replayMission(1));
      const original = await app(p, a => [a.eng.s.t, a.eng.s.changeSeq, a.eng.s.devices['CORE-SRV'].files['/etc/dhcp/dhcpd.conf']]);
      await p.locator('[data-lesson=L02]').click();
      await p.locator('.bn-service').waitFor();
      assert.equal(await app(p, a => a.mode), 'lesson');
      await p.locator('.bn-devtab').filter({ hasText:'SRV' }).click();
      await typed(p, '.bn-term input','nano /etc/dhcp/dhcpd.conf');
      await p.locator('.editor textarea').fill('# Only on the practice bench');
      await p.locator('.editor textarea').press('Control+s');
      await p.locator('.editor textarea').press('Control+x');
      assert.equal(await app(p, a => a.bench.run.eng.s.devices.SRV.files['/etc/dhcp/dhcpd.conf'].trim()), '# Only on the practice bench');
      await p.getByText('Exit lesson').click();
      assert.equal(await app(p, a => a.mode), 'replay');
      assert.deepEqual(await app(p, a => [a.eng.s.t, a.eng.s.changeSeq, a.eng.s.devices['CORE-SRV'].files['/etc/dhcp/dhcpd.conf']]),original);
      assert.equal(await app(p, a => a.campaign.mission.id),'M02');
      assert.equal(await moves(p, 250),0);
      await p.getByText('Start incident').click();
      assert.ok(await app(p, a => a.world.controls.enabled));
    });
    return u.errors;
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
    await check('lesson: the diagram, redrawn every second, loses neither a click nor the focus', async () => {
      const box = await p.locator('.bn-svg [data-dev="PC-B"] rect').boundingBox();
      await p.mouse.move(box.x + box.width / 2, box.y + 8);
      await p.mouse.down();
      await app(p, a => a.bench.renderDiagram()); // the clock strikes while the button is down
      await p.mouse.up();
      assert.equal(await app(p, a => a.bench.dev), 'PC-B');
      await p.focus('.bn-svg [data-dev="PC-A"]');
      await app(p, a => a.bench.renderDiagram());
      assert.equal(await p.evaluate(() => document.activeElement.dataset.dev), 'PC-A');
      await p.keyboard.press('Enter');
      assert.equal(await app(p, a => a.bench.dev), 'PC-A');
    });
    await check('lesson: the frame buttons say what they do and keep the focus', async () => {
      await typed(p, '.bn-term input', 'ping -c 1 10.20.30.126');
      const play = p.locator('.bn-fbtns button').nth(1);
      const at = () => app(p, a => a.bench.frameIdx);
      assert.equal(await play.textContent(), 'Pause');
      // a broadcast: one dot goes to the switch, then one to each receiver. None of them waits in a corner of the picture
      const strays = await p.evaluate(async () => { const out = []; for (let i = 0; i < 12; i++) { for (const c of document.querySelectorAll('.bn-pkt')) if (getComputedStyle(c).display !== 'none' && +c.getAttribute('cx') < 0) out.push(c.getAttribute('cx')); await new Promise(r => setTimeout(r, 60)); } return out; });
      assert.deepEqual(strays, []);
      await play.click();
      assert.equal(await play.textContent(), 'Play');
      await p.selectOption('.bn-fbtns select', { index: 2 });
      await p.click('.bn-fbtns button:text-is("Replay")');
      await p.waitForFunction(() => window.__SZ__.app.bench.playing === false, null, { timeout: 40000 });
      assert.equal(await play.textContent(), 'Play', 'after the last frame');
      await p.locator('.bn-frow').first().click();
      await p.focus('.bn-fbtns button[aria-label="Next frame"]');
      for (const k of [1, 2, 3]) {
        await p.keyboard.press('Enter');
        assert.deepEqual([await at(), await p.evaluate(() => document.activeElement.getAttribute('aria-label')), await p.locator('.bn-frow.cur .bn-fdetail').count(), await p.locator('.bn-fdetail').count()], [k, 'Next frame', 1, 1]);
      }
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
    await check('lesson: the last button names the place it leads to', async () => {
      const last = () => p.locator('.bn-actions .btn').last().textContent();
      assert.equal(await last(), 'Back to the title screen');
      await app(p, a => { a.back = { view: 'manual', args: { objective: '1.7' } }; a.bench.renderCard(); });
      assert.equal(await last(), 'Back to the course');
      await app(p, a => { a.back = null; });
    });
    await check('lesson: the consoles still work after the last step', async () => {
      await typed(p, '.bn-term input', 'ip route');
      assert.match(await p.textContent('.bn-out'), /default via 10\.20\.30\.126/);
    });
    return u.errors;
  },

  async reading(check) {
    const u=await player({width:360,height:748});
    const p=await u.tab();
    const exam=(fn,...args)=>p.evaluate('('+fn+')(window.__SZ__.exam(),...'+JSON.stringify(args)+')');
    const pick=p.locator('.x-guide select');
    const parts=p.locator('.x-page > section:visible');
    const quick=p.locator('.x-recall');
    const sections=course.manual('2.3');
    const last=String(sections.length-1);
    await check('the first reading from the course record offers a single section, quick check and field job',async()=>{
      await p.getByRole('button',{name:/^open the course/i}).click();
      const begin=p.locator('.x-next').getByRole('button',{name:/start reading/i});
      await begin.click();
      assert.equal(await parts.count(),1);
      assert.equal(await quick.count(),1);
      assert.equal(await p.locator('.x-try-job').count(),1);
      await p.locator('.x-split').click();
      await p.locator('.ex-nav').getByRole('button',{name:/^record$/i}).click();
      await begin.click();
      assert.equal(await parts.count(),course.manual('1.1').length);
      assert.equal(await quick.count(),0);
      assert.deepEqual(await exam(e=>[e.st.items,e.st.read]),[{},{}]);
      await p.locator('.ex-top').getByRole('button',{name:/^exit$/i}).click();
      await p.locator('.ex').waitFor({state:'hidden'});
    });
    await check('manual on a phone: ungraded check, a related field job and return with feedback intact',async()=>{
      await app(p,a=>a.openExam('manual',{objective:'2.3'}));
      assert.equal(await parts.count(),sections.length);
      await p.locator('.x-split').click();
      assert.equal(await parts.count(),1);
      assert.equal(await pick.inputValue(),'0');
      const preview=await quick.locator('.x-stem').getAttribute('data-question');
      assert.match(preview,/^2\.3\//);
      assert.ok(!await exam((e,id)=>e.st.seen?.[id],preview),'a check below the fold is still unseen');
      await quick.scrollIntoViewIfNeeded();
      await p.waitForFunction(id=>window.__SZ__.exam().st.seen?.[id],preview);
      await quick.locator('.x-opt button').first().click();
      const feedback=await quick.locator('.x-res').textContent();
      assert.match(feedback,/No\. 2\.3\//);
      const button=p.locator('.x-try-job');
      const id=(await button.textContent()).split(' ')[0];
      assert.ok(fieldMission(id).applied.some(k=>k.startsWith('2.3.')));
      await button.click();
      assert.equal(await p.textContent('.fd-ticket h2'),fieldMission(id).title);
      await p.getByRole('button',{name:/^Back to course$/i}).click();
      assert.equal(await quick.locator('.x-res').textContent(),feedback);
      assert.ok(await button.evaluate(el=>document.activeElement===el));
      await quick.locator('.x-again').click();
      assert.equal(await quick.locator('.x-res').count(),0);
      await p.locator('.x-next-part').click();
      assert.equal(await parts.getAttribute('id'),'s-'+sections[1].id);
      await p.locator('.x-prev-part').click();
      await pick.focus();
      await p.keyboard.press('ArrowDown');
      await p.keyboard.press('ArrowDown');
      assert.equal(await pick.inputValue(),'2');
      assert.deepEqual(await exam(e=>e.at.args),{objective:'2.3',section:sections[2].id,oneSection:true});
      assert.equal(await exam(e=>Object.keys(e.st.items).length),0);
      assert.deepEqual(await nameless(p,'.x-page'),[]);
    });
    await check('manual search on a phone, section links, reading credit and the whole-page option',async()=>{
      await pick.selectOption(last);
      assert.equal(await p.locator('.x-try-job').count(),0,'the vocabulary test has no job');
      await quick.locator('.x-opt button').first().click();
      await p.locator('.x-foot .bn-actions').scrollIntoViewIfNeeded();
      await p.waitForFunction(()=>window.__SZ__.exam().st.parts['2.3']?.includes('(end)'));
      assert.ok(!await exam(e=>e.st.read['2.3']));
      await p.click('.x-guide .x-contents');
      assert.ok(await p.locator('.x-side input').evaluate(el=>document.activeElement===el));
      await p.click('.x-side .x-contents');
      assert.equal(await pick.inputValue(),last);
      assert.equal(await quick.locator('.x-res').count(),1);
      await p.click('.x-guide .x-contents');
      await p.fill('.x-side input','humidity');
      await p.locator('.x-hit').first().click();
      assert.equal(await exam(e=>e.x.lastPage),'2.4');
      assert.match(await parts.textContent(),/humidity/i);
      await p.setViewportSize({width:1320,height:768});
      await p.click('.x-row:has-text("2.3")');
      assert.equal(await pick.inputValue(),last);
      for(let i=0;i<sections.length;i++) {
        await p.locator('.x-jump button').nth(i).click();
        assert.equal(await parts.getAttribute('id'),'s-'+sections[i].id);
        await p.waitForFunction(k=>{const {st}=window.__SZ__.exam();return st.read['2.3'] || st.parts['2.3']?.includes(k)},sections[i].id);
      }
      assert.ok(await exam(e=>e.st.read['2.3']));
      await p.locator('.x-split').click();
      assert.equal(await parts.count(),sections.length);
      assert.equal(await quick.count(),0);
      const peek='2.4/whypanel';
      await exam((e,id)=>e.show('practice',{ids:[id]}),peek);
      await p.locator('.x-session .x-opt').first().waitFor();
      assert.ok(await exam((e,id)=>e.st.seen?.[id],peek));
      assert.equal(await exam(e=>Object.keys(e.st.items).length),0);
    });
    return u.errors;
  },

  async topics(check) {
    const u=await player({width:360,height:748});
    const p=await u.tab();
    const exam=(fn,...args)=>p.evaluate('('+fn+')(window.__SZ__.exam(),...'+JSON.stringify(args)+')');
    const visit=async()=>{
      const job=p.locator('.x-work [data-related]').first();
      const id=await job.getAttribute('data-related');
      const record=await exam(e=>JSON.stringify(e.st.items));
      await job.click();
      await p.locator('.fd-ticket').waitFor();
      assert.equal(await p.textContent('.fd-ticket h2'),fieldMission(id).title);
      await p.getByRole('button',{name:/^Back to course$/i}).click();
      assert.equal(await exam(e=>JSON.stringify(e.st.items)),record);
      assert.equal(await job.evaluate(el=>el===document.activeElement),true);
      assert.ok(await p.locator('.x-work').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
    };
    await check('a missed question leads to a relevant job and back to the same review on a phone',async()=>{
      await app(p,a=>a.openExam('practice',{ids:['2.4/whypanel']}));
      assert.equal(await p.locator('.x-work').count(),0);
      for(let turn=0;turn<2;turn++){
        const i=await exam((e,right)=>{
          const c=e.view.session.cur;
          return c.view.order.indexOf(c.item.options.findIndex(o=>!!o.ok===right));
        },!!turn);
        assert.ok(i>=0);
        await p.locator('.x-opt').nth(i).locator('button').click();
        await p.locator('.x-next').click();
      }
      assert.match(await p.textContent('.x-session'),/0 of 1/);
      const id=await p.locator('.x-work [data-related]').getAttribute('data-related');
      assert.ok(fieldMission(id).applied.includes('2.4.patch'));
      await visit();
    });
    await check('equipment practice is available after a practical and only after handing in a mock exam',async()=>{
      await exam(e=>e.show('practical',{id:'new-desk',seed:7}));
      assert.equal(await p.locator('.x-work').count(),0);
      await p.getByRole('button',{name:/^Check my work$/i}).click();
      await visit();
      await exam(e=>e.show('paper'));
      await p.click('.ex .seg button:last-child');
      await p.click('text=Start the clock');
      await p.locator('.ex .x-time').waitFor();
      assert.equal(await p.locator('.x-work').count(),0);
      await p.click('.x-ptop >> text=Hand in');
      await p.click('.overlay.ask-ov button:has-text("Hand in")');
      await p.locator('.x-work').waitFor();
      const count=await p.locator('[data-related]').count();
      assert.ok(count>=1 && count<=3);
      await visit();
      assert.equal(await exam(e=>e.st.papers.length),1);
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
      assert.match(await p.textContent('.ex .x-plan'), /N10-009 retires in 2027.+N10-010/, 'says that this exam will end');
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
        assert.equal(await p.textContent('.ex .x-res .x-no'), `No. ${await p.evaluate(() => window.__SZ__.exam().view.session.cur.id)}`, 'the number to quote in an error report');
        await p.keyboard.press('Enter');
      }
      const before = Object.keys((await st()).items).length;
      assert.equal(before, 3, 'answers are recorded');
      await p.reload();
      await u.ready(p);
      assert.match(await p.textContent('#title .stub.course'), /0 of 416 points held/);
      assert.equal(Object.keys((await st()).items).length, before);
    });
    await check('course: the page keys move the manual; a jump to the last section is not reading, the whole page is', async () => {
      await p.click('text=Continue the course');
      const read = () => p.evaluate(() => Object.keys(window.__SZ__.exam().st.read));
      const top = () => p.evaluate(() => document.querySelector('.ex .x-mid').scrollTop);
      await p.click('.ex-nav >> text=Manual');
      await p.fill('.x-side input', 'humidity');
      await p.click('.x-hit >> nth=0');
      await p.waitForFunction(() => document.querySelector('.ex .x-mid').scrollTop > 500);
      await p.waitForTimeout(250);
      assert.deepEqual(await read(), [], 'found by a search and jumped to');
      await p.evaluate(() => window.__SZ__.exam().show('manual', { objective: '2.4' }));
      // A smooth scroll can reach the bottom between two reads of scrollTop.
      // Wait for the native scroll to settle before deciding on another key.
      const max = await p.evaluate(() => {
        const m = document.querySelector('.ex .x-mid');
        window.manualStops = 0;
        m.addEventListener('scrollend', () => window.manualStops++);
        return m.scrollHeight - m.clientHeight;
      });
      let last = await top();
      for (let n = 1; last < max - 1; n++) {
        await p.keyboard.press('PageDown');
        await p.waitForFunction(n => window.manualStops >= n, n);
        const next = await top();
        assert.ok(next > last, 'PageDown moves the page');
        last = next;
      }
      await p.waitForFunction(() => window.__SZ__.exam().st.read['2.4']);
      assert.deepEqual(await read(), ['2.4']);
      await p.evaluate(() => { const e = window.__SZ__.exam(); e.st.read = {}; e.keep(); e.show('record'); });
      await p.keyboard.press('Escape');
    });
    await check('course: a page says what its abbreviations stand for, on a tap and in a list; a question does not', async () => {
      await p.click('text=Continue the course');
      await p.evaluate(() => window.__SZ__.exam().show('manual', { objective: '1.4' }));
      const ftp = p.locator('.x-page .x-abbr', { hasText: /^FTP$/ }).first(), long = p.locator('.x-page .x-long >> visible=true');
      assert.equal(await long.count(), 0);
      await ftp.click();
      assert.match(await long.textContent(), /^ \(File Transfer Protocol: /);
      await ftp.click();
      assert.equal(await long.count(), 0);
      await p.locator('.x-letters summary').focus();
      assert.equal(await p.locator('.x-letters table >> visible=true').count(), 0);
      await p.keyboard.press('Enter');
      assert.equal(await p.locator('.x-letters tbody tr >> visible=true').count(), +/\d+/.exec(await p.textContent('.x-letters summary'))[0]);
      await p.click('.x-foot >> text=Practice 1.4');
      await p.waitForSelector('.ex .x-q');
      assert.equal(await p.locator('.ex .x-abbr').count(), 0);
      await p.evaluate(() => window.__SZ__.exam().show('record'));
      await p.keyboard.press('Escape');
    });
    await check('course: an incident opened from a page leads back to that page', async () => {
      await p.click('text=Continue the course');
      await p.evaluate(() => window.__SZ__.exam().show('manual', { objective: '1.4' }));
      await p.click('.ex .x-game button');
      await p.waitForSelector('text=Start incident');
      assert.equal(await app(p, a => a.mode), 'replay');
      await p.click('text=Start incident');
      await p.keyboard.press('Escape');
      await p.click('.overlay >> text=Leave the incident, back to the course');
      await p.waitForSelector('.ex .x-page');
      assert.match(await p.textContent('.ex .x-page h2'), /Ports/);
      await p.evaluate(() => window.__SZ__.exam().show('record'));
      await p.keyboard.press('Escape');
      assert.equal(await p.locator('#title').count(), 1);
    });
    await check('course: the end of the shift leads to it, and from there back to the title', async () => {
      await app(p, a => { a.newCampaign(); a.campaign.st.index = window.__SZ__.missionCount - 1; document.querySelectorAll('.overlay').forEach(o => o.remove()); a.advanceCampaign(); });
      await p.click('.overlay >> text=Open the exam course');
      await p.waitForSelector('.ex .x-record');
      await p.keyboard.press('Escape');
      assert.deepEqual(await p.evaluate(() => [document.querySelectorAll('#ui > .overlay').length, document.querySelectorAll('#title').length]), [0, 1]);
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
      assert.match(await p.innerText('.ex .x-res'), /pass again without help on or after/i);
      await p.getByRole('button',{name:/keep working/i}).click();
      await p.getByRole('button',{name:/check my work/i}).click();
      assert.match(await p.innerText('.ex .x-res'), /first check stays on record/i);
      assert.equal(await p.evaluate(() => window.__SZ__.exam().st.jobs['new-desk'].length), 1);
    });
    await check('course: a demonstration gives no second pass, but an unaided repair on a later day does', async () => {
      await p.getByRole('button',{name:/new numbers/i}).click();
      await p.getByRole('button',{name:/^show me$/i}).click();
      assert.match(await p.innerText('.ex .x-res'), /demonstration/i);
      await p.evaluate(() => {
        const j = window.__SZ__.exam().st.jobs['new-desk'];
        j[0].t -= 86400000;
      });
      await p.getByRole('button',{name:/all practicals/i}).click();
      const tile = p.locator('.x-list .mtile').filter({hasText:/a network for the new office/i});
      assert.match(await tile.innerText(),/ready to recheck/i);
      await tile.click();
      const steps = await p.evaluate(() => { const {def,d}=window.__SZ__.exam().view.attempt; return def.solve(d); });
      for (const [dev,...cmds] of steps) {
        await p.locator('.ex .bn-devtab').filter({hasText:dev}).click();
        for (const c of cmds) await typed(p, '.ex .cmdline input', c);
      }
      await p.getByRole('button',{name:/check my work/i}).click();
      assert.match(await p.innerText('.ex .x-res'),/practical is held.*20 hours/i);
      assert.deepEqual(await p.evaluate(() => window.__SZ__.exam().st.jobs['new-desk'].map(a=>a.aided)), [false,true,false]);
    });
    await check('course: whoever looks something up in the middle of a practical or of a session finds everything as it was', async () => {
      const exam = (f, a) => p.evaluate(`(${f})(window.__SZ__.exam(), ${JSON.stringify(a ?? null)})`);
      await exam(e => e.show('practical', { id: 'new-desk', seed: 8 }));
      for (const c of ['enable', 'configure terminal', 'vlan 77']) await typed(p, '.ex .cmdline input', c);
      const lines = await p.locator('.ex .x-con .log > *, .ex .x-con [role=log] > *').count();
      await p.click('.ex-nav >> text=Manual');
      await p.waitForSelector('.ex .x-page');
      assert.equal(await p.locator('.ask-ov').count(), 0, 'nothing is lost, so nothing is asked');
      await p.click('.ex-nav >> text=Practicals');
      await p.waitForSelector('.ex .cmdline input');
      assert.deepEqual(await exam(e => [e.view.attempt.seed, !!e.view.attempt.eng.s.devices.SW1.vlans[77]]), [8, true]);
      assert.equal(await p.locator('.ex .x-con .log > *, .ex .x-con [role=log] > *').count(), lines);
      assert.match(await p.textContent('.ex .cmdline .pr'), /config-vlan/);
      await p.click('.ex-nav >> text=Practicals'); // pressed again: the list, with a way back
      await p.waitForSelector('.ex .x-list');
      await p.click('.ex .x-hero >> text=Continue: A network for the new office');
      await p.waitForSelector('.ex .cmdline input');
      // leaving the course does lose it, so that is asked, also from another page
      await p.click('.ex-nav >> text=Record');
      await p.click('.ex-top >> text=Exit');
      await p.click('.ask-ov >> text=Stay');
      assert.equal(await p.locator('.ex .x-record').count(), 1);

      await p.click('.ex-nav >> text=Manual');
      await p.waitForSelector('.ex .x-page');
      const read = Object.keys((await st()).read);
      const id = await exam(e => e.at.args.objective || e.x.lastPage);
      await p.click('.ex .x-margin >> text=/^Practice/');
      await p.waitForSelector('.ex .x-card');
      assert.deepEqual(Object.keys((await st()).read), read, 'practicing from beside the page is not reading it');
      const before = await exam(e => e.view.session.cur.id);
      await exam(e => { const c = e.view.session.cur; e.view.session.answer(c.item.kind === 'one' ? c.item.options.findIndex(o => !o.ok) : null); e.view.shown(); });
      assert.ok((await st()).items[before] || await exam((e, k) => !!e.st.items[k], before), 'the answer is on record before "Next"');
      await p.click('.ex .x-card >> text=/^Look it up/');
      await p.waitForSelector('.ex .x-page');
      await p.click('.ex .x-margin >> text=/^Back to/');
      await p.waitForSelector('.ex .x-res');
      assert.equal(await exam(e => e.view.session.cur.id), before, `the same question of ${id}`);
      await exam(e => { e.desk.clear(); e.view.session.cur = null; });
    });
    await check('course: work on the consoles of a mock exam survives other questions, a break and a reload, and is marked', async () => {
      let seed = 1, paper;
      do paper = buildPaper(emptyExam(), course, { kind: 'short', seed: seed++, now: Date.now() }); while (!paper.list.some(q => q.job === 'new-desk'));
      const at = paper.list.findIndex(q => q.job === 'new-desk');
      await p.evaluate(([paper, i]) => { const e = window.__SZ__.exam(); e.st.running = { paper, answers: {}, flags: [], times: {}, used: 0, breaks: 0, i }; e.show('paper', { run: true }); }, [paper, at]);
      await p.waitForSelector('.ex .cmdline input');
      const open = () => p.evaluate(i => document.querySelectorAll('.x-grid90 button')[i].getAttribute('aria-label'), at);
      assert.match(await open(), /open/);
      const steps = course.practical('new-desk').solve(await p.evaluate(() => window.__SZ__.exam().view.job().d));
      const lines = steps.flatMap(([dev, ...cmds]) => cmds.map(c => [dev, c])), half = Math.ceil(lines.length / 2);
      const type = async list => { for (const [dev, c] of list) { await p.click(`.ex .bn-devtab:has-text("${dev}")`); await typed(p, '.ex .cmdline input', c); } };
      await type(lines.slice(0, half));
      const prompt = await p.textContent('.ex .cmdline .pr');
      await p.click('.x-pfoot .btn.primary');
      await p.click('.x-pfoot .btn:not(.primary)');
      await p.waitForSelector('.ex .cmdline input');
      assert.equal(await p.textContent('.ex .cmdline .pr'), prompt, 'the console is where it was left');
      await type(lines.slice(half));
      assert.match(await open(), /answered/);
      await p.reload(); // in the same second: what was typed last is on record already
      await u.ready(p);
      await app(p, a => a.openExam('paper'));
      await p.click('.ex >> text=Continue');
      await p.waitForSelector('.ex .cmdline input');
      assert.match(await open(), /answered/);
      await p.click('.x-ptop >> text=Hand in');
      await p.click('.overlay.ask-ov button:has-text("Hand in")');
      await p.waitForSelector('text=/Not there yet|A strong result|This one meets the bar/');
      const s = await st();
      assert.equal(s.last.results[at], 1);
      assert.equal(s.papers.pop().score, 1 / paper.list.length);
      assert.match(await p.textContent('.ex .x-setup'), new RegExp(`${paper.list.length - 1} left empty`), 'work on a console is an answer');
      await p.evaluate(() => { const e = window.__SZ__.exam(); e.st.papers.length = 0; e.st.last = null; e.keep(); });
    });
    await check('course: a short paper, handed in complete and right, is reported as such; the clock runs by itself', async () => {
      await p.evaluate(() => { const e = window.__SZ__.exam(); e.drop(); e.open('paper'); });
      await p.click('.ex .seg button:last-child');
      await p.click('text=Start the clock');
      await p.waitForSelector('.ex .x-time');
      const list = await p.evaluate(() => window.__SZ__.exam().st.running.paper.list);
      assert.equal(await p.locator('.x-work').count(),0);
      // everything right but the practicals, which stay empty
      await p.evaluate(() => { const e = window.__SZ__.exam(), R = e.st.running; R.paper.list.forEach((q, i) => { if (q.job) return; const it = e.bank.item(q.id, q.seed); const ok = (it.options || []).flatMap((o, k) => (o.ok ? [k] : [])); R.answers[i] = { one: () => ok[0], many: () => ok, order: () => [...it.steps], match: () => Object.fromEntries(it.pairs), type: () => it.accept[0] }[it.kind](); }); });
      await p.waitForTimeout(1200);
      const used = await p.evaluate(() => window.__SZ__.exam().st.running.used);
      assert.ok(used > 0.9 && used < 60, `clock at ${used}`);
      await p.click('.x-ptop >> text=Hand in');
      await p.click('.overlay.ask-ov button:has-text("Hand in")');
      await p.waitForSelector('text=/Not there yet|A strong result|This one meets the bar/');
      const paper = (await st()).papers[0];
      const jobs = list.filter(q => q.job).length;
      assert.ok(paper.score >= (list.length - jobs) / list.length - 1e-9, `score ${paper.score} with ${jobs} practical left empty`);
      // the report as a file: caught on its way out, so that no engine has to show a download
      const out = await p.evaluate(async () => {
        const make = URL.createObjectURL, click = HTMLAnchorElement.prototype.click;
        let blob, name;
        URL.createObjectURL = b => { blob = b; return '#'; };
        HTMLAnchorElement.prototype.click = function () { name = this.download; };
        try { [...document.querySelectorAll('.ex .ft button')].find(b => b.textContent === 'Save as a file').click(); } finally { URL.createObjectURL = make; HTMLAnchorElement.prototype.click = click; }
        return { name, text: await blob.text() };
      });
      const file = JSON.parse(out.text);
      assert.match(out.name, /^signalzero-mock-exam-\d{4}-\d\d-\d\d\.json$/);
      assert.equal(file.what, 'mock exam');
      assert.equal(file.questions.length, list.length);
      assert.equal(file.score, paper.score);
      assert.ok(file.questions.every(q => (q.practical ? q.q : q.answer === q.key && q.why)), 'every answer stands beside its key');
      assert.ok(file.before && file.byHand && file.breaks === 0, 'how it was taken');
    });
    await check('course: the clock running out while "Hand in?" is open closes the paper once', async () => {
      await p.evaluate(() => window.__SZ__.exam().open('paper'));
      await p.click('.ex .seg button:last-child');
      await p.click('text=Start the clock');
      await p.waitForSelector('.ex .x-time');
      await p.click('.x-ptop >> text=Hand in');
      await p.waitForSelector('text=Hand in the exam?');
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
      await p.click('text=Continue the course');
      await p.click('.ex-nav >> text=Mock exam');
      await p.waitForSelector('text=The mock exam you started cannot be continued.');
      assert.equal((await st()).papers.length, 2, 'and it is not marked');
    });
    return u.errors;
  },

  /** The course over more than one sitting, day and screen. */
  async desk(check) {
    const u = await player({ width: 1366, height: 800 });
    let p = await u.tab();
    const exam = (f, a) => p.evaluate(`(${f})(window.__SZ__.exam(), ${JSON.stringify(a ?? null)})`);
    const st = () => p.evaluate(() => JSON.parse(localStorage.getItem('signalzero.exam.v1')));
    /** The course with a clock that can be put forward: `later(ms)`. */
    const enter = async () => { await p.click('#title .stub.course .btn'); await p.waitForSelector('.ex .x-record'); await exam(e => { window.later = 0; e.host.now = () => Date.now() + window.later; }); };
    const later = ms => p.evaluate(ms => { window.later += ms; }, ms);
    const top = sel => p.evaluate(s => Math.round(document.querySelector(s).scrollTop), sel);
    await enter();
    await check('desk: the cover of the mock exam leads to the words an exam is written in, and those lead to their pages', async () => {
      await p.click('.ex-nav >> text=Mock exam');
      await p.click('.ex >> text=How the exam asks');
      const said = () => p.evaluate(() => [...document.querySelectorAll('.ex .x-words .x-table tbody tr')].map(r => r.cells[0].textContent.trim()));
      const all = await said();
      assert.deepEqual([all[0], await p.textContent('.ex .seg .on')], ['FIRST', 'How the exam asks']);
      assert.ok(all.includes('mitigate') && all.includes('fault tolerance'), 'the general words and those of the pages');
      await p.fill('.ex .x-wtop input', 'fault tol');
      assert.deepEqual(await said(), ['fault tolerance']);
      await p.click('.ex .x-words >> text=page 3.3');
      await p.waitForSelector('.ex .x-page');
      assert.equal(await p.textContent('.ex .x-page > section:last-of-type h3'), 'In the words of the exam');
      await p.click('.ex-nav >> text=Words');
      assert.equal((await said())[0], 'FIRST', 'the list that was open last');
      await p.click('.ex .seg >> text=Abbreviations');
      assert.equal((await said()).length, WORDS.length);
      await p.click('.ex .seg >> text=How the exam asks');
      await p.click('.ex >> text=Ask me 20');
      const asked = await exam(e => e.view.session.queue.map(q => q.id || q));
      assert.ok(asked.length === 20 && asked.every(id => id.startsWith('term/')), 'a round of these words');
      assert.match(await p.textContent('.ex .x-card .fh'), /How the exam asks/);
      await exam(e => { e.desk.clear(); e.view.session.cur = null; e.x.wordSet = null; e.st.parts = {}; e.keep(); e.show('record'); });
    });
    await check('desk: another round of abbreviations asks new ones, and those missed come first the next day', async () => {
      await p.click('.ex-nav >> text=Words');
      await p.click('.ex >> text=Ask me 20');
      const round = async wrong => {
        const ids = [];
        for (let i = 0; i < 40 && await p.locator('.ex .x-prog').count(); i++) {
          const right = await exam(e => { const c = e.view.session.cur; return c.view.order.indexOf(c.item.options.findIndex(o => o.ok)); });
          const [id, turn] = await exam(e => [e.view.session.cur.id, e.view.session.cur.turn]);
          if (turn === 1) ids.push(id);
          await p.click(`.ex .x-opt >> nth=${turn === 1 && ids.length <= wrong ? (right + 1) % 4 : right} >> button`);
          await p.click('.ex .x-next');
        }
        return ids;
      };
      const first = await round(3);
      assert.equal(first.length, 20);
      assert.match(await p.textContent('.ex .x-card'), /17 of 20 on the first try/);
      assert.match(await p.textContent('.ex .x-card'), /What you missed comes first in the rounds from tomorrow on/);
      await p.click('.ex >> text=Another round');
      const second = await round(0);
      assert.ok(second.length === 20 && second.every(id => id.startsWith('word/') && !first.includes(id)), 'twenty others, all of them abbreviations');
      await later(20 * 3600e3);
      await p.click('.ex-nav >> text=Words');
      assert.match(await p.textContent('.ex .hd'), new RegExp(`37 of ${WORDS.length} known so far. 3 that you missed come first now`));
      await p.click('.ex >> text=Ask me 20');
      const missed = await exam(e => e.view.session.queue.slice(0, 20).map(q => q.id || q));
      assert.deepEqual(missed.slice(0, 3).sort(), first.slice(0, 3).sort());
      await exam(e => { e.desk.clear(); e.view.session.cur = null; e.show('record'); });
    });
    await check('desk: a page read on two days counts as read, its end alone does not', async () => {
      // the page notes a section a moment after it has come into view: wait for the note, a busy machine takes longer
      const noted = i => p.waitForFunction(i => { const { st } = window.__SZ__.exam(); return st.read['1.4'] || (st.parts['1.4'] || []).length > i; }, i, { timeout: 15000 });
      const seenTo = async n => { for (let i = 0; i < n; i++) { await p.evaluate(i => document.querySelectorAll('.ex .x-page > section')[i].scrollIntoView(), i); await noted(i); } };
      const end = async () => { await p.evaluate(() => { const m = document.querySelector('.ex .x-mid'); m.scrollTop = m.scrollHeight; }); await p.waitForTimeout(120); };
      const read = () => exam(e => Object.keys(e.st.read));
      await exam(e => e.show('manual', { objective: '1.4' }));
      const n = await p.locator('.ex .x-page > section').count();
      await seenTo(3);
      await p.click('.ex-top >> text=Exit');
      await p.reload();
      await u.ready(p);
      await enter();
      await exam(e => e.show('manual', { objective: '1.7' }));
      await end();
      assert.deepEqual(await read(), [], 'only the beginning and the end of 1.7 were seen');
      await exam(e => e.show('manual', { objective: '1.4' }));
      for (let i = 3; i < n; i++) { await p.click(`.ex .x-jump button >> nth=${i}`); await noted(i); }
      await end();
      await p.waitForFunction(() => window.__SZ__.exam().st.read['1.4'], null, { timeout: 15000 });
      assert.deepEqual([await read(), Object.keys((await st()).parts)], [['1.4'], ['1.7']], 'and the list of its sections is no longer kept');
    });
    await check('desk: after a look at the manual everything is where it was, in a mock exam too', async () => {
      const places = () => p.evaluate(() => ['.x-pane', '.x-job', '.x-ev', '.x-con [role=log]'].map(s => Math.round(document.querySelector(`.ex ${s}`).scrollTop)));
      await exam(e => e.show('practical', { id: 'guest-acl', seed: 3 }));
      await p.waitForSelector('.ex .cmdline input');
      for (const c of ['enable', 'show running-config']) await typed(p, '.ex .cmdline input', c);
      await p.evaluate(() => { document.querySelector('.ex .x-ev').scrollTop = 1e5; document.querySelector('.ex .x-job').scrollTop = 40; });
      const before = await places();
      assert.ok(before[3] > 300, `the console is at its end (${before})`);
      await p.click('.ex-nav >> text=Manual');
      await p.click('.ex-nav >> text=Practicals');
      await p.waitForSelector('.ex .cmdline input');
      assert.deepEqual(await places(), before);
      await exam(e => { e.desk.clear(); e.view.lost = false; e.view.busy = () => false; });

      let seed = 1, paper;
      do paper = buildPaper(emptyExam(), course, { kind: 'short', seed: seed++, now: Date.now() }); while (!paper.list.some(q => q.job === 'guest-acl'));
      await exam((e, paper) => { e.st.running = { paper, answers: {}, flags: [], times: {}, used: 0, breaks: 0, i: paper.list.findIndex(q => q.job === 'guest-acl') }; e.show('paper', { run: true }); }, paper);
      await p.waitForSelector('.ex .cmdline input');
      for (const c of ['enable', 'show running-config']) await typed(p, '.ex .cmdline input', c);
      const there = await places();
      assert.ok(there[3] > 300, `the console is at its end (${there})`);
      await p.click('.x-pfoot .btn.primary');
      await p.click('.x-pfoot .btn:not(.primary)');
      await p.waitForSelector('.ex .cmdline input');
      assert.deepEqual(await places(), there);
    });
    await check('desk: the clock stands still behind "Time is up", and what was taken back counts as empty', async () => {
      const limit = await exam(e => { const R = e.st.running; R.used = R.paper.minutes * 60 - 0.5; const i = R.paper.list.findIndex(q => !q.job); R.answers[i] = []; R.answers[i + 1] = ''; return R.paper.minutes * 60; });
      await p.waitForSelector('text=Time is up');
      for (let i = 0; i < 3; i++) { await later(60e3); await p.waitForTimeout(1050); }
      await p.click('text=See the report');
      await p.waitForSelector('text=Examination report');
      const last = (await st()).last;
      assert.deepEqual([last.used, last.breaks, last.byHand, last.empty], [limit, 0, false, last.paper.list.length - 1]);
      assert.ok(Math.abs(Object.values(last.times).reduce((a, b) => a + b, 0) - limit) < limit, 'and no question got the time of the dialog');
      assert.match(await p.textContent('.ex .x-setup'), new RegExp(`in ${limit / 60}m 00s, closed by the clock.*${last.empty} left empty`));
    });
    await check('desk: the report speaks of the mark in the bars only where there are bars', async () => {
      const says = () => p.evaluate(() => [/Every domain needs 75%/, /mark in the bars/].map(t => t.test(document.querySelector('.ex .x-setup').innerText)));
      const bars = () => p.evaluate(() => [...document.querySelectorAll('.ex .x-dbar')].filter(b => b.offsetWidth).length);
      assert.deepEqual([await says(), await bars() > 0], [[true, true], true]);
      await p.setViewportSize({ width: 820, height: 1180 });
      assert.deepEqual([await says(), await bars()], [[true, false], 0]);
    });
    await check('desk: turning a tablet moves the evidence between the task and the form, and back beside it', async () => {
      const turn = async up => {
        await p.setViewportSize(up ? { width: 820, height: 1180 } : { width: 1180, height: 820 });
        // matchMedia changes are dispatched on a rendering update. Software
        // rendering may take longer than a fixed 40 ms between frames.
        await p.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
      };
      const order = () => p.evaluate(() => { const e = [...document.querySelectorAll('.ex .x-pane .x-exh')], b = document.querySelector('.ex .x-act'); return [e.length, e.filter(x => x.getBoundingClientRect().top > b.getBoundingClientRect().top).length, e.filter(x => x.closest('.x-ev')).length]; });
      // The page follows as soon as it hears of the new size: within 30 ms on an idle machine, later on a busy one. Not
      // when, but whether it follows is the question here: a page that has not after two seconds is reported as it stands.
      const settled = async ok => { let o = await order(); for (let i = 0; i < 50 && !ok(o); i++) { await p.waitForTimeout(40); o = await order(); } return o; };
      const upright = ([, below, side]) => !below && !side, flat = ([n, , side]) => side === n;
      const wrong = [];
      for (const d of course.practicals()) {
        await turn(false);
        await exam((e, id) => e.show('practical', { id, seed: 5 }), d.id);
        const [n, , beside] = await settled(flat);
        if (beside !== n) wrong.push(`${d.id}: ${beside} of ${n} beside the form at first`);
        await turn(true);
        const [m, below, side] = await settled(upright);
        if (m !== n || below || side) wrong.push(`${d.id}: ${below} of ${m} below the button`);
        if (wrong.length > 2) break; // a page that never follows would keep each of the others waiting as well
      }
      assert.deepEqual(wrong, []);
      // turned while the manual is open, with a command half typed
      await turn(false);
      await exam(e => e.show('practical', { id: 'guest-acl', seed: 5 }));
      await typed(p, '.ex .cmdline input', 'enable');
      await p.fill('.ex .cmdline input', 'show ip int');
      await p.click('.ex-nav >> text=Manual');
      await turn(true);
      await p.click('.ex-nav >> text=Practicals');
      await p.waitForSelector('.ex .cmdline input');
      assert.deepEqual((await settled(upright)).slice(1), [0, 0]);
      assert.equal(await p.inputValue('.ex .cmdline input'), 'show ip int');
      await turn(false);
      const [n, , beside] = await settled(flat);
      assert.equal(beside, n);
      await exam(e => { e.view.lost = false; e.view.busy = () => false; });
    });
    return u.errors;
  },

  async playtest(check) {
    const u = await player();
    const p = await u.tab('&playtest');
    await check('?playtest leaves the exam course out everywhere and says so in the log', async () => {
      const course = async () => p.evaluate(() => /exam course|network\+ course|\bmanual\b/i.test(document.getElementById('ui').innerText));
      assert.equal(await course(), false, 'title');
      await p.click('text=Skill evidence');
      assert.equal(await course(), false, 'skill evidence');
      await p.keyboard.press('Escape');
      await p.click('.title-foot button');
      assert.equal(await course(), false, 'about');
      await p.keyboard.press('Escape');
      await app(p, a => a.replayMission(0));
      assert.equal(await p.locator('.radio-check').count(), 0, 'leave original playtest briefing alone');
      assert.equal(await p.locator('.wl-start').count(), 0, 'working line is outside the original playtest');
      await p.click('text=Start incident');
      await p.keyboard.press('Escape');
      assert.equal(await course(), false, 'menu');
      assert.equal(await app(p, a => { a.openExam(); return !!a.exam; }), false);
      await app(p, a => { document.querySelectorAll('.overlay').forEach(o => o.remove()); a.campaign.st.index = window.__SZ__.missionCount - 1; a.advanceCampaign(); });
      await p.waitForSelector('text=SHIFT END');
      assert.equal(await course(), false, 'end of the shift');
      assert.equal(await app(p, a => a.telemetry.session.playtest), true);
    });
    return u.errors;
  },

  async flat(check) {
    const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
    const errors = [];
    await ctx.addInitScript(() => { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, ...a) { return kind === 'webgl2' ? null : get.call(this, kind, ...a); }; });
    const open = async query => { const p = await ctx.newPage(); p.setDefaultTimeout(15000); p.on('pageerror', e => errors.push(String(e.stack || e))); await p.goto(url + query); await p.waitForSelector('#loading .fail'); return p; };
    await check('without WebGL 2 the page says so, and the exam course opens all the same', async () => {
      const p = await open('');
      assert.match(await p.textContent('#loading'), /needs WebGL 2/);
      await p.click('text=Open the exam course');
      await p.waitForSelector('.ex .x-record');
      assert.equal(await p.locator('.ex .xb').count(), 25);
      await p.click('.ex-nav >> text=Practice');
      await p.click('.ex-nav >> text=Manual');
      await p.waitForSelector('.ex .x-view[data-view="manual"]');
      await p.click('.ex-nav >> text=Record');
      await p.click('.ex-top >> text=Exit');
      await p.waitForSelector('#loading .fail');
      assert.equal(await p.evaluate(() => document.querySelectorAll('.overlay').length), 0);
      assert.ok(await p.evaluate(() => localStorage.getItem('signalzero.exam.v1')), 'the record is kept for a computer that can draw the room');
      await p.click('text=Open the exam course');
      await p.waitForSelector('.ex .x-record');
      await p.close();
    });
    await check('without WebGL 2 two tabs keep one record between them', async () => {
      const tabs = [await open(''), await open('')];
      for (const p of tabs) { await p.click('text=Open the exam course'); await p.waitForSelector('.ex .x-record'); }
      const [a, b] = tabs, n = p => p.evaluate(() => Object.keys(window.__SZ__.exam().st.items).length);
      await b.evaluate(() => { const e = window.__SZ__.exam(); e.show('practice', { ids: e.bank.practice().filter(id => e.bank.item(id, 1).kind === 'one').slice(0, 2) }); });
      await b.keyboard.press('b');
      await a.waitForFunction(() => Object.keys(window.__SZ__.exam().st.items).length === 1);
      await a.click('.ex-nav >> text=Practice');
      await a.close({ runBeforeUnload: true });
      await b.waitForTimeout(200);
      assert.equal(await b.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('signalzero.exam.v1')).items).length), 1, 'the older tab does not write over it when it closes');
      assert.equal(await n(b), 1);
      // back from the memory of the back button: what was recorded meanwhile, and that everything was deleted meanwhile
      const awake = f => b.evaluate(`(${f})(JSON.parse(localStorage.getItem('signalzero.exam.v1'))); dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))`);
      await awake(st => { st.read['1.1'] = 1; localStorage.setItem('signalzero.exam.v1', JSON.stringify(st)); });
      assert.equal(await b.evaluate(() => window.__SZ__.exam().st.read['1.1']), 1);
      await awake(() => { window.stays = 1; localStorage.clear(); });
      await b.waitForFunction(() => !window.stays && document.querySelector('#loading .fail'));
      assert.equal(await b.evaluate(() => localStorage.getItem('signalzero.exam.v1')), null);
      await b.close();
    });
    await check('without WebGL 2 a playtest offers no course', async () => {
      for (const q of ['?playtest', '?lesson=1']) { const p = await open(q); assert.equal(await p.locator('text=Open the exam course').count(), 0, q); await p.close(); }
    });
    await ctx.close();
    return errors;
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
    const top = sel => p.evaluate(s => Math.round(document.querySelector(s).getBoundingClientRect().top), sel);
    const bar = () => p.evaluate(() => Math.round(document.querySelector('.ex .x-view').getBoundingClientRect().top));
    const show = (view, args) => p.evaluate(([v, a]) => { const e = window.__SZ__.exam(); e.drop(); e.open(v, a); }, [view, args || {}]);
    await check('phone: the next step stands on the first screen, a jump lands on its section, a new question begins at its top', async () => {
      await show('record');
      const next = await p.evaluate(() => { const r = document.querySelector('.x-next .btn').getBoundingClientRect(); return r.bottom; });
      assert.ok(next < 844, `the button of the next step ends at ${next} of 844`);
      for (const [obj, sec] of [['1.4', 'l4'], ['5.5', 'wire']]) {
        await show('manual', { objective: obj, section: sec });
        const at = await top(`#s-${sec}`) - await bar();
        assert.ok(at >= 0 && at < 250, `${obj} ${sec} stands ${at} px below the bar`);
      }
      await p.evaluate(paper => { const e = window.__SZ__.exam(); e.st.running = { paper, answers: {}, flags: [], times: {}, used: 0, breaks: 0, i: paper.list.length - 4 }; e.show('paper', { run: true }); }, buildPaper(emptyExam(), course, { kind: 'short', seed: 3, now: Date.now() }));
      for (let i = 0; i < 3; i++) {
        await p.waitForSelector('.x-pfoot .btn.primary');
        await p.locator('.x-pfoot .btn.primary').scrollIntoViewIfNeeded();
        await p.tap('.x-pfoot .btn.primary');
        await p.waitForTimeout(80);
        const [q, under] = [await top('.x-main > *'), await p.evaluate(() => Math.round(document.querySelector('.x-ptop').getBoundingClientRect().bottom))];
        assert.ok(q >= under - 1, `the question begins at ${q}, the bar ends at ${under}`);
      }
      await p.evaluate(() => { window.__SZ__.exam().st.running = null; });
    });
    await check('phone and tablet: what a practical shows stands above the button that checks the work', async () => {
      for (const width of [390, 820]) {
        await p.setViewportSize({ width, height: 1100 });
        const wrong = [];
        for (const d of course.practicals()) {
          await show('practical', { id: d.id, seed: 5 });
          const [last, button] = await p.evaluate(() => { const e = [...document.querySelectorAll('.ex .x-exh')], b = document.querySelector('.ex .x-act'); return [e.length ? Math.max(...e.map(x => x.getBoundingClientRect().top)) : -Infinity, b.getBoundingClientRect().top]; });
          if (last > button) wrong.push(d.id);
        }
        assert.deepEqual(wrong, [], `${width} px`);
      }
    });
    return u.errors;
  },

  /** Everything outside the course, on the narrowest phone. */
  async screens(check) {
    const u = await player({ width: 320, height: 568 }, { isMobile: true, hasTouch: true });
    const p = await u.tab('&desk');
    await p.evaluate(() => {
      document.head.append(Object.assign(document.createElement('style'), { textContent: '*,*:before,*:after{animation:none!important;transition:none!important}' }));
      window.__SZ__.app.settings.unlockAll = true;
      window.bare = () => document.querySelectorAll('#ui > .overlay').forEach(o => o.remove());
      window.unfold = () => document.querySelectorAll('#ui details').forEach(d => { d.open = true; });
      window.shift = i => { const a = window.__SZ__.app; a.clearDesk(); a.replayMission(i); };
      const wide = '.tabs,.map-svg,.bn-labels,.fd-grid,.term,.capture'; // tabs, drawings, tables and printouts: they are meant to slide
      window.look = at => {
        const bad = [], known = new Map();
        const slides = e => { if (!e || e.id === 'ui') return false; if (!known.has(e)) known.set(e, (/auto|scroll/.test(getComputedStyle(e).overflowX) && e.matches(wide)) || slides(e.parentElement)); return known.get(e); };
        for (const e of document.querySelectorAll('#ui *')) {
          if (e.ownerSVGElement || e.tagName === 'OPTION' || e.closest('.logo')) continue; // the lines of the name run out of the picture
          const r = e.getBoundingClientRect();
          if (!r.width || !r.height || getComputedStyle(e).visibility === 'hidden') continue;
          const add = what => bad.push(`${at}: ${what} ${e.tagName.toLowerCase()}.${e.getAttribute('class') || ''} "${e.textContent.trim().slice(0, 40)}"`);
          if (e.clientWidth && e.scrollWidth > e.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(e).overflowX) && !slides(e)) add('slides sideways:');
          else if ((r.right > innerWidth + 1 || r.left < -1) && !slides(e.parentElement)) add('outside:');
          if (window.small(e)) add('letters below 16 px:');
        }
        return bad;
      };
    });
    await p.evaluate(`window.small = ${SMALL}; 0`); // the 0: a function as the result would be called
    let seen = 0;
    /** Opens one place after the other: `one` runs in the page and says what it saw there. */
    const all = async (list, one) => {
      const bad = [];
      for (let i = 0; i < list.length; i += 8) {
        const got = await p.evaluate(`(list => { let n = 0; const look = at => { n++; return window.look(at); }, a = window.__SZ__.app; return { bad: list.flatMap(${one}), n }; })(${JSON.stringify(list.slice(i, i + 8))})`);
        bad.push(...got.bad); seen += got.n;
      }
      return bad;
    };
    const incidents = MISSIONS.map((m, i) => i);
    await check('a narrow phone: menus, briefings, desk and map of every incident fit', async () => {
      assert.deepEqual(await all(['openMissionSelect', 'openChallengeSetup', 'openSkills', 'openSettings', 'openAbout', 'openGuide', 'openCallDesk'], card => { a.quitToTitle(); window.bare(); a.hideTitle(); a[card](); window.unfold(); return look(card); }), []);
      assert.deepEqual(await all(incidents, i => {
        window.shift(i); window.unfold();
        const bad = look(`briefing ${i + 1}`);
        window.bare();
        for (const b of document.querySelectorAll('.dk-tabs button')) { b.click(); bad.push(...look(`incident ${i + 1}, ${b.textContent}`)); }
        a.openMenu(); bad.push(...look(`menu ${i + 1}`)); a.clearDesk();
        a.openMap(); bad.push(...look(`map ${i + 1}`));
        return bad;
      }), []);
      // the check sees a fault when there is one
      const found = await p.evaluate(() => { window.bare(); const page = document.createElement('div'); page.style.cssText = 'width:300px;overflow:auto'; page.innerHTML = `<p>${'x'.repeat(200)}</p><p style="width:400px">x</p>`; document.querySelector('#ui').append(page); const n = window.look('test').length; page.remove(); return n; });
      assert.equal(found, 2, 'a page that slides sideways and a line that stands outside are noticed');
    });
    await check('a narrow phone: every console, panel and service page fits', async () => {
      for (const i of [3, 13, 25, 33, 38, 45, 52, 58, 63, 69]) {
        const stations = await p.evaluate(k => { window.shift(k); window.bare(); return [...new Set([...document.querySelectorAll('[data-station]')].map(e => e.dataset.station))]; }, i);
        assert.ok(stations.length > 10, `${stations.length} stations`);
        assert.deepEqual(await all(stations.map(s => [i, s]), ([k, s]) => {
          window.shift(k); window.bare(); window.__SZ__.open(s);
          const bad = look(`incident ${k + 1}, ${s}`);
          for (const b of document.querySelectorAll('#ui > .overlay [role=tab]')) { b.click(); bad.push(...look(`incident ${k + 1}, ${s}, ${b.textContent}`)); }
          return bad;
        }), []);
      }
    });
    await check('a narrow phone: every call and every step of the lessons fits', async () => {
      const calls = await p.evaluate(() => { const a = window.__SZ__.app, out = []; a.quitToTitle(); for (let f = 0; f < 7; f++) { window.bare(); a.hideTitle(); a.openCallDesk(); document.querySelectorAll('.seg[aria-label="Call desk folders"] button')[f].click(); for (const e of document.querySelectorAll('.mtile[data-case]')) out.push([f, e.dataset.case]); } return out; });
      assert.equal(calls.length, 48);
      assert.deepEqual(await all(calls, ([f, id]) => { window.bare(); a.hideTitle(); a.openCallDesk(); document.querySelectorAll('.seg[aria-label="Call desk folders"] button')[f].click(); document.querySelector(`.mtile[data-case="${id}"]`).click(); window.unfold(); return look(id); }), []);
      for (const { id } of LESSONS) {
        const steps = await p.evaluate(l => { window.bare(); window.__SZ__.app.openLesson(l, { restart: true }); return window.__SZ__.bench().lesson.steps.length; }, id);
        assert.deepEqual(await all(Array.from({ length: steps + 1 }, (_, k) => [id, k]), ([l, k]) => { const b = window.__SZ__.bench(); b.run.enter(k); b.renderAll(); window.unfold(); return look(`${l} step ${k + 1}`); }), []);
      }
    });
    await check('a narrow phone: every field job, practice plan and practice set fits', async () => {
      await p.evaluate(() => { const a = window.__SZ__.app; a.quitToTitle(); window.bare(); a.openField(); });
      const jobs = await p.evaluate(() => { const out = []; for (const b of document.querySelectorAll('.fd-rail button')) { b.click(); for (const e of document.querySelectorAll('.fd-entry')) out.push(e.dataset.field); } return [...new Set(out)]; });
      assert.ok(jobs.length > 100, `${jobs.length} jobs`);
      const topics = [...new Set(course.all().map(i => course.objectiveOf(i)))];
      assert.deepEqual(await all([...jobs, 'route', 'plan', ...topics.map(o => 'plan-' + o)], id => {
        a.fieldDesk?.exit(); a.openField(id); window.unfold();
        const bad = look(id);
        if (a.fieldDesk.m) { a.fieldDesk.start(false); window.unfold(); bad.push(...look(`${id}, at work`)); }
        return bad;
      }), []);
      await p.evaluate(() => window.__SZ__.app.fieldDesk?.exit());
      assert.deepEqual(await all(topics, o => { window.bare(); a.hideTitle(); a.openPracticeSet(o); window.unfold(); return look(`practice set ${o}`); }), []);
      assert.ok(seen > 1500, `${seen} screens looked at`);
    });
    return u.errors;
  },

  async fit(check) {
    const errors = [];
    // Runs in the page: every element of the course that stands outside the screen or is cut off, and every page that
    // slides sideways. Consoles, drawings and wide tables may slide: they say so themselves.
    const look = at => {
      const down = '.ex,.x-view,.x-manual,.x-mid,.x-pane,.x-pbody,.x-job,.x-ev', known = new Map(), bad = [];
      const slides = e => {
        if (!e || e.matches('.ex')) return false;
        if (!known.has(e)) known.set(e, (/auto|scroll/.test(getComputedStyle(e).overflowX) && !e.matches(down)) || slides(e.parentElement));
        return known.get(e);
      };
      const add = (what, e) => bad.push(`${at}: ${what} ${e.tagName.toLowerCase()}.${e.getAttribute('class') || ''} "${e.textContent.trim().slice(0, 40)}"`);
      for (const e of document.querySelectorAll(down)) if (e.clientWidth && e.scrollWidth > e.clientWidth + 1) add('slides sideways:', e);
      for (const e of document.querySelectorAll('.ex .x-view *')) {
        if (e.ownerSVGElement) continue;
        const r = e.getBoundingClientRect();
        if (!r.width || !r.height || slides(e.parentElement)) continue;
        if (r.right > innerWidth + 1 || r.left < -1) add('outside:', e);
        else if (/hidden|clip/.test(getComputedStyle(e).overflowX) && e.clientWidth > 2 && e.scrollWidth > e.clientWidth + 1) add('cut off:', e);
        if (window.small(e)) add('letters below 16 px:', e);
      }
      return bad;
    };
    for (const [what, width, height] of [['phone', 360, 640], ['tablet', 820, 1180]]) {
      const u = await player({ width, height }, { isMobile: true, hasTouch: true });
      const p = await u.tab();
      await p.tap('text=Open the course');
      await p.evaluate(`window.look = ${look}; window.small = ${SMALL}; 0`);
      const all = async (list, one) => { const bad = []; for (let i = 0; i < list.length; i += 100) bad.push(...await p.evaluate(`(list => list.flatMap(${one}))(${JSON.stringify(list.slice(i, i + 100))})`)); return bad; };
      await check(`${what}: everything the course can show fits the screen: all pages, questions, answers, drills and exercises`, async () => {
        await p.evaluate(() => { window.show = (v, a) => { const e = window.__SZ__.exam(); e.drop(); e.open(v, a); return e.view; }; });
        assert.deepEqual(await all([...new Set(course.all().map(i => course.objectiveOf(i)))], o => { window.show('manual', { objective: o }); for (const b of document.querySelectorAll('.ex .x-ask .btn, .ex .x-abbr')) b.click(); document.querySelector('.ex .x-letters').open = true; return window.look(`page ${o}`); }), []);
        assert.deepEqual(await all(course.all(), id => {
          const v = window.session?.session ? window.session : (window.session = window.show('practice', { ids: [id], start: true })), s = v.session;
          Object.assign(s, { queue: [{ id, turn: 1, seed: 7 }], i: 0, asked: new Set() }); s.load(); v.shown();
          const asked = window.look(id), it = s.cur.item, text = it.accept?.reduce((a, b) => (b.length > a.length ? b : a));
          s.answer(it.kind === 'one' ? it.options.findIndex(o => !o.ok) : it.kind === 'many' ? it.options.flatMap((o, i) => (o.ok ? [] : [i])) : it.kind === 'order' ? [...it.steps].reverse() : it.kind === 'match' ? Object.fromEntries(it.pairs.map(([l], i) => [l, it.pairs[(i + 1) % it.pairs.length][1]])) : text);
          v.shown();
          return [...asked, ...window.look(`${id}, answered`)];
        }), []);
        assert.deepEqual(await all(course.practicals().map(d => d.id), id => {
          window.show('practical', { id, seed: 5 });
          return [...window.look(id), ...[...document.querySelectorAll('.ex .x-tabs button')].flatMap(b => { b.click(); return window.look(`${id}, ${b.textContent}`); })];
        }), []);
        // the check sees a fault when there is one
        const seen = await p.evaluate(() => { window.show('manual', { objective: '1.1' }); const e = document.createElement('p'); e.textContent = 'x'.repeat(400); document.querySelector('.ex .x-sec, .ex .x-manual p').append(e); return window.look('test').length; });
        assert.ok(seen > 0, 'a line that is too long is not noticed');
      });
      errors.push(...u.errors);
      await u.ctx.close();
    }
    return errors;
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
    const opened = [];
    try {
      const errors = (await profiles.run(opened, () => GROUPS[n](check))).filter(e => !/GPU stall|swiftshader|GL Driver|AudioContext/i.test(e));
      results.push(errors.length ? `FAIL ${n}: errors on the page: ${[...new Set(errors)].slice(0, 3).join(' | ')}` : `PASS ${n}: no errors on the page`);
    } catch (e) { results.push(`FAIL ${n}: ${e.message}`); }
    finally {
      await Promise.all(opened.map(ctx => ctx.close()));
      console.log('Finished UI checks for ' + n);
    }
  }
}));
await browser.close();
server.close();
console.log(results.join('\n'));
console.log(`${results.filter(r => r.startsWith('PASS')).length} of ${results.length} passed in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
process.exit(results.every(r => r.startsWith('PASS')) ? 0 : 1);
