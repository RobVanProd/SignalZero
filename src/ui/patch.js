// Rack C patch panel. Front ports are permanently wired (behind the panel) to the labelled device ports.
// The ports are built once and updated in place, so the keyboard focus survives the periodic refresh.
import { h, clear, overlay } from './dom.js';
import { icon } from './icons.js';
import { PATCH_PANEL, patchLinkId } from '../content/district.js';
import { INKS } from '../brand/inks.js';

const CORD = [INKS.data, INKS.sodium, INKS.paper, INKS.pencil, INKS.phosphor];
const NS = 'http://www.w3.org/2000/svg';

export class PatchWindow {
  constructor(app, { panel = PATCH_PANEL, title = 'RACK C · PATCH PANEL PP-C1' } = {}) {
    this.app = app;
    this.sel = null;
    this.panel = panel;
    this.title = title;
  }

  open() {
    const app = this.app;
    this.sel = null;
    this.port = {};
    const ports = h('div', { class: 'pp-ports' }, this.panel.map(p => {
      const led = h('span', { class: 'led' });
      const jack = h('span', { class: 'jack' }, led);
      const el = h('button', { class: 'pport', 'data-port': p.id, onclick: () => this.click(p.id) }, h('span', { class: 'num' }, p.id), jack, h('span', { class: 'lab' }, p.label));
      this.port[p.id] = { el, led, jack, label: p.label };
      return el;
    }));
    this.svg = document.createElementNS(NS, 'svg');
    this.svg.setAttribute('aria-hidden', 'true');
    this.pp = h('div', { class: 'pp' }, ports, this.svg);
    this.outEl = h('div', { class: 'pp-out', role: 'status' }, 'Select a port, then a second port to connect them with a patch cord. Select a port that already has a cord to unplug it.');
    const card = h('div', { class: 'patch glass', role: 'dialog', 'aria-label': 'Patch panel' },
      h('div', { class: 'wbar' }, h('div', { class: 'ic' }, 'L1'), h('div', { class: 'ti' }, h('b', {}, this.title), h('small', {}, 'Front ports connect with patch cords. Each port is permanently cabled behind the panel to the device named on its label.')), h('button', { class: 'wclose', 'aria-label': 'Close', onclick: () => app.closeOverlay() }, icon('close'))),
      this.pp, this.outEl,
      h('p', { class: 'muted small' }, 'A green LED means the two devices negotiated a link. It proves Layer 1 only: addressing, VLANs and routing still have to be right. Console ports use the same RJ-45 jack but carry serial management, not Ethernet.'));
    if (this.panel !== PATCH_PANEL) card.classList.add('practice-patch');
    else if (app.mission()?.plant || app.challenge?.ch.duty?.plant) card.append(h('button', { class:'btn small', onclick:() => {
      app.closeOverlay();
      app.openMap();
      app.mapWin.show('plant');
    } }, 'Open plant  /  Rack C & Ward B'));
    this.ov = overlay(card, { onClose: () => app.closeOverlay() });
    this.resize = new ResizeObserver(() => this.drawCords());
    this.resize.observe(this.pp);
    this.render();
  }

  render() {
    if (!this.ov) return;
    const st = this.app.eng.s;
    for (const [id, p] of Object.entries(this.port)) {
      const cord = st.patch.cords.find(c => c.includes(id));
      const link = cord && patchLinkId(cord[0], cord[1]);
      const led = !cord ? '' : st.links[link] && this.app.eng.linkStatus(link).up ? 'up' : 'down';
      p.el.className = `pport ${cord ? 'used' : ''} ${this.sel === id ? 'sel' : ''}`;
      p.led.className = `led ${led}`;
      p.el.setAttribute('aria-pressed', String(this.sel === id));
      p.el.setAttribute('aria-label', `${id}, ${p.label}. ${cord ? `Cord to ${cord.find(x => x !== id)}, link light ${led === 'up' ? 'on' : 'off'}` : 'Empty'}.`);
    }
    requestAnimationFrame(() => this.drawCords());
  }

  drawCords() {
    if (!this.ov) return;
    const box = this.pp.getBoundingClientRect();
    this.svg.setAttribute('viewBox', `0 0 ${box.width} ${box.height}`);
    clear(this.svg);
    this.app.eng.s.patch.cords.forEach((c, i) => {
      const [a, b] = c.map(id => this.port[id]?.jack.getBoundingClientRect());
      if (!a || !b) return;
      const ax = a.left - box.left + a.width / 2;
      const ay = a.top - box.top + a.height / 2;
      const bx = b.left - box.left + b.width / 2;
      const by = b.top - box.top + b.height / 2;
      const sag = 40 + Math.abs(bx - ax) * 0.18;
      const path = document.createElementNS(NS, 'path');
      path.setAttribute('d', `M ${ax} ${ay} C ${ax} ${ay + sag}, ${bx} ${by + sag}, ${bx} ${by}`);
      path.setAttribute('stroke', CORD[i % CORD.length]);
      this.svg.append(path);
    });
  }

  click(id) {
    const app = this.app;
    const cord = app.eng.s.patch.cords.find(c => c.includes(id));
    if (!this.sel && cord) {
      const r = app.unpatch(id);
      this.outEl.textContent = r.ok ? `Unplugged the cord between ${r.cord[0]} and ${r.cord[1]}.` : r.msg;
    } else if (!this.sel) {
      this.sel = id;
      this.outEl.textContent = `${id} selected. Choose the other end.`;
    } else if (this.sel === id) {
      this.sel = null;
      this.outEl.textContent = 'Selection cleared.';
    } else {
      const a = this.sel;
      this.sel = null;
      const r = app.patch(a, id);
      const ls = r.ok ? app.eng.linkStatus(r.id) : null;
      this.outEl.textContent = !r.ok ? r.msg : ls.up ? `Patched ${a} to ${id}. Link light: ON (${ls.speed} Mb/s ${ls.duplexA}-duplex).` : `Patched ${a} to ${id}. Link light: OFF (${ls.fault === 'incompatible' ? `no Ethernet signal on ${/^two console/.test(ls.reason) ? 'either' : 'one'} end` : 'no link'}).`;
    }
    this.render();
  }

  close() { this.resize?.disconnect(); if (this.ov) { this.ov.remove(); this.ov = null; } }
}
