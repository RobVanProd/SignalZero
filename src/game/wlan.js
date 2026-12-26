// Controller state belongs to the simulated shift. Edits stay on the form
// until deployed. Link and service checks read only the active configuration.
import { NETWORKS, MODES, RADIO_CHANNELS, WIDTHS, TX_POWER, block, band, radioLink, surveyStop } from '../engine/wireless.js';

const start = { ssid: NETWORKS[0], mode: MODES[2], channel: 6, width: 20, power: 14 };
const busy = (name, channel, load) => ({ name, channel, width: 20, busy: load });
const neighbors = [busy('Ticketing', 1, 78), busy('Café', 11, 68)];
export const CHANNEL_PRESETS = [
  { legacy: true, minimum: 30, nearby: [], fault: { ssid: NETWORKS[1], mode: MODES[1] } },
  { legacy: true, minimum: 35, nearby: neighbors, fault: { channel: 1 } },
  { minimum: 100, nearby: [...neighbors, busy('Clinic imaging', 44, 76)], fault: { channel: 36, width: 80 } },
  { minimum: 100, nearby: [...neighbors, busy('Clinic imaging', 44, 76)], walk: true, fault: { channel: 36, width: 40, power: 6 } },
  { minimum: 100, nearby: [...neighbors, busy('Mobile clinic', 36, 74)], walk: true, fault: { channel: 36, width: 40 } },
];

export function lobbyCell(phase, override) {
  const { legacy = false, minimum, nearby, walk = false, fault } = CHANNEL_PRESETS[phase];
  const config = { ...start, ...(override || fault) };
  return { phase, config, draft: { ...config }, previous: null, revision: 0, legacy, walk, minimum, nearby, samples: {}, baseline: [] };
}

// Every ticket has the controller, including tickets with a healthy radio.
// The address plan determines which 20 MHz channel is clear on this shift.
export function shiftRadio(params) {
  const channels = [1, 6, 11];
  const [channel] = channels.splice(params.site % 3, 1);
  const cell = lobbyCell(1, { channel });
  cell.nearby = neighbors.map((r, i) => ({ ...r, channel: channels[i] }));
  return cell;
}

export const controlsFor = cell => [
  ['ssid', 'Network name (SSID)', cell.profile ? [cell.profile,...NETWORKS.slice(1)] : NETWORKS],
  ['mode', 'Personal security', MODES],
  ...(cell.phase >= 1 ? [
    ['channel', 'Primary channel', RADIO_CHANNELS.filter(ch => !cell.legacy || ch <= 11)],
    ['width', 'Channel width', cell.legacy ? WIDTHS.slice(0, 2) : WIDTHS],
  ] : []),
  ...(cell.walk ? [['power', 'AP transmit power', TX_POWER]] : []),
];
export function settingLabel(id, v) {
  if (id === 'channel') return v + '  ·  ' + band(v) + ' GHz';
  if (id === 'width') return v + ' MHz';
  if (id === 'power') return v + ' dBm';
  return v;
}

export const pendingRadio = cell => Object.keys(start).some(k => cell.draft[k] !== cell.config[k]);
function allowed(cell, config) {
  if (!config) return false;
  const options = controlsFor(cell);
  return Object.keys(start).every(k => {
    const field = options.find(([id]) => id === k);
    return field ? field[2].includes(config[k]) : config[k] === start[k];
  });
}

export function deployRadio(eng, config = eng.s.wlan.draft, actor = 'player') {
  const cell = eng.s.wlan;
  if (!allowed(cell, config) || !block(config)) return false;
  const changed = controlsFor(cell).filter(([key]) => config[key] !== cell.config[key]);
  if (!changed.length) return false;
  const details = changed.map(([key, label]) => label + ' ' + settingLabel(key, config[key])).join(', ');
  cell.previous = cell.config;
  cell.config = Object.fromEntries(Object.keys(start).map(k => [k, config[k]]));
  cell.draft = { ...cell.config };
  cell.revision++;
  cell.samples = {};
  eng.mutated('Lobby AP · ' + details, actor);
  eng.evaluateFlows({ record: false });
  return true;
}

export function sampleRadio(eng, pos) {
  const cell = eng.s.wlan, at = surveyStop(pos);
  if (!at || !cell?.walk || pendingRadio(cell)) return;
  const { up, rf } = radioLink(cell, pos);
  const ok = up && rf.worst >= -67;
  const event = eng.event({ type: 'wlan-sample', revision: cell.revision, at: at.id, ok,
    x: pos.x, z: pos.z, down: rf.down, up: rf.up });
  cell.samples[at.id] = event;
  return event;
}

export function restoreRadio(eng, spec, camp) {
  const saved = eng.s.wlan;
  const cell = lobbyCell(spec.phase);
  if (saved?.phase === cell.phase && allowed(cell, saved.config) && block(saved.config) &&
      Number.isSafeInteger(saved.revision) && saved.revision >= 0) {
    cell.config = saved.config;
    cell.revision = saved.revision;
    cell.previous = allowed(cell, saved.previous) && block(saved.previous) ? saved.previous : null;
    cell.draft = allowed(cell, saved.draft) ? saved.draft : { ...cell.config };
    for (const e of eng.s.events) {
      if (e.type === 'wlan-sample' && e.seq > camp.startEvent && e.revision === cell.revision && surveyStop(e)?.id === e.at) cell.samples[e.at] = e;
    }
  } else camp.okSince = null;
  cell.baseline = Array.isArray(saved?.baseline) ? saved.baseline : eng.s.flows.map(f => f.id);
  eng.s.wlan = cell;
  eng.changed();
  eng.ensure();
  eng.evaluateFlows({ record: false });
}
