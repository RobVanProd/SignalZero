// A finished mock exam as a file, and what six such files say about step 0 of the test in docs/EXAM_COURSE.md: does a mock
// exam measure what it should? Pure functions, no DOM. The thresholds are the registered ones and are not options.
import { solution } from '../exam/items.js';
import { plain, unmarked } from '../exam/markup.js';
import { markPaper } from './exam.js';

/** How much of the course somebody had seen when a mock exam began, questions only looked at in the book included. Step 0 asks for people who had seen nothing. */
export const seenBefore = st => ({ pages: new Set([...Object.keys(st.read), ...Object.keys(st.parts)]).size, questions: new Set([...Object.keys(st.items), ...Object.keys(st.seen || {})]).size, exams: st.papers.length });

/** An answer in the words that stood on the screen; '' if there is none. */
export function inWords(item, answer) {
  if (answer === null || answer === undefined || answer === '') return '';
  if (item.kind === 'one') return plain(item.options[answer]?.t ?? '');
  if (item.kind === 'many') return [...answer].sort((a, b) => a - b).map(i => plain(item.options[i]?.t ?? '')).join(' + ');
  if (item.kind === 'order') return answer.map(plain).join(' > ');
  if (item.kind === 'match') return item.pairs.filter(([l]) => answer[l]).map(([l]) => `${plain(l)} = ${plain(answer[l])}`).join('; ');
  return String(answer);
}

/** What stands beside a question: a printout or a table as text, a drawing by its caption. */
function exhibit(show) {
  if (!show) return '';
  if (Array.isArray(show)) return show.map(exhibit).filter(Boolean).join('\n');
  if (typeof show === 'string') return plain(show);
  if (show.term) return unmarked(show.term);
  if (show.table) return [show.table.cols, ...show.table.rows].map(r => r.map(c => plain(String(c))).join(' | ')).join('\n');
  return show.fig || show.svg ? `(drawing${show.cap ? `: ${plain(show.cap)}` : ''})` : '';
}

/**
 * The last mock exam for whoever evaluates it: every question with the answer given, the key and the seconds spent. It
 * holds no name and nothing about the computer, and it goes nowhere by itself.
 */
export function resultFile(st, bank) {
  const L = st.last, res = markPaper(L.paper, L.results);
  return {
    v: 1, what: 'mock exam', t: L.t, kind: L.paper.kind, seed: L.paper.seed, minutes: L.paper.minutes, secs: Math.round(L.used), byHand: L.byHand !== false, breaks: L.breaks || 0, before: L.before || null,
    score: res.score, domains: Object.fromEntries(res.domains.filter(d => d.n).map(d => [d.id, { n: d.n, score: d.score }])),
    questions: L.paper.list.map((q, i) => {
      const row = { n: i + 1, id: q.job || q.id, seed: q.seed, objective: q.obj, score: L.results[i], secs: Math.round(L.times?.[i] || 0) };
      if (q.job) return { ...row, practical: true, q: bank.practical(q.job).title };
      const item = bank.item(q.id, q.seed);
      return { ...row, q: plain(item.q), show: exhibit(item.show), answer: inWords(item, L.answers[i]), key: inWords(item, solution(item)), why: plain(item.why) };
    }),
  };
}

export const STEP0 = { each: 3, level: 0.7, defended: 3 };
const GATES = {
  order: ['Order', 'every engineer scores higher than every novice', 'The mock exam measures something else. Stop.'],
  level: ['Level', 'every engineer reaches 70 %', 'The mock exam is harder than the job, or strange. Look at what the engineers missed before anything else.'],
  keys: ['Keys', 'an engineer can defend an answer in at most 3 of the 270 questions', 'The chapters need a reading by people before anybody learns from them.'],
  time: ['Time', 'every engineer hands in before the clock ends', 'The mock exams ask for more than the real one does in the same time. Fewer or shorter practicals.'],
};

/**
 * people: [{ id, group: 'engineer' | 'novice', result: a result file or null, defended: [numbers of questions] or null }].
 * A gate fails as soon as one person has shown that it fails, and passes only when everybody it asks about has been there.
 */
export function scoreStep0(people) {
  const of = g => people.filter(p => p.group === g), here = g => of(g).filter(p => p.result?.kind === 'full');
  const E = here('engineer'), N = here('novice'), all = E.length === STEP0.each, both = all && N.length === STEP0.each;
  const pct = v => `${Math.round(v * 1000) / 10} %`, list = (ps, f) => ps.map(p => `${p.id} ${f(p)}`).join(', ') || 'nobody yet';
  const low = E.length ? Math.min(...E.map(p => p.result.score)) : null, high = N.length ? Math.max(...N.map(p => p.result.score)) : null;
  const judged = E.filter(p => Array.isArray(p.defended)), claims = judged.reduce((n, p) => n + p.defended.length, 0);
  const gate = (id, bad, done, found) => ({ id, label: GATES[id][0], need: GATES[id][1], found, verdict: bad ? 'failed' : done ? 'passed' : 'open', ...(bad ? { then: GATES[id][2] } : {}) });
  const gates = [
    gate('order', low !== null && high !== null && low <= high, both, `engineers ${list(E, p => pct(p.result.score))}; novices ${list(N, p => pct(p.result.score))}`),
    gate('level', low !== null && low < STEP0.level, all, list(E, p => pct(p.result.score))),
    gate('keys', claims > STEP0.defended, all && judged.length === E.length, judged.length ? `${claims}: ${list(judged, p => (p.defended.length ? `no. ${p.defended.join(', ')}` : 'none'))}` : 'not asked yet'),
    gate('time', E.some(p => !p.result.byHand), all, list(E, p => `${Math.round(p.result.secs / 60)} of ${p.result.minutes} min${p.result.byHand ? '' : ', closed by the clock'}`)),
  ];
  const warnings = people.flatMap(p => {
    const r = p.result, b = r?.before;
    if (!r) return [`${p.id}: no file, counts as open`];
    return [
      r.kind !== 'full' && `${p.id}: a "${r.kind}" exam. Only a full one counts`,
      r.breaks > 0 && `${p.id}: ${r.breaks === 1 ? 'one interruption' : `${r.breaks} interruptions`}. The clock stood still meanwhile, so the time says little`,
      !b && `${p.id}: the file does not say what of the course had been seen before`,
      b && (b.pages || b.questions || b.exams) && `${p.id}: not a fresh browser. Seen before: ${b.pages} pages, ${b.questions} questions, ${b.exams} mock exams`,
      p.group === 'engineer' && !Array.isArray(p.defended) && `${p.id}: has not gone through the missed questions yet ("defended" in the roster)`,
    ].filter(Boolean);
  });
  const verdict = gates.some(g => g.verdict === 'failed') ? 'failed' : gates.every(g => g.verdict === 'passed') ? 'passed' : 'open';
  return { gates, verdict, warnings, spent: people.filter(p => p.result).map(p => ({ id: p.id, group: p.group, score: p.result.score, minutes: Math.round(p.result.secs / 60), practicals: Math.round(p.result.questions.filter(q => q.practical).reduce((s, q) => s + q.secs, 0) / 60) })) };
}
