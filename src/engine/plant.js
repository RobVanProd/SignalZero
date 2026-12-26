// Rack C is the copper handoff to a pair of managed media converters.
// A loss of optical signal drops the Ethernet handoff (link-fault pass
// through). Numbers are the data sheet and measurements of this span.
export const OPTICS = {
  LX: { type:'1000BASE-LX', mode:'OS2', strands:2, tx:1310, rx:1310, dbm:-6.5, min:-19, max:-3, km:5 },
  SX: { type:'1000BASE-SX', mode:'OM3', strands:2, tx:850, rx:850, dbm:-5, min:-17, max:0, km:0.55 },
  U: { type:'1000BASE-BX10-U', mode:'OS2', strands:1, tx:1310, rx:1490, dbm:-6, min:-19.5, max:-3, km:10 },
  D: { type:'1000BASE-BX10-D', mode:'OS2', strands:1, tx:1490, rx:1310, dbm:-7, min:-19.5, max:-3, km:10 },
};
export const SPAN = { km: 2.5, mode:'OS2', pairs:4, splices:4, margin:3 };
export const INLINE = { 1:4, 2:7, 3:15.4 };
const rounded = n => Math.round(n * 100) / 100;

// Trace from Rack C. Location, type and step loss at each event. Four
// connections include both ends. The other access point is at the carrier.
export function fiberEvents(f, outbound = true) {
  const port = (at, loss = 0.5) => ({ at, kind:'Connector', loss });
  const splice = at => ({ at, kind:'Splice', loss:0.1 });
  return [
    port(0),port(0.03, f.soiled && (outbound || f.strands === 1) ? 7.5 : 0.5),
    splice(0.25),splice(0.92),splice(1.75),splice(2.14),port(2.44),port(2.5),
  ];
}

export function fiberReport(fiber) {
  const a = OPTICS[fiber.rack], b = OPTICS[fiber.carrier];
  const direction = (src,dst,out) => {
    const rate = src.tx === 1490 ? 0.3 : 0.4;
    const events = fiberEvents(fiber,out);
    const loss = rounded(rate * SPAN.km + events.reduce((n,e) => n + e.loss,0));
    const issue = [src,dst].some(t => t.mode !== SPAN.mode || t.km < SPAN.km) ? 'Wrong medium or reach' :
      [src,dst].some(t => t.strands !== fiber.strands) ? 'Wrong strand count' :
        fiber.strands === 2 && !fiber.crossed ? 'Transmitter faces transmitter' :
          src.tx !== dst.rx ? 'Receiver expects another wavelength' : '';
    const rx = issue ? null : rounded(src.dbm - loss);
    const margin = rx === null ? null : rounded(rx - dst.min);
    const up = !issue && rx <= dst.max && margin >= 0;
    return { src, dst, rate, events, loss, rx, margin, up,
      issue: issue || (rx > dst.max ? 'Overload' : margin < 0 ? 'Below sensitivity' :
        margin < SPAN.margin ? 'Too little spare margin' : '') };
  };
  const outward = direction(a,b,true), inward = direction(b,a,false);
  return { outward, inward, up:outward.up && inward.up, ok:!outward.issue && !inward.issue };
}

// Power is negotiated separately from Ethernet data. A duplex or VLAN
// fault alone must not make a standard powered device disappear.
export function inlineClass(eng, dev, p) {
  if (!p.adminUp || p.poeOff || dev.powered === false) return null;
  const l = eng.linkAt(dev.id,p.name);
  if (!l || l.media !== 'copper' || l.cut || l.lengthM > 100) return null;
  const peer = eng.s.devices[l.a.dev === dev.id && l.a.port === p.name ? l.b.dev : l.a.dev];
  return peer?.powered !== false && INLINE[peer?.poe] ? peer.poe : null;
}

export const UPS = { usable:60, watts:200, va:300, minutes:30 };
export function loads(eng) {
  const ids=eng.s.plant?.devices || { switch:'DIST-SW-B', camera:'CAMERAS', doors:'DOOR-CTRL' };
  const sw = eng.s.devices[ids.switch];
  const power = Object.values(sw.ports).reduce((total,p) => total + (INLINE[inlineClass(eng,sw,p)] || 0),0);
  return [
    // Measured AC input, including the downstream PoE allowance. Camera
    // endpoints are on separate building power. Only the aggregator is here.
    { key:'switch', name:'Sector switch + PoE', w:57+power, va:75+power, peakW:68+power, peakVA:88+power, dev:sw.id },
    { key:'camera', name:'Camera aggregator', w:38, va:49, peakW:52, peakVA:68, dev:ids.camera },
    { key:'doors', name:'Door controller', w:9, va:14, peakW:14, peakVA:19, dev:ids.doors },
    { key:'clock', name:'Lobby clock', w:6, va:8, peakW:6, peakVA:8 },
    { key:'screen', name:'Info display', w:22, va:34, peakW:38, peakVA:54 },
    { key:'print', name:'Label printer', w:24, va:41, peakW:280, peakVA:405 },
  ];
}

export function batteryReport(eng, outlets) {
  const items = loads(eng);
  const on = items.filter(l => outlets[l.key]);
  const total = k => rounded(on.reduce((sum,load) => sum + load[k],0));
  const w = total('w'), va = total('va'), peakW = total('peakW'), peakVA = total('peakVA');
  const supported = peakW <= UPS.watts && peakVA <= UPS.va;
  const minutes = w ? Math.floor(60 * UPS.usable / w) : 0;
  const missing = items.filter(l => l.dev && !outlets[l.key]);
  return { items, w, va, peakW, peakVA, minutes, supported, missing, ok: supported && minutes >= UPS.minutes && !missing.length };
}
