// IPv4 questions made from a seed (objective 1.7). The wrong options are what the usual mistakes lead to: a prefix one
// off, the network address taken for the first host, the next network taken for the broadcast. Every explanation uses
// the same method the manual page teaches: 256 minus the last mask octet gives the size of the blocks.
import { parseIp, fmtIp, fmtMask, networkOf, broadcastOf, isHostAddress } from '../engine/ipv4.js';
import { CLASSES } from './facts.js';

const NTH = ['first', 'second', 'third', 'fourth'];
const fmt = n => n.toLocaleString('en-US');

/** Where the network ends inside the address: which octet, the block size there, and the block the address is in. */
export function block(ip, len) {
  const i = Math.floor((len - 1) / 8);
  const size = 2 ** ((i + 1) * 8 - len);
  const v = (ip >>> (24 - 8 * i)) & 255;
  const start = Math.floor(v / size) * size;
  return { i, size, v, start, end: start + size - 1 };
}
/** The way to the answer in one or two sentences. */
export function method(ip, len) {
  const b = block(ip, len);
  if (b.size === 1) return `/${len} ends exactly after the ${NTH[b.i]} octet: everything up to there is the network portion, and the rest is the host portion.`;
  return `/${len} is ${fmtMask(len)}, and 256 \u2212 ${256 - b.size} = ${b.size}: networks start at multiples of ${b.size}${b.i < 3 ? ` in the ${NTH[b.i]} octet` : ''}. ${b.v} is in the block from ${b.start} to ${b.end}.`;
}

const LENS = [25, 26, 26, 27, 27, 27, 28, 28, 29, 29, 30, 24, 23, 22, 22, 21, 20, 20, 19, 18];
/** An address inside a private network of the given prefix length, never its network or broadcast address. */
function host(rng, len) {
  for (;;) {
    const ip = parseIp([rng.pick([`10.${rng.int(1, 250)}`, `172.${rng.int(16, 31)}`, '192.168']), rng.int(1, 254), rng.int(1, 254)].join('.'));
    if (isHostAddress(ip, len) && isHostAddress(ip, Math.min(30, len + 1))) return ip;
  }
}

const VALUES = {
  network: { of: (ip, l) => networkOf(ip, l), is: 'the network address' },
  broadcast: { of: (ip, l) => broadcastOf(ip, l), is: 'the broadcast address' },
  first: { of: (ip, l) => networkOf(ip, l) + 1, is: 'the first usable host address' },
  last: { of: (ip, l) => broadcastOf(ip, l) - 1, is: 'the last usable host address' },
};

function limits(rng) {
  const len = rng.pick(LENS), ip = host(rng, len);
  const what = rng.pick(['network', 'network', 'broadcast', 'broadcast', 'first', 'last']);
  const right = VALUES[what].of(ip, len) >>> 0;
  const q = ask => `A host has the IP address ${fmtIp(ip)}/${len}. ${ask} is ${VALUES[what].is} of its subnet?`;
  const why = `${method(ip, len)} The network address is ${fmtIp(networkOf(ip, len))}, the broadcast address is ${fmtIp(broadcastOf(ip, len))}, and the hosts are in between.`;
  if (rng.chance(0.35)) return { q: q('What'), type: [fmtIp(right)], hint: 'four numbers with dots', why };
  const used = new Set([right]);
  const take = (n, reason) => { n >>>= 0; if (used.has(n)) return []; used.add(n); return [[fmtIp(n), reason]]; };
  const inside = rng.shuffle([...Object.keys(VALUES).filter(k => k !== what).map(k => [VALUES[k].of(ip, len), `That is ${VALUES[k].is} of this subnet.`]), [broadcastOf(ip, len) + 1, 'That is where the next network begins.']]);
  const slips = rng.shuffle([...(len < 30 ? [len + 1] : []), len - 1, ...(len > 25 ? [24] : [])]) // a /31 has neither a network address nor a broadcast to take for one
    .map(l => [VALUES[what].of(ip, l), `That would be right for /${l}, but the prefix is /${len}.`]);
  const x = [];
  for (const [n, reason] of [slips[0], inside[0], slips[1], inside[1], inside[2], inside[3]]) if (x.length < 3) x.push(...take(n, reason));
  return { q: q('Which of the following'), a: fmtIp(right), x, why };
}

function hosts(rng) {
  const len = rng.pick([22, 23, 24, 25, 26, 27, 28, 29, 30]);
  const all = 2 ** (32 - len), n = all - 2;
  const shown = rng.chance(0.5) ? `the prefix /${len}` : `the subnet mask ${fmtMask(len)}`;
  return {
    q: `How many usable host addresses does a network with ${shown} have?`, a: fmt(n),
    x: rng.near(n, [
      [all, 'Two of these are not usable: the network address and the broadcast address.'], [all - 1, 'Two addresses are not usable, not one: the network address and the broadcast address.'],
      [all - 3, 'Only two addresses are subtracted. The default gateway needs one as well, but it is a host like the others.'],
      ...[[-1, 'twice the size'], [1, 'half the size'], [2, 'a quarter of the size'], [-2, 'four times the size']].filter(([d]) => len + d <= 30).map(([d, size]) => [2 ** (32 - len - d) - 2, `That is a /${len + d}, ${size}.`]),
    ], fmt),
    why: `/${len} leaves ${32 - len} bits for the host portion, and 2 to the power of ${32 - len} is ${fmt(all)}. Without the network address and the broadcast address, ${fmt(n)} are usable.`,
  };
}

function fit(rng) {
  const len = rng.pick([22, 23, 24, 25, 26, 26, 27, 27, 28, 29]);
  const room = l => 2 ** (32 - l) - 2;
  // half of the time right at the edge, where forgetting the gateway or the two special addresses costs the answer
  const need = rng.chance(0.5) ? rng.int(room(len + 1) + 1, room(len + 1) + 2) : rng.int(room(len + 1) + 3, room(len));
  const what = rng.pick(['cameras', 'phones', 'sensors', 'laptops', 'card readers']);
  return {
    q: `A new subnet must accommodate ${fmt(need - 1)} ${what} and their default gateway, and waste as few addresses as possible. Which of the following prefixes meets the requirements?`, a: `/${len}`,
    x: rng.near(len, [
      [len + 1, `It has room for ${fmt(room(len + 1))}, and ${fmt(need)} are needed: the gateway counts too.`], [len - 1, `It is large enough, but half of its ${fmt(room(len - 1))} addresses would be sufficient.`],
      [len - 2, `It is large enough, but a quarter of its ${fmt(room(len - 2))} addresses would be sufficient.`],
      ...[len + 2, len + 3].filter(l => l < 32).map(l => [l, l > 30 ? 'That leaves two addresses, enough only for a link between two routers.' : `It has room for only ${fmt(room(l))}.`]),
    ], l => `/${l}`),
    why: `${fmt(need)} addresses are needed. /${len + 1} offers ${fmt(room(len + 1))}, /${len} offers ${fmt(room(len))}.`,
  };
}

function mask(rng) {
  const len = rng.pick([12, 18, 19, 20, 21, 22, 23, 25, 26, 27, 28, 29, 30]);
  const i = Math.floor((len - 1) / 8), size = 2 ** ((i + 1) * 8 - len);
  const others = rng.some([len - 1, len + 1, len - 2, len + 2, len + 8 <= 30 ? len + 8 : len - 8].filter(l => l > 8 && l < 31 && l !== len), 3);
  const why = `${i * 8} bits fill ${i === 1 ? 'the first octet' : `the first ${['', '', 'two', 'three'][i]} octets`} with 255. ${len - i * 8} more ${len - i * 8 === 1 ? 'bit makes' : 'bits make'} ${256 - size} in the ${NTH[i]}.`;
  if (rng.chance(0.5)) return { q: `Which of the following subnet masks corresponds to the prefix /${len}?`, a: fmtMask(len), x: others.map(l => [fmtMask(l), `That is /${l}.`]), why };
  return { q: `Which of the following is the CIDR notation for the subnet mask ${fmtMask(len)}?`, a: `/${len}`, x: others.map(l => [`/${l}`, `/${l} is ${fmtMask(l)}.`]), why };
}

function neighbors(rng) {
  const len = rng.pick([20, 21, 22, 23, 25, 26, 26, 27, 27, 28, 28, 29]);
  const ip = host(rng, len);
  const net = networkOf(ip, len), size = 2 ** (32 - len);
  const inNet = () => { for (;;) { const n = (net + rng.int(1, size - 2)) >>> 0; if (n !== ip) return n; } };
  const right = inNet();
  const outside = [net - rng.int(2, Math.min(size - 1, 200)), net + size + rng.int(1, Math.min(size - 2, 200)), net + size * 2 + rng.int(1, Math.min(size - 2, 200)), net - size - rng.int(2, Math.min(size - 1, 200))].map(n => n >>> 0);
  const [first, last] = [fmtIp(net + 1), fmtIp(net + size - 2)];
  return {
    q: `A workstation has the IP address ${fmtIp(ip)}/${len}. Which of the following addresses can it reach directly, without its default gateway?`, a: fmtIp(right),
    x: rng.some(outside, 3).map(n => [fmtIp(n), `It is ${n < net ? 'before the start' : 'after the end'} of this subnet, so the packet goes to the default gateway.`]),
    why: `${method(ip, len)} The usable addresses of this subnet go from ${first} to ${last}.`,
  };
}

function cut(rng) {
  const from = rng.pick([16, 20, 22, 23, 24, 24, 24]);
  const bits = rng.int(from === 24 ? 1 : 2, from === 24 ? 5 : 4);
  const to = from + bits, n = 2 ** bits;
  const base = networkOf(host(rng, from), from);
  if (rng.chance(0.5)) {
    return {
      q: `A network administrator divides ${fmtIp(base)}/${from} into subnets with the prefix /${to}. How many subnets does this create?`, a: fmt(n),
      x: rng.near(n, [
        [n * 2, `That would take /${to + 1}.`], [n / 2, n === 2 ? 'Then nothing would have been divided.' : `That would be the result of /${to - 1}.`], [2 ** (32 - to), `That is the number of addresses in one /${to}.`], [n * 4, `That would take /${to + 2}.`],
        [bits, `This is how many bits are borrowed. Each of them doubles the number of subnets.`], [n - 2, 'Nothing is subtracted here. That is done only when you count the usable host addresses of a subnet.'],
      ], fmt),
      why: `From /${from} to /${to}, ${bits} ${bits === 1 ? 'bit is' : 'bits are'} borrowed, and every borrowed bit doubles the number of subnets: ${bits > 1 ? `${Array.from({ length: bits }, () => 2).join(' x ')} = ` : ''}${n}.`,
    };
  }
  const k = rng.int(2, Math.min(n, 5)), step = 2 ** (32 - to);
  const at = j => `${fmtIp(base + (j - 1) * step)}/${to}`;
  const nth = ['', 'first', 'second', 'third', 'fourth', 'fifth'];
  return {
    q: `A network administrator divides ${fmtIp(base)}/${from} into /${to} subnets. Which of the following is the ${nth[k]} subnet?`, a: at(k),
    x: rng.near(k, [
      [k - 1, k === 2 ? 'That is the first. It begins where the original network begins.' : 'That is the one before it.'], [k + 1, `Counting starts with ${at(1)}, so this is one too far.`], ...(k > 2 ? [[1, 'That is the first. It begins where the original network begins.']] : []),
      [2 * k - 1, `The step is ${fmt(step)} addresses here, not ${fmt(step * 2)}.`], [k + 2, k + 2 > n ? `It is outside ${fmtIp(base)}/${from}.` : 'That is two too far.'], [k + 3, k + 3 > n ? `It is outside ${fmtIp(base)}/${from}.` : 'That is three too far.'],
    ], at),
    why: `Each /${to} has ${fmt(step)} addresses. ${n === 2 ? `The two subnets are ${at(1)} and ${at(2)}` : `The first three subnets are ${at(1)}, ${at(2)} and ${at(3)}`}.`,
  };
}

function summary(rng) {
  const bits = rng.pick([1, 2, 2, 3]), n = 2 ** bits;
  const third = rng.int(1, Math.floor(255 / n) - 1) * n;
  const base = rng.pick([`10.${rng.int(1, 250)}`, `172.${rng.int(16, 31)}`, '192.168']);
  const list = Array.from({ length: n }, (_, i) => `${base}.${third + i}.0/24`);
  const len = 24 - bits;
  const wide = networkOf(parseIp(`${base}.${third}.0`), len - 1), words = { 2: 'two', 4: 'four', 8: 'eight' };
  return {
    q: `${n === 2 ? 'Two' : n === 4 ? 'Four' : 'Eight'} contiguous networks are in use at a branch office: ${n === 8 ? `${list[0]}, ${list[1]} and so on up to ${list[7]}` : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`}. Which of the following summary routes covers ${n === 2 ? 'both' : 'all'} of them and no others?`,
    a: `${base}.${third}.0/${len}`,
    x: rng.around([
      [`${base}.0.0/16`, `It covers all 256 networks that start with ${base}.`], [`${fmtIp(wide)}/${len - 1}`, 'It covers twice as many networks, including some that belong to others.'], [`${base}.${third - n}.0/${len}`, `It has the right size, but it covers the ${words[n]} networks before these.`],
    ], [
      [`${base}.${third + n}.0/${len}`, `It has the right size, but it covers the ${words[n]} networks after these.`], [`${base}.${third}.0/24`, `That is only the first of the ${words[n]}.`],
      [`${base}.${third + n / 2}.0/${len + 1}`, n === 2 ? 'That is only the second of the two.' : `It starts too late: ${list[0]} is missing.`], ...(n > 2 ? [[`${base}.${third}.0/${len + 1}`, `It ends after ${base}.${third + n / 2 - 1}.255.`]] : []),
    ]),
    why: `${n} networks take ${bits} ${bits === 1 ? 'bit' : 'bits'}, so the prefix is ${bits} shorter: /24 becomes /${len}. This works because ${third} is a multiple of ${n}.`,
  };
}

const classOf = id => CLASSES.find(c => c.id === id);
function klass(rng, id) {
  const c = classOf(id);
  const n = rng.pick([c.from === 1 ? 2 : c.from, c.to === 255 ? 254 : c.to, rng.int(c.from + 1, c.to - 1)]);
  const ip = [n === 10 ? 11 : n, rng.int(1, 254), rng.int(1, 254), rng.int(1, 254)];
  return {
    q: `In classful addressing, to which of the following classes does ${ip.join('.')} belong?`, a: `Class ${id}`,
    x: rng.some(CLASSES.filter(k => k.id !== id), 3).map(k => [`Class ${k.id}`, `Its first octet goes from ${k.from} to ${k.to}.`]),
    why: `The first octet decides. ${c.from} to ${c.to} is class ${id}: ${c.prefix ? `${c.note}, /${c.prefix} by default` : c.note}.`,
  };
}

// the first two octets of addresses that look alike
const KIND = {
  private: { a: 'Private', make: rng => rng.pick([`10.${rng.int(0, 255)}`, `172.${rng.pick([16, 20, 24, 31, rng.int(16, 31)])}`, '192.168']), why: 'The private ranges are 10.0.0.0/8, 172.16.0.0/12 (172.16 to 172.31) and 192.168.0.0/16. Internet routers have no route to them.' },
  public: { a: 'Public', make: rng => rng.pick([`172.${rng.pick([15, 32, 33, 48])}`, `192.${rng.pick([167, 169, 170])}`, `11.${rng.int(0, 255)}`, `9.${rng.int(0, 255)}`, `169.${rng.pick([253, 255])}`, `126.${rng.int(1, 200)}`]), why: 'It is close to a special range, but outside it. The ranges to remember are 10.x, 172.16 to 172.31, 192.168.x, 127.x and 169.254.x.' },
  apipa: { a: 'Link-local (APIPA)', make: () => '169.254', why: '169.254.0.0/16: the device requested an address by DHCP, got no response, and assigned itself one.' },
  loopback: { a: 'Loopback', make: rng => `127.${rng.pick([0, 0, rng.int(1, 255)])}`, why: 'The whole range 127.0.0.0/8 means "this device". Such packets never leave it.' },
  multicast: { a: 'Multicast', make: rng => `${rng.pick([224, 239, rng.int(225, 238)])}.${rng.int(0, 255)}`, why: '224 to 239 (class D) are groups. No single device has such an address as its own.' },
};
const NOT = { private: 'The private ranges are 10.x, 172.16 to 172.31, and 192.168.x.', public: 'It is in a special range that is never routed on the internet.', apipa: 'Those addresses all start with 169.254.', loopback: 'Those addresses all start with 127.', multicast: 'Those addresses start with 224 to 239.' };
function kind(rng, id) {
  const k = KIND[id];
  return {
    q: `Which of the following types of address is ${k.make(rng)}.${rng.int(1, 254)}.${rng.int(1, 254)}?`, a: k.a,
    x: rng.some(Object.keys(KIND).filter(o => o !== id && !(id === 'multicast' && o === 'public')), 3).map(o => [KIND[o].a, NOT[o]]), why: k.why,
  };
}

function whichPrivate(rng) {
  const tail = () => `${rng.int(1, 254)}.${rng.int(1, 254)}`;
  const isPrivate = rng.chance(0.5);
  const priv = rng.shuffle([`172.${rng.pick([16, 19, 28, 31])}.${tail()}`, `10.${tail()}.${rng.int(1, 254)}`, `192.168.${tail()}`]);
  const pub = rng.shuffle([`172.${rng.pick([32, 33, 40])}.${tail()}`, `172.${rng.pick([12, 14, 15])}.${tail()}`, `192.${rng.pick([167, 169])}.${tail()}`, `11.${tail()}.${rng.int(1, 254)}`]);
  return isPrivate
    ? { q: 'Which of the following is a private IP address?', a: priv[0], x: pub.slice(0, 3).map(a => [a, a.startsWith('172') ? 'Of the addresses that start with 172, only 172.16 to 172.31 are private.' : a.startsWith('192') ? 'Of the addresses that start with 192, only 192.168 is private.' : 'Addresses that start with 10 are private. This one starts with 11.']), why: KIND.private.why }
    : { q: 'Which of the following IP addresses is globally routable?', a: pub[0], x: priv.map(a => [a, a.startsWith('172') ? 'It is between 172.16 and 172.31, so it is private.' : a.startsWith('192') ? 'All addresses that start with 192.168 are private.' : 'All addresses that start with 10 are private.']), why: KIND.public.why };
}

/** For `drills` of objective 1.7. */
export const IPV4_DRILLS = [
  { id: 'limits', on: ['subnet'], lv: 2, make: limits },
  { id: 'hosts', on: ['subnet'], lv: 2, make: hosts },
  { id: 'fit', on: ['subnet', 'vlsm'], lv: 2, make: fit },
  { id: 'mask', on: ['cidr'], lv: 2, make: mask },
  { id: 'neighbors', on: ['subnet'], lv: 2, make: neighbors },
  { id: 'cut', on: ['subnet', 'vlsm'], lv: 2, make: cut },
  { id: 'summary', on: ['cidr'], lv: 3, make: summary },
  { id: 'class', lv: 1, each: { A: ['abc'], B: ['abc'], C: ['abc'], D: ['d'], E: ['e'] }, make: klass },
  { id: 'kind', lv: 1, each: { private: ['pubpriv', 'rfc1918'], public: ['pubpriv'], apipa: ['apipa'], loopback: ['loop'], multicast: ['d'] }, make: kind },
  { id: 'private', on: ['rfc1918', 'pubpriv'], lv: 1, make: whichPrivate },
];
