// Holographic topology above the network table: the live logical network, coloured by state. The whole table is four
// draw calls (field, links, nodes, labels), and geometry is rebuilt only when the picture changes.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { canvas, FONT } from './textures.js';
import { INKS } from '../brand/inks.js';
import { onTable } from '../content/topology.js';

const CENTER = new THREE.Vector3(0, 0.9, 1.0);
const KIND_Y = { router: 0.95, switch: 0.68, bridge: 0.55, host: 0.38, fleet: 0.4 };
const SHAPES = {
  router: () => new THREE.OctahedronGeometry(0.085, 0),
  switch: () => new THREE.BoxGeometry(0.14, 0.045, 0.09),
  bridge: () => new THREE.CylinderGeometry(0.055, 0.055, 0.03, 12),
  fleet: () => new THREE.IcosahedronGeometry(0.07, 0),
  host: () => new THREE.SphereGeometry(0.05, 12, 8),
};
const ink = (hex, k) => new THREE.Color(hex).multiplyScalar(k);
const LIVE = ink(INKS.data, 1.9);
const FAULT = ink(INKS.fault, 1.9);
const WARN = ink(INKS.sodium, 1.8);
const DEAD = ink(INKS.fault, 0.5);
const STEM = ink(INKS.haze, 0.16);
const COLS = 2;
const ROWS = 24;
const [LW, LH] = [512, 64];

/** Every vertex of `g` gets the node centre and a colour; the shader turns it about the centre. */
function tag(g, centre, color) {
  const n = g.attributes.position.count;
  const c = new Float32Array(n * 3);
  const k = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { c.set([centre.x, centre.y, centre.z], i * 3); k.set([color.r, color.g, color.b], i * 3); }
  g.setAttribute('aC', new THREE.BufferAttribute(c, 3));
  g.setAttribute('aK', new THREE.BufferAttribute(k, 3));
  g.deleteAttribute('uv');
  return g;
}

export class Holo {
  constructor(parent) {
    this.group = new THREE.Group();
    this.group.position.copy(CENTER);
    parent.add(this.group);
    this.sig = '';
    this.t = 0;
    this.time = { value: 0 };
    const field = new THREE.Mesh(new THREE.CircleGeometry(1.4, 56), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { t: this.time, ink: { value: new THREE.Color(INKS.data) } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform float t; uniform vec3 ink; varying vec2 vUv;
        void main(){ vec2 c = (vUv - 0.5) * 2.0; float r = length(c); if (r > 1.0) discard;
          float sweep = mod(atan(c.y, c.x) - t * 0.9, 6.2831853) / 6.2831853;
          float grid = max(1.0 - smoothstep(0.0, 0.035, abs(fract(c.x * 6.0) - 0.5) * 2.0 - 0.0), 1.0 - smoothstep(0.0, 0.035, abs(fract(c.y * 6.0) - 0.5) * 2.0));
          float g = 0.05 + pow(1.0 - sweep, 14.0) * 0.16 + grid * 0.10 + smoothstep(0.985, 1.0, r) * 0.4;
          gl_FragColor = vec4(ink * g, 1.0); }`,
    }));
    field.rotation.x = -Math.PI / 2;
    field.position.y = 0.002;
    this.group.add(field);
    this.light = new THREE.PointLight(INKS.data, 1.8, 6, 2);
    this.light.position.set(0, 0.9, 0);
    this.group.add(this.light);

    const live = { transparent: true, depthWrite: false };
    this.nodes = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
      uniforms: { t: this.time },
      vertexShader: `uniform float t; attribute vec3 aC; attribute vec3 aK; varying vec3 vK;
        void main(){ float a = t * 0.8 + aC.x * 7.0; mat2 r = mat2(cos(a), -sin(a), sin(a), cos(a));
          vec3 p = position; p.xz = r * p.xz; vec3 n = normal; n.xz = r * n.xz;
          p.y += sin(t * 1.5 + aC.x * 9.0 + aC.z * 5.0) * 0.008;
          vK = aK * (0.75 + 0.35 * n.y);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(aC + p, 1.0); }`,
      fragmentShader: 'varying vec3 vK; void main(){ gl_FragColor = vec4(vK, 1.0); }',
    }));
    this.edges = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true, ...live, blending: THREE.AdditiveBlending }));
    this.sheet = canvas(COLS * LW, ROWS * LH);
    this.labelTex = new THREE.CanvasTexture(this.sheet);
    this.labelTex.colorSpace = THREE.SRGBColorSpace;
    this.labels = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
      ...live,
      uniforms: { map: { value: this.labelTex } },
      vertexShader: 'attribute vec3 aC; varying vec2 vUv; void main(){ vUv = uv; vec4 p = modelViewMatrix * vec4(aC, 1.0); p.xy += position.xy; gl_Position = projectionMatrix * p; }',
      fragmentShader: 'uniform sampler2D map; varying vec2 vUv; void main(){ vec4 c = texture2D(map, vUv); if (c.a < 0.05) discard; gl_FragColor = vec4(c.rgb * 1.7, c.a); }',
    }));
    for (const m of [this.nodes, this.edges, this.labels]) { m.frustumCulled = false; this.group.add(m); }
    this.labels.renderOrder = 11;
  }

  place(d) {
    const [x, z] = onTable(d);
    return new THREE.Vector3(x * 1.32, KIND_Y[d.kind] ?? 0.3, z * 1.2);
  }

  sync(eng) {
    const st = eng.s;
    const devs = Object.values(st.devices).filter(d => d.powered !== false);
    const storm = new Set();
    for (const [, s] of eng.storms()) for (const id of s) storm.add(id);
    const bad = new Set();
    for (const f of st.flows) if (!st.flowState[f.id]?.ok) bad.add(f.from);
    const links = Object.values(st.links).map(l => { const s = eng.linkStatus(l.id); return { l, k: storm.has(l.id) ? 's' : !s.up ? 'd' : s.mismatch ? 'm' : 'u' }; });
    const sig = `${devs.map(d => `${d.id}${d.hostname}${bad.has(d.id) ? '!' : ''}`).join()}|${links.map(x => x.l.id + x.k).sort().join()}`;
    if (sig === this.sig) return;
    this.sig = sig;
    const at = new Map(devs.map(d => [d.id, this.place(d)]));

    const nodeGeo = devs.map(d => { const g = (SHAPES[d.kind] || SHAPES.host)(); return tag(g.index ? g.toNonIndexed() : g, at.get(d.id), bad.has(d.id) ? FAULT : LIVE); });
    this.swap(this.nodes, nodeGeo);

    const tube = (a, b, r, color) => {
      const g = new THREE.TubeGeometry(new THREE.LineCurve3(a, b), 1, r, 4, false).toNonIndexed();
      const n = g.attributes.position.count;
      const c = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) c.set([color.r, color.g, color.b], i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(c, 3));
      return g;
    };
    const edgeGeo = devs.map(d => { const p = at.get(d.id); return tube(new THREE.Vector3(p.x, 0, p.z), p, 0.002, STEM); });
    for (const { l, k } of links) {
      const [a, b] = [at.get(l.a.dev), at.get(l.b.dev)];
      if (a && b) edgeGeo.push(tube(a, b, k === 's' ? 0.011 : 0.006, { s: FAULT, d: DEAD, m: WARN, u: LIVE }[k]));
    }
    this.swap(this.edges, edgeGeo);

    const x = this.sheet.getContext('2d');
    x.clearRect(0, 0, this.sheet.width, this.sheet.height);
    x.textBaseline = 'middle';
    const labelGeo = devs.slice(0, COLS * ROWS).map((d, i) => {
      const [cx, cy] = [(i % COLS) * LW, Math.floor(i / COLS) * LH];
      x.font = `800 50px ${FONT.display}`;
      const w = Math.min(LW - 8, x.measureText(d.hostname).width + 28);
      x.fillStyle = 'rgba(6,13,24,0.72)';
      x.fillRect(cx + 2, cy + 2, w, LH - 4);
      x.fillStyle = bad.has(d.id) ? INKS.fault : INKS.paper;
      x.fillText(d.hostname, cx + 16, cy + LH / 2 + 3, LW - 24);
      const hw = (w + 4) * 0.00046;
      const hh = LH * 0.00046;
      const g = new THREE.PlaneGeometry(hw * 2, hh * 2).toNonIndexed();
      const uv = g.attributes.uv;
      for (let k = 0; k < uv.count; k++) uv.setXY(k, (cx + uv.getX(k) * (w + 4)) / this.sheet.width, 1 - (cy + (1 - uv.getY(k)) * LH) / this.sheet.height);
      const p = at.get(d.id);
      const c = new Float32Array(uv.count * 3);
      for (let k = 0; k < uv.count; k++) c.set([p.x, p.y + 0.125, p.z], k * 3);
      g.setAttribute('aC', new THREE.BufferAttribute(c, 3));
      return g;
    });
    this.labelTex.needsUpdate = true;
    this.swap(this.labels, labelGeo);
  }

  swap(mesh, parts) {
    mesh.geometry.dispose();
    mesh.geometry = parts.length ? mergeGeometries(parts, false) : new THREE.BufferGeometry();
    for (const g of parts) g.dispose();
  }

  frame(dt) {
    this.t += dt;
    this.time.value = this.t;
  }
}
