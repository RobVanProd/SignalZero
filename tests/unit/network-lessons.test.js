import test from 'node:test';
import assert from 'node:assert/strict';
import { ROUTE_LESSON as ROUTES, FLOOR_LESSON as FLOORS } from '../../src/content/network-lessons.js';
import { LESSONS, MISCONCEPTIONS } from '../../src/content/lessons.js';
import { floorTests, guestPolicy } from '../../src/content/network-bench.js';
import { healthUrl, serviceName } from '../../src/content/service-bench.js';
import { BENCH } from '../../src/content/bench.js';
import { LessonRun } from '../../src/game/lesson.js';
import { partName } from '../../src/content/study-links.js';

const { A, P } = BENCH;
const ping = v => 'ping -n 1 ' + v.SRV;
const web = v => 'curl -i ' + healthUrl(v);
const query = v => 'nslookup -type=A ' + serviceName(v);
const train = (l, id, fault) => new LessonRun(l, { startAt: id, transferFault: fault });
function config(r, d, ...lines) {
  for (const line of ['enable', 'configure terminal', ...lines, 'end']) {
    const result = r.run(d, line);
    assert.doesNotMatch(result.lines.join('\n'), /% (Invalid|Incomplete|Ambiguous)/, line);
  }
}
function fix(r, f) {
  switch (f) {
    case 'small-return':
      config(r,'R2','no ip route 10.20.30.64 255.255.255.224 172.18.7.42','ip route 10.20.30.64 255.255.255.192 172.18.7.42'); break;
    case 'return-route': config(r,'R2','ip route 10.20.30.64 255.255.255.192 172.18.7.42'); break;
    case 'specific': config(r,'R1','no ip route 10.20.31.0 255.255.255.0 10.20.30.100'); break;
    case 'bad-default':
      config(r,'R1','no ip route 0.0.0.0 0.0.0.0 172.18.7.45','ip route 0.0.0.0 0.0.0.0 172.18.7.41'); break;
    case 'pruned': config(r,'SW1','int gi0/4','switchport trunk allowed vlan add 31'); break;
    case 'wrong-floor': config(r,'SW1','int gi0/2','switchport access vlan 31'); break;
    case 'first-match': config(r,'R1','ip access-list extended VISITORS','no 5'); break;
    case 'detached': config(r,'R1','interface g0/0.31','ip access-group VISITORS in'); break;
    default: assert.fail(f);
  }
}
function testDesk(r) {
  const echo = r.lesson === ROUTES;
  r.run('PC-A', web(P));
  r.run('PC-B', echo ? ping(P) : query(P));
  assert.equal(r.isDone(),false,'a third measurement is missing');
  r.run(echo ? 'PC-A' : 'PC-B', echo ? ping(P) : web(P));
}

test('routing and switching lessons come with predictions, word explanations and optional help', () => {
  assert.deepEqual(LESSONS.slice(3,5), [ROUTES, FLOORS]);
  for (const lesson of [ROUTES,FLOORS]) {
    assert.match(partName(lesson.id),new RegExp(lesson.title));
    assert.equal(new Set(lesson.steps.map(s => s.id)).size, lesson.steps.length);
    for (const s of lesson.steps) {
      if (s.predict) {
        assert.equal(s.predict.options.filter(o => o.correct).length,1);
        for (const o of s.predict.options) {
          assert.ok(o.why);
          if (o.misconception) assert.ok(MISCONCEPTIONS[o.misconception]);
        }
      }
      if (s.support === 'guided') assert.ok(s.commands.length && s.commands.every(cmd => cmd.words?.length));
      if (s.support === 'supported') assert.deepEqual(s.hints.map(h => h.kind), ['concept','evidence','action']);
      if (s.support === 'independent') {
        assert.ok(!s.commands && !s.hints && s.explain);
        for (const f of lesson.faults) assert.ok(s.reveal[f] && lesson.cases[f]);
      }
    }
  }
});

for (const L of [ROUTES,FLOORS]) for (const f of L.faults) {
  test(L.id + ' from a working network to independent diagnosis of ' + f, () => {
    let r = new LessonRun(L, { transferFault: f });
    while (!r.finished) {
      const s = r.step;
      if (r.phase === 'read') { r.next(); continue; }
      // Include steps that inherit the last step's config but not the terminal mode.
      r = new LessonRun(L, { resume: r.save() });
      assert.equal(r.isDone(), false, s.id);
      if (s.predict) r.predict(s.predict.options.findIndex(o => o.correct));
      if (s.commands) {
        for (const cmd of s.commands) {
          assert.equal(r.isDone(), false, 'last command should matter in ' + s.id);
          const out = r.run(cmd.dev, cmd.text);
          assert.doesNotMatch(out.lines.join('\n'), /% (Invalid|Incomplete|Ambiguous)/, cmd.text);
        }
      } else {
        if (s.support === 'supported') assert.equal(r.hint().kind, 'concept');
        else assert.equal(r.hint(), null);
        const fault = s.id === 'transfer' ? f : s.fresh.fault;
        testDesk(r);
        assert.equal(r.isDone(), false, 'broken state ' + fault);
        fix(r, fault);
        assert.equal(r.isDone(), false, 'no old measurements');
        testDesk(r);
      }
      const snapshot = JSON.stringify(r.eng.s);
      assert.equal(r.finishTask(), true, s.id);
      assert.equal(JSON.stringify(r.eng.s), snapshot, 'proof must not change the lab at ' + s.id);
      r.afterResult();
      if (r.phase === 'explain') r.answerExplain('What I found at the desks and which change restored service.');
      if (r.phase === 'check') assert.ok(r.answerCheck(s.check.options.findIndex(o => o.correct || o.fault === f)).correct);
      assert.equal(r.phase, 'next');
      r.next();
    }
    const result = r.summary();
    assert.equal(result.completed,L.steps.length);
    assert.equal(result.transferFault,f);
    assert.equal(result.hints,1);
    assert.deepEqual(result.gaveUp,[]);
  });
}

test('the return must cover every desk and later changes invalidate earlier proofs', () => {
  const r = train(ROUTES, 'transfer','return-route');
  config(r,'R2','ip route 10.20.30.70 255.255.255.255 172.18.7.42','ip route 10.20.30.100 255.255.255.255 172.18.7.42');
  testDesk(r);
  assert.equal(r.isDone(),false,'two host routes leave holes');
  fix(r,'return-route');
  testDesk(r);
  assert.equal(r.isDone(),true);
  config(r,'R1','no ip route 0.0.0.0 0.0.0.0 172.18.7.41');
  assert.equal(r.isDone(),false);
});

test('an equivalent split route is allowed, an extra erroneous default is not', () => {
  const r = train(ROUTES,'transfer','small-return');
  config(r,'R2','ip route 10.20.30.96 255.255.255.224 172.18.7.42');
  testDesk(r);
  assert.equal(r.isDone(), true);
  config(r,'R1','ip route 0.0.0.0 0.0.0.0 172.18.7.45');
  testDesk(r);
  assert.equal(r.isDone(),false);
});

test('a reply lost on R2 and an ICMP error look different in the packet view', () => {
  const r = train(ROUTES, 'back');
  const { frames } = r.run('PC-A',ping(A));
  assert.ok(frames.some(f => f.at === 'SRV' && f.kind === 'delivered'));
  assert.ok(frames.some(f => f.dir === 'reply' && f.at === 'R2' && /no route/.test(f.detail)));
  assert.ok(frames.some(f => f.kind === 'ip' && f.from === 'R1' && f.to[0] === 'R2' && f.links[0] === 'transit'));
  assert.equal(frames.some(f => f.kind === 'reply-home'), false);
  const t = train(ROUTES,'missing');
  const trace = t.run('PC-A','tracert -d ' + A.SRV).frames;
  const messages = trace.filter(f => f.kind === 'reply-home').map(f => f.label);
  assert.ok(messages[0].includes('Time Exceeded'));
  assert.ok(messages[1].includes('Host Unreachable'), 'IOS sends code 1 when it has no route');
  assert.ok(t.run('PC-A','ping -n 1 ' + A.SRV).lines.includes('Reply from ' + A['R1-lan'] + ': Destination host unreachable.'));
});

test('the uplink carries only the correct 802.1Q tag in each direction, including ARP replies', () => {
  for (const [dev, tag, link] of [['PC-A',10,'pca'],['PC-B',20,'pcb']]) {
    const r = train(FLOORS,'trunk');
    const {frames} = r.run(dev,query(A));
    const tagged = frames.filter(f => f.links?.includes('r1-lan'));
    assert.ok(tagged.length >= 4);
    assert.ok(tagged.some(f => f.kind === 'arp-reply' && f.from === 'R1'));
    assert.ok(tagged.some(f => f.kind === 'ip' && f.from === 'R1'));
    for (const f of tagged) {
      assert.equal(f.trunk,tag);
      assert.deepEqual(f.links.toSorted(),[link,'r1-lan']);
    }
    assert.equal(frames.some(f => f.trunk && !f.links?.includes('r1-lan')),false);
  }
});

test('blocking the guest path or all of DNS cannot pass for web isolation', () => {
  const r = train(FLOORS,'transfer','detached');
  fix(r,'detached');
  testDesk(r);
  assert.ok(r.isDone());
  config(r,'R1','ip access-list extended VISITORS','no 20');
  testDesk(r);
  assert.equal(r.isDone(), false, 'UDP success without TCP is incomplete');
  assert.equal(guestPolicy(r.ctx()), false);
  config(r,'SW1','interface g0/4','switchport trunk allowed vlan 17');
  testDesk(r);
  assert.equal(r.isDone(),false);
  assert.equal(floorTests(r.ctx()).filtered,false);
  assert.deepEqual(r.run('PC-B', web(P)).frames.filter(f => f.links?.includes('r1-lan')), []);
});
