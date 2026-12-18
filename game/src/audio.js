// WebAudio-synthesized sound for Lantern Tide. No audio files: every
// effect is a few oscillators and a noise buffer shaped by envelopes,
// so the game stays a handful of static text files with zero requests.
//
// Sounds: card slide, card slap, trick win chime, trick loss thud,
// streak bell, deal riffle, button tick, match win/loss phrases, and a
// very quiet harbor wash (filtered noise) under everything.

export class HarborAudio {
  constructor() {
    this.ctx = null;      // created lazily on the first user gesture
    this.muted = false;
    this.master = null;
    this.washGain = null;
  }

  unlock() {
    // Browsers refuse audio before a gesture; call this from click/key.
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(this.ctx.destination);
    this.startWash();
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.5;
  }

  startWash() {
    // Looping brown-ish noise through a slow-breathing lowpass = waves.
    const ctx = this.ctx;
    const len = ctx.sampleRate * 3;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    this.washGain = ctx.createGain();
    this.washGain.gain.value = 0.05;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.09;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.022;
    lfo.connect(lfoGain);
    lfoGain.connect(this.washGain.gain);
    src.connect(filter);
    filter.connect(this.washGain);
    this.washGain.connect(this.master);
    src.start();
    lfo.start();
  }

  tone(freq, { type = 'sine', dur = 0.18, gain = 0.16, slide = 0, delay = 0 } = {}) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
    env.gain.setValueAtTime(0, t0);
    env.gain.linearRampToValueAtTime(gain, t0 + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(env);
    env.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  noise({ dur = 0.12, gain = 0.12, freq = 1800, q = 0.8, delay = 0 } = {}) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = q;
    const env = ctx.createGain();
    env.gain.value = gain;
    src.connect(filter);
    filter.connect(env);
    env.connect(this.master);
    src.start(t0);
  }

  // Named effects the game calls; each is a tiny composed gesture.
  slide() { this.noise({ dur: 0.16, gain: 0.07, freq: 2400 }); }
  slap() {
    this.noise({ dur: 0.07, gain: 0.16, freq: 900 });
    this.tone(180, { type: 'triangle', dur: 0.09, gain: 0.1, slide: -70 });
  }
  riffle() {
    for (let i = 0; i < 7; i++) this.noise({ dur: 0.05, gain: 0.06, freq: 2600, delay: i * 0.045 });
  }
  tick() { this.tone(880, { type: 'triangle', dur: 0.06, gain: 0.07 }); }
  denied() { this.tone(196, { type: 'square', dur: 0.12, gain: 0.045 }); }
  trickWin() {
    this.tone(659, { dur: 0.16, gain: 0.12 });
    this.tone(988, { dur: 0.24, gain: 0.12, delay: 0.09 });
  }
  trickLose() {
    this.tone(330, { type: 'triangle', dur: 0.2, gain: 0.1, slide: -60 });
    this.tone(220, { type: 'triangle', dur: 0.26, gain: 0.09, delay: 0.1 });
  }
  streakBell() {
    this.tone(1319, { dur: 0.5, gain: 0.1 });
    this.tone(1976, { dur: 0.4, gain: 0.05, delay: 0.02 });
  }
  beacon() {
    this.tone(1175, { dur: 0.3, gain: 0.08, slide: 420 });
    this.tone(1760, { dur: 0.34, gain: 0.06, delay: 0.12 });
  }
  storm() {
    this.noise({ dur: 0.5, gain: 0.14, freq: 300, q: 0.4 });
    this.tone(98, { type: 'sawtooth', dur: 0.45, gain: 0.05, slide: -30 });
  }
  roundEnd(won) {
    const notes = won ? [523, 659, 784] : [392, 330, 262];
    notes.forEach((f, i) => this.tone(f, { dur: 0.3, gain: 0.11, delay: i * 0.14 }));
  }
  matchEnd(won) {
    const notes = won ? [523, 659, 784, 1047, 1319] : [440, 349, 294, 220];
    notes.forEach((f, i) => this.tone(f, { dur: 0.42, gain: 0.12, delay: i * 0.17 }));
    if (won) this.streakBell();
  }
}
