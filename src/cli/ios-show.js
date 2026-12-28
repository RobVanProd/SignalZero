// Renderers for IOS show commands. Formats follow Cisco IOS 15.x / IOS-XE output closely, trimmed where noted.
import { fmtIp, fmtMask, networkOf, fmtRangeList, inSubnet } from '../engine/ipv4.js';
import { longIf, macCisco } from '../engine/model.js';
import { carries, stpDisabled, stpRecord, bridgePriority, portCost, knowsVlan, allVlans } from '../engine/switching.js';
import { l3Ifaces, describeAddr, hostAddr, lookup } from '../engine/routing.js';
import { wallClock, BASE_LOAD } from '../engine/engine.js';
import { natRows } from '../engine/nat.js';
import { INLINE as POE, inlineClass } from '../engine/plant.js';
import { LEVELS, managementSite, managementLines, clockReport } from '../engine/operations.js';
import { interfaceConfig6, routesConfig6, aclsConfig6 } from './ios-show6.js'; // ---- ipv6
import { ospfInterfaceLines, routerOspfConfig, lineConfig, ospfRouteText, ospfRouteEntry, ifBwMtu } from './ios-ospf.js'; // ---- ospf (Act II)

const pad = (s, n) => String(s).padEnd(n);
const lpad = (s, n) => String(s).padStart(n);

/** The names IOS knows for ports in an access list. There is none for 443, 22 or 3389: those are typed and shown as numbers. */
const PORT_WORDS = {
  tcp: {
    bgp: 179, chargen: 19, cmd: 514, daytime: 13, discard: 9, domain: 53, echo: 7, exec: 512, finger: 79, ftp: 21, 'ftp-data': 20, gopher: 70, hostname: 101, ident: 113, irc: 194, klogin: 543, kshell: 544,
    login: 513, lpd: 515, nntp: 119, 'pim-auto-rp': 496, pop2: 109, pop3: 110, smtp: 25, sunrpc: 111, tacacs: 49, talk: 517, telnet: 23, time: 37, uucp: 540, whois: 43, www: 80,
  },
  udp: {
    biff: 512, bootpc: 68, bootps: 67, discard: 9, dnsix: 195, domain: 53, echo: 7, isakmp: 500, 'mobile-ip': 434, nameserver: 42, 'netbios-dgm': 138, 'netbios-ns': 137, 'netbios-ss': 139, 'non500-isakmp': 4500,
    ntp: 123, 'pim-auto-rp': 496, rip: 520, snmp: 161, snmptrap: 162, sunrpc: 111, syslog: 514, tacacs: 49, talk: 517, tftp: 69, time: 37, who: 513, xdmcp: 177,
  },
};
export const portNumber = (proto, word) => PORT_WORDS[proto]?.[word.toLowerCase()] ?? null;
export const portWords = proto => Object.keys(PORT_WORDS[proto] || {});
export const portName = (proto, n) => Object.keys(PORT_WORDS[proto] || {}).find(w => PORT_WORDS[proto][w] === n) ?? String(n);
/** Names that people try because the service is called so, with the number IOS wants instead. */
const PORT_NOT_A_WORD = { http: 'www (or 80)', https: '443', ssh: '22', dns: 'domain (or 53)', rdp: '3389', dhcp: 'bootps (67, server) or bootpc (68, client)', ldap: '389', ldaps: '636', smb: '445', sip: '5060', imap: '143', sftp: '22', 'snmp-trap': 'snmptrap (or 162)' };
export const portHint = t => (PORT_NOT_A_WORD[t?.toLowerCase()] ? [{ t: 'note', text: `trainer: IOS has no port called "${t}". Write: eq ${PORT_NOT_A_WORD[t.toLowerCase()]}` }] : []);

function shortIf(name) { return name.replace(/^Gi/, 'Gi').replace(/^Fa/, 'Fa'); }

function cdpIf(name) {
  const m = /^([A-Za-z]+)(.*)$/.exec(name);
  return m ? `${m[1] === 'Gi' ? 'Gig' : m[1]} ${m[2]}` : name;
}

export function portOpText(proto, spec) {
  if (!spec) return '';
  const nm = p => portName(proto, p);
  if (spec.op === 'range') return ` range ${nm(spec.ports[0])} ${nm(spec.ports[1])}`;
  return ` ${spec.op} ${spec.ports.map(nm).join(' ')}`;
}

export function aceText(acl, e) {
  if (e.remark) return `remark ${e.remark}`;
  const log = e.log ? ' log' : '';
  if (acl.kind === 'standard') {
    if (e.src.any) return `${e.action} any${log}`;
    if (e.src.wild === 0) return `${e.action} ${fmtIp(e.src.addr)}${log}`; // IOS drops the word host in a standard list
    return `${e.action} ${fmtIp(e.src.addr)} ${fmtIp(e.src.wild)}${log}`;
  }
  let t = `${e.action} ${e.proto} ${describeAddr(e.src, fmtIp)}${portOpText(e.proto, e.sop)} ${describeAddr(e.dst, fmtIp)}${portOpText(e.proto, e.dop)}`;
  if (e.icmpType) t += ` ${e.icmpType}`;
  if (e.established) t += ' established';
  return t + log;
}

function aceShow(acl, e) {
  if (e.remark) return null;
  const log = e.log ? ' log' : '';
  if (acl.kind === 'standard') {
    if (e.src.any) return `${e.action} any${log}`;
    if (e.src.wild === 0) return `${e.action} ${fmtIp(e.src.addr)}${log}`;
    return `${e.action} ${fmtIp(e.src.addr)}, wildcard bits ${fmtIp(e.src.wild)}${log}`;
  }
  return aceText(acl, e);
}

/** How a switch port tags as a trunk. Trunks without the field (the supplied ones, older saves) are 802.1Q; every other port negotiates. */
export const encapOf = p => p.encap || (p.mode === 'trunk' ? 'dot1q' : 'negotiate');

// ------------------------------------------------------------------ running-config

/** One interface's running-config block (no trailing "!"). */
export function interfaceConfig(d, name) {
  const p = d.ports[name];
  const s = d.subifs?.[name];
  const body = [`interface ${longIf(name)}`];
  if (s) {
    if (s.description) body.push(` description ${s.description}`);
    if (s.bw) body.push(` bandwidth ${s.bw}`);
    if (s.vlan !== null) body.push(` encapsulation dot1Q ${s.vlan}${s.native ? ' native' : ''}`);
    if (s.ip) body.push(` ip address ${fmtIp(s.ip.addr)} ${fmtMask(s.ip.len)}`);
    if (s.mtu) body.push(` ip mtu ${s.mtu}`);
    for (const h of s.helpers || []) body.push(` ip helper-address ${fmtIp(h)}`);
    if (s.relayTrust) body.push(' ip dhcp relay information trusted');
    if (s.aclIn) body.push(` ip access-group ${s.aclIn} in`);
    if (s.aclOut) body.push(` ip access-group ${s.aclOut} out`);
    if (s.unreachables === false) body.push(' no ip unreachables');
    if (s.ip && !s.proxyArp) body.push(' no ip proxy-arp');
    if (s.nat) body.push(` ip nat ${s.nat}`);
    body.push(...ospfInterfaceLines(s));
    if (!s.adminUp) body.push(' shutdown');
    body.push(...interfaceConfig6(s)); // ---- ipv6
    return body;
  }
  if (p.description) body.push(` description ${p.description}`);
  if (d.kind === 'switch' && p.kind === 'eth') {
    // the lines of the other mode stay in the configuration: they apply again when the mode changes back
    if (p.accessVlan !== 1) body.push(` switchport access vlan ${p.accessVlan}`);
    if (encapOf(p) !== 'negotiate') body.push(` switchport trunk encapsulation ${encapOf(p)}`);
    if (p.native !== 1) body.push(` switchport trunk native vlan ${p.native}`);
    if (p.allowed !== 'all') body.push(` switchport trunk allowed vlan ${p.allowed.length ? fmtRangeList(p.allowed) : 'none'}`);
    body.push(` switchport mode ${p.mode === 'trunk' ? 'trunk' : 'access'}`);
    if (p.nonegotiate) body.push(' switchport nonegotiate');
    if (p.speed !== 'auto') body.push(` speed ${p.speed}`);
    if (p.duplex !== 'auto') body.push(` duplex ${p.duplex}`);
    if (p.poeOff) body.push(' power inline never');
    if (!p.adminUp) body.push(' shutdown');
    if (p.portfast) body.push(p.portfast === 'trunk' ? ' spanning-tree portfast trunk' : ' spanning-tree portfast');
    if (p.bpduguard) body.push(' spanning-tree bpduguard enable');
    if (p.snoopTrust) body.push(' ip dhcp snooping trust');
  } else if (d.kind === 'router' && p.kind === 'eth') {
    if (p.bw) body.splice(p.description ? 2 : 1, 0, ` bandwidth ${p.bw}`);
    if (p.ip) body.push(` ip address ${fmtIp(p.ip.addr)} ${fmtMask(p.ip.len)}`);
    else body.push(' no ip address');
    if (p.mtu) body.push(` ip mtu ${p.mtu}`);
    for (const h of p.helpers || []) body.push(` ip helper-address ${fmtIp(h)}`);
    if (p.relayTrust) body.push(' ip dhcp relay information trusted');
    if (p.aclIn) body.push(` ip access-group ${p.aclIn} in`);
    if (p.aclOut) body.push(` ip access-group ${p.aclOut} out`);
    if (p.unreachables === false) body.push(' no ip unreachables');
    if (p.ip && !p.proxyArp) body.push(' no ip proxy-arp');
    if (p.nat) body.push(` ip nat ${p.nat}`);
    body.push(...ospfInterfaceLines(p));
    if (!p.adminUp) body.push(' shutdown');
    body.push(` duplex ${p.duplex}`, ` speed ${p.speed}`);
    body.push(...interfaceConfig6(p)); // ---- ipv6: IOS lists the IPv6 lines after duplex/speed
  }
  return body;
}

/** show running-config interface <if> */
export function runningConfigInterface(eng, d, name) {
  if (!d.ports[name] && !d.subifs?.[name]) return [`% Invalid input detected: no such interface`];
  const body = ['!', ...interfaceConfig(d, name), 'end'];
  return ['Building configuration...', '', `Current configuration : ${body.join('\n').length} bytes`, ...body];
}

/** A scenario starts with every IOS device saved: startup-config equals running-config until the player changes something. */
export function saveAllConfigs(eng) {
  eng.s.savedAt = eng.s.t;
  for (const d of Object.values(eng.s.devices)) if (d.os === 'ios') { delete d.cfgAt; d.startup = runningConfig(eng, d).slice(2); }
}

/** The saved configuration. The first line says how much of the memory it takes; both sizes are those of the real models. */
export function startupConfig(eng, d) {
  const [first, ...rest] = d.startup || runningConfig(eng, d).slice(2);
  return [`Using ${/\d+/.exec(first)[0]} out of ${d.kind === 'router' ? 262136 : 524288} bytes`, ...rest];
}

/** Every device here was set up with the domain of the plant. null: "no ip domain name". */
export const domainOf = d => (d.domain === undefined ? 'ops.example' : d.domain);

/** A switch prints its configuration in this order. The hash of the local account is a placeholder (type 5 is MD5). */
function switchConfig(d) {
  const L = [
    'version 15.0', 'no service pad', 'service timestamps debug datetime msec', 'service timestamps log datetime msec', 'no service password-encryption', '!', `hostname ${d.hostname}`, '!', 'boot-start-marker', 'boot-end-marker', '!',
    'username admin privilege 15 secret 5 $1$bac9$6e2qOIAhVE8NdotO4CZIW1', 'no aaa new-model', 'system mtu routing 1500', 'vtp mode transparent',
  ];
  if (d.snoop.vlans.length) L.push(`ip dhcp snooping vlan ${fmtRangeList(d.snoop.vlans)}`);
  if (d.snoop.opt82 === false) L.push('no ip dhcp snooping information option');
  if (d.snoop.enabled) L.push('ip dhcp snooping');
  L.push('no ip domain-lookup', ...(domainOf(d) ? [`ip domain-name ${domainOf(d)}`] : []), '!', `spanning-tree mode ${d.stp.mode}`, 'spanning-tree extend system-id');
  for (const [a, b] of d.stp.disabled || []) L.push(`no spanning-tree vlan ${a === b ? a : `${a}-${b}`}`);
  for (const [v, pr] of Object.entries(d.stp.priority || {})) L.push(`spanning-tree vlan ${v} priority ${pr}`);
  L.push('!', 'vlan internal allocation policy ascending', ...(d.lldp ? ['lldp run'] : []), '!');
  for (const [v, name] of Object.entries(d.vlans)) if (v !== '1') L.push(`vlan ${v}`, ...(name === `VLAN${v.padStart(4, '0')}` ? [] : [` name ${name}`]), '!'); // the default name shows only in "show vlan"
  L.push('ip ssh version 2', '!');
  for (const p of Object.values(d.ports)) if (p.kind !== 'console') L.push(...interfaceConfig(d, p.name), '!');
  return [...L, 'interface Vlan1', ' no ip address', ' shutdown', '!', 'no ip http server', 'no ip http secure-server', '!', ...lineConfig(d), 'end'];
}

export function runningConfig(eng, d) {
  const L = [];
  const w = wallClock(d.cfgAt ?? eng.s.savedAt ?? eng.s.t);
  L.push('Building configuration...', '');
  const body = [];
  body.push('!', `! Last configuration change at ${String(w.hh).padStart(2, '0')}:${String(w.mm).padStart(2, '0')}:${String(w.ss).padStart(2, '0')} UTC ${w.dow.slice(0, 3)} ${w.mon} ${w.day} ${w.year}`, '!');
  if (d.kind === 'switch') {
    body.push(...switchConfig(d));
    return [...L, `Current configuration : ${body.join('\n').length} bytes`, ...body];
  }
  body.push('version 15.7', 'service timestamps debug datetime msec', 'service timestamps log datetime msec', 'no service password-encryption', '!', `hostname ${d.hostname}`, '!', 'no ip domain lookup', ...(domainOf(d) ? [`ip domain name ${domainOf(d)}`] : []));
  if (d.ipv6Routing) body.push('ipv6 unicast-routing'); // ---- ipv6
  body.push('!');
  // ---- ospf (Act II): the local account and SSH server the vty lines rely on (placeholder hashes: type 9 = scrypt, type 5 = MD5 on the older switch image)
  body.push(`username admin privilege 15 secret ${d.kind === 'router' ? '9 $9$nhEmQVczB7dqsO$X.HsgL6x1il0RxkOSSvyQYwucySCt7qFm4v7pqCxkKM' : '5 $1$bac996e2$qOIAhVE8NdotO4CZIWy151'}`, '!', 'ip ssh version 2', '!');
  if (d.relayTrustAll) body.push('ip dhcp relay information trust-all', '!');
  if (d.lldp) body.push('lldp run', '!');
  if (d.ops) body.push(...managementLines(d.ops), '!');
  if (d.kind === 'switch') {
    if (d.snoop.vlans.length) body.push(`ip dhcp snooping vlan ${fmtRangeList(d.snoop.vlans)}`);
    if (d.snoop.opt82 === false) body.push('no ip dhcp snooping information option');
    if (d.snoop.enabled) body.push('ip dhcp snooping');
    body.push('vtp mode transparent', '!', `spanning-tree mode ${d.stp.mode}`, 'spanning-tree extend system-id');
    for (const [a, b] of d.stp.disabled || []) body.push(`no spanning-tree vlan ${a === b ? a : `${a}-${b}`}`);
    for (const [v, pr] of Object.entries(d.stp.priority || {})) body.push(`spanning-tree vlan ${v} priority ${pr}`);
    body.push('!');
    for (const [v, name] of Object.entries(d.vlans)) {
      if (v === '1') continue;
      body.push(`vlan ${v}`, ` name ${name}`, '!');
    }
  }
  for (const p of Object.values(d.ports)) {
    if (p.kind === 'console') continue;
    body.push(...interfaceConfig(d, p.name), '!');
    if (d.kind === 'router') {
      for (const s of Object.values(d.subifs).filter(x => x.parent === p.name).sort((a, b) => a.vlan - b.vlan)) body.push(...interfaceConfig(d, s.name), '!');
    }
  }
  if (d.kind === 'switch') body.push('interface Vlan1', ' no ip address', ' shutdown', '!');
  if (d.kind === 'router') {
    body.push(...routerOspfConfig(d)); // ---- ospf (Act II)
    for (const r of d.nat) body.push(`ip nat inside source list ${r.acl} interface ${longIf(r.iface)}${r.overload ? ' overload' : ''}`);
    for (const r of d.routes) body.push(`ip route ${fmtIp(r.net)} ${fmtMask(r.len)} ${r.iface ? longIf(r.iface) + (r.nh !== null && r.nh !== undefined ? ' ' + fmtIp(r.nh) : '') : fmtIp(r.nh)}${r.ad && r.ad !== 1 ? ' ' + r.ad : ''}${r.name ? ` name ${r.name}` : ''}`);
    body.push('!');
    body.push(...routesConfig6(d)); // ---- ipv6: ipv6 route lines
    for (const [name, acl] of Object.entries(d.acls)) {
      if (/^\d+$/.test(name)) {
        for (const e of acl.entries) body.push(`access-list ${name} ${aceText(acl, e)}`);
      } else {
        body.push(`ip access-list ${acl.kind} ${name}`);
        for (const e of [...acl.entries].sort((a, b) => a.seq - b.seq)) body.push(` ${aceText(acl, e)}`);
      }
      body.push('!');
    }
    body.push(...aclsConfig6(d)); // ---- ipv6: ipv6 access-lists
  }
  body.push(...lineConfig(d), 'end');
  const bytes = body.join('\n').length;
  L.push(`Current configuration : ${bytes} bytes`, ...body);
  return L;
}

// ------------------------------------------------------------------ interfaces

function ifStatus(eng, d, p) {
  const l = eng.linkAt(d.id, p.name);
  if (p.errDisabled) return { status: 'err-disabled', up: false, line: 'down', reason: 'err-disabled' };
  if (!p.adminUp) return { status: 'disabled', up: false, line: 'down', admin: true };
  if (!l) return { status: 'notconnect', up: false, line: 'down' };
  const ls = eng.linkStatus(l.id);
  if (!ls.up) return { status: 'notconnect', up: false, line: 'down' };
  const side = l.a.dev === d.id && l.a.port === p.name ? 'A' : 'B';
  return { status: d.kind === 'switch' && p.mode === 'access' && !knowsVlan(d, p.accessVlan) ? 'inactive' : 'connected', up: true, line: 'up', speed: ls.speed, duplex: ls['duplex' + side], ls };
}

/** A subinterface goes down with its port: shutting the port makes both administratively down. */
export const subShut = (d, s) => !s.adminUp || !d.ports[s.parent].adminUp;

export function showIpIntBrief(eng, d) {
  const L = [`${pad('Interface', 23)}${pad('IP-Address', 16)}OK? Method Status                Protocol`];
  const row = (name, ipText, status, proto) => L.push(`${pad(longIf(name), 23)}${pad(ipText, 16)}YES ${pad(ipText === 'unassigned' ? 'unset' : 'NVRAM', 7)}${pad(status, 22)}${proto}`);
  for (const p of Object.values(d.ports)) {
    if (p.kind === 'console') continue;
    const st = ifStatus(eng, d, p);
    const status = st.admin ? 'administratively down' : st.up ? 'up' : 'down';
    row(p.name, p.ip ? fmtIp(p.ip.addr) : 'unassigned', status, st.up ? 'up' : 'down');
    if (d.kind === 'router') {
      for (const s of Object.values(d.subifs).filter(x => x.parent === p.name).sort((a, b) => a.vlan - b.vlan)) {
        const sstatus = subShut(d, s) ? 'administratively down' : st.up ? 'up' : 'down';
        row(s.name, s.ip ? fmtIp(s.ip.addr) : 'unassigned', sstatus, s.adminUp && st.up ? 'up' : 'down');
      }
    }
  }
  if (d.kind === 'switch') row('Vlan1', 'unassigned', 'administratively down', 'down');
  return L;
}

export function showIntStatus(eng, d) {
  const L = [`${pad('Port', 10)}${pad('Name', 19)}${pad('Status', 13)}${pad('Vlan', 11)}${pad('Duplex', 8)}${pad('Speed', 6)}Type`];
  for (const p of Object.values(d.ports)) {
    if (p.kind === 'console') continue;
    const st = ifStatus(eng, d, p);
    const vlan = p.mode === 'trunk' && st.up ? 'trunk' : String(p.accessVlan); // a trunk without link shows its access VLAN
    let dup = p.duplex === 'auto' ? 'auto' : p.duplex;
    let spd = p.speed === 'auto' ? 'auto' : String(p.speed);
    if (st.up) {
      dup = (p.duplex === 'auto' ? 'a-' : '') + st.duplex;
      spd = (p.speed === 'auto' ? 'a-' : '') + st.speed;
    }
    L.push(`${pad(p.name, 10)}${pad(p.description.slice(0, 18), 19)}${pad(st.status, 13)}${pad(vlan, 11)}${lpad(dup, 6)} ${lpad(spd, 6)} 10/100/1000BaseTX`);
  }
  return L;
}

export function showInterface(eng, d, name) {
  const p = d.ports[name];
  const sub = d.subifs?.[name];
  if (!p && !sub) return ['% Invalid input detected: no such interface'];
  if (sub) {
    const parent = d.ports[sub.parent];
    const st = ifStatus(eng, d, parent);
    return [
      `${longIf(name)} is ${subShut(d, sub) ? 'administratively down' : st.up ? 'up' : 'down'}, line protocol is ${sub.adminUp && st.up ? 'up' : 'down'}`,
      `  Hardware is Gigabit Ethernet, address is ${macCisco(parent.mac)} (bia ${macCisco(parent.mac)})`,
      sub.description ? `  Description: ${sub.description}` : null,
      sub.ip ? `  Internet address is ${fmtIp(sub.ip.addr)}/${sub.ip.len}` : '  Internet address is unassigned',
      ...metrics(ifBwMtu(eng, d, sub, name), portLoad(parent, st.up)),
      sub.vlan === null ? '  Encapsulation ARPA, loopback not set' : `  Encapsulation 802.1Q Virtual LAN, Vlan ID  ${sub.vlan}.`,
      '  ARP type: ARPA, ARP Timeout 04:00:00',
      '  Keepalive set (10 sec)',
      '  Last clearing of "show interface" counters never',
    ].filter(Boolean);
  }
  const st = ifStatus(eng, d, p);
  const c = p.counters || {};
  const n = k => Math.floor(c[k] || 0);
  const lineState = st.admin ? 'administratively down' : st.up ? 'up' : 'down';
  const L = [
    `${longIf(name)} is ${lineState}, line protocol is ${st.up ? 'up' : 'down'}${d.kind === 'switch' ? ` (${st.up ? 'connected' : st.status})` : ''}`,
    `  Hardware is Gigabit Ethernet, address is ${macCisco(p.mac)} (bia ${macCisco(p.mac)})`,
  ];
  if (p.description) L.push(`  Description: ${p.description}`);
  if (p.ip) L.push(`  Internet address is ${fmtIp(p.ip.addr)}/${p.ip.len}`);
  const load = portLoad(p, st.up);
  L.push(...metrics(d.kind === 'switch' && !st.up ? { bw: 10000, dly: 1000 } : ifBwMtu(eng, d, p, name), load), '  Encapsulation ARPA, loopback not set', '  Keepalive set (10 sec)');
  if (st.up) {
    const dup = st.duplex === 'full' ? 'Full-duplex' : 'Half-duplex';
    L.push(`  ${dup}, ${st.speed}Mb/s, media type is 10/100/1000BaseTX`);
  } else L.push(`  ${{ auto: 'Auto', full: 'Full', half: 'Half' }[p.duplex]}-duplex, ${p.speed === 'auto' ? 'Auto-speed' : `${p.speed}Mb/s`}, media type is 10/100/1000BaseTX`); // fixed values show even without a link
  const bytes = k => {
    const key = k === 'inPkts' ? 'inOctets' : 'outOctets';
    if (c[key] !== undefined) return n(key) - (c.clearedBytes?.[key] || 0);
    return Math.max(0, n(k) - n('bcast')) * 512 + Math.min(n(k), n('bcast')) * 64;
  };
  L.push(
    '  input flow-control is off, output flow-control is unsupported',
    '  ARP type: ARPA, ARP Timeout 04:00:00',
    `  ${lastSeen(eng, d, p, st.up)}, output hang never`,
    `  Last clearing of "show interface" counters ${c.cleared !== undefined ? fmtAgo(eng.s.t - c.cleared) : 'never'}`,
    '  Input queue: 0/75/0/0 (size/max/drops/flushes); Total output drops: 0',
    '  Queueing strategy: fifo',
    '  Output queue: 0/40 (size/max)',
    ...['input', 'output'].map(x => {
      const avg = x === 'output' && p.outLoad ? p.outLoad : load;
      return `  5 minute ${x} rate ${Math.round(avg.bps / 1000) * 1000} bits/sec, ${Math.round(avg.pps)} packets/sec`;
    }),
    `     ${n('inPkts')} packets input, ${bytes('inPkts')} bytes, 0 no buffer`,
    `     Received ${n('bcast')} broadcasts (${Math.floor(n('bcast') * 0.3)} multicasts)`,
    `     ${n('runts')} runts, 0 giants, 0 throttles`,
    `     ${n('inErr')} input errors, ${n('crc')} CRC, 0 frame, 0 overrun, 0 ignored`,
    `     0 watchdog, ${Math.floor(n('bcast') * 0.3)} multicast, 0 pause input`,
    '     0 input packets with dribble condition detected',
    `     ${n('outPkts')} packets output, ${bytes('outPkts')} bytes, 0 underruns`,
    `     ${n('outErr')} output errors, ${n('collisions')} collisions, 1 interface resets`,
    '     0 unknown protocol drops',
    `     0 babbles, ${n('lateCol')} late collision, 0 deferred`,
    '     0 lost carrier, 0 no carrier, 0 pause output',
    '     0 output buffer failures, 0 output buffers swapped out',
  );
  return L;
}

/** Average traffic of the last five minutes; it fades slowly after a storm and when a link goes down. */
const portLoad = (p, up) => p.load ?? (up ? BASE_LOAD : { pps: 0, bps: 0 });

/** The two lines from which routing protocols take their numbers: delay and load belong to the speed of the link. */
function metrics({ bw, dly }, load) {
  const part = Math.min(255, Math.max(1, Math.round(load.bps / (bw * 1000) * 255)));
  return [`  MTU 1500 bytes, BW ${bw} Kbit/sec, DLY ${dly} usec,`, `     reliability 255/255, txload ${part}/255, rxload ${part}/255`];
}

/**
 * "Last input" counts what the device itself received: a switch hears it only from another Cisco device (CDP, BPDUs), not from a
 * PC whose frames it merely forwards. The seconds are plausible, not measured. Without a link the last output is when it went down.
 */
function lastSeen(eng, d, p, up) {
  const l = eng.linkAt(d.id, p.name), far = l && eng.s.devices[(l.a.dev === d.id && l.a.port === p.name ? l.b : l.a).dev];
  const down = p.lastUp ?? (p.counters?.outPkts ? 0 : null); // saves from before the field: down since the shift began
  const ago = sec => (down === null && !up ? 'never' : fmtAgo(up ? (Math.floor(eng.s.t) + p.name.length + d.index) % sec : eng.s.t - down));
  return `Last input ${d.kind === 'router' || far?.os === 'ios' ? ago(3) : 'never'}, output ${ago(2)}`;
}

function fmtAgo(sec) {
  const s = Math.max(0, Math.floor(sec)), days = Math.floor(s / 86400);
  if (days >= 7) return `${Math.floor(days / 7)}w${days % 7}d`;
  if (days) return `${days}d${String(Math.floor((s % 86400) / 3600)).padStart(2, '0')}h`;
  return `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

/** All trunks that are up, or one port whatever it is: asked by name, a switch also shows a port that is no trunk. */
export function showIntTrunk(eng, d, only) {
  const trunk = p => p.mode === 'trunk';
  const up = Object.values(d.ports).filter(p => p.kind === 'eth' && (only ? p.name === only : trunk(p) && ifStatus(eng, d, p).up));
  if (!up.length && !only) return ['', { t: 'note', text: 'trainer: no port of this switch is up as a trunk, so there is nothing to list. show running-config says which ports are meant to be trunks.' }];
  const L = ['', `${pad('Port', 12)}${pad('Mode', 13)}${pad('Encapsulation', 15)}${pad('Status', 14)}Native vlan`];
  for (const p of up) L.push(`${pad(p.name, 12)}${pad(trunk(p) ? 'on' : 'off', 13)}${pad(encapOf(p) === 'dot1q' ? '802.1q' : 'negotiate', 15)}${pad(trunk(p) && ifStatus(eng, d, p).up ? 'trunking' : 'not-trunking', 14)}${p.native}`);
  L.push('', `${pad('Port', 12)}Vlans allowed on trunk`);
  for (const p of up) L.push(`${pad(p.name, 12)}${!trunk(p) ? p.accessVlan : p.allowed === 'all' ? '1-4094' : fmtRangeList(p.allowed) || 'none'}`);
  L.push('', `${pad('Port', 12)}Vlans allowed and active in management domain`);
  for (const p of up) {
    const act = Object.keys(d.vlans).map(Number).filter(v => carries(d, p, v));
    L.push(`${pad(p.name, 12)}${fmtRangeList(act) || 'none'}`);
  }
  L.push('', `${pad('Port', 12)}Vlans in spanning tree forwarding state and not pruned`);
  for (const p of up) {
    const fw = Object.keys(d.vlans).map(Number).filter(v => carries(d, p, v) && (stpDisabled(d, v) || stpRecord(eng, d.id, v, p.name)?.st === 'forwarding'));
    L.push(`${pad(p.name, 12)}${fmtRangeList(fw) || 'none'}`);
  }
  return L;
}

export const RESERVED_VLANS = { 1002: ['fddi-default', 'fddi'], 1003: ['token-ring-default', 'tr'], 1004: ['fddinet-default', 'fdnet', 'ieee'], 1005: ['trnet-default', 'trnet', 'ibm'] };

/** Also lists a trunk without link: only a trunk that is up belongs to no single VLAN. */
export function showVlanBrief(eng, d) {
  const L = [`${pad('VLAN', 5)}${pad('Name', 33)}${pad('Status', 10)}Ports`, '---- -------------------------------- --------- -------------------------------'];
  for (const [v, name] of Object.entries(d.vlans)) {
    const ports = Object.values(d.ports).filter(p => p.kind === 'eth' && p.accessVlan === Number(v) && !(p.mode === 'trunk' && ifStatus(eng, d, p).up)).map(p => p.name);
    const chunks = [];
    for (let i = 0; i < ports.length; i += 4) chunks.push(ports.slice(i, i + 4).join(', '));
    L.push(`${pad(v, 5)}${pad(name, 33)}${pad('active', 10)}${chunks[0] || ''}`);
    for (const c of chunks.slice(1)) L.push(`${' '.repeat(48)}${c}`);
  }
  const orphan = Object.values(d.ports).filter(p => p.kind === 'eth' && p.mode === 'access' && !knowsVlan(d, p.accessVlan));
  for (const [id, [name]] of Object.entries(RESERVED_VLANS)) L.push(`${pad(id, 5)}${pad(name, 33)}act/unsup`);
  if (orphan.length) L.push({ t: 'note', text: `trainer: ${orphan.map(p => `${p.name} (VLAN ${p.accessVlan})`).join(', ')} ${orphan.length === 1 ? 'is' : 'are'} missing here because the VLAN is not in the database. Such a port passes no traffic; "show interfaces status" calls it inactive.` });
  return L;
}

/** show vlan: the brief table, then the type of each VLAN. The heading is repeated before the four reserved ones, as printed on a 2960. */
export function showVlan(eng, d) {
  const brief = showVlanBrief(eng, d), notes = brief.filter(l => typeof l !== 'string');
  const head = ['', 'VLAN Type  SAID       MTU   Parent RingNo BridgeNo Stp  BrdgMode Trans1 Trans2', '---- ----- ---------- ----- ------ ------ -------- ---- -------- ------ ------'];
  const row = (id, type, stp = '-') => `${pad(id, 5)}${pad(type, 6)}${pad(100000 + Number(id), 11)}1500  -      -      -        ${pad(stp, 5)}-        0      0`;
  return [
    ...brief.filter(l => typeof l === 'string'), ...head, ...Object.keys(d.vlans).map(v => row(v, 'enet')),
    ...head, ...Object.entries(RESERVED_VLANS).map(([id, [, type, stp]]) => row(id, type, stp)),
    '', 'Remote SPAN VLANs', '-'.repeat(78), '', 'Primary Secondary Type              Ports', '------- --------- ----------------- ------------------------------------------', ...notes,
  ];
}

// ------------------------------------------------------------------ spanning tree

/** The ports that run spanning tree in a VLAN. None: this switch has no instance for it. */
const stpPorts = (eng, d, v) => (!knowsVlan(d, v) || stpDisabled(d, v) ? [] : Object.values(d.ports).filter(p => stpRecord(eng, d.id, v, p.name)));

export function showSpanningTree(eng, d, vlan) {
  eng.ensure();
  const vlans = vlan ? [vlan] : Object.keys(d.vlans).map(Number);
  const L = [];
  let any = false;
  for (const v of vlans) {
    const ports = stpPorts(eng, d, v);
    if (!ports.length) { if (vlan) L.push(`Spanning tree instance(s) for vlan ${v} does not exist.`); continue; }
    any = true;
    const info = eng.stpInfo?.[v] || {};
    const rootId = info.rootOf?.[d.id] ?? d.id;
    const root = eng.s.devices[rootId];
    const myPrio = bridgePriority(d, v);
    const rootPrio = bridgePriority(root, v);
    const cost = info.dist?.[d.id] ?? 0;
    const rootPort = ports.find(p => stpRecord(eng, d.id, v, p.name).role === 'root');
    const proto = d.stp.mode === 'rapid-pvst' ? 'rstp' : 'ieee';
    L.push(`VLAN${String(v).padStart(4, '0')}`, `  Spanning tree enabled protocol ${proto}`);
    L.push(`  Root ID    Priority    ${rootPrio}`, `             Address     ${macCisco(root.mac)}`);
    if (rootId === d.id) L.push('             This bridge is the root');
    else L.push(`             Cost        ${cost}`, `             Port        ${Object.keys(d.ports).indexOf(rootPort?.name) + 1} (${longIf(rootPort?.name || '')})`);
    L.push('             Hello Time   2 sec  Max Age 20 sec  Forward Delay 15 sec', '');
    L.push(`  Bridge ID  Priority    ${myPrio}  (priority ${myPrio - v} sys-id-ext ${v})`, `             Address     ${macCisco(d.mac)}`, '             Hello Time   2 sec  Max Age 20 sec  Forward Delay 15 sec', '             Aging Time  300 sec', '');
    L.push(`${pad('Interface', 20)}Role Sts Cost      Prio.Nbr Type`, '------------------- ---- --- --------- -------- --------------------------------');
    const roleCode = { root: 'Root', designated: 'Desg', alternate: 'Altn', backup: 'Back' };
    const stCode = { forwarding: 'FWD', blocking: 'BLK', listening: 'LIS', learning: 'LRN' };
    for (const p of ports) {
      const r = stpRecord(eng, d.id, v, p.name);
      const l = eng.linkAt(d.id, p.name);
      const c = portCost(l ? eng.linkStatus(l.id).speed : 1000);
      // RSTP has no listening state: discarding. A PVID-inconsistent port is "broken": BKN* and *PVID_Inc.
      const sts = r.inc ? 'BKN*' : (r.st === 'blocking' || r.st === 'listening') && d.stp.mode === 'rapid-pvst' ? 'BLK' : stCode[r.st];
      const type = `${ifStatus(eng, d, p).duplex === 'half' ? 'Shr' : 'P2p'}${r.edge ? ' Edge' : ''}${d.stp.mode === 'rapid-pvst' && r.peer === 'pvst' ? ' Peer(STP)' : ''}${r.inc ? ` *${r.inc}_Inc` : ''}`;
      L.push(`${pad(p.name, 20)}${pad(roleCode[r.role] || 'Desg', 5)}${pad(sts, 4)}${pad(c, 10)}${pad(`128.${Object.keys(d.ports).indexOf(p.name) + 1}`, 9)}${type}`);
    }
    L.push('');
  }
  if (!any && !vlan) L.push('No spanning tree instance exists.');
  return L;
}

/** show spanning-tree summary: who is root where, the global settings, and how many ports of each VLAN stand in which state. */
export function showStpSummary(eng, d) {
  eng.ensure();
  const name = v => `VLAN${String(v).padStart(4, '0')}`, rapid = d.stp.mode === 'rapid-pvst';
  const vlans = Object.keys(d.vlans).map(Number).filter(v => stpPorts(eng, d, v).length);
  const roots = vlans.filter(v => (eng.stpInfo?.[v]?.rootOf?.[d.id] ?? d.id) === d.id);
  const ranges = roots.filter(v => !roots.includes(v - 1)).map(a => { let b = a; while (roots.includes(b + 1)) b++; return a === b ? name(a) : `${name(a)}-${name(b)}`; });
  const setting = (what, on) => `${pad(what, 28)} is ${on ? 'enabled' : 'disabled'}`;
  const rule = '---------------------- -------- --------- -------- ---------- ----------';
  const row = (what, n) => `${pad(what, 22)} ${lpad(n[0], 7)} ${lpad(n[1], 9)} ${lpad(n[2], 8)} ${lpad(n[3], 10)} ${lpad(n[4], 10)}`;
  const counts = vlans.map(v => {
    const n = [0, 0, 0, 0, 0];
    for (const p of stpPorts(eng, d, v)) {
      const { st, inc } = stpRecord(eng, d.id, v, p.name);
      n[inc || st === 'blocking' || (rapid && st === 'listening') ? 0 : st === 'listening' ? 1 : st === 'learning' ? 2 : 3]++; // RSTP has no listening state: discarding
      n[4]++;
    }
    return n;
  });
  const L = [
    `Switch is in ${d.stp.mode} mode`, `Root bridge for: ${ranges.join(', ') || 'none'}`,
    setting('Extended system ID', true), setting('Portfast Default'), setting('PortFast BPDU Guard Default'), setting('Portfast BPDU Filter Default'), setting('Loopguard Default'),
    setting('EtherChannel misconfig guard', true), setting('UplinkFast'), setting('BackboneFast'), 'Configured Pathcost method used is short', '',
    'Name                   Blocking Listening Learning Forwarding STP Active', rule, ...vlans.map((v, i) => row(name(v), counts[i])),
  ];
  if (vlans.length) L.push(rule, row(`${vlans.length} vlan${vlans.length === 1 ? '' : 's'}`, counts.reduce((a, b) => a.map((x, i) => x + b[i]))));
  else L.push({ t: 'note', text: `trainer: the table is empty because no VLAN has a running spanning tree here. ${(d.stp.disabled || []).length ? 'The running configuration says where it was switched off: show running-config | include spanning-tree' : 'It needs at least one port that is up.'}` });
  return L;
}

/** Whether PortFast is in effect, which is not the same as configured: the plain command does nothing on a trunk. */
export function showPortfast(eng, d, port) {
  eng.ensure();
  const rows = Object.keys(d.vlans).map(Number).map(v => [v, stpRecord(eng, d.id, v, port)]).filter(([, r]) => r);
  if (!rows.length) return [`no spanning tree info available for ${longIf(port)}`];
  return rows.map(([v, r]) => `${pad(`VLAN${String(v).padStart(4, '0')}`, 20)}${r.edge ? 'enabled' : 'disabled'}`);
}

// ------------------------------------------------------------------ MAC / ARP / CDP

/** Derive the MAC table from real flooding: where would frames from each endpoint arrive? */
export function macTable(eng, sw) {
  const rows = [];
  const seen = new Set();
  for (const d of Object.values(eng.s.devices)) {
    const emitters = [];
    if (d.kind === 'host' || d.kind === 'fleet') {
      if (d.powered === false) continue;
      emitters.push({ port: d.nic, tag: null, mac: d.ports[d.nic].mac });
      if (d.kind === 'fleet') for (const m of d.leases.slice(0, 3)) emitters.push({ port: d.nic, tag: null, mac: m.mac });
    } else if (d.kind === 'router') {
      for (const i of l3Ifaces(eng, d)) if (i.up) emitters.push({ port: i.port, tag: i.tag, mac: d.ports[i.port].mac });
    } else continue;
    for (const em of emitters) {
      const fl = eng.flood(d.id, em.port, em.tag);
      for (const ep of [...fl.endpoints, ...fl.drops.map(x => ({ path: x.path || [] }))]) {
        for (const h of ep.path || []) {
          if (h.to.dev !== sw.id) continue;
          const key = `${h.vlan}|${em.mac}`;
          if (seen.has(key)) continue;
          seen.add(key);
          rows.push({ vlan: h.vlan, mac: em.mac, port: h.to.port });
        }
      }
    }
  }
  // While a VLAN loops, every MAC in it moves between this switch's looping ports (the MACFLAP log lines).
  for (const [v, links] of eng.storms()) {
    const loop = [...new Set([...links].flatMap(id => { const l = eng.s.links[id]; return [[l.a, l.b], [l.b, l.a]]; }).filter(([me, far]) => me.dev === sw.id && ['switch', 'bridge'].includes(eng.s.devices[far.dev].kind)).map(([me]) => me.port))].sort();
    if (loop.length > 1) for (const r of rows) if (r.vlan === v) r.port = loop[(Math.floor(eng.s.t) + parseInt(r.mac.slice(-2), 16)) % loop.length];
  }
  rows.sort((a, b) => a.vlan - b.vlan || a.port.localeCompare(b.port, undefined, { numeric: true }));
  return rows;
}

/** Addresses the switch keeps for itself: CDP and VTP, PVST+, the reserved block of IEEE 802.1D, broadcast. They go to its own CPU. */
const OWN_MACS = ['01000ccccccc', '01000ccccccd', ...Array.from({ length: 17 }, (_, i) => `0180c20000${i.toString(16).padStart(2, '0')}`), 'ffffffffffff'];

/** The plain form and "vlan N" begin with the switch's own addresses; "dynamic", "interface" and "address" leave them out. */
export function showMacTable(eng, sw, filter = {}, dynamic = false) {
  const own = dynamic || filter.mac || filter.port || (filter.vlan && !knowsVlan(sw, filter.vlan)) ? [] : OWN_MACS;
  let rows = macTable(eng, sw);
  if (filter.mac) rows = rows.filter(r => r.mac === filter.mac);
  if (filter.port) rows = rows.filter(r => r.port === filter.port);
  if (filter.vlan) rows = rows.filter(r => r.vlan === filter.vlan);
  const L = ['          Mac Address Table', '-------------------------------------------', '', 'Vlan    Mac Address       Type        Ports', '----    -----------       --------    -----'];
  for (const mac of own) L.push(`${lpad(filter.vlan ?? 'All', 4)}    ${macCisco(mac)}    STATIC      CPU`);
  for (const r of rows) L.push(`${lpad(r.vlan, 4)}    ${macCisco(r.mac)}    DYNAMIC     ${r.port}`);
  L.push(`Total Mac Addresses for this criterion: ${own.length + rows.length}`);
  return L;
}

export const ARP_HEAD = `${pad('Protocol', 10)}${pad('Address', 17)}${pad('Age (min)', 11)}${pad('Hardware Addr', 16)}${pad('Type', 7)}Interface`;

export function showArp(eng, d, only = null) {
  const L = [ARP_HEAD];
  for (const i of l3Ifaces(eng, d)) {
    if (!i.up) continue;
    L.push(`${pad('Internet', 10)}${pad(fmtIp(i.addr), 17)}${pad('-', 11)}${pad(macCisco(d.ports[i.port].mac), 16)}${pad('ARPA', 7)}${longIf(i.name)}`);
    // learned entries: what this router resolved itself or saw in a request (IOS keeps them for 4 hours, no NUD)
    for (const e of Object.values(d.neigh || {}).filter(x => x.iface === i.name)) {
      const inc = e.state === 'FAILED';
      if (!inc && eng.s.t - e.t > 14400) continue;
      L.push(`${pad('Internet', 10)}${pad(fmtIp(e.ip), 17)}${pad(inc ? '0' : Math.floor((eng.s.t - e.t) / 60), 11)}${pad(inc ? 'Incomplete' : macCisco(e.mac), 16)}${inc ? 'ARPA' : `${pad('ARPA', 7)}${longIf(i.name)}`}`);
    }
  }
  return only === null ? L : [L[0], ...L.slice(1).filter(x => x.includes(` ${fmtIp(only)} `))];
}

/**
 * Real hardware with this port layout: ISR G2 routers with four and three onboard ports, a Catalyst 3560G. Versions, build
 * dates and memory are those of published printouts (docs/SIMULATION_MODEL.md, "Output wording sources"); the serial numbers
 * are made up, no Cisco number begins with HMN.
 */
const HARDWARE = {
  'CISCO3925-CHASSIS': {
    ios: 'C3900e Software (C3900e-UNIVERSALK9-M), Version 15.7(3)M8, RELEASE SOFTWARE (fc1)', year: 2021, built: 'Tue 02-Mar-21 07:51', module: 'c3900e',
    rom: 'System Bootstrap, Version 15.1(1r)T4, RELEASE SOFTWARE (fc1)', image: 'flash0:c3900e-universalk9-mz.SPA.157-3.M8.bin',
    cpu: 'Cisco CISCO3925-CHASSIS (revision 1.0) with C3900-SPE200/K9 with 689152K/293888K bytes of memory.', pid: 'C3900-SPE200/K9', serial: 'HMN1612A0E1',
    dram: 'DRAM configuration is 72 bits wide with parity enabled.', nvram: '256K', card: '255744K', reg: '0x2102',
  },
  'CISCO2911/K9': {
    ios: 'C2900 Software (C2900-UNIVERSALK9-M), Version 15.7(3)M8, RELEASE SOFTWARE (fc1)', year: 2021, built: 'Tue 02-Mar-21 07:51', module: 'c2900',
    rom: 'System Bootstrap, Version 15.0(1r)M16, RELEASE SOFTWARE (fc1)', image: 'flash0:c2900-universalk9-mz.SPA.157-3.M8.bin',
    cpu: 'Cisco CISCO2911/K9 (revision 1.0) with 483328K/40960K bytes of memory.', pid: 'CISCO2911/K9', serial: 'HMN1612A0B1',
    dram: 'DRAM configuration is 64 bits wide with parity enabled.', nvram: '255K', card: '250880K', reg: '0x2102',
  },
  'WS-C3560G-24PS': {
    ios: 'C3560 Software (C3560-IPSERVICESK9-M), Version 15.0(2)SE11, RELEASE SOFTWARE (fc3)', year: 2017, built: 'Sat 19-Aug-17 09:21',
    rom: 'Bootstrap program is C3560 boot loader\nBOOTLDR: C3560 Boot Loader (C3560-HBOOT-M) Version 12.2(25r)SEE4, RELEASE SOFTWARE (fc1)',
    image: 'flash:c3560-ipservicesk9-mz.150-2.SE11.bin', cpu: 'cisco WS-C3560G-24PS (PowerPC405) processor (revision K0) with 131072K bytes of memory.', reg: '0xF',
  },
};

/** The four lines with which IOS introduces itself: at the head of `show version`, and to a neighbor over CDP. */
const banner = hw => [
  `Cisco IOS Software, ${hw.ios}`, 'Technical Support: http://www.cisco.com/techsupport',
  `Copyright (c) 1986-${hw.year} by Cisco Systems, Inc.`, `Compiled ${hw.built} by prod_rel_team`,
];

/** The whole printout except the notice about export law and the license suites; nothing in the game asks for those. */
export function showVersion(eng, d) {
  const hw = HARDWARE[d.model], count = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
  const up = 41 * 7 * 1440 + 3 * 1440 + 2 * 60 + 17 + Math.floor(eng.s.t / 60);
  const parts = [[Math.floor(up / 10080), 'week'], [Math.floor(up / 1440) % 7, 'day'], [Math.floor(up / 60) % 24, 'hour'], [up % 60, 'minute']];
  const ports = count(Object.values(d.ports).filter(p => p.kind === 'eth').length, 'Gigabit Ethernet interface');
  const head = [
    ...banner(hw), '', ...`ROM: ${hw.rom}`.split('\n'), '',
    `${d.hostname} uptime is ${parts.filter(([n, one]) => n || one === 'minute').map(x => count(...x)).join(', ')}`, 'System returned to ROM by power-on', `System image file is "${hw.image}"`, '', hw.cpu,
  ];
  if (d.kind === 'switch') {
    const [, image, version] = /\((\S+)\), Version (\S+),/.exec(hw.ios), serial = `HMN1612A0S${d.index}`;
    return [
      ...head, `Processor board ID ${serial}`, 'Last reset from power-on', '1 Virtual Ethernet interface', ports, 'The password-recovery mechanism is enabled.', '',
      '512K bytes of flash-simulated non-volatile configuration memory.',
      `${pad('Base ethernet MAC Address', 32)}: ${d.mac.toUpperCase().match(/../g).join(':')}`, `${pad('Model number', 32)}: ${d.model}-S`, `${pad('System serial number', 32)}: ${serial}`, '', '',
      `Switch Ports ${pad('Model', 19)}${pad('SW Version', 22)}SW Image`, `------ ----- ${pad('-----', 19)}${pad('----------', 22)}----------`,
      `*    1 ${pad(ports.split(' ')[0], 6)}${pad(d.model, 19)}${pad(version, 22)}${image}`, '', '', `Configuration register is ${hw.reg}`,
    ];
  }
  const row = (a, b, c, e) => `${pad(a, 14)}${pad(b, 14)}${pad(c, 15)}${e}`, line = '-'.repeat(49), wide = '-'.repeat(72);
  return [
    ...head, `Processor board ID ${hw.serial}`, ports, hw.dram, `${hw.nvram} bytes of non-volatile configuration memory.`, `${hw.card} bytes of ATA System CompactFlash 0 (Read/Write)`, '', '',
    'License Info:', '', 'License UDI:', '', line, `${pad('Device#', 10)}${pad('PID', 22)}SN`, line, `${pad('*1', 10)}${pad(hw.pid, 22)}${hw.serial}`, '', '',
    `Technology Package License Information for Module:'${hw.module}'`, '', wide, `${pad('Technology', 14)}${pad('Technology-package', 29)}Technology-package`, row('', 'Current', 'Type', 'Next reboot'), wide,
    row('ipbase', 'ipbasek9', 'Permanent', 'ipbasek9'), ...['security', 'uc', 'data'].map(x => row(x, 'None', 'None', 'None')), '', `Configuration register is ${hw.reg}`,
  ];
}

export function showClock(eng,d) {
  const { synced,offset } = d?.ops ? clockReport(eng,d) : { offset:0 };
  const w = wallClock(eng.s.t + offset);
  const p2 = n => String(n).padStart(2, '0');
  return `${synced ? '' : '*'}${p2(w.hh)}:${p2(w.mm)}:${p2(w.ss)}.${String(Math.floor((eng.s.t % 1) * 1000)).padStart(3, '0')} UTC ${w.dow.slice(0, 3)} ${w.mon} ${w.day} ${w.year}`;
}

export function showNtp(eng,d,assoc) {
  if (!d.ops?.servers.length) return ['%NTP is not enabled.'];
  const { synced } = clockReport(eng,d);
  const {server}=managementSite(eng);
  if (!assoc) return synced ?
    ['Clock is synchronized, stratum 3, reference is ' + fmtIp(server), 'clock offset is 0.0000 msec'] :
    ['Clock is unsynchronized, stratum 16, no reference clock'];
  return ['     address          ref clock       st  when  poll reach',
    ...d.ops.servers.map(ip => {
      const current = synced && ip === server;
      return (current ? '*~' : ' ~') + '   ' + pad(fmtIp(ip),17) +
        (current ? '192.0.2.30       2    0    64   377' : '.INIT.          16    -    64     0');
    }), ' * sys.peer, ~ configured'];
}

export function showCdp(eng, d, only = null) {
  const L = [
    'Capability Codes: R - Router, T - Trans Bridge, B - Source Route Bridge',
    '                  S - Switch, H - Host, I - IGMP, r - Repeater, P - Phone,',
    '                  D - Remote, C - CVTA, M - Two-port Mac Relay', '',
    `${pad('Device ID', 17)}${pad('Local Intrfce', 18)}${pad('Holdtme', 11)}${pad('Capability', 12)}${pad('Platform', 10)}Port ID`,
  ];
  const found = cdpNeighbors(eng, d, only);
  for (const { p, od, peer } of found) {
    L.push(`${pad(od.hostname, 17)}${pad(cdpIf(p.name), 18)}${pad(cdpHold(od), 11)}${pad(lpad(od.kind === 'router' ? 'R B S I' : 'S I', 9), 12)}${pad(od.model.slice(0, 9), 10)}${cdpIf(peer.port)}`);
  }
  if (d.kind === 'router') L.push('', `Total cdp entries displayed : ${found.length}`); // the older image of the switches prints no total
  return L;
}

/** What each neighbor says about itself. The address, the native VLAN and the duplex setting stand only here. */
export function showCdpDetail(eng, d, only = null, name = null) {
  const L = [], found = cdpNeighbors(eng, d, only).filter(x => !name || x.od.hostname.toLowerCase() === name.toLowerCase());
  for (const { p, od, peer } of found) {
    const op = od.ports[peer.port], router = od.kind === 'router';
    const first = l3Ifaces(eng, od).find(i => i.port === peer.port);
    const addr = first ? [`  IP address: ${fmtIp(first.addr)}`] : [];
    L.push('-------------------------', `Device ID: ${od.hostname}`, 'Entry address(es): ', ...addr,
      `Platform: ${router ? 'Cisco' : 'cisco'} ${od.model},  Capabilities: ${router ? 'Router Source-Route-Bridge Switch IGMP' : 'Switch IGMP'} `,
      `Interface: ${longIf(p.name)},  Port ID (outgoing port): ${longIf(peer.port)}`, `Holdtime : ${cdpHold(od)} sec`, '',
      'Version :', ...banner(HARDWARE[od.model]), '', 'advertisement version: 2',
      ...(router ? [] : [`Protocol Hello:  OUI=0x00000C, Protocol ID=0x0112; payload len=27, value=00000000FFFFFFFF010221FF000000000000${od.mac.toUpperCase()}FF0000`, "VTP Management Domain: ''", `Native VLAN: ${op.mode === 'trunk' ? op.native : op.accessVlan}`]),
      `Duplex: ${ifStatus(eng, od, op).duplex ?? 'full'}`, 'Management address(es): ', ...addr, '');
  }
  if (d.kind === 'router') L.push('', `Total cdp entries displayed : ${found.length}`);
  return L;
}

const cdpHold = od => String(120 + (od.index * 7) % 50);
/** Cisco devices at the other end of a cable that is up. `only`: the neighbors on this port. */
function cdpNeighbors(eng, d, only) {
  const out = [];
  for (const p of Object.values(d.ports)) {
    if (only && p.name !== only) continue;
    const l = eng.linkAt(d.id, p.name);
    if (!l || !eng.linkStatus(l.id).up) continue;
    const peer = l.a.dev === d.id && l.a.port === p.name ? l.b : l.a, od = eng.s.devices[peer.dev];
    if (od.os === 'ios') out.push({ p, od, peer });
  }
  return out;
}

/** What a powered device of each class is granted, in watts (IEEE 802.3af). The WS-C3560G-24PS has 370 W for all its ports. */
const POE_ALL = 370;

export function showPowerInline(eng, d) {
  const w = x => x.toFixed(1), rows = [];
  let used = 0;
  for (const p of Object.values(d.ports)) {
    if (p.kind !== 'eth') continue;
    const cls = inlineClass(eng,d,p);
    if (cls) used += POE[cls];
    rows.push(`${pad(p.name, 10)}${pad(p.poeOff ? 'off' : 'auto', 7)}${pad(cls ? 'on' : 'off', 11)}${pad(w(cls ? POE[cls] : 0), 8)}${pad(cls ? 'Ieee PD' : 'n/a', 20)}${pad(cls || 'n/a', 6)}${w(POE[3])}`);
  }
  return ['', `Available:${w(POE_ALL)}(w)  Used:${w(used)}(w)  Remaining:${w(POE_ALL - used)}(w)`, '', 'Interface Admin  Oper       Power   Device              Class Max', `${' '.repeat(28)}(Watts)`,
    '--------- ------ ---------- ------- ------------------- ----- ----', ...rows, ''];
}

const LLDP_OFF = '% LLDP is not enabled';

export function showLldp(eng, d) {
  return d.lldp ? ['', 'Global LLDP Information:', '    Status: ACTIVE', '    LLDP advertisements are sent every 30 seconds', '    LLDP hold time advertised is 120 seconds', '    LLDP interface reinitialisation delay is 2 seconds'] : [LLDP_OFF];
}

/** Off until somebody types "lldp run", on both sides: whoever does not speak it is not seen. Phones speak it by themselves. */
export function showLldpNeighbors(eng, d) {
  if (!d.lldp) return [LLDP_OFF];
  const rows = [];
  for (const p of Object.values(d.ports)) {
    const l = eng.linkAt(d.id, p.name);
    if (!l || !eng.linkStatus(l.id).up) continue;
    const peer = l.a.dev === d.id && l.a.port === p.name ? l.b : l.a;
    const od = eng.s.devices[peer.dev];
    if (!od.lldp) continue;
    const ios = od.os === 'ios';
    rows.push(`${pad(od.hostname.slice(0, 20), 20)}${pad(p.name, 15)}${pad(String(91 + (od.index * 7) % 30), 11)}${pad(ios ? (od.kind === 'router' ? 'R' : 'B') : 'B,T', 16)}${ios ? peer.port : macCisco(od.ports[peer.port].mac)}`);
  }
  return ['', 'Capability codes:', '    (R) Router, (B) Bridge, (T) Telephone, (C) DOCSIS Cable Device', '    (W) WLAN Access Point, (P) Repeater, (S) Station, (O) Other', '',
    `${pad('Device ID', 20)}${pad('Local Intf', 15)}${pad('Hold-time', 11)}${pad('Capability', 16)}Port ID`, ...rows, '', `Total entries displayed: ${rows.length}`, ''];
}

/** The switch keeps its VLANs to itself (transparent), so its revision stays 0. The digest is made up. */
export function showVtp(eng, d) {
  return [
    'VTP Version capable             : 1 to 3', 'VTP version running             : 1', 'VTP Domain Name                 : ', 'VTP Pruning Mode                : Disabled', 'VTP Traps Generation            : Disabled',
    `Device ID                       : ${macCisco(d.mac)}`, 'Configuration last modified by 0.0.0.0 at 0-0-00 00:00:00', '', 'Feature VLAN:', '--------------',
    'VTP Operating Mode                : Transparent', 'Maximum VLANs supported locally   : 1005', `Number of existing VLANs          : ${Object.keys(d.vlans).length + 4}`, 'Configuration Revision            : 0',
    'MD5 digest                        : 0x37 0x67 0xB2 0x89 0xD5 0xBF 0x20 0x9C', `${' '.repeat(36)}0x0D 0xFE 0x01 0x28 0x16 0x42 0x8D 0x98`,
  ];
}

export function showLogging(eng, d) {
  const n = (d.logging || []).length, trap = d.ops?.level ?? 6; // informational is what IOS sends when nobody has set a level
  const sent = (d.logging || []).filter(e => Number(/%\w+-(\d)-/.exec(e.text)?.[1] ?? 7) <= trap).length;
  const L = [
    'Syslog logging: enabled (0 messages dropped, 0 flushes, 0 overruns)',
    `    Console logging: level debugging, ${n} messages logged`,
    '    Monitor logging: level debugging, 0 messages logged',
    `    Buffer logging: level debugging, ${n} messages logged`,
    '    File logging: disabled',
    `    Trap logging: level ${LEVELS[trap]}, ${sent} message lines logged`,
    ...(d.ops?.hosts || []).map(ip => '        Logging to ' + fmtIp(ip) + ' (udp port 514)'),
    '', 'Log Buffer (4096 bytes):', '',
  ];
  for (const e of d.logging || []) L.push(e.text);
  return L;
}

// ------------------------------------------------------------------ routing

function classfulOf(net) {
  const first = net >>> 24;
  if (first < 128) return { net: (net & 0xff000000) >>> 0, len: 8 };
  if (first < 192) return { net: (net & 0xffff0000) >>> 0, len: 16 };
  return { net: (net & 0xffffff00) >>> 0, len: 24 };
}

/** Static route tail: "[1/0] via 198.51.100.1", "... via 198.51.100.1, Gi0/0" or "is directly connected, Gi0/0". */
function staticVia(r) {
  if (r.nh === null || r.nh === undefined) return `is directly connected, ${longIf(r.iface)}`;
  return `[${r.ad}/0] via ${fmtIp(r.nh)}${r.exitIf ? `, ${longIf(r.iface)}` : ''}`;
}

export function showIpRoute(eng, d, only = null) {
  const { table: all, notInstalled } = eng.routes(d.id);
  const table = only ? all.filter(r => only.includes(r.type)) : all;
  const L = [
    'Codes: L - local, C - connected, S - static, R - RIP, M - mobile, B - BGP',
    '       D - EIGRP, EX - EIGRP external, O - OSPF, IA - OSPF inter area',
    '       N1 - OSPF NSSA external type 1, N2 - OSPF NSSA external type 2',
    '       E1 - OSPF external type 1, E2 - OSPF external type 2',
    '       i - IS-IS, su - IS-IS summary, L1 - IS-IS level-1, L2 - IS-IS level-2',
    '       ia - IS-IS inter area, * - candidate default, U - per-user static route',
    '       o - ODR, P - periodic downloaded static route, H - NHRP, l - LISP',
    '       + - replicated route, % - next hop override', '',
  ];
  const def = all.find(r => r.len === 0); // the header is about the whole table, also in a filtered view
  L.push(def ? `Gateway of last resort is ${fmtIp(def.nh ?? 0)} to network 0.0.0.0` : 'Gateway of last resort is not set', '');
  if (!def || !table.includes(def)) ; // no default route, or not one of the kind asked for
  else if (def.type === 'O') L.push(`${def.code.padEnd(6)}0.0.0.0/0 ${ospfRouteText(eng, def)}`);
  else L.push(`S*    0.0.0.0/0 ${staticVia(def)}`);
  // routes of equal rank share the traffic; IOS prints the prefix once and lines the others up under it
  const viaText = r => (r.type === 'O' ? ospfRouteText(eng, r) : staticVia(r));
  if (def && table.includes(def)) for (const r of table) if (r.len === 0 && r !== def) L.push(' '.repeat(16) + viaText(r));
  const groups = new Map();
  for (const r of table) {
    if (r.len === 0) continue;
    const c = classfulOf(r.net);
    const k = `${c.net}/${c.len}`;
    if (!groups.has(k)) groups.set(k, { c, routes: [] });
    groups.get(k).routes.push(r);
  }
  for (const { c, routes } of [...groups.values()].sort((a, b) => a.c.net - b.c.net)) {
    // the header describes the whole major network in the table, also in a filtered view (show ip route ospf)
    const inMajor = all.filter(r => r.len !== 0 && classfulOf(r.net).net === c.net && classfulOf(r.net).len === c.len);
    const masks = new Set(inMajor.map(r => r.len)), subnets = new Set(inMajor.map(r => `${r.net}/${r.len}`)).size;
    if (masks.size > 1) L.push(`      ${fmtIp(c.net)}/${c.len} is variably subnetted, ${subnets} subnets, ${masks.size} masks`);
    else L.push(`      ${fmtIp(c.net)}/${[...masks][0]} is subnetted, ${subnets} subnets`);
    routes.sort((a, b) => a.net - b.net || a.len - b.len);
    for (const [i, r] of routes.entries()) {
      const pfx = masks.size > 1 ? `${fmtIp(r.net)}/${r.len}` : fmtIp(r.net);
      const before = routes[i - 1];
      if (before && before.net === r.net && before.len === r.len && before.type === r.type && 'SO'.includes(r.type)) { L.push(' '.repeat(10 + pfx.length) + viaText(r)); continue; }
      if (r.type === 'S') L.push(`S        ${pfx} ${staticVia(r)}`);
      else if (r.type === 'O') L.push(`${r.code.padEnd(9)}${pfx} ${ospfRouteText(eng, r)}`);
      else L.push(`${r.type}        ${pfx} is directly connected, ${longIf(r.iface)}`);
    }
  }
  return { lines: L, notInstalled };
}

const classful = ip => (ip >>> 24 < 128 ? ip >>> 24 : ip >>> 24 < 192 ? ip >>> 16 : ip >>> 8);

/** show ip route <address>: the longest-match entry, trimmed to the lines that matter. */
export function showIpRouteEntry(eng, d, ip) {
  const table = eng.routes(d.id).table;
  const best = lookup(table, ip);
  // IOS does not report the default route for a specific address: only `show ip route 0.0.0.0` prints that entry.
  if (!best || (best.len === 0 && ip !== 0)) return [table.some(r => r.len > 0 && classful(r.net) === classful(ip)) ? '% Subnet not in table' : '% Network not in table'];
  if (best.type === 'O') return ospfRouteEntry(eng, d, best);
  const pfx = best.len === 0 ? '0.0.0.0/0, supernet' : `${fmtIp(best.net)}/${best.len}`;
  const via = best.nh !== null && best.nh !== undefined ? `${fmtIp(best.nh)}${best.exitIf ? `, via ${longIf(best.iface)}` : ''}` : `directly connected, via ${longIf(best.iface)}`;
  const known = best.type === 'S'
    ? `  Known via "static", distance ${best.ad}, metric 0${best.nh == null ? ' (connected)' : ''}${best.len === 0 ? ', candidate default path' : ''}`
    : `  Known via "connected", distance 0, metric 0 (connected${best.type === 'C' ? ', via interface' : ''})`;
  return [`Routing entry for ${pfx}`, known, '  Routing Descriptor Blocks:', `  * ${via}`, '      Route metric is 0, traffic share count is 1'];
}

/** show ip interface [<if>] (IOS 15 layout, trimmed to the lines a troubleshooter reads). */
export function showIpInterface(eng, d, name) {
  const names = name ? [name] : Object.values(d.ports).filter(p => p.kind === 'eth').flatMap(p => [p.name, ...Object.values(d.subifs || {}).filter(x => x.parent === p.name).sort((a, b) => a.vlan - b.vlan).map(x => x.name)]);
  const L = [];
  for (const n of names) {
    const c = d.ports[n] || d.subifs?.[n];
    if (!c) return ['% Invalid input detected: no such interface'];
    const st = ifStatus(eng, d, d.ports[c.parent || n]);
    const admin = c.parent ? subShut(d, c) : st.admin; // same rule as "show ip interface brief"
    L.push(`${longIf(n)} is ${admin ? 'administratively down' : st.up ? 'up' : 'down'}, line protocol is ${!admin && st.up ? 'up' : 'down'}`);
    if (!c.ip) { L.push('  Internet protocol processing disabled'); continue; }
    const helpers = c.helpers || [];
    L.push(`  Internet address is ${fmtIp(c.ip.addr)}/${c.ip.len}`, '  Broadcast address is 255.255.255.255', '  Address determined by non-volatile memory', `  MTU is ${c.mtu ?? 1500} bytes`);
    if (!helpers.length) L.push('  Helper address is not set');
    else L.push(`  Helper address${helpers.length > 1 ? 'es are' : ' is'} ${fmtIp(helpers[0])}`, ...helpers.slice(1).map(h => `${' '.repeat(helpers.length > 1 ? 23 : 20)}${fmtIp(h)}`));
    L.push('  Directed broadcast forwarding is disabled',
      `  Outgoing access list is ${c.aclOut || 'not set'}`, `  Inbound  access list is ${c.aclIn || 'not set'}`,
      `  Proxy ARP is ${c.proxyArp ? 'enabled' : 'disabled'}`, '  Local Proxy ARP is disabled', '  Security level is default', '  Split horizon is enabled',
      '  ICMP redirects are always sent', `  ICMP unreachables are ${c.unreachables === false ? 'never' : 'always'} sent`, '  ICMP mask replies are never sent',
      '  IP fast switching is enabled', '  IP CEF switching is enabled',
      c.nat ? `  Network address translation is enabled, interface in domain ${c.nat}` : '  Network address translation is disabled');
  }
  return L;
}

/** show interfaces <if> switchport */
export function showSwitchport(eng, d, name) {
  const p = d.ports[name];
  if (!p || p.kind !== 'eth') return ['% Invalid input detected: no such interface'];
  const st = ifStatus(eng, d, p);
  const trunk = p.mode === 'trunk';
  const vname = v => (v === 1 ? 'default' : knowsVlan(d, v) ? d.vlans[v] : 'Inactive');
  return [
    `Name: ${p.name}`, 'Switchport: Enabled',
    `Administrative Mode: ${trunk ? 'trunk' : 'static access'}`,
    `Operational Mode: ${!st.up ? 'down' : trunk ? 'trunk' : 'static access'}`,
    `Administrative Trunking Encapsulation: ${encapOf(p)}`,
    ...(st.up ? [`Operational Trunking Encapsulation: ${trunk ? 'dot1q' : 'native'}`] : []),
    `Negotiation of Trunking: ${trunk && !p.nonegotiate ? 'On' : 'Off'}`,
    `Access Mode VLAN: ${p.accessVlan} (${vname(p.accessVlan)})`,
    `Trunking Native Mode VLAN: ${p.native} (${vname(p.native)})`,
    'Administrative Native VLAN tagging: enabled', 'Voice VLAN: none',
    'Administrative private-vlan host-association: none', 'Administrative private-vlan mapping: none', 'Administrative private-vlan trunk native VLAN: none',
    'Administrative private-vlan trunk Native VLAN tagging: enabled', 'Administrative private-vlan trunk encapsulation: dot1q',
    'Administrative private-vlan trunk normal VLANs: none', 'Administrative private-vlan trunk private VLANs: none', 'Operational private-vlan: none',
    `Trunking VLANs Enabled: ${p.allowed === 'all' ? 'ALL' : fmtRangeList(p.allowed) || 'NONE'}`,
    'Pruning VLANs Enabled: 2-1001', 'Capture Mode Disabled', 'Capture VLANs Allowed: ALL', '', 'Protected: false', 'Unknown unicast blocked: disabled', 'Unknown multicast blocked: disabled', 'Appliance trust: none',
  ];
}

export function showAccessLists(eng, d, name) {
  const L = [];
  for (const [n, acl] of Object.entries(d.acls)) {
    if (name && n !== name) continue;
    L.push(`${acl.kind === 'standard' ? 'Standard' : 'Extended'} IP access list ${n}`);
    for (const e of [...acl.entries].sort((a, b) => a.seq - b.seq)) {
      const t = aceShow(acl, e);
      if (t === null) continue;
      L.push(`    ${e.seq} ${t}${e.matches ? ` (${e.matches} match${e.matches === 1 ? '' : 'es'})` : ''}`);
    }
  }
  return L;
}

export function showNat(eng, d) {
  const L = [`${pad('Pro', 4)}${pad('Inside global', 22)}${pad('Inside local', 22)}${pad('Outside local', 22)}Outside global`];
  for (const t of natRows(eng, d.id)) {
    L.push(`${pad(`${pad(t.proto, 4)} ${fmtIp(t.outside)}:${t.port}`.replace(/^(\S{3}) {2}/, '$1 '), 26)}${pad(`${fmtIp(t.inside)}:${t.insidePort}`, 22)}${pad(`${fmtIp(t.remote)}:${t.remotePort}`, 22)}${fmtIp(t.remote)}:${t.remotePort}`);
  }
  return L;
}

export function showSnooping(eng, d) {
  const L = [`Switch DHCP snooping is ${d.snoop.enabled ? 'enabled' : 'disabled'}`, 'DHCP snooping is configured on following VLANs:', d.snoop.vlans.length ? fmtRangeList(d.snoop.vlans) : 'none', 'DHCP snooping is operational on following VLANs:', d.snoop.enabled && d.snoop.vlans.length ? fmtRangeList(d.snoop.vlans) : 'none', 'DHCP snooping is configured on the following L3 Interfaces:', `Insertion of option 82 is ${d.snoop.opt82 === false ? 'disabled' : 'enabled'}`, '   circuit-id default format: vlan-mod-port', '   remote-id: ' + macCisco(d.mac) + ' (MAC)', 'Option 82 on untrusted port is not allowed', 'Verification of hwaddr field is enabled', 'Verification of giaddr field is enabled', 'DHCP snooping trust/rate is configured on the following Interfaces:', '', `${pad('Interface', 27)}${pad('Trusted', 11)}${pad('Allow option', 16)}Rate limit (pps)`, '-----------------------    -------    ------------    ----------------'];
  for (const p of Object.values(d.ports)) if (p.snoopTrust) L.push(`${pad(longIf(p.name), 27)}${pad('yes', 11)}${pad('yes', 16)}unlimited`, '  Custom circuit-ids:');
  return L;
}

/**
 * The mix is this game's: a loop floods the CPU with broadcasts, and ARP Input is where they arrive. The process names are real,
 * and those of the switch exist only there (the LEDs of the front panel, its forwarding tables, its ports).
 */
const CPU_LOAD = {
  switch: {
    storm: [
      [192, 8812441, 4410221, 'ARP Input', 43.27, 42.61, 39.80], [148, 1520118, 1210442, 'HLFM address lea', 8.46, 8.31, 7.72], [131, 911207, 702114, 'hpm counter proc', 5.12, 5.04, 4.77],
      [95, 604410, 660218, 'IP Input', 2.71, 2.66, 2.38], [93, 212044, 1902117, 'Hulc LED Process', 0.79, 0.74, 0.70], [61, 120443, 999121, 'Spanning Tree', 0.65, 0.61, 0.57],
    ],
    rest: [
      [131, 61204, 202114, 'hpm counter proc', 1.43, 1.12, 1.09], [93, 28812, 145120, 'Hulc LED Process', 0.79, 0.71, 0.70], [95, 12014, 88231, 'IP Input', 0.31, 0.22, 0.20],
      [192, 9840, 77120, 'ARP Input', 0.31, 0.20, 0.18], [61, 2412, 30111, 'Spanning Tree', 0.16, 0.05, 0.05],
    ],
  },
  router: {
    storm: [
      [12, 6120331, 4012208, 'ARP Input', 46.31, 45.90, 42.85], [95, 903341, 811052, 'IP Input', 6.23, 6.02, 5.61], [3, 60218, 410220, 'Net Background', 0.46, 0.41, 0.39],
    ],
    rest: [
      [95, 12014, 88231, 'IP Input', 1.27, 1.12, 1.09], [12, 6310, 60114, 'ARP Input', 0.39, 0.35, 0.34], [3, 4120, 44019, 'Net Background', 0.23, 0.31, 0.30], [48, 2204, 28110, 'CDP Protocol', 0.11, 0.22, 0.27],
    ],
  },
};

export function showCpu(eng, d) {
  const storm = [...eng.storms().entries()].some(([, links]) => [...links].some(id => { const l = eng.s.links[id]; return l.a.dev === d.id || l.b.dev === d.id; }));
  // [PID, runtime, invoked, process, 5 s, 1 min, 5 min]: the rows add up to what the interrupts leave of the total.
  const rows = CPU_LOAD[d.kind][storm ? 'storm' : 'rest'], sum = i => rows.reduce((n, r) => n + r[4 + i], 0);
  const total = storm ? [99, 98, 91] : [0, 1, 2].map(i => Math.round(sum(i)));
  return [
    `CPU utilization for five seconds: ${total[0]}%/${total[0] - Math.round(sum(0))}%; one minute: ${total[1]}%; five minutes: ${total[2]}%`,
    ' PID Runtime(ms)     Invoked      uSecs   5Sec   1Min   5Min TTY Process',
    ...rows.map(([pid, ms, calls, name, ...load]) => `${lpad(pid, 4)}${lpad(ms, 12)}${lpad(calls, 12)}${lpad(Math.floor(ms * 1000 / calls), 11)}${load.map(x => lpad(`${x.toFixed(2)}%`, 7)).join('')}   0 ${name}`),
  ];
}

export function measureTdr(eng, d, name) {
  const p = d.ports[name];
  if (!p) return null;
  const l = eng.linkAt(d.id, name);
  const perm = p.permLength ?? (l ? l.lengthM : 2);
  let status = 'Open';
  let len = perm, speed = null;
  if (l) {
    const ls = eng.linkStatus(l.id);
    if (ls.up) { status = 'Normal'; len = l.lengthM; speed = ls.speed; }
    else if (l.cut) { status = 'Open'; len = Math.max(1, Math.round(l.lengthM * 0.6)); }
    else status = 'Normal';
  }
  return { at: eng.s.t, change: eng.s.changeSeq, status, len, speed };
}

export function showTdr(eng, d, name, sample = measureTdr(eng, d, name)) {
  if (!sample) return ['% Invalid interface'];
  const { status, len, speed } = sample;
  const w = wallClock(sample.at);
  const L = [`TDR test last run on: ${w.mon} ${w.day} ${String(w.hh).padStart(2, '0')}:${String(w.mm).padStart(2, '0')}:${String(w.ss).padStart(2, '0')}`, '', 'Interface Speed Local pair Pair length        Remote pair Pair status', '--------- ----- ---------- ------------------ ----------- --------------------'];
  ['A', 'B', 'C', 'D'].forEach((pair, i) => {
    L.push(`${pad(i === 0 ? name : '', 10)}${pad(i > 0 ? '' : speed ? `${speed}M` : 'auto', 6)}${pad(`Pair ${pair}`, 11)}${pad(`${pad(len, 4)} +/- ${speed === 1000 ? 10 : '4 '} meters`, 19)}${pad(status === 'Normal' ? `Pair ${pair}` : 'N/A', 12)}${status}`);
  });
  return L;
}

export { shortIf, ifStatus };
