// The paper change sheet stays still while readings follow the district.
// Only Apply changes the manager. Polls and markers are observations.
import { h } from './dom.js';
import { IncidentPanel } from './incident-panel.js';
import { button, buttons, tag, grid } from './field-instruments.js';
import { fmtIp } from '../engine/ipv4.js';
import { EDGE,CORE,LEVELS,COUNTERS,CIRCUIT,clockReport,logReport,traffic } from '../engine/operations.js';
import { configureOps,opsTest,configDiff } from '../game/operations.js';

const note = text => h('p',{class:'fd-sub'},text);
const digits = n => n.toLocaleString('en-US');
const name = n => n[0].toUpperCase() + n.slice(1);
const facts = [
  [
    ['Reference','CORE-SRV · 10.42.10.10 · stratum 2 · UDP 123. Retire 10.42.10.12. Both clocks report UTC.'],
    ['Source','EDGE-RTR · 10.42.10.1. Keep just the approved local source for this exercise.'],
    ['Timing','A simulated poll converges immediately. Old entries keep the sender’s original timestamp.'],
  ],
  [
    ['Receiver','CORE-SRV · 10.42.10.10 · UDP 514. Remove the previous host at .12.'],
    ['Policy','Send levels 0–5 only. Keep 6 and 7 in the local buffer. Check the Linux journal at the far end.'],
    ['Test','Each set has a unique ID. Find the same ID with suffixes -4 and -5 in the receiver journal.'],
  ],
  [
    ['Circuit','EDGE-RTR Gi0/0 · 1,000 Mb/s port · 900 Mb/s contract. Set the alarm at 85% of the contracted rate.'],
    ['Manager','CORE-SRV · SNMPv3 · managed read-only profile. Poll the edge agent for a 64-bit outbound counter.'],
    ['Counter','One octet = 8 bits. Sample interval 60 s. No reset during the sample. Use decimal Mb/s.'],
  ],
  [
    ['Backup','CORE-SRV → 2001:db8:203::20. Allow 480 s to send 30 GB, including overhead in this model.'],
    ['Target','900 Mb/s contract. Leave at least 90 Mb/s spare. Keep both clinical streams at full rate and the phone score at 4 or above.'],
    ['Schedule','The egress scheduler can pace one group. Reassigning its limit releases the previous group.'],
  ],
  [
    ['Change','CHG-504 · Monitor replacement router. Keep existing data paths in service.'],
    ['Live test','Verify the NTP source and syslog threshold before saving. Save from the privileged # prompt.'],
    ['Rehearsal','Only the management policy restarts, on a copy. The full running and startup configurations must also match.'],
  ],
];

function field(key,label,element,suffix = '') {
  return h('div',{class:'fd-setting'},h('label',{for:'op-' + key},label),
    h('div',{},element,suffix && h('b',{},suffix)));
}
const numeric = (key,value) => h('input',{id:'op-' + key,type:'number',min:1,max:1000,inputmode:'numeric',step:1,value});
const select = (key,value,items) => h('select',{id:'op-' + key},
  items.map(k => h('option',{value:k,selected:value === k},k)));

function logDesk(eng) {
  const conf = eng.s.devices[EDGE].ops;
  const rows = eng.s.devices[CORE].journal.filter(r => r.unit === 'rsyslog').slice(-3);
  const {reached} = logReport(eng);
  return [
    h('div',{class:'pl-lane ' + (reached ? 'ok':'bad')},
      h('b',{},'EDGE-RTR → UDP 514'),h('samp',{},conf.hosts.map(fmtIp).join(', ') || 'No destination'),
      h('span',{},'Remote threshold'),h('samp',{},conf.level + ' · ' + LEVELS[conf.level])),
    h('div',{class:'op-levels'},LEVELS.map((lev,n) => h('div',{class:n <= conf.level ? 'on' : ''},
      h('b',{},n),h('span',{},name(lev)),h('samp',{},n <= conf.level ? 'Send' : 'Local')))),
    tag('Received  /  CORE-SRV'),
    rows.length ? h('div',{class:'op-tail'},rows.map(r => h('samp',{},r.msg))) : note('The journal has no markers.'),
  ];
}

function savedPolicy(eng) {
  const {approved,live,saved,matches} = configDiff(eng);
  const list = (label,lines) => h('article',{class:'op-policy'},h('b',{},label),
    lines.length ? lines.map(l => h('samp',{class:approved.includes(l) ? '' : 'bad'},l)) : note('No policy entries'));
  return [
    list('Approved  /  CHG-504',approved),
    list('Running  /  current session',live),
    list('Startup  /  next boot',saved),
    note(matches ? 'The two router copies match. Check both against the approved policy.' :
      'Unsaved changes. Review the complete running configuration before saving.'),
  ];
}

function transfers(eng) {
  const load = traffic(eng.s.ops);
  return [
    tag('Flow export · 60 s before shaping · grouped by destination'),
    h('div',{class:'op-flows'},load.rows.map(row => h('article',{},
      h('div',{},h('strong',{},row.id),h('b',{},row.from + ' → ' + row.to),h('samp',{},row.dst)),
      h('div',{},h('span',{class:'op-track','aria-hidden':'true'},h('i',{style:{width:100*row.demand/CIRCUIT+'%'}})),
        h('samp',{},digits(row.bytes) + ' B'))))),
    h('div',{class:'pl-lane ' + (load.ok ? 'ok' : 'bad')},
      h('b',{},'After shaping'),h('samp',{},load.output + ' / ' + CIRCUIT + ' Mb/s'),
      h('span',{},'Spare capacity'),h('samp',{},load.spare + ' Mb/s'),
      h('span',{},'Copy estimate'),h('samp',{},load.seconds + ' s'),
      h('span',{},'Phone quality'),h('samp',{},(eng.s.flowState.voice.metric?.mos ?? 1).toFixed(1) + ' / 5'),
      !load.protectedFlows && h('small',{},'A clinical transfer is limited.')),
    note('Choose a group and set a ceiling. Use decimal units. One GB carries 8,000 megabits.'),
  ];
}

export class OperationsPanel extends IncidentPanel {
  constructor(app) {
    super(app,'operations',app.eng.s.ops);
    this.paint();
  }

  facts() { return facts[this.p.phase]; }

  actionFor(test,act) {
    if (test.test !== 'file') return;
    this.rate = numeric('rate',this.rate?.value || '');
    return h('div',{class:'op-file'},field('rate','Measured Mb/s',this.rate),act);
  }

  configure(poll) {
    const o = this.p;
    const fields = poll ? [
      ['port','Poll UDP port',select('port',o.port,[161,162])],
      ['counter','IF-MIB counter',select('counter',o.counter,COUNTERS)],
      ['threshold','Alarm threshold',numeric('threshold',o.threshold),'Mb/s'],
    ] : [
      ['shaper','Flow group',select('shaper',o.shaper,['B','K','R'])],
      ['ceiling','Rate ceiling',numeric('ceiling',o.ceiling),'Mb/s'],
    ];
    this.draft = () => Object.fromEntries(fields.map(([key,,el]) =>
      [key,typeof o[key] === 'number' ? Number(el.value) : el.value]));
    this.pending = () => Object.entries(this.draft()).some(([key,val]) => o[key] !== val);
    for (const [key,,el] of fields) el.oninput = () => {
      el.closest('.fd-setting').classList.toggle('pending',o[key] !== this.draft()[key]);
      this.note.textContent = this.pending() ? 'Changes pending. Readings still use the live settings.' : '';
    };
    return [h('div',{class:'fd-settings'},fields.map(f => field(...f))),
      buttons(button('Apply settings',() => this.act('apply'),'primary small',{'data-pl':'apply'}),
        button('Reset form',() => this.paint(),'small ghost',{'data-pl':'reset'}))];
  }

  clock() {
    const {eng} = this.app;
    const conf = eng.s.devices[EDGE].ops;
    const t = clockReport(eng);
    this.clocks = [EDGE,CORE].map(id => {
      const time = h('samp');
      return {time, el:h('section',{class:'pl-slot'},tag(id),time,note(id === CORE ? 'UTC reference' : t.synced ? 'Synchronized' : 'Free-running'))};
    });
    this.offset = t.offset;
    const last = eng.s.devices[EDGE].logging.filter(l => l.text.includes('%SYS-5-TEST')).slice(-2);
    return [
      h('div',{class:'pl-slots op-clock'},this.clocks.map(c => c.el)),
      h('div',{class:'pl-lane ' + (t.ok ? 'ok' : 'bad')},
        h('b',{},'Configured NTP'),h('samp',{},conf.servers.map(fmtIp).join(', ') || 'No server'),
        h('span',{},'Edge minus reference'),h('samp',{},(t.offset > 0 ? '+' : '') + t.offset + ' s')),
      tag('Router buffer  /  event time'),
      h('div',{class:'op-tail'},last.map(l => h('samp',{},l.text))),
      note('Both displays use UTC. Read show ntp status for the source and stratum.'),
    ];
  }

  tick() {
    if (!this.clocks) return;
    const {eng} = this.app;
    this.clocks.forEach(({time},i) => {
      const stamp = eng.stamp(eng.s.t + (i ? 0 : this.offset)).slice(7,15);
      if (time.textContent !== stamp) time.textContent = stamp;
    });
  }

  instrument() {
    const {app,p:o} = this, eng = app.eng;
    const phase = o.phase;
    const title = ['Time reference','Event collector','Interface monitor','Egress scheduler','Policy comparison'][phase];
    const head = h('div',{class:'fd-meterhead'},h('h3',{},title),tag('Live  /  EDGE-RTR'));
    const router = button('Go to EDGE-RTR',() => this.go(EDGE),'small',{'data-pl':'edge'});
    if (phase === 0) return [head,this.clock()];
    if (phase === 1) return [head,logDesk(eng),buttons(router)];
    if (phase === 2) {
      const poll = o.readings.poll;
      const samples = poll?.changeSeq === eng.s.changeSeq && poll.samples;
      return [head,
        h('div',{class:'op-legs'},h('samp',{},'Poll   CORE-SRV → EDGE-RTR · UDP ' + o.port),
          h('samp',{},'Trap   EDGE-RTR → CORE-SRV · UDP 162')),
        this.configure(true),
        samples && grid(['Reading','Start','After 60 s'],[[o.counter,...samples.map(digits)]]),
        h('details',{},h('summary',{},'Converting a pair of readings'),h('p',{},
          'When the counter has enough room, subtract start from end. Multiply the change by 8 to get bits, then divide by the seconds and by a million. For example, 75,000,000 more octets in 10 seconds means 60 Mb/s.'),
          h('p',{},'A 32-bit counter returns to zero after 4,294,967,295. A single pair can miss a complete turn. HC counters are 64-bit.'))];
    }
    if (phase === 3) return [head,transfers(eng),this.configure(false)];
    return [head,savedPolicy(eng)];
  }

  act(key) {
    const {app} = this;
    if (app.scene || app.campaign.st.phase === 'complete') return;
    let message;
    if (key === 'apply') {
      if (!this.pending()) { this.note.textContent = 'Settings already active.'; return; }
      if (!configureOps(app.eng,this.draft())) {
        this.note.textContent = 'Enter a whole number from 1 to 1,000 Mb/s.';
        return;
      }
      if (this.rate) this.rate.value = '';
      message = 'Settings applied. Repeat the checks on this revision.';
    } else {
      if (this.pending?.()) { this.note.textContent = 'Apply your changes or reset the form before measuring.'; return; }
      const result = opsTest(app.eng,key,Number(this.rate?.value));
      if (!result) return;
      message = result.value;
    }
    app.touchedNetwork();
    app.evaluate('action');
    if (!app.scene) this.paint(message);
  }

  live() {
    const flow = this.app.eng.s.flowState.ops;
    return {text:'Operations   /   ' + flow.detail,up:flow.ok};
  }
}
