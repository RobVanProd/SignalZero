// Seeded randomness for the exam course. The same seed always gives the same question, the same practical and the
// same paper, so a result can be reproduced and a test can check hundreds of variants.

/** 32-bit hash of any string or number, for seeds made of parts ("1.7", 12, "retry"). */
export function seedOf(...parts) {
  let x = 0x811c9dc5;
  for (const ch of parts.join('|')) x = Math.imul(x ^ ch.charCodeAt(0), 0x01000193);
  return x >>> 0;
}

/** A small generator (mulberry32) with the helpers question authors need. */
export function rngOf(...seed) {
  let a = seedOf(...seed);
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const rng = {
    next,
    /** whole number from lo to hi, both included */
    int: (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)),
    pick: list => list[Math.floor(next() * list.length)],
    chance: p => next() < p,
    shuffle(list) {
      const out = [...list];
      for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
      return out;
    },
    /** n different entries of the list */
    some: (list, n) => rng.shuffle(list).slice(0, n),
  };
  return rng;
}
