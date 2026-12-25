// Figures for objective 5.2
import { svg, text, box, line, arrow, rect, path, circle, at } from './kit.js';

// ------------------------------------------------------------------ wire maps
const ORDER = [1, 2, 3, 6, 4, 5, 7, 8]; // pair by pair, as testers print it
const RIGHT = [[1, 2], [3, 6], [4, 5], [7, 8]];
const SPLIT = [[1, 2], [3, 4], [5, 6], [7, 8]];

/**
 * The eight wires between two ends. kind: ok | open | short | reversed | crossed | split; pins: the wires concerned
 * (crossed: the first pair, then the second). g: x of the near and far ends, height of a row, gap between pairs.
 */
function wires(kind, pins, g) {
  const y = p => { const i = ORDER.indexOf(p); return g.y + i * g.row + Math.floor(i / 2) * g.gap; };
  const swap = {};
  if (kind === 'reversed') { swap[pins[0]] = pins[1]; swap[pins[1]] = pins[0]; }
  if (kind === 'crossed') { swap[pins[0]] = pins[2]; swap[pins[1]] = pins[3]; swap[pins[2]] = pins[0]; swap[pins[3]] = pins[1]; }
  const mid = (g.a + g.b) / 2;
  const out = ORDER.map(p => {
    const hit = kind !== 'ok' && kind !== 'split' && pins.includes(p);
    if (kind === 'open' && hit) return line(g.a, y(p), mid - 14, y(p), 'r') + path(`M${mid - 14} ${y(p) - 5}v10M${mid + 14} ${y(p) - 5}v10`, 'r') + line(mid + 14, y(p), g.b, y(p), 'l', true);
    if (swap[p]) return path(`M${g.a} ${y(p)}H${g.a + (g.b - g.a) * 0.3}L${g.b - (g.b - g.a) * 0.3} ${y(swap[p])}H${g.b}`, 'r');
    return line(g.a, y(p), g.b, y(p), hit ? 'r' : 'k');
  });
  if (kind === 'short') out.push(line(mid, y(pins[0]), mid, y(pins[1]), 'r'), circle(mid, y(pins[0]), 3.5, 'a'), circle(mid, y(pins[1]), 3.5, 'a'));
  return { y, out };
}

/** One wire map, large: what a tester shows. A tester knows pins, not the colors of the wires. */
function one({ kind = 'ok', pins = [], ends = ['this end', 'other end'] } = {}) {
  const g = { a: 74, b: 406, y: 40, row: 19, gap: 7 };
  const { y, out } = wires(kind, pins, g);
  const says = { ok: 'All eight wires arrive at the pin with the same number.', open: pins.length > 1 ? `The wires of pins ${pins.join(' and ')} do not arrive.` : `The wire of pin ${pins[0]} does not arrive.`, short: `The wires of pins ${pins.join(' and ')} touch each other.`, reversed: `The wires of pins ${pins.join(' and ')} arrive swapped.`, crossed: 'Two pairs arrive swapped.', split: 'All eight wires arrive at the pin with the same number.' }[kind];
  return svg(480, 206, `Wire map of a cable with eight wires. ${says}`,
    text(62, 18, ends[0], { b: true, size: 13 }), text(418, 18, ends[1], { b: true, size: 13 }), out,
    ORDER.flatMap(p => [text(62, y(p) + 4.5, p, { b: true, size: 13 }), text(418, y(p) + 4.5, p, { b: true, size: 13 })]));
}

/** The six wire maps to know, side by side. The brackets on the left join the wires that are twisted together. */
function six() {
  const maps = [
    ['ok', [], 'Good', 'all wires arrive'], ['open', [4, 5], 'Open', '4 and 5 do not arrive'], ['short', [1, 2], 'Short', '1 and 2 touch'],
    ['reversed', [3, 6], 'Reversed pair', '3 and 6 swapped'], ['crossed', [1, 2, 3, 6], 'Crossed pairs', '1-2 and 3-6 swapped'], ['split', [], 'Split pair', 'pins right, twist wrong'],
  ];
  const cell = ([kind, pins, name, note], i) => {
    const g = { a: 52, b: 172, y: 36, row: 15.5, gap: 5 };
    const { y, out } = wires(kind, pins, g);
    const twist = (kind === 'split' ? SPLIT : RIGHT).map(([p, q], k) => { const deep = kind === 'split' && k === 2 ? 11 : 0; return path(`M32 ${y(p)}h${-9 - deep}V${y(q)}h${9 + deep}`, kind === 'split' && (k === 1 || k === 2) ? 'a' : 'l'); });
    return at((i % 3) * 218, Math.floor(i / 3) * 214, rect(1, 1, 208, 204, 'n l'), text(105, 20, name, { b: true, size: 13.5 }), twist, out,
      ORDER.flatMap(p => [text(42, y(p) + 4.3, p, { size: 12 }), text(183, y(p) + 4.3, p, { size: 12 })]), text(105, 194, note, { size: 12.5, cls: 'q' }));
  };
  return svg(646, 420, 'Six wire maps. Good: all wires arrive. Open: pins 4 and 5 do not arrive. Short: wires 1 and 2 touch. Reversed pair: 3 and 6 arrive swapped. Crossed pairs: the pair 1-2 arrives at 3-6 and the other way around. Split pair: all wires arrive, but wire 3 is twisted with 4 and 5 with 6.', maps.map(cell));
}

// ------------------------------------------------------------------ noise from the next pair
/** Where the noise from a neighbor pair is heard: next to the sender, or at the far end. */
const crosstalk = () => svg(640, 216, 'Two pairs of wires in one cable. A device on the left sends on the upper pair. A strong part of the signal jumps to the lower pair right at the connector and comes back to the left end: near-end crosstalk. A weak part jumps near the right end and arrives there: far-end crosstalk.',
  box(2, 28, 76, 144, ['switch', 'port'], { size: 13 }), box(562, 28, 76, 144, ['PC'], { size: 13 }),
  line(78, 60, 562, 60, 'k'), line(78, 72, 562, 72, 'k'), line(78, 128, 562, 128, 'k'), line(78, 140, 562, 140, 'k'),
  arrow(250, 48, 390, 48, { cls: 'd' }), text(320, 38, 'the signal, weaker with every meter', { size: 12.5 }),
  path('M150 74C150 104 146 118 110 118', 'r'), arrow(118, 118, 88, 118, { cls: 'r' }), text(166, 96, 'near-end crosstalk (NEXT)', { anchor: 'start', size: 13, b: true }), text(166, 112, 'strong: the signal is still fresh', { anchor: 'start', size: 12.5, cls: 'q' }),
  path('M522 74C522 104 524 118 536 118', 'r', true), arrow(532, 118, 556, 118, { cls: 'r' }), text(508, 96, 'far-end crosstalk (FEXT)', { anchor: 'end', size: 13, b: true }), text(508, 112, 'weak, after a long run', { anchor: 'end', size: 12.5, cls: 'q' }),
  text(320, 162, 'the pair next to it, on which the PC is sending', { size: 12.5 }), text(320, 204, 'Most of it happens where the pairs are not twisted: in connectors and jacks.', { size: 12.5, cls: 'q' }));

// ------------------------------------------------------------------ light
/** Two strands, one per direction: right, and with the plugs of one end the wrong way round. */
function strands() {
  const side = (ox, title, wrong) => {
    const mod = (x, name) => [rect(x, 40, 62, 84, 'n k'), text(x + 31, 142, name, { size: 12.5, b: true }), box(x + 9, 48, 44, 26, 'TX', { cls: 'fa k', b: true, size: 12.5 }), box(x + 9, 90, 44, 26, 'RX', { cls: 's k', b: true, size: 12.5 })];
    return [rect(ox + 1, 1, 308, 186, 'n l'), text(ox + 155, 24, title, { b: true, size: 13.5 }), mod(ox + 14, 'switch A'), mod(ox + 234, 'switch B'),
      wrong ? [arrow(ox + 68, 61, ox + 243, 61, { cls: 'r' }), line(ox + 68, 103, ox + 243, 103, 'l', true), text(ox + 155, 53, 'light meets light', { size: 12.5 }), text(ox + 155, 97, 'dark at both ends', { size: 12.5 })]
        : [arrow(ox + 68, 61, ox + 243, 103, { cls: 'g' }), arrow(ox + 243, 61, ox + 68, 103, { cls: 'g' })],
      text(ox + 155, 172, wrong ? 'Both send, neither receives.' : 'What one end sends, the other receives.', { size: 12.5, cls: 'q' })];
  };
  return svg(640, 190, 'Two fiber links with two strands each. Left: the TX of switch A goes to the RX of switch B and the other way around, so each side receives light. Right: TX is joined to TX and RX to RX, and both receivers stay dark.', side(0, 'Correct: TX to RX', false), side(330, 'TX/RX transposed', true));
}

const show = v => `${v < 0 ? '\u2212' : v > 0 ? '+' : ''}${Math.abs(v).toFixed(1)}`;
/**
 * The level of the light on its way, against what the receiver can read.
 * steps, in order: [name, dB] for a plug or a splice, [name, dB, true] for a stretch of fiber.
 */
function budget({ tx = -3, hi = 0.5, lo = -14.4, steps = [['panel', 0.75], ['6 km of fiber', 3, true], ['splice', 0.3], ['panel', 0.75]] } = {}) {
  const top = 70, k = 10.4, max = 4, min = -19, L = 70, R = 522, lead = 104, tail = 44, gap = 58;
  const y = v => top + (max - v) * k;
  const flats = steps.filter(s => !s[2]).length - (steps[0][2] ? 0 : 1);
  const long = (R - L - lead - tail - gap * flats) / Math.max(1, steps.filter(s => s[2]).length);
  let x = L + lead, v = tx, d = `M${L} ${y(tx)}H${x}`;
  const marks = [];
  steps.forEach(([name, dB, slope], i) => {
    if (slope) { marks.push([x + long / 2, y(v - dB / 2), name, dB]); x += long; v -= dB; d += `L${x.toFixed(1)} ${y(v).toFixed(1)}`; return; }
    if (i) x += gap;
    marks.push([x, y(v), name, dB]);
    v -= dB;
    d += `H${x.toFixed(1)}V${y(v).toFixed(1)}`;
  });
  d += `H${R}`;
  const bottom = y(min), rest = v - lo, ax = R - 16;
  return svg(640, 330, `The level of the light on a fiber link. The sender starts at ${show(tx)} dBm. ${steps.map(([n, dB]) => `${n}: ${dB} dB less`).join('. ')}. The receiver gets ${show(v)} dBm. It works with levels from ${show(lo)} to ${show(hi)} dBm.`,
    rect(L, top, R - L, y(hi) - top, 'fr'), rect(L, y(hi), R - L, y(lo) - y(hi), 'fg'), rect(L, y(lo), R - L, bottom - y(lo), 'fr'), rect(L, top, R - L, bottom - top, 'k'),
    [0, -5, -10, -15].map(t => line(L - 5, y(t), L, y(t), 'k') + text(L - 9, y(t) + 4.5, `${t < 0 ? '\u2212' : ''}${Math.abs(t)}`, { anchor: 'end', size: 12.5 })), text(L - 9, top - 6, 'dBm', { anchor: 'end', size: 12.5, b: true }),
    marks.map(([mx, my, name, dB]) => [line(mx, 46, mx, my, 'l', true), text(mx, 20, name, { size: 12.5, b: true }), text(mx, 37, `\u2212${dB} dB`, { size: 12.5 })]),
    path(d, 'a'), circle(L, y(tx), 4, 'a'), circle(R, y(v), 4, 'a'), text(L + 9, y(tx) - 9, `sent: ${show(tx)} dBm`, { anchor: 'start', size: 12.5, b: true }),
    text(R + 10, y(hi) - 14, 'too strong', { anchor: 'start', size: 12.5 }), text(R + 10, bottom - 8, 'too weak', { anchor: 'start', size: 12.5 }),
    text(R + 10, y(v) + 1, 'arrives:', { anchor: 'start', size: 13 }), text(R + 10, y(v) + 17, `${show(v)} dBm`, { anchor: 'start', size: 13.5, b: true }),
    Math.abs(rest) < 1.5 ? '' : [arrow(ax, y(Math.max(v, lo)) + 4, ax, y(Math.min(v, lo)) - 1, { cls: 'v', both: true }), text(ax - 9, (y(v) + y(lo)) / 2 + 6, `${Math.abs(rest).toFixed(1)} dB ${rest > 0 ? 'of margin' : 'too little'}`, { anchor: 'end', size: 12.5, b: true })]);
}

export default { 'cable-wiremap': one, 'cable-wiremaps': six, 'cable-crosstalk': crosstalk, 'fiber-strands': strands, 'light-budget': budget };
