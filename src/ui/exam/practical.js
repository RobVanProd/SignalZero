// Practicals on the screen: the job and the answer form on paper, the evidence and the consoles on glass. The same pane
// serves practice (marked at once, with reasons) and mock papers (silent until the paper is handed in).
import { h, clear } from '../dom.js';
import { icon } from '../icons.js';
import { paperMark, FORMS } from '../forms.js';
import { Attempt } from '../../exam/practical.js';
import { objective, SYLLABUS } from '../../exam/syllabus.js';
import { recordJob, jobState, RULES, HOUR } from '../../game/exam.js';
import { blocks, block, rich, sideways } from './blocks.js';
import { choice, columnWidths } from './choice.js';
import { ConsolePane } from './console.js';
import { number } from './question.js';
import { fieldPractice } from './field-practice.js';

/** One field. `res`: its marking, or null while it can still be changed. */
function control(f, at, res, change) {
  const v = at.answers[f.key];
  const label = f.label || f.name || f.key;
  const set = (val, redraw) => { at.answers[f.key] = val; change(f.key, redraw); };
  if (f.kind === 'pick') return choice({ list: f.pick, value: v, label, empty: f.empty, disabled: !!res, change: set });
  if (f.kind === 'many') return h('div', { class: 'x-many', role: 'group', 'aria-label': label }, f.many.map(o => h('label', { class: (v || []).includes(o) ? 'on' : '' }, h('input', { type: 'checkbox', checked: (v || []).includes(o), disabled: !!res, onchange: e => { set(e.target.checked ? [...(at.answers[f.key] || []), o] : (at.answers[f.key] || []).filter(q => q !== o)); e.target.parentElement.classList.toggle('on', e.target.checked); } }), h('span', {}, o))));
  if (f.kind === 'order') {
    const move = (i, d) => { const a = [...at.answers[f.key]]; [a[i], a[i + d]] = [a[i + d], a[i]]; set(a, true); };
    return h('ol', { class: 'x-sort', 'aria-label': label }, v.map((s, i) => h('li', {}, h('b', {}, String(i + 1)), h('span', {}, s), res ? null : [h('button', { type: 'button', 'aria-label': `Move up: ${s}`, disabled: i === 0, 'data-m': `${f.key}|${s}|u`, onclick: () => move(i, -1) }, '↑'), h('button', { type: 'button', 'aria-label': `Move down: ${s}`, disabled: i === v.length - 1, 'data-m': `${f.key}|${s}|d`, onclick: () => move(i, 1) }, '↓')])));
  }
  return h('input', { class: `x-in ${f.wide ? 'wide' : ''}`, type: 'text', inputmode: f.type === 'number' ? 'decimal' : null, value: v ?? '', placeholder: f.hint || '', disabled: !!res, spellcheck: 'false', autocomplete: 'off', autocapitalize: 'off', 'aria-label': label, oninput: e => set(e.target.value) });
}

/** In a table there is room for the right value only; the reasons stand below it, those for mistakes first. */
const short = res => (res ? h('div', { class: `x-mark ${res.ok ? 'ok' : 'no'}` }, icon(res.ok ? 'check' : 'close', 13), h('span', {}, res.ok ? h('span', { class: 'vh' }, 'right') : h('b', {}, res.want))) : null);

function reasons(cells, results, ctx) {
  const list = cells.filter(c => results[c.key]?.why);
  const line = c => h('li', {}, h('b', {}, `${c.name}: `), rich(results[c.key].why, ctx));
  const bad = list.filter(c => !results[c.key].ok), good = list.filter(c => results[c.key].ok);
  return [bad.length ? h('ul', { class: 'clean x-whys' }, bad.map(line)) : null, good.length ? h('details', { class: 'x-whys' }, h('summary', {}, bad.length ? 'Why the others are right' : 'Why this is right'), h('ul', { class: 'clean' }, good.map(line))) : null];
}

const verdict = (res, ctx) => (res ? h('div', { class: `x-mark ${res.ok ? 'ok' : 'no'}` }, icon(res.ok ? 'check' : 'close', 13), h('span', {}, res.ok ? h('span', { class: 'vh' }, 'right. ') : res.want !== null ? [h('b', {}, res.want), ' '] : null, res.why ? rich(res.why, ctx) : null)) : null);

/** mode: practice | paper | report (nothing to type any more). `onChange` runs after every answer, `onRun` after every command. */
export class PracticalPane {
  constructor(x, at, { mode = 'practice', onChange = () => {}, onRun = () => {} } = {}) {
    Object.assign(this, { x, at, mode, onChange });
    this.ctx = { ...x.ctx, quiet: mode === 'paper' };
    this.result = null;
    this.left = h('div', { class: 'x-job sheet holes scroll', tabindex: -1 });
    this.right = h('div', { class: 'x-ev scroll' });
    if (at.def.console && mode !== 'report') {
      this.con = new ConsolePane(at.eng, at.def.console, { host: x.host, onRun: (d, l) => { onRun(d, l); this.tasks(); } });
      this.right.append(this.con.el);
    }
    this.live = at.def.live ? h('div', { class: 'x-live' }) : null;
    // A report has no console any more. It says instead how it could have been done.
    const ways = at.def.console && mode === 'report' ? at.def.solve(at.d).filter(w => w.length > 1).map(([dev, ...cmds]) => ({ term: cmds.join('\n'), title: `One way that works, on ${dev}` })) : [];
    const shows = [...at.shows(), ...ways];
    this.exhibits = [this.live, ...shows.map(s => (s.body ? h('section', { class: 'x-exh glass' }, h('h4', { 'aria-level': 3 }, s.title), blocks(s.body, this.ctx)) : h('section', { class: 'x-exh glass' }, block(s, this.ctx))))].filter(Boolean);
    this.inline = h('div', { class: 'x-inline' });
    this.el = h('div', { class: `x-pane ${this.con ? 'con' : ''}` }, this.left);
    this.narrow = matchMedia('(max-width: 900px)');
    this.turned = () => this.arrange();
    this.arrange();
    this.draw();
  }

  /**
   * On phones and small tablets everything is one column (exam.css, 900px), and what one has to look at stands between
   * the task and the form. Elsewhere it stands beside them. The consoles stay where they are, with what is typed there.
   */
  arrange() {
    if (this.small === this.narrow.matches) return;
    this.small = this.narrow.matches;
    if (this.small) this.inline.append(...this.exhibits); else this.right.prepend(...this.exhibits);
    const beside = this.right.childElementCount > 0;
    this.el.classList.toggle('solo', !beside);
    if (!beside) this.right.remove(); else if (this.right.parentElement !== this.el) this.el.append(this.right);
  }

  /** From now on it is on the screen: time passes in the network, and turning the tablet moves the evidence. */
  run() {
    this.dispose();
    this.arrange(); // it may have been turned while something else was on the screen
    this.narrow.addEventListener('change', this.turned);
    if (this.con) this.clock = setInterval(() => { this.at.eng.advance(1); }, 1000);
  }
  dispose() { clearInterval(this.clock); this.narrow.removeEventListener('change', this.turned); }

  /** Has anything been filled in or typed? */
  get touched() { return this.at.touched() || !!this.con?.used; }

  mark(goals) { const m = this.at.mark(goals); this.result = Object.fromEntries(m.parts.map(p => [p.key, p])); return m; }
  reopen() { this.result = null; this.draw(); }

  drawLive() { if (this.live) this.live.replaceChildren(h('section', { class: 'x-exh glass' }, blocks(this.at.def.live(this.at.d, this.at.answers), this.ctx))); }

  changed(key, redraw) { this.onChange(key); this.drawLive(); if (redraw) { const m = document.activeElement?.dataset?.m; this.draw(); const next = m && [...this.left.querySelectorAll('[data-m]')].find(b => b.dataset.m === m); (next?.disabled ? next.previousElementSibling?.matches('button') ? next.previousElementSibling : next.nextElementSibling : next)?.focus({ preventScroll: true }); } }

  field(f) { return control({ ...f, kind: f.pick ? 'pick' : f.many ? 'many' : f.order ? 'order' : 'text' }, this.at, this.result, (k, r) => this.changed(k, r)); }

  entry(e) {
    const { ctx } = this;
    if (typeof e === 'string') return h('p', {}, rich(e, ctx));
    if (e.grid) {
      const cells = e.grid.rows.flatMap(r => r.map((c, i) => (c && typeof c === 'object' ? { key: c.key, name: [typeof r[0] === 'object' ? '' : r[0], e.grid.cols[i]].filter(Boolean).join(', ') } : null))).filter(Boolean);
      const wide = columnWidths(e.grid.cols, e.grid.rows);
      return h('div', { class: 'x-table x-grid' }, sideways(h('div', { class: 'scroll' }, h('table', {}, h('thead', {}, h('tr', {}, e.grid.cols.map((c, i) => h('th', { scope: 'col', style: { minWidth: wide[i] } }, c)))),
        h('tbody', {}, e.grid.rows.map(r => h('tr', {}, r.map((c, i) => (c && typeof c === 'object' ? h('td', { 'data-col': e.grid.cols[i], class: this.result ? (this.result[c.key].ok ? 'ok' : 'no') : null }, this.field({ label: `${typeof r[0] === 'string' ? `${r[0]}: ` : ''}${e.grid.cols[i]}`, ...c }), short(this.result?.[c.key])) : h(i === 0 ? 'th' : 'td', { scope: i === 0 ? 'row' : null, 'data-col': i ? e.grid.cols[i] : null }, rich(String(c ?? ''), ctx)))))))))), this.result ? reasons(cells, this.result, ctx) : null);
    }
    if (e.spots) {
      const markup = e.svg || this.x.bank.figure(e.fig, e.args);
      const [, , w, hh] = /viewBox="([\d.-]+) ([\d.-]+) ([\d.]+) ([\d.]+)"/.exec(markup).slice(1).map(Number);
      return h('div', { class: 'x-spots' }, sideways(h('div', { class: 'scroll' }, h('div', { class: 'x-map', style: { aspectRatio: `${w} / ${hh}` } }, h('div', { html: markup }), e.spots.map(s => h('div', { class: `x-spot ${this.result ? (this.result[s.key].ok ? 'ok' : 'no') : ''}`, style: { left: `${(s.x / w) * 100}%`, top: `${(s.y / hh) * 100}%`, width: s.w ? `${(s.w / w) * 100}%` : null } }, this.field(s)))))),
        this.result ? h('ul', { class: 'clean' }, e.spots.map(s => h('li', {}, h('b', {}, s.label), verdict(this.result[s.key], ctx)))) : null);
    }
    if (e.key) return h('div', { class: `x-field ${this.result ? (this.result[e.key].ok ? 'ok' : 'no') : ''}` }, h('div', { class: 'lab' }, rich(e.label || '', ctx)), this.field(e), verdict(this.result?.[e.key], ctx));
    if (e.note) return h('p', { class: 'small' }, rich(e.note, ctx));
    return block(e, ctx);
  }

  draw() {
    const { at, x } = this;
    const top = this.left.scrollTop;
    clear(this.left).append(h('div', { class: 'fh' }, h('span', { class: 'org' }, paperMark(16), `Practical · ${at.def.obj}`), h('span', {}, `Form ${FORMS.practical[0]}`)), h('h2', {}, at.def.title), ...blocks(at.brief(), this.ctx));
    this.list = at.tasks.length ? h('ul', { class: 'checklist x-tasks' }) : null;
    if (this.list) { this.left.append(this.list); this.tasks(); }
    this.left.append(this.inline);
    if (at.form.length) this.left.append(h('div', { class: 'x-form' }, at.form.map(e => this.entry(e))));
    this.foot = h('div', { class: 'x-act' });
    this.left.append(this.foot);
    this.left.scrollTop = top;
    this.drawLive();
    if (!x) return;
  }

  /** Goals on the network. While working they show no ticks: whether it works is the player's to find out. */
  tasks() {
    if (!this.list) return;
    clear(this.list).append(...this.at.tasks.map(t => { const r = this.result?.[t.key]; return h('li', { class: r ? (r.ok ? 'ok' : 'con') : '' }, h('span', { class: 'ck' }, r ? icon(r.ok ? 'check' : 'close', 12) : null), h('span', {}, rich(t.text, this.ctx), r && !r.ok && t.why ? h('small', { class: 'x-tw' }, rich(t.why, this.ctx)) : null)); }));
  }
}

const mins = m => `about ${m} min`;
const STATE = { new: 'not tried', seen: 'not passed yet', once: 'first pass', held: 'held' };

// The live mark can change when a learner keeps working on a console.
// A new attempt with fresh numbers is needed for a second recorded check.
function resultNote(m, aided, retry, first, status) {
  if (aided) return 'This was a demonstration. Choose New numbers for an unaided attempt.';
  if (retry) return 'Practice only. Your first check stays on record (' + first + '). Choose New numbers for a fresh attempt.';
  if (m.score < RULES.practical) return 'Read the reasons, then try again with new numbers.';
  if (status.state === 'held') return 'Passed. This practical is held. You passed without help at least ' + (RULES.gap / HOUR) + ' hours apart.';
  // Round up so the time on the receipt never sends someone back too early.
  const at = new Date(Math.ceil(status.recheckAt / 60000) * 60000);
  const when = at.toLocaleString(undefined, { dateStyle:'medium', timeStyle:'short' });
  return 'Passed. To hold this practical, pass again without help on or after ' + when + '. Choose New numbers to practice sooner.';
}

function list(x) {
  const begun = [...x.desk.values()].filter(d => d.name === 'practical').reverse();
  return h('div', { class: 'x-list' }, h('header', { class: 'x-hero' }, h('div', { class: 'eyebrow' }, 'Practicals'), h('h2', {}, 'Work from the evidence'), h('p', {}, `Fill in a plan, set up a port or find a fault. Your first check on each attempt counts. Score at least ${Math.round(RULES.practical * 100)}% without help to pass. Two passes at least ${RULES.gap / HOUR} hours apart count as held.`),
      begun.length ? h('div', { class: 'bn-actions' }, begun.map((d, i) => h('button', { class: `btn ${i ? '' : 'primary'}`, type: 'button', onclick: () => x.show('practical', d.args) }, `Continue: ${d.view.title}`, i ? null : icon('go')))) : null),
    SYLLABUS.map(o => { const js = x.bank.practicalsOf(o.id); return js.length ? h('section', {}, h('h4', { 'aria-level': 3 }, h('span', { class: 'mono' }, o.id), ' ', o.title), h('div', { class: 'mgrid' }, js.map(j => { const s = jobState(x.st, j.id); return h('button', { class: `mtile ${s.state === 'held' ? 'done' : ''}`, type: 'button', onclick: () => x.show('practical', { id: j.id }) }, h('span', { class: 'c' }, j.console ? `Consoles · ${mins(j.minutes)}` : mins(j.minutes)), h('span', { class: 't' }, j.title), h('span', { class: 's' }, s.state === 'held' ? icon('check', 13) : null, x.desk.has(`practical ${j.id}`) ? 'not finished' : s.recheckAt && s.recheckAt <= x.now() ? 'ready to recheck' : STATE[s.state], s.best !== null ? ` · best unaided ${Math.round(s.best * 100)}%` : '')); }))) : null; }));
}

export function practical(x, { id = null, seed = null } = {}) {
  if (!id) return { el: list(x), title: 'Practicals' };
  const def = x.bank.practical(id);
  const s0 = seed ?? (x.now() % 1e9);
  const at = new Attempt(def, s0);
  const pane = new PracticalPane(x, at, {});
  let since = x.now(), spent = 0, aided = false, checked = false, first;
  const time = () => spent + (x.now() - since) / 1000;
  const act = (retry = false) => {
    const m = pane.result ? at.mark() : null;
    clear(pane.foot).append(...[
      m ? h('div', { class: `x-res ${m.score >= RULES.practical ? 'ok' : 'no'}`, role: 'status', tabindex: -1 }, h('b', {}, `${m.right} of ${m.total} right.`), ' ', resultNote(m, aided, retry, first, jobState(x.st, id)), number(`${id} ${s0}`)) : null,
      h('div', { class: 'bn-actions' }, m ? [h('button', { class: 'btn primary', type: 'button', onclick: () => x.show('practical', { id, seed: s0 + 1 }) }, 'New numbers', icon('go')), at.eng ? h('button', { class: 'btn', type: 'button', onclick: () => { pane.reopen(); act(); } }, 'Keep working') : null, h('button', { class: 'btn ghost', type: 'button', onclick: () => x.show('practical') }, 'All practicals')]
        : [h('button', { class: 'btn primary', type: 'button', onclick: check }, 'Check my work'), checked ? null : h('button', { class: 'btn ghost', type: 'button', onclick: help }, 'Show me')]),
      m && (m.score<1 || aided) ? fieldPractice(x,[def],1) : null,
    ].filter(Boolean));
  };
  const check = () => {
    const m = pane.mark();
    const retry = checked;
    if (!checked) {
      checked = true;
      first = m.right + ' of ' + m.total;
      recordJob(x.st, id, { seed: s0, score: m.score, aided, now: x.now(), secs: Math.round(time()) });
      x.log('exam-practical', { id, score: Math.round(m.score * 100), aided });
      x.save();
    }
    x.sound?.(m.score >= RULES.practical ? 'ok' : 'miss');
    pane.draw();
    act(retry);
    pane.foot.querySelector('.x-res').focus({ preventScroll: true });
    pane.foot.scrollIntoView({ block: 'nearest' });
  };
  const help = () => {
    aided = true;
    for (const f of at.fields) { const k = at.key[f.key]; at.answers[f.key] = f.kind === 'many' || f.kind === 'order' ? [...k] : typeof k === 'object' && !Array.isArray(k) ? k.show : [k].flat()[0]; }
    if (at.eng && def.solve) for (const [dev, ...cmds] of def.solve(at.d)) for (const c of cmds) { pane.con.dev = dev; pane.con.submit(c); }
    check();
  };
  act();
  return {
    el: pane.el, title: def.title, pane, attempt: at, scroll: pane.left, desk: `practical ${id}`, back: { id, on: `practical ${id}` }, lost: true,
    shown: () => { since = x.now(); pane.run(); },
    leave: () => { pane.dispose(); x.minutes((x.now() - since) / 60000); spent = time(); x.save(); },
    busy: () => !checked && pane.touched,
  };
}
