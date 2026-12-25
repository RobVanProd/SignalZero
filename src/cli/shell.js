// What the shells share. For cmd.exe and bash: cutting a line into commands, pipes and words, and reading options the way
// getopt and the Windows tools do, so that an option's value is never mistaken for a host name. For all: remarks.

/**
 * A remark beside a command's real output. What it says about the simulator itself is always shown; a trainer's
 * explanation only where notes are on. Without the first, a command that is not simulated would be answered with
 * silence, and on a router silence means that it worked.
 */
export const remark = text => ({ t: 'note', text, ...(/^(training image|simulator):/.test(text) && { sim: true }) });

/** Whether all that came back is that the simulator does not know the command: no evidence, and no mistake either. */
export function onlySimulator(r) {
  const said = (r.lines || []).filter(l => typeof l !== 'string' || l.trim());
  return said.length > 0 && said.every(l => l.sim);
}

/**
 * Cut a line at operators that stand outside quotes. ops: longest first, e.g. ['&&', '||', ';'].
 * Returns [{ op, text }]: op is the operator in front of the text (null for the first part).
 */
export function cut(line, ops, { quotes = '"\'', escape = '\\' } = {}) {
  const out = [{ op: null, text: '' }];
  let q = null;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    const last = out[out.length - 1];
    if (ch === escape && q !== "'" && i + 1 < line.length) { last.text += ch + line[++i]; continue; }
    if (q) { if (ch === q) q = null; last.text += ch; continue; }
    if (quotes.includes(ch)) { q = ch; last.text += ch; continue; }
    const op = ops.find(o => line.startsWith(o, i));
    if (op) { out.push({ op, text: '' }); i += op.length - 1; continue; }
    last.text += ch;
  }
  return out.map(x => ({ op: x.op, text: x.text.trim() }));
}

/** bash words with quoting removed (single quotes literal; in double quotes a backslash only escapes $ ` " \). */
export function bashWords(str) {
  const words = [];
  let w = null;
  let q = null;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (q === "'") { if (ch === "'") q = null; else w += ch; continue; }
    if (q === '"') {
      if (ch === '"') q = null;
      else if (ch === '\\' && '$`"\\'.includes(str[i + 1] ?? '')) w += str[++i];
      else w += ch;
      continue;
    }
    if (/\s/.test(ch)) { if (w !== null) { words.push(w); w = null; } continue; }
    if (w === null) w = '';
    if (ch === "'" || ch === '"') q = ch;
    else if (ch === '\\' && i + 1 < str.length) w += str[++i];
    else w += ch;
  }
  if (w !== null) words.push(w);
  return words;
}

/**
 * Take the redirections (> file, >> file, 2>&1, &> /dev/null) out of a bash command.
 * Returns { text, out, err, broken }: a target or null; broken = a "<" or ">" that names no file.
 */
export function takeRedirects(text) {
  const r = { text: '', out: null, err: null, broken: false };
  let q = null;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '\\' && q !== "'") { r.text += ch + (text[++i] ?? ''); continue; }
    if (q) { if (ch === q) q = null; r.text += ch; continue; }
    if (ch === '"' || ch === "'") { q = ch; r.text += ch; continue; }
    if (ch !== '>' && ch !== '<') { r.text += ch; continue; }
    const m = /^(?:>>?|<)\s*(&\d|[^\s|;&<>]+)/.exec(text.slice(i));
    if (!m) { r.broken = true; return r; }
    const fd = /(?:^|\s)([12&])$/.exec(r.text)?.[1] ?? null;
    if (fd) r.text = r.text.slice(0, -1);
    if (ch === '>') { if (fd !== '2') r.out = m[1]; if (fd === '2' || fd === '&') r.err = m[1]; }
    i += m[0].length - 1;
  }
  r.text = r.text.trim();
  return r;
}

/** cmd.exe program arguments: only double quotes group words, \" is a literal quote, ^ escapes one character. */
export function winWords(str) {
  const words = [];
  let w = null;
  let q = false;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === '\\' && str[i + 1] === '"') { w = (w ?? '') + '"'; i++; continue; }
    if (ch === '"') { q = !q; w ??= ''; continue; }
    if (!q && ch === '^' && i + 1 < str.length) { w = (w ?? '') + str[++i]; continue; }
    if (!q && /\s/.test(ch)) { if (w !== null) { words.push(w); w = null; } continue; }
    w = (w ?? '') + ch;
  }
  if (w !== null) words.push(w);
  return words;
}

/** The words of a Windows command. cmd.exe ends the name at a slash as well: "ipconfig/all" is "ipconfig /all". */
export function winCommandWords(str) {
  const words = winWords(str);
  const m = /^([^/]+)(\/.*)$/.exec(words[0] ?? '');
  return m && !/^\s*"/.test(str) ? [m[1], m[2], ...words.slice(1)] : words;
}

/**
 * getopt for a Linux tool. spec.short as in getopt ("c:qn46": a colon marks a value); spec.long maps long names to
 * the short key they mean ({ 'max-time': 'm', silent: 's' }) or to their own key.
 * Returns { opt, rest, bad, missing }: opt holds the value, or true for a flag.
 */
export function unixOptions(args, { short = '', long = {} }) {
  const takes = new Set([...short.matchAll(/([^:]):/g)].map(m => m[1]));
  const known = new Set(short.replace(/:/g, ''));
  const longTakes = new Set(Object.keys(long).filter(k => k.endsWith(':')).map(k => k.slice(0, -1)));
  const r = { opt: {}, rest: [], bad: null, missing: null };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--') { r.rest.push(...args.slice(i + 1)); break; }
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      const name = eq < 0 ? a.slice(2) : a.slice(2, eq);
      const key = long[name] ?? long[`${name}:`];
      if (key === undefined) { r.bad ??= a; continue; }
      if (!longTakes.has(name)) { r.opt[key] = true; continue; }
      const v = eq < 0 ? args[++i] : a.slice(eq + 1);
      if (v === undefined) r.missing ??= `--${name}`; else r.opt[key] = v;
    } else if (a.startsWith('-') && a.length > 1) {
      for (let j = 1; j < a.length; j++) {
        const c = a[j];
        if (takes.has(c)) {
          const v = a.slice(j + 1) || args[++i];
          if (v === undefined) r.missing ??= `-${c}`; else r.opt[c] = v;
          break;
        }
        if (!known.has(c)) { r.bad ??= `-${c}`; break; }
        r.opt[c] = true;
      }
    } else r.rest.push(a);
  }
  return r;
}

/**
 * Options of a Windows tool: "-n 4" or "/n 4". `takes` and `flags` are strings of letters; case only matters where a
 * tool uses both cases of a letter (ping: -r / -R, -s / -S).
 */
export function winOptions(args, { takes = '', flags = '' }) {
  const both = takes + flags;
  const r = { opt: {}, rest: [], bad: null, missing: null };
  for (let i = 0; i < args.length; i++) {
    const m = /^[-/](.+)$/.exec(args[i]);
    if (!m) { r.rest.push(args[i]); continue; }
    const c = m[1].length === 1 ? [m[1], m[1].toLowerCase(), m[1].toUpperCase()].find(x => both.includes(x)) : undefined;
    if (c === undefined) { r.bad ??= args[i]; continue; }
    if (!takes.includes(c)) { r.opt[c] = true; continue; }
    const v = args[++i];
    if (v === undefined) r.missing ??= `-${c}`; else r.opt[c] = v;
  }
  return r;
}

/** Tool output is text; notes are ours. A filter works on the text and leaves the notes standing below it. */
export function throughFilter(lines, fn) {
  return [...fn(lines.filter(l => typeof l === 'string')), ...lines.filter(l => typeof l !== 'string')];
}

/** Does a chain go on after a command that ended with this exit code? */
export function chainGoesOn(op, code) { return op === '&&' ? !code : op === '||' ? !!code : true; }

/**
 * Run a chain (a && b, a || b, a ; b): run(text) returns { lines, code, ...rest }. A result that hands the console to
 * something else (an editor, an SSH session, a cleared screen) ends the chain.
 */
export function runChain(parts, run) {
  const lines = [];
  let last = { lines: [], code: 0 };
  for (const { op, text } of parts) {
    if (!text) continue;
    if (op && !chainGoesOn(op, last.code)) continue;
    last = run(text);
    if (last.clear) lines.length = 0;
    lines.push(...(last.lines || []));
    if (last.editor || last.sshOpen || last.logout) break;
  }
  return { ...last, lines };
}

/**
 * TCP connections this host opened with the player's own commands, newest last (for netstat and ss: TIME_WAIT).
 * The packet that arrived may carry the address a router gave it on the way. The host never sees that one: its own
 * table holds the address it sent from, which is what the first translation started with.
 */
export function recentTcp(eng, d, seconds) {
  return eng.traffic
    .filter(x => x.req.from === d.id && x.req.proto === 'tcp' && x.r.status === 'ok' && x.r.kind === 'syn-ack' && eng.s.t - x.t < seconds)
    .map(x => ({ src: x.r.fwd.nat?.[0]?.inside ?? x.r.fwd.pkt.src, sport: x.req.sport, dst: x.req.dst, dport: x.req.dport }));
}
