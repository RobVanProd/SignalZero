// The network drawing: where every device sits on the map (M) and above the holographic table. One source for both.
// tests/unit/topology.test.js holds it to two rules: no two boxes touch, and no cable runs through a device that it
// does not belong to.

export const MAP = { w: 856, h: 560, box: [112, 40] };

/** Frames around the places. A frame is drawn once one of its devices is in service. `right`: caption on the right. */
export const ZONES = [
  { id: 'internet', label: 'INTERNET', x: 4, y: 4, w: 362, h: 283 },
  { id: 'branch', label: 'BRANCH CLINIC', x: 4, y: 396, w: 314, h: 152, right: true },
  { id: 'floor', label: 'FLOOR 04', x: 370, y: 4, w: 482, h: 352 },
  { id: 'sectorb', label: 'SECTOR B', x: 370, y: 376, w: 482, h: 180 },
];

export const PLACE = {
  BACKUP: [185, 48], PORTAL: [306, 48], INTERNET: [185, 120], RESOLVER: [64, 190], 'SIP-GW': [306, 190], 'ISP-PE': [185, 255],
  'ONCALL-WIFI': [64, 48], 'HOME-RTR': [64, 120], 'ONCALL-VPN': [430, 196],
  CARRIER: [326, 370], 'BRANCH-RTR': [72, 440], 'BRANCH-SW': [72, 512], 'BRANCH-PC': [236, 512],
  'EDGE-RTR': [430, 255], 'ACCESS-SW': [600, 255], 'DISPATCH-01': [556, 117], 'GUEST-AP': [430, 117], 'GUEST-KIOSK': [430, 48],
  'CORE-SRV': [690, 48], 'CLINIC-APP': [788, 115], 'CLINIC-OLD': [788, 185], 'CCTV-NVR': [788, 255], 'ROGUE-AP': [788, 324], 'LOBBY-RADIO': [467, 324],
  'DIST-SW-B': [600, 420], 'NURSE-STATION': [430, 420], 'DOOR-CTRL': [788, 420], 'VOIP-PHONE': [430, 520], 'STAFF-LAPTOP': [600, 520], CAMERAS: [788, 520],
};

/** What a device without an address of its own is called on the drawing. */
export const BOX_NOTE = { INTERNET: 'internet', CARRIER: 'carrier line', 'BRANCH-SW': 'switch', 'GUEST-AP': 'Wi-Fi AP' };

export const placeOf = d => PLACE[d.id] || [MAP.w / 2, MAP.h / 2];

/** The same drawing squeezed into the unit disc of the holographic table: [x, z], each -1..1. */
export function onTable(d) {
  const [x, y] = placeOf(d);
  const u = (x / MAP.w) * 2 - 1;
  const v = (y / MAP.h) * 2 - 1;
  return [u * Math.sqrt(1 - (v * v) / 2), v * Math.sqrt(1 - (u * u) / 2)];
}

/** Links with the offset (px, across the line) that keeps parallel cables apart. */
export function strands(links) {
  const pairs = new Map();
  for (const l of links) {
    const k = [l.a.dev, l.b.dev].sort().join('|');
    pairs.set(k, [...(pairs.get(k) || []), l]);
  }
  return [...pairs.values()].flatMap(ls => ls.map((l, i) => ({ l, off: (i - (ls.length - 1) / 2) * 12 * (l.a.dev < l.b.dev ? 1 : -1) })));
}
