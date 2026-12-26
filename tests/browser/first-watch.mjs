import assert from 'node:assert/strict';
import { tab, typed } from './service-lessons.mjs';

export async function firstWatch(p, url) {
  const card = p.locator('.bn-card');
  const choose = pattern => card.getByRole('button', { name:pattern }).click();
  const input = p.locator('.bn-term input');
  const pick = async id => {
    if (await card.locator('.bn-tour-map').isVisible()) await card.locator('.bn-tour-map').click();
    await p.locator('.bn-svg [data-dev=' + id + ']').press('Enter');
  };
  const fit = async () => {
    const bad = await p.locator('.bench, .bn-card, .bn-term, .bn-net, .bn-tour, .bn-tour-reading').evaluateAll(els =>
      els.filter(e => e.scrollWidth > e.clientWidth + 2).map(e => [e.className, e.scrollWidth, e.clientWidth]));
    assert.deepEqual(bad, []);
    assert.doesNotMatch(await p.locator('.bn-term').textContent(), /null|\[object HTML/);
  };
  await p.goto(url + '?field=route');
  await p.locator('[data-lesson=L01]').click();
  await fit();
  await choose(/^r1$/i);
  assert.match(await card.innerText(), /Trace the two desk/);
  await pick('SW1');
  assert.match(await card.innerText(), /switch/);
  await choose(/ping -c 1/i);
  await input.fill('ping -c 1 192.168.20.10');
  await input.press('Enter');
  if (await p.locator('.bn-tour-console').isVisible()) await p.locator('.bn-tour-console').click();
  assert.match(await card.innerText(), /need a reply/);
  await choose(/restore demo/i);
  await choose(/ping -c 1/i);
  assert.equal(await input.inputValue(),'ping -c 1 192.168.10.12');
  await input.press('Enter');
  await fit();
  const readings = card.locator('.bn-tour-reading');
  assert.equal(await readings.count(),1);
  assert.match(await readings.first().innerText(),/PC-A → SW1 → PC-B/);
  await choose(/try a longer/i);
  await pick('SW1');
  assert.match(await card.innerText(), /shaded areas/);
  await choose(/^R1$/i);
  assert.match(await card.innerText(), /default gateway/);
  await choose(/ping -c 1/i);
  assert.equal(await input.inputValue(),'ping -c 1 192.168.20.10');
  await p.locator('.cmdline button').click();
  await fit();
  assert.equal(await readings.count(),2);
  for (const [i,expected] of ['0a:01','14:10'].entries()) {
    assert.match(await readings.nth(i).textContent(), /192\.168\.20\.10/);
    assert.ok((await readings.nth(i).textContent()).includes(expected));
    await readings.nth(i).click();
    await fit();
    assert.ok((await p.locator('.bn-fdetail').innerText()).includes(expected));
    assert.equal(await p.locator('.bn-link.lit').count(),2);
    if (await p.locator('.bn-tour-strip button').isVisible()) await p.locator('.bn-tour-strip button').click();
  }
  await choose(/IP on the packet/i);
  assert.match(await card.innerText(), /Both point to SRV/);
  await choose(/MAC on the frame/i);
  await choose(/Start lesson 1/i);
  assert.match(await card.innerText(), /your address defines/i);
  assert.equal(await p.locator('.bn-tour-strip, .bn-tour, .bn-frow').count(),0);
  await typed(p,'PC-A','ip route','ip neigh');
  const log = await p.locator('.bn-out').innerText();
  assert.doesNotMatch(log,/default via|REACHABLE|icmp_seq/);
  assert.match(log,/192\.168\.10\.0\/24/);
  await tab(p,'network');
  assert.match(await p.locator('.bn-svg [data-dev=PC-A]').textContent(),/no default gateway.*ARP table empty/);
}
