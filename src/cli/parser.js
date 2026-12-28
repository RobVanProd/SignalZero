// IOS-style command matcher: unique-prefix keyword abbreviation, typed arguments, ambiguity detection,
// caret error markers and context help ("?"). Grammar entries are templates such as
//   'show interfaces <IF>'   'ip route <IP> <MASK> <NH>'   'description <LINE>'
import { parseIp, maskToPrefix, parseRangeList } from '../engine/ipv4.js';
import { canonIf } from '../engine/model.js';
import { parseIp6, parseCidr6 } from '../engine/ipv6.js';

// How far a refused word still agrees with what its place takes: the ^ stands under the first letter that does not.
/** How many letters two words have in common at their beginning. */
export const common = (a, b) => { let n = 0; while (n < a.length && a[n] === b[n]) n++; return n; };
/** The longest beginning of `t` that `ok` takes for the beginning of something valid. */
const longest = (t, ok) => { let n = t.length; while (n && !ok(t.slice(0, n))) n--; return n; };
/** Digits that can still become a number from lo to hi: 26 ports, so 0/2 can be one and 0/27 cannot. */
export const numFit = (t, lo, hi) => longest(t, x => {
  if (!/^\d+$/.test(x)) return false;
  for (let a = Number(x), b = a; a <= hi; a *= 10, b = b * 10 + 9) { if (b >= lo) return true; if (!a) return false; }
  return false;
});
/** A number from lo to hi: <1-15> in a template. */
const rangeOf = (lo, hi) => ({
  help: [[`<${lo}-${hi}>`, '']],
  parse: t => (/^-?\d+$/.test(t) && Number(t) >= lo && Number(t) <= hi ? Number(t) : null),
  fit: t => (lo < 0 && t.startsWith('-') ? 1 + numFit(t.slice(1), 0, -lo) : numFit(t, Math.max(lo, 0), hi)),
});
export const ipFit = t => longest(t, x => x.split('.').length <= 4 && x.split('.').every((o, i, all) => (o === '' ? i > 0 && i === all.length - 1 : /^\d+$/.test(o) && Number(o) <= 255)));
export const ip6Fit = t => /^[\da-f:]*/i.exec(t)[0].length;
const ifFit = t => { const word = /^[a-z]*/i.exec(t)[0].toLowerCase(), n = common(word, 'gigabitethernet'); return n < word.length ? n : n + /^\d*(\/\d*)?(\.\d*)?/.exec(t.slice(n))[0].length; };

/** Where files can be, for "copy" and its like. A name without a colon is a file of the current directory. */
export const PLACES = /^(archive|bootflash|cns|disk\d|flash\d*|ftp|https?|null|nvram|rcp|scp|slot\d|sup-bootflash|system|tar|tftp|tmpsys|usb\d|usbflash\d|usbtoken\d|vb|xmodem|ymodem):/i;

/** Interfaces in software that canonIf does not know, written with their number in one word: Dialer1. */
const SOFT = ['dialer', 'bvi', 'virtual-template', 'multilink', 'nvi', 'null'];

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'], monthFit = t => Math.max(...MONTHS.map(m => common(t.toLowerCase(), m)));

const PORT = ['GigabitEthernet', 'GigabitEthernet IEEE 802.3z'];

/** help: what "?" prints for the argument, where ios-help.js knows nothing better. */
export const ARG_TYPES = {
  IP: { help: [['A.B.C.D', 'IP address']], parse: t => parseIp(t), fit: ipFit },
  MASK: { help: [['A.B.C.D', 'IP subnet mask']], parse: t => (maskToPrefix(t) === null ? null : maskToPrefix(t)), fit: ipFit },
  SUBNET: { help: [['A.B.C.D', 'IP subnet mask']], parse: t => parseIp(t), fit: ipFit }, // any address: the command itself says what is wrong with it as a mask
  WILD: { help: [['A.B.C.D', 'Wildcard bits']], parse: t => parseIp(t), fit: ipFit },
  IF: { help: [PORT], parse: t => canonIf(t), fit: ifFit },
  NUM: { help: [['<0-4294967295>', '']], parse: t => (/^\d+$/.test(t) ? Number(t) : null), fit: t => /^\d*/.exec(t)[0].length },
  VLAN: { help: [['<1-4094>', 'VLAN ID']], parse: t => (/^\d+$/.test(t) && +t >= 1 && +t <= 4094 ? Number(t) : null), fit: t => numFit(t, 1, 4094) },
  VLIST: { help: [['WORD', 'VLAN IDs, for example 10,20-25']], parse: t => parseRangeList(t), fit: t => /^[\d,-]*/.exec(t)[0].length },
  WORD: { help: [['WORD', '']], parse: t => t },
  LINE: { help: [['LINE', '']], parse: t => t, rest: true },
  NH: { help: [['A.B.C.D', "Forwarding router's address"], PORT], parse: t => parseIp(t) ?? canonIf(t), fit: t => Math.max(ipFit(t), ifFit(t)) },
  // ---- behind commands that are only noted (ios-behind.js)
  PFX: { help: [['A.B.C.D/nn', 'IP prefix <network>/<length>, e.g., 35.0.0.0/8']], parse: t => (/^[\d.]+\/([12]?\d|3[0-2])$/.test(t) ? parseIp(t.split('/')[0]) : null), fit: t => { const n = ipFit(t); return t[n] === '/' ? n + 1 + numFit(t.slice(n + 1), 0, 32) : n; } },
  LIST: { help: [['WORD', '']], parse: t => (/^\d+(-\d+)?(,\d+(-\d+)?)*$/.test(t) ? t : null), fit: t => /^[\d,-]*/.exec(t)[0].length },
  HMS: { help: [['hh:mm:ss', 'Current Time']], parse: t => (/^([01]?\d|2[0-3])(:[0-5]\d){2}$/.test(t) ? t : null), fit: t => /^[\d:]*/.exec(t)[0].length },
  MONTH: { help: [['MONTH', 'Month of the year']], parse: t => (monthFit(t) === t.length && t.length > 2 ? t : null), fit: monthFit },
  LEN: { help: [['/nn or A.B.C.D', 'Network mask or prefix length']], parse: t => (/^\/([12]?\d|3[0-2])$/.test(t) ? t : null), fit: t => (t[0] === '/' ? 1 + numFit(t.slice(1), 0, 32) : 0) },
  HEX: { help: [['<0x0-0xFFFF>', 'Config register number']], parse: t => (/^0x[\da-f]{1,4}$/i.test(t) ? t : null), fit: t => /^(0(x[\da-f]{0,4})?)?/i.exec(t)[0].length },
  PCT: { help: [['<0.00 - 100.00>', 'Enter Integer part of level as storm suppression level']], parse: t => (/^\d{1,3}(\.\d{1,2})?$/.test(t) && Number(t) <= 100 ? Number(t) : null), fit: t => /^\d*(\.\d{0,2})?/.exec(t)[0].length },
  FILE: { help: [['WORD', '']], parse: t => (!t.includes(':') || PLACES.test(t) ? t : null), fit: () => 0 },
  SIF: { help: [], parse: t => { const [, word, n] = /^([a-z-]{2,}?)(\d+)$/i.exec(t) || []; return n && SOFT.some(w => w.startsWith(word.toLowerCase())) ? t : null; }, fit: t => Math.max(...SOFT.map(w => common(t.toLowerCase(), w))) },
  // ---- ipv6
  IP6: { help: [['X:X:X:X::X', 'IPv6 address']], parse: t => (t.includes(':') ? parseIp6(t) : null), fit: ip6Fit },
  PFX6: { help: [['X:X:X:X::X/<0-128>', 'IPv6 prefix']], parse: t => (t.includes(':') ? parseCidr6(t) : null), fit: ip6Fit },
  NH6: { help: [['X:X:X:X::X', 'IPv6 address of next-hop'], PORT], parse: t => (t.includes(':') ? parseIp6(t) : canonIf(t)), fit: t => Math.max(ip6Fit(t), ifFit(t)) },
  // ---- ospf (Act II): OSPF area ID, decimal or dotted; the text is kept because IOS shows it as entered
  AREA: { help: [['<0-4294967295>', 'OSPF area ID as a decimal value'], ['A.B.C.D', 'OSPF area ID in IP address format']], parse: t => (/^\d+$/.test(t) && Number(t) <= 4294967295 ? { area: Number(t), text: String(Number(t)) } : parseIp(t) !== null ? { area: parseIp(t), text: t } : null), fit: ipFit },
};

export function tokenize(line) {
  const toks = [];
  const re = /\S+/g;
  let m;
  while ((m = re.exec(line))) toks.push({ v: m[0], pos: m.index });
  return toks;
}

function compile(template) {
  return template.split(/\s+/).map(w => {
    const m = /^<([A-Z][A-Z0-9]*)(?::([a-z0-9]+))?>$/.exec(w);
    if (m) return { arg: m[1], name: m[2] || m[1].toLowerCase(), type: ARG_TYPES[m[1]] };
    const n = /^<(-?\d+)-(-?\d+)>$/.exec(w);
    if (n) return { arg: 'NUM', name: 'num', type: rangeOf(Number(n[1]), Number(n[2])) };
    return { kw: w.toLowerCase(), as: w === 'Null0' ? 'Null' : w }; // as: how the device writes it
  });
}

/** The screen that "?" prints: capitals and numbers first, the text two blanks behind the longest word, a long text broken as on a device. */
export function helpScreen(rows, cr = false) {
  const wide = Math.max(0, ...rows.map(([w]) => w.length)) + 4, order = (a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);
  const end = cr || rows.some(([w]) => w === '<cr>');
  return rows.filter(([w]) => w !== '<cr>').sort(order).flatMap(([w, text]) => helpRow(`  ${w}`.padEnd(wide), text ?? '')).concat(end ? ['  <cr>'] : []);
}

/** Printed screens show rows of 79 columns, and what would make 80 goes under the text. */
function helpRow(head, text) {
  const lines = [head];
  for (const word of text.split(' ')) {
    const line = lines.at(-1), next = line + (line.length > head.length ? ' ' : '') + word;
    if (next.length > 79 && line.length > head.length) lines.push(' '.repeat(head.length) + word); else lines[lines.length - 1] = next;
  }
  return lines.map(l => l.trimEnd());
}

const wordsOf = c => c.spec.map(s => s.kw || `<${s.arg}>`);
/** The line without its "no", every other word where it was. */
const plain = (cmd, line) => (cmd.spec[0].kw === 'no' ? line.replace(/\S+/, w => ' '.repeat(w.length)) : line);

export class Grammar {
  /**
   * What "?" prints: word(mode, words before, word), args(mode, words before, argument, command), rest(...) behind an argument that takes
   * the whole line, range(mode, words before) where the numbers that our commands name one by one are a range on a device ("line console 0"),
   * missing: a last line for a screen on which a text is missing.
   * behind(mode, command): a grammar of its own for what may stand behind a command that takes any text, or null.
   */
  constructor(texts = {}) { this.cmds = {}; this.texts = { word: () => '', args: (mode, before, { type }) => type.help, rest: () => [['<cr>']], range: () => null, behind: () => null, missing: null, ...texts }; }

  add(mode, template, handler, opts = {}) {
    const modes = Array.isArray(mode) ? mode : [mode];
    for (const m of modes) (this.cmds[m] ||= []).push({ spec: compile(template), template, handler, ...opts });
    return this;
  }

  /**
   * Match a command line. Returns one of:
   *  { ok: true, cmd, args, at, open }  { error: 'ambiguous'|'incomplete'|'invalid', pos }
   * at: where each argument stands in the line. open: where a text begins that nobody has checked. pos of an invalid line: the first letter
   * that no command can continue with.
   */
  match(mode, line) {
    const m = this.read(mode, line);
    if (!m.ok) return m;
    const g = this.texts.behind(mode, m.cmd);
    if (!g) return { ...m, open: m.at.rest };
    const r = g.read(mode, plain(m.cmd, line));
    if (r.ok) return { ...m, open: r.at.rest };
    return r.error === 'incomplete' && m.cmd.spec[0].kw === 'no' ? m : r; // "no ip ssh version" takes a setting back without naming it
  }

  read(mode, line) {
    const toks = tokenize(line);
    let alive = (this.cmds[mode] || []).map(c => ({ c, args: {}, at: {}, done: false }));
    for (let i = 0; i < toks.length; i++) {
      const tok = toks[i];
      const low = tok.v.toLowerCase();
      const exact = [];
      const prefix = new Map();
      const argm = [];
      for (const cand of alive) {
        if (cand.done) continue;
        const spec = cand.c.spec[i];
        if (!spec) continue;
        if (spec.kw) {
          if (spec.kw === low) exact.push(cand);
          else if (spec.kw.startsWith(low)) {
            if (!prefix.has(spec.kw)) prefix.set(spec.kw, []);
            prefix.get(spec.kw).push(cand);
          }
        } else if (spec.type.rest) {
          argm.push({ ...cand, args: { ...cand.args, [spec.name]: line.slice(tok.pos).trim() }, at: { ...cand.at, [spec.name]: tok.pos }, done: true });
        } else {
          const v = spec.type.parse(tok.v);
          if (v !== null && v !== undefined) argm.push({ ...cand, args: { ...cand.args, [spec.name]: v }, at: { ...cand.at, [spec.name]: tok.pos } });
        }
      }
      if (exact.length) alive = exact;
      else if (prefix.size > 1) return { error: 'ambiguous', pos: tok.pos, token: tok.v };
      else if (prefix.size === 1) alive = [...prefix.values()][0];
      else if (argm.length) alive = argm;
      else {
        const here = alive.map(c => c.c.spec[i]).filter(Boolean);
        if (here.some(x => x.arg === 'VLIST')) return { error: 'invalid', pos: tok.pos, token: tok.v, list: true }; // read as one word: the switch says what is wrong inside it
        const n = Math.max(0, ...here.map(x => (x.kw ? common(low, x.kw) : x.type.fit(tok.v))));
        if (n < tok.v.length || !here.some(x => x.arg === 'IF')) return { error: 'invalid', pos: tok.pos + (n < tok.v.length ? n : 0), token: tok.v };
        // "interface g" is right as far as it goes: the number of the port is still missing
        return i === toks.length - 1 ? { error: 'incomplete' } : { error: 'invalid', pos: toks[i + 1].pos, token: toks[i + 1].v };
      }
      if (alive.some(a => a.done)) {
        const d = alive.find(a => a.done);
        return { ok: true, cmd: d.c, args: d.args, at: d.at };
      }
    }
    const complete = alive.filter(a => a.c.spec.length === toks.length);
    if (complete.length) return { ok: true, cmd: complete[0].c, args: complete[0].args, at: complete[0].at };
    return { error: 'incomplete' };
  }

  /** Context help for a line ending in '?': its lines, or null if a word before it is ambiguous. skip: first words that the device does not name in its list. */
  helpFor(mode, line, skip = []) {
    const r = this.rowsFor(mode, line, skip);
    if (!r || Array.isArray(r)) return r;
    if (r.partial) return r.out.size ? [[...r.out.keys()].sort().join('  ')] : [];
    return [...helpScreen([...r.out], r.cr && !r.out.has('<cr>')), ...(r.note ? [r.note] : [])];
  }

  /** The rows of this help: { out: Map of words and their texts, cr, note, partial }, or lines that are finished already, or null. */
  rowsFor(mode, line, skip = []) {
    const partial = !/\s$/.test(line) && line.length > 0;
    const toks = tokenize(line);
    const fixed = partial ? toks.slice(0, -1) : toks;
    const frag = partial ? toks[toks.length - 1].v.toLowerCase() : '';
    let alive = (this.cmds[mode] || []).filter(c => !skip.includes(c.spec[0].kw));
    for (let i = 0; i < fixed.length; i++) {
      const low = fixed[i].v.toLowerCase(), from = alive;
      const ex = alive.filter(c => c.spec[i]?.kw === low);
      const pre = alive.filter(c => c.spec[i]?.kw && c.spec[i].kw.startsWith(low));
      const ar = alive.filter(c => c.spec[i]?.arg && (c.spec[i].type.rest || c.spec[i].type.parse(fixed[i].v) !== null)), words = new Set(pre.map(c => c.spec[i].kw)).size;
      if (!ex.length && words > 1) return null;
      alive = ex.length ? ex : words ? pre : ar;
      const rest = alive.find(c => c.spec[i]?.type?.rest);
      if (rest) {
        const g = this.texts.behind(mode, rest);
        if (g) return g.rowsFor(mode, plain(rest, line));
        const r = this.texts.rest(mode, wordsOf(rest).slice(0, i), rest);
        return Array.isArray(r) ? helpScreen(r) : [r];
      }
      // "interface gigabitEthernet ?": the kind of port is there, its number is not
      if (!alive.length && !partial && i === fixed.length - 1 && 'gigabitethernet'.startsWith(low) && from.some(c => ['IF', 'NH', 'NH6'].includes(c.spec[i]?.arg))) return helpScreen([['<0-9>', 'GigabitEthernet interface number']]);
    }
    const i = fixed.length;
    const out = new Map();
    let cr = false, note = null;
    for (const c of alive) {
      const spec = c.spec[i], before = wordsOf(c).slice(0, i);
      if (!spec) { cr = true; continue; }
      const g = spec.arg && this.texts.behind(mode, c);
      if (g) {
        const r = g.rowsFor(mode, plain(c, line));
        if (r?.out) { r.out.forEach((text, sign) => out.has(sign) || out.set(sign, text)); cr ||= r.cr; note ??= r.note; }
        continue;
      }
      const range = /^\d+$/.test(spec.kw) && this.texts.range(mode, before);
      if (range) { if (!partial) range.forEach(([sign, text]) => out.set(sign, text)); }
      else if (spec.kw) { if (spec.kw.startsWith(frag)) out.set(spec.as, this.texts.word(mode, before, spec.kw) ?? ''); }
      else if (!partial) { const r = this.texts.args(mode, before, spec, c); if (Array.isArray(r)) r.forEach(([sign, text]) => out.set(sign, text)); else note = r; }
    }
    if (this.texts.missing && [...out].some(([sign, text]) => !text && sign !== '<cr>')) note = this.texts.missing;
    return { out, cr, note, partial };
  }

  /** Every place where "?" can print a word: [mode, words before, word]. */
  places() {
    const listed = (mode, before, kw) => kw && !(/^\d+$/.test(kw) && this.texts.range(mode, before));
    return Object.entries(this.cmds).flatMap(([mode, cmds]) => cmds.flatMap(c => c.spec.flatMap((s, i) => (listed(mode, wordsOf(c).slice(0, i), s.kw) ? [[mode, wordsOf(c).slice(0, i), s.kw]] : []))));
  }

  /** Tab completion: returns completed line or null. */
  complete(mode, line) {
    if (!line.trim() || /\s$/.test(line)) return null;
    const words = this.wordsFor(mode, line), frag = /\S+$/.exec(line)[0];
    if (words.length !== 1) return null;
    return line + words[0].slice(frag.length) + ' '; // what was typed stays as it was typed: "int gi" becomes "int gigabitEthernet"
  }

  /** The words that the last one of the line can be the beginning of. */
  wordsFor(mode, line) {
    const toks = tokenize(line);
    const frag = toks[toks.length - 1].v.toLowerCase();
    const i = toks.length - 1;
    let alive = this.cmds[mode] || [];
    for (let k = 0; k < i; k++) {
      const low = toks[k].v.toLowerCase();
      const ex = alive.filter(c => c.spec[k]?.kw === low);
      const pre = alive.filter(c => c.spec[k]?.kw && c.spec[k].kw.startsWith(low));
      const ar = alive.filter(c => c.spec[k]?.arg && (c.spec[k].type.rest || c.spec[k].type.parse(toks[k].v) !== null));
      alive = ex.length ? ex : new Set(pre.map(c => c.spec[k].kw)).size === 1 ? pre : ar;
      const rest = alive.find(c => c.spec[k]?.type?.rest);
      if (rest) return this.texts.behind(mode, rest)?.wordsFor(mode, plain(rest, line)) ?? [];
    }
    return [...new Set(alive.flatMap(c => {
      const s = c.spec[i];
      return s?.kw ? [s.as] : (s && this.texts.behind(mode, c)?.wordsFor(mode, plain(c, line))) || (['IF', 'NH', 'NH6'].includes(s?.arg) ? ['GigabitEthernet'] : []);
    }).filter(w => w.toLowerCase().startsWith(frag)))];
  }
}

/** The answer to a line the device cannot read. `col`: columns in front of the ^, those of the prompt included. */
export function caretLines(col) {
  return [' '.repeat(col) + '^', "% Invalid input detected at '^' marker.", ''];
}

/** How far a word of an access list entry agrees with one of those its place takes; IP and IP6 stand for any address, NUM for a number. */
const FIT = { IP: ipFit, IP6: ip6Fit, NUM: t => numFit(t, 0, 65535), PROTO: t => numFit(t, 0, 255) };
export const wordFit = (t, want) => { const n = Math.max(0, ...want.map(w => (FIT[w] ? FIT[w](t) : common(t.toLowerCase(), w)))); return n < t.length ? n : 0; };

/** The protocol in an access-list entry: a word that is known, or a number up to 255, which becomes a word where IOS has one. Else null. */
export function protocolOf(t = '', words, numbers) {
  if (/^\d+$/.test(t)) return Number(t) <= 255 ? numbers[Number(t)] ?? String(Number(t)) : null;
  return words.includes(t.toLowerCase()) ? t.toLowerCase() : null;
}

/** Two access-list entries (IPv4 or IPv6) are the same rule, whatever its sequence number and hit counter. */
export function sameAce(a, b) {
  const rule = ({ seq, matches, ...e }) => JSON.stringify(Object.entries(e).filter(([, v]) => v !== null && v !== undefined && v !== false).sort());
  return rule(a) === rule(b);
}
