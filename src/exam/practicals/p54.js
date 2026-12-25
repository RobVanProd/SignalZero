// Practicals for objective 5.4, performance problems.
import { VOICE } from '../facts.js';

const minus = n => `${n < 0 ? '−' : ''}${Math.abs(n)}`;
const list = a => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);
const big = n => String(n).replace(/\B(?=(\d{3})+$)/g, ',');
/** A typed number: "20", "20 minutes" and "about 20" are the same. off: how far from v it may be. */
const num = (v, off, show) => ({ test: s => { const m = /\d+(\.\d+)?/.exec(String(s).replace(',', '.')); return !!m && Math.abs(Number(m[0]) - v) <= off; }, show });

// ==================================================================== slow-line: one complaint, four measurements
// The way is always PC, SW-1, SW-2, router, provider, data center. A fault sits in one stretch of it, and every
// number of the evidence follows from that. Delay and loss begin at the first hop behind the stretch and stay in all
// hops after it; a transfer is as fast as the worst stretch it crosses. Loss slows a transfer down, the more the
// longer the round trip: that is why the same loss leaves 100 Mbps within the building and 3 Mbps to the data center.
const STRETCH = d => ({ A: `between ${d.pc} and SW-1`, B: 'between SW-1 and SW-2', R: 'between SW-2 and the router', C: 'between the router and the provider', D: 'between the provider and the data center', E: 'inside the data center' });
const KIND = {
  cong: 'Congestion: a link has more to carry than fits', cont: 'Contention: too many devices on one channel', bott: 'Bottleneck: one link is slower than the others',
  lat: 'Latency: the way itself is long', loss: 'Faulty link: packets get lost at any load',
};
const CURE = {
  night: 'Run the backup at night again', bundle: 'Bundle a second link between the switches', ap: 'Add an access point on a free channel', gig: 'Bring that link to 1000 Mb/s', line: 'Order a faster line from the provider',
  near: 'Use a data center in this country', ground: 'Replace the satellite with a line on the ground', cable: 'Replace the cable of that link', ticket: 'Send the measurements to the provider',
};
const FAULTS = {
  backup: { kind: 'cong', at: 'C', cure: 'night', says: d => `Since Monday calls have broken up every afternoon. It starts at two and is over by four. In the morning nobody notices anything. The backup of ${d.office} used to run at 02:00. On Monday it was moved to 14:00.` },
  cameras: { kind: 'cong', at: 'B', cure: 'bundle', says: () => 'Since the new cameras were connected to SW-1, everyone there has had trouble at all hours. Their recorder stands behind SW-2, and they have to record day and night. People on SW-2 work normally.' },
  meeting: { kind: 'cont', at: 'A', cure: 'ap', wifi: true, says: () => 'In the meeting room everything crawls as soon as the room is full. People at the desks next door, who use cables, notice nothing.' },
  port100: { kind: 'bott', at: 'A', cure: 'gig', says: d => `Only ${d.pc} is affected. Large files take ten times as long as on the PC beside it, at any hour. Pages and calls are fine.` },
  riser100: { kind: 'bott', at: 'B', cure: 'gig', says: () => 'Everyone on SW-1 waits long for large files, at any hour. Pages and calls are fine. It began when the cable between the switches was plugged into another port of SW-2.' },
  smallline: { kind: 'bott', at: 'C', cure: 'line', says: () => 'Large drawings from the data center take forever, at any hour, for everyone. Small things open at once, and calls are fine. Within the building files are fast.' },
  overseas: { kind: 'lat', at: 'D', cure: 'near', says: () => 'The company that runs the program moved it to a data center in Australia. Since then every click has taken a moment, at any hour. A single large file comes as fast as ever.' },
  satellite: { kind: 'lat', at: 'C', cure: 'ground', sat: true, says: () => 'In calls people keep talking at the same time, because every answer comes late. It is the same day and night. A single large file comes at full speed. The island is connected by satellite.' },
  patch: { kind: 'loss', at: 'A', cure: 'cable', says: d => `Only ${d.pc} is affected. The program stops for seconds and calls crackle, at any hour. The PC beside it has no trouble.` },
  riser: { kind: 'loss', at: 'B', cure: 'cable', says: () => 'Everyone on SW-1 has trouble, at any hour, even when hardly anyone is working. People on SW-2 have none.' },
  carrier: { kind: 'loss', at: 'D', cure: 'ticket', says: () => 'Since Sunday everyone in the building has had trouble with the program, day and night. Within the building everything is fast.' },
};
const OFFICES = [['the tram depot', 'DEPOT'], ['the harbor office', 'HARBOR'], ['the city library', 'LIB'], ['the waterworks', 'WATER']];
const WAY = ['A', 'B', 'C', 'D', 'E'];
const HOPS = [[1, 'the router', 'B'], [2, 'the provider', 'C'], [3, 'the edge of the data center', 'D'], [4, 'the server', 'E']];

/** Every measured number for a fault. */
function measure(rng, d, f) {
  const r = (a, b) => rng.int(a, b), { wifi, line, fault } = d;
  // Round trip that each stretch adds, in ms: q at the quiet hour, b at the busy one. far: extra of the slowest ping. lost, lostq: percent.
  const s = Object.fromEntries(WAY.map(k => [k, { q: 0, far: 0, lost: 0 }]));
  Object.assign(s.A, wifi ? { q: 3, far: r(6, 14) } : { q: 1, far: 1 });
  Object.assign(s.C, { q: f.sat ? r(296, 306) * 2 : r(3, 5) * 2, far: r(3, 9) });
  Object.assign(s.D, { q: fault === 'overseas' ? r(158, 176) * 2 : r(4, 8) * 2, far: r(2, 6) });
  Object.assign(s.E, { q: 1, far: 1 });
  let jitter = f.sat ? r(6, 12) : r(1, 5);
  if (fault === 'cameras') { Object.assign(s.B, { q: r(4, 6) * 2, far: r(14, 24), lost: r(3, 5) }); jitter = r(9, 16); }
  if (f.kind === 'loss') { s[f.at].lost = r(3, 8); jitter = r(4, 11); }
  for (const k of WAY) { s[k].b = s[k].q; s[k].lostq = s[k].lost; }
  if (fault === 'cameras' || f.kind === 'loss') s[f.at].lostq += r(-1, 1);
  if (fault === 'cameras') s.B.b += 2;
  if (fault === 'backup') { s.C.b += r(48, 105) * 2; s.C.far = r(160, 260); s.C.lost = r(3, 7); jitter = r(38, 72); }
  if (fault === 'meeting') { s.A.b += r(28, 52) * 2; s.A.far = r(180, 340); s.A.lost = r(2, 5); jitter = r(41, 78); }
  const upto = last => WAY.slice(0, WAY.indexOf(last) + 1), sum = (k, last) => upto(last).reduce((t, x) => t + s[x][k], 0);
  if (sum('b', 'E') % 2) { s.E.b++; s.E.q++; } // the round trip to the server is even, so that half of it is a whole number
  const hops = HOPS.map(([n, name, last]) => ({ n, name, quiet: sum('q', last), quietLost: sum('lostq', last), busy: sum('b', last), lost: sum('lost', last), far: sum('b', last) + Math.max(...upto(last).map(x => s[x].far)) }));
  // Some routers answer only a part of the pings meant for them. Packets that pass through are not affected.
  let mute = null;
  if ((f.kind === 'lat' || f.kind === 'bott') && rng.chance(0.5)) { mute = rng.pick([1, 2]); const p = r(9, 21); hops[mute].quietLost = p + r(-2, 2); hops[mute].lost = p; }
  // Throughput, in Mbps
  const air = wifi ? r(38, 46) * 10 : r(938, 943), wan = Math.round(line * 0.94);
  const speed = {
    backup: [air, air - r(1, 4), r(3, 8)], cameras: [air, r(9, 18), r(4, 7)], meeting: null, port100: [94, 94, 94], riser100: [air, 94, 94], smallline: [air, air - r(1, 4), wan],
    overseas: [air, air - r(1, 4), wan], satellite: [air, air - r(1, 4), wan], patch: [r(110, 170), r(80, 105), r(2, 4)], riser: [air, r(80, 150), r(2, 4)], carrier: [air, air - r(1, 4), r(2, 4)],
  }[fault] || (v => [v, v, v])(r(5, 12));
  const few = rng.pick(['0', '0', '3 CRC errors', '1 CRC error']), gig = '1000 Mb/s, full duplex';
  const ports = {
    A: wifi ? ['AP-2, channel 44, Wi-Fi of this laptop', '866 Mb/s', ...(fault === 'meeting' ? [`channel ${r(91, 97)}% busy, ${r(38, 61)} devices`, `${r(31, 46)}% of frames sent again`] : [`channel ${r(12, 30)}% busy, ${r(3, 8)} devices`, `${r(2, 5)}% of frames sent again`])]
      : [`SW-1 Gi0/${d.gi}, to this PC`, fault === 'port100' ? '100 Mb/s, full duplex, set by hand on both ends' : gig, `${r(1, 4)}%`, fault === 'patch' ? `${big(r(4100, 19800))} CRC errors` : few],
    B: [`SW-1 Gi0/23, to SW-2 ${fault === 'riser100' ? 'Fa0/7' : 'Gi0/1'}`, fault === 'riser100' ? '100 Mb/s, full duplex' : gig, fault === 'cameras' ? `${r(97, 99)}%` : `${r(9, 46)}%`, fault === 'riser' ? `${big(r(21000, 88000))} CRC errors` : fault === 'cameras' ? `${big(r(40000, 98000))} packets dropped, queue full` : '0'],
    C: [`router Gi0/0, to the provider${f.sat ? ' by satellite' : ''}`, `${line} Mb/s`, fault === 'backup' ? `${r(98, 99)}%` : `${r(8, 41)}%`, fault === 'backup' ? `${big(r(6000, 39000))} packets dropped, queue full` : '0'],
  };
  return { hops, mute, jitter, ports, near: speed[0], mid: speed[1], far: speed[2] };
}

const TEXT = {
  backup: (d, [h1, h2]) => [`At ${d.busy} the line to the provider is full, and packets are dropped because its queue has no room left. In the morning all is well.`, `Hop 1 is quick at both times. From hop 2 on a ping takes ${h2.busy} ms instead of ${h2.quiet}. The other two ports have room. The one to the provider is loaded to ${d.ports.C[2]}.`, 'The line was wide enough until the backup moved into working hours. At night it disturbs nobody. A faster line costs money, and the backup would fill that one too.'],
  cameras: d => ['The link between the switches is full all day, and its queue overflows. The packets are dropped, not damaged.', `A PC on SW-1 gets ${d.near} Mbps, the file server behind SW-2 only ${d.mid}. The port between the switches is loaded to ${d.ports.B[2]}.`, 'The cameras have to record all day, so the load stays. Two links bundled into one carry twice as much. A faster line to the provider would not touch this link.'],
  meeting: (d, [h1]) => ['The channel is busy almost all the time, and many frames have to be sent again. All devices in the room wait for the same air.', `Hop 1 already takes ${h1.busy} ms instead of ${h1.quiet}, and even a PC on SW-1 gets only ${d.near} Mbps. The ports behind it have room.`, 'A second access point on another channel takes over half of the devices. No cable and no line makes room on this channel.'],
  port100: d => ['No loss at the server, no delay, hardly any load. But nothing gets past 94 Mbps, and that is what a link of 100 Mb/s gives.', `Even a PC on the same switch gets only ${d.near} Mbps. Port Gi0/${d.gi} runs at 100 Mb/s, the link between the switches at 1000.`, 'Someone set both ends to 100 Mb/s by hand. Set them back to auto, and they agree on 1000. A new cable would run at 100 as well.'],
  riser100: d => ['No loss at the server, no delay, little load. But nothing gets past 94 Mbps, and that is what a link of 100 Mb/s gives.', `A PC on SW-1 gets ${d.near} Mbps, the file server behind SW-2 only ${d.mid}. The link between the switches runs at 100 Mb/s.`, 'Fa stands for FastEthernet: port Fa0/7 cannot do more than 100 Mb/s. The link needs a gigabit port at both ends. A new cable in the same port would change nothing, and two such links bundled would have only 200 Mb/s.'],
  smallline: d => ['No loss at the server, no delay, and the line is not even busy. It is small: a transfer cannot get more than the line has.', `Within the building you get ${d.mid} Mbps, from the data center ${d.far}. The line to the provider has ${d.line} Mb/s.`, 'Every other link on the way is far wider, so only a wider line helps. There is no other traffic that could move to the night.'],
  overseas: (d, [, h2, h3]) => ['A ping takes long at every hour and hardly varies. Nothing is lost at the server, and a large file comes at full speed. That is distance, not load.', `Hop 2 answers after ${h2.busy} ms, hop 3 only after ${h3.busy}. The long way lies behind the provider.`, 'Every click waits for a trip to Australia and back. More bandwidth does not shorten the way. A data center nearby does.'],
  satellite: (d, [h1, h2]) => ['A ping takes long at every hour and hardly varies. Nothing is lost at the server, and a large file comes at full speed. That is distance, not load.', `Hop 1 answers after ${h1.busy} ms, hop 2 only after ${h2.busy}. The way up to the satellite and down again lies between them.`, 'This satellite stands about 36,000 km above the ground, and nothing shortens that. A cable or a radio link along the ground needs a few milliseconds.'],
  patch: d => ['Packets are lost at every hour, although no link is full. The delay is normal, so nothing waits in a queue.', `Even a PC on the same switch gets only ${d.near} Mbps. Port Gi0/${d.gi} counts ${d.ports.A[3]}: frames that arrived damaged.`, 'Damaged frames come from the cable, its plugs or the port. The cable is the cheapest to replace and the most likely.'],
  riser: d => ['Packets are lost at every hour, although no link is full. The delay is normal, so nothing waits in a queue.', `A PC on SW-1 gets ${d.near} Mbps, the file server behind SW-2 only ${d.mid}. Port Gi0/23 counts ${d.ports.B[3]}: frames that arrived damaged.`, 'Damaged frames come from the cable, its plugs or the port. The cable is the cheapest to replace and the most likely.'],
  carrier: () => ['Packets are lost at every hour, although no link is full. The delay is normal, so nothing waits in a queue.', 'Hops 1 and 2 lose nothing. The loss begins at hop 3 and is still there at the server. Your own ports are clean.', 'You cannot repair it yourself. With times, hops and percentages in hand the provider finds its fault faster.'],
};

const slow = {
  id: 'slow-line', title: 'One complaint, four measurements', on: ['cong', 'bottle', 'thru', 'lat', 'loss', 'jitter'], minutes: 10, exam: true,
  make(rng) {
    const fault = rng.pick(Object.keys(FAULTS)), f = FAULTS[fault];
    const [office, pre] = f.sat ? ['the pilot station on the island', 'PILOT'] : rng.pick(OFFICES);
    const wifi = !!f.wifi || (f.at !== 'A' && rng.chance(0.35));
    const line = fault === 'smallline' ? rng.pick([10, 20]) : f.sat ? 40 : f.kind === 'bott' ? 500 : rng.pick([50, 100, 200]);
    const [quiet, busy] = rng.pick([['06:30', '14:20'], ['07:00', '14:40'], ['06:15', '15:05']]);
    const d = { fault, office, wifi, line, quiet, busy, pc: `${pre}-${wifi ? 'LAPTOP' : 'PC'}-${rng.int(2, 19)}`, gi: rng.int(3, 20) };
    Object.assign(d, measure(rng, d, f));
    d.gb = Math.max(0.1, Math.round(((rng.pick([6, 8, 10, 12, 15, 20, 25, 30, 40]) * 60 * d.far) / 8000) * 10) / 10); // takes 6 to 40 minutes
    return d;
  },
  brief: d => [
    `At ${d.office} someone says that "the network is slow". They work with a program on a server in a data center, and their calls use the same line. A colleague has measured four things. Read them together: what is wrong, where, and what removes it?`,
    'The report also needs the delay one way, the values that would spoil a phone call, and the time a copy takes.',
  ],
  shows: d => [
    { title: 'The complaint', body: [FAULTS[d.fault].says(d), { fig: 'perf-path', args: { pc: d.pc, wifi: d.wifi } }] },
    { title: `200 pings from ${d.pc} to every hop`, body: [{ table: { cols: ['Hop', `${d.quiet}, average and lost`, `${d.busy}, average and lost`, `${d.busy}, slowest`], rows: d.hops.map(h => [`${h.n}  ${h.name}`, `${h.quiet} ms, ${h.quietLost}%`, `${h.busy} ms, ${h.lost}%`, `${h.far} ms`]) } }] },
    { title: `Transfer test to ${d.pc}, ${d.busy}`, body: [{ table: { cols: ['From', 'Throughput'], rows: [['a PC on SW-1', `${d.near} Mbps`], ['the file server behind SW-2', `${d.mid} Mbps`], ['the server in the data center', `${d.far} Mbps`]] } }] },
    { title: `Ports on the way, ${d.busy}, before the transfer test`, body: [{ table: { cols: ['Port', 'Runs at', 'Load', 'Errors since midnight'], rows: ['A', 'B', 'C'].map(k => d.ports[k]), note: 'The provider does not show its own ports.' } }] },
    { title: `Test call to the data center, ${d.busy}`, body: [`Jitter **${d.jitter} ms**. The test does not say how long the delay was.`] },
  ],
  form: d => [
    { key: 'kind', label: 'What kind of problem is it?', pick: Object.values(KIND) },
    { key: 'place', label: 'Where on the way?', pick: Object.values(STRETCH(d)) },
    { key: 'cure', label: 'Which measure removes it?', pick: Object.values(CURE) },
    { key: 'oneway', label: `Average delay from ${d.pc} to the server at ${d.busy}, one way`, type: 'number', hint: 'ms' },
    { key: 'limits', label: `Which values are too high for a phone call at ${d.busy}?`, many: ['delay', 'jitter', 'packet loss', 'none of them'] },
    { key: 'copy', label: `A copy of ${d.gb} GB comes from the data center at the measured throughput. How many minutes does it take?`, type: 'number', hint: 'minutes' },
  ],
  key: d => {
    const f = FAULTS[d.fault], end = d.hops[3], one = end.busy / 2, min = (d.gb * 8000) / d.far / 60;
    const over = [one > VOICE.latency && 'delay', d.jitter > VOICE.jitter && 'jitter', end.lost > VOICE.loss && 'packet loss'].filter(Boolean);
    return { kind: KIND[f.kind], place: STRETCH(d)[f.at], cure: CURE[f.cure], oneway: num(one, 0.6, `${one} ms`), limits: over.length ? over : ['none of them'], copy: num(min, Math.max(1, min * 0.06), `about ${Math.round(min)} minutes`) };
  },
  why: d => {
    const [kind, place, cure] = TEXT[d.fault](d, d.hops), end = d.hops[3], one = end.busy / 2, m = d.mute === null ? null : d.hops[d.mute];
    const all = [[one > VOICE.latency, `delay ${one} ms one way (limit ${VOICE.latency})`], [d.jitter > VOICE.jitter, `jitter ${d.jitter} ms (limit ${VOICE.jitter})`], [end.lost > VOICE.loss, `loss ${end.lost}% (limit ${VOICE.loss}%)`]];
    const over = all.filter(x => x[0]).map(x => x[1]), fine = all.filter(x => !x[0]).map(x => x[1]);
    return {
      kind, place, cure,
      oneway: `A ping measures the way there and back: ${end.busy} ms to the server. One way is half of it.`,
      limits: `${over.length ? `Too high: ${list(over)}. ` : ''}${fine.length ? `Good enough: ${list(fine)}.` : ''}${m ? ` Hop ${m.n} loses ${m.lost}%, but the server behind it loses nothing. So hop ${m.n} leaves some pings without an answer and passes everything on. The last hop counts.` : ''}`,
      copy: `${d.gb} GB is ${big(Math.round(d.gb * 8000))} megabits, because a byte has 8 bits. At ${d.far} Mbps that takes about ${big(Math.round((d.gb * 8000) / d.far))} seconds.`,
    };
  },
};

// ==================================================================== wifi-complaints: five clients, five causes
const CAUSE = {
  far: 'too far from any access point', noise: 'noise, but not from Wi-Fi', overlap: 'overlapping channels', crowd: 'too many clients at once', sticky: 'clings to a distant access point', flip: 'flips between two access points',
  radar: 'radar on the channel', idle: 'removed because it was silent', config: 'one access point differs', band: 'stays in the crowded band', forged: 'forged disconnect messages',
};
const HELP = {
  far: 'extend the coverage', noise: 'offer the network at 5 GHz too', overlap: 'use only channels 1, 6 and 11', crowd: 'split the load on two channels', sticky: 'raise the lowest data rate', flip: 'roam only when clearly better',
  radar: 'choose a channel without DFS', idle: 'set a longer idle timeout', config: 'copy the settings of the others', band: 'turn on band steering', forged: 'protected management frames',
};
const G24 = [1, 6, 11], CALM = [36, 44, 149, 157], DFS = [52, 60, 100, 116], WEAK = ['far', 'noise', 'sticky', 'config'], ENOUGH = 20;
const two = x => String(x).padStart(2, '0'), clock = (...p) => p.map(two).join(':');
/** One client. sig, noise: dBm. air: clients on the access point, channel busy in %. again: frames sent again in %. why: cause, remedy. */
const CASES = {
  far: rng => { const sig = -rng.int(81, 86); return { who: 'LAPTOP', where: 'last room of the corridor', says: 'Pages take forever here. Two rooms back everything is fine.', sig, noise: -rng.int(93, 96), ch: rng.pick(CALM), air: [rng.int(2, 5), rng.int(4, 15)], again: rng.int(28, 41), also: 'nothing better than −88 dBm', log: 'no changes today', why: [`${minus(sig)} dBm is very weak, and there is no other access point it could change to. The channel is quiet, so nobody disturbs it.`, 'The room lies outside the coverage. It needs an access point closer by. All other measures work only where a signal arrives.'] }; },
  noise: rng => { const sig = -rng.int(54, 58), snr = rng.int(9, 13); return { who: 'TABLET', where: 'beside the kitchen', says: 'Around noon almost nothing works. Before and after it is fine.', sig, noise: sig - snr, ch: rng.pick(G24), air: [rng.int(3, 7), rng.int(20, 34)], again: rng.int(44, 61), also: 'no other access point. The network exists only at 2.4 GHz', log: 'at 11:00 the noise was −93 dBm', why: [`The signal is strong, but the noise is only ${snr} dB below it. In the morning it was much lower. No access point is near, so another kind of device makes it, such as a microwave oven.`, 'Such noise covers much of the 2.4 GHz band, so another channel there hardly helps. The network has to be offered in a band where this noise is not.'] }; },
  overlap: rng => { const ch = rng.pick(G24), other = ch === 6 ? rng.pick([4, 8]) : ch === 1 ? 3 : 9, sig = -rng.int(54, 60); return { who: 'PRINTER', where: 'copy room', says: 'It stops in the middle of long documents. It has only a 2.4 GHz radio.', sig, noise: -rng.int(90, 94), ch, air: [rng.int(4, 9), rng.int(38, 52)], again: rng.int(42, 58), also: `our AP-9 on channel ${other}, ${minus(sig - rng.int(3, 7))} dBm`, log: 'no changes today', why: [`AP-9 is almost as loud, and channel ${other} runs into channel ${ch}. On overlapping channels the two cannot take turns, so half of the frames have to be sent again.`, `Channels 1, 6 and 11 do not touch each other. AP-9 has to leave channel ${other} for one of them.`] }; },
  crowd: rng => { const sig = -rng.int(46, 54); return { who: 'LAPTOP', where: 'training room', says: 'When a course is on, everyone waits. The signal is perfect.', sig, noise: -rng.int(92, 95), ch: rng.pick(CALM), air: [rng.int(58, 86), rng.int(91, 98)], again: rng.int(16, 24), also: 'our AP-5 on another channel, −82 dBm', log: 'no changes today', why: ['Signal and noise are fine, but the channel is almost never free. All these clients take turns on one access point.', 'A second access point in the same room, on another channel, takes over half of them. More power would change nothing.'] }; },
  sticky: rng => { const sig = -rng.int(78, 83), near = -rng.int(44, 51), m = rng.int(1, 9); return { who: 'PHONE', where: 'reception', says: 'At the back door calls are fine. At the reception they break up, although an access point hangs right above.', sig, noise: -rng.int(92, 95), ch: 36, air: [rng.int(4, 9), rng.int(8, 19)], again: rng.int(26, 38), also: `our AP-1, same name, channel 149, ${minus(near)} dBm`, log: `08:0${m} connected at the back door. No change since then`, why: [`It hears AP-1 with ${minus(near)} dBm, but it is still connected where it came in, with ${minus(sig)}. The client decides when to roam, and this one decides too late.`, 'The lowest rates reach farthest. When the distant access point no longer offers them, the phone cannot hold on to it and looks for a nearer one.'] }; },
  flip: rng => { const sig = -rng.int(64, 67), h = rng.int(9, 15), m = rng.int(2, 40); return { who: 'TERMINAL', where: 'desk between two rooms', says: 'The program hangs for a second, twice a minute. The terminal never moves.', sig, noise: -rng.int(92, 95), ch: 44, air: [rng.int(4, 9), rng.int(8, 19)], again: rng.int(3, 8), also: `our AP-6, same name, channel 157, ${minus(sig + rng.pick([-1, 1]))} dBm`, log: `${clock(h, m, 5)} to AP-6, ${clock(h, m, 34)} back, ${clock(h, m + 1, 9)} to AP-6, ${clock(h, m + 1, 41)} back`, why: ['It hears both access points almost equally well, so every small change makes it move. Each move costs a moment.', 'It should change only when the other one is clearly better, for example by 8 dB. Then small ups and downs no longer matter.'] }; },
  radar: rng => { const ch = rng.pick(DFS), h = rng.int(8, 16), m = rng.int(10, 50); return { who: 'TABLET', where: 'top floor', says: 'Everyone up here lost the connection at the same moment, twice this week.', sig: -rng.int(50, 58), noise: -rng.int(92, 95), ch, air: [rng.int(6, 14), rng.int(12, 28)], again: rng.int(3, 7), also: 'our AP-5 on channel 44, −79 dBm', log: `access point: ${clock(h, m)} radar on channel ${ch}, leaving the channel`, why: [`Channel ${ch} is a DFS channel. When radar appears, the access point has to leave at once, and its clients lose the connection.`, 'On 36 to 48 and 149 to 165 no radar has the right of way, so the access point can stay.'] }; },
  idle: rng => { const h = rng.int(8, 14), m = rng.int(2, 20), t = rng.pick([180, 300]); return { who: 'SCANNER', where: 'shelf in the storeroom', says: 'Whenever I pick it up it is offline and needs half a minute.', sig: -rng.int(52, 60), noise: -rng.int(92, 95), ch: rng.pick(CALM), air: [rng.int(5, 11), rng.int(9, 22)], again: rng.int(2, 6), also: 'our AP-7 on another channel, −80 dBm', log: `access point: ${clock(h, m)} removed, silent for ${t} s. ${clock(h, m + 31)} removed, silent for ${t} s`, why: [`The access point says it: the scanner sent nothing for ${t} seconds, so it was removed. The signal is good.`, 'Scanners sleep between two uses. The access point has to keep them on its list for longer than such a break.'] }; },
  config: rng => ({ who: 'PHONE', where: 'under the new access point AP-8', says: 'It asks for a password here. Everywhere else it connects by itself.', sig: -rng.int(76, 80), noise: -rng.int(92, 95), ch: rng.pick([44, 149]), air: [rng.int(2, 6), rng.int(6, 15)], again: rng.int(22, 33), also: `our AP-8, same name, channel 161, ${minus(-rng.int(46, 52))} dBm`, log: `AP-8 refused it ${rng.int(4, 9)} times: wrong password. All others accept it`, why: ['The phone wants to change to AP-8 and is refused. The same phone with the same password is accepted everywhere else, so AP-8 is the odd one.', 'Same name, same security, same password: only then is it one network for the phone.'] }),
  band: rng => { const sig = -rng.int(44, 50); return { who: 'LAPTOP', where: 'open office', says: 'It is slower than the laptop beside it, on the same desk.', sig, noise: -rng.int(90, 93), ch: rng.pick(G24), air: [rng.int(22, 34), rng.int(84, 93)], again: rng.int(20, 32), also: `the same access point at 5 GHz, ${minus(sig - rng.int(4, 8))} dBm, channel ${rng.int(5, 12)}% busy`, log: 'no changes today. The laptop beside it is at 5 GHz', why: ['The access point offers a quiet 5 GHz channel with a good signal. The laptop took 2.4 GHz because it is a little louder, and there the air is almost always busy.', 'With band steering the access point answers devices that know 5 GHz late or not at all at 2.4 GHz. A free channel is there already, so no second access point is needed.'] }; },
  forged: rng => { const h = rng.int(9, 16), m = rng.int(5, 45); return { who: 'CAMERA', where: 'side entrance', says: 'Since yesterday evening the picture has disappeared again and again.', sig: -rng.int(54, 61), noise: -rng.int(92, 95), ch: rng.pick(CALM), air: [rng.int(4, 9), rng.int(8, 20)], again: rng.int(2, 6), also: 'our AP-7 on another channel, −78 dBm', log: `camera: told to disconnect at ${clock(h, m, 11)}, ${clock(h, m, 42)}, ${clock(h, m + 1, 13)}. Access point: sent no such message today`, why: ['The camera was told to leave, but the access point never said so. Someone else sends these messages in its name.', 'With protected management frames (802.11w, always on in WPA3) the camera ignores a message that is not really from its access point.'] }; },
};
const SITES = ['The hospital', 'The city library', 'The harbor office', 'The tram depot', 'The waterworks'];
const low = c => c.sig - c.noise < ENOUGH;

const complaints = {
  id: 'wifi-complaints', title: 'Five devices, five complaints', on: ['chan', 'wint', 'wsig', 'cover', 'disas', 'roam'], minutes: 10, exam: true,
  make(rng) {
    const site = rng.pick(SITES), n = rng.int(1, 3), nums = rng.some(Array.from({ length: 60 }, (_, i) => i + 11), 5);
    const ids = rng.shuffle([...rng.some(WEAK, n), ...rng.some(Object.keys(CASES).filter(k => !WEAK.includes(k)), 5 - n)]);
    return { site, clients: ids.map((id, i) => { const c = CASES[id](rng); return { id, ...c, who: `${c.who}-${nums[i]}`, ap: id === 'sticky' ? 'AP-4' : `AP-${rng.int(2, 3)}` }; }) };
  },
  brief: d => [`${d.site} has collected five complaints about its Wi-Fi. Someone stood beside each device with a survey tool and wrote down what it showed. No two complaints have the same cause.`, 'Choose the cause of each and the one measure that removes it. Then find the devices that hear too badly: the **SNR** is the distance from the noise up to the signal.'],
  shows: d => d.clients.map((c, i) => ({
    title: `${i + 1}. ${c.who}, ${c.where}`,
    body: [`"${c.says}"`, { table: { cols: ['Survey', 'Result'], rows: [
      ['Connected to', `${c.ap}, channel ${c.ch}, ${c.ch < 15 ? '2.4' : '5'} GHz`], ['Signal and noise', `${minus(c.sig)} dBm and ${minus(c.noise)} dBm`], ['Channel', `${c.air[0]} clients, ${c.air[1]}% busy, ${c.again}% of frames sent again`], ['Also heard', c.also], ['Log', c.log],
    ] } }],
  })),
  form: d => [
    { grid: { cols: ['Device', 'Cause', 'What helps'], rows: d.clients.map(c => [c.who, { key: `why-${c.id}`, pick: Object.values(CAUSE).sort() }, { key: `fix-${c.id}`, pick: Object.values(HELP).sort() }]) } },
    { key: 'low', label: `Which devices have an SNR below ${ENOUGH} dB?`, many: d.clients.map(c => c.who) },
  ],
  key: d => ({ ...Object.fromEntries(d.clients.flatMap(c => [[`why-${c.id}`, CAUSE[c.id]], [`fix-${c.id}`, HELP[c.id]]])), low: d.clients.filter(low).map(c => c.who) }),
  why: d => ({ ...Object.fromEntries(d.clients.flatMap(c => [[`why-${c.id}`, c.why[0]], [`fix-${c.id}`, c.why[1]]])), low: `Signal minus noise. ${d.clients.map(c => `${c.who}: ${c.sig - c.noise} dB`).join('. ')}.` }),
};

export default [slow, complaints];
