// Takes the pictures of the README and of docs/EXAM_COURSE.md from a build, so that they can be taken again whenever
// the game changes.   npm run build && node scripts/screenshots.mjs [name …]
// Names: title day-title desk manual route intro handover field review lease clinic reading subnet survey window offers recovery noc console wireless
//        working-line packet translation quality tunnel commission plant access station audio market practice engineer debrief ticket-closed course mobile.
// Another build: SZ_HTML=<file>, another folder: OUT=<dir>
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bank } from '../src/exam/index.js';
import { EXAM_KEY, DAY } from '../src/game/exam.js';
import { Learner } from './exam-learner.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.resolve(process.env.OUT || path.join(root, 'docs/screenshots'));
const html = fs.readFileSync(process.env.SZ_HTML || path.join(root, 'dist/signal-zero.html'));
const server = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); r.end(html); });
await new Promise(res => server.listen(0, res));
const exe = process.env.CHROMIUM_PATH || (fs.existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);
const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

/** A fresh page. phone: a phone's size and touch. exam: the state of a course. at: what the page takes for the present. */
async function open({ phone, exam, at, flat, query = '?q=high' } = {}) {
  const ctx = await browser.newContext(phone ? { viewport: { width: 412, height: 860 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1366, height: 800 }, deviceScaleFactor: 1.5 });
  const p = await ctx.newPage();
  p.setDefaultTimeout(60000);
  if (flat) await p.addInitScript(()=>{
    const get=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='webgl2'?null:get.call(this,type,...args);};
  });
  if (at) await p.clock.setFixedTime(at);
  if (exam) await p.addInitScript(([k, v]) => localStorage.setItem(k, v), [EXAM_KEY, JSON.stringify(exam)]);
  await p.goto(`http://localhost:${server.address().port}/${query}`);
  if (flat) await p.waitForSelector('.day-home');
  else if (query.startsWith('?field')) await p.waitForSelector('.fd-inner');
  else await p.waitForFunction(() => window.__SZ__ && !document.getElementById('loading'), null, { timeout: 120000 });
  await p.evaluate(() => document.fonts.ready);
  return p;
}
const still = (p, name) => p.screenshot({ path: path.join(OUT, `${name}.jpg`), type: 'jpeg', quality: 78 });
/** Time passes in the network: nobody solves an incident in one second. */
const later = (p, seconds) => p.evaluate(n => { for (let i = 0; i < n; i++) window.__SZ__.app.eng.advance(1); }, seconds);
const type = async (p, ...lines) => { for (const l of lines) { await p.fill('.cmdline input', l); await p.press('.cmdline input', 'Enter'); } };
/** The first incident, past the lesson on the controls. */
async function incident(o) {
  const p = await open(o);
  await p.evaluate(() => { window.__SZ__.app.progress.coachBasics = true; });
  await p.click('text=Begin night shift');
  await p.click('text=Start incident');
  return p;
}
/** Somebody made up, some weeks into the course; the picture's caption says so. */
function learner() {
  const l = new Learner(bank, { kind: 'steady', seed: 1 });
  const r = l.run({ days: 32 });
  return { exam: l.st, at: new Date(l.start + 32 * DAY), report: r };
}

async function lab(id, fault) {
  if (fault) return open({query:'?q=low&lesson='+id+'&start=transfer&fault='+fault});
  const p = await open({query:'?field=route'});
  await p.locator('[data-lesson='+id+']').click();
  return p;
}
async function wall(index) {
  const p = await open({query:'?q=low'});
  await p.evaluate(index=>window.__SZ__.app.replayMission(index-1),index);
  await p.getByText('Start incident').click();
  await p.evaluate(()=>window.__SZ__.open('WALL'));
  await p.waitForSelector('.fd-live');
  return p;
}
async function picture(p,name) {
  await p.waitForTimeout(600);
  await still(p,name);
  return p;
}

const shots = {
  async 'day-title'() { const p=await open({flat:true}); await still(p,'day-title'); return p; },
  async desk() {
    const p=await open({flat:true});
    await p.click('[data-day=campaign]');
    await p.getByRole('button',{name:/start incident/i}).click();
    await p.click('[data-station=HOLO]');
    await p.keyboard.press('Escape');
    await p.mouse.move(1,1);
    await p.evaluate(()=>document.activeElement.blur());
    return picture(p,'desk');
  },
  async manual() {
    const p=await open({query:'?desk'});
    await p.evaluate(()=>window.SZ.openExam('manual',{objective:'2.3'}));
    await p.locator('.x-split').click();
    await p.locator('.x-recall').scrollIntoViewIfNeeded();
    await p.mouse.move(1,1);
    return picture(p,'manual');
  },
  async title() { const p = await open(); await p.waitForTimeout(6000); await still(p, 'title'); return p; },
  async route() {
    const p = await open({ query: '?field=route' });
    await still(p, 'route');
    return p;
  },
  async intro() {
    const p = await lab('L01');
    const card=p.locator('.bn-card');
    for (const device of ['SW1','R1']) {
      if (device==='R1') await card.getByRole('button',{name:/Try a longer/}).click();
      await p.locator('g[data-dev='+device+']').click();
      await card.locator('.chip').click();
      await p.locator('.bn-term input').press('Enter');
    }
    return picture(p,'intro');
  },
  async handover() {
    const p=await open({query:'?q=low'});
    await p.evaluate(()=>window.__SZ__.app.openLesson('L01',{startAt:'transfer',transferFault:'no-return'}));
    const desk=id=>p.locator('.bn-devtab').filter({hasText:id}).click();
    const send=async line=>{
      await p.fill('.bn-term input',line);
      await p.press('.bn-term input','Enter');
    };
    await desk('PC-A');
    await send('ip route');
    await send('ping -c 2 10.20.31.25');
    await desk('SRV');
    await send('ip route');
    await send('ip route add default via 10.20.31.1');
    await desk('PC-A');
    await send('ping -c 2 10.20.31.25');
    const card=p.locator('.bn-card');
    await card.getByRole('button',{name:/continue/i}).click();
    await card.locator('textarea').fill('The request reached SRV. Its only route covered its own LAN, so it had no way back to PC-A. I added the route and got both replies.');
    await card.getByRole('button',{name:/submit/i}).click();
    await card.locator('.bn-opt').filter({hasText:'no route back'}).click();
    await card.locator('.bn-response').waitFor();
    return picture(p,'handover');
  },
  async field() {
    const p = await open({ query: '?field=F02' });
    await p.locator('.fd-stages button').nth(1).click();
    await still(p, 'field');
    return p;
  },
  async review() {
    const p=await open({query:'?field=review'});
    await p.locator('[data-review=sample]').click();
    return picture(p,'review');
  },
  async lease() {
    const p = await open({ query: '?field=route' });
    const card = p.locator('.bn-card');
    const press = name => card.getByRole('button', { name }).click();
    const run = async i => {
      await card.locator('.bn-cmd .chip').nth(i).click();
      await p.press('.bn-term input', 'Enter');
    };
    await p.locator('[data-lesson=L02]').click();
    await press(/^Start/);
    await press(/default gateway/i);
    await run(0);
    await press(/Continue/);
    await press(/everyone on the local network/i);
    await run(0);
    await run(1);
    await p.locator('.bn-frow').last().click();
    await p.waitForTimeout(800);
    await still(p, 'lease');
    return p;
  },
  async clinic() {
    const p = await open({ query: '?field=route' });
    await p.locator('[data-lesson=L07]').click();
    const card = p.locator('.bn-card');
    await card.getByRole('button', { name: /^Start/ }).click();
    await card.getByRole('button', { name: /Only the staff desk/ }).click();
    for (const i of [0,1,2,3]) {
      await card.locator('.bn-cmd .chip').nth(i).click();
      await p.press('.bn-term input', 'Enter');
    }
    await p.locator('.bn-check-link').click();
    await still(p, 'clinic');
    return p;
  },
  async subnet() {
    const p = await lab('L08');
    const card=p.locator('.bn-card');
    const pick=i=>card.locator('.bn-opt').nth(i).click();
    const plan=async (label,len,last)=>{
      await p.locator('.bn-sheet-button').click();
      for (const [kind,n] of [['len',len],['last',last],['end',last+1]])
        await p.locator('[data-block="'+label+'-'+kind+'"]').fill(String(n));
    };
    await card.getByRole('button',{name:/^Start/i}).click();
    await pick(1);
    await plan('lan',26,62);
    await p.getByRole('button',{name:/check plan/i}).click();
    for(const i of [0,0]){
      await card.getByRole('button',{name:/continue/i}).click();
      await pick(i);
    }
    await plan('far',27,94);
    return picture(p,'subnet');
  },
  async survey() {
    const p=await lab('L11','overlap');
    await p.locator('.bn-survey').click();
    for (const name of ['desk','wall','dispatch','street']) await p.locator('[data-air='+name+']').click();
    return picture(p,'survey');
  },
  async window() {
    const p=await lab('L12','boot-only');
    await p.locator('.bn-window').click();
    for(const name of ['capture','call','boot']) await p.locator('[data-window='+name+']').click();
    return picture(p,'window');
  },
  async offers() {
    const p=await lab('L13','trusted');
    await p.locator('.bn-mirror').click();
    await p.locator('[data-monitor=arm]').click();
    await p.locator('[data-monitor=back]').click();
    await p.locator('.bn-term input').fill('ipconfig /renew');
    await p.locator('.bn-term input').press('Enter');
    await p.locator('.bn-mirror').click();
    await p.locator('[data-packet="2"]').click();
    return picture(p,'offers');
  },
  async reading() {
    const p=await lab('L02');
    const card=p.locator('.bn-card');
    await card.getByRole('button',{name:/^Start/}).click();
    await card.getByRole('button',{name:/default gateway/i}).click();
    await card.locator('.bn-cmd .chip').first().click();
    await p.press('.bn-term input','Enter');
    await p.locator('.ro-open').click();
    await p.locator('.ro-choice').filter({hasText:'settings the client'}).click();
    return picture(p,'reading');
  },
  async recovery() {
    const p=await lab('L14','interval');
    await p.locator('.bn-drill').click();
    for(const k of ['sweep','east','west','region']) await p.locator('[data-drill='+k+']').click();
    return picture(p,'recovery');
  },
  async 'working-line'() {
    const p = await open({query:'?q=low'});
    await p.evaluate(()=>window.__SZ__.app.replayMission(0));
    for (const key of ['open','pass','next','fail']) await p.locator('[data-line='+key+']').click();
    return picture(p,'working-line');
  },
  async packet() {
    const p = await open({query:'?q=low'});
    await p.evaluate(()=>window.__SZ__.app.replayMission(12));
    await p.getByText('Start incident').click();
    await p.evaluate(()=>window.__SZ__.open('DISPATCH-01'));
    await type(p,'curl https://backup.example.net/health');
    await p.click('.tab:has-text("Packet capture")');
    for(const step of ['open','next','next']) await p.locator('[data-packet-step='+step+']').click();
    return picture(p,'packet');
  },
  async translation() {
    const p = await lab('L16','narrow');
    await p.locator('[data-tool=translation]').click();
    await p.locator('[data-pat=pair]').click();
    return picture(p,'translation');
  },
  async quality() {
    const p = await lab('L20','both');
    await p.locator('[data-tool=quality]').click();
    for(const key of ['quiet','busy']) await p.locator('[data-pl='+key+']').click();
    return picture(p,'quality');
  },
  async tunnel() {
    const p = await lab('L23','large');
    await p.locator('[data-tool=tunnel]').click();
    await p.locator('[data-pl=trial]').click();
    return picture(p,'tunnel');
  },
  async commission() {
    const p = await lab('L24','name');
    await p.locator('[data-tool=commission]').click();
    return picture(p,'commission');
  },
  async plant() {
    const p=await wall(42);
    await p.locator('[data-pl=crossed]').click();
    await p.locator('[data-pl=trace]').click();
    await p.locator('.fd-live .fd-scroll').evaluate(e=>e.scrollTop=0);
    return picture(p,'plant');
  },
  async access() {
    return picture(await wall(52),'access');
  },
  async station() {
    const p=await wall(60);
    await p.locator('[data-pl=region]').click();
    await p.locator('.fd-live .fd-scroll').evaluate(e=>e.scrollTop=0);
    return picture(p,'station');
  },
  async audio() {
    const p=await wall(63);
    await p.setViewportSize({width:1366,height:832});
    await p.locator('[data-preview="2"]').click();
    await p.locator('[data-tap="W2"]').click();
    await p.locator('.fd-live .fd-scroll').evaluate(e=>e.scrollTop=6);
    return picture(p,'audio');
  },
  async market() {
    const p=await wall(66);
    const draft={stallNet:'10.81.12.0/25',stallGw:'10.81.12.126',tillNet:'10.81.12.128/26',
      tillGw:'10.81.12.190',coldNet:'10.81.12.160/28',coldGw:'10.81.12.161'};
    for (const [key,value] of Object.entries(draft)) await p.locator('#op-'+key).fill(value);
    await p.locator('.mk-ranges .overlap').waitFor();
    await p.locator('.fd-live .fd-scroll').evaluate(el=>{document.activeElement.blur();el.scrollTop=0;});
    await p.mouse.move(1,1);
    return picture(p,'market');
  },
  async practice() {
    const p=await open({flat:true});
    await p.setViewportSize({width:1366,height:1030});
    await p.locator('[data-day=sets]').click();
    await p.locator('.set-example > summary').click();
    await p.locator('[data-predict="false"]').click();
    await p.locator('.set-lab .fd-follow summary').click();
    await p.getByRole('button',{name:'First stop'}).click();
    await p.locator('.set-lab').evaluate(el=>el.scrollIntoView({block:'start'}));
    await p.mouse.move(1,1);
    return picture(p,'practice');
  },
  async engineer() {
    const p=await open({query:'?q=low'});
    await p.evaluate(()=>window.__SZ__.app.startChallenge({primary:'dns-stale',seed:535,faults:2}));
    await p.click('text=Take the ticket');
    await p.evaluate(()=>window.__SZ__.app.openMenu());
    await p.locator('[data-engineer=open]').click();
    await p.click('text=Show walkthrough');
    await p.locator('.de-read button[aria-pressed]').filter({hasText:'first address'}).click();
    await p.locator('.de-feedback b').waitFor();
    return picture(p,'engineer');
  },
  async wireless() {
    const p = await open({ query: '?q=low' });
    await p.evaluate(() => window.__SZ__.app.replayMission(33));
    await p.getByText('Start incident').click();
    await p.evaluate(() => window.__SZ__.open('WALL'));
    await p.waitForSelector('.fd-live');
    await p.waitForTimeout(700);
    await still(p, 'wireless');
    return p;
  },
  async noc() {
    const p = await incident();
    await p.evaluate(() => window.__SZ__.cam(0, 6.5, 0, -0.04));
    await p.waitForTimeout(6000);
    await still(p, 'noc');
    return p;
  },
  async console() {
    const p = await incident({ query: '?q=low' });
    await p.evaluate(() => window.__SZ__.open('ACCESS-SW'));
    await type(p, 'enable', 'show interfaces status');
    await p.waitForTimeout(1500);
    await still(p, 'console');
    return p;
  },
  async debrief() {
    const p = await incident({ query: '?q=low' });
    await p.evaluate(() => window.__SZ__.open('ACCESS-SW'));
    await type(p, 'enable', 'show interfaces status', 'test cable-diagnostics tdr interface g0/1');
    await later(p, 214);
    await type(p, 'show cable-diagnostics tdr interface g0/1');
    await p.keyboard.press('Escape');
    await p.evaluate(() => { const g = window.__SZ__; g.travel('PATCH'); g.app.patch('P01', 'P04'); g.open('ACCESS-SW'); });
    await type(p, 'show interfaces status');
    await p.waitForSelector('text=INCIDENT 01 RESOLVED');
    await p.waitForTimeout(3000);
    await still(p, 'debrief');
    return p;
  },
  async 'ticket-closed'() {
    const p = await open({ query: '?q=low' });
    await p.evaluate(() => window.__SZ__.app.startChallenge({ faults: 1, seed: 38 }));
    await p.click('text=Take the ticket');
    await p.evaluate(() => { const g = window.__SZ__; g.run('DISPATCH-01', 'ping 10.42.10.20'); g.run('DISPATCH-01', 'nslookup clinic.ops.example'); });
    await later(p, 178);
    await p.evaluate(() => { const g = window.__SZ__; g.run('CORE-SRV', 'systemctl status named'); g.run('CORE-SRV', 'sudo systemctl start named'); g.run('DISPATCH-01', 'curl https://clinic.ops.example/health'); });
    await p.waitForSelector('text=TICKET CLOSED');
    await p.waitForTimeout(3000);
    await still(p, 'ticket-closed');
    return p;
  },
  async course() {
    const { exam, at, report } = learner();
    const p = await open({ exam, at, query: '?desk' });
    await p.evaluate(() => window.__SZ__.app.openExam('record'));
    await p.waitForTimeout(1500);
    await still(p, 'course');
    console.log(`course: a simulated learner after 32 days, ${report.total} hours, ${report.held} points held`);
    return p;
  },
  /** Two phones side by side: a question of the course, answered wrongly, and a console. */
  async mobile() {
    const a = await open({ phone: true, query: '?q=low' });
    await a.evaluate(() => window.__SZ__.app.openExam('practice', { ids: ['1.4/mail'] }));
    await a.waitForTimeout(600);
    await a.evaluate(() => { const c = window.__SZ__.exam().view.session.cur; document.querySelectorAll('.x-opt button')[c.view.order.findIndex(i => !c.item.options[i].ok)].click(); });
    await a.waitForTimeout(1000);
    await a.evaluate(() => scrollTo(0, 0));
    const one = await a.screenshot();
    await a.context().close();
    const p = await incident({ phone: true, query: '?q=low' });
    await p.evaluate(() => window.__SZ__.open('DISPATCH-01'));
    await type(p, 'ipconfig');
    await p.waitForTimeout(1200);
    const two = await p.screenshot();
    const sheet = await (await browser.newContext({ viewport: { width: 880, height: 900 }, deviceScaleFactor: 1.5 })).newPage();
    await sheet.setContent(`<body style="margin:0;background:#0b1626;display:flex;gap:16px;padding:20px;box-sizing:border-box">${[one, two].map(b => `<img style="width:412px;height:860px;border-radius:14px" src="data:image/png;base64,${b.toString('base64')}">`).join('')}`);
    await sheet.waitForTimeout(300);
    await still(sheet, 'mobile');
    await sheet.context().close();
    return p;
  },
};

const names = process.argv.slice(2);
const unknown = names.filter(n => !shots[n]);
if (unknown.length) { console.error(`unknown: ${unknown.join(', ')}. There are ${Object.keys(shots).join(', ')}`); process.exit(2); }
fs.mkdirSync(OUT, { recursive: true });
try {
  for (const n of names.length ? names : Object.keys(shots)) {
    const t = Date.now();
    await (await shots[n]()).context().close(); // one page at a time: the software renderer needs the whole machine
    console.log(`${n}.jpg  ${(fs.statSync(path.join(OUT, `${n}.jpg`)).size / 1024).toFixed(0)} KB, ${((Date.now() - t) / 1000).toFixed(0)} s`);
  }
} finally { await browser.close(); server.close(); }
