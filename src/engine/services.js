// Application services: DHCP (server, relay, client), DNS (authoritative + forwarding, Windows cache), HTTP(S).
import { flushNeigh } from './neighbor.js';
import { accessSite, certificateProblem, protectedRoute } from './badges.js';
import { intakeResponse } from './intake.js';
import { BOARD, boardResponse } from './station-cloud.js';
import { AUDIO_PATH, audioResponse } from './platform-voices.js';
import { MARKET, marketResponse } from './market.js';
import { fmtIp, parseIp, inSubnet, isApipa } from './ipv4.js';
import { parseDhcpd, dhcpdRefusal, subnetOptions, isAuthoritative, networkKey } from './parsers/dhcpd.js';
import { parseZone, zoneLoadFailure } from './parsers/zone.js';
import { hostAddr, l3Ifaces, evalAcl } from './routing.js';
import { sendPacket, probe } from './trace.js';
import { macLinux, macCisco } from './model.js';
import { parseIp6, isGlobal6, LOOPBACK6 } from './ipv6.js';
import { hostAddr6, hostV6Enabled, v6Usable } from './net6.js';

// ------------------------------------------------------------------ DHCP server (ISC dhcpd 4.4 behaviour)

const inRanges = (sub, ip) => (sub.ranges || []).some(([a, b]) => ip >= a && ip <= b);
const subnetName = sub => `${fmtIp(sub.net)}/${sub.len}`;

export function dhcpdStart(eng, dev) {
  const svc = dev.services['isc-dhcp-server'];
  const text = dev.files[svc.conf] ?? '';
  const res = parseDhcpd(text, svc.conf);
  const lines = [];
  if (!res.ok) {
    svc.active = false;
    svc.failed = true;
    lines.push(...dhcpdRefusal(res));
    for (const l of lines) eng.journal(dev, 'dhcpd', l);
    eng.journal(dev, 'systemd', 'isc-dhcp-server.service: Main process exited, code=exited, status=1/FAILURE');
    eng.journal(dev, 'systemd', 'isc-dhcp-server.service: Failed with result \'exit-code\'.');
    return { ok: false, lines };
  }
  const a = hostAddr(eng, dev);
  const ifSub = a.addr !== null ? res.cfg.subnets.find(s => inSubnet(a.addr, s.net, s.len)) : null;
  if (!ifSub) {
    svc.active = false;
    svc.failed = true;
    lines.push(`No subnet declaration for ${dev.nic} (${a.addr !== null ? fmtIp(a.addr) : 'no IPv4 addresses'}).`);
    lines.push(`** Ignoring requests on ${dev.nic}.  If this is not what`, '   you want, please write a subnet declaration', '   in your dhcpd.conf file for the network segment', `   to which interface ${dev.nic} is attached. **`);
    lines.push('Not configured to listen on any interfaces!');
    for (const l of lines) eng.journal(dev, 'dhcpd', l);
    eng.journal(dev, 'systemd', 'isc-dhcp-server.service: Failed with result \'exit-code\'.');
    return { ok: false, lines };
  }
  svc.cfg = res.cfg;
  svc.active = true;
  svc.failed = false;
  svc.leases = svc.leases || {};
  eng.journal(dev, 'dhcpd', 'Internet Systems Consortium DHCP Server 4.4.3-P1');
  // Reading dhcpd.leases: a lease whose address is in no pool of the new configuration is dropped (mdb.c).
  for (const [mac, l] of Object.entries(svc.leases)) {
    if (res.cfg.subnets.some(s => inRanges(s, l.addr))) continue;
    eng.journal(dev, 'dhcpd', `lease ${fmtIp(l.addr)}: no subnet.`);
    delete svc.leases[mac];
  }
  eng.journal(dev, 'dhcpd', `Wrote ${Object.keys(svc.leases).length} leases to leases file.`);
  eng.journal(dev, 'dhcpd', `Listening on LPF/${dev.nic}/${macLinux(dev.ports[dev.nic].mac)}/${fmtIp(ifSub.net)}/${ifSub.len}`);
  eng.journal(dev, 'dhcpd', 'Server starting service.');
  return { ok: true, lines: [] };
}

export function dhcpdStop(eng, dev) {
  const svc = dev.services['isc-dhcp-server'];
  svc.active = false;
  svc.failed = false;
}

const live = (l, now) => l && (l.ends === undefined || l.ends > now);

function usedAddrs(svc, sub, exceptMac, now) {
  const used = new Set();
  for (const [mac, l] of Object.entries(svc.leases)) if (mac !== exceptMac && live(l, now) && inSubnet(l.addr, sub.net, sub.len)) used.add(l.addr);
  return used;
}

/** The subnet declaration a packet comes from: giaddr's subnet when relayed, else the subnet of the server's own interface. */
function packetSubnet(eng, server, cfg, giaddr) {
  const key = giaddr ?? hostAddr(eng, server).addr;
  return key === null ? null : cfg.subnets.find(s => inSubnet(key, s.net, s.len)) || null;
}

function leaseFor(eng, server, sub, addr) {
  const o = subnetOptions(server.services['isc-dhcp-server'].cfg, sub, addr);
  return { addr, len: sub.len, gw: o.routers[0] ?? null, dns: o.dns, domain: o.domain, leaseTime: o.leaseTime, t1: o.t1, t2: o.t2, server: hostAddr(eng, server).addr, serverDev: server.id };
}

/** Server-side DISCOVER handling. Returns { offer } or { refused } explaining the silence. */
function serverOffer(eng, server, mac, clientName, giaddr, viaLabel) {
  const svc = server.services['isc-dhcp-server'];
  const cfg = svc.cfg;
  const now = eng.s.t;
  const sub = packetSubnet(eng, server, cfg, giaddr);
  eng.journal(server, 'dhcpd', `DHCPDISCOVER from ${macLinux(mac)} via ${viaLabel}${sub ? '' : ': unknown network segment'}`);
  if (!sub) return { refused: 'unknown network segment' };
  const net = networkKey(sub);
  const sameNet = s => networkKey(s) === net;
  const fixed = cfg.hosts.find(h => h.mac === mac && h.fixed !== null && cfg.subnets.some(s => sameNet(s) && (h.fixedAll || [h.fixed]).some(ip => inSubnet(ip, s.net, s.len))));
  let addr = null;
  let from = sub;
  if (fixed) {
    addr = (fixed.fixedAll || [fixed.fixed]).find(ip => cfg.subnets.some(s => sameNet(s) && inSubnet(ip, s.net, s.len)));
    from = cfg.subnets.find(s => sameNet(s) && inSubnet(addr, s.net, s.len));
  } else {
    const prev = svc.leases[mac];
    const subs = cfg.subnets.filter(sameNet);
    const prevSub = prev && subs.find(s => inRanges(s, prev.addr));
    if (prevSub) { addr = prev.addr; from = prevSub; } else {
      outer: for (const s of subs) {
        const used = usedAddrs(svc, s, mac, now);
        for (const [x, y] of s.ranges) {
          for (let ip = x; ip <= y; ip++) if (!used.has(ip)) { addr = ip; from = s; break outer; }
        }
      }
    }
  }
  if (addr === null) {
    eng.journal(server, 'dhcpd', `DHCPDISCOVER from ${macLinux(mac)} via ${viaLabel}: network ${sub.shared ? cfg.scopes[sub.shared]?.name || subnetName(sub) : subnetName(sub)}: no free leases`);
    return { refused: 'no free leases', subnet: sub };
  }
  eng.journal(server, 'dhcpd', `DHCPOFFER on ${fmtIp(addr)} to ${macLinux(mac)} (${clientName}) via ${viaLabel}`);
  return { offer: { ...leaseFor(eng, server, from, addr), subnet: from } };
}

function commitLease(eng, server, mac, clientName, lease, viaLabel, sid) {
  const svc = server.services['isc-dhcp-server'];
  eng.journal(server, 'dhcpd', `DHCPREQUEST for ${fmtIp(lease.addr)}${sid !== undefined ? ` (${fmtIp(sid)})` : ''} from ${macLinux(mac)} (${clientName}) via ${viaLabel}`);
  eng.journal(server, 'dhcpd', `DHCPACK on ${fmtIp(lease.addr)} to ${macLinux(mac)} (${clientName}) via ${viaLabel}`);
  svc.leases[mac] = { addr: lease.addr, client: clientName, t: eng.s.t, ends: eng.s.t + lease.leaseTime };
}

/**
 * ISC dhcprequest() for a REQUEST that is not the reply to our own OFFER.
 * kind: 'init-reboot' (requested-IP option, ciaddr 0) | 'renewing' (unicast, ciaddr) | 'rebinding' (broadcast, ciaddr).
 * Returns { ack: lease } | { nak: reason } | { silent: reason } and writes dhcpd's journal lines.
 */
function serverRequest(eng, server, { mac, name, cip, kind, giaddr, via }) {
  const svc = server.services['isc-dhcp-server'];
  const cfg = svc.cfg;
  const now = eng.s.t;
  const csub = cfg.subnets.find(s => inSubnet(cip, s.net, s.len)) || null; // find_subnet(cip)
  // find_lease(): the client's own lease, a free pool address, or a host declaration.
  let lease = false;
  let ours = false;
  if (csub) {
    const host = cfg.hosts.find(h => h.mac === mac && h.fixed !== null);
    const owner = Object.entries(svc.leases).find(([m, l]) => m !== mac && l.addr === cip && live(l, now));
    if (host && (host.fixedAll || [host.fixed]).includes(cip)) lease = true;
    else if (host && (host.fixedAll || [host.fixed]).some(ip => inSubnet(ip, csub.net, csub.len))) ours = true; // "requested address is incorrect"
    else if (inRanges(csub, cip)) { ours = true; lease = !owner; }
  }
  const mine = svc.leases[mac];
  const hn = mine && mine.addr === cip ? ` (${mine.client})` : '';
  const msg = `DHCPREQUEST for ${fmtIp(cip)} from ${macLinux(mac)}${hn} via ${via}`;
  const nak = reason => {
    eng.journal(server, 'dhcpd', `${msg}: ${reason}.`);
    eng.journal(server, 'dhcpd', `DHCPNAK on ${fmtIp(cip)} to ${macLinux(mac)} via ${via}`);
    return { nak: reason };
  };
  // Network check: only possible for INIT-REBOOT (requested address) and relayed REBINDING packets.
  // A unicast RENEWING packet looks local, so dhcpd cannot tell it came from the wrong wire.
  const pnet = packetSubnet(eng, server, cfg, giaddr);
  if (!pnet || (kind === 'rebinding' && giaddr !== null) || kind === 'init-reboot') {
    if (!pnet) {
      if (csub && isAuthoritative(cfg, csub)) return nak('wrong network');
      eng.journal(server, 'dhcpd', `${msg}: ignored (${csub ? 'not authoritative' : 'unknown subnet'}).`);
      return { silent: csub ? 'not authoritative' : 'unknown subnet' };
    }
    if (!csub || networkKey(csub) !== networkKey(pnet)) {
      if (isAuthoritative(cfg, pnet)) return nak('wrong network');
      eng.journal(server, 'dhcpd', `${msg}: ignored (not authoritative).`);
      return { silent: 'not authoritative' };
    }
  }
  if (!lease && ours) {
    eng.journal(server, 'dhcpd', `${msg}: lease ${fmtIp(cip)} unavailable.`);
    eng.journal(server, 'dhcpd', `DHCPNAK on ${fmtIp(cip)} to ${macLinux(mac)} via ${via}`);
    return { nak: 'lease unavailable' };
  }
  if (!lease) {
    eng.journal(server, 'dhcpd', `${msg}: unknown lease ${fmtIp(cip)}.`);
    return { silent: 'unknown lease' };
  }
  const l = leaseFor(eng, server, csub, cip);
  eng.journal(server, 'dhcpd', msg);
  eng.journal(server, 'dhcpd', `DHCPACK on ${fmtIp(cip)} to ${macLinux(mac)} (${name}) via ${via}`);
  svc.leases[mac] = { addr: cip, client: name, t: now, ends: now + l.leaseTime };
  return { ack: l };
}

// A consumer "travel router" runs dnsmasq with dhcp-authoritative (the OpenWrt default).
function rogueOffer(eng, rogue, mac) {
  const r = rogue.services['rogue-dhcp'];
  r.next = r.next ?? r.first;
  const lease = r.leases?.[mac];
  const addr = lease ?? r.next++;
  r.leases = r.leases || {};
  r.leases[mac] = addr;
  return { addr, len: r.len, gw: r.gw, dns: r.dns, domain: r.domain ?? null, leaseTime: 43200, server: hostAddr(eng, rogue).addr, serverDev: rogue.id, rogue: true };
}

function rogueRequest(eng, rogue, mac, cip) {
  const r = rogue.services['rogue-dhcp'];
  if (r.leases?.[mac] === cip) return { ack: { addr: cip, len: r.len, gw: r.gw, dns: r.dns, domain: r.domain ?? null, leaseTime: 43200, server: hostAddr(eng, rogue).addr, serverDev: rogue.id, rogue: true } };
  return { nak: 'not in its lease table' };
}

/**
 * Find DHCP servers a broadcast from (devId, port) can reach. srcIp is the packet's IP source (0.0.0.0 for DISCOVER and
 * INIT-REBOOT, the client's address when REBINDING): an inbound ACL on the relay interface filters the broadcast
 * before the helper forwards it. Each candidate: { kind:'direct'|'relay'|'rogue', server, giaddr, relay?, relayIf?, pathLen }
 */
function dhcpCandidates(eng, client, port, srcIp = 0) {
  const fl = eng.flood(client.id, port, null);
  const out = [];
  const drops = [];
  for (const ep of fl.endpoints) {
    const d = eng.s.devices[ep.dev];
    if (d.kind === 'host') {
      const svc = d.services['isc-dhcp-server'];
      if (svc?.active) out.push({ kind: 'direct', server: d, giaddr: null, pathLen: ep.path.length, ep });
      if (d.services['rogue-dhcp']?.active) out.push({ kind: 'rogue', server: d, giaddr: null, pathLen: ep.path.length, ep });
    } else if (d.kind === 'router') {
      const ifc = l3Ifaces(eng, d).find(i => i.name === ep.l3if);
      if (!ifc || !ifc.up || !ifc.cfg.helpers?.length) continue;
      if (ifc.cfg.aclIn) {
        const r = evalAcl(d, ifc.cfg.aclIn, { src: srcIp, dst: 0xffffffff, proto: 'udp', sport: 68, dport: 67 }, false);
        if (!r.permit) { drops.push(`${d.hostname} ${ifc.name}: DHCP broadcast denied by inbound ACL ${ifc.cfg.aclIn} before the relay could forward it`); continue; }
      }
      // A snooping switch adds option 82 but leaves giaddr 0; an IOS relay drops that on an untrusted interface.
      const o82 = option82Inserter(eng, ep.path);
      if (o82 && !d.relayTrustAll && !ifc.cfg.relayTrust) {
        drops.push(`${d.hostname} ${ifc.name}: relay dropped the request: option 82 (inserted by DHCP snooping on ${o82.hostname}) with giaddr 0.0.0.0 on an interface not trusted for relay information`);
        continue;
      }
      for (const helper of ifc.cfg.helpers) {
        // Relay -> server (unicast from giaddr), then server -> relay.
        const there = sendPacket(eng, { from: d.id, srcIp: ifc.addr, dst: helper, proto: 'udp', sport: 67, dport: 67 });
        if (there.outcome !== 'delivered') { drops.push(`${d.hostname}: relay to ${fmtIp(helper)} failed (${there.reason || there.outcome})`); continue; }
        const srv = eng.s.devices[there.at];
        const svc = srv.services?.['isc-dhcp-server'];
        if (!svc?.active) { drops.push(`${srv.hostname}: no DHCP server listening on UDP 67`); continue; }
        const back = sendPacket(eng, { from: srv.id, dst: ifc.addr, proto: 'udp', sport: 67, dport: 67 });
        if (!(back.outcome === 'delivered' && back.at === d.id)) { drops.push(`${srv.hostname}: reply to relay ${fmtIp(ifc.addr)} lost (${back.reason || back.outcome})`); continue; }
        out.push({ kind: 'relay', server: srv, giaddr: ifc.addr, relay: d, relayIf: ifc, pathLen: ep.path.length + 10, ep, relayPath: there.hops });
      }
    }
  }
  // Ordering: on-segment servers answer before relayed ones; shorter paths first; then by name for determinism.
  out.sort((x, y) => (x.pathLen - y.pathLen) || x.server.id.localeCompare(y.server.id));
  return { candidates: out, drops, flood: fl };
}

/** The snooping switch (if any) that inserted option 82 into a client broadcast along this path. */
function option82Inserter(eng, path) {
  for (const h of path) {
    const sw = eng.s.devices[h.to.dev];
    if (sw.kind !== 'switch' || !sw.snoop.enabled || sw.snoop.opt82 === false || !sw.snoop.vlans.includes(h.vlan)) continue;
    if (!sw.ports[h.to.port].snoopTrust) return sw;
  }
  return null;
}

/** Does a broadcast server->client DHCP message (via relay or on-segment) reach the client (DHCP snooping, STP)? */
function offerReaches(eng, cand, client, clientPort) {
  let fl;
  if (cand.kind === 'relay') fl = eng.flood(cand.relay.id, cand.relayIf.port, cand.relayIf.tag, { serverMsg: true });
  else fl = eng.flood(cand.server.id, cand.server.nic, null, { serverMsg: true });
  const ok = fl.endpoints.some(ep => ep.dev === client.id && ep.port === clientPort);
  const snoop = fl.drops.filter(d => d.snoop);
  return { ok, snoop, path: fl.endpoints.find(ep => ep.dev === client.id)?.path || [] };
}

/** DHCP snooping on a unicast server->client message: dropped where it enters a switch on an untrusted port. */
function unicastSnoopDrop(eng, hops) {
  let source;
  for (const h of hops) {
    if (h.kind !== 'l2') continue;
    const from = eng.s.devices[h.from.dev];
    if (from.kind !== 'switch') source = from.ports[h.from.port].mac;
    const sw = eng.s.devices[h.to.dev];
    if (sw.kind !== 'switch' || !sw.snoop.enabled || !sw.snoop.vlans.includes(h.vlan)) continue;
    if (!sw.ports[h.to.port].snoopTrust) return { dev: sw.id, port: h.to.port, vlan: h.vlan, source };
  }
  return null;
}

function apipaFor(d) {
  // Deterministic per-device link-local address (Windows picks pseudo-randomly; we seed by device index).
  const x = 1 + ((d.index * 37) % 254);
  const y = 1 + ((d.index * 101) % 254);
  return parseIp(`169.254.${x}.${y}`);
}

/** RFC 2131 timers of a lease: T1 (default 0.5), T2 (default 0.875) and expiry, as absolute simulation times. */
export function leaseTimes(l) {
  const lt = l.leaseTime || 43200;
  return { t1: l.obtained + (l.t1 ?? lt * 0.5), t2: l.obtained + (l.t2 ?? lt * 0.875), expires: l.obtained + lt };
}

/**
 * Run one DHCP client exchange for a host (or one fleet member: opts.mac, opts.name, opts.current = member lease).
 * mode (RFC 2131 client states):
 *  'discover' INIT: broadcast DISCOVER -> OFFER -> REQUEST -> ACK (DORA).
 *  'reboot'   INIT-REBOOT (start-up or link up with a remembered lease): broadcast REQUEST with the requested-IP
 *             option. ACK keeps the address, NAK restarts DORA. No answer: a Windows client pings the lease's default
 *             gateway and keeps the lease if it answers, otherwise falls back to APIPA; dhclient-style clients
 *             (fleet devices, Linux) fall back to DISCOVER.
 *  'renew'    RENEWING (T1, or ipconfig /renew with a lease): REQUEST unicast to the server identifier from the
 *             current address (ciaddr), routed through the client's own gateway. No answer: the client keeps its
 *             unexpired lease. NAK: back to INIT.
 *  'rebind'   REBINDING (T2): the same REQUEST broadcast; relays forward it. NAK: back to INIT.
 * Returns { ok, lease, frames, error, nak, keepLease, rogue, snoopDrops, notes, mode }
 */
export function dhcpClient(eng, client, opts = {}) {
  const mac = opts.mac ?? client.ports[client.nic].mac;
  const name = opts.name ?? client.hostname;
  const port = client.nic;
  const frames = [];
  const notes = [];
  const xid = '0x' + ((eng.rand() * 0xffffffff) >>> 0).toString(16).padStart(8, '0');
  const frame = (src, dst, info, extra = {}) => frames.push({ t: eng.s.t, src, dst, proto: 'DHCP', info: `${info} - Transaction ID ${xid}`, ...extra });
  if (!eng.portUp(client.id, port)) return { ok: false, error: 'media', frames, notes };
  const current = opts.current !== undefined ? opts.current : client.lease;
  let mode = opts.mode ?? 'reboot';
  if (!current || eng.s.t >= leaseTimes(current).expires) mode = 'discover';
  const fallbackDora = client.kind === 'fleet' || client.os !== 'windows';
  const done = (r) => ({ frames, notes, mode, ...r });

  if (mode === 'renew') {
    // RENEWING: unicast to the server that issued the lease, from the leased address.
    frame(fmtIp(current.addr), fmtIp(current.server), `DHCP Request (renewing ${fmtIp(current.addr)})`);
    const there = sendPacket(eng, { from: client.id, member: client.kind === 'fleet' ? current : undefined, dst: current.server, proto: 'udp', sport: 68, dport: 67 });
    if (there.outcome !== 'delivered') {
      notes.push(`the renewal is a unicast from ${fmtIp(current.addr)} to the DHCP server ${fmtIp(current.server)}; it never arrived (${there.reason || there.outcome}${there.nh !== undefined ? `, next hop ${fmtIp(there.nh)}` : ''})`);
      return done({ ok: false, error: 'timeout', keepLease: true });
    }
    const srv = eng.s.devices[there.at];
    const isc = srv.services?.['isc-dhcp-server'];
    let ans;
    if (isc?.active) ans = serverRequest(eng, srv, { mac, name, cip: current.addr, kind: 'renewing', giaddr: null, via: srv.nic });
    else if (srv.services?.['rogue-dhcp']?.active) ans = rogueRequest(eng, srv, mac, current.addr);
    else {
      // nothing is listening on UDP 67, and the server's kernel says so, unless a filter keeps it from answering
      const no = client.kind !== 'fleet' && there.service === 'udp-closed' ? sendPacket(eng, { from: srv.id, dst: current.addr, proto: 'icmp', icmpType: 'port-unreachable' }) : null;
      const said = no?.outcome === 'delivered' && no.at === client.id;
      if (said) frames.push({ t: eng.s.t, src: fmtIp(current.server), dst: fmtIp(current.addr), proto: 'ICMP', info: 'Destination unreachable (Port unreachable)' });
      notes.push(`${srv.hostname} has nothing listening on UDP 67${said ? ' (it answers with ICMP port unreachable)' : ''}`);
      return done({ ok: false, error: 'timeout', keepLease: true });
    }
    if (ans.silent) { notes.push(`${srv.hostname} ignored the renewal (${ans.silent})`); return done({ ok: false, error: 'timeout', keepLease: true }); }
    const back = sendPacket(eng, { from: srv.id, dst: current.addr, proto: 'udp', sport: 67, dport: 68 });
    const snoop = back.outcome === 'delivered' ? unicastSnoopDrop(eng, back.hops) : null;
    if (back.outcome !== 'delivered' || back.at !== client.id || snoop) {
      if (snoop) {
        eng.syslog(eng.s.devices[snoop.dev], '%DHCP_SNOOPING-5-DHCP_SNOOPING_UNTRUSTED_PORT', `DHCP_SNOOPING drop message on untrusted port, message type: ${ans.ack ? 'DHCPACK' : 'DHCPNAK'}, MAC sa: ${snoop.source ? macCisco(snoop.source) : macCiscoOf(srv)}`);
        notes.push(`${srv.hostname}'s reply was dropped by DHCP snooping on ${eng.s.devices[snoop.dev].hostname} ${snoop.port}`);
      } else notes.push(`${srv.hostname}'s reply to ${fmtIp(current.addr)} was lost (${back.reason || back.outcome})`);
      return done({ ok: false, error: 'timeout', keepLease: true });
    }
    if (ans.ack) {
      frame(fmtIp(ans.ack.server), fmtIp(current.addr), 'DHCP ACK');
      return done({ ok: true, lease: { ...ans.ack, obtained: eng.s.t }, renewed: true, via: 'unicast', rogue: !!ans.ack.rogue });
    }
    frame(fmtIp(hostAddr(eng, srv).addr), fmtIp(current.addr), 'DHCP NAK');
    notes.push(`${srv.hostname} refused ${fmtIp(current.addr)} (NAK): the client starts over with DISCOVER`);
    return dora(true);
  }

  const srcIp = mode === 'rebind' ? current.addr : 0;
  const { candidates, drops } = dhcpCandidates(eng, client, port, srcIp);
  notes.push(...drops);

  if (mode === 'reboot' || mode === 'rebind') {
    // INIT-REBOOT / REBINDING: broadcast REQUEST; the first server whose answer reaches the client decides.
    frame(mode === 'rebind' ? fmtIp(current.addr) : '0.0.0.0', '255.255.255.255', mode === 'rebind' ? `DHCP Request (rebinding ${fmtIp(current.addr)})` : `DHCP Request (requested ${fmtIp(current.addr)})`);
    let answer = null;
    for (const c of candidates) {
      const via = c.giaddr !== null ? fmtIp(c.giaddr) : c.server.nic;
      const ans = c.kind === 'rogue' ? rogueRequest(eng, c.server, mac, current.addr)
        : serverRequest(eng, c.server, { mac, name, cip: current.addr, kind: mode === 'rebind' ? 'rebinding' : 'init-reboot', giaddr: c.giaddr, via });
      if (ans.silent) { notes.push(`${c.server.hostname} did not answer (${ans.silent})`); continue; }
      const reach = offerReaches(eng, c, client, port);
      if (!reach.ok) {
        for (const d of reach.snoop) eng.syslog(eng.s.devices[d.dev], '%DHCP_SNOOPING-5-DHCP_SNOOPING_UNTRUSTED_PORT', `DHCP_SNOOPING drop message on untrusted port, message type: ${ans.ack ? 'DHCPACK' : 'DHCPNAK'}, MAC sa: ${offerMac(c)}`);
        notes.push(`${ans.ack ? 'ACK' : 'NAK'} from ${c.server.hostname} did not reach ${name}${reach.snoop.length ? ' (dropped by DHCP snooping)' : ''}`);
        continue;
      }
      answer = { c, ans };
      break;
    }
    if (answer?.ans.ack) {
      const l = answer.ans.ack;
      frame(fmtIp(answer.c.kind === 'relay' ? answer.c.giaddr : l.server), fmtIp(current.addr), 'DHCP ACK');
      return done({ ok: true, lease: { ...l, obtained: eng.s.t }, renewed: true, via: answer.c.kind, rogue: answer.c.kind === 'rogue' });
    }
    if (answer?.ans.nak) {
      frame(fmtIp(answer.c.kind === 'relay' ? answer.c.giaddr : hostAddr(eng, answer.c.server).addr), '255.255.255.255', 'DHCP NAK');
      notes.push(`${answer.c.server.hostname} refused ${fmtIp(current.addr)}: ${answer.c.kind === 'rogue' ? 'not an address it handed out' : answer.ans.nak} (NAK)`);
      return dora(true);
    }
    // Nobody answered.
    if (mode === 'rebind') return done({ ok: false, error: 'timeout', keepLease: true });
    if (fallbackDora) {
      // dhclient gives up on INIT-REBOOT after its reboot timeout and sends DISCOVER; with no offer either, it goes
      // back to the recorded lease while that is unexpired.
      const r = dora(false);
      return r.ok ? r : { ...r, keepLease: true };
    }
    // Windows: ping the default gateway listed in the lease; if it answers, assume the same network and keep the lease.
    const gw = current.gw;
    const p = gw !== null && gw !== undefined ? probe(eng, { from: client.id, dst: gw, proto: 'icmp' }) : null;
    if (p && p.status === 'ok' && p.kind === 'reply') {
      notes.push(`no DHCP server answered; the default gateway ${fmtIp(gw)} answered a ping, so Windows keeps its unexpired lease`);
      return done({ ok: false, error: 'timeout', keepLease: true, gatewayAnswered: true });
    }
    notes.push(`no DHCP server answered and the lease's default gateway ${gw !== null && gw !== undefined ? fmtIp(gw) : '(none)'} did not answer a ping: Windows assumes it moved to a network without DHCP, uses APIPA and retries every 5 minutes`);
    return done({ ok: false, error: 'timeout' });
  }
  return dora(false);

  function dora(afterNak) {
    frame('0.0.0.0', '255.255.255.255', 'DHCP Discover');
    const cands = mode === 'discover' ? { candidates, drops: [] } : dhcpCandidates(eng, client, port, 0);
    for (const d of cands.drops) if (!notes.includes(d)) notes.push(d);
    const snoopDrops = [];
    // A monitored discovery collects all replies before selection. The
    // bench client still accepts the first reachable offer. Keep dropped
    // frames on the ingress tap only, never in the client's frame list.
    const arrivals = [];
    let selected;
    for (const c of cands.candidates) {
      let offer;
      if (c.kind === 'rogue') offer = rogueOffer(eng, c.server, mac);
      else {
        const via = c.giaddr !== null ? fmtIp(c.giaddr) : c.server.nic;
        const r = serverOffer(eng, c.server, mac, name, c.giaddr, via);
        if (!r.offer) { notes.push(`${c.server.hostname}: ${r.refused}`); continue; }
        offer = r.offer;
      }
      const reach = offerReaches(eng, c, client, port);
      const from = c.kind === 'relay' ? fmtIp(c.giaddr) : fmtIp(hostAddr(eng, c.server).addr);
      const detail = opts.watchOffers ? {
        source:c.kind === 'relay' ? c.relay.id : c.server.id,
        mac:offerMac(c),
        serverIP:fmtIp(offer.server),address:fmtIp(offer.addr),gateway:offer.gw == null?null:fmtIp(offer.gw),
      } : {};
      if (opts.watchOffers) arrivals.push({...detail,from,reached:reach.ok,filtered:!!reach.snoop.length});
      if (!reach.ok) {
        for (const d of reach.snoop) {
          snoopDrops.push(d);
          eng.syslog(eng.s.devices[d.dev], '%DHCP_SNOOPING-5-DHCP_SNOOPING_UNTRUSTED_PORT', `DHCP_SNOOPING drop message on untrusted port, message type: DHCPOFFER, MAC sa: ${offerMac(c)}`);
        }
        notes.push(`offer from ${c.server.hostname} did not reach ${name}${reach.snoop.length ? ' (dropped by DHCP snooping)' : ''}`);
        continue;
      }
      frame(from, fmtIp(offer.addr), `DHCP Offer (${fmtIp(offer.addr)})`, { server: c.server.id, ...detail });
      selected ??= {c,offer,from,detail};
      if (!opts.watchOffers) break;
    }
    const tap = opts.watchOffers ? {arrivals,xid} : {};
    if (selected) {
      const {c,offer,from,detail}=selected;
      frame('0.0.0.0', '255.255.255.255', `DHCP Request (${fmtIp(offer.addr)})`, opts.watchOffers ? {serverIP:detail.serverIP,address:detail.address} : {});
      if (c.kind !== 'rogue') commitLease(eng, c.server, mac, name, offer, c.giaddr !== null ? fmtIp(c.giaddr) : c.server.nic, offer.server);
      frame(from, fmtIp(offer.addr), 'DHCP ACK',detail);
      const { subnet, ...lease } = offer;
      return done({ ok: true, lease: { ...lease, obtained: eng.s.t }, rogue: c.kind === 'rogue', via: c.kind, snoopDrops, nak: afterNak || undefined, ...tap });
    }
    return done({ ok: false, error: 'timeout', snoopDrops, nak: afterNak || undefined, ...tap });
  }
}

function offerMac(c) {
  return c.kind === 'relay' ? macCisco(c.relay.ports[c.relayIf.port].mac) : macCiscoOf(c.server);
}

function macCiscoOf(srv) {
  return macCisco(srv.ports[srv.nic].mac);
}

/**
 * Side-effect-free DHCP exchange (for goal checks): what would this client get if it ran DORA now?
 */
export function dhcpDryRun(eng, client, opts = {}) {
  const saved = [];
  for (const d of Object.values(eng.s.devices)) {
    if (d.services?.['isc-dhcp-server']) saved.push([d.services['isc-dhcp-server'], 'leases', JSON.stringify(d.services['isc-dhcp-server'].leases || {})]);
    if (d.services?.['rogue-dhcp']) saved.push([d.services['rogue-dhcp'], 'leases', JSON.stringify(d.services['rogue-dhcp'].leases || {})], [d.services['rogue-dhcp'], 'next', JSON.stringify(d.services['rogue-dhcp'].next ?? null)]);
  }
  const j = eng.journal;
  const sl = eng.syslog;
  const rng = eng.s.rngState;
  eng.journal = () => {};
  eng.syslog = () => {};
  try {
    return dhcpClient(eng, client, { mode: 'discover', current: null, ...opts });
  } finally {
    eng.journal = j;
    eng.syslog = sl;
    eng.s.rngState = rng;
    for (const [obj, key, val] of saved) obj[key] = JSON.parse(val);
  }
}

/** Apply a client exchange result to a host the way Windows/Linux clients do. */
export function applyDhcpResult(eng, client, res) {
  if (res.ok) {
    const moved = !client.lease || client.lease.addr !== res.lease.addr;
    client.lease = res.lease;
    client.released = false;
    client.apipa = null;
    if (moved) { client.dnsCache = {}; flushNeigh(client); }
  } else if (!res.keepLease) {
    client.lease = null;
    client.released = false; // "renew" switched the client back on: it goes on asking, although this try failed
    if (res.error !== 'media' && client.os === 'windows') client.apipa = apipaFor(client);
    if (res.error !== 'media' && client.os === 'linux') client.apipa = null;
  }
  client.nextDhcpRetry = eng.s.t + 300;
  eng.changed('dhcp-client');
}

export function dhcpRelease(eng, client) {
  const lease = client.lease;
  let delivered = false;
  if (lease) {
    // DHCPRELEASE is a unicast to the server identifier; no reply, so the client drops its address either way.
    const pr = sendPacket(eng, { from: client.id, dst: lease.server, proto: 'udp', sport: 68, dport: 67 });
    const srv = pr.outcome === 'delivered' ? eng.s.devices[pr.at] : null;
    const svc = srv?.services?.['isc-dhcp-server'];
    if (svc?.active) {
      const mac = client.ports[client.nic].mac;
      const found = svc.leases[mac]?.addr === lease.addr;
      if (found) delete svc.leases[mac];
      eng.journal(srv, 'dhcpd', `DHCPRELEASE of ${fmtIp(lease.addr)} from ${macLinux(mac)} (${client.hostname}) via ${srv.nic} (${found ? '' : 'not '}found)`);
      delivered = true;
    }
  }
  client.lease = null;
  client.released = true;
  flushNeigh(client);
  client.apipa = null;
  eng.changed('dhcp-release');
  return { delivered };
}

/**
 * Lease timers of a DHCP host (RFC 2131 4.4.5): at T1 a unicast renewal to the server, retried after half the time
 * left to T2 (at least 60 s); from T2 broadcast rebinding, retried after half the time left on the lease; at expiry the
 * address is dropped and the client starts over (INIT). Returns true if the client's configuration changed.
 */
export function dhcpHostTick(eng, d) {
  const l = d.lease;
  if (!l) return false;
  const now = eng.s.t;
  const { t1, t2, expires } = leaseTimes(l);
  if (now < t1 || now < (l.retryAt ?? 0)) return false;
  if (now >= expires) {
    d.lease = null;
    const res = dhcpClient(eng, d, { mode: 'discover', current: null });
    applyDhcpResult(eng, d, res);
    return true;
  }
  const mode = now >= t2 ? 'rebind' : 'renew';
  const res = dhcpClient(eng, d, { mode });
  if (res.ok || !res.keepLease) { applyDhcpResult(eng, d, res); return true; }
  l.retryAt = mode === 'renew' ? Math.min(t2, now + Math.max(60, (t2 - now) / 2)) : Math.min(expires, now + Math.max(60, (expires - now) / 2));
  return false;
}

/**
 * Fleet devices (e.g. 50 cameras) behave like many dhclient-style DHCP clients behind one access port.
 * Members without a lease run DORA. Leased members follow the RFC 2131 timers (unicast renewal at T1, broadcast
 * rebinding at T2, DORA after expiry). opts.all = the link just came up (port switched off and on, cable re-patched): every
 * leased member re-confirms its address with INIT-REBOOT, which is when a changed scope NAKs it.
 */
export function fleetDhcp(eng, fleet, opts = {}) {
  const before = JSON.stringify(fleet.leases.map(m => m.addr));
  const kept = [];
  const now = eng.s.t;
  for (const m of fleet.leases) {
    const call = (mode, current) => dhcpClient(eng, fleet, { mac: m.mac, name: `${fleet.hostname}-${m.n}`, current, mode });
    let res = null;
    if (opts.all) res = call('reboot', m);
    else {
      const { t1, t2, expires } = leaseTimes(m);
      if (now >= expires) { res = call('discover', null); }
      else if (now >= t1 && now >= (m.retryAt ?? 0)) {
        const mode = now >= t2 ? 'rebind' : 'renew';
        res = call(mode, m);
        if (!res.ok && res.keepLease) {
          m.retryAt = mode === 'renew' ? Math.min(t2, now + Math.max(60, (t2 - now) / 2)) : Math.min(expires, now + Math.max(60, (expires - now) / 2));
        }
      }
    }
    if (!res) kept.push(m);
    else if (res.ok) kept.push({ mac: m.mac, n: m.n, ...res.lease });
    else if (res.keepLease) kept.push(m);
  }
  fleet.leases = kept;
  const have = new Set(kept.map(m => m.mac));
  for (let n = 1; n <= fleet.count; n++) {
    const mac = (parseInt(fleet.mac, 16) + 0x1000 + n).toString(16).padStart(12, '0');
    if (have.has(mac)) continue;
    const res = dhcpClient(eng, fleet, { mac, name: `${fleet.hostname}-${n}`, current: null, mode: 'discover' });
    if (!res.ok) break; // pool exhausted or no server: remaining members fail the same way
    fleet.leases.push({ ...res.lease, mac, n });
  }
  fleet.leases.sort((a, b) => a.n - b.n);
  if (JSON.stringify(fleet.leases.map(m => m.addr)) !== before) eng.changed('fleet-dhcp');
  return fleet.leases.length;
}

// ------------------------------------------------------------------ DNS

/**
 * Load named's primary zones and log what named logs. `reload`: a zone that fails to load keeps its previous copy, and
 * a file that did not change is passed over without a word. `zone`: this zone only.
 */
export function namedLoad(eng, dev, { reload = false, zone = null } = {}) {
  const svc = dev.services.named;
  const say = t => eng.journal(dev, 'named', t);
  const before = reload ? svc.loaded || {} : {};
  const loaded = { ...before };
  const errors = [];
  for (const z of svc.zones) {
    if (zone && z.zone !== zone) continue;
    const text = dev.files[z.file] ?? '';
    const old = before[z.zone];
    if (old && old.source === text) continue;
    const res = parseZone(text, z.zone, z.file, { strict: true }); // named refuses names named-checkzone only warns about
    res.log.forEach(say);
    if (!res.ok) {
      zoneLoadFailure(res).forEach(say);
      errors.push(...(res.errors.length ? res.errors : [res.why]));
      continue;
    }
    // Secondary servers copy a zone only when its serial number has gone up.
    if (old && res.serial === old.serial) say(`zone ${z.zone}/IN: zone serial (${res.serial}) unchanged. zone may fail to transfer to secondaries.`);
    else if (old && ((res.serial - old.serial) | 0) < 0) say(`zone ${z.zone}/IN: zone serial (${res.serial}/${old.serial}) has gone backwards`);
    say(`zone ${z.zone}/IN: loaded serial ${res.serial}`);
    const { log, why, ...kept } = res;
    loaded[z.zone] = { ...kept, source: text };
  }
  svc.loaded = loaded;
  return { ok: errors.length === 0, errors };
}

/**
 * `rndc reload [zone]` and `rndc reconfig`; `systemctl reload named` runs the first. "reloading zones succeeded" and "all
 * zones loaded" come even when a zone was refused: they mean that named is done, not that every file was good.
 * `reconfig` reads only the configuration and new zones. (Left out: what named logs about its ports, keys and about 100
 * automatic empty zones.)
 */
export function namedReload(eng, dev, word = 'reload', zone = null) {
  const say = t => eng.journal(dev, 'named', t);
  say(`received control channel command '${word}${zone ? ` ${zone}` : ''}'`);
  if (!zone) {
    say("loading configuration from '/etc/bind/named.conf'");
    say('reloading configuration succeeded');
    say(word === 'reload' ? 'reloading zones succeeded' : 'scheduled loading new zones');
  }
  const res = word === 'reload' ? namedLoad(eng, dev, { reload: true, zone }) : { ok: true, errors: [] };
  if (!zone) {
    say(word === 'reload' ? 'all zones loaded' : 'any newly configured zones are now loaded');
    say('running');
  }
  return res;
}

/** Reverse name of an address: 10.42.10.20 -> 20.10.42.10.in-addr.arpa, IPv6 as 32 nibbles under ip6.arpa. */
export function reverseName(addr) {
  if (typeof addr === 'string') return `${[...addr].reverse().join('.')}.ip6.arpa`;
  return `${fmtIp(addr).split('.').reverse().join('.')}.in-addr.arpa`;
}

// Reverse zones BIND answers from built-in empty zones, so that lookups for private and documentation addresses never
// leave the server (named "automatic empty zone"; the subset that covers every address used here).
const EMPTY_ZONES = ['10.in-addr.arpa', '168.192.in-addr.arpa', '254.169.in-addr.arpa', '127.in-addr.arpa', '100.51.198.in-addr.arpa', '113.0.203.in-addr.arpa', '8.b.d.0.1.0.0.2.ip6.arpa', ...['8', '9', 'a', 'b'].map(x => `${x}.e.f.ip6.arpa`)];

/** Most specific zone this server is configured as primary for (loaded or not). */
function zoneFor(svc, qname) {
  let best = null;
  for (const { zone: z } of svc.zones || []) {
    if ((qname === z || qname.endsWith('.' + z)) && (!best || z.length > best.length)) best = z;
  }
  return best;
}

const rr = (name, r) => ({ name, type: r.type, ttl: r.ttl, addr: r.addr, addr6: r.addr6, target: r.target, pref: r.pref, text: r.text, ...(r.type === 'SOA' ? { soa: { mname: r.mname, rname: r.rname, serial: r.serial, refresh: r.refresh, retry: r.retry, expire: r.expire, minimum: r.minimum } } : {}) });

/**
 * Answer a query at a server device. Returns { rcode, answers:[{name,type,ttl,addr|addr6|target|text|soa}], aa,
 * authority } where authority is the zone's SOA record that comes with an authoritative "no".
 * Assumes the query packet already reached the server. `record`: see Engine.probe().
 */
export function serverAnswer(eng, server, qname, qtype = 'A', depth = 0, record = false) {
  qname = qname.toLowerCase().replace(/\.$/, '');
  if (server.services['public-dns']?.active) {
    const rec = eng.s.internet.names[qname];
    const rec6 = eng.s.internet.names6?.[qname]; // ---- ipv6: AAAA records
    const ttl = eng.s.internet.ttl?.[qname] ?? 300;
    if (!rec && !rec6) return { rcode: 'NXDOMAIN', answers: [], aa: false };
    if (qtype === 'AAAA') return { rcode: 'NOERROR', answers: rec6 ? [{ name: qname, type: 'AAAA', ttl, addr6: parseIp6(rec6) }] : [], aa: false };
    if (!rec || qtype !== 'A') return { rcode: 'NOERROR', answers: [], aa: false }; // the name exists, but not with this type (NODATA)
    return { rcode: 'NOERROR', answers: [{ name: qname, type: 'A', ttl, addr: parseIp(rec) }], aa: false };
  }
  const svc = server.services.named;
  if (!svc?.active) return { rcode: 'NOSERVICE', answers: [] };
  const z = zoneFor(svc, qname);
  if (z && !svc.loaded?.[z]) return { rcode: 'SERVFAIL', answers: [], aa: false };
  if (!z && svc.recursion) {
    const empty = EMPTY_ZONES.find(e => qname === e || qname.endsWith(`.${e}`));
    if (empty) {
      const own = empty.toUpperCase();
      return { rcode: 'NXDOMAIN', answers: [], aa: true, authority: { name: own, type: 'SOA', ttl: 86400, soa: { mname: own, rname: '', serial: 0, refresh: 28800, retry: 7200, expire: 604800, minimum: 86400 } } };
    }
  }
  if (z) {
    const soaRec = svc.loaded[z].soa;
    const authority = soaRec ? rr(z, { ...soaRec, ttl: Math.min(soaRec.ttl ?? soaRec.minimum, soaRec.minimum) }) : null;
    const recs = svc.loaded[z].records;
    const answers = [];
    let name = qname;
    for (let hop = 0; hop < 8; hop++) {
      const here = recs.filter(r => r.name === name);
      if (!here.length) return answers.length ? { rcode: 'NOERROR', answers, aa: true } : { rcode: 'NXDOMAIN', answers: [], aa: true, authority };
      const cname = here.find(r => r.type === 'CNAME');
      if (cname && qtype !== 'CNAME' && qtype !== 'ANY') {
        answers.push({ name, type: 'CNAME', ttl: cname.ttl, target: cname.target });
        name = cname.target;
        if (zoneFor(svc, name) !== z) break;
        continue;
      }
      for (const r of here.filter(r => r.type === qtype || qtype === 'ANY')) answers.push(rr(name, r));
      return { rcode: 'NOERROR', answers, aa: true, ...(answers.length ? {} : { authority }) };
    }
    if (answers.length && depth < 3) {
      const last = answers[answers.length - 1];
      const rest = serverAnswer(eng, server, last.target, qtype, depth + 1, record);
      return { ...rest, answers: [...answers, ...rest.answers], aa: false };
    }
    return { rcode: 'NOERROR', answers, aa: true };
  }
  if (!svc.recursion) return { rcode: 'REFUSED', answers: [] };
  for (const fwd of svc.forwarders || []) {
    const p = eng.probe({ from: server.id, dst: fwd, proto: 'udp', dport: 53, sport: 33000 + (depth * 7), record: record && 'app' });
    if (p.status !== 'ok' || p.kind !== 'udp-reply') continue; // named logs nothing about it at its default level
    const target = eng.s.devices[p.fwd.at];
    const r = serverAnswer(eng, target, qname, qtype, depth + 1, record);
    return { ...r, aa: false, authority: undefined };
  }
  return { rcode: 'SERVFAIL', answers: [], aa: false };
}

const LOOPBACK = parseIp('127.0.0.1');

/** A single-label name gets the search domain: from the DHCP lease, or `search ops.example` in a server's resolv.conf. */
function withSuffix(client, a, name) {
  const q = name.toLowerCase();
  if (q.endsWith('.')) return q.slice(0, -1);
  const domain = a.domain || (client.os === 'linux' && client.ipcfg?.static && a.dns?.length ? 'ops.example' : null);
  return q.includes('.') || !domain ? q : `${q}.${domain}`;
}

/**
 * One DNS question exactly as asked: any record type, no cache, no search domain (unless opts.suffix), no shortcut for
 * addresses. This is what nslookup and dig do. opts: { server, record, suffix }
 * Returns { ok (an answer of this type came back), rcode, answers, authority, aa, error, qname, serverIp, tried, probe }
 */
export function queryDns(eng, client, name, type, opts = {}) {
  const a = hostAddr(eng, client);
  const qname = opts.suffix ? withSuffix(client, a, name) : name.toLowerCase().replace(/\.$/, '');
  const servers = opts.server !== undefined ? [opts.server] : (a.dns || []);
  if (!servers.length) return { ok: false, error: 'no-dns-servers', qname, answers: [], tried: [] };
  const tried = [];
  for (const srvIp of servers) {
    const p = eng.probe({ from: client.id, dst: srvIp, proto: 'udp', dport: 53, sport: 50000 + Math.floor(eng.rand() * 9999), record: opts.record ?? true });
    tried.push({ ip: srvIp, status: p.status, kind: p.kind, probe: p });
    if (p.status !== 'ok' || p.kind !== 'udp-reply') continue;
    const server = eng.s.devices[p.fwd.at];
    const ans = serverAnswer(eng, server, qname, type, 0, opts.record ?? true);
    if (ans.rcode === 'NOSERVICE') continue;
    return { ok: ans.rcode === 'NOERROR' && ans.answers.some(x => x.type === type || type === 'ANY'), rcode: ans.rcode, answers: ans.answers, authority: ans.authority, aa: ans.aa, qname, serverIp: srvIp, server, tried, probe: p };
  }
  const refused = tried.every(t => t.status === 'ok' && t.kind === 'port-unreachable');
  return { ok: false, error: refused ? 'refused' : 'timeout', qname, answers: [], tried, serverIp: servers[0] };
}

/** The packet of the last question that was sent for `r` (a result of queryDns or resolveName), for the capture. */
export const lastAsked = r => r.probe ?? r.tried?.[r.tried.length - 1]?.probe ?? null;

/**
 * Client-side resolution.
 * opts: { server (override ip), useCache (Windows stub resolver), type }
 * Returns { ok, addr, addrs, rcode, server, serverIp, error, fromCache, answers, aa, tried }
 * A name may have several addresses. They keep the order of the zone file here, and a client uses the first; a real
 * server shuffles them, so with one wrong address among them about every second request goes wrong.
 */
export function resolveName(eng, client, name, opts = {}) {
  let qname = name.toLowerCase().replace(/\.$/, '');
  const a = hostAddr(eng, client);
  // both systems answer `localhost` themselves (RFC 6761 6.3); nslookup and dig name a server and really ask it
  if (qname === 'localhost' && opts.server === undefined) return { ok: true, addr: LOOPBACK, addrs: [LOOPBACK], literal: true, qname };
  const literal = parseIp(qname);
  if (literal !== null) return { ok: true, addr: literal, addrs: [literal], literal: true, qname };
  qname = withSuffix(client, a, name);
  if (opts.useCache) {
    const c = client.dnsCache?.[qname];
    if (c && c.expires > eng.s.t) return { ok: true, addr: c.addr, addrs: c.addrs || [c.addr], fromCache: true, qname, ttlLeft: Math.round(c.expires - eng.s.t) };
  }
  const servers = opts.server !== undefined ? [opts.server] : (a.dns || []);
  if (!servers.length) return { ok: false, error: 'no-dns-servers', qname };
  const tried = [];
  for (const srvIp of servers) {
    const p = eng.probe({ from: client.id, dst: srvIp, proto: 'udp', dport: 53, sport: 50000 + Math.floor(eng.rand() * 9999), record: opts.record ?? true });
    tried.push({ ip: srvIp, status: p.status, kind: p.kind, probe: p });
    if (p.status !== 'ok' || p.kind !== 'udp-reply') continue;
    const server = eng.s.devices[p.fwd.at];
    const ans = serverAnswer(eng, server, qname, opts.type || 'A', 0, opts.record ?? true);
    if (ans.rcode === 'NOSERVICE') continue;
    const [aRec, ...more] = ans.answers.filter(x => x.type === 'A');
    if (ans.rcode === 'NOERROR' && aRec) {
      const addrs = [aRec, ...more].map(x => x.addr);
      if (opts.useCache && client.dnsCache && opts.record !== false) client.dnsCache[qname] = { addr: aRec.addr, ...(more.length ? { addrs } : {}), expires: eng.s.t + aRec.ttl, ttl: aRec.ttl };
      return { ok: true, addr: aRec.addr, addrs, rcode: 'NOERROR', serverIp: srvIp, server, answers: ans.answers, aa: ans.aa, qname, tried, probe: p };
    }
    return { ok: false, rcode: ans.rcode, error: ans.rcode.toLowerCase(), serverIp: srvIp, server, answers: ans.answers, aa: ans.aa, qname, tried, probe: p };
  }
  // ICMP port unreachable from every server = host up, nothing listening on UDP 53 ("connection refused"),
  // which clients report at once instead of after a timeout (same idea as a TCP RST for curl).
  const refused = tried.every(t => t.status === 'ok' && t.kind === 'port-unreachable');
  return { ok: false, error: refused ? 'refused' : 'timeout', qname, tried, serverIp: servers[0] };
}

// ---- ipv6: AAAA lookups and getaddrinfo-style address lists

/** Windows' resolver cache entry for AAAA answers (kept beside the A entry so A behaviour is unchanged). */
export const aaaaKey = qname => `${qname}#AAAA`;

/**
 * AAAA lookup (RFC 3596). Same transport and server order as resolveName (the clinic's DNS servers are reached over
 * IPv4, which is how a dual-stack client gets AAAA answers without RDNSS/DHCPv6). The query's source port is fixed so
 * that adding the AAAA query never shifts the engine's random stream.
 * Returns { ok, addrs, rcode, serverIp, server, answers, aa, qname, tried, error, fromCache, literal }
 */
export function resolveName6(eng, client, name, opts = {}) {
  let qname = name.toLowerCase().replace(/\.$/, '').replace(/^\[|\]$/g, '');
  const lit = parseIp6(qname.split('%')[0]);
  if (lit !== null) return { ok: true, addrs: [lit], literal: true, qname };
  if (qname === 'localhost' && opts.server === undefined) return { ok: true, addrs: [LOOPBACK6], literal: true, qname };
  const a = hostAddr(eng, client);
  qname = withSuffix(client, a, name.replace(/^\[|\]$/g, ''));
  if (opts.useCache) {
    const c = client.dnsCache?.[aaaaKey(qname)];
    if (c && c.expires > eng.s.t) return { ok: true, addrs: c.addrs, fromCache: true, qname, ttlLeft: Math.round(c.expires - eng.s.t) };
  }
  const servers = opts.server !== undefined ? [opts.server] : (a.dns || []);
  if (!servers.length) return { ok: false, error: 'no-dns-servers', qname };
  const tried = [];
  for (const srvIp of servers) {
    const p = eng.probe({ from: client.id, dst: srvIp, proto: 'udp', dport: 53, sport: 50053, record: opts.record ?? true });
    tried.push({ ip: srvIp, status: p.status, kind: p.kind, probe: p });
    if (p.status !== 'ok' || p.kind !== 'udp-reply') continue;
    const server = eng.s.devices[p.fwd.at];
    const ans = serverAnswer(eng, server, qname, 'AAAA', 0, opts.record ?? true);
    if (ans.rcode === 'NOSERVICE') continue;
    const recs = ans.answers.filter(x => x.type === 'AAAA' && x.addr6);
    if (ans.rcode === 'NOERROR' && recs.length) {
      const addrs = recs.map(x => x.addr6);
      if (opts.useCache && client.dnsCache && opts.record !== false) client.dnsCache[aaaaKey(qname)] = { type: 'AAAA', addrs, expires: eng.s.t + recs[0].ttl, ttl: recs[0].ttl };
      return { ok: true, addrs, rcode: 'NOERROR', serverIp: srvIp, server, answers: ans.answers, aa: ans.aa, qname, tried, probe: p };
    }
    return { ok: false, rcode: ans.rcode, error: ans.rcode.toLowerCase(), serverIp: srvIp, server, answers: ans.answers, aa: ans.aa, qname, tried, probe: p };
  }
  const refused = tried.every(t => t.status === 'ok' && t.kind === 'port-unreachable');
  return { ok: false, error: refused ? 'refused' : 'timeout', qname, tried, serverIp: servers[0] };
}

/**
 * Does this client's stub resolver send an AAAA query alongside the A query?
 *  - Windows DNS Client: only when the host has an IPv6 address that is neither link-local nor Teredo, and not when
 *    the A query timed out or failed (Microsoft, "DNS Client Behavior in Windows Vista").
 *  - Linux (glibc getaddrinfo with AF_UNSPEC, as curl, ping and traceroute call it): whenever IPv6 is enabled; glibc
 *    still asks for AAAA when the host has only link-local addresses (sourceware bug 12377).
 */
export function asksAaaa(eng, client, r4) {
  if (!hostV6Enabled(client)) return false;
  if (client.os === 'windows') {
    if (!hostAddr6(eng, client).addrs.some(x => isGlobal6(x.addr))) return false;
    if (r4 && !r4.ok && r4.rcode !== 'NOERROR' && r4.rcode !== 'NXDOMAIN') return false; // timed out or failed
    return true;
  }
  return true;
}

/**
 * The addresses a Windows PC gives for its own name, without asking DNS: its link-local IPv6 address and its IPv4
 * address, or the loopback ones while the adapter has none. null for any other name, and for other systems.
 */
export function ownAddresses(eng, client, name) {
  if (client.os !== 'windows') return null;
  const a = hostAddr(eng, client), host = client.hostname.toLowerCase(), q = name.toLowerCase().replace(/\.$/, '');
  if (q !== host && !(a.domain && q === `${host}.${a.domain.toLowerCase()}`)) return null;
  const up = eng.portUp(client.id, client.nic), six = hostV6Enabled(client);
  return { v4: up && a.addr !== null ? a.addr : LOOPBACK, v6: !six ? null : up ? hostAddr6(eng, client).ll : LOOPBACK6 };
}

/**
 * getaddrinfo() for a client: A and (when the OS asks) AAAA answers, sorted the RFC 6724 way (simplified):
 * IPv6 first only when the host has a global IPv6 source address and a route to the destination (rule 1 "avoid
 * unusable destinations", rule 2 "prefer matching scope"); otherwise IPv4 first.
 * opts.family 4 | 6 restricts it (ping -4/-6, curl -4/-6). Returns
 * { ok, qname, order:[{family, addr}], v4, v6, r4, r6, error, rcode, literal }
 */
export function lookupHost(eng, client, name, opts = {}) {
  const fam = opts.family;
  const bare = name.replace(/^\[|\]$/g, '');
  const lit4 = parseIp(bare);
  const lit6 = parseIp6(bare.split('%')[0]);
  if (lit4 !== null || lit6 !== null) {
    const order = lit4 !== null ? [{ family: 4, addr: lit4 }] : [{ family: 6, addr: lit6, zone: bare.includes('%') ? bare.split('%')[1] : null }];
    const ok = !fam || order[0].family === fam;
    return { ok, literal: true, qname: bare, order: ok ? order : [], v4: lit4 !== null ? [lit4] : [], v6: lit6 !== null ? [lit6] : [], error: ok ? null : 'family' };
  }
  const own = ownAddresses(eng, client, bare);
  if (own) {
    const v4 = fam === 6 ? [] : [own.v4], v6 = fam === 4 || !own.v6 ? [] : [own.v6];
    const order = [...v6.map(addr => ({ family: 6, addr })), ...v4.map(addr => ({ family: 4, addr }))];
    return { ok: order.length > 0, qname: client.hostname, order, v4, v6, r4: v4.length ? { ok: true, addr: own.v4, addrs: v4, qname: client.hostname } : null, r6: v6.length ? { ok: true, addrs: v6, qname: client.hostname } : null, error: order.length ? null : 'family' };
  }
  const r4 = fam === 6 ? null : resolveName(eng, client, name, { useCache: opts.useCache, record: opts.record });
  const r6 = fam === 4 ? null : (fam === 6 || asksAaaa(eng, client, r4)) ? resolveName6(eng, client, name, { useCache: opts.useCache, record: opts.record }) : null;
  const v4 = r4?.ok ? r4.addrs : [];
  const v6 = r6?.ok ? r6.addrs : [];
  const l4 = v4.map(addr => ({ family: 4, addr }));
  const l6 = v6.map(addr => ({ family: 6, addr }));
  const v6First = l6.length && (!l4.length || v6Usable(eng, client, l6[0].addr));
  const order = v6First ? [...l6, ...l4] : [...l4, ...l6];
  const primary = r4 ?? r6;
  return { ok: order.length > 0, qname: primary?.qname ?? name, order, v4, v6, r4, r6, error: order.length ? null : (r4?.error ?? r6?.error), rcode: r4?.rcode ?? r6?.rcode, fromCache: !!(r4?.fromCache || r6?.fromCache) };
}

// ------------------------------------------------------------------ HTTP(S)

/** typed: the host as it was written, which is how curl names it in its messages. */
export function parseUrl(url) {
  const m = /^(https?):\/\/(\[[0-9a-fA-F:.]+\]|[^/:\s[\]]+)(?::(\d+))?(\/[^\s]*)?$/i.exec(url.trim());
  if (!m) return null;
  const scheme = m[1].toLowerCase();
  // ---- ipv6: a literal address in a URL is written in brackets (RFC 3986 3.2.2)
  if (m[2].startsWith('[') && parseIp6(m[2]) === null) return null;
  return { scheme, host: m[2].toLowerCase(), typed: m[2].replace(/^\[|\]$/g, ''), port: m[3] ? Number(m[3]) : scheme === 'https' ? 443 : 80, path: m[4] || '/' };
}

// The ports where a web server of this game speaks TLS (`listen 443 ssl;`); on every other one it speaks plain HTTP.
const TLS_PORTS = [443, 8443];
// What nginx 1.24.0 on Ubuntu sends when plain HTTP arrives there. It ends its lines with CR LF, which makes 264 bytes.
const PLAIN_TO_TLS = { status: 400, type: 'text/html', size: 264, close: true,
  body: '<html>\n<head><title>400 The plain HTTP request was sent to HTTPS port</title></head>\n<body>\n<center><h1>400 Bad Request</h1></center>\n<center>The plain HTTP request was sent to HTTPS port</center>\n<hr><center>nginx/1.24.0 (Ubuntu)</center>\n</body>\n</html>\n' };

/** Did a connection fail before anything left the client, or was it only never answered? */
const unanswered = p => p.status === 'local-error' && ['arp-fail', 'nd-fail'].includes(p.reason);

/**
 * Perform an HTTP(S) request from a client.
 * Returns { stage, ok, status, headers, body, size?, close?, error:{code,msg}, ip, family, resolve, connect, tls, attempts }
 * stage: 'resolve' | 'connect' | 'tls' | 'http'
 * Dual stack (curl's "Happy Eyeballs", RFC 8305): the first address family in getaddrinfo order is tried first; if that
 * connection fails (at once or after curl's 200 ms head start) the other family is tried, then the further addresses of
 * the name. opts.addr asks one of its addresses only. When all fail, curl reports
 * the first family's error (lib/connect.c, "all eyeballers failed"). opts.family 4 | 6 = curl -4 / -6.
 * opts.host: the Host header (curl -H "Host: name"), which is what a web server picks the site by.
 * opts.sport: a fixed source port. opts.record: see Engine.probe().
 */
export function httpRequest(eng, client, url, opts = {}) {
  const u = parseUrl(url);
  if (!u) return { stage: 'parse', ok: false, error: { code: 3, msg: 'URL rejected: Malformed input to a URL function' } };
  const look = lookupHost(eng, client, u.host, { useCache: client.os === 'windows' && !opts.noCache, family: opts.family, record: opts.record });
  const res = look.literal ? { ok: look.ok, addr: look.order[0]?.addr, literal: true, qname: look.qname } : (look.r4 ?? look.r6);
  if (!look.ok) return { stage: 'resolve', ok: false, url: u, resolve: res, lookup: look, error: { code: 6, msg: `Could not resolve host: ${u.host}` } };
  const known = opts.addr === undefined ? look.order : look.order.filter(o => o.addr === opts.addr);
  const heads = known.filter((o, i) => known.findIndex(x => x.family === o.family) === i);
  const order = [...heads, ...known.filter(o => !heads.includes(o))];
  const attempts = [];
  let p = null;
  let win = null;
  for (let i = 0; i < order.length; i++) {
    const { family, addr } = order[i];
    // The first attempt draws its source port exactly as before; a fallback attempt uses the next port.
    const drawn = i === 0 ? 51000 + Math.floor(eng.rand() * 9000) : attempts[0].sport + i;
    const sport = i === 0 ? opts.sport ?? drawn : drawn;
    const pr = eng.probe({ from: client.id, dst: addr, proto: 'tcp', dport: u.port, sport, record: opts.record ?? true });
    const ok = pr.status === 'ok' && pr.kind === 'syn-ack';
    attempts.push({ family, addr, sport, probe: pr, ok });
    if (!p) p = pr;
    if (ok) { win = attempts[attempts.length - 1]; p = pr; break; }
  }
  const first = attempts[0];
  const ip = win ? win.addr : first.addr;
  const base = { url: u, ip, family: win ? win.family : first.family, resolve: res, lookup: look, connect: p, attempts };
  if (!win) {
    // all eyeballers failed: curl reports the first family's error
    const fp = first.probe;
    // Windows does not listen to ICMP errors while it connects, and a dead neighbor is a time-out too. Only a missing
    // route ends the attempt at once.
    if (client.os === 'windows' && (unanswered(fp) || (fp.status === 'ok' && fp.kind !== 'rst'))) return { ...base, stage: 'connect', ok: false, error: { code: 28, msg: 'Timed out', ...(fp.kind ? { unreachable: fp.kind } : { local: fp.reason }) } };
    if (fp.status === 'local-error') return { ...base, stage: 'connect', ok: false, error: { code: 7, msg: 'Failed to connect', local: fp.reason } };
    if (fp.status === 'timeout') return { ...base, stage: 'connect', ok: false, error: { code: 28, msg: 'Timed out' } };
    if (fp.kind === 'rst') return { ...base, stage: 'connect', ok: false, error: { code: 7, msg: 'Could not connect to server', refused: true } };
    return { ...base, stage: 'connect', ok: false, error: { code: 7, msg: 'Could not connect to server', unreachable: fp.kind } };
  }
  // loss on a degraded path can still break the session
  if (p.pass < 0.25 && eng.rand() > p.pass * 2) return { ...base, stage: 'http', ok: false, error: { code: 56, msg: 'Recv failure: Connection was reset' } };
  const server = eng.s.devices[p.fwd.at];
  const fam = win.family;
  const famOk = site => !site.family || site.family === fam;
  const web = Object.values(server.services).find(s => s.kind === 'web' && s.active && s.listen.some(l => l.port === u.port && (!l.family || l.family === fam)));
  if (!web) {
    // The port is open, but what listens there does not speak HTTP. SSH greets first; the others wait and hang up.
    const talks = Object.values(server.services).find(s => s.active && s.listen?.some(l => l.port === u.port && l.proto === 'tcp'))?.kind;
    const code = u.scheme === 'https' ? 35 : talks === 'ssh' ? 1 : 52;
    return { ...base, stage: 'http', ok: false, error: { code, talks, msg: code === 1 ? 'Received HTTP/0.9 when not allowed' : code === 52 ? 'Empty reply from server' : 'SSL connect error' } };
  }
  const tls = TLS_PORTS.includes(u.port);
  if (u.scheme === 'https' && !tls) return { ...base, stage: 'http', ok: false, server, error: { code: 35, talks: 'http', msg: 'SSL connect error' } };
  if (u.scheme === 'http' && tls) return { ...base, ...PLAIN_TO_TLS, stage: 'http', ok: false, server, rttMs: p.rttMs };
  const host = (opts.host?.toLowerCase().replace(/:\d+$/, '') || u.host).replace(/^\[|\]$/g, '');
  const site = web.sites.find(s => s.names.includes(host) && famOk(s)) || web.sites.find(s => s.default && famOk(s)) || web.sites.find(famOk) || web.sites[0];
  if (u.scheme === 'https') {
    const names = site.cert?.names || [];
    const asked = u.host.replace(/^\[|\]$/g, ''); // the certificate must match the name in the URL, whatever the Host header says
    const problem = certificateProblem(site.cert,asked);
    if (problem && !opts.insecure) return { ...base, stage:'tls', ok:false, server, site,
      error:{code:60,msg:{name:'certificate name mismatch',expired:'certificate has expired',untrusted:'untrusted issuer'}[problem],
        certNames:names,problem} };
  }
  const managed = eng.s.badges && server.id === accessSite(eng).app && protectedRoute(eng,client.id,u,opts.record ?? true);
  // Announcements share the public board's worker pool and timetable data.
  const audio = eng.s.announcements && u.path===AUDIO_PATH;
  let board = eng.s.cloud && site.station && u.host === BOARD && boardResponse(eng.s.cloud,server.id,audio ? '/departures' : u.path,win.sport);
  if (audio && board?.status===200) board=audioResponse(eng.s.announcements,board);
  const intake = eng.s.continuity && server.id==='SRV' && u.path==='/intake' && intakeResponse(eng.s.continuity,win.sport);
  const market = eng.s.market && site.market && u.host===MARKET && marketResponse(eng.s.market,u.path);
  const route = market || intake || board || managed || site.routes?.[u.path] || site.routes?.['*'] || { status: 404, body: '<html><head><title>404 Not Found</title></head></html>', type: 'text/html' };
  const status = route.status;
  const r = { ...base, stage: 'http', ok: status >= 200 && status < 400, status, body: route.body, type: route.type || 'application/json', server, site, rttMs: p.rttMs };
  if (managed) r.access = {logged:managed.logged};
  if (board) r.board = board.board;
  if (intake) r.intake = intake.intake;
  if (market) r.market = market.market;
  return r;
}
