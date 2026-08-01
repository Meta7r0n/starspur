// Device presets + dynamic resolution/quality scaling to hold frame rate.
export const QualityPresets = {
  desktopHigh: {
    name: 'desktopHigh',
    pixelRatioCap: 2,
    shadowMapSize: 2048,
    shadows: true,
    particleBudget: 400,
    drawDistance: 340,
    fog: true,
  },
  desktopMedium: {
    name: 'desktopMedium',
    pixelRatioCap: 1.5,
    shadowMapSize: 1024,
    shadows: true,
    particleBudget: 220,
    drawDistance: 260,
    fog: true,
  },
  mobile: {
    name: 'mobile',
    pixelRatioCap: 1.5,
    shadowMapSize: 512,
    shadows: false,
    particleBudget: 90,
    drawDistance: 170,
    fog: true,
  },
  potato: {
    name: 'potato',
    pixelRatioCap: 1,
    shadowMapSize: 0,
    shadows: false,
    particleBudget: 40,
    drawDistance: 120,
    fog: true,
  },
};

export function detectDefaultPreset() {
  const isMobile = /Android|iPhone|iPad|iPod|Mobi/i.test(navigator.userAgent) ||
    (navigator.maxTouchPoints > 1 && Math.min(window.innerWidth, window.innerHeight) < 820);
  return isMobile ? QualityPresets.mobile : QualityPresets.desktopHigh;
}

// Watches a rolling frame-time window and steps quality up/down to hold ~60/30fps.
export class DynamicQualityController {
  constructor(initialPresetName) {
    this.presetOrder = ['potato', 'mobile', 'desktopMedium', 'desktopHigh'];
    this.presetIndex = Math.max(0, this.presetOrder.indexOf(initialPresetName));
    this.samples = [];
    this.cooldown = 0;
    this.enabled = true;
  }

  get preset() { return QualityPresets[this.presetOrder[this.presetIndex]]; }

  update(dt, frameMs) {
    if (!this.enabled) return null;
    this.cooldown -= dt;
    this.samples.push(frameMs);
    if (this.samples.length > 90) this.samples.shift();
    if (this.samples.length < 60 || this.cooldown > 0) return null;

    const avg = this.samples.reduce((a, b) => a + b, 0) / this.samples.length;
    let changed = null;
    if (avg > 27 && this.presetIndex > 0) {
      this.presetIndex -= 1;
      changed = this.preset;
      this.cooldown = 5;
      this.samples.length = 0;
    } else if (avg < 14 && this.presetIndex < this.presetOrder.length - 1) {
      this.presetIndex += 1;
      changed = this.preset;
      this.cooldown = 8;
      this.samples.length = 0;
    }
    return changed;
  }
}
