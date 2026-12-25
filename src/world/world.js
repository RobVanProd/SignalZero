// Assembles the 3D operations centre and keeps it in sync with the network engine.
import * as THREE from 'three';
import { createRenderer, setupPost, resize, render, applyStep } from './renderer.js';
import { INK, toonMaterial } from './style.js';
import { roomUniforms, MOON } from './roomlight.js';
import { materials, Batcher, Atlas } from './materials.js';
import { buildRoom } from './room.js';
import { buildRacks, buildDesk, buildHoloBase, buildVideoWall, buildLobby, buildSectorB, buildDemarc, LedBank, hitbox } from './props.js';
import { Cables, Packets } from './cables.js';
import { Holo } from './holo.js';
import { City } from './city.js';
import { Controls } from './controls.js';
import { Governor } from './governor.js';
import { light } from './leds.js';
import { drawTerminal, drawDashboard, drawSkyline, drawNumber, drawLog, drawCctv, drawKiosk, drawPhone, SCR } from './screens.js';
import { PLACES, STATIONS, RACK, RACK_DEVICES, ROOM, DOOR_B, SECTOR_B, CORRIDOR, VIEWS, LOBBY_JACKS } from './layout.js';
import { districtStates, roomPower, ROOM_LEVEL } from '../brand/halden.js';
import { PATCH_PANEL } from '../content/district.js';
import { stpRecord, carries } from '../engine/switching.js';
import { fmtIp } from '../engine/ipv4.js';
import { wallClock } from '../engine/engine.js';
import { hostAddr } from '../engine/routing.js';

// LED inks (HDR so they clear the signal threshold): phosphor = healthy, sodium = attention, fault, data = traffic
const ink = (hex, k) => new THREE.Color(hex).multiplyScalar(k);
const C = {
  off: new THREE.Color(0, 0, 0),
  green: ink(INK.phosphor, 1.7),
  amber: ink(INK.sodium, 1.8),
  red: ink(INK.fault, 2.0),
  blue: ink(INK.data, 1.9),
  sys: ink(INK.phosphor, 0.44), // the wide status bars are twenty times the area of a port LED
};
const ease = (from, to, k) => from + (to - from) * Math.min(1, k);

export class World {
  /** opts: { auto: adapt the picture to the machine, calm: reduced motion } */
  constructor(container, qName, { auto = false, calm = false } = {}) {
    this.ctx = createRenderer(container, qName);
    this.q = this.ctx.q;
    this.calm = calm;
    this.governor = auto ? new Governor() : null;
    const renderer = this.ctx.renderer;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(INK.ink);
    this.camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.05, 3000);
    this.scene.add(this.camera);
    this.t = 0;
    this.disorder = 0;
    this.beacon = 0;
    this.power = { room: 0.08, lobby: 0.08, east: 0.08 };
    this.powerTarget = { room: 0.08, lobby: 0.08, east: 0.08 };
    const M = (this.M = materials());
    const root = (this.root = new THREE.Group());
    this.scene.add(root);

    // Static geometry goes into two batches so that everything behind the Sector B door can be skipped while it is shut.
    const B = new Batcher();
    const E = new Batcher();
    const faces = new Atlas();
    const signs = new Atlas();
    const facesE = new Atlas(1024);
    const signsE = new Atlas(1024);
    const room = (this.room = buildRoom(this.scene, M, B, E, signs));
    const leds = (this.leds = new LedBank());
    const hits = (this.hits = []);
    const racks = buildRacks(root, M, B, faces, signs, leds, hits);
    this.anchors = racks.anchors;
    this.patchPorts = racks.patchPorts;
    this.kvm = racks.kvm;
    this.dispatchScreens = buildDesk(root, M, B, PLACES['DISPATCH-01'].desk, { monitors: 3, lamp: true, width: 2.6 }).screens;
    hits.push(hitbox(root, 2.4, 0.9, 0.9, new THREE.Vector3(0, 1.0, -5.05), 'DISPATCH-01'));
    this.anchors['DISPATCH-01|eth0'] = { p: new THREE.Vector3(...PLACES['DISPATCH-01'].nic), out: [0, 0, -1] };
    buildHoloBase(M, B);
    hits.push(hitbox(root, 2.8, 1.2, 2.8, new THREE.Vector3(0, 0.9, 1.0), 'HOLO'));
    const vw = buildVideoWall(root, M, B);
    this.wallScreens = vw.screens;
    this.supScreens = vw.deskScreens;
    hits.push(hitbox(root, 0.6, 2.4, 6, new THREE.Vector3(ROOM.x1 - 0.5, 2.4, 0), 'WALL'));
    const lobby = buildLobby(root, M, B, signs, leds, hits, this.anchors);
    this.kioskScreen = lobby.kioskScreen;
    this.rogue = lobby.rogue;
    this.rogueHit = lobby.rogueHit;
    hits.push(this.rogueHit);
    this.sb = buildSectorB(room.east, M, E, facesE, signsE, leds, hits, this.anchors);
    buildDemarc(M, B, signs, this.anchors);
    B.build(root);
    E.build(room.east);
    const faceMat = (map, emissiveMap) => toonMaterial({ map, emissiveMap, emissive: 0xffffff, emissiveIntensity: 1.6 });
    // signs are battery-backed: they stay readable in a power cut. A label with a ground of its own writes depth, or the ink
    // pass would draw the outlines of whatever is behind it across the name.
    const signMat = (map, _, solid) => toonMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.085, transparent: !solid, depthWrite: solid, polygonOffset: true, polygonOffsetFactor: -1 });
    faces.build(root, faceMat);
    signs.build(root, signMat);
    facesE.build(room.east, faceMat);
    signsE.build(room.east, signMat);
    leds.build(root);

    this.city = new City(this.scene, this.q, calm);
    this.cables = new Cables(this.scene, this.anchors, this.patchPorts);
    this.packets = new Packets(this.scene, this.q.particles, calm);
    this.holo = new Holo(this.scene);
    this.lights();
    this.dust();
    this.rain();

    this.controls = new Controls(this.camera, renderer.domElement);
    this.controls.colliders = [
      ...room.colliders,
      { x0: RACK.x - 0.6, x1: RACK.frontX + 0.1, z0: -6.45, z1: -1.55 },
      { x0: -1.4, x1: 1.4, z0: -5.55, z1: -4.55 },
      { circle: true, x: 0, z: 1.0, r: 1.65 },
      { x0: 8.9, x1: 10.4, z0: -1.1, z1: 1.1 },
      { x0: 8.85, x1: 9.55, z0: 7.3, z1: 7.95 },
      { x0: 11.1, x1: 12, z0: 5.3, z1: 7.9 },
      { x0: 20.4, x1: 21.6, z0: -11, z1: -10.5 },
      { x0: 22.3, x1: 24.7, z0: -9.5, z1: -8.55 },
      { x0: 26.25, x1: 27.75, z0: -3.65, z1: -2.75 },
      { x0: SECTOR_B.x1 - 0.5, x1: SECTOR_B.x1, z0: -8.6, z1: -4.4 },
      // outer bounds of corridor openings
      { x0: ROOM.x1 + 0.05, x1: CORRIDOR.x1, z0: CORRIDOR.z1 + 0.05, z1: CORRIDOR.z1 + 0.4 },
      { x0: ROOM.x1 + 0.05, x1: CORRIDOR.x1, z0: CORRIDOR.z0 - 0.4, z1: CORRIDOR.z0 - 0.05 },
    ];
    this.doorBlock = { active: true, x0: ROOM.x1 - 0.15, x1: ROOM.x1 + 0.2, z0: DOOR_B.z0, z1: DOOR_B.z1 };
    this.controls.dynamic = [this.doorBlock];
    this.doorOpen = 0;
    this.doorUnlocked = false;

    this.ctx.onScale = dpr => this.city.setPixelRatio(dpr);
    setupPost(this.ctx, this.scene, this.camera);
    addEventListener('resize', () => resize(this.ctx, this.camera));
    this.raycaster = new THREE.Raycaster();
    this.flowTimers = {};
    this.ledState = new Map();
    this.consoles = {};
    this.stormLinks = new Set();
  }

  /**
   * The luminaires, the moon and the city are computed in roomlight.js. Only five lamps are real lights: the two work
   * lamps that stay on during a power cut (racks, desk), the glow of the video wall and of the network table, and the
   * warning beacon. The first three follow the player into Sector B, where the same three jobs exist.
   */
  lights() {
    const s = this.scene;
    const spot = (color, k, dist, angle, soft) => { const l = new THREE.SpotLight(color, k, dist, angle, soft, 1.4); s.add(l, l.target); return l; };
    this.lamps = {
      racks: spot(0xd6ecf5, 34, 14, 0.62, 0.8),
      desk: spot(0xffc98a, 2.6, 5, 1.15, 0.9),
      wall: new THREE.PointLight(0x9fd4ea, 5, 7, 1.6),
      beacon: spot(INK.fault, 0, 16, 0.32, 0.4),
    };
    s.add(this.lamps.wall);
    this.lampPlaces = {
      noc: { racks: [[-4.6, ROOM.h - 0.1, -4.0], [-7.8, 1.0, -4.0]], desk: [[-1.0, 1.42, -5.06], [-0.7, 0, -4.7]], wall: [10.4, 2.3, 0] },
      east: { racks: [[21, SECTOR_B.h - 0.1, -7.6], [21, 1.2, -10.8]], desk: [[22.7, 1.42, -9.06], [23.0, 0, -8.7]], wall: [27.6, 1.9, -6.5] },
    };
    this.placeLamps('noc');
    const [bx, by, bz] = [ROOM.x0 + 0.35, ROOM.h - 0.35, 0.8];
    this.lamps.beacon.position.set(bx, by, bz);
    this.beaconBulb = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.16, 14), new THREE.MeshBasicMaterial({ color: 0x1a0508 }));
    this.beaconBulb.position.set(bx, by, bz);
    s.add(this.beaconBulb);
  }

  placeLamps(where) {
    if (this.lampsAt === where) return;
    this.lampsAt = where;
    const P = this.lampPlaces[where];
    this.lamps.racks.intensity = where === 'noc' ? 34 : 13; // the cabinet in Sector B is much closer to its lamp
    for (const k of ['racks', 'desk']) { this.lamps[k].position.set(...P[k][0]); this.lamps[k].target.position.set(...P[k][1]); }
    this.lamps.wall.position.set(...P.wall);
  }

  /** Dust hangs in the moonlight and in the lamp over the racks; it drifts on the GPU. */
  dust() {
    const n = 420;
    const p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) p.set([-11 + Math.random() * 22, Math.random() * 4, -8.8 + Math.random() * 12], i * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    this.dustMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { t: { value: 0 }, px: { value: 1 }, ...roomUniforms },
      vertexShader: `uniform float t; uniform float px; uniform vec4 rlPower; varying float vA;
        void main(){
          vec3 p = position;
          p.y = mod(p.y + t * 0.03, 4.0) + 0.1;
          p.x += sin(t * 0.3 + position.z * 7.0) * 0.12;
          float dz = p.z + 9.0;
          float y = p.y + ${(MOON.y / -MOON.z).toFixed(4)} * dz;
          float beam = step(0.45, y) * step(y, 3.85) * smoothstep(0.05, 0.12, abs(mod(p.x - ${(MOON.x / MOON.z).toFixed(4)} * dz + 13.2, 2.4) - 1.2));
          vA = 0.012 + 0.10 * beam * (1.0 - 0.7 * rlPower.w);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = clamp(9.0 * px / -mv.z, 1.0, 4.0 * px);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: 'varying float vA; void main(){ gl_FragColor = vec4(vec3(0.7, 0.9, 1.0) * vA, 1.0); }',
    });
    this.dustPts = new THREE.Points(g, this.dustMat);
    this.dustPts.frustumCulled = false;
    this.scene.add(this.dustPts);
  }

  /** Rain on the wind, drawn at the slope of the two strokes in the name. */
  rain() {
    this.rainMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { t: { value: 0 }, ...roomUniforms },
      vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform float t; uniform vec4 rlPower; varying vec2 vP;
        float h(float n){ return fract(sin(n * 12.9898) * 43758.5453); }
        void main(){
          float a = 0.0;
          for (int k = 0; k < 2; k++) {
            float s = k == 0 ? 6.0 : 3.2;
            vec2 g = vec2((vP.x - vP.y * 0.36) * s, vP.y * (k == 0 ? 0.55 : 0.32) + t * (k == 0 ? 1.7 : 1.1));
            float c = floor(g.x);
            float r = h(c + float(k) * 17.0);
            float y = fract(g.y + r * 7.0);
            float w = 1.0 - smoothstep(0.02, 0.06, abs(fract(g.x) - 0.5));
            a += smoothstep(0.0, 0.02, y) * (1.0 - smoothstep(0.02, 0.16, y)) * w * step(0.62, r) * (k == 0 ? 0.6 : 1.0);
          }
          gl_FragColor = vec4(mix(vec3(0.45, 0.75, 0.9), vec3(1.0, 0.72, 0.4), rlPower.w * 0.6) * a * 0.10, 1.0);
        }`,
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(ROOM.x1 - ROOM.x0, ROOM.h - 0.8), this.rainMat);
    m.position.set(0, 0.45 + (ROOM.h - 0.8) / 2, ROOM.z0 - 0.06);
    m.renderOrder = 4;
    this.scene.add(m);
  }

  // ------------------------------------------------------------------ engine sync
  /** Called after any change and a few times per second. view = { consoles, mission, flows, kioskState } */
  sync(eng, view = {}) {
    this.eng = eng;
    this.cables.sync(eng);
    this.holo.sync(eng);
    const st = eng.s;
    // door to Sector B
    this.doorUnlocked = st.devices['DIST-SW-B'].powered !== false;
    this.doorBlock.active = !this.doorUnlocked;
    this.room.doorLamp.material.emissive.setHex(this.doorUnlocked ? INK.phosphor : INK.fault);
    this.rogue.visible = !!st.devices['ROGUE-AP'] && (!!st.links.rogue || !!st.links.rogue2);
    for (const o of [this.rogue, this.rogueHit]) o.position.z = LOBBY_JACKS[st.links.rogue2 ? 'Gi0/10' : 'Gi0/9'][2]; // its visitor may move it
    // LEDs
    this.stormLinks = new Set();
    for (const [, set] of eng.storms()) for (const id of set) this.stormLinks.add(id);
    const busy = new Set();
    for (const f of st.flows) for (const h of st.flowState[f.id]?.links || []) busy.add(h.link);
    this.ledState.clear();
    for (const d of Object.values(st.devices)) {
      if (!['switch', 'router', 'bridge'].includes(d.kind) && d.id !== 'DOOR-CTRL') continue;
      for (const p of Object.values(d.ports)) {
        const key = `${d.id}|${p.name}`;
        const l = eng.linkAt(d.id, p.name);
        let s = 'off';
        if (d.powered === false) s = 'off';
        else if (p.errDisabled) s = 'err';
        else if (l && eng.linkStatus(l.id).up) {
          s = this.stormLinks.has(l.id) ? 'storm' : busy.has(l.id) ? 'busy' : 'up';
          if (d.kind === 'switch') {
            const v = p.mode === 'access' ? p.accessVlan : Object.keys(d.vlans).map(Number).find(x => carries(d, p, x) && x !== 1) ?? p.native;
            const rec = stpRecord(eng, d.id, v, p.name);
            if (rec && rec.st === 'blocking') s = 'blocking';
            else if (rec && (rec.st === 'listening' || rec.st === 'learning')) s = 'stp';
          }
          if (eng.linkStatus(l.id).mismatch) s = 'mismatch';
        }
        this.ledState.set(key, s);
      }
    }
    for (const p of PATCH_PANEL) {
      const cord = st.patch.cords.find(c => c.includes(p.id));
      let s = 'off';
      if (cord) {
        const id = `patch:${[...cord].sort().join('-')}`;
        s = st.links[id] && eng.linkStatus(id).up ? 'up' : 'amberSolid';
      }
      this.ledState.set(`patch|${p.id}`, s);
    }
    for (const id of ['CORE-SRV', 'CLINIC-APP', 'CLINIC-OLD', 'CCTV-NVR']) this.ledState.set(`${id}|power`, 'power');
    this.ledState.set('GUEST-AP|wlan0', eng.portUp('GUEST-AP', 'eth0') ? 'apblue' : 'off');
    const cams = st.flowState.cams;
    this.ledState.set('CAMERAS|dome', st.devices.CAMERAS.powered === false ? 'off' : cams?.ok ? 'rec' : 'err');
    this.ledState.set('DOOR-CTRL|eth0', st.devices['DOOR-CTRL'].powered === false ? 'off' : eng.portUp('DOOR-CTRL', 'eth0') ? 'up' : 'off');

    for (const d of RACK_DEVICES) if (d.role) this.ledState.set(`sys|${d.dev}`, st.devices[d.dev]?.powered === false ? 'off' : 'sys');
    this.ledState.set('sys|DIST-SW-B', st.devices['DIST-SW-B'].powered === false ? 'off' : 'sys');

    // the city and the room: both are lit by services that work
    const dist = districtStates(st);
    this.city.setDistricts(dist);
    const failing = st.flows.filter(f => !st.flowState[f.id]?.ok).length;
    this.alarmTarget = this.stormLinks.size ? 1 : failing ? Math.min(0.6, failing * 0.2) : 0;
    const mains = ROOM_LEVEL[roomPower(eng)];
    this.powerTarget = { room: mains, lobby: mains, east: this.doorUnlocked ? 1 : ROOM_LEVEL.emergency };

    // screens
    this.consoles = view.consoles || this.consoles;
    const flowRows = st.flows.map(f => ({ label: f.label, ok: !!st.flowState[f.id]?.ok, degraded: !!st.flowState[f.id]?.degraded }));
    const w = wallClock(st.t);
    const clock = `${String(w.hh).padStart(2, '0')}:${String(w.mm).padStart(2, '0')}`;
    const term = (scr, dev, title, os) => {
      const lines = this.consoles[dev] || ['', 'idle', 'walk up and press E to use this console'];
      const up = eng.portUp(dev, st.devices[dev]?.nic || 'eth0');
      drawTerminal(scr, title, lines, { os, status: up ? 'LINK' : 'NO LINK', statusColor: up ? SCR.phos : SCR.fault });
    };
    const goals = (view.mission?.goals || []).map(g => ({ label: g.label, ok: g.ok, word: g.ok ? 'DONE' : 'OPEN' }));
    const evidence = (view.mission?.evidence || []).map(g => ({ label: g.label, ok: g.ok, word: g.ok ? 'PROVEN' : 'TO PROVE' }));
    const upN = flowRows.filter(r => r.ok && !r.degraded).length;
    term(this.dispatchScreens[0], 'DISPATCH-01', 'DISPATCH-01 // cmd', 'windows');
    drawDashboard(this.dispatchScreens[1], 'Services', flowRows, clock);
    drawDashboard(this.dispatchScreens[2], view.mission?.title || 'Night shift', goals, view.mission?.code || '');
    drawNumber(this.wallScreens[0], { title: 'Night shift', big: clock, small: 'Network Operations, District 04', mark: true });
    drawDashboard(this.wallScreens[1], 'Services', flowRows);
    drawSkyline(this.wallScreens[2], dist);
    drawDashboard(this.wallScreens[3], view.mission?.title || 'No open incident', [...goals, ...evidence], view.mission?.code || '');
    drawNumber(this.wallScreens[4], { title: 'Services up', big: flowRows.length ? `${upN}/${flowRows.length}` : '--', small: upN === flowRows.length ? 'Every monitored service answers' : `${flowRows.length - upN} need work`, tone: upN === flowRows.length ? 'ok' : failing ? 'down' : 'degraded' });
    const logs = [];
    for (const d of Object.values(st.devices)) for (const e of (d.logging || []).slice(-10)) logs.push(e);
    logs.sort((a, b) => a.t - b.t);
    drawLog(this.wallScreens[5], 'Device log', logs.map(e => e.text.replace(/^\*\w+ \d+ /, '')));
    drawDashboard(this.supScreens[0], 'Services', flowRows, clock);
    drawTerminal(this.supScreens[1], 'Change log', st.changeLog.slice(-12).map(c => `${c.actor.slice(0, 8).padEnd(8)} ${c.desc}`));
    const kvmDev = view.kvm || 'CORE-SRV';
    term(this.kvm, kvmDev, `KVM // ${kvmDev}`, 'linux');
    const g = st.flowState.guest;
    const ka = hostAddr(eng, st.devices['GUEST-KIOSK']);
    drawKiosk(this.kioskScreen, { online: !!g?.ok, line: g ? (g.ok ? 'portal.example.net answers' : g.detail) : 'Guest services are not monitored yet', ip: ka.addr !== null ? fmtIp(ka.addr) : null });
    if (!this.doorUnlocked) return; // Sector B is dark and locked: nobody can see its screens
    term(this.sb.nurseScreens[0], 'NURSE-STATION', 'NURSE-STATION // cmd', 'windows');
    drawDashboard(this.sb.nurseScreens[1], 'Ward B', flowRows.filter(r => /Ward|Staff|voice|Camera/i.test(r.label)), clock);
    term(this.sb.laptopScreen, 'STAFF-LAPTOP', 'STAFF-LAPTOP // cmd', 'windows');
    const v = st.flowState.voice;
    drawPhone(this.sb.phoneScreen, st.devices['VOIP-PHONE'].powered === false ? { ok: false, text: 'NO POWER' } : { ok: !!v?.ok, text: v?.metric ? `MOS ${v.metric.mos.toFixed(1)}` : 'REGISTERING', text2: v?.metric ? `loss ${v.metric.loss.toFixed(1)}%  jit ${v.metric.jitter.toFixed(0)}ms` : '' });
    const camsDev = st.devices.CAMERAS;
    this.cctvState = { live: camsDev.powered === false ? 0 : cams?.metric?.reach ?? 0, total: camsDev.count };
    if (this.cctvSeen()) drawCctv(this.sb.cctv, this.cctvState.live, this.cctvState.total, this.calm ? 0 : Math.floor(this.t));
  }

  /** The camera wall is the largest canvas in the game: draw it only for someone who can see it. */
  cctvSeen() { return this.controls.pos.x > ROOM.x1 - 1 || !this.sb.cctv.draws; }

  /** Animate a command's packet path. */
  playProbe(eng, probe) {
    if (!probe || !probe.fwd) return;
    const fwdHops = (probe.fwd.hops || []).filter(h => h.kind === 'l2');
    const segs = this.cables.route(eng, fwdHops);
    const repHops = (probe.rep?.hops || []).filter(h => h.kind === 'l2');
    const back = this.cables.route(eng, repHops);
    const ok = probe.status === 'ok';
    const okKind = ok && !['net-unreachable', 'host-unreachable', 'ttl-exceeded', 'rst', 'port-unreachable'].includes(probe.kind);
    const replyColor = okKind ? INK.phosphor : INK.sodium;
    if (!segs.length) {
      const here = this.anchorOfDevice(eng, probe.fwd.at);
      if (here) this.packets.burst(here, INK.fault, 18);
      return;
    }
    this.packets.spawn(segs, {
      color: INK.paper, speed: 7, size: 0.07, trail: 5,
      then: () => {
        if (back.length) this.packets.spawn(back, { color: replyColor, speed: 7, size: 0.065, trail: 5, then: probe.replyLost ? () => this.burstAtEnd(back) : null });
        else if (!ok) this.burstAtEnd(segs);
      },
    });
  }

  burstAtEnd(segs) {
    const s = segs[segs.length - 1];
    const p = s.curve.getPointAt(s.rev ? 0 : 1);
    this.packets.burst(p, INK.fault, 18);
  }

  anchorOfDevice(eng, devId) {
    const d = eng.s.devices[devId];
    if (!d) return null;
    const a = this.anchors[`${devId}|${d.nic || 'eth0'}`] || Object.entries(this.anchors).find(([k]) => k.startsWith(devId + '|'))?.[1];
    return a ? a.p.clone() : null;
  }

  // ------------------------------------------------------------------ per frame
  /** Jump to the current state of the city and the room without fades (new shift, title screen). */
  settle() {
    this.city.settle();
    Object.assign(this.power, this.powerTarget);
    this.lit = this.powerTarget.room > 0.5;
    this.hold = null;
  }

  /** Stand where the result of an incident can be seen: a district through the window, the room, or the desk. */
  face(view) {
    const c = this.controls;
    if (VIEWS[view]) { const [x, z, yaw, pitch, fov] = VIEWS[view]; c.teleport(x, z, yaw, pitch); this.setFov(fov); return; }
    const x = 1.6;
    const z = -6.4;
    const { yaw, pitch } = this.city.lookAt(view, x, z);
    c.teleport(x, z, yaw, Math.min(0.2, pitch * 0.75));
    this.setFov(40);
  }

  /**
   * opts.seen: false while something covers the view (city lights that come back wait to be seen).
   * opts.draw: false when nothing of the 3D view is visible: state advances, no picture is made.
   */
  frame(dt, { seen = true, draw = true } = {}) {
    this.t += dt;
    const t = this.t;
    this.controls.update(dt);
    // power: luminaires come up in a second (once somebody can see it, like the city) and go down faster
    for (const k of ['room', 'lobby', 'east']) {
      const up = this.powerTarget[k] - this.power[k];
      if (k === 'room' && up > 0.5 && seen && !this.lit) this.onLights?.();
      if (k === 'room') this.lit = up <= 0.5;
      if (up <= 0 || seen) this.power[k] = ease(this.power[k], this.powerTarget[k], dt * (up > 0 ? 1.6 : 5));
    }
    this.city.frame(dt, { seen, hold: this.hold });
    if (!draw) return;
    const glow = this.city.glow;
    const brown = this.stormLinks.size && !this.calm ? 0.85 + 0.15 * Math.sin(t * 2.7) : 1;
    roomUniforms.rlPower.value.set(this.power.room * brown, this.power.lobby * brown, this.power.east, glow);
    this.M.powerRoom.emissiveIntensity = 0.02 + 0.6 * this.power.room * brown;
    this.M.powerLobby.emissiveIntensity = 0.02 + 0.6 * this.power.lobby * brown;
    this.M.powerEast.emissiveIntensity = 0.02 + 0.6 * this.power.east;
    // door to Sector B; behind it, everything is skipped until it opens
    this.doorOpen = this.calm ? Number(this.doorUnlocked) : ease(this.doorOpen, this.doorUnlocked ? 1 : 0, dt * 1.8);
    this.room.door.position.z = (DOOR_B.z0 + DOOR_B.z1) / 2 - this.doorOpen * 1.55;
    this.room.east.visible = this.doorOpen > 0.01 || this.controls.pos.x > ROOM.x1;
    this.placeLamps(this.controls.pos.x > ROOM.x1 + 2 ? 'east' : 'noc');
    this.blink(t);
    this.traffic(dt, t);
    this.packets.update(dt);
    if (!this.calm) { this.holo.frame(dt); this.rainMat.uniforms.t.value = t; this.dustMat.uniforms.t.value = t; }
    // beacon: only a switching loop starts it (half a turn per second, one flash per turn; with reduced motion it just shines)
    const turn = this.calm ? 0 : t * 2.2;
    this.beacon = ease(this.beacon, this.stormLinks.size ? 1 : 0, dt * 2);
    this.lamps.beacon.intensity = this.beacon * 70;
    this.lamps.beacon.target.position.set(ROOM.x0 + 0.35 + Math.cos(turn) * 5, 0, 0.8 + Math.sin(turn) * 5);
    this.beaconBulb.material.color.setRGB(0.05 + this.beacon * (1.4 + Math.cos(turn)), 0.012, 0.02);
    this.disorder = ease(this.disorder, this.stormLinks.size ? 1 : this.alarmTarget ? 0.45 : 0, dt * 1.5);
    render(this.ctx, this.scene, this.camera, this.calm ? 0 : t, this.disorder);
  }

  /** Title view: at the window, looking over the river to the clinic, drifting slowly. */
  stand(t) {
    const c = this.controls;
    const k = this.calm ? 0 : t;
    c.pos.set(3.1 + Math.sin(k * 0.045) * 0.35, 0, -5.9 + Math.cos(k * 0.06) * 0.12);
    c.yaw = 0.47 + Math.sin(k * 0.05) * 0.035;
    c.pitch = 0.05;
    this.setFov(46);
  }

  setFov(v) { if (Math.abs(this.camera.fov - v) > 0.01) { this.camera.fov = v; this.camera.updateProjectionMatrix(); } }
  easeFov(v, dt) { this.setFov(Math.abs(this.camera.fov - v) < 0.3 ? v : ease(this.camera.fov, v, dt * 5)); }

  /** Feed the time between two drawn frames to the governor (auto quality only). */
  pace(ms) {
    const step = this.governor?.push(ms);
    if (step !== null && step !== undefined) applyStep(this.ctx, step);
  }

  blink(t) {
    const phase = Math.floor(t * 8);
    if (phase === this.lastLedPhase) return;
    this.lastLedPhase = phase;
    for (const [key, s] of this.ledState) this.leds.set(key, C[light(s, phase, Math.random(), this.calm)]);
    this.leds.commit();
  }

  /** Packets on the wires: one traveller per monitored service, at the pace and in the colour of its health. */
  traffic(dt, t) {
    if (!this.eng || this.calm) return;
    const st = this.eng.s;
    for (const f of st.flows) {
      const fs = st.flowState[f.id];
      if (!fs || !fs.links?.length) continue;
      this.flowTimers[f.id] = (this.flowTimers[f.id] ?? Math.random()) - dt;
      if (this.flowTimers[f.id] > 0) continue;
      this.flowTimers[f.id] = fs.ok ? 1.1 + Math.random() * 0.5 : 2.2;
      const segs = this.cables.route(this.eng, fs.links);
      if (!segs.length) continue;
      const color = !fs.ok ? INK.fault : fs.degraded ? INK.sodium : INK.data;
      this.packets.spawn(segs, { color, speed: 5.5, size: 0.045, trail: 3, then: fs.ok ? null : () => this.burstAtEnd(segs) });
    }
    if (!this.stormLinks.size) return;
    this.cables.pulse(t);
    if (Math.random() < dt * 40) {
      const ids = [...this.stormLinks];
      const l = this.cables.links.get(ids[Math.floor(Math.random() * ids.length)]);
      if (l?.geo) this.packets.spawn([{ curve: l.curve, length: l.length, rev: Math.random() > 0.5 }], { color: INK.fault, speed: 14, size: 0.05, trail: 2 });
    }
  }

  /** Station under the reticle (raycast) or the nearest one in front of the player. */
  pick() {
    this.raycaster.setFromCamera(new THREE.Vector2(0, 0), this.camera);
    this.raycaster.far = 2.8;
    const visibleHits = this.hits.filter(h => h.userData.station !== 'ROGUE-AP' || this.rogue.visible);
    const hit = this.raycaster.intersectObjects(visibleHits, false)[0];
    // In the racks the boxes stand out from the devices, or every cord would hide the device it is plugged into. Seen from
    // above, the look enters one box and ends on the device below it: that one is meant.
    if (hit?.object.userData.front) {
      const at = this.raycaster.ray.at((hit.object.userData.front - this.raycaster.ray.origin.x) / this.raycaster.ray.direction.x, new THREE.Vector3());
      hit.object = visibleHits.find(h => h.userData.front && Math.abs(h.position.z - at.z) < 0.3 && Math.abs(h.position.y - at.y) <= h.geometry.parameters.height / 2) || hit.object;
    }
    // Cables are aimable through invisible fat proxies. A cable in front of a station wins; behind the patch
    // panel's box, a patch-panel cable also wins (both open the patch panel), but a device console keeps priority.
    this.raycaster.far = 3.4;
    const cable = this.raycaster.intersectObjects([...this.cables.proxies, ...this.cables.linkProxies], false)[0];
    this.raycaster.far = 2.8;
    const patchy = cable && (cable.object.userData.pick.kind === 'run' || cable.object.userData.pick.kind === 'cord');
    if (cable && (!hit || cable.distance < hit.distance - 0.05 || (patchy && hit.object.userData.station === 'PATCH' && cable.distance < hit.distance + 0.6))) return { cable: cable.object.userData.pick, object: cable.object };
    if (hit) return { station: hit.object.userData.station, object: hit.object };
    const p = this.controls.pos;
    const fwd = new THREE.Vector2(-Math.sin(this.controls.yaw), -Math.cos(this.controls.yaw));
    let best = null;
    for (const h of visibleHits) {
      const dx = h.position.x - p.x;
      const dz = h.position.z - p.z;
      const d = Math.hypot(dx, dz);
      if (d > 2.2) continue;
      const dot = (dx * fwd.x + dz * fwd.y) / Math.max(d, 0.01);
      if (dot < 0.55) continue;
      const off = Math.abs(h.position.y - this.camera.position.y - Math.tan(this.controls.pitch) * d); // in a rack: the one nearest to the aim
      if (!best || d < best.d - 0.05 || (d < best.d + 0.05 && off < best.off)) best = { station: h.userData.station, object: h, d, off };
    }
    return best;
  }

  /**
   * Where quick travel puts the player: x, z, yaw, pitch. The look goes slightly down, and as far up or down as it takes
   * to have the device in the aim. At the patch panel it stays above the cords, or the prompt would name one of them.
   */
  standAt(st) {
    let [x, z, yaw] = st.stand;
    if (st.id === 'ROGUE-AP') z = this.rogueHit.position.z;
    const box = this.hits.find(h => h.userData.station === st.id);
    let pitch = -0.12;
    if (box && st.id !== 'PATCH') {
      const d = Math.hypot(box.position.x - x, box.position.z - z);
      const to = k => Math.atan2(box.position.y + k * box.geometry.parameters.height - this.controls.height, d);
      pitch = Math.max(to(-0.25), Math.min(to(0.25), pitch));
    }
    return [x, z, yaw, pitch];
  }

  /** Screen-space rectangle of a hit object (for selection brackets). */
  screenRect(object) {
    const box = new THREE.Box3().setFromObject(object);
    const pts = [];
    for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) pts.push(new THREE.Vector3(x, y, z).project(this.camera));
    const xs = pts.map(p => (p.x * 0.5 + 0.5) * innerWidth);
    const ys = pts.map(p => (-p.y * 0.5 + 0.5) * innerHeight);
    return { x0: Math.max(8, Math.min(...xs)), x1: Math.min(innerWidth - 8, Math.max(...xs)), y0: Math.max(8, Math.min(...ys)), y1: Math.min(innerHeight - 8, Math.max(...ys)) };
  }

  /**
   * Screen position of a station for the HUD waypoint. Off-screen or behind the camera, the point is pushed to
   * the screen edge in the direction of the station and `edge` is set (angle points toward it).
   */
  projectStation(id) {
    const hit = this.hits.find(h => h.userData.station === id);
    if (!hit) return null;
    const p = hit.getWorldPosition(new THREE.Vector3());
    const dist = Math.hypot(p.x - this.controls.pos.x, p.z - this.controls.pos.z);
    const v = p.clone().applyMatrix4(this.camera.matrixWorldInverse);
    const W = innerWidth;
    const H = innerHeight;
    const m = 56;
    if (v.z < 0) {
      const s = p.clone().project(this.camera);
      const x = (s.x * 0.5 + 0.5) * W;
      const y = (-s.y * 0.5 + 0.5) * H;
      if (x > m && x < W - m && y > m + 40 && y < H - m) return { x, y, dist, edge: false };
    }
    // direction in camera space (x right, y up); behind the camera the horizontal sense is the same
    let dx = v.x;
    let dy = v.z < 0 ? v.y : -Math.abs(v.y) * 0.2;
    if (Math.hypot(dx, dy) < 1e-4) dx = 1;
    const k = Math.min((W / 2 - m) / Math.max(Math.abs(dx), 1e-4), (H / 2 - m) / Math.max(Math.abs(dy), 1e-4));
    return { x: W / 2 + dx * k, y: H / 2 - dy * k, dist, edge: true, angle: Math.atan2(-dy, dx) };
  }

  stationStand(id) {
    const s = STATIONS.find(x => x.id === id);
    return s ? s.stand : null;
  }
}

