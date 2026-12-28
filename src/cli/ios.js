// Cisco IOS-like CLI for routers and switches. A subset, but with real syntax, modes, abbreviations,
// "?" help, caret errors, running-config, and behaviour driven by the engine.
import { Grammar, caretLines, tokenize, sameAce, common, numFit, wordFit, helpScreen, protocolOf, PLACES } from './parser.js';
import * as S from './ios-show.js';
import { LEVELS } from '../engine/operations.js';
import { fmtIp, parseIp, maskToPrefix, networkOf, overlaps, fmtMask, inSubnet, wildcardMatch, broadcastOf } from '../engine/ipv4.js';
import { longIf, canonIf, parentIf, portDefaults } from '../engine/model.js';
import { initialTtl } from '../engine/trace.js';
import { l3Ifaces, PROTO_NUM } from '../engine/routing.js';
import { addIpv6Grammar, runIpv6, answerPing6, parseAce6, OIF_PROMPT } from './ios-ipv6.js'; // ---- ipv6
import { NOT_SIMULATED, SECTIONS as LISTED, sectionOf } from './ios-known.js';
import { ALSO_VALID, ALSO_SECTIONS, ALSO_WHY } from './ios-also.js';
import { BEHIND, variants } from './ios-behind.js';
import { helpText, helpArgs, helpRest, helpRange, HEADINGS, ENTRY, FILE_ONLY, unlisted } from './ios-help.js';
import { aceHelp, spellOut } from './ace-help.js';
import { remark } from './shell.js';
import { natRows } from '../engine/nat.js';
import { showIpv6AccessList } from './ios-show6.js';
import { addOspfGrammar, addLineGrammar, ospfHandle, confirmAnswer } from './ios-ospf.js'; // ---- ospf (Act II)

function promptFor(dev, sess) {
  const h = dev.hostname;
  if (openQuestion(sess)) return sess.confirm.prompt;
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
    default: { const s = SECTIONS[sess.mode.slice(SECTION.length)]; return s ? `${h}(${s[0]})#` : `${h}#`; }
  }
}

/** The sections that are not simulated, those that "?" can list and the others. The mode of one is SECTION and its key. */
const SECTIONS = { ...LISTED, ...ALSO_SECTIONS };
const SECTION = 'section-';

// ------------------------------------------------------------------ ACE parsing
function parseAddrSpec(toks, i) {
  const t = toks[i]?.toLowerCase();
  if (t === 'any') return { spec: { any: true }, next: i + 1 };
  if (t === 'host') {
    const ip = parseIp(toks[i + 1] || '');
    if (ip === null) return { err: i + 1, want: ['IP'] };
    return { spec: { addr: ip, wild: 0 }, next: i + 2 };
  }
  const ip = parseIp(toks[i] || '');
  if (ip === null) return { err: i, want: ['any', 'host', 'IP'] };
  const w = parseIp(toks[i + 1] || '');
  if (w === null) return { err: i + 1, want: ['IP'] };
  return { spec: { addr: (ip & ~w) >>> 0, wild: w }, next: i + 2 };
}

function parsePortNum(proto, t) {
  if (t === undefined) return null;
  if (/^\d+$/.test(t)) { const n = Number(t); return n <= 65535 ? n : null; }
  return S.portNumber(proto, t);
}

const PORT_OPS = ['eq', 'neq', 'lt', 'gt', 'range'];

function parsePortSpec(proto, toks, i) {
  const op = toks[i]?.toLowerCase(), want = ['NUM', ...S.portWords(proto)];
  if (!PORT_OPS.includes(op)) return { spec: null, next: i };
  if (op === 'range') {
    const a = parsePortNum(proto, toks[i + 1]);
    const b = parsePortNum(proto, toks[i + 2]);
    if (a === null) return { err: i + 1, want };
    if (b === null) return { err: i + 2, want };
    return { spec: { op, ports: [a, b] }, next: i + 3 };
  }
  const ports = [];
  let j = i + 1;
  while (j < toks.length && parsePortNum(proto, toks[j]) !== null && (op === 'eq' || ports.length === 0)) { ports.push(parsePortNum(proto, toks[j])); j++; }
  if (!ports.length) return { err: i + 1, want };
  return { spec: { op, ports }, next: j };
}

const ICMP_NAMES = ['echo', 'echo-reply', 'unreachable', 'net-unreachable', 'host-unreachable', 'port-unreachable', 'administratively-prohibited', 'packet-too-big', 'redirect', 'time-exceeded', 'ttl-exceeded', 'traceroute'];
const ICMP_TYPES = { 0: 'echo-reply', 3: 'unreachable', 5: 'redirect', 8: 'echo', 11: 'time-exceeded', 30: 'traceroute' }; // typed as a number, shown as a word
const PROTOCOLS = ['ip', 'tcp', 'udp', 'icmp', 'ospf', 'eigrp', 'gre', 'esp', 'ahp', 'igmp', 'ipinip', 'pim'];
const PROTOCOL_NUMBERS = { 0: 'ip', ...Object.fromEntries(Object.entries(PROTO_NUM).map(([name, n]) => [n, name])) }; // typed as a number, shown as a word where IOS has one

/** Parse "permit tcp any host 1.2.3.4 eq 443" etc. Returns { ace } or { errTok, want }: the word that does not fit and what may stand there. */
export function parseAce(kind, toks) {
  const action = toks[0]?.toLowerCase();
  if (!['permit', 'deny'].includes(action)) return { errTok: 0, want: ['permit', 'deny'] };
  if (kind === 'standard') {
    const a = parseAddrSpec(toks, 1);
    if (a.err !== undefined) {
      // "permit 10.0.0.0" without wildcard means host in a standard ACL
      const ip = parseIp(toks[1] || ''), log = toks[2]?.toLowerCase() === 'log';
      if (ip !== null && (toks.length === 2 || (log && toks.length === 3))) return { ace: { action, src: { addr: ip, wild: 0 }, ...(log ? { log } : {}) } };
      return { errTok: a.err, want: ip !== null && a.err === 2 ? [...a.want, 'log'] : a.want };
    }
    const log = toks[a.next]?.toLowerCase() === 'log';
    if (a.next + (log ? 1 : 0) < toks.length) return { errTok: a.next + (log ? 1 : 0), want: log ? [] : ['log'] };
    return { ace: { action, src: a.spec, ...(log ? { log } : {}) } };
  }
  const proto = protocolOf(toks[1], PROTOCOLS, PROTOCOL_NUMBERS);
  if (proto === null) return { errTok: 1, want: ['PROTO', ...PROTOCOLS] };
  const s = parseAddrSpec(toks, 2);
  if (s.err !== undefined) return { errTok: s.err, want: s.want };
  let i = s.next;
  let sop = null;
  let dop = null;
  if (proto === 'tcp' || proto === 'udp') {
    const sp = parsePortSpec(proto, toks, i);
    if (sp.err !== undefined) return { errTok: sp.err, want: sp.want };
    sop = sp.spec; i = sp.next;
  }
  const d = parseAddrSpec(toks, i);
  if (d.err !== undefined) return { errTok: d.err, want: d.err === i && sop === null && ['tcp', 'udp'].includes(proto) ? [...d.want, ...PORT_OPS] : d.want };
  i = d.next;
  if (proto === 'tcp' || proto === 'udp') {
    const dp = parsePortSpec(proto, toks, i);
    if (dp.err !== undefined) return { errTok: dp.err, want: dp.want };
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
    else return { errTok: i, want: ['log', ...(proto === 'tcp' ? ['established'] : []), ...(proto === 'icmp' && !icmpType ? ICMP_NAMES : []), ...(['tcp', 'udp'].includes(proto) && dop === null ? PORT_OPS : [])] };
  }
  return { ace: { action, proto, src: s.spec, sop, dst: d.spec, dop, icmpType, log, ...(established ? { established } : {}) } };
}

// ------------------------------------------------------------------ grammar

/** The lines of the sections that are not simulated: >key names the section a line opens, a * stands for arguments. */
function addSections(g, sections) {
  for (const [key, [, lines]] of Object.entries(sections)) {
    const m = SECTION + key;
    g.add(m, 'exit', 'sub-exit');
    g.add(m, 'end', 'end');
    g.add(m, 'do <LINE:cmd>', 'do');
    for (const t of lines.split(', ')) addNamed(g, m, t);
  }
}
function addNamed(g, modes, entry, back = true, why) {
  const [line, opens] = entry.split(/>(?=[a-z0-9]+$)/), full = line.replace('*', '<LINE:rest>');
  g.add(modes, full, 'unimpl', { opens, why });
  if (back && !line.startsWith('no ')) g.add(modes, `no ${full}`, 'unimpl', { why });
  if (back && / \*$/.test(line)) g.add(modes, `no ${line.slice(0, -2)}`, 'unimpl');
}

const TABLE_OF = { user: 'exec', 'router-ospf': 'ospf', 'if-ghost': 'if' }, CHECKS = new Map();
/** A grammar for what may stand behind the words of a command that is only noted, built when somebody gets there; null if nothing is written down. */
function behind(kind, mode, cmd) {
  if (cmd.handler !== 'unimpl' || !['LINE', 'WORD'].includes(cmd.spec.at(-1).arg)) return null;
  const path = cmd.template.replace(/^no /, '').replace(/ \S+$/, '').replace(/<(\w+):\w+>/g, '<$1>'), table = TABLE_OF[mode] ?? mode.replace(SECTION, '');
  const text = BEHIND[kind][table]?.[path] ?? BEHIND.both[table]?.[path], key = `${kind} ${mode} ${path}`;
  if (text && !CHECKS.has(key)) {
    const g = new Grammar({ word: (...place) => helpText(kind, ...place), args: helpArgs, rest: helpRest, range: helpRange, missing: remark('training image: what stands here is checked, not simulated. The list may be incomplete, and help texts are missing.') });
    for (const v of variants(text)) g.add(mode, `${path} ${v}`.trim(), 'unimpl');
    CHECKS.set(key, g);
  }
  return CHECKS.get(key) ?? null;
}

/** What a device takes at its first prompt too, before "enable". */
const USER = /^(access-enable|connect|disconnect|lock|login|mrinfo|mstat|mtrace|name-connection|pad|ping|release|renew|resume|rlogin|ssh|systat|telnet|terminal|traceroute|where)\b/;

/** The commands that this image knows only by name (ios-also.js). They stand in a grammar of their own, so that "?" does not list them. */
function namedOnly(kind) {
  const g = new Grammar({ behind: (...a) => behind(kind, ...a) }), MODES = { show: ['user', 'exec'], ospf: 'router-ospf' };
  addSections(g, ALSO_SECTIONS);
  for (const set of [ALSO_VALID.both, ALSO_VALID[kind]]) for (const [group, list] of Object.entries(set)) for (const t of list.split(', ')) {
    if (t.startsWith('interface ')) { const from = ['config', 'if', 'if-ghost']; g.add(from, t, 'if-ghost'); g.add(from, `no ${t}`, 'no-interface'); }
    else addNamed(g, MODES[group] ?? (group === 'exec' && USER.test(t) ? ['user', 'exec'] : group), group === 'show' ? `show ${t}` : t, !['show', 'exec'].includes(group), ALSO_WHY[kind]?.[group]?.find(([re]) => re.test(t))?.[1]);
  }
  return g;
}

/** Settings that "no" takes back without their value. A list, a user, a pool or a route has to be named. */
const WITHOUT_VALUE = new RegExp('^no (logging (buffered|monitor|source-interface)|enable (secret|password)|banner \\S+|snmp-server|clock timezone|boot system|ip default-gateway|login block-for|security passwords min-length|vtp (password|version)|'
  + 'mac address-table aging-time|port-channel load-balance|errdisable recovery interval|sdm prefer|ip dhcp snooping (database|limit rate)|lacp system-priority|spanning-tree vlan <VLIST> [\\w-]+|spanning-tree (cost|port-priority)|'
  + 'arp timeout|media-type|flowcontrol receive|carrier-delay|ip tcp adjust-mss|crypto map|ip unnumbered|ip policy route-map|ip pim|switchport voice vlan|storm-control \\S+ level|mls qos trust|zone-member security|'
  + 'area <AREA:area> default-cost|distance( ospf)?|transport output|privilege level|length|width|session-timeout|stopbits|speed|login authentication)$');

function buildGrammar(kind) {
  const g = new Grammar({ word: (...place) => helpText(kind, ...place), args: helpArgs, rest: helpRest, range: helpRange, behind: (...a) => behind(kind, ...a) });
  const ex = ['user', 'exec'];
  // exec
  g.add(['user', 'exec'], 'enable', 'enable');
  g.add(['user', 'exec'], 'enable <0-15>', 'enable');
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
  g.add('config', 'no logging trap', 'unimpl');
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
  g.add('exec', 'copy running-config startup-config', 'copy-start');
  g.add(ex, 'ping <IP>', 'ping');
  g.add(ex, 'traceroute <IP>', 'trace');
  if (kind === 'router') g.add(ex, 'traceroute <IP> source <NH:src>', 'trace');
  g.add('exec', 'show running-config interface <IF>', 'sh-run-if');
  if (kind === 'switch') g.add('exec', 'show running-config interface Vlan <VLAN>', 'sh-run-if');
  // Valid IOS that this image does not simulate: answer with a labelled note, never a fake syntax error.
  const unimpl = (modes, template, alt) => g.add(modes, template, 'unimpl', { alt });
  // The same, and its "no" form: every line of a configuration can be taken back.
  const known = (modes, template, alt) => { unimpl(modes, template, alt); if (!template.startsWith('no ')) unimpl(modes, `no ${template}`, alt); };
  for (const t of ['show interfaces description', 'show protocols', 'show users', 'show privilege', 'show history', 'show inventory', 'show line', 'show ip ssh', 'terminal monitor']) unimpl(ex, t);
  for (const t of ['show memory', 'reload', 'debug ip <LINE:rest>', 'clear arp-cache']) unimpl('exec', t);
  unimpl(ex, 'telnet <LINE:rest>');
  for (const t of ['username <LINE:rest>', 'enable secret <LINE:rest>', 'banner motd <LINE:rest>', 'service password-encryption', 'logging buffered <LINE:rest>', 'snmp-server <LINE:rest>', 'ip name-server <LINE:rest>']) known('config', t);
  const ghosts = ['Loopback <NUM:n>', 'Vlan <VLAN>', kind === 'switch' ? 'Port-channel <NUM:n>' : 'Tunnel <NUM:n>'];
  for (const t of ghosts) { g.add(['config', 'if', 'if-ghost'], `interface ${t}`, 'if-ghost'); g.add(['config', 'if', 'if-ghost'], `no interface ${t}`, 'no-interface'); }
  addSections(g, LISTED);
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
    for (const t of ['switchport port-security', 'switchport port-security <LINE:rest>', 'switchport voice vlan <VLAN>', 'ip dhcp snooping limit rate <NUM:pps>',
      ...['active', 'passive', 'on', 'auto', 'auto non-silent', 'desirable', 'desirable non-silent'].map(m => `channel-group <NUM:n> mode ${m}`), 'no channel-group', 'no channel-group <LINE:rest>',
      ...['broadcast', 'multicast', 'unicast'].map(k => `storm-control ${k} level <LINE:rest>`), 'storm-control action shutdown', 'storm-control action trap']) known('if', t);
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
  g.add(cfg, 'lldp run', 'lldp');
  g.add(cfg, 'no lldp run', 'lldp');
  g.add(['config', 'if', 'acl-ext', 'acl-std', 'vlan'], 'interface <IF>', 'interface');
  for (const t of ['ip domain-name', 'ip domain name']) { g.add(cfg, `${t} <WORD:dom>`, 'domain'); g.add(cfg, `no ${t}`, 'no-domain'); g.add(cfg, `no ${t} <WORD:dom>`, 'no-domain'); }
  for (const t of ['ip domain-lookup', 'ip domain lookup']) { g.add(cfg, t, 'lookup'); g.add(cfg, `no ${t}`, 'lookup'); }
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
    for (const t of ['vtp mode transparent', 'spanning-tree extend system-id', 'ip ssh version 2']) g.add(cfg, t, 'noop');
    g.add(cfg, 'no ip ssh version', 'unimpl', { why: 'The devices here keep SSH version 2.' });
    for (const t of ['no service pad', 'boot-start-marker', 'boot-end-marker', 'no aaa new-model', 'system mtu routing 1500', 'vlan internal allocation policy ascending', 'no ip http server', 'no ip http secure-server']) g.add(cfg, t, 'noop'); // its own configuration, pasted back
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
    for (const o of [' overload', '']) {
      g.add(cfg, `ip nat inside source list <WORD:acl> interface <IF>${o}`, 'nat-rule');
      g.add(cfg, `no ip nat inside source list <WORD:acl> interface <IF>${o}`, 'no-nat-rule');
    }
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
    g.add(ifm, 'ip address <IP> <SUBNET:mask>', 'ip-addr');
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
  for (const set of [NOT_SIMULATED.both, NOT_SIMULATED[kind]]) {
    for (const t of set.show) unimpl(t.startsWith('running-config') ? 'exec' : ex, `show ${t}`); // user EXEC may not read the configuration
    for (const t of set.exec) unimpl('exec', t);
    for (const [m, list] of Object.entries({ config: set.config, if: set.if, line: set.line, 'router-ospf': set.ospf })) for (const t of list || []) known(m, t);
  }
  g.add(ex, 'ping <WORD:name>', 'no-name');
  g.add(ex, 'traceroute <WORD:name>', 'no-name');
  for (const [mode, list] of Object.entries(g.cmds)) for (const { template, handler } of [...list]) {
    const short = template.replace(/ \S+$/, '');
    if (handler === 'unimpl' && WITHOUT_VALUE.test(short) && !list.some(c => c.template === short)) g.add(mode, short, 'unimpl');
  }
  return g;
}

const GRAMMARS = { router: buildGrammar('router'), switch: buildGrammar('switch') };
const BY_NAME = { router: namedOnly('router'), switch: namedOnly('switch') };
/** The commands of the image by mode, as they are written in the lists. */
export const iosTemplates = kind => Object.fromEntries(Object.entries(GRAMMARS[kind].cmds).map(([mode, cmds]) => [mode, cmds.map(c => c.template)]));
/** The same as the parser has them, those known only by name included. */
export const iosCommands = kind => Object.fromEntries([...new Set([GRAMMARS, BY_NAME].flatMap(set => Object.keys(set[kind].cmds)))].map(mode => [mode, [GRAMMARS, BY_NAME].flatMap(set => set[kind].cmds[mode] || [])]));
/** What the two lists say to a line, each without the other: [the main list, the one of names]. */
export const iosMatches = (kind, mode, line) => [GRAMMARS, BY_NAME].map(set => set[kind].match(mode, line));
/** Every place where "?" can print a word, for the test that each has its text. */
export const iosPlaces = kind => GRAMMARS[kind].places().filter(([mode, before, word]) => mode !== 'config' || before.length || !FILE_ONLY.includes(word));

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

/** "gig 0/1", "fast 0/1": the kind of port, however short, and a blank before its number. */
const IF_SPACE = new RegExp(`\\b(${[['gigabitethernet', 1], ['fastethernet', 1], ['tengigabitethernet', 2]].map(([w, n]) => `${w.slice(0, n)}(?:${[...w.slice(n)].join('(?:')}${')?'.repeat(w.length - n)}`).join('|')})\\s+(?=\\d+\\/)`, 'gi');

function normaliseIfSpacing(line) { return line.replace(IF_SPACE, '$1'); }

/** The typed line without its first blanks and without the one in "gi 0/1", and col(): where a letter of it stands in what was typed. */
function tidy(raw) {
  const text = raw.replace(/\t/g, ' '), lead = /^ */.exec(text)[0].length, cuts = [];
  let gone = 0;
  const line = text.slice(lead).replace(IF_SPACE, (all, type, at) => { cuts.push([at + type.length - gone, all.length - type.length]); gone += all.length - type.length; return type; });
  return { line, col: pos => cuts.reduce((n, [at, k]) => n + (pos >= at ? k : 0), lead + pos) };
}

/** How far a typed port name agrees with the ports this device has: "g0/27" with 26 ports up to the 2. */
function portFit(dev, typed) {
  const word = /^[a-z]*/i.exec(typed)[0], name = canonIf(typed) || '', short = /^[A-Za-z]*/.exec(name)[0];
  const have = [...Object.values(dev.ports).filter(p => p.kind !== 'console').map(p => p.name), ...Object.keys(dev.subifs || {})].filter(n => n.startsWith(short));
  return short && have.length ? word.length + Math.max(...have.map(n => common(n.slice(short.length), name.slice(short.length)))) : common(word.toLowerCase(), 'gigabitethernet');
}

const hasPort = (dev, name) => !!dev.subifs?.[name] || (!!dev.ports[name] && dev.ports[name].kind !== 'console');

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
  const [x, y] = [line, target].map(l => { const e = entryAt(dev, { mode }, l); return e && [/\d+/.exec(l.slice(0, e.at))?.[0], /^\s*no\b/i.test(l), e.parse(spellOut(e.parse, tokenize(l.slice(e.at)).map(t => t.v))).ace]; });
  if (x?.[2] && y?.[2]) return JSON.stringify(x) === JSON.stringify(y); // an entry of an access list, however short its words are
  const a = g.match(mode,line), b = g.match(mode,target);
  return !!(a.ok && b.ok && a.cmd === b.cmd && JSON.stringify(a.args) === JSON.stringify(b.args));
}

/** Where the command behind "do" begins, or 0: ? and Tab offer there what they offer at #. */
const afterDo = (sess, line) => (['user', 'exec'].includes(sess.mode) ? 0 : /^\s*do\s+/i.exec(line)?.[0].length ?? 0);

/** A question the console has asked: its text stands where the prompt was, and the next line is the answer. */
function openQuestion(sess) {
  if (sess.pending) { sess.confirm = { ...sess.pending, prompt: OIF_PROMPT }; sess.pending = null; } // a game saved while "Output Interface:" was a line of its own
  return sess.confirm;
}

const PORT_LINES = /^(no )?(switchport|spanning-tree|speed|duplex|power|channel-|media-type|storm-control|encapsulation|lacp|udld|dot1x|mab|mdix|flowcontrol|srr-queue|negotiation|lldp|cdp)/;

/** Interfaces that exist in software only: real, not modelled. */
const NOT_MODELLED = { switch: /^(Vl|Lo|Po)/, router: /^(Vl|Lo|Tu|Po)/ };

/** The one VLAN interface that the running configuration of a switch shows. */
const ownVlan = (dev, name) => dev.kind === 'switch' && name === 'Vl1';

const NO_SUCH_PORT = { t: 'note', text: 'trainer: this device has no such interface. show ip interface brief lists the ones it has.' };

/** A port in an otherwise valid line that this device does not have: for IOS a mistake in the line like any other. */
function wrongPort(dev, m) {
  if (['interface', 'no-interface'].includes(m.cmd.handler)) return null; // they say more, or make the subinterface
  if (m.cmd.handler === 'sh-run-if') return !m.args.if || ownVlan(dev, m.args.if) || hasPort(dev, m.args.if) ? null : { at: m.at.if };
  if (NOT_MODELLED[dev.kind].test(m.args.if) && !/^Lo/.test(m.args.if)) { m.cmd = { ...m.cmd, handler: 'unimpl' }; return null; }
  const name = Object.keys(m.args).find(k => m.cmd.spec.some(s => s.name === k && /^(IF|NH6?)$/.test(s.arg)) && /^[A-Z]/.test(m.args[k]) && !hasPort(dev, m.args[k]));
  return name ? { at: m.at[name] } : null;
}

function saveConfig(eng, dev) {
  dev.startup = S.runningConfig(eng, dev).slice(2);
  dev.savedSeq = eng.s.changeSeq;
  eng.event({ type: 'save', host: dev.id });
  return ['Building configuration...', '[OK]'];
}

/** "copy run strat": a word that is no file system and no configuration is the name of a file. The device does not call that a mistake, so it is said here. */
function lostCopy(cmd, { from, to }) {
  if (!cmd.template.startsWith('copy ')) return null;
  const name = w => w && !/[:./]/.test(w) && !['running-config', 'startup-config'].some(c => c.startsWith(w.toLowerCase())) && !PLACES.test(`${w}:`);
  if (name(from)) return `training image: "${from}" is no configuration and no file system, so a device looks for a file of this name in flash:. There is none.`;
  return name(to) ? `training image: "${to}" is no configuration and no file system, so a device writes a file of this name to flash:. The startup configuration stays as it is.` : null;
}

/** "copy running-config startup-config" asks for the name of the file. Enter takes the one in brackets. */
function answerCopy(eng, dev, sess, raw) {
  sess.confirm = null;
  if (/^\s*(startup-config)?\s*$/i.test(raw)) return { lines: saveConfig(eng, dev) };
  return { lines: [remark('training image: this copy can only go to startup-config, so nothing was saved. Press Enter at the question to take that name.')] };
}

/** The translations made with the address of this outside interface. */
const rowsOf = (eng, dev, iface) => natRows(eng, dev.id).filter(r => r.outside === (dev.ports[iface] || dev.subifs[iface])?.ip?.addr);

/** "no ip nat inside source ..." while its translations are in the table: only yes removes the rule, and them with it. */
function answerNat(eng, dev, sess, raw) {
  const { acl, iface } = sess.confirm;
  sess.confirm = null;
  if (!/^\s*y(es?)?\s*$/i.test(raw)) return { lines: [] };
  const rows = rowsOf(eng, dev, iface);
  eng.s.natLog = eng.s.natLog.filter(r => !rows.includes(r));
  dev.nat = dev.nat.filter(r => !(r.acl === acl && r.iface === iface));
  dev.cfgAt = eng.s.t;
  eng.mutated(`${dev.hostname}: no ip nat inside source list ${acl} interface ${longIf(iface)}`);
  return { lines: [], changed: true };
}

/** "[confirm]" waits for one key: Enter or y does it, any other leaves things as they are. */
function answerClear(eng, dev, sess, raw) {
  const { kind, iface } = sess.confirm;
  sess.confirm = null;
  if (!/^\s*(y(es)?)?\s*$/i.test(raw)) return { lines: [remark('trainer: nothing was cleared. [confirm] waits for Enter or y; any other key leaves things as they are.')] };
  if (kind === 'clear-log') { dev.logging = []; return { lines: [] }; }
  for (const p of Object.values(dev.ports)) if (!iface || p.name === iface) {
    const { inOctets, outOctets } = p.counters || {};
    p.counters = { inPkts: 0, outPkts: 0, bcast: 0, crc: 0, runts: 0, lateCol: 0, collisions: 0, inErr: 0, outErr: 0, cleared: eng.s.t };
    if (inOctets !== undefined) Object.assign(p.counters, { inOctets, outOctets, clearedBytes: { inOctets: Math.floor(inOctets), outOctets: Math.floor(outOctets) } });
  }
  eng.syslog(dev, '%CLEAR-5-COUNTERS', `Clear counter on ${iface ? 'interface ' + longIf(iface) : 'all interfaces'} by console`);
  return { lines: [] };
}

/** With "ip domain lookup" and no name server set, a device asks for a name by broadcast, twice, before it gives up. */
const asksByBroadcast = (dev, word) => (dev.lookup ? [`Translating "${word}"...domain server (255.255.255.255)`, ' (255.255.255.255)', `Translating "${word}"...domain server (255.255.255.255)`] : []);

/** A list of VLANs that cannot be read. The switch takes it as one word and names the first character that is wrong in it. */
function badVlanList(t) {
  const other = /[^\d,-]/.exec(t);
  for (const m of t.matchAll(/\d+/g)) {
    const end = m.index + m[0].length;
    if (other && end >= other.index) break;
    if (Number(m[0]) < 1 || Number(m[0]) > 4094) return [`Command rejected: Bad VLAN list - character #${end + 1} (${end < t.length ? `'${t[end]}'` : 'EOL'}) delimits a VLAN`, 'number which is out of the range 1..4094.'];
  }
  if (other) return [`Command rejected: Bad VLAN list - character #${other.index + 1} is a non-numeric`, `character ('${other[0]}').`];
  return [remark(`simulator: nothing was changed, because the list ${t} has an empty place or a range that runs backward. How the switch words this is not known here.`)];
}

const ANSWERS = { 'nat-del': answerNat, 'ping6-oif': answerPing6, 'copy-start': answerCopy, 'clear-log': answerClear, 'clear-counters': answerClear };

/** Execute one line. Returns { lines, prompt, changed, clear }. `before`: columns taken by what stands in front of `raw` when it follows "do". */
export function iosExecute(eng, sess, raw, before = null) {
  const dev = eng.s.devices[sess.dev];
  const g = GRAMMARS[dev.kind === 'router' ? 'router' : 'switch'];
  if (openQuestion(sess)) {
    const r = (ANSWERS[sess.confirm.kind] || confirmAnswer)(eng, dev, sess, raw);
    return { ...r, prompt: promptFor(dev, sess) };
  }
  const prompt = promptFor(dev, sess);
  let { line, col } = tidy(raw);
  if (!line.trim()) return { lines: [], prompt };
  if (line.startsWith('!')) return { lines: [], prompt };
  const caret = pos => caretLines((before ?? prompt.length) + col(pos));
  // What this prompt stands in may have been removed on another console: then the line is read as global configuration.
  if ((sess.ctx.sub && !dev.subifs[sess.ctx.sub]) || (sess.mode === 'router-ospf' && !dev.ospf)) { sess.mode = 'config'; sess.ctx = {}; }
  const named = BY_NAME[dev.kind];
  if (line.endsWith('?')) {
    const word = /^\s*(?:sh|show|do)\b.*\|\s*(\S*)\?$/i.exec(line);
    if (word) return { lines: helpScreen(Object.entries(FILTERS).filter(([k]) => k.startsWith(word[1].toLowerCase()))), prompt, keep: line.slice(0, -1) };
    const entry = entryAt(dev, sess, line.slice(0, -1));
    if (entry) return { lines: entryHelp(entry, line.slice(entry.at, -1)), prompt, keep: line.slice(0, -1) };
    const under = afterDo(sess, line);
    const mode = under ? 'exec' : sess.mode, typed = line.slice(under, -1), bare = !typed.trim(), sub = bare && !['user', 'exec', 'config'].includes(mode);
    let h = g.helpFor(mode, typed, sub ? unlisted(mode) : mode === 'config' ? FILE_ONLY : []);
    if (!h) return { lines: [`% Ambiguous command:  "${line.slice(0, -1)}"`], prompt, keep: line.slice(0, -1) };
    if (!h.length) {
      h = named.helpFor(mode, typed) || [];
      if (h.length && /\s$/.test(typed) && !sess.mode.startsWith(SECTION)) h.push(remark('training image: these commands are valid IOS but are not simulated here, so their help texts are missing.'));
    }
    if (bare && HEADINGS[mode]) h.unshift(HEADINGS[mode]);
    if (sess.mode.startsWith(SECTION) && h.length && !under) h.push(remark('training image: this section is not simulated. The list may be incomplete.'));
    if (sub && !sess.subHelp) { sess.subHelp = true; h.push({ t: 'note', text: 'trainer: a device does not name them here, but the commands of global configuration, such as interface, work at this prompt too, and so do "do show ..." and "end".' }); }
    return { lines: h.length ? h : ['% Unrecognized command'], prompt, keep: line.slice(0, -1) };
  }
  let pipe = null;
  const bar = line.indexOf('|');
  if (bar >= 0 && /^(sh|show|do)/i.test(line)) { pipe = line.slice(bar + 1); line = line.slice(0, bar); }
  const badFilter = at => caret(bar + 1 + at);
  let m = g.match(sess.mode, line);
  const from = sess.mode;
  // On an interface that is not modelled every line of an interface is taken and changes nothing, except those that only a port has.
  if (m.error === 'invalid' && from === 'if-ghost') for (const grammar of [g, named]) {
    const own = grammar.match('if', line);
    if (own.error || (sess.ctx.ghost !== 'port-channel' && PORT_LINES.test(own.cmd.template)) || g.cmds.config.some(c => c.template === own.cmd.template)) continue;
    m = own.cmd.handler === 'unimpl' ? own : { ...own, cmd: { ...own.cmd, handler: 'noop' } };
    break;
  }
  const exam = EXAM_SPELLING.find(([re]) => re.test(line));
  if (['invalid', 'incomplete'].includes(m.error)) {
    // IOS falls back to global configuration when a sub-mode does not know the command (that is how a pasted config works).
    const up = m.error !== 'invalid' || ['user', 'exec', 'config'].includes(from) ? [] : SECTIONS[from.slice(SECTION.length)]?.[2] ? [sess.ctx.from, 'config'] : ['config'];
    for (const [grammar, mode] of [[named, from], ...up.flatMap(mode => [[g, mode], [named, mode]])]) {
      if (exam && grammar === named) continue;
      const r = grammar.match(mode, line);
      if (r.ok) { m = r; if (mode !== from) { sess.mode = mode; sess.ctx = {}; } break; }
      if (m.error === 'invalid' && (r.error !== 'invalid' || (r.pos > m.pos && !m.list))) m = r; // the line got further there
    }
  }
  // "default ..." gives a setting its first value and is written like "no ..."
  if (m.error && !['user', 'exec'].includes(from) && /^\s*def(a(u(lt?)?)?)?\s+\S/i.test(line)) {
    const no = line.replace(/\S+/, w => 'no'.padEnd(w.length));
    if ([from, 'config'].some(mode => [g, named].some(grammar => grammar.match(mode, no).ok))) m = { ok: true, cmd: { handler: 'unimpl', template: 'default', spec: [], why: 'It gives a setting the value it had at first.' }, args: {}, at: {} };
  }
  const badPort = (pos, say = NO_SUCH_PORT) => {
    const typed = /^\S*/.exec(line.slice(pos))[0], n = portFit(dev, typed);
    return { lines: n === typed.length ? ['% Incomplete command.', ''] : [...caret(pos + n), say] }; // "gig0": the rest of the number is missing
  };
  const outside = m.ok && wrongPort(dev, m);
  if (outside) return { ...badPort(outside.at), prompt };
  if (m.error) {
    if (m.error === 'ambiguous') return { lines: [`% Ambiguous command:  "${line.trim()}"`], prompt };
    if (m.list) return { lines: badVlanList(m.token), prompt };
    const say = exam ? [{ t: 'note', text: `trainer: the exam's list writes it like this. On a Cisco ${exam[1]} the command is: ${exam[2]}` }] : [];
    if (m.error === 'incomplete') return { lines: ['% Incomplete command.', '', ...say], prompt };
    // One unknown word at an EXEC prompt is the name of a computer to connect to, not a mistake.
    const word = before === null && ['user', 'exec'].includes(sess.mode) && /^\S+$/.test(line.trim()) && line.trim();
    if (word && parseIp(word) !== null) return { lines: [remark('training image: an address on its own opens a Telnet session to it. That is valid IOS but is not simulated here.')], prompt };
    const answer = word ? [...asksByBroadcast(dev, word), '% Unknown command or computer name, or unable to find computer address'] : caret(m.pos);
    if (sess.mode === 'user' && /^(conf|sh\w*\s+(run|start|conf|cable|log)|wr|test\s|cl)/i.test(line)) return { lines: [...answer, { t: 'note', text: '(Hint: privileged commands need "enable" first.)' }], prompt };
    if (word && !sess.host && !exam) { sess.host = true; say.push(remark('trainer: the device knows no such command, so it took the word for the name of a computer to connect to. Check the spelling, or type ? for the list of commands.')); }
    // Once for each console: what the mark means, and that a refused command can still be a real one.
    if (!word && !sess.caret && !exam) { sess.caret = true; say.push({ t: 'note', text: 'trainer: the ^ stands under the first character the device could not use. Type ? to see what fits there. This image knows only a part of IOS.' }); }
    return { lines: [...answer, ...say], prompt };
  }
  const ctx = {
    eng, dev, sess, args: m.args, at: m.at, line: line.trim(), cmd: m.cmd, open: m.open,
    caret: pos => ({ lines: caret(pos) }), // the answer to an argument the device cannot take
    badPort,
    after: pos => [raw.replace(/\t/g, ' ').slice(col(pos)), (before ?? prompt.length) + col(pos)], // what stands behind "do", its filter included
  };
  ctx.badAce = (from, text, r) => badAce(ctx, from, text, r);
  const out = run(m.cmd.handler, ctx);
  const lines = pipe === null || m.cmd.handler === 'do' ? out.lines || [] : applyPipe(out.lines || [], pipe, badFilter);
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

/** The address that ping or traceroute is to use as its source. undefined: none was named, null: the device refused it. */
function sourceOf({ eng, dev, args: { src } }, L) {
  if (src === undefined) return undefined;
  const ifc = l3Ifaces(eng, dev).find(i => i.up && (typeof src === 'number' ? i.addr === src : i.name === src));
  if (!ifc) L.push(typeof src === 'number' ? '% Invalid source address- IP address not on any of our up interfaces' : '% Invalid source interface - IP not enabled or interface is down');
  return ifc ? ifc.addr : null;
}

function run(handler, ctx) {
  const { eng, dev, sess, args } = ctx;
  const L = [];
  const done = (extra = {}) => ({ lines: L, changed: !!ctx.changed, ...extra });
  const note = text => L.push(remark(text));
  switch (handler) {
    case 'noop': return done();
    case 'enable':
      if ((args.num ?? 15) !== 15) { note('training image: another privilege level than 15 is valid IOS but is not simulated here.'); return done(); }
      sess.mode = 'exec'; return done();
    case 'disable': sess.mode = 'user'; return done();
    case 'logout': sess.mode = 'user'; return done({ logout: true, lines: ['', `${dev.hostname} con0 is now available`, '', 'Press RETURN to get started.'] });
    case 'conf-t': sess.mode = 'config'; L.push('Enter configuration commands, one per line.  End with CNTL/Z.'); return done();
    case 'conf-ask': sess.confirm = { kind: 'configure', prompt: 'Configuring from terminal, memory, or network [terminal]? ' }; return done();
    case 'end': case 'cfg-exit':
      sess.mode = 'exec';
      sess.ctx = {};
      eng.syslog(dev, '%SYS-5-CONFIG_I', `Configured from console by ${sess.vty ? `${sess.user ?? 'admin'} on vty0${sess.from ? ` (${fmtIp(sess.from)})` : ''}` : 'console'}`);
      return done();
    case 'sub-exit': sess.mode = SECTIONS[sess.mode.slice(SECTION.length)]?.[2] ? sess.ctx.from : 'config'; sess.ctx = {}; return done();
    case 'do': {
      const saved = sess.mode;
      sess.mode = 'exec';
      const r = iosExecute(eng, sess, ...ctx.after(ctx.at.cmd));
      sess.mode = saved;
      return { ...r, changed: r.changed };
    }
    case 'hostname': dev.hostname = args.name ?? (dev.kind === 'router' ? 'Router' : 'Switch'); mut(ctx); return done();

    case 'domain': dev.domain = args.dom; mut(ctx); return done();
    case 'lookup': if (/^no/i.test(ctx.line)) delete dev.lookup; else dev.lookup = true; mut(ctx); return done();
    case 'no-domain': if (args.dom === undefined || args.dom === S.domainOf(dev)) { dev.domain = null; mut(ctx); } return done();

    // ---------------- show
    case 'sh-run': L.push(...S.runningConfig(eng, dev)); return done();
    case 'sh-run-if': {
      const name = args.vlan ? `Vl${args.vlan}` : args.if;
      if (args.vlan && !ownVlan(dev, name)) return ctx.badPort(ctx.at.vlan);
      L.push(...S.runningConfigInterface(eng, dev, name));
      return done();
    }
    case 'sh-int-sw': L.push(...S.showSwitchport(eng, dev, args.if)); return done();
    case 'sh-int-errdis': {
      L.push(`${'Port'.padEnd(10)}${'Name'.padEnd(19)}${'Status'.padEnd(13)}${'Reason'.padEnd(21)}Err-disabled Vlans`);
      for (const p of Object.values(dev.ports)) if (p.errDisabled) L.push(`${p.name.padEnd(10)}${p.description.slice(0, 18).padEnd(19)}${'err-disabled'.padEnd(13)}${p.errDisabled}`);
      return done();
    }
    case 'sh-ipint': L.push(...S.showIpInterface(eng, dev, args.if)); return done();
    case 'sh-route-entry': L.push(...S.showIpRouteEntry(eng, dev, args.ip)); eng.event({ type: 'show', host: dev.id, what: 'route' }); return done();
    case 'unimpl': {
      const to = /^no\s/i.test(ctx.line) ? null : ctx.cmd.opens ?? sectionOf(ctx.cmd.template, args.rest);
      if (to) { sess.ctx = { from: sess.mode }; sess.mode = SECTION + to; }
      const lost = lostCopy(ctx.cmd, args);
      if (lost) { note(lost); return done(); }
      const [line, more] = ctx.open === undefined ? [ctx.line, ''] : [ctx.line.slice(0, ctx.open).trim(), ' Whether the rest of the line is right was not checked.'];
      note(`training image: "${line}" is valid IOS but is not simulated here.${more}${ctx.cmd.alt ? ` Try: ${ctx.cmd.alt}` : ctx.cmd.why ? ` ${ctx.cmd.why}` : to ? ' Lines typed in this section change nothing. exit leaves it.' : ''}`);
      return done();
    }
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
    case 'clear-log': sess.confirm = { kind: handler, prompt: 'Clear logging buffer [confirm]' }; return done();
    case 'clear-counters': sess.confirm = { kind: handler, iface: args.if, prompt: `Clear "show interface" counters on ${args.if ? 'this interface' : 'all interfaces'} [confirm]` }; return done();
    case 'clear-acl': for (const [n, acl] of [...Object.entries(dev.acls || {}), ...Object.entries(dev.acls6 || {})]) if (!args.name || n === args.name) for (const e of acl.entries) delete e.matches; return done();
    case 'no-name': {
      L.push('% Unrecognized host or address, or protocol not running.');
      note(`trainer: no name server is set on this ${dev.kind} ("no ip domain lookup"), so it knows no names. Give the IP address.`);
      return done();
    }
    case 'sh-cpu': L.push(...S.showCpu(eng, dev)); return done();
    case 'write': L.push(...saveConfig(eng, dev)); return done();
    case 'copy-start': sess.confirm = { kind: 'copy-start', prompt: 'Destination filename [startup-config]? ' }; return done();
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
      const srcIp = sourceOf(ctx, L);
      if (srcIp === null) return done();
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
      const srcIp = sourceOf(ctx, L);
      if (srcIp === null) return done();
      L.push('Type escape sequence to abort.', `Tracing the route to ${fmtIp(args.ip)}`, 'VRF info: (vrf in name/id, vrf out name/id)');
      let r;
      for (let ttl = 1; ttl <= 30; ttl++) {
        // IOS sends UDP to 33434 and up; the destination ends the trace with an ICMP port unreachable
        r = eng.probe({ from: dev.id, dst: args.ip, proto: 'udp', dport: 33434 + (ttl - 1) * 3, ttl, record: true, srcIp });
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
      eng.event({ type: 'trace', host: dev.id, ip: args.ip, ...(srcIp !== undefined ? { src: srcIp } : {}) });
      return done({ trace: r });
    }

    // ---------------- config
    case 'interface': {
      const name = args.if;
      const parent = parentIf(name);
      if (NOT_MODELLED[dev.kind].test(name) && !dev.ports[parent]) return ghostInterface(ctx, note, done);
      if (!dev.ports[parent] || dev.ports[parent].kind === 'console') return ctx.badPort(ctx.at.if);
      if (name !== parent) {
        if (dev.kind !== 'router') return ctx.badPort(ctx.at.if, { t: 'note', text: 'trainer: a port of this switch takes no subinterfaces. They exist on routers.' });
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
      if (!name || (NOT_MODELLED[dev.kind].test(name) && !dev.ports[name])) { note(`training image: "${ctx.line}" is valid IOS. Such interfaces are not simulated here, so nothing has changed.`); return done(); }
      if (name === parentIf(name) && dev.ports[name]) { L.push('% Removal of physical interfaces is not permitted.'); return done(); }
      if (!dev.subifs?.[name]) return ctx.badPort(ctx.at.if);
      delete dev.subifs[name];
      if (sess.ctx.sub === name) { sess.mode = 'config'; sess.ctx = {}; }
      L.push('% Not all config may be removed and may reappear after reactivating the logical-interface/sub-interfaces');
      mut(ctx);
      return done();
    }
    case 'if-range': {
      const { names, bad } = portRange(dev, args.range);
      if (bad !== undefined) return { lines: [...ctx.caret(ctx.at.range + bad).lines, { t: 'note', text: 'trainer: write a range as "interface range g0/10 - 20", or several with commas: "g0/1 - 4 , g0/9".' }] };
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
      const fixed = v => v === 1 || (S.RESERVED_VLANS[v] && !dev.vlans[v]); // these come with the switch. An older save can hold a second VLAN 1002: that one may go
      L.push(...args.vlist.filter(fixed).map(v => `%Default VLAN ${v} may not be deleted.`));
      const gone = args.vlist.filter(v => dev.vlans[v] && !fixed(v));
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
      if (args.ad !== undefined && (args.ad < 1 || args.ad > 255)) return ctx.caret(ctx.at.ad + numFit(String(args.ad), 1, 255)); // distance <1-255>
      const r = { net: args.net, len: args.mask, nh: typeof nh === 'number' ? nh : null, iface: typeof nh === 'string' ? nh : null, ad: args.ad ?? 1 };
      if (handler === 'route-ifnh') { r.iface = args.if; r.nh = args.nh; }
      if (r.nh !== null && l3Owns(dev, r.nh)) { L.push(`%Invalid next hop address (it's this router)`); return done(); }
      const exists = dev.routes.find(x => x.net === r.net && x.len === r.len && (x.nh ?? null) === r.nh && (x.iface ?? null) === r.iface);
      if (args.label) r.name = args.label;
      if (exists) { if ((exists.ad ?? 1) !== r.ad || (r.name && exists.name !== r.name)) { exists.ad = r.ad; if (r.name) exists.name = r.name; mut(ctx); } return done(); }
      dev.routes.push(r);
      if (!r.len && r.nh === null) L.push('%Default route without gateway, if not a point-to-point interface, may impact performance');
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
      const kind = listKind(n);
      if (!kind) { const t = String(n); return ctx.caret(ctx.at.num + Math.max(numFit(t, 1, 199), numFit(t, 1300, 2699))); }
      const toks = aceWords(kind, args.rest);
      if (toks[0]?.toLowerCase() === 'remark') {
        const acl = (dev.acls[String(n)] ||= { kind, entries: [] });
        acl.entries.push({ seq: nextSeq(acl), remark: toks.slice(1).join(' ') });
        mut(ctx);
        return done();
      }
      const r = parseAce(kind, toks);
      if (r.errTok >= toks.length) return { lines: ['% Incomplete command.', ''] };
      if (r.errTok !== undefined) return badAce(ctx, ctx.at.rest, args.rest, r);
      const acl = (dev.acls[String(n)] ||= { kind, entries: [] });
      if (acl.entries.some(e => sameAce(e, r.ace))) return done();
      const wide = coveredBy(acl, r.ace, nextSeq(acl));
      if (wide) { L.push(wide); return done(); }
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
      const toks = aceWords(acl.kind, text);
      if (handler === 'ace-seq' && toks[0]?.toLowerCase() === 'remark') {
        acl.entries.push({ seq: args.seq, remark: toks.slice(1).join(' ') });
        mut(ctx);
        return done();
      }
      const r = parseAce(acl.kind, toks);
      if (r.errTok !== undefined) {
        if (r.errTok >= toks.length) return { lines: ['% Incomplete command.', ''] };
        return badAce(ctx, handler === 'ace' ? 0 : ctx.at.rest, text, r);
      }
      if (acl.entries.some(e => !e.remark && sameAce(e, r.ace))) return done();
      const seq = handler === 'ace-seq' ? args.seq : nextSeq(acl);
      if (acl.entries.some(e => e.seq === seq)) { L.push('% Duplicate sequence number'); return done(); }
      const wide = coveredBy(acl, r.ace, seq);
      if (wide) { L.push(wide); return done(); }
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
      const text = ctx.line.replace(/^no\s+/i, ''), toks = aceWords(acl.kind, text);
      const r = parseAce(acl.kind, toks);
      if (r.errTok >= toks.length) return { lines: ['% Incomplete command.', ''] };
      if (!r.ace) return badAce(ctx, ctx.line.length - text.length, text, r);
      const before = acl.entries.length;
      acl.entries = acl.entries.filter(e => e.remark || !sameAce(e, r.ace));
      if (before !== acl.entries.length) mut(ctx);
      return done();
    }
    case 'nat-rule': {
      if (!dev.nat.some(r => r.acl === args.acl && r.iface === args.if)) { dev.nat.push({ acl: args.acl, iface: args.if, overload: true }); mut(ctx); }
      if (!ctx.cmd.template.endsWith('overload')) note('simulator: this image always translates with "overload", so the rule was stored with it.');
      return done();
    }
    case 'no-nat-rule': {
      if (!dev.nat.some(r => r.acl === args.acl && r.iface === args.if)) return done();
      if (rowsOf(eng, dev, args.if).length) sess.confirm = { kind: 'nat-del', prompt: 'Dynamic mapping in use, do you want to delete all entries? [no]: ', acl: args.acl, iface: args.if };
      else { dev.nat = dev.nat.filter(r => !(r.acl === args.acl && r.iface === args.if)); mut(ctx); }
      return done();
    }

    // ---------------- interface
    // Recovering an err-disabled port takes "shutdown" then "no shutdown"; "no shutdown" alone leaves it err-disabled.
    case 'shut': case 'noshut': {
      const open = handler === 'noshut', silent = []; // ports that change without a link: the engine reports the others
      for (const p of ifTargets(ctx)) {
        const changes = p.adminUp !== open, linked = !p.parent && eng.portUp(dev.id, p.name);
        p.adminUp = open;
        const clash = changes && open && dev.kind === 'router' && overlapAfter(dev, p.name);
        if (clash) { p.adminUp = false; L.push(clash.text, `${longIf(clash.name)}: incorrect IP address assignment`); continue; }
        if (changes && !p.parent && !linked) silent.push(p);
        if (!open) p.errDisabled = null;
      }
      mut(ctx);
      for (const p of silent) if (!eng.portUp(dev.id, p.name)) eng.syslog(dev, open ? '%LINK-3-UPDOWN' : '%LINK-5-CHANGED', `Interface ${longIf(p.name)}, changed state to ${open ? 'down' : 'administratively down'}`);
      return done();
    }
    case 'poe-auto': case 'poe-never':
      for (const p of ifTargets(ctx)) p.poeOff = handler === 'poe-never';
      mut(ctx);
      return done();
    case 'desc': for (const p of ifTargets(ctx)) p.description = args.text; mut(ctx); return done();
    case 'nodesc': for (const p of ifTargets(ctx)) p.description = ''; mut(ctx); return done();
    case 'speed': case 'speed-auto': {
      const word = ctx.line.split(/\s+/)[1], v = handler === 'speed-auto' || /^a/i.test(word) ? 'auto' : Number(word);
      if (sess.ctx.sub) return portOnly(ctx, 'speed');
      const stuck = v === 1000 && dev.kind === 'switch' ? ifTargets(ctx).filter(p => p.duplex === 'half') : [];
      if (stuck.length) note(noHalfGigabit(stuck, 'speed 1000', 'duplex auto'));
      const set = ifTargets(ctx).filter(p => !stuck.includes(p));
      for (const p of set) p.speed = v;
      if (set.length) mut(ctx);
      return done();
    }
    case 'duplex': case 'duplex-auto': {
      const v = handler === 'duplex-auto' ? 'auto' : ['auto', 'full', 'half'].find(x => x.startsWith(ctx.line.split(/\s+/)[1].toLowerCase()));
      if (sess.ctx.sub) return portOnly(ctx, 'duplex');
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
      const len = maskToPrefix(fmtIp(args.mask)), first = args.ip >>> 24;
      if (!len) { L.push(`Bad mask 0x${args.mask.toString(16).toUpperCase().padStart(8, '0')} for address ${fmtIp(args.ip)}`); return done(); } // with holes, or a wildcard
      if (first === 0 || first === 127 || first >= 224) { L.push(`Not a valid host address - ${fmtIp(args.ip)}`); return done(); }
      if (len === 32 || (len < 31 && [networkOf(args.ip, len), broadcastOf(args.ip, len)].includes(args.ip))) { L.push(`Bad mask /${len} for address ${fmtIp(args.ip)}`); return done(); }
      const clash = allL3(dev).filter(o => o.name !== name).map(o => overlapText({ ip: { addr: args.ip, len } }, o)).find(Boolean);
      if (clash) {
        L.push(clash);
        if (!isShut(dev, t)) { L.push(`${longIf(name)}: incorrect IP address assignment`); return done(); } // a shut one keeps the address and stays down with it
      }
      if (len === 31) L.push('% Warning: use /31 mask on non point-to-point interface cautiously');
      t.ip = { addr: args.ip, len };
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
      if (!sess.ctx.sub) return { lines: [...ctx.caret(2).lines, { t: 'note', text: 'trainer: the VLAN ID belongs to a subinterface. Open one first, for example: interface g0/1.10' }] };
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
  ctx.sess.ctx = { ghost: /^Po/.test(ctx.args.if) || ctx.cmd.spec[1].kw === 'port-channel' ? 'port-channel' : 'other' };
  note(`training image: "${ctx.line}" is valid IOS but is not simulated here. Lines typed for it are accepted and change nothing.`);
  return done();
}

/** The words of an entry, spelled out: "per tcp an an eq dom". "remark" is the third word that can begin one. */
function aceWords(kind, text) {
  const toks = tokenize(text).map(t => t.v);
  return toks[0] && 'remark'.startsWith(toks[0].toLowerCase()) ? ['remark', ...toks.slice(1)] : spellOut(t => parseAce(kind, t), toks);
}

/** The words that can follow in an entry; behind a part of a word (part) those that begin with it. */
function entryWords({ kind, parse }, text) {
  const toks = tokenize(text).map(t => t.v), part = /\S$/.test(text) ? toks.pop().toLowerCase() : null, h = toks.length ? aceHelp(parse, kind, toks) : { rows: ENTRY };
  return { part, cr: !!h?.cr && part === null, rows: h?.rows.filter(([w]) => part === null || w.startsWith(part)) || [] };
}

/** "?" inside an entry. */
function entryHelp(entry, text) {
  const { part, cr, rows } = entryWords(entry, text);
  if (!rows.length && !cr) return ['% Unrecognized command'];
  return part === null ? helpScreen(rows, cr) : [rows.map(([w]) => w).join('  ')];
}

/** Where in this line the entry of an access list begins, and how it is read: { at, kind, parse }, or null. */
function entryAt(dev, sess, line) {
  let kind = { 'acl-ext': 'extended', 'acl-std': 'standard', acl6: 'v6' }[sess.mode], m = kind && /^\s*(?:no\s+)?(?:(?:s\w*\s+)?\d+\s+)?/i.exec(line);
  const numbered = /^\s*(?:no\s+)?(acc\S*)\s+(\d+)\s+/i.exec(line);
  if (numbered && 'access-list'.startsWith(numbered[1].toLowerCase()) && !['user', 'exec'].includes(sess.mode)) { m = numbered; kind = listKind(Number(m[2])); }
  if (!m || !kind) return null;
  const rest = line.slice(m[0].length), word = /^\S*/.exec(rest)[0].toLowerCase(), open = !/\s/.test(rest); // open: its first word is not finished
  const begins = word && ['permit', 'deny', ...(open ? ['remark'] : [])].some(w => w.startsWith(word));
  if (!begins || (m !== numbered && (open || word === 'd'))) return null; // in a named list "d" can also be "do", and the list of commands knows the first word
  return { at: m[0].length, kind, parse: kind === 'v6' ? parseAce6 : t => parseAce(kind, t) };
}

const listKind = n => ((n >= 1 && n <= 99) || (n >= 1300 && n <= 1999) ? 'standard' : (n >= 100 && n <= 199) || (n >= 2000 && n <= 2699) ? 'extended' : null);

/** The ^ under the word of an access list entry that does not fit. `from`: where the entry begins in the line. */
function badAce(ctx, from, text, { errTok, want }) {
  const tok = tokenize(text)[errTok];
  return { lines: [...ctx.caret(from + tok.pos + wordFit(tok.v, want)).lines, ...S.portHint(tok.v)] };
}

/** `speed` and `duplex` under a subinterface: IOS does not offer them there. Their first letter begins other commands of it. */
const portOnly = (ctx, word) => ({ lines: [...ctx.caret(ctx.line.toLowerCase().search(/(?<=^(no\s+)?\S)/)).lines, { t: 'note', text: `trainer: ${word} belongs to the physical port, not to a subinterface. Open the port, for example: interface g0/1` }] });

/** Ports named by `interface range`: "g0/9 - 12 , g0/20". Returns { names } or where the text stops naming ports: { bad }. */
function portRange(dev, text) {
  const names = [];
  let at = 0;
  for (const part of text.split(',')) {
    const begin = at + /^\s*/.exec(part)[0].length;
    const m = /^(\s*)([a-z-]+)(\s*)(\d+)\/(\d+)(?:(\s*-\s*(?:[a-z-]+\s*\d+\/|\d+\/)?)(\d+))?\s*$/i.exec(part);
    const first = m && canonIf(`${m[2]}${m[4]}/${m[5]}`);
    if (!first) { const dash = part.indexOf('-'); return { bad: dash > 0 ? at + part.trimEnd().length : begin }; }
    if (!dev.ports[first]) return { bad: begin + portFit(dev, `${m[2]}${m[4]}/${m[5]}`) + m[3].length };
    const stem = first.replace(/\d+$/, ''), from = Number(m[5]), to = Number(m[7] ?? m[5]);
    const last = Math.max(...Object.keys(dev.ports).filter(n => n.startsWith(stem)).map(n => Number(n.slice(stem.length))));
    if (to < from || to > last) return { bad: at + part.trimEnd().length - m[7].length + numFit(m[7], from, last) };
    for (let i = from; i <= to; i++) if (dev.ports[`${stem}${i}`] && !names.includes(`${stem}${i}`)) names.push(`${stem}${i}`);
    at += part.length + 1;
  }
  return { names };
}

function allL3(dev) {
  const out = [];
  for (const p of Object.values(dev.ports)) if (p.ip) out.push({ name: p.name, ip: p.ip });
  for (const s of Object.values(dev.subifs || {})) if (s.ip) out.push({ name: s.name, ip: s.ip });
  return out;
}

const isShut = (dev, p) => (p.parent ? S.subShut(dev, p) : !p.adminUp);

const overlapText = (a, b) => (overlaps(a.ip.addr, a.ip.len, b.ip.addr, b.ip.len) ? `% ${fmtIp(networkOf(a.ip.addr, a.ip.len))} overlaps with ${longIf(b.name)}` : null);

/** The first address of a port (or its subinterfaces) that now stands in the network of another open interface. */
function overlapAfter(dev, port) {
  const open = allL3(dev).filter(x => !isShut(dev, dev.ports[x.name] || dev.subifs[x.name]));
  for (const a of open.filter(x => x.name === port || dev.subifs[x.name]?.parent === port)) {
    for (const b of open) { const text = b.name !== a.name && overlapText(a, b); if (text) return { name: a.name, text }; }
  }
  return null;
}

function l3Owns(dev, ip) { return allL3(dev).some(x => x.ip.addr === ip); }

const vlanName = v => `VLAN${String(v).padStart(4, '0')}`;

/** The list this prompt stands in. If it was deleted on another console, its next line brings it back. */
function openAcl(dev, sess) {
  return (dev.acls[sess.ctx.acl] ||= { kind: sess.mode === 'acl-std' ? 'standard' : 'extended', entries: [] });
}

/** A standard list refuses a single host that a line before it already covers: it could never match. Extended lists do not check. */
function coveredBy(acl, ace, seq) {
  if (acl.kind !== 'standard' || ace.src.any || ace.src.wild) return null;
  const e = acl.entries.find(x => !x.remark && x.seq < seq && (x.src.any || (x.src.wild && wildcardMatch(ace.src.addr, x.src.addr, x.src.wild))));
  return e ? `% Access rule can't be configured at higher sequence num as it is part of the existing rule at sequence num ${e.seq}` : null;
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
  if (openQuestion(sess)) return null;
  const text = normaliseIfSpacing(line), at = afterDo(sess, text), entry = entryAt(dev, sess, text);
  if (entry) {
    const { part, rows } = entryWords(entry, text.slice(entry.at));
    return part && rows.length === 1 && /^[a-z]/.test(rows[0][0]) ? text + rows[0][0].slice(part.length) + ' ' : null;
  }
  const kind = dev.kind === 'router' ? 'router' : 'switch', mode = at ? 'exec' : sess.mode, done = GRAMMARS[kind].complete(mode, text.slice(at)) ?? BY_NAME[kind].complete(mode, text.slice(at));
  return done && text.slice(0, at) + done;
}

export { promptFor, NOT_SIMULATED };
