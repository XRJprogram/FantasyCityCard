// Procedural Web Audio synthesizer: zero external audio assets required.

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.enabled = true;
    this.tearNode = null;
    this.tearGain = null;
    this.tearFilter = null;
  }

  setEnabled(on) {
    this.enabled = !!on;
    if (!this.enabled) this.tearStop();
  }

  ensureCtx() {
    if (!this.enabled) return null;
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.42;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  bell(freq, startOffset = 0, decay = 0.9, vol = 0.16, type = 'sine') {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const t = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + decay + 0.05);
  }

  thump(f0 = 130, f1 = 42, startOffset = 0, dur = 0.28, vol = 0.28) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const t = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(f0, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.04);
  }

  playClick() {
    this.bell(660, 0, 0.08, 0.08, 'triangle');
  }

  playSelect() {
    this.bell(523.25, 0, 0.14, 0.09, 'sine');
    this.bell(783.99, 0.04, 0.18, 0.07, 'sine');
  }

  playBuy() {
    this.bell(587.33, 0, 0.18, 0.12);
    this.bell(880, 0.06, 0.25, 0.13);
    this.bell(1174.66, 0.12, 0.35, 0.11);
  }

  playLevelUp() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => this.bell(n, i * 0.07, 0.55, 0.14));
  }

  playTrophy() {
    this.bell(659.25, 0, 0.45, 0.12);
    this.bell(987.77, 0.08, 0.5, 0.13);
    this.bell(1318.51, 0.16, 0.7, 0.14);
  }

  playFlip() {
    this.bell(420, 0, 0.1, 0.06, 'triangle');
    this.bell(640, 0.02, 0.12, 0.05, 'sine');
  }

  playReveal(tier) {
    if (!this.enabled) return;
    if (tier === 0) {
      this.bell(440, 0, 0.28, 0.09);
      this.bell(554.37, 0.05, 0.32, 0.08);
    } else if (tier === 1) {
      this.bell(523.25, 0, 0.4, 0.12);
      this.bell(659.25, 0.06, 0.45, 0.12);
      this.bell(783.99, 0.12, 0.55, 0.11);
    } else if (tier === 2) {
      this.thump(120, 50, 0, 0.22, 0.18);
      [587.33, 739.99, 880, 1174.66].forEach((n, i) => this.bell(n, i * 0.055, 0.65, 0.13));
    } else if (tier === 3) {
      this.thump(150, 44, 0, 0.32, 0.25);
      [523.25, 659.25, 783.99, 987.77, 1318.51, 1567.98].forEach((n, i) => {
        this.bell(n, 0.03 + i * 0.06, 0.9, 0.14);
      });
    } else {
      // UR ceremony
      this.thump(180, 34, 0, 0.48, 0.32);
      this.thump(140, 38, 0.22, 0.42, 0.24);
      const chord = [440, 554.37, 659.25, 880, 1108.73, 1318.51, 1760];
      chord.forEach((n, i) => this.bell(n, 0.1 + i * 0.065, 1.35, 0.15));
    }
  }

  tearStart() {
    const ctx = this.ensureCtx();
    if (!ctx || this.tearNode) return;
    const len = ctx.sampleRate * 1.5;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1800;
    filter.Q.value = 1.6;

    const gain = ctx.createGain();
    gain.gain.value = 0.0001;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start();

    this.tearNode = src;
    this.tearFilter = filter;
    this.tearGain = gain;
  }

  tearDrive(speed = 0, progress = 0) {
    if (!this.enabled || !this.tearGain || !this.ctx) return;
    const t = this.ctx.currentTime;
    const intensity = Math.min(1, Math.abs(speed) * 0.06);
    this.tearGain.gain.setTargetAtTime(0.015 + intensity * 0.13, t, 0.02);
    this.tearFilter.frequency.setTargetAtTime(1400 + progress * 2200 + intensity * 800, t, 0.03);
  }

  tearStop() {
    if (this.tearNode) {
      try {
        this.tearNode.stop();
        this.tearNode.disconnect();
      } catch {
        // Ignore stop race
      }
    }
    this.tearNode = null;
    this.tearFilter = null;
    this.tearGain = null;
  }
}

export const sound = new SoundEngine();
