// curl's command line, shared by the Windows and Linux consoles (the same program on both; only TLS and errno texts
// differ). Texts checked against curl 8.5.0 on Ubuntu 24.04 and the source of 8.9.1 (Windows).
import { fmtAddr } from '../engine/ipv6.js';
import { httpRequest } from '../engine/services.js';
import { wallClock } from '../engine/engine.js';
import { unixOptions } from './shell.js';

const SPEC = {
  short: 'sSfkvIiL46#gNOVhMm:o:w:H:A:X:d:u:e:x:b:c:T:F:r:E:',
  long: {
    silent: 's', 'show-error': 'S', fail: 'f', insecure: 'k', verbose: 'v', head: 'I', include: 'i', 'show-headers': 'i', location: 'L', ipv4: '4', ipv6: '6',
    'progress-bar': '#', 'remote-name': 'O', 'max-time:': 'm', 'connect-timeout:': 'ct', 'output:': 'o', 'write-out:': 'w', 'header:': 'H', 'user-agent:': 'A',
    'request:': 'X', 'data:': 'd', 'data-raw:': 'd', 'user:': 'u', 'referer:': 'e', 'proxy:': 'x', 'cookie:': 'b', 'resolve:': 'resolve', 'noproxy:': 'noproxy',
    'http1.1': 'h11', http2: 'h2', compressed: 'z', version: 'V', help: 'h', manual: 'M', 'no-progress-meter': 's-meter', 'retry:': 'retry', 'cacert:': 'cacert', url: 'url',
  },
};
// accepted by the real program, but without an effect in this simulator
const NO_EFFECT = { X: '-X', d: '-d', u: '-u', x: '-x', b: '-b', c: '-c', T: '-T', F: '-F', r: '-r', E: '-E', resolve: '--resolve', retry: '--retry', cacert: '--cacert' };

const REAL_SCHEMES = new Set(['ftp', 'ftps', 'sftp', 'scp', 'tftp', 'telnet', 'smtp', 'smtps', 'imap', 'imaps', 'pop3', 'pop3s', 'ldap', 'ldaps', 'smb', 'rtsp', 'mqtt', 'dict', 'gopher', 'file', 'ws', 'wss']);

// What `curl --help` lists, as curl 8.5.0 printed it here and as the source of 8.9.1 has it (two texts differ).
const helpList = windows => [['-d, --data <data>', 'HTTP POST data'], ['-f, --fail', 'Fail fast with no output on HTTP errors'], ['-h, --help <category>', 'Get help for commands'],
  ['-i, --include', windows ? 'Include response headers in output' : 'Include protocol response headers in the output'], ['-o, --output <file>', 'Write to file instead of stdout'],
  ['-O, --remote-name', windows ? 'Write output to file named as remote file' : 'Write output to a file named as the remote file'], ['-s, --silent', 'Silent mode'], ['-T, --upload-file <file>', 'Transfer local FILE to destination'],
  ['-u, --user <user:password>', 'Server user and password'], ['-A, --user-agent <name>', 'Send User-Agent <name> to server'], ['-v, --verbose', 'Make the operation more talkative'], ['-V, --version', 'Show version number and quit'],
].map(([opt, text]) => ` ${opt.padEnd(26)}${windows ? '  ' : ' '}${text}`);
const curlHelp = windows => ['Usage: curl [options...] <url>', ...helpList(windows), '', ...(windows
  ? ['This is not the full help; this menu is split into categories.', 'Use "--help category" to get an overview of all categories, which are:', 'auth, connection, curl, deprecated, dns, file, ftp, global, http, imap, ldap, output, pop3, post, proxy, scp, sftp, ', 'smtp, ssh, telnet, tftp, timeout, tls, upload, verbose.', 'For all options use the manual or "--help all".']
  : ['This is not the full help, this menu is stripped into categories.', 'Use "--help category" to get an overview of all categories.', 'For all options use the manual or "--help all".']),
{ t: 'note', sim: true, text: 'simulator: these options work here too: -I (headers only), -k (ignore certificate errors), -4 and -6, -H, -S, -m and --connect-timeout (seconds), -w (format).' }];
/** The version each system's curl names, also in its User-Agent. */
export const curlVersion = d => (d.os === 'windows' ? '8.9.1' : '8.5.0');

/** Run curl. Returns { usage } for a bad command line, else { o, url, r } with the request already made. */
export function curlRun(eng, d, args) {
  const more = "curl: try 'curl --help' or 'curl --manual' for more information";
  const { opt: o, rest, bad, missing } = unixOptions(args, SPEC);
  if (bad) return { usage: [`curl: option ${bad}: is unknown`, more], code: 2 };
  if (missing) return { usage: [`curl: option ${missing}: requires parameter`, more], code: 2 };
  if (o.h) return { usage: rest.length ? [{ t: 'note', sim: true, text: 'simulator: only the short list of "curl --help" is simulated, not the list of a category.' }] : curlHelp(d.os === 'windows'), code: 0 };
  if (o.M) return { usage: [{ t: 'note', sim: true, text: 'simulator: curl --manual prints the whole manual on a real system. It is not included here.' }], code: 0 };
  if (o.V) {
    const v = curlVersion(d);
    return { usage: [d.os === 'windows' ? `curl ${v} (Windows) libcurl/${v} Schannel` : `curl ${v} (x86_64-pc-linux-gnu) libcurl/${v} OpenSSL/3.0.13`,
      { t: 'note', sim: true, text: 'simulator: the real line goes on with more libraries, and lines with the release date, protocols and features follow.' }], code: 0 };
  }
  for (const [k, name] of [['m', '-m'], ['ct', '--connect-timeout']]) if (o[k] !== undefined && !(Number(o[k]) >= 0)) return { usage: [`curl: option ${name}: expected a proper numerical parameter`, more], code: 2 };
  if (!rest.length) return { usage: [more], code: 2 };
  const scheme = /^([a-z][a-z0-9+.-]*):\/\//i.exec(rest[0])?.[1].toLowerCase();
  const url = scheme ? rest[0] : `http://${rest[0]}`;
  if (scheme && !['http', 'https'].includes(scheme)) {
    return REAL_SCHEMES.has(scheme) ? { usage: [{ t: 'note', sim: true, text: `simulator: curl does speak ${scheme}, but only http:// and https:// are simulated here.` }], code: 1 } : { usage: [`curl: (1) Protocol "${scheme}" not supported or disabled in libcurl`], code: 1 };
  }
  if (Number(/^https?:\/\/[^/]*:(\d+)(?:\/|$)/i.exec(url)?.[1] ?? 80) > 65535) return { usage: ['curl: (3) URL rejected: Port number was not a decimal number between 0 and 65535'], code: 3 };
  const host = /^host:\s*(\S+)/i.exec(o.H || '')?.[1];
  const r = httpRequest(eng, d, url, { insecure: !!o.k, family: o['6'] ? 6 : o['4'] ? 4 : undefined, host });
  return { o, url, r };
}

/** The timeout error when -m or --connect-timeout ends the wait before the system does; null if neither was given. */
export function curlTimeout(o, u) {
  const ms = s => Math.round(Number(s) * 1000) + 2;
  if (o.m !== undefined && !(Number(o.ct) < Number(o.m))) return `curl: (28) Connection timed out after ${ms(o.m)} milliseconds`;
  if (o.ct !== undefined) return `curl: (28) Failed to connect to ${u.typed} port ${u.port} after ${ms(o.ct)} ms: Timeout was reached`;
  return null;
}

/** The Host header: the port stands in it unless it is the scheme's own. */
export const hostHeader = (o, u) => /^host:\s*(\S+)/i.exec(o.H || '')?.[1] ?? `${u.typed.includes(':') ? `[${u.typed}]` : u.typed}${u.port === (u.scheme === 'https' ? 443 : 80) ? '' : `:${u.port}`}`;

/** The connection was made, but no HTTP answer came: what curl says about it. Linux texts from curl 8.5.0. */
export function curlNoAnswer(r, u, windows) {
  const { code, talks } = r.error;
  if (code !== 35) return `curl: (${code}) ${code === 56 ? `Recv failure: Connection ${windows ? 'was reset' : 'reset by peer'}` : r.error.msg}`;
  if (windows) return `curl: (35) schannel: ${talks === 'ssh' || talks === 'http' ? 'next InitializeSecurityContext failed: SEC_E_INVALID_TOKEN (0x80090308) - The token supplied to the function is invalid' : 'failed to receive handshake, SSL/TLS connection failed'}`;
  return `curl: (35) ${talks === 'ssh' || talks === 'http' ? 'OpenSSL/3.0.13: error:0A00010B:SSL routines::wrong version number' : `OpenSSL SSL_connect: SSL_ERROR_SYSCALL in connection to ${u.typed}:${u.port} `}`;
}

/** The response headers that every page here comes with, as nginx on Ubuntu sends them. */
export function httpHeaders(r, t) {
  const w = wallClock(t), p2 = n => String(n).padStart(2, '0');
  return ['Server: nginx/1.24.0 (Ubuntu)', `Date: ${w.dow.slice(0, 3)}, ${p2(w.day)} ${w.mon} ${w.year} ${p2(w.hh)}:${p2(w.mm)}:${p2(w.ss)} GMT`, `Content-Type: ${r.type}`, `Content-Length: ${r.size ?? r.body.length}`, `Connection: ${r.close ? 'close' : 'keep-alive'}`];
}

/** The words behind a status as nginx sends them; its 503 is wordier than the standard's "Service Unavailable". */
export const httpReason = status => ({ 200: 'OK', 301: 'Moved Permanently', 400: 'Bad Request', 401: 'Unauthorized', 403: 'Forbidden', 404: 'Not Found', 503: 'Service Temporarily Unavailable' })[status] || '';

const METER = ['  % Total    % Received % Xferd  Average Speed   Time    Time     Time  Current', '                                 Dload  Upload   Total   Spent    Left  Speed'];

/**
 * What curl prints around a finished request, given the OS-specific parts: head (response headers or []), body, err
 * (the "curl: (n) ..." lines, [] if it worked) and code (the exit code). Applies -s -S -f -o -w.
 */
export function curlOutput(o, r, { head = [], body = null, err = [], code = 0 }) {
  const L = [];
  let size = body === null ? 0 : r.size ?? body.length;
  const ended = body?.endsWith('\n'); // most bodies here do not end their last line
  if (ended) body = body.slice(0, -1);
  if (o.f && r.status >= 400) { err = [`curl: (22) The requested URL returned error: ${r.status}`]; code = 22; head = []; body = null; size = 0; }
  const quiet = !!o.s;
  const toFile = o.o !== undefined || o.O;
  if (toFile && !quiet && !o['s-meter']) {
    const pad = (x, n) => String(x).padStart(n);
    const speed = r.rttMs ? Math.min(99999, Math.round(size / (r.rttMs / 1000))) : 0;
    L.push(...METER, `${pad(size ? 100 : 0, 3)} ${pad(size, 5)}  ${pad(size ? 100 : 0, 3)} ${pad(size, 5)}    0     0 ${pad(speed, 6)}      0 --:--:-- --:--:-- --:--:-- ${pad(speed, 5)}`);
  }
  if (!toFile) { L.push(...head); if (body !== null && body !== '') L.push(body); }
  if (err.length && (!quiet || o.S)) L.push(...err);
  if (o.w !== undefined) {
    const vars = {
      http_code: String(r.status ?? 0).padStart(3, '0'), response_code: String(r.status ?? 0).padStart(3, '0'), remote_ip: r.ip !== undefined && r.stage !== 'connect' ? fmtAddr(r.ip) : '', remote_port: r.stage === 'http' ? r.url.port : 0,
      content_type: r.type ?? '', size_download: size, scheme: r.url ? r.url.scheme : '', num_connects: r.stage === 'http' ? 1 : 0, exitcode: code, errormsg: err[0]?.replace(/^curl: \(\d+\) /, '') ?? '', url: r.url ? `${r.url.scheme}://${r.url.host}${r.url.path}` : '',
      time_total: ((r.rttMs ?? 0) / 1000 * 2).toFixed(6), time_connect: ((r.connect?.rttMs ?? 0) / 1000).toFixed(6), time_namelookup: '0.000000', time_starttransfer: ((r.rttMs ?? 0) / 1000 * 2).toFixed(6), time_appconnect: (r.url?.scheme === 'https' ? (r.rttMs ?? 0) / 1000 * 1.5 : 0).toFixed(6), http_version: '1.1',
    };
    vars.url_effective = vars.url;
    const text = o.w.replace(/%\{([^}]+)\}/g, (_, k) => (k in vars ? vars[k] : '')).replace(/%%/g, '%').replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/\\r/g, '');
    // it continues the last line of output, like the real program
    const join = !toFile && body && !ended && !err.length ? L.pop() : '';
    L.push(...(join + text).replace(/\n$/, '').split('\n'));
  }
  const idle = Object.keys(NO_EFFECT).filter(k => k in o).map(k => NO_EFFECT[k]);
  if (idle.length) L.push({ t: 'note', sim: true, text: `simulator: ${idle.join(', ')} ${idle.length > 1 ? 'are real options' : 'is a real option'} of curl, but ${idle.length > 1 ? 'they have' : 'it has'} no effect here: the request went out as a plain ${o.I ? 'HEAD' : 'GET'}.` });
  if (o.o !== undefined && !/^(nul|\/dev\/null)$/i.test(o.o)) L.push({ t: 'note', sim: true, text: `simulator: the body would now be in the file ${o.o}. The simulator does not keep it.` });
  return { lines: L, code };
}
