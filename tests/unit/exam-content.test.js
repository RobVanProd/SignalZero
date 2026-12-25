// The exam course's content, checked by the same rules its authors work with (scripts/exam-lint.mjs), and those rules
// checked against a chapter with one mistake of every kind: a check nobody has seen fail proves nothing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bank, CONTENTS } from '../../src/exam/index.js';
import { Bank } from '../../src/exam/bank.js';
import { lint } from '../../scripts/lib/exam-lint.mjs';
import { layoutFaults } from '../../scripts/lib/labels.mjs';
import { svg, text, box } from '../../src/exam/figures/kit.js';
import { asked, read, keyOf } from '../../scripts/exam-blind.mjs';
import { mark } from '../../src/exam/items.js';

const written = CONTENTS.filter(c => c.items.length).map(c => c.id);

for (const report of lint(bank, { only: written })) {
  test(`chapter ${report.obj} ${report.title} follows the rules`, () => assert.deepEqual(report.bad, []));
}

const good = (id, o = {}) => ({ id, on: ['tier3'], lv: 2, q: `Question ${id}?`, a: 'right one', x: [['wrong one', 'Because.'], ['wrong two', 'Because.'], ['wrong three', 'Because.']], why: 'So it is.', ...o });
const faults = (items, extra = {}) => lint(new Bank({ contents: [{ id: '1.6', manual: [], items, drills: [], ...extra.content }], practicals: extra.practicals, figures: extra.figures }), { only: ['1.6'], seeds: 6 })[0].bad;

test('the checker notices every kind of mistake in a question', () => {
  assert.ok(!faults([good('fine')]).some(b => b.startsWith('1.6/fine')), faults([good('fine')]).join('\n'));
  const CASES = [
    [{ on: ['nonsense'] }, /unknown point/], [{ on: [] }, /names no points/], [{ lv: 5 }, /lv must be/], [{ why: '' }, /no explanation/], [{ x: [['a', 'b'], ['c', 'd']] }, /2 wrong options/],
    [{ x: [['a', ''], ['c', 'd'], ['e', 'f']] }, /has no reason/], [{ x: [['right one', 'x'], ['c', 'd'], ['e', 'f']] }, /two options say the same/], [{ x: [['All of the above', 'x'], ['c', 'd'], ['e', 'f']] }, /all of the above/],
    [{ a: ['p', 'q'], x: [['a', 'b'], ['c', 'd'], ['e', 'f']] }, /must say "\(Choose two\.\)"/], [{ a: ['p', 'q'], q: 'Which? (Choose three.)' }, /must say "\(Choose two\.\)"/], [{ q: 'Which? (Choose two.)' }, /but has one right answer/],
    [{ q: 'What colour is it?' }, /American spelling/], [{ q: 'A real exam question?' }, /claims something about the real exam/], [{ q: 'An arrow \u2192 here?' }, /not in the game's fonts/], [{ q: 'This \u2014 or that?' }, /no dashes/],
    [{ q: 'See [[9.9]]?' }, /leads nowhere/], [{ q: 'A **bold start?' }, /not closed/], [{ q: 'It is undefined?' }, /prints undefined/], [{ see: 'nowhere' }, /is not a section/], [{ show: { terminal: 'x' } }, /exactly one of/],
    [{ show: { fig: 'missing' } }, /figure missing/], [{ order: ['a', 'b'] }, /3 to 8/], [{ match: [['a', '1'], ['a', '2'], ['b', '3']] }, /left side appears twice/], [{ match: [['a', '1'], ['b', '2'], ['c', '3']], extra: ['1'] }, /extra entry is also a right answer/], [{ type: ['x'] }, /a hint about the form/],
  ];
  for (const [change, want] of CASES) assert.ok(faults([good('it', change)]).some(b => want.test(b)), `${JSON.stringify(change)} is not noticed:\n${faults([good('it', change)]).join('\n')}`);
  assert.ok(faults([good('a', { q: 'Same?' }), good('b', { q: 'Same?' })]).some(b => /the same question as/.test(b)));
  const long = Array.from({ length: 12 }, (_, i) => good(`l${i}`, { a: 'the right one is always the longest one here' }));
  assert.ok(faults(long).some(b => /is the longest one/.test(b)));
  assert.ok(faults(Array.from({ length: 12 }, (_, i) => good(`r${i}`, { lv: 1 }))).some(b => /go beyond recall/.test(b)));
  for (const want of [/does not teach: .*mesh/, /fewer than two practice questions about: .*star/, /nothing kept for papers about/, /practice questions, at least 24/, /kept for papers, at least/]) assert.ok(faults([good('x')]).some(b => want.test(b)), String(want));
});

test('the checker notices practicals that cannot be solved, solve themselves, or change under the same seed', () => {
  const job = (o = {}) => ({ id: 'job', title: 'A job', on: ['tier3'], minutes: 5, exam: true, make: rng => ({ n: rng.int(1, 50) }), brief: () => 'Do it.', form: () => [{ key: 'n', label: 'Number', type: 'number' }, { key: 'p', label: 'Pick', pick: ['x', 'y'] }], key: d => ({ n: String(d.n), p: 'y' }), why: () => ({ n: 'So.', p: 'So.' }), ...o });
  const run = o => faults([], { practicals: { 1.6: [job(o)] } }).filter(b => b.startsWith('practical'));
  assert.deepEqual(run({}), []);
  let calls = 0;
  const CASES = [
    [{ key: d => ({ n: String(d.n) }) }, /no key for field "p"/], [{ key: d => ({ n: String(d.n), p: 'z' }) }, /not among the choices/], [{ why: () => ({ n: 'So.' }) }, /no reason \(why\) for field "p"/], [{ make: () => ({ n: ++calls }) }, /two different problems/],
    [{ make: () => ({ n: 4 }) }, /only 1 different problems/], [{ minutes: 90 }, /minutes between/], [{ form: () => [] }, /nothing to do/], [{ key: d => ({ n: { test: () => false, show: String(d.n) }, p: 'y' }) }, /own key is marked wrong/],
    [{ console: ['PC'], net: () => ({ advance() {} }), tasks: () => [{ key: 't', text: 'T', check: () => true, why: 'W' }], form: undefined, key: undefined, why: undefined }, /right without doing anything/],
  ];
  for (const [change, want] of CASES) assert.ok(run(change).some(b => want.test(b)), `${String(want)} is not noticed:\n${run(change).join('\n')}`);
});

test('the checker tells addresses apart by their signs, and knows how ipconfig is laid out', () => {
  const v6 = good('v6', { a: '`2001:db8:0:a0::1`', x: [['`2001:db8::a0::1`', 'Two double colons.'], ['`2001:db8:a0::1`', 'One group too few.'], ['`2001:db8:0:a::1`', 'A zero at the end counts.']] });
  assert.ok(!faults([v6]).some(b => /say the same/.test(b)));
  assert.ok(faults([good('twice', { x: [['10.0.0.1', 'x'], ['10.0.0.1', 'y'], ['e', 'f']] })]).some(b => /say the same/.test(b)));
  const show = line => faults([good('ip', { show: { term: line } })]).filter(b => /ipconfig/.test(b));
  assert.deepEqual(show('   IPv4 Address. . . . . . . . . . . : 10.42.10.100\n                                       10.42.10.1'), []);
  assert.equal(show('   IPv4 Address. . . . . . . . . . : 10.42.10.100').length, 1);
});

// The authors named the section themselves where they saw that the rule chose badly, so these are its hard cases.
test('"Read it up" leads to the section the author would have chosen in most cases', () => {
  const named = [...bank.items.values()].filter(i => i.see);
  const where = i => { const s = bank.sectionFor(i); return s && `${s.obj}#${s.id}`; };
  const hit = named.filter(i => where({ ...i, see: undefined }) === where(i)).length;
  assert.ok(named.length < 50 || hit / named.length >= 0.85, `${hit} of ${named.length}`);
  for (const i of bank.items.values()) if (bank.manual(i.obj).length) assert.ok(where(i), `${i.id} leads nowhere`);
});

test('drawings: labels off the edge, on top of each other, or too wide for their box are noticed', () => {
  const L = 'A label that says at length what this shows';
  assert.deepEqual(layoutFaults(svg(500, 100, L, text(250, 50, 'in the middle'), box(10, 10, 90, 30, 'fits'))), []);
  assert.match(layoutFaults(svg(500, 100, L, text(480, 50, 'far too long for this place')))[0], /runs off/);
  assert.match(layoutFaults(svg(500, 100, L, text(200, 50, 'one label'), text(210, 54, 'another')))[0], /cover each other/);
  assert.match(layoutFaults(svg(500, 100, L, box(100, 10, 40, 30, 'much too wide')))[0], /its box 40/);
});

test('the second reader\'s tool: whoever answers with the key is right, whoever answers something else is not', () => {
  let n = 0;
  for (const obj of written) for (const q of asked(bank, [obj])) {
    n++;
    assert.ok(mark(q.item, read(q, keyOf(q))).right, `${q.name}: ${keyOf(q)}`);
    if (q.item.kind === 'one') assert.ok(!mark(q.item, read(q, 'abcdef'.replace(keyOf(q), '')[0])).right, q.name);
  }
  assert.ok(n > 80, `${n} questions`);
});
