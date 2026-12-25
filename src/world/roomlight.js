// The light inside the building, computed from the plan of the room instead of from a dozen point lights:
// luminaires (follow the power), moonlight through the window (hard mullion shadows, shadows of the furniture),
// and the light of the city, which comes in from below and lights the ceiling. One formula for every surface, so it
// costs the same on every quality tier, and it changes with the state of the network.
import * as THREE from 'three';
import { ROOM, CORRIDOR, SECTOR_B, LOBBY, RACK } from './layout.js';
import { INKS } from '../brand/inks.js';

/** x: operations room, y: lobby, z: corridor and Sector B (0..1 each), w: city glow (0..1). */
export const roomUniforms = {
  rlPower: { value: new THREE.Vector4(0, 0, 0, 0) },
  rlSodium: { value: new THREE.Color(INKS.sodium) },
};

const f = n => (Number.isInteger(n) ? `${n}.0` : String(n));
const v3 = (...a) => `vec3(${a.map(f).join(',')})`;
/** Direction to the moon; the sky draws it in the same place (city.js). */
export const MOON = new THREE.Vector3(-0.36, 0.32, -0.876).normalize();

export const ROOM_LIGHT_GLSL = `
uniform vec4 rlPower; uniform vec3 rlSodium;
varying vec3 vRlPos;
float rlWindow(vec2 q, float s){
  float m = smoothstep(0.045 - s, 0.045 + s, abs(mod(q.x + 13.2, 2.4) - 1.2));
  float t = smoothstep(0.03 - s, 0.03 + s, abs(q.y - 2.45));
  float b = smoothstep(0.45 - s, 0.45 + s, q.y) * (1.0 - smoothstep(3.85 - s, 3.85 + s, q.y));
  return m * t * b * step(abs(q.x), 12.0);
}
float rlClear(vec3 P, vec3 inv, vec3 lo, vec3 hi){
  vec3 a = (lo - P) * inv; vec3 b = (hi - P) * inv;
  vec3 mn = min(a, b); vec3 mx = max(a, b);
  return min(min(mx.x, mx.y), mx.z) > max(max(max(mn.x, mn.y), mn.z), 0.03) ? 0.0 : 1.0;
}
float rlDrum(vec3 P, vec3 D, vec3 c, float r){ // upright cylinder: centre of its foot is c.xy = (x, z), c.z = height
  vec2 o = P.xz - c.xy; vec2 d = D.xz;
  float a = dot(d, d); float b = dot(o, d); float q = b * b - a * (dot(o, o) - r * r);
  if (q <= 0.0) return 1.0;
  float t0 = (-b - sqrt(q)) / a;
  return t0 > 0.02 && P.y + D.y * t0 < c.z ? 0.0 : 1.0;
}
float rlBox(vec2 p, vec2 c, vec2 h){ vec2 d = abs(p - c) - h; return length(max(d, 0.0)); }
vec3 roomLight(vec3 P, vec3 N){
  bool noc = abs(P.x) < ${f(ROOM.x1 + 0.2)} && abs(P.z) < ${f(ROOM.z1 + 0.2)};
  bool lobby = noc && P.x > ${f(LOBBY.x0)} && P.z > ${f(LOBBY.z0)};
  float H = noc ? ${f(ROOM.h)} : P.x < ${f(CORRIDOR.x1)} ? ${f(CORRIDOR.h)} : ${f(SECTOR_B.h)};
  float pw = noc ? (lobby ? rlPower.y : rlPower.x) : rlPower.z;
  vec2 pitch = noc ? vec2(3.6, 3.4) : vec2(2.5, 3.0);
  vec2 k = 0.5 + 0.5 * cos(6.28318 * (P.xz - (noc ? vec2(-9.0, -6.5) : vec2(20.5, -9.5))) / pitch);
  float drop = clamp((H - P.y) / H, 0.0, 1.0);
  float side = 1.0 - abs(N.y);
  // luminaires: even on the floor, scalloped high on the walls, a little bounce on the ceiling
  float facing = N.y < -0.3 ? 0.20 : 0.52 + 0.48 * N.y;
  float pool = mix(k.x * k.y, 1.0, 0.45 + 0.45 * drop);
  if (side > 0.7) pool = mix(abs(N.x) > 0.7 ? k.y : k.x, 1.0, 0.25 + 0.55 * drop) * (1.25 - 0.55 * drop);
  vec3 L = (lobby ? vec3(1.0, 0.74, 0.46) : vec3(0.80, 0.94, 1.0)) * pw * facing * pool * 0.40;
  // what the eye still sees in the dark
  L += vec3(0.42, 0.72, 0.92) * (0.050 + 0.018 * N.y) * (1.0 - 0.35 * pw);
  // corners and furniture hold less light
  vec2 wd = noc ? vec2(${f(ROOM.x1)}, ${f(ROOM.z1)}) - abs(P.xz) : vec2(9.0);
  vec3 d3 = vec3(wd.x, min(P.y, H - P.y), wd.y) + abs(N) * 10.0;
  float ao = 0.55 + 0.45 * smoothstep(0.0, 1.1, min(d3.x, min(d3.y, d3.z)));
  if (N.y > 0.7 && P.y < 0.06) {
    float s = noc
      ? min(min(rlBox(P.xz, vec2(${f(RACK.x)}, -4.0), vec2(0.5, 2.4)), rlBox(P.xz, vec2(0.0, -5.0), vec2(1.2, 0.36))), min(length(P.xz - vec2(0.0, 1.0)) - 1.6, rlBox(P.xz, vec2(9.6, 0.0), vec2(0.36, 0.95))))
      : min(rlBox(P.xz, vec2(23.5, -9.0), vec2(1.0, 0.36)), rlBox(P.xz, vec2(27.0, -3.2), vec2(0.6, 0.3)));
    ao *= 0.42 + 0.58 * smoothstep(0.0, 0.8, s);
  }
  L *= ao;
  if (noc) {
    float dz = P.z + ${f(-ROOM.z0)};
    // moonlight: a hard pattern of panes, with the racks and the desk standing in it
    vec3 M = ${v3(+MOON.x.toFixed(4), +MOON.y.toFixed(4), +MOON.z.toFixed(4))};
    float nm = dot(N, M);
    float moon = nm > 0.0 ? nm * rlWindow(vec2(P.x + M.x / -M.z * dz, P.y + M.y / -M.z * dz), 0.012 + dz * 0.003) : 0.0;
    if (moon > 0.0) {
      vec3 inv = 1.0 / M;
      moon *= rlClear(P, inv, ${v3(RACK.x - 0.5, 0, -6.42)}, ${v3(RACK.frontX - 0.02, RACK.h, -1.58)})
            * rlClear(P, inv, vec3(-1.3, 0.70, -5.43), vec3(1.3, 0.77, -4.57)) * rlClear(P, inv, vec3(-1.25, 0.28, -5.40), vec3(1.25, 0.72, -5.36))
            * rlClear(P, inv, vec3(-0.94, 0.90, -5.22), vec3(0.94, 1.26, -5.10)) * rlDrum(P, M, vec3(0.0, 1.0, 0.90), 1.5);
    }
    L += vec3(0.50, 0.80, 1.0) * moon * mix(0.36, 0.14, max(pw, rlPower.w));
    // the city: a wide warm source below the sill. It reaches the ceiling, the walls and everything that faces it
    float e = 0.5 * (1.0 - N.z) * (0.42 + 0.58 * side) / (1.0 + dz * dz * 0.030);
    float w = rlWindow(vec2(P.x, clamp(P.y + N.y * 0.24 * dz, 0.6, 3.7)), 0.06 + dz * 0.075);
    L += rlSodium * rlPower.w * e * mix(w, 1.0, smoothstep(3.0, 9.0, dz)) * (0.6 + 0.4 * ao) * 1.05;
  }
  return L;
}`;

/** Adds the room light to a toon shader (called from the shared onBeforeCompile hook in style.js). */
export function installRoomLight(sh) {
  Object.assign(sh.uniforms, roomUniforms);
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vRlPos;')
    .replace('#include <project_vertex>', '#include <project_vertex>\nvRlPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${ROOM_LIGHT_GLSL}`);
}
