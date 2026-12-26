import { h } from './dom.js';
import { workshop,instrumentButton } from './workshop.js';
import { tag,buttons,grid } from './field-instruments.js';
import { policyTrial,returnOrder } from '../content/filter-bench.js';
const verdict=(ok,value)=>h('span',{class:ok?'pass':'miss'},value);
const say=x=>x?'Allow':'Deny';

export function filterLab(bench) {
  const {run}=bench,{eng}=run,v=returnOrder(run.variant);
  const filter=()=>eng.s.devices.R1.ports['Gi0/1'].ipv6.filterIn;
  return workshop(bench,{
    title:'Policy test',subtitle:'R1  /  Gi0/1 inbound  /  IPv6',cls:'filter-lab',
    message:'Sample headers read policy only. The two live connections increment matching rule counters.',
    paint(act){
      const last=run.ctx().events.findLast(e=>e.type==='policy-test');
      const passed=last?.rows.filter(r=>r.ok).length;
      return [
        h('div',{class:'wp-direction'},
          h('div',{},tag('Request · SYN'),h('b',{},'Desk'),h('samp',{},v.low+' → 443'),h('b',{},'SRV')),
          h('div',{},tag('Reply · SYN ACK'),h('b',{},'SRV'),h('samp',{},'443 → '+v.low),h('b',{},'Desk'))),
        h('p',{},'Active inbound list · ',h('b',{},filter() || 'None'),'. The requested client range runs from ',v.low,' to ',v.high,'.'),
        buttons(instrumentButton(act,'policy','Check both directions',true)),
        last && [
          h('div',{class:'wp-block'},tag('Live TCP  /  '+(last.changeSeq===eng.s.changeSeq?'Current revision':'Retest after change')),
            grid(['Source','Destination','Reply'],last.calls.map(c=>[c.from+' · '+c.sport,'SRV · 443',verdict(c.ok,c.value)]))),
          h('div',{class:'wp-block'},tag('Header samples  /  '+passed+' of '+last.rows.length+' as ordered'),
            grid(['To R1','Wanted','Actual','First hit'],last.rows.map(r=>[r.label,say(r.want),verdict(r.ok,say(r.permit)),r.rule]))),
          h('p',{class:'fd-sub'},last.safe?'The control messages and complete reply range match the order.':
            'Order check failed. Review the attachment, ICMPv6 types, source, client range, TCP flags and final deny. Passing the examples alone leaves gaps possible.'),
        ],
        h('details',{},h('summary',{},'Interpreting the headers'),
          h('p',{},'SYN starts a connection. SYN ACK is a server response. Here established checks for an ACK or reset flag. This stateless test does not remember a session.'),
          h('p',{},'Neighbor Solicitation asks for a local link address. Neighbor Advertisement answers. Packet Too Big reports a path limit. Keep these control messages separate from TCP.')),
      ];
    },
    act(){
      const r=policyTrial(eng);
      return {ok:r.ok,text:r.calls.filter(m=>m.ok).length+' / 2 replies · '+r.rows.filter(m=>m.ok).length+
        ' / 8 header checks · '+(r.safe?'Scope matches':'Review scope')};
    },
  });
}
