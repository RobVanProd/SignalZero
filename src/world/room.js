// Architecture: operations floor, window wall, lobby, Sector B corridor and room, luminaires, cable trays, signs.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { ROOM, CORRIDOR, SECTOR_B, LOBBY, DOOR_B, TRAY_SEGMENTS, RACK, RACKS } from './layout.js';
import { signArt, drawMark, canvas, FONT } from './textures.js';
import { roomUniforms } from './roomlight.js';
import { INKS } from '../brand/inks.js';
import { PLACE } from '../brand/halden.js';

/** Glass is drawn the way a drafter draws it: two diagonal strokes per pane. `frost` prints a band of the same strokes. */
function glassMaterial(frost = 0) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, premultipliedAlpha: true,
    uniforms: { ...roomUniforms, frost: { value: frost } },
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform vec4 rlPower; uniform float frost; varying vec3 vW;
      float stroke(float s, float a, float b){ return smoothstep(a, a + 0.01, s) * (1.0 - smoothstep(b - 0.01, b, s)); }
      void main(){
        float s = mod(vW.x + 12.0, 2.4) - (vW.y - 1.0) * 0.42;
        float g = stroke(s, 0.96, 1.10) + stroke(s, 1.18, 1.25);
        float light = 0.35 + 0.65 * rlPower.x;
        vec3 c = vec3(0.50, 0.78, 0.92) * (0.0035 + 0.013 * g) * light;
        float a = 0.0;
        if (frost > 0.0 && abs(vW.y - 1.25) < 0.17) {
          float f = step(0.45, fract((vW.x - vW.y * 0.52) * 5.0));
          a = 0.45 * f;
          c += vec3(0.55, 0.62, 0.62) * (0.05 + 0.20 * rlPower.y) * a;
        }
        gl_FragColor = vec4(c, a);
      }`,
  });
}

/** A plane for the sign atlas: position, rotation about y, or flat on the floor. */
export function placed(x, y, z, rotY = 0, flat = false) {
  const o = new THREE.Object3D();
  o.position.set(x, y, z);
  if (flat) o.rotation.set(-Math.PI / 2, 0, rotY); else o.rotation.y = rotY;
  return o;
}

export function buildRoom(scene, M, B, E, signs) {
  const root = new THREE.Group();
  root.name = 'room';
  const east = new THREE.Group();
  east.name = 'east';
  scene.add(root, east);
  const colliders = [];
  const wall = (b, x0, z0, x1, z1, h, mat = M.wall) => {
    const w = Math.abs(x1 - x0) || 0.2;
    const d = Math.abs(z1 - z0) || 0.2;
    b.box(w, h, d, (x0 + x1) / 2, h / 2, (z0 + z1) / 2, mat, 0, [Math.max(w, d) / 4, 1]);
    colliders.push({ x0: Math.min(x0, x1) - 0.1, x1: Math.max(x0, x1) + 0.1, z0: Math.min(z0, z1) - 0.1, z1: Math.max(z0, z1) + 0.1 });
  };
  const floor = (b, x0, x1, z0, z1, mat, y = 0) => {
    const o = placed((x0 + x1) / 2, y, (z0 + z1) / 2, 0, true);
    o.updateMatrixWorld(true);
    b.add(new THREE.PlaneGeometry(x1 - x0, z1 - z0), mat, o.matrixWorld);
  };

  // ---------------- floors
  floor(B, ROOM.x0, ROOM.x1, ROOM.z0, ROOM.z1, M.floor);
  floor(B, -7.65, -6.45, -6.4, -1.6, M.perforated, 0.004);
  floor(E, CORRIDOR.x0, CORRIDOR.x1, CORRIDOR.z0, CORRIDOR.z1, M.floorB, 0.001);
  floor(E, SECTOR_B.x0, SECTOR_B.x1, SECTOR_B.z0, SECTOR_B.z1, M.floorB, 0.001);

  // ---------------- wayfinding: painted lines, drawn like traces on a board, from the lobby door to each place of work
  const line = (pts, mat, b = B) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, z0] = pts[i];
      const [x1, z1] = pts[i + 1];
      const len = Math.hypot(x1 - x0, z1 - z0) + 0.045;
      b.box(0.09, 0.003, len, (x0 + x1) / 2, 0.006, (z0 + z1) / 2, mat, Math.atan2(x1 - x0, z1 - z0));
    }
  };
  line([[5.6, 4.55], [5.6, 3.9], [5.0, 3.3], [-2.4, 3.3], [-3.0, 2.7], [-3.0, -3.4], [-3.6, -4.0], [-6.3, -4.0]], M.paintBlue);
  line([[5.8, 4.55], [5.8, 3.8], [5.1, 3.1], [-2.3, 3.1], [-2.8, 2.6], [-2.8, -2.9], [-2.3, -3.4], [-1.5, -3.4]], M.paintSodium);
  line([[6.0, 4.55], [6.0, -5.9], [6.6, -6.5], [11.9, -6.5]], M.paintPaper);
  line([[12.1, -6.5], [19.4, -6.5]], M.paintPaper, E);
  const paint = (text, x, z, w, rot = 0, fg = '#d9d0ba') => signs.plane(signArt(text, { w: Math.round(w * 340), h: 88, fg, size: 80, weight: 900 }), w, w * 88 / Math.round(w * 340), placed(x, 0.009, z, rot, true));
  paint('RACKS A-F', -4.75, -3.72, 1.5, 0, '#7fb4cc');
  paint('DISPATCH', -1.55, -3.12, 1.1, 0, INKS.sodium);
  paint('SECTOR B', 9.2, -6.22, 1.3);
  { // district number, large, where the shift starts
    const c = canvas(1024, 620);
    const x = c.getContext('2d');
    x.fillStyle = 'rgba(217,208,186,0.55)';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.font = `900 720px ${FONT.display}`;
    x.fillText('04', 512, 352);
    signs.plane({ map: c }, 2.0, 2.0 * 620 / 1024, placed(0, 0.008, 4.05, 0, true));
  }

  // ---------------- ceilings
  const ceil = (b, x0, x1, z0, z1, y) => b.box(x1 - x0, 0.1, z1 - z0, (x0 + x1) / 2, y + 0.05, (z0 + z1) / 2, M.ceiling, 0, [(x1 - x0) / 1.2, (z1 - z0) / 1.2]);
  ceil(B, ROOM.x0, ROOM.x1, ROOM.z0, ROOM.z1, ROOM.h);
  ceil(E, CORRIDOR.x0, CORRIDOR.x1, CORRIDOR.z0, CORRIDOR.z1, CORRIDOR.h);
  ceil(E, SECTOR_B.x0, SECTOR_B.x1, SECTOR_B.z0, SECTOR_B.z1, SECTOR_B.h);

  // ---------------- main room walls
  wall(B, ROOM.x0, ROOM.z0, ROOM.x0, ROOM.z1, ROOM.h); // west
  wall(B, ROOM.x0, ROOM.z1, ROOM.x1, ROOM.z1, ROOM.h); // south
  wall(B, ROOM.x1, DOOR_B.z1, ROOM.x1, ROOM.z1, ROOM.h); // east, with the Sector B door gap
  wall(B, ROOM.x1, ROOM.z0, ROOM.x1, DOOR_B.z0, ROOM.h);
  B.box(0.2, ROOM.h - 2.7, DOOR_B.z1 - DOOR_B.z0, ROOM.x1, 2.7 + (ROOM.h - 2.7) / 2, (DOOR_B.z0 + DOOR_B.z1) / 2, M.wall);
  // north window wall: sill, header, mullions, transom, glass
  B.box(ROOM.x1 - ROOM.x0, 0.45, 0.3, 0, 0.225, ROOM.z0, M.trim);
  B.box(ROOM.x1 - ROOM.x0, 0.35, 0.3, 0, ROOM.h - 0.175, ROOM.z0, M.trim);
  colliders.push({ x0: ROOM.x0, x1: ROOM.x1, z0: ROOM.z0 - 0.3, z1: ROOM.z0 + 0.25 });
  for (let x = ROOM.x0; x <= ROOM.x1 + 0.01; x += 2.4) B.box(0.09, ROOM.h, 0.16, x, ROOM.h / 2, ROOM.z0 + 0.02, M.frame);
  B.box(ROOM.x1 - ROOM.x0, 0.06, 0.12, 0, 2.45, ROOM.z0 + 0.03, M.frame);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(ROOM.x1 - ROOM.x0, ROOM.h - 0.8), glassMaterial());
  glass.position.set(0, 0.45 + (ROOM.h - 0.8) / 2, ROOM.z0 + 0.02);
  glass.renderOrder = 5;
  root.add(glass);

  // baseboard strips and pilasters
  B.box(LOBBY.x0 - ROOM.x0 - 0.2, 0.025, 0.02, (ROOM.x0 + LOBBY.x0) / 2, 0.08, ROOM.z1 - 0.11, M.strip);
  B.box(0.02, 0.025, ROOM.z1 - ROOM.z0 - 0.2, ROOM.x0 + 0.11, 0.08, 0, M.strip);
  for (const z of [-7.4, -0.6, 3.6, 7.4]) B.box(0.35, ROOM.h, 0.5, ROOM.x0 + 0.17, ROOM.h / 2, z, M.trim);
  for (const x of [-9.4, 3.3]) B.box(0.5, ROOM.h, 0.35, x, ROOM.h / 2, ROOM.z1 - 0.17, M.trim);

  // ---------------- lobby partition (glass) with a door gap
  const frosted = glassMaterial(1);
  const partition = (x0, x1) => {
    const g = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, 3.2), frosted);
    g.position.set((x0 + x1) / 2, 1.6, LOBBY.z0);
    g.renderOrder = 5;
    root.add(g);
    B.box(x1 - x0, 0.06, 0.08, (x0 + x1) / 2, 3.2, LOBBY.z0, M.frame);
    B.box(x1 - x0, 0.06, 0.08, (x0 + x1) / 2, 0.03, LOBBY.z0, M.frame);
    colliders.push({ x0, x1, z0: LOBBY.z0 - 0.12, z1: LOBBY.z0 + 0.12 });
  };
  partition(LOBBY.x0, LOBBY.doorX0);
  partition(LOBBY.doorX1, LOBBY.x1);
  for (const x of [LOBBY.x0, LOBBY.doorX0, LOBBY.doorX1, LOBBY.x1 - 0.04]) B.box(0.07, 3.2, 0.1, x, 1.6, LOBBY.z0, M.frame);
  B.box(LOBBY.x1 - LOBBY.x0, ROOM.h - 3.2, 0.12, (LOBBY.x0 + LOBBY.x1) / 2, 3.2 + (ROOM.h - 3.2) / 2, LOBBY.z0, M.wallDark);
  B.box(0.12, 3.2, ROOM.z1 - LOBBY.z0, LOBBY.x0, 1.6, (LOBBY.z0 + ROOM.z1) / 2, M.wallDark);
  colliders.push({ x0: LOBBY.x0 - 0.12, x1: LOBBY.x0 + 0.12, z0: LOBBY.z0, z1: ROOM.z1 });
  signs.plane(signArt('GUEST LOBBY', { w: 640, h: 112 }), 3.0, 0.525, placed(8.6, 3.72, LOBBY.z0 - 0.065, Math.PI));
  signs.plane(signArt('NETWORK OPERATIONS', { w: 900, h: 112, sub: 'STAFF ONLY' }), 3.6, 0.45, placed(8.6, 3.72, LOBBY.z0 + 0.065));

  // ---------------- corridor and Sector B
  wall(E, CORRIDOR.x0, CORRIDOR.z0, CORRIDOR.x1, CORRIDOR.z0, CORRIDOR.h);
  wall(E, CORRIDOR.x0, CORRIDOR.z1, CORRIDOR.x1, CORRIDOR.z1, CORRIDOR.h);
  for (let x = CORRIDOR.x0 + 0.8; x < CORRIDOR.x1; x += 1.4) E.box(0.9, 0.03, 0.18, x, CORRIDOR.h - 0.02, (CORRIDOR.z0 + CORRIDOR.z1) / 2, M.powerEast);
  const S = SECTOR_B;
  wall(E, S.x0, S.z0, S.x1, S.z0, S.h);
  wall(E, S.x0, S.z1, S.x1, S.z1, S.h);
  wall(E, S.x1, S.z0, S.x1, S.z1, S.h);
  wall(E, S.x0, S.z0, S.x0, CORRIDOR.z0, S.h);
  wall(E, S.x0, CORRIDOR.z1, S.x0, S.z1, S.h);
  E.box(0.2, S.h - CORRIDOR.h, CORRIDOR.z1 - CORRIDOR.z0, S.x0, CORRIDOR.h + (S.h - CORRIDOR.h) / 2, (CORRIDOR.z0 + CORRIDOR.z1) / 2, M.wall);
  for (let x = S.x0 + 1.5; x < S.x1 - 0.5; x += 2.5) for (let z = S.z0 + 1.5; z < S.z1 - 0.5; z += 3) E.box(1.2, 0.03, 0.3, x, S.h - 0.02, z, M.powerEast);
  signs.plane(signArt('SECTOR B', { w: 640, h: 128, bg: INKS.ink, sub: 'WARD AND SECURITY', border: INKS.sodium }), 1.9, 0.38, placed(ROOM.x1 - 0.12, 3.12, (DOOR_B.z0 + DOOR_B.z1) / 2, -Math.PI / 2));

  // Sector B sliding door (animated)
  const door = new THREE.Group();
  const leaf = new THREE.Mesh(new RoundedBoxGeometry(0.08, 2.6, DOOR_B.z1 - DOOR_B.z0, 2, 0.02), M.trim);
  leaf.position.y = 1.3;
  const slot = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.9, 0.42), M.frame);
  slot.position.set(0, 1.7, 0);
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.05, 1.2), M.doorLamp);
  lamp.position.set(0, 2.62, 0);
  door.add(leaf, slot, lamp);
  door.position.set(ROOM.x1 - 0.02, 0, (DOOR_B.z0 + DOOR_B.z1) / 2);
  root.add(door);

  // ---------------- luminaires (main room, lobby) and the ring over the network table
  for (let x = -9; x <= 9; x += 3.6) {
    for (let z = -6.5; z <= 7; z += 3.4) {
      if (x > LOBBY.x0 && z > LOBBY.z0) continue;
      B.box(1.6, 0.04, 0.22, x, ROOM.h - 0.04, z, M.powerRoom);
      B.box(1.7, 0.05, 0.3, x, ROOM.h - 0.01, z, M.trim);
    }
  }
  for (let x = 6; x <= 11; x += 2.5) B.box(0.9, 0.04, 0.9, x, ROOM.h - 0.03, 6.8, M.powerLobby);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.03, 6, 72), M.strip);
  ring.rotation.x = Math.PI / 2;
  ring.position.set(0, ROOM.h - 0.08, 1.0);
  B.mesh(ring);

  // ---------------- cable trays
  const rung = new THREE.BoxGeometry(0.4, 0.02, 0.03);
  for (const [a, b] of TRAY_SEGMENTS) {
    const A = new THREE.Vector3(...a);
    const Z = new THREE.Vector3(...b);
    const T = Math.max(A.x, Z.x) > ROOM.x1 ? E : B;
    const len = A.distanceTo(Z);
    const dir = Z.clone().sub(A).normalize();
    const yaw = Math.atan2(dir.x, dir.z);
    const mid = A.clone().lerp(Z, 0.5);
    for (const side of [-0.2, 0.2]) T.box(0.025, 0.07, len, mid.x + Math.cos(yaw) * side, mid.y, mid.z - Math.sin(yaw) * side, M.tray, yaw);
    const n = Math.max(2, Math.floor(len / 0.3));
    for (let i = 0; i <= n; i++) {
      const p = A.clone().lerp(Z, i / n);
      T.add(rung, M.tray, new THREE.Matrix4().compose(p.setY(p.y - 0.03), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw + Math.PI / 2, 0)), new THREE.Vector3(1, 1, 1)));
    }
    const hangers = Math.max(1, Math.floor(len / 1.8));
    for (let i = 0; i <= hangers; i++) {
      const p = A.clone().lerp(Z, i / hangers);
      const top = p.y > 3 ? ROOM.h : p.y > 2.8 ? SECTOR_B.h : p.x < ROOM.x1 ? ROOM.h : CORRIDOR.h;
      if (top - p.y > 0.05) T.box(0.012, top - p.y, 0.012, p.x, (top + p.y) / 2, p.z, M.tray);
    }
  }
  B.box(0.2, 0.08, RACKS.length * RACK.w + 0.2, RACK.x - RACK.d / 2 - 0.1, 0.04, -4.0, M.trim);

  // ---------------- the name on the wall
  {
    const c = canvas(2048, 600);
    const x = c.getContext('2d');
    drawMark(x, 0, 10, 580);
    x.fillStyle = INKS.paper;
    x.textBaseline = 'alphabetic';
    x.font = `900 300px ${FONT.display}`;
    x.fillText('NETWORK', 560, 236);
    x.fillText('OPERATIONS', 560, 482);
    x.font = `600 58px ${FONT.sans}`;
    x.fillStyle = INKS.sodium;
    if ('letterSpacing' in x) x.letterSpacing = '4px';
    x.fillText(`${PLACE.org.toUpperCase()} · DISTRICT 04`, 566, 576);
    signs.plane({ map: c }, 8.6, 8.6 * 600 / 2048, placed(-3.0, 2.25, ROOM.z1 - 0.12, Math.PI));
  }

  return { root, east, door, doorLamp: lamp, colliders };
}
