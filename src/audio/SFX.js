// Concrete sound designs built from AudioEngine's synth primitives.
export class SFX {
  constructor(audio) { this.audio = audio; }

  jump() {
    this.audio.tone({ freq: 320, endFreq: 560, type: 'triangle', duration: 0.1, gain: 0.22, release: 0.06 });
  }
  doubleJump() {
    this.audio.tone({ freq: 420, endFreq: 760, type: 'triangle', duration: 0.12, gain: 0.24, release: 0.08 });
    this.audio.tone({ freq: 840, endFreq: 1100, type: 'sine', duration: 0.1, gain: 0.1, release: 0.05 });
  }
  land(intensity = 1) {
    const g = Math.min(0.4, 0.14 + intensity * 0.03);
    this.audio.noiseBurst({ duration: 0.09, gain: g, filterFreq: 500, filterType: 'lowpass' });
  }
  footstep() {
    this.audio.noiseBurst({ duration: 0.05, gain: 0.06, filterFreq: 900, filterType: 'lowpass' });
  }
  dodge() {
    this.audio.noiseBurst({ duration: 0.14, gain: 0.16, filterFreq: 1800, filterType: 'highpass' });
  }
  bootSlam() {
    this.audio.tone({ freq: 90, endFreq: 40, type: 'sine', duration: 0.28, gain: 0.5, release: 0.15 });
    this.audio.noiseBurst({ duration: 0.22, gain: 0.35, filterFreq: 300, filterType: 'lowpass' });
  }
  lariatCrack() {
    this.audio.noiseBurst({ duration: 0.08, gain: 0.25, filterFreq: 2600, filterType: 'bandpass', q: 2.2 });
    this.audio.tone({ freq: 900, endFreq: 300, type: 'sawtooth', duration: 0.07, gain: 0.12, release: 0.04 });
  }
  lariatPull() {
    this.audio.tone({ freq: 220, endFreq: 340, type: 'triangle', duration: 0.22, gain: 0.14, release: 0.1 });
  }
  ricochetFire() {
    this.audio.tone({ freq: 1200, endFreq: 700, type: 'square', duration: 0.05, gain: 0.14, release: 0.03 });
  }
  ricochetPing() {
    this.audio.tone({ freq: 1800, type: 'sine', duration: 0.06, gain: 0.14, release: 0.05 });
  }
  robotDamage() {
    this.audio.noiseBurst({ duration: 0.06, gain: 0.18, filterFreq: 1500, filterType: 'bandpass', q: 1.4 });
    this.audio.tone({ freq: 500, endFreq: 260, type: 'square', duration: 0.05, gain: 0.1, release: 0.03 });
  }
  robotDestroyed() {
    this.audio.noiseBurst({ duration: 0.3, gain: 0.28, filterFreq: 900, filterType: 'lowpass' });
    this.audio.tone({ freq: 260, endFreq: 40, type: 'sawtooth', duration: 0.3, gain: 0.22, release: 0.15 });
  }
  playerDamage() {
    this.audio.tone({ freq: 180, endFreq: 90, type: 'sawtooth', duration: 0.16, gain: 0.24, release: 0.08 });
  }
  pickupBadge() {
    this.audio.tone({ freq: 523, type: 'triangle', duration: 0.08, gain: 0.2, release: 0.05 });
    this.audio.tone({ freq: 784, type: 'triangle', duration: 0.14, gain: 0.2, release: 0.1 });
  }
  pickupScrap() {
    this.audio.tone({ freq: 660, type: 'square', duration: 0.05, gain: 0.1, release: 0.03 });
  }
  pickupRelic() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => setTimeout(() => this.audio.tone({ freq: f, type: 'sine', duration: 0.35, gain: 0.16, release: 0.25 }), i * 90));
  }
  door() {
    this.audio.tone({ freq: 120, endFreq: 200, type: 'sawtooth', duration: 0.5, gain: 0.15, release: 0.25 });
    this.audio.noiseBurst({ duration: 0.4, gain: 0.1, filterFreq: 400, filterType: 'lowpass' });
  }
  checkpoint() {
    this.audio.tone({ freq: 440, type: 'sine', duration: 0.1, gain: 0.16, release: 0.08 });
    this.audio.tone({ freq: 660, type: 'sine', duration: 0.2, gain: 0.16, release: 0.15 });
  }
  uiSelect() {
    this.audio.tone({ freq: 700, type: 'square', duration: 0.03, gain: 0.08, release: 0.02 });
  }
  warning() {
    this.audio.tone({ freq: 300, type: 'square', duration: 0.15, gain: 0.14, release: 0.05 });
  }
}
