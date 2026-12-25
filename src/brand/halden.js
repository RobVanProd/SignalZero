// Halden: the city, its seven districts, and the words the game uses for itself. Pure data (no DOM, no three.js),
// shared by the skyline outside the window, the skyline strip in the interface, the sound of the city and the docs.

export const PLACE = {
  city: 'Halden',
  org: 'Halden Municipal Networks',
  room: 'Network Operations · District 04',
  shift: 'Night shift',
};

/**
 * Districts from west to east. Each one is lit by the services it depends on (`district` in the flow definitions).
 *   x, z   where its landmark stands (metres, north is -z), chosen so all seven are visible from the start of a shift
 *   sign   the neon on its landmark; place is the same name in a sentence
 *   note   semitones above D2: its voice in the city chord (see src/game/score.js)
 */
export const DISTRICTS = {
  data: { label: 'Data', sign: 'DATA QUAY', place: 'Data Quay', x: -232, z: -322, note: 0 },
  clinic: { label: 'Clinic', sign: 'CITY CLINIC', place: 'City Clinic', x: -138, z: -318, note: 7 },
  ward: { label: 'Ward', sign: 'WARD B', place: 'Ward B', x: -52, z: -330, note: 14 },
  public: { label: 'Public', sign: 'CENTRAL', place: 'Central Station', x: 40, z: -320, note: 19 },
  security: { label: 'Security', sign: 'WATCH', place: 'The Watch', x: 126, z: -326, note: 21 },
  voice: { label: 'Voice', sign: 'DISPATCH', place: 'The dispatch tower', x: 206, z: -334, note: 26 },
  branch: { label: 'Branch', sign: 'BRANCH', place: 'The branch clinic', x: 372, z: -600, note: 28 },
};
export const DISTRICT_IDS = Object.keys(DISTRICTS);

/** State of every district, worst service first: 'ok' | 'degraded' | 'down' | 'unknown' (nothing monitored there yet). */
export function districtStates(st) {
  const rank = { ok: 0, degraded: 1, down: 2 };
  const out = Object.fromEntries(DISTRICT_IDS.map(k => [k, 'unknown']));
  for (const f of st.flows) {
    const s = st.flowState[f.id];
    if (!s || !(f.district in out)) continue;
    const v = !s.ok ? 'down' : s.degraded ? 'degraded' : 'ok';
    if (out[f.district] === 'unknown' || rank[v] > rank[out[f.district]]) out[f.district] = v;
  }
  return out;
}

/** Share of a district's windows that are lit in each state. */
export const LIT = { ok: 1, degraded: 0.55, down: 0, unknown: 0 };

/** 0..1: how much of the city is lit. Every district counts, so the city fills up over the campaign. */
export function cityGlow(states) {
  return DISTRICT_IDS.reduce((a, k) => a + LIT[states[k] || 'unknown'], 0) / DISTRICT_IDS.length;
}

/**
 * The operations room itself. Its ceiling fixtures are PoE luminaires on the clinic switch, managed across the
 * EDGE-RTR uplink: no uplink means emergency lighting, a switching loop browns them out.
 */
export function roomPower(eng) {
  if (eng.storms().size) return 'brownout';
  const up = Object.values(eng.s.links).some(l => {
    const ends = [l.a.dev, l.b.dev];
    return ends.includes('EDGE-RTR') && ends.includes('ACCESS-SW') && eng.linkStatus(l.id).up;
  });
  return up ? 'mains' : 'emergency';
}
export const ROOM_LEVEL = { mains: 1, brownout: 0.3, emergency: 0.08 };
