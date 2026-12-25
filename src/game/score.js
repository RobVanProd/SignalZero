// The sound of the city, as data. Every district is one voice of a chord (Dmaj6/9 over D2). It hums while the
// services it depends on work, wavers when they are degraded and falls silent when they fail, so an outage can be
// heard. Pure (no Web Audio here); src/game/audio.js plays it. The notes themselves are in src/brand/halden.js.
import { DISTRICTS, DISTRICT_IDS } from '../brand/halden.js';

const D2 = 73.416;
export const pitch = semitones => D2 * 2 ** (semitones / 12);

/** One entry per district: { id, freq, level 0..1, waver }. Higher voices are quieter, so the chord stays a hum. */
export function cityChord(states) {
  return DISTRICT_IDS.map(id => {
    const n = DISTRICTS[id].note;
    const s = states[id];
    return { id, freq: pitch(n), level: s === 'ok' ? 1 / (1 + n / 14) : s === 'degraded' ? 0.6 / (1 + n / 14) : 0, waver: s === 'degraded' };
  });
}

/** The name as a sound: two taps (the two strokes), then the line closes on the root and its fifth. */
export const SIGNATURE = { taps: [0, 0.13], tone: 0.3, notes: [12, 19, 24] };
