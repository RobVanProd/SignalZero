// BIND master zone files: read, checked and refused the way BIND 9.18 does it.
//
// The loader does not stop at the first mistake. It reports the line, skips what it must, reads on, and only then says
// that the zone was not loaded, so one slip can produce several messages. Messages and their order are compared with
// the real `named-checkzone` (docs/lab/server-tools.sh, tests/unit/tools-conformance.test.js).
//
// Covered: $TTL, $ORIGIN, '@', a blank owner (same name as the record before), optional TTL and class in either order,
// parentheses over several lines, ';' comments, quoted strings, escapes in names, TTLs with units (1D, 1h30m), and SOA,
// NS, A, AAAA, CNAME, DNAME, PTR, MX, TXT, SRV and CAA records. Other record types are stored without being read.
// $INCLUDE and $GENERATE are skipped with a remark: the simulator does not carry them out.
import { parseIp } from '../ipv4.js';
import { parseIp6 } from '../ipv6.js';

const END = 'unexpected end of input';
const SYNTAX = 'syntax error';
const EXTRA = 'extra input text';
const PARENS = 'unbalanced parentheses';
const RANGE = 'out of range';
const BAD_NAME = 'bad name (check-names)';
const BAD_OWNER = 'bad owner name (check-names)';
const CLASH = 'CNAME and other data';

const OPAQUE_TYPES = new Set(['HINFO', 'SPF', 'NAPTR', 'DS', 'DNSKEY', 'RRSIG', 'NSEC', 'NSEC3', 'NSEC3PARAM', 'CDS', 'CDNSKEY', 'TLSA', 'SSHFP', 'LOC', 'RP', 'SVCB', 'HTTPS', 'URI', 'OPENPGPKEY', 'SMIMEA']);
const SINGLE = new Set(['SOA', 'CNAME', 'DNAME']);
const BESIDE_CNAME = new Set(['CNAME', 'RRSIG', 'NSEC', 'NSEC3', 'DNSKEY']);
const CLASSES = { IN: 'IN', CH: 'CH', CHAOS: 'CH', HS: 'HS', HESIOD: 'HS', ANY: 'ANY', NONE: 'NONE' };
const UNIT = { w: 604800, d: 86400, h: 3600, m: 60, s: 1 };

/**
 * BIND's TTL syntax: a plain number, or number+unit groups (w, d, h, m, s; case-insensitive) such as "1D" or "1h30m".
 * A bare number may not follow a unit group ("1h30"). Returns seconds, or null if the text is not a TTL.
 */
export function parseTtl(text) {
  if (typeof text !== 'string' || !text || text.length > 63) return null;
  let n;
  if (/^\d+$/.test(text)) n = Number(text);
  else {
    if (!/^(?:\d+[wdhms])+$/i.test(text)) return null;
    n = 0;
    for (const [, num, u] of text.matchAll(/(\d+)([wdhms])/gi)) n += Number(num) * UNIT[u.toLowerCase()];
  }
  return n <= 0xffffffff ? n : null;
}

/** A mistake inside one record; caught where the record is read. */
class Bad extends Error {}

/**
 * Splits the text into tokens: word, number, quoted, special, blank (white space at the start of a line), eol, eof, and
 * error. Inside parentheses the ends of lines do not count. `unread()` puts the last token back.
 */
function reader(text) {
  const s = String(text ?? '').replace(/\r\n?/g, '\n');
  let at = 0;
  let line = 1;
  let depth = 0;
  let fresh = true; // nothing read on this line yet
  let before = null;
  const isEnd = c => c === undefined || c === '\n';
  function next({ blank = false, quoted = false, number = false } = {}) {
    before = [at, line, depth];
    for (;;) {
      const c = s[at];
      if (c === undefined) {
        fresh = false;
        if (depth) { depth = 0; return { k: 'error', why: PARENS }; }
        return { k: 'eof' };
      }
      if (c === '\n') {
        at++; line++; fresh = true;
        if (!depth) return { k: 'eol' };
      } else if (c === ' ' || c === '\t') {
        at++;
        if (fresh && blank && !depth) { fresh = false; return { k: 'blank' }; }
      } else if (c === ';') {
        while (!isEnd(s[at])) at++;
      } else if (c === '(') {
        at++; depth++; fresh = false;
      } else if (c === ')') {
        at++; fresh = false;
        if (!depth) return { k: 'error', why: PARENS };
        depth--;
      } else if (c === '"') {
        at++; fresh = false;
        if (!quoted) return { k: 'special' };
        let v = '';
        for (;;) {
          const q = s[at];
          if (q === undefined) return { k: 'error', why: END };
          if (q === '\n') return { k: 'error', why: 'unbalanced quotes' };
          at++;
          if (q === '"') return { k: 'quoted', v };
          if (q === '\\' && !isEnd(s[at])) v += (s[at] === '"' ? '' : q) + s[at++];
          else v += q;
        }
      } else {
        fresh = false;
        let v = '';
        while (!isEnd(s[at]) && !' \t()";'.includes(s[at])) {
          v += s[at++];
          if (v.endsWith('\\') && !isEnd(s[at])) v += s[at++];
        }
        if (v.endsWith('\\') && !v.endsWith('\\\\') && s[at] === undefined) return { k: 'error', why: END };
        if (number && /^\d+$/.test(v)) return Number(v) > 0xffffffff ? { k: 'error', why: RANGE } : { k: 'number', v: Number(v) };
        return { k: 'word', v };
      }
    }
  }
  return { next, unread() { [at, line, depth] = before; }, get line() { return line; } };
}

/** Text of one label as BIND prints it. */
const showLabel = l => [...l].map(c => ('$@"().;\\'.includes(c) ? `\\${c}` : c > ' ' && c < '\x7f' ? c : `\\${String(c.charCodeAt(0)).padStart(3, '0')}`)).join('');

/** A name is a list of labels; `text` keeps the letters as typed, `key` is for comparing. */
function makeName(labels) {
  const text = labels.map(showLabel).join('.') || '.';
  return { labels, text, key: labels.length ? text.toLowerCase() : '' };
}

/** Reads a domain name. Without a final dot the origin is added, which is the classic zone file trap. */
function readName(v, origin) {
  if (v === '@') return origin;
  if (v === '.') return makeName([]);
  const labels = [];
  let label = '';
  let started = false;
  for (let i = 0; i < v.length; i++) {
    let c = v[i];
    if (c === '.') {
      if (!started) throw new Bad('empty label');
      labels.push(label);
      label = ''; started = false;
      continue;
    }
    if (c === '\\') {
      c = v[++i];
      if (c === undefined) throw new Bad(END);
      if (c === '[' && !started) throw new Bad('bad label type');
      if (/\d/.test(c)) {
        const d = v.slice(i, i + 3);
        if (!/^\d{3}$/.test(d)) throw new Bad(/^\d+$/.test(d) ? END : 'bad escape');
        if (Number(d) > 255) throw new Bad('bad escape');
        c = String.fromCharCode(Number(d));
        i += 2;
      }
    }
    label += c; started = true;
    if (label.length > 63) throw new Bad('label too long');
  }
  if (started) labels.push(label);
  else if (!labels.length) throw new Bad(END);
  const all = started ? [...labels, ...origin.labels] : labels;
  if (all.reduce((n, l) => n + l.length + 1, 1) > 255) throw new Bad('ran out of space');
  return makeName(all);
}

const LABEL = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/i;
/** Letters, digits and hyphens only, hyphens not at the edge: what BIND's check-names accepts as a host name. */
const isHostname = (n, wildcard = false) => n.labels.every((l, i) => LABEL.test(l) || (wildcard && !i && l === '*'));
const isMailbox = n => !n.labels.length || (/^[\x21-\x7e]+$/.test(n.labels[0]) && n.labels.slice(1).every(l => LABEL.test(l)));
const within = (n, top) => n.key === top.key || n.key.endsWith(`.${top.key}`) || !top.key;

/**
 * Reads a zone file.
 * `strict`: names that are no host names are errors, as in named for a primary zone. named-checkzone only warns.
 * Returns { ok, zone, file, records, serial, soa, errors, warnings, log, why }: `log` is every message in order, `why`
 * the first failure in BIND's words, which the closing line repeats.
 */
export function parseZone(text, zone, file = 'db.zone', { strict = false } = {}) {
  const top = readName(`${String(zone || '').replace(/\.$/, '')}.`, makeName([]));
  const lex = reader(text);
  const log = [];
  const errors = [];
  const warnings = [];
  const error = t => { log.push(t); errors.push(t); };
  const warn = t => { log.push(t); warnings.push(t); };
  let why = null;
  const failed = w => { why ??= w; };

  let line = 1; // where the current record starts
  let skip = false; // ignore everything up to the next end of line
  let origin = top;
  let originNext = false; // the word after $ORIGIN is being read
  let originChanged = true;
  let ttl = 0;
  let ttlKnown = false; // some record gave a TTL
  let defaultTtl = null; // from $TTL, or the SOA's last number
  let told1035 = false;
  let trouble = null; // kind of the token `want` last refused

  // Records are filed one owner at a time. The addresses of a name that the previous NS records point to are glue: they
  // are filed first, and the owner before them stays open.
  let current = null;
  let glue = null;
  const byName = new Map();
  const db = [];
  const open = name => ({ name, sets: [], line, delegation: false });
  function file_(set) {
    for (const { type, records } of set?.sets ?? []) {
      const seen = new Set();
      const unique = records.filter(r => { const k = JSON.stringify([r.addr, r.addr6, r.target, r.pref, r.text, r.data, r.serial]); return !seen.has(k) && seen.add(k); });
      const types = byName.get(set.name.key) ?? new Map();
      byName.set(set.name.key, types);
      let bad = null;
      if (SINGLE.has(type) && unique.length + (types.get(type) ?? 0) > 1) bad = 'multiple RRs of singleton type';
      else {
        types.set(type, (types.get(type) ?? 0) + unique.length);
        db.push(...unique);
        if (types.has('CNAME') && [...types.keys()].some(t => !BESIDE_CNAME.has(t))) bad = CLASH;
      }
      if (bad) { error(`dns_master_load: ${file}:${set.line}: ${set.name.text}: ${bad}`); failed(bad); }
    }
    if (set) set.sets = [];
  }

  /** The loader's own reading: a problem is reported and the rest of the line skipped. */
  function want(options, endAllowed) {
    const t = lex.next(options);
    let bad = null;
    if (t.k === 'error') {
      bad = t.why;
      error(`dns_master_load: ${file}:${lex.line}: isc_lex_gettoken() failed: ${bad}`);
    } else if (!endAllowed && (t.k === 'eol' || t.k === 'eof')) {
      bad = END;
      error(`dns_master_load: ${file}:${lex.line - (t.k === 'eol' ? 1 : 0)}: unexpected end of ${t.k === 'eol' ? 'line' : 'file'}`);
    } else if (t.k === 'special') bad = SYNTAX;
    if (!bad) return t;
    trouble = t.k;
    failed(bad);
    error(`dns_master_load: ${file}:${line}: ${bad}`);
    skip = true;
    return null;
  }
  function endOfLine() {
    const t = want({}, true);
    if (!t || t.k === 'eol') return;
    lex.unread();
    failed(EXTRA);
    error(`dns_master_load: ${file}:${line}: ${EXTRA}`);
    skip = true;
  }

  /** A record's reading: the wrong kind of token is put back, so that the closing message can name it. */
  function item(kind = 'word', endAllowed = false) {
    const t = lex.next({ quoted: kind === 'quoted', number: kind === 'number' });
    if (t.k === 'error') { if (t.why === RANGE) lex.unread(); throw new Bad(t.why); }
    if (t.k === kind || (kind === 'quoted' && t.k === 'word')) return t.v;
    if (endAllowed && (t.k === 'eol' || t.k === 'eof')) { lex.unread(); return null; }
    lex.unread();
    if (t.k === 'eol' || t.k === 'eof') throw new Bad(END);
    throw new Bad(kind === 'number' ? 'not a valid number' : 'unexpected token');
  }
  const reject = w => { lex.unread(); throw new Bad(w); };
  /** `check(name)` false: a warning, or in strict mode an error. */
  function nameItem(check = null) {
    const v = item();
    let n;
    try { n = readName(v, origin); } catch (e) { if (!(e instanceof Bad)) throw e; reject(e.message); }
    if (check && !check(n)) {
      if (strict) reject(BAD_NAME);
      warn(`${file}:${lex.line}: warning: ${n.text}: ${BAD_NAME}`);
    }
    return n;
  }
  const small = max => { const n = item('number'); if (n > max) reject(RANGE); return n; };
  const READ = {
    SOA(rec) {
      const m = nameItem(isHostname);
      const r = nameItem(isMailbox);
      rec.mname = m.key;
      rec.rname = r.key;
      rec.serial = item('number');
      for (const f of ['refresh', 'retry', 'expire', 'minimum']) rec[f] = parseTtl(item()) ?? reject(SYNTAX);
    },
    A(rec) { rec.addr = parseIp(item()) ?? reject('bad dotted quad'); },
    AAAA(rec) { const v = item(); rec.addr6 = (/[/%]/.test(v) ? null : parseIp6(v)) ?? reject('bad IPv6 address'); },
    NS(rec) { const n = nameItem(isHostname); rec.target = n.key; rec.shown = n.text; },
    CNAME(rec) { rec.target = nameItem().key; },
    DNAME(rec) { rec.target = nameItem().key; },
    PTR(rec, owner) { rec.target = nameItem(/\.(in-addr|ip6)\.arpa$/.test(owner.key) ? isHostname : null).key; },
    MX(rec) {
      rec.pref = small(0xffff);
      const v = item();
      lex.unread();
      if (parseIp(v.replace(/\.$/, '')) !== null || parseIp6(v) !== null) warn(`${file}:${lex.line}: warning: '${v}': MX is an address`);
      const n = nameItem(isHostname);
      rec.target = n.key; rec.shown = n.text;
    },
    TXT(rec) {
      const parts = [];
      for (let v = item('quoted', true); v !== null; v = item('quoted', true)) {
        if (v.length > 255) reject(SYNTAX);
        parts.push(v);
      }
      if (!parts.length) throw new Bad(END);
      rec.text = parts.join('" "');
    },
    SRV(rec) {
      const n = [small(0xffff), small(0xffff), small(0xffff)];
      const t = nameItem();
      rec.target = t.key; rec.shown = t.text;
      rec.data = `${n.join(' ')} ${t.key}.`;
    },
    CAA(rec) {
      const flags = small(255);
      const tag = item();
      if (!/^[a-z0-9]+$/i.test(tag)) reject(SYNTAX);
      rec.data = `${flags} ${tag} "${item('quoted')}"`;
    },
  };

  /** Record data up to the end of the line. Returns true if it was accepted. */
  function readData(rec, owner) {
    const probe = lex.next({ quoted: true });
    if (probe.k === 'error') {
      error(`dns_rdata_fromtext: ${file}:${lex.line}: ${probe.why}`);
      failed(probe.why);
      return false;
    }
    lex.unread();
    let bad = null;
    try {
      if (READ[rec.type]) READ[rec.type](rec, owner);
      else {
        const parts = [item('quoted')];
        for (let v = item('quoted', true); v !== null; v = item('quoted', true)) parts.push(v);
        rec.data = parts.join(' ');
      }
    } catch (e) {
      if (!(e instanceof Bad)) throw e;
      bad = e.message;
    }
    for (let told = false; ;) {
      const here = lex.line;
      const t = lex.next({});
      const say = (near = '') => { if (!told) error(`dns_rdata_fromtext: ${file}:${here}: ${near}${bad}`); told = true; };
      if (t.k === 'error') { bad ??= t.why; say(); break; }
      if (t.k === 'eol' || t.k === 'eof') {
        if (bad && !told) say(`near ${t.k}: `);
        else if (t.k === 'eof') warn(`${file}:${lex.line}: file does not end with newline`);
        break;
      }
      bad ??= EXTRA;
      say(t.k === 'word' ? `near '${t.v}': ` : '');
    }
    if (bad) failed(bad);
    return !bad;
  }

  const readClass = v => CLASSES[v?.toUpperCase()] ?? null;
  const limit = n => {
    if (n <= 0x7fffffff) return n;
    warn(`dns_master_load: ${file}:${line}: $TTL ${n} > MAXTTL, setting $TTL to 0`);
    return 0;
  };

  for (;;) {
    line = lex.line;
    let t = want({ blank: true, quoted: true }, true);
    if (!t) continue;
    line = lex.line;
    if (t.k === 'eof') { if (skip) warn(`${file}: file does not end with newline`); break; }
    if (t.k === 'eol') { skip = false; continue; }
    if (skip) continue;

    const sameOwner = t.k === 'blank';
    let drop = current?.drop ?? false;
    if (!sameOwner) {
      const word = t.v.toUpperCase();
      if (word === '$TTL') {
        t = want({}, false);
        if (!t) { if (trouble !== 'special') { ttl = 0; defaultTtl ??= 0; } continue; }
        const n = parseTtl(t.v);
        if (n === null) failed('bad ttl');
        ttl = defaultTtl = limit(n ?? 0);
        endOfLine();
        continue;
      }
      if (word === '$INCLUDE' || word === '$GENERATE') {
        warn(`${file}:${line}: ${word} is skipped: the simulator does not carry it out`);
        skip = true;
        continue;
      }
      if (word === '$ORIGIN') {
        t = want({}, false);
        if (!t) continue;
        originNext = true;
      } else if (word.startsWith('$')) {
        error(`dns_master_load: ${file}:${line}: unknown $ directive '${t.v}'`);
        failed(SYNTAX);
      }
      let name;
      try { name = readName(t.v, origin); } catch (e) {
        if (!(e instanceof Bad)) throw e;
        failed(e.message);
        error(`dns_master_load: ${file}:${line}: ${e.message}`);
        skip = true;
        continue;
      }
      if (originNext) {
        origin = name;
        originNext = false;
        originChanged = true;
        endOfLine();
        continue;
      }
      if (glue && glue.name.text !== name.text) { file_(glue); glue = null; }
      if (!glue && current?.name.text !== name.text) {
        if (current?.delegation && current.sets.some(x => x.type === 'NS' && x.records.some(r => r.target === name.key))) glue = open(name);
        else { file_(current); current = open(name); }
      }
      drop = !within(name, top);
      if (drop) warn(`${file}:${line}: ignoring out-of-zone data (${name.text})`);
      if (current) current.drop = drop;
    }

    // [TTL] [class] type, or [class] [TTL] type
    t = want({}, sameOwner);
    if (!t) continue;
    if (sameOwner) {
      if (t.k === 'eol') { skip = false; continue; }
      if (t.k === 'eof') { warn(`${file}: file does not end with newline`); skip = false; lex.unread(); continue; }
      if (!current) {
        error(`${file}:${line}: no current owner name`);
        failed('no owner');
        skip = true;
        continue;
      }
      if (originChanged) warn(`${file}:${line}: record with inherited owner (${current.name.text}) immediately after $ORIGIN (${origin.text})`);
    }
    originChanged = false;
    let cls = readClass(t.v);
    if (cls && !(t = want({}, false))) continue;
    const given = parseTtl(t.v);
    if (given !== null) {
      ttl = limit(given);
      ttlKnown = true;
      if (!(t = want({}, false))) continue;
    }
    if (!cls && (cls = readClass(t.v)) && !(t = want({}, false))) continue;
    const type = t.v.toUpperCase();
    if (!READ[type] && !OPAQUE_TYPES.has(type)) {
      warn(`${file}:${line}: unknown RR type '${t.v}'`);
      errors.push(warnings.pop());
      failed('unknown class/type');
      skip = true;
      continue;
    }
    if (cls && cls !== 'IN') {
      error(`${file}:${line}: class '${cls}' != zone class 'IN'`);
      failed('bad class');
      skip = true;
      continue;
    }
    if (type === 'NS' && !glue) current.delegation = true;
    if (type === 'NS' && !strict) {
      t = want({}, false);
      if (!t) continue;
      const v = t.v.replace(/\.$/, '');
      if (parseIp(v) !== null || parseIp6(v) !== null) warn(`${file}:${line}: NS record '${t.v}' appears to be an address`);
      lex.unread();
    }
    const set = glue ?? current;
    const owner = set.name;
    if (['A', 'AAAA', 'MX'].includes(type) && !isHostname(owner, true) && !(type !== 'MX' && /^(_spf(_verify|_rate)?|gc\._msdcs)\./i.test(owner.key) && isHostname(makeName(owner.labels.slice(owner.labels[0] === 'gc' ? 2 : 1))))) {
      (strict ? error : warn)(`${file}:${line}: ${owner.text}: ${BAD_OWNER}`);
      if (strict) failed(BAD_OWNER);
    }
    const rec = { name: owner.key, ttl: null, cls: 'IN', type, line };
    if (!readData(rec, owner)) continue;
    if (drop) continue;
    if (type === 'SOA' && current.name.key !== top.key) {
      error(`${file}:${line}: SOA record not at top of zone (${current.name.text})`);
      failed('not at top of zone');
      skip = true;
      continue;
    }

    // Which TTL applies: the record's own, else $TTL, else the SOA's last number, else the TTL of the record before.
    if (!ttlKnown && defaultTtl === null) {
      if (type === 'SOA') {
        warn(`${file}:${line}: no TTL specified; using SOA MINTTL instead`);
        ttl = defaultTtl = limit(rec.minimum);
      } else {
        warn(`${file}:${line}: no TTL specified; zone rejected`);
        errors.push(warnings.pop());
        failed('no ttl');
        ttl = 0;
      }
    } else if (given === null && defaultTtl !== null) ttl = defaultTtl;
    else if (given === null && !told1035) {
      warn(`${file}:${line}: using RFC1035 TTL semantics`);
      told1035 = true;
    }
    let same = set.sets.find(x => x.type === type);
    if (!same) set.sets.unshift(same = { type, ttl, records: [] });
    else if (same.ttl !== ttl) {
      warn(`${file}:${line}: TTL set to prior TTL (${same.ttl})`);
      ttl = same.ttl;
    }
    rec.ttl = ttl;
    same.records.push(rec);
    set.line = line;
  }
  file_(current);
  file_(glue);

  // The file as such is fine: now the zone.
  const soa = db.find(r => r.type === 'SOA') ?? null;
  if (!why) checkZone({ top, db, byName, soa, error, warn });
  const ok = !why && !errors.length;
  const records = db.map(({ shown, ...r }) => r).sort((a, b) => a.line - b.line);
  return { ok, zone: top.key, file, records: ok ? records : [], serial: soa?.serial ?? null, soa: records.find(r => r.type === 'SOA') ?? null, errors, warnings, log, why };
}

/** Checks on the zone as a whole; BIND makes them only when every line could be read. */
function checkZone({ top, db, byName, soa, error, warn }) {
  const says = `zone ${top.key}/IN:`;
  const at = (name, type) => db.filter(r => r.name === name && r.type === type);
  const delegated = name => [...byName].some(([n, types]) => n !== top.key && types.has('NS') && (name === n || name.endsWith(`.${n}`)));
  /** 'ok', 'none' or 'cname': what an address lookup for the target finds in this zone. */
  const addresses = target => {
    if (target !== top.key && !target.endsWith(`.${top.key}`)) return 'ok';
    if (delegated(target)) return 'ok';
    let types = byName.get(target);
    const below = [...byName.keys()].some(n => n.endsWith(`.${target}`));
    for (let up = target.replace(/^[^.]*\.?/, ''); !types && !below && up.length >= top.key.length; up = up.replace(/^[^.]*\.?/, '')) {
      types = byName.get(`*.${up}`);
      if (byName.has(up)) break;
    }
    if (types?.has('CNAME')) return 'cname';
    return types?.has('A') || types?.has('AAAA') ? 'ok' : 'none';
  };
  const TEXT = { none: 'has no address records (A or AAAA)', cname: 'is a CNAME (illegal)' };
  const sorted = list => [...list].sort((a, b) => a.shown.length - b.shown.length || (a.shown < b.shown ? -1 : 1));
  let bad = false;
  const ns = at(top.key, 'NS');
  for (const r of sorted(ns)) {
    const a = addresses(r.target);
    if (a !== 'ok') { error(`${says} NS '${r.shown}' ${TEXT[a]}`); bad = true; }
  }
  if (!soa) { error(`${says} has 0 SOA records`); bad = true; }
  if (!ns.length) { error(`${says} has no NS records`); bad = true; }
  if (bad) return;
  const order = n => n.split('.').reverse().join('\0');
  for (const n of [...byName.keys()].sort((a, b) => (order(a) < order(b) ? -1 : 1))) {
    // Name servers of a delegated name are checked at that name, everything else only where this zone still answers.
    const types = byName.get(n).has('NS') && n !== top.key ? ['NS'] : delegated(n) ? [] : ['MX', 'SRV'];
    for (const type of types) for (const r of sorted(at(n, type))) {
      const a = addresses(r.target);
      if (a !== 'ok' && r.target) warn(`${says} ${n}/${type} '${r.shown}' ${TEXT[a]}`);
    }
  }
}

/** The lines named and named-checkzone log after a failed zone load (a zone-level check has no "loading" line). */
export function zoneLoadFailure(res, file = res.file) {
  return [...(res.why ? [`zone ${res.zone}/IN: loading from master file ${file} failed: ${res.why}`] : []), `zone ${res.zone}/IN: not loaded due to errors.`];
}

/** What named-checkzone prints. */
export function checkzoneOutput(res) {
  return [...res.log, ...(res.ok ? [`zone ${res.zone}/IN: loaded serial ${res.serial}`, 'OK'] : zoneLoadFailure(res))];
}
