// A small generative music system: a slow evolving ambient pad plus
// occasional twangy plucked notes over a sparse dusty percussion tick,
// built entirely from oscillators/noise (no samples). Different levels pass
// a different `palette` (root note, scale, tempo) rather than needing a
// separate music system each.
const SCALES = {
  major: [0, 2, 4, 7, 9],
  minor: [0, 3, 5, 7, 10],
  dorian: [0, 2, 3, 7, 9],
};

export class MusicSystem {
  constructor(audio) {
    this.audio = audio;
    this.playing = false;
    this._nodes = [];
    this._timers = [];
    this.palette = null;
  }

  _midiToFreq(semitoneFromRoot, rootFreq) {
    return rootFreq * Math.pow(2, semitoneFromRoot / 12);
  }

  start(palette = {}) {
    if (!this.audio.started) return;
    this.stop();
    this.palette = {
      rootFreq: 110,
      scale: 'minor',
      padVolume: 0.05,
      pluckVolume: 0.09,
      pluckIntervalMs: [2200, 4200],
      percIntervalMs: [900, 1500],
      ...palette,
    };
    this.playing = true;
    this._startPad();
    this._scheduleNext('_pluck', this.palette.pluckIntervalMs);
    this._scheduleNext('_perc', this.palette.percIntervalMs);
  }

  stop() {
    this.playing = false;
    for (const t of this._timers) clearTimeout(t);
    this._timers.length = 0;
    for (const n of this._nodes) {
      try { n.osc?.stop(); } catch { /* already stopped */ }
      try { n.gain?.disconnect(); } catch { /* already disconnected */ }
    }
    this._nodes.length = 0;
  }

  _scheduleNext(fnName, [min, max]) {
    if (!this.playing) return;
    const delay = min + Math.random() * (max - min);
    const t = setTimeout(() => {
      if (!this.playing) return;
      this[fnName]();
      this._scheduleNext(fnName, [min, max]);
    }, delay);
    this._timers.push(t);
  }

  _startPad() {
    const ctx = this.audio.ctx;
    const scale = SCALES[this.palette.scale] || SCALES.minor;
    const root = this.palette.rootFreq;
    for (const degree of [0, scale[2], 12]) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = this._midiToFreq(degree, root);
      osc.detune.value = (Math.random() - 0.5) * 6;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      gain.gain.linearRampToValueAtTime(this.palette.padVolume, ctx.currentTime + 3);
      osc.connect(gain);
      gain.connect(this.audio.musicBus);
      osc.start();
      this._nodes.push({ osc, gain });
    }
  }

  _pluck() {
    const scale = SCALES[this.palette.scale] || SCALES.minor;
    const root = this.palette.rootFreq * 2;
    const degree = scale[Math.floor(Math.random() * scale.length)] + (Math.random() < 0.3 ? 12 : 0);
    this.audio.tone({
      freq: this._midiToFreq(degree, root), type: 'triangle', duration: 0.5, gain: this.palette.pluckVolume,
      attack: 0.01, release: 0.6, bus: 'music',
    });
  }

  _perc() {
    this.audio.noiseBurst({ duration: 0.04, gain: 0.05, filterFreq: 3000, filterType: 'highpass', bus: 'music' });
  }
}
