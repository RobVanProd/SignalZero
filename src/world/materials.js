// Shared materials, a static-geometry batcher (one draw call per material) and an atlas for signs and faceplates
// (one draw call for all of them, two where some are see-through and others are not).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { canvas, floorTexture, perforatedTexture, wallTexture, ceilingTexture } from './textures.js';
import { toonMaterial, INK } from './style.js';

let cache = null;

/**
 * Colours are paint, not light: they are lit by roomlight.js and printed by the ink pass, so what matters is how light
 * or dark they are. `power*` and `lamp*` are fixtures: World sets their emissive level (never above 0.62, see
 * docs/ART_DIRECTION.md: only signal emits more than paper can reflect).
 */
export function materials() {
  if (cache) return cache;
  const floor = floorTexture();
  floor.repeat.set(10, 7.5);
  const perf = perforatedTexture();
  perf.repeat.set(2, 8);
  const flat = (color, o = {}) => toonMaterial({ color, ...o });
  const fixture = (emissive, level = 0) => toonMaterial({ color: 0x3a444c, emissive, emissiveIntensity: level });
  cache = {
    floor: toonMaterial({ map: floor }),
    floorB: toonMaterial({ map: floor, color: 0xe6eef2 }),
    perforated: toonMaterial({ map: perf }),
    wall: toonMaterial({ map: wallTexture() }),
    wallDark: flat(0x26323c),
    ceiling: toonMaterial({ map: ceilingTexture() }),
    trim: flat(0x2c3a46),
    frame: flat(0x161f28),
    rackSide: flat(0x1a242e),
    rackInner: flat(0x070b10),
    device: flat(0x2a3641),
    blank: flat(0x121a22),
    rail: flat(0x46535e),
    desk: flat(0x2a3540),
    wood: flat(0x7a4c2c),
    deskTop: flat(0x56636d),
    plastic: flat(0x141b22),
    plasticLight: flat(0xb9bdb6),
    fabric: flat(0x22384a),
    chrome: flat(0x77848e),
    tray: flat(0x4a5863),
    paper: flat(0xe9dfc8),
    plant: flat(0x2f6b4c),
    planter: flat(0x2b3640),
    paintSodium: flat(0xffa53b),
    paintPaper: flat(0xd9d0ba),
    paintBlue: flat(0x4f93b5),
    powerRoom: fixture(INK.paper),
    powerLobby: fixture(0xffc98a),
    powerEast: fixture(INK.paper),
    lampWarm: fixture(0xffc98a, 0.62),
    strip: fixture(0xbfd6e0, 0.34),
    stripAmber: fixture(INK.sodium, 0.55),
    doorLamp: fixture(INK.fault, 3.0),
  };
  return cache;
}

/** Collects static meshes and merges them per material. */
export class Batcher {
  constructor() { this.groups = new Map(); }

  add(geometry, material, matrix) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    if (matrix) g.applyMatrix4(matrix);
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (!this.groups.has(material)) this.groups.set(material, []);
    this.groups.get(material).push(g);
  }

  box(w, h, d, x, y, z, material, rotY = 0, uvScale = null) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (uvScale) {
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * uvScale[0], uv.getY(i) * uvScale[1]);
    }
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rotY, 0)), new THREE.Vector3(1, 1, 1));
    this.add(g, material, m);
  }

  mesh(object) {
    object.updateMatrixWorld(true);
    this.add(object.geometry, object.material, object.matrixWorld);
  }

  /** Moves every static mesh of a finished group into the batch; meshes marked `userData.live` stay in the scene. */
  absorb(group) {
    group.updateMatrixWorld(true);
    const move = [];
    group.traverse(o => { if (o.isMesh && !o.userData.live) move.push(o); });
    for (const o of move) { this.add(o.geometry, o.material, o.matrixWorld); o.removeFromParent(); }
  }

  build(parent) {
    for (const [mat, list] of this.groups) {
      const m = new THREE.Mesh(mergeGeometries(list, false), mat);
      m.matrixAutoUpdate = false;
      parent.add(m);
    }
    this.groups.clear();
  }
}

/** Packs small canvases into one texture and draws all their planes as a single mesh. */
export class Atlas {
  constructor(width = 2048) { this.w = width; this.items = []; }

  /**
   * art: { map: canvas, emissive?: canvas, solid?: true }. object: THREE.Object3D that carries the plane's position and
   * rotation. `solid` art has no see-through parts. It becomes a mesh of its own, so that its material can write depth.
   */
  plane(art, w, h, object) {
    object.updateMatrixWorld(true);
    this.items.push({ art, geo: new THREE.PlaneGeometry(w, h).toNonIndexed(), matrix: object.matrixWorld.clone() });
  }

  build(parent, make) {
    if (!this.items.length) return;
    const pad = 4;
    const slots = new Map();
    const arts = [...new Set(this.items.map(i => i.art))].sort((a, b) => b.map.height - a.map.height);
    let x = 0;
    let y = 0;
    let row = 0;
    for (const a of arts) {
      const c = a.map;
      if (x + c.width > this.w) { x = 0; y += row + pad; row = 0; }
      slots.set(a, { x, y, w: c.width, h: c.height });
      x += c.width + pad;
      row = Math.max(row, c.height);
    }
    const H = y + row;
    const sheet = key => {
      const c = canvas(this.w, H);
      const g = c.getContext('2d');
      for (const [a, s] of slots) if (a[key]) g.drawImage(a[key], s.x, s.y);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      return t;
    };
    const place = it => {
      const s = slots.get(it.art);
      const uv = it.geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (s.x + uv.getX(i) * s.w) / this.w, 1 - (s.y + (1 - uv.getY(i)) * s.h) / H);
      return it.geo.applyMatrix4(it.matrix);
    };
    const map = sheet('map'), emissive = arts.some(a => a.emissive) ? sheet('emissive') : null;
    for (const solid of [true, false]) {
      const items = this.items.filter(it => !!it.art.solid === solid);
      if (!items.length) continue;
      const mesh = new THREE.Mesh(mergeGeometries(items.map(place), false), make(map, emissive, solid));
      mesh.matrixAutoUpdate = false;
      parent.add(mesh);
    }
    this.items = [];
  }
}
