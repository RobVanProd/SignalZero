// Step 0 of the test in docs/EXAM_COURSE.md: what the file of a mock exam says, and when a condition is passed, failed or
// still open. The thresholds are registered in that document; the last test here holds them still.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { bank } from '../../src/exam/index.js';
import { mark, solution } from '../../src/exam/items.js';
import { Attempt } from '../../src/exam/practical.js';
import { buildPaper, emptyExam } from '../../src/game/exam.js';
import { resultFile, seenBefore, scoreStep0, inWords, STEP0 } from '../../src/game/exam-result.js';
import { evaluate, text, missed } from '../../scripts/exam-step0.mjs';

const NOW = Date.UTC(2026, 11, 25);
/** A mock exam somebody has handed in: every question answered by `give(item, i)`, the practicals left as they were. */
function sat(give, { seed = 7, byHand = true, before = seenBefore(emptyExam(NOW)), kind = 'full' } = {}) {
  const st = emptyExam(NOW), paper = buildPaper(st, bank, { kind, seed, now: NOW });
  const answers = {}, times = {};
  const results = paper.list.map((q, i) => {
    times[i] = 30.4;
    if (q.job) return new Attempt(bank.practical(q.job), q.seed).mark().score;
    const item = bank.item(q.id, q.seed);
    answers[i] = give(item, i);
    return mark(item, answers[i]).right ? 1 : 0;
  });
  st.last = { t: NOW, paper, answers, goals: {}, results, times, used: 4321.6, breaks: 0, byHand, before };
  return resultFile(st, bank);
}
/** An answer of the same kind that is not the right one. */
const wrong = item => ({ one: () => item.options.findIndex(o => !o.ok), many: () => item.options.map((o, i) => (o.ok ? -1 : i)).filter(i => i >= 0).slice(0, item.need), order: () => [...item.steps].reverse(), match: () => Object.fromEntries(item.pairs.map(([l], i) => [l, item.pairs[(i + 1) % item.pairs.length][1]])), type: () => 'no idea' })[item.kind]();
const person = (id, group, score, { byHand = true, defended = group === 'engineer' ? [] : undefined, kind = 'full' } = {}) => ({ id, group, defended, result: { what: 'mock exam', kind, score, secs: 3000, minutes: 90, byHand, breaks: 0, before: { pages: 0, questions: 0, exams: 0 }, questions: [{ n: 1, practical: true, secs: 600, score: 0.5 }, { n: 2, secs: 40, score: 0 }, { n: 3, secs: 40, score: 1 }] } });
const six = (e, n, o) => [...e.map((s, i) => person(`E${i + 1}`, 'engineer', s, o)), ...n.map((s, i) => person(`N${i + 1}`, 'novice', s))];
const verdicts = people => Object.fromEntries(scoreStep0(people).gates.map(g => [g.id, g.verdict]));

test('the file of a mock exam holds every question with the answer in words, the key and the time', () => {
  const kinds = new Set();
  // four exams, and further ones until a question with a drop-down, an order or pairs was among them: few questions are of that kind
  for (let seed = 1; seed <= 4 || (kinds.size < 3 && seed <= 40); seed++) {
    const right = sat(solution, { seed }), bad = sat(wrong, { seed });
    assert.equal(right.questions.length, 90);
    for (const q of right.questions.filter(x => !x.practical)) {
      assert.equal(q.score, 1, q.id);
      assert.equal(q.answer, q.key, q.id);
      assert.ok(q.key && q.q && q.why && q.secs === 30, q.id);
      kinds.add(bank.item(q.id, q.seed).kind);
    }
    for (const q of bad.questions.filter(x => !x.practical)) { assert.equal(q.score, 0, q.id); assert.notEqual(q.answer, q.key, q.id); assert.ok(q.answer, q.id); }
    assert.doesNotMatch(JSON.stringify(right), /undefined|\[object|\{\{|NaN/);
  }
  assert.ok(kinds.size >= 3, [...kinds].join());
  assert.equal(inWords(bank.item(bank.all().find(id => bank.item(id, 1).kind === 'one'), 1), undefined), '');
});

test('what stood beside a question goes into the file: printouts and tables as text, drawings by name', () => {
  const all = [1, 2, 3, 4, 5, 6, 7, 8].flatMap(seed => sat(solution, { seed }).questions).filter(q => !q.practical);
  for (const q of all) {
    const show = bank.item(q.id, q.seed).show;
    assert.equal(!!q.show, !!show, `${q.id}: ${JSON.stringify(show)?.slice(0, 120)}`);
  }
  assert.ok(all.some(q => q.show.includes('\n')), 'no printout met');
});

test('the file says nothing about who it was or on which computer', () => {
  assert.deepEqual(Object.keys(sat(solution)).sort(), ['before', 'breaks', 'byHand', 'domains', 'kind', 'minutes', 'questions', 'score', 'secs', 'seed', 't', 'v', 'what'].sort());
});

test('step 0 passes only with six people, and says so from the first one that fails it', () => {
  assert.equal(scoreStep0(six([0.9, 0.8, 0.7], [0.5, 0.4, 0.3])).verdict, 'passed');
  assert.deepEqual(verdicts(six([0.9, 0.8], [0.5, 0.4, 0.3])), { order: 'open', level: 'open', keys: 'open', time: 'open' });
  assert.deepEqual(verdicts(six([0.9, 0.8, 0.7], [0.5, 0.4])), { order: 'open', level: 'passed', keys: 'passed', time: 'passed' });
  assert.deepEqual(verdicts(six([0.69], [])), { order: 'open', level: 'failed', keys: 'open', time: 'open' });
  assert.deepEqual(verdicts([]), { order: 'open', level: 'open', keys: 'open', time: 'open' });
  assert.equal(scoreStep0([person('E1', 'engineer', 0.69)]).verdict, 'failed');
});

test('each condition of step 0 turns exactly at its registered threshold', () => {
  assert.equal(verdicts(six([0.9, 0.8, 0.7], [0.5, 0.4, 0.3])).level, 'passed');
  assert.equal(verdicts(six([0.9, 0.8, 0.6999], [0.5, 0.4, 0.3])).level, 'failed');
  assert.equal(verdicts(six([0.9, 0.8, 0.75], [0.75, 0.4, 0.3])).order, 'failed', 'as good as the best novice is not better');
  assert.equal(verdicts(six([0.9, 0.8, 0.76], [0.75, 0.4, 0.3])).order, 'passed');
  const keys = lists => { const p = six([0.9, 0.8, 0.8], [0.5, 0.4, 0.3]); lists.forEach((d, i) => { p[i].defended = d; }); return verdicts(p).keys; };
  assert.equal(keys([[2], [2], [2]]), 'passed');
  assert.equal(keys([[2, 1], [2], [2]]), 'failed');
  assert.equal(keys([[2, 1, 4, 5], null, null]), 'failed', 'four from one person are enough');
  assert.equal(keys([[2], null, [2]]), 'open', 'nobody has asked the second one yet');
  const p = six([0.9, 0.8, 0.8], [0.5, 0.4, 0.3]);
  p[1].result.byHand = false;
  assert.equal(verdicts(p).time, 'failed');
  p[1].result.byHand = true; p[4].result.byHand = false;
  assert.equal(verdicts(p).time, 'passed', 'the time is asked of the engineers only');
});

test('a short exam, a browser that was not fresh and an interruption are reported', () => {
  const p = six([0.9, 0.8, 0.8], [0.5, 0.4, 0.3]);
  p[0].result.kind = 'short'; p[1].result.before = { pages: 2, questions: 30, exams: 1 }; p[2].result.breaks = 1; p[3].result = null; p[4].result.before = null;
  const { warnings, gates } = scoreStep0(p);
  assert.equal(gates.find(g => g.id === 'level').verdict, 'open', 'a short exam does not count');
  for (const w of [/^E1: a "short" exam/, /^E2: not a fresh browser. Seen before: 2 pages, 30 questions, 1 mock exams/, /^E3: one interruption/, /^N1: no file/, /^N2: the file does not say/]) assert.ok(warnings.some(x => w.test(x)), `${w} in ${warnings.join(' | ')}`);
});

test('the report script reads a roster, refuses a wrong one, and prints the sheet to go through with an engineer', () => {
  const files = { 'e1.json': sat((item, i) => (i % 9 ? solution(item) : wrong(item))), 'n1.json': sat(wrong), 'log.json': { v: 1, sessions: [] } };
  const read = f => structuredClone(files[f]);
  const E = { id: 'E1', group: 'engineer', file: 'e1.json', defended: null }, N = { id: 'N1', group: 'novice', file: 'n1.json' };
  const miss = files['e1.json'].questions.filter(q => !q.practical && q.score < 1);
  const out = evaluate({ people: [{ ...E, defended: [miss[0].n] }, N] }, read);
  assert.equal(out.verdict, 'open');
  assert.match(text(out), /^Step 0: open\n/);
  assert.match(text(out), new RegExp(`Keys .*open +1: E1 no\\. ${miss[0].n}`));
  const sheet = missed(out.people[0]);
  for (const q of miss) for (const part of [`${q.n}. ${q.q}`, `Your answer: ${q.answer}`, `Key: ${q.key}`, `Reason: ${q.why}`]) assert.ok(sheet.includes(part), part);
  assert.match(missed(undefined), /Nobody/);
  const right = files['e1.json'].questions.find(q => q.score === 1).n;
  assert.throws(() => evaluate({ people: [{ ...E, defended: [right] }] }, read), /marked right/);
  assert.throws(() => evaluate({ people: [{ ...E, defended: [91] }] }, read), /no question 91/);
  assert.throws(() => evaluate({ people: [{ ...E, group: 'expert' }] }, read), /engineer or novice/);
  assert.throws(() => evaluate({ people: [E, E] }, read), /listed twice/);
  assert.throws(() => evaluate({ people: [{ ...E, file: 'log.json' }] }, read), /not saved from the report/);
  assert.throws(() => evaluate({ people: [1, 2, 3, 4].map(i => ({ ...E, id: `E${i}` })) }, read), /registered test has 3/);
});

test('the thresholds are the ones registered in docs/EXAM_COURSE.md', () => {
  const doc = fs.readFileSync(new URL('../../docs/EXAM_COURSE.md', import.meta.url), 'utf8');
  const row = k => doc.match(new RegExp(`^\\| ${k} \\| ([^|]+) \\|`, 'm'))[1];
  assert.match(row('Order'), /every engineer scores higher than every novice/);
  assert.match(row('Level'), /every engineer reaches 70 %/);
  assert.match(row('Keys'), /at most 3 of the 270 questions/);
  assert.match(row('Time'), /every engineer hands in before the clock ends/);
  assert.match(doc, /six people: three who hold Network\+ .*, three who have never dealt with networks/);
  assert.deepEqual(STEP0, { each: 3, level: 0.7, defended: 3 });
});
