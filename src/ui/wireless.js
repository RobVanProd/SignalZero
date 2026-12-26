// The service wall and the player's portable receiver share one lobby
// controller. A preview cannot change traffic or produce a walk sample.
import { engineerButton } from './challenge-help.js';
import { h, clear } from './dom.js';
import { button, buttons, tag, letterhead, facts, grid } from './field-instruments.js';
import { occupiedBands, heatMap } from './radio-survey.js';
import { block, evaluateRadio, signalAt, surveyStop, SURVEY } from '../engine/wireless.js';
import { controlsFor, settingLabel, deployRadio, pendingRadio, sampleRadio } from '../game/wlan.js';

const db = r => r + ' dBm';
const rate = n => n + ' Mb/s';
const tick = ok => ok ? '✓ ' : '× ';
const strip = (label, value, ok) => h('div', { class: ok ? 'pass' : 'miss' }, tag(label), h('b', {}, tick(ok), value));

export class WirelessPanel {
  constructor(app) {
    this.app = app;
    this.cell = app.eng.s.wlan;
    this.status = h('div', { class: 'fd-status', role: 'status' });
    this.pane = h('div', { class: 'fd-scroll scroll', tabindex: -1 });
    this.el = h('div', { class: 'fd fd-live wl' }, this.status, this.pane);
    this.paint();
  }

  refresh() {
    const { app, cell } = this;
    const eng = app.eng, up = eng.portUp('GUEST-AP', 'eth0');
    const portal = eng.s.flowState.guest;
    const live = eng.linkStatus('ap-kiosk');
    const summary = 'Live  /  ' + tick(live.up) + (live.up ? 'Associated' : 'Disconnected') +
      '  ·  ' + tick(up) + 'Ethernet uplink  ·  ' + tick(portal?.ok && !portal.degraded) +
      'Portal ' + (!portal?.ok ? 'unavailable' : portal.degraded ? 'degraded' : 'online') + '  /  Rev ' + cell.revision;
    if (this.status.textContent !== summary) this.status.textContent = summary;
    this.status.classList.toggle('up', !!(portal?.ok && !portal.degraded && up && live.up));
    if (cell.walk && this.at && this.at !== this.positionKey()) this.walkPanel();
  }

  positionKey() {
    const pos = this.app.world.controls.pos;
    return pos.x.toFixed(2) + '/' + pos.z.toFixed(2);
  }

  // Walk samples must come from the actual player position. Travelling to
  // an instrument can put you in range, but never takes a measurement.
  walkPanel() {
    const { app, cell } = this, pos = app.world.controls.pos;
    this.at = this.positionKey();
    const here = surveyStop(pos), r = signalAt(cell.config, pos);
    const dirty = pendingRadio(cell);
    const take = () => {
      const e = sampleRadio(app.eng, app.world.controls.pos);
      if (!e) return;
      app.touchedNetwork();
      app.evaluate('action');
      if (!app.scene) this.paint(e.ok ? 'Sample logged. Check the proof list before leaving.' : 'Below target. Check the weaker direction.');
    };
    clear(this.walk).append(tag('Portable receiver  /  Live settings'),
      h('p', {}, h('b', {}, here ? here.name : 'Outside sample area'), '  ·  Down ', db(r.down), '  /  Up ', db(r.up)),
      buttons(button('Take sample here', take, 'primary', { disabled: !here || dirty || !!app.scene })),
      h('p', { class: 'fd-sub' }, dirty ? 'Apply or discard the draft before taking a sample.' : app.desk ?
        'Choose Survey at each marked station. Take a new sample at both locations after the repair.' :
        'Walk or use quick travel. At each stop open M → Wireless and take a sample after the service is ready.'),
      ...SURVEY.map((p,i) => {
        const read = cell.samples[p.id], valid = app.campaign?.evidenceStatus()[i]?.ok;
        return h('div', { class: 'wl-stop' },
          button('Go to ' + p.name, () => { app.closeOverlay(); app.travelTo(p.id); }, 'small'),
          h('samp', {}, valid ? '✓ Logged' : read ? read.ok ? 'Repeat after repair' : 'Below target' : 'No sample'));
      }));
  }

  preview() {
    const { cell, meter } = this, c = cell.draft;
    const draft = pendingRadio(cell), valid = !!block(c);
    this.deploy.disabled = !draft || !valid;
    this.reset.disabled = !draft;
    this.undo.disabled = draft || !cell.previous;
    this.flag.textContent = draft ? 'Preview  /  Not applied' : 'Live  /  Rev ' + cell.revision;
    if (cell.walk) this.walkPanel();
    clear(meter);
    if (!valid) {
      meter.append(h('p', { class: 'fd-error', role: 'status' }, '80 MHz needs the 5 GHz band. Choose another width or primary channel.'));
      return;
    }
    const result = evaluateRadio({ ...cell, config: c });
    const { link, edge, checkpoints } = result;
    const payload = link.effective, share = link.air.busy;
    meter.append(h('div', { class: 'wl-results', 'aria-live': 'polite' },
      strip('Kiosk', link.up ? c.ssid : link.reason, link.up),
      strip('WPA3 offered', c.mode === 'WPA2' ? 'No' : 'Yes', c.mode !== 'WPA2'),
      strip('Busy time', share + '%', share <= 35),
      strip('Payload', rate(payload), payload >= cell.minimum)),
    h('p', { class: 'fd-sub' }, 'Signal at kiosk ', db(link.rf.down), '  ·  Radio rate ', rate(link.phy),
      '  ·  Payload estimate includes airtime, overhead and retries.'));
    if (cell.phase > 0) meter.append(occupiedBands(c, cell.nearby),
      h('p', { class: 'fd-sub' }, 'Own traffic 10%  ·  Co-channel ', link.air.competing, '%  ·  Overlap ', link.air.adjacent, '%.'));
    if (cell.walk) {
      meter.append(tag((draft ? 'Preview' : 'Live') + '  /  Two-way signal in dBm'),
        grid(['Location', 'Down', 'Up', 'Target'], [
          ...SURVEY.map((p,i) => [p.name, checkpoints[i].down, checkpoints[i].up, tick(checkpoints[i].worst >= -67) + '≥ −67']),
          ['Street', edge.down, '—', tick(edge.down <= -77) + '≤ −77'],
        ]), heatMap(c, this.app.world.controls.pos));
    }
  }

  paint(message = '') {
    const { app, cell } = this;
    const step = app.mission()?.wireless;
    const hints = app.currentHint(), coached = app.coach.active;
    const oldTop = this.pane.scrollTop;
    const oldHints = this.pane.querySelector('.fd-incident-hints')?.open;
    const order = h('article', { class: 'fd-ticket slip canary holes' }, letterhead('field'),
      tag((step?.id || 'On call') + '  /  GUEST-AP  ·  Lobby'), h('h2', {}, 'Wireless controller'),
      step && h('p', {}, step.task),
      facts([
        ['Client profiles', 'HMN-Guest. Kiosk uses WPA2. Keep WPA3 for newer clients. Credentials already enrolled.'],
        ['Approved band', cell.legacy ? 'Kiosk restricted to 2.4 GHz.' : 'Dual band. One stream at 2.4 or 5 GHz.'],
        ['Limits', 'Busy ≤ 35%. Estimated payload ≥ ' + rate(cell.minimum) + '.'],
        ['Wired path', 'ACCESS-SW Gi0/6  ·  Guest VLAN ' + app.eng.s.params.vlans.guest + '. AP power is independent.'],
        ...(cell.walk ? [['Survey', 'Both directions ≥ −67 dBm. Client transmits at 14 dBm. Street downlink ≤ −77 dBm.']] : []),
      ]),
      cell.walk && (this.walk = h('div', { class: 'wl-work' })),
      step && coached && h('aside', {}, tag('Coach  /  Try a change'), h('p', {}, step.experiment),
        h('details', {}, h('summary', {}, 'How to read this'), h('p', {}, step.why))),
      h('details', { class: 'fd-incident-hints', open: oldHints }, h('summary', {}, 'Incident hints'),
        hints.text && h('p', { style: { whiteSpace: 'pre-line' } }, hints.text),
        hints.next && button(hints.label, () => { app.useHint(); this.paint(); }, 'small'), engineerButton(app)));
    const fields = controlsFor(cell).map(([id, label, values]) => {
      const input = h('select', { id: 'wl-' + id, onchange: () => {
        cell.draft[id] = values[input.selectedIndex];
        app.touchedNetwork();
        this.note.textContent = pendingRadio(cell) ? 'Preview only. Apply to change the live radio.' : 'No pending changes.';
        this.preview();
      } }, values.map(v => h('option', { value: String(v), selected: cell.draft[id] === v }, settingLabel(id, v))));
      return h('div', { class: 'fd-setting' }, h('label', { for: input.id }, label), input);
    });
    const action = what => {
      if (app.scene || app.campaign?.st.phase === 'complete') return;
      if (what === 'reset') cell.draft = { ...cell.config };
      else if (!deployRadio(app.eng, what === 'undo' ? cell.previous : cell.draft)) return;
      app.touchedNetwork();
      app.evaluate('action');
      if (!app.scene) this.paint(what === 'reset' ? 'Draft discarded.' :
        'Radio applied. Recheck the live path and repeat user tests after your last repair.');
    };
    this.flag = tag('');
    this.note = h('div', { class: 'fd-note', role: 'status' }, message || 'Change a setting for a preview. The top strip always shows the live path.');
    this.deploy = button('Apply settings', () => action('deploy'), 'primary');
    this.reset = button('Discard draft', () => action('reset'), 'small ghost');
    this.undo = button('Roll back', () => action('undo'), 'small ghost');
    this.meter = h('div', { class: 'wl-meter' });
    const panel = h('section', { class: 'glass fd-instrument' },
      h('div', { class: 'fd-meterhead' }, h('h3', {}, 'Lobby radio'), this.flag),
      h('div', { class: 'fd-settings' }, fields), this.note, buttons(this.deploy, this.reset, this.undo), this.meter);
    this.preview();
    const focused = this.el.contains(document.activeElement);
    clear(this.pane).append(h('div', { class: 'fd-inner fd-desk' }, order, panel));
    this.pane.scrollTop = oldTop;
    if (focused) this.pane.focus({ preventScroll: true });
    this.refresh();
  }
}
