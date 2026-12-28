// These lessons can run in a browser with no renderer. Drive the same
// command chips, text editor and answer forms as a player on that route.
import assert from 'node:assert/strict';
import { LEASE_LESSON, NAME_LESSON } from '../../src/content/service-lessons.js';
import { serviceName, healthUrl } from '../../src/content/service-bench.js';
import { BENCH } from '../../src/content/bench.js';
import { LESSON_KEY, SAVE_KEY } from '../../src/game/store.js';
import { PROGRESS_KEY } from '../../src/game/progress.js';

const { A, P } = BENCH;
export const tab = async (p, name) => {
  const t = p.locator('.bn-tab[data-tab="' + name + '"]');
  if (await t.isVisible()) await t.click();
};
const checkFit = async (p, label) => {
  const bad = await p.locator('.bench, .bn-card, .bn-term, .bn-devtabs, .bn-frames, .bn-cmd, .bn-opts').evaluateAll(els =>
    els.filter(e => e.scrollWidth > e.clientWidth + 2).map(e => [e.className, e.scrollWidth, e.clientWidth]));
  assert.deepEqual(bad, [], label);
};

// Exercise the real device tabs, clock, notices and transcript together.
// Horizontal fit alone does not catch a prompt pushed below the viewport.
const checkEntry = async (p,label) => {
  const original = p.viewportSize();
  try {
    for (const [width,height] of [[1280,720],[1024,600],[901,590],[320,560],[844,390]]) {
      await p.setViewportSize({width,height});
      await tab(p,'console');
      const result = await p.locator('.bn-term').evaluate(el => {
        const box = s=>el.querySelector(s).getBoundingClientRect();
        const input = box('.cmdline input');
        return {
          unreachable: input.left < 0 || input.right > innerWidth || input.top < 0 || input.bottom > innerHeight || input.width < 75,
          clipped: box('.cmdline').bottom > innerHeight+1 || box('.bn-out').height < 54,
          wide: [...document.querySelectorAll('.bench,.bn-top,.bn-term,.bn-devtabs')].some(e=>e.scrollWidth>e.clientWidth+2),
        };
      });
      assert.deepEqual(result,{unreachable:false,clipped:false,wide:false}, label + ' console ' + width + '×' + height);
    }
  } finally {
    await p.setViewportSize(original);
    await tab(p,'console');
  }
};
export const typed = async (p, device, ...lines) => {
  await tab(p, 'console');
  await p.locator('.bn-devtab').filter({ hasText: device }).click();
  const input = p.locator('.bn-term input');
  for (const line of lines) {
    await input.fill(line);
    await input.press('Enter');
  }
};
export async function edit(p, v) {
  const area = p.locator('.editor textarea');
  const old = await area.inputValue();
  const change = old.includes('range ') ? old.replace('10.31\n','10.31;\n') :
    old.replace(v['PC-B'], v.SRV).replace(/(\d+) ; serial/, (_, n) => (Number(n) + 1) + ' ; serial');
  assert.notEqual(old,change);
  await area.fill(change);
  await p.locator('.editor button').filter({ hasText: 'Save' }).click();
  await p.locator('.editor button').filter({ hasText: 'Exit' }).click();
  await area.waitFor({ state: 'detached' });
}
export const record = (p, id) => p.evaluate(([key, id]) => JSON.parse(localStorage.getItem(key))?.[id], [LESSON_KEY,id]);

async function closeTicket(p, lesson, step, fault) {
  const client = step.focus || 'PC-A';
  if (lesson === LEASE_LESSON) {
    await typed(p,client,'ipconfig /all');
    await typed(p,'SRV','systemctl status isc-dhcp-server');
    await typed(p,'R1','show ip interface g0/0');
    if (fault === 'stopped') await typed(p,'SRV','systemctl start isc-dhcp-server');
    else await typed(p,'R1','enable','configure terminal','interface g0/0','ip helper-address ' + P.SRV,'end');
    await typed(p,client,'ipconfig /renew');
    assert.equal(await p.locator('.bn-stamp').count(),0);
    await typed(p,client,'ping -n 1 ' + P.SRV);
  } else {
    await typed(p,client,'nslookup ' + serviceName(P),'curl -i ' + healthUrl(P));
    if (fault === 'dns-off') await typed(p,'SRV','systemctl start named');
    else if (fault === 'old-zone') {
      await typed(p,'SRV','nano /etc/bind/db.bench.example');
      await edit(p, P);
      await typed(p,'SRV','rndc reload');
    }
    await typed(p,client,'ipconfig /flushdns');
    assert.equal(await p.locator('.bn-stamp').count(),0);
    await typed(p,client,'curl -i ' + healthUrl(P));
  }
}

export async function runLessons(p, url, lessons, solve, inspect = async () => {}, prepare = async () => {}, onSummary = async () => {}) {
  await p.goto(url + '?field=route');
  await p.locator('.rt-nav button').nth(2).click();
  await p.locator('[data-lesson=' + lessons[0].id + ']').click();
  const card = p.locator('.bn-card');
  const next = () => card.getByRole('button',{ name: /Continue/i }).click();
  for (const lesson of lessons) {
    await p.setViewportSize(lesson === lessons[0] ? { width: 1280, height: 720 } : { width: 360, height: 800 });
    await p.locator('.bn-service').waitFor();
    await p.locator('.bn-label.real').click();
    assert.match(await p.locator('.overlay .card').last().innerText(), /local simulation/i);
    await p.keyboard.press('Escape');
    for (const step of lesson.steps) {
      const saved = await record(p,lesson.id);
      const fault = saved?.transferFault;
      const s = step.id === 'transfer' && lesson.makeTransfer ? lesson.makeTransfer(saved.transferSite,fault) : step;
      const id = lesson.id + ' ' + s.id;
      await tab(p, 'lesson');
      assert.equal(await card.locator('h2').textContent(), s.title, id);
      await checkFit(p, id);
      if (s.kind === 'explain') { await card.getByRole('button',{ name: /^Start/i }).click(); continue; }
      if (s.predict) await card.locator('.bn-opt').nth(s.predict.options.findIndex(o => o.correct)).click();
      await prepare(p, s);
      await checkFit(p, id + ' task');
      if (s.commands) {
        const chips = card.locator('.bn-cmd .chip');
        assert.equal(await chips.count(), s.commands.length);
        for (const [i, cmd] of s.commands.entries()) {
          await chips.nth(i).click();
          const input = p.locator('.bn-term input');
          assert.equal(await input.inputValue(),cmd.text);
          await input.press('Enter');
          if (cmd.text.startsWith('copy ')) await input.press('Enter'); // the name in brackets
          if (cmd.text.startsWith('nano ')) await edit(p,A);
          await checkFit(p,id + ' console');
          if (i === 0 && s === lesson.steps.find(t=>t.commands?.length)) await checkEntry(p, id);
          if (s.id === 'new-client' && i === 0) {
            await tab(p,'network');
            const frames = p.locator('.bn-frow');
            assert.equal(await frames.count(),4);
            await frames.nth(3).click();
            assert.match(await frames.nth(3).innerText(),/server confirms/i);
          }
          if (s.id === 'outage' && i === 0) assert.match(await p.locator('.bn-flist').innerText(),/ICMP · port unreachable/);
          if (s.id === 'memory' && i === 1) assert.match(await p.locator('.bn-flist').textContent(),/Cached address/);
          await inspect(p,lesson,s,i);
          await tab(p,'lesson');
          if (await card.locator('.bn-stamp').count()) break;
        }
      } else {
        if (s.support === 'supported') {
          await card.getByRole('button',{ name: /Hint 1/i }).click();
          if (lesson === lessons[1]) {
            await p.reload();
            await p.locator('.rt-nav button').nth(2).click();
            await p.locator('[data-lesson=' + lesson.id + ']').click();
            assert.equal(await card.locator('.bn-hint').count(),1);
          }
        }
        await solve(p,lesson,s,s.id === 'transfer' ? fault : s.fresh?.fault);
        if (await p.locator('.bn-result-link').isVisible()) await p.locator('.bn-result-link').click();
        await tab(p, 'lesson');
      }
      assert.equal(await card.locator('.bn-stamp').count(),1,id);
      if (s.id==='transfer') assert.ok(await p.locator('.ro-open').evaluate(el=>el.hidden),id+' hides help');
      await checkFit(p, id + ' result');
      await next();
      if (s.explain) {
        assert.equal(await card.locator('.bn-opt').count(),0);
        assert.equal(await card.locator('.bn-comparison').count(),0);
        await card.locator('textarea').fill('I checked the service from the desk after the repair.');
        await card.getByRole('button',{ name:/Submit/i }).click();
      }
      if (s.check) {
        const right=s.check.options.findIndex(o => o.correct || o.fault === fault);
        assert.equal(await card.locator('.bn-comparison').count(),0);
        await card.locator('.bn-opt').nth(right).click();
        assert.equal(await card.locator('.bn-opt.right').count(),1);
        if(s.id==='transfer') {
          const response=card.locator('.bn-response');
          assert.equal(await response.locator('.bn-comparison strong').textContent(),s.check.options[right].text);
          assert.equal(await response.locator('.bn-quote').innerText(),'I checked the service from the desk after the repair.');
          assert.ok(await response.locator('.bn-pair').count(),lesson.id+' has evidence');
          assert.ok(await response.evaluate(e=>document.activeElement===e));
          assert.doesNotMatch(await response.innerText(),/undefined|NaN|\[object Object\]/);
          await checkFit(p,id+' debrief');
        }
        await next();
      }
    }
    assert.deepEqual(await p.locator('.bn-card,.bn-term').evaluateAll(els => els.flatMap(el =>
      [...el.childNodes].filter(n => n.nodeType === Node.TEXT_NODE && n.textContent.trim()).map(n => n.textContent))), []);
    const result = await p.evaluate(([key,id]) => JSON.parse(localStorage.getItem(key)).lessons[id],[PROGRESS_KEY,lesson.id]);
    assert.equal(result.completed,lesson.steps.length);
    assert.deepEqual(result.gaveUp,[]);
    assert.equal(result.hints,lesson.steps.filter(s => s.support === 'supported').length);
    assert.equal(result.predictionsRight,result.predictions);
    const recall=card.locator('.bn-notes summary');
    await recall.click();
    assert.ok(await card.locator('.bn-comparison').isVisible());
    await recall.click();
    await onSummary(p,lesson,result);
    if (lesson !== lessons.at(-1)) await card.getByRole('button', { name: /Next lesson/i }).click();
    else await card.getByRole('button', { name: /Back to the training route/i }).click();
  }
  await p.locator('.rt-nav').waitFor();
  assert.equal(await p.locator('.rt-nav button').nth(2).getAttribute('aria-pressed'),'true');
  assert.equal(await p.evaluate(k => localStorage.getItem(k),SAVE_KEY),null);
}

export async function serviceLessons(p, url) {
  await runLessons(p,url,[LEASE_LESSON,NAME_LESSON],closeTicket);
  console.log('PASS DHCP and DNS lessons, editor, practice, reload, final tickets and return to selected stage');
}

export async function inspectReadings(p,url) {
  await p.goto(url+'?field=route');
  await p.locator('[data-lesson=L02]').click();
  const card=p.locator('.bn-card');
  await card.getByRole('button',{name:/^Start/}).click();
  await card.getByRole('button',{name:/default gateway/i}).click();
  const read=p.locator('.ro-open');
  assert.ok(await read.isHidden());
  await typed(p,'PC-B','ipconfig /all','ping -n 1 192.168.10.1','ipconfig /all');
  const output=p.locator('.bn-out');
  const before=await output.innerText();
  await p.locator('.bn-term input').fill('ipconfig /all');
  await read.click();
  const panel=p.locator('.ro-panel');
  assert.equal(await panel.locator('option').count(),3);
  const line=panel.locator('.ro-lines').first();
  assert.match(await line.innerText(),/DHCP Server/);
  assert.ok(!/trainer/i.test(await line.innerText()));
  await panel.locator('.ro-before summary').click();
  assert.equal(await panel.locator('.ro-before pre').innerText(),await line.innerText());
  await panel.locator('.ro-choice').filter({hasText:'connectivity test'}).click();
  assert.match(await panel.locator('.ro-answer').innerText(),/beyond this reading/i);
  assert.match(await panel.locator('.ro-answer dl').innerText(),/192.168.10.0\/24/);
  await panel.locator('.ro-terms summary').click();
  assert.match(await panel.locator('.ro-terms').innerText(),/Dynamic Host Configuration Protocol/);
  await panel.locator('select').selectOption('1');
  await panel.locator('[data-read=show]').click();
  assert.match(await panel.locator('.ro-answer').innerText(),/in this sample/);
  for(const [width,height] of [[320,640],[675,355],[1024,760],[1280,720]]) {
    await p.setViewportSize({width,height});
    assert.deepEqual(await panel.locator('.bd,.ft,.ro-view,.ro-choices,.ro-lines,.ro-answer').evaluateAll(els=>
      els.filter(x=>x.scrollWidth>x.clientWidth+2).map(x=>x.className)),[]);
  }
  await p.keyboard.press('Escape');
  assert.ok(await panel.isHidden());
  assert.equal(await p.locator('.bn-term input').inputValue(),'ipconfig /all');
  assert.equal(await output.innerText(),before);
  assert.equal(await card.locator('.bn-stamp').count(),1);
  await typed(p,'R1','show running-config');
  await p.locator('.pg-issue').click();
  const mode = p.locator('.pg-window');
  assert.match(await mode.locator('.pg-stop').innerText(),/enable/);
  await p.keyboard.press('Escape');
  await typed(p,'R1','enable','configure terminal','interface Gi0/0','show ip route');
  const text = await output.innerText();
  const input = p.locator('.bn-term input');
  await input.fill('do show ip route');
  await p.locator('.pg-issue').click();
  assert.match(await mode.locator('[aria-current]').innerText(),/Gi0\/0/);
  assert.match(await mode.locator('.pg-stop').innerText(),/do before show/);
  for(const [width,height] of [[320,640],[675,355],[1024,760],[1280,720]]) {
    await p.setViewportSize({width,height});
    assert.deepEqual(await mode.locator('.bd,.ft,.pg-stop,.pg-location,li').evaluateAll(els=>
      els.filter(x=>x.scrollWidth>x.clientWidth+2).map(x=>x.className)),[]);
  }
  await mode.getByRole('button',{name:/back to console/i}).click();
  assert.equal(await output.innerText(),text);
  assert.equal(await input.inputValue(),'do show ip route');
  await input.press('Enter');
  assert.ok(await p.locator('.pg-issue').isHidden());
  await p.locator('.pg-open').click();
  assert.match(await mode.locator('[aria-current]').innerText(),/Gi0\/0/);
  await p.keyboard.press('Escape');
  console.log('PASS live prompt, rejected command, recovery and read-only inspection');
  console.log('PASS console interpretation, previous output, live prefix, glossary, phone fit and intact command line');
}

export async function recallLines(p,url) {
  await p.goto(url+'?field=route');
  await p.locator('[data-lesson=L05]').click();
  const card = p.locator('.bn-card');
  await card.getByRole('button',{name:/^Start/}).click();
  await card.locator('.bn-opt').nth(1).click();
  const guide = p.getByRole('combobox',{name:'Command guide'});
  const line = card.locator('.lp-heading');
  const chips = card.locator('.bn-cmd .chip');
  const input = p.locator('.bn-term input');
  assert.equal(await chips.count(),3);
  await guide.selectOption('one');
  assert.equal(await chips.count(),1);
  await chips.click();
  await input.press('Enter');
  assert.match(await line.textContent(),/2 \/ 3.*PC-B/);
  await guide.selectOption('recall');
  assert.equal(await chips.count(),0);
  assert.doesNotMatch(await card.locator('.lp-recall').textContent(),/ipconfig/i);
  await card.getByRole('button',{name:'Next line'}).click();
  assert.match(await line.textContent(),/3 \/ 3.*SW1/);
  await card.getByRole('button',{name:'← Previous'}).click();
  await card.getByRole('button',{name:'Show line'}).click();
  assert.equal(await chips.count(),1);
  assert.equal(await input.inputValue(),'');
  await p.getByText('Exit lesson').click();
  await p.locator('[data-lesson=L05]').click();
  assert.equal(await guide.inputValue(),'recall');
  assert.match(await line.textContent(),/2 \/ 3/);
  await p.setViewportSize({width:320,height:680});
  await checkFit(p,'recall after reload');
  await card.getByRole('button',{name:'Type on PC-B'}).click();
  assert.equal(await input.inputValue(),'');
  await input.fill('IPCONFIG /ALL');
  await input.press('Enter');
  await p.locator('.lp-link').click();
  assert.match(await line.textContent(),/3 \/ 3.*SW1/);
  await checkFit(p,'recall on phone');
  await card.getByRole('button',{name:'Type on SW1'}).click();
  await input.fill('switchport mode access');
  await input.press('Enter');
  assert.ok(await p.locator('.pg-issue').isVisible());
  await p.locator('.lp-link').click();
  assert.match(await line.textContent(),/3 \/ 3.*SW1/);
  assert.equal(await card.locator('.bn-stamp').count(),0);
  await typed(p,'SW1','sh vlan br');
  await tab(p,'lesson');
  await card.locator('.bn-stamp').waitFor();
  console.log('PASS one-line and recall guides, typed shorthand, mobile handoff, recovery and live proof');
}
