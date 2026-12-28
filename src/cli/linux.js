// Ubuntu 24.04 server shell subset: systemd, journald, ISC DHCP, BIND, nginx, iproute2, iputils, dig, curl.
import { fmtIp, broadcastOf } from '../engine/ipv4.js';
import { fmtIp6, isGlobal6 } from '../engine/ipv6.js';
import { macLinux } from '../engine/model.js';
import { hostAddr } from '../engine/routing.js';
import { hostAddr6, hostV6Enabled } from '../engine/net6.js';
import { dhcpdStart, dhcpdStop, namedLoad, namedReload } from '../engine/services.js';
import { parseDhcpd, dhcpdRefusal } from '../engine/parsers/dhcpd.js';
import { parseZone, checkzoneOutput } from '../engine/parsers/zone.js';
import { parseNetplan, renderNetplan } from '../engine/parsers/netplan.js';
import { pidOf, wallClock } from '../engine/engine.js';
import { linuxInet6Lines, linuxRoute6, linuxNeigh6, LO_INET6 } from './host6.js';
import { sshConnect, parseOpenSsh, sshVersion } from './ssh.js'; // ---- ospf (Act II)
import { ipRoute, ipNeigh } from './iproute.js';
import { cut, bashWords, takeRedirects, throughFilter, runChain, unixOptions } from './shell.js';
import { pingLinux, traceLinux, tracepathLinux, digCmd, nslookupLinux, curlLinux, ssCmd, simNote, BIND } from './linux-net.js';

const KERNEL = '6.8.0-45-generic';
/** rndc commands that exist but do nothing in this network. */
const RNDC_REAL = new Set(['addzone', 'delzone', 'dnssec', 'dnstap', 'dumpdb', 'flushname', 'flushtree', 'freeze', 'halt', 'loadkeys', 'managed-keys', 'modzone', 'notify', 'notrace', 'nta', 'querylog', 'recursing', 'refresh', 'retransfer', 'scan', 'secroots', 'serve-stale', 'showzone', 'sign', 'signing', 'stats', 'stop', 'sync', 'tcp-timeouts', 'thaw', 'trace', 'tsig-delete', 'tsig-list', 'validation', 'zonestatus']);
const UNITS = {
  freeradius: { svc:'freeradius', desc:'FreeRADIUS server', docs:'man:radiusd(8)', proc:'freeradius' },
  chrony: { svc:'chrony', desc:'Network Time Protocol client/server', docs:'man:chronyd(8)', proc:'chronyd' },
  rsyslog: { svc:'rsyslog', desc:'System Logging Service', docs:'man:rsyslogd(8)', proc:'rsyslogd' },
  snmptrapd: { svc:'snmptrapd', desc:'Simple Network Management Protocol Trap Daemon', docs:'man:snmptrapd(8)', proc:'snmptrapd' },
  'isc-dhcp-server': { svc: 'isc-dhcp-server', desc: 'ISC DHCP IPv4 server', docs: 'man:dhcpd(8)', proc: 'dhcpd' },
  named: { svc: 'named', desc: 'BIND Domain Name Server', docs: 'man:named(8)', proc: 'named' },
  bind9: { svc: 'named', desc: 'BIND Domain Name Server', docs: 'man:named(8)', proc: 'named', alias: 'named' },
  nginx: { svc: 'nginx', desc: 'A high performance web server and a reverse proxy server', docs: 'man:nginx(8)', proc: 'nginx' },
  ssh: { svc: 'sshd', desc: 'OpenBSD Secure Shell server', docs: 'man:sshd(8)', proc: 'sshd' },
  sshd: { svc: 'sshd', desc: 'OpenBSD Secure Shell server', docs: 'man:sshd(8)', proc: 'sshd', alias: 'ssh' },
  'nvr-ingest': { svc: 'rtsp', desc: 'NVR RTSP ingest service', docs: 'man:nvr(8)', proc: 'nvr' },
};

/** opts.user: a session opened over SSH as that user (default: the root console). */
export function linuxSession(dev, opts = {}) {
  if (opts.user && opts.user !== 'root') return { dev: dev.id, os: 'linux', cwd: `/home/${opts.user}`, user: opts.user, history: [] };
  return { dev: dev.id, os: 'linux', cwd: '/root', history: [] };
}
const homeOf = sess => (sess.user ? `/home/${sess.user}` : '/root');
export function linuxPrompt(eng, sess) {
  const d = eng.s.devices[sess.dev];
  const user = sess.user || 'root';
  return `${user}@${d.hostname.toLowerCase()}:${sess.cwd === homeOf(sess) ? '~' : sess.cwd}${user === 'root' ? '#' : '$'}`;
}

const p2 = n => String(n).padStart(2, '0');
function jstamp(t) { const w = wallClock(t); return `${w.mon} ${p2(w.day)} ${p2(w.hh)}:${p2(w.mm)}:${p2(w.ss)}`; }
const MON_NUM = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12 };
function dateLong(t) { const w = wallClock(t); return `${w.dow.slice(0, 3)} ${w.year}-${p2(MON_NUM[w.mon])}-${p2(w.day)} ${p2(w.hh)}:${p2(w.mm)}:${p2(w.ss)} UTC`; }
function dateC(t) { const w = wallClock(t); return `${w.dow.slice(0, 3)} ${w.mon} ${String(w.day).padStart(2)} ${p2(w.hh % 12 || 12)}:${p2(w.mm)}:${p2(w.ss)} ${w.hh < 12 ? 'AM' : 'PM'} UTC ${w.year}`; }
function ago(sec) { sec = Math.max(0, Math.round(sec)); if (sec < 60) return `${sec}s ago`; if (sec < 3600) return `${Math.floor(sec / 60)}min ${sec % 60}s ago`; return `${Math.floor(sec / 3600)}h ${Math.floor((sec % 3600) / 60)}min ago`; }

function seedJournal(eng, d) {
  if (d.journalSeeded) return;
  d.journalSeeded = true;
  const seed = (d.journalSeed || []).map(([unit, msg]) => ({ t: -1490, unit, msg }));
  d.journal = [...seed, ...d.journal];
}

const unitOf = name => (name || '').replace(/\.service$/, '');
/** The journal's own name of a unit (bind9 and sshd are aliases). */
const canon = name => UNITS[unitOf(name)]?.alias ?? unitOf(name);

/** opts: { unit, since (scenario time), worst (syslog priority) } */
function journalLines(eng, d, opts = {}) {
  seedJournal(eng, d);
  const host = d.hostname.toLowerCase();
  const source = { dhcpd: 'isc-dhcp-server', sshd: 'ssh' };
  const want = opts.unit ? canon(opts.unit) : null;
  return d.journal
    .filter(e => (opts.since === undefined || e.t >= opts.since) && (opts.worst === undefined || priorityOf(e) <= opts.worst))
    .filter(e => !want || (e.unit === 'systemd' ? e.msg.includes(`${want}.service`) : (source[e.unit] ?? e.unit) === want))
    .map(e => `${jstamp(e.t)} ${host} ${e.unit === 'systemd' ? 'systemd[1]' : `${e.unit}[${e.pid ?? pidOf(d, e.unit)}]`}: ${e.msg}`);
}

/** Syslog priority of a journal entry: the messages here carry it only in their wording. */
function priorityOf(e) {
  if (e.unit === 'rsyslog') return Number(/%\w+-(\d)-/.exec(e.msg)?.[1] ?? 6);
  if (e.unit === 'systemd') return /Failed with result/.test(e.msg) ? 4 : /exited, code=exited/.test(e.msg) ? 5 : 6;
  return /error|not loaded|failed|syntax|exiting|No subnet declaration/i.test(e.msg) ? 3 : 6;
}

function svcOf(d, unitName) {
  const u = UNITS[unitOf(unitName)];
  if (!u) return null;
  const svc = d.services?.[u.svc];
  return svc ? { u, svc, name: canon(unitName) } : null;
}

function statusLines(eng, d, unitName) {
  const r = svcOf(d, unitName);
  if (!r) return [`Unit ${unitName}.service could not be found.`];
  const { u, svc, name } = r;
  const since = svc.since ?? -1490;
  // the dot is hollow for a unit that was stopped, a cross for one that failed (systemd 255)
  const L = [`${svc.active ? '●' : svc.failed ? '×' : '○'} ${name}.service - ${u.desc}`, `     Loaded: loaded (/usr/lib/systemd/system/${name}.service; enabled; preset: enabled)`];
  if (svc.active) {
    L.push(`     Active: active (running) since ${dateLong(since)}; ${ago(eng.s.t - since)}`, `       Docs: ${u.docs}`, `   Main PID: ${pidOf(d, u.proc)} (${u.proc})`, '      Tasks: 1 (limit: 4557)', '     Memory: 4.6M (peak: 5.1M)', '        CPU: 31ms');
  } else if (svc.failed) {
    L.push(`     Active: failed (Result: exit-code) since ${dateLong(since)}; ${ago(eng.s.t - since)}`, `       Docs: ${u.docs}`, `   Main PID: ${pidOf(d, u.proc)} (code=exited, status=1/FAILURE)`, '        CPU: 21ms');
  } else {
    L.push(`     Active: inactive (dead) since ${dateLong(since)}; ${ago(eng.s.t - since)}`, `       Docs: ${u.docs}`);
  }
  L.push('', ...journalLines(eng, d, { unit: name }).slice(-10));
  return L;
}

function dhcpLeasesFile(eng, d) {
  const svc = d.services['isc-dhcp-server'];
  const L = ['# The format of this file is documented in the dhcpd.leases(5) manual page.', '# This lease file was written by isc-dhcp-4.4.3-P1', '', 'authoring-byte-order little-endian;', ''];
  for (const [mac, l] of Object.entries(svc?.leases || {})) {
    L.push(`lease ${fmtIp(l.addr)} {`, `  starts 4 ${jstamp(l.t)};`, `  ends 4 ${jstamp(l.ends)};`, '  binding state active;', `  hardware ethernet ${macLinux(mac)};`, `  client-hostname "${l.client}";`, '}');
  }
  return L.join('\n');
}

function fileText(eng, d, path) {
  if (path === '/var/lib/dhcp/dhcpd.leases' && d.services?.['isc-dhcp-server']) return dhcpLeasesFile(eng, d);
  if (path === '/etc/resolv.conf') {
    const a = hostAddr(eng, d);
    return `# Generated by netplan\nnameserver ${(a.dns || []).map(fmtIp).join('\nnameserver ') || '127.0.0.53'}\nsearch ops.example\n`;
  }
  if (path === '/etc/netplan/01-netcfg.yaml' && !d.ipcfg.dhcp && d.files?.[path] === undefined) {
    d.files = d.files || {};
    d.files[path] = renderNetplan(d.nic, d.ipcfg.static, fmtIp, d.ipcfg.static6);
  }
  if (path.startsWith('/etc/nginx/sites-enabled/')) {
    const web = Object.values(d.services || {}).find(s => s.kind === 'web');
    const site = web?.sites.find(s => path.endsWith(s.names[0].split('.')[0])) || web?.sites[0];
    if (site) return `server {\n    listen 443 ssl;\n    server_name ${site.names.join(' ')};\n    ssl_certificate     /etc/ssl/certs/${site.names[0]}.crt;   # CN/SAN: ${site.cert.names.join(', ')}\n    ssl_certificate_key /etc/ssl/private/${site.names[0]}.key;\n    location / { proxy_pass http://127.0.0.1:8080; }\n}\n`;
  }
  return d.files?.[path];
}

function listFiles(eng, d) {
  const all = new Set(Object.keys(d.files || {}));
  if (d.services?.['isc-dhcp-server']) all.add('/var/lib/dhcp/dhcpd.leases');
  all.add('/etc/resolv.conf');
  if (!d.ipcfg.dhcp) { fileText(eng, d, '/etc/netplan/01-netcfg.yaml'); all.add('/etc/netplan/01-netcfg.yaml'); }
  const web = Object.values(d.services || {}).find(s => s.kind === 'web');
  if (web) for (const s of web.sites) all.add(`/etc/nginx/sites-enabled/${s.names[0].split('.')[0]}`);
  return [...all];
}

function resolvePath(sess, p) {
  if (!p) return sess.cwd;
  if (p.startsWith('/')) return p.replace(/\/+$/, '') || '/';
  if (p === '~') return sess.user ? `/home/${sess.user}` : '/root';
  const parts = (sess.cwd === '/' ? '' : sess.cwd).split('/').filter(Boolean);
  for (const x of p.split('/')) { if (x === '..') parts.pop(); else if (x && x !== '.') parts.push(x); }
  return '/' + parts.join('/');
}

/** iproute2 abbreviations: the first command, in the program's own order, that starts with what was typed. */
const spelled = (word, verbs) => verbs.find(v => v.startsWith((word || '').toLowerCase()));
const IP_OBJECTS = ['address', 'addrlabel', 'maddress', 'route', 'rule', 'neighbor', 'neighbour', 'link', 'l2tp', 'tunnel', 'tunnels', 'netns', 'monitor'];
const IP_VERBS = {
  address: ['add', 'change', 'replace', 'delete', 'show', 'lst', 'list', 'flush', 'save', 'help'],
  link: ['add', 'set', 'replace', 'delete', 'show', 'list', 'lst', 'property', 'help'],
  route: ['list', 'show', 'lst', 'get', 'add', 'change', 'replace', 'prepend', 'append', 'test', 'delete', 'flush', 'save', 'restore', 'help'],
  neighbour: ['add', 'change', 'replace', 'delete', 'get', 'show', 'lst', 'list', 'flush', 'help'],
};

/** iproute2's exit codes: 255 for a word it does not know, 1 for a bad argument, 2 when the kernel refused. */
const ipExit = first => (typeof first !== 'string' ? 0 : /^(Option|Command) ".*" is unknown/.test(first) ? 255 : /^RTNETLINK answers/.test(first) ? 2 : /^(Object ".*" is unknown|Device ".*" does not exist|Cannot find device|Error:|need at least|Usage: ip )/.test(first) ? 1 : 0);

function ipCmd(eng, d, args0) {
  // ---- ipv6: "ip -6 ..." / "ip -4 ..." select the family; plain "ip a" shows both
  const flags = [];
  let k = 0;
  while (k < args0.length && args0[k].startsWith('-')) flags.push(args0[k++]);
  const bad = flags.find(f => !/^-(?:4|6|0|br|brief|c|color|s|st|stats|statistics|d|details|h|human|o|oneline|j|json|p|pretty|r|resolve|t|ts|V|Version)(?:=\w+)?$/.test(f));
  if (bad) return [`Option "${bad}" is unknown, try "ip -help".`];
  const has = (...x) => flags.some(f => x.includes(f));
  if (has('-V', '-Version')) return ['ip utility, iproute2-6.1.0, libbpf 1.3.0'];
  if (has('-j', '-json')) return [simNote('ip -j prints JSON for scripts. Only the text output is simulated.')];
  const args = args0.slice(k);
  const fam = has('-6') ? 6 : has('-4') ? 4 : null;
  if (!args.length) return ['Usage: ip [ OPTIONS ] OBJECT { COMMAND | help }', 'where  OBJECT := { address | link | neigh | route | ... }', '       OPTIONS := { -4 | -6 | -br[ief] | -s[tatistics] | -c[olor] | ... }'];
  const object = spelled(args[0], IP_OBJECTS);
  if (!object || !IP_VERBS[object.replace('neighbor', 'neighbour')]) return object ? [simNote(`"ip ${object}" is a real iproute2 command that this simulator does not support.`)] : [`Object "${args[0]}" is unknown, try "ip help".`];
  const kind = object.replace('neighbor', 'neighbour');
  const verb = args[1] === undefined ? 'show' : args[1] === 'ls' ? 'show' : spelled(args[1], IP_VERBS[kind]);
  const short = { address: 'address', link: 'link', route: 'route', neighbour: 'neigh' }[kind];
  if (!verb) {
    // "ip a -4": the family option belongs before the object; a frequent slip, so say what to type
    const late = /^-[46]$/.test(args[1]) ? [{ t: 'note', text: `trainer: the family option goes before the object: ip ${args[1]} ${args.filter(x => x !== args[1]).join(' ')}` }] : [];
    return [`Command "${args[1]}" is unknown, try "ip ${short} help".`, ...late];
  }
  const list = ['show', 'list', 'lst'].includes(verb);
  if (kind === 'neighbour') return fam === 6 ? linuxNeigh6(eng, d) : ipNeigh(eng, d, args[1] === undefined ? [] : [list ? 'show' : verb, ...args.slice(2)], fam === 4 ? [] : linuxNeigh6(eng, d));
  if (kind === 'route') {
    if (fam === 6) return list ? linuxRoute6(eng, d) : [simNote(`"ip -6 route ${verb}" is a real iproute2 command that this simulator does not support.`)];
    return ipRoute(eng, d, args[1] === undefined ? [] : [list ? 'show' : verb, ...args.slice(2)]);
  }
  if (!list) return [simNote(`"ip ${short} ${args.slice(1).join(' ')}" is a real iproute2 command that this simulator does not support.${kind === 'address' ? ' Addresses here are changed through netplan (or DHCP).' : ''}`)];

  const a = hostAddr(eng, d);
  const up = eng.portUp(d.id, d.nic);
  const mac = macLinux(d.ports[d.nic].mac);
  const rest = args.slice(2);
  const devAt = rest.indexOf('dev');
  const only = devAt >= 0 ? rest[devAt + 1] : rest.find(x => !['up', 'primary', 'dynamic', 'permanent'].includes(x));
  if (only && only !== 'lo' && only !== d.nic) return [`Device "${only}" does not exist.`];
  const flagsOf = up ? 'BROADCAST,MULTICAST,UP,LOWER_UP' : 'NO-CARRIER,BROADCAST,MULTICAST,UP'; // iproute2 6.1 with the other end of the cable down
  const state = up ? 'UP' : 'DOWN';
  const v6 = fam !== 4 && hostV6Enabled(d);
  const v6Lines = v6 ? linuxInet6Lines(eng, d) : [];
  const count = has('-s', '-st', '-stats', '-statistics') ? [simNote('the packet counters of ip -s are not simulated. "show interfaces" on the switch or router has counters for the same cable.')] : [];

  if (has('-br', '-brief')) {
    const row = (name, st, what) => `${name.padEnd(16)} ${st.padEnd(14)} ${what}`;
    const L = [];
    if (only !== d.nic) L.push(row('lo', 'UNKNOWN', kind === 'link' ? '00:00:00:00:00:00 <LOOPBACK,UP,LOWER_UP> ' : `${fam === 6 ? '' : '127.0.0.1/8 '}${v6 ? '::1/128 ' : ''}`));
    const six = v6Lines.map(l => /inet6 (\S+)/.exec(l)?.[1]).filter(Boolean);
    const four = fam !== 6 && a.addr !== null ? [`${fmtIp(a.addr)}/${a.len}`] : [];
    if (only !== 'lo') L.push(row(d.nic, state, kind === 'link' ? `${mac} <${flagsOf}> ` : [...four, ...six, ''].join(' ')));
    return [...L, ...count];
  }
  if (kind === 'link') {
    const L = [];
    if (only !== d.nic) L.push('1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN mode DEFAULT group default qlen 1000', '    link/loopback 00:00:00:00:00:00 brd 00:00:00:00:00:00');
    if (only !== 'lo') L.push(`2: ${d.nic}: <${flagsOf}> mtu 1500 qdisc mq state ${state} mode DEFAULT group default qlen 1000`, `    link/ether ${mac} brd ff:ff:ff:ff:ff:ff`);
    return [...L, ...count];
  }
  if (fam === 6) {
    if (!v6) return [];
    return [...(only !== d.nic ? ['1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 state UNKNOWN qlen 1000', ...LO_INET6] : []), ...(only !== 'lo' ? [`2: ${d.nic}: <${flagsOf}> mtu 1500 state ${state} qlen 1000`, ...v6Lines] : [])];
  }
  // "ip -4 addr" prints no link/... lines and no inet6 lines (iproute2 6.1, lab file 01-same-subnet.txt)
  const L = [];
  if (only !== d.nic) {
    L.push('1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN group default qlen 1000');
    if (fam !== 4) L.push('    link/loopback 00:00:00:00:00:00 brd 00:00:00:00:00:00');
    L.push('    inet 127.0.0.1/8 scope host lo', '       valid_lft forever preferred_lft forever');
    if (v6) L.push(...LO_INET6);
  }
  if (only !== 'lo') {
    L.push(`2: ${d.nic}: <${flagsOf}> mtu 1500 qdisc mq state ${state} group default qlen 1000`);
    if (fam !== 4) L.push(`    link/ether ${mac} brd ff:ff:ff:ff:ff:ff`);
    if (a.addr !== null) L.push(`    inet ${fmtIp(a.addr)}/${a.len} brd ${fmtIp(broadcastOf(a.addr, a.len))} scope global ${a.source === 'dhcp' ? 'dynamic ' : ''}${d.nic}`, '       valid_lft forever preferred_lft forever');
    L.push(...v6Lines);
  }
  return [...L, ...count];
}

// ------------------------------------------------------------------ systemd

const unitName = k => (k === 'sshd' ? 'ssh' : k === 'rtsp' ? 'nvr-ingest' : k);
const unitDesc = k => Object.values(UNITS).find(u => u.svc === k)?.desc ?? '';

function listUnits(d, { failed = false, all = false }) {
  const rows = Object.entries(d.services || {})
    .filter(([k]) => Object.values(UNITS).some(u => u.svc === k))
    .filter(([, s]) => (failed ? s.failed : all || s.active || s.failed))
    .map(([k, s]) => ({ mark: s.failed && !s.active ? '●' : ' ', unit: `${unitName(k)}.service`, state: s.active ? 'active running' : s.failed ? 'failed failed ' : 'inactive dead', desc: unitDesc(k) }));
  const w = Math.max(4, ...rows.map(r => r.unit.length));
  return [
    `  ${'UNIT'.padEnd(w)} LOAD   ACTIVE SUB     DESCRIPTION`,
    ...rows.map(r => `${r.mark} ${r.unit.padEnd(w)} loaded ${r.state} ${r.desc}`),
    '',
    ...(rows.length ? ['Legend: LOAD   → Reflects whether the unit definition was properly loaded.', '        ACTIVE → The high-level unit activation state, i.e. generalization of SUB.', '        SUB    → The low-level unit activation state, values depend on unit type.', ''] : []),
    `${rows.length} loaded units listed.`,
    ...(failed ? [] : [simNote('a real Ubuntu server lists far more units. These are the ones simulated here.')]),
  ];
}

function systemctl(eng, d, args) {
  const words = args.filter(a => !a.startsWith('-'));
  const opts = args.filter(a => a.startsWith('-'));
  const failedOnly = opts.includes('--failed') || opts.includes('--state=failed');
  let verb = (words[0] || '').toLowerCase();
  if (!verb || verb === 'list-units' || verb === 'list-unit-files') return { lines: listUnits(d, { failed: failedOnly, all: opts.includes('--all') || opts.includes('-a') || verb === 'list-unit-files' }), code: 0 };
  if (verb === 'daemon-reload' || verb === 'reset-failed') return { lines: [], code: 0 };
  if (verb === 'cat' || verb === 'edit' || verb === 'show') return { lines: [simNote(`systemctl ${verb} is real, but unit files are not simulated. The services read their own configuration files under /etc.`)], code: 0 };
  if (verb === 'reload-or-restart') verb = 'restart';
  if (!['status', 'is-active', 'is-enabled', 'is-failed', 'start', 'stop', 'restart', 'try-restart', 'reload', 'enable', 'disable', 'mask', 'unmask', 'kill'].includes(verb)) return { lines: [`Unknown command verb '${verb}'.`], code: 1 };
  const units = words.slice(1).map(unitOf);
  if (!units.length) return verb === 'status' ? { lines: [simNote('"systemctl status" without a unit shows the whole machine as a tree. Give it a unit, or use "systemctl --failed" to see what is broken.')], code: 0 } : { lines: ['Too few arguments.'], code: 1 };
  const out = { lines: [], code: 0 };
  for (const [i, unit] of units.entries()) {
    const r = oneUnit(eng, d, verb, unit);
    if (i && verb === 'status') out.lines.push('');
    out.lines.push(...r.lines);
    out.code = out.code || r.code;
  }
  return out;
}

function oneUnit(eng, d, verb, unit) {
  const r = svcOf(d, unit);
  if (!r) return verb === 'status' ? { lines: [`Unit ${unit}.service could not be found.`], code: 4 } : verb === 'is-active' ? { lines: ['inactive'], code: 4 } : { lines: [`Failed to ${verb} ${unit}.service: Unit ${unit}.service not found.`], code: 5 };
  const { svc, u, name } = r;
  const L = [];
  let code = 0;
  const startIt = () => {
    d.restarts = d.restarts || {};
    d.restarts[u.proc] = (d.restarts[u.proc] || 0) + 1;
    svc.since = eng.s.t;
    if (u.svc === 'isc-dhcp-server') {
      eng.journal(d, 'systemd', `Started isc-dhcp-server.service - ${u.desc}.`);
      dhcpdStart(eng, d); // a bad configuration shows in the journal, not here: systemd started the program all right
      return;
    }
    if (u.svc === 'named') {
      svc.active = true;
      svc.failed = false;
      eng.journal(d, 'systemd', 'Started named.service - BIND Domain Name Server.');
      eng.journal(d, 'named', `starting BIND ${BIND} (Extended Support Version) <id:>`);
      namedLoad(eng, d);
      eng.journal(d, 'named', 'all zones loaded');
      eng.journal(d, 'named', 'running');
      return;
    }
    svc.active = true;
    svc.failed = false;
    eng.journal(d, 'systemd', `Started ${name}.service - ${u.desc}.`);
  };
  switch (verb) {
    case 'status': L.push(...statusLines(eng, d, unit)); code = svc.active ? 0 : 3; break;
    case 'is-active': L.push(svc.active ? 'active' : svc.failed ? 'failed' : 'inactive'); code = svc.active ? 0 : 3; break;
    case 'is-failed': L.push(svc.active ? 'active' : svc.failed ? 'failed' : 'inactive'); code = svc.failed ? 0 : 1; break;
    case 'is-enabled': L.push('enabled'); break;
    case 'start': if (!svc.active) { startIt(); eng.mutated(`${d.hostname}: systemctl start ${unit}`); } break;
    case 'try-restart': if (!svc.active) break; // falls through
    case 'restart': {
      if (u.svc === 'isc-dhcp-server') dhcpdStop(eng, d);
      else svc.active = false;
      eng.journal(d, 'systemd', `Stopping ${name}.service - ${u.desc}...`);
      startIt();
      eng.mutated(`${d.hostname}: systemctl restart ${unit}`);
      break;
    }
    case 'stop': {
      if (u.svc === 'isc-dhcp-server') dhcpdStop(eng, d);
      else svc.active = false;
      svc.failed = false;
      svc.since = eng.s.t;
      eng.journal(d, 'systemd', `Stopped ${name}.service - ${u.desc}.`);
      eng.mutated(`${d.hostname}: systemctl stop ${unit}`);
      break;
    }
    case 'reload': {
      if (!svc.active) { L.push(`${name}.service is not active, cannot reload.`); code = 1; break; }
      if (u.svc === 'named') { eng.journal(d, 'systemd', `Reloading ${name}.service - ${u.desc}...`); namedReload(eng, d); eng.journal(d, 'systemd', `Reloaded ${name}.service - ${u.desc}.`); eng.mutated(`${d.hostname}: systemctl reload named`); }
      else if (u.svc === 'isc-dhcp-server') { L.push('Failed to reload isc-dhcp-server.service: Job type reload is not applicable for unit isc-dhcp-server.service.'); code = 1; }
      break;
    }
    case 'enable': case 'disable': L.push(`Synchronizing state of ${name}.service with SysV service script with /usr/lib/systemd/systemd-sysv-install.`, `Executing: /usr/lib/systemd/systemd-sysv-install ${verb} ${name}`); break;
    default: L.push(simNote(`systemctl ${verb} is real, but it is not simulated here.`));
  }
  eng.event({ type: 'systemctl', host: d.id, verb, unit, active: svc.active });
  return { lines: L, code };
}

const PRIORITY = { emerg: 0, alert: 1, crit: 2, err: 3, warning: 4, notice: 5, info: 6, debug: 7 };
/** A journalctl --since value as scenario time: "10 min ago", "-1h", "today", "06:05", "2026-10-14 06:05:00". */
function sinceTime(eng, text) {
  const t = text.trim().toLowerCase();
  const w = wallClock(eng.s.t);
  const dayStart = eng.s.t - (w.hh * 3600 + w.mm * 60 + w.ss);
  if (t === 'today') return dayStart;
  if (t === 'yesterday') return dayStart - 86400;
  if (t === 'now') return eng.s.t;
  const rel = /^(?:-\s*)?(\d+)\s*(s|sec|secs|second|seconds|m|min|mins|minute|minutes|h|hr|hour|hours|d|day|days)(?:\s+ago)?$/.exec(t);
  if (rel && (/^-/.test(t) || /ago$/.test(t))) return eng.s.t - Number(rel[1]) * { s: 1, m: 60, h: 3600, d: 86400 }[rel[2][0]];
  const clock = /^(?:\d{4}-\d\d-(\d\d)\s+)?(\d{1,2}):(\d\d)(?::(\d\d))?$/.exec(t);
  if (clock) return dayStart + (clock[1] ? (Number(clock[1]) - Number(w.day)) * 86400 : 0) + Number(clock[2]) * 3600 + Number(clock[3]) * 60 + Number(clock[4] || 0);
  return null;
}

function journalctl(eng, d, args0) {
  // -n takes an optional number ("-n", "-n 20", "-n20"), so give getopt a complete one
  const args = [];
  for (let i = 0; i < args0.length; i++) {
    if (/^-[a-z]*n$/.test(args0[i])) { // the number after -n may be left out; -fn 20 is -f -n 20
      if (args0[i].length > 2) args.push(args0[i].slice(0, -1));
      args.push('-n', /^\d+$/.test(args0[i + 1] || '') ? args0[++i] : '10');
    } else if (args0[i] === '--lines') args.push('-n', '10');
    else args.push(args0[i]);
  }
  const { opt, rest, bad, missing } = unixOptions(args, {
    short: 'u:n:p:S:U:o:g:t:b0xefraqkm',
    long: { 'unit:': 'u', 'lines:': 'n', 'priority:': 'p', 'since:': 'S', 'until:': 'U', 'output:': 'o', 'grep:': 'g', 'identifier:': 't', follow: 'f', reverse: 'r', boot: 'b', 'pager-end': 'e', catalog: 'x', dmesg: 'k', 'no-pager': 'pager', all: 'a', quiet: 'q', 'list-boots': 'list', 'disk-usage': 'usage', utc: 'utc', 'no-hostname': 'nohost' },
  });
  if (bad) return { lines: [bad.startsWith('--') ? `journalctl: unrecognized option '${bad}'` : `journalctl: invalid option -- '${bad.slice(1, 2)}'`], code: 1 };
  if (missing) return { lines: [missing.startsWith('--') ? `journalctl: option '${missing}' requires an argument` : `journalctl: option requires an argument -- '${missing.slice(1)}'`], code: 1 };
  if (opt.list || opt.usage || opt.k || opt.U) return { lines: [simNote('this journalctl option is real but not simulated. -u, -n, -p, -r, -g and --since are.')], code: 0 };
  let since;
  if (opt.S !== undefined) { since = sinceTime(eng, opt.S); if (since === null) return { lines: [`Failed to parse timestamp: ${opt.S}`], code: 1 }; }
  const worst = opt.p === undefined ? undefined : PRIORITY[opt.p.toLowerCase()] ?? (/^[0-7]$/.test(opt.p) ? Number(opt.p) : null);
  if (worst === null) return { lines: [`Unknown log level ${opt.p}`], code: 1 };
  const unit = opt.u !== undefined ? canon(opt.u) : opt.t !== undefined ? canon(opt.t) : null;
  let lines = journalLines(eng, d, { unit, since, worst });
  if (opt.g !== undefined) { try { const re = new RegExp(opt.g, /[A-Z]/.test(opt.g) ? '' : 'i'); lines = lines.filter(l => re.test(l)); } catch { return { lines: ['Bad pattern.'], code: 1 }; } }
  if (opt.n !== undefined || opt.f) lines = lines.slice(-(opt.n === undefined ? 10 : Number(opt.n)) || lines.length);
  if (opt.r) lines.reverse();
  const series = unit === 'rsyslog' && eng.s.ops?.readings.series;
  const sawBoth = series?.ok && series.changeSeq === eng.s.changeSeq &&
    [4,5].every(k => lines.some(l => l.endsWith(': ' + series.id + '-' + k)));
  eng.event({ type: 'journal', host: d.id, unit, ...(sawBoth ? { sawBoth:true } : {}) });
  const L = lines.length ? lines : ['-- No entries --'];
  if (opt.f) L.push('^C', simNote('journalctl -f keeps printing new lines until you press Ctrl+C. The simulator stopped it here, as if you had.'));
  if (rest.length) L.push(simNote('matches such as _PID=702 are not simulated.'));
  if (unit && !UNITS[unit] && !lines.length) L.push({ t: 'note', text: `trainer: there is no unit called ${unit}. "systemctl" lists the units of this server.` });
  return { lines: L, code: 0 };
}

// ------------------------------------------------------------------ files and text filters

/** Directories that exist: every folder above a known file, and the usual ones. */
function isDir(eng, sess, d, path) {
  if (['/', '/etc', '/home', '/root', '/tmp', '/usr', '/var', '/var/log', homeOf(sess)].includes(path)) return true;
  return listFiles(eng, d).some(f => f.startsWith(`${path}/`));
}

function lsCmd(eng, sess, d, args) {
  const { opt, rest, bad } = unixOptions(args, { short: 'laAhrtRdF1isS', long: { all: 'a', color: 'c', 'human-readable': 'h' } });
  if (bad) return { lines: [`ls: ${bad.startsWith('--') ? 'unrecognized option' : 'invalid option --'} '${bad.replace(/^-(?!-)/, '')}'`, "Try 'ls --help' for more information."], code: 2 };
  const L = [];
  let code = 0;
  for (const what of rest.length ? rest : [null]) {
    const path = resolvePath(sess, what);
    const files = listFiles(eng, d);
    const names = files.includes(path) ? [what] : [...new Set(files.filter(f => f.startsWith(path === '/' ? '/' : `${path}/`)).map(f => f.slice(path === '/' ? 1 : path.length + 1).split('/')[0]))].sort();
    if (!files.includes(path) && !isDir(eng, sess, d, path)) { L.push(`ls: cannot access '${what}': No such file or directory`); code = 2; continue; }
    if (rest.length > 1 && !files.includes(path)) L.push(`${what}:`);
    if (!opt.l) { if (names.length) L.push(...(opt['1'] ? names : [names.join('  ')])); continue; }
    if (!files.includes(path)) L.push(`total ${names.length * 4}`);
    for (const n of names) {
      const full = files.includes(path) ? path : `${path === '/' ? '' : path}/${n}`;
      const text = files.includes(full) ? fileText(eng, d, full) ?? '' : null;
      const w = wallClock(d.mtimes?.[full] ?? -86400 * 9);
      L.push(`${text === null ? 'drwxr-xr-x 2' : '-rw-r--r-- 1'} root root ${String(text === null ? 4096 : text.length).padStart(5)} ${w.mon} ${String(w.day).padStart(2)} ${p2(w.hh)}:${p2(w.mm)} ${n}`);
    }
  }
  return { lines: L, code };
}

/** GNU grep basic regular expression -> JavaScript RegExp source (\| \( \) \{ \} \+ \? are the operators). */
function breToJs(pat) {
  let out = '';
  for (let i = 0; i < pat.length; i++) {
    const ch = pat[i];
    if (ch === '\\' && i + 1 < pat.length) {
      const n = pat[++i];
      out += '|(){}+?'.includes(n) ? n : `\\${n}`;
    } else out += '|(){}+?'.includes(ch) ? `\\${ch}` : ch;
  }
  return out;
}

const TEXT_TOOLS = new Set(['cat', 'less', 'more', 'head', 'tail', 'grep', 'egrep', 'fgrep', 'wc', 'sort', 'uniq']);

/** cat, less, more, head, tail, grep, wc, sort and uniq: on files, or on the lines a pipe delivers (input). */
function textTool(eng, sess, d, cmd, args, input) {
  const spec = {
    cat: { short: 'nbAETvs', long: { number: 'n' } }, less: { short: 'NSRXFin' }, more: { short: 'dfs' },
    head: { short: 'n:c:qv', long: { 'lines:': 'n' } }, tail: { short: 'n:c:fFqv', long: { 'lines:': 'n', follow: 'f' } },
    wc: { short: 'lwcm', long: { lines: 'l', words: 'w', bytes: 'c' } }, sort: { short: 'rnufbVk:t:', long: { reverse: 'r', unique: 'u', 'numeric-sort': 'n' } }, uniq: { short: 'cdui' },
  }[cmd] ?? { short: 'ivncEFGPwxoqlLHhrRsaA:B:C:e:m:', long: { 'ignore-case': 'i', 'invert-match': 'v', 'line-number': 'n', count: 'c', 'extended-regexp': 'E', 'fixed-strings': 'F', 'word-regexp': 'w', recursive: 'r', color: 'col', 'color:': 'col' } };
  // "tail -20" and "head -5": the old way to give the number of lines
  const plain = ['head', 'tail', 'grep', 'egrep'].includes(cmd) ? args.flatMap(a => (/^-\d+$/.test(a) ? [cmd.endsWith('grep') ? '-C' : '-n', a.slice(1)] : [a])) : args;
  const { opt, rest, bad, missing } = unixOptions(plain, spec);
  const isGrep = cmd.endsWith('grep');
  const usage = isGrep ? ['Usage: grep [OPTION]... PATTERNS [FILE]...', "Try 'grep --help' for more information."] : [`Try '${cmd} --help' for more information.`];
  if (bad || missing) return { lines: [bad ? (bad.startsWith('--') ? `${cmd}: unrecognized option '${bad}'` : `${cmd}: invalid option -- '${bad.slice(1, 2)}'`) : `${cmd}: option requires an argument -- '${missing.replace(/^-+/, '')}'`, ...usage], code: 2 };
  const pattern = isGrep ? opt.e ?? rest.shift() : null;
  if (isGrep && pattern === undefined) return { lines: usage, code: 2 };
  if ((opt.n !== undefined && (cmd === 'head' || cmd === 'tail')) && !/^[-+]?\d+$/.test(opt.n)) return { lines: [`${cmd}: invalid number of lines: '${opt.n}'`], code: 1 };

  const L = [];
  let code = 0;
  const sources = [];
  if (!rest.length || (rest.length === 1 && rest[0] === '-')) {
    if (input === null) return { lines: [{ t: 'note', text: `trainer: without a file, ${cmd} waits for keyboard input. Give it a file, or put it behind a pipe.` }], code: 1 };
    sources.push({ name: null, lines: input });
  } else {
    let files = rest;
    if (isGrep && (opt.r || opt.R)) files = rest.flatMap(f => { const p = resolvePath(sess, f); const under = listFiles(eng, d).filter(x => x === p || x.startsWith(p === '/' ? '/' : `${p}/`)); return under.length ? under.sort() : [f]; });
    for (const f of files) {
      const path = resolvePath(sess, f);
      const text = fileText(eng, d, path);
      if (text === undefined) {
        const dir = isDir(eng, sess, d, path);
        const why = dir ? 'Is a directory' : 'No such file or directory';
        L.push(cmd === 'head' || cmd === 'tail' ? (dir ? `${cmd}: error reading '${f}': ${why}` : `${cmd}: cannot open '${f}' for reading: ${why}`) : cmd === 'less' ? (dir ? `${f} is a directory` : `${f}: ${why}`) : cmd === 'sort' ? `sort: ${dir ? 'read failed' : 'cannot read'}: ${f}: ${why}` : `${cmd}: ${f}: ${why}`);
        code = isGrep ? 2 : 1;
        continue;
      }
      eng.event({ type: 'read', host: d.id, path });
      sources.push({ name: f, lines: text.replace(/\n$/, '').split('\n'), size: text.length });
    }
  }
  const many = sources.length > 1 || (isGrep && (opt.r || opt.R || opt.H));
  if (isGrep) {
    const ext = cmd === 'egrep' || opt.E || opt.P;
    let src = opt.F || cmd === 'fgrep' ? pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : ext ? pattern : breToJs(pattern);
    if (opt.w) src = `\\b(?:${src})\\b`;
    if (opt.x) src = `^(?:${src})$`;
    let re;
    try { re = new RegExp(src, opt.i ? 'i' : ''); } catch { return { lines: [ext ? 'grep: Unmatched ( or \\(' : 'grep: Invalid regular expression'], code: 2 }; }
    let found = false;
    const around = Number(opt.C ?? 0);
    const after = Number(opt.A ?? around);
    const before = Number(opt.B ?? around);
    for (const s of sources) {
      const head = many && !opt.h && s.name !== null ? `${s.name}` : null;
      const hit = s.lines.map(l => re.test(l) !== !!opt.v);
      const n = hit.filter(Boolean).length;
      if (n) found = true;
      if (opt.q) continue;
      if (opt.c) { L.push(`${head ? `${head}:` : ''}${n}`); continue; }
      if (opt.l) { if (n) L.push(s.name ?? '(standard input)'); continue; }
      let lastShown = -1;
      s.lines.forEach((l, i) => {
        const near = hit[i] || hit.some((h, j) => h && i >= j - before && i <= j + after);
        if (!near) return;
        if ((after || before) && lastShown >= 0 && i > lastShown + 1) L.push('--');
        lastShown = i;
        const sep = hit[i] ? ':' : '-';
        const text = opt.o && hit[i] && !opt.v ? (l.match(new RegExp(src, opt.i ? 'gi' : 'g')) || []) : [l];
        for (const t of text) L.push(`${head ? `${head}${sep}` : ''}${opt.n ? `${i + 1}${sep}` : ''}${t}`);
      });
    }
    return { lines: L, code: code || (found ? 0 : 1) };
  }
  if (cmd === 'wc') {
    const counts = s => ({ l: s.lines.length, w: s.lines.join(' ').split(/\s+/).filter(Boolean).length, c: s.size ?? s.lines.join('\n').length + 1 });
    const keys = ['l', 'w', 'c'].filter(k => opt[k] || (k === 'c' && opt.m) || (!opt.l && !opt.w && !opt.c && !opt.m));
    const rows = sources.map(s => ({ ...counts(s), name: s.name }));
    if (sources.length > 1) rows.push({ ...rows.reduce((a, b) => ({ l: a.l + b.l, w: a.w + b.w, c: a.c + b.c })), name: 'total' });
    const width = keys.length > 1 || rows.length > 1 ? Math.max(...rows.flatMap(r => keys.map(k => String(r[k]).length))) : 1;
    return { lines: [...L, ...rows.map(r => `${keys.map(k => String(r[k]).padStart(width)).join(' ')}${r.name ? ` ${r.name}` : ''}`)], code };
  }
  for (const s of sources) {
    if (cmd === 'head' || cmd === 'tail') {
      if (many) L.push(...(L.length ? [''] : []), `==> ${s.name} <==`);
      const n = opt.n ?? '10';
      const num = Math.abs(Number(n));
      if (cmd === 'tail') L.push(...(n.startsWith('+') ? s.lines.slice(Math.max(0, num - 1)) : num ? s.lines.slice(-num) : []));
      else L.push(...(n.startsWith('-') ? s.lines.slice(0, -num || undefined) : s.lines.slice(0, num)));
    } else if (cmd === 'cat') L.push(...(opt.n || opt.b ? s.lines.map((l, i) => `${String(i + 1).padStart(6)}\t${l}`) : s.lines));
    else L.push(...s.lines);
  }
  if (cmd === 'sort') {
    const body = L.splice(0);
    const val = x => Number(/^\s*(-?\d+(?:\.\d+)?)/.exec(x)?.[1] ?? 0);
    body.sort((x, y) => (opt.n ? val(x) - val(y) : 0) || (x < y ? -1 : x > y ? 1 : 0));
    if (opt.r) body.reverse();
    L.push(...(opt.u ? [...new Set(body)] : body));
  }
  if (cmd === 'uniq') {
    const runs = [];
    for (const l of L.splice(0)) { const r = runs[runs.length - 1]; if (r && r.l === l) r.n++; else runs.push({ l, n: 1 }); }
    L.push(...runs.filter(r => (!opt.d || r.n > 1) && (!opt.u || r.n === 1)).map(r => (opt.c ? `${String(r.n).padStart(7)} ${r.l}` : r.l)));
  }
  if (opt.f || opt.F) L.push('^C', simNote(`${cmd} -f keeps printing new lines until you press Ctrl+C. The simulator stopped it here, as if you had.`));
  return { lines: L, code };
}

// ------------------------------------------------------------------ the shell

const HELP = [
  'Commands on this server:',
  '  ip a | ip r | ip neigh | ip link      (add -4, -6 or -br)      ss -tulpn',
  '  ping [-c n] host     traceroute host     tracepath host     curl [-v] [-i] [-k] url',
  '  dig [@server] name [type] [+short]       dig -x address     nslookup name [server]',
  '  systemctl status|start|stop|restart|reload unit             systemctl --failed',
  '  journalctl [-u unit] [-n N] [-p err] [--since "10 min ago"]',
  '  ls [dir]   cat file   nano file   cd dir   grep [-i] text file   head | tail | wc',
  '  dhcpd -t -cf /etc/dhcp/dhcpd.conf     dhcp-lease-list       netplan apply',
  '  named-checkconf [-z]     named-checkzone zone file          rndc reload',
  '  ssh user@host     hostname     date     uptime     clear     exit',
  '  Join commands with | && || and ;   Tab completes commands, units and paths.',
];

/** One line at the prompt: commands joined by && || ; each with its pipe and redirections. */
export function linuxExecute(eng, sess, raw) {
  return runChain(cut(raw, ['&&', '||', ';']), text => {
    const [first, ...filters] = cut(text, ['|']);
    let r = runOne(eng, sess, first.text, null);
    for (const f of filters) {
      if (r.editor || r.sshOpen || r.logout) break;
      if (!f.text) return { lines: ["-bash: syntax error near unexpected token `|'"], code: 2 };
      let step = null;
      const lines = throughFilter(r.lines, plain => { step = runOne(eng, sess, f.text, plain); return step.lines.filter(l => typeof l === 'string'); });
      r = { ...r, lines: [...lines, ...step.lines.filter(l => typeof l !== 'string')], code: step.code };
    }
    return r;
  });
}

function runOne(eng, sess, text, input) {
  const re = takeRedirects(text);
  if (re.broken) return { lines: ["-bash: syntax error near unexpected token `newline'", { t: 'note', text: 'trainer: in a manual, <name> stands for a value you fill in. Type the value without the angle brackets.' }], code: 2 };
  const toFile = [re.out, re.err].find(x => x && !/^(&\d|\/dev\/(null|stdout|stderr|tty))$/.test(x));
  if (toFile) return { lines: [simNote(`writing output to a file ("> ${toFile}") is not simulated, so nothing ran. Use nano to change a file.`)], code: 1 };
  let words = bashWords(re.text);
  while (words[0] === 'sudo' && words.length > 1 && !words[1].startsWith('-')) words = words.slice(1);
  if (!words.length) return { lines: [], code: 0 };
  const r = linuxCommand(eng, sess, words[0], words.slice(1), input);
  return { code: 0, ...r, ...(re.out === '/dev/null' ? { lines: r.lines.filter(l => typeof l !== 'string') } : {}) };
}

function linuxCommand(eng, sess, cmd, args, input) {
  const d = eng.s.devices[sess.dev];
  const out = (lines, code = 0) => ({ lines, code });
  if (TEXT_TOOLS.has(cmd)) return textTool(eng, sess, d, cmd, args, input);
  switch (cmd) {
    case 'help': return out(HELP);
    case 'clear': return { lines: [], clear: true };
    case 'true': return out([]);
    case 'false': return out([], 1);
    case 'echo': return out([args.filter((a, i) => i || a !== '-e').join(' ')]);
    case 'sudo': return out([{ t: 'note', text: `trainer: ${sess.user ? 'put sudo in front of the command that needs it' : 'this session already runs as root'}.` }]);
    case 'hostname': {
      const name = d.hostname.toLowerCase();
      if (args[0] === '-I') { const a = hostAddr(eng, d); return out([[...(a.addr !== null ? [fmtIp(a.addr)] : []), ...hostAddr6(eng, d).addrs.filter(x => isGlobal6(x.addr)).map(x => fmtIp6(x.addr)), ''].join(' ')]); }
      return out([args[0] === '-f' || args[0] === '--fqdn' ? `${name}.ops.example` : name]);
    }
    case 'whoami': return out([sess.user || 'root']);
    // ---- ospf (Act II): OpenSSH client
    case 'ssh': {
      const a = parseOpenSsh(args, sess.user || 'root');
      if (a.version) return out(sshVersion(d));
      if (a.lines) return out(a.lines, 255);
      const r = sshConnect(eng, d, { user: a.user, host: a.host, port: a.port, v6: a.v6, client: 'openssh' });
      return { lines: r.lines, code: r.ok ? 0 : 255, ...(r.ok ? { sshOpen: r.open } : {}) };
    }
    case 'pwd': return out([sess.cwd]);
    case 'date': return out([dateC(eng.s.t)]);
    case 'uptime': { const w = wallClock(eng.s.t); return out([` ${p2(w.hh)}:${p2(w.mm)}:${p2(w.ss)} up 211 days,  3:12,  1 user,  load average: 0.04, 0.03, 0.00`]); }
    case 'cd': {
      const p = args[0] === '-' ? sess.oldcwd ?? sess.cwd : resolvePath(sess, args[0] || homeOf(sess));
      if (!isDir(eng, sess, d, p)) return out([`-bash: cd: ${args[0]}: ${listFiles(eng, d).includes(p) ? 'Not a directory' : 'No such file or directory'}`], 1);
      sess.oldcwd = sess.cwd;
      sess.cwd = p;
      return out(args[0] === '-' ? [p] : []);
    }
    case 'ls': case 'll': return lsCmd(eng, sess, d, cmd === 'll' ? ['-l', ...args] : args);
    case 'nano': case 'vi': case 'vim': {
      const file = args.find(a => !/^[-+]/.test(a));
      if (!file) return out([{ t: 'note', text: `trainer: name the file to open, for example: ${cmd} ${listFiles(eng, d).find(f => /conf|db\.|netcfg/.test(f)) ?? '/etc/hosts'}` }], 1);
      const path = resolvePath(sess, file);
      if (isDir(eng, sess, d, path)) return out([cmd === 'nano' ? `[ "${path}" is a directory ]` : `"${path}" is a directory`], 1);
      const t = fileText(eng, d, path);
      const editable = d.files && (path in d.files);
      if (t !== undefined && !editable) return out([`[ ${path} is generated by the system and is read-only in this training image ]`], 1);
      return { lines: [], editor: { dev: d.id, path, text: t ?? '', isNew: t === undefined } };
    }
    case 'ip': { const L = ipCmd(eng, d, args); return out(L, ipExit(L[0])); }
    // Ubuntu 24.04's command-not-found handler (text captured in docs/apprenticeship/lab/out/09-command-not-found.txt)
    case 'ifconfig': case 'arp': case 'route': case 'netstat': return out([`Command '${cmd}' not found, but can be installed with:`, 'apt install net-tools', { t: 'note', text: `trainer: net-tools is not installed on current Ubuntu. Use iproute2 instead: ${{ ifconfig: '"ip a"', arp: '"ip neigh" (the ARP table)', route: '"ip route"', netstat: '"ss -tulpn"' }[cmd]}.` }], 127);
    case 'nmap': return out(["Command 'nmap' not found, but can be installed with:", 'apt install nmap'], 127);
    case 'ipconfig': return out(["Command 'ipconfig' not found, did you mean:", "  command 'iconfig' from deb ipmiutil (3.1.9-3)", "  command 'hipconfig' from deb hipcc (5.2.3-12)", "  command 'iwconfig' from deb wireless-tools (30~pre9-13.1ubuntu4)", "  command 'ifconfig' from deb net-tools (2.10-0.1ubuntu4.4)", 'Try: apt install <deb name>', { t: 'note', text: 'trainer: ipconfig is Windows. On Linux: "ip a" for addresses, "ip route" for routes and the default gateway.' }], 127);
    case 'ping': case 'ping4': case 'ping6': return pingLinux(eng, d, args, cmd);
    case 'traceroute': case 'traceroute6': return traceLinux(eng, d, args, cmd);
    case 'tracepath': return tracepathLinux(eng, d, args);
    case 'dig': return digCmd(eng, d, args);
    case 'nslookup': return nslookupLinux(eng, d, args);
    case 'curl': return curlLinux(eng, d, args);
    case 'ss': return ssCmd(eng, d, args);
    case 'systemctl': return systemctl(eng, d, args);
    case 'service': return args[1] ? systemctl(eng, d, [args[1], args[0]]) : out(['Usage: service < option > | --status-all | [ service_name [ command | --full-restart ] ]'], 1);
    case 'journalctl': return journalctl(eng, d, args);
    case 'dhcpd': {
      if (!args.includes('-t')) return out(['Usage: dhcpd -t [-cf config-file]', { t: 'note', text: 'trainer: run the daemon through systemctl; use dhcpd -t to test the configuration.' }], 1);
      const name = args.includes('-cf') ? args[args.indexOf('-cf') + 1] : '/etc/dhcp/dhcpd.conf';
      if (!name) return out(['Usage: dhcpd -t [-cf config-file]'], 1);
      const t = fileText(eng, d, resolvePath(sess, name));
      const r = t === undefined ? { ok: false, log: [`Can't open ${name}: No such file or directory`] } : parseDhcpd(t, name);
      eng.event({ type: 'configtest', host: d.id, what: 'dhcpd', ok: r.ok });
      const head = ['Internet Systems Consortium DHCP Server 4.4.3-P1', 'Copyright 2004-2022 Internet Systems Consortium.', 'All rights reserved.', 'For info, please visit https://www.isc.org/software/dhcp/'];
      if (r.ok) return out([...head, `Config file: ${name}`, 'Database file: /var/lib/dhcp/dhcpd.leases', 'PID file: /var/run/dhcpd.pid']);
      return out([...head, ...dhcpdRefusal(r)], 1);
    }
    case 'named-checkzone': {
      const [zone, file] = args.filter(a => !a.startsWith('-'));
      if (!zone || !file) return out(['usage: named-checkzone [-djqvD] [-c class] [-f inputformat] [-F outputformat] zonename filename'], 1);
      const path = resolvePath(sess, file);
      const t = fileText(eng, d, path);
      if (t === undefined) return out([`zone ${zone}/IN: loading from master file ${file} failed: file not found`, `zone ${zone}/IN: not loaded due to errors.`], 1);
      const r = parseZone(t, zone, file);
      eng.event({ type: 'configtest', host: d.id, what: 'zone', ok: r.ok });
      return out(checkzoneOutput(r), r.ok ? 0 : 1);
    }
    case 'named-checkconf': {
      if (!args.includes('-z')) return out([]);
      // -z also loads every primary zone, as the server would
      const results = (d.services?.named?.zones || []).map(z => ({ z, text: fileText(eng, d, z.file) })).filter(x => x.text !== undefined).map(({ z, text }) => parseZone(text, z.zone, z.file, { strict: true }));
      for (const r of results) eng.event({ type: 'configtest', host: d.id, what: 'zone', ok: r.ok });
      return out(results.flatMap(r => [...checkzoneOutput(r).filter(l => l !== 'OK'), ...(r.ok ? [] : [`_default/${r.zone}/IN: ${r.why ?? 'bad zone'}`])]), results.every(r => r.ok) ? 0 : 1);
    }
    case 'rndc': {
      if (!args.length) return out(['Usage: rndc [-b address] [-c config] [-s server] [-p port]', '\t[-k key-file ] [-y key] [-r] [-V] [-4 | -6] command', '', 'command is one of the following:', '', '  flush         Flushes all of the server\'s caches.', '  reconfig\tReload configuration file and new zones only.', '  reload\tReload configuration file and zones.', '  reload zone [class [view]]', '\t\tReload a single zone.', '  status\tDisplay status of the server.', '', `Version: ${BIND}`, simNote('the real list has about 50 commands; these are the ones simulated here.')], 1);
      const svc = d.services?.named;
      if (!svc?.active) return out(['rndc: connect failed: 127.0.0.1#953: connection refused'], 1);
      if (args[0] === 'status') return out([`version: BIND ${BIND} (Extended Support Version) <id:>`, `running on ${d.hostname}: Linux x86_64 ${KERNEL}`, 'configuration file: /etc/bind/named.conf', `number of zones: ${Object.keys(svc.loaded || {}).length + 100} (99 automatic)`, 'server is up and running', simNote('lines about threads, transfers and client limits are left out.')]);
      const zone = args[0] === 'reload' ? args[1]?.replace(/\.$/, '').toLowerCase() : null;
      const known = ['reload', 'flush', 'reconfig'].includes(args[0]);
      const noZone = zone && !svc.zones.some(z => z.zone === zone);
      if (!known || noZone || args[0] === 'flush') {
        eng.journal(d, 'named', `received control channel command '${args.join(' ')}'`);
        if (args[0] === 'flush') eng.journal(d, 'named', 'flushing caches in all views succeeded');
        else if (!known && !RNDC_REAL.has(args[0])) eng.journal(d, 'named', `unknown control channel command '${args[0]}'`);
      }
      if (args[0] === 'flush') return out([]);
      if (!known) return out([`rndc: '${args[0]}' failed: unknown command`, ...(RNDC_REAL.has(args[0]) ? [simNote(`rndc ${args[0]} is real, but it is not simulated here.`)] : [])], 1);
      // rndc only reports that named accepted the reload; zone load errors go to named's log, and a zone that
      // fails keeps serving its previous copy.
      if (noZone) return out(["rndc: 'reload' failed: not found", `no matching zone '${args[1]}' in any view`], 1);
      const res = namedReload(eng, d, args[0], zone);
      eng.mutated(`${d.hostname}: rndc ${args[0]}`);
      eng.event({ type: 'rndc', host: d.id, ok: res.ok });
      const L = args[0] === 'reconfig' ? [] : [zone ? 'zone reload queued' : 'server reload successful'];
      if (!res.ok) L.push({ t: 'note', text: 'trainer: rndc only confirms that named accepted the command. A zone that fails to load is only logged ("journalctl -u named"): named keeps serving the copy it loaded before, or answers SERVFAIL if it never loaded one.' });
      return out(L);
    }
    case 'dhcp-lease-list': {
      const svc = d.services?.['isc-dhcp-server'];
      if (!svc) return out(['dhcp-lease-list: command not found'], 127);
      const L = ['To get manufacturer names please download http://standards.ieee.org/regauth/oui/oui.txt to /usr/local/etc/oui.txt', 'Reading leases from /var/lib/dhcp/dhcpd.leases', 'MAC                IP              hostname       valid until         manufacturer', '==============================================================================================='];
      for (const [mac, l] of Object.entries(svc.leases || {})) L.push(`${macLinux(mac).padEnd(19)}${fmtIp(l.addr).padEnd(16)}${String(l.client).slice(0, 14).padEnd(15)}${jstamp(l.ends).padEnd(20)}-NA-`);
      return out(L);
    }
    case 'exit': case 'logout': return { lines: ['logout'], logout: true };
    case 'ufw': return out(['Status: inactive']);
    case 'netplan': {
      if (args[0] === 'get') return out(fileText(eng, d, '/etc/netplan/01-netcfg.yaml')?.replace(/\n$/, '').split('\n') ?? []);
      if (args[0] !== 'apply' && args[0] !== 'try') return out(['usage: netplan [-h] [--debug] apply | try | get'], 1);
      const path = '/etc/netplan/01-netcfg.yaml';
      const t = fileText(eng, d, path);
      if (t === undefined || d.ipcfg.dhcp) return out(['netplan: this host is configured by DHCP']);
      const r = parseNetplan(t, path, d.nic);
      if (!r.ok) { eng.event({ type: 'configtest', host: d.id, what: 'netplan', ok: false }); return out(r.error.split('\n'), 1); }
      const said = netplanSays(r, d, eng.s.t);
      if (r.cfg) {
        d.ipcfg.static = { ...d.ipcfg.static, ...r.cfg };
        // ---- ipv6: static IPv6 addresses / default route from netplan; accept-ra
        d.ipcfg.static6 = r.v6.addrs.length || r.v6.gw ? r.v6 : null;
        if (r.acceptRa !== undefined) d.ipcfg.acceptRa = r.acceptRa;
        eng.mutated(`${d.hostname}: netplan apply`);
        eng.event({ type: 'netplan', host: d.id, ok: true });
      }
      return out([...said, ...(args[0] === 'try' ? ['Do you want to keep these settings?', '', 'Press ENTER before the timeout to accept the new configuration', '', 'Configuration accepted.'] : [])]);
    }
    default:
      if (LINUX_REAL.has(cmd)) return out([simNote(`"${cmd}" is a real Linux command that SignalZero does not simulate.${{ tcpdump: ' In the apprenticeship bench, the FRAMES panel shows what "tcpdump -n -e" would print for your last command.', wget: ' Use curl.', host: ' Use dig.', resolvectl: ' "cat /etc/resolv.conf" shows the DNS servers, dig asks them.' }[cmd] ?? ''} Type help for the commands this image supports.`)]);
      return out([`${cmd}: command not found`], 127);
  }
}

/** What `netplan apply` prints about a file that is right, and what this simulator leaves out of it. */
function netplanSays(r, d, t) {
  const L = [], w = wallClock(t), at = `${p2(w.hh)}:${p2(w.mm)}:${p2(w.ss)}.000`;
  for (const k of new Set(r.warnings)) {
    if (k.startsWith('gateway')) L.push('', `** (generate:4711): WARNING **: ${at}: \`${k}\` has been deprecated, use default routes instead.`, "See the 'Default routes' section of the documentation for more details.");
    else L.push('', `** (generate:4711): WARNING **: ${at}: Problem encountered while validating default route consistency.Please set up multiple routing tables and use \`routing-policy\` instead.`, `Error: Conflicting default route declarations for IPv${k.at(-1)} (table: main, metric: default), first declared in ${d.nic} but also in ${d.nic}`);
  }
  if (!r.cfg) {
    L.push(simNote(r.dhcp ? `The file is right, and a real server would now ask a DHCP server for its address. Here ${d.hostname} keeps the address it has: SignalZero gives this server only fixed addresses.`
      : !r.found ? `The file is right, but it has no section for ${d.nic}${r.others.length ? ` (it names ${r.others.join(', ')})` : ''}, so nothing changes on this server.`
        : `The file is right, but it gives ${d.nic} no IPv4 address. SignalZero leaves the server as it was.`));
  } else if (r.notes.length) L.push(simNote(`Accepted, but not simulated here: ${[...new Set(r.notes)].join(', ')}.`));
  return L;
}

// Real commands on Ubuntu that this image does not model: say so instead of pretending they do not exist.
const LINUX_REAL = new Set(['tcpdump', 'arping', 'mtr', 'nc', 'netcat', 'telnet', 'wget', 'nmcli', 'resolvectl', 'ethtool', 'host', 'iptables', 'nft', 'man', 'apt', 'apt-get', 'top', 'htop', 'ps', 'kill', 'pkill', 'tshark', 'whois', 'iw', 'bridge', 'tracepath6', 'networkctl', 'hostnamectl', 'timedatectl', 'free', 'df', 'du', 'uname', 'lsof', 'dmesg', 'id', 'w', 'who', 'last', 'awk', 'sed', 'cut', 'tr', 'xargs', 'tee', 'watch', 'time', 'find', 'cp', 'mv', 'rm', 'mkdir', 'touch', 'chmod', 'chown', 'diff', 'history', 'reboot', 'shutdown', 'su', 'lsblk', 'mount', 'crontab', 'scp', 'rsync', 'python3', 'getent', 'nginx', 'named', 'rsyslogd', 'export', 'env', 'alias', 'which', 'file', 'stat']);

/** Save from the editor. */
export function linuxSaveFile(eng, devId, path, text) {
  const d = eng.s.devices[devId];
  d.files[path] = text.endsWith('\n') ? text : text + '\n';
  (d.mtimes ||= {})[path] = eng.s.t;
  eng.mutated(`${d.hostname}: edit ${path}`);
  eng.event({ type: 'edit', host: devId, path });
}

const LINUX_COMMANDS = ['systemctl status', 'systemctl start', 'systemctl restart', 'systemctl reload', 'journalctl -u', 'cat', 'nano', 'dhcpd -t', 'named-checkzone', 'named-checkconf', 'rndc reload', 'dig', 'nslookup', 'ip a', 'ip r', 'ip neigh', 'ss -tulpn', 'ping', 'curl', 'traceroute', 'tracepath', 'dhcp-lease-list', 'netplan apply', 'hostname', 'grep', 'tail', 'head', 'less', 'ssh'];

/** Tab: units after systemctl and journalctl -u, paths where a path stands, commands at the start. Null: nothing to add. */
export function linuxComplete(eng, sess, line) {
  const d = eng.s.devices[sess.dev];
  const at = Math.max(line.lastIndexOf(' '), line.lastIndexOf('|'), line.lastIndexOf(';')) + 1;
  const head = line.slice(0, at);
  const word = line.slice(at);
  const finish = (hits, tail = ' ') => {
    if (!hits.length) return null;
    if (hits.length === 1) return head + hits[0] + (hits[0].endsWith('/') ? '' : tail);
    // several fit: complete as far as they agree, as bash does
    let n = 0;
    while (hits.every(h => h[n] !== undefined && h[n] === hits[0][n])) n++;
    return n > word.length ? head + hits[0].slice(0, n) : null;
  };
  const before = head.trim().split(/\s+/).filter(x => x !== 'sudo');
  if (/^systemctl$/.test(before[0]) && before.length >= 2 || /(^|\s)-[a-z]*u$/.test(head.trimEnd()) && before[0] === 'journalctl') {
    return finish(Object.keys(d.services || {}).filter(k => Object.values(UNITS).some(u => u.svc === k)).map(unitName).filter(u => u.startsWith(word)));
  }
  if (word.includes('/') || (before.length && /^(cat|less|more|nano|vi|vim|ls|ll|cd|head|tail|grep|wc|named-checkzone|dhcpd)$/.test(before[before.lastIndexOf('|') + 1] ?? before[0]) && !word.startsWith('-') && word)) {
    const slash = word.lastIndexOf('/') + 1;
    const dir = resolvePath(sess, word.slice(0, slash) || null);
    const base = dir === '/' ? '/' : `${dir}/`;
    const names = new Set(listFiles(eng, d).filter(f => f.startsWith(base)).map(f => { const rest = f.slice(base.length); const i = rest.indexOf('/'); return i < 0 ? rest : rest.slice(0, i + 1); }));
    return finish([...names].filter(n => n.startsWith(word.slice(slash))).sort().map(n => word.slice(0, slash) + n));
  }
  const hits = LINUX_COMMANDS.filter(c => c.startsWith(line.trimStart()) && c !== line.trim());
  return hits.length === 1 ? `${hits[0]} ` : null;
}
