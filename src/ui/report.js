import { h,fmtDuration } from './dom.js';

export function receipt(m,r) {
  if (!r.receipt?.length) return null;
  return h('section',{class:'proof-slip','aria-label':'Your sign-off'},
    h('div',{class:'eyebrow'},m.aftershock ? 'Your checks before the follow-up outage' : 'Your sign-off'),
    h('ol',{},r.receipt.map(row=>h('li',{},
      h('span',{class:'proof-place'},h('b',{},row.at),h('small',{},'+'+fmtDuration(row.seconds))),
      h('span',{class:'proof-subject'},row.test),
      h('strong',{},row.result)))));
}

export function caseNotes(m) {
  const d=m.debrief;
  return [
    h('div', { class: 'cols' },
      h('div', {}, h('h4', {}, 'What failed'), h('p', {}, d.failure), h('h4', {}, 'Clues in this case'), h('p', {}, d.evidence)),
      h('div', {}, h('h4', {}, 'One repair'), h('p', {}, d.fix), h('h4', {}, 'Why it works'), h('p', {}, d.why))),
    h('h4', {}, 'Use it on real gear'), h('ul', { class: 'clean' }, d.real.map(x => h('li', {}, x))),
    h('h4', {}, 'Common mistakes'), h('ul', { class: 'clean' }, d.pitfalls.map(x => h('li', {}, x))),
  ];
}
