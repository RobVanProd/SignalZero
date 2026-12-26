// Procedural audio (no files). Three layers: the room (air, fans that rise with load), the city (one voice per
// district, see score.js: an outage is a missing note), and the short sounds of hands on equipment.
import { cityChord, pitch, SIGNATURE } from './score.js';
import { DISTRICTS } from '../brand/halden.js';

export class Sound {
  constructor() { this.ctx = null; this.volume = 0.6; this.stress = 0; this.bedLevel = 1; this.states = null; }

  /** Browsers let nothing sound before the first gesture. Whatever was asked for until then would sound all at once at that moment. */
  get heard() { return !!this.ctx || navigator.userActivation?.hasBeenActive !== false; }

  /** Create the audio graph on the first user gesture. */
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended' && !this.asleep) this.playback(true);
      return this.ctx;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      const ctx = (this.ctx = new AC());
      const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
      this.master = gain(this.volume, ctx.destination);
      this.bed = gain(0, this.master); // room and city fade together (silent in the lesson)
      // brown noise through a low-pass: air handling and fans
      const len = ctx.sampleRate * 4;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; data[i] = last * 3.2; }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      this.fanFilter = ctx.createBiquadFilter();
      this.fanFilter.type = 'lowpass';
      this.fanFilter.frequency.value = 420;
      this.fanGain = gain(0.075, this.bed);
      src.connect(this.fanFilter).connect(this.fanGain);
      src.start();
      // the city: each voice is two slightly detuned triangles behind one soft filter
      const soft = ctx.createBiquadFilter();
      soft.type = 'lowpass';
      soft.frequency.value = 700;
      soft.connect(this.bed);
      this.voices = {};
      for (const v of cityChord({})) {
        const g = gain(0, soft);
        const lfo = ctx.createOscillator();
        const depth = gain(0, g.gain);
        lfo.frequency.value = 0.7;
        lfo.connect(depth);
        lfo.start();
        const osc = [-3, 3].map(cents => { const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = v.freq; o.detune.value = cents; o.connect(g); o.start(); return o; });
        this.voices[v.id] = { g, depth, osc };
      }
      this.applyBed(3);
      if (this.states) this.setCity(this.states);
      return ctx;
    } catch { return null; }
  }

  setVolume(v) { this.volume = v; if (this.master) this.master.gain.value = v; }

  /** 1 in the operations room, less on the title screen, 0 in the lesson. */
  setBed(level) { if (level === this.bedLevel) return; this.bedLevel = level; this.applyBed(0.8); }
  applyBed(slow) { if (this.ctx) this.bed.gain.setTargetAtTime(this.bedLevel, this.ctx.currentTime, slow); }

  // A suspended context may wait for user activation or an audio device.
  // Avoid accumulating a pending promise for every keystroke. A new gesture
  // may still wake a context that was first asked to resume in the background.
  async playback(on) {
    const ctx = this.ctx;
    if (!ctx || ctx.state === 'closed') return;
    const active = on && !!globalThis.navigator?.userActivation?.isActive;
    if (this.pending?.on === on && (!active || this.pending.active)) return;
    const request = this.pending = { on, active };
    try {
      if (on) await ctx.resume();
      else await ctx.suspend();
    } catch (err) {
      // Firefox can reject outstanding resumes as the page navigates away.
      // An autoplay refusal can be retried on the next gesture.
      if (!['InvalidStateError','NotAllowedError'].includes(err?.name)) console.warn('Audio playback unavailable', err);
    } finally {
      if (this.pending === request) this.pending = null;
    }
  }

  /** No hum from a tab nobody is looking at. */
  sleep(on) { this.asleep = on; this.playback(!on); }

  /** 0..1: fans spin up during storms and outages, and the chord drifts out of tune. Measured: at 1 they still leave room for the signals below. */
  setStress(s) {
    if (s === this.stress && this.stressSet) return;
    this.stress = s;
    if (!this.ctx) return;
    this.stressSet = true;
    const t = this.ctx.currentTime;
    this.fanGain.gain.setTargetAtTime(0.075 + s * 0.13, t, 0.6);
    this.fanFilter.frequency.setTargetAtTime(420 + s * 1000, t, 0.6);
    const drift = s >= 1 ? 38 : 3;
    for (const v of Object.values(this.voices)) v.osc.forEach((o, i) => o.detune.setTargetAtTime(i ? drift : -drift, t, 1.2));
  }

  /** Which districts hum. */
  setCity(states) {
    const key = JSON.stringify(states);
    if (key === this.cityKey && this.ctx) return;
    this.states = states;
    if (!this.ctx) return;
    this.cityKey = key;
    const t = this.ctx.currentTime;
    for (const v of cityChord(states)) {
      const { g, depth } = this.voices[v.id];
      const a = v.level * 0.02;
      g.gain.setTargetAtTime(a, t, v.level ? 1.4 : 0.25);
      depth.gain.setTargetAtTime(v.waver ? a * 0.6 : 0, t, 0.6);
    }
  }

  tone(freq, dur = 0.08, type = 'sine', vol = 0.06, when = 0) {
    const ctx = this.heard && this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  /** A burst of filtered noise: keys, taps, cloth, air. */
  noise({ dur = 0.014, freq = 1800, type = 'highpass', vol = 0.12, when = 0, q = 0.7, to = null, decay = 6 } = {}) {
    const ctx = this.heard && this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime + when;
    const n = Math.max(64, Math.floor(ctx.sampleRate * dur));
    const b = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** decay;
    const s = ctx.createBufferSource();
    s.buffer = b;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(freq, t);
    if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = ctx.createGain();
    g.gain.value = vol;
    s.connect(f).connect(g).connect(this.master);
    s.start(t);
  }

  key() { this.noise(); }
  use() { this.noise({ freq: 900, type: 'bandpass', vol: 0.5, dur: 0.03 }); this.tone(660, 0.07, 'triangle', 0.06); }
  deny() { this.tone(180, 0.12, 'square', 0.045); }
  ok() { this.tone(pitch(24), 0.14, 'sine', 0.075); this.tone(pitch(31), 0.2, 'sine', 0.065, 0.09); }
  alarm() { this.tone(880, 0.15, 'square', 0.025); this.tone(660, 0.15, 'square', 0.025, 0.18); }
  radio() { this.tone(1400, 0.05, 'square', 0.03); this.tone(1100, 0.05, 'square', 0.03, 0.06); }

  /** The name as a sound: tap, tap, and the line closes. Heard when a shift starts and when an incident is won. */
  win() {
    for (const when of SIGNATURE.taps) this.noise({ freq: 1500, type: 'bandpass', vol: 0.75, dur: 0.045, when, q: 2.5 });
    SIGNATURE.notes.forEach((n, i) => this.tone(pitch(n), 1.5 - i * 0.2, 'triangle', 0.07 - i * 0.015, SIGNATURE.tone));
  }

  /** A district comes back: its own note, struck once, before it joins the hum. */
  district(id) {
    const f = pitch(DISTRICTS[id].note + 12);
    this.tone(f, 2.4, 'sine', 0.085);
    this.tone(f * 2, 1.1, 'sine', 0.028);
    this.tone(f * 3.01, 0.4, 'sine', 0.012);
  }

  /** The ceiling lights: a contactor, then the ballasts. */
  mains() {
    this.noise({ freq: 240, type: 'lowpass', vol: 1.3, dur: 0.09 });
    this.tone(62, 0.22, 'sine', 0.2);
    this.tone(100, 1.6, 'sawtooth', 0.012, 0.08);
  }

  swish() { this.noise({ freq: 500, to: 3200, type: 'bandpass', vol: 0.28, dur: 0.3, decay: 1.4, q: 0.9 }); }
  stamp() { this.tone(92, 0.13, 'sine', 0.26, 0.46); this.noise({ freq: 700, type: 'lowpass', vol: 0.9, dur: 0.05, when: 0.46 }); }
}
