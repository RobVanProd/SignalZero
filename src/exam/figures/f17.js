// Figures for objective 1.7. All of them are drawn from an address and a prefix, so a drawing cannot disagree with the
// text beside it. Where a network lies comes from the same function the drills explain themselves with.
import { svg, text, rect, box, line, arrow, brace } from './kit.js';
import { parseIp, fmtIp, prefixToMask, networkOf, broadcastOf } from '../../engine/ipv4.js';
import { block } from '../ipv4-drills.js';

const PLACE = ['first', 'second', 'third', 'fourth'];
const octets = n => fmtIp(n).split('.');
const last = n => `.${n & 255}`;

/** An address and its mask, bit by bit. The cut lies where the prefix ends. */
function bits({ ip = '10.42.40.150', len = 26 } = {}) {
  const a = parseIp(ip), m = prefixToMask(len);
  const C = 16, GAP = 12, X0 = 74;
  const x = b => X0 + b * C + Math.floor(b / 8) * GAP;
  const row = (n, y) => Array.from({ length: 32 }, (_, b) => rect(x(b), y, C, 23, `${b < len ? 'fa' : 'n'} l`) + text(x(b) + C / 2, y + 16, String((n >>> (31 - b)) & 1), { mono: true, size: 13 }));
  const nums = (n, y, o) => octets(n).map((v, i) => text(x(8 * i) + 4 * C, y, v, { mono: true, b: true, size: 16, ...o }));
  const cut = len % 8 ? x(len) : x(len) - GAP / 2;
  return svg(640, 172, `The address ${ip} and its mask ${fmtIp(m)} as bits. The first ${len} bits belong to the network, the last ${32 - len} to the device.`,
    text(6, 46, 'address', { anchor: 'start', cls: 'q' }), nums(a, 20), row(a, 30),
    text(6, 87, 'mask', { anchor: 'start', cls: 'q' }), row(m, 71), nums(m, 114),
    line(cut, 24, cut, 100, 'a'),
    brace(x(0), x(len - 1) + C - 2, 126, `network: ${len} bits`, { cls: 'a' }), brace(x(len) + 2, x(31) + C, 126, `device: ${32 - len} bits`));
}

/** All blocks in the place where the network ends, and the one with the address opened up. */
function blocks({ ip = '10.42.40.150', len = 26 } = {}) {
  const a = parseIp(ip), b = block(a, len), n = 256 / b.size;
  const shown = Math.min(n, 8), from = n <= 8 ? 0 : Math.max(0, Math.min(n - shown, b.start / b.size - 3)), more = n > 8;
  const X = more ? 34 : 10, W = 640 - 2 * X, w = W / shown, y = 62;
  const net = networkOf(a, len), bc = broadcastOf(a, len);
  const left = X + (b.start / b.size - from) * w, hit = left + ((b.v - b.start + 0.5) / b.size) * w;
  return svg(640, 240, `${more ? `Eight of the ${n}` : `The ${n}`} blocks of ${b.size} in the ${PLACE[b.i]} number. ${b.v} lies in the block ${b.start} to ${b.end}. This block is the network ${fmtIp(net)}, its last address ${fmtIp(bc)} is the broadcast address, and the addresses between them are for devices.`,
    text(X, 20, `The ${PLACE[b.i]} number, in blocks of ${b.size}`, { anchor: 'start', b: true, size: 14 }),
    Array.from({ length: shown }, (_, k) => { const s = (from + k) * b.size, own = s === b.start; return box(X + k * w, y, w, 38, `${s} to ${s + b.size - 1}`, { cls: `${own ? 'fa' : 'n'} k`, b: own, size: shown > 6 ? 12.5 : 14 }); }),
    more && from > 0 ? text(18, y + 24, '…', { size: 18 }) : '', more && from + shown < n ? text(622, y + 24, '…', { size: 18 }) : '',
    arrow(hit, 40, hit, y - 1, { cls: 'a' }), text(Math.min(596, Math.max(44, hit)), 34, String(b.v), { mono: true, b: true, size: 15 }),
    line(left, y + 38, 10, 150, 'l', true), line(left + w, y + 38, 630, 150, 'l', true),
    box(10, 150, 132, 40, 'network address', { cls: 's k' }), box(142, 150, 356, 40, 'for devices', { cls: 'fa k', b: true }), box(498, 150, 132, 40, 'broadcast address', { cls: 's k' }),
    text(76, 210, fmtIp(net), { mono: true, size: 14 }), text(320, 210, `${fmtIp(net + 1)} to ${fmtIp(bc - 1)}`, { mono: true, size: 14 }), text(564, 210, fmtIp(bc), { mono: true, size: 14 }),
    text(76, 230, 'names the network', { size: 12, cls: 'q' }), text(320, 230, `${(bc - net - 1).toLocaleString('en-US')} addresses`, { size: 12, cls: 'q' }), text(564, 230, 'reaches everyone in it', { size: 12, cls: 'q' }));
}

/** A block cut into networks of different size, largest first, and what happens in the order of the requests. */
function cut({ base = '192.168.60.0', len = 24, asked = [['Doors', 28], ['Office', 25], ['Cameras', 27], ['Workshop', 26]] } = {}) {
  const start = parseIp(base), size = 2 ** (32 - len), X = 10, W = 620;
  const px = n => X + (n / size) * W;
  const lay = list => { let at = 0; return list.map(([name, l]) => { const s = 2 ** (32 - l); at = Math.ceil(at / s) * s; const p = { name, l, s, at }; at += s; return p; }); };
  const good = lay([...asked].sort((a, b) => a[1] - b[1])), bad = lay(asked);
  const inside = bad.filter(p => p.at + p.s <= size), out = bad.filter(p => p.at + p.s > size);
  const piece = (y, cls) => p => [box(px(p.at), y, px(p.at + p.s) - px(p.at), 46, [p.name, [`/${p.l}`, { mono: true }]], { cls: `${cls} k`, size: 12.5 }), text(px(p.at) + 1, y + 62, last(start + p.at), { anchor: 'start', mono: true, size: 12.5 })];
  const gaps = list => { const g = []; let at = 0; for (const p of list) { if (p.at > at) g.push([at, p.at]); at = p.at + p.s; } if (at < size) g.push([at, size]); return g; };
  const gap = (y, word) => ([s, e]) => [rect(px(s), y, px(e) - px(s), 46, 'z'), px(e) - px(s) > 34 ? text((px(s) + px(e)) / 2, y + 28, word, { size: 12.5, cls: 'q' }) : '', text(px(s) + 1, y + 62, last(start + s), { anchor: 'start', mono: true, size: 12.5 })];
  return svg(640, 226, `${base}/${len} cut into networks. Largest first: ${good.map(p => `${p.name} /${p.l} from ${last(start + p.at)}`).join(', ')}, without a hole. In the order of the requests, ${bad[1].name} can only start at ${last(start + bad[1].at)}, which leaves a hole before it and no room behind it for ${out.map(p => p.name).join(' and ')}.`,
    text(X, 18, 'Largest first: each one starts where the last one ended', { anchor: 'start', b: true, size: 14 }), good.map(piece(28, 'fa')), gaps(good).map(gap(28, 'free')),
    text(X, 130, `In the order of the requests: ${out.map(p => p.name).join(' and ')} would have to go back into the hole`, { anchor: 'start', b: true, size: 14 }), inside.map(piece(140, 'fd')), gaps(inside).map(gap(140, 'hole')));
}

/** Neighboring /24 networks and the boxes of a shorter prefix they fall into. */
function join({ base = '10.70', from = 8 } = {}) {
  const X = 14, w = 612 / 8, h = 34;
  const nums = (y, mine) => Array.from({ length: 8 }, (_, k) => { const v = from + k; return box(X + k * w, y, w, h, String(v), { cls: `${mine(v) ? 'fa' : 'n'} k`, mono: true, b: mine(v), size: 14 }); });
  const at = v => X + (v - from) * w;
  const span = (v, n, y, s, cls) => brace(at(v) + 3, at(v + n) - 3, y, s, { cls, size: 13 });
  return svg(640, 244, `Third numbers ${from} to ${from + 7}. The networks ${from} to ${from + 3} fill exactly one box of four, ${base}.${from}.0/22. The networks ${from + 2} to ${from + 5} lie across the border of two such boxes, but they fill two boxes of two: ${base}.${from + 2}.0/23 and ${base}.${from + 4}.0/23.`,
    text(X, 18, `Your networks are ${base}.${from}.0/24 to ${base}.${from + 3}.0/24: one route`, { anchor: 'start', b: true, size: 14 }), nums(30, v => v < from + 4), span(from, 4, 70, `${base}.${from}.0/22`, 'a'), span(from + 4, 4, 70, 'the next /22, not yours'),
    text(X, 134, `Your networks are ${base}.${from + 2}.0/24 to ${base}.${from + 5}.0/24: two routes`, { anchor: 'start', b: true, size: 14 }), nums(146, v => v >= from + 2 && v < from + 6), line(at(from + 4), 140, at(from + 4), 224, 'a'),
    span(from + 2, 2, 186, `${base}.${from + 2}.0/23`, 'a'), span(from + 4, 2, 186, `${base}.${from + 4}.0/23`, 'a'), text(at(from + 4), 238, `a /22 ends here, before ${from + 4}`, { size: 12, cls: 'q' }));
}

/** The plan as far as it has been filled in: what was typed, drawn to scale in the block. It judges nothing. */
function plan({ base = '10.20.30.0', len = 24, parts = [] } = {}) {
  const start = parseIp(base), size = 2 ** (32 - len), X = 10, W = 620, ROW = 34;
  const px = n => X + (n / size) * W;
  const short = n => (len >= 24 ? last(n) : `.${octets(n).slice(2).join('.')}`);
  const lanes = []; // networks that cover each other are drawn below one another
  const drawn = parts.map(p => {
    const s = p.ip - start, e = s + 2 ** (32 - p.len);
    const says = `${p.mark}  ${p.name}, from ${fmtIp(p.ip)}, /${p.len}`;
    if (s < 0 || e > size) return { ...p, out: true, says: `${says}: does not lie in this block` };
    let k = lanes.findIndex(l => l.every(q => e <= q.s || s >= q.e));
    if (k < 0) k = lanes.push([]) - 1;
    lanes[k].push({ s, e });
    return { ...p, s, e, k, says };
  });
  const rows = Math.max(1, lanes.length), scale = 30 + rows * ROW, list = scale + 46;
  const marks = [0, 1, 2, 3, 4].map(k => { const n = (size * k) / 4; return [line(px(n), scale, px(n), scale + 7, 'k'), text(k === 4 ? X + W : px(n), scale + 21, short(start + (k === 4 ? size - 1 : n)), { anchor: k === 4 ? 'end' : k ? 'middle' : 'start', mono: true, size: 12.5 })]; });
  return svg(640, list + Math.max(1, drawn.length) * 19 - 8, `The block ${base}/${len}, from ${fmtIp(start)} to ${fmtIp(start + size - 1)}. ${drawn.length ? `Filled in so far: ${drawn.map(p => p.says).join('; ')}.` : 'Nothing is filled in yet.'}`,
    text(X, 18, `${base}/${len}, drawn to scale`, { anchor: 'start', b: true, size: 14 }), rect(X, 30, W, rows * ROW, 'z'), marks,
    drawn.filter(p => !p.out).map(p => box(px(p.s), 32 + p.k * ROW, px(p.e) - px(p.s), ROW - 4, px(p.e) - px(p.s) < 12 ? '' : p.mark, { cls: 'fa k', b: true, size: 14 })),
    drawn.length ? drawn.map((p, i) => text(X, list + i * 19, p.says, { anchor: 'start', size: 13 })) : text(X, list, 'What you fill in appears here.', { anchor: 'start', size: 13, cls: 'q' }));
}

export default { 'ipv4-bits': bits, 'ipv4-blocks': blocks, 'ipv4-cut': cut, 'ipv4-join': join, 'ipv4-plan': plan };
