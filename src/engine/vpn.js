// Managed VPN service. The endpoints expose ordinary Ethernet handoffs.
// Probe their public transport separately, then run private traffic over the
// logical links. Protection and device identity are supplied by the provider.
// The game has no keys and performs no negotiation or cryptographic operations.
import { fmtIp, inSubnet, parseIp as ip, parseCidr } from './ipv4.js';
import { lookup } from './routing.js';
import { resolveName, httpRequest } from './services.js';

export const VPN = {
  site: 'vpn-branch', client: 'vpn-client', tunnel: 'ONCALL-VPN', home: 'ONCALL-WIFI',
  office: '198.51.100.2', annex: '198.51.100.10', homePublic: '203.0.113.200',
  local: '10.42.10.0/24', branch: '10.43.10.0/24', full: '0.0.0.0/0',
  records: '10.42.10.20', dns: '10.42.10.10', phone: '10.43.10.50',
  transitA: '172.31.42.1', transitB: '172.31.42.2', portal: '203.0.113.80',
};

const chart = 'clinic.ops.example';
const ok = r => r.status === 'ok' && r.kind === 'reply';
const endpoint = (eng, from, dst, srcIp) => ok(eng.probe({ from, dst: ip(dst), proto: 'icmp', record: false,
  ...(srcIp && { srcIp: ip(srcIp) }) }));

// Neither the client nor the branch can fall back onto its own tunnel to
// carry the public heartbeat. These are fixed addresses on the public path.
export function syncTunnels(eng) {
  const s = eng.s, vpn = s.vpn;
  if(vpn.handoff){
    const {west,east,home,office}=vpn.handoff;
    const pulse=vpn.pulse={west:endpoint(eng,west,office,home),east:endpoint(eng,east,home,office)};
    const up=pulse.west && pulse.east && vpn.config.peer===office;
    const tunnel=s.links[VPN.site];
    if(tunnel.cut===up){
      tunnel.cut=!up;
      eng.changed();
      eng.ensure();
    }
    return;
  }
  const pulse = vpn.pulse = {
    home: endpoint(eng, VPN.home, VPN.office),
    office: vpn.site && endpoint(eng, 'EDGE-RTR', VPN.annex, VPN.office),
    annex: vpn.site && endpoint(eng, 'BRANCH-RTR', VPN.office, VPN.annex),
  };
  const remote = pulse.office && pulse.annex && vpn.config.peer === VPN.annex;
  for (const [id, up] of [[VPN.client, pulse.home], [VPN.site, remote]]) {
    if (!s.links[id] || s.links[id].cut === !up) continue;
    s.links[id].cut = !up;
    eng.changed();
    eng.ensure();
  }
}

export function adapter(config, target) {
  const route = parseCidr(config.route);
  return route && inSubnet(ip(target), route.ip, route.len) ? VPN.tunnel : VPN.home;
}

const returnPath = r => [...(r?.fwd?.hops || []), ...(r?.rep?.hops || [])].filter(h => h.kind === 'l2')
  .map(h => ({ link: h.link, from: h.from.dev, to: h.to.dev }));
const reading = (ok, value, via, links = []) => ({ ok: !!ok, value, via, links });
const jack = id => id === VPN.home ? 'Home Wi-Fi' : 'VPN adapter';

// ONCALL-WIFI and ONCALL-VPN are the two adapter contexts of one laptop.
// First choose an interface by destination, then let the actual district
// routers do the forwarding, filtering, translation and return trip.
export function clientReadings(eng, record = false) {
  const { config, requireFull } = eng.s.vpn;
  const dns = adapter(config, config.dns);
  const query = resolveName(eng, eng.s.devices[dns], chart, { server: ip(config.dns), record });
  const name = reading(query.ok && query.addr === ip(VPN.records) && dns === VPN.tunnel,
    query.ok ? chart + ' → ' + fmtIp(query.addr) : (query.rcode || 'No reply'),
    jack(dns) + ' → DNS ' + config.dns, returnPath(query.probe));
  const path = adapter(config, VPN.records);
  const response = name.ok && httpRequest(eng, eng.s.devices[path], 'https://' + chart + '/health',
    { record, family: 4, noCache: true });
  const health = reading(path === VPN.tunnel && response?.ok && response.status === 200,
    !name.ok ? 'Waiting for a private answer' : response.status ? 'HTTP ' + response.status : response.error?.msg || 'No reply',
    jack(path) + ' → ' + VPN.records + ':443', returnPath(response?.connect));
  const outside = adapter(config, VPN.portal);
  const session = eng.probe({ from: outside, dst: ip(VPN.portal), proto: 'tcp', dport: 443, record });
  const source = session.fwd?.pkt?.src;
  const connected = session.status === 'ok' && session.kind === 'syn-ack';
  const egress = reading(connected && source === ip(requireFull ? VPN.office : VPN.homePublic),
    (connected ? 'TCP connected' : 'No TCP reply') + (source != null ? ' · source ' + fmtIp(source) : ''),
    jack(outside) + ' → ' + VPN.portal + ':443', returnPath(session));
  const blocked = eng.probe({ from: VPN.tunnel, dst: ip(VPN.dns), proto: 'tcp', dport: 22, record });
  const denied = blocked.status === 'timeout' && blocked.fwd?.at === 'EDGE-RTR' && !!blocked.fwd.acl;
  const guard = reading(denied,
    denied ? 'Management denied by ACL' :
      blocked.status === 'ok' ? 'Management path reachable' : 'No filter proof', 'VPN adapter → ' + VPN.dns + ':22');
  return { name, health, egress, guard };
}

// The provider budgets this many bytes for the whole envelope on the
// selected service. This is a local contract, not a universal VPN overhead.
export const innerMtu = vpn => 1500 - vpn.envelope;
export const carriesVPN = r => returnPath(r).some(h => h.link === VPN.site);
export function payloadCheck(vpn, limit = innerMtu(vpn)) {
  const sent = vpn.config.mss, total = sent + 40, required = limit - 56;
  const value = total > limit ? 'Stalled · ' + total + ' B exceeds ' + limit + ' B' :
    sent < required ? 'Under target · ' + sent + ' B data' : 'Upload received · ' + sent + ' B data';
  return reading(total <= limit && sent >= required, value, 'TCP ' + sent + ' + 40 B headers');
}

export function branchReadings(eng) {
  const s = eng.s, vpn = s.vpn;
  const branch = s.flowState.branch, share = s.flowState['branch-share'];
  const outbound = lookup(eng.routes('EDGE-RTR').table, ip(VPN.phone));
  const inbound = lookup(eng.routes('BRANCH-RTR').table, ip(VPN.records));
  const over = f => f?.links?.some(h => h.link === VPN.site);
  const both = !!(branch?.ok && share?.ok);
  const site = both && over(branch) && over(share) && outbound?.iface === 'Gi0/4' && inbound?.iface === 'Gi0/3';
  const metro = both && !over(branch) && !over(share) && outbound?.type === 'O' && inbound?.type === 'O';
  const show = r => r ? r.type + ' /' + r.len + '  AD ' + r.ad + '  ' + r.iface : 'No route';
  const service = reading(both, (share?.ok ? 'File share OK' : 'File share failed') + ' · ' +
    (branch?.ok ? 'HTTP 200' : 'Charts failed'), 'Dispatch and branch', [...(branch?.links || []), ...(share?.links || [])]);
  const upload = !branch?.ok ? reading(false, 'No session', 'Branch → clinic') : over(branch) ? payloadCheck(vpn) :
    reading(true, 'Upload received · metro circuit', 'Branch → clinic');
  return { site, metro, service, upload, outward: show(outbound), back: show(inbound) };
}

export function tunnelFlow(eng, f, record) {
  const s = eng.s;
  if (f.id === 'vpn-export') {
    const result = branchReadings(eng);
    return { ok: result.upload.ok && result.service.ok, detail: result.upload.value, links: result.service.links };
  }
  const client = clientReadings(eng, record);
  const first = Object.values(client).find(t => !t.ok);
  return { ok: !first, detail: first?.value || 'Private records and approved exit verified',
    metric: Object.fromEntries(Object.entries(client).map(([k,t]) => [k, t.ok])),
    links: [...client.health.links, ...client.egress.links] };
}
