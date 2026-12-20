// Synthesized WebAudio: engine hum tied to throttle, dock bell on delivery,
// beacon chime on a clean gate, hull alarm, fog muffle and a landing fanfare.
// No audio files: every sound is built from oscillators and noise buffers.

"use strict";

const NightAudio = {
  ctx: null, engineOsc: null, engineGain: null, muted: false,

  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = "sawtooth";
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 420;
    this.engineOsc.connect(filter).connect(this.engineGain).connect(this.ctx.destination);
    this.engineOsc.start();
  },

  setEngine(throttle, speedKt) {
    if (!this.ctx || this.muted) return;
    this.engineOsc.frequency.value = 55 + throttle * 75 + speedKt * 0.12;
    this.engineGain.gain.value = 0.028 + throttle * 0.03;
  },

  tone(freq, durSec, type, gainValue, slideTo) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type || "sine";
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + durSec);
    gain.gain.setValueAtTime(gainValue || 0.08, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + durSec);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + durSec + 0.02);
  },

  beaconChime(comboCount) { this.tone(660 + comboCount * 60, 0.22, "triangle", 0.09); },
  dockBell() { this.tone(880, 0.5, "sine", 0.1); this.tone(1318, 0.34, "sine", 0.05); },
  pouchDrop() { this.tone(320, 0.3, "sine", 0.05, 140); },
  alarm() { this.tone(196, 0.16, "square", 0.05); },
  splash() { this.tone(180, 0.5, "sine", 0.09, 60); },
  fanfare() {
    [523, 659, 784, 1046].forEach((f, i) => {
      if (!this.ctx) return;
      setTimeout(() => this.tone(f, 0.3, "triangle", 0.09), i * 130);
    });
  },
};
