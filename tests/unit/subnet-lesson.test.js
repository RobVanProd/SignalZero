import test from 'node:test';
import assert from 'node:assert/strict';
import { SUBNET_LESSON as L, subnetProof } from '../../src/content/subnet-lesson.js';
import { SUBNET_BENCHES, SUBNET_SITES, SUBNET_FAULTS, assessAllocation, networkRow } from '../../src/content/subnet-plans.js';
import { healthUrl } from '../../src/content/service-bench.js';
import { parseIp, fmtMask, hostRange, overlaps, networkOf } from '../../src/engine/ipv4.js';
import { LessonRun } from '../../src/game/lesson.js';

const plan = v => ({lan:networkRow(v,'lan'),far:networkRow(v,'far')});
const set = (r, keys) => {
  for (const cmd of ['enable','configure terminal',...keys.flatMap(key => [
    'interface ' + (key === 'lan' ? 'g0/0' : 'g0/1'), 'ip address ' + r.v[key].first + ' ' + fmtMask(r.v[key].len)]),'end']) r.run('R1',cmd);
};
const verify = r => {
  r.run('R1','show ip route');
  r.run('PC-A','ping -n 1 ' + r.v.SRV);
  r.run('PC-B','ping -n 1 ' + r.v.SRV);
  r.run('PC-A','curl -i ' + healthUrl(r.v));
};

test('allocation is aligned, capacity is minimal, servers follow desks and highest clients test both edges', () => {
  for (const v of Object.values(SUBNET_BENCHES)) {
    const {lan,far} = v;
    for (const b of [lan,far]) {
      const net = parseIp(b.net);
      assert.equal(networkOf(net,b.len),net);
      const {count,first,last} = hostRange(net,b.len);
      assert.ok(count >= b.count + 1);
      assert.ok(hostRange(net,b.len + 1).count < b.count + 1);
      assert.equal(first,parseIp(b.first));
      assert.equal(last,parseIp(b.last));
      assert.ok(b.end < 256);
    }
    assert.equal(parseIp(far.net),parseIp(lan.last) + 2);
    assert.equal(v['PC-B'],lan.last);
    assert.equal(v.SRV,far.last);
    assert.equal(overlaps(parseIp(lan.net),lan.len,parseIp(far.net),far.len),false);
    assert.ok(assessAllocation(v,plan(v)).ok);
    for (const k of ['lan','far']) for (const field of ['start','last','end','len']) {
      for (const wrong of ['',-1,'12.1','0xff','04','1e2',256,plan(v)[k][field]+1]) {
        const copy = plan(v);
        copy[k][field] = wrong;
        assert.ok(!assessAllocation(v,copy).ok);
      }
    }
  }
  const a = SUBNET_BENCHES.N2;
  assert.equal(a.lan.count,30);
  assert.equal(a.lan.len,26);
  const bad = (key,change) => assessAllocation(a,{...plan(a),[key]:{...plan(a)[key],...change}}).reason;
  assert.match(bad('lan',{len:27}),/30 usable/);
  assert.match(bad('lan',{len:25}),/longer prefix/);
  assert.match(bad('lan',{start:0}),/another site/);
  assert.match(bad('far',{start:160}),/overlap/);
  assert.match(bad('far',{start:193}),/multiple/);
  assert.match(bad('far',{start:208}),/no gap/);
});

test('worksheet and guided steps survive boundaries, repair real IOS ports, and expose the asymmetric return path', () => {
  let r = new LessonRun(L);
  for (;r.step.id !== 'transfer';r.next()) {
    r = new LessonRun(L,{resume:r.save()});
    const step = r.step;
    if (step.kind === 'explain') continue;
    if (step.predict) r.predict(step.predict.options.findIndex(o => o.correct));
    assert.equal(r.isDone(),false,step.id);
    if (step.allocation) {
      assert.equal(r.submitAllocation({}).ok,false);
      assert.equal(r.isDone(),false);
      const seq = r.eng.s.changeSeq;
      assert.equal(r.submitAllocation(plan(r.v)).ok,true);
      assert.equal(r.eng.s.changeSeq,seq);
    }
    for (const {dev,text,words} of step.commands || []) {
      assert.ok(words.length);
      r.run(dev,text);
    }
    if (step.id === 'narrow') {
      assert.ok(r.ctx().reaches('PC-A','SRV'));
      assert.ok(!r.ctx().reaches('PC-B','SRV'));
      assert.match(r.lastFrames.frames.at(-1).reason,/no route to 192.168.86.62/);
    }
    if (step.id === 'practice') {
      set(r,['lan','far']);
      verify(r);
    }
    assert.ok(r.finishTask(),step.id);
    r.afterResult();
    if (step.check) assert.ok(r.answerCheck(step.check.options.findIndex(o => o.correct)).correct);
  }
});

for (const [j,site] of SUBNET_SITES.entries()) for (const [k,fault] of Object.keys(SUBNET_FAULTS).entries()) {
  test('different plan, measure and repair · ' + site + ' ' + fault, () => {
    const seed = j*4+k;
    const r = new LessonRun(L,{startAt:'transfer',seed});
    assert.equal(r.variant,site);
    assert.equal(r.st.transferFault,fault);
    assert.ok(subnetProof(r.ctx()).every(t => t.state === 'pending'));
    assert.equal(r.ctx().reaches('PC-A','SRV'),fault === 'desk-mask');
    assert.ok(!r.ctx().reaches('PC-B','SRV'));
    verify(r);
    const key = fault.startsWith('desk') ? 'lan' : 'far';
    set(r,[key]);
    verify(r);
    assert.equal(r.finishTask(),false,'even a repaired network still needs an address plan');
    assert.ok(r.submitAllocation(plan(r.v)).ok);
    assert.equal(r.isDone(),true);
    r.run('R1','configure terminal');
    r.run('R1','interface g0/0');
    r.run('R1','shutdown');
    r.run('R1','no shutdown');
    r.run('R1','end');
    assert.ok(!r.isDone());
    assert.equal(subnetProof(r.ctx()).filter(t => t.state === 'stale').length,4);
    verify(r);
    assert.ok(r.finishTask());
    assert.equal(r.afterResult(),'explain');
    r.answerExplain(fault);
    r.answerCheck(r.step.check.options.findIndex(o => o.fault === fault));
    r.next();
    assert.ok(r.summary().diagnosisRight);
    const b = L.draw(seed,r.st);
    assert.notEqual(b.transferSite,site);
    assert.notEqual(b.transferFault,fault);
  });
}
