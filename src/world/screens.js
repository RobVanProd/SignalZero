// Live canvas screens: workstation monitors, video wall, CCTV wall, kiosk, phone display.
// Screens are signal: light on an ink ground (glyphs emit, the ground stays dark). Every state is a word and a shape
// as well as a colour. A screen is redrawn only when its content changes (`key`).
import * as THREE from 'three';
import { INKS } from '../brand/inks.js';
import { DISTRICTS, DISTRICT_IDS } from '../brand/halden.js';
import { glyphPaths } from '../brand/mark.js';
import { FONT, drawMark } from './textures.js';

export { FONT };
const { mono: MONO, sans: SANS, display: DISPLAY } = FONT;
export const SCR = { bg: INKS.ink, bg2: '#0c2033', rule: '#23445c', paper: INKS.paper, dim: '#8fabb9', sodium: INKS.sodium, phos: INKS.phosphor, fault: INKS.fault, data: INKS.data };
const STATE = {
  ok: { word: 'OK', color: SCR.phos },
  degraded: { word: 'DEGRADED', color: SCR.sodium },
  down: { word: 'DOWN', color: SCR.fault },
  unknown: { word: 'NO DATA', color: SCR.dim },
};
const stateOf = r => STATE[r.ok === undefined ? 'unknown' : !r.ok ? 'down' : r.degraded ? 'degraded' : 'ok'];

export class Screen {
  constructor(w = 512, h = 320, { brightness = 1.7 } = {}) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = w;
    this.canvas.height = h;
    this.ctx = this.canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
    this.material = new THREE.MeshBasicMaterial({ map: this.texture, color: new THREE.Color(brightness, brightness, brightness) });
    this.key = '';
    this.draws = 0;
  }

  /** Redraw only when the content key changes. */
  draw(key, fn) {
    if (key === this.key) return;
    this.key = key;
    this.draws++;
    this.ctx.textAlign = 'left';
    this.ctx.textBaseline = 'alphabetic';
    this.ctx.fillStyle = SCR.bg;
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    fn(this.ctx, this.canvas.width, this.canvas.height);
    this.texture.needsUpdate = true;
  }
}

/** Title line shared by every board: condensed caps, a short sodium rule, a long quiet one. Returns the y below it. */
function head(x, w, title, k = 1, right = '') {
  x.fillStyle = SCR.paper;
  x.font = `800 ${34 * k}px ${DISPLAY}`;
  x.fillText(title.toUpperCase(), 22 * k, 42 * k, w - 44 * k - (right ? 160 * k : 0));
  if (right) {
    x.textAlign = 'right';
    x.fillStyle = SCR.dim;
    x.font = `600 ${20 * k}px ${SANS}`;
    x.fillText(right, w - 22 * k, 40 * k);
    x.textAlign = 'left';
  }
  x.fillStyle = SCR.sodium;
  x.fillRect(22 * k, 54 * k, 80 * k, 4 * k);
  x.fillStyle = SCR.rule;
  x.fillRect(102 * k, 55 * k, w - 124 * k, 2 * k);
  return 72 * k;
}

/** State sign: filled square, half square, cross, or a hollow square. */
function lamp(x, px, py, s, st) {
  x.fillStyle = x.strokeStyle = st.color;
  x.lineWidth = Math.max(2, s * 0.16);
  if (st === STATE.ok) x.fillRect(px, py, s, s);
  else if (st === STATE.down) { x.beginPath(); x.moveTo(px, py); x.lineTo(px + s, py + s); x.moveTo(px + s, py); x.lineTo(px, py + s); x.stroke(); } else {
    x.strokeRect(px + x.lineWidth / 2, py + x.lineWidth / 2, s - x.lineWidth, s - x.lineWidth);
    if (st === STATE.degraded) x.fillRect(px, py + s / 2, s, s / 2);
  }
}

export function drawTerminal(scr, title, lines, { accent = SCR.sodium, status = null, statusColor = SCR.phos, os = 'ios' } = {}) {
  scr.draw(`${title}|${status}|${lines.slice(-14).join('\n')}`, (x, w, h) => {
    x.fillStyle = SCR.bg2;
    x.fillRect(0, 0, w, 32);
    x.fillStyle = accent;
    x.fillRect(0, 31, w, 2);
    x.font = `800 22px ${DISPLAY}`;
    x.fillText(title.toUpperCase(), 12, 24);
    if (status) {
      x.fillStyle = statusColor;
      x.fillRect(w - 22, 10, 11, 11);
      x.font = `600 14px ${SANS}`;
      x.textAlign = 'right';
      x.fillText(status, w - 30, 21);
      x.textAlign = 'left';
    }
    x.font = `14px ${MONO}`;
    lines.slice(-Math.floor((h - 44) / 18)).forEach((l, i) => {
      x.fillStyle = /fail|error|down|unreach|timed out|denied|%|refused/i.test(l) ? SCR.fault : /\bup\b|ok|reply|success|200|active \(running\)|connected/i.test(l) ? SCR.phos : os === 'windows' ? '#d8d2c2' : SCR.paper;
      x.fillText(l.slice(0, 58), 12, 53 + i * 18);
    });
  });
}

/** A list of things that work or do not. rows: [{ label, ok, degraded, detail }] */
export function drawDashboard(scr, title, rows, right = '') {
  scr.draw(`${title}|${right}|${rows.map(r => `${r.label}${r.ok}${r.degraded}${r.detail}`).join(';')}`, (x, w, h) => {
    const k = w / 512 > 1.5 ? 1.7 : 1;
    const y0 = head(x, w, title, k, right);
    const two = k > 1 && rows.length > 7;
    const per = two ? Math.ceil(rows.length / 2) : rows.length;
    const cw = two ? (w - 60 * k) / 2 : w - 44 * k;
    const rh = Math.min(52 * k, (h - y0 - 14 * k) / Math.max(1, per));
    rows.forEach((r, i) => {
      const px = 22 * k + (two ? Math.floor(i / per) * (cw + 16 * k) : 0);
      const y = y0 + (i % per) * rh;
      const st = stateOf(r);
      x.fillStyle = SCR.bg2;
      x.fillRect(px, y, cw, rh - 6);
      lamp(x, px + 10 * k, y + (rh - 6 - rh * 0.34) / 2, rh * 0.34, st);
      const f = Math.min(24 * k, rh * 0.44);
      x.font = `600 ${f * 0.82}px ${SANS}`;
      const word = r.word ?? st.word;
      const ww = x.measureText(word).width;
      x.textAlign = 'right';
      x.fillStyle = st.color;
      x.fillText(word, px + cw - 10 * k, y + (rh - 6) * 0.5 + f * 0.32);
      x.textAlign = 'left';
      x.font = `600 ${f}px ${SANS}`;
      x.fillStyle = SCR.paper;
      x.fillText(r.label, px + 14 * k + rh * 0.42, y + (rh - 6) * 0.5 + f * 0.34, cw - ww - rh * 0.42 - 34 * k);
    });
  });
}

/** The skyline: which parts of the city have their network back. */
export function drawSkyline(scr, states) {
  scr.draw(DISTRICT_IDS.map(k => states[k]).join(), (x, w, h) => {
    const lit = DISTRICT_IDS.filter(k => states[k] === 'ok').length;
    head(x, w, 'Halden', 1.7, `${lit} OF 7 DISTRICTS LIT`);
    const s = (w - 50) / (7 * 44 - 4);
    const y0 = 190;
    DISTRICT_IDS.forEach((k, i) => {
      const g = glyphPaths(k);
      const st = STATE[states[k]] || STATE.unknown;
      x.save();
      x.translate(25 + i * 44 * s, y0);
      x.scale(s, s);
      const body = new Path2D(g.b);
      if (st === STATE.down || st === STATE.unknown) { x.lineWidth = 0.8; x.strokeStyle = st === STATE.down ? SCR.fault : '#47697f'; x.stroke(body); } else { x.fillStyle = '#1d4058'; x.fill(body); }
      if (st === STATE.ok || st === STATE.degraded) { x.globalAlpha = st === STATE.ok ? 1 : 0.55; x.fillStyle = SCR.sodium; x.fill(new Path2D(g.w)); x.globalAlpha = 1; }
      x.fillStyle = st.color;
      x.fill(new Path2D(g.s));
      x.restore();
      x.textAlign = 'center';
      const cx = 25 + (i * 44 + 20) * s;
      x.fillStyle = SCR.paper;
      x.font = `800 34px ${DISPLAY}`;
      x.fillText(DISTRICTS[k].label.toUpperCase(), cx, y0 + 40 * s + 52);
      x.fillStyle = st.color;
      x.font = `600 21px ${SANS}`;
      x.fillText(st.word, cx, y0 + 40 * s + 82);
    });
    x.textAlign = 'left';
    x.fillStyle = SCR.rule;
    x.fillRect(22, y0 + 40 * s + 6, w - 44, 4);
  });
}

/** One number large enough to read from the door. */
export function drawNumber(scr, { title, big, small, tone = 'ok', mark = false }) {
  scr.draw(`${title}|${big}|${small}|${tone}`, (x, w, h) => {
    head(x, w, title, 1.7);
    x.fillStyle = mark ? '#d5ccb6' : STATE[tone].color;
    x.font = `900 350px ${DISPLAY}`;
    x.fillText(big, 34, h - 92, w - (mark ? 250 : 60));
    if (mark) drawMark(x, w - 220, h - 330, 190);
    x.fillStyle = SCR.dim;
    x.font = `600 34px ${SANS}`;
    x.fillText(small, 38, h - 30);
  });
}

export function drawLog(scr, title, lines, right = '') {
  const shown = lines.slice(-10);
  scr.draw(`${title}|${right}|${shown.join('\n')}`, (x, w) => {
    const y0 = head(x, w, title, 1.7, right);
    x.font = `24px ${MONO}`;
    if (!shown.length) { x.fillStyle = SCR.dim; x.fillText('Nothing logged yet.', 38, y0 + 40); }
    shown.forEach((l, i) => {
      x.fillStyle = /to down|err|loop|block|mismatch|fail|not-?reach/i.test(l) ? SCR.fault : /to up|restored/i.test(l) ? SCR.phos : SCR.paper;
      x.fillText(l.slice(0, 66), 38, y0 + 34 + i * 41, w - 70);
    });
  });
}

// Small line drawings of what a camera would see: corridor, door, yard, stairs, ward.
const VIEWS = [
  (x, w, h) => { x.moveTo(0, 0); x.lineTo(w * 0.36, h * 0.36); x.lineTo(w * 0.36, h * 0.66); x.lineTo(0, h); x.moveTo(w, 0); x.lineTo(w * 0.64, h * 0.36); x.lineTo(w * 0.64, h * 0.66); x.lineTo(w, h); x.rect(w * 0.36, h * 0.36, w * 0.28, h * 0.3); },
  (x, w, h) => { x.rect(w * 0.34, h * 0.2, w * 0.3, h * 0.62); x.moveTo(0, h * 0.82); x.lineTo(w, h * 0.82); x.moveTo(w * 0.57, h * 0.5); x.lineTo(w * 0.6, h * 0.5); },
  (x, w, h) => { x.moveTo(0, h * 0.4); x.lineTo(w, h * 0.32); for (let i = 0; i < 4; i++) { x.moveTo(w * (0.15 + i * 0.22), h * 0.5); x.lineTo(w * (0.05 + i * 0.24), h * 0.95); } },
  (x, w, h) => { x.moveTo(0, h * 0.9); for (let i = 0; i < 6; i++) { x.lineTo(w * (i / 6), h * (0.9 - i * 0.12)); x.lineTo(w * ((i + 1) / 6), h * (0.9 - i * 0.12)); } },
  (x, w, h) => { x.rect(w * 0.08, h * 0.5, w * 0.34, h * 0.24); x.rect(w * 0.56, h * 0.5, w * 0.34, h * 0.24); x.moveTo(0, h * 0.3); x.lineTo(w, h * 0.3); },
];

export function drawCctv(scr, live, total, tick) {
  scr.draw(`${live}/${total}/${tick % 6}`, (x, w, h) => {
    const cols = 10;
    const top = 44;
    const tw = w / cols;
    const th = (h - top) / Math.ceil(total / cols);
    x.fillStyle = live === total ? SCR.phos : SCR.sodium;
    x.font = `800 30px ${DISPLAY}`;
    x.fillText(`SECTOR B CAMERAS  //  ${live} OF ${total} RECORDING`, 12, 32);
    for (let i = 0; i < total; i++) {
      const cx = (i % cols) * tw + 3;
      const cy = top + Math.floor(i / cols) * th + 3;
      const [cw, ch] = [tw - 6, th - 6];
      x.save();
      x.beginPath(); x.rect(cx, cy, cw, ch); x.clip();
      x.translate(cx, cy);
      if (i < live) {
        x.fillStyle = '#0d2c3a';
        x.fillRect(0, 0, cw, ch);
        x.strokeStyle = '#5b93a8';
        x.lineWidth = 2;
        x.beginPath(); VIEWS[(i * 7) % 5](x, cw, ch); x.stroke();
        if ((i * 13 + 5) % 4 === 0) { // someone is on shift
          const p = ((i * 0.37 + tick * 0.09) % 1.2) - 0.1;
          x.fillStyle = SCR.paper;
          x.beginPath(); x.arc(cw * p, ch * 0.5, ch * 0.055, 0, 7); x.fill();
          x.fillRect(cw * p - ch * 0.06, ch * 0.57, ch * 0.12, ch * 0.25);
        }
        x.fillStyle = SCR.fault;
        x.beginPath(); x.arc(cw - 10, 10, 4, 0, 7); x.fill();
      } else {
        x.strokeStyle = SCR.rule;
        x.lineWidth = 2;
        x.strokeRect(1, 1, cw - 2, ch - 2);
        x.fillStyle = SCR.fault;
        x.font = `600 17px ${SANS}`;
        x.fillText('NO SIGNAL', 10, ch / 2 + 6);
      }
      x.fillStyle = SCR.dim;
      x.font = `600 14px ${SANS}`;
      x.fillText(String(i + 1).padStart(2, '0'), 6, 16);
      x.restore();
    }
  });
}

export function drawKiosk(scr, state) {
  scr.draw(JSON.stringify(state), (x, w, h) => {
    x.fillStyle = SCR.sodium;
    x.fillRect(0, 0, w, 74);
    x.fillStyle = SCR.bg;
    x.font = `900 42px ${DISPLAY}`;
    x.fillText('CITY CLINIC // GUEST WI-FI', 22, 53, w - 44);
    x.fillStyle = state.online ? SCR.phos : SCR.fault;
    x.font = `900 78px ${DISPLAY}`;
    x.fillText(state.online ? 'YOU ARE ONLINE' : 'NO INTERNET', 22, 170, w - 44);
    x.fillStyle = SCR.paper;
    x.font = `600 25px ${SANS}`;
    x.fillText(state.line || '', 24, 218, w - 48);
    x.fillStyle = SCR.dim;
    x.font = `22px ${MONO}`;
    x.fillText(state.ip ? `IPv4 ${state.ip}` : 'Getting address…', 24, 256);
    x.strokeStyle = SCR.rule;
    x.lineWidth = 3;
    x.beginPath(); x.moveTo(24, 300); x.lineTo(w - 24, 300); x.stroke();
    drawMark(x, w / 2 - 110, h - 330, 220, { closed: state.online ? 1 : 0, stroke: state.online ? SCR.phos : SCR.sodium });
  });
}

export function drawPhone(scr, state) {
  scr.draw(JSON.stringify(state), (x, w, h) => {
    x.fillStyle = state.ok ? SCR.phos : SCR.fault;
    x.fillRect(0, 0, 8, h);
    x.font = `800 30px ${DISPLAY}`;
    x.fillText('WARD B DISPATCH', 18, 36, w - 26);
    x.fillStyle = SCR.paper;
    x.font = `22px ${MONO}`;
    x.fillText(state.text || '', 18, 74, w - 26);
    x.fillText(state.text2 || '', 18, 104, w - 26);
  });
}

