// Device console window: a real-feeling shell (history, Tab completion, IOS "?" help), a packet-capture tab,
// field notes, and a sidebar with the live mission checklist, quick commands and hints.
import { engineerButton } from './challenge-help.js';
import { ReadOutput } from './read-output.js';
import { PromptGuide } from './prompt-guide.js';
import { h, clear, overlay, tabBar, outLine, cmdLine, Transcript, focusSoon } from './dom.js';
import { icon } from './icons.js';
import { tick } from './hud.js';
import { commandNote } from '../content/command-notes.js';
import { activeSession, createSession, execute, complete, prompt as promptOf } from '../cli/index.js';
import { renderCapture } from './capture.js';
import { fmtIp } from '../engine/ipv4.js';
import { hostAddr } from '../engine/routing.js';
import { hostAddr6 } from '../engine/net6.js';
import { fmtIp6 } from '../engine/ipv6.js';

const QUICK = {
  ios: { router: ['enable', 'show ip interface brief', 'show ip route', 'show running-config', 'show access-lists', 'show ip nat translations', 'show interfaces g0/1', 'show logging', 'show cdp neighbors', 'configure terminal'],
    switch: ['enable', 'show interfaces status', 'show vlan brief', 'show interfaces trunk', 'show spanning-tree', 'show mac address-table dynamic', 'show logging', 'show ip dhcp snooping', 'show processes cpu sorted', 'configure terminal'] },
  windows: ['ipconfig /all', 'ipconfig /renew', 'ipconfig /flushdns', 'ipconfig /displaydns', 'ping ', 'tracert ', 'pathping ', 'nslookup ', 'curl -v https://', 'arp -a', 'route print'],
  linux: ['systemctl status isc-dhcp-server', 'journalctl -u isc-dhcp-server', 'systemctl status named', 'cat /etc/dhcp/dhcpd.conf', 'nano /etc/dhcp/dhcpd.conf', 'dhcpd -t -cf /etc/dhcp/dhcpd.conf', 'cat /etc/bind/db.ops.example', 'nano /etc/bind/db.ops.example', 'named-checkzone ops.example /etc/bind/db.ops.example', 'rndc reload', 'dhcp-lease-list', 'ip a', 'ss -tulpn', 'systemctl status nginx', 'cat /etc/netplan/01-netcfg.yaml'],
};

const CHEATS = {
  ios: [['enable', 'privileged mode (# prompt)'], ['configure terminal', 'enter config mode'], ['interface g0/6', 'select an interface'], ['do show …', 'run show commands from config mode'], ['?', 'list what can come next'], ['Tab', 'complete a keyword'], ['end / exit', 'leave config modes'], ['… | include TEXT', 'filter show output'], ['write memory', 'save running-config']],
  windows: [['ipconfig /all', 'address, mask, gateway, DHCP server, DNS'], ['ping host', 'ICMP reachability (not the app)'], ['tracert host', 'path, hop by hop'], ['nslookup name', 'ask DNS directly (skips cache)'], ['curl -v https://…', 'test the actual application'], ['ipconfig /displaydns', 'this PC\'s DNS cache']],
  linux: [['systemctl status UNIT', 'is the service running?'], ['journalctl -u UNIT', 'why did it stop?'], ['nano FILE', 'edit (Ctrl+O, Enter saves; Ctrl+X exits)'], ['dhcpd -t -cf FILE', 'test DHCP config'], ['named-checkzone ZONE FILE', 'test a DNS zone'], ['rndc reload', 'apply zone changes'], ['… | grep TEXT', 'filter output']],
};

export class TerminalWindow {
  constructor(app) { this.app = app; this.ov = null; }

  console(devId) {
    const app = this.app;
    const c = (app.consoles[devId] ||= { lines: [], hist: [] });
    if (!c.sess) c.sess = createSession(app.eng, devId);
    return c;
  }

  open(station) {
    const app = this.app;
    const devId = station.dev;
    const d = app.eng.s.devices[devId];
    if (!d) return;
    this.devId = devId;
    this.station = station;
    const c = this.console(devId);
    if (!c.lines.length) this.banner(d, c);
    this.histIdx = c.hist.length;
    const osBadge = { ios: 'IOS', windows: 'WIN', linux: 'LNX' }[d.os] || d.os;
    this.log = new Transcript(`os-${d.os}`, l => this.line(l));
    this.out = this.log.el;
    this.reader = new ReadOutput();
    this.guide = new PromptGuide();
    this.input = h('input', { spellcheck: 'false', autocomplete: 'off', autocapitalize: 'off', 'aria-label': 'command', placeholder: innerWidth < 700 ? 'type a command' : d.os === 'ios' ? 'type a command — ? for help, Tab to complete' : 'type a command — help lists supported commands' });
    this.input.addEventListener('keydown', e => this.key(e));
    const form = h('form', { class: 'cmdline', onsubmit: e => { e.preventDefault(); this.submit(); } }, this.guide.label, this.input, h('button', { class: 'btn small', type: 'submit' }, 'RUN ↵'));
    this.capture = h('div', { class: 'capture scroll hidden' });
    this.notes = h('div', { class: 'capture scroll hidden' });
    this.tabs = tabBar([['console', 'Console'], ['capture', 'Packet capture'], ['notes', 'Field notes']], k => this.tab(k), `${d.hostname} views`);
    this.tabs.select('console');
    this.side = h('div', { class: 'wside scroll' });
    const body = h('div', { class: 'wbody' }, h('div', { class: 'wmain' }, this.tabs.el, this.out, this.reader.el, this.capture, this.notes, this.guide.issue, form), this.side);
    const win = h('div', { class: 'window glass', role: 'dialog', 'aria-label': `${d.hostname} console` },
      h('div', { class: 'wbar' }, h('div', { class: 'ic' }, osBadge), h('div', { class: 'ti' }, h('b', {}, station.label), h('small', {}, station.sub)),
        h('button', { class: 'btn small ghost mobile-only', onclick: () => this.side.classList.toggle('show') }, 'Goals'),
        h('button', { class: 'wclose', 'aria-label': 'Close', onclick: () => app.closeOverlay() }, icon('close'))),
      body);
    this.log.show(c.lines); // before the window is on the page: what was printed earlier is not announced again
    this.ov = overlay(win, { onClose: () => app.closeOverlay() });
    this.render();
    this.renderSide();
    this.renderNotes(d);
    if (!app.touch) focusSoon(this.ov, this.input);
  }

  banner(d, c) {
    const app = this.app;
    if (d.os === 'ios') c.lines.push({ t: 'out', text: `\n${d.hostname} con0 is now available\n\nPress RETURN to get started.\n` });
    else if (d.os === 'windows') c.lines.push({ t: 'out', text: 'Microsoft Windows [Version 10.0.26100.2033]\n(c) Microsoft Corporation. All rights reserved.\n' });
    else {
      // landscape-sysinfo layout from the Ubuntu 24.04 MOTD
      const a = hostAddr(app.eng, d);
      const g6 = hostAddr6(app.eng, d).addrs?.[0];
      const L = ['Welcome to Ubuntu 24.04.1 LTS (GNU/Linux 6.8.0-45-generic x86_64)', '',
        `  System load:  0.04              Processes:             118`,
        `  Usage of /:   23.1% of 38.58GB   Users logged in:       1`,
        `  Memory usage: 21%               IPv4 address for ${d.nic}: ${a.addr !== null ? fmtIp(a.addr) : '-'}`,
        `  Swap usage:   0%${g6 ? `                IPv6 address for ${d.nic}: ${fmtIp6(g6.addr)}` : ''}`,
        '', 'Last login: Thu Oct 15 01:12:44 2026 from 10.0.0.5', ''];
      c.lines.push({ t: 'out', text: L.join('\n') });
    }
    if (app.trainerNotes) c.lines.push({ t: 'note', text: d.os === 'ios' ? 'Cisco-style CLI. Start with "enable", then "show …" commands. "?" lists options, Tab completes, abbreviations like "sh ip int br" work.' : d.os === 'windows' ? 'Windows command prompt. Type help for the supported commands.' : 'Ubuntu server shell (you are root). Type help for supported commands.' });
  }

  tab(k) {
    this.tabs.select(k);
    this.out.classList.toggle('hidden', k !== 'console');
    this.reader.el.classList.toggle('hidden', k !== 'console');
    this.guide.issue.classList.toggle('hidden', k !== 'console');
    this.capture.classList.toggle('hidden', k !== 'capture');
    this.notes.classList.toggle('hidden', k !== 'notes');
    if (k === 'capture') this.renderCapture();
    if (k === 'console' && !this.app.touch) this.input.focus();
  }

  line(l) {
    if (l.t === 'cmd') return cmdLine(l);
    if (l.t !== 'note') return outLine(l.text);
    // simulator notes (a real command that is not modelled, a disclosed simplification) always show
    const shown = l.sim || (l.coach ? this.app.coach.active : this.app.trainerNotes);
    return shown ? h('span', { class: `note${l.coach ? ' coach' : ''}${l.sim ? ' sim' : ''}` }, l.text) : null;
  }

  render() {
    const c = this.console(this.devId);
    const guided = this.app.courseOn && this.app.trainerNotes && this.app.mode!=='challenge';
    this.guide.refresh(this.app.eng, c.sess, c.lines, guided);
    this.reader.refresh(c.lines, guided && !this.guide.map?.issue);
    this.log.show(c.lines);
  }

  push(lines) {
    const c = this.console(this.devId);
    for (const l of lines) {
      if (typeof l === 'string') c.lines.push({ t: 'out', text: l });
      else if (l && l.t === 'note') c.lines.push({ t: 'note', text: l.text, coach: !!l.coach, sim: !!l.sim });
    }
    if (c.lines.length > 600) c.lines.splice(0, c.lines.length - 600);
  }

  submit(lineOverride) {
    const app = this.app;
    const c = this.console(this.devId);
    const line = lineOverride ?? this.input.value;
    this.input.value = '';
    const pr = promptOf(app.eng, c.sess);
    c.lines.push({ t: 'cmd', prompt: pr, text: line });
    if (line.trim()) { c.hist.push(line); if (c.hist.length > 80) c.hist.shift(); }
    this.histIdx = c.hist.length;
    const r = app.runCommand(this.devId, c.sess, line);
    if (r.clear) c.lines = [];
    else this.push(r.lines || []);
    if (r.keep) this.input.value = r.keep;
    this.render();
    this.renderSide();
    if (r.trace || r.frames) this.capBadge();
    if (r.editor) app.openEditor(r.editor, () => this.render());
    if (r.logout) this.render();
  }

  capBadge() {
    const b = this.tabs.btns.capture;
    if (!b.querySelector('.badge')) b.append(h('span', { class: 'badge' }, 'new'));
  }

  key(e) {
    const app = this.app;
    const c = this.console(this.devId);
    if (e.key === 'Escape') { e.preventDefault(); app.closeOverlay(); return; }
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      this.histIdx = Math.max(0, Math.min(c.hist.length, this.histIdx + (e.key === 'ArrowUp' ? -1 : 1)));
      this.input.value = c.hist[this.histIdx] ?? '';
      return;
    }
    if (e.key === 'Tab' && !e.shiftKey) { // Shift+Tab leaves the prompt, so the keyboard is never trapped in it
      e.preventDefault();
      const done = complete(app.eng, c.sess, this.input.value);
      if (done) this.input.value = done;
      return;
    }
    if (e.key === '?' && c.sess.os === 'ios') {
      e.preventDefault();
      this.submit(this.input.value + '?');
      return;
    }
    if (e.key === 'c' && e.ctrlKey) {
      if (!getSelection().isCollapsed) return; // output is selected: the browser copies it
      e.preventDefault();
      c.lines.push({ t: 'cmd', prompt: promptOf(app.eng, c.sess), text: this.input.value + '^C' });
      const s = activeSession(c.sess);
      if (s.confirm) s.confirm = null; // a question of the console is given up as well
      this.input.value = '';
      this.render();
      return;
    }
    if (e.key === 'l' && e.ctrlKey) { e.preventDefault(); c.lines = []; this.render(); return; }
    if (e.key === 'z' && e.ctrlKey && c.sess.os === 'ios') { e.preventDefault(); this.submit('end'); }
  }

  renderSide() {
    const app = this.app;
    const side = clear(this.side);
    const d = app.eng.s.devices[this.devId];
    const ev = app.lastEval || {};
    const m = app.missionInfo();
    const step = app.coach.active ? app.coach.current() : null;
    if (step) {
      const how = typeof step.how === 'string' ? step.how : app.touch ? step.how.touch : step.how.desktop;
      const here = step.cmd && step.cmd.dev === this.devId;
      const next = app.desk ? 'Close this window and select the highlighted station.' : 'Close this window (Esc) and follow the orange marker.';
      side.append(h('h5', {}, `NEXT STEP ${app.coach.steps.indexOf(step) + 1} OF ${app.coach.steps.length}`), h('div', { class: 'slip canary coachside' },
        h('div', { class: 't' }, step.title), h('div', { class: 'how' }, how),
        here ? (step.lines || [step.cmd.text]).map(line => [
          h('div', { class: 'line-note' }, commandNote(step, line)),
          h('button', { class: 'chip go', title: 'Fill the prompt with this command, then press Enter', onclick: () => {
            this.input.value = line;
            this.side.classList.remove('show');
            if (!app.touch) this.input.focus();
          } }, line),
        ]) : null,
        step.cmd && !here ? h('div', { class: 'elsewhere' }, `This step runs on ${step.cmd.dev}. ${next}`) : null,
        step.where && step.where !== this.devId && !step.cmd ? h('div', { class: 'elsewhere' }, `Next: ${step.where === 'PATCH' ? 'the patch panel in RACK C' : step.where}. ${next}`) : null));
    }
    const last = app.coach.active ? app.coach.last : null;
    if (last?.learned) side.append(h('h5', {}, `LAST RESULT · ${last.title.toUpperCase()}`), h('div', { class: 'sideblock lastres' }, last.learned));
    if (m) {
      side.append(h('h5', {}, m.code), h('div', { class: 'sideblock' }, h('h3', { style: { marginBottom: '8px' } }, m.title),
        h('ul', { class: 'checklist' }, [...(ev.goals || []).map(g => h('li', { class: g.ok ? 'ok' : '' }, tick(g.ok), g.label)),
          ...(ev.status === 'verify' || (ev.evidence || []).some(e => e.ok) ? (ev.evidence || []).map(e => h('li', { class: `ev ${e.ok ? 'ok' : ''}` }, tick(e.ok), e.label)) : [])])));
      if (ev.status === 'verify') side.append(h('div', { class: 'hintbox slip canary' }, 'The fix seems to be in place. Now prove it the way a user would experience it.'));
    }
    const q = d.os === 'ios' ? QUICK.ios[d.kind === 'router' ? 'router' : 'switch'] : QUICK[d.os] || [];
    side.append(h('h5', {}, 'QUICK COMMANDS'), h('div', { class: 'chips' }, q.map(cmd => h('button', { class: 'chip', title: cmd.endsWith(' ') || cmd.endsWith('//') ? 'fills the prompt; add a target' : 'click to fill, Enter to run', onclick: () => { this.input.value = cmd; if (!app.touch) this.input.focus(); } }, cmd))));
    if (m && app.hintsAllowed()) {
      const hint = app.currentHint();
      // the new button gets the focus of the old one; described by the hint, it reads it out
      side.append(h('h5', {}, 'STUCK?'), h('button', { class: 'btn small hintbtn', 'aria-describedby': hint.text ? 'hint-text' : null, onclick: () => { app.useHint(); this.renderSide(); this.side.querySelector('.hintbtn')?.focus(); } }, hint.next ? hint.label : 'All hints shown'));
      if (hint.text) side.append(h('div', { class: 'hintbox slip', id: 'hint-text' }, hint.text));
      const help = engineerButton(app);
      if (help) side.append(help);
    }
  }

  renderCapture() {
    const b = this.tabs.btns.capture.querySelector('.badge');
    if (b) b.remove();
    renderCapture(this.capture, this.app, this.devId);
  }

  renderNotes(d) {
    const app = this.app;
    const n = clear(this.notes);
    const a = d.kind === 'host' ? hostAddr(app.eng, d) : null;
    n.append(h('div', { class: 'panelpad' },
      h('div', { class: 'eyebrow' }, 'DEVICE'), h('h3', { style: { margin: '6px 0 4px' } }, d.hostname), h('div', { class: 'muted' }, d.role || ''),
      a && a.addr !== null ? h('p', { class: 'mono' }, `IPv4 ${fmtIp(a.addr)}/${a.len}${a.gw ? `  gw ${fmtIp(a.gw)}` : ''}`) : null,
      h('h4', { class: 'eyebrow', style: { marginTop: '18px' } }, 'CHEAT SHEET'),
      h('table', { class: 'table' }, h('tbody', {}, (CHEATS[d.os] || []).map(([k, v]) => h('tr', {}, h('td', { class: 'mono' }, k), h('td', {}, v))))),
      h('p', { class: 'muted', style: { marginTop: '14px', fontSize: '12px' } }, 'The output closely imitates real Cisco IOS, Windows and Ubuntu formats, but this is a training simulation: a subset of commands and a bounded network model.')));
  }

  close() { this.guide?.close(); this.reader?.close(); if (this.ov) { this.ov.remove(); this.ov = null; } }
}
