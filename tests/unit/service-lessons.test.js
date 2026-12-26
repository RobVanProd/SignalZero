import test from 'node:test';
import assert from 'node:assert/strict';
import { SERVICE_REMEDIES, LEASE_LESSON, NAME_LESSON } from '../../src/content/service-lessons.js';
import { BENCH } from '../../src/content/bench.js';
import { LEASE_FILE, ZONE_FILE, healthUrl, published, serviceName } from '../../src/content/service-bench.js';
import { LessonRun } from '../../src/game/lesson.js';
import { LESSONS, lessonById } from '../../src/content/lessons.js';
import { parseIp } from '../../src/engine/ipv4.js';
import { partName } from '../../src/content/study-links.js';

const { A, P } = BENCH;
const ping = v => 'ping -n 1 ' + v.SRV;
const check = v => 'curl -i ' + healthUrl(v);
const request = 'ipconfig /renew';
function type(r, dev, ...commands) {
  let result;
  for (const line of commands) result = r.run(dev,line);
  return result;
}
function editor(r, f, { bump = true } = {}) {
  const a = r.v === A;
  const changed = f.path === LEASE_FILE ? f.text.replace('10.31\n', '10.31;\n') :
    f.text.replace(r.v['PC-B'], r.v.SRV).replace(/(\d+) ; serial/, (_, n) => (Number(n) + Number(bump)) + ' ; serial');
  assert.notEqual(changed, f.text);
  assert.ok(a || f.path === ZONE_FILE);
  r.saveFile(f.dev, f.path, changed);
}
function fix(r) {
  const fault = r.step.fresh.fault === 'transfer' ? r.st.transferFault : r.step.fresh.fault;
  switch (fault) {
    case 'no-helper':
      type(r,'R1','enable','configure terminal','interface g0/0','ip helper-address ' + r.v.SRV,'end');
      break;
    case 'stopped': type(r, 'SRV', 'systemctl start isc-dhcp-server'); break;
    case 'dns-off': type(r, 'SRV', 'systemctl start named'); break;
    case 'old-zone':
      editor(r, type(r,'SRV', 'nano ' + ZONE_FILE).editor);
      type(r,'SRV','rndc reload');
      break;
    case 'old-cache': type(r,'PC-A','ipconfig /flushdns'); break;
    default: assert.fail(fault);
  }
}
test('lessons have distinct IDs and the service benches have accessible commands and feedback', () => {
  assert.deepEqual(LESSONS.slice(0,3).map(l => l.id), ['L01','L02','L03']);
  for (const l of [LEASE_LESSON, NAME_LESSON]) {
    assert.equal(lessonById(l.id), l);
    assert.ok(partName(l.id).includes(l.title));
    assert.equal(new Set(l.steps.map(s => s.id)).size, l.steps.length);
    for (const s of l.steps) {
      if (s.predict) {
        assert.equal(s.predict.options.filter(o => o.correct).length, 1);
        for (const o of s.predict.options) {
          assert.ok(o.why);
          if (o.misconception) assert.ok(SERVICE_REMEDIES[o.misconception]);
        }
      }
      if (s.support === 'guided') for (const cmd of s.commands) assert.ok(cmd.words.length);
      if (s.support === 'supported') assert.deepEqual(s.hints.map(h => h.kind), ['concept','evidence','action']);
      if (s.support === 'independent') {
        assert.ok(!s.commands && !s.hints && s.explain);
        for (const f of l.faults) assert.ok(s.reveal[f] && l.cases[f]);
      }
    }
  }
});

for (const l of [LEASE_LESSON, NAME_LESSON]) for (const fault of l.faults) {
  test(l.id + ' from working service through verification and explanation of ' + fault, () => {
    const r = new LessonRun(l, { transferFault: fault });
    while (!r.finished) {
      const s = r.step;
      if (r.phase === 'read') { r.next(); continue; }
      assert.equal(r.isDone(), false, s.id + ' needs a measurement');
      if (s.predict) r.predict(s.predict.options.findIndex(o => o.correct));
      if (s.commands) {
        for (const cmd of s.commands) {
          const res = r.run(cmd.dev, cmd.text);
          if (res.editor) editor(r, res.editor);
          if (r.isDone()) break;
        }
      } else {
        if (s.support === 'supported') assert.equal(r.hint().kind, 'concept');
        else assert.equal(r.hint(), null);
        fix(r);
        assert.equal(r.isDone(), false, 'deployment alone earns nothing');
        if (l.service === 'leases') {
          type(r, s.focus, request);
          assert.equal(r.isDone(), false);
          type(r, s.focus, ping(r.v));
        } else type(r,'PC-A',check(r.v));
      }
      const before = JSON.stringify(r.eng.s);
      assert.equal(r.finishTask(), true, s.id);
      assert.equal(JSON.stringify(r.eng.s), before, 'testing the step leaves no evidence of its own');
      r.afterResult();
      if (r.phase === 'explain') {
        assert.equal(s.id, 'transfer');
        r.answerExplain('My evidence from the affected desk.');
      }
      if (r.phase === 'check') assert.ok(r.answerCheck(s.check.options.findIndex(o => o.correct || o.fault === fault)).correct);
      assert.equal(r.phase, 'next');
      r.next();
    }
    const summary = r.summary();
    assert.equal(summary.completed, l.steps.length);
    assert.equal(summary.transferFault, fault);
    assert.equal(summary.transferExplained, 'My evidence from the affected desk.');
    assert.deepEqual(summary.gaveUp, []);
    assert.equal(summary.predictionsRight, summary.predictions);
  });
}

test('relay discovery and unicast renewal produce distinct client exchanges, including a timeout with a usable lease', () => {
  const r = new LessonRun(LEASE_LESSON, { startAt: 'new-client' });
  const steps = () => type(r,'PC-A',request).frames.map(f => f.label);
  assert.deepEqual(steps(), ['DHCP Discover · broadcast','DHCP Offer · unicast','DHCP Request · broadcast','DHCP ACK · unicast']);
  assert.deepEqual(steps(), ['DHCP Request · unicast','DHCP ACK · unicast']);
  const d = r.eng.s.devices['PC-A'];
  const address = d.lease.addr;
  type(r,'SRV','systemctl stop isc-dhcp-server');
  assert.deepEqual(steps(), ['DHCP Request · unicast','ICMP · port unreachable','No lease confirmed']);
  assert.equal(d.lease.addr, address);
  assert.ok(r.ctx().reaches('PC-A','SRV'));
  type(r,'PC-A','ipconfig /release');
  assert.deepEqual(steps(), ['DHCP Discover · broadcast','No lease confirmed']);
  assert.ok(d.apipa && !d.lease);
  assert.equal(r.ctx().reaches('PC-A','SRV'), false);
});

test('an earlier ping, a working lease with a broken relay or a ping by another client does not close a ticket', () => {
  const r = new LessonRun(LEASE_LESSON, { startAt: 'transfer', transferFault: 'no-helper' });
  const a = 'PC-A';
  assert.deepEqual(type(r, a, request).tips, []);
  fix(r);
  type(r,a,request);
  type(r,'PC-B',request,ping(P));
  assert.equal(r.isDone(),false);
  type(r,a,ping(P));
  assert.equal(r.isDone(),true);
  type(r,'R1','configure terminal','interface g0/0','no ip helper-address','end');
  type(r,a,ping(P));
  assert.ok(r.ctx().verified(a,P.SRV));
  assert.equal(r.isDone(),false, 'new leases must still work');
  type(r,'R1','conf t','int g0/0','ip helper-address ' + P.SRV,'end');
  assert.equal(r.isDone(),false, 'repair invalidates previous proof');
  type(r,a,ping(P));
  assert.equal(r.isDone(),true);
});

test('a direct lookup leaves the resolver cache alone and diagnosis does not fill it', () => {
  const r = new LessonRun(NAME_LESSON, { startAt: 'transfer', transferFault: 'old-cache' });
  const cache = () => r.eng.s.devices['PC-A'].dnsCache[serviceName(P)];
  assert.equal(cache().addr, parseIp(P['PC-B']));
  type(r,'PC-A','nslookup ' + serviceName(P));
  assert.equal(cache().addr, parseIp(P['PC-B']));
  const res = type(r,'PC-A',check(P));
  assert.match(res.frames[0].label,/Cached address/);
  assert.equal(r.isDone(), false);
  type(r,'PC-A','ipconfig /flushdns');
  assert.equal(r.isDone(), false);
  assert.equal(cache(),undefined);
  type(r,'PC-A','curl -i https://' + serviceName(P) + '/');
  assert.equal(r.isDone(),false,'a different path also returns 200');
  type(r,'PC-A',check(P));
  assert.equal(r.isDone(),true);
  type(r,'SRV','systemctl stop named');
  type(r,'PC-A',check(P));
  assert.equal(r.isDone(),false,'a working cache cannot conceal broken DNS');
});

test('a syntactically valid file still needs a higher serial, a live reload, and a named client test', () => {
  const r = new LessonRun(NAME_LESSON, { startAt: 'transfer', transferFault: 'old-zone' });
  editor(r, type(r,'SRV', 'nano ' + ZONE_FILE).editor, { bump: false });
  assert.equal(published(r.ctx()), false);
  type(r,'SRV','rndc reload');
  type(r,'PC-A',check(P));
  assert.equal(published(r.ctx()),true);
  assert.equal(r.isDone(),false);
  const f = type(r,'SRV','nano ' + ZONE_FILE).editor;
  r.saveFile(f.dev,f.path,f.text.replace('47 ;','48 ;'));
  type(r,'SRV','rndc reload');
  assert.equal(r.isDone(),false);
  type(r,'PC-A',check(P));
  assert.equal(r.isDone(),true);
});

test('restart and reset preserve the selected fault, the use of help, and the original site files', () => {
  const r = new LessonRun(NAME_LESSON, { startAt: 'transfer', transferFault: 'old-zone' });
  const original = r.eng.s.devices.SRV.files[ZONE_FILE];
  assert.ok(r.showMe());
  fix(r);
  const restored = new LessonRun(NAME_LESSON, { resume: r.save() });
  for (const run of [r,restored]) {
    if (run === r) run.reset();
    assert.equal(run.st.transferFault,'old-zone');
    assert.deepEqual(run.summary().gaveUp,['transfer']);
    assert.equal(run.eng.s.devices.SRV.files[ZONE_FILE],original);
    assert.equal(run.isDone(),false);
  }
});
