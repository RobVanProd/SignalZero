// Runtime for the step-by-step coach (content in src/content/coach.js). Observes the engine's event log, the
// stations the player opens and how far they have looked/walked; ticks steps off, explains each result, and
// coaches when a command is rejected or typed on the wrong device. Never blocks progress.
import { coachSteps, iosIs } from '../content/coach.js';
import { checkFeedback } from './signoff.js';
import { deskSteps } from './network-desk.js';

export class Coach {
  constructor(app) {
    this.app = app;
    this.reset(null);
  }

  /** Start coaching a mission (or stop, with null). Restores ticked steps from the campaign save. */
  reset(mission, saved = null) {
    this.mission = mission;
    this.steps = mission ? coachSteps(mission.id) : null;
    if (this.app.desk && this.steps) this.steps = deskSteps(this.steps);
    this.done = new Set(saved || []);
    this.place = ''; // what is open, or was opened last
    this.lookTravel = 0;
    this.walkTravel = 0;
    this.lastYaw = null;
    this.lastPos = null;
    this.tipAt = 0;
    this.last = null;
    if (this.steps && this.app.progress?.coachBasics) for (const s of this.steps) if (s.basic) this.done.add(s.id);
  }

  get active() {
    if (this.app.challenge?.call) return !!(this.steps && this.app.challenge.guided);
    return !!(this.steps && this.app.settings.coach !== false && (this.app.mode === 'campaign' || this.app.mode === 'replay'));
  }

  // A callout collects observations in any order. Its own event log
  // decides which station to visit next, independently of the campaign.
  followCall(run) {
    if (!run.guided) return;
    const previous = this.current();
    this.mission = run.call;
    this.steps = run.plan.steps.slice();
    if (run.checking) this.steps[run.index] = run.focus();
    this.done = new Set(this.steps.slice(0, run.index).map(s => s.id));
    if (run.lastStep && previous === run.lastStep && !run.done) this.celebrate(run.lastStep);
  }

  /** Index of the next step: the first one after the furthest step completed (earlier skipped steps stay skipped). */
  nextIndex() {
    if (!this.steps) return -1;
    let far = -1;
    this.steps.forEach((s, i) => { if (this.done.has(s.id)) far = i; });
    return far + 1 < this.steps.length ? far + 1 : -1;
  }

  holds(step, c) {
    if (step.open) return this.place === step.open || this.place.startsWith(`${step.open}:`);
    try { return !!step.done(c); } catch { return false; }
  }

  current() { const i = this.nextIndex(); return i >= 0 ? this.steps[i] : null; }

  ctx() {
    const app = this.app;
    const eng = app.eng;
    const since = app.campaign?.st.startEvent ?? 0;
    const evs = eng.s.events.filter(e => e.seq > since);
    return {
      eng,
      app: this,
      ev: pred => evs.some(pred),
      ran: (dev, test) => evs.some(e => e.type === 'command' && e.host === dev && !e.unknown && !e.unsimulated && !e.secret && test(e.line || '')),
      proof: i => app.campaign?.evidenceStatus()[i]?.ok,
      goal: i => { const g = app.campaign?.mission.goals[i]; return !!(g && g.check(eng)); },
      file: (dev, path) => eng.s.devices[dev]?.files?.[path] ?? null,
    };
  }

  /** Track look/walk distance for the controls lessons (called every frame). */
  track(controls) {
    if (!this.active) return;
    if (this.lastYaw !== null) this.lookTravel += Math.abs(controls.yaw - this.lastYaw) + Math.abs(controls.pitch - (this.lastPitch ?? controls.pitch));
    if (this.lastPos) this.walkTravel += Math.hypot(controls.pos.x - this.lastPos.x, controls.pos.z - this.lastPos.z);
    this.lastYaw = controls.yaw;
    this.lastPitch = controls.pitch;
    this.lastPos = { x: controls.pos.x, z: controls.pos.z };
  }

  /** Called on every evaluation: ticks off any steps whose condition now holds, in order, and celebrates the latest. */
  update() {
    if (!this.active || this.app.challenge?.call) return;
    const c = this.ctx();
    const st = this.app.campaign.st;
    // A cable can be pulled out again or a service stopped while its
    // verification is still on screen. Keep the earlier diagnostics and
    // send the learner back to the first repair that no longer holds.
    // Once the ticket advances to an aftershock, its old checks no longer apply.
    if (st.phase === 'main' && st.okSince === null) {
      const failed = this.steps.findIndex(s => s.must && s.proof === undefined &&
        this.done.has(s.id) && !this.holds(s, c));
      if (failed >= 0) {
        for (const s of this.steps.slice(failed)) this.done.delete(s.id);
        this.last = null;
        this.app.dirty = true;
      }
    }
    // A working alternative bypasses configuration instructions. Proof may go stale
    // after a regression, so resume at the first missing check, even on a loaded save.
    const firstProof = this.steps.findIndex(s => s.proof === 0);
    if (firstProof >= 0 && st.okSince !== null) {
      const missing = this.steps.findIndex(s => s.proof !== undefined && !c.proof(s.proof));
      if (missing >= 0) for (const s of this.steps.slice(missing)) this.done.delete(s.id);
      // Let the usual completion message play for a repair made in sequence.
      // Otherwise avoid crediting a specific method the player may not have used.
      const next = this.nextIndex();
      if (next >= 0 && next < firstProof && (next < firstProof - 1 || !this.holds(this.steps[next], c))) {
        for (const s of this.steps.slice(0, firstProof)) this.done.add(s.id);
      }
    }
    let newest = null;
    // a step can only be ticked once the steps before it are done or skipped, so feedback arrives in order
    for (let i = this.nextIndex(); i >= 0 && i < this.steps.length; i = this.nextIndex()) {
      const s = this.steps[i];
      if (!this.holds(s, c)) break;
      this.done.add(s.id);
      newest = s;
      this.app.telemetry.log('coach-step', { mission: this.mission.id, step: s.id });
    }
    if (!this.app.desk && this.steps.filter(s => s.basic).every(s => this.done.has(s.id)) && this.steps.some(s => s.basic) && !this.app.progress.coachBasics) {
      this.app.progress.coachBasics = true;
      this.app.saveProgress();
    }
    // Later steps can also be reached directly (e.g. the player fixed it without the diagnostics), but never past a
    // repair (`must`) that has not been made: steps[i] is known not to be done here. Opening a place is no such step,
    // unless only the lessons about the controls are left out.
    if (!newest) {
      const i = this.nextIndex();
      for (let k = i + 1; i >= 0 && !this.steps[i].must && k < this.steps.length; k++) {
        const s = this.steps[k];
        const ok = this.holds(s, c);
        if (ok && !s.basic && (!s.open || this.steps.slice(i, k).every(x => x.basic))) {
          for (let j = i; j <= k; j++) this.done.add(this.steps[j].id);
          newest = s;
          this.app.telemetry.log('coach-step', { mission: this.mission.id, step: s.id, skipped: k - i });
          break;
        }
        if (!ok && s.must) break;
      }
    }
    if (newest) { this.celebrate(newest, c); this.app.dirty = true; }
    if (this.app.campaign) this.app.campaign.st.coach = { ...(this.app.campaign.st.coach || {}), [this.mission.id]: [...this.done] };
  }

  celebrate(step, c = this.ctx()) {
    const app = this.app;
    const learned = typeof step.learned === 'function' ? step.learned(c) : step.learned; // several repairs, one true sentence
    this.last = { id: step.id, title: step.title, learned };
    const n = this.steps.indexOf(step) + 1;
    app.sound.ok();
    if (learned) app.hud.say(learned, `COACH · STEP ${n} OF ${this.steps.length} DONE`, Math.max(9000, learned.length * 75));
    app.hud.coachPulse();
  }

  /** Station opened (or a map tab shown). Gently redirects when the player opened a different console. */
  noteOpen(id) {
    this.place = id;
    if (!this.active) return;
    const s = this.current();
    if (s && s.where && id !== s.where && !id.startsWith('map') && s.where !== 'HOLO') {
      const label = { PATCH: 'the patch panel in RACK C' }[s.where] || s.where;
      const way = this.app.desk ? '. Select the highlighted station.' : ': follow the orange marker.';
      this.app.hud.say(`This is ${id}. The current step ("${s.title}") is at ${label}${way}`, 'COACH', 7000);
    }
    this.update();
    if (this.app.desk) this.app.hud.setCoach?.(this);
  }

  /**
   * After a command: if it was rejected or typed on the wrong device while a step expects a specific command,
   * return trainer-note lines explaining what to type instead.
   */
  onCommand(dev, line, result) {
    if (!this.active) return [];
    const run = this.app.challenge;
    const feedback = checkFeedback(run?.call ? {
      st: { phase: 'main', okSince: run.proofSince },
      mission: { id: run.call.id, evidence: run.checks }, eng: run.eng, evBefore: run.evBefore,
    } : this.app.campaign);
    if (feedback?.accepted) return [];
    if (feedback?.text) return [{ t:'note',text:feedback.text }];
    const current = this.current();
    // Configuration changes in guided cases are deliberately typed.
    // Still explain a rejected line without offering to fill it in.
    const s = this.app.challenge?.call && current?.text && !current.cmd
      ? { ...current, cmd: { dev: current.where, text: current.text } } : current;
    if (!s || !s.cmd) return [];
    const out = (result.lines || []).map(l => (typeof l === 'string' ? l : l.text || '')).join('\n');
    const rejected = /% Incomplete command|% Invalid input|% Ambiguous command|% Unknown command|not recognized as an internal|command not found/.test(out);
    const os = this.app.eng.s.devices[dev]?.os;
    const same = os === 'ios' ? iosIs(line, s.cmd.text) : line.trim().toLowerCase().startsWith(s.cmd.text.toLowerCase().split(' ')[0]);
    if (dev !== s.cmd.dev && same) return [{ t: 'note', text: `Right command, wrong device. This step runs on ${s.cmd.dev}. Close this console and ${this.app.desk ? 'select the highlighted station' : 'follow the orange marker'}.` }];
    if (dev === s.cmd.dev && rejected && s.cmd.text === 'enable') {
      return [{ t: 'note', text: 'The prompt ends in ">": user EXEC mode. It shows a lot, but cable tests, the log, the configuration and every change need more rights. Type enable first; the prompt changes to "#".' }];
    }
    if (dev === s.cmd.dev && rejected) {
      const why = /Incomplete/.test(out) ? 'IOS needs more words to know what you mean.' : /Ambiguous/.test(out) ? 'That abbreviation matches more than one command.' : /Invalid input/.test(out) ? 'The ^ marks the first word IOS did not accept.' : 'That command is not available here.';
      if (s.lines && os === 'ios') {
        return [{ t: 'note', text: `${why} Check the prompt and the order of the lines in NEXT STEP. On IOS, use enable at > and configure terminal at #. Use end to leave configuration mode.` }];
      }
      if (!current.cmd) return [{ t: 'note', text: `${why} Check the prompt on ${current.host} and type ${current.text}.` }];
      return [{ t: 'note', text: `${why} For this step type exactly: ${s.cmd.text}  (or click the command in NEXT STEP on the right). Typing "?" after a word lists what can come next.` }];
    }
    return [];
  }

  /** After a patch attempt that did not bring the needed link up. */
  onPatch(result) {
    if (!this.active || !result.ok) return;
    const s = this.current();
    if (s?.id === 'patch' && !this.ctx().goal(0)) this.app.hud.say('That cord is plugged in, but it is not the link this incident needs (check the link light). Click a port with a cord to unplug it, then join "EDGE-RTR Gi0/1 · LAN" (P01) to "ACCESS-SW Gi0/1 · uplink" (P04).', 'COACH', 9000);
  }
}
