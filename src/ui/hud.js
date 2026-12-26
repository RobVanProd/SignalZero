// Heads-up display: the order you carry, the skyline with its live services, the radio, the aim prompt and the
// lower third that names what came back.
import { h, clear, saysMore } from './dom.js';
import { icon } from './icons.js';
import { lightMark, skyline } from './forms.js';
import { districtStates } from '../brand/halden.js';
import { signalAt, surveyStop } from '../engine/wireless.js';
import { placeMarker } from './marker.js';

const VERB = { console: 'OPEN CONSOLE', patch: 'WORK THE PATCH PANEL', map: 'VIEW NETWORK', phone: 'PICK UP PHONE', cctv: 'CHECK FEEDS', rogue: 'INSPECT DEVICE', 'cable-patch': 'OPEN THE PATCH PANEL', cable: 'INSPECT CABLE', closed: null };
export const tick = (ok, bad = false) => h('span', { class: 'ck' }, ok ? icon('check') : bad ? icon('alert') : null, h('span', { class: 'vh' }, ok ? 'Done: ' : bad ? 'Broken: ' : 'Open: '));
const brk = () => h('span', { class: 'brk', 'aria-hidden': 'true' }, h('i'), h('i'));

export class Hud {
  constructor(app) {
    this.app = app;
    const ui = document.getElementById('ui');
    this.root = h('div', { id: 'hud', class: 'hidden' });
    this.code = h('div', { class: 'code' });
    this.title = h('div', { class: 'title' });
    this.task = h('div', { class: 'task' });
    this.list = h('ul', { class: 'checklist' });
    this.state = h('div', { class: 'state hidden' });
    this.coachEl = h('div', { class: 'coach slip canary hidden' });
    this.order = h('div', { class: 'order' }, this.task, this.list); // on a low screen this part scrolls: the instruction below it has to stay readable
    this.mission = h('section', { class: 'mission glass area', 'aria-label': 'Incident' }, brk(), this.code, this.title, this.order, this.state, this.coachEl);
    saysMore(this.order);
    this.clock = h('b', {}, '02:17');
    this.rep = h('b', {}, '0');
    const tool = (name, label, onclick) => h('button', { class: 'ibtn', title: label, 'aria-label': label, onclick }, icon(name));
    this.warp = tool('warp', 'Fast-forward time ×8 (T)', () => app.toggleWarp());
    this.warp.setAttribute('aria-pressed', 'false');
    this.sky = h('div');
    this.count = h('b');
    this.svcList = h('div');
    this.services = h('section', { class: 'services glass area', 'aria-label': 'City services' }, brk(), h('h4', {}, 'CITY SERVICES', this.count), this.sky, this.svcList);
    this.receiver = h('div', { class: 'wl-receiver' });
    this.services.append(this.receiver);
    this.root.append(h('div', { class: 'hud-top' },
      h('div', {}, h('div', { class: 'brand' }, lightMark(26), h('b', {}, 'SIGNAL', h('em', {}, '//'), 'ZERO'), h('span', {}, 'NIGHT SHIFT')), this.mission),
      h('div', { class: 'hud-right' }, h('div', { class: 'toolbar area' },
        h('div', { class: 'stat glass' }, this.clock, h('small', {}, 'SHIFT CLOCK')), h('div', { class: 'stat glass' }, this.rep, h('small', {}, 'REPUTATION')),
        this.warp, tool('map', 'Network map, IPAM and quick travel (M)', () => app.openMap()), tool('guide', 'Field guide (H)', () => app.openGuide()), tool('menu', 'Menu (Esc)', () => app.openMenu())), this.services)));
    this.radio = h('div', { id: 'radio', class: 'slip', role: 'status', onclick: () => this.radio.classList.remove('on') }, h('div', { class: 'who' }), h('div', { class: 'msg' }));
    this.prompt = h('div', { id: 'prompt', class: 'glass' }, h('b'), h('small'), h('div', { class: 'act' }));
    this.hintBar = h('div', { class: 'hint-bar glass area' }, [['WASD', 'move'], ['E', 'use'], ['M', 'map'], ['H', 'guide'], ['T', 'fast-forward'], ['Esc', 'menu']].map(([k, t]) => h('span', {}, h('span', { class: 'kbd' }, k), ` ${t}`)));
    this.root.append(this.radio, this.prompt, this.hintBar);
    for (const slip of [this.radio, this.coachEl]) saysMore(slip);
    this.lookHint = h('div', { id: 'lookhint', class: 'glass hidden' }, 'Click to look around · ', h('span', { class: 'kbd' }, 'Esc'), ' releases the mouse');
    this.reticle = h('div', { id: 'reticle', class: 'hidden' });
    this.waypoint = h('div', { id: 'waypoint', class: 'hidden' }, h('i', { class: 'pin' }), h('b'), h('small'));
    this.brackets = h('div', { id: 'brackets' }, h('i'), h('i'), h('i'), h('i'));
    this.lower = h('div', { id: 'lower', role: 'status' }, h('div', { class: 'in' }, h('div', { class: 'rule' }), h('div', { class: 'k' }), h('div', { class: 't' }), h('div', { class: 's' }), h('div', { class: 'skip' })));
    ui.append(this.root, this.reticle, this.brackets, this.lower, this.lookHint, this.waypoint);
  }

  show(on) {
    this.root.classList.toggle('hidden', !on);
    this.reticle.classList.toggle('hidden', !on);
    if (on) return;
    this.brackets.classList.remove('on');
    this.lookHint.classList.add('hidden');
    this.waypoint.classList.add('hidden');
    this.radio.classList.remove('on');
    this.hideLower();
  }

  /** The instruments step aside while the city is the message (restoration sequence). */
  quiet(on) {
    this.root.classList.toggle('quiet', on);
    this.reticle.classList.toggle('quiet', on);
    if (!on) return;
    this.radio.classList.remove('on');
    this.setWaypoint(null);
    this.setPrompt(null);
  }

  setMission(m, ev) {
    if (!m) return;
    const key = JSON.stringify([m.code, m.title, m.task, ev.status, ev.goals, ev.constraints, ev.evidence]);
    if (key === this.missionKey) return;
    this.missionKey = key;
    this.code.textContent = m.code;
    this.title.textContent = m.title;
    this.task.textContent = m.task;
    this.mission.classList.toggle('whole', ev.status === 'won');
    clear(this.list);
    for (const g of ev.goals || []) this.list.append(h('li', { class: g.ok ? 'ok' : '' }, tick(g.ok), g.label));
    if (ev.constraints?.length) {
      this.list.append(h('li', { class: 'sep' }, 'DO NOT BREAK'));
      for (const c of ev.constraints) this.list.append(h('li', { class: `con ${c.ok ? 'ok' : ''}` }, tick(c.ok, !c.ok), c.label));
    }
    if (ev.evidence?.length && (ev.status === 'verify' || ev.evidence.some(e => e.ok))) {
      this.list.append(h('li', { class: 'sep' }, 'VERIFY'));
      for (const e of ev.evidence) this.list.append(h('li', { class: `ev ${e.ok ? 'ok' : ''}` }, tick(e.ok), e.label));
    }
    this.list.querySelector('li:not(.ok,.sep)')?.classList.add('next'); // the first thing that is still open
    const [cls, text] = { verify: ['verify', 'Fixed? Now prove it from where users are.'], armed: ['armed', 'Stand by: something is about to happen…'], after: ['armed', 'Aftershock: restore service.'] }[ev.status] || ['hidden', ''];
    this.state.className = `state ${cls}`;
    this.state.textContent = text;
    this.showOpen();
  }

  /** Where the list has to scroll, it stands so that what is still open can be read. */
  showOpen() {
    const el = this.list.querySelector('.next');
    this.order.scrollTop = el ? Math.min(el.offsetTop - 4, el.offsetTop + el.offsetHeight + 28 - this.order.clientHeight) : 0;
  }

  setServices(eng) {
    const st = eng.s;
    if (st.wlan?.walk && this.app.mapWin.servicePanel[0]==='wireless') {
      const pos = this.app.world.controls.pos, r = signalAt(st.wlan.config, pos);
      const station = surveyStop(pos);
      const text = (station ? station.name + ' · M → Wireless' : 'Portable receiver') +
        '\n↓ ' + r.down + '  /  ↑ ' + r.up + ' dBm';
      if (this.receiver.textContent !== text) this.receiver.textContent = text;
    } else if (this.receiver.textContent) this.receiver.textContent = '';
    const rows = st.flows.map(f => { const s = st.flowState[f.id] || {}; return [f.label, !s.ok ? 'bad' : s.degraded ? 'warn' : 'ok', s.detail || '']; });
    const key = JSON.stringify(rows);
    if (key === this.svcKey) return;
    this.svcKey = key;
    const up = rows.filter(r => r[1] === 'ok').length;
    this.count.textContent = rows.length ? `${up}/${rows.length} UP` : '';
    this.services.classList.toggle('whole', up === rows.length);
    clear(this.sky).append(skyline(districtStates(st)));
    clear(this.svcList);
    for (const [label, cls, detail] of rows) this.svcList.append(h('div', { class: `svc ${cls}` }, h('span', { class: 'dot' }), h('span', {}, label), h('em', { title: detail }, { bad: 'DOWN', warn: 'DEGRADED', ok: 'OK' }[cls])));
    if (!rows.length) this.svcList.append(h('div', { class: 'muted small' }, 'No monitored services yet.'));
  }

  setClock(text, rep) {
    this.clock.textContent = text;
    this.rep.textContent = String(rep);
  }

  say(text, who = 'SHIFT LEAD · RADIO', ms = 9000) {
    this.radio.querySelector('.who').textContent = who;
    this.radio.querySelector('.msg').textContent = text;
    this.radio.scrollTop = 0;
    this.radio.classList.add('on');
    clearTimeout(this.radioT);
    this.radioT = setTimeout(() => this.radio.classList.remove('on'), Math.max(ms, 2500 + text.length * 55)); // long messages stay long enough to read
  }

  setPrompt(station, rect) {
    const on = !!station;
    this.prompt.classList.toggle('on', on);
    this.reticle.classList.toggle('hot', on);
    this.brackets.classList.toggle('on', on && !!rect);
    if (!on) return;
    const key = `${station.type}|${station.label}|${station.sub}`;
    if (key !== this.promptKey) { // called every frame
      this.promptKey = key;
      this.prompt.querySelector('b').textContent = station.label;
      this.prompt.querySelector('small').textContent = station.sub;
      this.prompt.querySelector('.act').textContent = VERB[station.type] ? `${this.app.touch ? 'TAP USE' : 'PRESS E'} · ${VERB[station.type]}` : '';
    }
    if (rect) {
      const pad = 10;
      Object.assign(this.brackets.style, { left: `${rect.x0 - pad}px`, top: `${rect.y0 - pad}px`, width: `${Math.max(30, rect.x1 - rect.x0 + pad * 2)}px`, height: `${Math.max(30, rect.y1 - rect.y0 + pad * 2)}px` });
    }
  }

  /** Lower third. ms = 0 keeps it until hideLower(). */
  flash(kicker, title, sub, ms = 4600, skip = '') {
    const el = this.lower;
    for (const [k, v] of [['.k', kicker], ['.t', title], ['.s', sub], ['.skip', skip]]) el.querySelector(k).textContent = v;
    el.classList.remove('on');
    void el.offsetWidth;
    el.classList.add('on');
    clearTimeout(this.lowerT);
    if (ms) this.lowerT = setTimeout(() => this.hideLower(), ms);
  }

  hideLower() { clearTimeout(this.lowerT); this.lower.classList.remove('on'); }

  setWarp(on) { this.warp.classList.toggle('on', on); this.warp.setAttribute('aria-pressed', String(on)); }

  /** NEXT STEP slip clipped under the mission checklist. */
  setCoach(coach) {
    const el = this.coachEl;
    const s = coach.active ? coach.current() : null;
    el.classList.toggle('hidden', !s);
    this.mission.classList.toggle('coached', !!s);
    const key = s ? `${coach.mission.id}|${s.id}|${coach.done.size}` : '';
    if (!s || key === this.coachKey) { this.coachKey = key; return; }
    this.coachKey = key;
    clear(el);
    const n = coach.steps.indexOf(s);
    const how = typeof s.how === 'string' ? s.how : this.app.touch ? s.how.touch : s.how.desktop;
    el.append(...[
      h('div', { class: 'pips', 'aria-hidden': 'true' }, coach.steps.map((x, i) => h('i', { class: coach.done.has(x.id) ? 'ok' : i === n ? 'now' : '' }))),
      h('div', { class: 'k' }, `NEXT STEP ${n + 1} OF ${coach.steps.length}`),
      h('div', { class: 't' }, s.title),
      h('div', { class: 'how' }, how),
      s.cmd ? h('div', { class: 'cmd' }, h('small', {}, `on ${s.cmd.dev}`), h('code', {}, s.cmd.text)) : null,
      this.app.desk && this.app.world.shortcut(s)].filter(Boolean));
    if (this.app.desk) this.app.world.outline();
    el.scrollTop = 0;
    this.showOpen(); // the slip has another height now
  }

  coachPulse() {
    this.coachEl.classList.remove('pulse');
    void this.coachEl.offsetWidth;
    this.coachEl.classList.add('pulse');
  }

  /** Orange marker over the station the current step needs, or an arrow towards it. It keeps off the cards. */
  setWaypoint(w) {
    const el = this.waypoint;
    el.classList.toggle('hidden', !w);
    if (!w) return;
    const small = w.dist < 2 ? (this.app.touch ? 'here · tap USE' : 'here · aim + E') : `${w.dist.toFixed(0)} m`;
    if (small !== this.wpText || w.label !== this.wpLabel) {
      el.querySelector('b').textContent = this.wpLabel = w.label;
      el.querySelector('small').textContent = this.wpText = small;
      this.wpSize = { w: el.offsetWidth, h: el.offsetHeight };
    }
    const now = performance.now();
    if (now - (this.cardsAt ?? -1e9) > 400) { // measuring on every frame would cost a layout each time
      this.cardsAt = now;
      this.cards = [this.mission, this.services, this.hintBar, ...(this.radio.classList.contains('on') ? [this.radio] : [])].map(e => e.getBoundingClientRect()).filter(r => r.width).map(r => ({ x0: r.left, y0: r.top, x1: r.right, y1: r.bottom }));
    }
    const m = placeMarker(w, this.wpSize, this.cards, { w: innerWidth, h: innerHeight });
    el.classList.toggle('edge', m.how === 'edge');
    el.classList.toggle('below', m.how === 'below');
    el.style.left = `${m.x}px`;
    el.style.top = `${m.y}px`;
    el.style.setProperty('--ang', `${m.angle}rad`);
  }

  setLookHint(on) { this.lookHint.classList.toggle('hidden', !on); }
}
