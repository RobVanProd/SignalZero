// Manual pages and exhibits: turns the blocks of the content files into elements. On paper what people wrote, in a
// strip of glass what a machine said. ctx: { bank, go(objectiveId), play(incidentId), incident(id), quiet }.
// `quiet` is for questions and papers: no links that would lead away from them.
import { h } from '../dom.js';
import { icon } from '../icons.js';
import { inline, marked, plain, unmarked } from '../../exam/markup.js';
import { objective } from '../../exam/syllabus.js';

/** An abbreviation that can be asked: a tap writes behind it what it stands for, another takes that away again. */
function abbr(w) {
  const long = h('span', { class: 'x-long hidden' }, ` (${w.t}: ${w.m})`);
  return [h('abbr', { class: 'x-abbr', title: `${w.t}: ${w.m}`, onclick: () => long.classList.toggle('hidden') }, w.text), long];
}

/** Inline text to nodes. With `ctx.gloss` abbreviations say what they stand for (manual pages only). */
export function rich(text, ctx = {}) {
  return inline(text).flatMap(x => {
    if (x.t === 'b') return h('b', {}, x.v);
    if (x.t === 'code') return h('code', {}, x.v.split(/((?<![^ ])-\S+)/).filter(Boolean).map(w => (/^-./.test(w) ? h('span', { class: 'nb' }, w) : w))); // "-ano" stays in one piece
    if (x.t !== 'ref') return ctx.gloss ? ctx.gloss(x.v, plain(text)).flatMap(p => (typeof p === 'string' ? p : abbr(p))) : x.v;
    const o = objective(x.to);
    const label = x.v !== x.to ? x.v : o ? `${o.id} ${o.title}` : ctx.incident?.(x.to)?.name || x.to;
    if (ctx.quiet || (!o && !ctx.incident?.(x.to)?.go)) return label;
    // a real link: unlike a button it can break across lines, so no bracket is left alone at the end of one
    return h('a', { class: 'linkish', href: `#${x.to}`, onclick: e => { e.preventDefault(); if (o) ctx.go?.(o.id); else ctx.play?.(x.to); } }, label);
  });
}

const mark = text => marked(text).map(x => (x.hit ? h('mark', {}, x.v) : x.v));

/** Console output. The text gets a little smaller where that makes its longest line fit (see .x-term in exam.css). */
export function terminal(b, ctx = {}) {
  const chars = Math.max(20, ...unmarked(b.term).split('\n').map(l => l.length));
  return h('figure', { class: 'x-term' }, b.title ? h('figcaption', { class: 'x-tt' }, b.title) : null,
    sideways(h('pre', { class: `scroll${b.os ? ` os-${b.os}` : ''}`, tabindex: 0, style: `--n:${chars}` }, mark(b.term))), b.note ? h('p', { class: 'x-note' }, rich(b.note, ctx)) : null);
}

/** Something wide in a narrow place: says so as long as there is more to the right than one can see. */
export function sideways(box) {
  const note = h('p', { class: 'x-more hidden' }, 'There is more to the right: scroll sideways.');
  const look = () => note.classList.toggle('hidden', box.scrollWidth - box.clientWidth - box.scrollLeft < 12);
  box.addEventListener('scroll', look, { passive: true });
  new ResizeObserver(look).observe(box);
  return [box, note];
}

export function figure(b, ctx) {
  const markup = b.svg || ctx.bank?.figure(b.fig, b.args);
  return h('figure', { class: 'x-fig' }, sideways(h('div', { class: 'x-draw scroll', html: markup || '' })), b.cap ? h('figcaption', {}, rich(b.cap, ctx)) : null);
}

/** A table. With `cover` one column can be hidden and turned up cell by cell: the oldest way to learn a list. */
export function table(b, ctx) {
  const t = b.table;
  const mono = new Set(t.mono || []);
  const dates = i => t.rows.length > 0 && t.rows.every(r => /^(\d{4}-\d\d-\d\d|\D{0,12})$/.test(plain(String(r[i] ?? '')))) && t.rows.some(r => /^\d{4}-/.test(String(r[i] ?? ''))); // a date broken at its hyphen reads like two numbers
  const tight = t.cols.map((_, i) => dates(i) || (i === 0 || mono.has(i)) && Math.max(0, ...t.rows.map(r => plain(String(r[i] ?? '')).length)) <= (i ? 24 : 20)); // longer cells have to break, or they push the others off the page
  const cells = [];
  const body = h('tbody', {}, t.rows.map(r => h('tr', {}, r.map((v, i) => {
    const td = h(i === 0 && t.head !== false ? 'th' : 'td', { class: [mono.has(i) ? 'mono' : '', tight[i] ? 'nw' : ''].filter(Boolean).join(' ') || null, scope: i === 0 && t.head !== false ? 'row' : null }, rich(String(v), ctx));
    if (i === t.cover) cells.push({ td, v: String(v) });
    return td;
  }))));
  const el = h('table', {}, h('thead', {}, h('tr', {}, t.cols.map(c => h('th', { scope: 'col' }, c)))), body);
  let btn = null;
  if (t.cover !== undefined && !ctx.quiet) {
    let on = false;
    const name = t.cols[t.cover], label = name ? `Cover "${name}"` : t.cover ? 'Cover the answers' : 'Cover the first column';
    const show = c => { c.td.replaceChildren(...rich(c.v, ctx).map(n => (n instanceof Node ? n : document.createTextNode(n)))); c.td.classList.remove('x-cov'); };
    btn = h('button', { class: 'x-cover', type: 'button', 'aria-pressed': 'false', onclick: () => {
      on = !on;
      btn.setAttribute('aria-pressed', String(on));
      btn.textContent = on ? 'Show all' : label;
      for (const c of cells) {
        if (!on) { show(c); continue; }
        c.td.classList.add('x-cov');
        c.td.replaceChildren(h('button', { type: 'button', 'aria-label': `Show ${name || 'the answer'}`, onclick: e => { const next = cells[cells.indexOf(c) + 1]?.td.querySelector('button'); show(c); if (e.detail === 0) next?.focus(); } }));
      }
    } }, label);
  }
  return h('div', { class: 'x-table' }, t.title || btn ? h('div', { class: 'x-th' }, h('b', {}, t.title || ''), btn) : null, sideways(h('div', { class: 'scroll' }, el)), t.note ? h('p', { class: 'x-note' }, rich(t.note, ctx)) : null);
}

/** A question to answer in one's head before reading on. */
function think(b, ctx) {
  const a = h('p', { class: 'x-a hidden' }, rich(b.a, ctx));
  const btn = h('button', { class: 'btn small', type: 'button', 'aria-expanded': 'false', onclick: () => { a.classList.remove('hidden'); btn.setAttribute('aria-expanded', 'true'); btn.classList.add('hidden'); a.tabIndex = -1; a.focus({ preventScroll: true }); } }, 'Show the answer');
  return h('div', { class: 'x-ask' }, h('div', { class: 'x-k' }, 'Think first'), h('p', {}, rich(b.ask, ctx)), btn, a);
}

function played(b, ctx) {
  const m = ctx.incident?.(b.game);
  return h('div', { class: 'x-game' }, h('div', { class: 'x-k' }, m ? m.name : b.game), h('p', {}, rich(b.text, ctx)), m?.go && !ctx.quiet ? h('button', { class: 'btn small', type: 'button', onclick: () => ctx.play(b.game) }, m.go, icon('go')) : null);
}

export function block(b, ctx = {}) {
  if (typeof b === 'string') return h('p', {}, rich(b, ctx));
  if (b.h) return h('h4', {}, b.h);
  if (b.ul) return h('ul', { class: 'clean' }, b.ul.map(x => h('li', {}, rich(x, ctx))));
  if (b.ol) return h('ol', { class: 'clean' }, b.ol.map(x => h('li', {}, rich(x, ctx))));
  if (b.table) return table(b, ctx);
  if (b.term !== undefined) return terminal(b, ctx);
  if (b.fig || b.svg) return figure(b, ctx);
  if (b.trap) return h('div', { class: 'x-trap slip pink' }, h('b', { class: 'x-k' }, 'Exam trap'), h('p', {}, rich(b.trap, ctx)));
  if (b.rule) return h('div', { class: 'x-rule' }, h('b', { class: 'x-k' }, 'Remember'), h('p', {}, rich(b.rule, ctx)));
  if (b.game) return played(b, ctx);
  if (b.ask) return think(b, ctx);
  return h('p', {}, plain(JSON.stringify(b)));
}
export const blocks = (list, ctx) => [list].flat().filter(Boolean).map(b => block(b, ctx));
