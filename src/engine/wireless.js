// Local model of the controller-managed lobby cell. It describes an indoor
// link budget and a shared channel, not a full PHY or security exchange.
// The district and the practice lab each use one cell. All powers are dBm.
export const LOBBY_AP = { x: 8, z: 6.2, height: 4.05 };
export const KIOSK = { x: 9.2, z: 7.6 };
export const SURVEY = [
  { id: 'WALL', name: 'Service wall', x: 9.4, z: 0 },
  { id: 'DISPATCH-01', name: 'Dispatch desk', x: 0, z: -3.5 },
];
export const STREET = { x: 18, z: 9, outside: true };
export const RADIO_CHANNELS = [1, 3, 6, 9, 11, 36, 40, 44, 48];
export const WIDTHS = [20, 40, 80];
export const TX_POWER = [6, 10, 14, 18, 22];
export const NETWORKS = ['HMN-Guest', 'HMN-Setup', 'HMN-Retired'];
export const MODES = ['WPA2', 'WPA3', 'WPA2/WPA3'];

const clip = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
export const band = ch => ch <= 11 ? '2.4' : '5';

// A 40 MHz block in 2.4 uses a secondary channel four channel numbers
// away. The training controller chooses above where possible, below otherwise.
// In 5 GHz the four approved 20 MHz channels form two fixed pairs.
export function block({ channel: ch, width }) {
  const low = ch <= 11;
  if (low && width > 40) return null;
  const center = low ? 2407 + 5 * ch : 5000 + 5 * ch;
  const mid = width === 20 ? center : low ? center + (ch <= 7 ? 10 : -10) :
    width === 80 ? 5210 : ch < 44 ? 5190 : 5230;
  return { low: mid - width / 2, high: mid + width / 2, center: mid };
}

export function airtime(c, nearby) {
  const b = block(c);
  if (!b) return { busy: 100, adjacent: 0, competing: 0 };
  let adjacent = 0, competing = 0;
  for (const radio of nearby) {
    const other = block(radio);
    const span = Math.min(b.high, other.high) - Math.max(b.low, other.low);
    if (span <= 0) continue;
    if (c.channel === radio.channel && c.width === radio.width) competing += radio.busy;
    else adjacent += radio.busy * Math.min(1, span / Math.min(c.width, radio.width));
  }
  // Neighbor utilization is an estimate of unavailable airtime. Adjacent
  // overlap also adds retries. Neither is added to received signal strength.
  return { busy: clip(Math.round(10 + competing + adjacent), 0, 99),
    adjacent: Math.round(adjacent), competing: Math.round(competing) };
}

export function signalAt(c, pos) {
  const dist = Math.hypot(pos.x - LOBBY_AP.x, pos.z - LOBBY_AP.z, LOBBY_AP.height - 1.4);
  const glass = pos.x < 4 || pos.z < 4.6;
  const extra = pos.outside ? 21 : (glass ? 5 : 0) + (pos.x > 12 ? 11 : 0);
  const loss = (c.channel <= 11 ? 40 : 46) + 25 * Math.log10(dist) + extra;
  const down = Math.round(c.power - loss), up = Math.round(14 - loss);
  return { down, up, worst: Math.min(down, up), loss: Math.round(loss), distance: Math.round(dist * 10) / 10 };
}

export function radioLink(cell, pos = KIOSK) {
  const c = cell.config, rf = signalAt(c, pos), air = airtime(c, cell.nearby);
  const reason = c.ssid !== (cell.profile || NETWORKS[0]) ? 'Saved network not advertised' :
    c.mode === 'WPA3' ? 'No security mode in common' :
    !block(c) ? 'Channel width unavailable on this band' :
    cell.legacy && c.channel > 11 ? 'Client restricted to 2.4 GHz' :
    rf.worst < -82 ? 'Signal below receiver floor' : '';
  const up = !reason;
  const weak = clip((-67 - rf.worst) / 15, 0, 1);
  const loss = !up ? 1 : clip((air.busy - 48) / 350, 0, .2) + air.adjacent / 1200 + weak * .3;
  // Reference one-stream short guard interval PHY rates. Estimated payload
  // excludes management overhead, competing traffic and retransmissions.
  const phy = !up ? 0 : (c.channel <= 11 ? { 20: 72.2, 40: 150 } : { 20: 86.7, 40: 200, 80: 433.3 })[c.width];
  const effective = Math.round(phy * .65 * (1 - air.busy / 100) * (1 - weak * .6) * (1 - loss));
  return { up, reason, rf, air, phy, effective, loss, delay: Math.round(air.busy ** 2 / 160), jitter: Math.round(air.busy ** 2 / 320) };
}

export function evaluateRadio(cell) {
  const link = radioLink(cell), edge = signalAt(cell.config, STREET);
  const checkpoints = SURVEY.map(p => signalAt(cell.config, p));
  return {
    link, edge, checkpoints,
    identity: link.up && cell.config.mode === 'WPA2/WPA3',
    capacity: link.up && link.effective >= cell.minimum && link.air.busy <= 35,
    coverage: !cell.walk || (edge.down <= -77 && checkpoints.every(r => r.worst >= -67)),
  };
}

export function surveyStop(pos) {
  return SURVEY.find(p => Math.hypot(p.x - pos.x, p.z - pos.z) <= 1.6);
}
