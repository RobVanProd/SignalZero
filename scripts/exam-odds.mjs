// What is the course's bar worth? Simulated students sit the game's own mock papers.
//
// A simulated student truly knows a share k of the 416 points (chosen at random, the same ones on every paper) and
// answers a question right if they know everything it needs, except for one slip in 30. Otherwise they guess:
//   blind     every option is equally likely
//   informed  one wrong option can be ruled out first, which is closer to a person who has read the page once
// Typed answers and unknown fields without options cannot be guessed. This says how the bar treats such students. It
// says nothing about people, and nothing about the real exam, whose questions and scoring are not public.
//
// Usage: node scripts/exam-odds.mjs [--papers 60] [--students 400] [--json]
import { bank } from '../src/exam/index.js';
import { POINTS } from '../src/exam/syllabus.js';
import { rngOf } from '../src/exam/rng.js';
import { Attempt } from '../src/exam/practical.js';
import { emptyExam, buildPaper, markPaper, paperPasses, RULES } from '../src/game/exam.js';

const arg = (name, dflt) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? dflt : Number(process.argv[i + 1]); };
export const SLIP = 1 / 30;

const choose = (n, k) => { let r = 1; for (let i = 0; i < k; i++) r = (r * (n - i)) / (i + 1); return r; };
const fact = n => (n < 2 ? 1 : n * fact(n - 1));

/** Chance to get an item right without knowing it. */
export function guess(item, informed) {
  const cut = informed ? 1 : 0;
  if (item.kind === 'one') return 1 / Math.max(1, item.options.length - cut);
  if (item.kind === 'many') { const k = item.options.filter(o => o.ok).length; return 1 / choose(Math.max(k, item.options.length - cut), k); }
  if (item.kind === 'order') return 1 / fact(item.steps.length - cut);
  if (item.kind === 'match') {
    const right = new Set([...item.pairs.map(p => p[1]), ...item.extra]).size - cut;
    const once = new Set(item.pairs.map(p => p[1])).size === item.pairs.length; // each entry used once: they can be crossed off
    return item.pairs.reduce((g, _, i) => g / Math.max(1, once ? right - i : right), 1);
  }
  return 0;
}

/** The same for one field of a practical. */
export function guessField(f, informed) {
  if (f.kind === 'pick') return 1 / Math.max(1, f.pick.length - (informed && f.pick.length > 2 ? 1 : 0));
  if (f.kind === 'many') return 1 / 2 ** (f.many.length - (informed ? 1 : 0));
  if (f.kind === 'order') return 1 / fact(f.order.length - (informed ? 1 : 0));
  return 0;
}

/** A paper reduced to what the simulation needs: for each entry, the points it asks and the chance to guess it. */
export function outline(paper, informed) {
  return paper.list.map(q => {
    if (!q.job) { const item = bank.item(q.id, q.seed); return { points: item.points, parts: [guess(item, informed)] }; }
    const def = bank.practical(q.job);
    const at = new Attempt({ ...def, console: null }, q.seed);
    const parts = at.fields.map(f => guessField(f, informed));
    return { points: def.on, parts: parts.length ? parts : [0] };
  });
}

export function sit(paper, plan, known, rng) {
  const results = plan.map(({ points, parts }) => {
    const knows = points.every(p => known.has(p));
    let got = 0;
    for (const g of parts) if (rng.next() < (knows ? 1 - SLIP : g)) got++;
    return got / parts.length;
  });
  const r = markPaper(paper, results);
  return { score: r.score, passed: paperPasses({ kind: 'full', finished: true, unseen: 1, score: r.score, domains: r.domains.map(d => d.score) }) };
}

export function odds({ papers = 60, students = 400, shares = [0.5, 0.6, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95, 1] } = {}) {
  const made = Array.from({ length: papers }, (_, i) => buildPaper(emptyExam(0), bank, { kind: 'full', seed: 1000 + i, now: Date.now() }));
  const all = [...POINTS.keys()];
  return ['blind', 'informed'].flatMap(mode => {
    const plans = made.map(p => outline(p, mode === 'informed'));
    return shares.map(k => {
      let pass = 0, twice = 0, mean = 0, within5 = 0;
      for (let s = 0; s < students; s++) {
        const rng = rngOf('student', mode, k, s);
        const known = new Set(rng.shuffle(all).slice(0, Math.round(all.length * k)));
        const run = Array.from({ length: 6 }, () => { const i = rng.int(0, papers - 1); return sit(made[i], plans[i], known, rng); });
        pass += run[0].passed; mean += run[0].score; twice += run[0].passed && run[1].passed;
        within5 += run.some((r, i) => i && r.passed && run[i - 1].passed);
      }
      return { mode, k, mean: mean / students, pass: pass / students, twice: twice / students, within5: within5 / students };
    });
  });
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const t0 = Date.now();
  const rows = odds({ papers: arg('papers', 60), students: arg('students', 400) });
  if (process.argv.includes('--json')) console.log(JSON.stringify(rows));
  else {
    const pc = x => `${Math.round(x * 100)} %`.padStart(6);
    console.log(`bar for one paper: ${RULES.paper.overall * 100} % overall, ${RULES.paper.domain * 100} % in every domain; needed ${RULES.paper.inRow} in a row`);
    console.log('guessing   knows   mean score   passes one   passes two of two   two in a row within six');
    for (const r of rows) console.log(`${r.mode.padEnd(9)} ${pc(r.k)}   ${pc(r.mean)}       ${pc(r.pass)}       ${pc(r.twice)}              ${pc(r.within5)}`);
    console.log(`${((Date.now() - t0) / 1000).toFixed(0)} s`);
  }
}
