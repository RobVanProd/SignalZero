// The exam course: one full screen over the world with its own navigation. It knows the game around it only through
// `host`: { load(), save(st), log(type, data), exit(), play(id), incident(id), tickets, touch, calm, sound(name), now() }.
// A view is a function (x, args) that returns an element or { el, title, keys, shown, leave, busy, running, desk, scroll }.
// `scroll`: the part that the page keys move, where it is not the whole view.
// `desk`: a view with this name stays on the desk while it is `busy()`: whoever looks something up in the manual finds it
// as they left it.
import { h, clear, ask, overlay, keepScroll } from '../dom.js';
import { lightMark } from '../forms.js';
import { EXAM } from '../../exam/syllabus.js';
import { bank as course } from '../../exam/index.js';
import { openRecord, addMinutes, dueList, missedList } from '../../game/exam.js';
import { record } from './record.js';
import { manual } from './manual.js';
import { practice } from './practice.js';
import { practical } from './practical.js';
import { paper } from './paper.js';
import { words } from './words.js';

const VIEWS = {
  record: ['Record', record], manual: ['Manual', manual], practice: ['Practice', practice],
  practical: ['Practicals', practical], paper: ['Mock exam', paper], words: ['Words', words],
};

export class ExamScreen {
  constructor(host, { view = 'record', args = {}, bank = course } = {}) {
    this.host = host;
    this.st = openRecord(host.load(), bank, this.now());
    this.bank = bank;
    this.desk = new Map(); // name -> { name, args, view, place }, the one left last at the end; place() scrolls it back
    // what a view may use; nothing else of the screen
    this.x = {
      host, bank, st: this.st, now: () => this.now(), lastPage: null, desk: this.desk,
      rememberReading: (objective, section, oneSection) => { this.at.args = { objective, section, oneSection }; },
      show: (v, a) => this.show(v, a), play: id => this.leaveTo(() => host.play(id)), log: (t, d) => host.log(t, d), save: () => host.save(this.st),
      minutes: m => addMinutes(this.st, this.now(), Math.round(m * 10) / 10), sound: n => host.sound?.(n),
      ctx: { bank, go: id => this.show('manual', { objective: id }), play: id => this.leaveTo(() => host.play(id)), incident: id => host.incident(id) },
    };
    this.build();
    this.open(view, args);
  }

  now() { return this.host.now ? this.host.now() : Date.now(); }

  build() {
    this.tabs = Object.fromEntries(Object.entries(VIEWS).map(([k, [label]]) => [k, h('button', { type: 'button', class: 'ex-tab', onclick: () => this.tab(k) }, label)]));
    this.nav = h('nav', { class: 'ex-nav', 'aria-label': 'Exam course' }, Object.values(this.tabs));
    this.exit = h('button', { class: 'btn small ghost', type: 'button', onclick: () => (this.view.running ? this.pause() : this.leaveTo(() => this.close())) }, 'Exit');
    this.body = h('main', { class: 'x-view scroll' });
    this.root = h('div', { class: 'ex', role: 'dialog', 'aria-label': `Unofficial course for ${EXAM.name} ${EXAM.code}` },
      h('header', { class: 'ex-top' }, h('div', { class: 'ex-id' }, lightMark(28), h('div', {}, h('b', {}, 'Exam course'), h('small', {}, `Network+ ${EXAM.code} · unofficial`))), this.nav, this.exit), this.body);
    this.ov = overlay(this.root, { dismissable: false, cls: 'bench-ov', onClose: () => this.escape() });
    this.onKey = e => { if (!e.defaultPrevented && this.view?.keys && this.isTop() && this.view.keys(e)) e.preventDefault(); };
    document.addEventListener('keydown', this.onKey);
  }

  /** No question or editor lies over this screen. */
  isTop() { const all = document.querySelectorAll('.overlay'); return all[all.length - 1] === this.ov; }

  escape() {
    if (this.view.running || /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName || '')) { document.activeElement?.blur(); return; }
    if (this.name === 'record') this.leaveTo(() => this.close());
    else this.show('record');
  }

  /** Leave the course; asks first where something would be lost. */
  async leaveTo(then) {
    const open = [...this.desk.values(), ...(this.view?.busy?.() ? [{ view: this.view }] : [])].map(d => d.view).filter(v => v.lost);
    if (open.length && !await ask({ title: 'Leave without checking?', text: `${open.map(v => `"${v.title}"`).join(' and ')} ${open.length === 1 ? 'is' : 'are'} not finished. What you did there is not kept.`, ok: 'Leave', cancel: 'Stay' })) return;
    this.drop();
    this.desk.clear();
    then();
  }

  async pause() {
    if (await ask({ title: 'Stop the clock?', text: 'The exam will wait for you. The report will mention the break, because on exam day there is none.', ok: 'Stop the clock', cancel: 'Stay' })) { this.drop(); this.open('paper'); }
  }

  /** Another view of the course. Unfinished work stays on the desk. */
  show(name, args) { this.drop(); this.open(name, args); }

  /** A tab leads back to what was left unfinished there; pressed again, to the overview. */
  tab(name) {
    const left = this.name !== name && [...this.desk.values()].filter(d => d.name === name).pop();
    this.show(name, left ? left.args : {});
  }

  drop() {
    const v = this.view;
    v?.leave?.();
    if (v?.desk) { this.desk.delete(v.desk); if (v.busy()) this.desk.set(v.desk, { name: this.name, args: v.back, view: v, place: keepScroll(this.body) }); }
    this.view = null;
  }

  open(name, args = {}) {
    this.name = name;
    this.at = { view: name, args }; // where to come back to after an incident
    const kept = this.desk.get(args.on || (name === 'practical' && args.id && args.seed === undefined ? `practical ${args.id}` : ''));
    const v = kept ? kept.view : VIEWS[name][1](this.x, args);
    this.view = v instanceof Node ? { el: v } : v;
    if (this.view.desk) this.desk.delete(this.view.desk);
    clear(this.body).append(this.view.el);
    this.body.scrollTop = 0;
    this.body.dataset.view = name;
    this.root.classList.toggle('sitting', !!this.view.running);
    this.exit.textContent = this.view.running ? 'Stop' : 'Exit';
    const due = dueList(this.st, this.bank, this.now()).length + missedList(this.st, this.bank, this.now()).length;
    for (const [k, b] of Object.entries(this.tabs)) { b.classList.toggle('on', k === name); if (k === name) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }
    this.tabs.practice.replaceChildren('Practice', ...(due ? [h('i', { class: 'ex-due', 'aria-label': `${due} waiting` }, String(due))] : []));
    this.body.tabIndex = -1;
    (this.view.scroll || this.body).focus({ preventScroll: true });
    this.view.shown?.();
    kept?.place();
  }

  /** Another tab has recorded something: go on from there, but keep a paper that is being written here. */
  replace(st) {
    const paper = this.view?.running ? this.st.running : null;
    for (const k of Object.keys(this.st)) delete this.st[k];
    Object.assign(this.st, openRecord(st, this.bank, this.now()), paper && { running: paper });
  }

  /** The page is being hidden or closed: keep what is on it. */
  keep() { this.host.save(this.st); }

  /** Take the screen away. The host is told, so that the game can show what comes next. */
  close() { this.dispose(); this.host.exit(); }

  dispose() {
    this.drop();
    document.removeEventListener('keydown', this.onKey);
    this.host.save(this.st);
    this.ov.remove();
  }
}
