// The course's daily plan, played by simulated learners (scripts/exam-learner.mjs). This shows that the plan leads
// somewhere, not that people learn like this.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SYLLABUS, POINTS } from '../../src/exam/syllabus.js';
import { Bank } from '../../src/exam/bank.js';
import { CONTENTS, PRACTICALS } from '../../src/exam/index.js';
import { Learner, chance, review, firstTime } from '../../scripts/exam-learner.mjs';
import * as X from '../../src/game/exam.js';

const { DAY } = X;
// chapters still being written are filled up with made-up questions
const contents = SYLLABUS.map(o => {
  const c = CONTENTS.find(x => x.id === o.id);
  if (c.items.length) return c;
  return { id: o.id, manual: [{ id: 'all', title: o.title, on: o.points.map(p => p.id), body: ['word '.repeat(1300)] }], items: o.points.flatMap(p => [0, 1, 'x0', 'x1'].map(k => ({ id: `${p.id.slice(o.id.length + 1)}-${k}`, on: [p.id], lv: k === 0 ? 1 : 2, exam: String(k).startsWith('x'), q: `${p.id} ${k} ${'word '.repeat(35)}`, a: 'right', x: [['a', '.'], ['b', '.'], ['c', '.']], why: '.' }))) };
});
const bank = new Bank({ contents, practicals: PRACTICALS });

test('the memory behaves as FSRS-5 describes it', () => {
  const m = firstTime(3);
  assert.equal(m.s, 3.173);
  assert.ok(Math.abs(chance(m, m.s) - 0.9) < 1e-9, 'after s days nine of ten are remembered');
  const good = review(m, 3, 3), late = review(m, 3, 9), hard = review(m, 2, 3), gone = review({ ...m, s: 20 }, 1, 20);
  assert.ok(good.s > 2 * m.s && late.s > good.s, 'recalling after a longer time helps more');
  assert.ok(hard.s > m.s && hard.s < good.s);
  assert.ok(gone.s < 5 && gone.d > m.d, 'what was forgotten is short-lived again and counts as harder');
});

test('doing what the course suggests for an hour a day leads to the bar, with a different question almost every time', () => {
  for (const seed of [1, 2]) {
    const l = new Learner(bank, { kind: 'steady', seed });
    // how often a point was asked with the question used for it the last time, though it has another one
    let same = 0, asked = 0;
    const last = new Map(), session = l.session.bind(l);
    l.session = ids => {
      for (const id of ids) for (const p of bank.pointsOf(id)) { if (last.has(p) && bank.about(p).length > 1 && l.st.items[id]?.box !== 0) { asked++; if (last.get(p) === id) same++; } last.set(p, id); }
      session(ids);
    };
    const r = l.run({ days: 150 });
    assert.ok(r.days && r.days <= 100, `ready on day ${r.days}, ${r.held} points held, papers ${r.papers}`);
    assert.ok(r.total < 100, `${r.total} hours`);
    assert.ok(r.answers < 10 * POINTS.size, `${r.answers} answers for ${POINTS.size} points`);
    assert.ok(same / asked < 0.1, `${same} of ${asked} times the same question again`);
    assert.ok(r.expected[1] > 80, `questions never seen, two weeks later: ${r.expected[1]}%`);
  }
});

test('half an hour a day takes longer and gets there too', () => {
  const r = new Learner(bank, { kind: 'steady', seed: 3, minutes: 30 }).run({ days: 250 });
  assert.ok(r.days && r.days <= 200, `ready on day ${r.days}`);
});

test('a slow learner reads every page, sits papers, and is never sent round in circles', () => {
  const l = new Learner(bank, { kind: 'slow', seed: 1 });
  const r = l.run({ days: 250 });
  assert.equal(Object.keys(l.st.read).length, SYLLABUS.length);
  assert.ok(r.papers.length >= 1);
  assert.ok(r.days, `ready within 250 days (${r.held} points held, papers ${r.papers})`);
});

test('a paper a week never runs out of new questions, even if every practice question was asked the day before', () => {
  const st = X.emptyExam(0), start = Date.UTC(2027, 0, 4);
  for (let week = 0; week < 52; week++) {
    const now = start + week * X.RULES.paper.again;
    st.seen = { ...st.seen, ...Object.fromEntries(bank.practice().map(id => [id, now - DAY])) };
    const paper = X.buildPaper(st, bank, { seed: week, now });
    const share = paper.list.filter(q => q.unseen).length / paper.list.length;
    assert.ok(share >= X.RULES.paper.unseen, `week ${week + 1}: ${Math.round(share * 100)}% new, so nobody could meet the bar any more`);
    const all = paper.list.map(() => 1);
    X.recordPaper(st, bank, paper, all, X.markPaper(paper, all), { now, secs: 5400, finished: true });
  }
});

test('someone who forgets everything overnight is not called ready, and the plan does not break', () => {
  const l = new Learner(bank, { kind: 'steady', seed: 1 });
  l.recalls = p => { const m = l.mind.get(p); return !!m && l.days(m) < 0.4; };
  const r = l.run({ days: 60 });
  assert.equal(r.days, null);
  assert.ok(r.held < POINTS.size / 2, `${r.held} points held`);
});

test('when there is nothing to do, the course says when to come back', () => {
  const l = new Learner(bank, { kind: 'steady', seed: 2 });
  let rests = 0;
  for (let day = 0; day < 100; day++) {
    l.now = l.start + day * DAY; l.today = 0;
    while (l.today < 90 && l.step());
    const s = X.nextStep(l.st, bank, { now: l.now });
    if (s.do !== 'rest') continue;
    rests++;
    assert.ok(s.at > l.now && s.at < l.now + 8 * DAY, `day ${day}: in ${((s.at - l.now) / DAY).toFixed(1)} days`);
    assert.notEqual(X.nextStep(l.st, bank, { now: s.at }).do, 'rest', 'and then there is something to do');
  }
  assert.ok(rests > 5);
});
