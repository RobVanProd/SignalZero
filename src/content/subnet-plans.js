// Two conventional multi-access IPv4 LANs inside a delegated /24.
// Endpoints, gateway, network and broadcast each consume an address.
// Do not apply this calculation to /31 point-to-point or /32 host routes.
import { parseIp as ip, fmtIp, networkOf, broadcastOf, hostRange, fmtMask } from '../engine/ipv4.js';

function plan(name, record, parent, offset, desks, servers) {
  const make = (start, count) => {
    const len = 32 - Math.ceil(Math.log2(count + 3));
    const net = ip(parent + '.' + start);
    if (networkOf(net, len) !== net || len < 25 || len > 29) throw new Error('Bad address plan for ' + name);
    const { first, last } = hostRange(net, len);
    return { count, net: fmtIp(net), len, start, first: fmtIp(first), last: fmtIp(last), end: (last + 1) % 256 };
  };
  const lan = make(offset, desks);
  const far = make(lan.end + 1, servers);
  return { name, record, parent, lan, far, offset,
    'PC-A': parent + '.' + (offset + 2), 'PC-B': lan.last,
    'R1-lan': lan.first, 'R1-far': far.first, SRV: far.last };
}

export const SUBNET_BENCHES = {
  N0: plan('Elm Street', 'elm', '192.168.86', 0, 50, 20),
  N1: plan('Old Town', 'town', '172.19.12', 64, 24, 9),
  N2: plan('Depot', 'depot', '10.44.5', 128, 30, 12),
  N3: plan('Stone Pier', 'pier', '172.18.77', 32, 25, 5),
  N4: plan('Waterworks', 'pumps', '192.168.39', 0, 90, 30),
  N5: plan('Library', 'books', '10.51.119', 192, 29, 13),
  N6: plan('Station Road', 'road', '10.101.16', 64, 61, 14),
  N7: plan('Foundry', 'metal', '172.25.4', 128, 13, 5),
};

export const SUBNET_SITES = Object.keys(SUBNET_BENCHES).slice(2);
export const SUBNET_FAULTS = {
  'desk-mask': 'the desk prefix on R1 was too long',
  'server-mask': 'the server prefix on R1 was too long',
  'desk-gateway': 'R1 used the wrong gateway address for the desks',
  'server-gateway': 'R1 used the wrong gateway address for the servers',
};

export function subnetKit(eng, v, fault) {
  const near = eng.s.devices.R1.ports['Gi0/0'], far = eng.s.devices.R1.ports['Gi0/1'];
  if (fault === 'new') near.ip = far.ip = null;
  if (fault === 'desk-mask') near.ip.len++;
  if (fault === 'server-mask') far.ip.len++;
  // Leave the gateway address empty, without creating a duplicate IP.
  if (fault === 'desk-gateway') near.ip.addr = ip(v.lan.net) + 3;
  if (fault === 'server-gateway') far.ip.addr = ip(v.far.net) + 2;
}

export function networkRow(v, key) {
  const { start, len, end } = v[key];
  return { start, len, last: end - 1, end };
}

export function allocation(v, key) {
  const b = v[key];
  return b.net + '/' + b.len + ' (' + fmtMask(b.len) + '), gateway ' + b.first +
    ', last host .' + (b.end - 1) + ', broadcast .' + b.end;
}

export const SUBNET_LABEL = { lan: 'Desks', far: 'Servers' };
export const SUBNET_FIELDS = { start: 'Network', len: 'Prefix /', last: 'Last host', end: 'Broadcast' };

export function readOctet(text) {
  return /^(0|[1-9]\d{0,2})$/.test(String(text).trim()) && +text <= 255 ? +text : null;
}

// Validate in the same order a technician would plan. Keep one actionable
// failure at a time. A larger fitting block can still waste a reserved range.
export function assessAllocation(v, draft, count = 2) {
  for (const key of ['lan','far'].slice(0,count)) {
    const bad = (field, reason) => ({ ok: false, key, field, reason: SUBNET_LABEL[key] + ' · ' + reason });
    const b = v[key], input = draft?.[key] || {}, row = {};
    for (const field of Object.keys(SUBNET_FIELDS)) {
      row[field] = readOctet(input[field]);
      if (row[field] == null) return bad(field,'Enter ' + SUBNET_FIELDS[field].toLowerCase() + ' as a whole number from 0 to 255. Use the final octet only.');
    }
    const { start, len, last, end } = row;
    if (len < 24 || len > 30) return bad('len','Choose a prefix from /24 through /30. These LANs need ordinary host and broadcast addresses.');
    const size = 2 ** (32 - len), need = b.count + 1;
    if (size - 2 < need) return bad('len','/' + len + ' has ' + (size - 2) + ' usable addresses. Count ' + b.count + ' endpoints and one gateway. Try more host bits.');
    if (size / 2 - 2 >= need) return bad('len','That block has room to spare. Try a longer prefix until the next smaller block would be too tight.');
    if (start % size) return bad('start','A ' + size + '-address block must begin on a multiple of ' + size + '. Clear the host bits.');
    if (start < v.offset) return bad('start','Addresses below .' + v.offset + ' already belong to another site.');
    if (key === 'far' && start <= v.lan.end) return bad('start','That overlaps the desks. Give each router port a separate network.');
    if (start !== b.start) return bad('start','Use the first free boundary. Leave no gap between the two allocations.');
    const broadcast = broadcastOf(start,len);
    if (end !== broadcast) return bad('end','Add the block size to the network and subtract one. The next network begins one address later.');
    if (last !== end - 1) return bad('last','Leave the final address for broadcast. The previous address is the highest usable host.');
  }
  return { ok: true };
}
