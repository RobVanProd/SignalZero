// The two echo requests come from this bench. Keep their captures so the
// learner can run other commands between looking at the two handoffs.
import { h, clear } from './dom.js';
import { setGw } from '../content/bench.js';
import { fmtIp } from '../engine/ipv4.js';
import { macLinux } from '../engine/model.js';

const stopNames = ['The problem', 'Call the next desk', 'Local delivery', 'Across the hall', 'Call the server', 'Two deliveries', 'Your turn'];
const buttons = (text, onclick, style = '') => h('button', { class: 'btn ' + style, onclick }, text);
const p = (...args) => h('p', {}, ...args);
const path = f => [f.from, f.seg, f.to[0]].filter(Boolean).join(' → ');

export class FirstWatch {
  constructor(screen) {
    this.screen = screen;
    this.stage = 0;
    this.strip = h('div', { class:'bn-tour-strip' });
    this.consoleLink = buttons('Back to instructions', () => { screen.setTab('lesson'); screen.card.focus(); }, 'small bn-tour-console');
  }
  get picking() { return this.stage === 0 || this.stage === 3; }

  redraw(stage, hint = '') {
    const s = this.screen;
    s.pause();
    this.hint = hint;
    this.stage = stage;
    s.setTab('lesson');
    s.card.scrollTop = 0;
    s.renderCard();
    s.renderDiagram();
    s.card.focus({ preventScroll:true });
  }

  choose(id) {
    if (!this.picking) return;
    const local = !this.stage;
    if (local && id === 'SW1') return this.redraw(1);
    if (!local && id === 'R1') {
      const r = this.screen.run;
      setGw(r.eng, 'PC-A', r.v['R1-lan']);
      return this.redraw(4);
    }
    const why = {
      'PC-A':'PC-A sends the message. Follow its cable to the next box.',
      'PC-B':'PC-B is a desk at the end of a cable. Trace the cable back.',
      SRV:'SRV is the server. Its only cable leads to SW2.',
      SW1:'SW1 joins the desks on one network. Follow its other cable to the box between the two shaded areas.',
      SW2:'SW2 connects the server to its own network. Find the point where the two shaded areas meet.',
      R1:'R1 has a cable on each network. Trace the two desk cables to the box they share.',
    };
    this.redraw(this.stage, why[id]);
  }

  observe(dev, result) {
    if (![1,4].includes(this.stage)) return;
    const local = this.stage === 1;
    const target = local ? 'PC-B' : 'SRV';
    const frames = result.frames || [];
    const leg = (a, b) => frames.find(f => f.kind === 'ip' && f.dir === 'request' &&
      f.from === a && f.to[0] === b && fmtIp(f.pkt.dst) === this.screen.run.v[target]);
    const legs = local ? [leg('PC-A','PC-B')] : [leg('PC-A','R1'), leg('R1','SRV')];
    if (dev !== 'PC-A' || !legs.every(Boolean) || !frames.some(f => f.kind === 'reply-home' && !f.label?.startsWith('ICMP'))) {
      this.hint = 'We need a reply from ' + target + ' at PC-A. Try the command on this card. If you changed a setting, restore the demo and try again.';
      this.screen.renderCard();
      return;
    }
    this.capture = this.screen.run.lastFrames;
    this.legs = legs;
    this.redraw(local ? 2 : 5);
    this.replay(0, false);
    return true;
  }

  replay(i, open = true) {
    const s = this.screen;
    s.pause();
    if (open) s.setTab('network');
    s.run.lastFrames = this.capture;
    s.show(this.capture.frames.indexOf(this.legs[i]));
    if (!s.card.clientWidth) this.strip.querySelector('button')?.focus({ preventScroll:true });
  }

  reset() {
    const s = this.screen;
    s.pause();
    s.run.reset();
    s.dev = 'PC-A';
    s.termDev = s.offer = null;
    s.frameIdx = 0;
    s.setTab('lesson');
  }

  finish(placement) {
    const s = this.screen;
    this.reset();
    this.strip.remove();
    s.tour = null;
    s.card.focus({ preventScroll:true });
    if (placement) { s.renderAll(); s.placement(); }
    else s.advance();
  }

  render(c) {
    const s = this.screen;
    const stage = this.stage, local = stage < 3;
    const v = s.run.v;
    const ask = local ? 'Which box has a cable to both desks?' : 'Which box connects the two networks?';
    const next = text => buttons(text, () => this.redraw(stage + 1), 'primary');
    const map = () => {
      s.setTab('network');
      s.svg.querySelector('[role=button]')?.focus({ preventScroll:true });
    };
    clear(this.strip).append(h('span', {}, this.picking ? ask : [1,4].includes(stage) ? 'Send the ping from PC-A.' : 'Follow the lit cables.'),
      buttons('Back to lesson', () => { s.setTab('lesson'); c.focus({ preventScroll:true }); }, 'small'));
    c.append(h('div', { class:'eyebrow' }, 'WALKTHROUGH  /  ' + (stage + 1) + ' OF ' + stopNames.length),
      h('h2', {}, stopNames[stage]));
    this.consoleLink.textContent = this.hint && [1,4].includes(stage) ? 'No reply yet · see instructions' : 'Back to instructions';
    const box = h('div', { class:'bn-tour' });
    c.append(box);
    if (this.picking) {
      box.append(local ? p('You’re on duty at Halden. Two desks share a local network. Can PC-A send a message to PC-B? Follow the cables on the network diagram.') :
        p('The server, SRV, is on a different network. Each shaded area has its own switch. To reach the server, PC-A needs help.'),
        h('div', { class:'bn-goal' }, h('b', {}, ask), p('Pick a device on the diagram or choose its label here.')),
        buttons('Inspect network diagram', map, 'small bn-tour-map'),
        h('div', { class:'bn-tour-choices' }, ['SW1','R1','SRV','SW2'].map(id => buttons(id, () => this.choose(id)))));
    } else if ([1,4].includes(stage)) {
      const dest = local ? 'PC-B' : 'SRV', line = 'ping -c 1 ' + v[dest];
      box.append(local ?
        p('SW1 is a ', h('b', {}, 'switch'), '. It forwards messages between devices on this local network.') :
        p('R1 is a ', h('b', {}, 'router'), '. It passes messages between networks. I’ve set PC-A’s default gateway to ', v['R1-lan'], ', R1’s address on the desk side. PC-A can now send traffic for other networks to R1.'),
        p(local ? 'An IP address identifies where to send a message. PC-B’s address is ' + v[dest] + '.' :
          'Send the same test to the server’s IP address. Watch where PC-A sends it first.'),
        h('div', { class:'bn-goal' }, h('b', {}, 'Ask ' + dest + ' for a reply.'), p('Select this line to load it into PC-A’s console. Press Run or Enter to send it.')),
        h('button', { class:'chip go', onclick: () => s.fill('PC-A',line) }, line),
        p(h('b', {}, 'ping'), ' asks for an echo. On Linux, ', h('b', {}, '-c 1'), ' sends one request. A reply proves the message got there and back.'));
    } else if (stage === 2) {
      const f = this.legs[0];
      box.append(h('div', {class:'bn-stamp'}, 'REPLY RECEIVED'),
        p('The ping travels in a ', h('b', {}, 'packet'), '. Its destination IP is ', fmtIp(f.pkt.dst), '.'),
        p('To cross this network the packet rides inside an Ethernet ', h('b', {}, 'frame'),
          '. The frame carries a local delivery address called a MAC address. SW1 reads it to choose an outgoing port.'),
        this.reading(f, 0),
        p('PC-B is local. Its own MAC is on the frame. Would that still work across two networks?'),
        next('Try a longer trip'));
    } else if (stage === 5) {
      box.append(p('The server replied. Look at the two frames that carried your request. Select a row to follow that part of the trip.'),
        this.reading(this.legs[0], 0), this.reading(this.legs[1], 1),
        h('b', {}, 'Which destination changed at R1?'),
        h('div', { class:'bn-opts' },
          buttons('The IP on the packet', () => this.redraw(5, 'Read the IP on each row. Both point to SRV. Now compare the last two pairs of the MAC addresses.')),
          buttons('The MAC on the frame', () => { this.redraw(6); this.replay(1, false); })));
    } else {
      box.append(h('div', { class:'bn-stamp' }, 'PATH TRACED'),
        p('R1 took the packet out of one frame and put it in another for the next network. The IP destination stayed the server. The local MAC destination changed from R1 to SRV.'),
        p('That first recipient is the ', h('b', {}, 'next hop'), '. For PC-B it was PC-B itself. For the server it was R1.'),
        p('Next you’ll start with an empty address cache and no default gateway. Work out which devices you can still reach, then teach PC-A the way out.'),
        buttons('Start lesson 1', () => this.finish(false), 'primary'));
    }
    if (this.hint) box.prepend(h('div', { class:'bn-hint concept', role:'status' }, this.hint));
    if (this.hint && [1,4].includes(stage)) box.append(buttons('Restore demo', () => {
      this.reset();
      if (!local) setGw(s.run.eng, 'PC-A', v['R1-lan']);
      this.redraw(stage);
      s.renderAll();
    }, 'small'));
    if (stage < 6) c.append(h('div', { class:'bn-tour-skip' },
      buttons('Start lesson now · skip walkthrough', () => this.finish(false), 'small ghost'),
      !stage && buttons('I know this: test me (4 questions)', () => this.finish(true), 'small ghost')));
  }

  reading(f, i) {
    return h('button', { class:'bn-tour-reading', onclick: () => this.replay(i) },
      h('b', {}, '▶  ' + path(f)), h('span', {}, 'IP   ' + fmtIp(f.pkt.dst)), h('span', {}, 'MAC  ' + macLinux(f.dst)));
  }
}
