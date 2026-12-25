// Halden, seen from the operations room: a dark near bank, the river, and seven districts on the far side.
// Every lit window is bought by a working service. A district's level (0..1) is the share of its windows that are lit,
// so a district comes back window by window, spreading out from its landmark. Nothing here glows for decoration:
// street lamps, traffic, reflections and the sky all follow the same city glow.
import * as THREE from 'three';
import { prng, canvas } from './textures.js';
import { DISTRICTS, DISTRICT_IDS, LIT } from '../brand/halden.js';
import { INKS } from '../brand/inks.js';
import { MOON } from './roomlight.js';

const GROUND = -46;
const NEAR_BANK = 7; // uniform slot for buildings that belong to no monitored district: they follow the average
const SLOTS = 8;
const RIVER = { z0: -176, z1: -262 };
const FAR = -275;
const BRIDGE = 188; // far enough to the side to be seen from the side

const lin = hex => new THREE.Color(hex);

// ------------------------------------------------------------------ building geometry (one mesh, one draw call)
class Blocks {
  constructor() { this.p = []; this.n = []; this.uv = []; this.a = []; this.b = []; }

  quad(v, n, uv, a, b) {
    for (const i of [0, 1, 2, 0, 2, 3]) { this.p.push(...v[i]); this.n.push(...n); this.uv.push(...uv[i]); this.a.push(...a); this.b.push(...b); }
  }

  /**
   * A box standing on y0. o: { d: district slot, cell: window pitch in metres, occ: share of windows ever lit,
   * glow: 0 facade | 1 the whole surface is the lit sign of its district, delay: 0..1 when it lights during a restart }
   */
  box(x, z, w, h, dep, o = {}) {
    const y0 = o.y0 ?? GROUND;
    const y1 = y0 + h;
    const [x0, x1, z0, z1] = [x - w / 2, x + w / 2, z - dep / 2, z + dep / 2];
    const seed = o.seed ?? 0;
    const a = [o.d ?? NEAR_BANK, seed, o.cell ?? 4, o.occ ?? 0.5];
    const b = [o.glow ?? 0, o.delay ?? 0];
    const uv = (u0, u1) => [[u0, 0], [u1, 0], [u1, h], [u0, h]];
    this.quad([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], uv(0, w), a, b);
    this.quad([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], [1, 0, 0], uv(100, 100 + dep), a, b);
    this.quad([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0], uv(200, 200 + dep), a, b);
    this.quad([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], [0, 1, 0], [[0, -1], [0, -1], [0, -1], [0, -1]], a, b);
  }

  /** Any extra geometry (arches, cones). Window coordinates come from position. */
  add(geo, o = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const P = g.attributes.position;
    const N = g.attributes.normal;
    for (let i = 0; i < P.count; i++) {
      this.p.push(P.getX(i), P.getY(i), P.getZ(i));
      this.n.push(N.getX(i), N.getY(i), N.getZ(i));
      const side = Math.abs(N.getX(i)) > Math.abs(N.getZ(i));
      this.uv.push(side ? P.getZ(i) + 1000 : P.getX(i) + 1000, o.blind ? -1 : P.getY(i) - GROUND);
      this.a.push(o.d ?? NEAR_BANK, o.seed ?? 0, o.cell ?? 4, o.occ ?? 0.5);
      this.b.push(o.glow ?? 0, o.delay ?? 0);
    }
  }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('aA', new THREE.Float32BufferAttribute(this.a, 4));
    g.setAttribute('aB', new THREE.Float32BufferAttribute(this.b, 2));
    return g;
  }
}

const HASH = 'float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }';

function buildingMaterial(u) {
  return new THREE.ShaderMaterial({
    uniforms: { level: u.level, glow: u.glow, time: u.time, sod: { value: lin(INKS.sodium) }, pap: { value: lin(INKS.paper) }, pho: { value: lin(INKS.phosphor) } },
    vertexShader: `
      attribute vec4 aA; attribute vec2 aB;
      uniform float level[${SLOTS}];
      varying vec2 vUv; varying vec3 vN; varying vec3 vW; flat varying vec4 vA; flat varying vec2 vB; flat varying float vLevel;
      void main(){
        vUv = uv; vN = normal; vA = aA; vB = aB; vW = position;
        vLevel = level[int(aA.x + 0.5)];
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform float glow; uniform float time; uniform vec3 sod; uniform vec3 pap; uniform vec3 pho;
      varying vec2 vUv; varying vec3 vN; varying vec3 vW; flat varying vec4 vA; flat varying vec2 vB; flat varying float vLevel;
      ${HASH}
      void main(){
        // the drawing: moonlight from the upper left, darker towards the street, paler with distance
        float dist = -vW.z;
        float moon = vN.y > 0.5 ? 0.030 : vN.x < -0.5 ? 0.024 : vN.x > 0.5 ? 0.006 : 0.011;
        moon *= mix(1.0, 0.45, glow);
        float haze = smoothstep(260.0, 900.0, dist);
        vec3 col = vec3(0.62, 0.86, 1.0) * mix(moon, 0.013, haze);
        // a lit city lights its own walls from below
        float up = clamp((vW.y - (${GROUND.toFixed(1)})) / 60.0, 0.0, 1.0);
        col += sod * (0.075 * vLevel * (1.0 - up) * (1.0 - up) + 0.028 * glow * haze) * (vN.y > 0.5 ? 0.35 : 1.0);
        if (vB.x > 0.5) { // sign or lamp of the district
          float on = smoothstep(0.5, 0.8, vLevel);
          col = mix(vec3(0.03, 0.045, 0.055), (vB.x > 1.5 ? pho : sod) * 2.1, on);
        } else if (vUv.y > 0.0) {
          vec2 g = vUv / vec2(vA.z, vA.z * 1.06);
          vec2 id = floor(g);
          vec2 f = fract(g);
          float r = h21(id + vA.y * 17.13);
          float r2 = h21(id.yx * 1.7 + vA.y * 3.71 + 9.0);
          float pane = step(0.2, f.x) * step(f.x, 0.8) * step(0.24, f.y) * step(f.y, 0.72) * step(0.9, id.y);
          float occupied = step(r2, vA.w);
          // each window has its own moment: near the landmark first
          float lit = occupied * smoothstep(0.0, 0.02, vLevel - (vB.y * 0.55 + r * 0.42 + 0.01));
          // glass keeps a faint reflection, so an unlit city still has faces
          col = mix(col, col * 1.55 + vec3(0.0018, 0.0032, 0.0042), pane * (1.0 - haze));
          vec3 tint = r > 0.8 ? pap : mix(sod, pap, r * 0.4);
          col = mix(col, tint * (1.26 + 0.35 * r2), pane * lit);
        }
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
}

function groundMaterial(u) {
  return new THREE.ShaderMaterial({
    uniforms: { glow: u.glow, level: u.level, sod: { value: lin(INKS.sodium) } },
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `
      uniform float glow; uniform vec3 sod; varying vec3 vW;
      ${HASH}
      float lamps(float along, float across, float pitch, float width){
        vec2 c = vec2(fract(along / pitch) - 0.5, 0.0) * pitch;
        float d = length(vec2(c.x, abs(across) - width));
        return 1.0 - smoothstep(0.7, 1.5, d);
      }
      void main(){
        float dist = -vW.z;
        vec2 cell = vec2(46.0, 40.0);
        vec2 g = vec2(vW.x + 8.0, vW.z) / cell;
        vec2 f = (fract(g) - 0.5) * cell;
        vec2 id = floor(g);
        float streetX = 1.0 - smoothstep(3.6, 4.2, abs(f.x));
        float streetZ = 1.0 - smoothstep(3.2, 3.8, abs(f.y));
        float street = max(streetX, streetZ) * (1.0 - smoothstep(380.0, 620.0, dist));
        vec3 col = vec3(0.6, 0.86, 1.0) * mix(0.004, 0.009, street);
        float on = step(h21(id + 3.0), glow * 1.15) * (1.0 - smoothstep(300.0, 430.0, dist));
        col += sod * street * 0.10 * glow;
        float lamp = max(lamps(f.y + id.y * 40.0, f.x, 13.3, 4.4), lamps(f.x + id.x * 46.0, f.y, 15.3, 4.0));
        col = mix(col, sod * 1.7, lamp * on);
        // embankment lamps on both sides of the river
        float bank = max(lamps(vW.x, vW.z - (${(RIVER.z0 + 4).toFixed(1)}), 11.0, 0.0), lamps(vW.x + 4.0, vW.z - (${(RIVER.z1 - 4).toFixed(1)}), 12.0, 0.0));
        col = mix(col, sod * 1.8, bank * step(h21(vec2(floor(vW.x / 11.0), 5.0)), glow * 1.4));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
}

function riverMaterial(u) {
  const xs = DISTRICT_IDS.map(k => DISTRICTS[k].x);
  return new THREE.ShaderMaterial({
    uniforms: { level: u.level, glow: u.glow, time: u.time, sod: { value: lin(INKS.sodium) }, pho: { value: lin(INKS.phosphor) }, cx: { value: xs }, moonAz: { value: MOON.x / -MOON.z } },
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `
      uniform float level[${SLOTS}]; uniform float glow; uniform float time; uniform vec3 sod; uniform float cx[7]; uniform float moonAz; varying vec3 vW;
      ${HASH}
      void main(){
        vec3 d = normalize(vW - cameraPosition);
        // ripples get finer with distance; the reflected ray is followed to the far bank and asks which district it hits
        float rip = sin(vW.z * 0.62 + time * 0.55 + sin(vW.x * 0.05) * 2.0) * 0.5 + sin(vW.z * 1.7 - time * 0.8 + vW.x * 0.11) * 0.5;
        float t = (${FAR.toFixed(1)} - vW.z) / d.z;
        float X = vW.x + d.x * t + rip * 2.4;
        float Y = -d.y * t;
        float lv = level[${NEAR_BANK}]; float best = 1e9;
        for (int i = 0; i < 6; i++) { float q = abs(X - cx[i]); if (q < best) { best = q; lv = level[i]; } }
        float col1 = floor(X / 3.4);
        float w = step(h21(vec2(col1, 2.0)), 0.55 * lv) * smoothstep(0.5, 0.15, abs(fract(X / 3.4) - 0.5));
        float broken = smoothstep(-0.35, 0.75, rip + h21(vec2(col1, floor(vW.z * 0.5))) - 0.4);
        float reach = exp(-Y / 34.0);
        vec3 col = vec3(0.55, 0.85, 1.0) * (0.0045 + 0.010 * smoothstep(0.55, 0.98, rip));
        // the moon lies on the water as a broken column, widest where the river is nearest
        float az = abs(d.x / -d.z - moonAz) + 0.006 * rip;
        float path = 1.0 - smoothstep(0.012, 0.034 + 0.03 * smoothstep(-262.0, -176.0, vW.z), az);
        col += vec3(0.62, 0.86, 0.95) * path * step(0.12, rip) * (0.20 - 0.13 * glow);
        col += sod * (w * broken * reach * 1.15 + 0.05 * lv * reach);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
}

// Printed sky. In a blackout the stars are out; as the city comes back its light covers them from the horizon up.
function skyMaterial(u) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { glow: u.glow, px: { value: 1 }, c0: { value: lin('#050b15') }, c1: { value: lin('#0a1c30') }, c2: { value: lin('#143750') }, h1: { value: lin('#5a3a2a') }, h2: { value: lin('#c4772f') }, moon: { value: MOON }, pap: { value: lin(INKS.paper) } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `
      varying vec3 vDir; uniform float glow; uniform float px; uniform vec3 c0; uniform vec3 c1; uniform vec3 c2; uniform vec3 h1; uniform vec3 h2; uniform vec3 moon; uniform vec3 pap;
      ${HASH}
      void main(){
        vec3 dir = normalize(vDir);
        float h = clamp(dir.y, -0.1, 1.0);
        vec2 p = mat2(0.866, -0.5, 0.5, 0.866) * (gl_FragCoord.xy / (5.0 * px));
        float dist = length(fract(p) - 0.5) * 1.4142;
        // blue plate
        float x = 1.0 - smoothstep(-0.02, 0.55, h);
        x = x * x * 2.0;
        float fl = floor(x);
        float lv = fl + step(dist, sqrt(x - fl) * 0.98);
        vec3 c = lv < 0.5 ? c0 : lv < 1.5 ? c1 : c2;
        // stars: one per cell of a direction grid
        vec2 s = vec2(atan(dir.x, -dir.z) * 58.0, dir.y * 74.0);
        vec2 si = floor(s);
        float r = h21(si);
        vec2 off = vec2(h21(si + 3.1), h21(si + 7.7)) * 0.7 + 0.15;
        float star = step(0.88, r) * (1.0 - smoothstep(0.03, 0.06 + 0.05 * h21(si + 1.3), length(fract(s) - off)));
        c += pap * star * (0.35 + 0.65 * h21(si + 5.5)) * smoothstep(0.02, 0.18, h) * (1.0 - glow * 0.9);
        // sodium plate: the glow of a working city, screened at its own angle
        vec2 q = mat2(0.259, -0.966, 0.966, 0.259) * (gl_FragCoord.xy / (5.0 * px));
        float dq = length(fract(q) - 0.5) * 1.4142;
        float band = glow * exp(-max(h, 0.0) * mix(18.0, 8.5, glow));
        c = mix(c, h1, step(dq, sqrt(clamp(band * 1.7, 0.0, 1.0)) * 0.98));
        c = mix(c, h2, step(dq, sqrt(clamp(band * 1.5 - 0.62, 0.0, 1.0)) * 0.98));
        // moon: a flat paper disc with one printed ring. It lights nothing and is not signal.
        float m = acos(clamp(dot(dir, moon), -1.0, 1.0));
        c = mix(c, pap * 0.62, 1.0 - smoothstep(0.0255, 0.0265, m));
        c += pap * 0.05 * (1.0 - smoothstep(0.0008, 0.0016, abs(m - 0.040))) * (1.0 - glow * 0.7);
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
}

// ------------------------------------------------------------------ rooftop signs: one atlas, one mesh
function signs(u) {
  const rows = DISTRICT_IDS.length;
  const W = 512;
  const H = 96;
  const c = canvas(W, H * rows);
  const x = c.getContext('2d');
  const aspect = [];
  DISTRICT_IDS.forEach((k, i) => {
    x.font = '900 84px "Big Shoulders Display", "Arial Narrow", sans-serif';
    x.textBaseline = 'middle';
    x.fillStyle = '#fff';
    const text = DISTRICTS[k].sign.split('').join(' '); // hair-spaced
    const w = Math.min(W - 16, x.measureText(text).width);
    x.fillText(text, 8, H * i + H / 2 + 4, W - 16);
    aspect.push((w + 16) / W);
  });
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.NoColorSpace;
  map.anisotropy = 4;
  const P = [];
  const UV = [];
  const D = [];
  const put = (k, cx, y, z, h) => {
    const i = DISTRICT_IDS.indexOf(k);
    const w = h * (W / H) * aspect[i];
    const v1 = 1 - i / rows;
    const v0 = 1 - (i + 1) / rows;
    const q = [[cx - w / 2, y, z, 0, v0], [cx + w / 2, y, z, aspect[i], v0], [cx + w / 2, y + h, z, aspect[i], v1], [cx - w / 2, y + h, z, 0, v1]];
    for (const j of [0, 1, 2, 0, 2, 3]) { P.push(q[j][0], q[j][1], q[j][2]); UV.push(q[j][3], q[j][4]); D.push(i); }
  };
  const build = () => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
    g.setAttribute('aD', new THREE.Float32BufferAttribute(D, 1));
    return new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { map: { value: map }, level: u.level, sod: { value: lin(INKS.sodium) }, dark: { value: lin(INKS.haze) }, board: { value: lin(INKS.ink) } },
      vertexShader: `attribute float aD; uniform float level[${SLOTS}]; varying vec2 vUv; flat varying float vL; void main(){ vUv = uv; vL = level[int(aD + 0.5)]; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform sampler2D map; uniform vec3 sod; uniform vec3 dark; uniform vec3 board; varying vec2 vUv; flat varying float vL;
        void main(){
          float on = smoothstep(0.45, 0.75, vL);
          gl_FragColor = vec4(mix(board, mix(dark * 0.16, sod * 1.7, on), smoothstep(0.35, 0.65, texture2D(map, vUv).a)), 1.0);
        }`,
    }));
  };
  return { put, build };
}

export class City {
  constructor(scene, q, calm = false) {
    this.calm = calm; // reduced motion: the river, the traffic and the lights rest
    this.group = new THREE.Group();
    this.group.name = 'city';
    scene.add(this.group);
    this.t = 0;
    this.u = { level: { value: new Float32Array(SLOTS) }, glow: { value: 0 }, time: { value: 0 }, };
    this.states = Object.fromEntries(DISTRICT_IDS.map(k => [k, 'unknown']));
    this.levels = Object.fromEntries(DISTRICT_IDS.map(k => [k, 0]));
    const add = o => { this.group.add(o); return o; };

    this.sky = add(new THREE.Mesh(new THREE.SphereGeometry(1400, 32, 16), skyMaterial(this.u)));
    this.sky.renderOrder = -10;

    const ground = add(new THREE.Mesh(new THREE.PlaneGeometry(2400, 1100), groundMaterial(this.u)));
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, GROUND, -520);
    const river = add(new THREE.Mesh(new THREE.PlaneGeometry(2400, RIVER.z0 - RIVER.z1), riverMaterial(this.u)));
    river.rotation.x = -Math.PI / 2;
    river.position.set(0, GROUND + 0.35, (RIVER.z0 + RIVER.z1) / 2);

    const B = new Blocks();
    const S = signs(this.u);
    this.blocks(B, q.city ?? 1);
    this.landmarks(B, S);
    this.buildings = add(new THREE.Mesh(B.build(), buildingMaterial(this.u)));
    this.signMesh = add(S.build());
    add(this.wires());
    this.traffic(add, q.city ?? 1);
    for (const o of this.group.children) { o.matrixAutoUpdate = false; o.updateMatrix(); }
  }

  /** The anonymous city: low roofs on the near bank, district blocks across the river, a pale ridge behind them. */
  blocks(B, density) {
    const rnd = prng(77);
    const slotAt = x => {
      let best = 0;
      let d = Infinity;
      DISTRICT_IDS.slice(0, 6).forEach((k, i) => { const q = Math.abs(x - DISTRICTS[k].x); if (q < d) { d = q; best = i; } });
      return { d: best, near: Math.min(1, d / 60) };
    };
    // near bank: we look down on these
    for (let zz = 52; zz < 160; zz += 20) {
      for (let xx = -230; xx <= 230; xx += 23) {
        if (rnd() > 0.74 * density + 0.1) continue;
        const h = 5 + rnd() ** 1.7 * 21;
        const [x, z, w, d] = [xx + 3 + rnd() * 3, -zz, 13 + rnd() * 6, 11 + rnd() * 6];
        const o = { d: NEAR_BANK, seed: rnd() * 90, cell: 3.1, occ: 0.42, delay: rnd() };
        B.box(x, z, w, h, d, o);
        if (rnd() < 0.7) B.box(x + (rnd() - 0.5) * w * 0.5, z, 3 + rnd() * 2, 2.2 + rnd() * 1.6, 3, { ...o, y0: GROUND + h, occ: 0 });
      }
    }
    // far bank: three rows per district, stepping up behind the landmarks
    for (const [z0, hMin, hMax, step, p] of [[FAR - 14, 8, 26, 17, 0.62], [FAR - 82, 20, 52, 21, 0.72], [FAR - 128, 28, 74, 26, 0.66], [FAR - 190, 34, 88, 34, 0.55]]) {
      for (let xx = -430; xx <= 420; xx += step) {
        if (rnd() > p * (0.35 + 0.65 * density)) continue;
        const x = xx + (rnd() - 0.5) * step * 0.4;
        const s = slotAt(x);
        if (Math.abs(x) > 300 && rnd() < 0.4) continue;
        const clash = DISTRICT_IDS.slice(0, 6).some(k => Math.abs(x - DISTRICTS[k].x) < 34 && z0 > DISTRICTS[k].z - 34 && z0 < DISTRICTS[k].z + 60);
        if (clash) continue;
        B.box(x, z0 - rnd() * 14, step * (0.5 + rnd() * 0.32), hMin + rnd() ** 1.5 * (hMax - hMin), 14 + rnd() * 10, { d: s.d, seed: rnd() * 90, cell: 3.6 + rnd() * 1.2, occ: 0.46 + rnd() * 0.22, delay: Math.min(1, 0.15 + s.near * 0.7 + rnd() * 0.15) });
      }
    }
    // the ridge: distance only, a few windows
    for (let xx = -760; xx <= 760; xx += 40) {
      if (rnd() > 0.7 * (0.4 + 0.6 * density)) continue;
      B.box(xx + rnd() * 20, -640 - rnd() * 240, 22 + rnd() * 24, 40 + rnd() ** 2 * 96, 20, { d: NEAR_BANK, seed: rnd() * 90, cell: 7, occ: 0.2, delay: rnd() });
    }
  }

  landmarks(B, S) {
    const at = k => ({ i: DISTRICT_IDS.indexOf(k), x: DISTRICTS[k].x, z: DISTRICTS[k].z });
    const top = h => GROUND + h;
    { // Data Quay: two long halls with cooling stacks
      const { i, x, z } = at('data');
      B.box(x - 6, z, 78, 26, 30, { d: i, seed: 4, cell: 5.2, occ: 0.95 });
      B.box(x + 40, z + 14, 30, 17, 24, { d: i, seed: 9, cell: 4.4, occ: 0.9, delay: 0.1 });
      for (let k = 0; k < 4; k++) B.add(new THREE.CylinderGeometry(4.2, 5.6, 11, 14, 1).translate(x - 34 + k * 13, top(31), z - 4), { d: i, blind: true });
      S.put('data', x - 6, top(27.5), z + 15.2, 10.5);
    }
    { // City Clinic: the tower everyone looks for, with the green cross
      const { i, x, z } = at('clinic');
      B.box(x, z, 30, 82, 24, { d: i, seed: 12, cell: 4.1, occ: 0.86 });
      B.box(x, z + 8, 66, 20, 34, { d: i, seed: 15, cell: 4.1, occ: 0.8, delay: 0.12 });
      B.box(x, z + 12.6, 5, 17, 1.2, { d: i, y0: top(84), glow: 2 });
      B.box(x, z + 12.6, 17, 5, 1.2, { d: i, y0: top(90), glow: 2 });
      S.put('clinic', x, top(68.5), z + 12.4, 6.6);
    }
    { // Ward B: slab, wing and a helipad mast
      const { i, x, z } = at('ward');
      B.box(x - 6, z, 46, 54, 20, { d: i, seed: 21, cell: 4, occ: 0.82 });
      B.box(x + 26, z + 8, 24, 30, 30, { d: i, seed: 24, cell: 4, occ: 0.8, delay: 0.1 });
      B.add(new THREE.CylinderGeometry(11, 11, 1.4, 20).translate(x + 26, top(32), z + 8), { d: i, blind: true });
      S.put('ward', x - 6, top(55), z + 10.4, 11);
    }
    { // Central: the vaulted station hall and its clock
      const { i, x, z } = at('public');
      B.add(new THREE.CylinderGeometry(24, 24, 58, 32, 1, false, Math.PI / 2, Math.PI).rotateX(Math.PI / 2).translate(x - 6, top(6), z), { d: i, seed: 31, cell: 4.6, occ: 0.9 });
      B.box(x - 6, z, 52, 6, 58, { d: i, seed: 33, cell: 4.6, occ: 0.9 });
      B.box(x + 30, z + 12, 12, 62, 12, { d: i, seed: 36, cell: 4.2, occ: 0.55, delay: 0.1 });
      B.add(new THREE.ConeGeometry(10, 15, 4).rotateY(Math.PI / 4).translate(x + 30, top(69.5), z + 12), { d: i, blind: true });
      B.add(new THREE.CylinderGeometry(4.4, 4.4, 0.8, 24).rotateX(Math.PI / 2).translate(x + 30, top(54), z + 18.6), { d: i, glow: 1, blind: true });
      S.put('public', x - 6, top(31.5), z + 29, 10);
    }
    { // Watch: the control tower
      const { i, x, z } = at('security');
      B.box(x, z, 11, 62, 11, { d: i, seed: 41, cell: 3.8, occ: 0.7 });
      B.add(new THREE.CylinderGeometry(17, 11, 11, 8).translate(x, top(67), z), { d: i, seed: 44, cell: 4.2, occ: 1 });
      B.box(x, z, 15, 3, 15, { d: i, y0: top(72.5), occ: 0 });
      B.box(x, z + 6, 40, 12, 28, { d: i, seed: 47, cell: 4, occ: 0.75, delay: 0.14 });
      S.put('security', x, top(76.5), z + 6, 10);
    }
    { // Dispatch: the radio mast (drawn as wire) over its exchange building
      const { i, x, z } = at('voice');
      B.box(x, z, 40, 24, 24, { d: i, seed: 51, cell: 4, occ: 0.85 });
      for (const [h, w] of [[52, 9], [74, 7], [92, 5]]) B.box(x, z, w, 2.2, w, { d: i, y0: top(h), glow: 1 });
      B.box(x, z, 1.4, 12, 1.4, { d: i, y0: top(98), glow: 1 });
      S.put('voice', x, top(25.5), z + 12.4, 10);
    }
    { // Branch: a small clinic on its own hill, six kilometres out
      const { i, x, z } = at('branch');
      B.add(new THREE.SphereGeometry(1, 28, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(190, 40, 90).translate(x, GROUND, z), { d: NEAR_BANK, blind: true });
      B.box(x, z + 6, 54, 22, 20, { d: i, y0: top(36), seed: 61, cell: 5.4, occ: 0.9 });
      B.box(x, z + 16.6, 4, 13, 1.2, { d: i, y0: top(77), glow: 2 });
      B.box(x, z + 16.6, 13, 4, 1.2, { d: i, y0: top(81.5), glow: 2 });
      S.put('branch', x, top(59.5), z + 16.4, 14);
    }
  }

  /** Mast lattice and bridge: thin lines in the same light ink as the outlines. */
  wires() {
    const P = [];
    const seg = (a, b) => P.push(...a, ...b);
    const { x, z } = DISTRICTS.voice;
    const w = h => 11 * (1 - h / 104) + 0.8;
    for (const [sx, sz] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) seg([x + sx * w(24), GROUND + 24, z + sz * w(24)], [x + sx * w(100), GROUND + 100, z + sz * w(100)]);
    for (let h = 24; h < 98; h += 9) {
      const [a, b] = [w(h), w(h + 9)];
      seg([x - a, GROUND + h, z + a], [x + b, GROUND + h + 9, z + b]);
      seg([x + a, GROUND + h, z + a], [x - b, GROUND + h + 9, z + b]);
      seg([x - a, GROUND + h, z + a], [x + a, GROUND + h, z + a]);
    }
    // cable-stayed bridge between the banks
    const bx = BRIDGE;
    const zMid = (RIVER.z0 + RIVER.z1) / 2;
    const deck = GROUND + 9;
    for (const dx of [-4, 4]) {
      seg([bx + dx, deck, RIVER.z0 + 24], [bx + dx, deck, RIVER.z1 - 24]);
      seg([bx + dx, GROUND, zMid], [bx + dx * 0.4, GROUND + 58, zMid]);
      for (let k = 1; k <= 6; k++) for (const s of [-1, 1]) seg([bx + dx * 0.4, GROUND + 60 - k * 3, zMid], [bx + dx, deck, zMid + s * k * 10]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    return new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: lin(INKS.haze).multiplyScalar(0.35), fog: false }));
  }

  /** Headlights on the bridge and both embankments. The number on the road follows the city glow. */
  traffic(add, density) {
    const n = Math.round(150 * (0.5 + 0.5 * density));
    const rnd = prng(5);
    const seed = new Float32Array(n * 4);
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) seed.set([i % 3, rnd(), 0.012 + rnd() * 0.02, rnd()], i * 4);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aS', new THREE.BufferAttribute(seed, 4));
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false,
      uniforms: { time: this.u.time, glow: this.u.glow, px: { value: 1 }, head: { value: lin(INKS.paper) }, tail: { value: lin(INKS.sodium) } },
      vertexShader: `attribute vec4 aS; uniform float time; uniform float glow; uniform float px; varying float vOn; varying float vTail;
        void main(){
          float dir = mod(floor(aS.w * 97.0), 2.0) * 2.0 - 1.0;
          float a = fract(aS.y + time * aS.z * dir);
          vec3 p = aS.x < 0.5 ? vec3(${BRIDGE.toFixed(1)} + dir * 1.8, ${(GROUND + 10).toFixed(1)}, mix(${(RIVER.z0 + 24).toFixed(1)}, ${(RIVER.z1 - 24).toFixed(1)}, a))
                 : aS.x < 1.5 ? vec3(-420.0 + a * 840.0, ${(GROUND + 1).toFixed(1)}, ${(RIVER.z0 + 9).toFixed(1)} + dir * 2.0)
                              : vec3(-420.0 + a * 840.0, ${(GROUND + 1).toFixed(1)}, ${(RIVER.z1 - 9).toFixed(1)} + dir * 2.0);
          vOn = step(aS.w, 0.06 + glow * 1.0);
          vTail = step(0.0, dir);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = 2.2 * px * vOn;
        }`,
      fragmentShader: 'uniform vec3 head; uniform vec3 tail; varying float vOn; varying float vTail; void main(){ if (vOn < 0.5) discard; gl_FragColor = vec4(mix(head, tail, vTail) * 1.6, 1.0); }',
    });
    this.cars = add(new THREE.Points(g, m));
    this.cars.frustumCulled = false;
  }

  setPixelRatio(pr) {
    this.sky.material.uniforms.px.value = pr;
    this.cars.material.uniforms.px.value = pr;
  }

  /** states: { districtKey: 'ok' | 'degraded' | 'down' | 'unknown' } */
  setDistricts(states) { for (const k of DISTRICT_IDS) this.states[k] = states[k] || 'unknown'; }

  /** Jump to the current states without the slow fade (new shift, title screen). */
  settle() { for (const k of DISTRICT_IDS) this.levels[k] = LIT[this.states[k]]; }

  /** 0..1, from the light that is really out there right now (not from the target state). */
  get glow() { return DISTRICT_IDS.reduce((a, k) => a + this.levels[k], 0) / DISTRICT_IDS.length; }

  /** Districts that work again but are still dark because nobody was looking (see frame). */
  get waiting() { return DISTRICT_IDS.filter(k => LIT[this.states[k]] - this.levels[k] > 0.2); }

  /** Yaw and pitch that look at a district's landmark from (x, z), eye height y. */
  lookAt(id, x, z, y = 1.68) {
    const d = DISTRICTS[id];
    const top = GROUND + { data: 26, clinic: 62, ward: 42, public: 44, security: 52, voice: 58, branch: 58 }[id];
    const dx = d.x - x;
    const dz = d.z - z;
    return { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(top - y, Math.hypot(dx, dz)) };
  }

  /**
   * seen: false while something covers the view; hold: districts the restoration sequence has not reached yet. Lights
   * that come back wait until they can be seen; lights that go out do not wait. The state itself is never delayed:
   * LEDs, screens and the HUD show it at once.
   */
  frame(dt, { seen = true, hold = null } = {}) {
    if (!this.calm) this.t += dt;
    this.u.time.value = this.t;
    DISTRICT_IDS.forEach((k, i) => {
      const want = LIT[this.states[k]];
      const now = this.levels[k];
      if (want > now) { if (seen && !hold?.has(k)) this.levels[k] = Math.min(want, now + dt / 2.6); } else if (want < now) this.levels[k] = Math.max(want, now - dt / 0.7);
      let v = this.levels[k];
      // a degraded service wavers: slow (0.5 Hz) and shallow, never a strobe
      if (this.states[k] === 'degraded') v *= this.calm ? 0.86 : 0.86 + 0.14 * Math.sin(this.t * 3.1 + i);
      this.u.level.value[i] = v;
    });
    const g = this.glow;
    this.u.glow.value = g;
    this.u.level.value[NEAR_BANK] = g;
  }
}
