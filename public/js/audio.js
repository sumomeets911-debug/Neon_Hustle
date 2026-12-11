class SoundEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.lastSiren = 0;
  }

  unlock() {
    if (!this.enabled) return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  toggle() {
    this.enabled = !this.enabled;
    return this.enabled;
  }

  tone(freq, dur = 0.1, type = 'sine', gain = 0.08, slideTo = null) {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + dur);
    }
    amp.gain.setValueAtTime(gain, now);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(amp);
    amp.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.01);
  }

  playShot() {
    this.tone(420, 0.09, 'sawtooth', 0.09, 95);
  }

  playCash() {
    this.tone(660, 0.08, 'triangle', 0.08, 880);
    setTimeout(() => this.tone(990, 0.14, 'triangle', 0.08, 1320), 65);
  }

  playClick() {
    this.tone(520, 0.04, 'sine', 0.05, 700);
  }

  playSwitch() {
    this.tone(360, 0.08, 'triangle', 0.06, 620);
  }

  playNitro() {
    this.tone(180, 0.18, 'sawtooth', 0.05, 420);
  }

  playCrash() {
    this.tone(110, 0.16, 'square', 0.08, 42);
  }

  playThunder() {
    this.tone(72, 0.65, 'sawtooth', 0.08, 28);
  }

  pulseSiren(nowSec) {
    if (nowSec - this.lastSiren < 0.85) return;
    this.lastSiren = nowSec;
    this.tone(680, 0.25, 'sine', 0.035, 920);
    setTimeout(() => this.tone(920, 0.25, 'sine', 0.035, 640), 260);
  }
}

export const audio = new SoundEngine();
