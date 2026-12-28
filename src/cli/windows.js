// Windows 11 command prompt subset. Output formats follow cmd.exe / curl.exe conventions closely.
// Lines that are objects { t: 'note', text } are trainer annotations, rendered differently from device output.
import { fmtIp, fmtMask, parseIp, networkOf, broadcastOf, isApipa } from '../engine/ipv4.js';
import { macWindows } from '../engine/model.js';
import { band } from '../engine/wireless.js';
import { carriesVPN, innerMtu } from '../engine/vpn.js';
import { hostAddr } from '../engine/routing.js';
import { dhcpClient, applyDhcpResult, dhcpRelease, resolveName, queryDns, reverseName, lastAsked, parseUrl, leaseTimes, resolveName6, lookupHost, asksAaaa, ownAddresses } from '../engine/services.js';
import { wallClock } from '../engine/engine.js';
import { cut, winCommandWords, winOptions, throughFilter, runChain, recentTcp, remark } from './shell.js';
import { curlRun, curlOutput, curlTimeout, curlNoAnswer, curlVersion, hostHeader, httpHeaders, httpReason } from './curl.js';
// ---- ipv6
import { fmtIp6, parseIp6, parseIp6Zone, fmtAddr, isLinkLocal6, LOOPBACK6 } from '../engine/ipv6.js';
import { hostAddr6, hostV6Enabled } from '../engine/net6.js';
import { winIpconfig6, winRoutePrint6, winNetshNeighbors, winNetshAddresses, winIfIndex } from './host6.js';
import { neighbors, flushNeigh } from '../engine/neighbor.js';
import { sshConnect, parseOpenSsh, sshVersion } from './ssh.js'; // ---- ospf (Act II)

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
  '  tracert [-4|-6] [-d] [-h hops] <host>     pathping [-4|-6] [-q queries] <host>',
  '  nslookup [-type=A|AAAA|NS|SOA|MX|TXT|PTR] <name or address> [server]',
  '  curl [-4|-6] [-v] [-i] [-I] [-k] [-s] [-o file] [-w format] [-m seconds] <url>',
  '  arp -a     route print [-4|-6]     netstat -ano     hostname     getmac     cls',
  '  netsh interface ipv6 show neighbors | addresses | route',
  '  netsh wlan show interfaces',
  '  ssh user@host                   (OpenSSH client)',
  '  Filters and chains:  ipconfig /all | findstr DNS     ipconfig /release && ipconfig /renew',
];

// Without a DNS server, Windows with IPv6 falls back to three site-local addresses that were once reserved for this.
const NO_DNS = [1, 2, 3].map(n => `fec0:0:0:ffff::${n}`);
const NO_DNS_NOTE = 'trainer: the fec0 addresses are placeholders. Windows shows them when it has no DNS server.';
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

const IPCONFIG_USAGE = ['USAGE:', '    ipconfig [/allcompartments] [/? | /all | ', ...['/renew [adapter] | /release [adapter] |', '/renew6 [adapter] | /release6 [adapter] |', '/flushdns | /displaydns | /registerdns |', '/showclassid adapter |', '/setclassid adapter [classid] |', '/showclassid6 adapter |', '/setclassid6 adapter [classid] ]'].map(x => ' '.repeat(33) + x),
  '', 'where', '    adapter             Connection name ', '                       (wildcard characters * and ? allowed, see examples)'];
/** A pattern with * and ?, the way Windows tools take it, as a test for a whole text. */
function wildcard(pattern) {
  const re = new RegExp(`^${pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.')}$`, 'i');
  return text => re.test(text);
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
    const shown = dns.length ? dns.map(fmtIp) : hostV6Enabled(d) ? NO_DNS.map(x => `${x}%1`) : [''];
    L.push(`${dots('DNS Servers')}${shown[0]}`, ...shown.slice(1).map(x => `${' '.repeat(39)}${x}`), `${dots('NetBIOS over Tcpip.')}Enabled`);
    if (/^fec0/.test(shown[0])) L.push({ t: 'note', text: NO_DNS_NOTE });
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
  const own = ownAddresses(eng, d, target);
  if (own) {
    const v6 = fam !== 4 && !!own.v6;
    return fam === 6 && !v6 ? { res: { ok: false, error: 'family' } } : { v6, res: { ok: true, addr: v6 ? own.v6 : own.v4, ...(v6 && isLinkLocal6(own.v6) ? { zone: String(winIfIndex(d)) } : {}), name: d.hostname } };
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

/** "/?" asks for help: the usage, without an error line. */
const asksHelp = args => /^[-/]\?$/.test(args[0] ?? '');
const shortHelp = simNote('the real help also explains each option.');

const PING_USAGE = ['Usage: ping [-t] [-a] [-n count] [-l size] [-f] [-i TTL] [-v TOS]', '            [-r count] [-s count] [[-j host-list] | [-k host-list]]', '            [-w timeout] [-R] [-S srcaddr] [-c compartment] [-p]', '            [-4] [-6] target_name'];
const PING_MAX = 50; // more echoes than anyone reads
const MTU = 1500;

function ping(eng, d, args) {
  if (asksHelp(args)) return { lines: ['', ...PING_USAGE, shortHelp], code: 0 };
  const { opt, rest, bad, missing } = winOptions(args, { takes: 'nliwvrsSjkc', flags: 'taf46Rp' });
  if (bad) return { lines: [`Bad option ${bad}.`, '', ...PING_USAGE], code: 1 };
  if (missing) return { lines: [`Value must be supplied for option ${missing}.`, '', ...PING_USAGE], code: 1 };
  for (const [k, min, max] of [['n', 1, 4294967295], ['l', 0, 65500], ['i', 1, 255], ['w', 0, 4294967295]]) {
    if (opt[k] !== undefined && !(/^\d+$/.test(opt[k]) && Number(opt[k]) >= min && Number(opt[k]) <= max)) return { lines: [`Bad value for option -${k}, valid range is from ${min} to ${max}.`], code: 1 };
  }
  const target = rest[0];
  if (!target) return { lines: ['', ...PING_USAGE], code: 1 };
  if (rest.length > 1) return { lines: [`Bad parameter ${rest[1]}.`, { t: 'note', text: 'trainer: nothing was sent. ping takes one target and no port, because ICMP has no ports. To test a TCP port, use curl.' }], code: 1 };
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
  if (rtts.length) L.push('Approximate round trip times in milli-seconds:', `    Minimum = ${Math.min(...rtts)}ms, Maximum = ${Math.max(...rtts)}ms, Average = ${Math.floor(rtts.reduce((a, b) => a + b, 0) / rtts.length)}ms`);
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

/** ping refuses a second target; what tracert and pathping really print is not known, so the game says what was left out. */
const surplusWord = (tool, rest) => (rest.length > 1 ? [{ t: 'note', text: `trainer: only ${rest[0]} was traced, "${rest.slice(1).join(' ')}" was not used. ${tool} takes one target and no port, because it sends ICMP. To test a TCP port, use curl.` }] : []);

function tracert(eng, d, args) {
  const USAGE = ['Usage: tracert [-d] [-h maximum_hops] [-j host-list] [-w timeout]', '               [-R] [-S srcaddr] [-4] [-6] target_name'];
  if (asksHelp(args)) return { lines: ['', ...USAGE, shortHelp], code: 0 };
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
  const F = a => (typeof a === 'string' ? `${fmtIp6(a)}${res.zone && isLinkLocal6(a) ? `%${res.zone}` : ''}` : fmtIp(a));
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
  L.push('', 'Trace complete.', ...idleOptions('tracert', opt, 'jSR'), ...surplusWord('tracert', rest));
  eng.event({ type: 'trace', host: d.id, target, ip, ok: reached, ...(/unreachable$/.test(last?.kind) ? { stop: last.kind } : {}), ...(v6 ? { family: 6 } : {}) });
  return { lines: L, trace: last, code: 0 };
}

function pathping(eng, d, args) {
  const USAGE = ['Usage: pathping [-g host-list] [-h maximum_hops] [-i address] [-n]', '                [-p period] [-q num_queries] [-w timeout]', '                [-4] [-6] target_name'];
  if (asksHelp(args)) return { lines: ['', ...USAGE, shortHelp], code: 0 };
  const { opt, rest, bad, missing } = winOptions(args, { takes: 'ghipqw', flags: 'n46' });
  if (bad || missing) return { lines: [bad ? `${bad} is not a valid command option.` : `A value must be supplied for option ${missing}.`, '', ...USAGE], code: 1 };
  const target = rest[0];
  if (!target) return { lines: ['', ...USAGE], code: 1 };
  const { v6, res } = pickTarget(eng, d, target, opt['6'] ? 6 : opt['4'] ? 4 : null);
  if (!res.ok) return { lines: [`Unable to resolve target system name ${target}.`], code: 1 };
  const F = a => (typeof a === 'string' ? `${fmtIp6(a)}${res.zone && isLinkLocal6(a) ? `%${res.zone}` : ''}` : fmtIp(a));
  const max = Math.max(1, Math.min(30, Number(opt.h) || 30));
  const queries = Math.max(1, Math.min(255, Number(opt.q) || 100));
  const period = Math.max(1, Number(opt.p) || 250);
  const ip = res.addr;
  const hops = [];
  let refused = null; // a router that answered "unreachable" instead of passing the packet on
  let r, from = null; // from: the source address, read at the first hop, before a router can translate it
  for (let ttl = 1; ttl <= max; ttl++) {
    r = eng.probe({ from: d.id, dst: ip, proto: 'icmp', ttl, record: true });
    from ??= r.fwd?.pkt.src ?? null;
    if (r.status !== 'ok') { hops.push(null); break; }
    if (/unreachable/.test(r.kind)) { refused = r; break; }
    hops.push(r);
    if (r.kind !== 'ttl-exceeded') break;
  }
  const self = from === null ? d.hostname : opt.n ? F(from) : `${d.hostname} [${F(from)}]`;
  const L = ['', ...traceHead(res, F(ip), max), `  0  ${self}`];
  hops.forEach((h, i) => L.push(h ? `  ${i + 1}  ${F(h.responderIp)}` : `  ${i + 1}     *        *        *`));
  if (refused) L.push(`  ${hops.length + 1}  ${F(refused.responderIp)}  reports: Destination ${/^(net|scope)-/.test(refused.kind) ? 'net' : 'host'} unreachable.`);
  const cell = pct => `${String(Math.round((pct * queries) / 100)).padStart(3)}/${String(queries).padStart(4)} =${String(pct).padStart(3)}%`;
  L.push('', `Computing statistics for ${Math.max(1, Math.round((hops.length * queries * period) / 1000))} seconds...`, '            Source to Here   This Node/Link', 'Hop  RTT    Lost/Sent = Pct  Lost/Sent = Pct  Address', `  0                                           ${self}`);
  let prevLoss = 0;
  hops.forEach((h, i) => {
    if (!h) { L.push(`  ${i + 1}  ---     ${cell(100)}   ${cell(100)}  *`); return; }
    const loss = Math.round((1 - (h.pass ?? 1)) * 100);
    const link = Math.max(0, loss - prevLoss);
    L.push(`${' '.repeat(30)}${cell(link)}   |`);
    L.push(`${String(i + 1).padStart(3)}${String(Math.round(h.rttMs + (h.jitter || 0))).padStart(5)}ms   ${cell(loss)}   ${cell(0)}  ${F(h.responderIp)}`);
    prevLoss = loss;
  });
  L.push('', 'Trace complete.', ...idleOptions('pathping', opt, 'gi'), ...surplusWord('pathping', rest));
  // the result counts for the target only if the target itself answered
  const end = hops[hops.length - 1];
  const reached = !!end && end.kind === 'reply';
  eng.event({ type: 'pathping', host: d.id, target, ip, ok: reached,
    links: reached ? end.fwd.hops.filter(h=>h.kind==='l2').map(h=>h.link) : [],
    loss: reached ? Math.round((1 - (end.pass ?? 1)) * 100) : 100, ...(v6 ? { family: 6 } : {}) });
  return { lines: L, trace: r, code: 0 };
}

function refusedNote(r) {
  return `trainer: ${(r.tried || []).map(x => fmtAddr(x.ip)).join(', ')} answered with ICMP port unreachable: the server is up but nothing listens on UDP 53 (service down, not path down).`;
}

const NS_TYPES = ['A', 'AAAA', 'ANY', 'CNAME', 'MX', 'NS', 'PTR', 'SOA', 'TXT'];
// record types that nslookup knows and this network has no use for
const NS_OTHER = ['GID', 'HINFO', 'MB', 'MG', 'MINFO', 'MR', 'SRV', 'UID', 'UINFO', 'WKS'];
const NS_USAGE = ['Usage:', '   nslookup [-opt ...]             # interactive mode using default server', "   nslookup [-opt ...] - server    # interactive mode using 'server'", "   nslookup [-opt ...] host        # just look up 'host' using default server", "   nslookup [-opt ...] host server # just look up 'host' using 'server'"];
const NS_LATE = ['DNS request timed out.', '    timeout was 2 seconds.'];
/** A span of seconds in every unit that is not zero: 2466 -> "41 mins 6 secs". */
const span = s => [['day', Math.floor(s / 86400)], ['hour', Math.floor(s / 3600) % 24], ['min', Math.floor(s / 60) % 60], ['sec', s % 60]].filter(([u, n]) => n || (u === 'sec' && s === 0)).map(([u, n]) => `${n} ${u}${n === 1 ? '' : 's'}`).join(' ');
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
  // -type=... asks for one record type.
  if (asksHelp(args0)) return { lines: NS_USAGE, code: 0 };
  const opts = args0.filter(x => /^-./.test(x));
  const args = args0.filter(x => !/^-./.test(x));
  const asked = opts.map(o => /^-(?:type|ty|q|query|querytype|qt)=(\S+)$/i.exec(o)?.[1]).find(Boolean) || '';
  const qt = { 'A+AAAA': '', ALL: 'ANY' }[asked.toUpperCase()] ?? asked.toUpperCase();
  if (NS_OTHER.includes(qt)) return { lines: [simNote(`nslookup knows the type ${qt}, but no name here has such a record. This one answers ${NS_TYPES.join(', ')}.`)] };
  if (qt && !NS_TYPES.includes(qt)) return { lines: [`unknown query type: ${asked}`, simNote(`this nslookup answers ${NS_TYPES.join(', ')}.`)] };
  const name = args[0] === '-' ? '' : args[0]; // "nslookup - server" is the interactive mode with that server
  const a = hostAddr(eng, d);
  let srv = (a.dns || [])[0];
  let label = 'UnKnown'; // the name of the server: nobody published reverse names here, so only one given by name has it
  if (args[1]) {
    srv = parseIp(args[1]) ?? parseIp6(args[1]) ?? null;
    if (srv === null) {
      const look = lookupHost(eng, d, args[1], {});
      if (!look.ok) return { lines: [simNote(`the address of the DNS server "${args[1]}" could not be found, so nothing was asked. The real nslookup says so in its own words.`)], trace: look.r4 ? lastAsked(look.r4) : null, code: 1 };
      srv = look.order[0].addr;
      label = (look.r4?.answers || []).filter(x => x.type === 'CNAME').pop()?.target ?? look.qname;
    }
  }
  const late = n => Array(n).fill(NS_LATE).flat();
  const repeats = a.domain ? 4 : 2; // with a DNS suffix: the name with it and without it, each for A and AAAA
  if (srv === undefined) {
    if (!hostV6Enabled(d) || !eng.portUp(d.id, d.nic)) return { lines: ['*** Default servers are not available', 'Server:  UnKnown', 'Address:  127.0.0.1', '', ...(name ? [`*** UnKnown can't find ${name}: No response from server`] : [{ t: 'note', text: 'trainer: this PC has no DNS server.' }])], code: 1 };
    const L = [...NS_LATE, `${name ? 'Server' : 'Default Server'}:  UnKnown`, `Address:  ${NO_DNS[0]}`, ''];
    if (!name) return { lines: [...L, '> ', { t: 'note', text: NO_DNS_NOTE }] };
    eng.event({ type: 'dns', host: d.id, name, ok: false, error: 'timeout' });
    return { lines: [...L, ...late(repeats), '*** Request to UnKnown timed-out', { t: 'note', text: NO_DNS_NOTE }] };
  }
  if (!name) return { lines: [`Default Server:  ${label}`, `Address:  ${fmtAddr(srv)}`, '', '> ', { t: 'note', text: 'trainer: interactive nslookup is not supported here; use "nslookup <name> [server]".' }] };
  // an address asked for A or PTR (or without a type) is a reverse lookup: the PTR record of its in-addr.arpa name
  const addr = parseIp(name) ?? parseIp6(name);
  const reverse = addr !== null && addr !== undefined && ['', 'A', 'AAAA', 'PTR'].includes(qt);
  const only6 = !reverse && qt === 'AAAA';
  const one = reverse ? 'PTR' : ['', 'A', 'AAAA'].includes(qt) ? null : qt;
  const r = one ? queryDns(eng, d, reverse ? reverseName(addr) : name, one, { server: srv, suffix: !reverse }) : only6 ? resolveName6(eng, d, name, { server: srv }) : resolveName(eng, d, name, { server: srv });
  const L = [];
  const trace = lastAsked(r);
  if (r.error === 'timeout') {
    // the first wait is for the name of a server that was given by its address
    L.push(...(label === 'UnKnown' ? NS_LATE : []), `Server:  ${label}`, `Address:  ${fmtAddr(srv)}`, '', ...late(repeats), `*** Request to ${label} timed-out`);
    eng.event({ type: 'dns', host: d.id, name, ok: false, error: 'timeout' });
    return { lines: L, trace };
  }
  L.push(`Server:  ${label}`, `Address:  ${fmtAddr(srv)}`, '');
  if (r.error === 'refused') {
    L.push(`*** ${label} can't find ${name}: No response from server`, { t: 'note', text: refusedNote(r) });
    eng.event({ type: 'dns', host: d.id, name, ok: false, error: 'refused' });
    return { lines: L, trace };
  }
  const noRecord = type => simNote(`${name} exists, but has no ${type} record. The real nslookup says so in its own words.`);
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
    } else if (no) L.push(`*** ${label} can't find ${name}: ${no}`);
    else if (r.authority) L.push(...nsRecord(r.authority), ''); // the name exists without this type: the zone's SOA is all there is to show
    else L.push(noRecord(one));
    if (reverse && r.rcode === 'NXDOMAIN') L.push({ t: 'note', text: `trainer: this was a reverse lookup (the PTR record of ${reverseName(addr)}). Nobody published reverse names for this network. That is common, and no fault: it says nothing about whether ${name} works.` });
    eng.event({ type: 'dns', host: d.id, name, server: srv, ok: !!r.ok, rcode: r.rcode, aa: r.aa, qtype: one, addrs6: [] });
    return { lines: L, trace };
  }
  // the AAAA query that accompanies the A query (only once a server answered)
  const r6 = !only6 && !qt && (r.ok || r.rcode === 'NOERROR') ? resolveName6(eng, d, name, { server: srv }) : null;
  const v6 = only6 ? (r.ok ? r.addrs : []) : r6?.ok ? r6.addrs : [];
  if (r.ok || v6.length) {
    const src = r.ok ? r : r6;
    if (!src.aa) L.push('Non-authoritative answer:');
    const cn = (src.answers || []).filter(x => x.type === 'CNAME');
    const all = [...v6.map(fmtIp6), ...(r.ok && !only6 ? r.addrs.map(fmtIp) : [])];
    L.push(`Name:    ${cn.length ? cn[cn.length - 1].target : src.qname}`);
    if (all.length > 1) L.push(`Addresses:  ${all[0]}`, ...all.slice(1).map(x => `          ${x}`));
    else L.push(`Address:  ${all[0]}`);
    if (cn.length) L.push(`Aliases:  ${cn[0].name}`);
    L.push('');
  } else if (no) L.push(`*** ${label} can't find ${name}: ${no}`);
  else if (only6) L.push(`*** No IPv6 address (AAAA) records available for ${name}`, '');
  else if (qt === 'A') L.push(noRecord('A'));
  else if (r.rcode === 'NOERROR') L.push(`Name:    ${r.qname}`, ''); // the name exists but has neither A nor AAAA
  else L.push(`*** ${label} can't find ${name}: No response from server`);
  L.push({ t: 'note', text: 'trainer: nslookup asks the DNS server directly and bypasses this PC\'s resolver cache (ping/curl use the cache).' });
  eng.event({ type: 'dns', host: d.id, name, server: srv, ok: !!r.ok || v6.length > 0, addr: r.addr, rcode: r.rcode, aa: r.aa, ...(qt ? { qtype: qt } : {}), ...(v6.length || qt ? { addrs6: v6 } : {}) });
  return { lines: L, trace };
}

function curl(eng, d, args) {
  const run = curlRun(eng, d, args);
  if (run.usage) return { lines: run.usage, code: run.code };
  const { o, url, r } = run;
  const u = parseUrl(url);
  const V = []; // -v: what curl says about the connection
  const giveUp = r.stage === 'connect' && r.error.code === 28 ? curlTimeout(o, u) : null;
  if (o.v && r.ip !== undefined) {
    // ---- ipv6: curl's resolver summary and Happy Eyeballs attempts (lib/hostip.c, lib/cf-socket.c)
    const look = r.lookup;
    if (!look?.literal) V.push(`* Host ${u.typed}:${u.port} was resolved.`, `* IPv6: ${look.v6.length ? look.v6.map(fmtIp6).join(', ') : '(none)'}`, `* IPv4: ${look.v4.length ? look.v4.map(fmtIp).join(', ') : '(none)'}`);
    // The other family starts 200 ms after the first one. A failure takes seconds, so it is reported after that start,
    // and not at all when the other family connects meanwhile.
    const late = [];
    (r.attempts || []).forEach((at, i, all) => {
      V.push(`*   Trying ${at.family === 6 ? `[${fmtIp6(at.addr)}]` : fmtIp(at.addr)}:${u.port}...`);
      if (at.ok) return;
      const p = at.probe;
      if (p.status === 'local-error' && !['arp-fail', 'nd-fail'].includes(p.reason)) { V.push(`* Immediate connect fail for ${fmtAddr(at.addr)}: Network unreachable`); return; }
      if (!giveUp) late.push(`* connect to ${fmtAddr(at.addr)} port ${u.port} from ${at.family === 6 ? '::' : '0.0.0.0'} port ${at.sport} failed: ${p.kind === 'rst' ? 'Connection refused' : 'Timed out'}`);
      if (!all[i + 1] || all[i + 1].family === at.family) V.push(...late.splice(0));
    });
    if (r.stage !== 'connect') {
      V.push(`* Connected to ${u.typed} (${fmtAddr(r.ip)}) port ${u.port}`);
      if (u.scheme === 'https') V.push('* schannel: disabled automatic use of client certificate', '* ALPN: curl offers http/1.1');
      if (u.scheme === 'https' && r.status) V.push('* ALPN: server accepted http/1.1');
    }
  }
  const ask = () => { if (o.v) V.push(`> ${o.I ? 'HEAD' : 'GET'} ${u.path} HTTP/1.1`, `> Host: ${hostHeader(o, u)}`, `> User-Agent: ${o.A ?? `curl/${curlVersion(d)}`}`, '> Accept: */*', '>', '* Request completely sent off'); };
  const part = { head: [], body: null, err: [], code: 0 };
  const N = [];
  if (r.stage === 'parse') Object.assign(part, { err: ['curl: (3) URL rejected: Malformed input to a URL function'], code: 3 });
  else if (r.stage === 'resolve') Object.assign(part, { err: [`curl: (6) Could not resolve host: ${u.typed}`], code: 6 });
  else if (r.stage === 'connect') {
    part.code = r.error.code;
    // Windows gives up after 21 seconds, and knocks three times before it accepts a refusal, which takes two
    const ms = r.error.code === 28 ? `21${String(Math.floor(eng.rand() * 900)).padStart(3, '0')}` : r.error.refused ? 2020 + Math.round(3 * (r.connect?.rttMs || 1)) : 0;
    part.err = [giveUp ?? `curl: (${part.code}) Failed to connect to ${u.typed} port ${u.port} after ${ms} ms: Could not connect to server`];
    if (r.error.refused) N.push({ t: 'note', text: 'trainer: the host answered with a TCP reset: it is reachable, but nothing is listening on that port.' });
    else if (['arp-fail', 'nd-fail'].includes(r.connect?.reason)) N.push({ t: 'note', text: `trainer: no answer at all (timeout): nobody on the local network answered the ${r.connect.reason === 'arp-fail' ? 'ARP request' : 'neighbor solicitation'} for ${fmtAddr(r.connect.fwd.nh ?? r.ip)}.` });
    else if (r.error.unreachable) N.push({ t: 'note', text: `trainer: ${fmtAddr(r.connect.responderIp)} reported "${r.error.unreachable.replace('-', ' ')}", but Windows keeps trying until its time is up.` });
    else if (r.error.code === 28) N.push({ t: 'note', text: 'trainer: no answer at all (timeout) usually means a path, routing or filtering problem, not a stopped service.' });
  } else if (r.stage === 'tls') {
    const issue = r.error.problem === 'expired' ? 'SEC_E_CERT_EXPIRED - The received certificate has expired.' :
      r.error.problem === 'untrusted' ? 'SEC_E_UNTRUSTED_ROOT - The certificate chain ends at an untrusted root.' :
        'SEC_E_WRONG_PRINCIPAL (0x80090322) - The target principal name is incorrect.';
    Object.assign(part, { err: ['curl: (60) schannel: SNI or certificate check failed: ' + issue, 'More details here: https://curl.se/docs/sslcerts.html', '', 'curl failed to verify the legitimacy of the server and therefore could not', 'establish a secure connection to it. To learn more about this situation and', 'how to fix it, please visit the webpage mentioned above.'], code: 60 });
  } else if (r.stage === 'http' && !r.status) {
    if (u.scheme === 'http') ask();
    Object.assign(part, { err: [curlNoAnswer(r, u, true)], code: r.error.code });
    if (r.error.talks === 'http') N.push({ t: 'note', text: `trainer: the connection was made, but the web server on port ${u.port} speaks plain HTTP, not TLS. Use http:// for this port.` });
    else if (r.error.code !== 56) N.push({ t: 'note', text: 'trainer: the connection was made, so the port is open. What listens there is not a web server.' });
  } else {
    const head = [`HTTP/1.1 ${r.status} ${httpReason(r.status)}`, ...httpHeaders(r, eng.s.t), ''];
    ask();
    if (o.v) V.push(...head.map(h => `< ${h}`.trimEnd()));
    if (o.i || o.I) part.head = head;
    if (!o.I) part.body = r.body;
    if (r.status === 400) N.push({ t: 'note', text: `trainer: port ${u.port} of this server expects TLS. Use https:// for it.` });
  }
  // the reason of a failure, once more as a line of -v, and what becomes of the connection (8.9.1 has these words)
  if (o.v && part.err.length && r.stage !== 'parse') V.push(`* ${part.err[0].replace(/^curl: \(\d+\) /, '')}`, `* ${r.stage === 'resolve' ? 'shutting down' : 'closing'} connection #0`);
  const out = curlOutput(o, r, part);
  const L = [...V, ...out.lines, ...(o.v && r.status ? [r.close ? '* shutting down connection #0' : `* Connection #0 to host ${u.typed} left intact`] : []), ...N];
  if (r.stage === 'resolve' && r.resolve?.rcode === 'NOERROR' && !o['4'] && !o['6']) L.push({ t: 'note', text: `trainer: ${u.typed} exists in DNS but has no A record. Windows only asks for the AAAA (IPv6) record when the PC has an IPv6 address other than link-local, and this PC has none.` });
  eng.event({ type: 'http', host: d.id, ...(o.k ? {insecure:true} : {}), ...(r.access ? {access:r.access} : {}), ...(r.board ? {board:r.board} : {}), ...(r.intake ? {intake:r.intake} : {}), url: url.toLowerCase(), hostname: u?.host, ip: r.ip, ok: !!r.ok, status: r.status ?? null, stage: r.stage, code: r.error?.code ?? null, cache: !!r.resolve?.fromCache, ...(r.family === 6 ? { family: 6 } : {}),
    ...(r.board?.audio ? {transcript:!o.I && o.o===undefined && !o.O} : {}),
    ...(r.market ? {market:r.market,bulletin:!o.I && o.o===undefined && !o.O} : {}),
    ...(o['6'] || o['4'] ? { requestedFamily: o['6'] ? 6 : 4 } : {}) });
  return { lines: L, trace: r.connect, code: out.code };
}

function arp(eng, d, args) {
  if (!/^[-/]a$/i.test(args[0] || '') && !/^[-/]g$/i.test(args[0] || '')) {
    if (/^[-/]d$/i.test(args[0] || '')) {
      const done = { lines: [{ t: 'note', text: 'trainer: on a real PC this needs a Command Prompt that runs as administrator.' }] };
      if (!args[1] || args[1] === '*') { flushNeigh(d); return done; }
      const ip = parseIp(args[1]);
      if (ip === null) return { lines: [`ARP: bad argument: ${args[1]}`], code: 1 };
      const k = Object.keys(d.neigh || {}).find(x => d.neigh[x].ip === ip);
      if (!k) return { lines: ['The ARP entry deletion failed: The parameter is incorrect.', ''], code: 1 };
      delete d.neigh[k];
      return done;
    }
    if (/^[-/]s$/i.test(args[0] || '')) return { lines: [simNote('arp -s is real, but static entries are not simulated.')] };
    return { lines: ['', 'Displays and modifies the IP-to-Physical address translation tables used by', 'address resolution protocol (ARP).', '', 'ARP -s inet_addr eth_addr [if_addr]', 'ARP -d inet_addr [if_addr]', 'ARP -a [inet_addr] [-N if_addr] [-v]'] };
  }
  const a = hostAddr(eng, d);
  if (a.addr === null || !eng.portUp(d.id, d.nic)) return { lines: ['No ARP Entries Found.'] };
  const only = args[1] ? parseIp(args[1]) : null;
  if (only !== null) {
    const n = neighbors(eng, d).find(x => x.ip === only && x.mac);
    if (!n) return { lines: ['No ARP Entries Found.'], code: 1 };
    return { lines: ['', `Interface: ${fmtIp(a.addr)} --- 0x${d.nic === 'wlan0' ? '9' : '7'}`, '  Internet Address      Physical Address      Type', `  ${fmtIp(n.ip).padEnd(22)}${macWindows(n.mac).toLowerCase().padEnd(22)}dynamic`] };
  }
  const L = ['', `Interface: ${fmtIp(a.addr)} --- 0x${d.nic === 'wlan0' ? '9' : '7'}`, '  Internet Address      Physical Address      Type'];
  // the same neighbour table as every other view (learned from traffic; see engine/neighbor.js)
  const rows = neighbors(eng, d).filter(n => n.mac).map(n => [n.ip, macWindows(n.mac).toLowerCase(), 'dynamic']);
  rows.push([broadcastOf(a.addr, a.len), 'ff-ff-ff-ff-ff-ff', 'static'], [parseIp('224.0.0.22'), '01-00-5e-00-00-16', 'static'], [parseIp('255.255.255.255'), 'ff-ff-ff-ff-ff-ff', 'static']);
  for (const [ip, mac, type] of rows.sort((x, y) => x[0] - y[0])) L.push(`  ${fmtIp(ip).padEnd(22)}${mac.padEnd(22)}${type}`);
  return { lines: L };
}

function routePrint(eng, d, which = 'both', pattern = null) {
  const a = hostAddr(eng, d);
  const RULE = '='.repeat(75);
  const wanted = pattern === null ? () => true : wildcard(pattern);
  const L = [RULE, 'Interface List', `${String(winIfIndex(d)).padStart(3)}...${macWindows(d.ports[d.nic].mac).replace(/-/g, ' ').toLowerCase()} ......${d.nic === 'wlan0' ? 'Intel(R) Wi-Fi 6E AX211 160MHz' : 'Intel(R) Ethernet Connection (17) I219-LM'}`, '  1...........................Software Loopback Interface 1', RULE, ''];
  let hits = 0;
  const up = a.addr !== null && eng.portUp(d.id, d.nic);
  const hasGw = a.gw !== null && a.gw !== undefined;
  if (which !== '6') {
    L.push('IPv4 Route Table', RULE, 'Active Routes:');
    const lo = parseIp('127.0.0.1'), ALL = 0xffffffff;
    const rows = [[parseIp('127.0.0.0'), '255.0.0.0', null, lo, 331], [lo, '255.255.255.255', null, lo, 331], [parseIp('127.255.255.255'), '255.255.255.255', null, lo, 331], [parseIp('224.0.0.0'), '240.0.0.0', null, lo, 331], [ALL, '255.255.255.255', null, lo, 331]];
    // a gateway from DHCP has the adapter's metric (25), one typed in by hand 256 on top of it
    if (up) rows.push(...(hasGw ? [[0, '0.0.0.0', a.gw, a.addr, d.ipcfg.dhcp ? 25 : 281]] : []), [networkOf(a.addr, a.len), fmtMask(a.len), null, a.addr, 281], [a.addr, '255.255.255.255', null, a.addr, 281], [broadcastOf(a.addr, a.len), '255.255.255.255', null, a.addr, 281], [parseIp('224.0.0.0'), '240.0.0.0', null, a.addr, 281], [ALL, '255.255.255.255', null, a.addr, 281]);
    for (const [dst, mask, gw, ifc, metric] of rows.sort((x, y) => x[0] - y[0])) {
      if (!wanted(fmtIp(dst))) continue;
      if (!hits++) L.push('Network Destination        Netmask          Gateway       Interface  Metric');
      L.push(`${fmtIp(dst).padStart(17)}${mask.padStart(17)}${gw === null ? 'On-link'.padStart(16) + fmtIp(ifc).padStart(18) : fmtIp(gw).padStart(17) + fmtIp(ifc).padStart(17)}${String(metric).padStart(7)}`);
    }
    if (!hits) L.push('  None');
    L.push(RULE, 'Persistent Routes:');
    // Windows stores a gateway that was typed in by hand as a persistent route
    if (!d.ipcfg.dhcp && hasGw && wanted('0.0.0.0')) L.push('  Network Address          Netmask  Gateway Address  Metric', `${'0.0.0.0'.padStart(17)}${'0.0.0.0'.padStart(17)}${fmtIp(a.gw).padStart(17)}  Default`, RULE);
    else L.push('  None');
  }
  if (which !== '4') { // ---- ipv6
    const six = winRoutePrint6(eng, d, wanted);
    hits += six.hits;
    L.push(...(which === 'both' ? [''] : []), ...six.lines);
  }
  if (!hits) L.push(simNote(`no route matches "${pattern}".`));
  if (which !== '6' && pattern === null && a.addr !== null && !hasGw) L.push({ t: 'note', text: 'trainer: no 0.0.0.0 route means no default gateway: anything off-subnet is unreachable.' });
  if (which === '6' && pattern === null && !hostAddr6(eng, d).routers.length) L.push({ t: 'note', text: 'trainer: no ::/0 route: this PC has not heard a Router Advertisement, so it has no IPv6 default router (only on-link and link-local destinations work).' });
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

const NETSH_CONTEXTS = ['advfirewall', 'branchcache', 'bridge', 'dhcpclient', 'dnsclient', 'firewall', 'http', 'interface', 'ipsec', 'lan', 'mbn', 'namespace', 'netio', 'nlm', 'ras', 'rpc', 'trace', 'wcn', 'wfp', 'winhttp', 'winsock', 'wlan'];
// ---- ipv6: netsh interface ipv6 show neighbors | addresses | route (netsh accepts unique abbreviations)
function netsh(eng, d, args) {
  const w = args.map(x => x.toLowerCase());
  if (/^wlan show interfaces?$/.test(w.join(' '))) return wlanInterface(eng, d);
  const is = (t, full, min = 2) => t !== undefined && t.length >= Math.min(min, full.length) && full.startsWith(t);
  const context = NETSH_CONTEXTS.find(c => is(w[0], c)) ?? 'interface';
  const real = { lines: [simNote(`"netsh ${context}" is real, but only "netsh interface ipv6 show neighbors | addresses | route" and "netsh wlan show interfaces" are simulated.`)] };
  const unsimulated = { lines: [simNote('netsh is real, but only "netsh interface ipv6 show neighbors | addresses | route" and "netsh wlan show interfaces" are simulated.')] };
  if (!w.length || ['?', '/?', '-?', 'help'].includes(w[0])) return unsimulated;
  if (!(is(w[0], 'interface', 3) || w[0] === 'int') || !(is(w[1], 'ipv6', 4)) || !is(w[2], 'show')) {
    return NETSH_CONTEXTS.some(c => is(w[0], c)) || w[0] === 'int' ? real : /^(show|dump|add|delete|exec|set|-[acfrup])$/.test(w[0]) ? unsimulated : { lines: ['', `The following command was not found: ${args.join(' ')}.`], code: 1 };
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
  return real;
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
  const named = f.includes('n') ? {} : { 22: 'ssh', 53: 'domain', 80: 'http', 443: 'https', 445: 'microsoft-ds' }; // -n leaves the numbers
  for (const c of recentTcp(eng, d, 120)) row('TCP', addr(c.src, c.sport), addr(c.dst, named[c.dport] ?? c.dport), 'TIME_WAIT', 0);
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
    case 'hostname':
      if (asksHelp(args)) return { lines: ['', 'Prints the name of the current host.', '', 'hostname'] };
      return args.length ? { lines: ['sethostname: Use the Network Control Panel Applet to set hostname.', 'hostname -s is not supported.'], code: 1 } : { lines: [d.hostname] };
    case 'whoami': return { lines: [sess.user ? `${d.hostname.toLowerCase()}\\${sess.user}` : `clinic\\operator`] };
    // ---- ospf (Act II): OpenSSH client (built into Windows 11); `exit` ends a session opened over SSH
    case 'ssh': {
      const a = parseOpenSsh(args, 'operator');
      if (a.version) return { lines: sshVersion(d) };
      if (a.lines) return { lines: a.lines, code: 255 };
      const r = sshConnect(eng, d, { user: a.user, host: a.host, port: a.port, v6: a.v6, client: 'openssh' });
      return { lines: r.lines, code: r.ok ? 0 : 255, ...(r.ok ? { sshOpen: r.open } : {}) };
    }
    case 'exit':
      if (sess.user) return { lines: [], logout: true };
      return { lines: [{ t: 'note', sim: true, text: 'simulator: "exit" would close this Command Prompt window. Close the console with Esc or ×.' }] };
    case 'getmac':
      if (asksHelp(args)) return { lines: ['', 'GETMAC [/S system [/U username [/P [password]]]] [/FO format] [/NH] [/V]', '', 'Description:', '    This tool enables an administrator to display the MAC address', '    for network adapters on a system.', simNote('the real help also explains each option.')] };
      if (/^\/(v|nh|fo|s|u|p)$/.test(a1)) return { lines: [simNote(`getmac ${a1} is real, but only the plain list is simulated.`)] };
      if (args.length) return { lines: [`ERROR: Invalid argument/option - '${args[0]}'.`, 'Type "GETMAC /?" for usage.'], code: 1 };
      return { lines: ['', 'Physical Address    Transport Name', '=================== ==========================================================', `${macWindows(d.ports[d.nic].mac)}   ${eng.portUp(d.id, d.nic) ? '\\Device\\Tcpip_{4D36E972-E325-11CE-BFC1-08002BE10318}' : 'Media disconnected'}`] };
    case 'ipconfig': {
      // ---- ipv6: note when the player has looked at a global (SLAAC or static) IPv6 address
      const seen6 = () => { if (hostAddr6(eng, d).addrs.length && eng.portUp(d.id, d.nic)) eng.event({ type: 'ipconfig6', host: d.id }); };
      if (a1 === '/allcompartments') { // one compartment here
        const r = winCommand(eng, sess, `ipconfig ${args.slice(1).join(' ')}`);
        return { ...r, lines: [...r.lines, simNote('the real /allcompartments also prints a heading for each network compartment. A PC normally has one.')] };
      }
      if (/^\/(renew|release)$/.test(a1) && args.length > 1 && !wildcard(args.slice(1).join(' '))(adapterName(d))) {
        return { lines: ['', 'Windows IP Configuration', '', simNote(`no adapter of this PC has the name "${args.slice(1).join(' ')}", so nothing was changed. Its adapter is called "${adapterName(d)}".`)], code: 1 };
      }
      if (/^\/(show|set)classid6?$/.test(a1)) return { lines: [simNote(`ipconfig ${a1} is real, but DHCP class IDs are not simulated.`)] };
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
      if (a1 === '/?') return { lines: ['', ...IPCONFIG_USAGE, simNote('the real help also explains each option and gives examples.')] };
      return { lines: ['', 'Error: unrecognized or incomplete command line.', '', ...IPCONFIG_USAGE], code: 1 };
    }
    case 'ping': return ping(eng, d, args);
    case 'tracert': return tracert(eng, d, args);
    case 'pathping': return pathping(eng, d, args);
    case 'nslookup': return nslookup(eng, d, args);
    case 'curl': return curl(eng, d, args);
    case 'arp': return arp(eng, d, args);
    case 'route': {
      const w = args.map(x => x.toLowerCase());
      if (w.includes('print')) return routePrint(eng, d, w.includes('-6') ? '6' : w.includes('-4') ? '4' : 'both', w.slice(w.indexOf('print') + 1).find(x => !/^[-/]/.test(x)) ?? null);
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
