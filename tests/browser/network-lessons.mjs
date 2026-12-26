// No game hooks. Operate every router and switch from its own console.
import assert from 'node:assert/strict';
import { ROUTE_LESSON as ROUTES, FLOOR_LESSON as FLOORS } from '../../src/content/network-lessons.js';
import { serviceName, healthUrl } from '../../src/content/service-bench.js';
import { BENCH } from '../../src/content/bench.js';
import { typed, tab, runLessons } from './service-lessons.mjs';

const { P } = BENCH;
const verify = 'curl -i ' + healthUrl(P);

async function closeTicket(p, lesson, _step, fault) {
  const config = (dev, ...lines) => typed(p, dev, 'enable','configure terminal',...lines,'end');
  if (lesson === ROUTES) {
    await typed(p,'R1','enable','show ip route','show running-config | include ip route');
    await typed(p,'R2','show ip route');
    switch (fault) {
      case 'bad-default': await config('R1','no ip route 0.0.0.0 0.0.0.0 172.18.7.45','ip route 0.0.0.0 0.0.0.0 172.18.7.41'); break;
      case 'return-route': await config('R2','ip route 10.20.30.64 255.255.255.192 172.18.7.42'); break;
      case 'small-return': await config('R2','no ip route 10.20.30.64 255.255.255.224 172.18.7.42','ip route 10.20.30.64 255.255.255.192 172.18.7.42'); break;
      case 'specific': await config('R1','no ip route 10.20.31.0 255.255.255.0 10.20.30.100'); break;
      default: assert.fail(fault);
    }
    for (const dev of ['PC-A','PC-B']) await typed(p,dev,'ping -n 1 ' + P.SRV);
    assert.equal(await p.locator('.bn-stamp').count(),0);
    await typed(p,'PC-A',verify);
  } else {
    await typed(p,'SW1','show vlan brief','show interfaces trunk');
    await typed(p,'R1','show access-lists','show ip interface g0/0.31');
    switch (fault) {
      case 'wrong-floor': await config('SW1','int g0/2','switchport access vlan 31'); break;
      case 'pruned': await config('SW1','int g0/4','switchport trunk allowed vlan add 31'); break;
      case 'first-match': await config('R1','ip access-list extended VISITORS','no 5'); break;
      case 'detached': await config('R1','int g0/0.31','ip access-group VISITORS in'); break;
      default: assert.fail(fault);
    }
    await typed(p,'PC-A',verify);
    await typed(p,'PC-B','nslookup -type=A ' + serviceName(P));
    assert.equal(await p.locator('.bn-stamp').count(),0);
    await typed(p,'PC-B',verify);
  }
}

async function inspect(p, lesson, step, i) {
  if (i === 0 && ['cable','access'].includes(step.id)) {
    const dev = lesson === ROUTES ? 'R2' : 'SW1';
    await tab(p,'network');
    const widths = [[320,640],[390,844],[901,700],[1280,720],[1440,900]];
    const original = p.viewportSize();
    for (const [width,height] of widths) {
      await p.setViewportSize({width,height});
      await tab(p, 'network');
      await p.waitForSelector(width <= 620 ? '.bn-svg.tall' : '.bn-svg:not(.tall)');
      const layout = await p.locator('.bn-svg').evaluate(svg => {
        const box = svg.getBoundingClientRect(), k = svg.getScreenCTM().a;
        const text = [...svg.querySelectorAll('text')].filter(el => el.textContent.trim());
        return {
          outside: text.filter(t => t.getBoundingClientRect().right > box.right + 1 || t.getBoundingClientRect().left < box.left - 1).map(t => t.textContent),
          tiny: text.filter(t => parseFloat(getComputedStyle(t).fontSize) * k < 8.4).map(t => t.textContent),
          hidden: [...document.querySelectorAll('.bn-top,.bn-labels,.bn-devtabs,.bn-body')].filter(e => e.scrollWidth > e.clientWidth + 2).map(e => e.className),
        };
      });
      assert.deepEqual(layout, { outside: [], tiny: [], hidden: [] }, lesson.id + ' ' + width + '×' + height);
    }
    await p.setViewportSize(original);
    await p.locator('.bn-svg [data-dev="' + dev + '"]').press('Enter');
    assert.equal(await p.locator('.bn-term input').getAttribute('aria-label'), 'command on ' + dev);
    assert.match(await p.locator('.bn-out').innerText(),dev === 'SW1' ? /IOS switch/ : /IOS router/);
  }
  if (step.id === 'back' && i === 0) {
    assert.match(await p.locator('.bn-flist').innerText(), /Reply stopped at R2/);
    await p.locator('.bn-frow').filter({hasText: /Echo request · R1 → R2/}).first().click();
    assert.match(await p.locator('.bn-fdetail').innerText(),/direct Ethernet link/);
    assert.equal(await p.locator('.bn-link.lit[data-link=transit]').count(),1);
  }
  if (step.id === 'trunk' && i === 2) {
    await tab(p,'network');
    const req = p.locator('.bn-frow').filter({hasText: /DNS · PC-B → R1/}).first();
    await req.click();
    assert.match(await p.locator('.bn-fields').innerText(),/VLAN 20/);
    assert.equal(await p.locator('.bn-link.lit[data-link=pca]').count(),0);
    assert.equal(await p.locator('.bn-link.lit[data-link=pcb]').count(),1);
  }
}

export async function networkLessons(p,url) {
  await runLessons(p,url,[ROUTES,FLOORS],closeTicket,inspect);
  console.log('PASS two routers, trunk tags, access controls, independent repairs and diagrams at five sizes');
}
