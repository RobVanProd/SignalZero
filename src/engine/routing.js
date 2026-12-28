// Layer 3: interface addressing, routing tables (connected + recursive static), ACLs and PAT.
import { inSubnet, networkOf, wildcardMatch, isApipa, parseIp } from './ipv4.js';

/** Effective IPv4 configuration of a host NIC. */
export function hostAddr(eng, d) {
  if (d.kind === 'fleet') {
    const m = d.leases[0];
    return m ? { addr: m.addr, len: m.len, gw: m.gw, dns: m.dns || [], source: 'dhcp' } : { addr: null, source: 'none' };
  }
  const up = eng.portUp(d.id, d.nic);
  if (!d.ipcfg.dhcp && d.ipcfg.static) {
    const s = d.ipcfg.static;
    if (s.removed) return { addr: null, source: 'none', linkUp: up }; // address deleted at run time
    return { addr: s.addr, len: s.len, gw: s.gw ?? null, routes: s.routes || [], dns: s.dns || [], source: 'static', linkUp: up };
  }
  if (d.lease) return { addr: d.lease.addr, len: d.lease.len, gw: d.lease.gw, dns: d.lease.dns || [], source: 'dhcp', domain: d.lease.domain, linkUp: up };
  if (d.apipa && !d.released) return { addr: d.apipa, len: 16, gw: null, dns: [], source: 'apipa', linkUp: up };
  return { addr: null, source: 'none', linkUp: up };
}

/** All L3 interfaces of a device: [{ name, port, tag, addr, len, up, cfg }] */
export function l3Ifaces(eng, d) {
  if (d.kind !== 'router') return readIfaces(eng, d);
  // asked for at every hop; a router's interfaces change only by configuration or a link, and both empty eng.cache
  const c = (eng.cache.l3 ||= new Map());
  if (!c.has(d.id)) c.set(d.id, readIfaces(eng, d));
  return c.get(d.id);
}

function readIfaces(eng, d) {
  const out = [];
  if (d.kind === 'router') {
    for (const p of Object.values(d.ports)) {
      if (!p.ip) continue;
      out.push({ name: p.name, port: p.name, tag: null, addr: p.ip.addr, len: p.ip.len, up: eng.portUp(d.id, p.name), cfg: p });
    }
    for (const s of Object.values(d.subifs)) {
      if (!s.ip || s.vlan === null) continue;
      const parentUp = eng.portUp(d.id, s.parent);
      out.push({ name: s.name, port: s.parent, tag: s.native ? null : s.vlan, addr: s.ip.addr, len: s.ip.len, up: parentUp && s.adminUp, cfg: s });
    }
  } else if (d.kind === 'host' || d.kind === 'fleet') {
    const a = hostAddr(eng, d);
    if (a.addr !== null) {
      out.push({ name: d.nic, port: d.nic, tag: null, addr: a.addr, len: a.len, gw: a.gw, up: eng.portUp(d.id, d.nic), cfg: d.ports[d.nic] });
    }
  }
  return out;
}

export function ownsIp(eng, d, ip) {
  return l3Ifaces(eng, d).some(i => i.addr === ip);
}

/**
 * Router table. Returns [{ type:'C'|'L'|'S'|'O', net, len, iface, nh, ad }] for installed routes only,
 * plus notInstalled explaining why configured statics were not installed.
 * Like the IOS RIB, each prefix keeps only the routes with the lowest administrative distance (connected 0,
 * static 1 by default, OSPF 110): a floating static (AD 250) waits behind an OSPF route, and an AD-1 static hides
 * the OSPF route for the same prefix. Forwarding then uses the longest matching prefix (lookup()).
 */
export function routeTable(eng, d) {
  const table = [];
  const ifs = l3Ifaces(eng, d).filter(i => i.up);
  for (const i of ifs) {
    table.push({ type: 'C', net: networkOf(i.addr, i.len), len: i.len, iface: i.name, nh: null, ad: 0 });
    table.push({ type: 'L', net: i.addr, len: 32, iface: i.name, nh: null, ad: 0 });
  }
  // ---- ospf: routes from the last SPF run (src/engine/ospf.js), offered with AD 110
  const ospf = d.kind === 'router' && eng.ospfRib ? eng.ospfRib(d) : [];
  const notInstalled = [];
  const resolve = (nh, depth) => {
    const direct = ifs.find(i => inSubnet(nh, i.addr, i.len));
    if (direct) return direct.name;
    if (depth <= 0) return null;
    // recursive: via another static route, or a dynamic route covering the next hop (longest match)
    let best = null;
    for (const r of d.routes) {
      if (r.nh === null || !inSubnet(nh, r.net, r.len)) continue;
      if (best && best.len >= r.len) continue;
      best = r;
    }
    let dyn = null;
    for (const r of ospf) if (inSubnet(nh, r.net, r.len) && (!dyn || r.len > dyn.len)) dyn = r;
    if (dyn && (!best || dyn.len > best.len)) return dyn.iface;
    return best ? resolve(best.nh, depth - 1) : null;
  };
  for (const r of d.routes) {
    if (r.iface) {
      const i = ifs.find(x => x.name === r.iface);
      if (i) table.push({ type: 'S', net: r.net, len: r.len, iface: r.iface, nh: r.nh ?? null, ad: r.ad ?? 1, exitIf: true, cfg: r });
      else notInstalled.push({ route: r, why: `exit interface ${r.iface} is down` });
      continue;
    }
    const iface = resolve(r.nh, 3);
    if (iface) table.push({ type: 'S', net: r.net, len: r.len, iface, nh: r.nh, ad: r.ad ?? 1, cfg: r });
    else notInstalled.push({ route: r, why: 'next hop is not reachable through any connected network' });
  }
  table.push(...ospf);
  // one administrative distance per prefix (the best); equal-AD statics stay side by side
  const bestAd = new Map();
  for (const r of table) {
    const k = `${r.net}/${r.len}`;
    if (!bestAd.has(k) || r.ad < bestAd.get(k)) bestAd.set(k, r.ad);
  }
  const installed = [];
  for (const r of table) {
    if (r.ad === bestAd.get(`${r.net}/${r.len}`)) { const { cfg, ...rest } = r; installed.push(rest); continue; }
    if (r.type === 'S') notInstalled.push({ route: r.cfg, why: `a route with a lower administrative distance (${bestAd.get(`${r.net}/${r.len}`)}) is installed for this prefix` });
  }
  return { table: installed, notInstalled };
}

/** Longest matching prefix, then lowest administrative distance, then lowest metric. */
export function lookup(table, ip) {
  let best = null;
  for (const r of table) {
    if (!inSubnet(ip, r.net, r.len)) continue;
    if (!best || r.len > best.len || (r.len === best.len && (r.ad < best.ad || (r.ad === best.ad && (r.metric ?? 0) < (best.metric ?? 0))))) best = r;
  }
  return best;
}

/** Host routing decision. Returns { nh } | { error } */
/**
 * A host's forwarding decision (RFC 1122 3.3.1): longest match among its connected prefix, any extra routes
 * (`ip route add NET/LEN via NH` on Linux) and the default gateway. On-link destinations are ARPed directly.
 */
export function hostNextHop(a, dst) {
  if (a.addr === null) return { error: 'no-address' };
  if (dst === 0xffffffff) return { nh: dst, onLink: true };
  let best = inSubnet(dst, a.addr, a.len) ? { nh: dst, onLink: true, len: a.len } : null;
  for (const r of a.routes || []) {
    if (inSubnet(dst, r.net, r.len) && (!best || r.len > best.len)) best = r.nh === null || r.nh === undefined ? { nh: dst, onLink: true, len: r.len, route: r } : { nh: r.nh, onLink: false, len: r.len, route: r };
  }
  if (best) return best;
  if (a.gw === null || a.gw === undefined) return { error: 'no-route' };
  if (!inSubnet(a.gw, a.addr, a.len)) return { error: 'gateway-off-link' };
  return { nh: a.gw, onLink: false, len: 0 };
}

// ---------------------------------------------------------------- ACLs

export const PROTO_NUM = { icmp: 1, igmp: 2, ipinip: 4, tcp: 6, udp: 17, gre: 47, esp: 50, ahp: 51, eigrp: 88, ospf: 89, pim: 103 };

function portMatch(spec, port) {
  if (!spec) return true;
  if (port === undefined || port === null) return false;
  switch (spec.op) {
    case 'eq': return spec.ports.includes(port);
    case 'neq': return !spec.ports.includes(port);
    case 'lt': return port < spec.ports[0];
    case 'gt': return port > spec.ports[0];
    case 'range': return port >= spec.ports[0] && port <= spec.ports[1];
    default: return false;
  }
}

function addrMatch(spec, ip) {
  if (spec.any) return true;
  return wildcardMatch(ip, spec.addr, spec.wild);
}

// ICMP message names an ACE can use -> the packet icmpType values they match.
const ICMP_MATCH = { unreachable: ['net-unreachable', 'host-unreachable', 'port-unreachable'], 'time-exceeded': ['ttl-exceeded'], 'ttl-exceeded': ['ttl-exceeded'] };

export function aceMatches(acl, e, pkt) {
  if (e.remark) return false;
  if (acl.kind === 'standard') return addrMatch(e.src, pkt.src);
  if (e.proto !== 'ip' && PROTO_NUM[e.proto] !== PROTO_NUM[pkt.proto]) return false;
  if (!addrMatch(e.src, pkt.src) || !addrMatch(e.dst, pkt.dst)) return false;
  if (e.proto === 'tcp' || e.proto === 'udp') {
    if (!portMatch(e.sop, pkt.sport) || !portMatch(e.dop, pkt.dport)) return false;
  }
  // `established` matches only segments with ACK or RST set, i.e. not a connection-opening SYN.
  if (e.established && !(pkt.flags || []).some(f => f === 'ack' || f === 'rst')) return false;
  if (e.proto === 'icmp' && e.icmpType && !(ICMP_MATCH[e.icmpType] || [e.icmpType]).includes(pkt.icmpType)) return false;
  return true;
}

/**
 * Evaluate an ACL. An ACL that is referenced but not defined, or has no line yet, permits everything (IOS behaviour): the
 * implicit deny begins with its first line. Returns { permit, entry, implicit, empty, undefinedAcl }.
 */
export function evalAcl(d, name, pkt, record = true) {
  const acl = d.acls[name];
  if (!acl) return { permit: true, undefinedAcl: true };
  const entries = [...acl.entries].sort((a, b) => a.seq - b.seq);
  for (const e of entries) {
    if (aceMatches(acl, e, pkt)) {
      if (record) e.matches = (e.matches || 0) + 1;
      return { permit: e.action === 'permit', entry: e };
    }
  }
  if (!entries.some(e => !e.remark)) return { permit: true, empty: true };
  return { permit: false, implicit: true };
}

// ---------------------------------------------------------------- NAT (PAT / overload on interface)

/** Find a NAT rule that translates pkt leaving through egress (inside -> outside). */
export function natOutbound(d, ingress, egress, pkt) {
  if (!egress || (ingress && ingress.cfg.nat !== 'inside') || egress.cfg.nat !== 'outside') return null; // no ingress: the router's own packet
  for (const rule of d.nat) {
    if (rule.iface !== egress.name) continue;
    const r = evalAcl(d, rule.acl, { ...pkt }, false);
    if (rule.acl && d.acls[rule.acl] && r.permit && !r.empty) return { outside: egress.addr, rule };
  }
  return null;
}

export const ANY_IP = parseIp('0.0.0.0');

export function describeAddr(spec, fmt) {
  if (spec.any) return 'any';
  if (spec.wild === 0) return `host ${fmt(spec.addr)}`;
  return `${fmt(spec.addr)} ${fmt(spec.wild)}`;
}

export function isApipaAddr(ip) { return isApipa(ip); }
