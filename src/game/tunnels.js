// Act VI adds a home network and two managed Ethernet handoffs. Each
// incident commissions its own policy. The simulated district, its other
// settings and its users persist across the act.
import { device, addPort, link } from '../engine/model.js';
import { parseIp as ip, parseCidr } from '../engine/ipv4.js';
import { Engine } from '../engine/engine.js';
import { VPN, clientReadings, branchReadings, innerMtu } from '../engine/vpn.js';

const edge = 'EDGE-RTR', branch = 'BRANCH-RTR';
const normal = { route: VPN.full, dns: VPN.dns, peer: VPN.annex, returnNet: VPN.local, mss: 1380 };
const profiles = [
  { route: '10.42.20.0/24', dns: '203.0.113.53' },
  { route: VPN.local },
  { peer: '198.51.100.9', returnNet: '10.42.20.0/24' },
  { mss: 1460 },
  { route: VPN.local, mss: 1380 },
];

function service(phase) {
  const config = { ...normal, ...profiles[phase] };
  return {
    phase, config, draft: { ...config }, previous: null, revision: 0, readings: {},
    requireFull: phase !== 0, site: phase >= 2, envelope: phase === 4 ? 100 : 80, baseline: [],
  };
}

export function vpnFields(vpn) {
  return [
    ...(vpn.phase <= 1 || vpn.phase === 4 ? [
      ['route', 'Send through VPN', [VPN.local, '10.42.20.0/24', VPN.full]],
      ['dns', 'Private DNS server', ['203.0.113.53', VPN.dns, VPN.records]],
    ] : []),
    ...(vpn.site ? [
      ['peer', 'Branch public peer', ['198.51.100.9', VPN.annex, '172.16.42.2']],
      ['returnNet', 'Branch route back', ['10.42.20.0/24', '10.42.10.0/25', VPN.local, '10.42.0.0/16']],
    ] : []),
    ...(vpn.phase >= 3 ? [['mss', 'Branch TCP MSS · bytes', null]] : []),
  ];
}

function adapter(s, id, index, address, gateway, role) {
  const h = s.devices[id] = device(id, 'host', 'windows', { index, managed: false, zone: 'offsite', role,
    ipcfg: { dhcp: false, static: { addr: ip(address), len: 24, gw: ip(gateway), dns: [ip(VPN.dns)] } } });
  addPort(h, h.nic);
}

const port = (d, name, addr, len, description, extra) =>
  addPort(d, name, { ip: { addr: ip(addr), len }, description, ...extra });

function installClient(s) {
  if (s.links[VPN.client]) return;
  const home = s.devices['HOME-RTR'] = device('HOME-RTR', 'router', 'isp', { index: 72, zone: 'offsite', managed: false, role: 'Home gateway' });
  port(home, 'Gi0/0', '192.168.1.1', 24, 'Home LAN', { nat: 'inside' });
  port(home, 'Gi0/1', VPN.homePublic, 24, 'Home provider', { nat: 'outside' });
  home.routes.push({ net: 0, len: 0, nh: ip('203.0.113.1') });
  home.acls.HOME = { kind: 'standard', entries: [{ seq: 10, action: 'permit', src: { addr: ip('192.168.1.0'), wild: 255 } }] };
  home.nat.push({ acl: 'HOME', iface: 'Gi0/1', overload: true });
  adapter(s, VPN.home, 73, '192.168.1.50', '192.168.1.1', 'On-call laptop · home adapter');
  adapter(s, VPN.tunnel, 74, '10.42.200.50', '10.42.200.1', 'On-call laptop · virtual adapter');
  s.links['home-isp'] = link('home-isp', ['INTERNET', 'p6'], [home.id, 'Gi0/1'], { latencyMs: 6 });
  s.links['home-wire'] = link('home-wire', [home.id, 'Gi0/0'], [VPN.home, 'eth0'], { media: 'wifi', latencyMs: 2 });
  const r = s.devices[edge];
  const src = { addr: ip('10.42.200.0'), wild: 255 };
  const allow = (seq, proto, addr, number) => ({ seq, proto, src, dst: { addr: ip(addr), wild: 0 }, action: 'permit',
    dop: { op: 'eq', ports: [number] } });
  r.acls['ONCALL-IN'] = { kind: 'extended', entries: [
    allow(10, 'udp', VPN.dns, 53), allow(20, 'tcp', VPN.dns, 53), allow(30, 'tcp', VPN.records, 443),
    { seq: 40, action: 'deny', proto: 'ip', src, dst: { addr: ip('10.0.0.0'), wild: ip('0.255.255.255') } },
    { seq: 50, action: 'permit', proto: 'ip', src, dst: { any: true } },
  ] };
  port(r, 'Gi0/5', '10.42.200.1', 24, 'Remote VPN handoff', { nat: 'inside', aclIn: 'ONCALL-IN' });
  s.links[VPN.client] = link(VPN.client, [edge, 'Gi0/5'], [VPN.tunnel, 'eth0'], { label: 'Managed remote VPN', media: 'vpn', latencyMs: 19 });
  s.flows.push({ id: 'oncall', from: VPN.tunnel, kind: 'vpn', district: 'clinic', label: 'On-call nurse → records and public line' });
}

function installSite(s) {
  if (s.links[VPN.site]) return;
  port(s.devices[edge], 'Gi0/4', VPN.transitA, 30, 'Site VPN handoff');
  port(s.devices[branch], 'Gi0/3', VPN.transitB, 30, 'Site VPN handoff');
  s.links[VPN.site] = link(VPN.site, [edge, 'Gi0/4'], [branch, 'Gi0/3'], { label: 'Managed site VPN', media: 'vpn', latencyMs: 15 });
  s.devices[edge].routes.push({ net: ip('10.43.10.0'), len: 24, nh: ip(VPN.transitB), ad: 200 });
}

function applyConfig(s) {
  const c = s.vpn.config;
  for (const id of [VPN.home, VPN.tunnel]) s.devices[id].ipcfg.static.dns = [ip(c.dns)];
  if (!s.vpn.site) return;
  const p = parseCidr(c.returnNet);
  const r = s.devices[branch];
  r.routes = r.routes.filter(r => !r.providerRoute);
  r.routes.push({ net: p.ip, len: p.len, nh: ip(VPN.transitA), ad: 200, providerRoute: true });
}

export function commission(eng, phase) {
  const s = eng.s;
  eng.evaluateFlows({ record: false });
  const baseline = s.flows.filter(f => s.flowState[f.id]?.ok).map(f => f.id);
  const vpn = s.vpn = service(phase);
  vpn.baseline = baseline;
  installClient(s);
  if (phase === 1) s.devices[edge].ports['Gi0/5'].nat = null;
  if (vpn.site) {
    installSite(s);
    // A carrier-wide event takes down both demarcations at once.
    s.links['carrier-a'].cut = s.links['carrier-b'].cut = phase < 4;
    if (phase === 3) s.flows.push({ id: 'vpn-export', kind: 'vpn', from: 'BRANCH-PC', district: 'branch', label: 'Branch clinic → image upload' });
    if (phase === 4) {
      const routes = s.devices[edge].routes.filter(r => r.nh !== ip(VPN.transitB));
      routes.push({ net: ip('10.43.10.0'), len: 24, nh: ip(VPN.transitB) });
      s.devices[edge].routes = routes;
    }
  }
  applyConfig(s);
  eng.mutated('Managed VPN · work window ' + (phase + 1), 'incident');
  // A restored broadcast segment goes through DR election, adjacency and
  // SPF. Start the call after both routers can prefer their OSPF routes.
  if (phase === 4) eng.advance(60);
  eng.evaluateFlows({ record: false });
}

export function validVpn(vpn, config, draft = false) {
  if (!config || typeof config !== 'object') return false;
  const fields = vpnFields(vpn);
  return Object.keys(normal).every(key => {
    const field = fields.find(f => f[0] === key);
    if (!field) return config[key] === normal[key];
    if (field[2]) return field[2].includes(config[key]);
    const value = config[key];
    if (draft && typeof value === 'string') return value.length < 16;
    return Number.isInteger(value) && value >= 536 && value <= 1460;
  });
}

export const draftVpn = v => ({ ...v.draft, mss: /^\d+$/.test(String(v.draft.mss)) ? Number(v.draft.mss) : NaN });
export const pendingVpn = v => Object.keys(normal).some(k => String(v.draft[k]) !== String(v.config[k]));
export function deployVpn(eng, data = draftVpn(eng.s.vpn)) {
  const v = eng.s.vpn;
  if (!validVpn(v, data)) return false;
  const fields = vpnFields(v).filter(([key]) => data[key] !== v.config[key]);
  if (!fields.length) return false;
  v.previous = v.config;
  v.config = Object.fromEntries(Object.keys(normal).map(k => [k, data[k]]));
  v.draft = { ...v.config };
  v.revision++;
  v.readings = {};
  applyConfig(eng.s);
  eng.mutated('VPN handoff · ' + fields.map(([key, label]) => label + ' ' + data[key]).join(', '));
  return true;
}

export function restoreVpn(eng, phase, camp) {
  const s = eng.s, raw = s.vpn;
  const v = service(phase);
  if (raw?.phase === phase && validVpn(v, raw.config) && Number.isSafeInteger(raw.revision) && raw.revision >= 0) {
    v.config = raw.config;
    v.draft = validVpn(v, raw.draft, true) ? raw.draft : { ...v.config };
    v.previous = validVpn(v, raw.previous) ? raw.previous : null;
    v.revision = raw.revision;
    for (const e of s.events) if (e.type === 'vpn-test' && e.seq > camp.startEvent && e.change === s.changeSeq) v.readings[e.test] = e;
  } else camp.okSince = null;
  v.baseline = Array.isArray(raw?.baseline) ? raw.baseline : s.flows.map(f => f.id);
  s.vpn = v;
  eng.changed();
  eng.ensure();
  eng.evaluateFlows({ record: false });
}

// A controlled rehearsal is made from the exact current district. It uses
// the same routing tables, OSPF withdrawal and endpoint tests as a live cut.
export function cutDrill(eng) {
  const test = new Engine(eng.snapshot());
  test.s.links['carrier-a'].cut = test.s.links['carrier-b'].cut = true;
  test.mutated('Carrier loss drill', 'incident');
  test.advance(3);
  test.evaluateFlows({ record: false });
  const r = branchReadings(test);
  const ok = r.site && r.upload.ok && test.s.flowState.oncall.ok;
  const via = r.outward + ' · ' + r.back;
  return { ok, via, value: r.service.value + ' · ' + r.upload.value + ' · on-call ' + (test.s.flowState.oncall.ok ? 'OK' : 'failed') };
}

export function testVpn(eng, test) {
  const v = eng.s.vpn;
  if (!v || pendingVpn(v)) return;
  eng.evaluateFlows({ record: false });
  let r;
  if (test === 'cut' && v.phase === 4) r = cutDrill(eng);
  else if (test === 'branch' && v.site) r = branchReadings(eng).service;
  else if (test === 'upload' && v.phase >= 3) r = branchReadings(eng).upload;
  else if (['name','health','egress','guard'].includes(test)) r = clientReadings(eng, true)[test];
  if (!r) return;
  const event = eng.event({ type: 'vpn-test', test, ok: r.ok, value: r.value, via: r.via, change: eng.s.changeSeq });
  v.readings[test] = event;
  return event;
}

export function repairProfile(eng) {
  const v = eng.s.vpn;
  const plan = { ...normal, route: v.requireFull ? VPN.full : VPN.local };
  if (v.phase >= 3) plan.mss = innerMtu(v) - 40;
  return deployVpn(eng, plan);
}
