// Figures for objective 3.3
import { svg, text, line, arrow, dev, rect, circle } from './kit.js';

/** Minutes since midnight as a clock time. */
const clock = m => `${String(Math.floor((((m % 1440) + 1440) % 1440) / 60)).padStart(2, '0')}:${String((((m % 60) + 60) % 60)).padStart(2, '0')}`;
const hours = m => `${m / 60} hours`;

/**
 * What a failure costs, on one line of time. All values in minutes: `copies` the finished backups, `fail`, `up`.
 * With `rpo` and `rto` the two targets are drawn as areas that start at the failure; without them only the times stand
 * there, which is what the drill wants.
 */
function timeline({ copies = [-60], fail = 220, up = 580, rpo = 480, rto = 720 } = {}) {
  const goal = rpo && rto;
  const W = 640, H = goal ? 188 : 82, Y = goal ? 132 : 24;
  const lo = Math.min(copies[0], goal ? fail - rpo : copies[0]), hi = Math.max(up, goal ? fail + rto : up);
  const x = m => 56 + ((m - lo) * (W - 112)) / (hi - lo);
  const last = copies[copies.length - 1];
  const say = goal
    ? `A line of time. The newest backup was made at ${clock(last)}, the failure came at ${clock(fail)}, the service worked again at ${clock(up)}. An area of ${hours(rpo)} before the failure is marked RPO, an area of ${hours(rto)} after it RTO. The backup and the restart are both inside their areas.`
    : `A line of time with ${copies.length > 1 ? `backups at ${copies.map(clock).join(' and ')}` : `a backup at ${clock(last)}`}, the failure at ${clock(fail)}, and the service working again at ${clock(up)}.`;
  return svg(W, H, say,
    goal ? [
      rect(x(fail - rpo), 14, x(fail) - x(fail - rpo), Y - 14, 'fa l'), rect(x(fail), 14, x(fail + rto) - x(fail), Y - 14, 'fd l'),
      text((x(fail - rpo) + x(fail)) / 2, 38, `RPO ${hours(rpo)}`, { b: true, size: 15 }), text((x(fail - rpo) + x(fail)) / 2, 57, 'the newest backup must be in here', { size: 12.5 }),
      text((x(fail) + x(fail + rto)) / 2, 38, `RTO ${hours(rto)}`, { b: true, size: 15 }), text((x(fail) + x(fail + rto)) / 2, 57, 'users must be able to work again in here', { size: 12.5 }),
      arrow(x(fail) - 6, 78, x(fail - rpo) + 6, 78, { cls: 'a' }), arrow(x(fail) + 6, 78, x(fail + rto) - 6, 78, { cls: 'd' }),
      text((x(fail - rpo) + x(fail)) / 2, 97, 'looks back', { size: 12, cls: 'q' }), text((x(fail) + x(fail + rto)) / 2, 97, 'looks forward', { size: 12, cls: 'q' }),
    ] : null,
    arrow(16, Y, W - 14, Y, { cls: 'k' }),
    copies.map(c => [circle(x(c), Y, 6, 'fg g'), text(x(c), Y + 28, 'backup', { b: true }), text(x(c), Y + 46, clock(c), { mono: true, size: 12.5 })]),
    line(x(fail) - 7, Y - 7, x(fail) + 7, Y + 7, 'r'), line(x(fail) - 7, Y + 7, x(fail) + 7, Y - 7, 'r'),
    text(x(fail), Y + 28, 'failure', { b: true }), text(x(fail), Y + 46, clock(fail), { mono: true, size: 12.5 }),
    circle(x(up), Y, 6, 'fd d'), text(x(up), Y + 28, 'works again', { b: true }), text(x(up), Y + 46, clock(up), { mono: true, size: 12.5 }));
}

/** Two servers, before and after one of them fails: waiting partner above, working partner below. */
function pair() {
  const cell = (ox, oy, head, a, b, note, beat) => {
    const A = [ox + 214, oy + 62], B = [ox + 214, oy + 142];
    const row = ([sx, sy], s, name) => [
      s.on ? arrow(ox + 74, oy + 102 + (sy > oy + 102 ? 9 : -9), sx - 24, sy, { cls: 'd' }) : line(ox + 74, oy + 102 + (sy > oy + 102 ? 9 : -9), sx - 20, sy, 'l', true),
      dev('server', sx, sy, null, { cls: s.on ? 'on' : '' }),
      s.dead ? [line(sx - 20, sy - 22, sx + 20, sy + 22, 'r'), line(sx - 20, sy + 22, sx + 20, sy - 22, 'r')] : null,
      text(sx + 26, sy - 3, name, { anchor: 'start', b: true, size: 12.5 }), text(sx + 26, sy + 13, s.say, { anchor: 'start', size: 12.5, cls: s.on ? '' : 'q' })];
    return [rect(ox + 1, oy + 1, 312, 196, 'n l'), text(ox + 12, oy + 21, head, { anchor: 'start', b: true, size: 13.5 }), dev('user', ox + 46, oy + 102, 'users'),
      row(A, a, 'server A'), row(B, b, 'server B'), beat ? [arrow(A[0], A[1] + 22, B[0], B[1] - 22, { cls: 'g', dash: true }), text(A[0] - 8, oy + 106, 'heartbeat', { anchor: 'end', size: 12 })] : null,
      text(ox + 12, oy + 187, note, { anchor: 'start', size: 12.5, cls: 'q' })];
  };
  const on = say => ({ on: true, say }), idle = say => ({ say }), dead = { dead: true, say: 'failed' };
  return svg(640, 462, 'Four panels. Active-passive: normally server A does all the work and server B waits; when A fails, B does all the work. Active-active: normally A and B do half of the work each; when A fails, B does all of it alone.',
    text(4, 20, 'Active-passive', { anchor: 'start', b: true, size: 15 }),
    cell(0, 28, 'Normal day', on('does it all'), idle('waits, listens'), 'half of what you paid for stands idle', true), cell(326, 28, 'A has failed', dead, on('does it all'), 'as strong as before'),
    text(4, 254, 'Active-active', { anchor: 'start', b: true, size: 15 }),
    cell(0, 262, 'Normal day', on('does half'), on('does half'), 'both earn their money'), cell(326, 262, 'A has failed', dead, on('does it all'), 'B needs room for the whole load'));
}

export default {
  'dr-timeline': timeline,
  'dr-pair': pair,
};
