// Checks for the exam course's content: structure, coverage, fairness of the answers, references, language and, for
// practicals, that every variant can be solved and none is solved from the start. Used by scripts/exam-lint.mjs while
// writing and by tests/unit/exam-content.test.js for good. What it cannot check is whether a statement is true.
import { SYLLABUS, POINTS, objective } from '../../src/exam/syllabus.js';
import { BLOCKS, inline, plain, texts, marked } from '../../src/exam/markup.js';
import { NUMBER, solution, mark, present } from '../../src/exam/items.js';
import { rngOf } from '../../src/exam/rng.js';
import { Attempt } from '../../src/exam/practical.js';
import { createSession, execute } from '../../src/cli/index.js';
import { partName } from '../../src/content/study-links.js';
import { layoutFaults } from './labels.mjs';

/** Questions kept for mock papers, per objective: enough for three full papers without a repeat. */
export const RESERVE = { 1: 8, 2: 13, 3: 10, 4: 12, 5: 13 };
export const PRACTICE = 24;
const BRITISH = /\b(colour\w*|neighbour\w*|centre\w*|behaviour\w*|favourite\w*|honour\w*|metres?|kilometres?|litres?|catalogue\w*|programmes?|grey|analys(e|es|ed|ing)|organis\w*|recognis\w*|authoris\w*|summaris\w*|prioritis\w*|minimis\w*|maximis\w*|optimis\w*|synchronis\w*|standardis\w*|initialis\w*|customis\w*|virtualis\w*|centralis\w*|licence\w*|defence\w*|labell\w*|modell\w*|travell\w*|cancell(ed|ing)|signall\w*|channell\w*|whilst|cheque|kerb|tyres?|practis(e|es|ed|ing))\b/i;
const FIBRE = /\bfibres?\b(?! channel)/i;
const LAZY = /\b(all|none|both) of the above\b|\bboth (a|b) and (b|c)\b/i;
const CLAIM = /\b(real|actual|official) exam questions?\b|\bguarantee[sd]?\b.*\bpass\b|\bbrain ?dumps?\b/i;
// what the embedded fonts can print
const GLYPH = /[^\n\t\x20-\x7e\u00a0-\u00ff\u2026\u2191\u2193\u2212]/;

const long = item => Math.max(...item.options.filter(o => o.ok).map(o => plain(o.t).length)) > Math.max(...item.options.filter(o => !o.ok).map(o => plain(o.t).length));
const same = s => plain(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
/** Options differ if a reader can tell them apart; in addresses and commands a single colon does that. */
const alike = s => (/\d/.test(s) ? plain(s).toLowerCase().replace(/\s+/g, ' ').trim() : same(s) || s);

/** How many of the exam's own words a chapter lists in `terms`. */
const TERMS = [8, 20];
/** A word with its endings: "deploys", "deployed", "denies", "dropping". */
const bent = w => {
  const e = s => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
  if (!/^[a-z]{3,}$/.test(w)) return `${e(w)}(?:s|es)?`;
  if (w.endsWith('e')) return `${w.slice(0, -1)}(?:e|es|ed|ing)`;
  if (/[^aeiou]y$/.test(w)) return `${w.slice(0, -1)}(?:y|ies|ied|ying)`;
  return `${w}(?:s|es|ed|ing|${w.at(-1)}ed|${w.at(-1)}ing)?`;
};
/** Finds a term of such a list in a text: "network interface card (NIC)" also as "NICs", "roll back" as "rolled back" and "rollback". Forms listed with a comma count one by one. */
export const says = (term, flags = 'i') => {
  const forms = term.split(/,\s*/).flatMap(f => { const short = /\(([^)]+)\)/.exec(f)?.[1]; return [f.replace(/\s*\([^)]*\)/g, '').trim(), ...(short && /[A-Z]{2}/.test(short) ? [short] : [])]; }).filter(Boolean);
  return new RegExp(`(?<![A-Za-z0-9])(?:${forms.map(f => f.split(/[\s-]+/).map(bent).join('[\\s-]*')).join('|')})(?![A-Za-z0-9])`, flags);
};
/** What is printed on the paper: the question, its evidence and its options. */
export const printed = it => plain([it.q, ...(it.options || []).map(x => x.t), ...(it.pairs || []).flat(), ...(it.extra || []), ...(it.steps || []), ...(it.show ? [...texts(it.show)].map(t => t.v) : [])].join(' · '));
/** The same with the reasons, which are read after the answer. */
export const words = it => plain([printed(it), it.why, ...(it.options || []).map(x => x.why || '')].join(' · '));

/** @returns {{ obj:string, bad:string[], warn:string[], n:object }[]} one report per objective */
export function lint(bank, { only = null, seeds = 40, drills = seeds, whole = !only } = {}) {
  const out = [];
  const seenQ = new Map();
  for (const it of bank.items.values()) { const k = same(it.q) + (it.show ? JSON.stringify(it.show) : ''); if (!seenQ.has(k)) seenQ.set(k, []); seenQ.get(k).push(it.id); }

  for (const o of SYLLABUS) {
    if (only && !only.includes(o.id)) continue;
    const bad = [], warn = [];
    const known = p => POINTS.has(/^\d\.\d\./.test(p) ? p : `${o.id}.${p}`);
    const full = p => (/^\d\.\d\./.test(p) ? p : `${o.id}.${p}`);

    const prose = (at, s, max = 900) => {
      if (typeof s !== 'string') { bad.push(`${at}: text missing`); return; }
      const t = plain(s);
      if (!t.trim()) bad.push(`${at}: empty text`);
      if (t.length > max) warn.push(`${at}: ${t.length} characters, at most ${max}`);
      if (GLYPH.test(s)) bad.push(`${at}: character ${JSON.stringify(GLYPH.exec(s)[0])} is not in the game's fonts`);
      if (/[\u2013\u2014]| -- /.test(s)) bad.push(`${at}: no dashes between clauses, write two sentences`);
      const b = BRITISH.exec(t) || FIBRE.exec(t);
      if (b) bad.push(`${at}: American spelling, please ("${b[0]}")`);
      if (CLAIM.test(t)) bad.push(`${at}: claims something about the real exam`);
      if (/undefined|NaN|\[object/.test(t)) bad.push(`${at}: prints ${/undefined|NaN|\[object/.exec(t)[0]}`);
      for (const x of inline(s)) if (x.t === 'ref' && !objective(x.to) && !partName(x.to)) bad.push(`${at}: reference to "${x.to}" leads nowhere`);
      if ((s.match(/\*\*/g) || []).length % 2) bad.push(`${at}: ** not closed`);
      if ((s.match(/`/g) || []).length % 2) bad.push(`${at}: backtick not closed`);
      if (inline(s).some(x => x.t === 'b' && /[`[\]]/.test(x.v))) bad.push(`${at}: ** around machine text or a reference prints the signs themselves`);
    };
    // a choice list belongs to the browser and prints every sign as it stands
    const choices = (at, list) => { for (const s of list) if (/`|\*\*|\[\[/.test(s)) bad.push(`${at}: the choice "${s}" shows its markup. Choice lists print plain text`); };
    const figure = (at, markup) => {
      if (!markup) { bad.push(`${at}: figure missing`); return; }
      if (/undefined|NaN/.test(markup)) bad.push(`${at}: the drawing contains ${/undefined|NaN/.exec(markup)[0]}`);
      if (!/viewBox="0 0 [\d.]+ [\d.]+"/.test(markup)) bad.push(`${at}: draw with svg(w, h, label, ...)`);
      const label = /aria-label="([^"]*)"/.exec(markup)?.[1] || '';
      if (label.length < 30) bad.push(`${at}: the label must say what the drawing shows`);
      const w = Number(/viewBox="0 0 ([\d.]+)/.exec(markup)?.[1] || 0);
      const narrow = /^<svg [^>]*min-width:0/.test(markup); // drawn to fit a phone as it is
      if ((w < 420 && !narrow) || w > 720) warn.push(`${at}: ${w} units wide; 480 to 660 is what fits the page`);
      const small = [...markup.matchAll(/font-size="([\d.]+)"/g)].map(m => Number(m[1])).filter(n => n < 11.5);
      if (small.length) bad.push(`${at}: text of ${Math.min(...small)}, at least 11.5`);
      for (const m of markup.matchAll(/<text[^>]*>([^<]*)</g)) if (GLYPH.test(m[1])) bad.push(`${at}: character ${JSON.stringify(GLYPH.exec(m[1])[0])} is not in the game's fonts`);
      for (const f of layoutFaults(markup)) bad.push(`${at}: ${f}`);
    };
    const block = (at, b) => {
      if (typeof b === 'string') { prose(at, b); return; }
      if (!b || typeof b !== 'object' || Array.isArray(b)) { bad.push(`${at}: not a block`); return; }
      const kinds = BLOCKS.filter(k => b[k] !== undefined);
      if (kinds.length !== 1) { bad.push(`${at}: a block has exactly one of ${BLOCKS.join(', ')}, this one has ${kinds.join(' and ') || Object.keys(b).join(', ')}`); return; }
      for (const t of texts(b)) if (t.in !== 'term') prose(`${at} (${t.in})`, t.v === '' && (t.in === 'td' || t.in === 'th') ? '-' : t.v, t.in === 'td' ? 140 : 900);
      if (b.table) {
        const n = b.table.cols.length;
        if (b.table.rows.some(r => r.length !== n)) bad.push(`${at}: a table row does not have ${n} cells`);
        if (b.table.cover !== undefined && !(b.table.cover < n)) bad.push(`${at}: cover names a column that is not there`);
      }
      if (b.term !== undefined) {
        if (GLYPH.test(b.term)) bad.push(`${at}: character ${JSON.stringify(GLYPH.exec(b.term)[0])} in console text is not in the game's fonts`);
        if (marked(b.term).some(x => !x.hit && /\{\{|\}\}/.test(x.v))) bad.push(`${at}: {{ }} not closed`);
        if (/undefined|NaN/.test(b.term)) bad.push(`${at}: console text prints undefined`);
        if (b.os && b.os !== 'windows') bad.push(`${at}: os: '${b.os}' has no look of its own; there is 'windows', and without os it is a router, a switch or Linux`);
        for (const l of b.term.replace(/\{\{|\}\}/g, '').split('\n')) if (/^ {3}[A-Z][\w -]+?[. ]+\. ?: ?/.test(l) && l.indexOf(':') !== 37) bad.push(`${at}: ipconfig puts the colon 34 characters after the label begins, not ${l.indexOf(':') - 3}: "${l.trim().slice(0, 48)}". Copy the line from the simulator again (its layout was wrong until December 25)`);
        for (const l of b.term.split('\n')) if (/^Port +Name +Status/.test(l) && l.trimEnd() !== 'Port      Name               Status       Vlan       Duplex  Speed Type') bad.push(`${at}: the heading of show interfaces status is "… Vlan       Duplex  Speed Type"`);
        if (Math.max(...b.term.replace(/\{\{|\}\}/g, '').split('\n').map(l => l.length)) > 96) warn.push(`${at}: console lines longer than 96 characters have to be scrolled`);
      }
      if (b.fig) figure(`${at} ${b.fig}`, bank.figure(b.fig, b.args));
      if (b.svg) figure(at, b.svg);
      if (b.ask && !b.a) bad.push(`${at}: a question to think about needs its answer (a)`);
      if (b.game && (!partName(b.game) || !b.text)) bad.push(`${at}: game needs an incident and a text`);
    };

    // ------------------------------------------------------------ the page
    const pages = bank.manual(o.id);
    const taught = new Set();
    const ids = new Set();
    for (const s of pages) {
      const at = `manual ${s.id}`;
      if (!/^[a-z0-9-]+$/.test(s.id || '')) bad.push(`${at}: id must be lower-case letters, digits and hyphens`);
      if (ids.has(s.id)) bad.push(`${at}: id used twice`);
      ids.add(s.id);
      prose(`${at} title`, s.title, 60);
      for (const p of s.on || []) if (known(p)) taught.add(full(p)); else bad.push(`${at}: unknown point "${p}"`);
      if (!(s.on || []).length && !s.words) bad.push(`${at}: names no points (on)`);
      (s.body || []).forEach((b, i) => block(`${at}[${i}]`, b));
      if (!(s.body || []).length) bad.push(`${at}: empty`);
    }
    const missing = o.points.filter(p => !taught.has(p.id));
    if (missing.length) bad.push(`the page does not teach: ${missing.map(p => p.id.slice(o.id.length + 1)).join(', ')}`);
    if (pages.length && !pages.some(s => s.body.some(b => b.ask))) warn.push('the page never asks the reader to think first (ask)');

    // ------------------------------------------------------------ the questions
    const items = [...bank.items.values()].filter(i => i.obj === o.id);
    const n = { sections: pages.length, practice: items.filter(i => !i.exam).length, reserve: items.filter(i => i.exam).length, drills: [...bank.drills.values()].filter(d => d.obj === o.id).length, practicals: bank.practicalsOf(o.id).length, points: o.points.length, words: pages.flatMap(s => [...texts(s.body)]).filter(t => !['td', 'th', 'term'].includes(t.in)).reduce((a, t) => a + plain(t.v).split(/\s+/).filter(Boolean).length, 0) };
    if (n.words > 1600) warn.push(`the page has ${n.words} words besides its tables; 600 to 1,300 is what one reads in one go`);
    const check = (it, at) => {
      prose(`${at} question`, it.q, 520);
      if (!it.why) bad.push(`${at}: no explanation (why)`); else prose(`${at} why`, it.why, 420);
      if (LAZY.test(it.q) || (it.options || []).some(x => LAZY.test(x.t))) bad.push(`${at}: "all of the above" and its relatives teach nothing`);
      if (it.show) block(`${at} show`, it.show);
      if (it.options) {
        const rights = it.options.filter(x => x.ok).length, wrongs = it.options.length - rights;
        it.options.forEach(x => { prose(`${at} option`, x.t, 130); if (!x.ok) { if (!x.why) bad.push(`${at}: wrong option "${x.t}" has no reason`); else prose(`${at} reason`, x.why, 260); } });
        if (new Set(it.options.map(x => alike(x.t))).size !== it.options.length) bad.push(`${at}: two options say the same`);
        const say = /\(Choose (two|three|four)\.\)/.exec(it.q);
        if (it.kind === 'one') { if (wrongs !== 3) bad.push(`${at}: ${wrongs} wrong options, the exam has three`); if (say) bad.push(`${at}: says "${say[0]}" but has one right answer`); }
        else if (!say || say[1] !== NUMBER[rights]) bad.push(`${at}: ${rights} right answers, so the question must say "(Choose ${NUMBER[rights]}.)"`);
        else if (wrongs < rights) bad.push(`${at}: at least as many wrong options as right ones`);
      }
      if (it.kind === 'order' && (it.steps.length < 3 || it.steps.length > 8 || new Set(it.steps).size !== it.steps.length)) bad.push(`${at}: 3 to 8 different steps`);
      if (it.kind === 'match') { if (it.pairs.length < 3 || it.pairs.length > 7) bad.push(`${at}: 3 to 7 pairs`); if (new Set(it.pairs.map(p => p[0])).size !== it.pairs.length) bad.push(`${at}: a left side appears twice`); if (it.extra.some(e => it.pairs.some(p => p[1] === e))) bad.push(`${at}: an extra entry is also a right answer`); it.pairs.flat().concat(it.extra).forEach(s => prose(`${at} pair`, s, 90)); }
      if (it.kind === 'order') it.steps.forEach(s => prose(`${at} step`, s, 110));
      if (it.kind === 'match') choices(at, [...it.pairs.map(p => p[1]), ...it.extra]);
      if (it.kind === 'type' && (!it.accept.length || !it.hint)) bad.push(`${at}: needs accepted answers and a hint about the form`);
      if (!mark(it, solution(it)).right) bad.push(`${at}: its own solution is marked wrong`);
      present(it, rngOf('lint', at));
      if (it.see && !bank.section(it.see.includes('#') ? it.see : `${o.id}#${it.see}`)) bad.push(`${at}: see "${it.see}" is not a section`);
    };
    for (const it of items) {
      const at = it.id;
      if (!/^\d\.\d\/[a-z0-9-]+$/.test(it.id)) bad.push(`${at}: id must be lower-case letters, digits and hyphens`);
      if (!it.points.length) bad.push(`${at}: names no points (on)`);
      for (const p of it.points) if (!POINTS.has(p)) bad.push(`${at}: unknown point "${p}"`);
      if (![1, 2, 3].includes(it.lv)) bad.push(`${at}: lv must be 1, 2 or 3`);
      check(it, at);
      const twin = seenQ.get(same(it.q) + (it.show ? JSON.stringify(it.show) : ''));
      if (twin.length > 1 && twin[0] !== it.id) bad.push(`${at}: the same question as ${twin[0]}`);
    }
    // ------------------------------------------------------------ the exam's own words
    // A term that is only in the list is not learned: it has to come up in practice, and on a paper.
    const terms = bank.terms.get(o.id) || [];
    n.terms = terms.length;
    if (terms.length < TERMS[0] || terms.length > TERMS[1]) bad.push(`${terms.length} entries in "terms", the exam's words for what the page explains: ${TERMS[0]} to ${TERMS[1]} are wanted`);
    if (new Set(terms.map(([t]) => t.toLowerCase())).size !== terms.length) bad.push('a term is listed twice');
    for (const [t, m] of terms) {
      if (t.length > 44) bad.push(`term "${t}": ${t.length} characters, at most 44`);
      if (!m || m.length > 110) bad.push(`term "${t}": the meaning must have 1 to 110 characters`);
      if (/^(An?|The|It|This|That)\b/.test(m || '')) bad.push(`term "${t}": the meaning begins with a small letter`);
      const inX = items.filter(i => !i.exam && says(t).test(words(i))).length, inP = items.filter(i => i.exam && says(t).test(printed(i))).length;
      if (!inX || !inP) bad.push(`term "${t}": ${inX} practice questions use it, and ${inP} questions for papers print it in the question, the evidence or an option. Each kind needs one`);
    }

    for (const d of [...bank.drills.values()].filter(x => x.obj === o.id)) {
      for (const p of d.points) if (!POINTS.has(p)) bad.push(`${d.id}: unknown point "${p}"`);
      const variants = new Set(), keys = new Set(), at = {};
      for (let s = 0; s < drills; s++) {
        let it;
        try { it = bank.item(d.id, s); } catch (e) { bad.push(`${d.id} (seed ${s}): ${e.message}`); break; }
        variants.add(JSON.stringify([it.q, it.options?.map(x => x.t), it.show, it.accept, it.pairs]));
        const before = bad.length;
        check(it, `${d.id} (seed ${s})`);
        if (bad.length > before) break;
        if (it.kind === 'one') { const k = present(it, rngOf('view', s)).order.findIndex(i => it.options[i].ok); at[k] = (at[k] || 0) + 1; keys.add(it.options.find(x => x.ok).t); }
      }
      // numbers are shown in order: if all wrong ones lie on one side, the place gives the right one away
      const n = Object.values(at).reduce((a, b) => a + b, 0), [k, most] = Object.entries(at).sort((a, b) => b[1] - a[1])[0] || [];
      if (keys.size > 3 && n >= 20 && most / n > 0.6 + 0.6 / Math.sqrt(n)) bad.push(`${d.id}: the right option stands in place ${Number(k) + 1} in ${Math.round((100 * most) / n)}% of the variants. Offer wrong numbers on both sides of it (rng.near or rng.around)`);
      if (variants.size < 4) warn.push(`${d.id}: only ${variants.size} different questions in ${drills} seeds`);
    }

    // ------------------------------------------------------------ coverage and balance
    const cover = {};
    for (const p of o.points) cover[p.id] = { practice: 0, reserve: 0, drill: 0 };
    for (const it of items) for (const p of it.points) if (cover[p]) cover[p][it.exam ? 'reserve' : 'practice']++;
    for (const d of bank.drills.values()) for (const p of d.points) if (cover[p]) cover[p].drill++;
    const thin = o.points.filter(p => cover[p.id].practice + cover[p.id].drill < 2).map(p => p.id.slice(o.id.length + 1));
    const bare = o.points.filter(p => cover[p.id].reserve + cover[p.id].drill < 1).map(p => p.id.slice(o.id.length + 1));
    if (thin.length) bad.push(`fewer than two practice questions about: ${thin.join(', ')}`);
    if (bare.length) bad.push(`nothing kept for papers about: ${bare.join(', ')}`);
    if (n.practice < PRACTICE) bad.push(`${n.practice} practice questions, at least ${PRACTICE}`);
    if (n.reserve < RESERVE[o.domain]) bad.push(`${n.reserve} questions kept for papers, at least ${RESERVE[o.domain]}`);
    const ones = items.filter(i => i.kind === 'one');
    const longest = ones.filter(long).length;
    n.longest = ones.length ? Math.round((longest / ones.length) * 100) : 0;
    if (ones.length >= 10 && longest / ones.length > 0.45) bad.push(`in ${n.longest}% of the questions the right answer is the longest one (at most 45%): shorten some, or lengthen wrong ones. For example ${ones.filter(long).slice(0, 5).map(i => i.id.split('/')[1]).join(', ')}`);
    // the opposite gives an answer away too: whoever strikes out the longest option gains if it is nearly never right
    const kept = ones.filter(i => i.exam), keptLong = kept.filter(long).length;
    if (kept.length >= 10 && keptLong / kept.length < 0.1) warn.push(`in ${keptLong} of ${kept.length} questions kept for papers the right answer is the longest one; by chance it would be a quarter`);
    const deep = items.filter(i => i.lv >= 2).length / Math.max(1, items.length);
    n.deep = Math.round(deep * 100);
    const want = o.hands ? 0.6 : 0.4;
    if (items.length && deep < want) bad.push(`${n.deep}% of the questions go beyond recall (lv 2 or 3), at least ${want * 100}%`);

    // ------------------------------------------------------------ practicals
    if (o.hands && !bank.practicalsOf(o.id).some(p => p.exam)) bad.push('a scenario objective needs a practical that can come up on papers (exam: true)');
    for (const def of bank.practicalsOf(o.id)) {
      const at = `practical ${def.id}`;
      prose(`${at} title`, def.title, 48);
      if (!/^[a-z0-9-]+$/.test(def.id)) bad.push(`${at}: id must be lower-case letters, digits and hyphens`);
      for (const p of def.on) if (!POINTS.has(p)) bad.push(`${at}: unknown point "${p}"`);
      if (!(def.minutes >= 2 && def.minutes <= 20)) bad.push(`${at}: minutes between 2 and 20`);
      const variants = new Set();
      const N = def.console ? Math.min(20, seeds) : seeds;
      for (let s = 1; s <= N; s++) {
        const before = bad.length;
        try {
          const a = new Attempt(def, s), b = new Attempt(def, s);
          if (JSON.stringify(a.d) !== JSON.stringify(b.d)) bad.push(`${at} (seed ${s}): the same seed gives two different problems (use rng, never Math.random)`);
          variants.add(JSON.stringify(a.d));
          a.brief().forEach((x, i) => block(`${at} brief[${i}]`, x));
          a.shows().forEach((x, i) => (x.body ? [x.body].flat().forEach((y, j) => block(`${at} shows[${i}][${j}]`, y)) : block(`${at} shows[${i}]`, x)));
          if (def.live) [def.live(a.d, a.answers)].flat().forEach((x, i) => block(`${at} live[${i}]`, x));
          const keys = a.fields.map(f => f.key);
          if (new Set(keys).size !== keys.length) bad.push(`${at}: a field key appears twice`);
          if (!keys.length && !a.tasks.length) bad.push(`${at}: nothing to do`);
          for (const e of a.form) if (typeof e === 'string') prose(`${at} form`, e); else if (e.label) prose(`${at} label`, e.label, 220); else if (e.spots) figure(`${at} ${e.fig || 'svg'}`, e.svg || bank.figure(e.fig, e.args));
          for (const f of a.fields) {
            const k = a.key[f.key];
            if (k === undefined) { bad.push(`${at} (seed ${s}): no key for field "${f.key}"`); continue; }
            if (!a.why[f.key]) bad.push(`${at} (seed ${s}): no reason (why) for field "${f.key}"`); else prose(`${at} why ${f.key}`, a.why[f.key], 420);
            choices(`${at} ${f.key}`, f.pick || []);
            if (f.kind === 'pick') { const miss = [k].flat().filter(x => !f.pick.includes(x)); if (miss.length) bad.push(`${at} (seed ${s}): right answer "${miss[0]}" is not among the choices of "${f.key}"`); if (new Set(f.pick).size !== f.pick.length) bad.push(`${at} (seed ${s}): "${f.key}" offers a choice twice`); if (f.pick.length < 2) bad.push(`${at} (seed ${s}): "${f.key}" offers no choice`); }
            if (f.kind === 'many') { const miss = k.filter(x => !f.many.includes(x)); if (miss.length) bad.push(`${at} (seed ${s}): "${miss[0]}" is not among the choices of "${f.key}"`); if (!k.length) warn.push(`${at} (seed ${s}): "${f.key}" is right when left empty`); }
            if (f.kind === 'order' && [...k].sort().join('|') !== [...f.order].sort().join('|')) bad.push(`${at} (seed ${s}): the key of "${f.key}" does not hold the same steps`);
          }
          const empty = a.mark();
          if (empty.score > 0.34) bad.push(`${at} (seed ${s}): ${empty.right} of ${empty.total} right without doing anything`);
          if (def.solve) {
            const c = new Attempt(def, s);
            for (const [dev, ...cmds] of def.solve(c.d)) {
              const sess = createSession(c.eng, dev);
              for (const line of cmds) { const r = execute(c.eng, sess, line); const err = (r.lines || []).map(x => (typeof x === 'string' ? x : x.text)).find(x => /^% |^\s*\^|not found$|^bash:/.test(x)); if (err) bad.push(`${at} (seed ${s}): "${line}" on ${dev} answers "${err.trim()}"`); }
            }
            for (const f of c.fields) c.answers[f.key] = fill(f, c.key[f.key]);
            const m = c.mark();
            if (m.right !== m.total) bad.push(`${at} (seed ${s}): its own solution leaves open: ${m.parts.filter(p => !p.ok).map(p => p.key).join(', ')}`);
          } else if (def.console) bad.push(`${at}: a practical with consoles needs solve(d)`);
          else {
            for (const f of a.fields) a.answers[f.key] = fill(f, a.key[f.key]);
            const m = a.mark();
            if (m.right !== m.total) bad.push(`${at} (seed ${s}): its own key is marked wrong: ${m.parts.filter(p => !p.ok).map(p => p.key).join(', ')}`);
          }
        } catch (e) { bad.push(`${at} (seed ${s}): ${e.stack?.split('\n').slice(0, 2).join(' ')}`); }
        if (bad.length > before) break; // one broken variant is enough to know
      }
      if (variants.size < Math.min(4, N)) bad.push(`${at}: only ${variants.size} different problems in ${N} seeds`);
    }
    out.push({ obj: o.id, title: o.title, bad: [...new Set(bad)], warn: [...new Set(warn)], n });
  }
  if (whole) {
    const names = new Set();
    for (const p of bank.practicals()) { if (names.has(p.title)) out[0].bad.push(`two practicals are called "${p.title}"`); names.add(p.title); }
  }
  return out;
}

const fill = (f, k) => (f.kind === 'many' || f.kind === 'order' ? [...k] : typeof k === 'object' && !Array.isArray(k) ? k.show : [k].flat()[0]);
