// What a port light shows. Pure: state and time in, colour out, so that the signs of the field guide can be tested.
const SECOND = 8; // steps per second

/**
 * state  up, busy, storm, blocking, stp, err, mismatch ... (world.js)
 * phase  counts up eight times a second
 * r      a random number from 0 to 1, for the lights that flicker
 * calm   reduced motion: nothing flickers. What flickers otherwise changes once a second, so the sign stays.
 */
export function light(state, phase, r = 0, calm = false) {
  const slow = phase % (2 * SECOND) < SECOND;
  switch (state) {
    case 'up': return 'green';
    case 'busy': return calm || r > 0.35 ? 'green' : 'off';
    case 'storm': return calm ? (slow ? 'green' : 'amber') : r > 0.5 ? 'green' : r > 0.25 ? 'amber' : 'off';
    case 'mismatch': return calm ? (slow ? 'green' : 'amber') : r > 0.3 ? 'green' : 'amber';
    case 'blocking': case 'amberSolid': return 'amber';
    case 'stp': case 'err': return (calm ? slow : phase % 4 < 2) ? 'amber' : 'off';
    case 'sys': return 'sys';
    case 'power': case 'apblue': return 'blue';
    case 'rec': return calm || phase % SECOND < 6 ? 'red' : 'off';
    default: return 'off';
  }
}
