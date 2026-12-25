// Parser for ISC dhcpd.conf (4.4): the part of the language that serves IPv4 addresses.
//
// It accepts and refuses the same files as "dhcpd -t" and reports the same messages, including the ones that follow
// from the first mistake: dhcpd does not stop at an error, it skips to the end of the statement and goes on, so one
// missing ";" is usually reported once where it was noticed and several times further down. Reading past those is part
// of the skill the game teaches. The behaviour was checked against the real program: tests/unit/tools-conformance.test.js
// replays docs/lab/out/dhcpd-t*.txt.
//
// Understood: subnet, shared-network, pool, group, host, range, every standard option, the server's parameters,
// authoritative, allow/deny. Accepted without effect: include, class, key, zone, failover, if/on/switch blocks.
// The result is plain JSON (it lives in the engine state): enclosing scopes are referenced by id.
import { parseIp, maskToPrefix, fmtIp } from '../ipv4.js';

const table = text => Object.fromEntries(text.trim().split(/\s+/).map(x => { const i = x.indexOf(':'); return [x.slice(0, i), x.slice(i + 1)]; }));

// Name and value format of each DHCP option (common/tables.c) and server parameter (server/stables.c).
// I address, l L signed/unsigned 32 bit, s S 16 bit, b B 8 bit, T time, f flag, t text, X text or hex bytes, D domain list,
// N(names) one of a list, U name, E sub-options; A repeats the whole value after a comma, a the last part, o is optional.
const OPTIONS = table(`subnet-mask:I time-offset:l routers:IA time-servers:IA ien116-name-servers:IA domain-name-servers:IA log-servers:IA
  cookie-servers:IA lpr-servers:IA impress-servers:IA resource-location-servers:IA host-name:t boot-size:S merit-dump:t domain-name:t
  swap-server:I root-path:t extensions-path:t ip-forwarding:f non-local-source-routing:f policy-filter:IIA max-dgram-reassembly:S
  default-ip-ttl:B path-mtu-aging-timeout:L path-mtu-plateau-table:SA interface-mtu:S all-subnets-local:f broadcast-address:I
  perform-mask-discovery:f mask-supplier:f router-discovery:f router-solicitation-address:I static-routes:IIA trailer-encapsulation:f
  arp-cache-timeout:L ieee802-3-encapsulation:f default-tcp-ttl:B tcp-keepalive-interval:L tcp-keepalive-garbage:f nis-domain:t
  nis-servers:IA ntp-servers:IA vendor-encapsulated-options:E netbios-name-servers:IA netbios-dd-server:IA netbios-node-type:B
  netbios-scope:t font-servers:IA x-display-manager:IA dhcp-requested-address:I dhcp-lease-time:L dhcp-option-overload:B
  dhcp-message-type:B dhcp-server-identifier:I dhcp-parameter-request-list:BA dhcp-message:t dhcp-max-message-size:S dhcp-renewal-time:L
  dhcp-rebinding-time:L vendor-class-identifier:X dhcp-client-identifier:X nwip-domain:t nwip-suboptions:E nisplus-domain:t
  nisplus-servers:IA tftp-server-name:t bootfile-name:t mobile-ip-home-agent:IA smtp-server:IA pop-server:IA nntp-server:IA www-server:IA
  finger-server:IA irc-server:IA streettalk-server:IA streettalk-directory-assistance-server:IA user-class:t slp-directory-agent:fIa
  slp-service-scope:fto fqdn:E relay-agent-information:E nds-servers:IA nds-tree-name:t nds-context:t bcms-controller-names:D
  bcms-controller-address:Ia client-last-transaction-time:L associated-ip:Ia pxe-system-type:Sa pxe-interface-id:BBB pxe-client-id:BX
  uap-servers:t geoconf-civic:X pcode:t tcode:t v6-only-preferred:L netinfo-server-address:Ia netinfo-server-tag:t default-url:t
  auto-config:B name-service-search:Sa subnet-selection:I domain-search:D vivco:E vivso:E pana-agent:Ia capwap-ac-v4:Ia
  sip-ua-cs-domains:D ipv4-address-andsf:IA tftp-server-address:Ia v4-portparams:BBS v4-captive-portal:t pxelinux-magic:BBBB
  loader-configfile:t loader-pathprefix:t loader-reboottime:L`);
const PARAMS = table(`default-lease-time:T max-lease-time:T min-lease-time:T dynamic-bootp-lease-cutoff:T dynamic-bootp-lease-length:L
  boot-unknown-clients:f dynamic-bootp:f allow-bootp:f allow-booting:f one-lease-per-client:f get-lease-hostnames:f use-host-decl-names:f
  use-lease-addr-for-default-route:f min-secs:B filename:t server-name:t next-server:I vendor-option-space:U always-reply-rfc1048:f
  site-option-space:X always-broadcast:f ddns-domainname:t ddns-hostname:t ddns-rev-domainname:t lease-file-name:t pid-file-name:t
  duplicates:f declines:f ddns-updates:f omapi-port:S local-port:S limited-broadcast-address:I remote-port:S local-address:I omapi-key:t
  stash-agent-options:f ddns-ttl:T ddns-update-style:N(none|ad-hoc|interim|standard) client-updates:f update-optimization:f ping-check:f
  update-static-leases:f log-facility:N(kern|user|mail|daemon|auth|syslog|lpr|news|uucp|cron|authpriv|ftp|local[0-7]) do-forward-updates:f
  ping-timeout:T infinite-is-reserved:f update-conflict-detection:f leasequery:f adaptive-lease-time-threshold:B do-reverse-updates:f
  fqdn-reply:f preferred-lifetime:T dhcpv6-lease-file-name:t dhcpv6-pid-file-name:t limit-addrs-per-ia:L limit-prefs-per-ia:L delayed-ack:S
  max-ack-delay:L dhcp-cache-threshold:B dont-use-fsync:f ddns-local-address4:I ignore-client-uids:f log-threshold-low:B
  log-threshold-high:B echo-client-id:f server-id-check:f dhcpv6-set-tee-times:f abandon-lease-time:T use-eui-64:f
  persist-eui-64-leases:f check-secs-byte-order:f ddns-dual-stack-mixed-mode:f ddns-guard-id-must-match:f ddns-other-guard-is-dynamic:f
  release-on-roam:f bind-local-address6:f ping-cltt-secs:T ping-timeout-ms:T`);

// Words dhcpd reserves (common/conflex.c). One that starts no statement is refused where it stands, while any other word
// is taken for the name of a variable, so that the complaint comes at the word after it.
const RESERVED = new Set(`abandoned active address after algorithm alias all allow also and anycast-mac append array at atsfp
  authenticated authentication authoring-byte-order authoritative auto-partner-down backoff-cutoff backup balance big-endian billing
  binary-to-ascii binding boolean boot-unknown-clients booting bootp bound break case check ciaddr class client-hostname client-identifier
  client-state client-updates clients close cltt code commit compressed concat config-option conflict-done connect create db-time-format
  debug declines default default-duid default-lease-time defined delete deleted deny disable disconnect do-forward-update
  do-forward-updates domain domain-list domain-name duplicates dynamic dynamic-bootp dynamic-bootp-lease-cutoff
  dynamic-bootp-lease-length else elsif encapsulate encode-int ends epoch error ethernet eval execute exists expire expired expiry
  extract-int failover fatal fddi filename fixed-address fixed-address6 fixed-prefix6 formerr free function get-lease-hostnames
  gethostbyname gethostname giaddr group hardware hash hba help hex host host-decl-name host-identifier hostname identifier if ignore
  include infinite info initial-delay initial-interval integer interface ip-address ip6-address is key key-algorithm known known-clients
  lcase lease lease-id-format lease-time lease6 leased-address leasequery length let limit little-endian load local log match max
  max-balance max-lease-misbalance max-lease-ownership max-lease-time max-life max-response-delay max-transmit-idle max-unacked-updates
  mclt media medium members min-balance min-lease-time min-secs my nameserver netmask never new next next-server no noerror normal not
  notauth notimp notzone ns-update null nxdomain nxrrset octal of omapi on one-lease-per-client open option or owner packet
  parse-vendor-option partner-down paused peer pick pick-first-value pool pool6 port potential-conflict preferred-life prefix6 prepend
  primary primary6 pseudo range range6 rebind reboot recontact-interval recover recover-done recover-wait refresh refused reject release
  released remove renew request require reserved reset retry return reverse rewind script search secondary secondary6 seconds secret
  select select-timeout send server-duid server-identifier server-name servfail set shared-network shutdown siaddr signed size space
  spawn split starts startup state static string sublease subclass subnet subnet6 substring suffix supersede switch temporary text
  timeout timestamp token-ring transmission tsfp tstp ucase uid unauthenticated unknown unknown-clients unknown-state unset unsigned
  update use-host-decl-names use-lease-addr-for-default-route user-class v6relay v6relopt vendor vendor-class width with yiaddr yxdomain
  yxrrset zerolen zone`.split(/\s+/));
const ALLOW_KEYS = new Set(['bootp', 'booting', 'dynamic-bootp', 'unknown-clients', 'duplicates', 'declines', 'client-updates', 'leasequery']);
const OTHER_SPACES = new Set(['agent', 'fqdn', 'nwip', 'vendor', 'vendor-class', 'server', 'isc', 'dhcp6', 'vsio', 'isc6']);
const HARDWARE = new Set(['ethernet', 'token-ring', 'fddi', 'infiniband']);
// statements that carry a block or an expression which is accepted here without effect
const BLOCKS = new Set(['class', 'subclass', 'vendor-class', 'user-class', 'key', 'zone', 'on', 'if', 'elsif', 'else', 'failover', 'switch',
  'set', 'unset', 'let', 'define', 'eval', 'execute', 'log', 'return', 'break', 'function', 'subnet6', 'pool6', 'server-duid']);

const END = 'end';
const FATAL = {};

/**
 * Splits the text into tokens and writes the messages. A message shows the line as far as it has been read (names and
 * numbers are recognised one character further on) with a caret under the last token taken, exactly as dhcpd does.
 */
function reader(text, path, out) {
  let at = 0;
  let line = 1;
  let col = 1;
  let undone = false;               // the character put back has already been counted
  const rows = [{ s: '' }, { s: '' }]; // the line being read and the one before it, alternating
  let row = 0;
  let place = { line: 0, col: 0 };  // where the last token taken began
  let ahead = null;                 // a token looked at but not yet taken, and where it began
  let aheadPlace = place;
  let shown = rows[0];

  const char = () => {
    const c = text[at];
    if (c !== undefined) at++;
    if (undone) { undone = false; return c; }
    if (c === '\n') { row = 1 - row; rows[row].s = ''; line++; col = 1; } else if (c !== undefined) { if (col <= 80) rows[row].s += c; col++; }
    return c;
  };
  const putBack = c => { if (c !== undefined) { at--; undone = true; } };
  const blank = c => c !== undefined && /[ \t\n\r\v\f]/.test(c);
  const digit = c => c !== undefined && /[0-9]/.test(c);
  const inName = c => c !== undefined && /[A-Za-z0-9_-]/.test(c);

  function number(first) {
    let v = first;
    let kind = 'number';
    for (;;) {
      const c = char();
      const hex = c !== undefined && /[0-9a-fA-F]/.test(c);
      if (kind === 'number' && digit(c)) v += c;
      else if (kind !== 'word' && hex) { kind = 'hex'; v += c; } else if (v.length === 2 && hex && /^0x$/i.test(v)) { kind = 'hex'; v += c; } else if (inName(c)) { kind = 'word'; v += c; } else { putBack(c); return { k: kind, v }; }
    }
  }
  function word(first) {
    let v = first;
    let c = char();
    while (inName(c)) { v += c; c = char(); }
    putBack(c);
    const w = v.toLowerCase();
    if (RESERVED.has(w)) return { k: 'key', v, w };
    return { k: /^.[0-9a-fA-F]*$/.test(v) ? 'hex' : 'word', v, w };
  }
  function string() {
    let v = '';
    for (;;) {
      let c = char();
      if (c === undefined) { warn('eof in string constant'); break; }
      if (c === '"') break;
      if (c === '\\') { c = char(); c = { t: '\t', r: '\r', n: '\n' }[c] ?? c ?? ''; }
      v += c;
    }
    return { k: 'string', v };
  }
  /** The next token, or null for a run of blanks. */
  function raw() {
    for (;;) {
      const from = { line, col };
      let c = char();
      if (blank(c)) {
        do c = char(); while (blank(c));
        if (c === undefined) return { k: END, v: '' };
        putBack(c);
        return null;
      }
      if (c === '#') { while (c !== undefined && c !== '\n') c = char(); continue; }
      if (c === undefined) return { k: END, v: '' };
      place = from;
      if (c === '"') return string();
      if (digit(c) || c === '-') return number(c);
      if (/[A-Za-z]/.test(c)) return word(c);
      return { k: c, v: c };
    }
  }
  function next() {
    let t = ahead;
    if (t) {
      if (place.line !== aheadPlace.line) shown = rows[row];
      place = aheadPlace;
      ahead = null;
    } else { t = raw(); shown = rows[row]; }
    while (!t) { t = raw(); shown = rows[row]; }
    return t;
  }
  function peek() {
    if (!ahead) {
      const was = place;
      do ahead = raw(); while (!ahead);
      if (place.line !== was.line) shown = rows[1 - row];
      aheadPlace = place;
      place = was;
    }
    return ahead;
  }
  function warn(message) {
    let pad = '';
    for (const c of shown.s.slice(0, Math.max(0, place.col - 1))) { pad += ' '; if (c === '\t') while (pad.length % 8) pad += ' '; }
    const first = `${path} line ${place.line}: ${message}`;
    out.errors.push(first);
    out.log.push(first, shown.s, `${place.col < 81 ? pad : ''}^`);
  }
  /** Look further ahead without taking anything: the kinds of the next n tokens. */
  function kinds(n) {
    const save = [at, line, col, undone, rows[0].s, rows[1].s, row, place, ahead, aheadPlace, shown];
    const got = Array.from({ length: n }, () => next().k);
    [at, line, col, undone, rows[0].s, rows[1].s, row, place, ahead, aheadPlace, shown] = save;
    return got;
  }
  return { next, peek, warn, kinds, line: () => place.line };
}

const isName = t => t.k === 'word' || t.k === 'hex' || t.k === 'key';

export function parseDhcpd(source, path = '/etc/dhcp/dhcpd.conf') {
  const out = { errors: [], log: [] };
  const cfg = { authoritative: null, defaultLeaseTime: 43200, maxLeaseTime: 86400, options: {}, subnets: [], hosts: [], scopes: {}, warnings: [] };
  const { next, peek, warn, kinds, line } = reader(String(source ?? ''), path, out);
  const custom = {};             // options defined in the file itself: option <name> code <n> = <type>;
  const spaces = new Set();
  const leased = [];             // every range so far
  let scopeSeq = 0;
  const newScope = (kind, chain, name = null) => {
    const id = `${kind}${++scopeSeq}`;
    cfg.scopes[id] = { id, kind, name, options: {}, defaultLeaseTime: null, maxLeaseTime: null, authoritative: null, chain };
    return cfg.scopes[id];
  };

  /** Go on after a mistake: past the ";" that ends the statement, or past the block it opens. */
  function skip(depth = 0) {
    for (;;) {
      const t = peek();
      if (t.k === '}') {
        if (depth > 0) depth--;
        if (depth === 0) { next(); return; }
      } else if (t.k === '{') depth++;
      else if (t.k === ';' && depth === 0) { next(); return; }
      if (next().k === END) return;
    }
  }
  const semi = () => { if (next().k === ';') return true; warn('semicolon expected.'); skip(); return false; };
  const lbrace = () => { if (next().k === '{') return true; warn('expecting left brace.'); skip(); return false; };

  function convert(v, base, bits) {
    let val = 0;
    const neg = v[0] === '-';
    let text = neg ? v.slice(1) : v;
    if (!base) { base = 10; if (/^0x/.test(text)) { base = 16; text = text.slice(2); } else if (/^0\d/.test(text)) { base = 8; text = text.slice(1); } }
    if (!text) warn(`Bogus number: ${v}.`);
    for (const c of text.toLowerCase()) {
      const n = c >= 'a' ? c.charCodeAt(0) - 87 : c.charCodeAt(0) - 48;
      if (n >= base) { warn(`Bogus number ${v}: digit ${n} not in base ${base}`); break; }
      val = (val * base + n) % 4294967296;
    }
    const max = neg ? 2 ** (bits - 1) : 2 ** bits - 1;
    if (val > max) warn(`${neg ? '-' : ''}${val.toString(base === 10 ? 10 : base)} exceeds max (${max}) for precision.`);
    return neg ? -val : val;
  }
  /** Numbers separated by "." or ":"; exactly `count` of them, or as many as there are. */
  function numbers(sep, count, base) {
    const got = [];
    do {
      if (got.length) {
        let t = peek();
        if (t.k !== sep) {
          if (!count) break;
          if (t.k !== '{' && t.k !== '}') t = next();
          warn('too few numbers.');
          if (t.k !== ';') skip();
          return null;
        }
        next();
      }
      const t = next();
      if (t.k === END) { warn('unexpected end of file'); break; }
      if (t.k !== 'number' && !(base === 16 && t.k === 'hex')) { warn('expecting numeric value.'); skip(); return null; }
      got.push(count ? convert(t.v, base, 8) : t.v);
    } while (got.length !== count);
    // a list of unknown length is only converted once it is complete, from its end
    return count ? got : got.reverse().map(v => convert(v, base, 8)).reverse();
  }
  const address = () => { const n = numbers('.', 4, 10); return n && { v: n.reduce((a, b) => a * 256 + (b & 255), 0), text: n.map(x => x & 255).join('.') }; };
  function hostName() {
    const parts = [];
    let dot = false;
    do {
      const t = peek();
      if (!isName(t) && t.k !== 'number') break;
      parts.push(next().v);
      dot = peek().k === '.';
      if (dot) next();
    } while (dot);
    return parts.length ? parts.join('.') : null;
  }
  /** An address, or a name that dhcpd would look up when it needs the value. */
  function addressOrName() {
    const t = peek();
    if (t.k === 'number') {
      const [, dot, second] = kinds(3);
      if (dot === '.' && second === 'number') { const a = address(); if (a) return { ip: a.v }; }
    }
    if (isName(t) || t.k === 'number') { // also after a damaged address: dhcpd then takes the next statement's first word for a host name
      const name = hostName();
      if (name === null) return null;
      cfg.warnings.push(`${name}: host unknown.`);
      return { name };
    }
    const bad = t.k !== '{' && t.k !== '}' ? next() : t;
    warn(`${bad.v} (${TOKEN_CODE[bad.k] ?? bad.k.charCodeAt(0)}): expecting IP address or hostname`);
    if (bad.k !== ';') skip();
    return null;
  }

  /** One value of an option. Returns undefined after an error (already reported, statement skipped). */
  function value(f, arg, optional) {
    const refuse = (t, message) => { if (!optional) { warn(message); if (t.k !== ';') skip(); } return undefined; };
    switch (f) {
      case 'I': { const a = addressOrName(); return a === null ? undefined : a; }
      case 't': { const t = next(); return t.k === 'string' || isName(t) ? t.v : refuse(t, 'expecting string.'); }
      case 'U': { const t = next(); return isName(t) ? t.v : refuse(t, 'expecting identifier.'); }
      case 'T': case 'L': case 'l': case 'S': case 's': case 'B': case 'b': {
        const t = next();
        if (f === 'T' && t.w === 'infinite') return 4294967295;
        if (t.k !== 'number' && t.k !== 'hex') return refuse(t, 'expecting number.');
        return convert(t.v, 0, { T: 32, L: 32, l: 32, S: 16, s: 16, B: 8, b: 8 }[f]);
      }
      case 'f': {
        const t = next();
        if (!isName(t)) return refuse(t, 'expecting identifier.');
        const w = t.v.toLowerCase();
        if (!['true', 'on', 'false', 'off', 'ignore'].includes(w)) return refuse(t, 'expecting boolean.');
        return w;
      }
      case 'N': {
        const t = next();
        if (!isName(t)) { warn('identifier expected'); skip(); return undefined; }
        if (!new RegExp(`^(${arg})$`).test(t.v)) { warn('unknown value'); skip(); return undefined; }
        return t.v;
      }
      case 'D': {
        const names = [];
        do {
          const t = next();
          if (t.k !== 'string') { warn('Expecting a domain string.'); skip(); return undefined; }
          names.push(t.v);
        } while (peek().k === ',' && next());
        return names;
      }
      default: { // X, E: text, or bytes written as hex numbers with colons
        const t = peek();
        if (t.k === 'number' || t.k === 'hex') return numbers(':', 0, 16) ?? undefined;
        next();
        if (t.k === 'string') return t.v;
        if (!optional) { warn('expecting string or hexadecimal data.'); skip(); }
        return undefined;
      }
    }
  }
  /** Everything after an option's name, for its format. Returns null after an error. */
  function values(format) {
    const [, codes, arg] = /^([A-Za-z]+)(?:\((.*)\))?$/.exec(format);
    const list = [];
    for (let i = 0; i < codes.length; i++) {
      const f = codes[i];
      if (f === 'A' || f === 'a') {
        if (peek().k !== ',') break;
        next();
        i = f === 'A' ? -1 : i - 2;
        continue;
      }
      const optional = codes[i + 1] === 'o';
      if (optional && peek().k === ';') { i++; continue; }
      const v = value(f, arg, optional);
      if (v === undefined && !optional) return null;
      if (v !== undefined) list.push(v);
      if (optional) i++;
    }
    return list;
  }

  function store(scope, name, list) {
    const ips = list.filter(v => v && v.ip !== undefined).map(v => v.ip);
    if (list.some(v => v && (v.ip !== undefined || v.name !== undefined))) scope.options[name] = ips;
    else if (name === 'domain-name') scope.options[name] = list[0] ?? '';
    else if (OPTIONS[name] === 'f') scope.options[name] = list[0];
    else scope.options[name] = list.flat();
  }

  /** "option <name> ...". The word "option" has been taken. */
  function optionStatement(scope, kind) {
    if (peek().w === 'space') {
      if (kind !== 'root') { warn('option space definitions may not be scoped.'); skip(); return 0; }
      next();
      const t = next();
      if (!isName(t)) { warn('expecting identifier.'); skip(); return null; }
      spaces.add(t.v.toLowerCase());
      if (peek().k !== ';') { while (peek().k !== ';' && peek().k !== END && peek().k !== '}') next(); }
      semi();
      return null;
    }
    let t = next();
    if (!isName(t)) { warn('expecting identifier after option keyword.'); if (t.k !== ';') skip(); return null; }
    let space = 'dhcp';
    let name = t.v;
    if (peek().k === '.') {
      next();
      space = name;
      t = next();
      if (!isName(t)) { warn("expecting identifier after '.'"); if (t.k !== ';') skip(); return null; }
      if (space !== 'dhcp' && !OTHER_SPACES.has(space) && !spaces.has(space.toLowerCase())) { warn(`no option space named ${space}.`); skip(); return null; }
      name = t.v;
    }
    const key = `${space}.${name}`;
    if (peek().w === 'code') {
      if (kind !== 'root') { warn('option definitions may not be scoped.'); skip(); return 0; }
      next();
      define(key);
      return null;
    }
    const format = space === 'dhcp' ? OPTIONS[name.toLowerCase()] ?? custom[key.toLowerCase()] : custom[key.toLowerCase()] ?? (OTHER_SPACES.has(space) ? 'X' : undefined);
    if (!format && !/^unknown-[1-9]\d*$/i.test(name)) { warn(`unknown option ${key}`); skip(); return null; }
    const done = optionValue(format ?? 'X');
    if (done && done !== true && space === 'dhcp') store(scope, name.toLowerCase(), done);
    return null;
  }
  /** The value and its ";". Returns the values, true when there is nothing to store, or false after an error. */
  function optionValue(format) {
    const t = peek();
    if (t.k === ';') { next(); return semi() && true; }
    if (t.k === '=') { next(); if (expression() !== true) return false; return semi() && true; }
    const list = values(format);
    return list && semi() ? list : false;
  }
  /** option <name> code <number> = <type>; */
  function define(key) {
    const refuse = message => { warn(message); skip(); };
    if (next().k !== 'number') return refuse('expecting option code number.');
    if (next().k !== '=') return refuse('expecting "="');
    let t = next();
    let array = '';
    if (t.w === 'array') { if (next().w !== 'of') return refuse('expecting "of".'); t = next(); array = 'A'; }
    if (t.k === '{') { custom[key.toLowerCase()] = 'X'; skip(1); return semi(); }
    let signed = false;
    if (t.w === 'signed' || t.w === 'unsigned') { signed = t.w === 'signed'; t = next(); if (t.w !== 'integer') return refuse('expecting "integer" keyword.'); }
    let format = { boolean: 'f', 'ip-address': 'I', text: 't', string: 'X', 'domain-name': 't', 'domain-list': 'D', zerolen: 'X' }[t.w];
    if (t.w === 'integer') {
      const n = next();
      if (n.k !== 'number') return refuse('expecting number.');
      format = { 8: 'B', 16: 'S', 32: signed ? 'l' : 'L' }[Number(n.v)];
      if (!format) return refuse(`${n.v} bit precision is not supported.`);
    } else if (t.w === 'encapsulate') {
      const n = next();
      if (!isName(n)) return refuse('expecting option space identifier');
      if (!OTHER_SPACES.has(n.v) && !spaces.has(n.v.toLowerCase())) return refuse(`unknown option space ${n.v}`);
      format = 'E';
    }
    if (!format) return refuse(`unknown data type ${t.v}`);
    custom[key.toLowerCase()] = format + array;
    return semi();
  }

  /** A word that is no keyword: the name of a variable or function. Returns true, or false after a reported error. */
  function expression() {
    for (;;) {
      const t = peek();
      if (t.k === 'word' || t.k === 'hex' || t.k === 'string' || t.k === 'number' || (t.k === 'key' && !['', 'subnet', 'host', 'group', 'range', 'option'].includes(t.w))) next();
      else return null;
      if (peek().k === '(') {
        let depth = 0;
        do { const c = next().k; if (c === '(') depth++; else if (c === ')') depth--; else if (c === END || c === ';') { warn('Right parenthesis expected.'); if (c !== ';') skip(); return false; } } while (depth);
      }
      const op = peek();
      if (op.k === '!') { next(); if (peek().k !== '=') { warn('! in boolean context without ='); skip(); return false; } next(); continue; }
      if (op.k === '~') { next(); if (peek().k !== '=' && peek().k !== '~') { warn('expecting ~= or ~~ operator'); skip(); return false; } next(); continue; }
      if (['=', '+', '/', '*', '%', '&', '|', '^'].includes(op.k) || op.w === 'and' || op.w === 'or') { next(); continue; }
      return true;
    }
  }

  /**
   * One statement. `kind` is the block it stands in (root, shared, subnet, pool, group, host). The return value is
   * dhcpd's own note of whether the last thing was a declaration, which only changes the wording of a complaint.
   */
  function statement(scope, kind, chain, ctx, declared) {
    const t = peek();
    const w = t.k === 'key' || t.k === 'word' || t.k === 'hex' ? t.w ?? t.v.toLowerCase() : null;
    const notHere = message => { warn(message); skip(); };
    if (t.k === 'key') {
      switch (w) {
        case 'include': next(); if (next().k !== 'string') notHere('filename string expected.'); else semi(); return 1;
        case 'host': next(); if (kind === 'host') notHere('host declarations not allowed here.'); else host(chain); return 1;
        case 'group': next(); if (kind === 'host') notHere('group declarations not allowed here.'); else group(chain, ctx); return 1;
        case 'shared-network': next(); if (['shared', 'host', 'subnet'].includes(kind)) { notHere('shared-network parameters not allowed here.'); return 0; } sharedNetwork(chain); return 1;
        case 'subnet': next(); if (kind === 'host' || kind === 'subnet') { notHere('subnet declarations not allowed here.'); return 1; } subnet(chain, ctx); return ctx.shared ? 0 : 1;
        case 'hardware': next(); hardware(ctx); return 0;
        case 'fixed-address': next(); fixedAddress(ctx); return 0;
        case 'pool':
          next();
          if (kind === 'pool') notHere('pool declared within pool.');
          else if (kind !== 'subnet' && kind !== 'shared') notHere('pool declared outside of network');
          else pool(chain, kind, ctx);
          return declared;
        case 'range': next(); if (kind !== 'subnet') notHere('range declaration not allowed here.'); else range(ctx.sub, null); return declared;
        case 'range6': case 'prefix6': next(); notHere(`${w} declaration not allowed here.`); return declared;
        case 'not': next(); if (next().w !== 'authoritative') { notHere('expecting assertion'); return 0; } return authority(scope, kind, false);
        case 'authoritative': next(); return authority(scope, kind, true);
        case 'option': case 'supersede': next(); return optionStatement(scope, kind) ?? declared;
        case 'server-identifier': next(); optionValue('I'); return declared;
        case 'allow': case 'deny': case 'ignore':
          next();
          if (ALLOW_KEYS.has(next().w)) { semi(); return declared; }
          notHere('expecting allow/deny key');
          complain(declared);
          return declared;
        default:
          if (BLOCKS.has(w)) { next(); skip(); return ['class', 'subclass', 'vendor-class', 'user-class'].includes(w) ? 1 : declared; }
      }
    }
    if (w && Object.hasOwn(PARAMS, w)) {
      next();
      const list = optionValue(PARAMS[w]);
      if (list && list !== true) {
        if (w === 'default-lease-time') scope.defaultLeaseTime = list[0];
        else if (w === 'max-lease-time') scope.maxLeaseTime = list[0];
      } else if (!list) complain(declared);
      return declared;
    }
    if (t.k === 'word' || t.k === 'hex') {
      if (expression() !== false) semi();
      return declared;
    }
    if (t.k === '%') { skip(); return 0; }
    complain(declared);
    return declared;
  }
  function complain(declared) { warn(declared ? 'expecting a declaration' : 'expecting a parameter or declaration'); skip(); }
  function authority(scope, kind, on) {
    if (kind === 'host') warn('authority makes no sense here.');
    scope.authoritative = on;
    semi();
    return 0;
  }

  /** Statements up to "}". Returns false when the file ended first. */
  function block(scope, kind, chain, ctx, special) {
    let declared = 0;
    for (;;) {
      const t = peek();
      if (t.k === '}') { next(); return true; }
      if (t.k === END) { if (kind !== 'pool') next(); warn('unexpected end of file'); return false; }
      if (special) { const r = special(t); if (r === 'stop') return true; if (r) continue; }
      declared = statement(scope, kind, chain, ctx, declared);
    }
  }
  const skipInterface = t => { if (t.w !== 'interface') return null; next(); next(); return semi() ? 'done' : 'stop'; };

  function subnet(chain, ctx) {
    const at0 = line();
    const net = address();
    if (!net) return;
    if (next().w !== 'netmask') { warn('Expecting netmask'); skip(); return; }
    const mask = address();
    if (!mask) return;
    if ((net.v & ~mask.v) !== 0) { warn(`subnet ${net.text} netmask ${mask.text}: bad subnet number/mask combination.`); skip(); return; }
    if (!lbrace()) return;
    const scope = newScope('subnet', chain);
    const sub = { net: net.v, len: maskToPrefix(mask.text), mask: mask.v, line: at0, ranges: [], options: scope.options, scope: scope.id, chain, shared: ctx.shared ?? null, defaultLeaseTime: null, maxLeaseTime: null };
    block(scope, 'subnet', [scope.id, ...chain], { ...ctx, sub }, skipInterface);
    sub.defaultLeaseTime = scope.defaultLeaseTime;
    sub.maxLeaseTime = scope.maxLeaseTime;
    sub.authoritative = scope.authoritative;
    if (sub.len !== null && !cfg.subnets.some(x => x.net === sub.net && x.len === sub.len)) cfg.subnets.push(sub);
  }
  function range(sub, inPool, subs = null) {
    if (peek().w === 'dynamic-bootp') next();
    const low = address();
    if (!low) return false;
    const high = peek().k === ';' ? low : address();
    if (!high) return false;
    if (next().k !== ';') { warn('semicolon expected.'); skip(); return false; }
    if (!sub) sub = subs.find(s => (low.v & s.mask) >>> 0 === s.net);
    if (!sub) { warn(`address range not on network ${subs.name}`); out.log.push('Be sure to place pool statement after related subnet declarations.'); return false; }
    for (const a of [low, high]) if ((a.v & sub.mask) >>> 0 !== sub.net) fatal(`bad range, address ${a.text} not in subnet ${fmtIp(sub.net)} netmask ${fmtIp(sub.mask)}`);
    const r = [Math.min(low.v, high.v), Math.max(low.v, high.v)];
    for (let a = r[0]; a <= r[1]; a++) if (leased.some(([x, y]) => a >= x && a <= y)) warn(`lease ${fmtIp(a)} is declared twice!`);
    leased.push(r);
    sub.ranges.push(inPool ? [...r, inPool.id] : r);
    return true;
  }
  function fatal(message) {
    out.errors.push(message);
    out.log.push(message);
    out.fatal = true;
    throw FATAL;
  }
  function pool(chain, kind, ctx) {
    if (!lbrace()) return;
    const scope = newScope('pool', chain);
    let ranges = 0;
    const subs = Object.assign(cfg.subnets.filter(s => s.shared === ctx.shared), { name: ctx.sharedName });
    const whole = block(scope, 'pool', [scope.id, ...chain], { ...ctx, sub: null }, t => {
      if (t.w === 'range') { next(); if (range(kind === 'subnet' ? ctx.sub : null, scope, subs)) ranges++; return 'done'; }
      if (t.w === 'allow' || t.w === 'deny') {
        next();
        if (!/^((un)?known(-clients)?|members|all|(un)?authenticated|dynamic|after)$/.test(next().w ?? '')) { warn('expecting permit type.'); skip(); return 'done'; }
        while (![';', '{', '}', END].includes(peek().k)) next();
        semi();
        return 'done';
      }
      if (t.w === 'failover' || t.w === 'no') { next(); while (![';', '{', '}', END].includes(peek().k)) next(); semi(); return 'done'; }
      return null;
    });
    if (whole && !ranges) { warn('Pool declaration with no address range.'); out.log.push('Pool declarations must always contain at least', 'one range statement.'); }
  }
  function group(chain, ctx) {
    const t = peek();
    const name = isName(t) || t.k === 'string' ? next().v : null;
    if (!lbrace()) return;
    const scope = newScope('group', chain, name);
    block(scope, 'group', [scope.id, ...chain], ctx);
  }
  function sharedNetwork(chain) {
    const name = peek().k === 'string' ? next().v : hostName();
    if (!name) { warn('expecting a name for shared-network'); skip(); return; }
    if (!lbrace()) return;
    const scope = newScope('shared', chain, name);
    if (block(scope, 'shared', [scope.id, ...chain], { shared: scope.id, sharedName: name }, skipInterface) && !cfg.subnets.some(s => s.shared === scope.id)) warn('empty shared-network decl');
  }
  function host(chain) {
    const name = hostName();
    if (!name) { warn('expecting a name for host declaration.'); skip(); return; }
    if (!lbrace()) return;
    const scope = newScope('host', chain, name);
    const h = { name, mac: null, fixed: null, fixedAll: [], scope: scope.id };
    block(scope, 'host', [scope.id, ...chain], { host: h });
    cfg.hosts.push(h);
  }
  function hardware(ctx) {
    if (ctx.host?.mac) { warn(`Host ${ctx.host.name} hardware address already configured.`); return; }
    const kind = next();
    if (!HARDWARE.has(kind.v.toLowerCase()) && !/^unknown-/.test(kind.v)) { warn('expecting a network hardware type'); skip(); if (!ctx.host) warn('hardware address parameter not allowed here.'); return; }
    if (peek().k !== ';') {
      const bytes = numbers(':', 0, 16);
      if (!bytes) { if (!ctx.host) warn('hardware address parameter not allowed here.'); return; }
      if (bytes.length > 20) warn('hardware address too long');
      else if (ctx.host) ctx.host.mac = bytes.map(b => (b & 255).toString(16).padStart(2, '0')).join('');
    }
    if (next().k !== ';') { warn('expecting semicolon.'); skip(); }
    if (!ctx.host) warn('hardware address parameter not allowed here.');
  }
  function fixedAddress(ctx) {
    const list = [];
    do {
      const a = addressOrName();
      if (!a) return;
      if (a.ip !== undefined) list.push(a.ip);
    } while (peek().k === ',' && next());
    if (!semi()) return;
    if (!ctx.host) { warn('fixed-address parameter not allowed here.'); return; }
    if (ctx.host.fixedAll.length) { warn('Only one fixed address declaration per host.'); return; }
    ctx.host.fixedAll = list;
    ctx.host.fixed = list[0] ?? null;
  }

  try {
    let declared = 0;
    while (peek().k !== END) declared = statement(cfg, 'root', [], {}, declared);
  } catch (e) { if (e !== FATAL) throw e; }
  if (cfg.defaultLeaseTime === null) cfg.defaultLeaseTime = 43200;
  if (out.errors.length && !out.fatal) out.log.push('Configuration file errors encountered -- exiting');
  return { ok: out.errors.length === 0, cfg, errors: out.errors, log: out.log };
}

// how dhcpd numbers its tokens (includes/dhctoken.h); the number shows up in one message
const TOKEN_CODE = { [END]: 607, string: 262, number: 263 };

/** Everything dhcpd writes when it refuses to start: the messages, then its standard closing words. */
export function dhcpdRefusal(res) {
  return [...res.log, '', 'If you think you have received this message due to a bug rather', 'than a configuration issue please read the section on submitting',
    'bugs on either our web page at www.isc.org or in the README file', 'before submitting a bug.  These pages explain the proper',
    'process and the information we find helpful for debugging.', '', 'exiting.'];
}

/** Scopes from the most specific to the global one, for an address (pool) in a subnet. */
function scopeChain(cfg, sub, addr) {
  const out = [];
  if (addr !== undefined && addr !== null && cfg.scopes) {
    const r = (sub.ranges || []).find(([a, b, pool]) => pool && addr >= a && addr <= b);
    if (r) out.push(cfg.scopes[r[2]]);
  }
  out.push(cfg.scopes?.[sub.scope] || { options: sub.options || {}, defaultLeaseTime: sub.defaultLeaseTime, maxLeaseTime: sub.maxLeaseTime, authoritative: sub.authoritative ?? null });
  for (const id of sub.chain || []) if (cfg.scopes[id]) out.push(cfg.scopes[id]);
  out.push(cfg);
  return out.filter(Boolean);
}

function pick(chain, f) {
  for (const s of chain) { const v = f(s); if (v !== undefined && v !== null) return v; }
  return null;
}

/** Effective options for a subnet (pool > subnet > shared-network/group > global), optionally for one address. */
export function subnetOptions(cfg, sub, addr) {
  const chain = scopeChain(cfg, sub, addr);
  const leaseTime = pick(chain, s => s.defaultLeaseTime) ?? 43200;
  const t1 = pick(chain, s => s.options?.['dhcp-renewal-time']?.[0]);
  const t2 = pick(chain, s => s.options?.['dhcp-rebinding-time']?.[0]);
  return {
    routers: pick(chain, s => s.options?.routers) ?? [],
    dns: pick(chain, s => s.options?.['domain-name-servers']) ?? [],
    domain: pick(chain, s => s.options?.['domain-name']) ?? null,
    leaseTime,
    t1: t1 ?? null,
    t2: t2 ?? null,
  };
}

/**
 * The ISC "authoritative" flag that governs a subnet: a subnet in an explicit shared-network uses the
 * shared-network's setting; a lone subnet (implicit shared network) uses its own. Default: not authoritative.
 */
export function isAuthoritative(cfg, sub) {
  if (sub.shared && cfg.scopes?.[sub.shared]) {
    const sh = cfg.scopes[sub.shared];
    return !!(sh.authoritative ?? pick((sh.chain || []).map(id => cfg.scopes[id]).filter(Boolean), s => s.authoritative) ?? cfg.authoritative);
  }
  return !!(pick(scopeChain(cfg, sub), s => s.authoritative));
}

/** The shared network a subnet belongs to (its own id when it is not inside a shared-network block). */
export function networkKey(sub) {
  return sub.shared ?? `${sub.net}/${sub.len}`;
}

export function poolSize(sub) {
  return sub.ranges.reduce((n, [a, b]) => n + (b - a + 1), 0);
}
