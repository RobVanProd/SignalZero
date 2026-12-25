// "Night Ink": the world is an ink drawing printed from separate plates. The blue plate is always there. The sodium
// plate prints only where city light falls, the fault plate only where an alarm lamp does. Live signal (link LEDs,
// traffic, screens, lit windows) is not printed at all: it keeps its colour and glows. See docs/ART_DIRECTION.md.
import * as THREE from 'three';
import { INKS, PLATES, hexNum } from '../brand/inks.js';
import { installRoomLight } from './roomlight.js';

/** Print inks (sRGB hex numbers). THREE.Color converts them to the linear working space for shaders. */
export const INK = Object.fromEntries(Object.entries(INKS).map(([k, v]) => [k, hexNum(v)]));

let gradient = null;
/** Three-band cel ramp shared by every toon material. */
export function toonGradient() {
  if (gradient) return gradient;
  const d = new Uint8Array([54, 54, 54, 255, 140, 140, 140, 255, 255, 255, 255, 255]);
  gradient = new THREE.DataTexture(d, 3, 1, THREE.RGBAFormat);
  gradient.minFilter = THREE.NearestFilter;
  gradient.magFilter = THREE.NearestFilter;
  gradient.generateMipmaps = false;
  gradient.needsUpdate = true;
  return gradient;
}

/** Reflected light can never be brighter than paper; only emitted light (signal) can. */
export const PAPER_MAX = 0.62;
const LIT = 'vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;';
function inkLit(mat) {
  mat.onBeforeCompile = sh => {
    installRoomLight(sh);
    sh.fragmentShader = sh.fragmentShader.replace(LIT, `
       vec3 litInk = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + diffuseColor.rgb * roomLight(vRlPos, transformNormalByInverseViewMatrix(normal, viewMatrix));
       float litPk = max(max(litInk.r, litInk.g), litInk.b);
       litInk *= min(1.0, ${PAPER_MAX.toFixed(3)} / max(litPk, 1e-4));
       vec3 outgoingLight = litInk + totalEmissiveRadiance;`);
  };
  mat.customProgramCacheKey = () => 'ink-lit';
  return mat;
}

/** A cel-shaded material lit by the room (roomlight.js) and capped at paper brightness. */
export function toonMaterial(o = {}) { return inkLit(new THREE.MeshToonMaterial({ gradientMap: toonGradient(), ...o })); }

const ramp = list => list.map(hex => new THREE.Color(hex));
const FAULT_RAMP = ['#0a0a14', '#2b0d1c', '#7d1a34', '#e2485c', '#ffd8cc'];

// Ink pass. Inputs: the HDR scene colour and its depth buffer. Outputs the printed frame (still linear HDR):
//  1. outlines: the screen-space Laplacian of 1/z is zero on any plane, so it fires only at silhouettes and creases;
//  2. non-signal pixels become a tone (five bands, halftone between them) and a plate, chosen by the colour of the
//     light that falls there: blue by default, sodium for city light, fault for alarm lamps. The second plate has
//     its own screen angle, as on a press;
//  3. pixels brighter than the signal threshold (emissives) keep their own colour, so only signal glows.
export const InkShader = {
  uniforms: {
    tDiffuse: { value: null },
    tDepth: { value: null },
    res: { value: new THREE.Vector2(1, 1) },
    near: { value: 0.05 },
    far: { value: 3000 },
    px: { value: 1 },
    cell: { value: 4.5 },
    exposure: { value: 9.0 },
    chroma: { value: 0.16 },
    sigLo: { value: 0.75 },
    sigHi: { value: 1.25 },
    lineFar: { value: 140 },
    blue: { value: ramp(PLATES.blue) },
    warm: { value: ramp(PLATES.sodium) },
    red: { value: ramp(FAULT_RAMP) },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    #include <packing>
    uniform sampler2D tDiffuse; uniform sampler2D tDepth;
    uniform vec2 res; uniform float near; uniform float far; uniform float px; uniform float cell;
    uniform float exposure; uniform float chroma; uniform float sigLo; uniform float sigHi; uniform float lineFar;
    uniform vec3 blue[5]; uniform vec3 warm[5]; uniform vec3 red[5];
    varying vec2 vUv;
    float dep(vec2 uv){ return texture2D(tDepth, uv).x; }
    float iz(float d){ return -1.0 / perspectiveDepthToViewZ(d, near, far); }
    float dots(mat2 m){ return length(fract(m * (gl_FragCoord.xy / cell)) - 0.5) * 1.4142; }
    void main(){
      vec3 col = texture2D(tDiffuse, vUv).rgb;
      float dc = dep(vUv);
      if (dc >= 0.999999) { gl_FragColor = vec4(col, 1.0); return; } // the sky prints itself
      vec2 o = px / res;
      float ic = iz(dc);
      float l = iz(dep(vUv - vec2(o.x, 0.0))), r = iz(dep(vUv + vec2(o.x, 0.0)));
      float d = iz(dep(vUv - vec2(0.0, o.y))), u = iz(dep(vUv + vec2(0.0, o.y)));
      float a = iz(dep(vUv + o)), b = iz(dep(vUv - o)), e = iz(dep(vUv + vec2(o.x, -o.y))), f = iz(dep(vUv + vec2(-o.x, o.y)));
      float lap = abs(l + r + u + d - 4.0 * ic) + 0.5 * abs(a + b + e + f - 4.0 * ic);
      float rel = lap / max(ic, 1e-6);
      float sil = max(max(abs(l - r), abs(u - d)), max(abs(a - b), abs(e - f))) / max(ic, 1e-6);
      float zv = 1.0 / ic;
      float edge = smoothstep(0.0025, 0.007, rel) * (1.0 - smoothstep(lineFar * 0.4, lineFar, zv));
      edge = max(edge, smoothstep(0.06, 0.18, sil) * (1.0 - smoothstep(lineFar * 3.0, lineFar * 7.0, zv)));

      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      float peak = max(col.r, max(col.g, col.b));
      float sig = smoothstep(sigLo, sigHi, peak);
      float t = 1.0 - exp(-lum * exposure);
      // tone: dot area tracks the fraction between two bands, screen at 30 degrees
      float x = t * 4.0;
      float fl = floor(x);
      int q = int(clamp(fl + step(dots(mat2(0.866, -0.5, 0.5, 0.866)), sqrt(x - fl) * 0.98), 0.0, 4.0));
      // plate: how warm is the light here? screen at 75 degrees
      float w = smoothstep(0.16, 0.62, (col.r - col.b) / max(peak, 1e-4));
      float hot = w * (1.0 - smoothstep(0.10, 0.26, col.g / max(col.r, 1e-4)));
      float second = step(dots(mat2(0.259, -0.966, 0.966, 0.259)), sqrt(w) * 1.02);
      vec3 base = mix(blue[q], hot > 0.5 ? red[q] : warm[q], second);
      vec3 hue = clamp(col / max(lum, 1e-4), 0.0, 2.2);
      base *= mix(vec3(1.0), hue, chroma * smoothstep(0.02, 0.25, t));
      // scratchboard rule: in shadow the line is scratched out in a light ink, in light it is drawn in dark ink
      vec3 lineCol = q < 2 ? mix(mix(blue[2], blue[3], 0.42), mix(warm[2], warm[3], 0.35), second) : blue[0];
      base = mix(base, lineCol, edge * 0.9);
      gl_FragColor = vec4(mix(base, col, sig), 1.0);
    }`,
};

// Print pass (after bloom): plate register, paper grain, ink vignette and a soft shoulder for HDR signal, so
// emissives saturate like fluorescent ink instead of clipping. A broken city is printed slightly out of register.
export const PrintShader = {
  uniforms: {
    tDiffuse: { value: null },
    time: { value: 0 },
    alarm: { value: 0 },
    res: { value: new THREE.Vector2(1, 1) },
    shift: { value: 1.0 },
    vig: { value: new THREE.Color(INK.ink) },
    fault: { value: new THREE.Color(INK.fault) },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float time; uniform float alarm; uniform vec2 res; uniform float shift;
    uniform vec3 vig; uniform vec3 fault; varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    vec3 shoulder(vec3 c){ vec3 k = max(c - 0.8, 0.0); return min(c, 0.8) + 0.2 * (1.0 - exp(-k / 0.2)); }
    void main(){
      vec2 s = shift / res;
      vec3 col;
      col.r = texture2D(tDiffuse, vUv + vec2(s.x, s.y * 0.5)).r;
      col.g = texture2D(tDiffuse, vUv).g;
      col.b = texture2D(tDiffuse, vUv - vec2(s.x * 0.5, 0.0)).b;
      vec2 c = vUv - 0.5;
      float v = smoothstep(0.62, 0.12, dot(c, c) * 1.7);
      col = mix(vig * 0.6, col, mix(0.72, 1.0, v));
      col = shoulder(col);
      // grain is added in display space (gamma 2.2) so it stays even in the shadows instead of exploding there
      vec3 g22 = pow(max(col, 0.0), vec3(1.0 / 2.2));
      float g = hash(floor(vUv * res / 1.5) + floor(time * 8.0) * 7.13) - 0.5;
      float fibre = hash(floor(vUv * res / vec2(9.0, 2.0)) + 3.1) - 0.5;
      g22 += g * 0.022 + fibre * 0.012;
      gl_FragColor = vec4(pow(max(g22, 0.0), vec3(2.2)), 1.0);
    }`,
};
