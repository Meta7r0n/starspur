import * as THREE from 'three';
import { detectDefaultPreset, DynamicQualityController } from './QualitySettings.js';

const FIXED_DT = 1 / 60;
const MAX_STEPS_PER_FRAME = 5;

// Owns the renderer, root scene, main camera, resize handling and the
// fixed-timestep game loop. Gameplay logic subscribes via onFixedUpdate /
// onRender rather than living inside this class.
export class GameEngine {
  constructor(canvas) {
    this.canvas = canvas;
    this.clock = new THREE.Clock();
    this.accumulator = 0;
    this.frameCount = 0;
    this.lastFrameMs = 16.6;
    this.fps = 60;
    this._fpsSmooth = 60;

    this.qualityController = new DynamicQualityController(detectDefaultPreset().name);
    this.quality = this.qualityController.preset;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = this.quality.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this._applyPixelRatio();

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(58, 1, 0.1, 400);
    this.camera.position.set(0, 4, 8);

    this._fixedUpdateHandlers = [];
    this._renderHandlers = [];
    this._resizeHandlers = [];
    this._preStepHandlers = [];
    this._running = false;

    this._onResize = this._onResize.bind(this);
    window.addEventListener('resize', this._onResize);
    this._onResize();
  }

  _applyPixelRatio() {
    const cap = this.quality.pixelRatioCap;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap));
  }

  onFixedUpdate(fn) { this._fixedUpdateHandlers.push(fn); }
  onRender(fn) { this._renderHandlers.push(fn); }
  onResize(fn) { this._resizeHandlers.push(fn); }
  onPreStep(fn) { this._preStepHandlers.push(fn); }

  _onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, true);
    for (const fn of this._resizeHandlers) fn(w, h);
  }

  setQualityPreset(preset) {
    this.quality = preset;
    this.renderer.shadowMap.enabled = preset.shadows;
    this._applyPixelRatio();
  }

  start() {
    if (this._running) return;
    this._running = true;
    this.clock.start();
    this.renderer.setAnimationLoop((t) => this._tick(t));
  }

  stop() {
    this._running = false;
    this.renderer.setAnimationLoop(null);
  }

  _tick() {
    let frameDt = this.clock.getDelta();
    if (frameDt > 0.25) frameDt = 0.25; // clamp huge pauses (tab switch etc.)
    this.lastFrameMs = frameDt * 1000;
    this._fpsSmooth += (this.lastFrameMs > 0 ? (1000 / this.lastFrameMs) - this._fpsSmooth : 0) * 0.08;
    this.fps = this._fpsSmooth;

    const change = this.qualityController.update(frameDt, this.lastFrameMs);
    if (change) this.setQualityPreset(change);

    for (const fn of this._preStepHandlers) fn(frameDt);

    this.accumulator += frameDt;
    let steps = 0;
    while (this.accumulator >= FIXED_DT && steps < MAX_STEPS_PER_FRAME) {
      for (const fn of this._fixedUpdateHandlers) fn(FIXED_DT);
      this.accumulator -= FIXED_DT;
      steps++;
    }
    if (steps === MAX_STEPS_PER_FRAME) this.accumulator = 0;

    const alpha = this.accumulator / FIXED_DT;
    for (const fn of this._renderHandlers) fn(frameDt, alpha);

    this.frameCount++;
    this.renderer.render(this.scene, this.camera);
  }

  getDrawCallInfo() {
    const info = this.renderer.info;
    return { calls: info.render.calls, triangles: info.render.triangles, geometries: info.memory.geometries, textures: info.memory.textures };
  }
}

export { FIXED_DT };
