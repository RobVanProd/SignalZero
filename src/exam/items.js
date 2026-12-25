// Questions. Authors write them in a short form (see docs/exam/AUTHORING.md); this file turns that into one shape,
// shuffles what must be shuffled, and marks answers. No DOM.
//
//   one   { q, a: 'right', x: [['wrong', 'why it is wrong'], ...], why }
//   many  { q: '... (Choose two.)', a: ['right', 'right'], x: [...], why }
//   order { q, order: ['first', 'second', ...], why }
//   match { q, match: [['left', 'right'], ...], extra: ['a right-hand entry nobody needs'], why }
//   type  { q, type: ['accepted', 'also accepted'], hint, why }
// plus id, on: [points], lv: 1 recall | 2 apply | 3 weigh evidence, show: a block, see: the manual section that explains
// it (if it is not the one with the same points), exam: 1 (only in mock exams).

export const NUMBER = { 2: 'two', 3: 'three', 4: 'four' };

const full = (p, obj) => (/^\d\.\d\./.test(p) ? p : `${obj}.${p}`);

export function normalize(raw, obj) {
  const kind = raw.order ? 'order' : raw.match ? 'match' : raw.type ? 'type' : Array.isArray(raw.a) ? 'many' : 'one';
  const it = { id: raw.id.includes('/') ? raw.id : `${obj}/${raw.id}`, obj, points: (raw.on || []).map(p => full(p, obj)), kind, lv: raw.lv || 1, q: raw.q, show: raw.show || null, why: raw.why, see: raw.see || null, exam: !!raw.exam };
  if (kind === 'one' || kind === 'many') it.options = [...[raw.a].flat().map(t => ({ t: String(t), ok: true })), ...(raw.x || []).map(([t, why]) => ({ t: String(t), ok: false, why }))];
  if (kind === 'many') it.need = raw.a.length;
  if (kind === 'order') it.steps = raw.order;
  if (kind === 'match') { it.pairs = raw.match.map(([l, r]) => [String(l), String(r)]); it.extra = (raw.extra || []).map(String); }
  if (kind === 'type') { it.accept = raw.type.map(String); it.hint = raw.hint || ''; }
  return it;
}

// Units of one kind, so that 600 Mbps stands before 6.9 Gbps, and 550 m before 5 km. All others count as they are.
const SCALE = { kbps: 1e3, Mbps: 1e6, Gbps: 1e9, 'Mb/s': 1e6, 'Gb/s': 1e9, MHz: 1e6, GHz: 1e9, m: 1, km: 1e3, ms: 1e-3, second: 1, minute: 60, hour: 3600, day: 86400 };
const UNIT = '%|percent|[kMG]bps|[MG]b\\/s|[MG]Hz|km|ms|m|W|V|dBm|dB|(?:second|minute|hour|day)s?';
const AMOUNT = new RegExp(`^[-−+]?[\\d.,:/ ]+(?: ?(${UNIT}))?$`);

/** Numbers in the order a person would write them: "/8" before "/16", "9,000 hours" before "12,000 hours", 10.0.9.0 before 10.0.20.0. */
function sizes(t) {
  if (/^\d+\.\d+\.\d+\.\d+/.test(t)) return t.split(/[./]/).map(Number);
  const unit = AMOUNT.exec(t)?.[1] || '';
  return [parseFloat(t.replace('−', '-').replace(/(\d),(?=\d{3}\b)/g, '$1').replace(/^\//, '')) * (SCALE[unit] ?? SCALE[unit.replace(/s$/, '')] ?? 1)];
}
const bySize = (a, b) => { const x = sizes(a), y = sizes(b), i = x.findIndex((v, k) => v !== y[k]); return i < 0 ? x.length - y.length || a.localeCompare(b) : x[i] - (y[i] ?? -1); };

/**
 * What is shown for one asking of a question: options in a new order. `at` is what the answer refers to:
 * one/many: indexes into options; order: the list of steps as arranged; match: { left: right }; type: the text.
 */
export function present(item, rng) {
  if (item.kind === 'one' || item.kind === 'many') {
    const sorted = item.options.every(o => AMOUNT.test(o.t));
    const idx = item.options.map((_, i) => i);
    // numbers stand in order, as on the real paper; everything else is shuffled
    return { order: sorted ? idx.sort((a, b) => bySize(item.options[a].t, item.options[b].t)) : rng.shuffle(idx) };
  }
  if (item.kind === 'order') {
    let steps = rng.shuffle(item.steps);
    if (steps.length > 1 && steps.every((s, i) => s === item.steps[i])) steps = [...steps.slice(1), steps[0]];
    return { steps };
  }
  if (item.kind === 'match') return { left: item.pairs.map(p => p[0]), right: rng.shuffle([...new Set([...item.pairs.map(p => p[1]), ...item.extra])]) };
  return {};
}

/** Typed answers: case, repeated spaces and a trailing dot or semicolon never decide. */
export const norm = s => String(s ?? '').trim().toLowerCase().replace(/\s+/g, ' ').replace(/[.;]$/, '');

const UNITS = { watts: 'w|watts?', minutes: 'min|minutes?', ms: 'ms|milliseconds?', percent: '%|percent', links: 'links?|lines?' };
/**
 * Does a typed text mean this number? 1433 and 1,433 are the same, so are 57.2 and 57,2, and the unit that was asked for
 * may stand behind it. What can be read in two ways counts if one of them is right.
 */
export function sameNumber(want, text, unit = '') {
  if (!/^-?(0|[1-9]\d*)(\.\d+)?$/.test(want)) return false;
  const s = norm(text).replace(/^\$ ?/, '').replace(new RegExp(` ?(${UNITS[unit] || '$^'})$`), '');
  const as = [s];
  if (/^-?\d{1,3}([, ]\d{3})+(\.\d+)?$/.test(s)) as.push(s.replace(/[, ]/g, ''));
  if (/^-?\d+,\d+$/.test(s)) as.push(s.replace(',', '.'));
  return as.some(x => /^-?\d+(\.\d+)?$/.test(x) && Number(x) === Number(want));
}

/** "7in" is 7 in and "4:25am" is 4:25 am: the space between a number and its unit never decides. */
export const tight = s => (/^[\d.,:]+ [a-z%"]+$/.test(s) ? s.replace(' ', '') : s);
/** Does a typed text say the same as an accepted one? `unit`: the one asked for, which may be left out or added. */
export const sameText = (want, text, unit) => tight(norm(want)) === tight(norm(text)) || sameNumber(want, text, unit);

/** @returns {{ right:boolean, parts:boolean[] }} parts: per option chosen / step / pair, for the marking on screen */
export function mark(item, answer) {
  if (answer === null || answer === undefined) return { right: false, parts: [] };
  if (item.kind === 'one') { const right = !!item.options[answer]?.ok; return { right, parts: [right] }; }
  if (item.kind === 'many') {
    const set = new Set(answer);
    return { right: item.options.every((o, i) => o.ok === set.has(i)), parts: item.options.map((o, i) => o.ok === set.has(i)) };
  }
  if (item.kind === 'order') { const parts = item.steps.map((s, i) => answer[i] === s); return { right: parts.every(Boolean), parts }; }
  if (item.kind === 'match') { const parts = item.pairs.map(([l, r]) => answer[l] === r); return { right: parts.every(Boolean), parts }; }
  const right = item.accept.some(a => sameText(a, answer, item.hint));
  return { right, parts: [right] };
}

/** Is there a whole answer: as many options as asked for, every step placed, every pair joined? */
export function answered(item, answer) {
  if (item.kind === 'one') return Number.isInteger(answer);
  if (item.kind === 'many') return (answer || []).length === item.need;
  if (item.kind === 'order') return (answer || []).length === item.steps.length;
  if (item.kind === 'match') return item.pairs.every(([l]) => answer?.[l]);
  return norm(answer) !== '';
}

/** The right answer in the form `mark` takes. */
export function solution(item) {
  if (item.kind === 'one') return item.options.findIndex(o => o.ok);
  if (item.kind === 'many') return item.options.map((o, i) => (o.ok ? i : -1)).filter(i => i >= 0);
  if (item.kind === 'order') return [...item.steps];
  if (item.kind === 'match') return Object.fromEntries(item.pairs);
  return item.accept[0];
}
