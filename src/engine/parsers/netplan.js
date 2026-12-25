// Netplan (YAML) reader for one Ethernet interface. It refuses what the real one refuses, at the same line and column and in
// the same words: compared with netplan 1.1.2 of Ubuntu 24.04 (tests/unit/netplan.test.js holds the real answers).
// ---- ipv6: IPv6 addresses in "addresses" and a default route per family; the router may be given by its link-local address.
import { parseIp, parseCidr, networkOf, inSubnet } from '../ipv4.js';
import { parseCidr6, parseIp6, fmtIp6, prefix6 } from '../ipv6.js';

export function renderNetplan(nic, cfg, fmtIp, v6 = null) {
  const addrs = [`${fmtIp(cfg.addr)}/${cfg.len}`, ...(v6?.addrs || []).map(a => `"${fmtIp6(a.addr)}/${a.len}"`)];
  const vias = [...(cfg.gw === null || cfg.gw === undefined ? [] : [fmtIp(cfg.gw)]), ...(v6?.gw ? [`"${fmtIp6(v6.gw)}"`] : [])];
  return `# /etc/netplan/01-netcfg.yaml  (apply with: netplan apply)
network:
  version: 2
  ethernets:
    ${nic}:
      addresses: [${addrs.join(', ')}]
${vias.length ? `      routes:\n${vias.map(v => `        - to: default\n          via: ${v}\n`).join('')}` : ''}      nameservers:
        addresses: [${(cfg.dns || []).map(fmtIp).join(', ')}]
`;
}

// ------------------------------------------------------------------ YAML: block and flow mappings, lists, scalars
// A node is { kind: 'map'|'seq'|'text', line, col, ... }; line and col count from 1 and point where the real parser points.

class Refused extends Error {
  constructor(line, col, text, yaml = false) { super(text); Object.assign(this, { line, col, yaml }); }
}
const INDENT = 'inconsistent indentation', DASH = "did not find expected '-' indicator";
const bad = (line, col, text) => { throw new Refused(line, col, text, true); };
const NODE = 'did not find expected node content';
/** Length up to the end of a key in quotation marks that begins at `at`; 0 when there is none, or its mark is never closed. */
const quotedKey = (s, at) => ('"\''.includes(s[at]) ? s.indexOf(s[at], at + 1) + 1 : 0);
/** Position of the ":" that ends a key: followed by a blank or by the end of the line. */
const colon = (s, from = 0) => { for (let i = from; i < s.length; i++) if (s[i] === ':' && (i + 1 === s.length || s[i + 1] === ' ')) return i; return -1; };

function readYaml(text) {
  const all = text.split('\n');
  const lines = []; // { n, at: indent, s: text without comment }
  all.forEach((raw, i) => {
    const s = raw.replace(/(^|\s)#.*$/, '').trimEnd();
    if (!s.trim() || (s === '---' && !lines.length)) return;
    const at = s.length - s.trimStart().length, tab = s.slice(0, at).indexOf('\t');
    lines.push({ n: i + 1, at, s, tab });
  });
  let k = 0;
  const cur = () => { const l = lines[k]; if (l && l.tab >= 0) bad(l.n, l.tab + 1, 'tabs are not allowed for indent'); return l; };

  /** Text that ends with its line, and goes on in deeper lines. `inMap`: it stands in a mapping, as a key or a value. */
  function plain(l, from, outer, inMap) {
    const node = { kind: 'text', line: l.n, col: from + 1, v: l.s.slice(from).trim() };
    const twice = colon(l.s, from);
    if (twice >= 0) bad(l.n, twice + 1, 'mapping values are not allowed in this context');
    k++;
    while (cur() && cur().at > outer) {
      const c = colon(cur().s, cur().at);
      if (c >= 0) bad(cur().n, c + 1, inMap ? INDENT : 'mapping values are not allowed in this context');
      node.v += ` ${cur().s.trim()}`;
      k++;
    }
    return node;
  }

  /** [a, b] or {a: b} or "text": may run over several lines. */
  function flow(l, from) {
    let i = from;
    const eof = () => { throw new Refused(all.length, 1, 'aliases are not supported', true); };
    const skip = () => { for (;;) { while (i < l.s.length && l.s[i] === ' ') i++; if (i < l.s.length) return; k++; l = lines[k]; if (!l) eof(); i = l.at; } };
    const value = () => {
      skip();
      const node = { line: l.n, col: i + 1 };
      const c = l.s[i];
      if (c === '"' || c === "'") {
        let v = '';
        for (i++; ; i++) {
          while (i >= l.s.length) { k++; l = lines[k]; if (!l) eof(); i = l.at; v += ' '; }
          if (l.s[i] === c) break;
          v += l.s[i];
        }
        i++;
        return { ...node, kind: 'text', v, quoted: true };
      }
      if (c === '[' || c === '{') {
        const map = c === '{', items = [];
        i++;
        for (;;) {
          skip();
          if (l.s[i] === (map ? '}' : ']')) { i++; break; }
          const item = value();
          skip();
          if (l.s[i] === ':' && (map || item.line === l.n)) { // {a: b}, and [a: b] is a list with one small mapping in it
            i++;
            const pair = { key: item, value: value() };
            items.push(map ? pair : { ...item, kind: 'map', items: [pair] });
            skip();
          } else items.push(map ? { key: item, value: { ...item, kind: 'text', v: '' } } : item);
          if (l.s[i] === ',') { i++; continue; }
          if (l.s[i] !== (map ? '}' : ']')) bad(l.n, i + 1, map ? "did not find expected ',' or '}'" : "did not find expected ',' or ']'");
        }
        return { ...node, kind: map ? 'map' : 'seq', items };
      }
      let v = '';
      for (;;) {
        while (i < l.s.length && !',[]{}'.includes(l.s[i]) && !(l.s[i] === ':' && (i + 1 === l.s.length || ' ,[]{}'.includes(l.s[i + 1])))) v += l.s[i++];
        if (i < l.s.length) break;
        k++; l = lines[k]; if (!l) eof(); i = l.at; v += ' ';
      }
      return { ...node, kind: 'text', v: v.trim() };
    };
    const node = value();
    const rest = l.s.slice(i).trim();
    if (rest) bad(l.n, i + 1 + l.s.slice(i).search(/\S/), INDENT);
    k++;
    return node;
  }

  /** What stands behind "key:" or "- " in the line at `from`, or in the lines below it. */
  function behind(l, from, own, inMap) {
    let i = from;
    while (i < l.s.length && l.s[i] === ' ') i++;
    if (i < l.s.length) return '[{"\''.includes(l.s[i]) ? flow(l, i) : plain(l, i, own, inMap);
    k++;
    const next = cur();
    const list = next && /^-( |$)/.test(next.s.slice(next.at));
    if (next && (next.at > own || (inMap && list && next.at === own))) return block(next.at, own);
    return { kind: 'text', line: l.n, col: l.s.length + 1, v: '', empty: true };
  }

  function block(at, outer) {
    const first = cur();
    if (/^-( |$)/.test(first.s.slice(at))) {
      const node = { kind: 'seq', line: first.n, col: at + 1, items: [] };
      for (let l = cur(); l; l = cur()) {
        if (l.at < at || (l.at === at && at === outer && !/^-( |$)/.test(l.s.slice(at)))) break;
        if (l.at > at || !/^-( |$)/.test(l.s.slice(at))) bad(l.n, l.at + 1, DASH);
        let i = at + 1;
        while (i < l.s.length && l.s[i] === ' ') i++;
        let item;
        if (i < l.s.length && (/^-( |$)/.test(l.s.slice(i)) || (!'[{"\''.includes(l.s[i]) && colon(l.s, i) >= 0))) {
          // the item begins in the line of its dash: read on as if it stood alone at that column
          lines[k] = { ...l, at: i, s: ' '.repeat(i) + l.s.slice(i) };
          item = block(i, at);
        } else item = behind(l, at + 1, at, false);
        node.items.push({ ...item, dash: { line: l.n, col: at + 1 } });
      }
      return node;
    }
    if ('[{'.includes(first.s[at]) || ('"\''.includes(first.s[at]) && !quotedKey(first.s, at))) return flow(first, at);
    if (',]}%@`'.includes(first.s[at])) bad(first.n, at + 1, NODE);
    if (colon(first.s, at) < 0) return plain(first, at, outer, outer >= 0);
    const node = { kind: 'map', line: first.n, col: at + 1, items: [] };
    for (let l = cur(); l; l = cur()) {
      if (l.at < at) break;
      if (l.at > at) bad(l.n, l.at + 1, INDENT);
      if (/^-( |$)/.test(l.s.slice(at))) bad(l.n, at + 1, INDENT);
      if ('"\''.includes(l.s[at]) && !quotedKey(l.s, at)) flow(l, at);
      const c = colon(l.s, quotedKey(l.s, at));
      if (c < 0) { // a key without its colon swallows the next line, or meets a line that ends its block
        plain(l, at, outer, true);
        const next = cur();
        bad(next ? next.n : all.length, next ? next.at + 1 : 1, INDENT);
      }
      const key = { line: l.n, col: at + 1, v: l.s.slice(at, c).trim().replace(/^(["'])(.*)\1$/, '$2') };
      node.items.push({ key, value: behind(l, c + 1, at, true) });
    }
    // the line that ended this block has to belong to one of the blocks around it
    return node;
  }

  if (!cur()) return null;
  const root = block(cur().at, -1);
  if (cur()) bad(cur().n, cur().at + 1, 'did not find expected <document start>');
  return root;
}

// ------------------------------------------------------------------ the keys of netplan

const IFACE_KEYS = new Set(['accept-ra', 'activation-mode', 'addresses', 'critical', 'dhcp-identifier', 'dhcp4', 'dhcp4-overrides', 'dhcp6', 'dhcp6-overrides', 'emit-lldp', 'gateway4', 'gateway6', 'ignore-carrier', 'link-local', 'macaddress', 'match', 'mtu', 'nameservers',
  'openvswitch', 'optional', 'optional-addresses', 'renderer', 'routes', 'routing-policy', 'set-name', 'wakeonlan', 'auth', 'networkmanager', 'ipv6-address-generation', 'ipv6-address-token', 'ipv6-mtu', 'ipv6-privacy']);
const TOP_KEYS = new Set(['bonds', 'bridges', 'dummy-devices', 'ethernets', 'modems', 'nm-devices', 'openvswitch', 'renderer', 'tunnels', 'version', 'virtual-ethernets', 'vlans', 'vrfs', 'wifis']);
const ROUTE_KEYS = new Set(['advertised-mss', 'advertised-receive-window', 'congestion-window', 'from', 'metric', 'mtu', 'on-link', 'scope', 'table', 'to', 'type', 'via']);
const YES = /^(true|yes|on|y)$/i, NO = /^(false|no|off|n)$/i;

/**
 * Read the file for interface `nic`. Returns { ok: false, error: lines } or
 * { ok: true, cfg: { addr, len, gw, dns } | null, v6: { addrs, gw }, acceptRa, warnings, notes }.
 * cfg is null when the file is right but gives this interface no IPv4 address.
 */
export function parseNetplan(text, path, nic) {
  const raw = text.split('\n');
  try { return read(text, nic); } catch (e) {
    if (!(e instanceof Refused)) throw e;
    const say = e.yaml ? `Invalid YAML: ${e.message}:` : `Error in network definition: ${e.message}`;
    return { ok: false, error: `${path}:${e.line}:${e.col}: ${say}\n${raw[e.line - 1] ?? ''}\n${e.line === raw.length ? '\n' : ''}${' '.repeat(e.col - 1)}^` };
  }
}

function read(text, nic) {
  const no = (node, msg) => { throw new Refused(node.line, node.col, msg); };
  const asMap = node => (node.kind === 'map' ? node.items : no(node, 'expected mapping (check indentation)'));
  const asList = node => (node.kind === 'seq' ? node.items : no(node, 'expected sequence'));
  const asText = node => (node.kind === 'text' ? node.v : no(node, 'expected scalar'));
  const known = (key, keys) => { if (!keys.has(key.v)) no(key, `unknown key '${key.v}'`); };
  const truth = node => { const v = asText(node); return YES.test(v) ? true : NO.test(v) ? false : no(node, `invalid boolean value '${v}'`); };

  const cfg = { addr: null, len: null, gw: null, dns: [] };
  const v6 = { addrs: [], gw: null };
  const warnings = [], notes = [], others = [];
  let acceptRa, found = false, dhcp = false, onLink = false;

  const root = readYaml(text);
  const top = root ? asMap(root) : [];
  for (const { key, value } of top) {
    if (key.v !== 'network') no(key, `unknown key '${key.v}'`);
    for (const { key: k1, value: v1 } of asMap(value)) {
      known(k1, TOP_KEYS);
      if (k1.v === 'version') { if (!/^2/.test(asText(v1))) no(v1, 'Only version 2 is supported'); continue; }
      if (k1.v === 'renderer') { if (!['networkd', 'NetworkManager', 'sriov'].includes(asText(v1))) no(v1, `unknown renderer '${v1.v}'`); continue; }
      if (k1.v !== 'ethernets') { notes.push(k1.v); continue; }
      for (const { key: name, value: def } of asMap(v1)) {
        if (/\s/.test(name.v)) no(name, `Invalid name '${name.v}'`);
        if (/[[\]*?]/.test(name.v)) no(name, `Definition ID '${name.v}' must not use globbing`);
        const mine = name.v === nic;
        if (mine) found = true; else others.push(name.v);
        for (const { key: k2, value: v2 } of asMap(def)) {
          known(k2, IFACE_KEYS);
          const put = f => { if (mine) f(); };
          switch (k2.v) {
            case 'addresses': for (const a of asList(v2)) address(a, v2, put); break;
            case 'dhcp4': { const on = truth(v2); put(() => { dhcp = on; }); break; }
            case 'dhcp6': case 'optional': case 'critical': case 'wakeonlan': case 'ignore-carrier': truth(v2); break;
            case 'accept-ra': { const on = truth(v2); put(() => { acceptRa = on; }); break; }
            case 'mtu': if (!/^\d+$/.test(asText(v2))) no(v2, `invalid unsigned int value '${v2.v}'`); put(() => notes.push('mtu')); break;
            case 'gateway4': {
              const g = parseIp(asText(v2));
              if (g === null) no(v2, `invalid IPv4 address '${v2.v}'`);
              put(() => { cfg.gw = g; });
              warnings.push('gateway4');
              break;
            }
            case 'gateway6': {
              const g = parseIp6(asText(v2));
              if (g === null) no(v2, `invalid IPv6 address '${v2.v}'`);
              put(() => { v6.gw = g; });
              warnings.push('gateway6');
              break;
            }
            case 'routes': for (const r of asList(v2)) route(r, put); break;
            case 'nameservers':
              for (const { key: k3, value: v3 } of asMap(v2)) {
                known(k3, new Set(['addresses', 'search']));
                for (const a of asList(v3)) if (k3.v === 'addresses') {
                  const v = parseIp(asText(a));
                  if (v === null && parseIp6(a.v) === null) no(v3, `malformed address '${a.v}', must be X.X.X.X or X:X:X:X:X:X:X:X`);
                  if (v !== null) put(() => cfg.dns.push(v)); // an IPv6 resolver is accepted; this image resolves over IPv4
                }
              }
              break;
            default: put(() => notes.push(k2.v));
          }
        }
      }
    }
  }
  if (cfg.gw !== null && cfg.addr !== null && !onLink && !inSubnet(cfg.gw, cfg.addr, cfg.len)) { cfg.lost = cfg.gw; cfg.gw = null; } // the kernel takes no route through a router it cannot reach
  const { lost, ...ipv4 } = cfg;
  return { ok: true, cfg: ipv4.addr === null ? null : ipv4, v6, acceptRa, warnings, notes, found, others, dhcp, lost: lost ?? null };

  /** The real netplan points at the list, not at the entry in it. */
  function address(node, list, put) {
    const v = asText(node), slash = v.lastIndexOf('/');
    if (slash < 0) no(list, `address '${v}' is missing /prefixlength`);
    const bare = v.slice(0, slash), len = v.slice(slash + 1);
    const six = bare.includes(':');
    if (!/^\d+$/.test(len) || Number(len) > (six ? 128 : 32)) no(list, `invalid prefix length in address '${v}'`);
    if (six) {
      const c = parseCidr6(v);
      if (!c) no(list, `malformed address '${v}', must be X.X.X.X/NN or X:X:X:X:X:X:X:X/NN`);
      if (c.len < 127 && c.addr === prefix6(c.addr, c.len)) notes.push(`${v} is the address of the network itself`);
      put(() => v6.addrs.push({ addr: c.addr, len: c.len }));
      return;
    }
    const c = parseCidr(v);
    if (!c) no(list, `malformed address '${v}', must be X.X.X.X/NN or X:X:X:X:X:X:X:X/NN`);
    put(() => {
      if (cfg.addr !== null) { notes.push(`second address ${v}`); return; }
      if (c.len < 31 && c.ip === networkOf(c.ip, c.len)) notes.push(`${v} is the address of the network itself`);
      Object.assign(cfg, { addr: c.ip, len: c.len });
    });
  }

  function route(node, put) {
    const r = {};
    for (const { key, value } of asMap(node)) {
      known(key, ROUTE_KEYS);
      r[key.v] = value;
      if (key.v === 'on-link') { const on = truth(value); put(() => { onLink ||= on; }); } else if (key.v === 'metric' || key.v === 'table' || key.v === 'mtu') { if (!/^\d+$/.test(asText(value))) no(value, `invalid unsigned int value '${value.v}'`); } else asText(value);
    }
    const family = v => (parseIp(v.split('/')[0]) !== null ? 4 : parseIp6(v.split('/')[0]) !== null ? 6 : null);
    if (r.to && r.to.v !== 'default' && !family(r.to.v)) no(r.to, "invalid IP family '-1'");
    if (r.via && !family(r.via.v)) no(r.via, "invalid IP family '-1'");
    const all = r.to && (r.to.v === 'default' || r.to.v === '0.0.0.0/0' || r.to.v === '::/0');
    // without "via" a route leads to hosts on this cable; for "default" the real program crashes there, this one says what is missing
    if (!r.to || (all && !r.via)) no(node.dash || node, "global unicast route must include both a 'to' and 'via' IP");
    if (!all) { put(() => notes.push(`route to ${r.to.v}`)); return; }
    const via6 = family(r.via.v) === 6;
    put(() => {
      if ((via6 ? v6.gw : cfg.gw) !== null) { warnings.push(via6 ? 'default6' : 'default4'); return; }
      if (via6) v6.gw = parseIp6(r.via.v.split('/')[0]); else cfg.gw = parseIp(r.via.v.split('/')[0]);
    });
  }
}
