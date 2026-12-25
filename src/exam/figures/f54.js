// Figures for objective 5.4, performance problems
import { svg, text, lines, box, line, arrow, dev, brace, rect, path, circle, zone } from './kit.js';

const r1 = n => Math.round(n * 10) / 10;
const speed = m => (m >= 1000 ? `${m / 1000} Gbps` : `${m} Mbps`);

// ------------------------------------------------------------------ jitter: the same packets, sent evenly and arriving unevenly
function jitter() {
  const X = ms => 156 + ms * 2.3, w = 17, delay = 30;
  const uneven = [30, 33, 60, 48, 36, 72, 60, 48]; // delay of each packet, in ms
  const row = (y, at, cls) => at.map((ms, i) => box(X(ms) - w / 2, y - 11, w, 22, String(i + 1), { cls, size: 12, b: true }));
  const sent = uneven.map((_, i) => i * 20), even = sent.map(t => t + delay), late = sent.map((t, i) => t + uneven[i]);
  const name = (y, a, b) => text(4, y - 2, a, { anchor: 'start', b: true, size: 13 }) + text(4, y + 14, b, { anchor: 'start', size: 12, cls: 'q' });
  return svg(640, 236, 'Eight voice packets, three times. Sent: one every 20 milliseconds. Without jitter they arrive 30 milliseconds later, still evenly. With jitter some take 30 and some 72 milliseconds, so they arrive in bunches with gaps between them.',
    name(34, 'The phone sends', 'one every 20 ms'), row(34, sent, 'fd k'), line(X(-4), 52, X(204), 52, 'l'),
    name(94, 'Without jitter', 'all 30 ms later'), row(94, even, 'fg k'), line(X(-4), 112, X(204), 112, 'l'),
    name(154, 'With jitter', '30 to 72 ms later'), row(154, late, 'fa k'), line(X(-4), 172, X(204), 172, 'l'),
    brace(X(late[1]) + w / 2 + 2, X(late[2]) - w / 2 - 2, 178, 'a gap', { cls: 'r' }), brace(X(late[4]) + w / 2 + 2, X(late[5]) - w / 2 - 2, 178, 'a longer gap: silence', { cls: 'r' }),
    path(`M${r1(X(delay))} 118v18`, 'l', true), text(4, 228, 'Time runs from left to right.', { anchor: 'start', size: 12, cls: 'q' }));
}

// ------------------------------------------------------------------ a chain of links, each as thick as it is fast
/** nodes: [symbol, name]; links: Mbps between them. mark: point out the narrowest one. */
function chain({ nodes = [['pc', 'DISPATCH-01'], ['switch', 'ACCESS-SW'], ['router', 'EDGE-RTR'], ['cloud', 'provider'], ['server', 'backup']], links = [1000, 1000, 100, 10000], mark = true } = {}) {
  const n = nodes.length, x = i => 48 + (i * 544) / (n - 1), y = 74, low = Math.min(...links);
  const h = m => 5 + 9 * Math.log10(m / 10);
  return svg(640, mark ? 160 : 118, `A path of ${links.length} links from ${nodes[0][1]} to ${nodes[n - 1][1]}: ${links.map(speed).join(', ')}.${mark ? ` The link with ${speed(low)} is the narrowest and limits everything.` : ''}`,
    links.map((m, i) => { const a = x(i) + 30, b = x(i + 1) - 30, hh = h(m), hot = mark && m === low; return rect(a, y - hh / 2, b - a, hh, hot ? 'fa a' : 'fd d') + text((a + b) / 2, 40, speed(m), { b: hot || !mark, size: 13 }); }),
    nodes.map(([kind, name], i) => dev(kind, x(i), y, name)),
    mark ? (i => arrow((x(i) + x(i + 1)) / 2, 128, (x(i) + x(i + 1)) / 2, y + h(low) / 2 + 3, { cls: 'a' }) + text((x(i) + x(i + 1)) / 2, 146, 'the bottleneck: no more than this gets through', { size: 12.5 }))(links.indexOf(low)) : '');
}

// ------------------------------------------------------------------ the way to a server: which devices count as hops
function way({ pc = 'PC', wifi = false } = {}) {
  const nodes = [[wifi ? 'laptop' : 'pc', pc], ...(wifi ? [['ap', 'AP-2']] : []), ['switch', 'SW-1'], ['switch', 'SW-2'], ['router', 'router', 'hop 1'], ['cloud', 'provider', 'hop 2'], ['router', 'edge', 'hop 3'], ['server', 'server', 'hop 4']];
  const n = nodes.length, x = i => 52 + (i * 540) / (n - 1), y = 66, half = { pc: 21, laptop: 27, ap: 26, switch: 26, router: 18, cloud: 28, server: 14 };
  return svg(640, 132, `The way from ${pc} to the server${wifi ? ', by radio to access point 2' : ''}: switch SW-1, switch SW-2, the router, which is hop 1, the provider, hop 2, the edge of the data center, hop 3, and the server, hop 4. Switches are no hops.`,
    zone(x(n - 2) - 38, 14, x(n - 1) - x(n - 2) + 76, 112, 'data center'),
    nodes.slice(1).map((_, i) => line(x(i) + half[nodes[i][0]], y, x(i + 1) - half[nodes[i + 1][0]], y, wifi && i === 0 ? 'd' : 'k', wifi && i === 0)),
    nodes.map(([kind, name, hop], i) => dev(kind, x(i), y, name, { size: 12 }) + (hop ? text(x(i), y + 50, hop, { size: 12, cls: 'q' }) : '')));
}

// ------------------------------------------------------------------ a full port, without and with priority
function queue() {
  const cell = (i, name, ...parts) => `<g transform="translate(${i * 326} 0)">${rect(1, 1, 312, 202, 'n l')}${text(14, 22, name, { anchor: 'start', b: true, size: 14 })}${parts.flat(9).join('')}</g>`;
  const pk = (x, y, v) => (v ? circle(x, y, 9, 'fa a') + text(x, y + 4, 'v', { size: 12, b: true }) : rect(x - 9, y - 9, 18, 18, 'fd d'));
  const port = rect(236, 70, 10, 60, 's k') + text(241, 56, 'port', { size: 12, cls: 'q' });
  return svg(640, 228, 'Two panels with a port that has more to send than the line can carry. Without priority, voice packets stand in one line with the data of a download and wait, and what no longer fits is dropped. With priority, voice has a line of its own that is served first, and only the download waits.',
    cell(0, 'One line for all', [0, 0, 1, 0, 0, 0, 1, 0].map((v, i) => pk(222 - i * 24, 100, v)), port, arrow(250, 100, 300, 100, { cls: 'd' }), rect(40, 86, 194, 28, 'l'), pk(20, 150, 0), pk(44, 158, 1), path('M12 142l16 16M28 142l-16 16M36 150l16 16M52 150l-16 16', 'r'), text(64, 158, 'no room left: dropped', { anchor: 'start', size: 12 }), text(14, 190, 'Voice waits behind the download.', { anchor: 'start', size: 12.5, cls: 'q' })),
    cell(1, 'With priority (QoS)', [1, 1].map((v, i) => pk(222 - i * 24, 78, v)), [0, 0, 0, 0, 0, 0].map((v, i) => pk(222 - i * 24, 122, v)), port, arrow(250, 100, 300, 100, { cls: 'd' }), rect(136, 64, 98, 28, 'l'), rect(40, 108, 194, 28, 'l'), text(60, 82, 'served first', { size: 12, cls: 'q' }), text(14, 190, 'Voice passes. The download still waits.', { anchor: 'start', size: 12.5, cls: 'q' })),
    circle(16, 217, 7, 'fa a'), text(30, 221, 'voice', { anchor: 'start', size: 12 }), rect(80, 210, 14, 14, 'fd d'), text(100, 221, 'data of a download', { anchor: 'start', size: 12 }));
}

// ------------------------------------------------------------------ signal and noise
/** rooms: [name, signal, noise, verdict lines] in dBm */
function snr({ rooms = [['Next to it', -55, -92, ['strong and quiet', 'fast']], ['Far away', -82, -92, ['too weak', 'slow']], ['Beside a machine', -55, -66, ['strong, but noisy', 'just as slow']]] } = {}) {
  const Y = v => 24 + (-40 - v) * 2.9, base = Y(-100), w = 640 / rooms.length;
  return svg(640, 244, `Signal and noise in ${rooms.length} places. ${rooms.map(([n, s, q]) => `${n}: signal ${s} dBm, noise ${q} dBm, a difference of ${s - q} dB`).join('. ')}.`,
    [-40, -60, -80, -100].map(v => line(44, Y(v), 636, Y(v), 'l', true) + text(38, Y(v) + 4, `−${-v}`, { anchor: 'end', size: 12, cls: 'q' })), text(38, 12, 'dBm', { anchor: 'end', size: 12, cls: 'q' }),
    rooms.map(([n, s, q, says], i) => {
      const a = 66 + i * (w - 14), bw = 62, k = a + bw + 12;
      return [rect(a, Y(q), bw, base - Y(q), 'fr r'), text(a + bw / 2, base - 7, 'noise', { size: 12 }), rect(a, Y(s) - 3, bw, 6, 'h d'), text(a + bw / 2, Y(s) - 9, `signal −${-s}`, { size: 12.5, b: true }),
        path(`M${k - 5} ${Y(s)}h5V${Y(q)}h-5`, 'g'), lines(k + 32, (Y(s) + Y(q)) / 2, [['SNR', { size: 12 }], [`${s - q} dB`, { b: true }]], { size: 13 }),
        text(a - 6, base + 22, n, { anchor: 'start', b: true, size: 13.5 }), text(a - 6, base + 38, says.join(', '), { anchor: 'start', size: 12, cls: 'q' })];
    }),
    line(44, base, 636, base, 'k'));
}

// ------------------------------------------------------------------ walking from one access point to the next
function roaming() {
  const L = 96, R = 544, X = m => L + (m / 42) * (R - L), Y = v => 96 + (-36 - v) * 3.4;
  const rssi = d => -38 - 28 * Math.log10(1 + Math.abs(d) / 2);
  const curve = at => `M${Array.from({ length: 85 }, (_, i) => `${r1(X(i / 2))} ${r1(Y(rssi(i / 2 - at)))}`).join('L')}`;
  const good = 28.5, late = 38, bar = (y, name, m, bad) => text(4, y + 14, name, { anchor: 'start', size: 12.5, b: true }) + box(L, y, X(m) - L, 20, 'on AP-1', { cls: `${bad ? 'fr' : 'fd'} k`, size: 12 }) + box(X(m), y, R - X(m), 20, R - X(m) > 60 ? 'on AP-2' : '', { cls: 'fg k', size: 12 });
  return svg(640, 330, 'A person walks 42 meters from access point 1 to access point 2. The signal of the first falls from about −38 to −76 dBm, the signal of the second rises in the same way, and they cross in the middle near −68. A well set client changes a little later, when the second is 8 dB louder. A sticky client stays with the first until −75 dBm, although the second is far louder.',
    dev('ap', L, 34), text(L, 66, 'AP-1', { b: true }), dev('ap', R, 34), text(R, 66, 'AP-2', { b: true }), arrow(L + 70, 38, R - 70, 38, { cls: 'a', label: 'someone walks with a phone in a call' }),
    [-40, -50, -60, -70, -80].map(v => line(L, Y(v), R, Y(v), 'l', true) + text(L - 8, Y(v) + 4, `−${-v}`, { anchor: 'end', size: 12, cls: 'q' })), text(L - 8, Y(-36) - 4, 'dBm', { anchor: 'end', size: 12, cls: 'q' }),
    path(curve(0), 'd'), path(curve(42), 'g'), text(X(8), Y(-45.5), 'AP-1', { size: 12.5, b: true, anchor: 'start' }), text(X(34), Y(-45.5), 'AP-2', { size: 12.5, b: true, anchor: 'end' }),
    line(X(good), Y(-44), X(good), 278, 'k', true), line(X(late), Y(-72), X(late), 310, 'r', true),
    bar(262, 'Set well', good, false), bar(292, 'Sticky', late, true), text(R + 8, 306, 'too late', { anchor: 'start', size: 12 }), text(R + 8, 276, 'in time', { anchor: 'start', size: 12 }));
}

export default {
  'perf-jitter': jitter,
  'perf-bottleneck': chain,
  'perf-path': way,
  'perf-queue': queue,
  'perf-snr': snr,
  'perf-roaming': roaming,
};
