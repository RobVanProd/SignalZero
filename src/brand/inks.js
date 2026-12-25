// The inks: one source for the 3D world, the in-world screens, the interface and the printed assets.
// The world is a two-plate print. The blue plate is the drawing and is always there. The sodium plate is the
// light of a working city, and it only prints where something works. See docs/IDENTITY.md.

/** Named inks (sRGB hex strings). */
export const INKS = {
  // blue plate, shadow to light
  ink: '#060d18',
  night: '#0c2238',
  slate: '#1f4a66',
  haze: '#86a6b5',
  paper: '#f0e6cf',
  // the second plate
  sodium: '#ffa53b',
  // instruments
  phosphor: '#3dffb4',
  fault: '#ff3d5a',
  data: '#5cc8ff',
  // margin pencil: notes written by people about the machine (trainer notes, analogies)
  pencil: '#b9adff',
};

/** Five-step ramps used by the ink pass: the same drawing under blue light and under city light. */
export const PLATES = {
  blue: ['#060d18', '#0c2238', '#1f4a66', '#86a6b5', '#f0e6cf'],
  sodium: ['#0a0c14', '#2a1f24', '#7a4527', '#e8953f', '#ffe9c0'],
};

/** Interface inks. Every pair in UI_PAIRS is contrast-checked by tests/unit/identity.test.js. */
export const UI = {
  bg: '#07101c', panel: '#0b1b2c', panel2: '#112840', rule: '#1f3e57', rule2: '#466f91',
  paper: '#f0e6cf', paper2: '#cdc5b1', muted: '#9ab3c1', dim: '#7d99a9',
  sodium: INKS.sodium, phos: INKS.phosphor, fault: '#ff5a72', data: INKS.data, violet: INKS.pencil,
  // paper stock (people speak on paper) and the ink printed on it
  stock: '#efe5cd', stock2: '#e3d7ba', canary: '#f3d98c', canary2: '#ebce7a', pink: '#f5cdc2', pink2: '#eebcae',
  type: '#14202b', type2: '#44525c', carbon: '#1f4a66', stampOk: '#0b6b4c', stampBad: '#a81531', rust: '#8a4300',
  pencilInk: '#4d3a94', ruled: '#75694d', crease: '#cdbf9d',
};

/** [foreground, background, minimum contrast ratio]. 4.5 = body text, 3 = large text and control outlines. */
export const UI_PAIRS = [
  ['paper', 'bg', 4.5], ['paper', 'panel', 4.5], ['paper', 'panel2', 4.5], ['paper2', 'panel', 4.5], ['paper2', 'panel2', 4.5],
  ['muted', 'bg', 4.5], ['muted', 'panel', 4.5], ['muted', 'panel2', 4.5], ['dim', 'bg', 4.5], ['dim', 'panel', 4.5],
  ['sodium', 'bg', 4.5], ['sodium', 'panel', 4.5], ['sodium', 'panel2', 4.5], ['phos', 'panel', 4.5], ['fault', 'bg', 4.5], ['fault', 'panel', 4.5],
  ['data', 'panel', 4.5], ['violet', 'panel', 4.5], ['bg', 'sodium', 4.5], ['bg', 'phos', 4.5], ['bg', 'fault', 4.5], ['bg', 'violet', 4.5],
  ['rule2', 'bg', 3], ['rule2', 'panel', 3],
  ['type', 'stock', 7], ['type', 'stock2', 7], ['type', 'canary', 7], ['type', 'pink', 7],
  ['type2', 'stock', 4.5], ['type2', 'stock2', 4.5], ['type2', 'canary', 4.5], ['type2', 'pink', 4.5],
  ['type', 'canary2', 7], ['type', 'pink2', 7], ['type2', 'canary2', 4.5], ['type2', 'pink2', 4.5],
  ['carbon', 'stock', 4.5], ['carbon', 'stock2', 4.5], ['carbon', 'canary', 4.5], ['carbon', 'pink', 4.5],
  ['stampOk', 'stock', 4.5], ['stampOk', 'stock2', 4.5], ['stampOk', 'canary', 4.5], ['stampBad', 'stock', 4.5], ['stampBad', 'stock2', 4.5], ['stampBad', 'canary', 4.5], ['stampBad', 'pink', 4.5],
  ['rust', 'stock', 4.5], ['rust', 'stock2', 4.5], ['rust', 'canary', 4.5], ['rust', 'pink', 4.5],
  ['pencilInk', 'stock', 4.5], ['pencilInk', 'canary', 4.5], ['ruled', 'stock', 3], ['ruled', 'stock2', 3], ['ruled', 'canary', 3], ['ruled', 'pink', 3],
  ['stock', 'type', 7], ['stock', 'stampBad', 4.5],
  ['sodium', 'type', 4.5],
];

export const hexNum = hex => parseInt(hex.slice(1), 16);

/** WCAG 2.x contrast ratio between two sRGB hex colours. */
export function contrast(a, b) {
  const lum = hex => {
    const n = hexNum(hex);
    const f = v => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * f((n >> 16) & 255) + 0.7152 * f((n >> 8) & 255) + 0.0722 * f(n & 255);
  };
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

/** The interface inks as CSS custom properties: the build injects these, so the stylesheet cannot drift from JS. */
export function cssInks() {
  return `:root{${Object.entries(UI).map(([k, v]) => `--${k}:${v}`).join(';')}}`;
}
