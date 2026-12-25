// Network map window: live topology, IPAM documentation, service status, change log and quick travel.
import { h, clear, overlay, tabBar } from './dom.js';
import { icon } from './icons.js';
import { fmtIp } from '../engine/ipv4.js';
import { hostAddr, l3Ifaces } from '../engine/routing.js';
import { l3Ifaces6 } from '../engine/net6.js';
import { fmtIp6 } from '../engine/ipv6.js';
import { STATIONS } from '../world/layout.js';
import { BRANCH, bnet, branchSite, net } from '../content/district.js';
import { BOX_NOTE, MAP, ZONES, placeOf, strands } from '../content/topology.js';
import { wallClock } from '../engine/engine.js';
import { LAB_LOGIN } from '../cli/ssh.js';

const SVGNS = 'http://www.w3.org/2000/svg';
function s(tag, attrs = {}, ...kids) {
  const el = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  for (const k of kids) el.append(k instanceof Node ? k : document.createTextNode(String(k)));
  return el;
}

/** IPAM sheet = documentation of the intended design (not live state: documentation can be wrong). */
export function ipamRows(p, eng) {
  const camIf = eng.s.devices['EDGE-RTR'].subifs[`Gi0/1.${p.vlans.cams}`];
  return [
    { what: `VLAN ${p.vlans.clinic} CLINIC`, subnet: `${net(p, 'clinic', 0)}/24`, gw: net(p, 'clinic', 1), notes: `DHCP ${net(p, 'clinic', 100)}–199` },
    { what: `VLAN ${p.vlans.staff} STAFF`, subnet: `${net(p, 'staff', 0)}/24`, gw: net(p, 'staff', 1), notes: 'DHCP via relay' },
    { what: `VLAN ${p.vlans.guest} GUEST`, subnet: `${net(p, 'guest', 0)}/24`, gw: net(p, 'guest', 1), notes: 'Internet only. No access to 10.0.0.0/8.' },
    { what: `VLAN ${p.vlans.cams} CAMERAS`, subnet: camIf?.ip ? `${fmtIp(camIf.ip.addr & ((0xffffffff << (32 - camIf.ip.len)) >>> 0))}/${camIf.ip.len}` : `${net(p, 'cams', 0)}/27`, gw: camIf?.ip ? fmtIp(camIf.ip.addr) : net(p, 'cams', 1), notes: 'Sector B cameras (50)' },
    { what: `VLAN ${p.vlans.doors} DOORS`, subnet: `${net(p, 'cams', 64)}/27`, gw: net(p, 'cams', 65), notes: 'Door controllers — do not renumber' },
    { what: 'WAN', subnet: '198.51.100.0/30', gw: '198.51.100.1 (ISP)', notes: 'EDGE-RTR Gi0/0 = .2, PAT to the internet' },
    { what: 'BRANCH LAN', subnet: `${bnet(p, 0)}/24`, gw: bnet(p, 1), notes: `Branch clinic (site ${branchSite(p)}), BRANCH-RTR Gi0/2` },
    // the line between the two sites goes into service with the last incident
    ...(eng.s.flows.some(f => f.id === 'branch') ? [{ what: 'Private WAN', subnet: `${BRANCH.wanNet}/30`, gw: '', notes: `EDGE-RTR Gi0/3 = ${BRANCH.edgeWan}, BRANCH-RTR Gi0/0 = ${BRANCH.branchWan}, over the carrier line` },
      { what: 'Remote login', subnet: '', gw: '', notes: `SSH to BRANCH-RTR and BRANCH-PC: ${LAB_LOGIN.user} / ${LAB_LOGIN.password}` }] : []),
    { what: 'Branch internet line', subnet: '198.51.100.8/30', gw: `${BRANCH.ispInet} (ISP)`, notes: `BRANCH-RTR Gi0/1 = ${BRANCH.inet}, PAT to the internet` },
    { what: 'CORE-SRV', subnet: net(p, 'clinic', 10), gw: '', notes: 'DHCP (isc-dhcp-server) + DNS (BIND), zone ops.example' },
    { what: 'CLINIC-APP', subnet: net(p, 'clinic', 20), gw: '', notes: 'clinic.ops.example (nginx, HTTPS)' },
    { what: 'CCTV-NVR', subnet: net(p, 'clinic', 30), gw: '', notes: 'RTSP ingest TCP 554' },
    { what: 'CLINIC-OLD', subnet: net(p, 'clinic', 99), gw: '', notes: 'DECOMMISSIONED 2026-10-01. Still powered, pending removal.' },
    { what: 'Public DNS', subnet: '203.0.113.53', gw: '', notes: 'resolver.example.net (forwarder)' },
    { what: 'IPv6 site prefix', subnet: `2001:db8:${p.site}::/48`, gw: '', notes: 'Delegated by the ISP and routed to EDGE-RTR (no NAT for IPv6). One /64 per VLAN: 2001:db8:' + p.site + ':<vlan>::/64.' },
    { what: `IPv6 VLAN ${p.vlans.clinic} CLINIC`, subnet: `2001:db8:${p.site}:${p.vlans.clinic}::/64`, gw: `2001:db8:${p.site}:${p.vlans.clinic}::1`, notes: 'SLAAC from router advertisements (hosts use the router\'s link-local address as gateway)' },
    { what: 'IPv6 WAN', subnet: '2001:db8:ffff:1::/64', gw: '2001:db8:ffff:1::1 (ISP)', notes: 'EDGE-RTR Gi0/0 = ::2' },
  ];
}

export class MapWindow {
  constructor(app) { this.app = app; this.sel = null; this.tabName = 'topology'; }

  open(tab = 'topology') {
    const app = this.app;
    this.tabName = tab;
    this.body = h('div', { class: 'mapwrap' });
    this.scrolled = null;
    this.tabs = tabBar([['topology', 'Topology'], ['ipam', 'IPAM & docs'], ['services', 'Services'], ['changes', 'Change log'], ['travel', 'Quick travel']], k => this.show(k), 'Network views');
    this.side = h('div', { class: 'wside scroll' });
    const win = h('div', { class: 'window glass', role: 'dialog', 'aria-label': 'network map' },
      h('div', { class: 'wbar' }, h('div', { class: 'ic' }, icon('map', 22)), h('div', { class: 'ti' }, h('b', {}, 'DISTRICT 04 · NETWORK'), h('small', {}, 'Live topology from the simulator · documentation · quick travel')), h('button', { class: 'wclose', 'aria-label': 'Close', onclick: () => app.closeOverlay() }, icon('close'))),
      h('div', { class: 'wbody' }, h('div', { class: 'wmain' }, this.tabs.el, this.body), this.side));
    this.ov = overlay(win, { onClose: () => app.closeOverlay() });
    this.show(tab);
  }

  show(k) {
    this.tabName = k;
    this.app.coach?.noteOpen(`map:${k}`);
    this.tabs.select(k);
    clear(this.body);
    if (k === 'topology') this.topology();
    else if (k === 'ipam') this.ipam();
    else if (k === 'services') this.services();
    else if (k === 'changes') this.changes();
    else this.travel();
    this.renderSide();
  }

  topology() {
    const eng = this.app.eng;
    const st = eng.s;
    const on = id => st.devices[id] && st.devices[id].powered !== false;
    const devs = Object.values(st.devices).filter(d => d.powered !== false);
    const at = d => placeOf(d);
    const svg = s('svg', { viewBox: `0 0 ${MAP.w} ${MAP.h}`, role: 'group', 'aria-label': 'Network topology' });
    for (const z of ZONES) {
      if (!devs.some(d => { const [x, y] = at(d); return x > z.x && x < z.x + z.w && y > z.y && y < z.y + z.h; })) continue;
      svg.append(s('g', { class: 'zone', 'aria-hidden': 'true' }, s('rect', { x: z.x, y: z.y, width: z.w, height: z.h }), s('text', { x: z.right ? z.x + z.w - 9 : z.x + 9, y: z.y + 16, 'text-anchor': z.right ? 'end' : 'start' }, z.label)));
    }
    const storms = new Set();
    for (const [, set] of eng.storms()) for (const id of set) storms.add(id);
    for (const { l, off } of strands(Object.values(st.links).filter(l => on(l.a.dev) && on(l.b.dev)))) {
      const [a, b] = [st.devices[l.a.dev], st.devices[l.b.dev]];
      const ls = eng.linkStatus(l.id);
      const cls = ['edge', !ls.up ? 'down' : '', storms.has(l.id) ? 'storm' : '', ls.mismatch ? 'mismatch' : '', l.media === 'wifi' ? 'wifi' : ''].join(' ');
      const [[ax, ay], [bx, by]] = [at(a), at(b)];
      const len = Math.hypot(bx - ax, by - ay) || 1;
      const [nx, ny] = [(-(by - ay) / len) * off, ((bx - ax) / len) * off];
      const [x1, y1, x2, y2] = [ax + nx, ay + ny, bx + nx, by + ny].map(v => +v.toFixed(1));
      svg.append(s('line', { class: cls, x1, y1, x2, y2 }, s('title', {}, `${a.hostname} ${l.a.port} ↔ ${b.hostname} ${l.b.port}${ls.up ? ` · ${ls.speed} ${ls.duplexA}/${ls.duplexB}` : ` · DOWN: ${ls.reason || ''}`}`)));
      if (!ls.up) svg.append(s('path', { class: 'cut', d: `M${(x1 + x2) / 2 - 1} ${(y1 + y2) / 2 + 9}l9 -18m-1 18l9 -18` }));
    }
    const bad = new Set(st.flows.filter(f => !st.flowState[f.id]?.ok).map(f => f.from));
    for (const d of devs) {
      const [x, y] = at(d);
      const a = d.kind === 'host' || d.kind === 'fleet' ? hostAddr(eng, d) : null;
      const sub = a ? (a.addr !== null ? fmtIp(a.addr) : 'no IP') : BOX_NOTE[d.id] || d.kind;
      const g = s('g', { class: `node ${this.sel === d.id ? 'sel' : ''} ${bad.has(d.id) ? 'bad' : ''}`, transform: `translate(${x},${y})`, tabindex: 0, role: 'button', 'data-dev': d.id, 'aria-pressed': this.sel === d.id, 'aria-label': `${d.hostname}, ${sub}${bad.has(d.id) ? ', a service is down for this user' : ''}` },
        s('rect', { x: -MAP.box[0] / 2, y: -MAP.box[1] / 2, width: MAP.box[0], height: MAP.box[1] }), s('text', { y: -2 }, d.hostname), s('text', { class: 'sub', y: 13 }, sub));
      const select = () => { this.sel = d.id; this.show('topology'); this.body.querySelector(`[data-dev="${d.id}"]`)?.focus({ preventScroll: true }); };
      g.addEventListener('click', select);
      g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(); } });
      svg.append(g);
    }
    const sample = (cls, text) => h('span', {}, s('svg', { viewBox: '0 0 34 12', width: 34, height: 12, 'aria-hidden': 'true' }, s('line', { class: `edge ${cls}`, x1: 1, y1: 6, x2: 33, y2: 6 }), ...(cls === 'down' ? [s('path', { class: 'cut', d: 'M12 11l5 -10m1 10l5 -10' })] : [])), text);
    this.body.append(h('div', { class: 'map-svg' }, svg), h('div', { class: 'legend' },
      sample('', 'link up'), sample('down', 'link down'), sample('storm', 'loop: frames circling'), sample('mismatch', 'duplex mismatch'), sample('wifi', 'Wi-Fi'),
      h('span', {}, h('i'), 'a user here has a broken service')));
    const pane = svg.parentElement; // where the drawing is wider than the screen, start with the floor you stand on
    if (pane.scrollWidth > pane.clientWidth) pane.scrollLeft = this.scrolled ?? (svg.clientWidth * ZONES.find(z => z.id === 'floor').x) / MAP.w;
    pane.addEventListener('scroll', () => { this.scrolled = pane.scrollLeft; }, { passive: true });
  }

  ipam() {
    const app = this.app;
    const rows = ipamRows(app.eng.s.params, app.eng);
    this.body.append(h('div', { class: 'capture scroll' }, h('div', { class: 'eyebrow' }, 'IP ADDRESS MANAGEMENT · DOCUMENTED DESIGN'),
      h('p', { class: 'muted small' }, 'This is documentation, not live state. When documentation and the network disagree, find out which one is wrong.'),
      h('table', { class: 'table' }, h('thead', {}, h('tr', {}, ['Item', 'Subnet / address', 'Gateway', 'Notes'].map(x => h('th', {}, x)))), h('tbody', {}, rows.map(r => h('tr', {}, h('td', {}, r.what), h('td', { class: 'mono' }, r.subnet), h('td', { class: 'mono' }, r.gw), h('td', {}, r.notes)))))));
  }

  services() {
    const eng = this.app.eng;
    this.body.append(h('div', { class: 'capture scroll' }, h('div', { class: 'eyebrow' }, 'USER-FACING SERVICES (tested every 5 s by the simulator)'),
      h('table', { class: 'table' }, h('thead', {}, h('tr', {}, ['Service', 'From', 'Status', 'Detail'].map(x => h('th', {}, x)))),
        h('tbody', {}, eng.s.flows.map(f => { const fs = eng.s.flowState[f.id] || {}; return h('tr', {}, h('td', {}, f.label), h('td', { class: 'mono' }, f.from), h('td', {}, h('span', { class: `pill ${!fs.ok ? 'bad' : fs.degraded ? 'warn' : 'ok'}` }, h('span', { class: 'dot' }), !fs.ok ? 'DOWN' : fs.degraded ? 'DEGRADED' : 'OK')), h('td', { class: 'mono' }, fs.detail || '')); })))));
  }

  changes() {
    const eng = this.app.eng;
    const fmt = t => { const w = wallClock(t); return `${String(w.hh).padStart(2, '0')}:${String(w.mm).padStart(2, '0')}:${String(w.ss).padStart(2, '0')}`; };
    this.body.append(h('div', { class: 'capture scroll' }, h('div', { class: 'eyebrow' }, 'CHANGE LOG · newest first'),
      h('p', { class: 'muted small' }, 'Most outages start with a change. Check what changed before you change anything.'),
      h('table', { class: 'table' }, h('thead', {}, h('tr', {}, ['Time', 'Who', 'Change'].map(x => h('th', {}, x)))),
        h('tbody', {}, [...eng.s.changeLog].reverse().slice(0, 80).map(c => h('tr', {}, h('td', { class: 'mono' }, c.t < 0 ? 'earlier' : fmt(c.t)), h('td', {}, c.actor), h('td', { class: 'mono' }, c.desc)))))));
  }

  travel() {
    const app = this.app;
    const zoneOpen = z => z !== 'sectorb' || app.world.doorUnlocked;
    this.body.append(h('div', { class: 'capture scroll' }, h('div', { class: 'eyebrow' }, 'QUICK TRAVEL'), h('p', { class: 'muted small' }, 'Walk, or jump straight to a station.'),
      h('div', { class: 'mgrid' }, STATIONS.filter(st => st.type !== 'rogue' || app.world.rogue.visible).map(st => h('button', { class: `mtile ${zoneOpen(st.zone) ? '' : 'locked'}`, disabled: !zoneOpen(st.zone), onclick: () => { app.closeOverlay(); app.travelTo(st.id); } },
        h('div', { class: 'c' }, { noc: 'OPERATIONS', lobby: 'LOBBY', sectorb: 'SECTOR B' }[st.zone] || st.zone.toUpperCase()), h('div', { class: 't' }, st.label), h('div', { class: 's' }, st.sub))))));
  }

  renderSide() {
    const app = this.app;
    const side = clear(this.side);
    const d = this.sel && app.eng.s.devices[this.sel];
    side.classList.toggle('show', !!d && this.tabName === 'topology'); // on a phone the details slide over the map
    if (!d) {
      side.append(h('h5', {}, 'SELECT A DEVICE'), h('p', { class: 'muted small' }, 'Choose a device on the map to see its interfaces and addresses.'));
      return;
    }
    side.append(h('h5', {}, d.kind.toUpperCase()), h('h3', {}, d.hostname), h('p', { class: 'muted small' }, d.role || ''));
    const ifs = l3Ifaces(app.eng, d);
    if (ifs.length) side.append(h('h5', {}, 'L3 INTERFACES'), h('table', { class: 'table' }, h('tbody', {}, ifs.map(i => h('tr', {}, h('td', { class: 'mono' }, i.name), h('td', { class: 'mono' }, `${fmtIp(i.addr)}/${i.len}`), h('td', {}, i.up ? 'up' : 'down'))))));
    const ifs6 = l3Ifaces6(app.eng, d).filter(i => i.addrs.length || i.ll);
    if (ifs6.length) side.append(h('h5', {}, 'IPv6'), h('table', { class: 'table' }, h('tbody', {}, ifs6.flatMap(i => [i.ll ? { name: i.name, a: `${fmtIp6(i.ll)} (link-local)` } : null, ...i.addrs.map(a => ({ name: i.name, a: `${fmtIp6(a.addr)}/${a.len}` }))].filter(Boolean).map(r => h('tr', {}, h('td', { class: 'mono' }, r.name), h('td', { class: 'mono', style: { wordBreak: 'break-all' } }, r.a)))))));
    const st = STATIONS.find(x => x.dev === d.id || x.id === d.id);
    side.append(h('div', { class: 'row' },
      st ? h('button', { class: 'btn small', onclick: () => { app.closeOverlay(); app.travelTo(st.id); } }, 'Go to this device') : null,
      h('button', { class: 'btn small ghost mobile-only', onclick: () => { this.sel = null; this.show('topology'); } }, 'Back to the map')));
  }

  close() { if (this.ov) { this.ov.remove(); this.ov = null; } }
}
