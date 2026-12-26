// Expansion kits for the apprenticeship's two LANs. In the routing lab a
// second router takes over the server LAN. In the switching lab a tagged
// uplink replaces the single untagged connection to R1.
import { addPort, device, link } from '../engine/model.js';
import { parseIp as ip } from '../engine/ipv4.js';
import { evalAcl, lookup } from '../engine/routing.js';

export const TRANSIT = {
  A: { cidr: '172.18.4.0/30', r1: '172.18.4.1', r2: '172.18.4.2', wrong: '172.18.4.5' },
  P: { cidr: '172.18.7.40/30', r1: '172.18.7.42', r2: '172.18.7.41', wrong: '172.18.7.45' },
  C: { cidr: '172.22.10.16/30', r1: '172.22.10.17', r2: '172.22.10.18', wrong: '172.22.10.21' },
  D: { cidr: '172.24.60.60/30', r1: '172.24.60.62', r2: '172.24.60.61', wrong: '172.24.60.65' },
};

export const FLOORS = {
  A: { staff: 10, guest: 20, guestIP: '192.168.30.12', gateway: '192.168.30.1', len: 24, net: '192.168.30.0' },
  P: { staff: 17, guest: 31, guestIP: '10.20.30.150', gateway: '10.20.30.158', len: 27, net: '10.20.30.128' },
  C: { staff: 24, guest: 61, guestIP: '192.168.42.171', gateway: '192.168.42.190', len: 27, net: '192.168.42.160' },
  D: { staff: 52, guest: 81, guestIP: '10.31.11.23', gateway: '10.31.11.1', len: 26, net: '10.31.11.0' },
};

export function transitKit(eng, v, fault) {
  const { devices, links, bench } = eng.s;
  const t = eng.s.handoff || TRANSIT[bench], r1 = devices.R1;
  const r2 = devices.R2 = device('R2', 'router', 'ios', { model: 'CISCO2911/K9', role: 'Branch router' });
  r1.ports['Gi0/1'].ip = { addr: ip(t.r1), len: 30 };
  addPort(r2, 'Gi0/0', { ip: { addr: ip(t.r2), len: 30 }, proxyArp: false });
  addPort(r2, 'Gi0/1', { ip: { addr: ip(v['R1-far']), len: v.far.len }, proxyArp: false });
  delete links['r1-far'];
  links.transit = link('transit', ['R1','Gi0/1'], ['R2','Gi0/0'], { lengthM: 40 });
  links['r2-lan'] = link('r2-lan', ['R2','Gi0/1'], ['SW2','Gi0/4'], { lengthM: 2 });
  if (fault !== 'no-default') r1.routes.push({ net: 0, len: 0, nh: ip(fault === 'bad-default' ? t.wrong : t.r2) });
  if (fault !== 'return-route') r2.routes.push({ net: ip(v.lan.net), len: v.lan.len, nh: ip(t.r1) });
  if (fault === 'small-return') {
    // Only the low half can receive replies. On P this covers .70 but not .100.
    r2.routes[0].len++;
  }
  if (fault === 'specific') r1.routes.push({ net: ip(v.far.net), len: v.far.len, nh: ip(v['PC-B']) });
  eng.reindex();
  eng.changed('transit');
}

export const guestRules = v => ['udp','tcp'].map(proto => 'permit ' + proto + ' any host ' + v.SRV + ' eq domain');

// Read the proposed ACL as a packet filter before attaching it. This also
// keeps a malformed draft from becoming the next step's reset point.
export function guestPolicy({ eng, v }, name = 'VISITORS') {
  const r = eng.s.devices.R1, f = FLOORS[eng.s.bench];
  const permit = (proto, dport, dst = v.SRV) => evalAcl(r, name, {
    proto, sport: 51522, src: ip(f.guestIP), dst: ip(dst), dport,
  }, false).permit;
  return ['udp','tcp'].every(proto => permit(proto, 53) && !permit(proto, 53, v['PC-A'])) &&
    !permit('tcp', 443) && !permit('tcp', 80);
}

export function floorKit(eng, v, fault, trunk = 'Gi0/4') {
  const { devices, bench } = eng.s;
  const f = FLOORS[bench], sw = devices.SW1, r = devices.R1;
  const allowed = fault === 'pruned' ? [f.staff] : [f.staff, f.guest];
  Object.assign(sw, { os: 'ios', managed: true, role: 'Access switch', model: 'WS-C3560G-24PS',
    vlans: { ...sw.vlans, 1: 'default', [f.staff]: 'STAFF', [f.guest]: 'VISITORS' } });
  Object.assign(sw.ports['Gi0/1'], { accessVlan: f.staff, portfast: true, description: 'STAFF PC-A' });
  Object.assign(sw.ports['Gi0/2'], { accessVlan: fault === 'wrong-floor' ? f.staff : f.guest, portfast: true, description: 'VISITORS PC-B' });
  Object.assign(sw.ports[trunk], { mode: 'trunk', allowed, native: 1, description: 'TO R1' });
  Object.assign(devices['PC-B'].ipcfg.static, { addr: ip(f.guestIP), len: f.len, gw: ip(f.gateway) });
  r.ports['Gi0/0'].ip = null;
  for (const [vlan, gateway, len] of [[f.staff,v['R1-lan'],v.lan.len],[f.guest,f.gateway,f.len]]) {
    const name = 'Gi0/0.' + vlan;
    r.subifs[name] = { name, vlan, parent: 'Gi0/0', native: false, adminUp: true, proxyArp: false,
      ip: { addr: ip(gateway), len }, helpers: [] };
  }
  if (fault !== 'no-policy') {
    const allow = ['udp','tcp'].map((proto, i) => ({ seq: (i + 1) * 10, action: 'permit', proto, src: { any: true },
      dst: { addr: ip(v.SRV), wild: 0 }, dop: { op: 'eq', ports: [53] } }));
    if (fault === 'first-match') allow.unshift({ seq: 5, action: 'permit', proto: 'ip', src: { any: true }, dst: { any: true } });
    r.acls.VISITORS = { kind: 'extended', entries: allow };
    if (fault !== 'detached') r.subifs['Gi0/0.' + f.guest].aclIn = 'VISITORS';
  }
  eng.changed('floors');
}

// Check both clients and the entire planned return prefix. A host route to
// one PC, a lucky traceroute or an old echo cannot release the clinic.
export function roundTrip(c) {
  const { eng, v } = c;
  const { r1, r2 } = TRANSIT[eng.s.bench];
  const out = eng.routes('R1').table, back = eng.routes('R2').table;
  if (!out.some(r => r.len === 0 && r.nh === ip(r2)) ||
    lookup(out, ip(v.SRV))?.nh !== ip(r2) ||
    eng.s.devices.R1.routes.some(r => r.len === 0 && r.nh !== ip(r2))) return false;
  const first = ip(v.lan.net), last = first + 2 ** (32 - v.lan.len) - 1;
  for (let a = first + 1; a < last; a++) if (lookup(back, a)?.nh !== ip(r1)) return false;
  return ['PC-A','PC-B'].every(d => c.verified(d, v.SRV) && c.reaches(d, 'SRV'));
}

// Checks on the data path, including the reason for the refusal. Denying
// all guest traffic, deleting a DNS record or stopping nginx fails here.
export function floorTests(c) {
  const { eng, v } = c;
  const plan = FLOORS[eng.s.bench], sw = eng.s.devices.SW1;
  const probe = (from, proto, port) => eng.probe({ from, dst: ip(v.SRV), proto, dport: port, sport: 51522, record: false });
  const result = probe('PC-B','tcp',443);
  return {
    vlan: sw.ports['Gi0/1'].accessVlan === plan.staff && sw.ports['Gi0/2'].accessVlan === plan.guest,
    staff: probe('PC-A','tcp',443).kind === 'syn-ack',
    names: probe('PC-B','udp',53).kind === 'udp-reply' && probe('PC-B','tcp',53).kind === 'syn-ack',
    filtered: result.fwd?.at === 'R1' && !!result.fwd.acl &&
      guestPolicy(c, eng.s.devices.R1.subifs['Gi0/0.' + plan.guest]?.aclIn || ''),
  };
}
