// Both the physical service wall and the portable map mount this panel.
// Address selection previews only the local routing decision. Tests and
// the live path always use the last applied profile in the district.
import { h, clear } from './dom.js';
import { button, buttons, tag, letterhead, facts } from './field-instruments.js';
import { VPN_TESTS, TUNNEL_COMMANDS } from '../content/long-distance.js';
import { VPN, adapter, branchReadings, innerMtu } from '../engine/vpn.js';
import { vpnFields, deployVpn, pendingVpn, validVpn, draftVpn, testVpn } from '../game/tunnels.js';

const mark = yes => yes ? '✓ ' : '× ';
const note = text => h('p', { class: 'fd-sub' }, text);

function jobFacts(v) {
  const list = [];
  if (v.phase < 2 || v.phase === 4) list.push(
    ['One laptop', 'ONCALL-WIFI at 192.168.1.50. ONCALL-VPN at 10.42.200.50 reaches EDGE-RTR Gi0/5.'],
    ['Private', 'DNS 10.42.10.10. Records at clinic.ops.example, 10.42.10.20 on TCP 443. Keep TCP 22 blocked.'],
    ['Video', '203.0.113.80 must see ' + (v.requireFull ? 'the clinic exit 198.51.100.2.' : 'the home exit 203.0.113.200.')]);
  if (v.site) list.push(
    ['Outer IPs', 'EDGE-RTR 198.51.100.2 and BRANCH-RTR 198.51.100.10. The provider manages identity and protection.'],
    ['Inner routes', 'Clinic 10.42.10.0/24 and branch 10.43.10.0/24 only. Branch workstation 10.43.10.50.'],
    ['Standby', 'EDGE-RTR Gi0/4 at 172.31.42.1/30. BRANCH-RTR Gi0/3 at 172.31.42.2/30.']);
  if (v.phase >= 3) list.push(
    ['Contract', 'Outer MTU 1500 B. Allow ' + v.envelope + ' B for this VPN. Keep at least ' + (innerMtu(v) - 56) + ' B of TCP data.'],
    ['Headers', 'IPv4 20 B. Add 20 B for TCP or 8 B for ICMP echo. No options.']);
  return list;
}

function routePreview(profile) {
  return h('div', { class: 'vpn-preview' }, tag('Laptop  /  First hop'),
    [['DNS', profile.dns], ['Chart', VPN.records], ['Video', VPN.portal]].map(([label, ip]) => {
      const secure = adapter(profile, ip) === VPN.tunnel;
      return h('div', { class: 'vpn-line' }, h('span', {}, label), h('samp', {}, ip),
        h('span', { class: 'vpn-wire' + (secure ? ' secure' : ''), 'aria-hidden': 'true' }),
        h('b', {}, secure ? 'VPN' : 'Home'));
    }),
    note('A matching prefix selects the virtual adapter. The public tunnel itself still needs home internet.'));
}

function budget(v, draft) {
  const used = draft.mss + 40 + v.envelope;
  const left = 1500 - used;
  const piece = (name, n) => h('span', { class: name, style: { flexGrow: n } });
  return h('div', { class: 'vpn-preview' }, tag('One TCP segment  /  Standby'),
    h('div', { class: 'vpn-bytes', 'aria-hidden': 'true' },
      piece('body', draft.mss), piece('header', 40), piece('envelope', v.envelope), left > 0 && piece('free', left),
      left < 0 && h('i', { style: { left: 150000 / used + '%' } })),
    h('samp', { class: 'vpn-math' }, draft.mss, ' data + 40 headers + ', v.envelope, ' outer = ', used, ' B'),
    h('b', { class: left < 0 ? 'miss' : '' }, left < 0 ? -left + ' B over MTU' : left + ' B spare under MTU'),
    draft.mss < innerMtu(v) - 56 && note('Fits the path. Below the data target for each segment.'));
}

export class TunnelPanel {
  constructor(app) {
    this.app = app;
    this.v = app.eng.s.vpn;
    this.order = app.mission().vpn;
    this.status = h('div', { class: 'fd-status', role: 'status' });
    this.pane = h('div', { class: 'fd-scroll scroll', tabindex: -1 });
    this.el = h('div', { class: 'fd fd-live vpn' }, this.status, this.pane);
    this.paint();
  }

  ticket() {
    const { app, v, order } = this;
    const hints = app.currentHint();
    return h('article', { class: 'fd-ticket slip canary holes' }, letterhead('field'),
      tag(order.id + '  /  ' + order.code), h('h2', {}, order.title),
      h('p', {}, order.task), facts(jobFacts(v)),
      app.coach.active && h('aside', {}, tag('Coach  /  Predict the result'), h('p', {}, order.prompt),
        h('p', {}, order.tryIt), h('details', {}, h('summary', {}, 'How to read this'), h('p', {}, order.why))),
      h('details', { class: 'fd-incident-hints' }, h('summary', {}, 'Incident hints'),
        hints.text && h('p', { style: { whiteSpace: 'pre-line' } }, hints.text),
        hints.next && button(hints.label, () => { app.useHint(); this.paint(); }, 'small')),
      h('details', {}, h('summary', {}, 'What is managed here?'),
        h('p', {}, 'A gateway places a private packet inside a protected outer packet addressed to a public endpoint. In this exercise the provider supplies that protection. Each end gives us a network interface called a handoff. We manage the routes and test the services. A green handoff proves neither.')));
  }

  field([key, label, options]) {
    const { app, v } = this;
    const id = 'vpn-' + key;
    const edit = e => {
      v.draft[key] = e.target.value;
      app.touchedNetwork();
      app.evaluate('action');
      this.note.textContent = pendingVpn(v) ? 'Preview only. Apply or discard before testing.' : 'No pending changes.';
      this.preview();
      this.refresh();
    };
    const input = options ?
      h('select', { id, onchange: edit }, options.map(x => h('option', { value: x, selected: v.draft[key] === x },
        key === 'route' && x === VPN.full ? x + ' · Full' : x))) :
      h('input', { id, value: v.draft[key], inputmode: 'numeric', maxlength: 4, type: 'text', autocomplete: 'off', oninput: edit });
    const current = h('small', { class: 'fd-current' });
    const el = h('div', { class: 'fd-setting' }, h('label', { for: id }, label), input, current);
    this.fields.push({ key, el, input, current });
    return el;
  }

  preview() {
    const { v } = this;
    const dirty = pendingVpn(v), draft = draftVpn(v), valid = validVpn(v, draft);
    this.deploy.disabled = !valid || !dirty;
    this.reset.disabled = !dirty;
    this.undo.disabled = dirty || !v.previous;
    for (const { key, el, input, current } of this.fields) {
      const changed = String(v.draft[key]) !== String(v.config[key]);
      el.classList.toggle('pending', changed);
      current.textContent = changed ? 'Live · ' + v.config[key] : '';
      if (key === 'mss') input.setAttribute('aria-invalid', String(!valid));
    }
    this.flag.textContent = dirty ? 'Preview  /  Unapplied' : 'Live  /  Rev ' + v.revision;
    clear(this.previewBox).append(...[
      this.fields.some(f => f.key === 'route') && routePreview(draft),
      v.phase >= 3 && (valid ? budget(v, draft) :
        h('div', { class: 'fd-error', role: 'status' }, 'Enter a whole number of bytes from 536 through 1460.')),
    ].filter(Boolean));
  }

  apply(action) {
    const { app, v } = this;
    if (app.scene || app.campaign.st.phase === 'complete') return;
    if (action === 'discard') v.draft = { ...v.config };
    else if (!deployVpn(app.eng, action === 'undo' ? v.previous : draftVpn(v))) return;
    app.touchedNetwork();
    app.evaluate('action');
    if (!app.scene) this.paint(action === 'discard' ? 'Draft discarded.' : 'Profile applied. Check both directions and repeat your tests.');
  }

  measure(key) {
    const { app } = this;
    if (app.scene || app.campaign.st.phase === 'complete') return;
    const e = testVpn(app.eng, key);
    if (!e) return;
    app.touchedNetwork();
    app.evaluate('action');
    if (!app.scene) this.refresh();
  }

  // Keep controls mounted between ticks and between tests. This preserves
  // keyboard focus, the text cursor, open notes and scroll position.
  paint(message) {
    const { app, v, order } = this;
    const top = this.pane.scrollTop;
    const expanded = [...this.pane.querySelectorAll('details')].map(x => x.open);
    const focus = this.el.contains(document.activeElement);
    this.flag = tag('');
    this.fields = [];
    this.note = h('div', { class: 'fd-note', role: 'status' }, message ||
      (pendingVpn(v) ? 'Unapplied draft restored. Apply or discard before testing.' : 'Try the live tests before making changes.'));
    this.deploy = button('Apply profile', () => this.apply('deploy'), 'primary');
    this.reset = button('Discard draft', () => this.apply('discard'), 'small ghost');
    this.undo = button('Roll back', () => this.apply('undo'), 'small ghost');
    this.previewBox = h('div', { class: 'vpn-box', 'aria-live': 'polite' });
    this.routes = h('div');
    this.guide = h('div');
    this.proof = h('p', { class: 'fd-sub' });
    this.results = order.tests.map(key => {
      const command = TUNNEL_COMMANDS[key];
      const act = command ? button('Go to dispatch', () => { app.closeOverlay(); app.travelTo('DISPATCH-01'); }, 'small') :
        button(VPN_TESTS[key], () => this.measure(key), 'small', { 'data-vpn-test': key });
      const info = h('div', { class: 'vpn-info', 'aria-live': 'polite' });
      const el = h('div', { class: 'vpn-reading' }, act, info);
      return { key, command, info, el, act };
    });
    const panel = h('section', { class: 'glass fd-instrument' },
      h('div', { class: 'fd-meterhead' }, h('h3', {}, v.phase === 4 ? 'Both tunnels' : v.site ? 'Site handoff' : 'On-call laptop'), this.flag),
      h('div', { class: 'fd-settings' }, vpnFields(v).map(field => this.field(field))),
      this.note, buttons(this.deploy, this.reset, this.undo), this.previewBox, this.routes,
      h('section', { class: 'vpn-checks' }, tag('Live tests  /  Sign-off'), this.proof,
        this.results.map(r => r.el),
        v.phase === 4 && note('Rehearsal takes both ends of the metro circuit offline on a copy of this district. Live traffic is untouched.')));
    const paper = this.ticket();
    paper.append(this.guide);
    clear(this.pane).append(h('div', { class: 'fd-inner fd-desk' }, paper, panel));
    this.pane.querySelectorAll('details').forEach((x, i) => { x.open = !!expanded[i]; });
    this.preview();
    this.guideKey = this.routeKey = null;
    this.refresh();
    this.pane.scrollTop = top;
    if (focus) this.pane.focus({ preventScroll: true });
  }

  refresh() {
    const { app, v } = this, eng = app.eng;
    const up = eng.linkStatus(VPN.client).up;
    const peer = v.site && eng.linkStatus(VPN.site).up;
    const text = 'Live  /  ' + mark(up) + 'Nurse VPN' + (v.site ?
      '  ·  ' + mark(v.pulse.office && v.pulse.annex) + 'Public endpoints  ·  ' + mark(peer) + 'Site VPN' : '') +
      '  /  Rev ' + v.revision;
    if (this.status.textContent !== text) this.status.textContent = text;
    this.status.classList.toggle('up', up && (!v.site || peer));
    if (v.site) {
      const r = branchReadings(eng), key = r.outward + r.back;
      if (key !== this.routeKey) {
        this.routeKey = key;
        clear(this.routes).append(h('div', { class: 'vpn-preview' }, tag('Installed routes  /  Live'),
          h('div', { class: 'vpn-route' }, 'To branch', h('samp', {}, r.outward)),
          h('div', { class: 'vpn-route' }, 'To records', h('samp', {}, r.back)),
          note('O means OSPF. S means static. A longer prefix wins first. With the same prefix, lower administrative distance (AD) wins.')));
      }
    }
    const dirty = pendingVpn(v);
    const evidence = app.campaign.evidenceStatus();
    const ready = app.campaign.st.okSince !== null;
    const tip = dirty ? 'Apply or discard edits to test the live profile.' : ready ?
      'Ready for sign-off. Repeat any check marked pending after your last change.' :
      'Diagnostic mode. Results count toward sign-off once all service goals are met.';
    if (this.proof.textContent !== tip) this.proof.textContent = tip;
    this.results.forEach(({ key, el, command, info, act }, i) => {
      const e = v.readings[key], saved = evidence[i].ok;
      const reading = e && e.change === eng.s.changeSeq;
      act.disabled = dirty || !!app.scene;
      const label = saved ? '✓ Logged' : reading ? mark(e.ok) + (e.ok ? 'Repeat for sign-off' : 'Check failed') : 'Pending';
      const detail = command ? app.coach.active ? command : evidence[i].label : reading ? e.value + ' · ' + e.via : '';
      const state = label + detail;
      if (info.dataset.state !== state) {
        info.dataset.state = state;
        el.classList.toggle('pass', saved);
        el.classList.toggle('miss', !!reading && !e.ok);
        clear(info).append(h('b', {}, label), h('samp', {}, detail));
      }
    });
    const step = app.coach.active && app.coach.current();
    if (step !== this.guideKey) {
      this.guideKey = step;
      clear(this.guide);
      if (step) this.guide.append(h('aside', {}, tag('Next step  /  ' + step.title),
        h('p', {}, step.how), step.cmd && h('samp', {}, step.cmd.text),
        step.where && step.where !== 'WALL' && buttons(button('Go to ' + step.where,
          () => { app.closeOverlay(); app.travelTo(step.where); }, 'small'))));
    }
  }
}
