// The network engine: one source of truth for every CLI, the 3D world, the HUD and mission checks.
import { linkStatus } from './link.js';
import { batteryReport } from './plant.js';
import { managementSite, opsFlow, logEvent, traffic, advanceWanCounters } from './operations.js';
import { badgeChecks, CLINIC, STAFF, ROTA } from './badges.js';
import { servicePlan,TIMETABLE } from './station-cloud.js';
import { audioPlan,AUDIO_URL } from './platform-voices.js';
import { marketFlow } from './market-checks.js';
import { syncTunnels, tunnelFlow } from './vpn.js';
import { applyStp, tickStp, detectStorms, flood, carries } from './switching.js';
import { routeTable, l3Ifaces } from './routing.js';
import { probe, sendPacket } from './trace.js';
import { natRemember } from './nat.js';
import { dhcpClient, applyDhcpResult, fleetDhcp, dhcpHostTick, httpRequest, namedLoad, dhcpdStart } from './services.js';
import { longIf, macCisco } from './model.js';
import { routeTable6, v6AfterChange, v6Periodic, RA_INTERVAL } from './net6.js';
import { fmtAddr } from './ipv6.js';
// ---- ospf (Act II)
import { ospfTick, ospfReconcile, ospfRib } from './ospf.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
/** Quiet traffic on a link in service, and how much of a link a loop fills. */
export const BASE_LOAD = { pps: 40, bps: 40 * 512 * 8 };
const STORM_LOAD = 0.9;
export const EPOCH_MS = Date.UTC(2026, 9, 15, 2, 17, 0); // shift starts 02:17 (displayed as local wall time)

export function wallClock(t) {
  const d = new Date(EPOCH_MS + t * 1000);
  return {
    mon: MONTHS[d.getUTCMonth()], day: d.getUTCDate(), dow: DAYS[d.getUTCDay()], year: d.getUTCFullYear(),
    hh: d.getUTCHours(), mm: d.getUTCMinutes(), ss: d.getUTCSeconds(), ms: d.getUTCMilliseconds(),
  };
}
const p2 = n => String(n).padStart(2, '0');

/** Simplified ITU-T G.107 E-model: MOS from one-way delay (ms), jitter (ms) and loss (%). */
export function estimateMos(delay, jitter, lossPct) {
  const eff = delay + 2 * jitter + 10;
  const id = eff < 160 ? eff / 40 : (eff - 120) / 10;
  const ie = lossPct * 2.5;
  const r = Math.max(0, Math.min(100, 93.2 - id - ie));
  return Math.max(1, Math.min(4.5, 1 + 0.035 * r + 7e-6 * r * (r - 60) * (100 - r)));
}

const FIRST_PID = { dhcpd: 812, named: 702, nginx: 911, sshd: 655 };
/** The process id of a daemon: the one it got at boot, and a new one after every start since. */
export function pidOf(dev, proc) { return (FIRST_PID[proc] ?? 1000) + (dev.restarts?.[proc] || 0) * 1119; }

export class Engine {
  constructor(state) {
    this.s = state;
    const s = this.s;
    s.t ??= 0;
    s.rngState ??= 0x5eed;
    s.events ??= [];
    s.eventSeq ??= 0;
    s.changeSeq ??= 0;
    s.changeLog ??= [];
    s.linkMemo ??= {};
    s.flows ??= [];
    s.flowState ??= {};
    s.timers ??= { fleet: 0, storm: 0, cdp: 0, flows: 0 };
    s.internet ??= { names: {} };
    s.timers.ra ??= RA_INTERVAL; // ---- ipv6: periodic Router Advertisements
    this.cache = {};
    this.rev = 0;
    this._stpDirty = true;
    this.listeners = new Set();
    // recorded probes (the player's own commands), newest last; read by the apprenticeship's frame view
    this.traffic = [];
    this.trafficSeq = 0;
    this.reindex();
  }

  // ------------------------------------------------------------ indexes & caches
  reindex() {
    this.portIndex = new Map(); // device -> port -> link: asked for every hop of every packet
    for (const l of Object.values(this.s.links)) {
      for (const end of [l.a, l.b]) {
        if (!this.portIndex.has(end.dev)) this.portIndex.set(end.dev, new Map());
        this.portIndex.get(end.dev).set(end.port, l);
      }
    }
  }

  linkAt(dev, port) { return this.portIndex.get(dev)?.get(port) || null; }

  peerOf(dev, port) {
    const l = this.linkAt(dev, port);
    if (!l) return null;
    return l.a.dev === dev && l.a.port === port ? l.b : l.a;
  }

  changed() {
    this.rev++;
    this.cache = {};
    this._stpDirty = true;
  }

  ensure() {
    if (!this._stpDirty) return;
    this._stpDirty = false;
    this.cache = {};
    applyStp(this, false);
    this.cache = {};
  }

  linkStatus(id) {
    const c = (this.cache.ls ||= new Map());
    if (!c.has(id)) c.set(id, linkStatus(this.s, this.s.links[id]));
    return c.get(id);
  }

  portUp(dev, port) {
    const l = this.linkAt(dev, port);
    return !!l && this.linkStatus(l.id).up;
  }

  flood(dev, port, tag, opts = {}) {
    this.ensure();
    const c = (this.cache.flood ||= new Map());
    const key = `${dev}|${port}|${tag}|${opts.serverMsg ? 1 : 0}`;
    if (!c.has(key)) c.set(key, flood(this, dev, port, tag, opts));
    return c.get(key);
  }

  /** ---- ospf (Act II): OSPF routes offered to routeTable() (AD 110). */
  ospfRib(d) { return ospfRib(this, d); }

  routes(devId) {
    const c = (this.cache.rt ||= new Map());
    if (!c.has(devId)) c.set(devId, routeTable(this, this.s.devices[devId]));
    return c.get(devId);
  }

  /** IPv6 routing table of a router (net6.js). */
  routes6(devId) {
    const c = (this.cache.rt6 ||= new Map());
    if (!c.has(devId)) c.set(devId, routeTable6(this, this.s.devices[devId]));
    return c.get(devId);
  }

  storms() {
    this.ensure();
    if (!this.cache.storms) this.cache.storms = detectStorms(this);
    return this.cache.storms;
  }

  /** Loss / latency / jitter contributed by one link for a frame in VLAN v. */
  linkImpairment(linkId, v) {
    const l = this.s.links[linkId];
    const ls = this.linkStatus(linkId);
    let loss = 0;
    let latency = l.latencyMs ?? 0.12;
    let jitter = 0.02;
    if (ls.mismatch) { loss += 0.06; latency += 4; jitter += 18; }
    if (ls.cell) { loss += ls.cell.loss; latency += ls.cell.delay; jitter += ls.cell.jitter; }
    if (this.s.ops?.phase === 3 && linkId === managementSite(this).link) {
      const { excess } = traffic(this.s.ops);
      // A shared FIFO builds a queue when offered load exceeds the circuit.
      latency += Math.min(100,excess);
      jitter += Math.min(60,excess / 2);
      loss += Math.min(0.05,excess / 3000);
    }
    if (ls.overLength) { loss += 0.02; }
    for (const [sv, links] of this.storms()) {
      if (!links.has(linkId)) continue;
      if (v === sv || v === undefined) { loss = Math.max(loss, 0.97); latency += 220; jitter += 160; }
      else { loss = Math.max(loss, 0.55); latency += 80; jitter += 60; }
    }
    return { loss: Math.min(loss, 0.99), latency, jitter };
  }

  /**
   * Send a packet and wait for the answer. req.record says who sends it:
   *   true    the player's own command: ARP tables, ACL counters, the PAT table and the frame view all see it
   *   'app'   an application that runs in the building anyway: the same, except the player's frame view
   *   (none)  the game checking a goal: leaves no trace on any device
   */
  probe(req) {
    this.ensure();
    const r = probe(this, req);
    if (req.record === true) {
      this.traffic.push({ seq: ++this.trafficSeq, t: this.s.t, req, r });
      if (this.traffic.length > 60) this.traffic.splice(0, this.traffic.length - 60);
    }
    if (req.record && r.fwd?.nat?.length) natRemember(this, r.fwd.nat, req);
    return r;
  }
  send(req) { this.ensure(); return sendPacket(this, req); }

  rand() {
    // mulberry32, stored in state for deterministic replays
    let t = (this.s.rngState = (this.s.rngState + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  // ------------------------------------------------------------ logs & events
  stamp(t = this.s.t) {
    const w = wallClock(t);
    return `${w.mon} ${p2(w.day)} ${p2(w.hh)}:${p2(w.mm)}:${p2(w.ss)}.${String(w.ms).padStart(3, '0')}`;
  }

  syslog(dev, code, msg) {
    if (!dev || !dev.logging) return;
    const text = dev.ops ? logEvent(this,dev,code,msg) : `*${this.stamp()}: ${code}: ${msg}`;
    dev.logging.push({ t: this.s.t, text });
    if (dev.logging.length > 250) dev.logging.splice(0, dev.logging.length - 250);
  }

  journal(dev, unit, msg) {
    if (!dev || !dev.journal) return;
    dev.journal.push({ t: this.s.t, unit, msg, pid: pidOf(dev, unit) });
    if (dev.journal.length > 500) dev.journal.splice(0, dev.journal.length - 500);
  }

  event(e) {
    const rec = { ...e, t: this.s.t, changeSeq: this.s.changeSeq, seq: ++this.s.eventSeq };
    this.s.events.push(rec);
    if (this.s.events.length > 400) this.s.events.splice(0, this.s.events.length - 400);
    for (const fn of this.listeners) fn({ type: 'event', event: rec });
    return rec;
  }

  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }

  /** Record a configuration change made by the player (or a scripted incident). */
  mutated(desc, actor = 'player') {
    this.s.changeSeq++;
    this.s.changeLog.push({ t: this.s.t, desc, actor, seq: this.s.changeSeq });
    if (this.s.changeLog.length > 300) this.s.changeLog.splice(0, this.s.changeLog.length - 300);
    this.changed();
    this.reindex();
    this.afterTopologyChange();
    for (const fn of this.listeners) fn({ type: 'mutation', desc, actor });
  }

  // ------------------------------------------------------------ transitions
  /** Detect link transitions; emit syslog; trigger DHCP on media connect; BPDU guard. */
  afterTopologyChange(silent = false) {
    this.ensure();
    const s = this.s;
    // BPDU guard: an edge port that hears an STP speaker err-disables.
    for (const l of Object.values(s.links)) {
      for (const [me, other] of [[l.a, l.b], [l.b, l.a]]) {
        const d = s.devices[me.dev];
        const p = d.ports[me.port];
        if (d.kind !== 'switch' || !p.bpduguard || p.errDisabled || !p.adminUp) continue;
        const od = s.devices[other.dev];
        if (od.kind !== 'switch' || !this.linkStatus(l.id).up) continue; // no link, no BPDUs
        const speaks = Object.keys(od.vlans).some(v => carries(od, od.ports[other.port], Number(v)) && !(od.stp.disabled || []).some(([a, b]) => v >= a && v <= b));
        if (!speaks) continue;
        p.errDisabled = 'bpduguard';
        if (!silent) {
          this.syslog(d, '%SPANTREE-2-BLOCK_BPDUGUARD', `Received BPDU on port ${longIf(p.name)} with BPDU Guard enabled. Disabling port.`);
          this.syslog(d, '%PM-4-ERR_DISABLE', `bpduguard error detected on ${p.name}, putting ${p.name} in err-disable state`);
        }
        this.changed();
        this.ensure();
      }
    }
    this.pvidLogs(silent);
    const ups = [];
    for (const l of Object.values(s.links)) {
      const up = this.linkStatus(l.id).up;
      const was = s.linkMemo[l.id] ?? false; // links created after setup start 'down'
      if (was === up) continue;
      s.linkMemo[l.id] = up;
      for (const end of [l.a, l.b]) {
        const d = s.devices[end.dev];
        if (!silent && (d.os === 'ios') && d.logging) {
          const adminDown = !d.ports[end.port].adminUp;
          const link = () => this.syslog(d, adminDown ? '%LINK-5-CHANGED' : '%LINK-3-UPDOWN', `Interface ${longIf(end.port)}, changed state to ${up ? 'up' : adminDown ? 'administratively down' : 'down'}`);
          const line = () => this.syslog(d, '%LINEPROTO-5-UPDOWN', `Line protocol on Interface ${longIf(end.port)}, changed state to ${up ? 'up' : 'down'}`);
          // a switch that loses a link reports the line protocol first, a moment later the link
          for (const say of d.kind === 'switch' && !up && !adminDown ? [line, link] : [link, line]) say();
        }
        if (up) ups.push(end);
      }
    }
    this.checkStormOnset();
    // ---- ospf (Act II): interfaces that went down or changed drop their neighbours at once; LSAs re-originate.
    ospfReconcile(this, silent);
    // Media connect: DHCP clients start (DORA) or re-confirm a remembered lease (INIT-REBOOT).
    for (const end of ups) {
      const d = s.devices[end.dev];
      if (d.kind === 'host' && d.ipcfg.dhcp && d.nic === end.port && d.managedDhcp !== false) {
        const res = dhcpClient(this, d, { mode: 'reboot' });
        applyDhcpResult(this, d, res);
        this.ensure();
      }
      if (d.kind === 'fleet' && d.nic === end.port) fleetDhcp(this, d, { all: true });
    }
    // ---- ipv6: link-up hosts send Router Solicitations; newly advertising router interfaces send initial RAs
    v6AfterChange(this, ups);
    this.evaluateFlows();
  }

  /** Settle a freshly built scenario: STP converged, link memo set, no logs. */
  converge() {
    this.changed();
    this._stpDirty = false;
    applyStp(this, true);
    this.cache = {};
    for (const l of Object.values(this.s.links)) this.s.linkMemo[l.id] = this.linkStatus(l.id).up;
    this.pvidLogs(true);
    ospfReconcile(this, true); // ---- ospf (Act II)
    for (const d of Object.values(this.s.devices)) {
      if (d.kind !== 'host') continue;
      if (d.services?.named?.active) namedLoad(this, d);
      if (d.services?.['isc-dhcp-server']?.active) {
        const r = dhcpdStart(this, d);
        if (!r.ok) d.services['isc-dhcp-server'].active = false;
      }
    }
    this.changed();
    this.ensure();
    v6AfterChange(this, []); // ---- ipv6: RAs from interfaces that already advertise at build time
    this.evaluateFlows();
  }

  // ------------------------------------------------------------ time
  advance(dt) {
    const s = this.s;
    const steps = Math.max(1, Math.ceil(dt / 1));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      s.t += h;
      if (tickStp(this)) { this.cache = {}; this.rev++; this.checkStormOnset(); this.evaluateFlows(); }
      // ---- ospf (Act II): hellos, dead timers, adjacency progress, flooding and SPF on the simulated clock
      if (ospfTick(this)) { this.cache = {}; this.rev++; this.evaluateFlows(); }
      this.tickCounters(h);
      for (const d of Object.values(s.devices)) {
        if (d.kind !== 'host' || !d.ipcfg.dhcp || d.released || d.managedDhcp === false || d.powered === false) continue;
        if (!this.portUp(d.id, d.nic)) continue;
        // Leased clients follow the RFC 2131 timers: T1 unicast renewal, T2 broadcast rebinding, expiry.
        if (d.lease) { if (dhcpHostTick(this, d)) this.evaluateFlows(); continue; }
        // Clients without a lease (Windows on APIPA, dhclient after a failed attempt) retry every 5 minutes.
        if (s.t >= (d.nextDhcpRetry ?? 300)) {
          const res = dhcpClient(this, d, { mode: 'discover' });
          applyDhcpResult(this, d, res);
          if (res.ok) this.evaluateFlows();
        }
      }
      if (s.t >= s.timers.fleet) {
        s.timers.fleet = s.t + 60;
        for (const d of Object.values(s.devices)) if (d.kind === 'fleet' && this.portUp(d.id, d.nic)) fleetDhcp(this, d);
      }
      if (s.t >= s.timers.ra) { s.timers.ra = s.t + RA_INTERVAL; if (v6Periodic(this)) this.evaluateFlows(); } // ---- ipv6
      if (s.t >= s.timers.storm) { s.timers.storm = s.t + 12; this.stormLogs(); }
      if (s.t >= s.timers.cdp) { s.timers.cdp = s.t + 60; this.cdpLogs(); }
      if (s.t >= s.timers.flows) { s.timers.flows = s.t + 5; this.evaluateFlows(); }
    }
    for (const fn of this.listeners) fn({ type: 'tick', t: s.t });
  }

  tickCounters(dt) {
    const s = this.s;
    const storms = this.storms();
    const fade = 1 - Math.exp(-dt / 300); // "5 minute rate": an average in which older traffic counts less and less
    for (const l of Object.values(s.links)) {
      const ls = this.linkStatus(l.id);
      const looping = ls.up && [...storms.values()].some(links => links.has(l.id));
      const stormRate = looping ? STORM_LOAD * (ls.speed === 'wifi' ? 100 : ls.speed) * 1e6 / 672 : 0; // frames of 64 bytes with preamble and gap
      const rate = ls.up ? BASE_LOAD.pps + stormRate : 0;
      const bits = ls.up ? BASE_LOAD.bps + stormRate * 512 : 0;
      for (const [side, dup] of [['a', ls.duplexA], ['b', ls.duplexB]]) {
        const end = l[side];
        const p = s.devices[end.dev].ports[end.port];
        if (ls.up) p.lastUp = s.t; // "show interfaces" tells how long a dead link has been silent
        if (s.ops?.phase >= 2 && l.id === managementSite(this).link && end.dev === managementSite(this).edge && ls.up) {
          advanceWanCounters(p,s.ops,dt);
          continue;
        }
        const avg = (p.load ||= { ...(ls.up ? BASE_LOAD : { pps: 0, bps: 0 }) });
        avg.pps += (rate - avg.pps) * fade;
        avg.bps += (bits - avg.bps) * fade;
        if (!ls.up) continue;
        const c = (p.counters ||= { inPkts: 0, outPkts: 0, bcast: 0, crc: 0, runts: 0, lateCol: 0, collisions: 0, inErr: 0, outErr: 0 });
        c.inPkts += rate * dt;
        c.outPkts += rate * dt;
        c.bcast += (2 + stormRate) * dt;
        if (ls.mismatch) {
          if (dup === 'half') { c.collisions += 6 * dt; c.lateCol += 1.6 * dt; c.outErr += 1.6 * dt; }
          else { c.crc += 2.4 * dt; c.runts += 1.1 * dt; c.inErr += 3.5 * dt; }
        }
      }
    }
  }

  /** PVST+ PVID-inconsistency syslog: entering the state on BPDU receipt, leaving it when the native VLANs match. */
  pvidLogs(silent = false) {
    const s = this.s;
    const now = {};
    for (const [key, inc] of this.pvid || []) now[key] = { local: inc.local, peer: inc.peer, vlans: [...inc.vlans] };
    const prev = s.pvidMemo || {};
    const vl = v => `VLAN${String(v).padStart(4, '0')}`;
    if (!silent) {
      for (const [key, inc] of Object.entries(now)) {
        const [devId, port] = key.split('|');
        const d = s.devices[devId];
        const fresh = inc.vlans.filter(v => !(prev[key]?.vlans || []).includes(v));
        if (!fresh.length) continue;
        this.syslog(d, '%SPANTREE-2-RECV_PVID_ERR', `Received BPDU with inconsistent peer vlan id ${inc.peer} on ${longIf(port)} VLAN${inc.local}.`);
        if (fresh.includes(inc.peer)) this.syslog(d, '%SPANTREE-2-BLOCK_PVID_PEER', `Blocking ${longIf(port)} on ${vl(inc.peer)}. Inconsistent peer vlan.`);
        if (fresh.includes(inc.local)) this.syslog(d, '%SPANTREE-2-BLOCK_PVID_LOCAL', `Blocking ${longIf(port)} on ${vl(inc.local)}. Inconsistent local vlan.`);
      }
      for (const [key, old] of Object.entries(prev)) {
        const [devId, port] = key.split('|');
        if (!this.portUp(devId, port)) continue; // link went down: no BPDUs, nothing to report
        for (const v of old.vlans) if (!(now[key]?.vlans || []).includes(v)) this.syslog(s.devices[devId], '%SPANTREE-2-UNBLOCK_CONSIST_PORT', `Unblocking ${longIf(port)} on ${vl(v)}. Port consistency restored.`);
      }
    }
    s.pvidMemo = now;
  }

  /** Log immediately when a new VLAN starts looping (switches notice MAC flapping within seconds). */
  checkStormOnset() {
    const now = [...this.storms().keys()].sort().join(',');
    if (now !== (this.s.stormMemo ?? '')) {
      const prev = new Set((this.s.stormMemo || '').split(',').filter(Boolean));
      this.s.stormMemo = now;
      if ([...this.storms().keys()].some(v => !prev.has(String(v)))) this.stormLogs();
    }
  }

  stormLogs() {
    const s = this.s;
    for (const [v, links] of this.storms()) {
      const sws = new Map();
      for (const id of links) {
        const l = s.links[id];
        for (const end of [l.a, l.b]) {
          const d = s.devices[end.dev];
          if (d.kind !== 'switch') continue;
          const other = end === l.a ? s.devices[l.b.dev] : s.devices[l.a.dev];
          if (other.kind !== 'switch' && other.kind !== 'bridge') continue;
          if (!sws.has(d.id)) sws.set(d.id, []);
          sws.get(d.id).push(end.port);
        }
      }
      const mac = this.macInVlan(v);
      if (!mac) continue; // nobody sends in this VLAN: there is no address to flap
      for (const [id, ports] of sws) {
        const uniq = [...new Set(ports)].sort();
        if (uniq.length < 2) continue;
        this.syslog(s.devices[id], '%SW_MATM-4-MACFLAP_NOTIF', `Host ${macCisco(mac)} in vlan ${v} is flapping between port ${uniq[0]} and port ${uniq[1]}`);
      }
    }
  }

  /** MAC of something that really sends in VLAN v: a host, else one of the cameras, else a router interface. */
  macInVlan(v) {
    const all = Object.values(this.s.devices);
    const host = all.find(d => d.kind === 'host' && d.powered !== false && this.hostVlan(d) === v);
    if (host) return host.ports[host.nic].mac;
    const fleet = all.find(d => d.kind === 'fleet' && this.hostVlan(d) === v);
    if (fleet) return fleet.leases[0]?.mac ?? fleet.ports[fleet.nic].mac;
    for (const d of all) if (d.kind === 'router') for (const i of l3Ifaces(this, d)) if (i.tag === v && i.up) return d.ports[i.port].mac;
    return null;
  }

  cdpLogs() {
    const s = this.s;
    for (const l of Object.values(s.links)) {
      const ls = this.linkStatus(l.id);
      if (!ls.up) continue;
      const da = s.devices[l.a.dev];
      const db = s.devices[l.b.dev];
      if (da.os !== 'ios' || db.os !== 'ios') continue;
      if (ls.mismatch) {
        this.syslog(da, '%CDP-4-DUPLEX_MISMATCH', `duplex mismatch discovered on ${longIf(l.a.port)} (not ${ls.duplexB} duplex), with ${db.hostname} ${longIf(l.b.port)} (${ls.duplexB} duplex).`);
        this.syslog(db, '%CDP-4-DUPLEX_MISMATCH', `duplex mismatch discovered on ${longIf(l.b.port)} (not ${ls.duplexA} duplex), with ${da.hostname} ${longIf(l.a.port)} (${ls.duplexA} duplex).`);
      }
      const pa = da.ports[l.a.port];
      const pb = db.ports[l.b.port];
      if (da.kind === 'switch' && db.kind === 'switch' && pa.mode === 'trunk' && pb.mode === 'trunk' && pa.native !== pb.native) {
        this.syslog(da, '%CDP-4-NATIVE_VLAN_MISMATCH', `Native VLAN mismatch discovered on ${longIf(l.a.port)} (${pa.native}), with ${db.hostname} ${longIf(l.b.port)} (${pb.native}).`);
        this.syslog(db, '%CDP-4-NATIVE_VLAN_MISMATCH', `Native VLAN mismatch discovered on ${longIf(l.b.port)} (${pb.native}), with ${da.hostname} ${longIf(l.a.port)} (${pa.native}).`);
      }
    }
  }

  /** VLAN of the switch access port a host is attached to (null if none). */
  hostVlan(d) {
    const peer = this.peerOf(d.id, d.nic);
    if (!peer) return null;
    const sw = this.s.devices[peer.dev];
    if (sw.kind === 'bridge') {
      const up = Object.values(sw.ports).map(p => this.peerOf(sw.id, p.name)).find(x => x && this.s.devices[x.dev].kind === 'switch');
      if (!up) return null;
      const s2 = this.s.devices[up.dev];
      const pp = s2.ports[up.port];
      return pp.mode === 'access' ? pp.accessVlan : pp.native;
    }
    if (sw.kind !== 'switch') return null;
    const p = sw.ports[peer.port];
    return p.mode === 'access' ? p.accessVlan : p.native;
  }

  /**
   * Does a packet get past every filter on its way? An answer is not needed for that: a refused connection has arrived,
   * and where the last router looks for an address that nobody has, nothing has stopped the packet either. The game asks
   * here, not a device, so no filter counts the packet. Returns the probe or null.
   */
  getsThrough(from, { dst, proto = 'icmp', port }) {
    const r = this.probe({ from, dst, proto, dport: port, record: false });
    return r.fwd?.nobody || (r.status === 'ok' && ['syn-ack', 'rst', 'reply', 'udp-reply', 'port-unreachable'].includes(r.kind)) ? r : null;
  }

  // ------------------------------------------------------------ service flows (the "living city")
  /** opts.record false: the game checks a goal; the devices must not notice (see probe()). */
  evaluateFlows({ record = 'app' } = {}) {
    const s = this.s;
    if (s.vpn) syncTunnels(this);
    for (const [n, f] of s.flows.entries()) {
      if (f.kind === 'market') {
        s.flowState[f.id] = {t:s.t,degraded:false,links:[],...marketFlow(this)};
        continue;
      }
      if (f.kind === 'announcements') {
        const policy = audioPlan(s.announcements);
        const sample = httpRequest(this,s.devices[f.from],AUDIO_URL,{record:false,sport:52412,family:4});
        const transcript = sample.status===200 && !!sample.board?.audio;
        const ok = policy.ok && transcript;
        const detail = policy.ok && !transcript ? 'Check the transcript service' : policy.detail;
        s.flowState[f.id] = {t:s.t,degraded:false,ok,transcript,detail,links:[]};
        continue;
      }
      if (f.kind === 'cloud') {
        const policy = servicePlan(s.cloud);
        const req = httpRequest(this,s.devices[f.from],TIMETABLE,{record:false,sport:52400});
        const ok = policy.ok && req.status === 200 && !!req.board;
        const detail = policy.ok && !ok ? 'Check public service path' : policy.detail;
        s.flowState[f.id] = {t:s.t,degraded:false,ok,detail,links:[]};
        continue;
      }
      if (f.kind === 'badges') {
        const policy = badgeChecks(this);
        const request = httpRequest(this,s.devices[STAFF],'https://' + CLINIC + ROTA,{record:false,sport:52300});
        const ok = policy.ok && request.status === 200 && !!request.access?.logged;
        const detail = policy.ok && !ok ? 'Check staff access path' : policy.detail;
        s.flowState[f.id] = { t:s.t,degraded:false,links:[],ok,detail };
        continue;
      }
      if (f.kind === 'operations') {
        s.flowState[f.id] = { t:s.t, degraded:false, links:[], ...opsFlow(this) };
        continue;
      }
      if (f.kind === 'reserve') {
        const b = batteryReport(this, s.plant.outlets);
        const detail = !b.supported ? 'Overload on transfer' : b.missing.length ? 'Critical device on mains only' :
          b.minutes + ' minutes at ' + b.w + ' W';
        s.flowState[f.id] = { t:s.t, ok:b.ok, degraded:false, detail, links:[] };
        continue;
      }
      if (f.kind === 'vpn') {
        s.flowState[f.id] = { t: s.t, degraded: false, ...tunnelFlow(this, f, record) };
        continue;
      }
      // A remote site's exercise is measured at deployment. Its access
      // circuit is an ordinary service that we probe again on every pass.
      // A good remote report can never mask a failed local circuit.
      if (f.kind === 'remote') {
        const path = s.flowState[f.via];
        const ready = path?.ok && !path.degraded;
        const ok = !!(ready && f.service?.ok);
        const detail = !ready ? 'Waiting on ' + f.via : f.service?.detail || 'No site report';
        s.flowState[f.id] = { ok, t: s.t, degraded: false, detail, links: path?.links || [] };
        continue;
      }
      const from = s.devices[f.from];
      if (!from || from.powered === false) { s.flowState[f.id] = { ok: false, detail: 'device offline', t: s.t, links: [] }; continue; }
      let ok = false;
      let detail = '';
      let hops = [];
      let degraded = false;
      let metric = null;
      if (f.kind === 'http') {
        // one long-lived client per flow, so one source port and one row in the PAT table
        const ask = opts => httpRequest(this, from, f.url, { record, sport: 52100 + n, ...opts });
        const says = x => (x.status ? `HTTP ${x.status}` : x.error?.msg || x.stage);
        const r = ask();
        ok = r.ok;
        detail = says(r);
        // a name with several addresses: a real server shuffles them, so each one must lead to a page that works
        const others = r.lookup?.order.filter(o => o.family === r.family && o.addr !== r.ip) ?? [];
        const bad = r.ok ? others.map(o => ask({ addr: o.addr, record: false })).find(x => !x.ok) : null;
        if (bad) { ok = false; detail = `one of ${others.length + 1} addresses fails: ${fmtAddr(bad.ip)}, ${says(bad)}`; }
        hops = [...(r.connect?.fwd?.hops || []), ...(r.connect?.rep?.hops || [])];
        degraded = r.ok && r.connect && r.connect.pass < 0.9;
      } else if (f.kind === 'fleet') {
        const n = from.leases.length;
        let reach = 0;
        let sample = null;
        for (const m of from.leases) {
          const r = this.probe({ from: from.id, member: m, dst: f.dst, proto: f.proto || 'tcp', dport: f.port, sport: 40000 + m.n, record });
          if (!sample) sample = r;
          if (r.status === 'ok' && r.kind === 'syn-ack' && r.pass >= 0.5) reach++;
        }
        ok = reach === from.count;
        detail = `${reach}/${from.count} streaming`;
        metric = { reach, total: from.count, leased: n };
        hops = sample ? [...(sample.fwd?.hops || []), ...(sample.rep?.hops || [])] : [];
      } else if (f.kind === 'voice') {
        const r = this.probe({ from: from.id, dst: f.dst, proto: 'udp', sport: f.port, dport: f.port, record });
        const up = r.status === 'ok' && r.kind === 'udp-reply';
        const loss = up ? (1 - r.pass) * 100 : 100;
        const mos = up ? estimateMos(r.rttMs / 2, r.jitter || 0, loss) : 1;
        metric = { mos, loss, jitter: r.jitter || 0, latency: r.rttMs || 0 };
        ok = up && mos >= 3.6;
        degraded = up && mos < 4.0;
        detail = up ? `MOS ${mos.toFixed(1)} · loss ${loss.toFixed(1)}% · jitter ${(r.jitter || 0).toFixed(0)} ms` : 'no SIP response';
        hops = [...(r.fwd?.hops || []), ...(r.rep?.hops || [])];
      } else {
        // `expect: blocked`: one open door is enough to fail, so all of them are tried
        let r = null;
        if (f.expect === 'blocked') {
          const open = (f.doors || [f]).find(q => (r = this.getsThrough(from.id, q)));
          ok = !open;
          detail = open ? `EXPOSED: ${open.name || 'reachable'}` : 'blocked';
        } else {
          r = this.probe({ from: from.id, dst: f.dst, proto: f.proto || 'icmp', dport: f.port, sport: 52100 + n, record });
          ok = r.status === 'ok' && (f.proto === 'tcp' ? r.kind === 'syn-ack' : r.kind === 'reply' || r.kind === 'udp-reply');
          detail = ok ? `${r.rttMs.toFixed(1)} ms` : r.lostReason || r.reason || 'timeout';
          degraded = ok && r.pass < 0.9;
        }
        hops = [...(r?.fwd?.hops || []), ...(r?.rep?.hops || [])];
      }
      s.flowState[f.id] = { ok, degraded, detail, metric, t: s.t, links: hops.filter(h => h.kind === 'l2').map(h => ({ link: h.link, from: h.from.dev, to: h.to.dev })) };
    }
  }

  snapshot() { return JSON.parse(JSON.stringify(this.s)); }
}
