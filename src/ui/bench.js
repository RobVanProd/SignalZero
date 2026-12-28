// The apprenticeship bench screen: lesson card, live network diagram, frame-by-frame view and Ubuntu consoles.
// Everything shown is read from the one bench engine the lesson runtime owns (src/game/lesson.js): the diagram's
// addresses, routes and ARP tables, the frames (derived from the probes the last command really sent) and the
// step's completion (a live check of the network, re-checked before any "done" is shown).
import { h, addChildren, clear, overlay, ask, outLine, cmdLine, Transcript } from './dom.js';
import { icon } from './icons.js';
import { sheet, lightMark } from './forms.js';
import { fmtIp, parseIp, networkOf } from '../engine/ipv4.js';
import { fmtIp6 } from '../engine/ipv6.js';
import { V6_FLOORS, v6Summary } from '../content/dual-bench.js';
import { hostAddr } from '../engine/routing.js';
import { neighbors } from '../engine/neighbor.js';
import { macLinux } from '../engine/model.js';
import { activeSession, prompt as promptOf } from '../cli/index.js';
import { MISCONCEPTIONS, LESSONS } from '../content/lessons.js';
import { FLOORS, TRANSIT } from '../content/network-bench.js';
import { PANELS } from '../content/copper-bench.js';
import { roundReport, sitePlan, showProof } from './clinic-bench.js';
import { caseDebrief } from '../content/case-readings.js';
import { caseDebriefCard } from './case-debrief.js';
import { FirstWatch } from './first-watch.js';
import { radioLab } from './radio-lab.js';
import { changeWindow } from './change-window.js';
import { portMirror } from './port-mirror.js';
import { recoveryLab } from './recovery-lab.js';
import { ReadOutput } from './read-output.js';
import { LinePractice } from './line-practice.js';
import { PromptGuide } from './prompt-guide.js';
import { RoutingClock } from './ospf-clock.js';
import { addressPlan, addressSheet } from './subnet-sheet.js';
import { PatchWindow } from './patch.js';
import { openEditor } from './editor.js';
import { OBJECTIVES } from '../content/objectives.js';
import { practiceTool } from './practice-tools.js';
import { LessonRun } from '../game/lesson.js';

const SVGNS = 'http://www.w3.org/2000/svg';
// Where things stand on the diagram: in a row on a wide screen, from top to bottom on a phone. `arp` = where the ARP
// table of a host is written: [x, y of the first line, line step, text-anchor], clear of every cable.
const HOST = [160, 66];
const WIDE = {
  view: [698, 344], near: [3, 3, 302, 338], far: [385, 3, 310, 338],
  at: { 'PC-A': [94, 120], 'PC-B': [94, 224], SW1: [237, 172], R1: [345, 172], SW2: [453, 172], SRV: [605, 172] },
  arp: { 'PC-A': [-80, -42, -15, 'start'], 'PC-B': [-80, 49, 15, 'start'], SRV: [80, 49, 15, 'end'] },
  ports: [['‹ eth0', 0, 46, 'middle'], ['› eth1', 0, 62, 'middle']],
};
const TALL = {
  view: [392, 436], near: [3, 3, 386, 188], far: [3, 254, 386, 179],
  at: { 'PC-A': [92, 90], 'PC-B': [300, 90], SW1: [196, 160], R1: [196, 224], SW2: [196, 288], SRV: [196, 356] },
  arp: { 'PC-A': [-82, -42, -13, 'start'], 'PC-B': [82, -42, -13, 'end'], SRV: [0, 47, 13, 'middle'] },
  ports: [['▲ eth0', 52, -4, 'start'], ['▼ eth1', 52, 13, 'start']],
};
const phone = matchMedia('(max-width: 620px)');
const BRANCH = {
  ...WIDE, view: [848,344], near: [3,3,278,338], far: [567,3,278,338],
  at: { ...WIDE.at, SW1: [219,172], R1: [323,172], R2: [525,172], SW2: [629,172], SRV: [754,172] },
  transit: [424,123,'middle'],
};
const BRANCH_TALL = {
  ...TALL, view: [392,512], far: [3,330,386,179],
  at: { ...TALL.at, R2: [196,300], SW2: [196,364], SRV: [196,432] },
  transit: [135,266,'end'],
};
const TUNNEL={
  ...BRANCH,view:[848,396],near:[3,3,278,390],far:[567,3,278,390],
  at:{'PC-A':[90,121],'PC-B':[90,232],SW1:[219,192],R1:[323,192],R2:[525,192],SW2:[629,192],
    SRV:[754,192],ISP:[424,54],PUB:[519,54],DNS:[629,87]},
  transit:[424,222,'middle'],vpn:[424,180],
};
const TUNNEL_TALL={
  ...TALL,view:[392,607],far:[3,412,386,192],
  at:{'PC-A':[92,90],'PC-B':[300,90],SW1:[196,160],R1:[73,230],ISP:[232,301],PUB:[340,301],
    R2:[73,372],SW2:[196,451],DNS:[324,450],SRV:[196,523]},
  transit:[66,317,'middle'],vpn:[73,293],
};
const IDENTITY={...WIDE,at:{...WIDE.at,AUTH:[453,77]}};
const IDENTITY_TALL={...TALL,at:{...TALL.at,AUTH:[87,285]}};
const POWER = {
  ...WIDE, view:[736,406],near:[3,3,332,400],far:[414,3,319,400],
  at:{'PC-A':[93,124],'PC-B':[93,242],SW1:[258,186],R1:[375,186],SW2:[496,186],SRV:[633,186],
    PHONE:[258,77],REC:[205,355],DOOR:[293,355]},
};
const POWER_TALL = {
  ...TALL,view:[392,509],near:[3,3,386,261],far:[3,327,386,179],
  at:{'PC-A':[92,90],'PC-B':[300,90],SW1:[196,194],R1:[196,297],SW2:[196,361],SRV:[196,429],
    PHONE:[64,208],REC:[328,186],DOOR:[328,238]},
};
const plan = service => service==='tunnel' ? (phone.matches?TUNNEL_TALL:TUNNEL) :
  service==='identity' ? (phone.matches?IDENTITY_TALL:IDENTITY) :
  service==='power' ? (phone.matches?POWER_TALL:POWER) :
  ['routes','clinic','commission','ospf','translation','light','monitor','quality'].includes(service) ? (phone.matches ? BRANCH_TALL : BRANCH) : (phone.matches ? TALL : WIDE);
const HOSTS = ['PC-A', 'PC-B', 'SRV'];
const SPEEDS = [0.25, 0.5, 1];

function s(tag, attrs = {}, ...kids) {
  const el = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== null && v !== undefined) el.setAttribute(k, v);
  for (const c of kids.flat()) if (c !== null && c !== undefined) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return el;
}

export class BenchScreen {
  constructor(app, lesson, opts = {}) {
    this.app = app;
    this.lesson = lesson;
    this.run = new LessonRun(lesson, { log: (t, d) => app.telemetry.log(t, d), ...opts, working: !!app.courseOn, seed: opts.seed ?? Math.floor(Math.random() * 1000) });
    const restored = this.run.restored;
    this.consoles = [...HOSTS, ...(lesson.consoles || { leases: ['R1'], change: ['R1'], offers: ['SW1','R1'], subnets: ['R1'], dual: ['R1'], daybreak: ['R1'], ospf: ['R1','R2'], routes: ['R1','R2'], floors: ['SW1','R1'], copper: ['SW1','R1'], clinic: ['SW1','R1','R2'] }[lesson.service] || [])];
    this.routing = lesson.clock && new RoutingClock(this);
    this.dualStack = ['dual','daybreak','filter'].includes(lesson.service);
    this.showV6 = this.dualStack && restored?.v6 !== false;
    this.proofAvailable = !!this.run.transfer?.proof || lesson.steps.some(s => s.proof);
    this.canPatch = !!this.run.eng.s.patch;
    this.segmented = ['floors','clinic','commission'].includes(lesson.service);
    this.dev = this.run.step?.focus || this.run.step?.commands?.[0]?.dev || 'PC-A';
    if (this.consoles.includes(restored?.dev)) this.dev = restored.dev;
    this.frameIdx = 0;
    if (this.run.lastFrames?.frames?.[restored?.frame]) this.frameIdx = restored.frame;
    if (this.run.phase === 'check') {
      const step = this.run.step;
      const k = this.run.st.checks[step.id], option = step.check.options[k];
      if (option) this.checkAnswer = { k, option, correct:step.id === 'transfer' ? option.fault === this.run.st.transferFault : !!option.correct };
    }
    this.playing = false;
    this.speed = 0.5;
    this.tab = 'lesson';
    if (app.courseOn && lesson.id === 'L01' && this.run.step?.id === 'intro') this.tour = new FirstWatch(this);
    this.build();
    this.renderAll();
    this.onResize = () => this.renderDiagram();
    phone.addEventListener('change', this.onResize);
    // the bench runs in real time, so ARP entries age (REACHABLE -> STALE) while you watch
    if (!lesson.clock) this.clock = setInterval(() => { this.run.eng.advance(1); this.renderDiagram(); }, 1000);
  }

  // ------------------------------------------------------------------ layout
  build() {
    const L = this.lesson;
    this.card = h('div', { class: 'bn-card scroll', tabindex: -1 });
    this.svg = s('svg', { class: 'bn-svg', role: 'group', 'aria-label': 'bench network diagram' });
    this.frameBox = h('div', { class: 'bn-frames' });
    this.buildFrames();
    this.term = h('div', { class: 'bn-term' });
    this.progress = h('div', { class: 'bn-progress' });
    const labels = h('div', { class: 'bn-labels' },
      h('button', { class: 'bn-label real', onclick: () => this.scope() }, L.service ? 'SIMULATED SERVICES' : 'REAL COMMANDS · LAB-CHECKED'),
      h('button', { class: 'bn-label accel', onclick: () => this.scope('time') }, L.clock ? 'MANUAL CLOCK' : 'ACCELERATED TIME'),
      h('button', { class: 'bn-label tut', onclick: () => this.scope('tutorial') }, 'TUTORIAL VIEW'));
    this.tabs = h('div', { class: 'bn-tabs' }, ['lesson', 'network', 'console'].map(t => h('button', { class: 'bn-tab', 'data-tab': t, onclick: () => this.setTab(t) }, t.toUpperCase())));
    const stacks = this.dualStack && h('div', { class: 'bn-stacks' }, h('b', {class:'eyebrow'}, 'Address view'),
      [4,6].map(family => h('button',{type:'button', class:'btn small', 'aria-pressed':String(family === (this.showV6 ? 6 : 4)),
        onclick: () => {
          this.showV6 = family === 6;
          for (const b of stacks.querySelectorAll('button')) b.setAttribute('aria-pressed',String(b.textContent === 'IPv' + family));
          this.pause();
          this.renderDiagram();
          this.animate(this.run.lastFrames?.frames?.[this.frameIdx]);
        }}, 'IPv' + family)));
    this.root = h('div', { class: 'bench' + (L.service ? ' bn-service bn-' + L.service : ''), role: 'dialog', 'aria-label': `${L.code} ${L.title}` },
      h('div', { class: 'bn-top' },
        lightMark(30), h('div', {}, h('div', { class: 'eyebrow' }, L.code), h('div', { class: 'bn-title' }, L.title, h('span', {}, L.subtitle))),
        this.progress, labels,
        h('button', { class: 'btn small ghost', onclick: () => this.exit() }, 'Exit lesson')),
      this.tabs, this.routing?.actions,
      h('div', { class: 'bn-body' },
        h('section', { class: 'bn-col bn-lesson sheet holes', 'data-pane': 'lesson' }, this.card),
        h('section', { class: 'bn-col bn-net', 'data-pane': 'network' }, this.tour?.strip, stacks, h('div', { class: 'bn-svgwrap' }, this.svg), this.routing?.net, this.frameBox),
        h('section', { class: 'bn-col bn-con', 'data-pane': 'console' }, this.term)));
    this.ov = overlay(this.root, { dismissable: false, cls: 'bench-ov' });
    this.setTab('lesson');
  }

  setTab(t) {
    this.tab = t;
    for (const b of this.tabs.children) { b.classList.toggle('on', b.dataset.tab === t); b.setAttribute('aria-pressed', String(b.dataset.tab === t)); }
    for (const p of this.root.querySelectorAll('[data-pane]')) p.classList.toggle('show', p.dataset.pane === t);
  }

  renderAll() {
    this.renderProgress();
    this.renderCard();
    this.renderDiagram();
    this.renderFrames();
    this.renderTerm();
  }

  renderProgress() {
    const p = clear(this.progress);
    this.lesson.steps.forEach((st, i) => {
      const cls = this.run.st.completed.includes(st.id) ? 'done' : this.run.st.skipped.includes(st.id) ? 'skip' : i === this.run.st.i ? 'cur' : '';
      p.append(h('span', { class: `bn-dot ${cls}`, title: st.title }));
    });
  }

  // ------------------------------------------------------------------ lesson card
  renderCard() {
    this.routing?.update();
    const run = this.run;
    // a new step or phase starts at its top, and the keyboard focus stays on the worksheet
    const at = run.finished ? 'end' : `${run.st.i}|${run.phase}`;
    const held = this.card.contains(document.activeElement);
    if (at !== this.cardAt) this.card.scrollTop = 0;
    this.cardAt = at;
    this.lines = null;
    this.updateGuideLink();
    const c = clear(this.card);
    if (held) c.focus({ preventScroll: true });
    if (run.finished) return this.renderSummary(c);
    const st = run.step;
    this.proof = null;
    if (this.tour && st.id === 'intro' && run.phase === 'read') return this.tour.render(c);
    if (run.restored && run.phase === 'task') c.append(h('div', { class:'bn-resume',role:'status' },
      h('b', {}, 'Bench restored  /  ' + this.dev), 'Your work is still here. Reset bench puts this step back to its starting state.',
      h('button', { class:'linkish', onclick: () => { run.restored = null; this.renderCard(); } }, 'Dismiss')));
    const remedy = run.phase === 'next' ? run.pendingRemedy() : null;
    if (remedy) return this.renderRemedy(c, remedy);
    c.append(h('div', { class: 'eyebrow' }, `STEP ${run.st.i + 1} OF ${this.lesson.steps.length} · ${{ guided: 'GUIDED', supported: 'SUPPORTED PRACTICE', independent: 'ON YOUR OWN' }[st.support] || 'CONCEPT'}`), h('h2', {}, st.title));
    if (st.ticket) c.append(h('div', { class: 'bn-ticket' }, h('b', {}, 'TICKET '), st.ticket));
    const body = h('div', { class: `bn-body-text ${this.collapsed?.[st.id] ? 'hidden' : ''}` }, (st.body || []).map(t => h('p', {}, t)));
    c.append(body);
    if (st.kind === 'task' && st.support === 'guided' && st.body?.length && run.phase !== 'read') {
      c.append(h('button', { class: 'linkish', onclick: () => { (this.collapsed ||= {})[st.id] = !this.collapsed?.[st.id]; this.renderCard(); } }, this.collapsed?.[st.id] ? 'Show the explanation' : 'I know this: hide the explanation'));
    }
    if (st.analogy) c.append(h('div', { class: 'bn-analogy' }, h('div', { class: 'eyebrow' }, 'ANALOGY'), h('p', {}, st.analogy.text), h('p', {}, h('b', {}, 'On the real network: '), st.analogy.tie)));

    if (this.lesson.plan && ['read','predict','task'].includes(run.phase)) {
      c.append(sitePlan(run, st.support === 'independent'));
    }
    if (run.phase === 'read') {
      c.append(h('div', { class: 'bn-actions' }, h('button', { class: 'btn primary', onclick: () => this.advance() }, 'Start', icon('go')),
        st.id === 'intro' && this.lesson.placement ? h('button', { class: 'btn', onclick: () => this.placement() }, 'I know this: test me (4 questions)') : null));
      return;
    }
    if (run.phase === 'predict') {
      c.append(h('div', { class: 'bn-q' }, h('div', { class: 'eyebrow' }, 'PREDICT FIRST'), h('p', {}, st.predict.q),
        h('div', { class: 'bn-opts' }, st.predict.options.map((o, k) => h('button', { class: 'bn-opt', onclick: () => { run.predict(k); this.renderCard(); this.remember(); } }, o.text))),
        h('p', { class: 'muted small' }, 'There is no penalty for a wrong guess. You will test it on the network next.')));
      return;
    }
    if (run.phase === 'task') {
      if (st.predict) c.append(this.predictionNote(st, false));
      c.append(h('div', { class: 'bn-goal' }, h('div', { class: 'eyebrow' }, 'DO'), h('p', {}, st.goal)));
      const instrument=practiceTool(this);
      if(instrument)c.append(instrument);
      if (this.lesson.service === 'subnets') {
        const plan = addressPlan(run);
        if (plan) c.append(plan);
        if (st.allocation > (run.eng.s.approvedBlocks || 0)) c.append(h('button', {
          class: 'btn primary bn-sheet-button', onclick: () => {
            this.pause();
            this.worksheet = addressSheet(run, () => {
              this.worksheet = null;
              run.finishTask();
              this.after();
            });
          },
        }, 'Open address sheet'));
      }
      if (this.lesson.service==='radio' || st.survey) c.append(h('button',{
        type:'button',class:'btn small bn-survey',onclick:()=>{
          this.pause();
          this.worksheet=radioLab(this);
        },
      },'Radio survey'));
      if (this.lesson.service==='change') c.append(h('button',{
        type:'button',class:'btn small bn-window',onclick:()=>{
          this.pause();
          this.worksheet=changeWindow(this);
        },
      },'Change window'));
      if (this.lesson.service==='offers') c.append(h('button',{
        type:'button',class:'btn small bn-window bn-mirror',onclick:()=>{
          this.pause();
          this.worksheet=portMirror(this);
        },
      },'Port mirror'));
      if (this.lesson.service==='recovery' || st.drill) c.append(h('button',{
        type:'button',class:'btn small bn-window bn-drill',onclick:()=>{
          this.pause();
          this.worksheet=recoveryLab(this);
        },
      },'Recovery drill'));
      if (st.proof) {
        this.proof = h('section', { class: 'bn-proof', tabindex: -1, 'aria-live': 'polite' });
        c.append(this.proof);
        showProof(run, this.proof, this.proofLink);
      }
      if (this.canPatch) c.append(this.panelButton());
      if (st.commands?.length) {
        this.lines = new LinePractice(this,st);
        c.append(this.lines.el);
        this.updateGuideLink();
      }
      const tools = h('div', { class: 'bn-actions' });
      if (st.support === 'supported') tools.append(h('button', { class: 'btn small', disabled: run.hintIdx >= (st.hints?.length || 0), onclick: () => { if (run.hint()) { this.keep(); this.renderCard(); } } }, run.hintIdx >= (st.hints?.length || 0) ? 'All hints shown' : `Hint ${run.hintIdx + 1} of ${st.hints?.length || 0}`));
      if (st.support === 'independent') tools.append(h('button', { class: 'btn small ghost', onclick: () => { run.showMe(); this.keep(); this.renderCard(); } }, 'I\'m stuck: show me'));
      tools.append(h('button', { class: 'btn small ghost', title: 'Undo your changes in this step', onclick: () => {
        this.pause();
        run.reset();
        this.termDev = null;
        this.frameIdx = 0;
        this.animate(null);
        this.renderAll();
        this.keep();
      } }, 'Reset bench'));
      c.append(tools);
      for (const hint of (st.hints || []).slice(0, run.hintIdx)) c.append(h('div', { class: `bn-hint ${hint.kind}` }, h('b', {}, { concept: 'IDEA', evidence: 'EVIDENCE', action: 'ACTION' }[hint.kind]), ' ', hint.text));
      if (run.revealed) c.append(h('div', { class: 'bn-hint action' }, h('b', {}, 'EXPLAINED '), run.revealed));
      if (this.notDone) c.append(h('div', { class: 'bn-warn' }, this.notDone));
      return;
    }
    if (run.phase === 'result') {
      // a success stamp only while the network really is in the required state
      if (!run.isDone()) { run.phase = 'task'; this.notDone = 'The network no longer meets this step\'s goal (something changed). Check it and try again.'; return this.renderCard(); }
      this.notDone = null;
      c.append(h('div', { class: 'bn-stamp' }, st.allocation && !st.proof ? 'ADDRESS PLAN VERIFIED' : 'VERIFIED ON THE LIVE NETWORK'));
      if (st.predict) c.append(this.predictionNote(st, true));
      const notes = [...(st.learned || []), ...(st.review?.(run.ctx()) || [])];
      c.append(h('div', { class: 'bn-learned' }, notes.map(t => h('p', {}, t))));
      if (run.lastFrames?.frames.length) c.append(h('button', { class: 'btn small', onclick: () => { this.setTab('network'); this.play(0); } }, this.canPatch ? 'Review the evidence' : 'Replay the frames'));
      c.append(h('div', { class: 'bn-actions' }, h('button', { class: 'btn primary', onclick: () => {
        if (!run.isDone()) return this.renderAll();
        run.afterResult();
        this.advance();
      } }, 'Continue', icon('go'))));
      return;
    }
    if (run.phase === 'check') {
      const ans = this.checkAnswer;
      const debrief = ans && st.id==='transfer' && caseDebrief(run);
      const choices = h('div', { class: 'bn-opts' }, st.check.options.map((o, k) => h('button', {
        class: `bn-opt ${ans && ans.k === k ? (ans.correct ? 'right' : 'wrong') : ''}`, disabled: !!ans,
        onclick: () => {
          const r = run.answerCheck(k);
          this.checkAnswer = { k, ...r };
          run.phase = 'check';
          this.renderCard();
          this.remember();
          const response = this.card.querySelector('.bn-response');
          if (response) response.focus({ preventScroll:true });
        },
      }, o.text)));
      const proceed = ans && h('div', { class: 'bn-actions' }, h('button', { class: 'btn primary', onclick: () => {
        this.checkAnswer = null;
        run.afterResult();
        this.advance();
      } }, 'Continue', icon('go')));
      if (debrief) {
        clear(c).append(h('div',{class:'eyebrow'},'FINAL CASE  /  '+run.v.name), h('h2',{},'Handover'),
          caseDebriefCard(debrief), h('details',{class:'bn-notes'},h('summary',{},'Review the choices'),h('p',{},st.check.q),choices),
          proceed);
        c.scrollTop = 0;
        return;
      }
      c.append(h('div', { class: 'bn-q' }, h('div', { class: 'eyebrow' }, 'EXPLAIN IT'), h('p', {}, st.check.q),
        choices,
        ans ? h('p', { class: ans.correct ? 'ok' : 'bad' }, ans.correct ? 'Right. ' : 'Not quite. ', ans.option.why || (ans.correct ? '' : `The answer: ${(st.check.options.find(o => o.correct || o.fault === run.st.transferFault) || {}).text || ''}.`)) : null,
        proceed));
      return;
    }
    if (run.phase === 'explain') {
      const ta = h('textarea', { class: 'note', rows: 4, maxlength: 600, 'aria-label': 'Your explanation', placeholder: this.lesson.service ?
        'I saw … on … . That ruled out … . After I changed … the test showed … .' : 'For example: "The ping printed …, and ip route showed …, so …"' });
      ta.value = run.restored?.draft || '';
      ta.addEventListener('input', () => this.remember());
      c.append(h('div', { class: 'bn-q' }, h('div', { class: 'eyebrow' }, 'IN YOUR OWN WORDS'), h('p', {}, st.explain.q), ta,
        h('div', { class: 'bn-actions' }, h('button', { class: 'btn primary', onclick: () => { run.answerExplain(ta.value); this.advance(); } }, 'Submit', icon('go')))));
      return;
    }
    if (run.phase === 'next') this.advance();
  }

  predictionNote(st, outcome) {
    const k = this.run.st.predictions[st.id];
    const o = st.predict.options[k];
    if (!o) return null;
    if (!outcome) return h('div', { class: 'bn-pred' }, h('b', {}, 'Your prediction: '), o.text);
    const right = !!o.correct;
    const actual = st.predict.options.find(x => x.correct);
    // Keep a choice-specific explanation with its answer. Shared explanations only need to appear once.
    return h('div', { class: `bn-pred ${right ? 'right' : 'wrong'}` },
      !right && h('div', {}, h('b', {}, 'You predicted'), ' · ', o.text,
        o.why && o.why !== actual.why && h('div', { class: 'muted' }, o.why)),
      h('div', {}, h('b', {}, right ? 'Your prediction was right' : 'What happened'), ' · ', actual.text,
        actual.why && h('div', { class: 'muted' }, actual.why)));
  }

  updateGuideLink() {
    if (!this.guideLink) return;
    this.guideLink.hidden = !this.lines?.single || this.run.phase !== 'task';
    if (!this.guideLink.hidden) {
      this.guideLink.textContent = 'Command guide  /  Line ' + (this.lines.index+1) + ' of ' + this.lines.commands.length + ' →';
    }
  }

  panelButton() {
    return h('button', { type: 'button', class: 'btn small bn-panel-btn', onclick: () => this.openPanel() }, 'Open patch panel');
  }

  openPanel() {
    const run = this.run;
    const closeOverlay = () => {
      this.panel.close();
      this.panel = null;
      this.renderDiagram();
      this.renderFrames();
      showProof(run, this.proof, this.proofLink);
      if (run.phase === 'result' && !run.isDone()) { this.renderCard(); this.renderTerm(); }
    };
    this.pause();
    this.panel = new PatchWindow({
      eng: run.eng, patch: (a,b) => { this.remember(); return run.cord(a,b); }, unpatch: a => { this.remember(); return run.cord(a); }, closeOverlay,
    }, { panel: PANELS[run.variant].ports, title: run.v.name.toUpperCase() + ' · PRACTICE PANEL' });
    this.panel.open();
  }

  renderRemedy(c, m) {
    const r = MISCONCEPTIONS[m];
    addChildren(c, h('div', { class: 'eyebrow' }, 'A QUICK REFRESHER'), h('h2', {}, r.title), r.body.map(t => h('p', {}, t)),
      r.replay && this.run.lastFrames?.frames.length ? h('button', { class: 'btn small', onclick: () => { this.setTab('network'); this.play(0); } }, 'Replay the last frames with this in mind') : null,
      h('div', { class: 'bn-actions' }, h('button', { class: 'btn primary', onclick: () => { this.run.taught(m); if (this.run.phase === 'next') this.advance(); else this.renderCard(); } }, 'Got it', icon('go'))));
  }

  renderSummary(c) {
    const L = this.lesson;
    const next = LESSONS[LESSONS.indexOf(L) + 1];
    const inBrief = !!this.app.lessonReturn;
    const sum = this.run.summary();
    const debrief = caseDebrief(this.run);
    const record = this.app.recordLesson?.(L.id, sum);
    const retry = this.app.courseOn && !inBrief && (() => {
      this.keep();
      this.dispose();
      this.app.openLesson(L.id, { restart: true, startAt: 'transfer' });
    });
    addChildren(c, h('div', { class: 'eyebrow' }, 'LESSON COMPLETE'), h('h2', {}, L.title),
      h('h4', {}, 'What you can now do'), h('ul', { class: 'clean' }, L.summary.map(t => h('li', {}, t))),
      h('h4', {}, 'Your run'), h('p', {}, `Predictions right: ${sum.predictionsRight} of ${sum.predictions} · hints used: ${sum.hints} · commands: ${sum.commands}${sum.gaveUp.length ? ' · used "show me" on the last case' : ''}`),
      h('p', { class: 'muted' }, `On the last ticket, ${L.cases?.[sum.transferFault] || { 'gateway-is-host': 'the default gateway pointed at another PC', 'no-return': 'the server had no route back' }[sum.transferFault]}.`),
      debrief && caseDebriefCard(debrief,true),
      record?.rounds && roundReport(record, retry, L),
      h('h4', {}, 'Network+ N10-009 objectives practiced'), h('table', { class: 'table' }, h('tbody', {}, L.objectives.map(id => h('tr', {}, h('td', { class: 'mono' }, id), h('td', {}, OBJECTIVES.find(o => o.id === id)?.title || ''), h('td', { class: 'muted' }, L.objectiveNotes[id] || ''))))),
      h('p', { class: 'muted' }, `Try these skills in incidents ${L.prepares.join(', ')}.`),
      !this.app.flat && h('p', { class: 'muted small' }, 'Your predictions, answers and hints are in the local playtest log (Settings → Playtest log → Export JSON).'),
      this.app.courseOn && !inBrief && next && h('div', { class: 'bn-actions' },
        h('button', { class: 'btn', onclick: () => { this.keep(); this.dispose(); this.app.openLesson(next.id); } },
          'Next lesson  /  ' + next.title)),
      this.app.courseOn && !inBrief && !this.app.back && h('div', { class: 'bn-actions' },
        h('button', { class: 'btn', onclick: () => { this.app.back = { field: 'route' }; this.exit(); } }, 'Continue on the training route')),
      h('div', { class: 'bn-actions' }, h('button', { class: 'btn primary', onclick: () => this.exit() },
        inBrief ? 'Back to the incident' : this.app.back ? this.app.homeLabel() : 'Back to the title screen')));
  }

  placement() {
    const L = this.lesson;
    const answers = L.placement.map(() => null);
    let ov;
    const body = [h('p', {}, 'Answer all four correctly and you skip straight to the troubleshooting cases. You still have to show it on the network.'),
      L.placement.map((q, i) => h('div', { class: 'bn-q' }, h('p', {}, `${i + 1}. ${q.q}`), h('div', { class: 'bn-opts' }, q.options.map((o, k) => {
        const b = h('button', { class: 'bn-opt', 'aria-pressed': 'false', onclick: () => { answers[i] = k; for (const x of b.parentNode.children) { x.classList.toggle('sel', x === b); x.setAttribute('aria-pressed', String(x === b)); } } }, o.text);
        return b;
      }))))];
    const card = sheet({ form: 'placement', eyebrow: 'PLACEMENT CHECK', title: 'Do you already know this?' }, body,
      [h('button', { class: 'btn ghost', onclick: () => ov.remove() }, 'Cancel'), h('button', { class: 'btn primary', onclick: () => {
        if (answers.some(a => a === null)) { ask({ title: 'Answer all four first', text: `${answers.filter(a => a === null).length} still open. A guess is fine: a wrong answer only means the lesson starts at the beginning.`, cancel: null }); return; }
        const r = this.run.placement(answers);
        ov.remove();
        if (!r.passed) { this.run.next(); this.placementMsg = `You got ${r.right.filter(Boolean).length} of 4. The lesson starts from the beginning; the parts you know will go quickly.`; }
        this.after();
      } }, 'Check my answers')]);
    ov = overlay(card, { onClose: () => ov.remove(), dismissable: false });
  }

  closeWorksheet() {
    this.worksheet?.remove();
    this.worksheet=null;
    if (this.run.finishTask()) this.after();
    else {
      this.renderDiagram();
      showProof(this.run,this.proof,this.proofLink);
      this.remember();
    }
  }

  scope(which) {
    let ov;
    if (this.lesson.service) {
      const close = () => ov.remove();
      const card = sheet({ form: 'scope', eyebrow: 'APPRENTICESHIP', title: 'How the practice network works' }, [
        h('h4', {}, 'A local simulation'),
        h('p', {}, 'The two Windows desks and Ubuntu server use the same network and service models as the district. Each console supports a subset of commands. No command can contact a real system.'),
        h('p', {}, this.lesson.scope || (this.lesson.service === 'daybreak' ?
          'SW1 includes the AP. PC-A uses a simplified indoor radio model. PC-B is wired. The desks use static IPv4, DNS over IPv4 and immediate IPv6 advertisements when enabled. Each drill copies the whole site including the two clients. The provider uses fixed worker capacity and activation times, with successful scheduled copies. The clock in the story sets no time limit.' :
          this.lesson.service === 'dual' ?
          'Both address families share the links. DNS queries use IPv4. R1 sends its first Router Advertisement immediately. The simulator assumes addresses are unique and summarizes Neighbor Discovery for each hop. An address view changes diagram labels only. The console and exchange always show the protocol actually used.' :
          this.lesson.service === 'offers' ?
          'The switch analyzer is restricted to one simulated DHCP discovery from PC-A. Ingress monitoring happens before the snooping filter. The modeled client takes the first reachable offer. Real switches can mirror at different points and client selection policies vary. No real traffic is captured.' :
          this.lesson.service === 'recovery' ?
          'The desks connect to an HTTPS proxy on SRV. The provider network behind it uses logical routes, fixed worker capacities and one starting worker. Each drill rehearses the current plan on a copy. Recovery uses fixed activation times, successful scheduled copies and a stable client address. The lab omits replication lag and traffic already in progress.' :
          this.lesson.service === 'change' ?
          'The R1 tab represents an independent local console. Desk calls stop before authentication. The startup rehearsal applies the saved VTY lines on a copy and checks the rest of the router configuration for drift. It does not simulate a full restart, session persistence or a real management protocol handshake.' :
          this.lesson.service === 'radio' ?
          'SW1 includes the access point. PC-A uses the radio, PC-B uses Ethernet. The exercise assumes pre-enrolled credentials. Frame view shows the logical Ethernet exchange inside the bridge. Radio readings come from a simplified indoor model with one data stream, fixed obstacles, neighboring channels and a 14 dBm client. Use measured values from a real site before making installation decisions.' :
          this.lesson.service === 'ospf' ?
          'Two routers share an Ethernet transit link. This branch uses area 0 and default Ethernet timers. The transition log samples both routers each simulated second. Network convergence and timer settings vary on real equipment.' :
          this.lesson.service === 'subnets' ?
          'The address sheet covers two conventional IPv4 LANs inside a /24. A /31 point-to-point link follows different rules. Only three example endpoints send traffic. Their addresses and masks come from the installation plan.' :
          this.lesson.service === 'clinic' ?
          'The clinic combines two routers with tagged VLANs, a patchable uplink and one server providing DHCP, DNS and HTTPS. All five checks must refer to the same configuration. Nothing here affects a shift, a field job or your course score.' :
          this.lesson.service === 'copper' ?
          'The switch measures a simple copper run with four pairs. Its TDR stores the last reading. Real cable testers vary in accuracy, can interrupt service and may show different conditions on each pair.' :
          this.lesson.service === 'routes' ?
          'Two simulated IOS routers connect the clinic to its branch over a /30 Ethernet link. A trace illustrates each hop. Timeouts are shortened. A real router may filter a trace or rate-limit ICMP.' :
          this.lesson.service === 'floors' ?
          'The IOS access switch sends tags on the trunk. The exchange viewer shows each frame once per routed hop, with the 802.1Q tag listed separately for the trunk. The visitor service requirements apply to this clinic only.' :
          this.lesson.service === 'leases' ?
          'The router console uses IOS syntax. The DHCP view follows the messages on the client LAN. It summarizes the relay’s separate exchange with the server. The server log records the address of that relay.' :
          'DNS uses a single authoritative server and a Windows cache. The TTL is in seconds. A higher SOA serial tells secondary servers about edits. This practice site has no secondaries. HTTPS checks the name and service without performing real encryption.')),
        h('h4', { class: which === 'time' ? 'hl' : '' }, this.routing ? 'Manual clock' : 'Accelerated time'),
        h('p', {}, this.routing ? 'Time pauses between commands. Use +1, +10 or +60 seconds at the top of the bench. Only the cold start exercise stops early when both neighbors first reach FULL.' :
          'Commands finish immediately. Cache and lease lifetimes advance in the background while the bench is open.'),
        h('h4', { class: which === 'tutorial' ? 'hl' : '' }, 'Tutorial view'),
        h('p', {}, 'Network shows selected messages, address resolution and connection attempts. It omits retransmissions and full protocol handshakes. Exit lesson saves your progress in this browser. Save file edits in the editor before leaving. Reset bench restores the beginning of this step.'),
      ], h('button', { class: 'btn primary', onclick: close }, 'Close'));
      ov = overlay(card, { onClose: close });
      return;
    }
    const card = sheet({ form: 'scope', eyebrow: 'WHAT IS REAL HERE', title: 'Scope of this bench' }, [
        h('h4', { class: which === undefined ? 'hl' : '' }, 'Real, and checked against a real Linux lab'),
        h('ul', { class: 'clean' },
          h('li', {}, 'PC-A, PC-B and SRV behave as Ubuntu 24.04 hosts. Commands and outputs follow iproute2 6.1 (ip route, ip route get, ip neigh) and iputils 20240117 (ping), compared line by line with the same network built from real Linux kernels (docs/apprenticeship/VALIDATION.md).'),
          h('li', {}, 'The forwarding decision (on-link or gateway), ARP for the next hop, TTL, the router\'s forwarding, the missing return path and every error message on this bench.'),
          h('li', {}, 'A real command this simulator does not model is labeled SIMULATOR, never reported as invalid.')),
        h('h4', {}, 'Simplified or left out'),
        h('ul', { class: 'clean' },
          h('li', {}, 'IPv4 only (IPv6 is switched off on the bench). No DHCP or DNS here: addresses are static.'),
          h('li', {}, 'R1 is a plain IPv4 router with proxy ARP off. Its console is not part of this lesson. (Cisco routers enable proxy ARP by default, which can hide a wrong subnet mask.)'),
          h('li', {}, 'SW1 and SW2 are unmanaged switches with spanning tree off. Each frame is shown as flooded (broadcast) or forwarded to one port (unicast); the switch\'s MAC table and its aging are not shown.'),
          h('li', {}, 'ARP timers are fixed: an entry turns STALE after 30 s (Linux picks 15–45 s at random), a DELAY entry is confirmed 5 s later. Entries are never deleted automatically.'),
          h('li', {}, 'No loss, queuing or link speeds on the bench. Route changes are run-time changes; nothing here survives a reboot.')),
        h('h4', { class: which === 'time' ? 'hl' : '' }, 'Accelerated time'),
        h('p', {}, 'Commands finish at once. On a real network ping sends one echo per second, a failed ARP takes about 3 s (three requests 1 s apart), and confirmations happen seconds later. The frame view marks the frames that would come later.'),
        h('h4', { class: which === 'tutorial' ? 'hl' : '' }, 'Tutorial-only controls'),
        h('p', {}, 'The diagram, the frame view, Reset bench, predictions, hints and refreshers exist only for learning. On a real network the closest tools are tcpdump -n -e (the frame view prints the same lines) and Wireshark.'),
    ], h('button', { class: 'btn primary', onclick: () => ov.remove() }, 'Close'));
    ov = overlay(card, { onClose: () => ov.remove() });
  }

  /** Leave the current step: teach a pending refresher first (a misconception seen twice), then move on. */
  advance() {
    const run = this.run;
    if (run.phase === 'next' && run.pendingRemedy()) { this.renderAll(); return; }
    if (run.phase === 'next' || run.phase === 'read') run.next();
    this.after();
  }

  /** Save where the learner is: hints, "show me" and the time spent must survive a reload. */
  keep() {
    clearTimeout(this.writeTimer);
    const view = this.app.courseOn && {
      dev:this.dev, frame:this.frameIdx, v6:this.showV6, draft:this.card.querySelector('textarea')?.value.slice(0,600),
    };
    this.app.saveLesson?.(this.lesson.id, { ...this.run.save(view), touched:Date.now() });
  }

  remember() {
    if (!this.app.courseOn || this.run.finished || this.tour) return;
    clearTimeout(this.writeTimer);
    this.writeTimer = setTimeout(() => this.keep(), 500);
  }

  after() {
    this.notDone = null;
    if (!this.run.finished && this.run.phase !== 'result') this.dev = this.defaultDev();
    this.renderAll();
    this.keep();
    if (this.placementMsg) { const m = this.placementMsg; this.placementMsg = null; this.card.prepend(h('div', { class: 'bn-hint concept' }, m)); }
  }

  defaultDev() {
    const st = this.run.step;
    if (st.focus) return st.focus;
    if (st.commands?.length) return st.commands[0].dev;
    if (st.id === 'practice') return 'PC-B';
    return this.consoles.includes(this.dev) ? this.dev : 'PC-A';
  }

  // ------------------------------------------------------------------ diagram
  /** Networks, links and devices are drawn once per bench. What changes (addresses, gateways, ARP tables, the state of a
   * link) is written into the same elements, every second and on every change: a click or the keyboard focus on a PC
   * would be lost with an element that is replaced under it. */
  renderDiagram() {
    const eng = this.run.eng;
    const key = `${eng.s.bench}|${this.run.st.i}|${Object.keys(eng.s.links).join(',')}|${phone.matches}|${eng.s.approvedBlocks}|${this.showV6}|${this.tour?.stage}`;
    if (this.diagKey !== key || !this.devLayer) {
      this.drawStatic(key);
      this.animate(this.tour?.picking ? null : this.run.lastFrames?.frames?.[this.frameIdx]);
    }
    for (const l of Object.values(eng.s.links)) this.linkEls[l.id]?.classList.toggle('down', !eng.linkStatus(l.id).up);
    this.updateHosts();
  }

  drawStatic(key) {
    this.diagKey = key;
    const eng = this.run.eng;
    const held = this.svg.contains(document.activeElement) ? document.activeElement.dataset.dev : null;
    const svg = clear(this.svg);
    const v = this.run.v;
    const { view, near, far, at, transit, vpn } = plan(this.lesson.service);
    svg.setAttribute('viewBox', `0 0 ${view.join(' ')}`);
    svg.classList.toggle('tall', phone.matches);
    const floors = this.segmented && FLOORS[eng.s.bench];
    const unmapped = this.lesson.service === 'subnets' ? 2 - (eng.s.approvedBlocks || 0) : 0;
    const left = floors ? 'Staff VLAN ' + floors.staff + '  /  Visitors ' + floors.guest :
      unmapped > 1 ? 'Desks  /  ' + v.lan.count : v.lan.net + '/' + v.lan.len;
    const right = unmapped ? 'Servers  /  ' + v.far.count : v.far.net + '/' + v.far.len;
    const ipv6 = this.showV6 && V6_FLOORS[this.run.variant];
    const caption = phone.matches ? '' : 'Plan  /  ';
    for (const [[x, y, width, height], label, cls] of [
      [near, ipv6 ? caption + ipv6.lan + '/64' : left, ''],
      [far, ipv6 ? caption + ipv6.far + '/64' : right, 'far'],
    ])
      svg.append(s('rect', { x, y, width, height, class: `bn-netbox ${cls}` }), s('text', { x: x + 10, y: y + 20, class: 'bn-netlabel' }, label));
    if (transit && !(vpn && phone.matches)) svg.append(s('text', { x: transit[0], y: transit[1], 'text-anchor': transit[2], class: 'bn-netlabel' }, (eng.s.handoff || TRANSIT[eng.s.bench]).cidr));
    this.linkEls = {};
    for (const l of Object.values(eng.s.links)) {
      const a = at[l.a.dev];
      const b = at[l.b.dev];
      const up = eng.linkStatus(l.id).up;
      const el = s('line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], class: `bn-link ${up ? '' : 'down'}`, 'data-link': l.id });
      this.linkEls[l.id] = el;
      svg.append(el);
    }
    if(vpn){
      const [x,y]=vpn;
      if(phone.matches)svg.append(s('rect',{x:2,y:y-14,width:135,height:43,fill:'var(--bg)'}),
        s('text',{x:transit[0],y:transit[1],'text-anchor':'middle',class:'bn-netlabel'},TRANSIT[eng.s.bench].cidr));
      svg.append(s('text',{x,y,'text-anchor':'middle',class:'bn-netlabel'},'VPN'));
    }
    svg.classList.toggle('bn-orientation', !!this.tour);
    this.devLayer = s('g', { class: 'bn-devs' });
    this.pktLayer = s('g', { class: 'bn-pkts' });
    svg.append(this.devLayer, this.pktLayer);
    this.drawDevices(this.devLayer);
    this.devLayer.querySelector(`[data-dev="${held}"]`)?.focus({ preventScroll: true });
  }

  drawDevices(layer) {
    const eng = this.run.eng;
    const { at, arp, ports } = plan(this.lesson.service);
    this.hosts = {};
    this.portLabels = [];
    for (const [id, [x, y]] of Object.entries(at)) {
      const d = eng.s.devices[id];
      const g = s('g', { class: `bn-dev ${d.kind}`, transform: `translate(${x},${y})`, 'data-dev': id });
      const picking = this.tour?.picking;
      if (picking || this.consoles.includes(id)) {
        for (const [k, v] of [['tabindex', 0], ['role', 'button'], ['aria-label', picking ? `Choose ${id}` : `Open the console of ${id}`]]) g.setAttribute(k, v);
        const openConsole = picking ? () => this.tour.choose(id) : () => { this.dev = id; this.setTab('console'); this.renderTerm(); if (!this.app.touch) this.input.focus(); };
        g.addEventListener('click', openConsole);
        g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openConsole(); } });
      }
      if (d.kind === 'host' && arp[id]) {
        const ad = s('text', { x: 0, y: 6, class: 'ad' });
        const gw = s('text', { x: 0, y: 23 });
        const [ax, ay, step, anchor] = arp[id];
        const nb = [0, 1, 2].map(k => s('text', { x: ax, y: ay + k * step, 'text-anchor': anchor }));
        g.append(s('rect', { x: -HOST[0] / 2, y: -HOST[1] / 2, width: HOST[0], height: HOST[1] }), s('text', { x: 0, y: -12, class: 'nm' }, d.nic==='wlan0' ? id+' · Wi-Fi' : id), ad, gw, ...nb);
        this.hosts[id] = { ad, gw, nb };
      } else if (d.kind === 'router' && id!=='ISP') {
        g.append(s('rect', { x: -42, y: -25, width: 84, height: 50 }), s('text', { x: 0, y: -4, class: 'nm' }, id), s('text', { x: 0, y: 15, class: 'ad' }, 'router'));
        const floors = this.segmented && id === 'R1';
        // Keep the planned slots in place while a new floor is built.
        // Only the console knows which tags are actually configured.
        const f=FLOORS[eng.s.bench];
        const slots=floors && [f.staff,f.guest].map(vlan=>({name:'Gi0/0.'+vlan,vlan}));
        const ifaces = floors ? [...slots, d.ports['Gi0/1']] : Object.values(d.ports).slice(0, 2);
        ifaces.forEach((p, k) => {
          const [label, px, py, anchor] = ports[p.vlan ? 0 : Math.min(k,1)];
          const y = floors ? (phone.matches ? -16 : 46) + 16 * k : py;
          const compact = phone.matches && this.lesson.service;
          const name = compact ? p.name.replace('Gi', 'G') : label[0] + ' ' + p.name;
          const text = s('text', { x: compact ? 47 : px, y, 'text-anchor': anchor, class: 'ad pt' });
          const planned = floors && p.vlan ? (p.vlan===f.staff ? this.run.v['R1-lan'] : f.gateway) : null;
          this.portLabels.push({ text, name, id, port: p.name, planned: planned ? parseIp(planned) : p.ip?.addr });
          g.append(text);
        });
      } else {
        g.append(s('rect', { x: -32, y: -16, width: 64, height: 32 }), s('text', { x: 0, y: 5, class: 'nm sm' }, id==='SW1' && this.run.eng.s.wlan ? 'SW1+AP' : id));
      }
      layer.append(g);
    }
  }

  /** Address, gateway and ARP table of every PC. */
  updateHosts() {
    const eng = this.run.eng;
    // troubleshooting steps show documentation only: gateways and ARP tables are evidence for the console
    const docs = this.run.step?.diagram === 'docs';
    const subnets = this.lesson.service === 'subnets';
    const write = (el, cls, text) => { el.setAttribute('class', cls); if (el.textContent !== text) el.textContent = text; };
    for (const { text, name, id, port, planned } of this.portLabels) {
      const d = eng.s.devices[id];
      if (this.showV6) {
        const a = d.ports[port].ipv6?.addrs?.[0];
        const prefix = a ? fmtIp6(a.addr) + '/' + a.len : 'No global IP';
        write(text, 'ad pt', name + ' ' + (docs ? 'check R1' : phone.matches ? (a ? '/' + a.len : 'no prefix') : prefix));
        continue;
      }
      const addr = docs && this.lesson.service !== 'commission' ? planned : (d.ports[port] || d.subifs?.[port])?.ip?.addr;
      write(text, 'ad pt', name + ' ' + (subnets && docs ? 'check R1' : addr == null ? 'unassigned' : fmtIp(addr)));
    }
    for (const [id, { ad, gw, nb }] of Object.entries(this.hosts)) {
      const d = eng.s.devices[id];
      if (this.showV6) {
        const a = v6Summary(eng,id);
        const srv = id === 'SRV';
        write(ad,'ad', docs ? (srv ? 'Static IPv6' : 'SLAAC planned') : !a.global ? 'Link-local only' : srv ? a.global : 'SLAAC address');
        write(gw, 'gw' + (!docs && !a.router ? ' none' : ''), docs ? 'check the host' : !a.router ? 'no default router' : srv ? 'static gateway' : 'via ' + a.router);
        const rows = docs ? [srv ? 'ip -6 route' : 'ipconfig /all'] : srv ?
          [a.router ? 'via ' + a.router : '',a.ll] :
          [a.global ? 'ID  …' + a.global.slice(-9) : '',a.temporary ? '+ temporary' : '',a.ll ? 'fe80::…' + a.ll.slice(-4) : ''].filter(Boolean);
        nb.forEach((el,k) => write(el,'nb',phone.matches && !srv && k > 1 ? '' : rows[k] || ''));
        continue;
      }
      const a = hostAddr(eng, d);
      const none = a.gw === null || a.gw === undefined;
      const hideMask = subnets && (eng.s.approvedBlocks || 0) < (id === 'SRV' ? 2 : 1);
      write(ad, 'ad', docs && d.ipcfg.dhcp ? 'DHCP · check the host' : a.addr == null ? 'No address' : fmtIp(a.addr) + (hideMask ? '' : '/' + a.len));
      write(gw, `gw ${none ? 'none' : ''}`, docs ? 'gateway: check the host' : none ? 'no default gateway' : `gw ${fmtIp(a.gw)}`);
      // Both clients share the same row on a phone. Keep their neighbor
      // records inside their own half of the drawing and below the heading.
      const narrow = phone.matches && id !== 'SRV';
      const known = docs ? [] : neighbors(eng, d).slice(narrow ? -2 : -3);
      const rows = known.length ? known.map(e => [e.state, fmtIp(e.ip) + (narrow ? '→' : ' → ') + (e.mac ? macLinux(e.mac).slice(-5) : '—') + ' ' + e.state]) :
        [['empty', docs ? 'ARP table: use ' + (d.os === 'windows' ? 'arp -a' : 'ip neigh') : 'ARP table empty']];
      nb.forEach((el, k) => write(el, `nb ${rows[k]?.[0] ?? ''}`, rows[k]?.[1] ?? ''));
    }
  }

  // ------------------------------------------------------------------ frames
  /** The controls exist once, the rows once per command: they keep the focus and the click of whoever uses them. */
  buildFrames() {
    const btn = (label, onclick, attrs = {}) => h('button', { class: 'btn small', onclick, ...attrs }, label);
    const count = () => this.run.lastFrames?.frames.length || 0;
    this.playBtn = btn('Play', () => (this.playing ? this.pause() : this.play(this.frameIdx >= count() - 1 ? 0 : this.frameIdx)));
    this.frameBtns = [btn(icon('prev', 15), () => this.stepFrame(-1), { title: 'Previous frame', 'aria-label': 'Previous frame' }), this.playBtn,
      btn(icon('next', 15), () => this.stepFrame(1), { title: 'Next frame', 'aria-label': 'Next frame' }), btn('Replay', () => this.play(0))];
    this.frameCmd = h('span', { class: 'muted' });
    this.frameList = h('div', { class: 'bn-frest' });
    this.frameBox.append(h('div', { class: 'bn-fctl' }, h('div', { class: 'eyebrow' }, this.lesson.service ? 'EXCHANGE' : 'FRAMES', this.frameCmd),
      h('div', { class: 'bn-fbtns' }, this.frameBtns, h('select', { 'aria-label': 'speed', onchange: e => { this.speed = Number(e.target.value); } }, SPEEDS.map(x => h('option', { value: x, selected: x === this.speed }, `${x}×`))))), this.frameList);
  }

  renderFrames() {
    const lf = this.run.lastFrames;
    this.frameCmd.textContent = lf ? `  ·  ${lf.dev}${this.lesson.service ? ' /' : '$'} ${lf.line}` : '';
    for (const b of this.frameBtns) b.disabled = !lf?.frames.length;
    this.playBtn.textContent = this.playing ? 'Pause' : 'Play';
    if (this.framesOf !== lf || !this.frameList.firstChild) this.listFrames(lf);
    if (!lf?.frames.length) return;
    this.frameRows.forEach((row, i) => {
      const cur = i === this.frameIdx;
      row.classList.toggle('cur', cur);
      const head = row.querySelector('.bn-fhead');
      head.setAttribute('aria-expanded', String(cur));
      head.tabIndex = cur ? 0 : -1;
      const detail = row.querySelector('.bn-fdetail');
      if (!cur) detail?.remove();
      else if (!detail) { const f = lf.frames[i]; row.append(h('div', { class: 'bn-fdetail' }, h('p', {}, this.explain(f)), f.line ? h('div', { class: 'mono bn-fline' }, f.line) : null, this.fields(f))); }
    });
    requestAnimationFrame(() => this.frameRows[this.frameIdx]?.scrollIntoView({ block: 'nearest' }));
  }

  listFrames(lf) {
    this.framesOf = lf;
    this.frameRows = [];
    const box = clear(this.frameList);
    if (!lf) { box.append(h('p', { class: 'muted small' }, this.canPatch ?
      'Inspect a switch port or show a cable test. The readings will appear here. A ping shows the path through the network.' : this.lesson.service ?
      'Use a console to send a ping, request a lease or contact a service. Select a message to follow the exchange.' :
      'Run a command that sends packets (ping) and every frame it caused appears here, step by step.')); return; }
    if (!lf.frames.length) { box.append(h('p', { class: 'bn-fnote' }, 'No frames. Nothing was sent.')); return; }
    const list = h('ol', { class: 'bn-flist scroll' });
    let laterShown = false;
    lf.frames.forEach((f, i) => {
      if (f.delayed && !laterShown) { laterShown = true; list.append(h('li', { class: 'bn-later' }, 'About 5 seconds later')); }
      const move = e => {
        const k = { ArrowUp: i - 1, ArrowDown: i + 1, Home: 0, End: lf.frames.length - 1 }[e.key];
        if (k === undefined) return;
        e.preventDefault();
        this.pause();
        this.show(k);
        this.frameRows[this.frameIdx].querySelector('.bn-fhead').focus();
      };
      const row = h('li', { class: `bn-frow ${f.note ? 'note' : f.kind}`, onclick: () => { this.pause(); this.show(i); } },
        h('button', { type: 'button', class: 'bn-fhead', onkeydown: move, onfocus: () => this.pause() },
          h('span', { class: 'bn-fn' }, f.note ? '•' : String(i + 1)), h('b', {}, this.frameTitle(f))));
      this.frameRows.push(row);
      list.append(row);
    });
    box.append(list);
  }

  name(dev) { return dev; }

  owner(mac) {
    if (mac === 'ffffffffffff') return 'broadcast';
    for (const d of Object.values(this.run.eng.s.devices)) for (const p of Object.values(d.ports)) if (p.mac === mac) return d.kind === 'router' ? `${d.id} ${p.name}` : d.id;
    return '?';
  }

  frameTitle(f) {
    if (f.label) return f.label;
    switch (f.kind) {
      case 'arp-request': return f.bcast ? `ARP request (broadcast) · ${f.from} asks for ${fmtIp(f.nh)}${f.tries > 1 ? ` · try ${f.try}/${f.tries}` : ''}` : `ARP request (unicast check) · ${f.from} → ${f.to[0]}`;
      case 'arp-reply': return `ARP reply · ${f.from} → ${f.to[0]}`;
      case 'ip': return `${f.pkt.icmpType === 'echo' ? 'Echo request' : f.pkt.icmpType === 'echo-reply' ? 'Echo reply' : 'IP packet'} · ${f.from} → ${f.to[0]}${f.router ? ' (forwarded)' : ''}`;
      case 'arp-failed': return `${f.from}: no ARP answer for ${fmtIp(f.nh)}`;
      case 'arp-queued': return `Echo ${f.seq} waited for the same ARP attempt`;
      case 'not-sent': return `${f.from}: nothing sent`;
      case 'dropped': return `${f.at}: packet discarded`;
      case 'delivered': return `Request reached ${f.at}`;
      case 'reply-not-sent': return `${f.from}: reply not sent`;
      case 'reply-home': return `Reply reached ${f.at}`;
      default: return f.kind;
    }
  }

  explain(f) {
    if (f.detail) return f.detail;
    const eng = this.run.eng;
    const net = dev => { const a = hostAddr(eng, eng.s.devices[dev] || {}); return a?.addr !== null && a?.addr !== undefined ? `${fmtIp(networkOf(a.addr, a.len))}/${a.len}` : 'its network'; };
    switch (f.kind) {
      case 'arp-request':
        if (!f.bcast) return `${f.from} still has ${fmtIp(f.nh)} in its table but has not had it confirmed lately, so it checks with a request sent straight to the cached MAC (unicast). ${f.to[0]} answers. Not every ARP request is a broadcast.`;
        if (!f.seg) return `${f.from} broadcasts on the transit cable to learn the MAC for ${fmtIp(f.nh)}. Only its router neighbor is on that link.`;
        if (this.segmented) return `${f.from} asks for the MAC of ${fmtIp(f.nh)}. ${f.seg} floods this ARP request only within its broadcast domain.` +
          (f.trunk ? ` On the trunk the frame carries VLAN tag ${f.trunk}. The desk cable is untagged.` : '');
        return `${f.from} needs the MAC address of ${fmtIp(f.nh)}, its next hop. It asks everyone on its network: the destination MAC ff:ff:ff:ff:ff:ff is broadcast, so ${f.seg || 'the switch'} floods the frame out of every other port. Every device reads it; only the owner of ${fmtIp(f.nh)} answers.${f.tries > 1 ? ` Try ${f.try} of ${f.tries}, one second apart on a real network.` : ''}`;
      case 'arp-reply': return `${f.from} answers "${fmtIp(f.nh)} is at ${macLinux(f.replyMac)}" in a unicast frame to ${f.to[0]} only.${f.learned ? ` ${f.from} also stored ${f.to[0]}'s IP and MAC, taken from the request.` : ''}${f.proxy ? ' (Proxy ARP: the router answered for an address behind it.)' : ''}`;
      case 'ip': {
        const p = f.pkt;
        const via = f.to[0] && eng.s.devices[f.to[0]]?.kind === 'router' && !this.ownsIp(f.to[0], p.dst) ? ` The IP destination is ${fmtIp(p.dst)}, but the frame is addressed to ${f.to[0]}'s MAC: ${f.to[0]} is the next hop.` : '';
        const routed = f.router ? ` ${f.from} is a router: it received this packet on its other interface, found the route for ${fmtIp(p.dst)}, lowered the TTL to ${p.ttl} and built a new frame from its own MAC.` : '';
        const link = !f.seg ? 'The routers share a direct Ethernet link.' : f.trunk ?
          `On the shared uplink the 802.1Q tag identifies VLAN ${f.trunk}. The PC sends and receives untagged frames.` :
          'The switch forwards it by MAC address to one port.';
        return `IP ${fmtIp(p.src)} → ${fmtIp(p.dst)}, TTL ${p.ttl}. ${link}${via}${routed}${f.cached ? ` No ARP first: ${f.from} already had the MAC in its table.` : ''}`;
      }
      case 'arp-failed': return `Nobody owns ${fmtIp(f.nh)}, so ${f.from}'s three requests went unanswered (about 3 s on a real network). ${f.from} marks the entry FAILED and reports "From ${fmtIp(f.srcIp)} … Destination Host Unreachable": the message comes from ${f.from} itself.`;
      case 'arp-queued': return `This echo was queued behind the same ARP attempt, so it failed with it.`;
      case 'not-sent': return f.reason === 'no-route' ? `${f.from} has no route that matches the destination (its only network is ${net(f.from)}), so the kernel refused before building any frame: "Network is unreachable".` : `${f.from} could not send (${f.reason}).`;
      case 'dropped': return /not a router/.test(f.reason) ? `${f.at} received a frame addressed to its MAC, but the IP destination is not its own address. ${f.at} is not a router (IP forwarding is off), so it discards the packet. Nobody is told.` : `${f.at}: ${f.reason}.`;
      case 'delivered': return `The echo request reached ${f.at} with TTL ${f.ttl}.`;
      case 'reply-not-sent': return `${f.from} has to answer an address outside its network but has no route for it: the reply is never sent, and nothing reports the failure to the sender.`;
      case 'reply-home': return `The echo reply reached ${f.at} (TTL ${f.ttl}), so ping prints a reply line.`;
      default: return '';
    }
  }

  ownsIp(dev, ip) {
    const d = this.run.eng.s.devices[dev];
    return [...Object.values(d.ports), ...Object.values(d.subifs || {})].some(p => p.ip?.addr === ip);
  }

  fields(f) {
    if (f.cable) {
      const { meters, status } = f.cable;
      const p = PANELS[this.run.variant];
      const full = p.length + 9;
      return h('div', { class: 'bn-pairs' },
        h('strong', {}, 'From ' + f.cable.port + '  /  ' + meters + ' m ± 4 m'),
        ...['A','B','C','D'].map(pair => h('div', {}, 'Pair ' + pair,
          h('span', {}, h('i', { class: status === 'Normal' ? 'good' : '', style: { width: Math.min(100, 100 * meters / full) + '%' } })),
          status)),
        h('small', {}, 'Planned run  /  ' + p.length + ' m to the panel  ·  ' + full + ' m to R1'));
    }
    if (!f.line || f.kind === 'dhcp' || f.v6) return null;
    const src = f.kind === 'arp-reply' ? f.replyMac : f.srcMac;
    const rows = [['Ethernet destination', `${macLinux(f.dst)} (${this.owner(f.dst)})`], ['Ethernet source', `${macLinux(src)} (${this.owner(src)})`]];
    if (f.trunk) rows.push(['802.1Q on trunk', 'VLAN ' + f.trunk]);
    if (f.kind === 'ip') rows.push(['IP source → destination', `${fmtIp(f.pkt.src)} → ${fmtIp(f.pkt.dst)}`], ['TTL', String(f.pkt.ttl)]);
    else rows.push(['ARP', f.kind === 'arp-request' ? `who has ${fmtIp(f.nh)}? tell ${fmtIp(f.srcIp)}` : `${fmtIp(f.nh)} is at ${macLinux(f.replyMac)}`]);
    return h('table', { class: 'bn-fields' }, h('tbody', {}, rows.map(([k, v2]) => h('tr', {}, h('td', {}, k), h('td', { class: 'mono' }, v2)))));
  }

  show(i) {
    const lf = this.run.lastFrames;
    if (!lf?.frames.length) return;
    this.frameIdx = Math.max(0, Math.min(lf.frames.length - 1, i));
    this.renderFrames();
    this.animate(lf.frames[this.frameIdx]);
  }

  stepFrame(d) { this.pause(); this.show(this.frameIdx + d); }

  play(from = 0) {
    this.pause();
    this.playing = true;
    this.show(from);
    const tick = () => {
      if (!this.playing) return;
      const lf = this.run.lastFrames;
      if (!lf || this.frameIdx >= lf.frames.length - 1) { this.pause(); return; }
      this.show(this.frameIdx + 1);
      this.timer = setTimeout(tick, 1600 / this.speed);
    };
    this.timer = setTimeout(tick, 1600 / this.speed);
    this.renderFrames();
  }

  pause() {
    this.playing = false;
    clearTimeout(this.timer);
    this.playBtn.textContent = 'Play';
  }

  /** Draw the frame moving: sender -> switch -> receiver(s), lighting the links it crosses. With reduced motion it stands
   * at the receiver(s) at once. */
  animate(f) {
    cancelAnimationFrame(this.raf);
    for (const el of Object.values(this.linkEls || {})) el.classList.remove('lit', 'bc');
    if (!this.pktLayer) return;
    clear(this.pktLayer);
    const { at } = plan(this.lesson.service);
    if (!f || f.note || !f.links) {
      if (f && (f.at || f.from) && at[f.at || f.from]) {
        const [x, y] = at[f.at || f.from];
        const [w, h] = this.hosts[f.at || f.from] ? HOST : this.run.eng.s.devices[f.at || f.from]?.kind === 'router' ? [84,50] : [64,32];
        const ok = f.kind === 'delivered' || (f.kind === 'reply-home' && !f.label?.startsWith('ICMP')) ||
          f.status === 'connected' || f.cable?.status === 'Normal' || f.kind === 'answer' || f.kind === 'lookup' || /^HTTP 2/.test(f.label || '');
        this.pktLayer.append(s('rect', { x: x - w / 2 - 6, y: y - h / 2 - 6, width: w + 12, height: h + 12, class: `bn-mark ${ok ? 'ok' : 'bad'}` }));
      }
      return;
    }
    for (const id of f.links) this.linkEls[id]?.classList.add('lit', f.bcast ? 'bc' : 'uc');
    const from = at[f.from];
    const tos = (f.to || []).map(t => at[t]).filter(Boolean);
    if (!from || (!at[f.seg] && !tos.length)) return;
    // The two routers share a wire. Keep the same timing as a switched hop.
    const sw = at[f.seg] || from.map((x, i) => (x + tos[0][i]) / 2);
    const cls = f.kind === 'ip' ? 'ip' : 'arp';
    const dots = tos.map(() => s('circle', { r: 7, class: `bn-pkt ${cls}` }));
    const lead = s('circle', { r: 7, class: `bn-pkt ${cls}` });
    this.pktLayer.append(lead, ...dots);
    const dur = 1300 / this.speed;
    const t0 = performance.now();
    const step = now => {
      const t = this.app.calm ? 1 : Math.min(1, Math.max(0, now - t0) / dur);
      const [a, k] = t < 0.5 ? [from, t / 0.5] : [sw, (t - 0.5) / 0.5];
      const go = (el, b) => { el.setAttribute('cx', a[0] + (b[0] - a[0]) * k); el.setAttribute('cy', a[1] + (b[1] - a[1]) * k); };
      lead.classList.toggle('hidden', t >= 0.5);
      for (const d of dots) d.classList.toggle('hidden', t < 0.5);
      if (t < 0.5) go(lead, sw); else tos.forEach((p, j) => go(dots[j], p));
      if (t < 1) this.raf = requestAnimationFrame(step);
    };
    step(t0);
  }

  // ------------------------------------------------------------------ consoles
  /** The console of the chosen PC. Another PC gets a new one; the same PC only gets what is new. */
  renderTerm() {
    const c = this.run.console(this.dev);
    const os = this.run.eng.s.devices[this.dev].os;
    if (!c.lines.length) c.lines.push({ t: 'note', sim: true, text: this.dev + ' · ' + ({
      windows: 'Windows command prompt. Type help for commands.',
      ios: 'IOS ' + this.run.eng.s.devices[this.dev].kind + '. Type ? to see commands at this prompt.',
      linux: 'Ubuntu 24.04, logged in as root. Type help to see supported commands.',
    })[os] });
    if (this.termDev !== this.dev) this.buildTerm(c);
    const guided = this.app.courseOn && this.app.settings.trainerNotes!==false &&
      !this.tour && !this.run.finished && this.run.step?.support!=='independent';
    this.guide.refresh(this.run.eng, c.sess, c.lines, guided);
    this.reader.refresh(c.lines, guided && !this.guide.map?.issue);
    this.log.show(c.lines);
    this.input.value = '';
    this.histIdx = c.hist.length;
    this.resultLink.hidden = this.run.phase !== 'result';
    this.updateGuideLink();
    showProof(this.run, this.proof, this.proofLink);
  }

  buildTerm(c) {
    this.termDev = this.dev;
    this.reader=new ReadOutput();
    this.log = new Transcript('os-' + this.run.eng.s.devices[this.dev].os + ' bn-out', l => (l.t === 'cmd' ? cmdLine(l) : l.t === 'note' ? h('span', { class: `note ${l.sim ? 'sim' : ''} ${l.lesson ? 'lesson' : ''}` }, l.text) : outLine(l.text)), 300);
    this.log.show(c.lines); // before it is on the page: what was printed earlier is not announced again
    this.guide = new PromptGuide();
    this.input = h('input', { spellcheck: 'false', autocomplete: 'off', autocapitalize: 'off', 'aria-label': `command on ${this.dev}`, placeholder: 'type a command' });
    this.input.addEventListener('keydown', e => this.key(e));
    this.proofLink = this.proofAvailable ? h('button', { class: 'btn small bn-check-link', type: 'button', onclick: () => {
      this.setTab('lesson');
      this.proof?.focus();
      this.proof?.scrollIntoView({ block: 'center' });
    } }) : null;
    this.guideLink = h('button', { class:'btn small lp-link', type:'button', hidden:true,
      onclick:()=>{ this.setTab('lesson'); this.lines?.focus(); } }, 'Command guide');
    this.resultLink = h('button', { class: 'bn-result-link btn small', type: 'button',
      onclick: () => { this.setTab('lesson'); this.card.focus(); } }, 'Verified  /  See the result →');
    addChildren(clear(this.term),
      h('div', { class: 'bn-devtabs' }, this.consoles.map(id => h('button', { class: `bn-devtab ${id === this.dev ? 'on' : ''}`, 'aria-pressed': String(id === this.dev), onclick: () => { this.dev = id; this.renderTerm(); if (!this.app.touch) this.input.focus(); } }, id,
        h('small', {}, { linux: ' Ubuntu', ios: ' IOS', windows: ' Windows' }[this.run.eng.s.devices[id].os])))),
      (this.canPatch || this.proofLink) && h('div', { class: 'bn-tools' }, this.canPatch && this.panelButton(), this.proofLink),
      this.tour?.consoleLink,
      this.resultLink, this.guideLink,
      this.log.el,
      this.reader.el,
      this.guide.issue,
      h('form', { class: 'cmdline', onsubmit: e => { e.preventDefault(); this.submit(); } }, this.guide.label, this.input, h('button', { class: 'btn small', type: 'submit' }, 'RUN ↵')));
  }

  fill(dev, text) {
    this.dev = dev;
    this.setTab('console');
    this.renderTerm();
    this.input.value = text;
    if (!this.app.touch) this.input.focus();
  }

  key(e) {
    const c = this.run.console(this.dev);
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      this.histIdx = Math.max(0, Math.min(c.hist.length, this.histIdx + (e.key === 'ArrowUp' ? -1 : 1)));
      this.input.value = c.hist[this.histIdx] ?? '';
    } else if (e.key === 'Tab' && !e.shiftKey) { // Shift+Tab leaves the prompt
      e.preventDefault();
      const done = this.run.complete(this.dev, this.input.value);
      if (done) this.input.value = done;
    } else if (e.key === 'l' && e.ctrlKey) { e.preventDefault(); c.lines = []; this.renderTerm(); }
  }

  submit() {
    const run = this.run;
    const line = this.input.value;
    const c = run.console(this.dev);
    c.lines.push({ t: 'cmd', prompt: promptOf(run.eng, c.sess), text: line });
    if (line.trim()) c.hist.push(line);
    if (!line.trim() && !activeSession(c.sess).confirm) { this.renderTerm(); this.input.focus(); return; } // at a question Enter is an answer
    const r = run.run(this.dev, line);
    this.card.querySelector('.bn-resume')?.remove();
    this.remember();
    this.routing?.update();
    this.lines?.update();
    if (r.clear) c.lines = [];
    for (const l of r.lines || []) {
      if (typeof l === 'string') c.lines.push({ t: 'out', text: l });
      else if (l?.t === 'note' && (l.sim || (run.step?.support !== 'independent' && this.app.settings.trainerNotes !== false))) c.lines.push({ t: 'note', text: l.text, sim: !!l.sim });
    }
    for (const t of r.tips || []) c.lines.push({ t: 'note', lesson: true, text: t.text });
    if (r.tips?.some(t => t.offer && t.concept)) this.offer = r.tips.find(t => t.offer).concept;
    if (r.frames) { this.frameIdx = 0; this.renderFrames(); if (r.frames.length) this.play(0); } else if (run.lastFrames && /^\s*ping\b/.test(line)) this.renderFrames();
    this.renderTerm();
    this.renderDiagram();
    if (this.tour) {
      this.offer = null;
      if (!this.tour.observe(this.dev, r) && !this.app.touch) this.input.focus();
      return;
    }
    if (r.editor && this.lesson.service) {
      // Only this run owns the practice files. The district may be paused
      // behind the lesson with a machine of its own in the same editor.
      this.editor = openEditor(this, r.editor, () => {
        this.editor = null;
        if (run.phase === 'result') this.renderCard();
        this.renderTerm();
      });
      return;
    }
    if (run.phase === 'result' && !run.isDone()) { this.renderCard(); this.renderTerm(); }
    if (run.phase === 'task' && run.finishTask()) this.after();
    else if (this.offer) { const m = this.offer; this.offer = null; if (!run.st.taught.includes(m)) { this.card.prepend(h('div', { class: 'bn-hint concept' }, h('b', {}, 'REFRESHER AVAILABLE '), MISCONCEPTIONS[m].title, ' ', h('button', { class: 'btn small', onclick: () => { clear(this.card); this.renderRemedy(this.card, m); } }, 'Show me (1 min)'))); } }
    if (!this.app.touch) this.input.focus();
  }

  saveFile(dev, path, text) { this.run.saveFile(dev, path, text); this.remember(); }
  focusTerminal() { if (!this.app.touch) this.input.focus(); }

  exit() {
    this.keep();
    this.dispose();
    this.app.leaveLesson?.();
  }

  dispose() {
    clearTimeout(this.writeTimer);
    this.guide?.close();
    this.reader?.close();
    this.editor?.remove();
    if (this.worksheet?.isConnected) this.worksheet.remove();
    this.panel?.close();
    phone.removeEventListener('change', this.onResize);
    clearInterval(this.clock);
    this.pause();
    cancelAnimationFrame(this.raf);
    this.ov.remove();
  }
}
