// Cisco IOS-like CLI for routers and switches. A subset, but with real syntax, modes, abbreviations,
// "?" help, caret errors, running-config, and behaviour driven by the engine.
import { Grammar, caretLines, tokenize, sameAce } from './parser.js';
import * as S from './ios-show.js';
import { LEVELS } from '../engine/operations.js';
import { fmtIp, parseIp, maskToPrefix, networkOf, overlaps, fmtMask, inSubnet } from '../engine/ipv4.js';
import { longIf, canonIf, parentIf, portDefaults } from '../engine/model.js';
import { initialTtl } from '../engine/trace.js';
import { l3Ifaces } from '../engine/routing.js';
import { addIpv6Grammar, runIpv6, answerPending } from './ios-ipv6.js'; // ---- ipv6
import { NOT_SIMULATED } from './ios-known.js';
import { remark } from './shell.js';
import { showIpv6AccessList } from './ios-show6.js';
import { addOspfGrammar, addLineGrammar, ospfHandle, confirmAnswer } from './ios-ospf.js'; // ---- ospf (Act II)

function promptFor(dev, sess) {
  const h = dev.hostname;
  if (sess.confirm) return sess.confirm.prompt; // ---- ospf (Act II): pending "[no]:" question
  switch (sess.mode) {
    case 'user': return `${h}>`;
    case 'exec': return `${h}#`;
    case 'config': return `${h}(config)#`;
    case 'if-ghost': return `${h}(config-if)#`;
    case 'if': return sess.ctx.sub ? `${h}(config-subif)#` : sess.ctx.range ? `${h}(config-if-range)#` : `${h}(config-if)#`;
    case 'acl-ext': return `${h}(config-ext-nacl)#`;
    case 'acl-std': return `${h}(config-std-nacl)#`;
    case 'vlan': return `${h}(config-vlan)#`;
    case 'acl6': return `${h}(config-ipv6-acl)#`; // ---- ipv6
    case 'router-ospf': return `${h}(config-router)#`;
    case 'line': return `${h}(config-line)#`;
    default: return `${h}#`;
  }
}

// ------------------------------------------------------------------ ACE parsing
function parseAddrSpec(toks, i) {
  const t = toks[i]?.toLowerCase();
  if (t === 'any') return { spec: { any: true }, next: i + 1 };
  if (t === 'host') {
    const ip = parseIp(toks[i + 1] || '');
    if (ip === null) return { err: i + 1 };
    return { spec: { addr: ip, wild: 0 }, next: i + 2 };
  }
  const ip = parseIp(toks[i] || '');
  if (ip === null) return { err: i };
  const w = parseIp(toks[i + 1] || '');
  if (w === null) return { err: i + 1 };
  return { spec: { addr: (ip & ~w) >>> 0, wild: w }, next: i + 2 };
}

function parsePortNum(proto, t) {
  if (t === undefined) return null;
  if (/^\d+$/.test(t)) { const n = Number(t); return n <= 65535 ? n : null; }
  return S.portNumber(proto, t);
}

function parsePortSpec(proto, toks, i) {
  const op = toks[i]?.toLowerCase();
  if (!['eq', 'neq', 'lt', 'gt', 'range'].includes(op)) return { spec: null, next: i };
  if (op === 'range') {
    const a = parsePortNum(proto, toks[i + 1]);
    const b = parsePortNum(proto, toks[i + 2]);
    if (a === null) return { err: i + 1 };
    if (b === null) return { err: i + 2 };
    return { spec: { op, ports: [a, b] }, next: i + 3 };
  }
  const ports = [];
  let j = i + 1;
  while (j < toks.length && parsePortNum(proto, toks[j]) !== null && (op === 'eq' || ports.length === 0)) { ports.push(parsePortNum(proto, toks[j])); j++; }
  if (!ports.length) return { err: i + 1 };
  return { spec: { op, ports }, next: j };
}

const ICMP_NAMES = ['echo', 'echo-reply', 'unreachable', 'net-unreachable', 'host-unreachable', 'port-unreachable', 'administratively-prohibited', 'packet-too-big', 'redirect', 'time-exceeded', 'ttl-exceeded', 'traceroute'];
const ICMP_TYPES = { 0: 'echo-reply', 3: 'unreachable', 5: 'redirect', 8: 'echo', 11: 'time-exceeded', 30: 'traceroute' }; // typed as a number, shown as a word
const PROTOCOLS = ['ip', 'tcp', 'udp', 'icmp', 'ospf', 'eigrp', 'gre', 'esp', 'ahp', 'igmp', 'ipinip', 'pim'];

/** Parse "permit tcp any host 1.2.3.4 eq 443" etc. Returns { ace } or { errTok } (token index). */
export function parseAce(kind, toks) {
  const action = toks[0]?.toLowerCase();
  if (!['permit', 'deny'].includes(action)) return { errTok: 0 };
  if (kind === 'standard') {
    const a = parseAddrSpec(toks, 1);
    if (a.err !== undefined) {
      // "permit 10.0.0.0" without wildcard means host in a standard ACL
      const ip = parseIp(toks[1] || '');
      if (ip !== null && toks.length === 2) return { ace: { action, src: { addr: ip, wild: 0 } } };
      return { errTok: a.err };
    }
    const log = toks[a.next]?.toLowerCase() === 'log';
    if (a.next + (log ? 1 : 0) < toks.length) return { errTok: a.next + (log ? 1 : 0) };
    return { ace: { action, src: a.spec, ...(log ? { log } : {}) } };
  }
  const proto = toks[1]?.toLowerCase();
  if (!PROTOCOLS.includes(proto)) return { errTok: 1 };
  const s = parseAddrSpec(toks, 2);
  if (s.err !== undefined) return { errTok: s.err };
  let i = s.next;
  let sop = null;
  let dop = null;
  if (proto === 'tcp' || proto === 'udp') {
    const sp = parsePortSpec(proto, toks, i);
    if (sp.err !== undefined) return { errTok: sp.err };
    sop = sp.spec; i = sp.next;
  }
  const d = parseAddrSpec(toks, i);
  if (d.err !== undefined) return { errTok: d.err };
  i = d.next;
  if (proto === 'tcp' || proto === 'udp') {
    const dp = parsePortSpec(proto, toks, i);
    if (dp.err !== undefined) return { errTok: dp.err };
    dop = dp.spec; i = dp.next;
  }
  let icmpType = null;
  if (proto === 'icmp' && toks[i]) {
    const t = ICMP_TYPES[toks[i]] ?? toks[i].toLowerCase();
    if (ICMP_NAMES.includes(t)) { icmpType = t; i++; }
  }
  // Trailing options, in any order: `established` (TCP only) and `log`.
  let log = false;
  let established = false;
  for (; i < toks.length; i++) {
    const t = toks[i].toLowerCase();
    if (t === 'log' && !log) log = true;
    else if (t === 'established' && proto === 'tcp' && !established) established = true;
    else return { errTok: i };
  }
  return { ace: { action, proto, src: s.spec, sop, dst: d.spec, dop, icmpType, log, ...(established ? { established } : {}) } };
}

// ------------------------------------------------------------------ grammar

function buildGrammar(kind) {
  const g = new Grammar();
  g.kwHelp({
    show: 'Show running system information', enable: 'Turn on privileged commands', configure: 'Enter configuration mode', terminal: 'Configure from the terminal',
    interface: 'Select an interface to configure', ip: 'Global IP configuration subcommands', route: 'Establish static routes', 'running-config': 'Current operating configuration', configuration: 'Contents of Non-Volatile memory',
    shutdown: 'Shutdown the selected interface', no: 'Negate a command or set its defaults', description: 'Interface specific description', exit: 'Exit from configure mode',
    end: 'Exit from configure mode', switchport: 'Set switching mode characteristics', vlan: 'VLAN commands', 'spanning-tree': 'Spanning Tree Subsystem', ping: 'Send echo messages',
    traceroute: 'Trace route to destination', brief: 'Brief summary of IP status and configuration', interfaces: 'Interface status and configuration', status: 'Show interface line status',
    trunk: 'Show interface trunk information', access: 'Set access mode characteristics of the interface', mode: 'Set trunking mode of the interface', allowed: 'Set allowed VLAN characteristics when interface is in trunking mode',
    native: 'Set trunking native characteristics when interface is in trunking mode', speed: 'Configure speed operation.', duplex: 'Configure duplex operation.', address: 'Set the IP address of an interface',
    'helper-address': 'Specify a destination address for UDP broadcasts', 'access-group': 'Specify access control for packets', 'access-list': 'Named access-list', 'access-lists': 'List access lists',
    encapsulation: 'Set encapsulation type for an interface', nat: 'NAT configuration commands', dhcp: 'Configure DHCP server and relay parameters', snooping: 'DHCP Snooping', trust: 'DHCP Snooping trust config',
    portfast: 'Spanning tree portfast options', bpduguard: "Don't accept BPDUs on this interface", mac: 'MAC configuration', 'address-table': 'MAC forwarding table', cdp: 'CDP information', neighbors: 'CDP neighbor entries',
    logging: 'Show the contents of logging buffers', clear: 'Reset functions', counters: 'Clear counters on one or all interfaces', write: 'Write running configuration to memory', copy: 'Copy from one file to another',
    hostname: 'Set system\'s network name', arp: 'ARP table', processes: 'Active process statistics', cpu: 'Show CPU usage information', test: 'Test subsystems', 'cable-diagnostics': 'Cable diagnostics', tdr: 'Time Domain Reflectometer',
    do: 'To run exec commands in config mode', version: 'System hardware and software status', range: 'interface range command', name: 'Ascii name of the VLAN', priority: 'Set the bridge priority for the spanning tree',
    extended: 'Extended Access List', standard: 'Standard Access List', permit: 'Specify packets to forward', deny: 'Specify packets to reject', remark: 'Access list entry comment', inside: 'Inside interface for address translation', outside: 'Outside interface for address translation',
    'proxy-arp': 'Enable proxy ARP', unreachables: 'Enable sending ICMP Unreachable messages', disable: 'Turn off privileged commands', clock: 'Display the system clock', vtp: 'VTP information', translations: 'Translation entries', summary: 'Summary of port states',
  });
  const ex = ['user', 'exec'];
  // exec
  g.add(['user', 'exec'], 'enable', 'enable');
  g.add('exec', 'disable', 'disable');
  g.add(ex, 'exit', 'logout');
  g.add(ex, 'logout', 'logout');
  g.add('exec', 'configure terminal', 'conf-t');
  g.add('exec', 'configure', 'conf-ask');
  g.add(ex, 'terminal length <NUM>', 'noop');
  g.add('exec', 'show running-config', 'sh-run');
  g.add('exec', 'show startup-config', 'sh-start');
  g.add('exec', 'show configuration', 'sh-start', { old: true });
  g.add(ex, 'show version', 'sh-ver');
  g.add(ex, 'show clock', 'sh-clock');
  g.add(ex, 'show ntp status', 'sh-ntp');
  g.add(ex, 'show ntp associations', 'sh-assoc');
  for (const [prefix,key] of [['ntp server','servers'],['logging host','hosts'],['logging','hosts']]) {
    g.add('config',prefix + ' <IP>','ops-host',{key});
    g.add('config','no ' + prefix + ' <IP>','ops-host',{key,remove:true});
  }
  LEVELS.forEach((name,level) => {
    g.add('config','logging trap ' + name,'ops-level',{level});
    g.add('config','logging trap ' + level,'ops-level',{level});
  });
  g.add(ex, 'show ip interface brief', 'sh-ipib');
  g.add(ex, 'show interfaces', 'sh-int-all');
  g.add(ex, 'show interfaces <IF>', 'sh-int');
  g.add(ex, 'show cdp neighbors', 'sh-cdp');
  g.add(ex, 'show cdp neighbors detail', 'sh-cdp-detail');
  g.add(ex, 'show cdp neighbors <IF>', 'sh-cdp');
  g.add(ex, 'show cdp neighbors <IF> detail', 'sh-cdp-detail');
  g.add(ex, 'show cdp entry *', 'sh-cdp-detail');
  g.add(ex, 'show cdp entry <WORD:name>', 'sh-cdp-detail');
  g.add(ex, 'show lldp', 'sh-lldp');
  g.add(ex, 'show lldp neighbors', 'sh-lldp-nei');
  g.add('exec', 'show logging', 'sh-log');
  g.add('exec', 'clear logging', 'clear-log');
  g.add('exec', 'clear counters', 'clear-counters');
  g.add('exec', 'clear counters <IF>', 'clear-counters');
  g.add(ex, 'show processes cpu', 'sh-cpu');
  g.add(ex, 'show processes cpu sorted', 'sh-cpu');
  g.add('exec', 'write memory', 'write');
  g.add('exec', 'write', 'write');
  g.add('exec', 'copy running-config startup-config', 'write');
  g.add(ex, 'ping <IP>', 'ping');
  g.add(ex, 'traceroute <IP>', 'trace');
  g.add('exec', 'show running-config interface <IF>', 'sh-run-if');
  // Valid IOS that this image does not simulate: answer with a labelled note, never a fake syntax error.
  const unimpl = (modes, template, alt) => g.add(modes, template, 'unimpl', { alt });
  // The same, and its "no" form: every line of a configuration can be taken back.
  const known = (modes, template, alt) => { unimpl(modes, template, alt); if (!template.startsWith('no ')) unimpl(modes, `no ${template}`, alt); };
  for (const t of ['show interfaces description', 'show protocols', 'show users', 'show privilege', 'show history', 'show inventory', 'show line', 'show ip ssh', 'terminal monitor']) unimpl(ex, t);
  for (const t of ['show memory', 'reload', 'debug ip <LINE:rest>', 'telnet <LINE:rest>', 'clear arp-cache']) unimpl('exec', t);
  for (const t of ['username <LINE:rest>', 'enable secret <LINE:rest>', 'banner motd <LINE:rest>', 'service password-encryption', 'logging buffered <LINE:rest>', 'snmp-server <LINE:rest>', 'ip name-server <LINE:rest>']) known('config', t);
  for (const t of ['interface loopback <NUM:n>', 'interface vlan <VLAN>']) g.add(['config', 'if', 'if-ghost'], t, 'if-ghost');
  if (kind === 'switch') {
    g.add(ex, 'show interfaces status', 'sh-int-status');
    g.add(ex, 'show interfaces trunk', 'sh-int-trunk');
    g.add(ex, 'show vlan brief', 'sh-vlan');
    g.add(ex, 'show vlan', 'sh-vlan', { full: true });
    g.add(ex, 'show spanning-tree', 'sh-stp');
    g.add(ex, 'show spanning-tree vlan <VLAN>', 'sh-stp');
    g.add(ex, 'show spanning-tree summary', 'sh-stp-sum');
    g.add(ex, 'show mac address-table', 'sh-mac');
    g.add(ex, 'show mac address-table interface <IF>', 'sh-mac');
    g.add(ex, 'show mac address-table vlan <VLAN>', 'sh-mac');
    g.add(ex, 'show mac address-table address <WORD:mac>', 'sh-mac');
    g.add(ex, 'show mac address-table dynamic', 'sh-mac', { dynamic: true });
    g.add(ex, 'show mac address-table dynamic interface <IF>', 'sh-mac', { dynamic: true });
    g.add(ex, 'show mac address-table dynamic vlan <VLAN>', 'sh-mac', { dynamic: true });
    g.add(ex, 'show mac address-table dynamic address <WORD:mac>', 'sh-mac', { dynamic: true });
    g.add(ex, 'show interfaces <IF> switchport', 'sh-int-sw');
    g.add(ex, 'show interfaces <IF> status', 'sh-int-status');
    g.add(ex, 'show interfaces <IF> trunk', 'sh-int-trunk');
    g.add(ex, 'show interfaces status err-disabled', 'sh-int-errdis');
    g.add(ex, 'show spanning-tree interface <IF> portfast', 'sh-stp-pf');
    unimpl(ex, 'show spanning-tree interface <IF>', 'show spanning-tree vlan <id>');
    unimpl(ex, 'show spanning-tree root', 'show spanning-tree vlan <id>');
    unimpl(ex, 'show spanning-tree blockedports', 'show spanning-tree vlan <id>');
    unimpl(ex, 'show ip dhcp snooping binding', 'show ip dhcp snooping');
    unimpl(ex, 'show vlan id <VLAN>', 'show vlan brief');
    for (const t of ['show interfaces switchport', 'show mac address-table count', 'show mac address-table aging-time', 'show port-security', 'show etherchannel summary', 'show storm-control']) unimpl(ex, t);
    unimpl('exec', 'clear mac address-table dynamic', 'show mac address-table dynamic');
    for (const t of ['ip default-gateway <IP>', 'errdisable recovery cause <LINE:rest>', 'spanning-tree portfast default', 'mac address-table aging-time <NUM:s>']) known('config', t);
    for (const t of ['switchport port-security', 'switchport port-security <LINE:rest>', 'switchport voice vlan <VLAN>', 'channel-group <LINE:rest>', 'storm-control <LINE:rest>', 'ip dhcp snooping limit rate <NUM:pps>']) known('if', t);
    unimpl(ex, 'show errdisable recovery', 'show interfaces status err-disabled');
    g.add(ex, 'show ip dhcp snooping', 'sh-snoop');
    g.add(ex, 'show vtp status', 'sh-vtp');
    g.add(ex, 'show power inline', 'sh-power');
    g.add(ex, 'show arp', 'sh-arp-none');
    g.add(ex, 'show ip arp', 'sh-arp-none');
    // Both TDR commands are privileged EXEC on Catalyst IOS: in user mode "cable-diagnostics" is invalid input.
    g.add('exec', 'test cable-diagnostics tdr interface <IF>', 'tdr-run');
    g.add('exec', 'show cable-diagnostics tdr interface <IF>', 'tdr-show');
  }
  if (kind === 'router') {
    g.add(ex, 'show ip route', 'sh-route');
    g.add(ex, 'show ip route static', 'sh-route');
    g.add(ex, 'show ip route connected', 'sh-route');
    g.add(ex, 'show ip route <IP>', 'sh-route-entry');
    g.add(ex, 'show ip interface', 'sh-ipint');
    g.add(ex, 'show ip interface <IF>', 'sh-ipint');
    g.add(ex, 'show ip access-lists <WORD:name>', 'sh-acl');
    g.add(ex, 'ping <IP> source <NH:src>', 'ping');
    for (const t of ['show ip route summary', 'show ip dhcp binding', 'show ip cef', 'show tcp brief', 'ping <IP> repeat <LINE:rest>', 'ping <IP> size <LINE:rest>']) unimpl(ex, t);
    unimpl(ex, 'show ip nat statistics', 'show ip nat translations');
    unimpl('exec', 'clear ip nat translation *', 'show ip nat translations');
    g.add('exec', 'clear access-list counters', 'clear-acl');
    g.add('exec', 'clear access-list counters <WORD:name>', 'clear-acl');
    g.add('exec', 'clear ip access-list counters', 'clear-acl');
    g.add('exec', 'clear ip access-list counters <WORD:name>', 'clear-acl');
    unimpl(ex, 'show standby', 'show ip interface brief (no HSRP is configured here)');
    unimpl(ex, 'show standby brief', 'show ip interface brief (no HSRP is configured here)');
    g.add(ex, 'show ip arp', 'sh-arp');
    g.add(ex, 'show arp', 'sh-arp');
    g.add(ex, 'show ip arp <IP>', 'sh-arp');
    g.add(ex, 'show arp <IP>', 'sh-arp');
    g.add(ex, 'show access-lists', 'sh-acl-all');
    g.add(ex, 'show access-lists <WORD:name>', 'sh-acl-all');
    g.add(ex, 'show ip access-lists', 'sh-acl');
    g.add(ex, 'show ip nat translations', 'sh-nat');
  }
  // global config
  const cfg = 'config';
  g.add(cfg, 'exit', 'cfg-exit');
  g.add(['config', 'if', 'acl-ext', 'acl-std', 'vlan'], 'end', 'end');
  g.add(['config', 'if', 'acl-ext', 'acl-std', 'vlan'], 'do <LINE:cmd>', 'do');
  g.add(cfg, 'hostname <WORD:name>', 'hostname');
  g.add(cfg, 'no hostname', 'hostname');
  g.add(cfg, 'no hostname <WORD:old>', 'hostname');
  g.add([cfg, 'if', 'if-ghost'], 'no interface <IF>', 'no-interface');
  g.add([cfg, 'if', 'if-ghost'], 'no interface vlan <VLAN>', 'no-interface');
  g.add([cfg, 'if', 'if-ghost'], 'no interface loopback <NUM:n>', 'no-interface');
  g.add(cfg, 'lldp run', 'lldp');
  g.add(cfg, 'no lldp run', 'lldp');
  g.add(['config', 'if', 'acl-ext', 'acl-std', 'vlan'], 'interface <IF>', 'interface');
  g.add(cfg, 'no ip domain-lookup', 'noop');
  g.add(cfg, 'no ip domain lookup', 'noop');
  g.add(cfg, 'ip domain-lookup', 'noop');
  g.add(cfg, 'ip domain lookup', 'noop');
  g.add(cfg, 'ip routing', 'noop');
  g.add(cfg, 'service timestamps log datetime msec', 'noop');
  g.add(cfg, 'service timestamps debug datetime msec', 'noop');
  g.add(cfg, 'no service password-encryption', 'noop');
  g.add(cfg, 'version <WORD:v>', 'noop');
  if (kind === 'switch') {
    g.add(['config', 'if'], 'interface range <LINE:range>', 'if-range');
    g.add(['config', 'vlan'], 'vlan <VLIST>', 'vlan');
    g.add(['config', 'vlan'], 'no vlan <VLIST>', 'no-vlan');
    g.add('vlan', 'name <WORD:name>', 'vlan-name');
    g.add('vlan', 'no name', 'vlan-name');
    g.add('vlan', 'no name <WORD:old>', 'vlan-name');
    g.add('vlan', 'exit', 'sub-exit');
    g.add(cfg, 'spanning-tree mode pvst', 'stp-mode');
    g.add(cfg, 'spanning-tree mode rapid-pvst', 'stp-mode');
    for (const t of ['no spanning-tree mode', 'no spanning-tree mode pvst', 'no spanning-tree mode rapid-pvst']) g.add(cfg, t, 'stp-mode');
    g.add(cfg, 'spanning-tree vlan <VLIST>', 'stp-on');
    g.add(cfg, 'no spanning-tree vlan <VLIST>', 'stp-off');
    g.add(cfg, 'spanning-tree vlan <VLIST> priority <NUM:prio>', 'stp-prio');
    g.add(cfg, 'spanning-tree vlan <VLIST> root primary', 'stp-root');
    g.add(cfg, 'spanning-tree vlan <VLIST> root secondary', 'stp-root');
    for (const t of ['priority', 'priority <NUM:old>', 'root', 'root primary', 'root secondary']) g.add(cfg, `no spanning-tree vlan <VLIST> ${t}`, 'stp-prio-clear');
    g.add(cfg, 'ip dhcp snooping', 'snoop-on');
    g.add(cfg, 'no ip dhcp snooping', 'snoop-off');
    g.add(cfg, 'ip dhcp snooping vlan <VLIST>', 'snoop-vlan');
    g.add(cfg, 'no ip dhcp snooping vlan <VLIST>', 'snoop-novlan');
    g.add(cfg, 'ip dhcp snooping information option', 'snoop-o82');
    g.add(cfg, 'no ip dhcp snooping information option', 'snoop-o82');
    for (const t of ['vtp mode transparent', 'spanning-tree extend system-id', 'ip domain-name <WORD:dom>', 'ip ssh version 2']) g.add(cfg, t, 'noop');
    for (const t of ['no service pad', 'boot-start-marker', 'boot-end-marker', 'no aaa new-model', 'system mtu routing 1500', 'vlan internal allocation policy ascending', 'no ip http server', 'no ip http secure-server']) g.add(cfg, t, 'noop'); // its own configuration, pasted back
    for (const t of ['no ip domain-name', 'no ip domain-name <WORD:dom>']) g.add(cfg, t, 'noop');
  }
  if (kind === 'router') {
    g.add(cfg, 'ip route <IP:net> <MASK> <NH>', 'route');
    g.add(cfg, 'ip route <IP:net> <MASK> <NH> <NUM:ad>', 'route');
    g.add(cfg, 'ip route <IP:net> <MASK> <IF> <IP:nh>', 'route-ifnh');
    g.add(cfg, 'ip route <IP:net> <MASK> <IF> <IP:nh> <NUM:ad>', 'route-ifnh');
    for (const t of ['name <WORD:label>', '<NUM:ad> name <WORD:label>']) { g.add(cfg, `ip route <IP:net> <MASK> <NH> ${t}`, 'route'); g.add(cfg, `ip route <IP:net> <MASK> <IF> <IP:nh> ${t}`, 'route-ifnh'); }
    for (const t of ['', ' <NUM:ad>', ' name <WORD:label>', ' <NUM:ad> name <WORD:label>']) { g.add(cfg, `no ip route <IP:net> <MASK> <NH>${t}`, 'no-route'); g.add(cfg, `no ip route <IP:net> <MASK> <IF> <IP:via>${t}`, 'no-route'); }
    g.add(cfg, 'no ip route <IP:net> <MASK>', 'no-route-all');
    g.add(['config', 'acl-ext', 'acl-std'], 'ip access-list extended <WORD:name>', 'acl-ext');
    g.add(['config', 'acl-ext', 'acl-std'], 'ip access-list standard <WORD:name>', 'acl-std');
    g.add(cfg, 'no ip access-list extended <WORD:name>', 'no-acl');
    g.add(cfg, 'no ip access-list standard <WORD:name>', 'no-acl');
    g.add(cfg, 'access-list <NUM:num> <LINE:rest>', 'acl-num');
    g.add(cfg, 'no access-list <NUM:num>', 'no-acl-num');
    g.add(cfg, 'no access-list <NUM:num> <LINE:rest>', 'no-acl-num');
    g.add(cfg, 'ip dhcp relay information trust-all', 'relay-trust-all');
    g.add(cfg, 'no ip dhcp relay information trust-all', 'relay-trust-all');
    g.add(cfg, 'ip nat inside source list <WORD:acl> interface <IF> overload', 'nat-rule');
    g.add(cfg, 'no ip nat inside source list <WORD:acl> interface <IF> overload', 'no-nat-rule');
    g.add(['acl-ext', 'acl-std'], 'permit <LINE:rest>', 'ace');
    g.add(['acl-ext', 'acl-std'], 'deny <LINE:rest>', 'ace');
    g.add(['acl-ext', 'acl-std'], '<NUM:seq> <LINE:rest>', 'ace-seq');
    g.add(['acl-ext', 'acl-std'], 'remark <LINE:text>', 'remark');
    g.add(['acl-ext', 'acl-std'], 'no <NUM:seq>', 'ace-del');
    g.add(['acl-ext', 'acl-std'], 'no permit <LINE:rest>', 'ace-no');
    g.add(['acl-ext', 'acl-std'], 'no deny <LINE:rest>', 'ace-no');
    g.add(['acl-ext', 'acl-std'], 'exit', 'sub-exit');
  }
  // interface config
  // Vlan and Loopback interfaces: real, not modelled. Their lines are accepted and change nothing.
  for (const t of ['ip address <IP> <MASK>', 'no ip address', 'shutdown', 'no shutdown', 'description <LINE:text>', 'no description', 'no description <LINE:text>', 'no ip address <IP> <MASK>', 'ip address dhcp', 'no ip address dhcp']) g.add('if-ghost', t, 'noop');
  g.add('if-ghost', 'exit', 'sub-exit');
  g.add('if-ghost', 'end', 'end');
  g.add('if-ghost', 'do <LINE:cmd>', 'do');
  g.add('if-ghost', 'interface <IF>', 'interface');
  const ifm = 'if';
  g.add(ifm, 'exit', 'sub-exit');
  g.add(ifm, 'shutdown', 'shut');
  g.add(ifm, 'no shutdown', 'noshut');
  g.add(ifm, 'description <LINE:text>', 'desc');
  g.add(ifm, 'no description', 'nodesc');
  g.add(ifm, 'no description <LINE:old>', 'nodesc');
  g.add(ifm, 'speed 10', 'speed');
  g.add(ifm, 'speed 100', 'speed');
  g.add(ifm, 'speed 1000', 'speed');
  g.add(ifm, 'speed auto', 'speed');
  for (const v of ['', ' 10', ' 100', ' 1000', ' auto']) g.add(ifm, `no speed${v}`, 'speed-auto');
  g.add(ifm, 'duplex full', 'duplex');
  g.add(ifm, 'duplex half', 'duplex');
  g.add(ifm, 'duplex auto', 'duplex');
  for (const v of ['', ' full', ' half', ' auto']) g.add(ifm, `no duplex${v}`, 'duplex-auto');
  if (kind === 'switch') {
    g.add(ifm, 'power inline never', 'poe-never');
    for (const cmd of ['power inline auto', 'no power inline', 'no power inline never']) g.add(ifm, cmd, 'poe-auto');
    g.add(ifm, 'switchport mode access', 'sw-mode');
    g.add(ifm, 'switchport mode trunk', 'sw-mode');
    g.add(ifm, 'switchport access vlan <VLAN>', 'sw-access');
    g.add(ifm, 'no switchport access vlan', 'sw-access-default');
    g.add(ifm, 'no switchport access vlan <VLAN>', 'sw-access-default');
    for (const v of ['', ' access', ' trunk']) g.add(ifm, `no switchport mode${v}`, 'sw-mode-default');
    g.add(ifm, 'switchport trunk allowed vlan <VLIST>', 'sw-allowed');
    g.add(ifm, 'switchport trunk allowed vlan add <VLIST>', 'sw-allowed-add');
    g.add(ifm, 'switchport trunk allowed vlan remove <VLIST>', 'sw-allowed-remove');
    g.add(ifm, 'switchport trunk allowed vlan except <VLIST>', 'sw-allowed-except');
    g.add(ifm, 'switchport trunk allowed vlan all', 'sw-allowed-all');
    g.add(ifm, 'switchport trunk allowed vlan none', 'sw-allowed-none');
    g.add(ifm, 'switchport trunk native vlan <VLAN>', 'sw-native');
    g.add(ifm, 'no switchport trunk native vlan', 'sw-native-default');
    g.add(ifm, 'no switchport trunk native vlan <VLAN>', 'sw-native-default');
    g.add(ifm, 'no switchport trunk allowed vlan', 'sw-allowed-all');
    g.add(ifm, 'no switchport trunk allowed vlan <VLIST>', 'sw-allowed-all');
    for (const how of ['dot1q', 'isl', 'negotiate']) g.add(ifm, `switchport trunk encapsulation ${how}`, 'sw-encap', { how });
    for (const v of ['', ' dot1q', ' isl', ' negotiate']) g.add(ifm, `no switchport trunk encapsulation${v}`, 'sw-encap', { how: 'negotiate' });
    g.add(ifm, 'switchport nonegotiate', 'sw-nonegotiate');
    g.add(ifm, 'no switchport nonegotiate', 'sw-nonegotiate');
    g.kwHelp({
      'trunk encapsulation': 'Set trunking encapsulation when interface is in trunking mode', 'encapsulation dot1q': 'Interface uses only 802.1q trunking encapsulation when trunking',
      'encapsulation isl': 'Interface uses only ISL trunking encapsulation when trunking', 'encapsulation negotiate': 'Device will negotiate trunking encapsulation with peer on interface',
      'switchport nonegotiate': 'Device will not engage in negotiation protocol on this interface',
    });
    g.add(ifm, 'spanning-tree portfast', 'portfast');
    g.add(ifm, 'spanning-tree portfast trunk', 'portfast');
    for (const v of ['', ' trunk', ' disable']) g.add(ifm, `${v === ' disable' ? '' : 'no '}spanning-tree portfast${v}`, 'no-portfast');
    g.add(ifm, 'spanning-tree bpduguard enable', 'bpduguard');
    g.add(ifm, 'spanning-tree bpduguard disable', 'no-bpduguard');
    for (const v of ['', ' enable', ' disable']) g.add(ifm, `no spanning-tree bpduguard${v}`, 'no-bpduguard');
    g.add(ifm, 'ip dhcp snooping trust', 'snoop-trust');
    g.add(ifm, 'no ip dhcp snooping trust', 'snoop-untrust');
  }
  if (kind === 'router') {
    g.add(ifm, 'ip address <IP> <MASK>', 'ip-addr');
    g.add(ifm, 'no ip address', 'no-ip-addr');
    g.add(ifm, 'no ip address <IP> <MASK>', 'no-ip-addr');
    g.add(ifm, 'ip dhcp relay information trusted', 'relay-trust');
    g.add(ifm, 'no ip dhcp relay information trusted', 'relay-trust');
    g.add(ifm, 'ip helper-address <IP>', 'helper');
    g.add(ifm, 'no ip helper-address <IP>', 'no-helper');
    g.add(ifm, 'no ip helper-address', 'no-helper');
    g.add(ifm, 'ip access-group <WORD:acl> in', 'acg');
    g.add(ifm, 'ip access-group <WORD:acl> out', 'acg');
    g.add(ifm, 'no ip access-group <WORD:acl> in', 'no-acg');
    g.add(ifm, 'no ip access-group <WORD:acl> out', 'no-acg');
    g.add(ifm, 'ip nat inside', 'nat-if');
    g.add(ifm, 'ip nat outside', 'nat-if');
    g.add(ifm, 'no ip nat inside', 'no-nat-if');
    g.add(ifm, 'no ip nat outside', 'no-nat-if');
    g.add(ifm, 'encapsulation dot1Q <VLAN>', 'encap');
    g.add(ifm, 'encapsulation dot1Q <VLAN> native', 'encap');
    for (const v of ['', ' dot1Q', ' dot1Q <VLAN>', ' dot1Q <VLAN> native']) g.add(ifm, `no encapsulation${v}`, 'no-encap');
    g.add(ifm, 'ip proxy-arp', 'proxy');
    g.add(ifm, 'no ip proxy-arp', 'no-proxy');
    g.add(ifm, 'ip unreachables', 'unreach');
    g.add(ifm, 'no ip unreachables', 'no-unreach');
    addIpv6Grammar(g); // ---- ipv6
    addOspfGrammar(g); // ---- ospf (Act II): router ospf, ip ospf ..., show ip ospf ..., line vty, ssh
  } else addLineGrammar(g);
  // Last, because the first match wins: a command that this image does simulate is never hidden by its note.
  g.kwHelp(NOT_SIMULATED.help);
  for (const set of [NOT_SIMULATED.both, NOT_SIMULATED[kind]]) {
    for (const t of set.show) unimpl(ex, `show ${t}`);
    for (const t of set.exec) unimpl('exec', t);
    for (const [m, list] of Object.entries({ config: set.config, if: set.if, line: set.line, 'router-ospf': set.ospf })) for (const t of list || []) known(m, t);
  }
  g.add(ex, 'ping <WORD:name>', 'no-name');
  g.add(ex, 'traceroute <WORD:name>', 'no-name');
  return g;
}

const GRAMMARS = { router: buildGrammar('router'), switch: buildGrammar('switch') };

export function iosSession(dev) {
  return { dev: dev.id, os: 'ios', mode: 'user', ctx: {}, history: [] };
}

export function iosPrompt(eng, sess) { return promptFor(eng.s.devices[sess.dev], sess); }

/** How CompTIA's list of commands writes some of them, and how the device wants them: whoever learns for the exam types these. */
const EXAM_SPELLING = [
  [/^\s*(do\s+)?sho?w?\s+mac-address-table\b/i, 'switch', 'show mac address-table'],
  [/^\s*(do\s+)?sho?w?\s+route\s*$/i, 'router', 'show ip route'],
  [/^\s*(do\s+)?sho?w?\s+power\s*$/i, 'switch', 'show power inline'],
];

/** What may follow "|" after a show command, with the words "?" prints. */
const FILTERS = {
  append: 'Append redirected output to URL (URLs supporting append operation only)', begin: 'Begin with the line that matches', count: 'Count number of lines which match regexp',
  exclude: 'Exclude lines that match', format: 'Format the output using the specified spec file', include: 'Include lines that match', redirect: 'Redirect output to URL', section: 'Filter a section of output', tee: 'Copy output to URL',
};

function filterLines(lines, kind, re) {
  if (kind === 'include') return lines.filter(l => re.test(l));
  if (kind === 'exclude') return lines.filter(l => !re.test(l));
  if (kind === 'begin') { const i = lines.findIndex(l => re.test(l)); return i < 0 ? [] : lines.slice(i); }
  if (kind === 'count') return [`Number of lines which match regexp = ${lines.filter(l => re.test(l)).length}`];
  const out = []; // section: the matching top-level line and everything indented below it
  for (let i = 0; i < lines.length; i++) {
    if (/^\S/.test(lines[i]) && re.test(lines[i])) {
      out.push(lines[i]);
      while (i + 1 < lines.length && /^\s/.test(lines[i + 1])) out.push(lines[++i]);
    }
  }
  return out;
}

/** The "| include x" part of a show command. The text is a regular expression and, as on IOS, case-sensitive. */
function applyPipe(all, pipe, bad) {
  const [, lead, word, text] = /^(\s*)(\S*)\s*(.*?)\s*$/.exec(pipe);
  const hits = Object.keys(FILTERS).filter(k => k.startsWith(word.toLowerCase()));
  if (!word) return ['% Incomplete command.', ''];
  if (hits.length !== 1) return bad(lead.length);
  const [kind] = hits;
  if (!text) return ['% Incomplete command.', ''];
  if (['append', 'format', 'redirect', 'tee'].includes(kind)) return [remark(`training image: "| ${kind}" is valid IOS but is not simulated here. Try: | include, | exclude, | begin, | section or | count`)];
  const regex = flags => { try { return new RegExp(text, flags); } catch { return new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), flags); } };
  const lines = all.filter(l => typeof l === 'string');
  const out = filterLines(lines, kind, regex(''));
  const none = kind === 'count' ? / 0$/.test(out[0]) : !out.length;
  if (none && lines.some(l => regex('i').test(l))) out.push({ t: 'note', text: `trainer: no line contains "${text}" written exactly like that. IOS output filters are case-sensitive.` });
  return [...out, ...all.filter(l => typeof l !== 'string')];
}

function normaliseIfSpacing(line) {
  return line.replace(/\b(gigabitethernet|gigabit|giga|gig|gi|g|fastethernet|fa|f|tengigabitethernet|te)\s+(\d+\/)/gi, '$1$2');
}

// A read-only question for the prompt guide. Only the grammar is inspected.
// Never run a rejected command a second time to find out where it belongs.
export function iosInputModes(dev, raw) {
  const g = GRAMMARS[dev.kind];
  if (!g || !raw.trim() || raw.endsWith('?')) return [];
  const line = normaliseIfSpacing(raw.replace(/\t/g, ' '));
  const head = /^\s*(sh|show|do)/i.test(line) ? line.split('|')[0] : line;
  return Object.keys(g.cmds).filter(mode => {
    const r = g.match(mode, head);
    return r.ok && r.cmd.handler !== 'unimpl';
  });
}

// Let a guided example recognize an IOS abbreviation. This is only for
// moving a bookmark in the lesson. Proof always comes from observations.
export function sameIosLine(dev, mode, actual, example) {
  const g = GRAMMARS[dev.kind];
  if (!g) return false;
  const parts = s => normaliseIfSpacing(s.trim()).split('|').map(t=>t.trim());
  let [line, ...filters] = parts(actual);
  const [target, ...wanted] = parts(example);
  if (filters.join('|') !== wanted.join('|')) return false;
  if (!['exec','user'].includes(mode) && /^do\s+sh/i.test(line)) {
    mode = 'exec';
    line = line.replace(/^do\s+/i, '');
  }
  const a = g.match(mode,line), b = g.match(mode,target);
  return !!(a.ok && b.ok && a.cmd === b.cmd && JSON.stringify(a.args) === JSON.stringify(b.args));
}

/** Execute one line. Returns { lines, prompt, changed, clear } */
export function iosExecute(eng, sess, raw) {
  const dev = eng.s.devices[sess.dev];
  const g = GRAMMARS[dev.kind === 'router' ? 'router' : 'switch'];
  if (sess.confirm) { const r = confirmAnswer(eng, dev, sess, raw); return { ...r, prompt: promptFor(dev, sess) }; } // ---- ospf (Act II)
  const prompt = promptFor(dev, sess);
  if (sess.pending) return { ...answerPending(eng, dev, sess, raw), prompt }; // ---- ipv6: "Output Interface:" prompt
  let line = normaliseIfSpacing(raw.replace(/\t/g, ' '));
  if (!line.trim()) return { lines: [], prompt };
  if (line.trim().startsWith('!')) return { lines: [], prompt };
  // What this prompt stands in may have been removed on another console: then the line is read as global configuration.
  if ((sess.ctx.sub && !dev.subifs[sess.ctx.sub]) || (sess.mode === 'router-ospf' && !dev.ospf)) { sess.mode = 'config'; sess.ctx = {}; }
  if (line.endsWith('?')) {
    const word = /^\s*(?:sh|show|do)\b.*\|\s*(\S*)\?$/i.exec(line);
    if (word) return { lines: Object.entries(FILTERS).filter(([k]) => k.startsWith(word[1].toLowerCase())).map(([k, v]) => `  ${k.padEnd(9)} ${v}`), prompt, keep: line.slice(0, -1) };
    const h = g.helpFor(sess.mode, line.slice(0, -1));
    return { lines: h.length ? h : ['% Unrecognized command'], prompt, keep: line.slice(0, -1) };
  }
  let pipe = null;
  const bar = line.indexOf('|');
  if (bar >= 0 && /^\s*(sh|show|do)/i.test(line)) { pipe = line.slice(bar + 1); line = line.slice(0, bar); }
  const badFilter = at => caretLines(prompt, `${line}|${pipe}`, bar + 1 + at);
  let m = g.match(sess.mode, line);
  // IOS falls back to global configuration when a sub-mode does not know the command (that is how a pasted config works).
  if (m.error === 'invalid' && !['user', 'exec', 'config'].includes(sess.mode)) {
    const up = g.match('config', line);
    if (!up.error) { m = up; sess.mode = 'config'; sess.ctx = {}; }
  }
  if (m.error) {
    if (m.error === 'ambiguous') return { lines: [`% Ambiguous command:  "${line.trim()}"`], prompt };
    const exam = EXAM_SPELLING.find(([re]) => re.test(line));
    const say = exam ? [{ t: 'note', text: `trainer: the exam's list writes it like this. On a Cisco ${exam[1]} the command is: ${exam[2]}` }] : [];
    if (m.error === 'incomplete') return { lines: ['% Incomplete command.', '', ...say], prompt };
    if (sess.mode === 'user' && /^\s*(conf|sh\w*\s+(run|start|conf|cable|log)|wr|test\s|cl)/i.test(line)) return { lines: [...caretLines(prompt, line, m.pos), '(Hint: privileged commands need "enable" first.)'].map((x, i) => (i === 2 ? { t: 'note', text: x } : x)), prompt };
    // Once for each console: what the mark means, and that a refused command can still be a real one.
    if (!sess.caret && !exam) { sess.caret = true; say.push({ t: 'note', text: 'trainer: the ^ stands under the first character the device could not use. Type ? to see what fits there. This image knows only a part of IOS.' }); }
    return { lines: [...caretLines(prompt, line, m.pos), ...say], prompt };
  }
  const ctx = { eng, dev, sess, args: m.args, line: line.trim(), raw, prompt, cmd: m.cmd };
  const out = run(m.cmd.handler, ctx);
  const lines = pipe === null ? out.lines || [] : applyPipe(out.lines || [], pipe, badFilter);
  if (eng.s.patch?.rack === 'PRACTICE' && ['sh-int','sh-int-status','sh-int-all'].includes(m.cmd.handler)) {
    for (const p of Object.values(dev.ports)) {
      if (p.kind !== 'eth' || (ctx.args.if && ctx.args.if !== p.name)) continue;
      if (!lines.some(l => typeof l === 'string' && (l.startsWith(p.name + ' ') || l.startsWith(longIf(p.name) + ' is ')))) continue;
      const { status, duplex, speed } = S.ifStatus(eng, dev, p);
      eng.event({ type: 'port-reading', host: dev.id, port: p.name, status, duplex, speed });
    }
  }
  return { ...out, lines, prompt: promptFor(dev, sess) };
}

function mut(ctx, what) {
  ctx.dev.cfgAt = ctx.eng.s.t;
  ctx.eng.mutated(`${ctx.dev.hostname}: ${what ?? ctx.line}`);
  ctx.changed = true;
}

function ifTargets(ctx) {
  const { dev, sess } = ctx;
  if (sess.ctx.range) return sess.ctx.range.map(n => dev.ports[n]);
  if (sess.ctx.sub) return [dev.subifs[sess.ctx.sub]];
  return [dev.ports[sess.ctx.iface]];
}

function run(handler, ctx) {
  const { eng, dev, sess, args } = ctx;
  const L = [];
  const done = (extra = {}) => ({ lines: L, changed: !!ctx.changed, ...extra });
  const note = text => L.push(remark(text));
  switch (handler) {
    case 'noop': return done();
    case 'enable': sess.mode = 'exec'; return done();
    case 'disable': sess.mode = 'user'; return done();
    case 'logout': sess.mode = 'user'; return done({ logout: true, lines: ['', `${dev.hostname} con0 is now available`, '', 'Press RETURN to get started.'] });
    case 'conf-t': sess.mode = 'config'; L.push('Enter configuration commands, one per line.  End with CNTL/Z.'); return done();
    case 'conf-ask': sess.confirm = { kind: 'configure', prompt: 'Configuring from terminal, memory, or network [terminal]? ' }; return done();
    case 'end': case 'cfg-exit':
      sess.mode = 'exec';
      sess.ctx = {};
      eng.syslog(dev, '%SYS-5-CONFIG_I', `Configured from console by ${sess.vty ? `${sess.user ?? 'admin'} on vty0${sess.from ? ` (${fmtIp(sess.from)})` : ''}` : 'console'}`);
      return done();
    case 'sub-exit': sess.mode = 'config'; sess.ctx = {}; return done();
    case 'do': {
      const saved = sess.mode;
      sess.mode = 'exec';
      const r = iosExecute(eng, sess, args.cmd);
      sess.mode = saved;
      return { ...r, changed: r.changed };
    }
    case 'hostname': dev.hostname = args.name ?? (dev.kind === 'router' ? 'Router' : 'Switch'); mut(ctx); return done();

    // ---------------- show
    case 'sh-run': L.push(...S.runningConfig(eng, dev)); return done();
    case 'sh-run-if': L.push(...S.runningConfigInterface(eng, dev, args.if)); return done();
    case 'sh-int-sw': L.push(...S.showSwitchport(eng, dev, args.if)); return done();
    case 'sh-int-errdis': {
      L.push(`${'Port'.padEnd(10)}${'Name'.padEnd(19)}${'Status'.padEnd(13)}${'Reason'.padEnd(21)}Err-disabled Vlans`);
      for (const p of Object.values(dev.ports)) if (p.errDisabled) L.push(`${p.name.padEnd(10)}${p.description.slice(0, 18).padEnd(19)}${'err-disabled'.padEnd(13)}${p.errDisabled}`);
      return done();
    }
    case 'sh-ipint': L.push(...S.showIpInterface(eng, dev, args.if)); return done();
    case 'sh-route-entry': L.push(...S.showIpRouteEntry(eng, dev, args.ip)); eng.event({ type: 'show', host: dev.id, what: 'route' }); return done();
    case 'unimpl': note(`training image: "${ctx.line}" is valid IOS but is not simulated here.${ctx.cmd.alt ? ` Try: ${ctx.cmd.alt}` : ''}`); return done();
    case 'sh-start': {
      eng.event({type:'show',host:dev.id,what:'startup'});
      L.push(...S.startupConfig(eng, dev));
      if (ctx.cmd.old) note('trainer: this is the saved configuration, the same as "show startup-config". The settings in force now: show running-config');
      return done();
    }
    case 'sh-ver': L.push(...S.showVersion(eng, dev)); return done();
    case 'sh-clock': L.push(S.showClock(eng,dev)); return done();
    case 'sh-ntp': case 'sh-assoc':
      L.push(...S.showNtp(eng,dev,handler === 'sh-assoc'));
      eng.event({type:'show',host:dev.id,what:handler === 'sh-assoc' ? 'peers' : 'ntp'});
      return done();
    case 'ops-host': case 'ops-level': {
      if (!dev.ops) { note('training image: the managed time and logging profile is on EDGE-RTR in Act VIII.'); return done(); }
      if (handler === 'ops-level') {
        if (dev.ops.level === ctx.cmd.level) return done();
        dev.ops.level = ctx.cmd.level;
      } else {
        const list = dev.ops[ctx.cmd.key];
        const present = list.indexOf(args.ip);
        if (ctx.cmd.remove && present >= 0) list.splice(present,1);
        else if (!ctx.cmd.remove && present < 0) list.push(args.ip);
        else return done();
      }
      mut(ctx);
      return done();
    }
    case 'sh-ipib': L.push(...S.showIpIntBrief(eng, dev)); return done();
    case 'sh-int': L.push(...S.showInterface(eng, dev, args.if)); return done();
    case 'sh-int-all': for (const p of Object.values(dev.ports)) if (p.kind === 'eth') L.push(...S.showInterface(eng, dev, p.name)); return done();
    case 'sh-int-status': { const t = S.showIntStatus(eng, dev); L.push(...(args.if ? [t[0], ...t.slice(1).filter(l => l.startsWith(`${args.if} `))] : t)); return done(); }
    case 'sh-int-trunk': L.push(...S.showIntTrunk(eng, dev, args.if)); return done();
    case 'sh-vlan': L.push(...(ctx.cmd.full ? S.showVlan : S.showVlanBrief)(eng, dev)); return done();
    case 'sh-stp': L.push(...S.showSpanningTree(eng, dev, args.vlan)); eng.event({ type: 'show', host: dev.id, what: 'stp' }); return done();
    case 'sh-stp-pf': L.push(...S.showPortfast(eng, dev, args.if)); return done();
    case 'sh-stp-sum': L.push(...S.showStpSummary(eng, dev)); return done();
    case 'sh-mac': {
      const f = {};
      if (args.if) f.port = args.if;
      if (args.vlan) f.vlan = args.vlan;
      if (args.mac) f.mac = args.mac.toLowerCase().replace(/[.:-]/g, '');
      L.push(...S.showMacTable(eng, dev, f, ctx.cmd.dynamic));
      eng.event({ type: 'show', host: dev.id, what: 'mac', filter: f });
      return done();
    }
    case 'sh-cdp': L.push(...S.showCdp(eng, dev, args.if)); return done();
    case 'sh-cdp-detail': L.push(...S.showCdpDetail(eng, dev, args.if, args.name)); return done();
    case 'sh-power': L.push(...S.showPowerInline(eng, dev)); eng.event({ type: 'show', host: dev.id, what: 'power' }); return done();
    case 'sh-arp-none': L.push(S.ARP_HEAD); note('trainer: a switch without an IP address of its own has no ARP entries. The router knows which MAC address belongs to which IP address: type show arp there'); return done();
    case 'sh-lldp': L.push(...S.showLldp(eng, dev)); return done();
    case 'sh-lldp-nei': L.push(...S.showLldpNeighbors(eng, dev)); return done();
    case 'lldp': if (/^no/i.test(ctx.line)) delete dev.lldp; else dev.lldp = true; mut(ctx); return done();
    case 'sh-log': L.push(...S.showLogging(eng, dev)); eng.event({ type: 'show', host: dev.id, what: 'logging' }); return done();
    case 'clear-log': dev.logging = []; L.push('Clear logging buffer [confirm]', ''); return done();
    case 'clear-counters': {
      L.push(`Clear "show interface" counters on ${args.if ? 'this interface' : 'all interfaces'} [confirm]`);
      for (const p of Object.values(dev.ports)) if (!args.if || p.name === args.if) {
        const {inOctets,outOctets} = p.counters || {};
        p.counters = { inPkts: 0, outPkts: 0, bcast: 0, crc: 0, runts: 0, lateCol: 0, collisions: 0, inErr: 0, outErr: 0, cleared: eng.s.t };
        if (inOctets !== undefined) Object.assign(p.counters,{inOctets,outOctets,clearedBytes:{ inOctets:Math.floor(inOctets),outOctets:Math.floor(outOctets) }});
      }
      eng.syslog(dev, '%CLEAR-5-COUNTERS', `Clear counter on ${args.if ? 'interface ' + longIf(args.if) : 'all interfaces'} by console`);
      return done();
    }
    case 'clear-acl': for (const [n, acl] of [...Object.entries(dev.acls || {}), ...Object.entries(dev.acls6 || {})]) if (!args.name || n === args.name) for (const e of acl.entries) delete e.matches; return done();
    case 'no-name': {
      L.push(`Translating "${args.name}"`, '', '% Unrecognized host or address, or protocol not running.');
      note(`trainer: no name server is set on this ${dev.kind}, so it knows no names. Give the IP address.`);
      return done();
    }
    case 'sh-cpu': L.push(...S.showCpu(eng, dev)); return done();
    case 'write': L.push('Building configuration...', '[OK]'); dev.startup = S.runningConfig(eng, dev).slice(2); dev.savedSeq = eng.s.changeSeq; eng.event({ type: 'save', host: dev.id }); return done();
    case 'sh-route': {
      const only = /\bstatic\s*$/i.test(ctx.line) ? ['S'] : /\bconnected\s*$/i.test(ctx.line) ? ['C', 'L'] : /\bospf\s*$/i.test(ctx.line) ? ['O'] : null;
      const r = S.showIpRoute(eng, dev, only);
      L.push(...r.lines);
      eng.event({ type: 'show', host: dev.id, what: 'route', table: only?.[0] || 'all' });
      return done({ meta: { notInstalled: r.notInstalled } });
    }
    case 'sh-arp': L.push(...S.showArp(eng, dev, args.ip ?? null)); return done();
    case 'sh-acl': L.push(...S.showAccessLists(eng, dev, args.name)); return done();
    case 'sh-acl-all': L.push(...S.showAccessLists(eng, dev, args.name), ...showIpv6AccessList(eng, dev, args.name)); return done(); // "show access-lists" lists every protocol's
    case 'sh-nat': L.push(...S.showNat(eng, dev)); return done();
    case 'sh-snoop': L.push(...S.showSnooping(eng, dev)); return done();
    case 'sh-vtp': L.push(...S.showVtp(eng, dev)); return done();
    case 'tdr-run': {
      const now = S.ifStatus(eng, dev, dev.ports[args.if] || {});
      if (now.speed === 10 || now.speed === 100) L.push(`TDR test on ${args.if} will affect link state and traffic`);
      L.push(`TDR test started on interface ${args.if}`, 'A TDR test can take a few seconds to run on an interface', "Use 'show cable-diagnostics tdr' to read the TDR results.");
      dev.tdrRun = dev.tdrRun || {};
      // show reports the last measurement, even if the cord has since moved.
      dev.tdrRun[args.if] = S.measureTdr(eng, dev, args.if);
      return done();
    }
    case 'tdr-show': {
      if (dev.tdrRun?.[args.if] === undefined) { L.push(`% TDR test was never issued on ${args.if}`); return done(); }
      const old = dev.tdrRun[args.if]; // older saves held only the test time
      const sample = typeof old === 'number' ? S.measureTdr(eng, dev, args.if) : old;
      L.push(...S.showTdr(eng, dev, args.if, sample));
      if (sample) eng.event({ type: 'tdr', host: dev.id, port: args.if,
        sampled: sample.change, meters: sample.len, status: sample.status });
      return done();
    }
    case 'ping': {
      let srcIp;
      if (args.src !== undefined) {
        const ifc = l3Ifaces(eng, dev).find(i => i.up && (typeof args.src === 'number' ? i.addr === args.src : i.name === args.src));
        if (!ifc) { L.push(typeof args.src === 'number' ? '% Invalid source address- IP address not on any of our up interfaces' : '% Invalid source interface - IP not enabled or interface is down'); return done(); }
        srcIp = ifc.addr;
      }
      L.push('Type escape sequence to abort.', `Sending 5, 100-byte ICMP Echos to ${fmtIp(args.ip)}, timeout is 2 seconds:`);
      if (srcIp !== undefined) L.push(`Packet sent with a source address of ${fmtIp(srcIp)} `);
      let marks = '';
      let ok = 0;
      const rtts = [];
      let r;
      for (let i = 0; i < 5; i++) {
        r = eng.probe({ from: dev.id, dst: args.ip, proto: 'icmp', record: true, srcIp });
        if (r.status === 'ok' && r.kind === 'reply' && eng.rand() < r.pass) { marks += '!'; ok++; rtts.push(Math.max(1, Math.round(r.rttMs + eng.rand() * (r.jitter || 0.2)))); }
        else if (r.status === 'ok' && (r.kind === 'net-unreachable' || r.kind === 'host-unreachable')) marks += 'U';
        else marks += '.';
      }
      L.push(marks, `Success rate is ${ok * 20} percent (${ok}/5)${ok ? `, round-trip min/avg/max = ${Math.min(...rtts)}/${Math.round(rtts.reduce((a, b) => a + b, 0) / rtts.length)}/${Math.max(...rtts)} ms` : ''}`);
      eng.event({ type: 'ping', host: dev.id, ip: args.ip, ok: ok > 0, ...(srcIp !== undefined ? { src: srcIp } : {}) });
      return done({ trace: r });
    }
    case 'trace': {
      L.push('Type escape sequence to abort.', `Tracing the route to ${fmtIp(args.ip)}`, 'VRF info: (vrf in name/id, vrf out name/id)');
      let r;
      for (let ttl = 1; ttl <= 30; ttl++) {
        // IOS sends UDP to 33434 and up; the destination ends the trace with an ICMP port unreachable
        r = eng.probe({ from: dev.id, dst: args.ip, proto: 'udp', dport: 33434 + (ttl - 1) * 3, ttl, record: true });
        if (r.status !== 'ok') {
          L.push(`  ${ttl} *  *  * `);
          if (ttl >= 3 && L.slice(-3).every(x => /\*  \*  \*/.test(x))) { note('(trainer: remaining hops also time out; output shortened)'); break; }
          continue;
        }
        const ms = () => Math.max(1, Math.round(r.rttMs + eng.rand()));
        const flag = r.kind === 'net-unreachable' ? ' !N' : r.kind === 'host-unreachable' ? ' !H' : '';
        L.push(`  ${ttl} ${fmtIp(r.responderIp)} ${ms()} msec${flag} ${ms()} msec${flag} ${ms()} msec${flag}`);
        if (r.kind !== 'ttl-exceeded') break;
      }
      eng.event({ type: 'trace', host: dev.id, ip: args.ip });
      return done({ trace: r });
    }

    // ---------------- config
    case 'interface': {
      const name = args.if;
      const parent = parentIf(name);
      if (/^(Vl|Lo)/.test(name) && !dev.ports[parent]) return ghostInterface(ctx, note, done);
      if (!dev.ports[parent] || dev.ports[parent].kind === 'console') return { lines: caretLines(ctx.prompt, ctx.line, ctx.line.toLowerCase().indexOf(' ') + 1) };
      if (name !== parent) {
        if (dev.kind !== 'router') return { lines: ['% Subinterfaces are not supported on this switch port.'] };
        if (!dev.subifs[name]) {
          dev.subifs[name] = { name, parent, vlan: null, native: false, adminUp: true, ip: null, helpers: [], aclIn: null, aclOut: null, nat: null, proxyArp: true, unreachables: true, description: '' };
          mut(ctx, `create ${name}`);
        }
        sess.mode = 'if';
        sess.ctx = { sub: name };
        return done();
      }
      sess.mode = 'if';
      sess.ctx = { iface: name };
      return done();
    }
    case 'if-ghost': return ghostInterface(ctx, note, done);
    case 'no-interface': {
      const name = args.if;
      if (!name || !dev.ports[parentIf(name)]) { note(`training image: "${ctx.line}" is valid IOS. Vlan and Loopback interfaces are not simulated here, so nothing has changed.`); return done(); }
      if (name === parentIf(name)) { L.push('% Removal of physical interfaces is not permitted.'); return done(); }
      if (!dev.subifs[name]) return { lines: caretLines(ctx.prompt, ctx.line, ctx.line.toLowerCase().lastIndexOf(' ') + 1) };
      delete dev.subifs[name];
      if (sess.ctx.sub === name) { sess.mode = 'config'; sess.ctx = {}; }
      L.push('% Not all config may be removed and may reappear after reactivating the logical-interface/sub-interfaces');
      mut(ctx);
      return done();
    }
    case 'if-range': {
      const { names, bad } = portRange(dev, args.range);
      if (bad !== undefined) return { lines: [...caretLines(ctx.prompt, ctx.raw, Math.max(0, ctx.raw.indexOf(bad))), { t: 'note', text: 'trainer: write a range as "interface range g0/10 - 20", or several with commas: "g0/1 - 4 , g0/9".' }] };
      sess.mode = 'if';
      sess.ctx = { range: names };
      return done();
    }
    case 'vlan': {
      const fresh = args.vlist.filter(v => !dev.vlans[v] && !S.RESERVED_VLANS[v]);
      for (const v of fresh) dev.vlans[v] = vlanName(v);
      if (fresh.length) mut(ctx);
      sess.mode = 'vlan';
      sess.ctx = { vlans: args.vlist };
      return done();
    }
    case 'vlan-name': {
      const [v, second] = sess.ctx.vlans, fixed = sess.ctx.vlans.find(x => x === 1 || S.RESERVED_VLANS[x]);
      if (fixed) { note(`training image: VLAN ${fixed} keeps its name. A real switch refuses this too; its exact message is not known here.`); return done(); }
      if (second && args.name) { note('trainer: a name belongs to one VLAN. Open that VLAN alone, for example: vlan 10'); return done(); }
      for (const x of sess.ctx.vlans) if (dev.vlans[x]) dev.vlans[x] = args.name ?? vlanName(x);
      if (args.name && !dev.vlans[v]) dev.vlans[v] = args.name; // deleted on another console: the name brings it back
      mut(ctx);
      return done();
    }
    case 'no-vlan': {
      const fixed = args.vlist.find(v => v === 1 || (S.RESERVED_VLANS[v] && !dev.vlans[v])); // an older save can hold a second VLAN 1002: that one may go
      if (fixed) { L.push(`%Default VLAN ${fixed} may not be deleted.`); return done(); }
      const gone = args.vlist.filter(v => dev.vlans[v]);
      for (const v of gone) delete dev.vlans[v];
      if (sess.mode === 'vlan' && sess.ctx.vlans.every(v => !dev.vlans[v])) { sess.mode = 'config'; sess.ctx = {}; }
      if (gone.length) mut(ctx);
      return done();
    }
    case 'stp-mode': dev.stp.mode = /rapid/i.test(ctx.line) && !/^no\s/i.test(ctx.line) ? 'rapid-pvst' : 'pvst'; mut(ctx); return done(); // "no": back to PVST+
    case 'stp-on': {
      dev.stp.disabled = subtractRanges(dev.stp.disabled || [], args.vlist);
      mut(ctx);
      return done();
    }
    case 'stp-off': {
      dev.stp.disabled = addRanges(dev.stp.disabled || [], args.vlist);
      mut(ctx);
      return done();
    }
    case 'stp-prio': {
      if (args.prio % 4096 !== 0 || args.prio > 61440) {
        L.push('% Bridge Priority must be in increments of 4096.', '% Allowed values are:', '  0     4096  8192  12288 16384 20480 24576 28672', '  32768 36864 40960 45056 49152 53248 57344 61440');
        return done();
      }
      for (const v of args.vlist) dev.stp.priority[v] = args.prio;
      mut(ctx);
      return done();
    }
    case 'stp-root': {
      // The macro writes a plain priority. secondary: 28672. primary: 24576 if that wins the election,
      // otherwise 4096 below the best other bridge (the current root) in this VLAN.
      const secondary = /secondary\s*$/i.test(ctx.line);
      eng.ensure();
      for (const v of args.vlist) {
        let prio = secondary ? 28672 : 24576;
        const info = eng.stpInfo?.[v];
        const mine = info?.rootOf?.[dev.id];
        const others = mine ? Object.keys(info.rootOf).filter(id => id !== dev.id && info.rootOf[id] === mine).map(id => eng.s.devices[id]) : [];
        const best = others.map(o => [o.stp.priority?.[v] ?? 32768, parseInt(o.mac, 16)]).sort((a, b) => a[0] - b[0] || a[1] - b[1])[0];
        if (!secondary && best && (best[0] < prio || (best[0] === prio && best[1] < parseInt(dev.mac, 16)))) prio = best[0] - 4096;
        if (prio < 0) { note(`training image: VLAN ${v} root already uses priority 0; this switch cannot undercut it (priority left unchanged).`); continue; }
        dev.stp.priority[v] = prio;
      }
      mut(ctx);
      return done();
    }
    case 'stp-prio-clear': for (const v of args.vlist) delete dev.stp.priority[v]; mut(ctx); return done();
    case 'snoop-on': dev.snoop.enabled = true; mut(ctx); return done();
    case 'snoop-off': dev.snoop.enabled = false; mut(ctx); return done();
    case 'snoop-vlan': dev.snoop.vlans = [...new Set([...dev.snoop.vlans, ...args.vlist])].sort((a, b) => a - b); mut(ctx); return done();
    case 'snoop-novlan': dev.snoop.vlans = dev.snoop.vlans.filter(v => !args.vlist.includes(v)); mut(ctx); return done();
    case 'snoop-o82': dev.snoop.opt82 = !/^no\s/i.test(ctx.line); mut(ctx); return done();
    case 'relay-trust-all': dev.relayTrustAll = !/^no\s/i.test(ctx.line); mut(ctx); return done();
    case 'relay-trust': for (const p of ifTargets(ctx)) p.relayTrust = !/^no\s/i.test(ctx.line); mut(ctx); return done();

    case 'route':
    case 'route-ifnh': {
      if (networkOf(args.net, args.mask) !== args.net) { L.push('%Inconsistent address and mask'); return done(); }
      const nh = args.nh;
      if (args.ad !== undefined && (args.ad < 1 || args.ad > 255)) return { lines: caretLines(ctx.prompt, ctx.line, tokenize(ctx.line).find((t, i) => i > 4 && t.v === String(args.ad))?.pos ?? 0) }; // distance <1-255>
      const r = { net: args.net, len: args.mask, nh: typeof nh === 'number' ? nh : null, iface: typeof nh === 'string' ? nh : null, ad: args.ad ?? 1 };
      if (handler === 'route-ifnh') { r.iface = args.if; r.nh = args.nh; }
      if (r.iface && !dev.ports[parentIf(r.iface)]) return { lines: caretLines(ctx.prompt, ctx.line, ctx.line.lastIndexOf(' ') + 1) };
      if (r.nh !== null && l3Owns(dev, r.nh)) { L.push(`%Invalid next hop address (it's this router)`); return done(); }
      const exists = dev.routes.find(x => x.net === r.net && x.len === r.len && (x.nh ?? null) === r.nh && (x.iface ?? null) === r.iface);
      if (args.label) r.name = args.label;
      if (exists) { if ((exists.ad ?? 1) !== r.ad || (r.name && exists.name !== r.name)) { exists.ad = r.ad; if (r.name) exists.name = r.name; mut(ctx); } return done(); }
      dev.routes.push(r);
      mut(ctx);
      return done();
    }
    case 'no-route': {
      const nh = args.nh;
      const before = dev.routes.length;
      // the line of the configuration, word for word, or its beginning: distance and name count only when they are given
      const same = x => (args.via !== undefined ? x.iface === args.if && x.nh === args.via : typeof nh === 'number' ? x.nh === nh && !x.iface : x.iface === nh && x.nh == null)
        && (args.ad === undefined || (x.ad ?? 1) === args.ad);
      dev.routes = dev.routes.filter(x => !(x.net === args.net && x.len === args.mask && same(x)));
      if (dev.routes.length === before) L.push('%No matching route to delete');
      else mut(ctx);
      return done();
    }
    case 'no-route-all': {
      const before = dev.routes.length;
      dev.routes = dev.routes.filter(x => !(x.net === args.net && x.len === args.mask));
      if (dev.routes.length === before) L.push('%No matching route to delete');
      else mut(ctx);
      return done();
    }
    case 'acl-ext':
    case 'acl-std': {
      const kind = handler === 'acl-ext' ? 'extended' : 'standard';
      if (dev.acls[args.name] && dev.acls[args.name].kind !== kind) { L.push(`% A named ${dev.acls[args.name].kind} IP access list with this name already exists`); return done(); }
      if (!dev.acls[args.name]) { dev.acls[args.name] = { kind, entries: [] }; mut(ctx); }
      sess.mode = kind === 'extended' ? 'acl-ext' : 'acl-std';
      sess.ctx = { acl: args.name };
      return done();
    }
    case 'no-acl': {
      if (!dev.acls[args.name]) return done();
      delete dev.acls[args.name];
      mut(ctx);
      return done();
    }
    case 'acl-num': {
      const n = args.num;
      const kind = (n >= 1 && n <= 99) || (n >= 1300 && n <= 1999) ? 'standard' : (n >= 100 && n <= 199) || (n >= 2000 && n <= 2699) ? 'extended' : null;
      if (!kind) return { lines: caretLines(ctx.prompt, ctx.line, ctx.line.indexOf(String(n))) };
      const toks = tokenize(args.rest).map(t => t.v);
      if (toks[0]?.toLowerCase() === 'remark') {
        const acl = (dev.acls[String(n)] ||= { kind, entries: [] });
        acl.entries.push({ seq: nextSeq(acl), remark: toks.slice(1).join(' ') });
        mut(ctx);
        return done();
      }
      const r = parseAce(kind, toks);
      if (r.errTok >= toks.length) return { lines: ['% Incomplete command.', ''] };
      if (r.errTok !== undefined) return { lines: [...caretLines(ctx.prompt, ctx.line, ctx.line.indexOf(args.rest) + tokenize(args.rest)[r.errTok].pos), ...S.portHint(toks[r.errTok])] };
      const acl = (dev.acls[String(n)] ||= { kind, entries: [] });
      if (acl.entries.some(e => sameAce(e, r.ace))) return done();
      acl.entries.push({ seq: nextSeq(acl), ...r.ace });
      mut(ctx);
      return done();
    }
    case 'no-acl-num': {
      const n = String(args.num);
      if (dev.acls[n]) { delete dev.acls[n]; mut(ctx); }
      if (args.rest !== undefined) note(`trainer: "no access-list ${n} ..." deletes the whole list ${n}, not one line of it. To take out one line: ip access-list ${args.num < 100 || (args.num >= 1300 && args.num < 2000) ? 'standard' : 'extended'} ${n}, then "no" and the number of the line.`);
      return done();
    }
    case 'ace':
    case 'ace-seq': {
      const acl = openAcl(dev, sess);
      const text = handler === 'ace' ? ctx.line : args.rest;
      const toks = tokenize(text).map(t => t.v);
      if (handler === 'ace-seq' && toks[0]?.toLowerCase() === 'remark') {
        acl.entries.push({ seq: args.seq, remark: toks.slice(1).join(' ') });
        mut(ctx);
        return done();
      }
      const r = parseAce(acl.kind, toks);
      if (r.errTok !== undefined) {
        const base = ctx.line.indexOf(text);
        const tk = tokenize(text)[Math.min(r.errTok, toks.length - 1)];
        if (r.errTok >= toks.length) return { lines: ['% Incomplete command.', ''] };
        return { lines: [...caretLines(ctx.prompt, ctx.line, base + (tk ? tk.pos : 0)), ...S.portHint(tk?.v)] };
      }
      if (acl.entries.some(e => !e.remark && sameAce(e, r.ace))) return done();
      const seq = handler === 'ace-seq' ? args.seq : nextSeq(acl);
      if (acl.entries.some(e => e.seq === seq)) { L.push('% Duplicate sequence number'); return done(); }
      acl.entries.push({ seq, ...r.ace });
      acl.entries.sort((a, b) => a.seq - b.seq);
      mut(ctx);
      return done();
    }
    case 'remark': { const acl = openAcl(dev, sess); acl.entries.push({ seq: nextSeq(acl), remark: args.text }); mut(ctx); return done(); }
    case 'ace-del': {
      const acl = openAcl(dev, sess);
      const before = acl.entries.length;
      acl.entries = acl.entries.filter(e => e.seq !== args.seq);
      if (before !== acl.entries.length) mut(ctx);
      return done();
    }
    case 'ace-no': {
      const acl = openAcl(dev, sess);
      const toks = tokenize(ctx.line.replace(/^no\s+/i, '')).map(t => t.v);
      const r = parseAce(acl.kind, toks);
      if (!r.ace) return { lines: ['% Invalid access list entry'] };
      const before = acl.entries.length;
      acl.entries = acl.entries.filter(e => e.remark || !sameAce(e, r.ace));
      if (before !== acl.entries.length) mut(ctx);
      return done();
    }
    case 'nat-rule': {
      if (!dev.nat.some(r => r.acl === args.acl && r.iface === args.if)) { dev.nat.push({ acl: args.acl, iface: args.if, overload: true }); mut(ctx); }
      return done();
    }
    case 'no-nat-rule': dev.nat = dev.nat.filter(r => !(r.acl === args.acl && r.iface === args.if)); mut(ctx); return done();

    // ---------------- interface
    // Recovering an err-disabled port takes "shutdown" then "no shutdown"; "no shutdown" alone leaves it err-disabled.
    case 'shut': for (const p of ifTargets(ctx)) { p.adminUp = false; p.errDisabled = null; } mut(ctx); return done();
    case 'noshut': for (const p of ifTargets(ctx)) p.adminUp = true; mut(ctx); return done();
    case 'poe-auto': case 'poe-never':
      for (const p of ifTargets(ctx)) p.poeOff = handler === 'poe-never';
      mut(ctx);
      return done();
    case 'desc': for (const p of ifTargets(ctx)) p.description = args.text; mut(ctx); return done();
    case 'nodesc': for (const p of ifTargets(ctx)) p.description = ''; mut(ctx); return done();
    case 'speed': case 'speed-auto': {
      const word = ctx.line.split(/\s+/)[1], v = handler === 'speed-auto' || /^a/i.test(word) ? 'auto' : Number(word);
      if (sess.ctx.sub) return { lines: ['% Invalid input: speed applies to physical interfaces'] };
      const stuck = v === 1000 && dev.kind === 'switch' ? ifTargets(ctx).filter(p => p.duplex === 'half') : [];
      if (stuck.length) note(noHalfGigabit(stuck, 'speed 1000', 'duplex auto'));
      const set = ifTargets(ctx).filter(p => !stuck.includes(p));
      for (const p of set) p.speed = v;
      if (set.length) mut(ctx);
      return done();
    }
    case 'duplex': case 'duplex-auto': {
      const v = handler === 'duplex-auto' ? 'auto' : ['auto', 'full', 'half'].find(x => x.startsWith(ctx.line.split(/\s+/)[1].toLowerCase()));
      if (sess.ctx.sub) return { lines: ['% Invalid input: duplex applies to physical interfaces'] };
      const stuck = v === 'half' && dev.kind === 'switch' ? ifTargets(ctx).filter(p => p.speed === 1000) : [];
      if (stuck.length) note(noHalfGigabit(stuck, 'duplex half', 'speed 100'));
      const set = ifTargets(ctx).filter(p => !stuck.includes(p));
      for (const p of set) p.duplex = v;
      if (set.length) mut(ctx);
      return done();
    }
    case 'sw-mode': {
      const trunk = /\bt\w*\s*$/i.test(ctx.line); // also abbreviated
      const refused = trunk ? ifTargets(ctx).filter(p => S.encapOf(p) === 'negotiate') : [];
      const set = ifTargets(ctx).filter(p => !refused.includes(p));
      for (const p of set) { keepEncap(p); p.mode = trunk ? 'trunk' : 'access'; }
      for (const _ of refused) L.push('Command rejected: An interface whose trunk encapsulation is "Auto" can not be configured to "trunk" mode.');
      if (refused.length) note('trainer: this switch also knows ISL, an older way to tag frames, so it wants to hear which one to use. Type first: switchport trunk encapsulation dot1q. A switch that knows only 802.1Q, such as a Catalyst 2960, does not have that command.');
      if (set.length) mut(ctx);
      return done();
    }
    case 'sw-encap': {
      const { how } = ctx.cmd;
      if (how === 'isl') { note(`training image: "${ctx.line}" is valid IOS on this switch, but only 802.1Q is simulated here, so nothing has changed.`); return done(); }
      const refused = how === 'negotiate' ? ifTargets(ctx).filter(p => p.mode === 'trunk') : [];
      const set = ifTargets(ctx).filter(p => !refused.includes(p));
      for (const p of set) if (how === 'dot1q') p.encap = 'dot1q'; else delete p.encap;
      for (const _ of refused) L.push('Command rejected: A port which is configured to "trunk" mode can not be configured to negotiate the encapsulation');
      if (set.length) mut(ctx);
      return done();
    }
    case 'sw-nonegotiate': for (const p of ifTargets(ctx)) p.nonegotiate = !/^no\s/i.test(ctx.line); mut(ctx); return done();
    case 'sw-mode-default': note(`training image: "${ctx.line}" is valid IOS: the port would negotiate its mode again (dynamic auto). This image knows only access and trunk, so nothing has changed.`); return done();
    case 'sw-access': {
      if (S.RESERVED_VLANS[args.vlan]) { note(`training image: VLAN ${args.vlan} is reserved for older kinds of networks (FDDI and Token Ring) and carries no Ethernet port here, so nothing has changed.`); return done(); }
      if (!dev.vlans[args.vlan]) { dev.vlans[args.vlan] = vlanName(args.vlan); L.push('% Access VLAN does not exist. Creating vlan ' + args.vlan); }
      for (const p of ifTargets(ctx)) p.accessVlan = args.vlan;
      mut(ctx);
      return done();
    }
    case 'sw-access-default': for (const p of ifTargets(ctx)) p.accessVlan = 1; mut(ctx); return done();
    case 'sw-allowed': for (const p of ifTargets(ctx)) p.allowed = [...args.vlist]; mut(ctx); return done();
    case 'sw-allowed-add': for (const p of ifTargets(ctx)) p.allowed = p.allowed === 'all' ? 'all' : [...new Set([...p.allowed, ...args.vlist])].sort((a, b) => a - b); mut(ctx); return done();
    case 'sw-allowed-remove': for (const p of ifTargets(ctx)) { const base = p.allowed === 'all' ? range(1, 4094) : p.allowed; p.allowed = base.filter(v => !args.vlist.includes(v)); } mut(ctx); return done();
    case 'sw-allowed-except': for (const p of ifTargets(ctx)) p.allowed = range(1, 4094).filter(v => !args.vlist.includes(v)); mut(ctx); return done();
    case 'sw-allowed-all': {
      for (const p of ifTargets(ctx)) p.allowed = 'all';
      mut(ctx);
      if (args.vlist) note('trainer: this puts the whole list back to its default, all VLANs. To take out single ones: switchport trunk allowed vlan remove <list>');
      return done();
    }
    case 'sw-allowed-none': for (const p of ifTargets(ctx)) p.allowed = []; mut(ctx); return done();
    case 'sw-native': for (const p of ifTargets(ctx)) p.native = args.vlan; mut(ctx); return done();
    case 'sw-native-default': for (const p of ifTargets(ctx)) p.native = 1; mut(ctx); return done();
    case 'portfast': {
      const trunkForm = /\bt\w*\s*$/i.test(ctx.line);
      for (const p of ifTargets(ctx)) p.portfast = trunkForm ? 'trunk' : true;
      L.push('%Warning: portfast should only be enabled on ports connected to a single', ' host. Connecting hubs, concentrators, switches, bridges, etc... to this', ' interface  when portfast is enabled, can cause temporary bridging loops.', ' Use with CAUTION');
      if (!trunkForm) { // why the plain form does nothing on a trunk
        const n = ifTargets(ctx).length;
        if (n > 1) L.push('', `%Portfast will be configured in ${n} interfaces due to the range command`, ' but will only have effect when the interfaces are in a non-trunking mode.');
        else L.push('', `%Portfast has been configured on ${longIf(ifTargets(ctx)[0].name)} but will only`, ' have effect when the interface is in a non-trunking mode.');
      }
      mut(ctx);
      return done();
    }
    case 'no-portfast': for (const p of ifTargets(ctx)) p.portfast = false; mut(ctx); return done();
    case 'bpduguard': for (const p of ifTargets(ctx)) p.bpduguard = true; mut(ctx); return done();
    case 'no-bpduguard': for (const p of ifTargets(ctx)) p.bpduguard = false; mut(ctx); return done();
    case 'snoop-trust': for (const p of ifTargets(ctx)) p.snoopTrust = true; mut(ctx); return done();
    case 'snoop-untrust': for (const p of ifTargets(ctx)) p.snoopTrust = false; mut(ctx); return done();
    case 'ip-addr': {
      const [t] = ifTargets(ctx);
      const name = sess.ctx.sub || sess.ctx.iface;
      if (sess.ctx.sub && t.vlan === null) { L.push('% Configuring IP routing on a LAN subinterface is only allowed if that', 'subinterface is already configured as part of an IEEE 802.10, IEEE 802.1Q,', 'or ISL vLAN.'); return done(); }
      const net = networkOf(args.ip, args.mask);
      if (args.mask < 31 && (args.ip === net || args.ip === (net | (~(0xffffffff << (32 - args.mask)) >>> 0)) >>> 0)) { L.push('Bad mask /' + args.mask + ' for address ' + fmtIp(args.ip)); return done(); }
      for (const other of allL3(dev)) {
        if (other.name === name || !other.ip) continue;
        if (overlaps(args.ip, args.mask, other.ip.addr, other.ip.len)) {
          L.push(`% ${fmtIp(net)} overlaps with ${longIf(other.name)}`);
          return done();
        }
      }
      t.ip = { addr: args.ip, len: args.mask };
      mut(ctx);
      return done();
    }
    case 'no-ip-addr': {
      for (const p of ifTargets(ctx)) {
        if (args.ip !== undefined && !(p.ip && p.ip.addr === args.ip && p.ip.len === args.mask)) { note(`trainer: this is not the address of this interface, so nothing was removed. It has ${p.ip ? `${fmtIp(p.ip.addr)} ${fmtMask(p.ip.len)}` : 'none'}.`); return done(); }
        p.ip = null;
      }
      mut(ctx);
      return done();
    }
    case 'helper': for (const p of ifTargets(ctx)) { if (!p.helpers.includes(args.ip)) p.helpers.push(args.ip); } mut(ctx); return done();
    case 'no-helper': for (const p of ifTargets(ctx)) p.helpers = args.ip !== undefined ? p.helpers.filter(h => h !== args.ip) : []; mut(ctx); return done();
    case 'acg': {
      const dir = /\bout\s*$/i.test(ctx.line) ? 'aclOut' : 'aclIn';
      for (const p of ifTargets(ctx)) p[dir] = args.acl;
      mut(ctx);
      return done();
    }
    case 'no-acg': {
      const dir = /\bout\s*$/i.test(ctx.line) ? 'aclOut' : 'aclIn';
      for (const p of ifTargets(ctx)) if (p[dir] === args.acl) p[dir] = null;
      mut(ctx);
      return done();
    }
    case 'nat-if': for (const p of ifTargets(ctx)) p.nat = /outside/i.test(ctx.line) ? 'outside' : 'inside'; mut(ctx); return done();
    case 'no-nat-if': for (const p of ifTargets(ctx)) p.nat = null; mut(ctx); return done();
    case 'encap': {
      if (!sess.ctx.sub) return { lines: ['% Configure encapsulation on a subinterface (e.g. interface g0/1.10)'] };
      const s = dev.subifs[sess.ctx.sub];
      const clash = Object.values(dev.subifs).find(x => x !== s && x.parent === s.parent && x.vlan === args.vlan);
      if (clash) { L.push(`% Configuration of multiple subinterfaces of the same main`, `% interface with the same VID (${args.vlan}) is not permitted.`, `% This VID is already configured on ${longIf(clash.name)}.`); return done(); }
      s.vlan = args.vlan;
      s.native = /native/i.test(ctx.line);
      mut(ctx);
      return done();
    }
    case 'no-encap': {
      const s = sess.ctx.sub && dev.subifs[sess.ctx.sub];
      if (!s || s.vlan === null) return done();
      if (args.vlan !== undefined && args.vlan !== s.vlan) { note(`trainer: this subinterface carries VLAN ${s.vlan}, so nothing was removed.`); return done(); }
      s.vlan = null;
      s.native = false;
      mut(ctx);
      note('trainer: without a VLAN ID this subinterface carries no traffic, whatever address it has.');
      return done();
    }
    case 'proxy': for (const p of ifTargets(ctx)) p.proxyArp = true; mut(ctx); return done();
    case 'no-proxy': for (const p of ifTargets(ctx)) p.proxyArp = false; mut(ctx); return done();
    case 'unreach': for (const p of ifTargets(ctx)) p.unreachables = true; mut(ctx); return done();
    case 'no-unreach': for (const p of ifTargets(ctx)) p.unreachables = false; mut(ctx); return done();
    default: {
      // ---- ipv6
      const r6 = runIpv6(handler, ctx, { mut, ifTarget: c => (c.sess.ctx.sub ? c.dev.subifs[c.sess.ctx.sub] : c.sess.ctx.iface ? c.dev.ports[c.sess.ctx.iface] : null) });
      if (r6) return r6;
      const r = ospfHandle(handler, ctx); // ---- ospf (Act II)
      if (r) return r;
      L.push(`% Command not implemented in this training image: ${ctx.line}`);
      return done();
    }
  }
}

/** A trunk from before the encapsulation was stored: once it is no longer a trunk, only the field says that it was 802.1Q. */
function keepEncap(p) { if (S.encapOf(p) === 'dot1q') p.encap = 'dot1q'; }

/** Gigabit has no half duplex, so a switch refuses the pair. Its words for that are not known: only the simulator speaks here. */
const noHalfGigabit = (ports, line, first) => `simulator: "${line}" was not applied to ${ports.map(p => p.name).join(', ')}, because a port at 1000 Mb/s has no half duplex. Type "${first}" first. How the real switch words this refusal is not known here.`;

/** `interface Vlan1`: a real interface this image does not model. Leaves the previous interface, so its lines cannot land there. */
function ghostInterface(ctx, note, done) {
  ctx.sess.mode = 'if-ghost';
  ctx.sess.ctx = {};
  note(`training image: "${ctx.line}" is valid IOS but is not simulated here. Lines typed for it are accepted and change nothing.`);
  return done();
}

/** Ports named by `interface range`: "g0/9 - 12 , g0/20". Returns { names } or the part that names no port: { bad }. */
function portRange(dev, text) {
  const names = [];
  for (const part of text.split(',')) {
    const m = /^\s*([a-z-]+)\s*(\d+)\/(\d+)(?:\s*-\s*(?:[a-z-]+\s*\d+\/|\d+\/)?(\d+))?\s*$/i.exec(part);
    const first = m && canonIf(`${m[1]}${m[2]}/${m[3]}`);
    if (!first) return { bad: part.trim() || ',' };
    const stem = first.replace(/\d+$/, '');
    for (let i = Number(m[3]); i <= Number(m[4] ?? m[3]); i++) {
      if (!dev.ports[`${stem}${i}`]) return { bad: part.trim() };
      if (!names.includes(`${stem}${i}`)) names.push(`${stem}${i}`);
    }
    if (Number(m[4] ?? m[3]) < Number(m[3])) return { bad: part.trim() };
  }
  return { names };
}

function allL3(dev) {
  const out = [];
  for (const p of Object.values(dev.ports)) if (p.ip) out.push({ name: p.name, ip: p.ip });
  for (const s of Object.values(dev.subifs || {})) if (s.ip) out.push({ name: s.name, ip: s.ip });
  return out;
}

function l3Owns(dev, ip) { return allL3(dev).some(x => x.ip.addr === ip); }

const vlanName = v => `VLAN${String(v).padStart(4, '0')}`;

/** The list this prompt stands in. If it was deleted on another console, its next line brings it back. */
function openAcl(dev, sess) {
  return (dev.acls[sess.ctx.acl] ||= { kind: sess.mode === 'acl-std' ? 'standard' : 'extended', entries: [] });
}

function nextSeq(acl) {
  return acl.entries.length ? Math.max(...acl.entries.map(e => e.seq)) + 10 : 10;
}

function range(a, b) { const r = []; for (let i = a; i <= b; i++) r.push(i); return r; }

function addRanges(ranges, list) {
  const set = new Set();
  for (const [a, b] of ranges) for (let v = a; v <= b; v++) set.add(v);
  for (const v of list) set.add(v);
  return toRanges([...set]);
}

function subtractRanges(ranges, list) {
  const set = new Set();
  for (const [a, b] of ranges) for (let v = a; v <= b; v++) set.add(v);
  for (const v of list) set.delete(v);
  return toRanges([...set]);
}

function toRanges(vals) {
  const xs = vals.sort((a, b) => a - b);
  const out = [];
  for (let i = 0; i < xs.length; i++) {
    let j = i;
    while (j + 1 < xs.length && xs[j + 1] === xs[j] + 1) j++;
    out.push([xs[i], xs[j]]);
    i = j;
  }
  return out;
}

export function iosComplete(eng, sess, line) {
  const dev = eng.s.devices[sess.dev];
  const g = GRAMMARS[dev.kind === 'router' ? 'router' : 'switch'];
  return g.complete(sess.mode, normaliseIfSpacing(line));
}

export { promptFor, NOT_SIMULATED };
