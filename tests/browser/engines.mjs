// Firefox and WebKit, the engine of Safari, for the three browser suites. They are written for Playwright and Chromium;
// this file offers the part of Playwright's interface that they use, and nothing more.
//
//   SZ_ENGINE=firefox node tests/browser/ui.mjs [group ...]        (run.mjs and lesson.mjs take it too)
//   SZ_ENGINE=webkit  node tests/browser/ui.mjs [group ...]
//
// What it needs, none of which comes with npm install (Linux only):
//   firefox  FIREFOX_PATH, a current Firefox, and `npm install --no-save puppeteer-core`
//   webkit   WebKitWebDriver and the MiniBrowser of WebKitGTK (Ubuntu: webkit2gtk-driver); MINIBROWSER_PATH if it lies elsewhere
//   both     Xvfb, and a sound device for the check of the sound: `pulseaudio` with a null sink is enough
//
// WebKitGTK shares its engine with Safari, not its graphics driver, its sound or its touch input: a pass here is no
// test of an iPhone. Every context is a browser of its own, with its own profile. Its pages come through a small server,
// which puts the init scripts and an error reporter into them, because the drivers used here can do neither.
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';

const ENGINE = process.env.SZ_ENGINE;
if (!/^(firefox|webkit)$/.test(ENGINE)) throw new Error('SZ_ENGINE is firefox or webkit');
const SLOW = 3; // the suites' time limits were set for Chromium; here every page has a browser and a driver of its own
const sleep = ms => new Promise(r => setTimeout(r, ms));
const scratch = name => mkdtempSync(path.join(tmpdir(), `sz-${name}-`));
const freePort = () => new Promise(r => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => r(port)); }); });

let xvfb = null, displayName = null;
/** A screen that nobody sees: both engines refuse real pointer and keyboard input without a window. */
function display() {
  displayName ||= new Promise((resolve, reject) => {
    xvfb = spawn('Xvfb', ['-displayfd', '3', '-screen', '0', '1700x1300x24', '+extension', 'GLX', '-nolisten', 'tcp'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe'] });
    xvfb.on('error', reject);
    xvfb.stdio[3].once('data', d => resolve(`:${String(d).trim()}`));
  });
  return displayName;
}

// ---------------------------------------------------------------- inside the page: selectors, visibility, where to click

const PAGE = `(() => {
  const norm = s => (s || '').replace(/\\s+/g, ' ').trim(), low = s => norm(s).toLowerCase();
  const textOf = e => (e.tagName === 'INPUT' && /^(submit|button)$/.test(e.type) ? e.value
    : /^(SCRIPT|STYLE|NOSCRIPT|HEAD|TITLE)$/.test(e.tagName) ? ''
    : e.querySelector('script,style,noscript') ? [...e.childNodes].map(n => (n.nodeType === 3 ? n.data : n.nodeType === 1 ? textOf(n) : '')).join('')
    : e.textContent);
  const smallest = (root, test) => [root, ...root.querySelectorAll('*')].filter(e => e.nodeType === 1 && test(textOf(e)) && ![...e.children].some(c => test(textOf(c))));
  const tester = a => {
    let m;
    if ((m = /^\\/(.*)\\/([a-z]*)$/.exec(a))) { const r = new RegExp(m[1], m[2]); return t => r.test(norm(t)); }
    if ((m = /^"([\\s\\S]*)"$/.exec(a))) return t => norm(t) === norm(m[1]);
    const w = low(a);
    return t => low(t).includes(w);
  };
  /** A text that was asked for: { re, flags }, { is } or { in }. */
  const wanted = w => (w.re !== undefined ? t => new RegExp(w.re, w.flags).test(norm(t)) : w.is !== undefined ? t => norm(t) === norm(w.is) : t => low(t).includes(low(w.in)));
  /** Inside a <details> that is closed: such an element keeps its size, but nobody sees it. */
  const folded = e => { for (let d = e; (d = d.parentElement?.closest('details:not([open])'));) if (!d.querySelector(':scope > summary')?.contains(e)) return true; return false; };
  // What a screen reader calls a control: as much of the rules as the controls of this game need.
  const silent = e => !e.getClientRects().length || getComputedStyle(e).visibility === 'hidden' || !!e.closest('[aria-hidden=true]') || folded(e);
  const content = e => [...e.childNodes].map(n => {
    if (n.nodeType === 3) return n.data;
    if (n.nodeType !== 1 || n.getAttribute('aria-hidden') === 'true') return '';
    const { display } = getComputedStyle(n), gap = display === 'inline' ? '' : ' ';
    return display === 'none' ? '' : gap + (n.getAttribute('aria-label') || content(n)) + gap;
  }).join('');
  const labels = e => [e.getAttribute('aria-label'), ...(e.getAttribute('aria-labelledby') || '').split(/\\s+/).map(i => i && document.getElementById(i)?.textContent), ...[...(e.labels || [])].map(textOf)].filter(Boolean);
  const nameOf = e => labels(e)[0] || norm(content(e)) || e.title || e.placeholder || '';
  const ROLES = { button: 'button:not([role]), [role=button], input[type=button]:not([role])', tab: '[role=tab]', searchbox: 'input[type=search]:not([role]), [role=searchbox]' };
  const PSEUDO = /:(has-text|text-is|text)\\("((?:[^"\\\\]|\\\\.)*)"\\)/;
  const css = (root, str) => {
    const eye = str.indexOf(':visible');
    if (eye >= 0) {
      const found = css(root, str.slice(0, eye)).filter(visible), post = str.slice(eye + 8).trim();
      return post ? [...new Set(found.flatMap(e => css(e, post)))] : found;
    }
    const m = PSEUDO.exec(str);
    if (!m) return [...root.querySelectorAll(str)];
    const pre = str.slice(0, m.index), post = str.slice(m.index + m[0].length), arg = m[2].replace(/\\\\(.)/g, '$1'), w = low(arg);
    let found = [...root.querySelectorAll(pre.trim() === '' ? '*' : /\\s$/.test(pre) ? pre + '*' : pre)];
    if (m[1] === 'has-text') found = found.filter(e => low(textOf(e)).includes(w));
    else {
      const t = m[1] === 'text' ? x => low(x).includes(w) : x => norm(x) === norm(arg);
      found = found.filter(e => t(textOf(e)) && ![...e.children].some(c => t(textOf(c))));
    }
    if (!post) return found;
    if (/^\\s/.test(post)) return [...new Set(found.flatMap(e => css(e, post.trim())))];
    const cut = post.search(/\\s/), own = cut < 0 ? post : post.slice(0, cut), more = cut < 0 ? '' : post.slice(cut).trim();
    found = found.filter(e => e.matches(own));
    return more ? found.flatMap(e => css(e, more)) : found;
  };
  const find = steps => {
    let at = [document];
    for (const s of steps) {
      const within = sel => [...new Set(at.flatMap(r => [...r.querySelectorAll(sel)]))];
      if (s.role) {
        if (!ROLES[s.role]) throw new Error('engines.mjs does not know the role ' + s.role);
        at = within(ROLES[s.role]).filter(e => !silent(e) && (!s.name || wanted(s.name)(nameOf(e))));
      } else if (s.label) at = within('input, select, textarea, button, [aria-label], [aria-labelledby]').filter(e => labels(e).some(wanted(s.label)));
      else if (s.text) at = [...new Set(at.flatMap(r => smallest(r === document ? document.documentElement : r, wanted(s.text))))];
      else if (s.has) at = at.filter(e => wanted(s.has)(textOf(e)));
      else if (s === 'visible=true') at = at.filter(visible);
      else if (s.startsWith('nth=')) { const n = +s.slice(4); at = at.slice(n, n < 0 ? (n + 1 || undefined) : n + 1); }
      else if (s.startsWith('text=')) { const t = tester(s.slice(5)); at = [...new Set(at.flatMap(r => smallest(r === document ? document.documentElement : r, t)))]; }
      else at = [...new Set(at.flatMap(r => css(r, s)))];
    }
    return at;
  };
  const visible = e => { const r = e.getBoundingClientRect(); return e.isConnected && r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden' && !folded(e); };
  const hitpoint = e => {
    if (!visible(e)) return { no: 'not visible' };
    if (e.disabled || e.closest('button:disabled, fieldset:disabled')) return { no: 'disabled' };
    const inside = () => {
      for (const r of e.getClientRects()) {
        if (r.width < 1 || r.height < 1) continue;
        const x = Math.round(r.left + r.width / 2), y = Math.round(r.top + r.height / 2);
        if (x >= 0 && y >= 0 && x < innerWidth && y < innerHeight) return { x, y };
      }
      return null;
    };
    const show = () => e.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
    let p = inside();
    if (!p) { show(); p = inside(); }
    if (!p) return { no: 'outside of the window' };
    const hits = top => top && (top === e || e.contains(top) || (top.contains(e) && getComputedStyle(e).pointerEvents === 'none') || e.closest('label')?.contains(top));
    const top = document.elementFromPoint(p.x, p.y);
    if (hits(top)) return p;
    show();
    const again = inside();
    return again && hits(document.elementFromPoint(again.x, again.y)) ? again : { no: 'covered by ' + (top ? top.tagName + '.' + top.className : 'nothing') };
  };
  return { find, visible, hitpoint };
})()`;

/** Reports errors of page number n to the context's server. */
const reporter = n => `<script>(() => {
  const send = (k, t) => { try { navigator.sendBeacon('/__err', JSON.stringify({ k, n: ${n}, t: String(t).slice(0, 3000) })); } catch {} };
  const say = e => (e && e.stack ? e.message + '\\n' + e.stack : String(e));
  addEventListener('error', e => { if (e.message !== undefined) send('pageerror', e.error ? say(e.error) : e.message); });
  addEventListener('unhandledrejection', e => send('pageerror', say(e.reason)));
  for (const k of ['error', 'warn']) { const o = console[k]; console[k] = (...a) => { send(k, a.map(x => x?.stack || String(x)).join(' ')); o.apply(console, a); }; }
})()</script>`;

// ---------------------------------------------------------------- the two drivers: each opens windows that can be
// addressed, evaluated in, typed into, pointed at, resized and photographed

const KEYS = { Space: ' ', KeyM: 'm' };

async function firefox(o) {
  const { default: puppeteer } = await import('puppeteer-core').catch(() => { throw new Error('puppeteer-core is missing: npm install --no-save puppeteer-core'); });
  const width = o.viewport?.width || 1280, height = o.viewport?.height || 720, home = scratch('firefox');
  const pointer = o.hasTouch ? 1 : 6; // coarse, or fine with hover
  const b = await puppeteer.launch({
    browser: 'firefox', executablePath: process.env.FIREFOX_PATH || 'firefox', headless: true, protocolTimeout: 900000,
    env: { ...process.env, DISPLAY: await display(), LIBGL_ALWAYS_SOFTWARE: '1', HOME: home },
    args: [`--width=${Math.max(width, 500)}`, `--height=${height + 90}`],
    extraPrefsFirefox: {
      'webgl.force-enabled': true, 'gfx.webrender.software': true, 'network.proxy.type': 0,
      'ui.prefersReducedMotion': o.reducedMotion === 'reduce' ? 1 : 0, 'ui.primaryPointerCapabilities': pointer, 'ui.allPointerCapabilities': pointer,
      ...(o.hasTouch && { 'dom.w3c_touch_events.enabled': 1 }),
    },
  });
  let front = null; // with two windows open none is switched to: the suites say themselves when somebody looks at the other tab
  return {
    async open() {
      const p = await b.newPage({ type: 'window' }); // the window Firefox starts with never counts as active: no button in it reacts to a key
      front = p;
      const act = f => async (...a) => { if (front === null) { await p.bringToFront(); front = p; } return f(...a); };
      await p.setViewport({ width, height });
      await p.bringToFront();
      return {
        goto: u => p.goto(u, { waitUntil: 'load', timeout: 180000 }), reload: () => p.reload({ waitUntil: 'load', timeout: 180000 }), eval: src => p.evaluate(src),
        press: act(async k => {
          const held = k.split('+'), last = held.pop();
          for (const m of held) await p.keyboard.down(m);
          await p.keyboard.press(KEYS[last] || last);
          for (const m of held.reverse()) await p.keyboard.up(m);
        }),
        down: act(k => p.keyboard.down(KEYS[k] || k)), up: act(k => p.keyboard.up(KEYS[k] || k)), text: act(t => p.keyboard.type(t)),
        move: act((x, y) => p.mouse.move(x, y)), mdown: act(() => p.mouse.down()), mup: act(() => p.mouse.up()), tap: act((x, y) => p.touchscreen.tap(x, y)),
        shot: async () => Buffer.from(await p.screenshot()), size: (w, h) => p.setViewport({ width: w, height: h }),
        front: async () => { await p.bringToFront(); front = p; }, close: async () => { if (front === p) front = null; await p.close(); },
      };
    },
    async close() { await b.close(); rmSync(home, { recursive: true, force: true }); },
  };
}

const WEBDRIVER_KEYS = { Enter: '\uE007', Escape: '\uE00C', Tab: '\uE004', ArrowDown: '\uE015', ArrowUp: '\uE013', ArrowLeft: '\uE012', ArrowRight: '\uE014', Backspace: '\uE003', Shift: '\uE008', Control: '\uE009', Alt: '\uE00A', PageDown: '\uE00F', PageUp: '\uE00E', Home: '\uE011', End: '\uE010', Delete: '\uE017' };

async function webkit(o) {
  const width = o.viewport?.width || 1280, height = o.viewport?.height || 720, port = await freePort(), conf = scratch('webkit');
  mkdirSync(`${conf}/gtk-3.0`);
  writeFileSync(`${conf}/gtk-3.0/settings.ini`, `[Settings]\ngtk-enable-animations=${o.reducedMotion === 'reduce' ? 0 : 1}\n`); // this is where prefers-reduced-motion comes from
  writeFileSync(`${conf}/gtk-3.0/gtk.css`, '* { min-width: 0; min-height: 0; padding: 0; margin: 0; border-width: 0; }\n'); // no window is narrower than its toolbar: this one would stop at 447 px
  const direct = { no_proxy: '*', NO_PROXY: '*', http_proxy: '', https_proxy: '', HTTP_PROXY: '', HTTPS_PROXY: '' };
  const driver = spawn('WebKitWebDriver', [`--port=${port}`], { stdio: 'ignore', env: { ...process.env, ...direct, DISPLAY: await display(), LIBGL_ALWAYS_SOFTWARE: '1', WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS: '1', XDG_CONFIG_HOME: conf, NO_AT_BRIDGE: '1' } });
  const died = new Promise((_, no) => driver.on('error', e => no(new Error(`WebKitWebDriver: ${e.message}`))));
  await Promise.race([sleep(700), died]);
  const ask = async (method, at, body) => {
    const r = await fetch(`http://127.0.0.1:${port}${at}`, { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    const { value } = await r.json().catch(() => ({}));
    if (value?.error) throw new Error(`webdriver ${at.split('/').slice(3).join('/')}: ${value.error}: ${value.message}`);
    return value;
  };
  const binary = process.env.MINIBROWSER_PATH || '/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1/MiniBrowser';
  const { sessionId } = await ask('POST', '/session', { capabilities: { alwaysMatch: { 'webkitgtk:browserOptions': { binary, args: ['--automation'] } } } }), S = `/session/${sessionId}`;
  await ask('POST', `${S}/timeouts`, { script: 900000, pageLoad: 300000, implicit: 0 });
  let spare = await ask('GET', `${S}/window`), current = spare, chain = Promise.resolve();
  const newWindow = async () => (await ask('POST', `${S}/window/new`, { type: 'window' })).handle;
  return {
    async open() {
      const me = spare || await newWindow();
      spare = null;
      // one command after the other, each in its own window
      const on = f => { const r = chain.then(async () => { if (current !== me) { await ask('POST', `${S}/window`, { handle: me }); current = me; } return f(); }); chain = r.catch(() => {}); return r; };
      const actions = a => on(() => ask('POST', `${S}/actions`, { actions: [a] }));
      const keys = list => actions({ type: 'key', id: 'k', actions: list });
      const mouse = a => actions({ type: 'pointer', id: 'mouse', parameters: { pointerType: 'mouse' }, actions: [a] });
      const val = k => WEBDRIVER_KEYS[k] || KEYS[k] || k, down = value => ({ type: 'keyDown', value }), up = value => ({ type: 'keyUp', value });
      const size = (w, h) => on(async () => {
        let ww = w, wh = h + 90, iw, ih;
        for (let i = 0; i < 4; i++) { // the window has a bar of unknown height: measure what is left for the page, and correct
          await ask('POST', `${S}/window/rect`, { width: Math.max(1, ww), height: Math.max(1, wh) });
          await sleep(250);
          [iw, ih] = await ask('POST', `${S}/execute/sync`, { script: 'return [innerWidth, innerHeight]', args: [] });
          if (iw === w && ih === h) return;
          ww += w - iw; wh += h - ih;
        }
        throw new Error(`the window does not get ${w} by ${h} but ${iw} by ${ih}`); // never test another size than the one asked for
      });
      await size(width, height);
      return {
        goto: u => on(() => ask('POST', `${S}/url`, { url: u })), reload: () => on(() => ask('POST', `${S}/refresh`, {})),
        eval: src => on(async () => {
          const r = await ask('POST', `${S}/execute/async`, { args: [src], script: `const cb = arguments[arguments.length - 1]; Promise.resolve().then(() => (0, eval)(arguments[0])).then(v => cb({ v }), e => cb({ e: String(e?.message || e) + '\\n' + (e?.stack || '') }));` });
          if (r?.e) throw new Error(r.e);
          return r?.v;
        }),
        press: k => { const all = k.split('+').map(val); return keys([...all.map(down), ...all.reverse().map(up)]); },
        down: k => keys([down(val(k))]), up: k => keys([up(val(k))]), text: t => keys([...t].flatMap(c => [down(c), up(c)])),
        move: (x, y) => mouse({ type: 'pointerMove', duration: 0, x: Math.round(x), y: Math.round(y) }), mdown: () => mouse({ type: 'pointerDown', button: 0 }), mup: () => mouse({ type: 'pointerUp', button: 0 }),
        tap: null, shot: () => on(async () => Buffer.from(await ask('GET', `${S}/screenshot`), 'base64')), size, front: () => on(async () => {}),
        close: () => on(async () => { // a session ends with its last window: open the next one first
          if ((await ask('GET', `${S}/window/handles`)).length < 2) spare = await newWindow();
          await ask('DELETE', `${S}/window`);
          current = null;
        }),
      };
    },
    async close() { await ask('DELETE', S).catch(() => {}); driver.kill(); rmSync(conf, { recursive: true, force: true }); },
  };
}

// ---------------------------------------------------------------- Playwright's side

/** Code for the page: a function with its argument, or a text whose last value counts. The answer travels as JSON. */
const code = (f, arg) => {
  const call = typeof f === 'function' ? `(${f})(${arg === undefined ? 'undefined' : JSON.stringify(arg)})`
    : `(() => { const v = (0, eval)(${JSON.stringify(f)}); return typeof v === 'function' ? v(${JSON.stringify(arg ?? null)}) : v; })()`;
  return `(async () => { const v = await ${call}; return JSON.stringify(v === undefined ? {} : { v }); })()`;
};
const steps = sel => (Array.isArray(sel) ? sel : sel.split(/\s*>>\s*/));
const wanted = (t, exact) => (t instanceof RegExp ? { re: t.source, flags: t.flags } : exact ? { is: t } : { in: t });
const hasText = o => (o?.hasText === undefined ? [] : [{ has: wanted(o.hasText) }]);
/** A selector for a message. */
const named = sel => (Array.isArray(sel) ? sel.map(s => (typeof s === 'string' ? s : JSON.stringify(s))).join(' >> ') : sel);
const GONE = /navigat|destroyed|context|no such|detached|closed|unload|Cannot find|discarded/i; // the page is just changing: ask again

class Page {
  constructor(ctx, driver) {
    Object.assign(this, { ctx, d: driver, listeners: {}, ms: ctx.ms });
    this.keyboard = { press: k => driver.press(k), down: k => driver.down(k), up: k => driver.up(k), type: t => driver.text(t) };
    this.mouse = { move: (x, y) => driver.move(x, y), down: () => driver.mdown(), up: () => driver.mup(), click: async (x, y) => { await driver.move(x, y); await driver.mdown(); await driver.mup(); } };
  }
  on(k, f) { (this.listeners[k] ||= []).push(f); return this; }
  emit(k, v) { for (const f of this.listeners[k] || []) f(v); }
  context() { return this.ctx; }
  setDefaultTimeout(ms) { this.ms = ms * SLOW; }
  async goto(u) {
    const url = new URL(u);
    Object.assign(this.ctx, { loading: this, origin: url.origin, fulfil: this.fulfil || null });
    await this.d.goto(`http://localhost:${this.ctx.port}${url.pathname}${url.search}`);
    this.ctx.fulfil = null;
  }
  reload() { this.ctx.loading = this; return this.d.reload(); }
  async route(_, f) { this.fulfil = f; }
  async evaluate(f, arg) { return JSON.parse(await this.d.eval(code(f, arg))).v; }
  waitForTimeout(ms) { return sleep(ms); }
  setViewportSize({ width, height }) { return this.d.size(width, height); }
  async screenshot({ path: file } = {}) { const b = await this.d.shot(); if (file) writeFileSync(file, b); return b; }
  bringToFront() { return this.d.front(); }
  close() { return this.d.close(); }
  /** Runs `body` in the page with els (all elements the selector finds), e (the first), P (the helpers) and arg. */
  async inPage(sel, body, arg) {
    return JSON.parse(await this.d.eval(`(async () => { const P = window.__pw ||= ${PAGE}; const els = P.find(${JSON.stringify(steps(sel))}), e = els[0], arg = ${JSON.stringify(arg ?? null)}; const v = await (async () => { ${body} })(); return JSON.stringify(v === undefined ? {} : { v }); })()`)).v;
  }
  async until(what, f, ms) {
    const t0 = Date.now(), limit = ms ? ms * SLOW : this.ms;
    for (let last; ;) {
      try { const v = await f(); if (v && !v.no) return v; last = v?.no; } catch (e) { if (!GONE.test(e.message)) throw e; last = e.message; }
      if (Date.now() - t0 > limit) throw new Error(`timeout ${limit} ms: ${what}${last ? ` (${last})` : ''}`);
      await sleep(60);
    }
  }
  waitForFunction(f, arg, { timeout } = {}) { return this.until(`waitForFunction ${String(f).slice(0, 160)}`, () => this.evaluate(f, arg), timeout); }
  waitForSelector(sel, { state = 'visible', timeout } = {}) {
    const test = { attached: 'return !!e', visible: 'return !!e && P.visible(e)', hidden: 'return !e || !P.visible(e)', detached: 'return !e' }[state];
    return this.until(`waitForSelector ${named(sel)} ${state}`, () => this.inPage(sel, test), timeout);
  }
  async waitForNavigation() { await this.evaluate(() => { window.__old = 1; }); await this.until('waitForNavigation', () => this.evaluate(() => !window.__old && document.readyState === 'complete')); }
  /** Where a click on the element would hit it, once it lies still. */
  point(sel, ms) {
    return this.until(`click ${named(sel)}`, () => this.inPage(sel, `
      if (!e) return { no: 'nothing found' };
      const at = P.hitpoint(e), box = () => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].join(); }, was = box();
      if (at.no) return at;
      await new Promise(k => setTimeout(k, 50));
      return box() === was ? at : { no: 'moving' };`), ms);
  }
  async click(sel, { timeout } = {}) { const p = await this.point(sel, timeout); await this.mouse.click(p.x, p.y); }
  async tap(sel, o) { if (!this.d.tap) return this.click(sel, o); const p = await this.point(sel, o?.timeout); return this.d.tap(p.x, p.y); }
  async hover(sel) { const p = await this.point(sel); await this.d.move(p.x, p.y); }
  focus(sel) { return this.until(`focus ${named(sel)}`, () => this.inPage(sel, 'if (!e) return false; e.focus(); return true;')); }
  fill(sel, text) {
    return this.until(`fill ${named(sel)}`, () => this.inPage(sel, `
      if (!e || !P.visible(e) || e.disabled || e.readOnly) return { no: 'cannot be filled' };
      e.focus();
      Object.getOwnPropertyDescriptor((e.tagName === 'TEXTAREA' ? HTMLTextAreaElement : HTMLInputElement).prototype, 'value').set.call(e, arg);
      e.dispatchEvent(new InputEvent('input', { bubbles: true, data: arg, inputType: 'insertText' }));
      return true;`, text));
  }
  async press(sel, k) { await this.focus(sel); await this.d.press(k); }
  async type(sel, t) { await this.focus(sel); await this.d.text(t); }
  selectOption(sel, v) {
    return this.until(`selectOption ${named(sel)}`, () => this.inPage(sel, `
      if (!e) return false;
      if (arg.index !== undefined) e.selectedIndex = arg.index; else e.value = arg.value ?? arg;
      for (const k of ['input', 'change']) e.dispatchEvent(new Event(k, { bubbles: true }));
      return true;`, v));
  }
  async read(sel, what, arg) { return (await this.until(`${what} ${named(sel)}`, () => this.inPage(sel, `return e ? { t: ${what} } : null`, arg))).t; }
  textContent(sel) { return this.read(sel, 'e.textContent'); }
  innerText(sel) { return this.read(sel, 'e.innerText'); }
  inputValue(sel) { return this.read(sel, 'e.value'); }
  getAttribute(sel, a) { return this.read(sel, 'e.getAttribute(arg)', a); }
  isVisible(sel) { return this.inPage(sel, 'return !!e && P.visible(e)'); }
  async isHidden(sel) { return !await this.isVisible(sel); }
  isDisabled(sel) { return this.inPage(sel, 'return !!e && !!e.disabled'); }
  locator(sel, o) { return new Locator(this, []).locator(sel, o); }
  waitForURL(test) { return this.until('waitForURL', async () => test(new URL(await this.evaluate(() => (document.readyState === 'complete' ? location.href : 'about:blank'))))); }
}

class Locator {
  constructor(page, path) { this.p = page; this.s = path; }
  nth(i) { return new Locator(this.p, [...this.s, `nth=${i}`]); }
  first() { return this.nth(0); }
  last() { return this.nth(-1); }
  locator(sel, o) { return new Locator(this.p, [...this.s, ...steps(sel), ...hasText(o)]); }
  filter(o) { return new Locator(this.p, [...this.s, ...hasText(o)]); }
  getByRole(role, { name, exact } = {}) { return new Locator(this.p, [...this.s, { role, name: name === undefined ? null : wanted(name, exact) }]); }
  getByText(t, { exact } = {}) { return new Locator(this.p, [...this.s, { text: wanted(t, exact) }]); }
  getByLabel(t, { exact } = {}) { return new Locator(this.p, [...this.s, { label: wanted(t, exact) }]); }
  waitFor(o) { return this.p.waitForSelector(this.s, o); }
  async all() { return Array.from({ length: await this.count() }, (_, i) => this.nth(i)); }
  async evaluate(f, arg) { return (await this.p.until(`evaluate ${named(this.s)}`, () => this.p.inPage(this.s, `return e ? { r: await (${f})(e, arg) } : null`, arg))).r; }
  evaluateAll(f, arg) { return this.p.inPage(this.s, `return (${f})(els, arg)`, arg); }
  allInnerTexts() { return this.p.inPage(this.s, 'return els.map(x => x.innerText)'); }
  count() { return this.p.inPage(this.s, 'return els.length'); }
  allTextContents() { return this.p.inPage(this.s, 'return els.map(x => x.textContent)'); }
  boundingBox() { return this.p.inPage(this.s, 'if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height };'); }
  scrollIntoViewIfNeeded() {
    return this.p.inPage(this.s, `
      const r = e.getBoundingClientRect();
      if (r.top < 0 || r.bottom > innerHeight || r.left < 0 || r.right > innerWidth) e.scrollIntoView({ block: 'center', behavior: 'instant' });
      await new Promise(k => setTimeout(k, 60));`);
  }
}
for (const m of ['click', 'tap', 'hover', 'focus', 'fill', 'press', 'type', 'textContent', 'innerText', 'inputValue', 'getAttribute', 'isVisible', 'isHidden', 'isDisabled', 'selectOption', 'waitForSelector']) Locator.prototype[m] = function (...a) { return this.p[m](this.s, ...a); };

for (const m of ['getByRole', 'getByText', 'getByLabel']) Page.prototype[m] = function (...a) { return new Locator(this, [])[m](...a); };

/** WebKitGTK sees no touch screen: the page is told what a phone would answer. */
const asPhone = s => s.replace(/\(pointer: ?coarse\)/g, '(min-width: 0px)');

async function newContext(o = {}) {
  const ctx = { ms: 30000 * SLOW, pages: [], init: [], loading: null, origin: '', fulfil: null, setDefaultTimeout(ms) { ctx.ms = ms * SLOW; }, async addInitScript(f) { ctx.init.push(`<script>(${f})()</script>`); } };
  const server = http.createServer((q, r) => {
    if (q.url === '/__err') {
      let t = '';
      q.on('data', x => { t += x; }).on('end', () => {
        r.end();
        const { k, n, t: text } = JSON.parse(t), page = ctx.pages[n];
        if (k === 'pageerror') page?.emit('pageerror', Object.assign(new Error(text), { stack: text }));
        else page?.emit('console', { type: () => (k === 'warn' ? 'warning' : k), text: () => text });
      });
      return;
    }
    const send = (type, body) => {
      r.writeHead(200, { 'content-type': type || 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      if (!/html/.test(type || 'html')) { r.end(body); return; }
      const page = String(body).replace(/<head>/i, m => m + reporter(Math.max(0, ctx.pages.indexOf(ctx.loading))) + ctx.init.join(''));
      r.end(o.hasTouch && ENGINE === 'webkit' ? asPhone(page) : page);
    };
    if (ctx.fulfil) { ctx.fulfil({ fulfill: x => send(x.contentType, x.body), request: () => ({ url: () => q.url }) }); return; }
    http.get(ctx.origin + q.url, up => { const c = []; up.on('data', x => c.push(x)).on('end', () => send(up.headers['content-type'], Buffer.concat(c).toString('utf8'))); }).on('error', () => { r.writeHead(502); r.end(); });
  });
  await new Promise(res => server.listen(0, res));
  ctx.port = server.address().port;
  const driver = await (ENGINE === 'webkit' ? webkit : firefox)(o);
  ctx.newPage = async () => { const p = new Page(ctx, await driver.open()); ctx.pages.push(p); return p; };
  ctx.close = async () => { open.delete(ctx); await driver.close().catch(() => {}); server.closeAllConnections(); server.close(); };
  open.add(ctx);
  return ctx;
}
const open = new Set();

/** Takes the place of Playwright's `chromium`. Its launch options are Chromium's and are ignored. */
export const chromium = {
  async launch() {
    return {
      newContext, async newPage(o) { return (await newContext(o)).newPage(); },
      async close() { for (const c of [...open]) await c.close(); xvfb?.kill(); xvfb = displayName = null; },
    };
  },
};
process.on('exit', () => xvfb?.kill());
