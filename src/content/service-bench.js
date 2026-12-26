// The clinic lessons adapt the Lesson 1 cabling and use the same server,
// resolver, client and router code as the district. Each step can be rebuilt
// from a clean network so a practice edit never leaks into the final case.
import { BENCH, buildBench } from './bench.js';
import { transitKit, floorKit, FLOORS, TRANSIT } from './network-bench.js';
import { copperKit, PANELS } from './copper-bench.js';
import { subnetKit } from './subnet-plans.js';
import { dualKit, V6_FLOORS } from './dual-bench.js';
import { radioKit } from './radio-bench.js';
import { changeKit } from './change-bench.js';
import { recoveryKit } from './recovery-bench.js';
import { offersKit } from './offers-bench.js';
import { translationKit, patPlan } from './translation-bench.js';
import { ospfKit } from './ospf-bench.js';
import { CLINIC_CASES, REHEARSALS } from './clinic-cases.js';
import { DAYBREAK_CASES, ARRIVALS } from './daybreak-cases.js';
import { parseIp as ip, fmtIp, fmtMask } from '../engine/ipv4.js';
import { dhcpClient, applyDhcpResult, dhcpdStart, dhcpdStop, dhcpDryRun, namedLoad, serverAnswer, httpRequest } from '../engine/services.js';

export const LEASE_FILE = '/etc/dhcp/dhcpd.conf';
export const ZONE_FILE = '/etc/bind/db.bench.example';
export const ZONE = 'bench.example';
export const serviceName = v => (v.record || (v === BENCH.A ? 'records' : 'roster')) + '.' + ZONE;
export const healthUrl = v => 'https://' + serviceName(v) + '/health';

function server(eng, v, fault) {
  const host = eng.s.devices.SRV;
  eng.s.needsSerial = fault === 'old-zone';
  const name = serviceName(v);
  const serial = v === BENCH.A ? 21 : 47;
  const addr = fault === 'old-zone' ? v['PC-B'] : v.SRV;
  host.files[ZONE_FILE] = [
    '$TTL 7200',
    '@       IN SOA ns.bench.example. hostmaster.bench.example. (',
    '            ' + serial + ' ; serial',
    '            3600 900 604800 300 )',
    '        IN NS  ns.bench.example.',
    'ns      IN A   ' + v.SRV,
    name.split('.')[0] + ' IN A   ' + addr,
    ...(['dual','daybreak','filter'].includes(eng.s.serviceLesson) ? [name.split('.')[0] + ' IN AAAA ' + V6_FLOORS[eng.s.bench].srv] : []),
    '',
  ].join('\n');
  host.services.named = { kind: 'dns', unit: 'named', active: true, listen: [{ proto: 'udp', port: 53 }, { proto: 'tcp', port: 53 }],
    zones: [{ zone: ZONE, file: ZONE_FILE }] };
  host.services.nginx = { kind: 'web', unit: 'nginx', active: fault !== 'web-off', listen: [{ proto: 'tcp', port: 443 }],
    sites: [{ names: [name], cert: { names: [name] }, default: true,
      routes: { '/health': { status: 200, body: '{"clinic":"ready"}' }, '/': { status: 200, body: 'Clinic home' } } }] };
  host.ipcfg.static.dns = [ip(v.SRV)];
  const loaded = namedLoad(eng, host);
  if (!loaded.ok) throw new Error(loaded.errors.join(' '));
  if (fault === 'dns-off') host.services.named.active = false;
}

function leases(eng, v, fault, released, staffVlan) {
  const devices = eng.s.devices, srv = devices.SRV;
  const start = ip(v.lan.net) + 20;
  const cfg = [
    'authoritative;',
    'default-lease-time 14400;',
    'max-lease-time 14400;',
    'subnet ' + v.far.net + ' netmask ' + fmtMask(v.far.len) + ' { }',
    'subnet ' + v.lan.net + ' netmask ' + fmtMask(v.lan.len) + ' {',
    '  range ' + fmtIp(start) + ' ' + fmtIp(start + 11) + (fault === 'semicolon' ? '' : ';'),
    '  option routers ' + (fault==='lease-router' ? v.unused : v['R1-lan']) + ';',
    '  option domain-name-servers ' + v.SRV + ';',
    '}',
    '',
  ].join('\n');
  srv.files[LEASE_FILE] = cfg;
  srv.services['isc-dhcp-server'] = { kind: 'dhcp', unit: 'isc-dhcp-server', active: true, conf: LEASE_FILE,
    listen: [{ proto: 'udp', port: 67 }], leases: {} };
  const started = dhcpdStart(eng, srv);
  if (!started.ok && fault !== 'semicolon') throw new Error(started.lines.join(' '));
  const near = staffVlan ? devices.R1.subifs['Gi0/0.' + staffVlan] : devices.R1.ports['Gi0/0'];
  if (fault !== 'no-helper') near.helpers.push(ip(v.SRV));
  if (fault === 'stopped') dhcpdStop(eng, srv);
  for (const id of staffVlan || eng.s.mirror ? ['PC-A'] : ['PC-B', 'PC-A']) {
    const d = devices[id];
    d.ipcfg = { dhcp: true, static: null, v6Disabled: true };
    d.released = id === released;
    if (!d.released) applyDhcpResult(eng, d, dhcpClient(eng, d));
  }
  if (fault === 'after-lease') dhcpdStop(eng, srv);
}

function clinic(eng, v, fault) {
  const site = eng.s.bench;
  const f = FLOORS[site], pair = CLINIC_CASES[fault] || REHEARSALS[fault] || {};
  server(eng, v, pair.server);
  copperKit(eng, pair.wire);
  floorKit(eng, v, pair.floor, PANELS[site].uplink);
  transitKit(eng, v, pair.route);
  const d = eng.s.devices;
  if (pair.route !== 'guest-return') d.R2.routes.push({ net: ip(f.net), len: f.len, nh: ip(TRANSIT[site].r1) });
  d['PC-B'].ipcfg.static.dns = [ip(v.SRV)];
  eng.changed();
  // Start with a desk awaiting a lease. A real discover will have to
  // cross the correct VLAN, reach the relay, and get an answer via R2.
  leases(eng, v, pair.lease, 'PC-A', f.staff);
}

export function serviceBench(kind, step, transfer, kit) {
  const { variant = 'A', fault: given, released } = step.fresh || {};
  const addresses = kind==='translation' ? patPlan(variant) : null;
  const v = addresses || BENCH[variant], fault = given === 'transfer' ? transfer : given;
  const eng = buildBench(variant, { clinic: true, addresses, radio:kind==='radio' || kind==='daybreak', gw: { 'PC-A': v['R1-lan'], 'PC-B': v['R1-lan'] } });
  if (addresses) eng.s.benchPlan=addresses;
  eng.s.serviceLesson = kind;
  const wholeSite = kind === 'clinic' || kind === 'commission';
  if (wholeSite) clinic(eng, v, kind === 'clinic' ? fault : null);
  else server(eng, v, fault);
  if (kind === 'leases') leases(eng, v, fault, released);
  else if (kind === 'offers') {
    offersKit(eng,v,fault);
    eng.s.devices['PC-B'].ipcfg.static.dns = [ip(v.SRV)];
    leases(eng,v,fault,'PC-A');
  }
  else if (!wholeSite) {
    const d = eng.s.devices;
    for (const id of ['PC-A', 'PC-B']) d[id].ipcfg.static.dns = [ip(v.SRV)];
    if (kind === 'routes') transitKit(eng, v, fault);
    if (kind === 'translation') translationKit(eng,v,fault);
    if (kind === 'floors') floorKit(eng, v, fault);
    if (kind === 'copper') copperKit(eng, fault);
    if (kind === 'subnets') subnetKit(eng, v, fault);
    if (kind === 'dual') dualKit(eng, fault);
    if (kind === 'ospf') ospfKit(eng,v,fault);
    if (kind === 'radio') radioKit(eng,fault);
    if (kind === 'recovery') recoveryKit(eng,fault,'https://'+serviceName(v)+'/intake');
    if (kind === 'daybreak') {
      const f=DAYBREAK_CASES[fault] || ARRIVALS[fault] || {};
      radioKit(eng,f.radio);
      dualKit(eng,f.v6);
      recoveryKit(eng,f.cloud,'https://'+serviceName(v)+'/intake');
    }
    if (kind === 'change') changeKit(eng,v,fault,healthUrl(v));
    if (fault === 'old-cache') d['PC-A'].dnsCache[serviceName(v)] = { addr: ip(v['PC-B']), expires: eng.s.t + 7100 };
  }
  kit?.(eng,v,fault);
  eng.changed('bench');
  // These links already existed on arrival. Without a baseline, the
  // first command that changes state looks like a physical reconnect
  // and triggers a second, unsolicited DHCP exchange.
  for (const link of Object.values(eng.s.links)) eng.s.linkMemo[link.id]=eng.linkStatus(link.id).up;
  eng.s.changeLog = [];
  return eng;
}

// A successful ping alone could have used an old lease. Ask the actual
// server for a fresh offer as well, without consuming a lease or logging it.
export function leaseReady({ eng, v }, id = 'PC-A') {
  const d = eng.s.devices[id], l = d.lease;
  const right = a => a && a.gw === ip(v['R1-lan']) && a.server === ip(v.SRV) && a.len === v.lan.len &&
    a.dns.includes(ip(v.SRV)) && a.addr >= ip(v.lan.net) + 20 && a.addr <= ip(v.lan.net) + 31;
  return !!right(l) && !!right(dhcpDryRun(eng, d).lease);
}

export function published({ eng, v }, raised = false) {
  const srv = eng.s.devices.SRV;
  const ans = serverAnswer(eng, srv, serviceName(v));
  const expected = ans.answers.filter(a => a.type === 'A');
  return !!ans.aa && expected.length === 1 && expected[0].addr === ip(v.SRV) &&
    (!raised || srv.services.named.loaded[ZONE].serial > (v === BENCH.A ? 21 : 47));
}

export function webReady(c) {
  if (!published(c)) return false;
  const { eng, v } = c, client = eng.s.devices['PC-A'];
  const proof = c.events.some(e =>
    e.type === 'http' && e.host === 'PC-A' && e.changeSeq === eng.s.changeSeq && e.status === 200 &&
    e.ip === ip(v.SRV) && e.url === healthUrl(v));
  if (!proof) return false;
  const before = eng.s.rngState;
  try {
    const test = httpRequest(eng, client, healthUrl(v), { record: false });
    return test.ok && test.status === 200 && test.ip === ip(v.SRV);
  } finally { eng.s.rngState = before; }
}
