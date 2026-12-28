// ---- ospf (Act II): SSH in-band management (N10-009 3.5). Client and server checks for nested console sessions.
// The connection is a real TCP 22 probe through the simulated network (routing, NAT, ACLs all apply); the server side
// enforces the IOS vty transport and access-class. Session nesting itself lives in cli/index.js.
//
// Client wording (see docs/topics/ospf.md for sources): IOS "% Connection timed out; remote host not responding",
// "% Connection refused by remote host", "[Connection to X closed by foreign host]"; OpenSSH
// "ssh: connect to host X port 22: Connection timed out", "(user@host) Password:" for keyboard-interactive
// (OpenSSH >= 8.5, which Windows 11 and Ubuntu 24.04 ship), "user@host's password:" for password authentication.
import { fmtIp, parseIp } from '../engine/ipv4.js';
import { parseIp6 } from '../engine/ipv6.js';
import { resolveName, ownAddresses } from '../engine/services.js';
import { evalAcl } from '../engine/routing.js';

/** Lab credentials for the training network's consoles (shown in the M12 brief and hints). */
export const LAB_LOGIN = { user: 'admin', password: 'nightshift' };

/** Which SSH server a device runs on this port, or null. */
export function sshServerKind(d, port = 22) {
  if (!d || d.powered === false) return null;
  if (d.os === 'ios') return port === 22 && d.kind === 'router' && (d.vty?.transport ?? ['ssh']).includes('ssh') ? 'ios' : null;
  if (d.kind !== 'host') return null;
  const svc = Object.values(d.services || {}).find(s => s.kind === 'ssh' && s.active && (s.listen || []).some(l => l.proto === 'tcp' && l.port === port));
  if (!svc) return null;
  return d.os === 'windows' ? 'windows' : 'linux';
}

const OPENSSH_USAGE = [
  'usage: ssh [-46AaCfGgKkMNnqsTtVvXxYy] [-B bind_interface] [-b bind_address]',
  '           [-c cipher_spec] [-D [bind_address:]port] [-E log_file]',
  '           [-e escape_char] [-F configfile] [-I pkcs11] [-i identity_file]',
  '           [-J destination] [-L address] [-l login_name] [-m mac_spec]',
  '           [-O ctl_cmd] [-o option] [-P tag] [-p port] [-R address]',
  '           [-S ctl_path] [-W host:port] [-w local_tun[:remote_tun]]',
  '           destination [command [argument ...]]',
  '       ssh [-Q query_option]',
];

/** ssh -V, one line. */
export const sshVersion = d => (d.os === 'windows'
  ? ['OpenSSH_for_Windows_8.6p1, LibreSSL 3.4.3', { t: 'note', sim: true, text: 'simulator: Windows updates bring other versions of this line.' }]
  : ['OpenSSH_9.6p1 Ubuntu-3ubuntu13.5, OpenSSL 3.0.13 30 Jan 2024']);

/**
 * Parse OpenSSH client arguments (getopt: letters may stand together, a value may be attached: -p2222). Returns
 * { user, host, port, v6 }, { version }, or { lines } when the program ends there with what it says.
 */
export function parseOpenSsh(args, defaultUser) {
  let user = null;
  let host = null;
  let port = 22;
  let v6 = false;
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (!/^-./.test(a)) {
      if (host !== null) break; // from here on it is the command for the far end
      host = a;
      continue;
    }
    for (let k = 1; k < a.length; k++) {
      const c = a[k];
      if (c === 'V') return { version: true };
      if ('46AaCfGgKkMNnqsTtvXxYy'.includes(c)) { v6 = c === '6' || (v6 && c !== '4'); continue; }
      if (!'BbcDEeFIiJLlmOoPpQRSWw'.includes(c)) return { lines: [`unknown option -- ${c}`, ...OPENSSH_USAGE] };
      const v = a.slice(k + 1) || args[++i];
      if (v === undefined) return { lines: [`option requires an argument -- ${c}`, ...OPENSSH_USAGE] };
      if (c === 'l') user = v;
      if (c === 'p') { port = /^\d+$/.test(v) ? Number(v) : 0; if (port < 1 || port > 65535) return { lines: [`Bad port '${v}'`] }; }
      if ('DJLOQRWw'.includes(c)) return { lines: [{ t: 'note', sim: true, text: `simulator: ssh -${c} is real, but only a login is simulated here.` }] };
      break;
    }
  }
  const at = host?.lastIndexOf('@') ?? -1;
  if (at > 0) { user = user ?? host.slice(0, at); host = host.slice(at + 1); }
  if (!host) return { lines: OPENSSH_USAGE };
  return { user: user ?? defaultUser, host, port, v6 };
}

function openSshError(host, port, why) { return `ssh: connect to host ${host} port ${port}: ${why}`; }

/**
 * Client: open a TCP connection to `host` from device `dev`. client: 'ios' | 'openssh'. v6: ssh -6.
 * Returns { ok:false, lines, stage } or { ok:true, lines, open:{ target, ip, host, user, client, server } }.
 */
export function sshConnect(eng, dev, { user, host, client, port = 22, v6 = false }) {
  const ios = client === 'ios';
  const win = dev.os === 'windows';
  if (v6 || parseIp6(host.replace(/^\[|\]$/g, '').split('%')[0]) !== null) return { ok: false, stage: 'resolve', lines: [{ t: 'note', sim: true, text: 'simulator: ssh works over IPv6 as well, but here only over IPv4. Use the IPv4 address.' }] };
  let ip = parseIp(host) ?? ownAddresses(eng, dev, host)?.v4 ?? null;
  if (ip === null) {
    if (ios) return { ok: false, stage: 'resolve', lines: ['% Unknown command or computer name, or unable to find computer address'] };
    const r = resolveName(eng, dev, host, {});
    if (!r.ok) {
      const why = win ? 'No such host is known.' : r.rcode === 'NXDOMAIN' ? 'Name or service not known' : 'Temporary failure in name resolution';
      return { ok: false, stage: 'resolve', lines: [`ssh: Could not resolve hostname ${host}: ${why}`] };
    }
    ip = r.addr;
  }
  const p = eng.probe({ from: dev.id, dst: ip, proto: 'tcp', dport: port, sport: 40000 + Math.floor(eng.rand() * 20000), record: true });
  const fail = (stage, iosText, osText, note) => {
    eng.event({ type: 'ssh', host: dev.id, ip, ok: false, stage });
    const lines = [ios ? iosText : openSshError(host, port, osText)];
    if (note) lines.push({ t: 'note', text: `trainer: ${note}` });
    return { ok: false, stage, lines };
  };
  // Windows waits through a dead neighbor and through ICMP errors alike; Linux names what it learned.
  if (p.status === 'local-error' && p.reason === 'arp-fail') {
    const nh = p.fwd.nh ?? ip;
    return fail('connect', '% Destination unreachable; gateway or host down', win ? 'Connection timed out' : 'No route to host', `nobody on the local network answered the ARP request for ${fmtIp(nh)}${nh === ip ? '' : `, the next hop on the way to ${fmtIp(ip)}`}.`);
  }
  if (p.status === 'local-error') return fail('connect', '% Destination unreachable; gateway or host down', win ? 'Unknown error' : 'Network is unreachable', `${dev.hostname} has no route to ${fmtIp(ip)}.`);
  if (p.status === 'timeout') {
    const why = p.replyLost ? `the SYN reached ${fmtIp(ip)} but its SYN-ACK never came back (${p.lostReason}): the far end has no working route back to this source.` : `nothing answered (${p.lostReason || 'no reply'}).`;
    return fail('connect', '% Connection timed out; remote host not responding', 'Connection timed out', why);
  }
  if (p.kind === 'net-unreachable' || p.kind === 'host-unreachable') return fail('connect', '% Destination unreachable; gateway or host down', win ? 'Connection timed out' : p.kind === 'host-unreachable' ? 'No route to host' : 'Network is unreachable', `${fmtIp(p.responderIp)} reported "${p.kind === 'host-unreachable' ? 'host' : 'network'} unreachable".`);
  if (p.kind !== 'syn-ack') return fail('refused', '% Connection refused by remote host', 'Connection refused', `the host answered with a TCP reset: it is up, but no SSH server listens on port ${port}.`);
  const target = eng.s.devices[p.fwd.at];
  const server = sshServerKind(target, port);
  if (!server) {
    // Ubuntu's client against nginx was tried; for the other pairs the words are not verified, so the simulator says it.
    const web = Object.values(target.services || {}).some(x => x.kind === 'web' && x.active && x.listen?.some(l => l.port === port));
    eng.event({ type: 'ssh', host: dev.id, ip, ok: false, stage: 'banner' });
    return { ok: false, stage: 'banner', lines: dev.os === 'linux' && web
      ? [`Connection closed by ${fmtIp(ip)} port ${port}`, { t: 'note', text: `trainer: port ${port} is open, but a web server listens there and no SSH server.` }]
      : [{ t: 'note', sim: true, text: `simulator: TCP port ${port} on ${fmtIp(ip)} is open, but what listens there is not an SSH server. The connection ends without a login.` }] };
  }
  // IOS vty access-class: checked against the source address the router sees (after any NAT on the way).
  if (server === 'ios' && target.vty?.acl) {
    const seen = p.fwd.pkt.src;
    const r = evalAcl(target, target.vty.acl, { proto: 'tcp', src: seen, dst: ip, sport: p.fwd.pkt.sport, dport: 22, flags: ['syn'] }, true);
    if (!r.permit) return { ...fail('refused', '% Connection refused by remote host', 'Connection refused', `${target.hostname} refused the session: its vty access-class ${target.vty.acl} does not permit source ${fmtIp(seen)}.`), sourceDenied:true };
  }
  eng.event({ type: 'ssh', host: dev.id, ip, ok: true, stage: 'connect', target: target.id });
  return { ok: true, lines: [], open: { target: target.id, ip, host, user, client, server, from: p.fwd.pkt.src, ...(port === 22 ? {} : { port }) } };
}

/** Prompt the client shows while waiting for the password. */
export function passwordPrompt(o) {
  if (o.client === 'ios') return 'Password:';
  if (o.server === 'ios') return `(${o.user}@${o.host}) Password:`;
  return `${o.user}@${o.host}'s password:`;
}

/** Check a password attempt. Returns { ok, lines, closed }. */
export function sshAuth(o, password) {
  if (o.user === LAB_LOGIN.user && password === LAB_LOGIN.password) return { ok: true, lines: [] };
  o.tries = (o.tries || 0) + 1;
  if (o.tries < 3) return { ok: false, lines: o.client === 'openssh' && o.server !== 'ios' ? ['Permission denied, please try again.'] : [] };
  if (o.client === 'ios') return { ok: false, closed: true, lines: ['% Authentication failed.', '', `[Connection to ${o.host} closed by foreign host]`] };
  const methods = o.server === 'ios' ? 'keyboard-interactive,password' : o.server === 'windows' ? 'publickey,password,keyboard-interactive' : 'publickey,password';
  return { ok: false, closed: true, lines: [`${o.user}@${o.host}: Permission denied (${methods}).`] };
}

/** What the remote side prints right after login. */
export function loginBanner(eng, o) {
  if (o.server === 'linux') return ['Welcome to Ubuntu 24.04.1 LTS (GNU/Linux 6.8.0-45-generic x86_64)', '', ' * Documentation:  https://help.ubuntu.com', ' * Management:     https://landscape.canonical.com', ' * Support:        https://ubuntu.com/pro', '', 'Last login: Thu Oct 15 01:12:44 2026 from 10.0.0.5'];
  if (o.server === 'windows') return ['Microsoft Windows [Version 10.0.26100.2033]', '(c) Microsoft Corporation. All rights reserved.', ''];
  return [''];
}

/** Client output when the remote side closes the session normally. */
export function closeLines(o, remoteLines = []) {
  if (o.client === 'ios') return ['', `[Connection to ${o.host} closed by foreign host]`];
  if (o.server === 'ios') return [`Connection to ${o.host} closed by remote host.`, `Connection to ${o.host} closed.`];
  return [...remoteLines, `Connection to ${o.host} closed.`];
}

/** Does the TCP path of an open session still work (client -> server and back)? */
export function sshPathOk(eng, fromDev, o) {
  const p = eng.probe({ from: fromDev, dst: o.ip, proto: 'tcp', dport: o.port ?? 22, sport: 40000 });
  return p.status === 'ok' && p.kind === 'syn-ack' && p.fwd.at === o.target;
}

/** Client output when the session's path broke under it. */
export function lostLines(o) {
  const note = { t: 'note', text: `trainer: ${o.host} stopped answering: the path this SSH session runs over is broken (often the change just made on the far end). A real client freezes until TCP gives up; here the session drops at once. Reconnect from a path that still works, or use the console.` };
  if (o.client === 'ios') return [note, '', `[Connection to ${o.host} closed by foreign host]`];
  return [note, 'client_loop: send disconnect: Broken pipe'];
}
