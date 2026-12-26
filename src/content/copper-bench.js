// A four-jack patch panel on the lesson network. The front panel and the
// district use the same patch, link negotiation, IOS and TDR implementations.
import { addPort } from '../engine/model.js';
import { patchConnect, patchDisconnect } from './district.js';

function panel(uplink, spare, length, ids) {
  const [r, serial, sw, extra] = ids;
  const jack = (id, dev, port, name, lengthM) => ({ id, dev, port, lengthM, label: dev + ' ' + name });
  return {
    uplink, spare, length, router: r, switch: sw, serial, extra,
    ports: [
      jack(r,'R1','Gi0/0','Gi0/0 · LAN',8),
      jack(serial,'R1','Con0','CONSOLE',8),
      jack(sw,'SW1',uplink,uplink + ' · uplink',length),
      jack(extra,'SW1',spare,spare + ' · spare',length),
    ].sort((a,b) => a.id.localeCompare(b.id)),
  };
}
export const PANELS = {
  A: panel('Gi0/4','Gi0/3',14,['P01','P02','P04','P03']),
  P: panel('Gi0/3','Gi0/4',32,['P13','P12','P11','P14']),
  C: panel('Gi0/4','Gi0/3',26,['P22','P24','P23','P21']),
  D: panel('Gi0/3','Gi0/4',41,['P34','P33','P31','P32']),
};

export function copperKit(eng, fault) {
  const s = eng.s, p = PANELS[s.bench];
  const r = s.devices.R1, sw = s.devices.SW1;
  addPort(r, 'Con0', { kind: 'console' });
  Object.assign(sw, { os: 'ios', managed: true, role: 'Access switch', model: 'WS-C3560G-24PS',
    vlans: { 1: 'default', 30: 'SPARE' } });
  sw.ports['Gi0/1'].description = 'DESK A';
  sw.ports['Gi0/2'].description = 'DESK B';
  Object.assign(sw.ports[p.spare], { description: 'SPARE', accessVlan: 30, permLength: p.length });
  Object.assign(sw.ports[p.uplink], { description: 'TO R1', permLength: p.length, adminUp: fault !== 'disabled' });
  if (fault === 'forced') Object.assign(r.ports['Gi0/0'], { speed: 100, duplex: 'full' });
  s.patch = { cords: [], rack: 'PRACTICE' };
  delete s.links['r1-lan'];
  eng.reindex();
  if (fault !== 'missing-cord') connectCord(eng, fault === 'serial' ? p.serial : p.router,
    fault === 'spare' ? p.extra : p.switch, 'setup');
  eng.changed();
}

export const connectCord = (eng, a, b, actor = 'lesson') => patchConnect(eng, a, b, actor, PANELS[eng.s.bench].ports);
export const removeCord = (eng, a) => patchDisconnect(eng, a, 'lesson');

export function uplinkReady(eng) {
  const p = PANELS[eng.s.bench], other = eng.peerOf('SW1',p.uplink);
  if (other?.dev !== 'R1' || other.port !== 'Gi0/0') return false;
  const link = eng.linkStatus(eng.linkAt('SW1',p.uplink).id);
  return link.up && link.speed === 1000 && link.duplexA === 'full' && link.duplexB === 'full';
}
