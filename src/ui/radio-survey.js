// Controller diagrams use the packet model's frequency blocks and path
// loss. Tables alongside them carry the same data without a color key.
import { h } from './dom.js';
import { band, block, LOBBY_AP, signalAt, SURVEY } from '../engine/wireless.js';
import { tag } from './field-instruments.js';

export function occupiedBands(c, nearby) {
  const low = c.channel <= 11;
  const [start, end] = low ? [2400, 2484] : [5170, 5250];
  const radios = nearby.filter(r => band(r.channel) === band(c.channel));
  const pct = n => 100 * (n - start) / (end - start) + '%';
  const bar = (r, name, primary) => {
    const b = block(r);
    return h('div', { class: 'wl-band' + (primary ? ' ours' : '') },
      h('b', {}, name),
      h('div', { 'aria-hidden': 'true' }, h('i', { style: { left: pct(b.low), right: (100 - parseFloat(pct(b.high))) + '%' } })),
      h('samp', {}, 'Ch ', r.channel, ' · ', r.width, ' MHz', primary ? '' : ' · ' + r.busy + '% busy'));
  };
  return h('div', { class: 'wl-spectrum' },
    tag('Occupied spectrum  /  ' + band(c.channel) + ' GHz'),
    bar(c, 'Lobby AP', true), radios.map(r => bar(r, r.name, false)),
    h('div', { class: 'wl-scale' }, h('span', {}, start + ' MHz'), h('span', {}, end + ' MHz')));
}

// The floor plan is in metres. The white outline matches the NOC and its
// glass lobby. It leaves Sector B off the chart, just as the survey does.
const x = n => (n + 12) * 15;
const z = n => (n + 9) * 15;
export function heatMap(c, position, bench = false) {
  const parts = [];
  for (let j = -9; j < 9; j++) for (let i = -12; i < 12; i++) {
    const r = signalAt(c, { x: i + .5, z: j + .5 });
    const color = r.worst >= -67 ? 'var(--data)' : r.worst >= -74 ? 'var(--sodium)' : 'var(--fault)';
    const opacity = .24 + Math.min(1, Math.max(0, (r.worst + 80) / 40)) * .5;
    parts.push('<rect x="' + x(i) + '" y="' + z(j) + '" width="14.3" height="14.3" fill="' + color + '" opacity="' + opacity + '"/>');
  }
  parts.push('<path fill="none" stroke="var(--paper)" stroke-width="2" d="M1 1H359V269H1Z M240 270V204H255 M279 204H360"/>');
  const mark = (p, text, color, offset) => {
    const px = x(p.x), py = z(p.z);
    parts.push('<circle fill="' + color + '" cx="' + px + '" cy="' + py + '" r="4"/>',
      '<text x="' + (px + offset) + '" y="' + (py - 12) + '" fill="var(--paper)" stroke="var(--bg)" stroke-width="3" paint-order="stroke">' + text + '</text>');
  };
  mark(LOBBY_AP, 'AP', 'var(--sodium)', -8);
  for (const p of SURVEY) mark(p, p.id === 'WALL' ? 'Wall' : 'Dispatch', 'var(--paper)', -20);
  if (position.x <= 12 && position.z >= -9) {
    parts.push('<circle cx="' + x(position.x) + '" cy="' + z(position.z) + '" r="8" stroke="var(--bg)" stroke-width="5" fill="none"/>',
      '<circle cx="' + x(position.x) + '" cy="' + z(position.z) + '" r="8" stroke="var(--paper)" stroke-width="2" fill="none"/>');
  }
  return h('figure', { class: 'wl-floor' },
    h('div', { html: '<svg aria-hidden="true" viewBox="0 0 360 270">' + parts.join('') + '</svg>' }),
    h('figcaption', {}, 'Weaker direction at 1 m intervals. Blue reaches −67 dBm. Amber is below target. Red falls below −74 dBm. ' + (bench ? position.outside ? 'The street receiver is outside this plan.' : 'The ring marks the selected measurement point.' : 'The ring shows your position in this room.')));
}
