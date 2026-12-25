// Procedural canvas textures: no image assets, everything is drawn at load time, in the same inks and typefaces as
// the interface. Everything here is paint or print (it reflects light); live screens are in screens.js.
import * as THREE from 'three';
import { INKS, UI } from '../brand/inks.js';
import { markGeometry } from '../brand/mark.js';

export const FONT = {
  mono: '"IBM Plex Mono", "Cascadia Mono", Consolas, "Liberation Mono", monospace',
  sans: '"IBM Plex Sans Condensed", "Arial Narrow", system-ui, sans-serif',
  display: '"Big Shoulders Display", "Arial Narrow", system-ui, sans-serif',
};

export function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function tex(c, repeat = false) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// Small deterministic PRNG so textures look the same every load.
export function prng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const grey = v => `rgb(${v},${v + 5},${v + 10})`;

/** Raised-floor tiles (600 mm): flat printed tiles, inked seams, a few hatched ones. Covers 4 x 4 tiles. */
export function floorTexture() {
  const S = 1024;
  const T = S / 4;
  const rnd = prng(11);
  const c = canvas(S, S);
  const x = c.getContext('2d');
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      x.fillStyle = grey(84 + Math.floor(rnd() * 12));
      x.fillRect(i * T, j * T, T, T);
      if (rnd() < 0.22) {
        x.strokeStyle = 'rgba(10,18,28,0.30)';
        x.lineWidth = 2.5;
        for (let k = -T; k < T; k += 16) { x.beginPath(); x.moveTo(i * T + k, j * T + T); x.lineTo(i * T + k + T, j * T); x.stroke(); }
      }
    }
  }
  x.strokeStyle = 'rgb(24,34,46)';
  x.lineWidth = 7;
  for (let i = 0; i <= 4; i++) {
    x.beginPath(); x.moveTo(i * T, 0); x.lineTo(i * T, S); x.stroke();
    x.beginPath(); x.moveTo(0, i * T); x.lineTo(S, i * T); x.stroke();
  }
  return tex(c, true);
}

/** Perforated cold-aisle tile. */
export function perforatedTexture() {
  const S = 512;
  const c = canvas(S, S);
  const x = c.getContext('2d');
  x.fillStyle = '#4a5661';
  x.fillRect(0, 0, S, S);
  x.fillStyle = '#0c131b';
  for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) { x.beginPath(); x.arc(16 + i * 32, 16 + j * 32, 9, 0, Math.PI * 2); x.fill(); }
  x.strokeStyle = '#0c131b';
  x.lineWidth = 12;
  x.strokeRect(0, 0, S, S);
  return tex(c, true);
}

/** Wall panels with seams, 1 m wide and full height, with a darker painted dado. */
export function wallTexture() {
  const W = 1024;
  const H = 512;
  const rnd = prng(23);
  const c = canvas(W, H);
  const x = c.getContext('2d');
  for (let i = 0; i < 4; i++) {
    x.fillStyle = grey(92 + Math.floor(rnd() * 8));
    x.fillRect(i * (W / 4), 0, W / 4, H);
  }
  x.fillStyle = 'rgba(10,20,32,0.42)';
  x.fillRect(0, H * 0.74, W, H * 0.26);
  x.fillStyle = 'rgba(8,15,24,0.75)';
  x.fillRect(0, H * 0.74 - 3, W, 5);
  for (let i = 0; i <= 4; i++) x.fillRect(i * (W / 4) - 2, 0, 4, H);
  return tex(c, true);
}

export function ceilingTexture() {
  const S = 512;
  const c = canvas(S, S);
  const x = c.getContext('2d');
  x.fillStyle = grey(74);
  x.fillRect(0, 0, S, S);
  x.strokeStyle = 'rgb(20,30,40)';
  x.lineWidth = 9;
  for (let i = 0; i <= 2; i++) {
    x.beginPath(); x.moveTo(i * S / 2, 0); x.lineTo(i * S / 2, S); x.stroke();
    x.beginPath(); x.moveTo(0, i * S / 2); x.lineTo(S, i * S / 2); x.stroke();
  }
  return tex(c, true);
}

// ------------------------------------------------------------------ signs

/** Draws the mark into a square of side `s` at (px, py). */
export function drawMark(x, px, py, s, { closed = 0, heavy = false, ring = INKS.paper, stroke = INKS.sodium } = {}) {
  const g = markGeometry({ closed, heavy });
  const c = canvas(s, s);
  const m = c.getContext('2d');
  m.scale(s / 64, s / 64);
  const path = pts => { m.beginPath(); pts.forEach((p, i) => (i ? m.lineTo(...p) : m.moveTo(...p))); m.closePath(); };
  const R = g.ring;
  m.strokeStyle = ring;
  m.lineWidth = R.stroke;
  m.beginPath();
  m.roundRect(R.x + R.stroke / 2, R.y + R.stroke / 2, R.w - R.stroke, R.h - R.stroke, R.r - R.stroke / 2);
  m.stroke();
  if (closed < 1) {
    m.globalCompositeOperation = 'destination-out';
    path(g.gap); m.fill();
    m.globalCompositeOperation = 'source-over';
  }
  m.fillStyle = stroke;
  for (const p of closed < 1 ? g.strokes : [g.joined]) { path(p); m.fill(); }
  x.drawImage(c, px, py);
}

/** A printed sign. Returns a canvas; planes are packed into the sign atlas (materials.js). */
export function signArt(text, { w = 512, h = 96, fg = INKS.paper, bg = null, size = null, weight = 800, font = FONT.display, align = 'center', border = null, sub = null, subFg = INKS.sodium, track = 0, mark = false, bar = null } = {}) {
  const c = canvas(w, h);
  const x = c.getContext('2d');
  if (bg) { x.fillStyle = bg; x.fillRect(0, 0, w, h); }
  if (border) { x.strokeStyle = border; x.lineWidth = Math.max(3, h * 0.05); x.strokeRect(x.lineWidth / 2, x.lineWidth / 2, w - x.lineWidth, h - x.lineWidth); }
  if (bar) { x.fillStyle = bar; x.fillRect(0, 0, h * 0.14, h); }
  let left = bar ? h * 0.34 : h * 0.22;
  if (mark) { drawMark(x, h * 0.06, h * 0.06, Math.round(h * 0.88)); left = h * 1.02; }
  x.textBaseline = 'middle';
  if ('letterSpacing' in x) x.letterSpacing = `${track}px`;
  const px = size ?? Math.round(h * (sub ? 0.56 : 0.74));
  x.font = `${weight} ${px}px ${font}`;
  x.fillStyle = fg;
  const centred = align === 'center' && !mark;
  x.textAlign = centred ? 'center' : align === 'right' ? 'right' : 'left';
  const ax = centred ? w / 2 : align === 'right' ? w - h * 0.22 : left;
  const max = w - left - h * 0.2;
  x.fillText(text, ax, sub ? h * 0.36 : h * 0.54, max);
  if (sub) {
    x.font = `600 ${Math.round(h * 0.24)}px ${FONT.sans}`;
    x.fillStyle = subFg;
    x.fillText(sub, ax, h * 0.78, max);
  }
  return { map: c, solid: !!bg };
}

/** Paper label plate for a rack device: hostname and what it does, readable from the middle of the aisle. */
export function plateArt(name, role) {
  const c = canvas(512, 72);
  const x = c.getContext('2d');
  x.fillStyle = UI.stock;
  x.fillRect(0, 0, 512, 72);
  x.fillStyle = UI.type;
  x.textBaseline = 'middle';
  x.font = `900 64px ${FONT.display}`;
  x.fillText(name, 14, 41);
  const w = x.measureText(name).width;
  x.font = `600 31px ${FONT.sans}`;
  x.fillStyle = UI.type;
  x.textAlign = 'right';
  x.fillText(role, 498, 40, Math.max(60, 512 - w - 44));
  return { map: c, solid: true };
}

// ------------------------------------------------------------------ device faceplates
// Each returns { map, emissive, ports: [{name, u, v}] } where u,v are 0..1 across the faceplate.
const FACE = { body: '#55656f', edge: '#7b8b95', well: '#0b1118', line: '#93a3ac', text: INKS.paper, dim: '#c3ced4' };

function plate(w, h) {
  const c = canvas(w, h);
  const x = c.getContext('2d');
  x.fillStyle = FACE.body;
  x.fillRect(0, 0, w, h);
  x.fillStyle = FACE.edge;
  x.fillRect(0, 0, w, 3);
  x.fillRect(0, 0, 34, h);
  x.fillRect(w - 34, 0, 34, h);
  x.fillStyle = FACE.well;
  for (const yy of h > 150 ? [0.2, 0.8] : [0.5]) for (const xx of [17, w - 17]) { x.beginPath(); x.arc(xx, h * yy, 7, 0, Math.PI * 2); x.fill(); }
  const e = canvas(w, h);
  const ex = e.getContext('2d');
  ex.fillStyle = '#000';
  ex.fillRect(0, 0, w, h);
  return { c, x, e, ex };
}

function rj45(x, px, py, w, h) {
  x.fillStyle = FACE.well;
  x.fillRect(px, py, w, h);
  x.strokeStyle = FACE.line;
  x.lineWidth = 2;
  x.strokeRect(px, py, w, h);
  x.fillStyle = FACE.edge;
  x.fillRect(px + w * 0.32, py + h * 0.72, w * 0.36, h * 0.28);
}

function maker(x, name, model, px, py) {
  x.fillStyle = FACE.text;
  x.font = `800 26px ${FONT.display}`;
  x.fillText(name, px, py);
  x.fillStyle = FACE.dim;
  x.font = `600 15px ${FONT.sans}`;
  x.fillText(model, px, py + 20);
}

export function switchFace(model = 'C3560G-24PS') {
  const W = 1024;
  const H = 104;
  const { c, x, e, ex } = plate(W, H);
  maker(x, 'CISCO', model, 48, 44);
  const ports = [];
  for (let i = 0; i < 24; i++) {
    const col = Math.floor(i / 2);
    const row = i % 2;
    const px = 200 + col * 52 + (col >= 6 ? 14 : 0);
    const py = row === 0 ? 20 : 58;
    rj45(x, px, py, 26, 22);
    ports.push({ name: `Gi0/${i + 1}`, u: (px + 13) / W, v: (py - 7) / H });
  }
  for (let i = 0; i < 4; i++) {
    const [px, py] = [880 + (i % 2) * 52, 24 + Math.floor(i / 2) * 38];
    x.fillStyle = FACE.well;
    x.fillRect(px, py, 40, 22);
    x.strokeStyle = FACE.line;
    x.lineWidth = 2;
    x.strokeRect(px, py, 40, 22);
  }
  rj45(x, 150, 58, 26, 22);
  x.fillStyle = FACE.dim;
  x.font = `600 12px ${FONT.sans}`;
  x.fillText('CON', 151, 95);
  ports.push({ name: 'Con0', u: 163 / W, v: 51 / H });
  ex.fillStyle = INKS.phosphor;
  ex.fillRect(152, 22, 9, 6);
  return { map: c, emissive: e, ports };
}

export function routerFace() {
  const W = 1024;
  const H = 208;
  const { c, x, e, ex } = plate(W, H);
  for (let i = 0; i < 4; i++) {
    const [px, py] = [420 + (i % 2) * 260, 30 + Math.floor(i / 2) * 76];
    x.fillStyle = '#3a4751';
    x.fillRect(px, py, 240, 62);
    x.strokeStyle = FACE.line;
    x.lineWidth = 2;
    x.strokeRect(px, py, 240, 62);
    x.fillStyle = FACE.dim;
    x.font = `600 16px ${FONT.sans}`;
    x.fillText(`EHWIC ${i}`, px + 12, py + 24);
  }
  maker(x, 'CISCO', '2911/K9', 52, 50);
  const ports = [];
  ['Gi0/0', 'Gi0/1', 'Gi0/2'].forEach((n, i) => {
    const px = 60 + i * 64;
    rj45(x, px, 100, 34, 28);
    x.fillStyle = FACE.text;
    x.font = `600 17px ${FONT.sans}`;
    x.fillText(n.replace('Gi', 'GE '), px - 4, 150);
    ports.push({ name: n, u: (px + 17) / W, v: 92 / H });
  });
  rj45(x, 270, 100, 34, 28);
  x.fillStyle = FACE.dim;
  x.fillText('CON', 272, 150);
  ports.push({ name: 'Con0', u: 287 / W, v: 92 / H });
  ex.fillStyle = INKS.phosphor;
  ex.fillRect(360, 104, 10, 7);
  return { map: c, emissive: e, ports };
}

export function serverFace(opts = {}) {
  const W = 1024;
  const H = 104;
  const { c, x, e, ex } = plate(W, H);
  for (let i = 0; i < 8; i++) {
    const px = 60 + i * 62;
    x.fillStyle = '#3a4751';
    x.fillRect(px, 14, 56, 76);
    x.fillStyle = FACE.edge;
    x.fillRect(px + 4, 18, 48, 12);
    x.fillStyle = FACE.well;
    for (let k = 0; k < 5; k++) x.fillRect(px + 8, 38 + k * 10, 40, 4);
    ex.fillStyle = i < 6 ? INKS.phosphor : '#0d3a2a';
    ex.fillRect(px + 44, 21, 6, 6);
  }
  x.fillStyle = FACE.well;
  for (let k = 0; k < 9; k++) x.fillRect(600 + k * 26, 18, 14, 68);
  x.fillStyle = FACE.dim;
  x.font = `600 15px ${FONT.sans}`;
  x.fillText(opts.model || 'Rack server', 848, 34, 130);
  if (opts.tag) {
    x.fillStyle = INKS.sodium;
    x.fillRect(846, 48, 134, 36);
    x.fillStyle = INKS.ink;
    x.font = `800 24px ${FONT.display}`;
    x.fillText(opts.tag, 854, 74, 120);
  }
  return { map: c, emissive: e, ports: [{ name: 'eth0', u: 0.96, v: 0.7 }] };
}

export function patchPanelFace(panel) {
  const W = 1024;
  const H = 208;
  const { c, x } = plate(W, H);
  const ports = [];
  x.fillStyle = UI.stock;
  x.fillRect(46, 8, W - 92, 28);
  x.fillStyle = UI.type;
  x.font = `800 24px ${FONT.display}`;
  x.fillText('RACK C  //  PATCH PANEL PP-C1  //  CAT 6A', 60, 31);
  for (let i = 0; i < 24; i++) {
    const px = 70 + (i % 12) * 74;
    const py = 66 + Math.floor(i / 12) * 74;
    rj45(x, px, py, 36, 30);
    x.fillStyle = FACE.dim;
    x.font = `600 16px ${FONT.sans}`;
    x.fillText(String(i + 1).padStart(2, '0'), px + 8, py - 7);
    const p = panel[i];
    if (!p) continue;
    x.fillStyle = UI.canary;
    x.fillRect(px - 8, py + 33, 52, 18);
    x.fillStyle = UI.type;
    x.font = `600 15px ${FONT.mono}`;
    x.fillText(p.short, px + 2, py + 47);
    ports.push({ id: p.id, u: (px + 18) / W, v: (py + 15) / H });
  }
  return { map: c, ports };
}

export function genericFace(label, sub = '', leds = 6) {
  const W = 1024;
  const H = 104;
  const { c, x, e, ex } = plate(W, H);
  x.fillStyle = FACE.text;
  x.font = `800 36px ${FONT.display}`;
  x.fillText(label, 56, 48, 340);
  x.fillStyle = FACE.dim;
  x.font = `600 18px ${FONT.sans}`;
  x.fillText(sub, 56, 76, 340);
  x.fillStyle = FACE.well;
  for (let k = 0; k < 16; k++) x.fillRect(480 + k * 30, 22, 16, 60);
  for (let i = 0; i < leds; i++) { ex.fillStyle = i % 5 === 4 ? INKS.sodium : INKS.phosphor; ex.fillRect(412 + (i % 3) * 16, 36 + Math.floor(i / 3) * 18, 8, 6); }
  return { map: c, emissive: e };
}
