import { h,clear } from './dom.js';
import { ospfSample } from '../content/ospf-bench.js';

const stamp = time => 'T+' + Math.floor(time) + ' s';
const explain = row => {
  if (row.route === 'S' && row.learned) return 'Static via ' + row.next + ' won. OSPF offered ' + row.learned + '.';
  if (row.route === 'O') return 'OSPF via ' + row.next;
  if (row.route !== '—') return 'Route ' + row.route + (row.next ? ' via ' + row.next : '');
  return 'No matching route';
};
const stages = {
  '—':'No peer yet', INIT:'Hello received', '2WAY':'Both sides have seen each other',
  EXSTART:'Agree on how to exchange information', EXCHANGE:'Compare database summaries',
  LOADING:'Request missing information', FULL:'Databases synchronized',
};

export class RoutingClock {
  constructor(screen) {
    this.screen = screen;
    this.tick = h('span',{class:'eyebrow', role:'status'});
    this.times = [1,10,60];
    this.controls = this.times.map(n=>h('button',{ type:'button',class:'btn small','data-tick':n,onclick:()=>this.advance(n) },'+' + n + ' s'));
    this.actions = h('div',{class:'bn-time'},this.tick,...this.controls);
    this.body = h('div',{class:'bn-log-body'});
    this.label = h('summary');
    this.history = h('details',{class:'bn-log'},this.label,this.body);
    this.net = h('div',{class:'bn-clock-net'},this.history);
  }

  advance(n) {
    const { screen } = this;
    const { run } = screen;
    screen.pause();
    if (!run.elapse(n)) return;
    if (run.finishTask()) screen.after();
    else {
      screen.remember();
      screen.renderDiagram();
      screen.renderTerm();
      this.update();
    }
  }

  // Guided use shows both ends and the active forwarding choice. Remove
  // the extra readout for the independent ticket. The clock still works.
  update() {
    const { run } = this.screen;
    const hold = !!run.step?.hold?.(run.eng);
    this.actions.hidden = run.phase !== 'task';
    this.tick.textContent = stamp(run.eng.s.t) + (hold ? '  /  Held at FULL' : '');
    for (const b of this.controls) b.disabled = hold;
    this.history.hidden = run.step?.support !== 'guided' || run.phase === 'predict' || run.finished;
    if (this.history.hidden) return;
    const cur = ospfSample(run.eng);
    const brief = id => id + ' ' + cur[id].neighbor + ' / ' + cur[id].route;
    this.label.textContent = 'Transition log  ·  ' + brief('R1') + '  ·  ' + brief('R2');
    clear(this.body).append(h('div',{class:'bn-clock-paths'}, ['R1','R2'].map(id=>
      h('p',{},h('b',{},id + (id==='R1'?' → SRV':' → PC-A')),'  ·  ' + explain(cur[id])))),
      h('table',{},h('thead',{},h('tr',{},['Time','R1 peer','R2 peer','Routes'].map(k=>h('th',{},k)))),
        h('tbody',{},run.history.map(row=>h('tr',{},
          h('th',{scope:'row'},stamp(row.time)),h('td',{},row.R1.neighbor),h('td',{},row.R2.neighbor),
          h('td',{},row.R1.route + ' / ' + row.R2.route))))),
      h('p',{class:'muted'},'Peer states and installed routes during this step. O is learned by OSPF. S is static. A dash means no entry.'),
      h('dl',{}, [...new Set(run.history.flatMap(row=>[row.R1.neighbor,row.R2.neighbor]))].map(k =>
        [h('dt',{},k),h('dd',{},stages[k] || 'Changing state')])));
  }
}
