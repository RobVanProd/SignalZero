// Pictures of the exam course without starting the game: about two seconds for a page.
//   node scripts/exam-view.mjs manual 1.4 [section]      the page (or one section of it)
//   node scripts/exam-view.mjs figure tcp-handshake       one drawing, on paper and on glass
//   node scripts/exam-view.mjs question 1.4/rst           the question before and after the answer; gen/port:ssh is a drill
//   node scripts/exam-view.mjs practical subnet-plan      a practical, empty and after "Show me"
//   node scripts/exam-view.mjs record | practice | paper | words
// Options: --phone (390 x 844), --seed 7, --out <folder>. Prints the paths of the pictures.
import * as esbuild from 'esbuild';
import { chromium } from 'playwright';
import { mkdirSync, existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { pageStyles } from './build.mjs';
import { FILE, whereIs, drillIs } from './lib/exam-load.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const opt = (name, dflt) => { const i = argv.indexOf(`--${name}`); if (i < 0) return dflt; const v = argv[i + 1]; argv.splice(i, 2); return v; };
const flag = name => { const i = argv.indexOf(`--${name}`); if (i >= 0) argv.splice(i, 1); return i >= 0; };
const phone = flag('phone');
const asked = opt('seed', null), seed = Number(asked ?? 7);
const out = opt('out', join(tmpdir(), 'exam-view'));
const [what, name, part] = argv;
if (!what) { console.error('usage: node scripts/exam-view.mjs manual 1.4 | figure <name> | question <id> | practical <id> | record'); process.exit(2); }
mkdirSync(out, { recursive: true });

// Only the chapter that is asked for has to be in order; the others are left out unless the picture needs them all.
const target = what === 'manual' ? name : what === 'question' ? (/^gen\//.test(name) ? await drillIs(name) : /^\d/.test(name || '') ? name.split('/')[0] : null) : what === 'figure' || what === 'practical' ? whereIs(name) : null;
const others = { name: 'other-chapters', setup(b) {
  b.onLoad({ filter: FILE }, async a => {
    const [, folder, , d, n] = FILE.exec(a.path);
    if (!target || target === `${d}.${n}`) return null;
    const empty = { contents: `export default ${folder === 'content' ? `{ id: '${d}.${n}', manual: [], items: [], drills: [] }` : folder === 'figures' ? '{}' : '[]'};` };
    if (folder !== 'figures') return empty;
    try { await esbuild.transform(readFileSync(a.path, 'utf8')); return null; } catch { return empty; }
  });
} };
const js = (await esbuild.build({ plugins: [others], entryPoints: [join(root, 'scripts/lib/exam-preview.js')], bundle: true, format: 'iife', target: ['es2022'], write: false, define: { __BUILD_TIME__: '"preview"' } })).outputFiles[0].text;
const exe = process.env.CHROMIUM_PATH || ['/opt/pw-browsers/chromium'].find(existsSync);
const browser = await chromium.launch({ executablePath: exe });
const W = phone ? 390 : 1280;
const page = await browser.newPage({ viewport: { width: W, height: phone ? 844 : 820 }, hasTouch: phone, isMobile: phone });
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
await page.setContent(`<!doctype html><meta name="viewport" content="width=device-width"><style>${pageStyles()}</style><body><div id="ui"></div></body>`);
await page.addScriptTag({ content: js });
await page.evaluate(() => Promise.all([...document.fonts].map(f => f.load()))); // a letter that is not there yet has another width
const files = [];
const shot = async (label, clip) => { const f = join(out, `${label.replace(/[^\w.-]+/g, '-')}${phone ? '-phone' : ''}.png`); await page.screenshot({ path: f, ...(clip ? { clip } : {}) }); files.push(f); };
/** Everything a scrolling element holds, in pictures of at most 1500 lines each. */
async function long(label, sel) {
  const total = await page.evaluate(s => { const e = document.querySelector(s); return e.scrollHeight + e.getBoundingClientRect().top; }, sel);
  const high = Math.min(16000, Math.ceil(total)); // the browser draws no higher than that
  if (high < total) console.log(`cut at ${high} of ${Math.ceil(total)} pixels: ask for single sections to see the rest`);
  await page.setViewportSize({ width: W, height: high });
  const n = Math.ceil(high / 1500);
  for (let i = 0; i < n; i++) await shot(n > 1 ? `${label}-${i + 1}` : label, { x: 0, y: i * 1500, width: W, height: Math.min(1500, high - i * 1500) });
}
const fail = m => { console.error(m); process.exitCode = 1; };

if (what === 'manual') {
  await page.evaluate(([o, s]) => { examPreview.open('manual', { objective: o, section: s }); for (const b of document.querySelectorAll('.x-ask .btn')) b.click(); }, [name, part]);
  if (part) {
    const el = page.locator(`#s-${part}`);
    const box = await el.boundingBox();
    await page.setViewportSize({ width: W, height: Math.min(16000, Math.ceil(box.height) + 400) });
    await el.scrollIntoViewIfNeeded();
    const f = join(out, `manual-${name}-${part}${phone ? '-phone' : ''}.png`);
    await el.screenshot({ path: f });
    files.push(f);
  } else await long(`manual-${name}`, phone ? '.x-manual' : '.x-mid');
} else if (what === 'figure') {
  if (await page.evaluate(n => !!examPreview.bank.figures[n], name)) {
    await page.evaluate(n => examPreview.show({ fig: n }), name);
    const b = await page.locator('#pair').boundingBox();
    await page.setViewportSize({ width: 800, height: Math.ceil(b.height) });
    await shot(`figure-${name}`);
  } else fail(`no such figure: ${name}`);
} else if (what === 'question') {
  if (await page.evaluate(n => examPreview.bank.has(n), name)) {
    // --seed takes the number a player quotes ("gen/fit 123"): the same question comes back
    await page.evaluate(([n, s]) => { examPreview.open('practice', { ids: [n], start: true }); if (s === null) return; const { session } = screen0.view; session.queue[0].seed = s; session.load(); screen0.view.shown(); }, [name, asked === null ? null : seed]);
    await long(`question-${name}`, '.x-view');
    await page.evaluate(() => { const s = screen0.view.session; const it = s.cur.item; s.answer(it.kind === 'one' ? it.options.findIndex(o => !o.ok) : examPreview.solution(it)); screen0.view.shown(); });
    await long(`question-${name}-answered`, '.x-view');
  } else fail(`no such question: ${name}`);
} else if (what === 'practical') {
  if (await page.evaluate(n => !!examPreview.bank.practical(n), name)) {
    const grow = async label => { const hgt = await page.evaluate(() => Math.max(...['.x-job', '.x-ev', '.x-pane'].map(s => document.querySelector(s)).filter(Boolean).map(e => e.scrollHeight)) + 60); await page.setViewportSize({ width: phone ? W : 1360, height: Math.min(4500, Math.max(760, hgt)) }); await shot(label); };
    await page.evaluate(([n, s]) => examPreview.open('practical', { id: n, seed: s }), [name, seed]);
    await grow(`practical-${name}${asked ? `-seed${asked}` : ''}`);
    await page.evaluate(() => [...document.querySelectorAll('.x-act button')].find(b => /Show me/.test(b.textContent)).click());
    await grow(`practical-${name}${asked ? `-seed${asked}` : ''}-solved`);
  } else fail(`no such practical: ${name}`);
} else {
  await page.evaluate(v => examPreview.open(v, {}), what);
  await long(what, '.x-view');
}
await browser.close();
for (const f of files) console.log(f);
if (errors.length) fail(`errors on the page:\n${errors.join('\n')}`);
