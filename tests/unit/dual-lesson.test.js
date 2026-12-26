import test from 'node:test';
import assert from 'node:assert/strict';
import { DUAL_LESSON as L,dualProof } from '../../src/content/dual-lesson.js';
import { V6_FLOORS,hasPrefix } from '../../src/content/dual-bench.js';
import { parseIp6 as ip6 } from '../../src/engine/ipv6.js';
import { hostAddr6 } from '../../src/engine/net6.js';
import { commands,checks } from '../dual-repairs.mjs';
import { LessonRun } from '../../src/game/lesson.js';

function proof(r) {
  const state = JSON.stringify(r.eng.s);
  const results = dualProof(r.ctx()).map(t => t.state);
  assert.equal(JSON.stringify(r.eng.s) === state,true,'reading the evidence must not touch the network');
  return results;
}
const ping6 = r => r.run('PC-B','ping -6 -n 1 ' + V6_FLOORS[r.variant].srv).frames;
const readings = r => checks(r.variant).forEach(([id,line]) => r.run(id,line));

test('dual stack steps with reload, IPv6 hops, valid hop limits, link-local scope errors and fresh measurements', () => {
  let r = new LessonRun(L);
  for (;r.step.id !== 'transfer';r.next()) {
    r = new LessonRun(L,{resume:r.save()});
    const t = r.step;
    if (t.kind === 'explain') continue;
    if (t.predict) r.predict(t.predict.options.findIndex(o=>o.correct));
    assert.ok(!r.isDone());
    for(const {dev,text,words} of t.commands || []) {
      assert.ok(words.length);
      const {frames} = r.run(dev,text);
      if (text.includes('AAAA')) {
        assert.match(frames.at(-1).label,/AAAA answer/);
        assert.ok(frames.at(-1).detail.includes(V6_FLOORS.A.srv));
      }
    }
    if (t.id === 'neighbor') {
      const hops = r.lastFrames.frames.filter(f => f.kind === 'ip');
      assert.deepEqual(hops.map(f=>f.from),['PC-A','R1','SRV','R1']);
      assert.deepEqual(hops[0].links,['pca','r1-lan']);
      assert.equal(hops[0].nextHop,ip6('fe80::1'));
      assert.equal(hops[0].pkt.dst,ip6(V6_FLOORS.A.srv));
      assert.equal(hops[1].pkt.src,hops[0].pkt.src);
      assert.equal(hops[1].pkt.dst,hops[0].pkt.dst);
      assert.equal(hops[1].pkt.ttl,hops[0].pkt.ttl-1);
      assert.ok(hops.every(f => f.line.includes('Hop limit') && f.v6));
    }
    if (t.id === 'scope') {
      const a = hostAddr6(r.eng,r.eng.s.devices['PC-A']);
      assert.ok(a.routers.length && !a.addrs.length);
      assert.match(r.lastFrames.frames.at(-1).label, /ICMPv6 error/);
    }
    if (t.support === 'supported') {
      for(const line of commands(r.variant,t.fresh.fault)) r.run('R1',line);
      readings(r);
    }
    assert.ok(r.finishTask(),t.id);
  }
});

for (const [i,site] of ['C','D'].entries()) for (const [j,fault] of L.faults.entries()) {
  test('diagnose IPv6 on ' + site + ' · ' + fault + ' without relying on fallback', () => {
    const r = new LessonRun(L,{seed:4*i+j,startAt:'transfer'});
    assert.equal(r.st.transferFault,fault);
    assert.equal(r.variant,site);
    assert.deepEqual(proof(r),Array(5).fill('pending'));
    const frames = ping6(r);
    if (fault === 'unrouted') {
      assert.ok(hasPrefix(r.eng,'PC-A'));
      assert.match(frames[1].detail,/no route/);
    }
    if (fault === 'length') assert.match(frames[1].detail,/link-local/);
    if (fault === 'silent' || fault === 'forwarding') assert.equal(frames[0].kind,'not-sent');
    const page = 'https://' + r.v.record + '.bench.example/health';
    r.run('PC-A','curl ' + page);
    assert.ok(r.ctx().events.some(e=>e.type==='http'&&e.status===200&&e.family!==6));
    assert.deepEqual(proof(r).slice(-2),['pending','pending']);
    readings(r);
    assert.deepEqual(proof(r),[fault === 'unrouted' ? 'pass' : 'fail','pass','fail','pass','fail']);
    for(const line of commands(site,fault)) r.run('R1',line);
    assert.deepEqual(proof(r),Array(5).fill('stale'));
    r.run('PC-A','curl -6 -ki ' + page);
    assert.notEqual(proof(r).at(-1),'pass');
    readings(r);
    assert.ok(r.finishTask(),fault);
    assert.ok(r.lastFrames.frames.some(f=>f.kind==='lookup'&&f.label.includes(V6_FLOORS[site].srv)));
    assert.equal(r.afterResult(),'explain');
    r.answerExplain('A change in IPv6.');
    r.answerCheck(r.step.check.options.findIndex(o => o.fault===fault));
    r.next();
    assert.ok(r.summary().diagnosisRight);
    const n = L.draw(1,r.st);
    assert.notEqual(n.transferSite,site);
    assert.notEqual(n.transferFault,fault);
  });
}
