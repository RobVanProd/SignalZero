// Draws docs/brand/social-card.jpg (1200 x 630), the picture that a link to the game shows: the title's own window,
// one district lit, the name, one sentence. Needs a build. Usage: npm run build && node scripts/social-card.mjs [out]
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.resolve(process.argv[2] || path.join(root, 'docs/brand/social-card.jpg'));
const html = fs.readFileSync(process.env.SZ_HTML || path.join(root, 'dist/signal-zero.html'));
const server = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); r.end(html); });
await new Promise(res => server.listen(0, res));
const exe = process.env.CHROMIUM_PATH || (fs.existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);
const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await p.goto(`http://localhost:${server.address().port}/?q=high`);
await p.waitForFunction(() => window.__SZ__ && !document.getElementById('loading'), null, { timeout: 120000 });
await p.evaluate(() => {
  const a = window.__SZ__.app;
  const city = Object.fromEntries(Object.keys(a.world.city.states).map(k => [k, k === 'clinic' ? 'ok' : 'down']));
  a.titleCity = city;
  a.world.city.setDistricts(city);
  a.world.city.settle();
  document.querySelector('#title .lede').textContent = 'A city hangs on its network, and tonight you are its only engineer. An unofficial training game for CompTIA Network+.';
  document.head.append(Object.assign(document.createElement('style'), { textContent: `
    #title{padding:44px 56px 40px!important;background:linear-gradient(0deg,rgba(6,13,24,.9),transparent 46%),linear-gradient(90deg,rgba(6,13,24,.72),transparent 70%)!important}
    #title .tt-act,#title .title-foot,#title .tt-top span:last-child{display:none!important}
    #title .tt-top{font-size:17px!important}
    #title header{display:flex;flex-direction:column;height:100%}
    #title header>div:nth-child(2){height:26px!important}
    #title .logo{font-size:226px!important}
    #title .lede{margin-top:auto!important;font-size:25px!important;line-height:1.4!important;max-width:25em!important}` }));
});
await p.waitForTimeout(5000);
await p.screenshot({ path: out, type: 'jpeg', quality: 86 });
await browser.close();
server.close();
console.log(`${path.relative(process.cwd(), out)}  ${(fs.statSync(out).size / 1024).toFixed(0)} KB`);
