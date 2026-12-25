// The language of the exam. The course lists the words that exam questions are written in; its own mock papers have to
// use them, or the player learns a list and meets the words for the first time on the day.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bank } from '../../src/exam/index.js';
import { ASKS } from '../../src/exam/asks.js';
import { Bank } from '../../src/exam/bank.js';
import { rngOf } from '../../src/exam/rng.js';
import { emptyExam } from '../../src/game/exam.js';
import { pickWords, askable } from '../../src/ui/exam/words.js';
import { lint, says, printed } from '../../scripts/lib/exam-lint.mjs';

const paper = [...bank.items.values()].filter(i => i.exam).map(printed);
/** "(Choose two.)" without its dress. */
const bare = t => (/^\(/.test(t) ? t.replace(/[().]/g, '') : t);
/** How many questions kept for papers print a term. Words in capitals, FIRST or BEST, count in capitals only. */
const count = t => { const r = says(t, /^[A-Z]{4,}/.test(t) ? '' : 'i'); return paper.filter(q => r.test(q)).length; };

test('a term is found with its endings and by its abbreviation, and not inside other words', () => {
  for (const [term, text] of [['roll back', 'It was rolled back.'], ['roll back', 'a rollback plan'], ['deploy', 'She deploys it.'], ['deny', 'It was denied.'], ['drop', 'dropping'], ['mitigate', 'mitigating'], ['network interface card (NIC)', 'two NICs'], ['network interface card (NIC)', 'a network interface card'], ['fault-tolerant', 'fault tolerant'], ['is unable to, fails to', 'The host fails to boot.'], ['disaster recovery (DR) plan', 'disaster recovery plans']]) assert.match(text, says(term), `${term}: ${text}`);
  for (const [term, text] of [['host', 'hostile'], ['node', 'nodding'], ['electromagnetic interference (EMI)', 'seemingly'], ['deny', 'denier'], ['is unable to, fails to', 'The host is able to boot.']]) assert.doesNotMatch(text, says(term), `${term}: ${text}`);
});

test('every page ends with the words of the exam for what it explains, and no two pages list the same', () => {
  const by = new Map(ASKS.flatMap(g => g.rows).flatMap(([t]) => t.toLowerCase().split(', ')).map(t => [t, 'asks']));
  for (const [id, terms] of bank.terms) {
    const last = bank.manual(id).at(-1);
    assert.ok(terms.length >= 8 && last.words && last.body.at(-1).table.rows === terms, `${id} has no list of its own`);
    for (const [t] of terms) for (const one of t.toLowerCase().split(', ')) { assert.ok(!by.has(one), `"${one}" is listed in ${id} and in ${by.get(one)}`); by.set(one, id); }
  }
});

test('after a wrong answer "Look it up" never leads to the list of words', () => {
  for (const it of bank.items.values()) assert.notEqual(bank.sectionFor(it)?.id, 'exam-words', it.id);
});

test('the words that decide a question, and the general language around them, come up on papers', () => {
  const rare = ASKS.flatMap(g => g.rows).flatMap(([t]) => bare(t).split(', ')).map(t => [t, count(t)]).filter(([, n]) => n < 2);
  assert.deepEqual(rare, []);
});

test('the words are asked from both sides, with one right answer, and no question shows the word it asks for', () => {
  const T0 = Date.UTC(2027, 0, 4, 9), deck = bank.decks.asks, sides = new Map();
  for (const w of deck) for (let seed = 0; seed < 8; seed++) {
    const it = bank.item(w.id, seed), right = it.options.filter(o => o.ok), wanted = right[0].t === w.t;
    assert.ok(right.length === 1 && new Set(it.options.map(o => o.t.toLowerCase())).size === 4, `${w.id} ${seed}`);
    if (wanted) for (const one of bare(w.t).split(', ')) assert.ok(!says(one).test(it.q), `${it.q} (${one})`);
    else assert.ok(!it.options.some(o => o.t.includes('…')), `${w.id}: a gap among the answers`);
    sides.set(w.id, (sides.get(w.id) || new Set()).add(wanted));
  }
  assert.ok(deck.filter(w => sides.get(w.id).size === 2).length > deck.length * 0.6, 'most are asked from both sides');
  // the terms of a page only once it has been opened, and the general words before them
  const st = emptyExam(T0), ask = () => pickWords(st, askable(st, deck), T0, 500, rngOf('w', 1));
  assert.ok(ask().every(id => !bank.words.get(id).page) && ask().length === ASKS.flatMap(g => g.rows).length);
  st.read['3.3'] = T0; st.parts['1.7'] = ['network'];
  const pages = ask().map(id => bank.words.get(id).page || '');
  assert.deepEqual([...new Set(pages)].sort(), ['', '1.7', '3.3']);
  assert.ok(pages.lastIndexOf('') < pages.findIndex(Boolean), 'the general words come first');
});

test('the working vocabulary of Network+ questions is the vocabulary of our papers', () => {
  const words = readFileSync(new URL('../../docs/exam/exam-language.txt', import.meta.url), 'utf8').split(/^\[/m).slice(1).flatMap(g => g.slice(g.indexOf(']') + 1).split(/[,\n]/).map(t => t.trim()).filter(Boolean));
  assert.equal(words.length, 332);
  const never = words.filter(t => !count(t)), few = words.filter(t => count(t) < 4);
  assert.deepEqual(never, [], 'on no paper');
  // measured on 25 December 2026: 72 (it had been 209, and 99 words on no paper). Not a goal, a guard against losing them again.
  assert.ok(few.length <= 75, `${few.length} words come up in fewer than four questions: ${few.join(', ')}`);
});

test('the checker notices a term that only the list knows', () => {
  const q = (id, o) => ({ id, on: ['tier3'], lv: 2, q: `Question ${id}?`, a: 'right one', x: [['wrong one', 'So.'], ['wrong two', 'So.'], ['wrong three', 'So.']], why: 'So it is.', ...o });
  const faults = (terms, items) => lint(new Bank({ contents: [{ id: '1.6', terms, manual: [], items, drills: [] }] }), { only: ['1.6'], seeds: 1 })[0].bad.filter(b => /term|"terms"/.test(b));
  const many = Array.from({ length: 8 }, (_, i) => [`word${'abcdefgh'[i]}`, 'what it means']), text = many.map(t => t[0]).join(' ');
  assert.deepEqual(faults(many, [q('a', { q: `${text}?` }), q('x-b', { exam: 1, q: `${text}?` })]), []);
  assert.equal(faults(many, [q('a', { q: `${text}?` }), q('x-b', { exam: 1, why: text })]).length, 8, 'the reasons are read after the paper');
  assert.equal(faults(many, [q('x-b', { exam: 1, q: `${text}?` })]).length, 8, 'practice comes first');
  assert.match(faults(many.slice(0, 3), []).join(), /3 entries in "terms"/);
  assert.match(faults([...many, many[0]], []).join(), /listed twice/);
  assert.match(faults([['a word', 'The meaning'], ...many], []).join(), /begins with a small letter/);
});
