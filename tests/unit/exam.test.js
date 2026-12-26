// The exam course's machinery: marking, evidence, spacing, papers, the bar for "ready". The content has its own test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SYLLABUS, DOMAINS, POINTS, EXAM } from '../../src/exam/syllabus.js';
import { Bank } from '../../src/exam/bank.js';
import { bank as course } from '../../src/exam/index.js';
import { normalize, present, mark, solution, answered, sameNumber } from '../../src/exam/items.js';
import { Attempt, fieldsOf, accepts } from '../../src/exam/practical.js';
import { rngOf } from '../../src/exam/rng.js';
import { inline, plain, marked, unmarked } from '../../src/exam/markup.js';
import { WORDS } from '../../src/exam/words.js';
import { IPV4_DRILLS } from '../../src/exam/ipv4-drills.js';
import { search } from '../../src/exam/search.js';
import { pickWords } from '../../src/ui/exam/words.js';
import { lab, reach } from '../../src/exam/lab.js';
import { hostAddr } from '../../src/engine/routing.js';
import { fmtIp } from '../../src/engine/ipv4.js';
import { createSession, execute } from '../../src/cli/index.js';
import * as X from '../../src/game/exam.js';

const { DAY, HOUR, RULES } = X;
const T0 = Date.UTC(2027, 0, 4, 9);

/** A bank with the real objectives and made-up questions: per point two for practice and two kept for papers. */
function madeUp({ reserve = 2 } = {}) {
  const contents = SYLLABUS.map(o => ({
    id: o.id, manual: [{ id: 'all', title: o.title, on: o.points.map(p => p.id), body: ['.'] }],
    items: o.points.flatMap(p => [0, 1, ...Array.from({ length: reserve }, (_, i) => `x${i}`)].map(k => ({
      id: `${p.id.slice(o.id.length + 1)}-${k}`, on: [p.id], lv: k === 0 ? 1 : 2, exam: String(k).startsWith('x'), q: `${p.id} ${k}`, a: 'right', x: [['a', '.'], ['b', '.'], ['c', '.']], why: '.',
    }))),
  }));
  const practicals = Object.fromEntries(SYLLABUS.filter(o => o.hands).map(o => [o.id, [{
    id: `job-${o.id.replace('.', '')}`, title: `Job ${o.id}`, on: [o.points[0].id], minutes: 5, exam: true, make: rng => ({ n: rng.int(1, 99) }), brief: () => 'Do it.',
    form: () => [{ key: 'n', label: 'Number', type: 'number' }, { key: 'm', label: 'Pick', pick: ['x', 'y'] }], key: d => ({ n: String(d.n), m: 'y' }), why: () => ({ n: '.', m: '.' }),
  }]]));
  return new Bank({ contents, practicals });
}

test('the syllabus has the published shape: 25 objectives, five weights that add up to 100, unique points', () => {
  assert.equal(SYLLABUS.length, 25);
  assert.equal(DOMAINS.reduce((a, d) => a + d.weight, 0), 100);
  assert.deepEqual(DOMAINS.map(d => SYLLABUS.filter(o => o.domain === d.id).length), [8, 4, 5, 3, 5]);
  assert.equal(POINTS.size, SYLLABUS.reduce((a, o) => a + o.points.length, 0));
  assert.deepEqual([EXAM.questions, EXAM.minutes, EXAM.pass], [90, 90, 720]);
  assert.deepEqual([...new Set(X.ORDER)].sort(), SYLLABUS.map(o => o.id), 'the learning order names every objective once');
});

test('every kind of question is marked by its key and by nothing else', () => {
  const one = normalize({ id: 'a', on: ['dns'], q: '?', a: 'yes', x: [['no', 'w'], ['nah', 'w'], ['nope', 'w']], why: '.' }, '1.4');
  assert.deepEqual([one.id, one.points, one.kind], ['1.4/a', ['1.4.dns'], 'one']);
  assert.deepEqual([0, 1, 2, 3].map(i => mark(one, i).right), [true, false, false, false]);
  const many = normalize({ id: 'b', on: ['dns'], q: '(Choose two.)', a: ['p', 'q'], x: [['r', 'w'], ['s', 'w'], ['t', 'w']], why: '.' }, '1.4');
  assert.equal(mark(many, [1, 0]).right, true);
  for (const bad of [[0], [0, 1, 2], [2, 3], []]) assert.equal(mark(many, bad).right, false, String(bad));
  const order = normalize({ id: 'c', on: ['dns'], q: '?', order: ['1st', '2nd', '3rd'], why: '.' }, '1.4');
  assert.equal(mark(order, ['1st', '2nd', '3rd']).right, true);
  assert.deepEqual(mark(order, ['1st', '3rd', '2nd']).parts, [true, false, false]);
  const match = normalize({ id: 'd', on: ['dns'], q: '?', match: [['A', '1'], ['B', '2'], ['C', '1']], extra: ['9'], why: '.' }, '1.4');
  assert.equal(mark(match, { A: '1', B: '2', C: '1' }).right, true);
  assert.equal(mark(match, { A: '1', B: '2' }).right, false);
  assert.deepEqual(present(match, rngOf(1)).right.slice().sort(), ['1', '2', '9'], 'a right side used twice is offered once');
  const type = normalize({ id: 'e', on: ['dns'], q: '?', type: ['show ip route'], hint: 'a command', why: '.' }, '1.4');
  for (const ok of ['show ip route', '  Show  IP   route ', 'show ip route.']) assert.equal(mark(type, ok).right, true, ok);
  for (const no of ['', 'show ip', null, undefined]) assert.equal(mark(type, no).right, false);
  for (const it of [one, many, order, match, type]) { assert.equal(mark(it, solution(it)).right, true); assert.equal(answered(it, null), false); }
});

test('options are shuffled, numbers stand in order, steps are never handed over solved', () => {
  const words = normalize({ id: 'a', on: ['dns'], q: '?', a: 'w', x: [['x', '.'], ['y', '.'], ['z', '.']], why: '.' }, '1.4');
  const first = Array.from({ length: 400 }, (_, s) => present(words, rngOf(s)).order[0]);
  for (const i of [0, 1, 2, 3]) assert.ok(first.filter(x => x === i).length > 60, `option ${i} comes first about as often as the others`);
  const nums = normalize({ id: 'b', on: ['dns'], q: '?', a: '62', x: [['64', '.'], ['30', '.'], ['126', '.']], why: '.' }, '1.4');
  assert.deepEqual(present(nums, rngOf(3)).order.map(i => nums.options[i].t), ['30', '62', '64', '126']);
  const big = normalize({ id: 'big', on: ['routing'], lv: 1, q: '?', a: '400,000 hours', x: [['50,000 hours', '.'], ['1,000,000 hours', '.'], ['900 hours', '.']], why: '.' }, '2.1');
  assert.deepEqual(present(big, rngOf(3)).order.map(i => big.options[i].t), ['900 hours', '50,000 hours', '400,000 hours', '1,000,000 hours']);
  for (const row of [['/8', '/16', '/20', '/24'], ['10.0.9.0', '10.0.20.0', '10.0.100.0', '192.168.1.0'], ['10.5.0.0/16', '10.5.8.0/21', '10.5.8.0/22', '10.5.12.0/22']]) {
    const nets = normalize({ id: 'n', on: ['dns'], q: '?', a: row[2], x: [row[3], row[0], row[1]].map(t => [t, '.']), why: '.' }, '1.4');
    assert.deepEqual(present(nets, rngOf(3)).order.map(i => nets.options[i].t), row);
  }
  const order = normalize({ id: 'c', on: ['dns'], q: '?', order: ['1', '2', '3'], why: '.' }, '1.4');
  for (const row of [['54 Mbps', '600 Mbps', '6.9 Gbps', '9.6 Gbps'], ['30 m', '100 m', '550 m', '10 km'], ['45 minutes', '2 hours', '1 day', '3 days'], ['−89 dBm', '−71 dBm', '−58 dBm', '5 dBm'], ['5 GHz', '6 GHz', '24 GHz', '60 GHz'], ['800 ms', '900 ms', '1 minute', '2 minutes']]) {
    const units = normalize({ id: 'u', on: ['dns'], q: '?', a: row[2], x: [row[3], row[0], row[1]].map(t => [t, '.']), why: '.' }, '1.4');
    assert.deepEqual(present(units, rngOf(5)).order.map(i => units.options[i].t), row, 'amounts are compared, not figures');
  }
  for (let s = 0; s < 200; s++) assert.equal(mark(order, present(order, rngOf(s)).steps).right, false);
});

test('a drill name that exists twice is refused, whatever chapter it comes from', () => {
  const drill = part => ({ id: 'mask', ...(part ? { lv: 1, each: { [part]: ['x'] } } : { on: ['x'], lv: 1 }), make: () => ({ q: '?', type: ['1'], why: '.' }) });
  const bankOf = (a, b) => new Bank({ contents: [{ id: '1.7', drills: [drill(a)] }, { id: '5.3', drills: [drill(b)] }], practicals: {}, figures: {}, words: [] });
  assert.throws(() => bankOf(null, null), /gen\/mask exists twice: in 1\.7 and in 5\.3/);
  assert.throws(() => bankOf('dns', 'dns'), /gen\/mask:dns/);
  assert.equal(bankOf('dns', 'ssh').drills.size, 2, 'the same name with other parts hides nothing');
});

test('inline markup and console marks', () => {
  assert.deepEqual(inline('a **b** `c` [[1.5]] [[M03|that night]]').map(x => [x.t, x.v]), [['text', 'a '], ['b', 'b'], ['text', ' '], ['code', 'c'], ['text', ' '], ['ref', '1.5'], ['text', ' '], ['ref', 'that night']]);
  assert.equal(plain('**x** and `y`'), 'x and y');
  assert.deepEqual(marked('a{{b}}c').map(x => x.hit), [false, true, false]);
  assert.equal(unmarked('a{{b}}c'), 'abc');
});

test('one good day is not evidence: a point is held after two right answers a day apart', () => {
  const bank = madeUp(), st = X.emptyExam(T0);
  const state = now => X.pointStates(st, bank, now).get('1.4.dns').state;
  assert.equal(state(T0), 'new');
  X.record(st, '1.4/dns-0', { right: true, now: T0 });
  X.record(st, '1.4/dns-1', { right: true, now: T0 + 2 * HOUR });
  assert.equal(state(T0 + 3 * HOUR), 'once', 'two different questions on the same day are one day');
  X.record(st, '1.4/dns-0', { right: true, now: T0 + RULES.gap + HOUR });
  assert.equal(state(T0 + DAY), 'held');
  assert.equal(state(T0 + DAY + RULES.fresh + DAY), 'fading');
  X.record(st, '1.4/dns-1', { right: false, now: T0 + 2 * DAY });
  assert.equal(state(T0 + 2 * DAY), 'seen', 'a wrong answer after that opens the point again');
  X.record(st, '1.4/dns-1', { right: true, now: T0 + 3 * DAY });
  assert.equal(state(T0 + 3 * DAY), 'held');
});

test('a guess and a second try minutes later are not evidence', () => {
  const bank = madeUp();
  for (const second of [{ right: true, sure: false }, { right: true, first: false }]) {
    const st = X.emptyExam(T0);
    X.record(st, '1.4/dns-0', { right: true, now: T0 });
    X.record(st, '1.4/dns-0', { ...second, now: T0 + 2 * DAY });
    assert.notEqual(X.pointStates(st, bank, T0 + 2 * DAY).get('1.4.dns').state, 'held', JSON.stringify(second));
  }
});

test('a point comes back after 1, 3, 7, 16 and 35 days, each time with the question asked longest ago or never', () => {
  const bank = madeUp(), st = X.emptyExam(T0);
  st.read['1.4'] = T0;
  X.record(st, '1.4/dns-0', { right: true, now: T0 });
  const gaps = [], asked = ['dns-0'];
  let now = T0;
  for (let i = 0; i < 6; i++) {
    const { due } = X.pointPlan(st, bank).get('1.4.dns');
    gaps.push(Math.round((due - now) / DAY));
    assert.deepEqual(X.dueList(st, bank, due - 1), [], 'not before its day');
    now = due;
    const [id, ...more] = X.dueList(st, bank, now);
    assert.deepEqual(more, [], 'one question is enough for a point');
    asked.push(id.split('/')[1]);
    X.record(st, id, { right: true, now });
  }
  assert.deepEqual(gaps, [1, 3, 7, 16, 35, 35]);
  assert.deepEqual(asked, ['dns-0', 'dns-1', 'dns-0', 'dns-1', 'dns-0', 'dns-1', 'dns-0']);
});

test('an early answer puts the day off but does not lengthen the wait, a wrong one costs two steps, and evening questions are due the next afternoon', () => {
  const bank = madeUp(), st = X.emptyExam(T0);
  st.read['1.4'] = T0;
  const plan = () => X.pointPlan(st, bank).get('1.4.dns');
  const answer = (k, days, right = true) => X.record(st, `1.4/dns-${k}`, { right, now: T0 + days * DAY });
  answer(0, 0);
  assert.equal(plan().due, T0 + 20 * HOUR);
  answer(1, 1);
  assert.equal(plan().step, 2);
  answer(0, 2);
  assert.deepEqual([plan().step, Math.round((plan().due - T0) / DAY)], [2, 5], 'two days early: still three days, counted from now');
  answer(1, 5); answer(0, 12);
  assert.equal(plan().step, 4);
  answer(1, 28, false);
  assert.equal(plan().step, 2, 'a slip does not throw away a month');
  assert.deepEqual(X.dueList(st, bank, T0 + 29 * DAY), [], 'the missed question itself asks about the point');
  assert.deepEqual(X.missedList(st, bank, T0 + 29 * DAY), ['1.4/dns-1']);
  answer(1, 29);
  assert.deepEqual([plan().step, Math.round((plan().due - T0) / DAY)], [2, 32]);
});

test('a missed question that was put right waits until the next day; one that was not is asked again at once', () => {
  const bank = madeUp(), st = X.emptyExam(T0);
  st.read['1.4'] = T0;
  X.record(st, '1.4/dns-0', { right: false, now: T0 });
  assert.deepEqual(X.missedList(st, bank, T0 + HOUR), ['1.4/dns-0']);
  X.record(st, '1.4/dns-0', { right: true, first: false, now: T0 + 60e3 });
  assert.deepEqual([X.missedList(st, bank, T0 + HOUR), X.dueList(st, bank, T0 + HOUR)], [[], []], 'an hour later it would only show what was just read');
  assert.deepEqual(X.missedList(st, bank, T0 + 14 * HOUR), ['1.4/dns-0']);
});

test('what a paper asked about pages nobody has opened does not turn into reviews', () => {
  const sat = bank => {
    const st = X.emptyExam(T0), paper = X.buildPaper(st, bank, { kind: 'full', seed: 1, now: T0 });
    X.recordPaper(st, bank, paper, paper.list.map(() => 0), X.markPaper(paper, paper.list.map(() => 0)), { now: T0, secs: 1, finished: true });
    assert.deepEqual([X.dueList(st, bank, T0 + 2 * DAY), X.missedList(st, bank, T0 + 2 * DAY), X.nextStep(st, bank, { now: T0 + 2 * DAY })], [[], [], { do: 'read', objective: X.ORDER[0] }]);
    return { st, paper };
  };
  // the real bank as well: its papers hold drills, which practice asks too
  assert.ok(sat(course).paper.list.some(x => course.isGenerated(x.id)));
  const bank = madeUp(), { st, paper } = sat(bank);
  st.read['1.4'] = T0;
  const missed = paper.list.filter(x => x.obj === '1.4').flatMap(x => bank.pointsOf(x.id));
  assert.deepEqual(X.dueList(st, bank, T0 + 2 * DAY).flatMap(id => bank.pointsOf(id)).sort(), [...new Set(missed)].sort(), 'once the page is open they do');
});

test('practice right after a paper goes for every point that was missed, not for the first pages of the course', () => {
  const st = X.emptyExam(T0);
  for (const o of SYLLABUS) st.read[o.id] = T0;
  const paper = X.buildPaper(st, course, { kind: 'full', seed: 4, now: T0 });
  const wrong = paper.list.filter((q, i) => i % 5 === 0), points = new Set(wrong.filter(q => !q.job).flatMap(q => course.pointsOf(q.id)));
  const { ids, unread } = X.afterPaper(st, course, wrong);
  assert.equal(unread, 0);
  assert.ok(ids.length && ids.length <= 20 && new Set(ids).size === ids.length);
  const asked = new Set(ids.flatMap(id => course.pointsOf(id)));
  assert.deepEqual([...points].filter(p => !asked.has(p)), []);
  // nobody is asked about a page that was never opened
  assert.deepEqual(X.afterPaper(X.emptyExam(T0), course, wrong), { unread: wrong.length, ids: [] });
  const some = { ...X.emptyExam(T0), read: { [wrong[0].obj]: T0 } }, few = X.afterPaper(some, course, wrong);
  assert.equal(few.unread, wrong.filter(q => q.obj !== wrong[0].obj).length);
  assert.deepEqual([...new Set(few.ids.map(id => course.objectiveOf(id)))], [wrong[0].obj]);
});

test('what was shown on a point still counts when a later version of the course no longer has the question', () => {
  const bank = madeUp(), st = X.emptyExam(T0), id = '1.4/dns-0', [p] = bank.pointsOf(id);
  st.read['1.4'] = T0;
  let clock = T0;
  for (const day of [0, 1]) {
    clock = T0 + day * DAY;
    const s = new X.Session(st, bank, [id], { clock: () => clock });
    s.answer(solution(s.cur.item)); s.next();
  }
  assert.equal(X.pointStates(st, bank, clock).get(p).state, 'held');
  bank.items.delete(id);
  assert.equal(bank.has(id), false);
  assert.equal(X.pointStates(X.openRecord(JSON.parse(JSON.stringify(st)), bank, clock), bank, clock).get(p).state, 'held');
});

test('a number counts however people write it, in questions and in practicals', () => {
  for (const [want, text, unit] of [['1433', '1,433'], ['1433', '1 433'], ['1022', '1,022.'], ['57.2', '57,2'], ['57.2', '57.2 W', 'watts'], ['99.95', '99,95 %', 'percent'], ['1200', '$1,200'], ['12', '12 links', 'links'], ['12', '12 lines', 'links'], ['64', '064']]) assert.ok(sameNumber(want, text, unit), `${text} for ${want}`);
  for (const [want, text, unit] of [['1433', '14,33'], ['1433', '1.433'], ['57.2', '57.2 kW', 'watts'], ['15', '1.5'], ['00001010', '1010'], ['7', ''], ['255.255.252.0', '255']]) assert.ok(!sameNumber(want, text, unit), `${text} for ${want}`);
  const item = normalize({ id: 'hosts', on: ['cidr'], q: 'How many hosts fit into a /22?', type: ['1022'], hint: 'a number', why: 'Two to the tenth, minus two.' }, '1.7');
  assert.ok(mark(item, '1,022').right && !mark(item, '1,024').right);
  const comma = n => n.replace(/^\d+/, w => w.replace(/\B(?=(\d{3})+$)/g, ','));
  let tried = 0;
  for (const def of course.practicals()) for (let seed = 1; seed <= 8; seed++) {
    const at = new Attempt({ ...def, console: null }, seed);
    for (const f of at.fields.filter(f => f.type === 'number')) {
      const want = at.key[f.key], text = String(want.show ?? [want].flat()[0]);
      if (!/^\d+(\.\d+)?$/.test(text)) continue;
      for (const t of [comma(text), ...(text.includes('.') ? [text.replace('.', ',')] : [])]) { tried++; assert.ok(accepts(f, want, t, at.answers), `${def.id} ${f.key}, seed ${seed}: ${t} for ${text}`); }
    }
  }
  assert.ok(tried > 200, `${tried} tried`);
});

test('a space between a number and its unit never decides, nor does the unit that was asked for', () => {
  const asks = (type, hint) => normalize({ id: 'u', on: ['dns'], q: 'How much?', type, hint, why: '.' }, '1.4');
  for (const [type, hint, good, bad] of [
    [['1440'], 'watts', ['1440', '1440W', '1440 w', '1,440W', '1440 watt', '1440watts'], ['1440 kW', '1440 V', '144 W']],
    [['4:25 am'], 'a time', ['4:25 am', '4:25am', '4:25 AM'], ['4:25 pm', '4:25pm', '4:52am']],
    [['7', '7 in', '7 inches', '7"'], 'inches', ['7in', '7 in', '7"', '7 "', '7inches'], ['7 cm', '70in']],
  ]) {
    const item = asks(type, hint);
    for (const t of good) assert.ok(mark(item, t).right, `${t} for ${type[0]}`);
    for (const t of bad) assert.ok(!mark(item, t).right, `${t} for ${type[0]}`);
  }
  const [field] = fieldsOf([{ key: 'a', type: 'text' }]);
  assert.deepEqual(['7in', '7 IN', '7 cm'].map(t => accepts(field, '7 in', t)), [true, true, false]);
  // whatever was accepted before is accepted still, and in its closed form too
  for (const item of course.all().filter(id => !course.isGenerated(id)).map(id => course.item(id, 1)).filter(i => i.kind === 'type')) for (const a of item.accept) {
    assert.ok(mark(item, a).right, `${item.id}: ${a}`);
    if (/^[\d.,:]+ [a-z%"]+$/i.test(a)) assert.ok(mark(item, a.replace(' ', '')).right, `${item.id}: ${a} without its space`);
  }
});

test('abbreviations: missed ones first when they are due, before that the ones never asked', () => {
  const st = X.emptyExam(T0), pick = (now, n = 20) => pickWords(st, course.decks.short, now, n, rngOf('w', now));
  const answer = (ids, right, now) => { for (const id of ids) { X.record(st, id, { right, now }); if (!right) X.record(st, id, { right: true, first: false, now }); } };
  const first = pick(T0), missed = first.slice(0, 7);
  answer(missed, false, T0); answer(first.slice(7), true, T0);
  const second = pick(T0 + HOUR);
  assert.ok(second.every(id => !first.includes(id)), 'an hour later: twenty new ones');
  answer(second, true, T0 + HOUR);
  const next = pick(T0 + DAY);
  assert.deepEqual(new Set(next.slice(0, 7)), new Set(missed), 'the next day: the missed ones');
  assert.ok(next.slice(7).every(id => !st.items[id]), 'then new ones, before those that are known');
  answer(WORDS.map(w => `word/${w.a}`).filter(id => !st.items[id]), true, T0 + DAY);
  assert.ok(pick(T0 + DAY + HOUR).slice(7).every(id => st.items[id].due <= T0 + DAY + HOUR), 'when all have been asked: what is due');
});

test('the zone file exercise wants the dot after a full name, because leaving it out is one of the faults it teaches', () => {
  let tried = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const at = new Attempt(course.practical('dns-zone'), seed);
    for (const f of at.fields.filter(f => ['cname', 'ns', 'ptr'].includes(f.key))) {
      const name = at.key[f.key].show;
      assert.ok(name.endsWith('.') && accepts(f, at.key[f.key], name) && accepts(f, at.key[f.key], ` ${name.toUpperCase()} `));
      assert.ok(!accepts(f, at.key[f.key], name.slice(0, -1)));
      tried++;
    }
    const second = at.fields.find(f => f.key === 'mx2'), full = `20 mail2.${at.d.dom}`;
    if (second) assert.deepEqual(['20 mail2', `${full}.`, full, '5 mail2', '10 mail2'].map(t => accepts(second, at.key.mx2, t)), [true, true, false, false, false]);
  }
  assert.ok(tried > 80);
});

test('a session asks new points first, mixes objectives, and brings a missed question back', () => {
  const bank = madeUp(), st = X.emptyExam(T0);
  const ids = X.choose(st, bank, { size: 12, objective: '1.4', now: T0, seed: 5 });
  assert.equal(ids.length, 12);
  assert.equal(new Set(ids.flatMap(id => bank.pointsOf(id))).size, 12, 'twelve questions open twelve points');
  assert.ok(ids.every(id => !bank.items.get(id).exam), 'questions kept for papers never come up in practice');
  assert.deepEqual(X.choose(st, bank, { size: 12, now: T0 }), [], 'nothing has been opened yet');

  st.read['1.4'] = st.read['1.1'] = T0;
  const mixed = X.choose(st, bank, { size: 12, now: T0, seed: 1 }).map(id => bank.objectiveOf(id));
  assert.deepEqual([...new Set(mixed)].sort(), ['1.1', '1.4']);
  assert.ok(mixed.filter((o, i) => o === mixed[i - 1]).length <= Math.abs(12 - 2 * mixed.filter(o => o === '1.1').length), 'neighbors differ where possible');

  let clock = T0;
  const s = new X.Session(st, bank, ids.slice(0, 6), { seed: 9, clock: () => (clock += 1000) });
  const missed = s.cur.id;
  assert.equal(s.answer(1).right, false);
  assert.equal(s.answer(0), null, 'an answer cannot be changed after it was marked');
  s.next();
  const turns = [];
  while (!s.done) { turns.push(s.cur.id); assert.equal(s.answer(0).right, true); s.next(); }
  assert.equal(turns.indexOf(missed), 3, 'it comes back after three others');
  assert.deepEqual([s.summary().asked, s.summary().right, s.summary().missed.map(i => i.id)], [6, 5, [missed]]);
  assert.equal(st.items[missed].box, 0, 'known on the second try is not known yet');
});

test('a paper has the published weights, no repeats, practicals first, and unseen questions while there are any', () => {
  const bank = madeUp(), st = X.emptyExam(T0);
  for (const kind of ['full', 'half', 'short']) {
    const P = X.PAPERS[kind], paper = X.buildPaper(st, bank, { kind, seed: 3, now: T0 });
    assert.equal(paper.list.length, P.questions);
    const jobs = paper.list.filter(x => x.job);
    assert.equal(jobs.length, P.practicals);
    assert.ok(paper.list.slice(0, jobs.length).every(x => x.job), 'practicals stand first');
    assert.equal(new Set(paper.list.map(x => x.job || x.id)).size, P.questions);
    const by = DOMAINS.map(d => paper.list.filter(x => x.domain === d.id).length);
    by.forEach((n, i) => assert.ok(Math.abs(n - (P.questions * DOMAINS[i].weight) / 100) < 1, `${kind}: domain ${i + 1} has ${n}`));
  }
  assert.deepEqual(X.buildPaper(st, bank, { seed: 3, now: T0 }), X.buildPaper(st, bank, { seed: 3, now: T0 }), 'the same seed is the same paper');
  const used = new Set();
  for (let k = 0; k < 3; k++) {
    const paper = X.buildPaper(st, bank, { kind: 'full', seed: 100 + k, now: T0 });
    const fresh = paper.list.filter(x => !x.job && !used.has(x.id)).length;
    assert.equal(fresh, paper.list.filter(x => !x.job).length, `paper ${k + 1} repeats nothing`);
    for (const x of paper.list) if (!x.job) used.add(x.id);
    X.recordPaper(st, bank, paper, paper.list.map(() => 1), X.markPaper(paper, paper.list.map(() => 1)), { now: T0 + k * DAY, secs: 1, finished: true });
  }
});

test('a question is new until it was shown, and again after two months; a drill always', () => {
  const bank = madeUp(), st = X.emptyExam(T0), [a, b] = bank.practice().filter(id => !bank.isGenerated(id)), drill = bank.all().find(id => bank.isGenerated(id));
  X.record(st, a, { right: true, now: T0 });
  (st.seen ||= {})[b] = T0;
  for (const [days, want] of [[1, false], [59, false], [61, true]]) for (const id of [a, b]) assert.equal(X.isNew(st, bank, id, T0 + days * DAY), want, `${id} after ${days} days`);
  assert.equal(X.isNew(st, bank, bank.practice().find(id => id !== a && id !== b && !bank.isGenerated(id)), T0), true);
  if (drill) { X.record(st, drill, { right: true, now: T0 }); assert.equal(X.isNew(st, bank, drill, T0), true); }
  assert.throws(() => X.buildPaper(st, bank, { seed: 1 }), /needs the time/);
});

test('a paper that was open in two tabs counts once, and one that was leafed through and thrown away has been seen', () => {
  const bank = madeUp(), st = X.emptyExam(T0), paper = X.buildPaper(st, bank, { seed: 5, now: T0 });
  const all = paper.list.map(() => 1), hand = at => X.recordPaper(st, bank, paper, all, X.markPaper(paper, all), { now: at, secs: 60, finished: true });
  assert.equal(hand(T0), true);
  assert.equal(hand(T0 + HOUR), false, 'the other tab hands in the same paper');
  assert.equal(st.papers.length, 1);
  const next = X.buildPaper(st, bank, { seed: 6, now: T0 + DAY }), written = next.list.flatMap((q, i) => (q.job ? [] : [i]));
  st.running = { paper: next, answers: {}, times: Object.fromEntries(written.slice(0, 40).map(i => [i, 12])) };
  X.dropPaper(st, T0 + DAY);
  assert.equal(st.running, null);
  assert.equal(st.papers.length, 1, 'it is not marked');
  assert.deepEqual([...new Set(written.map((i, k) => `${k < 40} ${X.isNew(st, bank, next.list[i].id, T0 + 2 * DAY)}`))], ['true false', 'false true'], 'what was looked at is not new any more, the rest is');
});

test('the manual is found by what people type, however they spell it', () => {
  const first = q => search(course, q)[0]?.obj, among = q => search(course, q).map(h => `${h.obj}#${h.id}`);
  for (const [q, obj] of [['nat', '2.1'], ['cat6', '1.5'], ['cat 6a', '1.5'], ['rj-45', '1.5'], ['5ghz', '2.3'], ['2.4 ghz', '2.3'], ['wifi', '5.4'], ['802.1x', '2.3'], ['syslog levels', '3.2'], ['spanning-tree', '2.2'], ['mttr', '3.3'], ['subnetting', '1.7'], ['apipa', '1.7'], ['osi', '1.1']]) assert.equal(first(q), obj, q);
  assert.deepEqual(among('e-mail'), among('email'));
  assert.deepEqual(among('mail'), among('email'));
  assert.ok(search(course, 'mail', 99).some(h => h.id === 'people'), 'what a text calls an email is found under "mail"');
  assert.deepEqual(among('rj45'), among('rj-45'));
  for (const q of ['', ' ', 'a', '(', '*', '[x', 'c++', 'xyzzy']) assert.deepEqual(search(course, q), [], JSON.stringify(q));
});

test('a paper passes at 85% overall, 75% in every domain, mostly unseen, finished in time, and full length', () => {
  const ok = { kind: 'full', finished: true, score: 0.85, domains: [0.75, 0.9, 0.9, 0.9, 0.9], unseen: 0.67 };
  assert.equal(X.paperPasses(ok), true);
  for (const change of [{ kind: 'half' }, { finished: false }, { score: 0.849 }, { domains: [0.74, 1, 1, 1, 1] }, { unseen: 0.6 }]) assert.equal(X.paperPasses({ ...ok, ...change }), false, JSON.stringify(change));
  const bank = madeUp(), paper = X.buildPaper(X.emptyExam(T0), bank, { seed: 1, now: T0 });
  const res = X.markPaper(paper, paper.list.map((x, i) => (x.job ? 0.5 : i % 2)));
  const want = paper.list.reduce((a, x, i) => a + (x.job ? 0.5 : i % 2), 0) / paper.list.length;
  assert.ok(Math.abs(res.score - want) < 1e-9);
  assert.equal(X.markPaper(paper, []).score, 0, 'what was not answered is wrong');
});

test('ready means all four conditions, and each of them alone can say no', () => {
  const bank = madeUp(), st = X.emptyExam(T0);
  const now = T0 + 3 * DAY;
  const says = tickets => X.readiness(st, bank, { now, tickets }).map(c => c.ok);
  assert.deepEqual(says(0), [false, false, false, false]);
  for (const id of bank.practice()) for (const t of [T0, T0 + DAY]) X.record(st, id, { right: true, now: t });
  assert.deepEqual(says(0), [true, false, false, false]);
  for (const p of bank.practicals()) for (const t of [T0, T0 + DAY]) X.recordJob(st, p.id, { seed: 1, score: 1, aided: false, now: t, secs: 60 });
  assert.deepEqual(says(0), [true, true, false, false]);
  const good = { t: now, kind: 'full', finished: true, score: 0.9, domains: [0.9, 0.9, 0.9, 0.9, 0.9], unseen: 1 };
  st.papers.push(good);
  assert.deepEqual(says(9), [true, true, false, true], 'one paper is not two');
  st.papers.push({ ...good, score: 0.5 }, good);
  assert.deepEqual(says(9), [true, true, false, true], 'two good ones with a bad one between are not two in a row');
  st.papers.push(good);
  assert.deepEqual(says(9), [true, true, true, true]);
  // one objective nobody practiced: 95% overall may still hold, but no objective may be left behind
  for (const id of bank.practice()) if (bank.objectiveOf(id) === '1.6') delete st.items[id];
  assert.equal(says(9)[0], false);
  assert.deepEqual(X.readiness(st, bank, { now, tickets: 9 })[0].weak, ['1.6']);
});

test('a practical done with help, badly, or twice on one day does not count', () => {
  const st = X.emptyExam(T0);
  const run = (...tries) => { st.jobs = {}; for (const [score, aided, now] of tries) X.recordJob(st, 'j', { seed: 1, score, aided, now, secs: 1 }); return X.jobState(st, 'j').state; };
  assert.equal(run([1, true, T0], [1, true, T0 + DAY]), 'seen');
  assert.equal(run([0.89, false, T0], [0.89, false, T0 + DAY]), 'seen');
  assert.equal(run([1, false, T0], [1, false, T0 + HOUR]), 'once');
  assert.equal(run([1, false, T0], [0.9, false, T0 + DAY]), 'held');
});

test('a practical keeps its first attempt, unaided scores and spaced passes after many retries', () => {
  const st = X.emptyExam(T0), id = 'new-desk';
  const check = (n, score, now, aided = false) => {
    X.recordJob(st, id, { seed: n, score, aided, now, secs: 90 });
    return X.jobState(st, id);
  };
  assert.equal(check(0, 1, T0, true).best, null);
  const pass = T0 + HOUR;
  assert.equal(check(1, 0.92, pass).recheckAt, pass + X.RULES.gap);
  for (let i = 2; i < 30; i++) check(i, 1, pass + i * 1000, true);
  assert.equal(check(30, 0.95, pass + X.RULES.gap - 1).state,'once');
  const done = check(31, 0.90, pass + X.RULES.gap);
  assert.equal(done.state, 'held');
  assert.equal(done.recheckAt, null);
  for (let i = 32; i < 80; i++) check(i, 0.5, pass + i * HOUR);
  assert.equal(st.jobs[id].length, 12);
  assert.deepEqual(st.jobs[id].slice(0,4).map(x=>x.seed), [0, 1, 30, 31]);
  const restored = X.openRecord(JSON.parse(JSON.stringify(st)), course, pass + 80 * HOUR);
  assert.equal(X.jobState(restored, id).state, 'held');
  assert.equal(X.jobState(restored, id).best, 0.95);
  assert.equal(X.jobState(restored, id).last, pass + 79 * HOUR);
});

test('someone who only guesses never gets there, someone who knows two thirds fails the papers', () => {
  const bank = madeUp({ reserve: 3 });
  const sit = (know, seed) => {
    const rng = rngOf('student', know, seed), st = X.emptyExam(T0);
    const paper = X.buildPaper(st, bank, { kind: 'full', seed, now: T0 });
    // knows a point or guesses one of four; a practical is worth what is known
    const got = paper.list.map(x => (x.job ? know : rng.chance(know) || rng.chance(0.25) ? 1 : 0));
    const res = X.markPaper(paper, got);
    return X.paperPasses({ kind: 'full', finished: true, score: res.score, domains: res.domains.map(d => d.score), unseen: res.unseen });
  };
  const rate = know => Array.from({ length: 200 }, (_, s) => sit(know, s)).filter(Boolean).length / 200;
  assert.equal(rate(0), 0);
  assert.ok(rate(0.67) < 0.05, `knows 67%: passes ${rate(0.67)}`);
  assert.ok(rate(0.95) > 0.9, `knows 95%: passes ${rate(0.95)}`);
});

test('one step at a time: read, practice, then the practical, and piled-up reviews come first', () => {
  const bank = madeUp(), st = X.emptyExam(T0);
  assert.deepEqual(X.nextStep(st, bank, { now: T0 }), { do: 'read', objective: X.ORDER[0] });
  st.read['1.1'] = T0;
  assert.equal(X.nextStep(st, bank, { now: T0 }).do, 'practice');
  for (const id of bank.practice().filter(i => bank.objectiveOf(i) === '1.1')) X.record(st, id, { right: true, now: T0 });
  assert.deepEqual(X.nextStep(st, bank, { now: T0 }), { do: 'read', objective: '1.7' });
  st.read['1.7'] = T0;
  for (const id of bank.practice().filter(i => bank.objectiveOf(i) === '1.7').slice(0, 14)) X.record(st, id, { right: true, now: T0 });
  assert.equal(X.nextStep(st, bank, { now: T0 }).do, 'practice');
  for (const id of bank.practice().filter(i => bank.objectiveOf(i) === '1.7')) X.record(st, id, { right: true, now: T0 });
  assert.deepEqual(X.nextStep(st, bank, { now: T0 }), { do: 'practical', job: 'job-17', title: 'Job 1.7', objective: '1.7', state: 'new' });
  assert.equal(X.nextStep(st, bank, { now: T0 + 2 * DAY }).do, 'review', 'more than fifteen points of two pages are waiting');
  // failed: not again on the same day, the course goes on; passed: again after a week
  X.recordJob(st, 'job-17', { seed: 1, score: 0.5, aided: false, now: T0, secs: 60 });
  assert.deepEqual(X.nextStep(st, bank, { now: T0 + HOUR }), { do: 'read', objective: '1.4' });
  const rested = t => { for (const id of X.dueList(st, bank, t)) X.record(st, id, { right: true, now: t }); return X.nextStep(st, bank, { now: t }); };
  assert.equal(rested(T0 + DAY).state, 'seen');
  X.recordJob(st, 'job-17', { seed: 2, score: 1, aided: false, now: T0 + DAY, secs: 60 });
  assert.equal(rested(T0 + 5 * DAY).do, 'read');
  assert.deepEqual([rested(T0 + 8 * DAY).do, rested(T0 + 8 * DAY).state], ['practical', 'once']);
});

test('practical fields: text is forgiving about form, lists are not about content', () => {
  const [text, many, order] = fieldsOf([{ key: 'a', type: 'text' }, 'words', { grid: { cols: ['x'], rows: [[{ key: 'b', many: ['p', 'q', 'r'] }]] } }, { key: 'c', order: ['1', '2'] }]);
  assert.deepEqual([text.kind, many.kind, order.kind], ['text', 'many', 'order']);
  for (const s of ['10.0.0.0/8', ' 10.0.0.0 / 8 ', '10.0.0.0/8.']) assert.equal(accepts(text, '10.0.0.0/8', s), true, s);
  assert.equal(accepts(text, ['a', 'b'], 'B'), true);
  assert.equal(accepts(text, { test: s => Number(s) > 5, show: '6 or more' }, '7'), true);
  const after = { test: (s, all) => s === String(Number(all.first) + 1), show: 'one more than the first' };
  assert.deepEqual([accepts(text, after, '8', { first: '7' }), accepts(text, after, '8', { first: '5' }), accepts(text, after, '8')], [true, false, false], 'a key may look at the other answers');
  assert.equal(accepts(many, ['p', 'q'], ['q', 'p']), true);
  assert.equal(accepts(many, ['p', 'q'], ['p']), false);
  assert.equal(accepts(order, ['1', '2'], ['2', '1']), false);
});

test('a practical never starts solved, and "nothing else broke" earns nothing by itself', () => {
  const def = { id: 't', make: () => ({}), brief: () => 'x', form: () => [{ key: 'o', order: ['a', 'b'] }], key: () => ({ o: ['a', 'b'] }), why: () => ({ o: '.' }) };
  for (let s = 0; s < 50; s++) assert.equal(new Attempt(def, s).mark().right, 0);
  const four = { ...def, form: () => [{ key: 'o', order: ['d', 'c', 'b', 'a'] }], key: () => ({ o: ['a', 'b', 'c', 'd'] }) };
  for (let s = 0; s < 3000; s++) assert.equal(new Attempt(four, s).mark().right, 0, `seed ${s}`);
  const net = { id: 'n', console: ['PC1'], make: () => ({}), brief: () => 'x', net: () => lab({ PC1: { pc: 'linux', ip: '10.0.0.1/24' }, PC2: { pc: 'linux', ip: '10.0.0.2/24' }, SW: { switch: {} } }, ['PC1 - SW Gi0/1', 'PC2 - SW Gi0/2']),
    tasks: () => [{ key: 'new', text: 'n', check: e => reach(e, 'PC1', '10.0.0.9'), why: '.' }, { key: 'old', keep: true, text: 'o', check: e => reach(e, 'PC1', '10.0.0.2'), why: '.' }] };
  const a = new Attempt(net, 1);
  assert.deepEqual(a.mark().parts.map(p => p.ok), [false, false]);
});

test('a list that has been sorted stays sorted over a break and in the report, and sorting counts as work', () => {
  let lists = 0;
  for (const def of course.practicals()) for (let seed = 1; seed <= 4; seed++) {
    const at = new Attempt({ ...def, console: null }, seed);
    for (const f of at.fields.filter(q => q.kind === 'order')) {
      lists++;
      assert.equal(at.touched(), false, `${def.id}: nothing done yet`);
      at.answers[f.key] = [...at.key[f.key]];
      assert.equal(at.touched(), true, `${def.id}: sorted`);
      const later = new Attempt({ ...def, console: null }, seed, JSON.parse(JSON.stringify(at.answers)));
      assert.deepEqual(later.answers[f.key], at.key[f.key]);
      assert.equal(later.mark().parts.find(q => q.key === f.key).ok, true);
    }
  }
  assert.ok(lists >= 4, `${lists} lists`);
});

test('the lab builder makes working networks: VLANs, trunks, routes, services', () => {
  const eng = lab({
    R1: { router: { 'Gi0/0': '203.0.113.2/30', 'Gi0/1.10': { vlan: 10, ip: '10.1.10.1/24' }, 'Gi0/1.20': { vlan: 20, ip: '10.1.20.1/24' } }, routes: [['0.0.0.0/0', '203.0.113.1']] },
    R2: { router: { 'Gi0/0': '203.0.113.1/30', 'Gi0/1': '198.51.100.1/24' }, routes: [['10.1.0.0/16', '203.0.113.2']] },
    SW1: { switch: { 'Gi0/1': { trunk: [10, 20] }, 'Gi0/5': { access: 10 }, 'Gi0/6': { access: 20 } }, vlans: { 10: 'OFFICE', 20: 'VOICE' } },
    PC1: { pc: 'windows', ip: '10.1.10.20/24', gw: '10.1.10.1' },
    SRV: { pc: 'linux', ip: '10.1.20.5/24', gw: '10.1.20.1', listen: ['tcp/443'] },
    OUT: { pc: 'linux', ip: '198.51.100.7/24', gw: '198.51.100.1' },
  }, ['R1 Gi0/1 - SW1 Gi0/1', 'PC1 - SW1 Gi0/5', 'SRV - SW1 Gi0/6', 'R1 Gi0/0 - R2 Gi0/0', 'OUT - R2 Gi0/1']);
  assert.equal(reach(eng, 'PC1', '10.1.20.5'), true);
  assert.equal(reach(eng, 'PC1', '10.1.20.5', 'tcp', 443), true);
  assert.equal(reach(eng, 'PC1', '10.1.20.5', 'tcp', 80), false);
  assert.equal(reach(eng, 'PC1', '198.51.100.7'), true);
  assert.equal(reach(eng, 'PC1', '10.1.30.5'), false);
});

test('a lab PC that waits for DHCP ends as a real one does: 169.254 on Windows, no address on Linux', () => {
  const eng = lab({
    SW1: { switch: {} },
    WIN: { pc: 'windows', dhcp: true },
    LIN: { pc: 'linux', dhcp: true },
  }, ['WIN - SW1 Gi0/1', 'LIN - SW1 Gi0/2']);
  const D = eng.s.devices;
  assert.match(fmtIp(hostAddr(eng, D.WIN).addr), /^169\.254\./);
  assert.ok(!hostAddr(eng, D.LIN)?.addr);
  const said = execute(eng, createSession(eng, 'WIN'), 'ipconfig').lines.map(l => l.text ?? l).join('\n');
  assert.match(said, /^ {3}Autoconfiguration IPv4 Address\. \. : 169\.254\.\d+\.\d+$/m);
  assert.deepEqual(eng.s.changeLog, []);
});

test('the abbreviations: each explained once, and every question has four different answers', () => {
  assert.equal(new Set(WORDS.map(w => w.a)).size, WORDS.length);
  const bank = new Bank({ contents: [], words: WORDS });
  for (const w of WORDS) {
    assert.ok(w.t && w.m && !/^the same/i.test(w.m), w.a);
    for (let s = 0; s < 6; s++) { const it = bank.item(`word/${w.a}`, s); assert.equal(new Set(it.options.map(o => o.t)).size, 4, `${w.a} ${s}`); assert.equal(it.options.filter(o => o.ok).length, 1); }
  }
});

// The answers are checked against sets of addresses written as strings of bits, not with the functions that made them.
test('generated IPv4 questions: 250 variants of each have exactly one right answer', () => {
  const num = s => s.split('.').reduce((a, b) => a * 256 + Number(b), 0);
  const bits = s => num(s).toString(2).padStart(32, '0');
  const same = (a, b, len) => bits(a).slice(0, len) === bits(b).slice(0, len);
  const special = (a, len) => /^(0+|1+)$/.test(bits(a).slice(len));
  const kindOf = v => { const [x, y] = v.split('.').map(Number); return x === 10 || (x === 172 && y >= 16 && y <= 31) || (x === 192 && y === 168) ? 'Private' : x === 127 ? 'Loopback' : x === 169 && y === 254 ? 'Link-local (APIPA)' : x >= 224 && x <= 239 ? 'Multicast' : 'Public'; };
  for (const d of IPV4_DRILLS) for (const arg of d.each ? Object.keys(d.each) : [null]) for (let s = 0; s < 250; s++) {
    const q = d.make(rngOf('t', d.id, arg, s), arg), a = q.type ? q.type[0] : q.a, wrong = (q.x || []).map(x => x[0]), at = `${d.id} ${s}: ${q.q} ${a}`;
    if (q.x) assert.equal(new Set([a, ...wrong]).size, 4, at);
    assert.doesNotMatch(JSON.stringify(q), /undefined|NaN/, at);
    const [, ip, len] = /IP address (\S+)\/(\d+)\./.exec(q.q) || [];
    if (d.id === 'limits') {
      const pre = bits(ip).slice(0, Number(len)), net = parseInt(pre.padEnd(32, '0'), 2), end = parseInt(pre.padEnd(32, '1'), 2);
      assert.equal(num(a), /the network address of/.test(q.q) ? net : /broadcast/.test(q.q) ? end : /first/.test(q.q) ? net + 1 : end - 1, at);
    }
    if (d.id === 'neighbors') { assert.ok(same(a, ip, Number(len)) && !special(a, Number(len)), at); for (const w of wrong) assert.ok(!same(w, ip, Number(len)), `${at} / ${w}`); }
    if (d.id === 'hosts') { const l = Number(/prefix \/(\d+)/.exec(q.q)?.[1] ?? bits(/mask (\S+) have/.exec(q.q)[1]).replace(/0+$/, '').length); assert.equal(Number(a.replace(/,/g, '')), 2 ** (32 - l) - 2, at); }
    if (d.id === 'fit') { const need = Number(/accommodate ([\d,]+)/.exec(q.q)[1].replace(/,/g, '')) + 1, l = Number(a.slice(1)); assert.ok(2 ** (32 - l) - 2 >= need && 2 ** (31 - l) - 2 < need, at); }
    if (d.id === 'mask') { const [l, m] = a.startsWith('/') ? [Number(a.slice(1)), /mask (\S+)\?/.exec(q.q)[1]] : [Number(/\/(\d+)/.exec(q.q)[1]), a]; assert.equal(bits(m), '1'.repeat(l).padEnd(32, '0'), at); }
    if (d.id === 'summary') { const nets = q.q.match(/[\d.]+\/24/g), n = { Two: 2, Four: 4, Eight: 8 }[/^\w+/.exec(q.q)[0]]; const exact = r => { const [b, l] = r.split('/'); return nets.every(x => same(x.split('/')[0], b, Number(l))) && 2 ** (24 - l) === n && !/1/.test(bits(b).slice(Number(l))); }; assert.ok(exact(a), at); for (const w of wrong) assert.ok(!exact(w), `${at} / ${w}`); }
    if (d.id === 'cut') { const [, b, f, t] = /divides (\S+)\/(\d+) into .*?\/(\d+)/.exec(q.q); if (/How many/.test(q.q)) assert.equal(Number(a.replace(/,/g, '')), 2 ** (t - f), at); else assert.equal(num(a.split('/')[0]) - num(b), ['first', 'second', 'third', 'fourth', 'fifth'].findIndex(w => q.q.includes(`the ${w} subnet?`)) * 2 ** (32 - t), at); }
    if (d.id === 'class') { const o = Number(/does (\d+)/.exec(q.q)[1]); assert.equal(a, `Class ${o < 128 ? 'A' : o < 192 ? 'B' : o < 224 ? 'C' : o < 240 ? 'D' : 'E'}`, at); assert.ok(o !== 0 && o !== 127, at); }
    if (d.id === 'kind') assert.equal(kindOf(/is (\S+)\?/.exec(q.q)[1]), a, at);
    if (d.id === 'private') { const want = /a private/.test(q.q) ? 'Private' : 'Public'; assert.equal(kindOf(a), want, at); for (const w of wrong) assert.notEqual(kindOf(w), want, `${at} / ${w}`); }
  }
});

test('a stored record is usable whatever it looks like, and nothing valid is lost', () => {
  const bank = madeUp();
  for (const bad of [null, undefined, 'x', 7, [], {}, { v: 2, items: { a: 1 } }]) assert.deepEqual(X.openRecord(bad, bank, T0), X.emptyExam(T0));
  const id = bank.practice()[0];
  const good = X.emptyExam(T0);
  X.record(good, id, { right: true, now: T0 });
  X.recordJob(good, 'job-14', { seed: 1, score: 1, aided: false, now: T0, secs: 9 });
  assert.deepEqual(X.openRecord(JSON.parse(JSON.stringify(good)), bank, T0 + DAY), good);
  const hurt = { ...JSON.parse(JSON.stringify(good)), read: null, days: [], papers: [null, { score: 'high' }], running: { answers: {} }, last: 5 };
  hurt.items.broken = { n: 1 };
  hurt.items['9.9/gone'] = { n: 1, box: 1, due: T0, log: [T0] };
  hurt.jobs.broken = 'yes';
  hurt.jobs['job-14'].push(null, {}, {score:1,t:T0+DAY}, {aided:false, score:3, t:T0+DAY});
  hurt.parts = { 1.4: ['osi'], 1.7: 'all' };
  const st = X.openRecord(hurt, bank, T0);
  assert.deepEqual([st.read, st.days, st.papers, st.running, st.last, st.lost], [{}, {}, [], null, null, true]);
  assert.deepEqual(Object.keys(st.items), [id, '9.9/gone'], 'an answer to a question that is gone stays on record');
  assert.deepEqual(Object.keys(st.jobs), ['job-14']);
  assert.deepEqual(st.jobs['job-14'], good.jobs['job-14']);
  assert.deepEqual(st.parts, { 1.4: ['osi'] });
  assert.doesNotThrow(() => { X.standing(st, bank, T0); X.readiness(st, bank, { now: T0 }); X.nextStep(st, bank, { now: T0 }); X.dueList(st, bank, T0 + 9 * DAY); X.buildPaper(st, bank, { seed: 1, now: T0 }); });
});

test('a begun paper goes on after a reload, but not after its questions have changed', () => {
  const bank = madeUp();
  const run = kind => { const st = X.emptyExam(T0); st[kind] = { paper: X.buildPaper(st, bank, { kind: 'short', seed: 4, now: T0 }), answers: {}, results: [] }; return JSON.parse(JSON.stringify(st)); };
  for (const kind of ['running', 'last']) {
    const same = X.openRecord(run(kind), bank, T0);
    assert.ok(same[kind], `${kind}: unchanged, so it goes on`);
    assert.equal(same.lost, undefined);
    const st = run(kind), q = st[kind].paper.list.find(x => !x.job);
    const other = madeUp();
    other.items.set(q.id, { ...other.items.get(q.id), options: [...other.items.get(q.id).options].reverse() });
    assert.equal(X.openRecord(st, other, T0)[kind], null, `${kind}: the same question with its answers in another order`);
    const gone = madeUp();
    gone.items.delete(q.id);
    assert.equal(X.openRecord(run(kind), gone, T0)[kind], null, `${kind}: a question is gone`);
    const job = madeUp(), j = st[kind].paper.list.find(x => x.job).job;
    job.jobs.set(j, { ...job.jobs.get(j), key: d => ({ n: String(d.n), m: 'x' }) });
    assert.equal(X.openRecord(run(kind), job, T0)[kind], null, `${kind}: a practical has another key`);
  }
});
