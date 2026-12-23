// Synthesised sound: engine hum, countdown beeps, pickups and fanfare.
// No audio files, no network; the context starts on the first user gesture.

export class KartAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
  }

  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    this.engineOsc.connect(filter).connect(this.engineGain).connect(this.ctx.destination);
    this.engineOsc.start();
  }

  setEngine(speedRatio, racing) {
    if (!this.ctx || !this.engineOsc) return;
    const t = this.ctx.currentTime;
    const freq = 55 + Math.abs(speedRatio) * 165;
    this.engineOsc.frequency.setTargetAtTime(freq, t, 0.06);
    this.engineGain.gain.setTargetAtTime(this.muted || !racing ? 0 : 0.028 + Math.abs(speedRatio) * 0.03, t, 0.09);
  }

  tone(freq, dur, type = 'sine', gain = 0.12, delay = 0, slideTo = null) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  countdown(final) { this.tone(final ? 880 : 440, final ? 0.5 : 0.18, 'square', 0.08); }
  pickup() { this.tone(660, 0.12, 'triangle', 0.14); this.tone(990, 0.16, 'triangle', 0.14, 0.08); }
  itemRoll() { for (let i = 0; i < 5; i++) this.tone(500 + i * 90, 0.07, 'square', 0.05, i * 0.07); }
  boost() { this.tone(220, 0.45, 'sawtooth', 0.1, 0, 880); }
  spin() { this.tone(700, 0.5, 'triangle', 0.14, 0, 140); }
  shieldPop() { this.tone(1200, 0.2, 'sine', 0.14, 0, 500); }
  token() { this.tone(1320, 0.09, 'sine', 0.08); }
  lap(finalLap) { this.tone(587, 0.14, 'triangle', 0.12); this.tone(finalLap ? 1175 : 880, 0.22, 'triangle', 0.12, 0.13); }
  fanfare() {
    [523, 659, 784, 1047, 784, 1047].forEach((f, i) => this.tone(f, 0.28, 'triangle', 0.14, i * 0.16));
  }
  bump() { this.tone(120, 0.12, 'sine', 0.16, 0, 60); }
}
