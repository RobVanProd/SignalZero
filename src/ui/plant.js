// Rack C meter, Ward B inline supply and protected outlets. All edits
// represent live work. The mains transfer runs on a disposable district.
import { IncidentPanel } from './incident-panel.js';
import { h } from './dom.js';
import { button, buttons, tag, grid } from './field-instruments.js';
import { OPTICS, SPAN, fiberReport, UPS, batteryReport, inlineClass, INLINE } from '../engine/plant.js';
import { changePlant, plantTest } from '../game/plant.js';

const note = text => h('p', { class:'fd-sub' }, text);
const amount = n => n.toFixed(1);
const state = ok => ok ? 'ok' : 'bad';

function plantFacts(phase) {
  if (phase < 3) return [
    ['Handoff','EDGE-RTR Gi0/0 → copper → Rack C converter → fiber → carrier converter. An optical failure drops the copper link.'],
    ['Cable',SPAN.km + ' km · OS2 single-mode · ' + (phase === 2 ? 'one usable strand' : 'two strands') + ' · LC ends. Both slots take gigabit SFPs.'],
    ['Limit','At least 3 dB above sensitivity at both ends. Allow 0.5 dB per connector pair and 0.1 dB per splice.'],
    ['Safety','Only the authorized crew handles fibers. A swap or trace includes isolation and a dark-fiber check. Never look into a connector.'],
  ];
  if (phase === 3) return [
    ['Desk','VOIP-PHONE on DIST-SW-B Gi0/6. No separate power adapter.'],
    ['Supply','IEEE 802.3af · class 2 device · allocate 7 W at the switch.'],
    ['Check','The same pair of copper endpoints carries electrical power and Ethernet. Check each service separately.'],
  ];
  return [
    ['Critical','Protect the sector switch including phone power, the door controller and the camera aggregator. Other camera power is independent.'],
    ['UPS',UPS.watts + ' W · ' + UPS.va + ' VA · ' + UPS.usable + ' usable Wh at the outlets. Keep 30 minutes in reserve.'],
    ['Transfer','The exercise uses simultaneous startup peaks. Power strips switch under load in this simulation. Rehearse a cut only on the copy.'],
  ];
}

function direction(label, r) {
  return h('div', { class:'pl-lane ' + state(!r.issue) },
    h('b', {}, label),h('samp', {}, r.src.tx + ' nm → ' + r.dst.rx + ' nm'),
    h('span', {}, r.rx === null ? 'No signal' : amount(r.rx) + ' dBm'),
    h('b', {}, r.margin === null ? '—' : amount(r.margin) + ' dB spare'),
    r.issue && h('small', {}, r.issue));
}

// An OTDR-style event trace, with the numbers below for small screens
// and keyboard users. Plot accumulated loss in dB, never receiver dBm.
function traceChart(fiber) {
  const { outward:r } = fiberReport(fiber);
  const x = km => 28 + 384 * km / SPAN.km;
  const y = db => 17 + 9 * db;
  let loss = 0;
  const points = [[x(0),y(0)]];
  for (const event of r.events) {
    const cable = r.rate * event.at;
    points.push([x(event.at),y(cable + loss)]);
    loss += event.loss;
    points.push([x(event.at),y(cable + loss)]);
  }
  const ticks = [0,3,6,9,12].map(n =>
    '<path d="M28 ' + y(n) + 'H412" stroke="var(--rule2)" stroke-dasharray="2 3"/>' +
    '<text x="2" y="' + (y(n)+4) + '">' + n + '</text>').join('');
  const graph = '<svg viewBox="0 0 430 155" aria-hidden="true"><g fill="var(--muted)" font-size="12">' + ticks +
    '<text x="28" y="147">0 m</text><text x="412" y="147" text-anchor="end">2500 m</text></g>' +
    '<polyline fill="none" stroke="var(--phos)" stroke-width="2.5" points="' + points.join(' ') + '"/></svg>';
  return h('div', { class:'pl-trace' }, tag('Test fiber · Rack C out  /  dB lost'), h('div',{html:graph}),
    note('Event trace · Each step adds loss. The slope adds ' + r.rate + ' dB/km over the fiber.'),
    grid(['From rack','Event','Loss'], r.events.map(e => [Math.round(e.at*1000) + ' m',e.kind,amount(e.loss) + ' dB'])));
}

function moduleSlot(fiber, key, label, change) {
  const spec = OPTICS[fiber[key]];
  return h('section', { class:'pl-slot' },
    h('label', { for:'pl-' + key }, label),
    h('select', { id:'pl-' + key, onchange:e => change(key,e.target.value) },
      Object.entries(OPTICS).map(([value,s]) => h('option',{ value, selected:fiber[key] === value },s.type))),
    h('samp', {}, spec.mode, ' · ', spec.km, ' km · ', spec.strands === 1 ? 'single' : 'duplex'),
    h('samp', {}, 'TX ', spec.tx, ' nm  /  ', amount(spec.dbm), ' dBm'),
    h('samp', {}, 'RX ', spec.rx, ' nm  /  ≥ ', amount(spec.min), ' dBm'));
}

// Duplex needs a transmitter opposite a receiver on every strand.
// BX carries two wavelengths on one strand.
function lanes(f, r) {
  const pin = (x,y,text) => '<text x="' + x + '" y="' + y + '" fill="var(--paper)" font-size="13">' + text + '</text>';
  const light = flow => flow.up ? 'var(--phos)' : 'var(--fault)';
  const strand = (y,z,flow) => '<path d="M36 ' + y + 'H105L255 ' + z + 'H324" stroke="' + light(flow) +
    '" fill="none" stroke-width="2.5"' + (!flow.up ? ' stroke-dasharray="6 5"' : '') + '/>';
  const arrow = (x,y,reverse,flow) => '<path transform="translate(' + x + ' ' + y + ') scale(' + (reverse ? -1 : 1) + ' 1)" d="M-7 -5L5 0L-7 5Z" fill="' + light(flow) + '"/>';
  const drawing = f.strands === 1 ? pin(4,35,'BX') + pin(338,35,'BX') + strand(30,30,r.outward) +
    arrow(264,30,false,r.outward) + arrow(96,30,true,r.inward) +
    pin(53,19,'TX ' + r.outward.src.tx + ' nm') + pin(221,51,'TX ' + r.inward.src.tx + ' nm') :
    pin(5,20,'TX') + pin(5,52,'RX') + pin(338,20,'TX') + pin(338,52,'RX') +
    strand(15,f.crossed ? 47 : 15,r.outward) + strand(47,f.crossed ? 15 : 47,r.inward) +
    arrow(65,15,false,r.outward) + arrow(295,15,true,r.inward);
  return h('div',{class:'pl-links','aria-hidden':'true',html:'<svg viewBox="0 0 360 62">' + drawing + '</svg>'});
}

export function optical(p, change, shot) {
  const f = p.fiber, report = fiberReport(f);
  const choose = h('select',{ id:'pl-visit',disabled:!f.soiled },
    report.outward.events.filter(e => e.kind === 'Connector').map(e => Math.round(e.at*1000)).map(m => h('option',{value:String(m),selected:!f.soiled && m === 30},m + ' m')));
  return h('div', {},
    note('TX transmits and RX receives. Read each wavelength in nanometers. A module change dispatches the crew immediately.'),
    h('div', { class:'pl-slots' }, moduleSlot(f,'rack','Rack C',change),moduleSlot(f,'carrier','Carrier',change)),
    lanes(f,report),
    h('div', { class:'pl-pair' }, tag(f.strands === 1 ? 'One strand · Two wavelengths' : f.crossed ? 'Crossed pair · TX to RX' : 'Straight pair · TX to TX'),
      p.phase === 1 && buttons(button(f.crossed ? 'Uncross pair' : 'Cross pair',() => change('crossed'),'small',{'data-pl':'crossed'}))),
    direction('Rack → Carrier',report.outward),direction('Carrier → Rack',report.inward),
    h('details', {},h('summary', {}, 'Read the light budget'),
      [report.outward,report.inward].map((r,i) => h('p',{}, i ? 'Return. ' : 'Outbound. ',
        r.rx === null ? 'No compatible path to the receiver.' :
          amount(r.src.dbm) + ' dBm sent − ' + amount(r.loss) + ' dB lost = ' + amount(r.rx) + ' dBm received. Subtract the receiver limit of ' +
          amount(r.dst.min) + ' dBm for ' + amount(r.margin) + ' dB spare.'))),
    p.phase === 1 && shot && traceChart(f),
    p.phase === 1 && !shot && note('Take a new trace below to see the distance and loss of each event.'),
    p.phase === 1 && h('div',{class:'pl-visit'}, h('label',{for:'pl-visit'},'Connector from Rack C'),choose,
      button(f.soiled ? 'Isolate, inspect & clean' : 'Connector cleaned',() => change('clean',Number(choose.value)),'small',{'data-pl':'clean',disabled:!f.soiled})));
}

function power(eng) {
  const sw = eng.s.devices['DIST-SW-B'], port = sw.ports['Gi0/6'];
  const cls = inlineClass(eng,sw,port);
  return h('div', {class:'pl-power'}, tag('Ward B  /  Gi0/6'),
    h('div', {class:'pl-path'}, h('b',{},'DIST-SW-B'), h('samp',{class:state(!!cls)},cls ? INLINE[cls] + ' W →' : '0 W'), h('b',{},'Phone')),
    grid(['Port','Data','Power'],[['Gi0/6',eng.linkStatus('swb-phone').up ? 'Up':'Down',cls ? 'Class ' + cls:'None']]),
    note('12 m copper · Cable certified. For port configuration, use the switch console in Ward B.'),
    h('details', {}, h('summary', {}, 'Read show power inline'),
      h('p', {}, 'Admin shows whether power detection is allowed. Oper shows whether power is being delivered. Class sets the switch allowance. The maximum column is the port limit.')));
}

export function outlets(eng, p, change) {
  const b = batteryReport(eng,p.outlets);
  const bar = (label,n,max,unit) => h('div', { class:'pl-bar ' + state(n <= max) },
    h('span',{},label), h('meter',{ min:0,max,value:n,'aria-label':label }), h('samp',{},n,' / ',max,' ',unit));
  return h('div', {},note('Press an outlet to move it between mains only and battery protection. Changes take effect immediately.'),
    h('div', { class:'pl-outlets' }, b.items.map(l => h('button', {
      type:'button','aria-pressed':String(p.outlets[l.key]),'data-pl':l.key,
      onclick:() => change(l.key),
    },h('span',{},h('b',{},l.name), h('small',{}, l.w,' W · ',l.va,' VA  /  Start ',l.peakW,' W · ',l.peakVA,' VA')),
    h('em',{}, p.outlets[l.key] ? 'Battery' : 'Mains')))),
    bar('Startup',b.peakW,UPS.watts,'W'),bar('Startup',b.peakVA,UPS.va,'VA'),
    h('p', {class:'pl-estimate'}, b.w ? UPS.usable + ' Wh ÷ ' + b.w + ' W × 60 ≈ ' + b.minutes + ' min' : 'No load on battery'),
    note(!b.supported ? 'Startup exceeds the UPS rating. The runtime estimate assumes successful startup.' :
      b.missing.length ? 'Mains only · ' + b.missing.map(x => x.name).join(', ') :
        b.ok ? 'Startup and runtime meet the plan. Check the services under load.' : 'Reduce the steady load to reach 30 minutes.'));
}

export class PlantPanel extends IncidentPanel {
  constructor(app) {
    super(app,'plant',app.eng.s.plant);
    this.paint();
  }

  act(key, value) {
    const { app } = this;
    if (app.scene || app.campaign?.st.phase === 'complete') return;
    const test = this.order.tests.find(t => t.test === key);
    if (key === 'clean' && value !== 30) {
      this.note.textContent = 'The ' + value + ' m connector passed inspection. Run a trace and compare the loss at each connection.';
      return;
    }
    const reading = test ? plantTest(app.eng,key) : null;
    if (!reading && !changePlant(app.eng,key,value)) return;
    app.touchedNetwork();
    app.evaluate('action');
    if (app.scene) return;
    this.paint(reading ? reading.value : 'Assignment updated. Repeat the tests on the present network.');
    if (key === 'trace') this.pane.querySelector('.pl-trace')?.scrollIntoView({block:'center'});
  }

  facts() { return plantFacts(this.order.phase); }

  instrument() {
    const { app,p,order:t } = this;
    const shot = p.readings.trace?.changeSeq === app.eng.s.changeSeq;
    const title = t.phase < 3 ? 'Optical handoff' : t.phase === 3 ? 'Endpoint supply' : 'Battery outlets';
    const change = (k,v) => this.act(k,v);
    return [
      h('div',{class:'fd-meterhead'},h('h3',{},title),tag('Live  /  ' + (t.phase < 3 ? 'Rack C' : 'Ward B'))),
      t.phase < 3 ? optical(p,change,shot) : t.phase === 3 ? power(app.eng) : outlets(app.eng,p,change),
      p.previous && buttons(button('Undo last change',() => this.act('undo'),'small ghost',{'data-pl':'undo'})),
    ];
  }

  footer() {
    const t = this.order;
    return t.phase === 4 && note('Cuts mains on a copy, then checks the live call, camera feeds and controller on that copy.');
  }

  live() {
    const eng = this.app.eng,t = this.order;
    const flow = eng.s.flowState[t.phase < 2 ? 'backup' : t.phase < 4 ? 'voice' : 'reserve'];
    const up = t.phase < 3 ? eng.linkStatus('wan').up : t.phase === 3 ? eng.linkStatus('swb-phone').up : flow.ok;
    const live = t.phase < 3 ? 'Ethernet handoff' : t.phase === 3 ? 'Phone link' : 'Reserve';
    return {text:live + (up ? ' up' : ' down') + '   /   ' + flow.detail,up:up && flow.ok};
  }
}
