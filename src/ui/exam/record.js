// "Where you stand": the city of 25 buildings, the next thing to do, the bar for "ready" and the whole course.
import { h } from '../dom.js';
import { icon } from '../icons.js';
import { paperMark } from '../forms.js';
import { DOMAINS, EXAM, objective, POINTS } from '../../exam/syllabus.js';
import { cityBlocks } from '../../exam/skyline.js';
import { standing, readiness, nextStep, dueList, missedList, COURSE, RULES, HOUR, DAY, paperPasses, PAPERS } from '../../game/exam.js';

const ISSUES = 'https://github.com/RobVanProd/SignalZero/issues';
const pct = x => `${Math.round(x * 100)}%`;
const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
export const when = (t, now) => { const d = Math.round((t - now) / 60000); return d < 60 ? `in ${many(Math.max(1, d), 'minute')}` : d < 36 * 60 ? `in ${many(Math.round(d / 60), 'hour')}` : `in ${Math.round(d / 1440)} days`; };

/** What the card on the left says, and what its button does. */
function next(x) {
  const n = nextStep(x.st, x.bank, { now: x.now() });
  const o = n.objective && objective(n.objective);
  return {
    review: () => ['Practice', `${many(n.due + n.missed, 'question')} for today`, 'Try these from memory. After the round, use the field missions in the report to practice anything you missed.', `Answer ${Math.min(RULES.batch, n.due + n.missed)} now`, () => x.show('practice', { size: Math.min(RULES.batch, n.due + n.missed), start: true })],
    practice: () => ['Practice', `Finish ${o.id}`, `You have read the page on ${lower(o.title)}. ${many(n.left, 'point')} on it ${n.left === 1 ? 'has' : 'have'} not been asked yet.`, `Practice ${o.id}`, () => x.show('practice', { objective: o.id, size: 12, news: true, start: true })],
    practical: () => ['Practical', n.title, `Objective ${o.id}. ${{ new: 'Put the idea to work. Use the site plan to configure, calculate or diagnose.', seen: 'It did not work out last time. The numbers are new, the task is the same.', once: 'You have done this once. Try again with new numbers and no help.' }[n.state]}`, 'Start the practical', () => x.show('practical', { id: n.job })],
    read: () => ['Manual', `${o.id} ${o.title}`, x.oneSection === false
      ? 'Choose One section at a time on the page to try a quick check and a field job.'
      : 'Read a short section. Try its quick check, then take a related field job and test the service.',
      'Start reading', () => x.show('manual', { objective: o.id, oneSection: x.oneSection ?? true })],
    paper: () => ['Mock exam', x.st.papers.length ? 'Take another mock exam' : 'Take your first mock exam', 'You have worked through the course. Try a timed paper to find topics that need another look.', 'Go to the exam', () => x.show('paper')],
    rest: () => ['Nothing due', 'Come back later', `The next question returns ${when(n.at, x.now())}. Try the vocabulary cards while you wait or take a field mission below.`, 'Go through the words', () => x.show('words')],
  }[n.do]();
}
const lower = t => (/^[A-Z]{2}|^IPv|^DHCP/.test(t) ? t : t[0].toLowerCase() + t.slice(1));

const BAR = {
  points: r => ['Recall across all objectives', `${r.have} of ${POINTS.size} points held. Aim for ${pct(RULES.held)} overall and at least ${pct(RULES.heldEach)} on each objective.`],
  practicals: () => ['Every practical, twice', `pass without help at least ${RULES.gap / HOUR} hours apart`],
  papers: () => ['Two full exams in a row', `at least ${pct(RULES.paper.overall)}, no domain below ${pct(RULES.paper.domain)}, at least two thirds of questions new to you`],
  tickets: () => [`${RULES.tickets} Night Shift tickets`, 'closed without a hint, on networks you do not know'],
};

function bar(x) {
  const list = readiness(x.st, x.bank, { now: x.now(), tickets: x.host.tickets });
  const ready = list.every(r => r.ok);
  return h('section', { class: 'x-bar glass' }, h('h3', {}, ready ? 'You meet the bar' : 'The bar'),
    h('p', { class: 'small muted' }, ready ? 'You’ve met all four practice targets. Try a fresh case without help, explain the evidence and keep up with reviews.' : 'These four targets track recall, practical work, timed exams and independent repairs.'),
    list.map(r => {
      const [name, how] = BAR[r.id](r);
      const share = r.need ? Math.min(1, r.have / r.need) : 0;
      return h('div', { class: `x-crit ${r.ok ? 'ok' : ''}` }, h('div', { class: 'x-ck' }, r.ok ? icon('check', 13) : null), h('div', {}, h('b', {}, name), h('small', {}, how)), h('span', { class: 'mono' }, `${r.have}/${r.need}`),
        h('div', { class: 'x-meter', role: 'progressbar', 'aria-label': name, 'aria-valuemin': 0, 'aria-valuemax': r.need, 'aria-valuenow': Math.min(r.need,r.have) }, h('i', { style: { width: pct(share) } })));
    }),
    x.host.incident('shift')?.go && h('button', {class:'btn small', type:'button', onclick:()=>x.play('shift')}, 'Take a Night Shift ticket'),
    h('p', { class: 'x-honest' }, 'These targets are unofficial. Nobody has compared them with real exam results yet. CompTIA may also test examples beyond the published list.'));
}

/** Scores of past papers as dots over time, against the bar. One series, so no legend; the table below says it in words. */
function papers(x) {
  const ps = x.st.papers.slice(-12);
  if (!ps.length) return null;
  const W = 420, H = 120, l = 34, b = 18, at = i => l + 14 + (i * (W - l - 40)) / Math.max(1, ps.length - 1), y = v => 8 + (1 - v) * (H - b - 8);
  const dots = ps.map((p, i) => `<g><title>${new Date(p.t).toLocaleDateString()} · ${PAPERS[p.kind].name}: ${pct(p.score)}</title><circle cx="${at(i)}" cy="${y(p.score)}" r="11" class="hit"/><circle cx="${at(i)}" cy="${y(p.score)}" r="${p.kind === 'full' ? 5 : 3.5}" class="${paperPasses(p) ? 'dot on' : 'dot'}"/></g>`).join('');
  const last = ps[ps.length - 1];
  const svg = `<svg viewBox="0 0 ${W} ${H}" class="x-chart" role="img" aria-label="Mock exam scores, oldest first: ${ps.map(p => pct(p.score)).join(', ')}. The bar is ${pct(RULES.paper.overall)}."><path d="M${l} ${y(0)}H${W - 4}M${l} ${y(0.5)}H${W - 4}M${l} ${y(1)}H${W - 4}" class="grid"/>${[0, 0.5, 1].map(v => `<text x="${l - 6}" y="${y(v) + 4}" text-anchor="end">${pct(v)}</text>`).join('')}<path d="M${l} ${y(RULES.paper.overall)}H${W - 4}" class="goal"/><path d="${ps.map((p, i) => `${i ? 'L' : 'M'}${at(i)} ${y(p.score)}`).join('')}" class="ln"/>${dots}<text x="${at(ps.length - 1)}" y="${y(last.score) - 10}" text-anchor="middle" class="v">${pct(last.score)}</text></svg>`;
  return h('section', { class: 'x-papers' }, h('h3', {}, 'Your mock exams'), h('div', { html: svg }), h('p', { class: 'small muted' }, `Large dots are full exams. The dashed line is the bar, ${pct(RULES.paper.overall)}.`));
}

const WORDS = { held: 'held', once: 'right once', seen: 'missed or guessed', fading: 'fading', new: 'not asked yet' };

export function record(x) {
  const now = x.now();
  const all = standing(x.st, x.bank, now);
  const by = Object.fromEntries(all.map(o => [o.id, o]));
  const held = all.reduce((a, o) => a + o.n.held, 0);
  const [kind, title, text, label, go] = next(x);
  const due = dueList(x.st, x.bank, now).length + missedList(x.st, x.bank, now).length;
  const tip = h('div', { class: 'x-tip', role: 'status' }, h('span', { class: 'muted' }, 'Point at a building to see what you hold there.'));
  const tell = o => tip.replaceChildren(h('b', {}, `${o.id} ${o.title}`), h('span', { class: 'mono' }, Object.entries(WORDS).filter(([k]) => o.n[k]).map(([k, w]) => `${o.n[k]} ${w}`).join(' · ')));
  const city = h('div', { class: 'x-city' }, cityBlocks(all, DOMAINS).map(b => {
    const el = h('div', { class: 'x-block' }, h('div', { html: b.svg }), h('div', { class: 'x-dom' }, h('b', {}, b.title), h('small', {}, `${b.weight}% of the exam`)));
    el.style.setProperty('--w', b.width);
    return el;
  }));
  for (const g of city.querySelectorAll('.xb')) {
    const id = g.dataset.obj;
    const open = () => x.show('manual', { objective: id });
    g.addEventListener('pointerenter', () => tell(by[id]));
    g.addEventListener('focus', () => tell(by[id]));
    g.addEventListener('click', open);
    g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
  }

  const stateBar = o => h('div', { class: 'x-seg', role: 'img', 'aria-label': Object.entries(WORDS).filter(([k]) => o.n[k]).map(([k, w]) => `${o.n[k]} ${w}`).join(', ') }, ['held', 'fading', 'once', 'seen', 'new'].filter(k => o.n[k]).map(k => h('i', { class: k, style: { flexGrow: o.n[k] } })));
  const course = h('div', { class: 'x-course' }, COURSE.map((part, i) => h('section', {}, h('h4', {}, h('span', {}, `Part ${i + 1}`), part.title),
    part.objectives.map(id => { const o = by[id]; return h('button', { class: `x-row ${o.read ? 'read' : ''}`, type: 'button', onclick: () => x.show('manual', { objective: id }) }, h('b', { class: 'mono' }, id), h('span', {}, o.title), stateBar(o), h('em', { class: 'mono' }, `${o.n.held}/${o.total}`)); }),
    part.play.length ? h('div', { class: 'x-play' }, h('small', {}, 'In the game'), part.play.map(id => { const m = x.host.incident(id); return m?.go ? h('button', { class: 'chip', type: 'button', onclick: () => x.play(id) }, m.name) : m ? h('span', { class: 'muted' }, m.name) : null; })) : null)));

  // In the order of the page the next step comes right after the heading, so it is the first thing on a phone and for the
  // keyboard. On a large screen the city stands between the two (exam.css, .x-top).
  return h('div', { class: 'x-record' },
    h('div', { class: 'x-top' },
      h('header', { class: 'x-hero' }, h('div', { class: 'eyebrow' }, 'Record of qualification'),
        h('h2', {}, held ? h('span', {}, String(held)) : null, held ? ` of ${POINTS.size} windows lit` : 'One city, 25 objectives'),
        h('p', {}, `${POINTS.size} windows, one per study point. Answer correctly twice at least ${RULES.gap / HOUR} hours apart to light one. It fades after ${RULES.fresh / DAY} days without review.`)),
      h('section', { class: 'stub sheet holes x-next' }, h('div', { class: 'fh' }, h('span', { class: 'org' }, paperMark(16), `Next · ${kind}`), due ? h('span', {}, `${due} waiting`) : null), h('h2', {}, title), h('p', {}, text), h('button', { class: 'btn primary', type: 'button', onclick: go }, label, icon('go'))),
      city, tip, bar(x), papers(x)),
    h('h3', { class: 'x-h' }, 'The course, in the order that makes sense'),
    x.host.field && h('div', { class: 'x-play' }, h('button', { class: 'chip', type: 'button', onclick: () => x.host.field() }, 'Day shift · Field missions'), h('small', {}, 'Work on a different site after each lesson. The manual links to relevant jobs.')),
    course,
    h('p', { class: 'x-plan' }, h('b', {}, 'Before you set a date: '), `CompTIA estimates that ${EXAM.code} retires in ${EXAM.retires}. A draft for the exam after it, ${EXAM.next}, is out, and this course does not teach what is new there. Check on CompTIA's site which of the two you can book.`),
    h('p', { class: 'x-legal' }, `Unofficial. Not affiliated with or endorsed by CompTIA. The structure follows the published ${EXAM.code} objectives (${EXAM.source.toLowerCase()}, checked ${EXAM.checked}); every text, question and practical is our own, and none of them comes from the real exam.`),
    h('p', { class: 'x-legal' }, 'Found a mistake? A question shows its number once it is answered. Send us the number and what is wrong: ', h('a', { href: ISSUES, target: '_blank', rel: 'noopener' }, ISSUES.replace('https://', '')), '.'));
}
