// Adaptive picture quality. Pure logic with no three.js, so it can be tested against simulated machines.
// Feed it frame intervals; when enough evidence has built up it returns a new step to apply, otherwise null.

/** From the sharpest to the cheapest picture. `scale` multiplies the tier's pixel ratio. */
export const STEPS = [
  { scale: 1, bloom: true, fxaa: true },
  { scale: 0.85, bloom: true, fxaa: true },
  { scale: 0.7, bloom: true, fxaa: true },
  { scale: 0.7, bloom: false, fxaa: true },
  { scale: 0.55, bloom: false, fxaa: false },
  { scale: 0.42, bloom: false, fxaa: false },
];

const WINDOW = 40; // frames per decision; the median ignores hitches
const SLOW = 1000 / 45; // slower than this: step down
const VERY_SLOW = 1000 / 24; // slower than this: step down twice
const FAST = 1000 / 57; // at least this fast (vsync hides how much headroom there is, so stepping up is a probe)
const PROBE_AFTER = 12; // calm windows before a probe

export class Governor {
  constructor({ steps = STEPS.length, start = 0 } = {}) {
    this.last = steps - 1;
    this.step = start;
    this.samples = [];
    this.calm = 0;
    this.ceiling = 0; // the best step still worth trying
    this.trail = []; // medians measured on the way down, to notice when stepping down does not help
    this.fixed = false;
  }

  median() { const s = [...this.samples].sort((a, b) => a - b); return s[s.length >> 1]; }

  /** ms: time since the previous frame. Returns the new step index when the picture should change. */
  push(ms) {
    if (this.fixed || !(ms > 0)) return null;
    this.samples.push(ms);
    // a machine at a few frames per second must not wait 40 frames for relief
    if (this.samples.length < WINDOW && !(this.samples.length >= 12 && this.median() > VERY_SLOW)) return null;
    const m = this.median();
    this.samples = [];
    if (m > SLOW) return this.slower(m);
    if (this.probing !== undefined) { this.probing = undefined; this.trail = []; }
    this.calm = m < FAST ? this.calm + 1 : 0;
    if (this.calm >= PROBE_AFTER && this.step > this.ceiling) { this.calm = 0; this.probing = this.step; return (this.step -= 1); }
    return null;
  }

  slower(m) {
    this.calm = 0;
    if (this.probing !== undefined) { // the probe was too expensive: go back and never try it again
      this.ceiling = this.probing;
      this.step = this.probing;
      this.probing = undefined;
      return this.step;
    }
    if (this.step >= this.last) return null; // the cheapest picture there is: it stays, however slow the machine
    this.trail.push({ step: this.step, m });
    // Two steps down without a tenth of improvement: from here on the limit is not the picture (a capped display, a
    // busy CPU). Give back what these two steps have cost and leave it alone.
    const k = this.trail.length;
    if (k >= 3 && this.trail[k - 1].m > this.trail[k - 3].m * 0.9) {
      this.step = this.trail[k - 3].step;
      this.fixed = true;
      return this.step;
    }
    this.step = Math.min(this.last, this.step + (m > VERY_SLOW ? 2 : 1));
    return this.step;
  }
}
