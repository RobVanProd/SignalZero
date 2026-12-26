import { h,clear,fmtDuration } from './dom.js';
import { icon } from './icons.js';
import { REHEARSALS } from '../game/relief.js';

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

// The exercise can be repeated from the incident archive. It neither
// edits the saved shift nor records a score for seeing the explanation.
export function relief(m,r) {
  const trial=REHEARSALS[m.id], readings=r.rehearsal;
  if (!trial || readings?.v!==1 || readings.before?.length!==2 || readings.after?.length!==2) return null;
  const panel=h('section',{class:'relief slip canary','aria-label':'Call from relief'});
  const choices=['Neither','A only','B only','Both'];
  const outcome=Number(readings.after[0].ok)+2*Number(readings.after[1].ok);
  const badge=i=>h('b',{class:'relief-id'},i?'B':'A');
  const reading=(label,r)=>h('div',{class:'relief-read'},
    h('span',{},label),h('samp',{},r.text),
    h('b',{class:r.ok?'pass':'fail'},r.ok?'Pass':'Fail'));
  function render(answer) {
    const reveal=answer!==undefined;
    const headline=h('div',{class:'relief-head'},icon('radio',20),h('b',{},'Call from relief'),h('span',{},'Network copy  /  '+m.id));
    const rows=h('div',{class:'relief-pair'},trial.tests.map(({name},i)=>
      h('div',{},h('strong',{},badge(i),name),
        reading('Before',readings.before[i]),reveal && reading('After',readings.after[i]))));
    const pick=h('div',{class:'relief-quiz',role:'group','aria-label':'Which checks pass after the change?'},
      h('b',{},'Which checks pass after the change?'),
      h('div',{},...[1,2,3,0].map(i=>h('button',{class:'relief-pick',type:'button',onclick:()=>render(i)},choices[i])),
        h('button',{class:'linkish',type:'button',onclick:()=>render(null)},'Show me')));
    const title=answer==null ? 'Measured result' : answer===outcome ? 'That fits' : 'You predicted '+choices[answer].toLowerCase();
    const answerText=['Neither check passed.','Only A passed.','Only B passed.','Both checks passed.'][outcome];
    const summary=reveal && h('div',{class:'relief-result',tabindex:'-1'},
      h('strong',{},title+'  /  '+answerText),
      trial.extra && readings.extra && reading(trial.extra.name,readings.extra),
      h('p',{},trial.why),
      h('button',{class:'linkish',type:'button',onclick:()=>render()},'Try again'));
    const focused=panel.contains(document.activeElement);
    clear(panel).append(headline,h('p',{},trial.change),rows,reveal ? summary : pick);
    if (reveal || focused) {
      const target = reveal ? summary : pick.querySelector('button');
      target.focus({preventScroll:true});
      const box=panel.closest('.bd');
      if (box && panel.offsetHeight<=box.clientHeight) panel.scrollIntoView({block:'nearest'});
      else target.scrollIntoView({block:'nearest'});
    }
  }
  render();
  return panel;
}
