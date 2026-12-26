import { h } from '../dom.js';
import { POINTS } from '../../exam/syllabus.js';
import { relatedOrders } from '../../field/recall.js';

// Offer another way to work on a topic only after a mark is filed.
// Opening a job places it over the report so closing it keeps the review.
export function fieldPractice(x,items,limit=3) {
  if(!x.host.field || !items.length) return null;
  const choices=relatedOrders(items,limit);
  if(!choices.length) return null;
  return h('section',{class:'x-work'},
    h('h4',{},'Try it on the field desk'),
    choices.map(({m,points})=>h('div',{},
      h('button',{type:'button',class:'chip','data-related':m.id,onclick:()=>x.host.field(m.id)},m.id+' · '+m.title),
      h('p',{},m.action),
      h('small',{},points.map(id=>POINTS.get(id).text).join(' · ')))),
    h('p',{class:'muted small'},'These jobs use topics from the review. Back to course returns here. Repairs leave this score unchanged.'));
}
