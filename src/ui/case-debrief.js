import { h } from './dom.js';

// The learner sees this only after writing the handover and committing to a
// diagnosis. No interpretation of their prose, and no score for opening it.
export function caseDebriefCard(data, compact=false) {
  const {matched, chosen, finding, reason, report, readings}=data;
  const field=(label,value)=>[h('dt',{},label),h('dd',{},value)];
  const comparison=h('section',{class:'bn-comparison'},
    h('div',{class:'eyebrow'},'Original fault'),
    h('p',{},h('strong',{},finding)),
    reason && h('p',{},reason),
    !matched && h('p',{},h('b',{},'You chose '),chosen),
    readings.length>0 && h('div',{},
      h('h4',{},'Compare the readings'),
      h('p',{class:'small'},'Selected values from this site on arrival and after your repair. Some changes may be incidental.'),
      readings.map(({where,label,before,after})=>h('section',{class:'bn-pair'},
        h('b',{},where+'  /  '+label),
        h('dl',{},field('Before',before),field('After',after))))),
    h('h4',{},'Your handover  /  Ungraded'),
    report ? h('p',{class:'bn-quote'},report) : h('p',{},'You left this one blank.'),
    h('p',{},'Which reading rules out another cause? Explain its effect, then name the user test that confirmed your repair.'));
  if(compact) return h('details',{class:'bn-notes'},h('summary',{},'Review the original fault and your repair'),comparison);
  return h('div',{class:'bn-response',tabindex:-1},
    h('strong',{class:matched?'ok':'bad',role:'status'},matched?'Diagnosis matched.':'Service restored. Review the diagnosis.'),
    comparison);
}
