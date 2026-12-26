// A two-way optical meter and a transfer test on the same physical
// network as the desk, router and phone. Only a rehearsal cuts mains.
import { OPTICS, SPAN, fiberReport, batteryReport, inlineClass } from '../engine/plant.js';
import { Engine } from '../engine/engine.js';

const normal = { switch:true, camera:true, doors:true, clock:false, screen:false, print:false };
const fiberFor = phase => ({
  rack: phase === 0 ? 'SX' : phase >= 2 ? 'U' : 'LX',
  carrier: phase === 2 ? 'U' : phase >= 3 ? 'D' : 'LX',
  strands: phase >= 2 ? 1 : 2,
  crossed: phase !== 1, soiled: phase === 1,
});
const outletsFor = phase => phase === 4 ? { ...normal, screen:true, print:true, doors:false } : { ...normal };
const valid = (p, f, o) => f && o && f.strands === fiberFor(p).strands &&
  [f.rack, f.carrier].every(key => Object.hasOwn(OPTICS,key)) &&
  ['crossed','soiled'].every(key => typeof f[key] === 'boolean') &&
  Object.keys(normal).every(key => typeof o[key] === 'boolean');

export function outletsForLesson(devices, changes) {
  return {phase:4,devices,outlets:{...normal,...changes},fiber:fiberFor(4),carrierUp:true,readings:{}};
}

export function spanForLesson(fiber, handoff, host) {
  return { host, handoff, phase:fiber.strands===1?2:1, fiber, carrierUp:fiberReport(fiber).up,
    outlets:{...normal}, readings:{} };
}

export function beginPlant(eng, phase) {
  const s = eng.s;
  eng.evaluateFlows({record:false});
  const baseline = s.flows.filter(f => s.flowState[f.id]?.ok).map(f => f.id);
  const fiber = fiberFor(phase);
  s.plant = { phase, baseline, fiber, carrierUp:fiberReport(fiber).up, outlets:outletsFor(phase), readings:{} };
  if (phase === 3) s.devices['DIST-SW-B'].ports['Gi0/6'].poeOff = true;
  if (phase === 4 && !s.flows.some(f => f.id === 'reserve')) s.flows.push({
    id:'reserve', from:'DIST-SW-B', district:'security', kind:'reserve', label:'Ward B emergency power',
  });
  eng.mutated('Rack C · facilities work ' + (phase + 1),'incident');
  eng.evaluateFlows({record:false});
}

// Repairs are live. A change to either end invalidates observations on
// both. Optical work here represents an isolated swap by the local crew.
export function changePlant(eng, key, value) {
  const p = eng.s.plant;
  if (!p) return false;
  const fiber = {...p.fiber}, outlets = {...p.outlets};
  let desc;
  if (p.phase <= 2 && ['rack','carrier'].includes(key) && Object.hasOwn(OPTICS,value)) {
    if (fiber[key] === value) return false;
    fiber[key] = value;
    desc = key + ' module ' + OPTICS[value].type;
  } else if (p.phase === 1 && key === 'crossed') {
    fiber.crossed = !fiber.crossed;
    desc = 'reverse duplex pair';
  } else if (p.phase === 1 && key === 'clean' && value === 30 && fiber.soiled) {
    fiber.soiled = false;
    desc = 'inspect and clean local connector';
  } else if (p.phase === 4 && Object.hasOwn(normal,key)) {
    outlets[key] = !outlets[key];
    desc = key + (outlets[key] ? ' on battery outlet' : ' on mains outlet');
  } else if (key === 'undo' && p.previous) {
    Object.assign(fiber,p.previous.fiber);
    Object.assign(outlets,p.previous.outlets);
    desc = 'restore previous assignment';
  } else return false;
  if (!valid(p.phase,fiber,outlets)) return false;
  p.previous = key === 'undo' || key === 'clean' ? null : { fiber:p.fiber, outlets:p.outlets };
  p.fiber = fiber;
  p.carrierUp = fiberReport(fiber).up;
  p.outlets = outlets;
  eng.mutated('Rack C · ' + desc);
  eng.evaluateFlows({record:false});
  return true;
}

export function restorePlant(eng, phase, camp) {
  const p = eng.s.plant;
  if (p?.phase !== phase || !valid(phase,p.fiber,p.outlets)) {
    beginPlant(eng,phase);
    camp.okSince = null;
    return;
  }
  if (!valid(phase,p.previous?.fiber,p.previous?.outlets)) p.previous = null;
  p.carrierUp = fiberReport(p.fiber).up;
  p.readings = {};
  for (const e of eng.s.events) if (e.type === 'plant-test' && e.seq > camp.startEvent) p.readings[e.test] = e;
  if (!Array.isArray(p.baseline)) p.baseline = eng.s.flows.map(f => f.id);
  eng.changed();
  eng.evaluateFlows({record:false});
}

export function batteryCopy(eng) {
  const shadow = new Engine(eng.snapshot());
  const s = shadow.s, p = s.plant;
  const b = batteryReport(shadow,p.outlets);
  for (const item of b.items) if (item.dev && (!p.outlets[item.key] || !b.supported))
    s.devices[item.dev].powered = false;
  shadow.mutated('Mains interrupted on rehearsal copy','incident');
  shadow.evaluateFlows({record:false});
  return {shadow,b};
}

export function powerDrill(eng) {
  const {shadow,b}=batteryCopy(eng);
  const s=shadow.s;
  const door = s.devices['DOOR-CTRL'];
  const echo = shadow.probe({ from:'DISPATCH-01', dst:door.ipcfg.static.addr, proto:'icmp', record:false });
  const voice = s.flowState.voice.ok, cams = s.flowState.cams.ok, access = echo.kind === 'reply';
  const ok = b.ok && voice && cams && access;
  const value = [
    b.supported ? b.minutes + ' min estimated' : 'Overload at startup',
    voice ? 'Call up' : 'No call', cams ? '50 cameras' : 'Camera fault', access ? 'Door replied' : 'No door reply',
  ].join(' · ');
  return { ok, value, voice, cams, access };
}

export function plantTest(eng, test) {
  const p = eng.s.plant;
  if (!p) return;
  let result;
  if (test === 'meter' && p.phase < 3) {
    const r = fiberReport(p.fiber);
    const db = x => x.margin === null ? 'No signal' : x.margin.toFixed(1) + ' dB spare';
    result = { ok:r.ok, value:'Rack ' + db(r.inward) + ' · Carrier ' + db(r.outward) };
  } else if (test === 'trace' && p.phase === 1) {
    const { outward } = fiberReport(p.fiber);
    const worst = Math.max(...outward.events.map(e => e.loss));
    result = { ok:worst <= 0.5, value:'Largest event ' + worst.toFixed(1) + ' dB · ' + SPAN.km + ' km' };
  } else if (test === 'mains' && p.phase === 4) result = powerDrill(eng);
  else return;
  const e = eng.event({ type:'plant-test', ...(p.host ? {host:p.host,rack:p.fiber.rack,carrier:p.fiber.carrier} : {}), test, ...result, change:eng.s.changeSeq });
  p.readings[test] = e;
  return e;
}

export function handsetReady(eng) {
  const source = eng.s.devices['DIST-SW-B'];
  return inlineClass(eng,source,source.ports['Gi0/6']) === 2 && eng.linkStatus('swb-phone').up;
}
