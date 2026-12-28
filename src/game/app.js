// Game controller: modes (title, campaign, replay, challenge), input, the loop, saving, and glue between the
// network engine, the 3D world and the UI.
import { World } from '../world/world.js';
import { detectQuality, QUALITY } from '../world/renderer.js';
import { districtStates, cityGlow, DISTRICT_IDS } from '../brand/halden.js';
import { STATIONS, CLOSED, PLACES } from '../world/layout.js';
import { Engine, wallClock } from '../engine/engine.js';
import { buildDistrict, patchConnect, patchDisconnect, PATCH_PANEL } from '../content/district.js';
import { MISSIONS, enableFlows, buildMissionStart } from '../content/missions.js';
import { generateChallenge, ChallengeRun, healthReport } from '../content/challenges.js';
import { CalloutRun } from './callouts.js';
import { callDesk, takeCallout, showCallStatus } from '../ui/callouts.js';
import { Campaign, restoreShift } from './campaign.js';
import { rehearse } from './relief.js';
import { walkFindings } from './packet-walk.js';
import { Coach } from './coach.js';
import { execute, saveFile as cliSave, createSession } from '../cli/index.js';
import { emptyProgress, recordMission, recordChallenge, recordTransfer, PROGRESS_KEY } from './progress.js';
import { Store, PREFIX, SAVE_KEY, SETTINGS_KEY, LESSON_KEY, tabKey, isTabKey } from './store.js';
import { EXAM_KEY, openRecord, standing, dueList, missedList } from './exam.js';
import { partName, partAction } from '../content/study-links.js';
import { Telemetry, TELEMETRY_KEY } from './telemetry.js';
import { Sound } from './audio.js';
import { Hud } from '../ui/hud.js';
import { NetworkDesk } from '../ui/network-desk.js';
import { TerminalWindow } from '../ui/terminal.js';
import { PatchWindow } from '../ui/patch.js';
import { MapWindow } from '../ui/mapview.js';
import { openEditor } from '../ui/editor.js';
import { BenchScreen } from '../ui/bench.js';
import { FieldDesk } from '../ui/field.js';
import { trainingRoute } from '../ui/training.js';
import { ExamScreen } from '../ui/exam/screen.js';
import { bank } from '../exam/index.js';
import { LESSONS, lessonById } from '../content/lessons.js';
import { lessonRecord, priorCase } from './lesson.js';
import * as S from '../ui/screens.js';
import { h, ask } from '../ui/dom.js';
import { payoff, Scene, Toll } from './payoff.js';

export class App {
  constructor({ desk = false } = {}) {
    this.desk = desk;
    this.touch = matchMedia('(pointer: coarse)').matches;
    this.store = new Store();
    this.settings = { quality: null, motion: null, sensitivity: 1, invertY: false, trainerNotes: true, coach: true, volume: 0.6, unlockAll: false, ...this.store.load(SETTINGS_KEY, {}) };
    const params = new URLSearchParams(location.search);
    // The two pre-registered playtests measure the campaign and Lesson 1 alone. Their links leave the exam course out:
    // ?playtest and ?lesson=L01.
    this.courseOn = !params.has('playtest') && !params.has('lesson');
    // An explicit choice (link or setting) is kept as it is; otherwise the picture adapts to the machine.
    const chosen = [params.get('q'), this.settings.quality].find(q => q && QUALITY[q]);
    this.calm = this.settings.motion ? this.settings.motion === 'reduced' : matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.documentElement.classList.toggle('calm', this.calm);
    this.world = desk ? new NetworkDesk(this) : new World(document.getElementById('view'), chosen || detectQuality(), { auto: !chosen, calm: this.calm });
    this.progress = this.store.load(PROGRESS_KEY) || emptyProgress();
    this.telemetry = new Telemetry(this.store.load(TELEMETRY_KEY));
    if (params.has('playtest')) this.telemetry.session.playtest = true;
    this.sound = new Sound();
    this.sound.setVolume(this.settings.volume);
    this.hud = new Hud(this);
    if (desk) this.world.mount(this.hud);
    this.term = new TerminalWindow(this);
    this.patchWin = new PatchWindow(this);
    this.mapWin = new MapWindow(this);
    this.coach = new Coach(this);
    this.toll = new Toll();
    this.goalsMet = new Set();
    this.mode = 'title';
    this.consoles = {};
    this.captures = {};
    this.warp = false;
    this.overlayKind = null;
    this.lastEval = null;
    this.applySettings();
    // a demo network for the title screen
    this.eng = buildMissionStart(buildDistrict, Engine, 9);
    this.world.sync(this.eng, {});
    this.world.onLights = () => this.sound.mains();
    this.bindInput();
    if (!desk) this.touchControls();
    this.last = performance.now();
    this.acc = { sync: 0, eval: 0, save: 0 };
    requestAnimationFrame(t => this.loop(t));
    this.showTitle();
    window.__SZ__ = this.testApi();
    // facilitator link for playtests: ?lesson=L01[&start=transfer&fault=no-return|gateway-is-host]
    if (params.get('lesson')) this.openLesson(params.get('lesson'), { restart: true, startAt: params.get('start'), transferFault: params.get('fault') });
  }

  // ---------------------------------------------------------------- settings / persistence
  saveSettings() { this.store.save(SETTINGS_KEY, this.settings); this.applySettings(); }

  applySettings() {
    const c = this.world.controls;
    c.sensitivity = this.settings.sensitivity;
    c.invertY = this.settings.invertY;
    this.sound.setVolume(this.settings.volume);
    this.trainerNotes = this.mode === 'challenge' ? false : this.settings.trainerNotes;
  }

  hasSave() { return !!this.store.load(SAVE_KEY); }

  /** The saved shift for the title screen: the incident it continues with, its clock and the state of the city. */
  saveInfo() {
    const sv = this.store.load(SAVE_KEY);
    const i = sv?.camp?.index ?? 0;
    if (!sv?.s || !MISSIONS[i]) return null;
    const mission = sv.camp?.phase === 'complete' && MISSIONS[i + 1] ? MISSIONS[i + 1] : MISSIONS[i];
    return { mission, t: sv.s.t, states: districtStates(sv.s), done: !!(sv.camp?.done || sv.camp?.phase === 'complete') && !MISSIONS[i + 1] };
  }

  /** What the picture settings do right now, in words (settings card). */
  pictureNote() {
    if (this.desk) return 'Network desk · Station controls and live links. The 3D room is off.';
    const { q, scale = 1 } = this.world.ctx;
    const now = `${q.name} quality at ${Math.round(scale * 100)}% resolution`;
    if (this.world.governor) return `Auto adapts the picture to this device. Right now: ${now}.`;
    return this.settings.quality ? `The picture is fixed at ${now}. Auto lets it adapt to this device.` : `The address of this page asks for ${now} (?q=).`;
  }

  /** Keep something. When the browser's storage is full, old playtest logs make room for it. */
  keep(key, value) {
    while (!this.store.save(key, value)) {
      if (!this.store.load(TELEMETRY_KEY) || !this.telemetry.dropOldest()) { this.warnStorage(); return false; }
      this.store.save(TELEMETRY_KEY, this.telemetry.data);
    }
    return true;
  }

  /** Once, and as a card: the radio line cannot be seen from a lesson, from the title or behind a work order. */
  warnStorage() {
    if (this.saveWarned) return;
    this.saveWarned = true;
    document.exitPointerLock?.();
    ask({ title: 'Nothing can be saved', text: 'This browser does not let the game store anything, or its storage is full. What you do here is lost when you close this tab.', ok: 'Understood', cancel: null });
  }

  /**
   * Another tab has stored something. What it wrote is newer than what this tab holds, so it is taken over. A shift or a
   * lesson that went on over there is not saved from here anymore, until somebody looks at this tab again (comeBack).
   */
  onOtherTab(key, value) {
    if (this.store.wiped || (key !== null && !key.startsWith(PREFIX))) return;
    if (key === null || (value === null && !isTabKey(key))) { this.startAgain(); return; }
    const now = this.store.load(key);
    if (!now) return;
    if (key === PROGRESS_KEY) this.progress = now;
    else if (key === TELEMETRY_KEY) this.telemetry.absorb(now);
    else if (key === SETTINGS_KEY) { Object.assign(this.settings, now); this.applySettings(); }
    else if (key === EXAM_KEY) this.exam?.replace(now);
    else if ((key === SAVE_KEY || key === tabKey('shift')) && this.mode === 'campaign') this.stepBack();
    this.titleOld = this.mode === 'title';
  }

  /** Everything was deleted in another tab. Nothing of what this one still holds may be written back. */
  startAgain() { this.store.wiped = true; location.reload(); }

  stepBack() {
    if (this.elsewhere) return;
    this.elsewhere = true;
    this.hud.say('This shift now continues in another tab. Nothing is saved from this one anymore.', 'SYSTEM', 20000);
  }

  /**
   * Somebody looks at this tab again. If its shift or its lesson went on in another one meanwhile, they decide which of the
   * two counts. Without an answer it is the other one: that is what is stored.
   */
  async comeBack() {
    if (document.hidden || this.asked || this.exam || this.fieldDesk) return;
    const what = { campaign: 'shift', lesson: 'lesson' }[this.mode];
    if (!what) { if (this.titleOld && this.titleEl && !document.querySelector('#ui > .overlay')) this.showTitle(); return; }
    if (this.store.owns(what) && !(what === 'shift' && this.elsewhere)) return;
    this.asked = true;
    document.exitPointerLock?.();
    const free = this.world.controls.enabled;
    this.world.controls.enabled = false;
    const here = await ask({ title: `This ${what} continued in another tab`, text: `What that tab stored is newer than what you see here. Only one of the two can continue.`, ok: 'Continue from here', cancel: 'Load the newer one', danger: true });
    this.asked = false;
    this.world.controls.enabled = free;
    if (here) {
      this.store.claim(what);
      this.elsewhere = false;
      if (what === 'shift') this.save(); else this.bench?.keep();
      return;
    }
    if (what === 'shift') { this.clearDesk(); this.continueCampaign(); return; }
    const id = this.bench.lesson.id;
    this.bench.dispose();
    this.openLesson(id);
  }

  /** Close whatever is open in the room, an edited file included: what comes next replaces all of it. */
  clearDesk() {
    this.endScene();
    this.editorOpen = false;
    this.closeOverlay();
    for (const card of document.querySelectorAll('#ui > .overlay')) card.remove();
  }

  save() {
    if (this.mode !== 'campaign' || !this.campaign || this.elsewhere) return;
    if (!this.store.owns('shift')) { this.stepBack(); return; }
    const consoles = {};
    for (const [k, c] of Object.entries(this.consoles)) consoles[k] = { lines: c.lines.slice(-150), hist: c.hist.slice(-40), sess: c.sess };
    this.keep(SAVE_KEY, { v: 3, s: this.eng.s, camp: this.campaign.st, consoles, savedAt: Date.now() });
  }

  saveProgress() { this.kept = this.keep(PROGRESS_KEY, this.progress); this.keep(TELEMETRY_KEY, this.telemetry.data); }

  /** The page is hidden or closed. */
  saveAll() { this.save(); this.bench?.keep(); this.exam?.keep(); this.saveProgress(); }

  resetAll() { this.store.wipe(); location.reload(); }

  exportTelemetry() {
    const blob = new Blob([this.telemetry.export()], { type: 'application/json' });
    const a = h('a', { href: URL.createObjectURL(blob), download: `signalzero-playtest-${new Date().toISOString().slice(0, 10)}.json` });
    document.body.append(a);
    a.click();
    a.remove();
  }

  reportTransfer(id, note) { recordTransfer(this.progress, id, note); this.saveProgress(); }

  // ---------------------------------------------------------------- modes
  showTitle() {
    this.endScene();
    this.mode = 'title';
    this.campaign = null;
    this.challenge = null;
    this.coach.reset(null);
    this.telemetry.log('title');
    this.titleCity = this.saveInfo()?.states || null;
    if (this.desk) this.world.showCity(this.titleCity || districtStates(this.eng.s));
    this.attractTick = null;
    this.hud.show(false);
    this.world.controls.enabled = false;
    document.exitPointerLock?.();
    this.sound.setBed(0.55);
    this.titleOld = false;
    this.titleEl?.remove();
    this.titleEl = S.titleScreen(this);
  }

  hideTitle() { this.titleEl?.remove(); this.titleEl = null; }

  /** Return to the original course page, training route or title. */
  goHome() {
    const page = this.back;
    this.back = null;
    this.showTitle();
    if (page?.field) this.openField(page.field);
    else if (page) this.openExam(page.view, page.args, page.plan);
  }

  homeLabel() {
    if (typeof this.back?.field === 'string' && this.back.field.startsWith('plan-')) return 'Back to the practice plan';
    if (this.back?.field?.origin) return 'Back to ' + this.back.field.origin;
    return this.back?.field ? 'Back to the training route' : this.back ? 'Back to the course' : 'Title screen';
  }

  /** Every incident begins at normal speed, with nothing chosen on the map. */
  freshStart() {
    this.toll.reset();
    if (this.desk) this.world.reset();
    this.mapWin.reset();
    this.warp = false;
    this.hud.setWarp(false);
  }

  startEngine(eng, mode) {
    this.endScene();
    this.freshStart();
    this.eng = eng;
    this.mode = mode;
    this.consoles = {};
    this.captures = {};
    this.worked = false;
    this.applySettings();
    if (!this.desk) this.world.packets.items = [];
    this.world.sync(eng, this.view());
    if (!this.desk) {
      this.world.settle();
      this.world.setFov(72);
    }
    this.sound.setBed(1);
    this.sound.win();
    this.hud.show(true);
    this.world.controls.enabled = true;
    if (!this.desk) this.world.controls.teleport(0, 6.6, 0, -0.04);
  }

  async newCampaign() {
    if (this.hasSave() && !await ask({ title: 'Start a new shift?', text: 'Your saved shift will be replaced. Solved incidents and skill evidence stay.', ok: 'Start over', cancel: 'Keep my shift', danger: true })) return;
    this.hideTitle();
    const eng = new Engine(buildDistrict());
    eng.converge();
    eng.s.flows = [];
    enableFlows(eng, ['clinic', 'backup']);
    this.campaign = new Campaign(eng);
    this.elsewhere = false;
    this.store.claim('shift');
    this.startEngine(eng, 'campaign');
    this.telemetry.log('campaign-start');
    this.beginMission(0);
  }

  continueCampaign() {
    const sv = this.store.load(SAVE_KEY);
    if (!sv?.s || !MISSIONS[sv.camp?.index]) return this.newCampaign();
    this.hideTitle();
    const { eng, camp, consoles } = restoreShift(sv);
    this.campaign = new Campaign(eng, camp);
    this.elsewhere = false;
    this.store.claim('shift');
    this.startEngine(eng, 'campaign');
    for (const [k, c] of Object.entries(consoles)) this.consoles[k] = { lines: c.lines || [], hist: c.hist || [], sess: c.sess || createSession(eng, k) };
    this.telemetry.log('campaign-continue', { mission: this.campaign.mission?.id });
    if (this.campaign.st.phase === 'complete') this.advanceCampaign();
    else { this.coach.reset(this.campaign.mission, this.campaign.st.coach?.[this.campaign.mission.id]); this.evaluate('action'); this.hud.say(this.campaign.mission.radioStart); }
  }

  replayMission(i) {
    this.hideTitle();
    const eng = buildMissionStart(buildDistrict, Engine, i);
    this.campaign = new Campaign(eng, { index: i, phase: 'main', okSince: null, startT: eng.s.t, startChange: eng.s.changeSeq, startEvent: eng.s.eventSeq, hints: {}, results: [], done: false });
    this.startEngine(eng, 'replay');
    this.coach.reset(MISSIONS[i]);
    this.goalsMet = new Set();
    this.telemetry.log('replay', { mission: MISSIONS[i].id, coach: this.coach.active });
    this.world.controls.enabled = false;
    S.briefing(this, MISSIONS[i], () => { this.telemetry.log('incident-go'); this.world.controls.enabled = true; this.hud.say(MISSIONS[i].radioStart); this.evaluate('action'); });
    this.evaluate('action');
  }

  beginMission(i) {
    const r = this.campaign.begin(i);
    this.freshStart();
    this.coach.reset(MISSIONS[i], this.campaign.st.coach?.[MISSIONS[i].id]);
    this.world.sync(this.eng, this.view());
    this.evaluate('action');
    this.goalsMet = new Set();
    this.telemetry.log('mission-start', { id: MISSIONS[i].id, coach: this.coach.active });
    this.world.controls.enabled = false;
    S.briefing(this, MISSIONS[i], () => { this.telemetry.log('incident-go'); this.world.controls.enabled = true; this.hud.say(r.radio); this.sound.radio(); this.save(); });
  }

  startChallenge(opts) {
    this.hideTitle();
    const seed = opts?.seed ?? (Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0;
    let ch;
    try {
      ch = generateChallenge(seed, opts);
      this.challenge = opts?.call ? new CalloutRun(ch, opts.call, opts.guided, opts.topic) : new ChallengeRun(ch);
    } catch (e) {
      console.error(e);
      this.goHome();
      ask({ title: 'No ticket this time', text: opts?.call ?
        'The simulator could not verify this case. Try another file at the Call desk.' :
        'The generator found no fault here that it could also repair. Try again: every attempt builds another network.', cancel: null });
      return;
    }
    this.challengeHint = '';
    this.campaign = null;
    this.coach.reset(null);
    this.hud.setCoach(this.coach);
    this.startEngine(ch.eng, 'challenge');
    if (opts?.call) this.telemetry.log('callout-start', { id: opts.call.id, seed, guided: this.challenge.guided });
    else this.telemetry.log('challenge-start', { seed, faults: ch.faults.map(f => f.id) });
    this.world.controls.enabled = false;
    if (this.challenge.call) takeCallout(this);
    else S.ticket(this, ch, () => { this.telemetry.log('incident-go'); this.world.controls.enabled = true; this.hud.say('Ticket accepted. Users are waiting. Start where they are.', 'NIGHT SHIFT'); this.evaluate('action'); });
    this.evaluate('action');
  }

  /** A ticket and a replay are not stored. Whoever has done something in one is asked before it is gone. */
  async quitToTitle() {
    if (this.mode !== 'campaign' && this.worked && !await ask({ title: this.mode === 'challenge' ? 'Give up this ticket?' : 'Leave this incident?', text: 'It is not saved. What you have done in it is lost when you leave.', ok: 'Leave', cancel: 'Stay', danger: true })) { this.afterMenu(); return; }
    this.save();
    this.endScene();
    this.closeOverlay();
    this.goHome();
  }

  modeLabel() {
    if (this.challenge?.call) return 'Call desk · ' + this.challenge.call.id;
    return { campaign: 'Night shift campaign', replay: 'Incident replay', challenge: 'Night Shift challenge' }[this.mode] || 'SIGNAL//ZERO';
  }

  mission() { return this.campaign ? this.campaign.mission : null; }

  missionInfo() {
    if (this.challenge?.call) return { code: this.challenge.call.id + ' · CALL DESK', title: this.challenge.call.title };
    if (this.campaign) { const m = this.campaign.mission; return { code: m.code, title: m.title }; }
    if (this.challenge) return { code: 'NIGHT SHIFT', title: `Ticket INC-${String(this.challenge.ch.seed).slice(-6)}` };
    return null;
  }

  showBriefingAgain() { const m = this.mission(); if (m) S.briefing(this, m, () => this.afterMenu()); }

  // ---------------------------------------------------------------- evaluation
  evaluate(source = 'action') {
    // Player actions refresh the monitored flows at once, so the services panel agrees with the checklist
    // instead of lagging up to one 5 s flow tick behind it. This is the game looking: no device notices.
    if (source !== 'tick' && this.eng && this.mode !== 'title') { this.eng.evaluateFlows({ record: false }); this.hud.setServices(this.eng); }
    if (this.campaign) {
      const before = this.coach.current();
      const ev = this.evalCampaign(source);
      this.coach.update();
      this.hud.setCoach(this.coach);
      // Timers and editor saves can advance the coach without a terminal submission.
      if (source !== 'command' && this.term.ov && this.coach.current() !== before) this.term.renderSide();
      return ev;
    }
    if (this.challenge) return this.evalChallenge(source);
    return null;
  }

  evalCampaign(source) {
    const camp = this.campaign;
    if (!camp || camp.done || camp.st.phase === 'complete') return null;
    this.toll.note(districtStates(this.eng.s));
    const ev = camp.evaluate(source);
    for (const g of ev.goals || []) {
      if (!g.ok || this.goalsMet.has(g.label)) continue;
      this.goalsMet.add(g.label);
      this.telemetry.log('goal', { mission: camp.mission.id, goal: g.label });
    }
    if (camp.st.phase === 'after' && ev.status === 'open') ev.status = 'after';
    if (camp.st.phase === 'armed') ev.status = 'armed';
    this.lastEval = { ...this.lastEval, ...ev, goals: ev.goals?.length ? ev.goals : this.lastEval?.goals || [], evidence: ev.evidence || this.lastEval?.evidence || [] };
    if (ev.status === 'armed' || ev.status === 'cleared') { this.lastEval.status = 'armed'; }
    this.hud.setMission(camp.mission, this.lastEval);
    if (ev.status === 'cleared') {
      this.hud.flash('SERVICE RESTORED', camp.mission.title, 'Stay alert: the night is not over.');
      this.hud.say(ev.radio || camp.mission.radioWin);
      this.sound.ok();
    }
    if (ev.status === 'won') this.onMissionWon(ev);
    return ev;
  }

  onMissionWon(ev) {
    const m = this.campaign.mission;
    const r = ev.result;
    // A report can be reopened after the city has moved on. Measure
    // the isolated copies here, while the repaired state is available.
    if (this.courseOn) {
      try { r.rehearsal = rehearse(this.eng,m.id); }
      catch (error) { console.warn('Optional rehearsal unavailable',m.id,error); }
    }
    recordMission(this.progress, m, r);
    this.saveProgress();
    this.telemetry.log('mission-win', { id: m.id, mode: this.mode, sec: r.simSeconds, hints: r.hints, changes: r.changes });
    this.world.sync(this.eng, this.view());
    this.save();
    this.showPayoff(m, r.simSeconds, () => S.debrief(this, m, ev, {
      last: this.mode === 'campaign' && this.campaign.st.index === MISSIONS.length - 1,
      next: this.mode === 'campaign' ? null : this.homeLabel(),
      onNext: () => { if (this.mode === 'campaign') this.advanceCampaign(); else this.goHome(); },
      onReplay: () => this.replayMission(MISSIONS.indexOf(m)),
    }));
  }

  /**
   * Every win: the console closes, you stand where the result can be seen, and what works again lights up. Then the
   * report. Any key, click or tap goes straight to the report. Nothing depends on this sequence: the result is
   * recorded and saved before it starts, and leaving the shift cancels it.
   */
  async showPayoff(mission, seconds, report) {
    const scene = (this.scene = new Scene());
    this.sound.win();
    const now = districtStates(this.eng.s);
    const p = payoff({ worst: this.toll.worst, now, flows: this.eng.s.flows, mission, seconds });
    const hold = (this.world.hold = new Set(p.back));
    await scene.wait(1300); // time to read the answer that proved it
    // whoever is typing in a file, in the menu or reading the manual finishes that first
    while ((this.editorOpen || this.exam || this.fieldDesk || this.overlayKind === 'menu') && !scene.cancelled) await scene.wait(400);
    if (scene.cancelled) return;
    this.closeOverlay();
    this.overlayKind = 'scene';
    this.world.controls.enabled = false;
    document.exitPointerLock?.();
    this.hud.quiet(true);
    scene.skippableAt = performance.now() + 700; // the key that proved the fix must not skip what it did
    await this.wipe(scene, () => this.desk ? this.world.showCity(this.audible()) : this.world.face(p.view));
    await scene.wait(450);
    for (const id of p.back) { hold.delete(id); this.sound.district(id); this.sound.setCity(this.audible()); await scene.wait(480); }
    if (scene.cancelled) return;
    if (!scene.skipped) this.hud.flash(`SERVICE RESTORED · ${S.clockText(this.eng.s.t)}`, p.title, p.detail, 0, this.touch ? 'Tap for the report' : 'Press any key for the report');
    await scene.wait(4200);
    if (scene.cancelled) return;
    this.endScene();
    this.overlayKind = null;
    this.world.controls.enabled = false;
    this.sound.stamp();
    report();
  }

  /** What the city sounds like: districts the sequence has not reached yet are still silent. */
  audible() {
    const states = districtStates(this.eng.s);
    for (const id of this.world.hold || []) states[id] = 'down';
    return states;
  }

  endScene() {
    if (!this.scene) return;
    this.scene.cancel();
    this.scene = null;
    this.world.hold = null;
    this.hud.quiet(false);
    this.hud.hideLower();
    if (this.overlayKind === 'scene') this.overlayKind = null;
  }

  skipScene() { if (this.scene && performance.now() > (this.scene.skippableAt ?? Infinity)) this.scene.skip(); }

  /** The two strokes sweep across the view; `swap` runs while it is covered. With reduced motion it is a plain cut. */
  async wipe(scene, swap) {
    if (this.calm || scene.skipped) { swap(); return; }
    this.wipeEl ||= document.getElementById('ui').appendChild(h('div', { id: 'wipe', 'aria-hidden': 'true' }, h('i')));
    const el = this.wipeEl;
    this.sound.swish();
    el.className = 'in';
    await scene.wait(330);
    swap();
    el.className = 'in out';
    setTimeout(() => { if (el.className === 'in out') el.className = ''; }, 420);
  }

  advanceCampaign() {
    const camp = this.campaign;
    if (camp.st.index + 1 >= MISSIONS.length) {
      camp.st.done = true;
      this.save();
      S.shiftComplete(this, camp.st.results);
      return;
    }
    this.hud.say(camp.mission.radioWin);
    this.beginMission(camp.st.index + 1);
  }

  evalChallenge(source) {
    const run = this.challenge;
    const ev = run.evaluate(source);
    const h0 = ev.health || healthReport(this.eng);
    const goals = h0.flows.map(f => ({ label: f.label, ok: f.ok }));
    if (h0.storm) goals.unshift({ label: 'No switching loop', ok: false });
    this.toll.note(districtStates(this.eng.s));
    if (run.call) return showCallStatus(this, ev, h0, goals);
    this.lastEval = { status: ev.status, goals, evidence: run.evidence(), constraints: [] };
    this.hud.setMission({ code: `NIGHT SHIFT · ${run.hints ? 'WITH HINTS' : 'UNGUIDED'}`, title: `INC-${String(run.ch.seed).slice(-6)}`, task: run.ch.ticket.join(' ') }, this.lastEval);
    if (ev.status === 'won' && !run.reported) {
      run.reported = true;
      recordChallenge(this.progress, ev.result);
      this.saveProgress();
      this.telemetry.log('challenge-win', { seed: run.ch.seed, sec: ev.result.simSeconds, hints: ev.result.hints });
      this.showPayoff(null, ev.result.simSeconds, () => S.challengeDone(this, ev));
    }
    return ev;
  }

  hintsAllowed() { return !!(this.campaign || this.challenge); }

  currentHint() {
    if (this.challenge?.call) return this.challenge.help();
    if (this.challenge) { // one for each fault; after that they would only come round again
      const { methodHints:hints, ch } = this.challenge;
      return { next: hints < ch.faults.length ? hints + 1 : null, label: hints ? 'Show another hint' : 'Show a hint (the ticket then no longer counts as unguided)', text: this.challengeHint || '' };
    }
    const m = this.campaign.mission;
    const used = this.campaign.st.hints[m.id] || 0;
    return { next: used < m.hints.length ? used + 1 : null, label: `Reveal hint ${used + 1}/${m.hints.length} (−60 rep)`, text: used ? m.hints.slice(0, used).map((x, i) => `${i + 1}. ${x}`).join('\n\n') : '' };
  }

  useHint() {
    if (!this.currentHint().next) return; // all shown
    this.dirty = true;
    if (this.challenge?.call) {
      this.challenge.requestHelp();
      this.telemetry.log('hint', { mode: 'callout', id: this.challenge.call.id });
      this.evaluate('tick');
      return;
    }
    if (this.challenge) { this.challengeHint = [this.challengeHint, this.challenge.hint()].filter(Boolean).join('\n\n'); this.telemetry.log('hint', { mode: 'challenge' }); this.evaluate('tick'); return; }
    const r = this.campaign.useHint();
    this.telemetry.log('hint', { mission: this.campaign.mission.id, tier: r.tier });
  }

  /** Something was done here: a shift has to be stored soon, a ticket or a replay is not left without a question. */
  touchedNetwork() { this.dirty = true; this.worked = true; }

  // ---------------------------------------------------------------- actions (all mutate the engine)
  runCommand(devId, sess, line) {
    const eng = this.eng;
    this.campaign?.markBefore();
    this.challenge?.markBefore();
    let r;
    const before = eng.s.changeSeq;
    try { r = execute(eng, sess, line); } catch (e) { console.error(e); r = { lines: [`% internal simulator error: ${e.message}`] }; }
    const last = eng.s.events[eng.s.events.length - 1];
    const told = last?.type === 'command' ? last : {};
    this.telemetry.command(devId, line, { unknown: !!told.unknown, unsimulated: !!told.unsimulated, changed: eng.s.changeSeq > before });
    const tips = this.coach.onCommand(devId, line, r);
    if (tips.length) r = { ...r, lines: [...(r.lines || []), ...tips.map(t => ({ ...t, coach: true }))] };
    if (r.trace || r.frames) {
      const prior = this.captures[devId];
      const cmd = line.trim();
      const previous = this.courseOn && this.trainerNotes && prior?.cmd===cmd ? walkFindings(prior) : null;
      this.captures[devId] = { cmd, probe: r.trace || null, frames: r.frames || null, previous };
      if (r.trace && !this.desk) this.world.playProbe(eng, r.trace);
    }
    this.sound.key();
    this.evaluate('command');
    this.world.sync(eng, this.view());
    if (line.trim()) this.touchedNetwork();
    return r;
  }

  saveFile(dev, path, text) {
    this.campaign?.markBefore();
    cliSave(this.eng, dev, path, text);
    this.telemetry.log('edit', { dev, path });
    this.evaluate('action');
    this.touchedNetwork();
  }

  patch(a, b) {
    const r = patchConnect(this.eng, a, b);
    this.telemetry.log('patch', { a, b, ok: r.ok });
    if (r.ok) { this.sound.use(); this.evaluate('action'); this.world.sync(this.eng, this.view()); this.touchedNetwork(); } else this.sound.deny();
    this.coach.onPatch(r);
    return r;
  }

  unpatch(a) {
    const r = patchDisconnect(this.eng, a);
    this.telemetry.log('unpatch', { a, ok: r.ok });
    if (r.ok) { this.evaluate('action'); this.world.sync(this.eng, this.view()); this.touchedNetwork(); }
    return r;
  }

  unplugRogue() {
    const s = this.eng.s;
    delete s.links.rogue;
    delete s.links.rogue2;
    this.eng.reindex();
    this.eng.mutated('unplugged the unknown travel router from the lobby jack');
    this.telemetry.log('unplug-rogue');
    this.evaluate('action');
    this.world.sync(this.eng, this.view());
    this.touchedNetwork();
  }

  testCall() {
    this.eng.evaluateFlows();
    const v = this.eng.s.flowState.voice;
    const m = v?.metric;
    const r = m ? { ok: m.mos > 1, mos: m.mos, loss: m.loss, jitter: m.jitter } : { ok: false };
    this.eng.event({ type: 'voip-test', host: 'VOIP-PHONE', mos: r.mos || 0, ok: r.ok && r.mos >= 4 });
    this.evaluate('action');
    return r;
  }

  openEditor(spec, onDone) {
    openEditor(this, spec, onDone);
  }

  focusTerminal() { if (this.term.ov && !this.touch) this.term.input?.focus(); }

  // ---------------------------------------------------------------- overlays & interaction
  /** What a cable is and where it goes, for the aim prompt (pseudo-station for the HUD). */
  describeCable(info) {
    const s = this.eng.s;
    const lab = id => PATCH_PANEL.find(p => p.id === id)?.label || id;
    if (info.kind === 'run') {
      const cord = s.patch.cords.find(c => c.includes(info.panel));
      const other = cord && cord.find(x => x !== info.panel);
      return { type: 'cable-patch', label: `CABLE · ${info.dev} ${info.port} → PATCH PANEL ${info.panel}`, sub: `Permanent cable, wired behind the panel. Front of ${info.panel}: ${other ? `patch cord to ${other} (${lab(other)})` : 'EMPTY, no patch cord'}.` };
    }
    const l = s.links[info.link];
    if (!l) return null;
    const ls = this.eng.linkStatus(l.id);
    const state = ls.up ? `link up · ${ls.speed}${ls.speed === 'wifi' ? '' : ' Mb/s'}${ls.mismatch ? ' · DUPLEX MISMATCH' : ` ${ls.duplexA}-duplex`}` : `NO LINK (${ls.reason || 'down'})`;
    if (info.kind === 'cord') return { type: 'cable-patch', label: `PATCH CORD · ${l.label.replace('↔', ' to ')}`, sub: `${l.a.dev} ${l.a.port} to ${l.b.dev} ${l.b.port} · ${state}` };
    return { type: 'cable', label: `CABLE · ${l.a.dev} ${l.a.port} to ${l.b.dev} ${l.b.port}`, sub: `${state}. A permanent cable: you work on it from the switch ports at either end.` };
  }

  interact() {
    if (this.mode === 'title' || this.overlayKind) return;
    const p = this.pick;
    if (!p) { this.sound.deny(); return; }
    if (p.cable) {
      const d = this.describeCable(p.cable);
      if (d?.type === 'cable-patch') { this.sound.use(); this.openStation(STATIONS.find(s => s.id === 'PATCH')); }
      else if (d) this.hud.say(`${d.label}: ${d.sub}`, 'CABLE', 7000);
      return;
    }
    const st = STATIONS.find(s => s.id === p.station);
    if (!st) { const no = CLOSED[p.station]; if (no) { this.hud.say(`${no.label}: ${no.sub}`, 'SYSTEM', 6000); this.sound.deny(); } return; }
    if (st.dev && this.eng.s.devices[st.dev]?.powered === false) { this.hud.say(`${st.label} has no power yet.`, 'SYSTEM', 4000); this.sound.deny(); return; }
    this.sound.use();
    this.telemetry.log('station', { id: st.id });
    this.openStation(st);
  }

  openStation(st) {
    document.exitPointerLock?.();
    this.world.controls.enabled = false;
    this.coach.noteOpen(st.type === 'map' ? 'map' : st.id);
    if (st.type === 'console') {
      this.overlayKind = 'term';
      if (['CORE-SRV', 'CLINIC-APP', 'CCTV-NVR'].includes(st.dev)) this.kvm = st.dev;
      this.term.open(st);
    } else if (st.type === 'patch') { this.overlayKind = 'patch'; this.patchWin.open(); }
    else if (st.type === 'map') {
      this.overlayKind = 'map';
      if (st.id === 'WALL') this.mapWin.wall();
      else this.mapWin.open();
    }
    else if (st.type === 'phone') { this.overlayKind = 'dialog'; S.phoneDialog(this); }
    else if (st.type === 'cctv') { this.overlayKind = 'dialog'; S.cctvDialog(this); }
    else if (st.type === 'rogue') { this.overlayKind = 'dialog'; S.rogueDialog(this); }
  }

  openMap() {
    if (this.mode === 'title' || this.overlayKind) return;
    document.exitPointerLock?.();
    this.world.controls.enabled = false;
    this.overlayKind = 'map';
    this.mapWin.open('topology');
    this.coach.noteOpen('map');
  }

  closeOverlay() {
    if (this.editorOpen) return;
    const fromDesk = this.desk && this.overlayKind && this.world.returnToStep;
    document.querySelector('#ui > .packet-tutor')?.remove();
    this.term.close();
    this.patchWin.close();
    this.mapWin.close();
    for (const card of document.querySelectorAll('#ui > .overlay.station')) card.remove(); // phone, camera wall, unknown device
    this.overlayKind = null;
    if (this.mode !== 'title') this.world.controls.enabled = true;
    if (fromDesk) {
      this.world.returnToStep = false;
      this.hud.coachEl.querySelector('.dk-jump')?.focus();
    }
  }

  afterMenu() {
    this.overlayKind = null;
    if (this.mode === 'title') { if (!this.titleEl) this.showTitle(); return; }
    this.world.controls.enabled = true;
  }

  openGuide() { this.prepMenu(); S.guide(this); }
  openMenu() { if (this.mode === 'title') return; this.prepMenu(); S.pauseMenu(this); }
  openSkills() { this.prepMenu(); S.skills(this); }
  openSettings() { this.prepMenu(); S.settingsCard(this); }
  openAbout() { this.prepMenu(); S.about(this); }
  openMissionSelect() { this.hideTitle(); S.missionSelect(this); }

  // ---------------------------------------------------------------- apprenticeship (2D bench, no 3D play)
  lessonSaves() { return this.store.load(LESSON_KEY, {}); }

  lessonLabel(id) {
    const sv = this.lessonSaves()[id];
    const L = lessonById(id);
    if (!sv || !L) return null;
    if (sv.i >= L.steps.length) return 'completed · play again';
    return `continue: step ${sv.i + 1} of ${L.steps.length}`;
  }

  openLesson(id = LESSONS[0].id, { restart = false, startAt = null, transferFault = null, briefing = false } = {}) {
    const L = lessonById(id);
    if (!L) return;
    if (briefing) {
      this.save();
      this.lessonReturn = { mode: this.mode };
    }
    const saved = this.lessonSaves()[id];
    const resume = !restart && saved && saved.i < L.steps.length ? saved : null;
    this.hideTitle();
    this.sound.setBed(0);
    this.mode = 'lesson';
    this.hud.show(false);
    this.world.controls.enabled = false;
    document.exitPointerLock?.();
    this.telemetry.log('lesson-open', { lesson: id, resume: !!resume });
    this.store.claim('lesson');
    this.bench = new BenchScreen(this, L, { resume, startAt, transferFault,
      previous:priorCase(saved,this.progress.lessons?.[id]) });
    if (this.courseOn && startAt==='transfer') this.bench.keep();
  }

  saveLesson(id, st) {
    if (!this.store.owns('lesson')) return; // it went on in another tab: see comeBack
    const all = this.lessonSaves();
    const { snapshot, ...rest } = st;
    all[id] = { ...rest, snapshot };
    this.keep(LESSON_KEY, all);
    this.saveProgress();
  }

  recordLesson(id, summary) {
    this.progress.lessons ||= {};
    if (!this.progress.lessons[id]) this.telemetry.log('lesson-complete', { lesson: id, ...summary });
    this.progress.lessons[id] = lessonRecord(this.progress.lessons[id], summary);
    this.saveProgress();
    return this.progress.lessons[id];
  }

  leaveLesson() {
    this.bench = null;
    if (this.lessonReturn) {
      this.mode = this.lessonReturn.mode;
      this.lessonReturn = null;
      this.hud.show(true);
      this.sound.setBed(1);
      this.comeBack();
      return;
    }
    this.goHome();
  }
  openChallengeSetup(topic) { this.hideTitle(); S.challengeSetup(this,topic); }

  /** Leave the underlying title, briefing, course or menu exactly where it was. */
  openPracticeSet(topic) { trainingRoute(this, topic); }
  openCallDesk() { callDesk(this); }

  openField(id) {
    if (!this.courseOn || this.fieldDesk || this.exam?.view.running) return;
    document.exitPointerLock?.();
    this.world.controls.enabled = false;
    this.sound.setBed(0);
    const room = this.mode === 'title' && !this.exam && !document.querySelector('#ui > .overlay');
    this.fieldDesk = new FieldDesk({
      store: this.store, course: !this.exam, room,
      exitText: this.exam ? 'Back to course' : this.mode === 'title' ? 'Leave desk' : 'Back to shift',
      exit: (view, args) => {
        this.fieldDesk = null;
        if (room && view === 'sets') return this.openPracticeSet(args?.topic);
        if (room && view === 'ticket') {
          this.back = { field:'plan-' + args.topic };
          return this.openChallengeSetup(args.topic);
        }
        if (room && view === 'district') {
          this.back = { field: args.plan ? 'plan-' + args.plan : args.origin ? args : 'route-' + (args.stage + 1) };
          if (lessonById(args.id)) return this.openLesson(args.id, { startAt: args.startAt });
          return this.replayMission(MISSIONS.findIndex(m => m.id === args.id));
        }
        if (view) return this.openExam(view, args, args?.backTo || args?.plan);
        if (this.exam) return;
        this.sound.setBed(this.mode === 'title' ? 0.55 : 1);
        if (this.mode === 'title' && !document.querySelector('#ui > .overlay')) this.showTitle();
        this.comeBack();
      },
    }, id);
  }

  // ---------------------------------------------------------------- the exam course (a screen of its own)
  /** Open the course at a page. It lies over the title or over a paused incident, and leaving it goes back there. */
  openExam(view, args, plan) {
    if (!this.courseOn || this.exam) return;
    document.exitPointerLock?.();
    this.world.controls.enabled = false;
    this.hideTitle();
    this.sound.setBed(0);
    this.telemetry.log('exam-open', { from: this.mode, view: view || 'record' });
    this.exam = new ExamScreen(this.examHost(), { view, args });
    this.exam.plan = plan;
  }

  /** The course on the title screen: what is held and what has come back. Null where the course is left out. */
  courseInfo() {
    if (!this.courseOn) return null;
    const now = Date.now();
    const st = openRecord(this.store.load(EXAM_KEY), bank, now);
    return { all: standing(st, bank, now), waiting: dueList(st, bank, now).length + missedList(st, bank, now).length, started: Object.keys(st.items).length + Object.keys(st.read).length > 0, paper: !!st.running };
  }

  /** What the course may know about the game around it. */
  examHost() {
    const app = this;
    const free = () => this.mode === 'title'; // nobody is taken out of an incident to play another one
    return {
      load: () => this.store.load(EXAM_KEY),
      save: st => this.keep(EXAM_KEY, st),
      log: (type, data) => this.telemetry.log(type, data),
      exit: () => this.leaveExam(),
      play: id => this.playFromCourse(id),
      field: id => this.openField(id),
      incident: id => {
        const name = partName(id);
        return name && { name, go: free() && partAction(id) };
      },
      get tickets() { return app.progress.challenges.filter(c => c.unguided).length; },
      touch: this.touch, calm: this.calm,
    };
  }

  leaveExam() {
    const plan = this.exam?.plan;
    this.exam = null;
    this.saveProgress();
    if (this.mode === 'title') this.showTitle();
    if (plan?.practiceSet) return this.openPracticeSet(plan.practiceSet);
    if (plan) return this.openField(plan.origin ? plan : 'plan-' + plan);
    if (this.mode === 'title') return;
    this.sound.setBed(1);
    if (!document.querySelector('#ui > .overlay')) this.afterMenu();
    this.comeBack();
  }

  /** An incident, the lesson or a ticket, opened from a page of the course. Afterwards that page is open again. */
  playFromCourse(id) {
    const page = { ...this.exam.at, plan:this.exam.plan };
    this.exam.dispose();
    this.exam = null;
    this.back = page;
    this.mode = 'title';
    if (lessonById(id)) this.openLesson(id);
    else if (id === 'shift') this.openChallengeSetup();
    else this.replayMission(MISSIONS.findIndex(m => m.id === id));
  }

  prepMenu() {
    document.exitPointerLock?.();
    this.closeOverlay();
    this.overlayKind = 'menu';
    this.world.controls.enabled = false;
  }

  travelTo(id) {
    if (this.desk) return this.world.travel(id);
    const st = STATIONS.find(s => s.id === id);
    if (!st) return;
    const c = this.world.controls;
    const to = this.world.standAt(st);
    if (!this.calm && Math.hypot(to[0] - c.pos.x, to[1] - c.pos.z) < 7) c.flyTo(...to);
    else this.wipe(new Scene(), () => c.teleport(...to)); // no flying through walls
  }

  toggleWarp() { this.warp = !this.warp; this.hud.setWarp(this.warp); }

  view() {
    const consoles = {};
    for (const [k, c] of Object.entries(this.consoles)) consoles[k] = c.lines.slice(-16).flatMap(l => (l.t === 'cmd' ? [`${l.prompt} ${l.text}`] : l.t === 'note' ? [] : String(l.text).split('\n'))).slice(-14);
    const m = this.missionInfo();
    return { consoles, kvm: this.kvm, mission: m ? { title: m.title, code: m.code, goals: this.lastEval?.goals || [], evidence: this.lastEval?.status === 'verify' ? this.lastEval.evidence : [] } : null };
  }

  // ---------------------------------------------------------------- input
  bindInput() {
    const dom = this.desk ? this.world.backdrop : this.world.ctx.renderer.domElement;
    addEventListener('click', () => this.sound.ensure(), { once: true, capture: true }); // wherever the first click lands, the room begins to hum
    dom.addEventListener('click', () => {
      this.sound.ensure();
      if (this.overlayKind === 'scene') { this.skipScene(); return; }
      if (this.desk) return;
      if (this.mode !== 'title' && this.mode !== 'lesson' && !this.overlayKind && !this.touch && document.pointerLockElement !== dom) dom.requestPointerLock?.();
      else if (document.pointerLockElement === dom) this.interact();
    });
    addEventListener('keydown', e => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (this.mode === 'lesson' || this.exam || this.fieldDesk) return; // those screens handle their own keys
      this.sound.ensure();
      if (this.overlayKind === 'scene') { if (!e.repeat) this.skipScene(); return; }
      // Escape inside a card is handled by the card. This is for when the focus has fallen back to the page.
      const cards = document.querySelectorAll('#ui > .overlay');
      const modal = cards[cards.length - 1];
      if (e.code === 'Escape') {
        if (modal?.closeByUser) { e.preventDefault(); modal.closeByUser(); return; }
        if (this.overlayKind && this.overlayKind !== 'menu') { e.preventDefault(); this.closeOverlay(); return; }
        if (!this.overlayKind && !modal && this.mode !== 'title') {
          e.preventDefault();
          if (this.desk && this.world.selection) this.world.closeTrace();
          else this.openMenu();
        }
        return;
      }
      if (this.mode === 'title' || this.overlayKind || modal) return;
      if (e.target instanceof HTMLButtonElement && (e.code === 'Enter' || e.code === 'Space')) return; // the button with the focus does what it says
      if (this.desk && e.code === 'KeyE' && e.target.dataset?.station) { e.preventDefault(); this.world.enter(e.target.dataset.station); }
      else if (e.code === 'KeyE' || e.code === 'Enter') { e.preventDefault(); this.interact(); }
      else if (e.code === 'KeyM') { e.preventDefault(); this.openMap(); }
      else if (e.code === 'KeyH') { e.preventDefault(); this.openGuide(); }
      else if (e.code === 'KeyT') { e.preventDefault(); this.toggleWarp(); }
    });
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === dom; });
    addEventListener('visibilitychange', () => { this.sound.sleep(document.hidden); this.telemetry.log(document.hidden ? 'hide' : 'show'); if (document.hidden) this.saveAll(); else this.comeBack(); });
    addEventListener('focus', () => this.comeBack());
    addEventListener('pagehide', () => this.saveAll());
    addEventListener('storage', e => this.onOtherTab(e.key, e.newValue));
    addEventListener('pageshow', e => { // the back button: the page was asleep, and nobody told it what other tabs have stored
      if (!e.persisted) return;
      if (this.kept && !this.store.load(PROGRESS_KEY)) { this.startAgain(); return; }
      for (const key of [PROGRESS_KEY, TELEMETRY_KEY, SETTINGS_KEY, EXAM_KEY]) if (this.store.load(key)) this.onOtherTab(key, 'newer');
      this.comeBack();
    });
  }

  touchControls() {
    const wrap = h('div', { id: 'touch' });
    const knob = h('div', { class: 'knob' });
    const stick = h('div', { class: 'stick' }, knob);
    const use = h('button', { class: 'use', onclick: () => this.interact() }, 'USE');
    wrap.append(stick, h('div', { class: 'tbtns' }, use)); // map, manual and menu are in the toolbar
    this.hud.root.append(wrap); // part of the instruments: gone on the title screen, in a lesson and while the city is the message
    let sid = null;
    const move = e => {
      const r = stick.getBoundingClientRect();
      let x = e.clientX - (r.left + r.width / 2);
      let y = e.clientY - (r.top + r.height / 2);
      const m = Math.hypot(x, y);
      if (m > 46) { x = (x / m) * 46; y = (y / m) * 46; }
      this.world.controls.stick = { x: x / 46, y: y / 46 };
      knob.style.transform = `translate(${x}px,${y}px)`;
    };
    stick.addEventListener('pointerdown', e => { sid = e.pointerId; stick.setPointerCapture(e.pointerId); move(e); });
    stick.addEventListener('pointermove', e => { if (e.pointerId === sid) move(e); });
    const end = e => { if (e.pointerId !== sid) return; sid = null; this.world.controls.stick = { x: 0, y: 0 }; knob.style.transform = ''; };
    stick.addEventListener('pointerup', end);
    stick.addEventListener('pointercancel', end);
    const dom = this.world.ctx.renderer.domElement;
    let lid = null;
    let lx = 0;
    let ly = 0;
    dom.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch' || this.overlayKind || this.mode === 'title') return; lid = e.pointerId; lx = e.clientX; ly = e.clientY; });
    dom.addEventListener('pointermove', e => { if (e.pointerId !== lid || !this.world.controls.enabled) return; this.world.controls.look((e.clientX - lx) * 1.6, (e.clientY - ly) * 1.6); lx = e.clientX; ly = e.clientY; });
    dom.addEventListener('pointerup', e => { if (e.pointerId === lid) lid = null; });
  }

  // ---------------------------------------------------------------- loop
  loop(now) {
    // Re-armed first: one bad frame must not end the shift. The error still reaches the console (and the tests).
    requestAnimationFrame(t => this.loop(t));
    try { this.tick(now); } catch (e) {
      const msg = String(e?.message || e);
      if (this.frameErrors?.has(msg)) return;
      (this.frameErrors ||= new Set()).add(msg);
      setTimeout(() => { throw e; });
    }
  }

  tick(now) {
    const ms = now - this.last;
    const dt = Math.min(0.05, ms / 1000);
    this.last = now;
    const away = this.mode === 'lesson' || !!this.exam || !!this.fieldDesk;
    const card = !!document.querySelector('#ui > .overlay');
    const covered = (!!this.overlayKind && this.overlayKind !== 'scene') || card;
    // The shift stands still behind the menu, and while a work order or a report is being read. Behind a console it goes on.
    this.still = this.overlayKind === 'menu' || (card && (!this.overlayKind || !!document.querySelector('#ui > .duty-example, #ui > .packet-tutor')));
    if (away) { /* nothing moves */ } else if (this.mode === 'title') { if (!this.desk) this.attract(now / 1000); }
    else this.play(dt, covered, now);
    if (this.desk) return;
    // The lesson and the course hide the whole view, so nothing is drawn. Behind a window the view is a backdrop:
    // 20 frames per second are plenty.
    const draw = !away && !(covered && now - (this.drawnAt || 0) < 48);
    this.world.frame(dt, { seen: !covered && !away, draw });
    if (!draw) return;
    if (!covered) this.world.pace(Math.min(now - this.drawnAt, 500)); // after a pause the first gap says nothing, and one does no harm
    this.drawnAt = now;
  }

  play(dt, covered, now) {
    if (!this.desk && !covered && !this.scene) this.world.easeFov(72, dt);
    if (!this.still) this.eng.advance(dt * (this.warp && !this.scene ? 8 : 1));
    this.acc.sync += dt;
    this.acc.eval += dt;
    this.acc.save += dt;
    if (this.acc.eval >= 1) {
      this.acc.eval = 0;
      const t = this.campaign?.tick();
      if (t) {
        if (t.radio) { this.hud.say(t.radio); this.sound.alarm(); }
        if (t.status === 'won') this.onMissionWon(t);
        else this.evaluate('tick');
      } else this.evaluate('tick');
    }
    if (this.acc.sync >= 0.5) {
      this.acc.sync = 0;
      this.world.sync(this.eng, this.view());
      this.hud.setServices(this.eng);
      const w = wallClock(this.eng.s.t);
      const rep = this.campaign ? this.campaign.reputation : 0;
      this.hud.setClock(`${String(w.hh).padStart(2, '0')}:${String(w.mm).padStart(2, '0')}:${String(w.ss).padStart(2, '0')}`, rep);
      this.sound.setStress(this.world.stormLinks.size ? 1 : (this.world.alarmTarget || 0));
      this.sound.setCity(this.audible());
      if (this.overlayKind === 'patch') this.patchWin.render();
      if (this.overlayKind === 'map') this.mapWin.refresh();
    }
    if (this.acc.save >= 5) {
      this.acc.save = 0;
      this.telemetry.alive();
      if (this.dirty) { this.dirty = false; this.save(); this.saveProgress(); }
    }
    if (this.desk) return;
    this.hud.setLookHint(!this.touch && !this.locked && !covered && this.world.controls.enabled);
    this.coach.track(this.world.controls);
    if (!this.overlayKind && this.world.controls.enabled) {
      if (now - (this.pickedAt || 0) > 60) { this.pickedAt = now; this.pick = this.world.pick(); } // raycasts: 16 per second
      if (this.pick?.cable) this.hud.setPrompt(this.describeCable(this.pick.cable), null);
      else {
        const st = this.pick && (STATIONS.find(s => s.id === this.pick.station) || CLOSED[this.pick.station]);
        const ok = st && (!st.dev || this.eng.s.devices[st.dev]?.powered !== false);
        this.hud.setPrompt(ok ? st : null, ok ? this.world.screenRect(this.pick.object) : null);
      }
    } else this.hud.setPrompt(null);
    const step = this.coach.active && !covered && !this.scene ? this.coach.current() : null;
    const target = step?.where && this.pick?.station !== step.where ? this.world.projectStation(step.where) : null;
    this.hud.setWaypoint(target ? { ...target, label: STATIONS.find(s => s.id === step.where)?.label || step.where } : null);
  }

  /**
   * Title screen: standing at the window. A returning player sees the city as they left it. A new player sees what
   * the job is: the line is cut and the city is dark, then district by district it comes back.
   */
  attract(t) {
    this.world.stand(t);
    if (Math.floor(t * 2) === this.attractTick) return;
    const first = this.attractTick === null;
    this.attractTick = Math.floor(t * 2);
    this.eng.advance(0.5);
    this.world.sync(this.eng, {});
    if (first) this.titleT0 = t;
    const k = this.calm ? 12 : (t - this.titleT0) % 44;
    const order = ['clinic', 'ward', 'public', 'data', 'security', 'voice', 'branch'];
    const states = this.titleCity || Object.fromEntries(DISTRICT_IDS.map(id => [id, k > 3 + order.indexOf(id) * 2.8 && k < 38 ? 'ok' : 'down']));
    this.world.city.setDistricts(states);
    if (first && this.titleCity) this.world.city.settle();
    this.titleEl?.querySelector('.logo')?.style.setProperty('--lit', cityGlow(states).toFixed(3));
    this.sound.setCity(states);
  }

  // ---------------------------------------------------------------- test API (used by browser tests)
  testApi() {
    const app = this;
    return {
      app,
      get eng() { return app.eng; },
      missionCount: MISSIONS.length,
      mode: () => app.mode,
      cam: (x, z, yaw, pitch = -0.05) => app.world.controls.teleport?.(x, z, yaw, pitch),
      travel: id => app.desk ? app.world.travel(id) : app.world.controls.teleport(...app.world.standAt(STATIONS.find(s => s.id === id))),
      run: (dev, line) => { const c = (app.consoles[dev] ||= { lines: [], hist: [] }); c.sess ||= createSession(app.eng, dev); return app.runCommand(dev, c.sess, line).lines.map(l => (typeof l === 'string' ? l : `[note] ${l.text}`)); },
      open: id => app.openStation(STATIONS.find(s => s.id === id)),
      status: () => ({ mode: app.mode, mission: app.campaign?.mission?.id, phase: app.campaign?.st.phase, eval: app.lastEval?.status, results: app.campaign?.st.results.length }),
      places: PLACES,
      exam: () => app.exam || null,
      lesson: () => app.bench?.run || null,
      bench: () => app.bench || null,
    };
  }
}
