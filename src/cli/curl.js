// curl's command line, shared by the Windows and Linux consoles (the same program on both; only TLS and errno texts
// differ). Texts checked against curl 8.5.0 on Ubuntu 24.04.
import { fmtAddr } from '../engine/ipv6.js';
import { httpRequest } from '../engine/services.js';
import { unixOptions } from './shell.js';

const SPEC = {
  short: 'sSfkvIiL46#gNOm:o:w:H:A:X:d:u:e:x:b:c:T:F:r:E:',
  long: {
    silent: 's', 'show-error': 'S', fail: 'f', insecure: 'k', verbose: 'v', head: 'I', include: 'i', 'show-headers': 'i', location: 'L', ipv4: '4', ipv6: '6',
    'progress-bar': '#', 'remote-name': 'O', 'max-time:': 'm', 'connect-timeout:': 'ct', 'output:': 'o', 'write-out:': 'w', 'header:': 'H', 'user-agent:': 'A',
    'request:': 'X', 'data:': 'd', 'data-raw:': 'd', 'user:': 'u', 'referer:': 'e', 'proxy:': 'x', 'cookie:': 'b', 'resolve:': 'resolve', 'noproxy:': 'noproxy',
    'http1.1': 'h11', http2: 'h2', compressed: 'z', 'no-progress-meter': 's-meter', 'retry:': 'retry', 'cacert:': 'cacert', url: 'url',
  },
};
// accepted by the real program, but without an effect in this simulator
const NO_EFFECT = { X: '-X', d: '-d', u: '-u', x: '-x', b: '-b', c: '-c', T: '-T', F: '-F', r: '-r', E: '-E', resolve: '--resolve', retry: '--retry', cacert: '--cacert' };

const REAL_SCHEMES = new Set(['ftp', 'ftps', 'sftp', 'scp', 'tftp', 'telnet', 'smtp', 'smtps', 'imap', 'imaps', 'pop3', 'pop3s', 'ldap', 'ldaps', 'smb', 'rtsp', 'mqtt', 'dict', 'gopher', 'file', 'ws', 'wss']);

/** Run curl. Returns { usage } for a bad command line, else { o, url, r } with the request already made. */
export function curlRun(eng, d, args) {
  const more = "curl: try 'curl --help' or 'curl --manual' for more information";
  const { opt: o, rest, bad, missing } = unixOptions(args, SPEC);
  if (bad) return { usage: [`curl: option ${bad}: is unknown`, more], code: 2 };
  if (missing) return { usage: [`curl: option ${missing}: requires parameter`, more], code: 2 };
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
  if (o.ct !== undefined) return `curl: (28) Failed to connect to ${u.host} port ${u.port} after ${ms(o.ct)} ms: Timeout was reached`;
  return null;
}

/** The Host header: the port stands in it unless it is the scheme's own. */
export const hostHeader = (o, u) => /^host:\s*(\S+)/i.exec(o.H || '')?.[1] ?? `${u.host}${u.port === (u.scheme === 'https' ? 443 : 80) ? '' : `:${u.port}`}`;

/** The connection was made, but no HTTP answer came: what curl says about it. Linux texts from curl 8.5.0. */
export function curlNoAnswer(r, u, windows) {
  const { code, talks } = r.error;
  if (code !== 35) return `curl: (${code}) ${code === 56 ? `Recv failure: Connection ${windows ? 'was reset' : 'reset by peer'}` : r.error.msg}`;
  if (windows) return `curl: (35) schannel: ${talks === 'ssh' ? 'next InitializeSecurityContext failed: SEC_E_INVALID_TOKEN (0x80090308) - The token supplied to the function is invalid' : 'failed to receive handshake, SSL/TLS connection failed'}`;
  return `curl: (35) ${talks === 'ssh' ? 'OpenSSL/3.0.13: error:0A00010B:SSL routines::wrong version number' : `OpenSSL SSL_connect: SSL_ERROR_SYSCALL in connection to ${u.host}:${u.port} `}`;
}

/** The words behind a status as nginx sends them; its 503 is wordier than the standard's "Service Unavailable". */
export const httpReason = status => ({ 200: 'OK', 301: 'Moved Permanently', 401: 'Unauthorized', 403: 'Forbidden', 404: 'Not Found', 503: 'Service Temporarily Unavailable' })[status] || '';

const METER = ['  % Total    % Received % Xferd  Average Speed   Time    Time     Time  Current', '                                 Dload  Upload   Total   Spent    Left  Speed'];

/**
 * What curl prints around a finished request, given the OS-specific parts: head (response headers or []), body, err
 * (the "curl: (n) ..." lines, [] if it worked) and code (the exit code). Applies -s -S -f -o -w.
 */
export function curlOutput(o, r, { head = [], body = null, err = [], code = 0 }) {
  const L = [];
  let size = body === null ? 0 : body.length;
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
    const join = !toFile && body && !err.length ? L.pop() : '';
    L.push(...(join + text).replace(/\n$/, '').split('\n'));
  }
  const idle = Object.keys(NO_EFFECT).filter(k => k in o).map(k => NO_EFFECT[k]);
  if (idle.length) L.push({ t: 'note', sim: true, text: `simulator: ${idle.join(', ')} ${idle.length > 1 ? 'are real options' : 'is a real option'} of curl, but ${idle.length > 1 ? 'they have' : 'it has'} no effect here: the request went out as a plain ${o.I ? 'HEAD' : 'GET'}.` });
  if (o.o !== undefined && !/^(nul|\/dev\/null)$/i.test(o.o)) L.push({ t: 'note', sim: true, text: `simulator: the body would now be in the file ${o.o}. The simulator does not keep it.` });
  return { lines: L, code };
}
