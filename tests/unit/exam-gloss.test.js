// A page of the manual says what its abbreviations stand for, and means the right one where the letters have two.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bank } from '../../src/exam/index.js';
import { abbreviations, gloss, meaning } from '../../src/exam/gloss.js';
import { WORDS } from '../../src/exam/words.js';
import { plain, texts } from '../../src/exam/markup.js';
import { ORDER } from '../../src/game/exam.js';

const marked = (id, text, seen = new Set(), whole) => gloss(id, text, seen, whole).filter(p => typeof p !== 'string');

test('an abbreviation is explained at its first use in a section, whole words only, and not where the page spells it out', () => {
  const seen = new Set();
  assert.deepEqual(marked('1.1', 'Two VLANs and DHCP. A VLAN again.', seen).map(p => [p.text, p.t]), [['VLANs', 'Virtual Local Area Network'], ['DHCP', 'Dynamic Host Configuration Protocol']]);
  assert.deepEqual(marked('1.1', 'VLAN 10', seen), []);
  assert.deepEqual(gloss('1.1', 'Ask DNS first.', new Set()).map(p => p.text || p), ['Ask ', 'DNS', ' first.']);
  assert.deepEqual(marked('1.4', 'TCP/IP, an A record, 10GBASE-T, SNMPv3, an IPv4 address, DNS64').map(p => p.text), ['TCP']);
  assert.deepEqual(marked('4.3', ' (ACL) also looks at the port', new Set(), 'An access control list (ACL) also looks at the port'), []);
  for (const id of ORDER) for (const s of bank.manual(id)) for (const { v } of texts(s.body)) assert.equal(gloss(id, plain(v), new Set()).map(p => p.text || p).join(''), plain(v), 'nothing of the text is lost');
});

test('letters with two meanings have the one the page means', () => {
  const is = (id, a) => meaning(id, a).t;
  assert.deepEqual([is('1.1', 'PDU'), is('2.4', 'PDU')], ['Protocol Data Unit', 'Power Distribution Unit']);
  assert.deepEqual([is('1.5', 'STP'), is('5.2', 'STP'), is('2.2', 'STP')], ['Shielded Twisted Pair', 'Shielded Twisted Pair', 'Spanning Tree Protocol']);
  assert.deepEqual([is('2.1', 'SPF'), is('3.4', 'SPF')], ['Shortest Path First', 'Sender Policy Framework']);
  // where a page spells the letters out itself ("shortest path first (SPF)"), the list has to mean the same
  const words = s => s.toLowerCase().replace(/[-–]/g, ' ').split(/\s+/).filter(Boolean).map(w => w.replace(/s$/, ''));
  let spelled = 0;
  for (const id of ORDER) for (const s of bank.manual(id)) for (const { v } of texts(s.body)) for (const [, before, a] of plain(v).matchAll(/((?:[A-Za-z][A-Za-z-]* ){2,6})\(([A-Za-z]{2,6})\)/g)) {
    const w = meaning(id, a), own = words(before).slice(-a.length);
    if (!w || own.map(x => x[0]).join('') !== a.toLowerCase()) continue;
    spelled++;
    assert.deepEqual(own, words(w.t), `${id}: the page spells ${a} out as "${own.join(' ')}", the list as "${w.t}"`);
  }
  assert.ok(spelled > 20, `only ${spelled} places looked at`);
});

test('the list at the end of a page has every abbreviation of the exam that the page uses', () => {
  const known = new Set(WORDS.map(w => w.a));
  for (const id of ORDER) {
    const rows = abbreviations(id, bank.manual(id).map(s => s.body));
    assert.ok(rows.length >= 2 && rows.every(w => w.t && /^[a-z0-9]|^[A-Z]/.test(w.m)), id);
    const have = new Set(rows.map(w => w.a));
    for (const s of bank.manual(id)) for (const { v } of texts(s.body)) for (const [t] of plain(v).matchAll(/(?<![\w/.-])[A-Z][A-Za-z]*[A-Z][A-Za-z]*(?![\w-])/g)) if (known.has(t)) assert.ok(have.has(t), `${id}: ${t}`);
  }
});
