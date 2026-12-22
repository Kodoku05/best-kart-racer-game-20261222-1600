// Synthesized WebAudio: engine, drift skid, item jingles, countdown,
// lap/finish fanfares and a light marimba-style race loop. No audio
// files, no network — every sound is oscillators and filtered noise.

export class GameAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.skidGain = null;
    this.musicTimer = 0;
    this.step = 0;
  }

  unlock() {
    if (this.ctx) { if (this.ctx.state === "suspended") this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.85;
    this.master.connect(this.ctx.destination);
    this.startEngine();
    this.startSkid();
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.85;
  }

  startEngine() {
    const ctx = this.ctx;
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = "sawtooth";
    this.engineOsc.frequency.value = 70;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass"; filter.frequency.value = 900;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(filter).connect(this.engineGain).connect(this.master);
    this.engineOsc.start();
  }

  startSkid() {
    const ctx = this.ctx;
    const len = ctx.sampleRate;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer; src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass"; filter.frequency.value = 1400; filter.Q.value = 1.4;
    this.skidGain = ctx.createGain();
    this.skidGain.gain.value = 0;
    src.connect(filter).connect(this.skidGain).connect(this.master);
    src.start();
  }

  // Called every frame with the player's state.
  update(dt, speedRatio, drifting, racing) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const target = racing ? 65 + speedRatio * 210 : 55;
    this.engineOsc.frequency.setTargetAtTime(target, t, 0.06);
    this.engineGain.gain.setTargetAtTime(racing ? 0.035 + speedRatio * 0.03 : 0.012, t, 0.1);
    this.skidGain.gain.setTargetAtTime(drifting ? 0.05 : 0, t, 0.05);
    if (racing) {
      this.musicTimer -= dt;
      if (this.musicTimer <= 0) { this.musicTimer = 0.21; this.playStep(); }
    }
  }

  playStep() {
    // Cheerful pentatonic loop: bass on beats, marimba plinks above.
    const bass = [131, 0, 196, 0, 147, 0, 196, 0, 175, 0, 196, 0, 147, 0, 165, 0];
    const lead = [523, 0, 587, 659, 0, 587, 784, 0, 659, 0, 587, 523, 0, 440, 0, 0];
    const i = this.step++ % 16;
    if (bass[i]) this.tone(bass[i], 0.16, "triangle", 0.11);
    if (lead[i]) this.tone(lead[i], 0.14, "sine", 0.055);
  }

  tone(freq, dur, type = "sine", vol = 0.12, slideTo = null, delay = 0) {
    if (!this.ctx) return;
    const ctx = this.ctx, t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }

  noiseBurst(dur, vol, freq) {
    if (!this.ctx) return;
    const ctx = this.ctx, len = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource(); src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass"; filter.frequency.value = freq;
    const gain = ctx.createGain(); gain.gain.value = vol;
    src.connect(filter).connect(gain).connect(this.master);
    src.start();
  }

  countdown(final) { this.tone(final ? 880 : 440, final ? 0.45 : 0.18, "square", 0.09); }
  pickup() { [660, 880, 1320].forEach((f, i) => this.tone(f, 0.12, "sine", 0.1, null, i * 0.06)); }
  boost() { this.noiseBurst(0.35, 0.16, 2400); this.tone(300, 0.35, "sawtooth", 0.05, 900); }
  driftBoost(level) { this.tone(level > 1 ? 990 : 740, 0.22, "square", 0.07, level > 1 ? 1480 : 1100); }
  fire() { this.tone(900, 0.16, "square", 0.07, 300); }
  hit() { this.noiseBurst(0.22, 0.22, 700); this.tone(160, 0.3, "triangle", 0.16, 60); }
  shieldPop() { this.tone(1200, 0.18, "sine", 0.1, 500); }
  lap() { [784, 988, 1175].forEach((f, i) => this.tone(f, 0.16, "triangle", 0.11, null, i * 0.09)); }
  finalLap() { [659, 784, 988, 1319].forEach((f, i) => this.tone(f, 0.18, "triangle", 0.12, null, i * 0.1)); }
  finish() {
    [523, 659, 784, 1047, 784, 1047].forEach((f, i) =>
      this.tone(f, 0.32, "triangle", 0.13, null, i * 0.16));
  }
  click() { this.tone(700, 0.07, "sine", 0.08); }
}
