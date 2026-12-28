// Windows 11 command prompt subset. Output formats follow cmd.exe / curl.exe conventions closely.
// Lines that are objects { t: 'note', text } are trainer annotations, rendered differently from device output.
import { fmtIp, fmtMask, parseIp, networkOf, broadcastOf, isApipa } from '../engine/ipv4.js';
import { macWindows } from '../engine/model.js';
import { band } from '../engine/wireless.js';
import { carriesVPN, innerMtu } from '../engine/vpn.js';
import { hostAddr } from '../engine/routing.js';
import { dhcpClient, applyDhcpResult, dhcpRelease, resolveName, queryDns, reverseName, lastAsked, parseUrl, leaseTimes, resolveName6, lookupHost, asksAaaa } from '../engine/services.js';
import { wallClock } from '../engine/engine.js';
import { cut, winCommandWords, winOptions, throughFilter, runChain, recentTcp, remark } from './shell.js';
import { curlRun, curlOutput, curlTimeout, curlNoAnswer, hostHeader, httpReason } from './curl.js';
// ---- ipv6
import { fmtIp6, parseIp6, parseIp6Zone, fmtAddr, isLinkLocal6, LOOPBACK6 } from '../engine/ipv6.js';
import { hostAddr6, hostV6Enabled } from '../engine/net6.js';
import { winIpconfig6, winRoutePrint6, winNetshNeighbors, winNetshAddresses, winIfIndex } from './host6.js';
import { neighbors, flushNeigh } from '../engine/neighbor.js';
import { sshConnect, parseOpenSsh, OPENSSH_USAGE } from './ssh.js'; // ---- ospf (Act II)

/** opts.user: a session opened over SSH (Windows OpenSSH Server, default shell cmd.exe). */
export function winSession(dev, opts = {}) {
  if (opts.user) return { dev: dev.id, os: 'windows', cwd: `C:\\Users\\${opts.user}`, user: opts.user, history: [] };
  return { dev: dev.id, os: 'windows', cwd: 'C:\\Users\\operator', history: [] };
}
// Over SSH, Windows OpenSSH's cmd.exe prompt carries user@HOST (e.g. "scott@IRONHEART C:\Users\scott>").
export function winPrompt(eng, sess) { return sess.user ? `${sess.user}@${eng.s.devices[sess.dev].hostname} ${sess.cwd}>` : `${sess.cwd}>`; }

const HELP = [
  'Supported commands on this training image:',
  '  ipconfig [/all | /release | /renew | /flushdns | /displaydns]',
  '  ping [-4|-6] [-n count] [-l size] [-f] [-i TTL] <host>',
  '  tracert [-4|-6] [-d] [-h hops] <host>     pathping [-q queries] <host>',
  '  nslookup [-type=A|AAAA|NS|SOA|MX|TXT|PTR] <name or address> [server]',
  '  curl [-4|-6] [-v] [-i] [-I] [-k] [-s] [-o file] [-w format] [-m seconds] <url>',
  '  arp -a     route print [-4|-6]     netstat -ano     hostname     getmac     cls',
  '  netsh interface ipv6 show neighbors | addresses | route',
  '  netsh wlan show interfaces',
  '  ssh user@host                   (OpenSSH client)',
  '  Filters and chains:  ipconfig /all | findstr DNS     ipconfig /release && ipconfig /renew',
];

function adapterTitle(d) { return d.nic === 'wlan0' ? 'Wireless LAN adapter Wi-Fi:' : 'Ethernet adapter Ethernet:'; }
function adapterName(d) { return d.nic === 'wlan0' ? 'Wi-Fi' : 'Ethernet'; }
/**
 * ipconfig's label: 34 characters, dots in every second column, at least one space after the words, then the colon.
 * (Microsoft's sample for Embedded Compact has this width, and so has the indent of ipconfig's second lines; the text
 * of a desktop Windows was not at hand.)
 */
export function dots(label) {
  let s = label + (label ? ' ' : '');
  while (s.length < 34) s += label && s.length % 2 === 0 && s.length > label.length ? '.' : ' ';
  return `   ${s}: `;
}

function fmtWinTime(t) {
  const w = wallClock(t);
  const h12 = w.hh % 12 === 0 ? 12 : w.hh % 12;
  return `${w.dow}, ${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].indexOf(w.mon)]} ${w.day}, ${w.year} ${h12}:${String(w.mm).padStart(2, '0')}:${String(w.ss).padStart(2, '0')} ${w.hh < 12 ? 'AM' : 'PM'}`;
}

function ipconfig(eng, d, all) {
  const L = ['', 'Windows IP Configuration', '', ...(all ? [] : [''])];
  const a = hostAddr(eng, d);
  const up = eng.portUp(d.id, d.nic);
  if (all) {
    L.push(`${dots('Host Name')}${d.hostname}`, `${dots('Primary Dns Suffix')}`, `${dots('Node Type')}Hybrid`, `${dots('IP Routing Enabled.')}No`, `${dots('WINS Proxy Enabled.')}No`);
    if (a.domain) L.push(`${dots('DNS Suffix Search List.')}${a.domain}`);
    L.push('');
  }
  L.push(adapterTitle(d), '');
  if (!up) {
    L.push(`${dots('Media State')}Media disconnected`, `${dots('Connection-specific DNS Suffix')}`);
    if (all) L.push(`${dots('Description')}${d.nic === 'wlan0' ? 'Intel(R) Wi-Fi 6E AX211 160MHz' : 'Intel(R) Ethernet Connection (17) I219-LM'}`, `${dots('Physical Address.')}${macWindows(d.ports[d.nic].mac)}`, `${dots('DHCP Enabled.')}${d.ipcfg.dhcp ? 'Yes' : 'No'}`, `${dots('Autoconfiguration Enabled')}Yes`);
    return L;
  }
  L.push(`${dots('Connection-specific DNS Suffix')}${a.domain || ''}`);
  if (all) L.push(`${dots('Description')}${d.nic === 'wlan0' ? 'Intel(R) Wi-Fi 6E AX211 160MHz' : 'Intel(R) Ethernet Connection (17) I219-LM'}`, `${dots('Physical Address.')}${macWindows(d.ports[d.nic].mac)}`, `${dots('DHCP Enabled.')}${d.ipcfg.dhcp ? 'Yes' : 'No'}`, `${dots('Autoconfiguration Enabled')}Yes`);
  // ---- ipv6: IPv6, temporary and link-local addresses come before the IPv4 lines; the gateway list puts the IPv6
  // router (its link-local address with the %zone) first, then the IPv4 gateway.
  const v6 = winIpconfig6(eng, d, all, dots);
  L.push(...v6.addr);
  const gwLines = v4gw => {
    const vals = [...v6.gw, ...(v4gw !== null && v4gw !== undefined ? [fmtIp(v4gw)] : [])];
    return [`${dots('Default Gateway')}${vals[0] ?? ''}`, ...vals.slice(1).map(x => `${' '.repeat(dots('').length)}${x}`)];
  };
  if (a.source === 'apipa') {
    L.push(`${dots('Autoconfiguration IPv4 Address.')}${fmtIp(a.addr)}${all ? '(Preferred)' : ''}`, `${dots('Subnet Mask')}255.255.0.0`, ...gwLines(null));
  } else if (a.addr !== null) {
    L.push(`${dots('IPv4 Address.')}${fmtIp(a.addr)}${all ? '(Preferred)' : ''}`, `${dots('Subnet Mask')}${fmtMask(a.len)}`);
    if (all && a.source === 'dhcp') {
      L.push(`${dots('Lease Obtained.')}${fmtWinTime(d.lease.obtained)}`, `${dots('Lease Expires')}${fmtWinTime(d.lease.obtained + (d.lease.leaseTime || 28800))}`);
    }
    L.push(...gwLines(a.gw));
    if (all && a.source === 'dhcp') L.push(`${dots('DHCP Server')}${fmtIp(d.lease.server)}`);
  } else {
    L.push(...gwLines(null));
  }
  if (all) {
    L.push(...v6.iaid); // ---- ipv6: DHCPv6 IAID / Client DUID
    const dns = a.dns || [];
    L.push(`${dots('DNS Servers')}${dns.length ? fmtIp(dns[0]) : ''}`);
    for (const x of dns.slice(1)) L.push(`${' '.repeat(39)}${fmtIp(x)}`);
    L.push(`${dots('NetBIOS over Tcpip.')}Enabled`);
  }
  return L;
}


function resolveForTool(eng, d, target) {
  const lit = parseIp(target);
  if (lit !== null) return { ok: true, addr: lit, literal: true, name: target };
  const r = resolveName(eng, d, target, { useCache: true });
  return { ...r, name: r.qname || target };
}

// ---- ipv6: which address a tool uses (ping/tracert -4 / -6, IPv6 literals with %zone, AAAA-preferred names).
// IPv4-only situations go through resolveForTool exactly as before.
function pickTarget(eng, d, target, fam) {
  if (/^localhost$/i.test(target)) { // answered by the PC itself, under its own name; ::1 comes first when IPv6 is on
    const v6 = fam !== 4 && hostV6Enabled(d);
    return { v6, res: { ok: true, addr: v6 ? LOOPBACK6 : parseIp('127.0.0.1'), name: d.hostname } };
  }
  const lit6 = parseIp6Zone(target);
  if (lit6) return fam === 4 ? { res: { ok: false, error: 'family' } } : { v6: true, res: { ok: true, addr: lit6.addr, zone: lit6.zone, literal: true, name: target } };
  const lit4 = parseIp(target);
  if (lit4 !== null) return fam === 6 ? { res: { ok: false, error: 'family' } } : { v6: false, res: { ok: true, addr: lit4, literal: true, name: target } };
  if (fam === 6 || (fam !== 4 && asksAaaa(eng, d, null))) {
    const look = lookupHost(eng, d, target, { useCache: true, family: fam ?? undefined });
    if (!look.ok) { const r = look.r4 ?? look.r6 ?? {}; return { res: { ...r, ok: false, name: r.qname || target } }; }
    const first = look.order[0];
    const r = (first.family === 6 ? look.r6 : look.r4) || {};
    return { v6: first.family === 6, res: { ok: true, addr: first.addr, name: r.qname || target, fromCache: r.fromCache, ttlLeft: r.ttlLeft } };
  }
  return { v6: false, res: resolveForTool(eng, d, target) };
}

const simNote = text => ({ t: 'note', sim: true, text: `simulator: ${text}` });
/** One labelled line for options the real tool has and this one accepts without acting on them. */
function idleOptions(tool, opt, letters) {
  const used = [...letters].filter(k => k in opt).map(k => `-${k}`);
  return used.length ? [simNote(`${used.join(' and ')} ${used.length > 1 ? 'are real options' : 'is a real option'} of ${tool}, but ${used.length > 1 ? 'they have' : 'it has'} no effect here.`)] : [];
}

const PING_USAGE = ['Usage: ping [-t] [-a] [-n count] [-l size] [-f] [-i TTL] [-v TOS]', '            [-r count] [-s count] [[-j host-list] | [-k host-list]]', '            [-w timeout] [-R] [-S srcaddr] [-c compartment] [-p]', '            [-4] [-6] target_name'];
const PING_MAX = 50; // more echoes than anyone reads
const MTU = 1500;

function ping(eng, d, args) {
  const { opt, rest, bad, missing } = winOptions(args, { takes: 'nliwvrsSjkc', flags: 'taf46Rp' });
  if (bad) return { lines: [`Bad option ${bad}.`, '', ...PING_USAGE], code: 1 };
  if (missing) return { lines: [`Value must be supplied for option ${missing}.`, '', ...PING_USAGE], code: 1 };
  for (const [k, min, max] of [['n', 1, 4294967295], ['l', 0, 65500], ['i', 1, 255], ['w', 0, 4294967295]]) {
    if (opt[k] !== undefined && !(/^\d+$/.test(opt[k]) && Number(opt[k]) >= min && Number(opt[k]) <= max)) return { lines: [`Bad value for option -${k}, valid range is from ${min} to ${max}.`], code: 1 };
  }
  const target = rest[0];
  if (!target) return { lines: ['', ...PING_USAGE], code: 1 };
  const fam = opt['6'] ? 6 : opt['4'] ? 4 : null;
  const count = opt.t ? 8 : Math.min(PING_MAX, Number(opt.n ?? 4));
  const size = Number(opt.l ?? 32);
  const ttl = opt.i !== undefined ? { ttl: Number(opt.i) } : {};
  const L = [];
  const pick = pickTarget(eng, d, target, fam);
  const res = pick.res;
  const v6 = !!pick.v6;
  const F = a => (typeof a === 'string' ? `${fmtIp6(a)}${res.zone && isLinkLocal6(a) ? `%${res.zone}` : ''}` : fmtIp(a));
  if (!res.ok) {
    L.push(`Ping request could not find host ${target}. Please check the name and try again.`);
    if (res.error === 'timeout') L.push({ t: 'note', text: `trainer: the DNS server(s) ${(res.tried || []).map(x => fmtAddr(x.ip)).join(', ') || '(none configured)'} did not answer.` });
    if (res.error === 'refused') L.push({ t: 'note', text: refusedNote(res) });
    if (res.rcode === 'NOERROR' && fam !== 6) L.push({ t: 'note', text: `trainer: ${target} exists in DNS but has no A record (it is IPv6-only). This PC has no global IPv6 address, so Windows did not even ask for the AAAA record.` });
    eng.event({ type: 'ping', host: d.id, target, ok: false, resolved: false, ...(fam ? { family: fam } : {}) });
    return { lines: L, code: 1 };
  }
  const ip = res.addr;
  L.push('', `Pinging ${res.literal ? F(ip) : `${res.name} [${F(ip)}]`} with ${size} bytes of data:`);
  let recv = 0;
  let lost = 0;
  let realReplies = 0;
  const rtts = [];
  let last = null;
  let general = false;
  const oif = v6 && isLinkLocal6(ip) ? d.nic : undefined;
  const df = !!opt.f && !v6;
  // Inspect the actual forwarding path. The same command on the metro
  // route has a different limit from a request crossing the site VPN.
  const viaTunnel = df && eng.s.vpn?.site && carriesVPN(eng.probe({ from: d.id, dst: ip, proto: 'icmp', ...ttl, record: false }));
  const limit = viaTunnel ? innerMtu(eng.s.vpn) : MTU;
  const tooBig = df && size + 28 > limit; // 20 bytes of IPv4 header, 8 of ICMP
  for (let i = 0; i < count; i++) {
    if (tooBig) { L.push('Packet needs to be fragmented but DF set.'); lost++; continue; }
    const r = eng.probe({ from: d.id, dst: ip, proto: 'icmp', record: true, ...ttl, ...(oif ? { oif } : {}) });
    last = r;
    if (r.status === 'local-error') {
      if (r.reason === 'arp-fail') { L.push(`Reply from ${fmtIp(hostAddr(eng, d).addr)}: Destination host unreachable.`); recv++; continue; }
      if (r.reason === 'nd-fail') { L.push(`Reply from ${F(r.fwd.pkt.src)}: Destination host unreachable.`); recv++; continue; }
      L.push('PING: transmit failed. General failure. ');
      lost++;
      general = true;
      continue;
    }
    if (r.status === 'timeout' || eng.rand() > (r.pass ?? 1)) { L.push('Request timed out.'); lost++; continue; }
    if (r.kind === 'net-unreachable' || r.kind === 'scope-unreachable') { L.push(`Reply from ${F(r.responderIp)}: Destination net unreachable.`); recv++; continue; }
    if (r.kind === 'addr-unreachable' || r.kind === 'host-unreachable') { L.push(`Reply from ${F(r.responderIp)}: Destination host unreachable.`); recv++; continue; }
    if (r.kind === 'ttl-exceeded') { L.push(`Reply from ${F(r.responderIp)}: TTL expired in transit.`); recv++; continue; }
    const ms = Math.max(0, Math.floor(r.rttMs + eng.rand() * (r.jitter || 0.3)));
    rtts.push(ms);
    recv++;
    realReplies++;
    // Windows prints no TTL for ICMPv6 echo replies
    L.push(v6 ? `Reply from ${F(r.responderIp)}: time${ms < 1 ? '<1' : '='}${ms < 1 ? '' : ms}ms` : `Reply from ${fmtIp(r.responderIp)}: bytes=${size} time${ms < 1 ? '<1' : '='}${ms < 1 ? '' : ms}ms TTL=${r.ttl}`);
  }
  L.push('', `Ping statistics for ${F(ip)}:`, `    Packets: Sent = ${count}, Received = ${recv}, Lost = ${lost} (${Math.round((lost / count) * 100)}% loss),`);
  if (rtts.length) L.push('Approximate round trip times in milli-seconds:', `    Minimum = ${Math.min(...rtts)}ms, Maximum = ${Math.max(...rtts)}ms, Average = ${Math.round(rtts.reduce((a, b) => a + b, 0) / rtts.length)}ms`);
  if (opt.t) L.push('Control-C', '^C', simNote('ping -t keeps sending until you press Ctrl+C. The simulator stopped it after 8 echoes, as if you had. Use -n N to choose the count.'));
  else if (Number(opt.n) > PING_MAX) L.push(simNote(`stopped after ${PING_MAX} echoes.`));
  if (tooBig) L.push({ t: 'note', text: `trainer: -f forbids fragmentation, and ${size} bytes of data + 28 bytes of IP and ICMP headers do not fit in a ${limit}-byte packet. The largest size that fits is ${limit - 28}.` });
  if (recv > 0 && realReplies === 0) L.push({ t: 'note', text: 'trainer: Windows counts ICMP error replies as "Received". None of these were echo replies from the target.' });
  if (general) L.push({ t: 'note', text: `trainer: "General failure" = the PC could not even send (${last.reason === 'no-route' ? (v6 ? 'no IPv6 route: no default router learned from a Router Advertisement' : 'no route / no default gateway') : last.reason === 'media-disconnected' ? 'cable unplugged' : last.reason}).` });
  if (res.fromCache) L.push({ t: 'note', text: `trainer: ${res.name} came from this PC's DNS cache (TTL ${res.ttlLeft}s left), not a fresh query.` });
  if (opt.a && res.literal) L.push({ t: 'note', text: 'trainer: -a asks for the name that belongs to the address. No name is shown because this network has no reverse DNS records (PTR).' });
  L.push(...idleOptions('ping', opt, 'vrsSjkcRp'));
  eng.event({ type: 'ping', host: d.id, target, ip, ok: realReplies > 0, sent: count, received: realReplies,
    ...(df ? { df, size, limit, tooBig } : {}), ...(v6 ? { family: 6 } : {}) });
  return { lines: L, trace: last, code: recv ? 0 : 1 };
}

/** The heading of a trace: a name takes two lines and a colon, a bare address one line without. */
const traceHead = (res, addr, max) => (res.literal ? [`Tracing route to ${addr} over a maximum of ${max} hops`] : [`Tracing route to ${res.name} [${addr}]`, `over a maximum of ${max} hops:`]);

function tracert(eng, d, args) {
  const USAGE = ['Usage: tracert [-d] [-h maximum_hops] [-j host-list] [-w timeout]', '               [-R] [-S srcaddr] [-4] [-6] target_name'];
  const { opt, rest, bad, missing } = winOptions(args, { takes: 'hjwS', flags: 'dR46' });
  if (bad) return { lines: [`${bad} is not a valid command option.`, '', ...USAGE], code: 1 };
  if (missing) return { lines: [`A value must be supplied for option ${missing}.`, '', ...USAGE], code: 1 };
  if (opt.h !== undefined && !(/^\d+$/.test(opt.h) && Number(opt.h) >= 1 && Number(opt.h) <= 255)) return { lines: ['Bad value for option -h.'], code: 1 };
  const max = Number(opt.h ?? 30);
  const fam = opt['6'] ? 6 : opt['4'] ? 4 : null;
  const target = rest[0];
  if (!target) return { lines: ['', ...USAGE], code: 1 };
  const pick = pickTarget(eng, d, target, fam);
  const res = pick.res;
  const v6 = !!pick.v6;
  const F = a => (typeof a === 'string' ? fmtIp6(a) : fmtIp(a));
  if (!res.ok) { eng.event({ type: 'trace', host: d.id, target, ok: false }); return { lines: [`Unable to resolve target system name ${target}.`], code: 1 }; }
  const ip = res.addr;
  const L = ['', ...traceHead(res, F(ip), max), ''];
  let timeouts = 0;
  let reached = false;
  let last = null;
  for (let ttl = 1; ttl <= max; ttl++) {
    const r = eng.probe({ from: d.id, dst: ip, proto: 'icmp', ttl, record: true });
    last = r;
    const col = () => {
      const ms = Math.floor(r.rttMs + eng.rand() * (r.jitter || 0.4));
      return `${(ms < 1 ? '<1' : String(ms)).padStart(6)} ms`;
    };
    const hop = String(ttl).padStart(3);
    if (r.status === 'local-error') {
      // the next hop did not answer ARP: the PC itself reports it; with no route at all the packet is never sent
      if (r.reason === 'arp-fail' || r.reason === 'nd-fail') L.push(`${hop}  ${F(r.fwd.pkt.src)}  reports: Destination host unreachable.`);
      else L.push(`${hop}     Transmit error: code 1231.`);
      break;
    }
    if (r.status !== 'ok') {
      L.push(`${hop}     *        *        *     Request timed out.`);
      timeouts++;
      if (timeouts >= 3 && ttl < max) { L.push({ t: 'note', text: `trainer: hops ${ttl + 1}-${max} would also time out; trace shortened.` }); break; }
      continue;
    }
    timeouts = 0;
    if (r.kind === 'net-unreachable' || r.kind === 'scope-unreachable') { L.push(`${hop}  ${F(r.responderIp)}  reports: Destination net unreachable.`); break; }
    if (r.kind === 'addr-unreachable' || r.kind === 'host-unreachable') { L.push(`${hop}  ${F(r.responderIp)}  reports: Destination host unreachable.`); break; }
    L.push(`${hop}${col()}${col()}${col()}  ${F(r.responderIp)}`);
    if (r.kind === 'reply') { reached = true; break; }
  }
  L.push('', 'Trace complete.', ...idleOptions('tracert', opt, 'jSR'));
  eng.event({ type: 'trace', host: d.id, target, ip, ok: reached, ...(/unreachable$/.test(last?.kind) ? { stop: last.kind } : {}), ...(v6 ? { family: 6 } : {}) });
  return { lines: L, trace: last, code: 0 };
}

function pathping(eng, d, args) {
  const USAGE = ['Usage: pathping [-g host-list] [-h maximum_hops] [-i address] [-n]', '                [-p period] [-q num_queries] [-w timeout]', '                [-4] [-6] target_name'];
  const { opt, rest, bad, missing } = winOptions(args, { takes: 'ghipqw', flags: 'n46' });
  if (bad || missing) return { lines: [bad ? `${bad} is not a valid command option.` : `A value must be supplied for option ${missing}.`, '', ...USAGE], code: 1 };
  const target = rest[0];
  if (!target) return { lines: ['', ...USAGE], code: 1 };
  const res = resolveForTool(eng, d, target);
  if (!res.ok) return { lines: [`Unable to resolve target system name ${target}.`], code: 1 };
  const max = Math.max(1, Math.min(30, Number(opt.h) || 30));
  const queries = Math.max(1, Math.min(255, Number(opt.q) || 100));
  const period = Math.max(1, Number(opt.p) || 250);
  const ip = res.addr;
  const me = hostAddr(eng, d);
  const self = me.addr === null ? d.hostname : `${d.hostname} [${fmtIp(me.addr)}]`;
  const hops = [];
  let refused = null; // a router that answered "unreachable" instead of passing the packet on
  let r;
  for (let ttl = 1; ttl <= max; ttl++) {
    r = eng.probe({ from: d.id, dst: ip, proto: 'icmp', ttl, record: true });
    if (r.status !== 'ok') { hops.push(null); break; }
    if (/unreachable/.test(r.kind)) { refused = r; break; }
    hops.push(r);
    if (r.kind !== 'ttl-exceeded') break;
  }
  const L = ['', ...traceHead(res, fmtIp(ip), max), `  0  ${self}`];
  hops.forEach((h, i) => L.push(h ? `  ${i + 1}  ${fmtIp(h.responderIp)}` : `  ${i + 1}     *        *        *`));
  if (refused) L.push(`  ${hops.length + 1}  ${fmtIp(refused.responderIp)}  reports: Destination ${refused.kind === 'net-unreachable' ? 'net' : 'host'} unreachable.`);
  const cell = pct => `${String(Math.round((pct * queries) / 100)).padStart(3)}/${String(queries).padStart(4)} =${String(pct).padStart(3)}%`;
  L.push('', `Computing statistics for ${Math.max(1, Math.round((hops.length * queries * period) / 1000))} seconds...`, '            Source to Here   This Node/Link', 'Hop  RTT    Lost/Sent = Pct  Lost/Sent = Pct  Address', `  0                                           ${self}`);
  let prevLoss = 0;
  hops.forEach((h, i) => {
    if (!h) { L.push(`  ${i + 1}  ---     ${cell(100)}   ${cell(100)}  *`); return; }
    const loss = Math.round((1 - (h.pass ?? 1)) * 100);
    const link = Math.max(0, loss - prevLoss);
    L.push(`${' '.repeat(32)}${cell(link)}   |`);
    L.push(`  ${String(i + 1).padStart(1)}  ${String(Math.round(h.rttMs + (h.jitter || 0))).padStart(4)}ms  ${cell(loss)}  ${cell(0)}  ${fmtIp(h.responderIp)}`);
    prevLoss = loss;
  });
  L.push('', 'Trace complete.', ...idleOptions('pathping', opt, 'gi'));
  // the result counts for the target only if the target itself answered
  const end = hops[hops.length - 1];
  const reached = !!end && end.kind === 'reply';
  eng.event({ type: 'pathping', host: d.id, target, ip, ok: reached,
    links: reached ? end.fwd.hops.filter(h=>h.kind==='l2').map(h=>h.link) : [],
    loss: reached ? Math.round((1 - (end.pass ?? 1)) * 100) : 100 });
  return { lines: L, trace: r, code: 0 };
}

function refusedNote(r) {
  return `trainer: ${(r.tried || []).map(x => fmtAddr(x.ip)).join(', ')} answered with ICMP port unreachable: the server is up but nothing listens on UDP 53 (service down, not path down).`;
}

const NS_TYPES = ['A', 'AAAA', 'ANY', 'CNAME', 'MX', 'NS', 'PTR', 'SOA', 'TXT'];
const span = s => (s % 86400 === 0 ? `${s / 86400} day${s === 86400 ? '' : 's'}` : s % 3600 === 0 ? `${s / 3600} hour${s === 3600 ? '' : 's'}` : s % 60 === 0 ? `${s / 60} min${s === 60 ? '' : 's'}` : `${s} sec${s === 1 ? '' : 's'}`);
/** One record the way Windows nslookup prints it. */
function nsRecord(x) {
  switch (x.type) {
    case 'A': return [`${x.name}\tinternet address = ${fmtIp(x.addr)}`];
    case 'AAAA': return [`${x.name}\tAAAA IPv6 address = ${fmtIp6(x.addr6)}`];
    case 'NS': return [`${x.name}\tnameserver = ${x.target}`];
    case 'CNAME': return [`${x.name}\tcanonical name = ${x.target}`];
    case 'PTR': return [`${x.name}\tname = ${x.target}`];
    case 'MX': return [`${x.name}\tMX preference = ${x.pref}, mail exchanger = ${x.target}`];
    case 'TXT': return [`${x.name}\ttext =`, '', `\t"${x.text}"`];
    case 'SOA': return [x.name, `\tprimary name server = ${x.soa.mname}`, `\tresponsible mail addr = ${x.soa.rname}`, `\tserial  = ${x.soa.serial}`, ...[['refresh', 'refresh'], ['retry  ', 'retry'], ['expire ', 'expire'], ['default TTL', 'minimum']].map(([k, f]) => `\t${k} = ${x.soa[f]} (${span(x.soa[f])})`)];
    default: return [`${x.name}\t${x.type}`];
  }
}

function nslookup(eng, d, args0) {
  // ---- ipv6: nslookup sends its own A and AAAA queries (it does not use the stub resolver's rules);
  // -type=... asks for one record type and prints the detailed answer format.
  const opts = args0.filter(x => /^-/.test(x));
  const args = args0.filter(x => !/^-/.test(x));
  const asked = opts.map(o => /^-(?:type|ty|q|query|querytype|qt)=(\S+)$/i.exec(o)?.[1]).find(Boolean) || '';
  const qt = asked.toUpperCase();
  if (qt && !NS_TYPES.includes(qt)) return { lines: [`unknown query type: ${asked}`, simNote(`nslookup knows more types; this one answers ${NS_TYPES.join(', ')}.`)] };
  const name = args[0];
  const serverArg = args[1] ? (parseIp(args[1]) ?? parseIp6(args[1]) ?? undefined) : undefined;
  const a = hostAddr(eng, d);
  const srv = serverArg ?? (a.dns || [])[0];
  if (srv === undefined) return { lines: ['*** Default servers are not available', `Server:  UnKnown`, 'Address:  127.0.0.1', '', `*** UnKnown can't find ${name || ''}: No response from server`] };
  if (!name) return { lines: ['Default Server:  UnKnown', `Address:  ${fmtAddr(srv)}`, '', '> ', { t: 'note', text: 'trainer: interactive nslookup is not supported here; use "nslookup <name> [server]".' }] };
  // an address asked for A or PTR (or without a type) is a reverse lookup: the PTR record of its in-addr.arpa name
  const addr = parseIp(name) ?? parseIp6(name);
  const reverse = addr !== null && addr !== undefined && ['', 'A', 'AAAA', 'PTR'].includes(qt);
  const only6 = !reverse && qt === 'AAAA';
  const one = reverse ? 'PTR' : ['', 'A', 'AAAA'].includes(qt) ? null : qt;
  const r = one ? queryDns(eng, d, reverse ? reverseName(addr) : name, one, { server: srv, suffix: !reverse }) : only6 ? resolveName6(eng, d, name, { server: srv }) : resolveName(eng, d, name, { server: srv });
  const L = [];
  const trace = lastAsked(r);
  if (r.error === 'timeout') {
    L.push('DNS request timed out.', '    timeout was 2 seconds.', 'Server:  UnKnown', `Address:  ${fmtAddr(srv)}`, '', 'DNS request timed out.', '    timeout was 2 seconds.', 'DNS request timed out.', '    timeout was 2 seconds.', '*** Request to UnKnown timed-out');
    eng.event({ type: 'dns', host: d.id, name, ok: false, error: 'timeout' });
    return { lines: L, trace };
  }
  L.push('Server:  UnKnown', `Address:  ${fmtAddr(srv)}`, '');
  if (r.error === 'refused') {
    L.push(`*** UnKnown can't find ${name}: No response from server`, { t: 'note', text: refusedNote(r) });
    eng.event({ type: 'dns', host: d.id, name, ok: false, error: 'refused' });
    return { lines: L, trace };
  }
  const no = { NXDOMAIN: 'Non-existent domain', SERVFAIL: 'Server failed', REFUSED: 'Query refused' }[r.rcode];
  if (one) {
    const hit = (r.answers || []).filter(x => x.type === one || one === 'ANY' || x.type === 'CNAME');
    if (r.ok) {
      if (!r.aa) L.push('Non-authoritative answer:');
      if (reverse) L.push(`Name:    ${hit[0].target}`, `Address:  ${name}`);
      else for (const x of hit) L.push(...nsRecord(x));
      // the address of a name server or mail exchanger comes along when the server knows it
      for (const x of hit) if (x.type === 'NS' || x.type === 'MX') { const g = resolveName(eng, d, `${x.target}.`, { server: srv, record: false }); if (g.ok) L.push(`${x.target}\tinternet address = ${fmtIp(g.addr)}`); }
      L.push('');
    } else if (no) L.push(`*** UnKnown can't find ${name}: ${no}`);
    else if (r.authority) L.push(...nsRecord(r.authority), ''); // the name exists without this type: the zone's SOA is all there is to show
    else L.push(`*** UnKnown can't find ${name}: No answer`, '');
    if (reverse && r.rcode === 'NXDOMAIN') L.push({ t: 'note', text: `trainer: this was a reverse lookup (the PTR record of ${reverseName(addr)}). Nobody published reverse names for this network. That is common, and no fault: it says nothing about whether ${name} works.` });
    eng.event({ type: 'dns', host: d.id, name, server: srv, ok: !!r.ok, rcode: r.rcode, aa: r.aa, qtype: one, addrs6: [] });
    return { lines: L, trace };
  }
  // the AAAA query that accompanies the A query (only once a server answered)
  const r6 = !only6 && !qt && (r.ok || r.rcode === 'NOERROR') ? resolveName6(eng, d, name, { server: srv }) : null;
  const v6 = only6 ? (r.ok ? r.addrs : []) : r6?.ok ? r6.addrs : [];
  if (qt === 'AAAA' || qt === 'A') {
    if (r.ok) {
      if (!r.aa) L.push('Non-authoritative answer:');
      if (qt === 'AAAA') for (const x of v6) L.push(`${r.qname}\tAAAA IPv6 address = ${fmtIp6(x)}`);
      else for (const x of r.addrs) L.push(`${r.qname}\tinternet address = ${fmtIp(x)}`);
      L.push('');
    } else if (no) L.push(`*** UnKnown can't find ${name}: ${no}`);
    else L.push(`*** UnKnown can't find ${name}: No answer`, '');
    eng.event({ type: 'dns', host: d.id, name, server: srv, ok: !!r.ok, addr: r.addr, rcode: r.rcode, aa: r.aa, qtype: qt, addrs6: v6 });
    return { lines: L, trace };
  }
  if (r.ok || v6.length) {
    const src = r.ok ? r : r6;
    if (!src.aa) L.push('Non-authoritative answer:');
    const cn = (src.answers || []).filter(x => x.type === 'CNAME');
    const all = [...v6.map(fmtIp6), ...(r.ok ? r.addrs.map(fmtIp) : [])];
    L.push(`Name:    ${cn.length ? cn[cn.length - 1].target : src.qname}`);
    if (all.length > 1) L.push(`Addresses:  ${all[0]}`, ...all.slice(1).map(x => `          ${x}`));
    else L.push(`Address:  ${all[0]}`);
    if (cn.length) L.push(`Aliases:  ${cn[0].name}`);
    L.push('');
  } else if (no) L.push(`*** UnKnown can't find ${name}: ${no}`);
  else if (r.rcode === 'NOERROR') L.push(`Name:    ${r.qname}`, ''); // the name exists but has neither A nor AAAA
  else L.push(`*** UnKnown can't find ${name}: No response from server`);
  L.push({ t: 'note', text: 'trainer: nslookup asks the DNS server directly and bypasses this PC\'s resolver cache (ping/curl use the cache).' });
  eng.event({ type: 'dns', host: d.id, name, server: srv, ok: !!r.ok || v6.length > 0, addr: r.addr, rcode: r.rcode, aa: r.aa, ...(v6.length ? { addrs6: v6 } : {}) });
  return { lines: L, trace };
}

function curl(eng, d, args) {
  const run = curlRun(eng, d, args);
  if (run.usage) return { lines: run.usage, code: run.code };
  const { o, url, r } = run;
  const u = parseUrl(url);
  const V = []; // -v: what curl says about the connection
  if (o.v && r.ip !== undefined) {
    // ---- ipv6: curl's resolver summary and Happy Eyeballs attempts (lib/hostip.c, lib/cf-socket.c)
    const look = r.lookup;
    if (!(look?.literal && typeof r.ip === 'string')) {
      const v6 = (look?.v6 || []).map(fmtIp6);
      const v4 = look ? look.v4.map(fmtIp) : [fmtIp(r.ip)];
      V.push(`* Host ${u.host}:${u.port} was resolved.`, `* IPv6: ${v6.length ? v6.join(', ') : '(none)'}`, `* IPv4: ${v4.length ? v4.join(', ') : '(none)'}`);
    }
    for (const at of r.attempts || []) {
      V.push(`*   Trying ${at.family === 6 ? `[${fmtIp6(at.addr)}]` : fmtIp(at.addr)}:${u.port}...`);
      if (!at.ok && at.probe.status === 'local-error' && r.attempts.length > 1) V.push(`* Immediate connect fail for ${fmtAddr(at.addr)}: Network unreachable`);
    }
    if (r.stage !== 'connect') {
      V.push(`* Connected to ${u.host} (${fmtAddr(r.ip)}) port ${u.port}`);
      if (u.scheme === 'https') V.push('* schannel: disabled automatic use of client certificate', '* ALPN: curl offers http/1.1', '* ALPN: server accepted http/1.1');
    }
  }
  const part = { head: [], body: null, err: [], code: 0 };
  const N = [];
  if (r.stage === 'parse') Object.assign(part, { err: ['curl: (3) URL rejected: Malformed input to a URL function'], code: 3 });
  else if (r.stage === 'resolve') Object.assign(part, { err: [`curl: (6) Could not resolve host: ${u.host}`], code: 6 });
  else if (r.stage === 'connect') {
    part.code = r.error.code;
    if (r.error.code === 28) part.err = [curlTimeout(o, u) ?? `curl: (28) Failed to connect to ${u.host} port ${u.port} after 21${String(Math.floor(eng.rand() * 900)).padStart(3, '0')} ms: Timed out`];
    else part.err = [`curl: (7) Failed to connect to ${u.host} port ${u.port} after ${r.error.refused ? 2020 + Math.round(3 * (r.connect?.rttMs || 1)) : 0} ms: Could not connect to server`]; // Windows knocks three times, so a refusal takes two seconds
    if (r.error.refused) N.push({ t: 'note', text: 'trainer: the host answered with a TCP reset: it is reachable, but nothing is listening on that port.' });
    else if (r.error.code === 28) N.push({ t: 'note', text: 'trainer: no answer at all (timeout) usually means a path, routing or filtering problem, not a stopped service.' });
  } else if (r.stage === 'tls') {
    const issue = r.error.problem === 'expired' ? 'SEC_E_CERT_EXPIRED - The received certificate has expired.' :
      r.error.problem === 'untrusted' ? 'SEC_E_UNTRUSTED_ROOT - The certificate chain ends at an untrusted root.' :
        'SEC_E_WRONG_PRINCIPAL (0x80090322) - The target principal name is incorrect.';
    Object.assign(part, { err: ['curl: (60) schannel: SNI or certificate check failed: ' + issue, 'More details here: https://curl.se/docs/sslcerts.html', '', 'curl failed to verify the legitimacy of the server and therefore could not', 'establish a secure connection to it. To learn more about this situation and', 'how to fix it, please visit the webpage mentioned above.'], code: 60 });
  } else if (r.stage === 'http' && !r.status) {
    Object.assign(part, { err: [curlNoAnswer(r, u, true)], code: r.error.code });
    if (r.error.code !== 56) N.push({ t: 'note', text: 'trainer: the connection was made, so the port is open. What listens there is not a web server.' });
  } else {
    const reason = httpReason(r.status);
    if (o.v) V.push(`> ${o.I ? 'HEAD' : 'GET'} ${u.path} HTTP/1.1`, `> Host: ${hostHeader(o, u)}`, `> User-Agent: ${o.A ?? 'curl/8.9.1'}`, '> Accept: */*', '>', `< HTTP/1.1 ${r.status} ${reason}`, '< Server: nginx/1.24.0', `< Content-Type: ${r.type}`, '<');
    if (o.i || o.I) part.head = [`HTTP/1.1 ${r.status} ${reason}`, 'Server: nginx/1.24.0', `Date: ${httpDate(eng)}`, `Content-Type: ${r.type}`, `Content-Length: ${r.body.length}`, 'Connection: keep-alive', ''];
    if (!o.I) part.body = r.body;
  }
  const out = curlOutput(o, r, part);
  const L = [...V, ...out.lines, ...(o.v && part.body !== null ? [`* Connection #0 to host ${u.host} left intact`] : []), ...N];
  if (r.stage === 'resolve' && r.resolve?.rcode === 'NOERROR' && !o['4'] && !o['6']) L.push({ t: 'note', text: `trainer: ${u.host} exists in DNS but has no A record. Windows only asks for the AAAA (IPv6) record when the PC has an IPv6 address other than link-local, and this PC has none.` });
  eng.event({ type: 'http', host: d.id, ...(o.k ? {insecure:true} : {}), ...(r.access ? {access:r.access} : {}), ...(r.board ? {board:r.board} : {}), ...(r.intake ? {intake:r.intake} : {}), url: url.toLowerCase(), hostname: u?.host, ip: r.ip, ok: !!r.ok, status: r.status ?? null, stage: r.stage, code: r.error?.code ?? null, cache: !!r.resolve?.fromCache, ...(r.family === 6 ? { family: 6 } : {}),
    ...(r.board?.audio ? {transcript:!o.I && o.o===undefined && !o.O} : {}),
    ...(r.market ? {market:r.market,bulletin:!o.I && o.o===undefined && !o.O} : {}),
    ...(o['6'] || o['4'] ? { requestedFamily: o['6'] ? 6 : 4 } : {}) });
  return { lines: L, trace: r.connect, code: out.code };
}

function httpDate(eng) {
  const w = wallClock(eng.s.t);
  return `${w.dow.slice(0, 3)}, ${w.day} ${w.mon} ${w.year} ${String(w.hh).padStart(2, '0')}:${String(w.mm).padStart(2, '0')}:${String(w.ss).padStart(2, '0')} GMT`;
}

function arp(eng, d, args) {
  if (!/^[-/]a$/i.test(args[0] || '') && !/^[-/]g$/i.test(args[0] || '')) {
    if (/^[-/]d$/i.test(args[0] || '')) {
      if (!args[1] || args[1] === '*') { flushNeigh(d); return { lines: [] }; }
      const ip = parseIp(args[1]);
      if (ip === null) return { lines: [`ARP: bad argument: ${args[1]}`], code: 1 };
      const k = Object.keys(d.neigh || {}).find(x => d.neigh[x].ip === ip);
      if (!k) return { lines: ['The ARP entry deletion failed: The parameter is incorrect.', ''], code: 1 };
      delete d.neigh[k];
      return { lines: [] };
    }
    return { lines: ['', 'Displays and modifies the IP-to-Physical address translation tables used by', 'address resolution protocol (ARP).', '', 'ARP -a [inet_addr]', 'ARP -d inet_addr'] };
  }
  const a = hostAddr(eng, d);
  if (a.addr === null) return { lines: ['No ARP Entries Found.'] };
  const only = args[1] ? parseIp(args[1]) : null;
  if (only !== null) {
    const n = neighbors(eng, d).find(x => x.ip === only && x.mac);
    if (!n) return { lines: ['No ARP Entries Found.'], code: 1 };
    return { lines: ['', `Interface: ${fmtIp(a.addr)} --- 0x${d.nic === 'wlan0' ? '9' : '7'}`, '  Internet Address      Physical Address      Type', `  ${fmtIp(n.ip).padEnd(22)}${macWindows(n.mac).toLowerCase().padEnd(22)}dynamic`] };
  }
  const L = ['', `Interface: ${fmtIp(a.addr)} --- 0x${d.nic === 'wlan0' ? '9' : '7'}`, '  Internet Address      Physical Address      Type'];
  // the same neighbour table as every other view (learned from traffic; see engine/neighbor.js)
  for (const n of neighbors(eng, d)) {
    if (!n.mac) continue;
    L.push(`  ${fmtIp(n.ip).padEnd(22)}${macWindows(n.mac).toLowerCase().padEnd(22)}dynamic`);
  }
  L.push(`  ${fmtIp(broadcastOf(a.addr, a.len)).padEnd(22)}${'ff-ff-ff-ff-ff-ff'.padEnd(22)}static`, `  ${'224.0.0.22'.padEnd(22)}${'01-00-5e-00-00-16'.padEnd(22)}static`, `  ${'255.255.255.255'.padEnd(22)}${'ff-ff-ff-ff-ff-ff'.padEnd(22)}static`);
  return { lines: L };
}

function routePrint(eng, d, which = 'both') {
  const a = hostAddr(eng, d);
  const L = ['===========================================================================', 'Interface List', `  7...${macWindows(d.ports[d.nic].mac).replace(/-/g, ' ').toLowerCase()} ......${d.nic === 'wlan0' ? 'Intel(R) Wi-Fi 6E AX211 160MHz' : 'Intel(R) Ethernet Connection (17) I219-LM'}`, '  1...........................Software Loopback Interface 1', '===========================================================================', ''];
  if (which !== '6') {
    L.push('IPv4 Route Table', '===========================================================================', 'Active Routes:', 'Network Destination        Netmask          Gateway       Interface  Metric');
    const row = (dst, mask, gw, ifc, m) => L.push(`${dst.padStart(17)}${mask.padStart(17)}${gw.padStart(17)}${ifc.padStart(17)}${String(m).padStart(6)}`);
    if (a.addr !== null && eng.portUp(d.id, d.nic)) {
      if (a.gw !== null && a.gw !== undefined) row('0.0.0.0', '0.0.0.0', fmtIp(a.gw), fmtIp(a.addr), 25);
      row(fmtIp(networkOf(a.addr, a.len)), fmtMask(a.len), 'On-link', fmtIp(a.addr), 281);
      row(fmtIp(a.addr), '255.255.255.255', 'On-link', fmtIp(a.addr), 281);
      row(fmtIp(broadcastOf(a.addr, a.len)), '255.255.255.255', 'On-link', fmtIp(a.addr), 281);
    }
    row('127.0.0.0', '255.0.0.0', 'On-link', '127.0.0.1', 331);
    row('127.0.0.1', '255.255.255.255', 'On-link', '127.0.0.1', 331);
    L.push('===========================================================================', 'Persistent Routes:', '  None');
  }
  if (which !== '4') { if (which === 'both') L.push(''); L.push(...winRoutePrint6(eng, d)); } // ---- ipv6
  if (which !== '6' && a.addr !== null && (a.gw === null || a.gw === undefined)) L.push({ t: 'note', text: 'trainer: no 0.0.0.0 route means no default gateway: anything off-subnet is unreachable.' });
  if (which === '6' && !hostAddr6(eng, d).routers.length) L.push({ t: 'note', text: 'trainer: no ::/0 route: this PC has not heard a Router Advertisement, so it has no IPv6 default router (only on-link and link-local destinations work).' });
  return { lines: L };
}

function displayDns(eng, d) {
  const L = ['', 'Windows IP Configuration', ''];
  const entries = Object.entries(d.dnsCache || {}).filter(([, c]) => c.expires > eng.s.t);
  if (!entries.length) { L.push('Could not display the DNS Resolver Cache.'); return L; }
  for (const [key, c] of entries) {
    const six = c.type === 'AAAA'; // record type 28, 16 bytes of data
    const name = key.replace(/#AAAA$/, '');
    L.push(`    ${name}`, '    ----------------------------------------');
    for (const x of c.addrs || [c.addr]) {
      L.push(`    Record Name . . . . . : ${name}`, `    Record Type . . . . . : ${six ? 28 : 1}`, `    Time To Live  . . . . : ${Math.round(c.expires - eng.s.t)}`,
        `    Data Length . . . . . : ${six ? 16 : 4}`, '    Section . . . . . . . : Answer', `    ${six ? 'AAAA Record . . . . .' : 'A (Host) Record . . .'} : ${six ? fmtIp6(x) : fmtIp(x)}`, '', '');
    }
  }
  return L;
}

// Read the currently associated simulated adapter only. The radio controller
// owns the same signal and rate figures as the packet path.
function wlanInterface(eng, d) {
  if (d.nic !== 'wlan0') return { lines: ['There is no wireless interface on the system.'] };
  const cell = eng.s.wlan, ls = eng.linkStatus(cell?.linkId || 'ap-kiosk');
  const lines = ['', 'There is 1 interface on the system:', '',
    '    Name                   : Wi-Fi', '    Description            : Intel(R) Wi-Fi 6E AX211 160MHz',
    '    Physical address       : ' + macWindows(d.ports[d.nic].mac).replace(/-/g, ':').toLowerCase(),
    '    State                  : ' + (ls.up ? 'connected' : 'disconnected')];
  if (ls.up && cell) {
    const c = cell.config, r = ls.cell;
    lines.push('    SSID                   : ' + c.ssid, '    Band                   : ' + band(c.channel) + ' GHz',
      '    Channel                : ' + c.channel, '    Network type           : Infrastructure',
      '    Radio type             : ' + (c.channel <= 11 ? '802.11n' : '802.11ac'),
      '    Authentication         : WPA2-Personal', '    Cipher                 : CCMP',
      '    Receive rate (Mbps)    : ' + r.phy, '    Transmit rate (Mbps)   : ' + r.phy,
      '    Signal                 : ' + Math.max(0, Math.min(100, (r.rf.down + 100) * 2)) + '%',
      '    RSSI                   : ' + r.rf.down, '    Profile                : ' + c.ssid);
    eng.event({ type: 'wlan-status', host: d.id, revision: cell.revision, channel: c.channel });
  } else if (!ls.up && cell) eng.event({ type: 'wlan-down', host:d.id, revision:cell.revision });
  else if (ls.up) lines.push('    SSID                   : HMN-Guest', remark('training image: detailed radio readings require the lobby controller.'));
  return { lines: [...lines, ''] };
}

// ---- ipv6: netsh interface ipv6 show neighbors | addresses | route (netsh accepts unique abbreviations)
function netsh(eng, d, args) {
  const w = args.map(x => x.toLowerCase());
  if (/^wlan show interfaces?$/.test(w.join(' '))) return wlanInterface(eng, d);
  const is = (t, full, min = 2) => t !== undefined && t.length >= Math.min(min, full.length) && full.startsWith(t);
  if (!(is(w[0], 'interface', 3) || w[0] === 'int') || !(is(w[1], 'ipv6', 4)) || !is(w[2], 'show')) {
    return { lines: ['', 'The following command was not found: ' + args.join(' ') + '.', { t: 'note', text: 'trainer: this image supports "netsh interface ipv6 show neighbors | addresses | route".' }] };
  }
  if (is(w[3], 'neighbors', 3)) return { lines: winNetshNeighbors(eng, d) };
  if (is(w[3], 'addresses', 3)) return { lines: winNetshAddresses(eng, d) };
  if (is(w[3], 'route', 2) || is(w[3], 'routes', 2)) {
    const a = hostAddr6(eng, d);
    const L = ['', 'Publish  Type      Met  Prefix                    Idx  Gateway/Interface Name', '-------  --------  ---  ------------------------  ---  ------------------------'];
    const idx = winIfIndex(d);
    const ifn = d.nic === 'wlan0' ? 'Wi-Fi' : 'Ethernet';
    const row = (type, met, pfx, i, gw) => L.push(`No       ${type.padEnd(8)}  ${String(met).padStart(3)}  ${pfx.padEnd(24)}  ${String(i).padStart(3)}  ${gw}`);
    if (a.enabled && a.linkUp) for (const r of a.routers) row(r.kind === 'static' ? 'Manual' : 'Manual', 256, '::/0', idx, fmtIp6(r.addr));
    row('System', 256, '::1/128', 1, 'Loopback Pseudo-Interface 1');
    if (a.enabled && a.linkUp) {
      for (const p of a.onlink) row('Manual', 256, `${fmtIp6(p.net)}/${p.len}`, idx, ifn);
      for (const x of a.addrs) row('System', 256, `${fmtIp6(x.addr)}/128`, idx, ifn);
      row('System', 256, 'fe80::/64', idx, ifn);
      row('System', 256, `${fmtIp6(a.ll)}/128`, idx, ifn);
      row('System', 256, 'ff00::/8', idx, ifn);
    }
    row('System', 256, 'ff00::/8', 1, 'Loopback Pseudo-Interface 1');
    return { lines: L };
  }
  return { lines: ['', `The following command was not found: ${args.join(' ')}.`] };
}

/** netstat: what the engine knows, which is the simulated services and the connections of the player's own commands. */
function netstat(eng, d, args) {
  const f = args.filter(x => /^[-/]/.test(x)).map(x => x.slice(1).toLowerCase()).join('');
  if (/[^abefinopqrstxy]/.test(f)) return { lines: ['', 'Displays protocol statistics and current TCP/IP network connections.', '', 'NETSTAT [-a] [-b] [-e] [-f] [-i] [-n] [-o] [-p proto] [-r] [-s] [-t] [-x] [-y] [interval]'], code: 1 };
  if (f.includes('r')) return routePrint(eng, d);
  if (/[besxy]/.test(f)) return { lines: [simNote(`netstat -${f} is real, but only the connection list (-a, -n, -o) and the routing table (-r) are simulated.`)] };
  const all = f.includes('a');
  const pid = f.includes('o');
  const L = ['', 'Active Connections', '', `  Proto  Local Address          Foreign Address        State${pid ? '           PID' : ''}`];
  const row = (proto, local, remote, state, id) => L.push(`  ${proto.padEnd(7)}${local.padEnd(23)}${remote.padEnd(23)}${pid ? `${state.padEnd(16)}${id}` : state}`.trimEnd());
  const own = hostAddr(eng, d).addr;
  if (all) {
    for (const [key, svc] of Object.entries(d.services || {})) {
      if (!svc.active) continue;
      for (const l of svc.listen || []) row(l.proto.toUpperCase(), `0.0.0.0:${l.port}`, l.proto === 'udp' ? '*:*' : '0.0.0.0:0', l.proto === 'udp' ? '' : 'LISTENING', /smb|445/.test(`${key}${l.port}`) ? 4 : 1000 + l.port % 977);
    }
  }
  // the side that closes first keeps the connection in TIME_WAIT; curl does, for the Windows default of 2 minutes
  const addr = (ip, port) => (typeof ip === 'string' ? `[${fmtIp6(ip)}]:${port}` : `${fmtIp(ip)}:${port}`);
  for (const c of recentTcp(eng, d, 120)) row('TCP', addr(c.src, c.sport), addr(c.dst, c.dport), 'TIME_WAIT', 0);
  if (own !== null) L.push(simNote('only simulated services and the connections made by your own commands are listed. A real Windows 11 PC also listens on ports such as TCP 135 and 445.'));
  return { lines: L };
}

/** One filter after a pipe: find, findstr, more, sort. */
function winFilter(lines, text) {
  const [first, ...rest] = winCommandWords(text);
  const cmd = (first || '').toLowerCase().replace(/\.exe$/, '');
  const sw = rest.filter(x => /^\/[a-z]/i.test(x) && !/^\/c:/i.test(x)).join('').toLowerCase();
  const has = k => sw.includes(`/${k}`);
  const words = rest.filter(x => !/^\/[a-z]/i.test(x));
  if (cmd === 'more') return { lines };
  if (cmd === 'clip') return { lines: lines.filter(l => typeof l !== 'string') };
  if (cmd === 'sort') return { lines: throughFilter(lines, x => [...x].sort((a, b) => (has('r') ? b.localeCompare(a) : a.localeCompare(b)))) };
  if (cmd !== 'find' && cmd !== 'findstr') return { lines: [`'${first ?? ''}' is not recognized as an internal or external command,`, 'operable program or batch file.'], code: 255 };
  let test;
  if (cmd === 'find') {
    if (!/"[^"]*"/.test(text)) return { lines: ['FIND: Parameter format not correct'], code: 2 };
    const want = words[0] ?? '';
    test = l => (has('i') ? l.toLowerCase().includes(want.toLowerCase()) : l.includes(want));
  } else {
    const phrase = rest.map(x => /^\/c:(.*)$/i.exec(x)?.[1]).filter(x => x !== undefined);
    if (!phrase.length && !words.length) return { lines: ['FINDSTR: Bad command line'], code: 2 };
    const esc = x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // findstr's own patterns: . * ^ $ [class]; words in one string are alternatives, /c: is one literal phrase
    const pats = [...phrase.map(esc), ...(phrase.length ? [] : words[0].split(/\s+/).filter(Boolean).map(w => (has('l') ? esc(w) : w.replace(/[+?{}()|]/g, '\\$&'))))];
    let re;
    try { re = new RegExp(pats.map(x => `(?:${x})`).join('|'), has('i') ? 'i' : ''); } catch { return { lines: ['FINDSTR: Bad command line'], code: 2 }; }
    test = l => re.test(l);
  }
  let n = 0;
  const out = throughFilter(lines, x => {
    const hit = x.map((l, i) => [l, i + 1]).filter(([l]) => test(l) !== has('v'));
    n = hit.length;
    if (cmd === 'find' && has('c')) return [String(n)];
    return hit.map(([l, i]) => (has('n') ? (cmd === 'find' ? `[${i}]${l}` : `${i}:${l}`) : l));
  });
  return { lines: out, code: n ? 0 : 1 };
}

/** One line at the prompt: commands joined by && || &, each with its filters (| find, | findstr, | more). */
export function winExecute(eng, sess, raw) {
  const how = { quotes: '"', escape: '^' };
  return runChain(cut(raw, ['&&', '||', '&'], how), text => {
    const [first, ...filters] = cut(text, ['|'], how);
    let r = winCommand(eng, sess, first.text);
    for (const f of filters) r = { ...r, ...winFilter(r.lines, f.text) };
    return r;
  });
}

function winCommand(eng, sess, line) {
  const d = eng.s.devices[sess.dev];
  if (!line) return { lines: [] };
  const parts = winCommandWords(line);
  if (!parts.length) return { lines: [] };
  const cmd = parts[0].toLowerCase().replace(/\.exe$/, '');
  const args = parts.slice(1);
  const a1 = (args[0] || '').toLowerCase().replace(/^-/, '/');
  switch (cmd) {
    case 'help': case '?': return { lines: HELP };
    case 'echo': return { lines: [args.length ? line.replace(/^\S+\s/, '') : 'ECHO is on.'] };
    case 'cls': case 'clear': return { lines: [], clear: true };
    case 'hostname': return { lines: [d.hostname] };
    case 'whoami': return { lines: [sess.user ? `${d.hostname.toLowerCase()}\\${sess.user}` : `clinic\\operator`] };
    // ---- ospf (Act II): OpenSSH client (built into Windows 11); `exit` ends a session opened over SSH
    case 'ssh': {
      const a = parseOpenSsh(args, 'operator');
      if (a.usage || a.error) return { lines: [...(a.error ? [a.error] : []), ...OPENSSH_USAGE] };
      const r = sshConnect(eng, d, { user: a.user, host: a.host, port: a.port, client: 'openssh' });
      return { lines: r.lines, ...(r.ok ? { sshOpen: r.open } : {}) };
    }
    case 'exit':
      if (sess.user) return { lines: [], logout: true };
      return { lines: [{ t: 'note', sim: true, text: 'simulator: "exit" would close this Command Prompt window. Close the console with Esc or ×.' }] };
    case 'getmac': return { lines: ['', 'Physical Address    Transport Name', '=================== ==========================================================', `${macWindows(d.ports[d.nic].mac)}   \\Device\\Tcpip_{4D36E972-E325-11CE-BFC1-08002BE10318}`] };
    case 'ipconfig': {
      // ---- ipv6: note when the player has looked at a global (SLAAC or static) IPv6 address
      const seen6 = () => { if (hostAddr6(eng, d).addrs.length && eng.portUp(d.id, d.nic)) eng.event({ type: 'ipconfig6', host: d.id }); };
      if (!a1) { const L = ipconfig(eng, d, false); seen6(); return { lines: L }; }
      if (a1 === '/all') { eng.event({ type: 'ipconfig', host: d.id }); const L = ipconfig(eng, d, true); seen6(); return { lines: L }; }
      if (a1 === '/flushdns') { d.dnsCache = {}; eng.event({ type: 'flushdns', host: d.id }); return { lines: ['', 'Windows IP Configuration', '', 'Successfully flushed the DNS Resolver Cache.'] }; }
      if (a1 === '/displaydns') return { lines: displayDns(eng, d) };
      if (a1 === '/release') {
        if (!eng.portUp(d.id, d.nic)) return { lines: ['', 'Windows IP Configuration', '', `No operation can be performed on ${adapterName(d)} while it has its media disconnected.`] };
        if (!d.ipcfg.dhcp) return { lines: ['', 'Windows IP Configuration', '', `The operation failed as no adapter is in the state permissible for`, 'this operation.'] };
        dhcpRelease(eng, d);
        eng.mutated(`${d.hostname}: ipconfig /release`, 'player');
        return { lines: [...ipconfig(eng, d, false)] };
      }
      if (a1 === '/renew') {
        if (!eng.portUp(d.id, d.nic)) return { lines: ['', 'Windows IP Configuration', '', `No operation can be performed on ${adapterName(d)} while it has its media disconnected.`] };
        if (!d.ipcfg.dhcp) return { lines: ['', 'Windows IP Configuration', '', 'The operation failed as no adapter is in the state permissible for', 'this operation.'] };
        // With a lease, Windows renews it: a REQUEST unicast to the server that issued it, from the leased address
        // (broadcast only once past T2). Without one (APIPA, after /release) it runs DORA.
        const mode = !d.lease ? 'discover' : eng.s.t >= leaseTimes(d.lease).t2 ? 'rebind' : 'renew';
        const res = dhcpClient(eng, d, { mode, watchOffers:!!eng.s.mirror });
        applyDhcpResult(eng, d, res);
        eng.mutated(`${d.hostname}: ipconfig /renew`, 'player');
        eng.event({ type: 'dhcp', host: d.id, ok: res.ok, rogue: !!res.rogue, addr: res.lease?.addr ?? null, via: res.via,
          server: res.lease?.server ?? null, mode: res.mode, ...(eng.s.serviceLesson ? { frames: res.frames } : {}),
          ...(res.arrivals ? {arrivals:res.arrivals,xid:res.xid} : {}) });
        const L = [];
        if (!res.ok) {
          L.push('', 'Windows IP Configuration', '', `An error occurred while renewing interface ${adapterName(d)} : unable to contact your DHCP server. Request has timed out.`);
          for (const n of res.notes || []) L.push({ t: 'note', text: `trainer: ${n}` });
          if (res.keepLease && d.lease) L.push({ t: 'note', text: `trainer: the lease on ${fmtIp(d.lease.addr)} has not expired, so Windows keeps using it. "ipconfig /release" then "ipconfig /renew" starts over with a broadcast DISCOVER.` });
          else if (!res.notes?.length) L.push({ t: 'note', text: 'trainer: the DHCP broadcast reached no working DHCP server or relay on this segment.' });
          return { lines: L, frames: res.frames };
        }
        L.push(...ipconfig(eng, d, false));
        if (res.rogue) L.push({ t: 'note', text: 'trainer: this lease did not come from CORE-SRV. Check "DHCP Server" in ipconfig /all.' });
        return { lines: L, frames: res.frames };
      }
      // ---- ipv6: DHCPv6 is not used here (SLAAC, no M/O flags in the RAs)
      if (a1 === '/renew6' || a1 === '/release6') return { lines: ['', 'Windows IP Configuration', '', remark('training image: this network assigns IPv6 addresses with SLAAC from router advertisements, not DHCPv6, so ipconfig /renew6 and /release6 are not simulated. To pick up a new prefix, wait for the next router advertisement or reconnect the adapter.')] };
      if (a1 === '/registerdns') return { lines: [simNote('ipconfig /registerdns is real, but dynamic DNS registration is not simulated.')] };
      if (a1 === '/?') return { lines: ['', 'USAGE:', '    ipconfig [/allcompartments] [/? | /all | /renew | /release | /flushdns | /displaydns]'] };
      return { lines: ['', 'Error: unrecognized or incomplete command line.', '', 'USAGE:', '    ipconfig [/allcompartments] [/? | /all | /renew | /release | /flushdns | /displaydns]'], code: 1 };
    }
    case 'ping': return ping(eng, d, args);
    case 'tracert': return tracert(eng, d, args);
    case 'pathping': return pathping(eng, d, args);
    case 'nslookup': return nslookup(eng, d, args);
    case 'curl': return curl(eng, d, args);
    case 'arp': return arp(eng, d, args);
    case 'route': {
      const w = args.map(x => x.toLowerCase());
      if (w.includes('print')) return routePrint(eng, d, w.includes('-6') ? '6' : w.includes('-4') ? '4' : 'both');
      if (['add', 'delete', 'change'].some(x => w.includes(x))) return { lines: [simNote('"route add", "delete" and "change" are real, but this PC takes its routes from DHCP and Router Advertisements only.')] };
      return { lines: ['', 'Manipulates network routing tables.', '', 'ROUTE [-f] [-p] [-4|-6] command [destination]', '                  [MASK netmask]  [gateway] [METRIC metric]  [IF interface]', '', 'route print [-4 | -6] shows the routing tables.'], code: 1 };
    }
    case 'netstat': return netstat(eng, d, args);
    case 'netsh': return netsh(eng, d, args); // ---- ipv6
    case 'traceroute': return { lines: [`'traceroute' is not recognized as an internal or external command,`, 'operable program or batch file.', { t: 'note', text: 'trainer: on Windows the command is tracert.' }] };
    case 'ifconfig': case 'ip': return { lines: [`'${cmd}' is not recognized as an internal or external command,`, 'operable program or batch file.', { t: 'note', text: 'trainer: on Windows use ipconfig (or ipconfig /all).' }] };
    case 'dig': return { lines: [`'dig' is not recognized as an internal or external command,`, 'operable program or batch file.', { t: 'note', text: 'trainer: Windows ships nslookup; dig is a Linux/BIND tool.' }] };
    default:
      if (WIN_REAL.has(cmd)) return { lines: [{ t: 'note', sim: true, text: `simulator: "${parts[0]}" is a real Windows command that SignalZero does not simulate. Type help for the commands this image supports.` }] };
      return { lines: [`'${parts[0]}' is not recognized as an internal or external command,`, 'operable program or batch file.'] };
  }
}

// Built into a default Windows 11 install but not modelled here (telnet and tftp are optional features, so a
// default install really does answer "not recognized" for them).
const WIN_REAL = new Set(['nbtstat', 'systeminfo', 'tasklist', 'taskkill', 'net', 'powershell', 'nltest', 'ftp', 'certutil', 'sc', 'wmic', 'msinfo32', 'ncpa.cpl', 'control', 'dir', 'cd', 'type', 'ver', 'set', 'query', 'quser', 'gpupdate', 'gpresult', 'notepad', 'explorer', 'start', 'schtasks', 'reg', 'shutdown', 'pwsh', 'winget', 'where', 'more', 'find', 'findstr', 'sort']);

export const WIN_COMMANDS = ['ipconfig', 'ipconfig /all', 'ipconfig /renew', 'ipconfig /release', 'ipconfig /flushdns', 'ipconfig /displaydns', 'ping', 'tracert', 'pathping', 'nslookup', 'curl', 'arp -a', 'route print', 'hostname', 'getmac', 'cls', 'help', 'netsh wlan show interfaces', 'netsh interface ipv6 show neighbors', 'netsh interface ipv6 show addresses', 'route print -6', 'ssh'];
