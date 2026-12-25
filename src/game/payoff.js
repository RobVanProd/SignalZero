// What a win gives back to the city. Pure logic: which districts the incident had darkened, what is lit again, and the
// words for it. The sequence itself (camera, light, sound) is in app.js. It must never claim more than the network
// does: the first two incidents repair something no district depends on alone, so they show the room and the desk and
// say what is still dark.
import { DISTRICTS, DISTRICT_IDS } from '../brand/halden.js';
import { fmtDuration } from '../ui/dom.js';

const RANK = { unknown: 0, ok: 1, degraded: 2, down: 3 };

/** Remembers the worst state each district reached while an incident was open. */
export class Toll {
  constructor() { this.worst = {}; }
  reset() { this.worst = {}; }
  note(states) { for (const id of DISTRICT_IDS) if (RANK[states[id]] > (RANK[this.worst[id]] ?? -1)) this.worst[id] = states[id]; }
}

const list = xs => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

/**
 * { back, dark, view, title, detail }
 *   back   districts that were degraded or down during the incident and work now, west to east
 *   dark   monitored districts that are still not healthy
 *   view   a district id to look at, or 'room' / 'desk' when the incident gave back something inside
 */
export function payoff({ worst, now, flows = [], mission = null, seconds = 0 }) {
  const back = DISTRICT_IDS.filter(id => now[id] === 'ok' && RANK[worst[id]] >= RANK.degraded);
  const dark = DISTRICT_IDS.filter(id => now[id] === 'down' || now[id] === 'degraded');
  const time = `restored in ${fmtDuration(seconds)}`;
  const still = dark.length ? `Still dark: ${list(dark.map(id => DISTRICTS[id].label))}` : '';
  if (!back.length) {
    const own = mission?.payoff || { view: 'desk', title: 'Fixed and proven' };
    return { back, dark, view: own.view, title: own.title, detail: [still, time].filter(Boolean).join(' · ') };
  }
  const monitored = DISTRICT_IDS.filter(id => now[id] !== 'unknown');
  const title = back.length === 1 ? `${DISTRICTS[back[0]].place} is back` : back.length === monitored.length && !dark.length ? 'The city is back' : `${back.length} districts are back`;
  const names = flows.filter(f => back.includes(f.district)).map(f => f.label);
  const what = back.length === 1 ? names.slice(0, 2).join(' · ') : list(back.map(id => DISTRICTS[id].label));
  return { back, dark, view: back[Math.floor((back.length - 1) / 2)], title, detail: [what, time, still].filter(Boolean).join(' · ') };
}

/** A cancellable run of timed steps: skip() hurries to the end, cancel() also tells the caller to stop. */
export class Scene {
  constructor() { this.cancelled = false; this.skipped = false; this.waiting = new Set(); }
  wait(ms) {
    if (this.skipped) return Promise.resolve();
    return new Promise(resolve => {
      const done = () => { clearTimeout(timer); this.waiting.delete(done); resolve(); };
      const timer = setTimeout(done, ms);
      this.waiting.add(done);
    });
  }
  skip() { this.skipped = true; for (const f of [...this.waiting]) f(); }
  cancel() { this.cancelled = true; this.skip(); }
}
