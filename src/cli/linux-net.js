// The Ubuntu host's network tools: ping, traceroute, tracepath, dig, nslookup, curl and ss.
// Option handling, messages and layouts were compared with the real programs on Ubuntu 24.04 (iputils 20240117,
// traceroute 2.1.5, BIND 9.18 dig and nslookup, curl 8.5.0, iproute2 6.1.0) in a small network-namespace lab.
// Each tool returns { lines, code }: code is the exit status that && and || look at.
import { fmtIp, parseIp, broadcastOf } from '../engine/ipv4.js';
import { fmtIp6, parseIp6, fmtAddr, isLinkLocal6 } from '../engine/ipv6.js';
import { hostAddr } from '../engine/routing.js';
import { hostAddr6 } from '../engine/net6.js';
import { lookupHost, resolveName, resolveName6, queryDns, reverseName, lastAsked, parseUrl } from '../engine/services.js';
import { pidOf, wallClock } from '../engine/engine.js';
import { unixOptions, recentTcp } from './shell.js';
import { curlRun, curlOutput, curlTimeout, curlNoAnswer, hostHeader, httpReason } from './curl.js';

const p2 = n => String(n).padStart(2, '0');
export const simNote = text => ({ t: 'note', sim: true, text: `simulator: ${text}` });
const trainer = text => ({ t: 'note', text: `trainer: ${text}` });
const MTU = 1500; // every link here carries 1500-byte packets

// ---- ipv6: getaddrinfo() for the iputils/traceroute tools: -4 / -6, IPv6 literals, RFC 6724 order for names.
function pickAddress(eng, d, target, fam) {
  const lit = parseIp(target);
  if (lit !== null) return fam === 6 ? { ok: false, why: 'Address family for hostname not supported' } : { ok: true, addr: lit, name: target };
  const look = lookupHost(eng, d, target, { family: fam ?? undefined });
  if (look.ok) return { ok: true, addr: look.order[0].addr, v6: look.order[0].family === 6, zone: look.order[0].zone ?? null, name: look.literal ? target : look.qname };
  if (look.literal) return { ok: false, why: 'Address family for hostname not supported' };
  const r = look.r4 ?? look.r6 ?? {};
  // NXDOMAIN; or the name exists without an address of the requested family; or no DNS server gave an answer
  return { ok: false, why: r.rcode === 'NXDOMAIN' ? 'Name or service not known' : r.rcode === 'NOERROR' ? 'No address associated with hostname' : 'Temporary failure in name resolution' };
}

const famOf = (opt, cmd) => (opt['6'] || /6$/.test(cmd) ? 6 : opt['4'] || /4$/.test(cmd) ? 4 : null);

/** Options that the real program has and that change nothing here get one labelled line. */
function idle(tool, opt, keys) {
  const used = keys.filter(k => k in opt).map(k => (k.length > 1 ? `--${k}` : `-${k}`));
  return used.length ? [simNote(`${used.join(' and ')} ${used.length > 1 ? 'are real options' : 'is a real option'} of ${tool}, but ${used.length > 1 ? 'they have' : 'it has'} no effect here.`)] : [];
}

// ------------------------------------------------------------------ ping (iputils)

const PING_MAX = 50; // more echoes than anyone reads
const PING_USAGE = ['', 'Usage', '  ping [options] <destination>', '', 'Options:', '  <destination>      DNS name or IP address', '  -c <count>         stop after <count> replies', '  -I <interface>     either interface name or address', '  -M <pmtud opt>     define path MTU discovery, can be one of <do|dont|want|probe>', '  -n                 no reverse DNS name resolution, override -H', '  -q                 quiet output', '  -s <size>          use <size> as number of data bytes to be sent', '  -t <ttl>           define time to live', '  -4                 use IPv4', '  -6                 use IPv6', '', 'For more details see ping(8).', simNote('the real list is longer. These are the options that matter here.')];

export function pingLinux(eng, d, args, cmd = 'ping') {
  const { opt, rest, bad, missing } = unixOptions(args, { short: 'aABc:CDde:fhHI:i:Ll:m:M:nOp:qQ:s:S:t:UvVw:W:46bRT:F:N:' });
  if (bad) return { lines: [`ping: invalid option -- '${bad.replace(/^-/, '').slice(0, 1)}'`, ...PING_USAGE], code: 2 };
  if (missing) return { lines: [`ping: option requires an argument -- '${missing.slice(1)}'`, ...PING_USAGE], code: 2 };
  if (opt.h) return { lines: PING_USAGE, code: 2 };
  if (opt.V) return { lines: ['ping from iputils 20240117'], code: 0 };
  for (const [k, min, max] of [['c', 1, '9223372036854775807'], ['s', 0, 2147483647], ['t', 0, 255]]) {
    if (opt[k] === undefined) continue;
    if (!/^-?\d+$/.test(opt[k])) return { lines: [`ping: invalid argument: '${opt[k]}'`], code: 1 };
    if (Number(opt[k]) < min || Number(opt[k]) > Number(max)) return { lines: [`ping: invalid argument: '${opt[k]}': out of range: ${min} <= value <= ${max}`], code: 1 };
  }
  if (opt.M !== undefined && !['do', 'dont', 'want', 'probe'].includes(opt.M)) return { lines: [`ping: invalid -M argument: ${opt.M}`], code: 2 };
  if (opt.t === '0') return { lines: ['ping: cannot set unicast time-to-live: Invalid argument'], code: 2 };
  const target = rest[rest.length - 1]; // with several destinations the last one is pinged (the others would be hops)
  if (!target) return { lines: ['ping: usage error: Destination address required'], code: 1 };
  const own = hostAddr(eng, d).addr;
  let from = '';
  if (opt.I !== undefined) {
    const src = parseIp(opt.I);
    if (src !== null && src !== own) return { lines: ['ping: bind: Cannot assign requested address'], code: 2 };
    if (src === null && opt.I !== d.nic && opt.I !== 'lo' && parseIp6(opt.I) === null) return { lines: [`ping: SO_BINDTODEVICE ${opt.I}: No such device`], code: 2 };
    if (own !== null) from = ` from ${fmtIp(own)} ${src === null ? opt.I : ''}:`;
  }
  const res = pickAddress(eng, d, target, famOf(opt, cmd));
  if (!res.ok) {
    eng.event({ type: 'ping', host: d.id, target, ok: false, resolved: false });
    return { lines: [`ping: ${target}: ${res.why}`], code: 2 };
  }
  const counted = opt.c !== undefined;
  const count = counted ? Math.min(PING_MAX, Number(opt.c)) : 4;
  const size = Number(opt.s ?? 56);
  const v6 = !!res.v6;
  const F = a => (typeof a === 'string' ? fmtIp6(a) : fmtIp(a));
  const shown = `${F(res.addr)}${res.zone ? `%${res.zone}` : ''}`;
  if (!v6 && (res.addr === 0xffffffff || (own !== null && res.addr === broadcastOf(own, hostAddr(eng, d).len))) && !opt.b) return { lines: ['ping: Do you want to ping broadcast? Then -b. If not, check your local firewall rules'], code: 2 };
  // the summary names the destination by its canonical name; a literal address stays as typed
  const title = res.name;
  const L = [v6 ? `PING ${title} (${shown}) ${size} data bytes` : `PING ${title} (${shown})${from} ${size}(${size + 28}) bytes of data.`];
  const each = l => { if (!opt.q) L.push(l); };
  const tooBig = !v6 && opt.M === 'do' && size + 28 > MTU;
  const ttl = opt.t !== undefined ? { ttl: Number(opt.t) } : {};
  let ok = 0;
  let errs = 0;
  let last = null;
  const rtts = [];
  for (let i = 1; i <= count; i++) {
    if (tooBig) { L.push(`ping: local error: message too long, mtu=${MTU}`); errs++; continue; }
    const r = eng.probe({ from: d.id, dst: res.addr, proto: 'icmp', record: true, ...ttl, ...(v6 && isLinkLocal6(res.addr) ? { oif: d.nic } : {}) });
    last = r;
    if (r.status === 'local-error') {
      if (r.reason === 'arp-fail') { each(`From ${fmtIp(own)} icmp_seq=${i} Destination Host Unreachable`); errs++; continue; }
      if (r.reason === 'nd-fail') { each(`From ${F(r.fwd.pkt.src)} icmp_seq=${i} Destination unreachable: Address unreachable`); errs++; continue; }
      eng.event({ type: 'ping', host: d.id, target, ip: res.addr, ok: false, error: r.reason, sent: 0 });
      return { lines: ['ping: connect: Network is unreachable'], trace: r, code: 2 };
    }
    if (r.status !== 'ok' || eng.rand() > (r.pass ?? 1)) continue;
    const why = v6
      ? { 'net-unreachable': 'Destination unreachable: No route', 'addr-unreachable': 'Destination unreachable: Address unreachable', 'scope-unreachable': 'Destination unreachable: Beyond scope of source address', 'port-unreachable': 'Destination unreachable: Port unreachable', 'ttl-exceeded': 'Time exceeded: Hop limit' }[r.kind]
      : { 'net-unreachable': 'Destination Net Unreachable', 'host-unreachable': 'Destination Host Unreachable', 'ttl-exceeded': 'Time to live exceeded' }[r.kind];
    if (why) { each(`From ${F(r.responderIp)} icmp_seq=${i} ${why}`); errs++; continue; }
    const ms = Math.max(0.05, r.rttMs + eng.rand() * (r.jitter || 0.1));
    rtts.push(ms);
    ok++;
    const who = target.toLowerCase() === 'localhost' ? `localhost (${F(r.responderIp)})` : F(r.responderIp);
    each(`${size + 8} bytes from ${who}: icmp_seq=${i} ttl=${r.ttl} time=${ms.toFixed(ms < 10 ? 3 : 1)} ms`);
  }
  // Without -c, Linux ping runs until Ctrl+C; the terminal shows ^C and ping prints its summary.
  L.push(counted ? '' : '^C', `--- ${title} ping statistics ---`, `${count} packets transmitted, ${ok} received,${errs ? ` +${errs} errors,` : ''} ${Math.round(((count - ok) / count) * 100)}% packet loss, time ${(count - 1) * 1001}ms`);
  if (rtts.length) {
    const avg = rtts.reduce((a, b) => a + b, 0) / rtts.length;
    const mdev = Math.sqrt(Math.max(0, rtts.reduce((a, b) => a + b * b, 0) / rtts.length - avg * avg));
    L.push(`rtt min/avg/max/mdev = ${[Math.min(...rtts), avg, Math.max(...rtts), mdev].map(x => x.toFixed(3)).join('/')} ms`);
  } else if (errs > 1 && errs === count && last?.reason === 'arp-fail') {
    // echoes queue while ARP for the next hop is tried (3 requests, 1 s apart): up to 4 were in flight at once
    L.push(`pipe ${Math.min(errs, 4)}`);
  } else L.push('');
  if (!counted) L.push(simNote('Linux ping keeps sending until you press Ctrl+C. The simulator stopped it after 4 echoes, as if you had. Use -c N to choose the count.'));
  else if (Number(opt.c) > PING_MAX) L.push(simNote(`stopped after ${PING_MAX} echoes.`));
  if (tooBig) L.push(trainer(`-M do forbids fragmentation, and ${size} bytes of data + 28 bytes of IP and ICMP headers do not fit in a ${MTU}-byte packet. The largest size that passes is ${MTU - 28}.`));
  L.push(...idle('ping', opt, ['e', 'l', 'm', 'p', 'Q', 'S', 'T', 'F', 'N', 'R', 'f', 'A']));
  eng.event({ type: 'ping', host: d.id, target, ip: res.addr, ok: ok > 0, sent: count, received: ok, errors: errs, ...(v6 ? { family: 6 } : {}) });
  return { lines: L, trace: last, code: ok ? 0 : 1 };
}

// ------------------------------------------------------------------ traceroute 2.1

const TRACE_USAGE = ['Usage:', '  traceroute [ -46dFITnreAUDV ] [ -f first_ttl ] [ -m max_ttl ] [ -p port ] [ -w MAX,HERE,NEAR ] [ -q nqueries ] host [ packetlen ]', 'Options:', '  -4  -6                      Use IPv4 / IPv6', '  -f first_ttl                Start from the first_ttl hop (instead from 1)', '  -I  --icmp                  Use ICMP ECHO for tracerouting', '  -T  --tcp                   Use TCP SYN for tracerouting (default port is 80)', '  -m max_ttl                  Set the max number of hops. Default is 30', '  -n                          Do not resolve IP addresses to their domain names', '  -p port                     Set the destination port to use', '  -q nqueries                 Set the number of probes per each hop. Default is 3', simNote('the real list is longer. These are the options that matter here.')];

export function traceLinux(eng, d, args, cmd = 'traceroute') {
  if (!args.length) return { lines: TRACE_USAGE, code: 0 };
  const { opt, rest, bad, missing } = unixOptions(args, {
    short: '46dFITnreAUDVf:g:i:m:N:p:t:l:w:q:s:z:M:O:P:',
    long: { icmp: 'I', tcp: 'T', udp: 'U', 'max-hops:': 'm', 'first:': 'f', 'queries:': 'q', 'port:': 'p', 'wait:': 'w', 'dont-fragment': 'F', debug: 'd', 'interface:': 'i', 'source:': 's', 'gateway:': 'g', mtu: 'mtu', back: 'back', version: 'V', help: 'help' },
  });
  const at = x => args.indexOf(x) + 1;
  if (bad) return { lines: [`Bad option \`${bad}' (argc ${at(bad) || 1})`], code: 2 };
  if (missing) {
    const what = { m: 'max_ttl', 'max-hops': 'max_ttl', f: 'first_ttl', first: 'first_ttl', q: 'nqueries', queries: 'nqueries', p: 'port', port: 'port', w: 'MAX,HERE,NEAR', wait: 'MAX,HERE,NEAR', i: 'device', s: 'src_addr', g: 'gate,...', N: 'squeries', z: 'sendwait', t: 'tos' }[missing.replace(/^-+/, '')] ?? 'value';
    return { lines: [`Option \`${missing}' (argc ${at(missing) || 1}) requires an argument: \`${missing}${missing.startsWith('--') ? '=' : ' '}${what}'`], code: 2 };
  }
  if (opt.help) return { lines: TRACE_USAGE, code: 0 };
  if (opt.V) return { lines: ['Modern traceroute for Linux, version 2.1.5'], code: 0 };
  for (const k of ['m', 'f', 'q', 'p']) if (opt[k] !== undefined && !/^\d+$/.test(opt[k])) return { lines: [`Cannot handle \`-${k}' option with arg \`${opt[k]}' (argc ${at(opt[k])})`], code: 2 };
  const max = Number(opt.m ?? 30);
  const first = Number(opt.f ?? 1);
  const per = Number(opt.q ?? 3);
  if (max > 255) return { lines: ['max hops cannot be more than 255'], code: 2 };
  if (first < 1 || first > max) return { lines: ['first hop out of range'], code: 2 };
  if (per > 10) return { lines: ['no more than 10 probes per hop'], code: 2 };
  const target = rest[0];
  if (!target) return { lines: ['Specify "host" missing argument.'], code: 2 };
  const res = pickAddress(eng, d, target, famOf(opt, cmd));
  if (!res.ok) { eng.event({ type: 'trace', host: d.id, target, ok: false }); return { lines: [`${target}: ${res.why}`, `Cannot handle "host" cmdline arg \`${target}' on position 1 (argc ${at(target)})`], code: 2 }; }
  const v6 = !!res.v6;
  const F = a => (typeof a === 'string' ? fmtIp6(a) : fmtIp(a));
  const how = opt.I ? { proto: 'icmp' } : opt.T ? { proto: 'tcp', dport: Number(opt.p ?? 80) } : null;
  // ---- ipv6: traceroute 2.1 defaults to 80-byte packets for IPv6
  const L = [`traceroute to ${target} (${F(res.addr)}), ${max} hops max, ${/^\d+$/.test(rest[1] || '') ? Math.max(v6 ? 80 : 28, Number(rest[1])) : v6 ? 80 : 60} byte packets`];
  let miss = 0;
  let reached = false;
  let last = null;
  for (let ttl = first; ttl <= max; ttl++) {
    const r = eng.probe({ from: d.id, dst: res.addr, ttl, record: true, ...(how ?? { proto: 'udp', dport: opt.U ? Number(opt.p ?? 53) : Number(opt.p ?? 33434) + (ttl - 1) * per }) });
    last = r;
    const row = String(ttl).padStart(2);
    if (r.status === 'local-error' && r.reason !== 'arp-fail' && r.reason !== 'nd-fail') { L.push('connect: Network is unreachable'); break; }
    if (r.status === 'local-error') { // nobody answered ARP / ND: the host itself reports it after three tries
      const me = F(r.fwd.pkt.src ?? hostAddr(eng, d).addr);
      L.push(`${row}  ${opt.n ? me : `${me} (${me})`}${`  ${(3050 + eng.rand() * 20).toFixed(3)} ms !H`.repeat(per)}`);
      break;
    }
    if (r.status !== 'ok') {
      L.push(`${row} ${' *'.repeat(per)}`);
      if (++miss >= 3 && ttl < max) { L.push(trainer(`hops ${ttl + 1} to ${max} also stay silent; output shortened.`)); break; }
      continue;
    }
    miss = 0;
    const tag = { 'net-unreachable': ' !N', 'host-unreachable': ' !H', 'addr-unreachable': ' !H', 'scope-unreachable': ' !S' }[r.kind] ?? '';
    const a = F(r.responderIp);
    const ms = () => `  ${(r.rttMs + eng.rand() * 0.3).toFixed(3)} ms${tag}`;
    L.push(`${row}  ${opt.n ? a : `${a} (${a})`}${Array.from({ length: per }, ms).join('')}`);
    if (r.kind !== 'ttl-exceeded') { reached = !tag; break; }
  }
  L.push(...idle('traceroute', opt, ['g', 'i', 'N', 't', 'l', 's', 'z', 'M', 'O', 'P', 'F', 'e', 'A', 'D', 'mtu', 'back']));
  eng.event({ type: 'trace', host: d.id, target, ip: res.addr, ok: reached, ...(v6 ? { family: 6 } : {}) });
  return { lines: L, trace: last, code: 0 };
}

/** iputils tracepath: UDP probes that also find the path MTU; needs no privileges and is installed by default. */
export function tracepathLinux(eng, d, args) {
  const usage = ['', 'Usage', '  tracepath [options] <destination>', '', 'Options:', '  -4             use IPv4', '  -6             use IPv6', '  -b             print both name and IP', '  -l <length>    use packet <length>', '  -m <hops>      use maximum <hops>', '  -n             no reverse DNS name resolution', '  -p <port>      use destination <port>', '  -V             print version and exit', '  <destination>  DNS name or IP address', '', 'For more details see tracepath(8).'];
  const { opt, rest, bad, missing } = unixOptions(args, { short: '46bl:m:np:V' });
  if (bad) return { lines: [`tracepath: invalid option -- '${bad.slice(1, 2)}'`, ...usage], code: 255 };
  if (missing || !rest.length) return { lines: [...(missing ? [`tracepath: option requires an argument -- '${missing.slice(1)}'`] : []), ...usage], code: 255 };
  const target = rest[0];
  const res = pickAddress(eng, d, target, famOf(opt, 'tracepath'));
  if (!res.ok) return { lines: [`tracepath: ${target}: ${res.why}`], code: 1 };
  const F = a => (typeof a === 'string' ? fmtIp6(a) : fmtIp(a));
  const max = Math.min(255, Number(opt.m) || 30);
  const L = [' 1?: [LOCALHOST]                      pmtu 1500'];
  const row = (n, who, ms, tag) => `${String(n).padStart(2)}:  ${who.padEnd(48)}${`${ms.toFixed(3)}ms`.padStart(12)} ${tag}`;
  let end = '     Too many hops: pmtu 1500';
  let miss = 0;
  let last = null;
  for (let ttl = 1; ttl <= max; ttl++) {
    const r = eng.probe({ from: d.id, dst: res.addr, proto: 'udp', dport: 44444 + ttl, ttl, record: true });
    last = r;
    if (r.status === 'local-error') {
      if (r.reason !== 'arp-fail' && r.reason !== 'nd-fail') { eng.event({ type: 'trace', host: d.id, target, ip: res.addr, ok: false }); return { lines: ['tracepath: connect: Network is unreachable'], code: 1 }; }
      L.push(row(ttl, F(r.fwd.pkt.src ?? hostAddr(eng, d).addr), 3050 + eng.rand() * 20, '!H'));
      end = null;
      break;
    }
    if (r.status !== 'ok') {
      L.push(`${String(ttl).padStart(2)}:  no reply`);
      if (++miss >= 3 && ttl < max) { L.push(trainer(`hops ${ttl + 1} to ${max} also stay silent; output shortened.`)); break; }
      continue;
    }
    miss = 0;
    const tag = { 'net-unreachable': '!N', 'host-unreachable': '!H', 'addr-unreachable': '!H' }[r.kind] ?? (r.kind === 'ttl-exceeded' ? '' : 'reached');
    for (let i = 0; i < (ttl === 1 ? 2 : 1); i++) L.push(row(ttl, F(r.responderIp), r.rttMs + eng.rand() * 0.3, tag));
    if (r.kind !== 'ttl-exceeded') { end = null; if (tag === 'reached') last.hopsBack = ttl; break; }
  }
  if (end) L.push(end);
  L.push(last?.hopsBack ? `     Resume: pmtu 1500 hops ${last.hopsBack} back ${last.hopsBack} ` : '     Resume: pmtu 1500 ');
  eng.event({ type: 'trace', host: d.id, target, ip: res.addr, ok: !!last?.hopsBack });
  return { lines: L, trace: last, code: 0 };
}

// ------------------------------------------------------------------ dig and nslookup (BIND 9.18)

const DNS_TYPES = ['A', 'AAAA', 'ANY', 'CNAME', 'MX', 'NS', 'PTR', 'SOA', 'TXT'];
/** Version of the BIND packages the DNS tools were compared with (docs/lab). */
export const BIND = '9.18.39-0ubuntu0.24.04.9-Ubuntu';
const DIG = `DiG ${BIND}`;
const DIG_USAGE = ['Usage:  dig [@global-server] [domain] [q-type] [q-class] {q-opt}', '            {global-d-opt} host [@local-server] {local-d-opt}', '            [ host [@local-server] {local-d-opt} [...]]', '', 'Use "dig -h" (or "dig -h | more") for complete list of options'];
// +options that dig knows; the ones it prints by are read below, the others change nothing here
const DIG_PLUS = /^(?:no)?(?:short|all|answer|authority|additional|question|comments|cmd|stats|search|recurse|rec|tcp|vc|trace|dnssec|edns|cookie|multiline|ttlid|ttlunits|qr|class|crypto|identify|idnin|idnout|nssearch|adflag|cdflag|aaonly|besteffort|fail|ignore|keepopen|rrcomments|sigchase|split|yaml|opcode|padding|showsearch|expire|nsid|subnet|unknownformat|zflag|raflag|tcflag|bufsize|tries|time|timeout|retry|ndots|domain|expandaaaa|qid|badcookie|coflag|doflag|header-only|mapped|nsid|zoneversion|https|tls)(?:=.*)?$/;

/** Record data the way dig prints it. */
function rdata(x) {
  if (x.type === 'A') return fmtIp(x.addr);
  if (x.type === 'AAAA') return fmtIp6(x.addr6);
  if (x.type === 'SOA') return `${x.soa.mname}. ${x.soa.rname}. ${x.soa.serial} ${x.soa.refresh} ${x.soa.retry} ${x.soa.expire} ${x.soa.minimum}`;
  if (x.type === 'MX') return `${x.pref} ${x.target}.`;
  if (x.type === 'TXT') return `"${x.text}"`;
  return `${x.target}.`;
}

/** dig pads the owner name with tabs so that the TTL starts at column 24, or right after a longer name. */
const owner = (name, at = 24) => `${name}${'\t'.repeat(Math.max(1, Math.ceil((at - name.length) / 8)))}`;

/**
 * dig asks one question per name. What stands before the first name holds for all of them, what follows a name only for
 * that one; +short and +cmd are settings of the whole command.
 */
export function digCmd(eng, d, args) {
  const usage = opt => ({ lines: [`Invalid option: ${opt}`, ...DIG_USAGE], code: 1 });
  const SECTIONS = ['comments', 'question', 'answer', 'authority', 'additional', 'stats'];
  const whole = { cmd: true, short: false };
  const common = { name: null, type: null, server: undefined, serverText: null, search: false, ...Object.fromEntries(SECTIONS.map(k => [k, true])) };
  const asked = [];
  let q = common; // the question that the next option belongs to
  const ask = name => { q = { ...common, name }; asked.push(q); };
  const pre = [];
  const L = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a.startsWith('@')) { q.serverText = a.slice(1); q.server = parseIp(q.serverText) ?? parseIp6(q.serverText) ?? null; continue; } // ---- ipv6: @2001:db8::53
    if (a.startsWith('+')) {
      if (!DIG_PLUS.test(a.slice(1))) return usage(a);
      const on = !/^\+no/.test(a) || /^\+nssearch/.test(a);
      const k = a.replace(/^\+(?:no(?!ssearch))?/, '').replace(/=.*/, '');
      if (k === 'all') { whole.cmd = on; for (const x of SECTIONS) q[x] = on; } else if (k in whole) whole[k] = on;
      else if (SECTIONS.includes(k) || k === 'search') q[k] = on;
      else if (k === 'trace' && on) L.push(simNote('dig +trace follows the delegation from the root servers. The simulated internet has no root servers, so this is a normal query.'));
      continue;
    }
    if (/^-x/.test(a)) {
      const v = a.length > 2 ? a.slice(2) : args[++i];
      if (v === undefined) return usage(a);
      const addr = parseIp(v) ?? parseIp6(v);
      // anything that is no complete address is reversed label by label, like dig does for "-x 10.42.10"
      ask(addr !== null && addr !== undefined ? reverseName(addr) : `${v.split('.').reverse().join('.')}.in-addr.arpa`);
      q.type ??= 'PTR';
      continue;
    }
    if (/^-[tqcpbkyf]/.test(a)) {
      const v = a.length > 2 ? a.slice(2) : args[++i];
      if (v === undefined) return usage(a);
      if (a[1] === 't') { if (DNS_TYPES.includes(v.toUpperCase())) q.type = v.toUpperCase(); else pre.push(`;; Warning, ignoring invalid type ${v}`); } else if (a[1] === 'q') ask(v);
      continue;
    }
    if (/^-[46rum]$/.test(a)) continue;
    if (a === '-v') return { lines: [DIG], code: 0 };
    if (a === '-h') return { lines: DIG_USAGE.slice(0, 3), code: 0 };
    if (a.startsWith('-')) return usage(a);
    if (DNS_TYPES.includes(a.toUpperCase())) { q.type = a.toUpperCase(); continue; }
    if (/^(IN|CH|HS)$/i.test(a)) continue;
    ask(a);
  }
  if (!asked.length) return { lines: [simNote('"dig" without a name asks for the root name servers. The simulated internet has none; give it a name.')], code: 0 };
  const O = [...pre];
  let code = 0;
  let trace;
  let banner = whole.cmd && !whole.short;
  for (const x of asked) {
    if (x.server === null) {
      const s = lookupHost(eng, d, x.serverText, {});
      if (!s.ok) return { lines: [`dig: couldn't get address for '${x.serverText}': ${s.rcode === 'NXDOMAIN' ? 'not found' : 'failure'}`], code: 1 };
      x.server = s.order[0].addr;
    }
    const srv = x.server ?? (hostAddr(eng, d).dns || [])[0];
    const head = banner ? ['', `; <<>> ${DIG} <<>> ${args.join(' ')}`, ...(x.serverText !== null ? ['; (1 server found)'] : []), ';; global options: +cmd'] : [];
    banner = false;
    if (srv === undefined) { O.push(';; communications error to 127.0.0.53#53: connection refused', ...head, ';; no servers could be reached'); code = 9; continue; }
    const r = digOne(eng, d, x, srv, whole.short, head);
    O.push(...r.lines);
    code = Math.max(code, r.code);
    trace = r.trace;
  }
  return { lines: [...O, ...L], trace, code };
}

/** One question of a dig command: what it prints, `head` being the lines on the command itself. */
function digOne(eng, d, show, srv, short, head) {
  const { name } = show;
  const type = show.type ?? 'A';
  const r = queryDns(eng, d, name, type, { server: srv, suffix: show.search });
  const trace = lastAsked(r);
  if (r.error === 'timeout' || r.error === 'refused') {
    eng.event({ type: 'dns', host: d.id, name, ok: false, error: r.error });
    const why = `;; communications error to ${fmtAddr(srv)}#53: ${r.error === 'refused' ? 'connection refused' : 'timed out'}`;
    return { lines: [why, why, why, ...head, ';; no servers could be reached'], trace, code: 9 };
  }
  const answers = r.answers || [];
  eng.event({ type: 'dns', host: d.id, name, server: srv, ok: !!r.ok, addr: answers.find(x => x.type === 'A')?.addr, rcode: r.rcode, aa: r.aa, qtype: type });
  if (short) return { lines: answers.map(rdata), trace, code: 0 };
  // the address of a name server or mail exchanger comes along when this server has it
  const extra = [];
  for (const x of answers) if (x.type === 'NS' || x.type === 'MX') for (const g of queryDns(eng, d, x.target, 'A', { server: srv, record: false }).answers) if (g.type === 'A') extra.push(g);
  const authority = r.authority ? [r.authority] : [];
  const q = `${show.search ? r.qname : name.replace(/\.$/, '')}.`; // spelled as typed
  const O = [...head];
  if (show.comments) {
    const id = 1 + Math.floor(eng.rand() * 65534);
    O.push(';; Got answer:', `;; ->>HEADER<<- opcode: QUERY, status: ${r.rcode}, id: ${id}`, `;; flags: qr${r.aa ? ' aa' : ''} rd ra; QUERY: 1, ANSWER: ${answers.length}, AUTHORITY: ${authority.length}, ADDITIONAL: ${1 + extra.length}`, '', ';; OPT PSEUDOSECTION:', '; EDNS: version: 0, flags:; udp: 1232', `; COOKIE: ${cookie(id)} (good)`);
  }
  const rec = x => `${owner(`${x.name}.`)}${x.ttl}\tIN\t${x.type}\t${rdata(x)}`;
  const section = (on, title, rows) => { if (on && rows.length) O.push(...(show.comments ? [`;; ${title} SECTION:`] : []), ...rows, ...(show.comments ? [''] : [])); };
  section(show.question, 'QUESTION', [`;${owner(q, 32)}IN\t${type}`]);
  section(show.answer, 'ANSWER', answers.map(rec));
  section(show.authority, 'AUTHORITY', authority.map(rec));
  section(show.additional, 'ADDITIONAL', extra.map(rec));
  const w = wallClock(eng.s.t);
  if (show.stats) O.push(`;; Query time: ${Math.max(0, Math.round(r.probe?.rttMs || 0))} msec`, `;; SERVER: ${fmtAddr(srv)}#53(${fmtAddr(srv)}) (UDP)`, `;; WHEN: ${w.dow.slice(0, 3)} ${w.mon} ${p2(w.day)} ${p2(w.hh)}:${p2(w.mm)}:${p2(w.ss)} UTC ${w.year}`, `;; MSG SIZE  rcvd: ${messageSize(q, answers, authority, extra)}`, '');
  if (type === 'PTR' && r.rcode === 'NXDOMAIN') O.push(trainer('nobody published reverse names (PTR records) for this network. That is common, and no fault: it says nothing about whether the name-to-address records work.'));
  else if (type === 'A' && r.rcode === 'NXDOMAIN' && parseIp(name) !== null) O.push(trainer(`dig took "${name}" for a name and asked for its address. To ask which name belongs to an address, use "dig -x ${name}".`));
  else if (r.rcode === 'NXDOMAIN' && !name.includes('.') && !show.search) O.push(trainer(`dig asks for exactly the name you type and does not add the search domain. Other programs would try "${name}.ops.example"; use the full name or +search.`));
  return { lines: O, trace, code: 0 };
}

/** The EDNS cookie BIND returns: the client's 8 bytes, then 16 from the server (RFC 7873). Only its length matters here. */
function cookie(seed) {
  let x = seed;
  return Array.from({ length: 24 }, (_, i) => { x = (x * 1103515245 + 12345) & 0x7fffffff; return ({ 8: '01', 9: '00', 10: '00', 11: '00' }[i] ?? ((x >> 16) & 255).toString(16).padStart(2, '0')); }).join('');
}

/** Bytes of the DNS message, from its parts (RFC 1035 4.1); equal to what dig reports for the same answers in the lab. */
export function messageSize(q, answers, authority, extra) {
  const enc = n => n.replace(/\.$/, '').length + 2;
  // names repeat as 2-byte pointers; the built-in reverse zones are spelled in capitals, which BIND writes out in full
  const own = x => (/[A-Z]/.test(x.name) ? enc(x.name) : 2) + 10;
  const soa = x => (x.soa.rname ? 2 + x.soa.mname.split('.')[0].length + 1 + 2 + x.soa.rname.split('.')[0].length + 1 : 2 + 1) + 20;
  const body = x => own(x) + ({ A: 4, AAAA: 16, SOA: x.type === 'SOA' ? soa(x) : 0, TXT: 1 + (x.text || '').length, MX: 4 + (x.target || '').split('.')[0].length + 1 }[x.type] ?? (x.target || '').split('.')[0].length + 3);
  return 12 + enc(q) + 4 + [...answers, ...authority, ...extra].reduce((n, x) => n + body(x), 0) + 11 + 28; // EDNS option record and cookie
}

export function nslookupLinux(eng, d, args0) {
  const L = [];
  let qt = '';
  for (const o of args0.filter(x => /^-./.test(x))) {
    const m = /^-(?:type|ty|q|query|querytype|qt)=(\S*)$/i.exec(o);
    if (m) { if (DNS_TYPES.includes(m[1].toUpperCase())) qt = m[1].toUpperCase(); else L.push(`unknown query type: ${m[1]}`); } else if (!/^-(?:no)?(?:debug|d2|recurse|search|vc|port=\d+|timeout=\d+|retry=\d+)$/i.test(o)) L.push(`*** Invalid option: ${o.slice(1)}`);
  }
  const args = args0.filter(x => !/^-./.test(x));
  const name = args[0];
  if (!name) return { lines: [...L, '> ', trainer('interactive nslookup is not supported here; use nslookup <name> [server].')], code: 0 };
  let srv = (hostAddr(eng, d).dns || [])[0];
  if (args[1]) {
    srv = parseIp(args[1]) ?? parseIp6(args[1]);
    if (srv === null || srv === undefined) {
      const s = lookupHost(eng, d, args[1], {});
      if (!s.ok) return { lines: [...L, `nslookup: couldn't get address for '${args[1]}': ${s.rcode === 'NXDOMAIN' ? 'not found' : 'failure'}`], code: 1 };
      srv = s.order[0].addr;
    }
  }
  if (srv === undefined) return { lines: [...L, ';; communications error to 127.0.0.53#53: connection refused', ';; no servers could be reached', ''], code: 1 };
  const addr = parseIp(name) ?? parseIp6(name);
  const reverse = addr !== null && addr !== undefined;
  // BIND's nslookup asks for A and AAAA; an address becomes a question for the PTR record of its reverse name
  const type = reverse ? 'PTR' : qt || 'A';
  const ask = (n, t) => queryDns(eng, d, n, t, { server: srv, suffix: !reverse });
  const r = ask(reverse ? reverseName(addr) : name, type);
  const trace = lastAsked(r);
  if (r.error === 'timeout' || r.error === 'refused') {
    eng.event({ type: 'dns', host: d.id, name, ok: false, error: r.error });
    const why = `;; communications error to ${fmtAddr(srv)}#53: ${r.error === 'refused' ? 'connection refused' : 'timed out'}`;
    return { lines: [...L, why, why, why, ';; no servers could be reached', ''], trace, code: 1 };
  }
  if (r.rcode === 'SERVFAIL') L.push(`;; Got SERVFAIL reply from ${fmtAddr(srv)}`);
  // a bare address prints no Server header (nor does a successful reverse lookup)
  if (!(reverse && !qt)) L.push(`Server:\t\t${fmtAddr(srv)}`, `Address:\t${fmtAddr(srv)}#53`, '');
  const more = !qt && !reverse && r.rcode === 'NOERROR' ? ask(name, 'AAAA').answers.filter(x => x.type === 'AAAA') : [];
  const hits = [...r.answers, ...more];
  const good = hits.some(x => x.type === type || x.type === 'AAAA' || type === 'ANY');
  let code = 0;
  if (hits.length) {
    if (!r.aa) L.push('Non-authoritative answer:');
    for (const x of hits) {
      if (x.type === 'A') L.push(`Name:\t${x.name}`, `Address: ${fmtIp(x.addr)}`);
      else if (x.type === 'AAAA') L.push(`Name:\t${x.name}`, `Address: ${fmtIp6(x.addr6)}`);
      else if (x.type === 'SOA') L.push(x.name, `\torigin = ${x.soa.mname}`, `\tmail addr = ${x.soa.rname}`, `\tserial = ${x.soa.serial}`, `\trefresh = ${x.soa.refresh}`, `\tretry = ${x.soa.retry}`, `\texpire = ${x.soa.expire}`, `\tminimum = ${x.soa.minimum}`);
      else if (x.type === 'TXT') L.push(`${x.name}\ttext = "${x.text}"`);
      else if (x.type === 'MX') L.push(`${x.name}\tmail exchanger = ${x.pref} ${x.target}.`);
      else L.push(`${x.name}\t${{ NS: 'nameserver', CNAME: 'canonical name', PTR: 'name' }[x.type]} = ${x.target}.`);
    }
    L.push('');
  } else if (r.rcode === 'NOERROR') L.push(`*** Can't find ${name}: No answer`, '');
  else { L.push(`** server can't find ${reverse ? r.qname : name.replace(/(.)\.$/, '$1')}: ${r.rcode}`, ''); code = 1; }
  if (reverse && r.rcode === 'NXDOMAIN') L.push(trainer(`this was a reverse lookup (the PTR record of ${r.qname}). Nobody published reverse names for this network. That is common, and no fault.`));
  eng.event({ type: 'dns', host: d.id, name, server: srv, ok: good, addr: r.answers.find(x => x.type === 'A')?.addr, rcode: r.rcode, aa: r.aa, qtype: type });
  return { lines: L, trace, code };
}

// ------------------------------------------------------------------ curl

export function curlLinux(eng, d, args) {
  const run = curlRun(eng, d, args);
  if (run.usage) return { lines: run.usage, code: run.code };
  const { o, url, r } = run;
  const u = parseUrl(url);
  const V = []; // -v: what curl says about the connection
  const part = { head: [], body: null, err: [], code: 0 };
  const giveUp = r.stage === 'connect' && r.error.code === 28 ? curlTimeout(o, u) : null;
  if (o.v && r.attempts) {
    // ---- ipv6: curl 8.5 verbose resolver summary and Happy Eyeballs attempts (Linux errno wording)
    if (!r.lookup?.literal) V.push(`* Host ${u.host}:${u.port} was resolved.`, `* IPv6: ${r.lookup.v6.length ? r.lookup.v6.map(fmtIp6).join(', ') : '(none)'}`, `* IPv4: ${r.lookup.v4.length ? r.lookup.v4.map(fmtIp).join(', ') : '(none)'}`);
    for (const at of r.attempts) {
      V.push(`*   Trying ${at.family === 6 ? `[${fmtIp6(at.addr)}]` : fmtIp(at.addr)}:${u.port}...`);
      if (at.ok) continue;
      const p = at.probe;
      const who = () => `${fmtAddr(at.addr)} port ${u.port} from ${fmtAddr(p.fwd.pkt.src)} port ${at.sport} failed:`;
      if (p.status === 'local-error') V.push(`* Immediate connect fail for ${fmtAddr(at.addr)}: Network is unreachable`);
      else if (p.kind === 'rst') V.push(`* connect to ${who()} Connection refused`);
      else if (p.status === 'ok' && /unreachable/.test(p.kind)) V.push(`* connect to ${who()} ${p.kind === 'net-unreachable' ? 'Network is unreachable' : 'No route to host'}`);
    }
    if (r.stage !== 'connect' && r.stage !== 'resolve') V.push(`* Connected to ${u.host} (${fmtAddr(r.ip)}) port ${u.port}`);
  }
  if (r.stage === 'parse') Object.assign(part, { err: ['curl: (3) URL rejected: Malformed input to a URL function'], code: 3 });
  else if (r.stage === 'resolve') Object.assign(part, { err: [`curl: (6) Could not resolve host: ${u.host}`], code: 6 });
  else if (r.stage === 'connect') {
    part.code = r.error.code;
    part.err = [giveUp ?? (r.error.code === 28 ? `curl: (28) Failed to connect to ${u.host} port ${u.port} after 13${String(Math.floor(eng.rand() * 9000)).padStart(4, '0')} ms: Couldn't connect to server` : `curl: (7) Failed to connect to ${u.host} port ${u.port} after ${r.connect?.reason === 'arp-fail' ? 3050 + Math.floor(eng.rand() * 20) : 0} ms: Couldn't connect to server`)];
    if (o.v) V.push(`* ${part.err[0].replace(/^curl: \(\d+\) /, '')}`, '* Closing connection');
  } else if (r.stage === 'tls') Object.assign(part, { err: [r.error.problem === 'expired' ? 'curl: (60) SSL certificate problem: certificate has expired' :
    r.error.problem === 'untrusted' ? 'curl: (60) SSL certificate problem: unable to get local issuer certificate' :
      `curl: (60) SSL: no alternative certificate subject name matches target host name '${u.host}'`, 'More details here: https://curl.se/docs/sslcerts.html', '', 'curl failed to verify the legitimacy of the server and therefore could not', 'establish a secure connection to it. To learn more about this situation and', 'how to fix it, please visit the web page mentioned above.'], code: 60 });
  else if (!r.status) {
    Object.assign(part, { err: [curlNoAnswer(r, u, false)], code: r.error.code });
    if (o.v && u.scheme === 'http') V.push(`> ${o.I ? 'HEAD' : 'GET'} ${u.path} HTTP/1.1`, `> Host: ${hostHeader(o, u)}`, `> User-Agent: ${o.A ?? 'curl/8.5.0'}`, '> Accept: */*', '> ', `* ${part.err[0].replace(/^curl: \(\d+\) /, '')}`, '* Closing connection');
  }
  else {
    const reason = httpReason(r.status);
    const w = wallClock(eng.s.t);
    const headers = ['Server: nginx/1.24.0 (Ubuntu)', `Date: ${w.dow.slice(0, 3)}, ${p2(w.day)} ${w.mon} ${w.year} ${p2(w.hh)}:${p2(w.mm)}:${p2(w.ss)} GMT`, `Content-Type: ${r.type}`, `Content-Length: ${r.body.length}`, 'Connection: keep-alive'];
    if (o.v) V.push(`> ${o.I ? 'HEAD' : 'GET'} ${u.path} HTTP/1.1`, `> Host: ${hostHeader(o, u)}`, `> User-Agent: ${o.A ?? 'curl/8.5.0'}`, '> Accept: */*', '> ', `< HTTP/1.1 ${r.status} ${reason}`, ...headers.map(h => `< ${h}`), '< ');
    if (o.i || o.I) part.head = [`HTTP/1.1 ${r.status} ${reason}`, ...headers, ''];
    if (!o.I) part.body = r.body;
  }
  const out = curlOutput(o, r, part);
  eng.event({ type: 'http', host: d.id, ...(o.k ? {insecure:true} : {}), ...(r.access ? {access:r.access} : {}), ...(r.board ? {board:r.board} : {}), url: url.toLowerCase(), hostname: u?.host, ip: r.ip, ok: !!r.ok, status: r.status ?? null, stage: r.stage, code: r.error?.code ?? null, ...(r.family === 6 ? { family: 6 } : {}) });
  const L = [...V, ...out.lines];
  // -v talks on stderr. A body that does not end its line waits in the output buffer until curl ends, so it comes last.
  if (o.v && r.stage === 'http' && r.status) L.splice(part.body !== null && o.o === undefined && !o.O ? V.length + part.head.length : L.length, 0, `* Connection #0 to host ${u.host} left intact`);
  return { lines: L, trace: r.connect, code: out.code };
}

// ------------------------------------------------------------------ ss (iproute2)

const PROC = { 'isc-dhcp-server': 'dhcpd', named: 'named', nginx: 'nginx', sshd: 'sshd', rtsp: 'nvr', chrony:'chronyd', rsyslog:'rsyslogd' };
const PORT_NAME = { 22: 'ssh', 53: 'domain', 67: 'bootps', 80: 'http', 443: 'https', 554: 'rtsp', 8080: 'http-alt' };

/** Sockets the engine knows: the simulated services, and the connections of the player's own commands in TIME-WAIT. */
export function ssCmd(eng, d, args) {
  const { opt, rest, bad } = unixOptions(args, { short: 'hVnralomepiKsEZzNbt0uwdxSMH46f:A:D:F:O', long: { tcp: 't', udp: 'u', listening: 'l', all: 'a', numeric: 'n', processes: 'p', ipv4: '4', ipv6: '6', summary: 's', 'no-header': 'H', help: 'h', extended: 'e', memory: 'm', info: 'i', options: 'o', unix: 'x' } });
  if (bad) return { lines: [bad.startsWith('--') ? `ss: unrecognized option '${bad}'` : `ss: invalid option -- '${bad.slice(1, 2)}'`, 'Usage: ss [ OPTIONS ]', '       ss [ OPTIONS ] [ FILTER ]', '   -n, --numeric       do not resolve service names', '   -a, --all           display all sockets', '   -l, --listening     display listening sockets', '   -p, --processes     show process using socket', '   -4, --ipv4          display only IP version 4 sockets', '   -6, --ipv6          display only IP version 6 sockets', '   -t, --tcp           display only TCP sockets', '   -u, --udp           display only UDP sockets'], code: 255 };
  if (opt.x || opt.s) return { lines: [simNote(`ss ${opt.x ? '-x' : '-s'} is real, but only TCP and UDP sockets are simulated. Try "ss -tulpn".`)], code: 0 };
  const own = hostAddr(eng, d);
  const rows = [];
  const add = (proto, state, sendQ, local, port, peer, rport, proc) => rows.push({ proto, state, sendQ, local, port, peer, rport, proc, v6: /^\[/.test(local) });
  for (const [key, svc] of Object.entries(d.services || {})) {
    if (!svc.active) continue;
    const proc = PROC[key] || key;
    const who = n => `users:(("${proc}",pid=${pidOf(d, proc)},fd=${n}))`;
    for (const l of svc.listen || []) {
      const udp = l.proto === 'udp';
      const state = udp ? 'UNCONN' : 'LISTEN';
      const queue = udp ? 0 : { named: 10, sshd: 4096, nginx: 511 }[proc] ?? 4096;
      if (l.family !== 6) add(l.proto, state, queue, key === 'named' && own.addr !== null ? fmtIp(own.addr) : '0.0.0.0', l.port, '0.0.0.0', '*', who(3 + l.port % 7));
      // ---- ipv6: dual-stack listeners also hold an IPv6 socket
      if (l.family !== 4 && svc.kind !== 'dhcp' && hostAddr6(eng, d).enabled) add(l.proto, state, queue, '[::]', l.port, '[::]', '*', who(4 + l.port % 7));
    }
  }
  const text = a => (typeof a === 'string' ? `[${fmtIp6(a)}]` : fmtIp(a));
  for (const c of recentTcp(eng, d, 60)) add('tcp', 'TIME-WAIT', 0, text(c.src), c.sport, text(c.dst), c.dport, '');
  // like the real filter: without -t or -u every protocol; without -l or -a only connected sockets
  const both = !opt.t && !opt.u;
  const port = /(?:sport|src)\s*=?=?\s*:(\w+)/.exec(rest.join(' '))?.[1];
  const want = port === undefined ? null : Number(port) || Number(Object.keys(PORT_NAME).find(k => PORT_NAME[k] === port));
  const sel = rows.filter(x => (both || (opt.t && x.proto === 'tcp') || (opt.u && x.proto === 'udp'))
    && (!(opt['4'] || opt['6']) || (opt['6'] ? x.v6 : !x.v6))
    && (opt.a || (opt.l ? x.state === 'LISTEN' || x.state === 'UNCONN' : x.state === 'ESTAB'))
    && (want === null || x.port === want));
  const order = { udp: 0, tcp: 1 };
  sel.sort((a, b) => order[a.proto] - order[b.proto]);
  const pn = p => (opt.n || !PORT_NAME[p] ? String(p) : PORT_NAME[p]);
  const netid = both || (opt.t && opt.u);
  const stateCol = !(opt.u && !opt.t && !opt.a && !opt.l);
  const cells = sel.map(x => [netid ? x.proto : null, stateCol ? x.state : null, '0', String(x.sendQ), `${x.local}:${pn(x.port)}`, `${x.peer}:${pn(x.rport)}`, opt.p ? x.proc : '']);
  const head = [netid ? 'Netid' : null, stateCol ? 'State' : null, 'Recv-Q', 'Send-Q', 'Local Address:Port', 'Peer Address:Port', 'Process'];
  const table = opt.H ? cells : [head, ...cells];
  const width = head.map((_, i) => Math.max(...[head, ...cells].map(r => (r[i] ?? '').length)));
  const right = new Set([4, 5]);
  const lines = table.map(r => r.map((c, i) => (c === null ? null : i === 6 ? c : right.has(i) ? c.padStart(width[i]) : c.padEnd(width[i]))).filter(c => c !== null).join(' ').trimEnd());
  if (!sel.length && !opt.l && !opt.a) lines.push(trainer('ss without -l or -a lists only established connections. Use "ss -tulpn" to see which services listen on which port.'));
  return { lines, code: 0 };
}
