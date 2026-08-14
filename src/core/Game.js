import * as THREE from 'three';
import { GameEngine } from './GameEngine.js';
import { InputManager } from './InputManager.js';
import { DebugOverlay, formatVec3 } from './DebugOverlay.js';
import { UIManager } from '../ui/UIManager.js';
import { SaveManager } from '../data/SaveManager.js';
import { AudioEngine } from '../audio/AudioEngine.js';
import { SFX } from '../audio/SFX.js';
import { CollisionWorld } from '../world/CollisionWorld.js';
import { TestRange } from '../world/TestRange.js';
import { Hub } from '../world/Hub.js';
import { DustwakeBasin } from '../world/DustwakeBasin.js';
import { ProceduralSky } from '../world/Sky.js';
import { MusicSystem } from '../audio/Music.js';
import { PlayerController, PlayerState } from '../player/PlayerController.js';
import { OrbitCamera } from '../player/OrbitCamera.js';
import { buildPlayerModel } from '../player/PlayerModel.js';
import { PlayerAnimator } from '../player/PlayerAnimator.js';
import { ParticleSystem } from '../core/ParticleSystem.js';
import { makeDustParticleTexture, makeSparkTexture } from '../utils/ProceduralTextures.js';
import { GameConfig } from '../data/GameConfig.js';
import { LariatSystem } from '../combat/LariatSystem.js';
import { RicochetSystem } from '../combat/RicochetSystem.js';
import { TumbleUnit } from '../entities/TumbleUnit.js';

export class Game {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.engine = new GameEngine(this.canvas);
    this.input = new InputManager(this.canvas);
    this.ui = new UIManager();
    this.save = new SaveManager();
    this.audio = new AudioEngine();
    this.sfx = new SFX(this.audio);
    this.debugOverlay = new DebugOverlay(this.ui.el.debugOverlay);

    this.world = new CollisionWorld();
    this.cameraYaw = Math.PI;
    this.paused = false;
    this.debugMode = false;
    this.elapsed = 0;
    this.mode = 'hub'; // 'hub' | 'level'
    this.range = null;
    this.hub = null;
    this.dustwakeBasin = null;
    this.music = new MusicSystem(this.audio);

    document.title = `${GameConfig.title} — ${GameConfig.subtitle}`;

    this._boot();
  }

  async _boot() {
    this.ui.setLoadingProgress(0.1, 'Preparing renderer…');
    await nextFrame();
    this.ui.setLoadingProgress(0.35, 'Generating procedural textures…');
    this.dustTex = makeDustParticleTexture();
    this.sparkTex = makeSparkTexture();
    await nextFrame();

    this.ui.setLoadingProgress(0.5, 'Wiring particle systems…');
    this.dustParticles = new ParticleSystem(this.engine.scene, this.dustTex, { maxParticles: 260, size: 0.5, color: 0xd9c9a3 });
    this.sparkParticles = new ParticleSystem(this.engine.scene, this.sparkTex, { maxParticles: 160, size: 0.35, color: 0xffd27a });
    await nextFrame();

    this.ui.setLoadingProgress(0.65, 'Building Last Chance Station…');
    this.sky = new ProceduralSky(this.engine.scene, { topColor: '#6a8fc0', bottomColor: '#e8c37a', starIntensity: 0 });
    this.hub = new Hub(this.engine.scene, this.world, this.sfx, this.save);
    this._wireHubCallbacks();
    await nextFrame();

    this.ui.setLoadingProgress(0.85, 'Assembling the drifter…');
    this._setupPlayer();
    await nextFrame();

    this.ui.setLoadingProgress(0.95, 'Loading combat systems…');
    this.lariat = new LariatSystem(this.world, this.player, this.engine.camera, this.sfx, this.sparkParticles, this.animator, this.engine.scene);
    this.ricochet = new RicochetSystem(this.world, this.player, this.engine.camera, this.sfx, this.sparkParticles, this.engine.scene);
    await nextFrame();

    this.ui.setLoadingProgress(1, 'Ready.');
    await nextFrame();

    this.ui.hideLoadingShowStart(() => this._onStart());
  }

  _setupPlayer() {
    this.player = new PlayerController(this.world);
    this.player.teleport(this.hub.spawnPoint, Math.PI);
    this.player.setCheckpoint(this.hub.spawnPoint, Math.PI);
    this.player.checkpointIndex = -1;

    this.model = buildPlayerModel();
    this.engine.scene.add(this.model.root);
    this.animator = new PlayerAnimator(this.model);

    this.orbitCam = new OrbitCamera(this.engine.camera, this.world);

    this.player.onLand = (intensity) => {
      this.sfx.land(intensity);
      this.dustParticles?.burst(this.player.position, Math.min(18, 6 + intensity), { speed: 2.2, upBias: 1.5, life: 0.5, size: 0.45 });
      this.orbitCam.addShake(Math.min(0.25, intensity * 0.03));
    };
    this.player.onJump = (n) => { n === 2 ? this.sfx.doubleJump() : this.sfx.jump(); };
    this.player.onDodgeStart = () => this.sfx.dodge();
    this.player.onFootstep = () => {
      this.sfx.footstep();
      this.dustParticles?.burst(this.player.position, 2, { speed: 0.6, upBias: 0.8, life: 0.35, size: 0.25 });
    };
    this.player.onBootSlamImpact = (pos, radius) => {
      this.sfx.bootSlam();
      this.orbitCam.addShake(0.55);
      this.sparkParticles?.burst(pos, 26, { speed: 5, upBias: 3, life: 0.5, size: 0.4 });
      this.dustParticles?.burst(pos, 30, { speed: 4, upBias: 1.5, life: 0.7, size: 0.6 });
      this.world.triggerBootSlam(pos, radius);
    };
    this.player.onDamaged = () => { this.sfx.playerDamage(); this.orbitCam.addShake(0.4); };
    this.player.onRespawn = () => { this.ui.showMessage('Respawned at checkpoint'); };
  }

  _wireHubCallbacks() {
    this.hub.onDialogue = (name, line) => this.ui.showMessage(`${name}: ${line}`, 4.5);
    this.hub.onEnterTraining = () => this._enterTestRange();
    this.hub.onEnterDustwakeBasin = () => this._enterDustwakeBasin();
    this.hub.onEnterDoor = (cfg) => {
      if (cfg.destination === 'test-range') this._enterTestRange();
      else if (cfg.destination === 'dustwake-basin') this._enterDustwakeBasin();
    };
  }

  _teardownCurrentLevel() {
    if (this.range) { this.range.dispose(); this.range = null; }
    if (this.hub) { this.hub.dispose(); this.hub = null; }
    if (this.dustwakeBasin) { this.dustwakeBasin.dispose(); this.dustwakeBasin = null; }
  }

  // Whichever of {range, dustwakeBasin} is currently active - the two share
  // an identical checkpoints[]/update(dt,elapsed,player)/dispose() shape.
  _activeLevel() { return this.range || this.dustwakeBasin; }

  _enterTestRange() {
    this._teardownCurrentLevel();
    this.range = new TestRange(this.engine.scene, this.world, this.sfx, this.sparkParticles);
    this.sky.setColors('#3f6ea0', '#f0c988');
    this.mode = 'level';
    this.player.teleport(this.range.spawnPoint, Math.PI);
    this.player.setCheckpoint(this.range.spawnPoint, Math.PI);
    this.player.checkpointIndex = 0;
    this.ui.updateLevelInfo('Movement / Combat / Enemy Test Range', 'Esc → Return to Hub Station to go back');
    this.ui.showMessage('Entered the Test Range', 2);
    this.music.stop();
  }

  _enterDustwakeBasin() {
    this._teardownCurrentLevel();
    this.dustwakeBasin = new DustwakeBasin(this.engine.scene, this.world, this.sfx, this.sparkParticles, this.save, this.ui);
    this.dustwakeBasin.onReturnToHub = () => this._enterHub();
    this.sky.setColors('#5f7fb0', '#e0a868');
    this.mode = 'level';
    this.player.teleport(this.dustwakeBasin.spawnPoint, Math.PI);
    this.player.setCheckpoint(this.dustwakeBasin.spawnPoint, Math.PI);
    this.player.checkpointIndex = 0;
    this.ui.updateLevelInfo(this.dustwakeBasin.manifest.name, `${this.dustwakeBasin.manifest.objectives.length} objectives · 1 hidden relic`);
    this.ui.showMessage(`Entered ${this.dustwakeBasin.manifest.name}`, 2.5);
    this.music.start(this.dustwakeBasin.manifest.music);
  }

  _enterHub() {
    this._teardownCurrentLevel();
    this.hub = new Hub(this.engine.scene, this.world, this.sfx, this.save);
    this._wireHubCallbacks();
    this.sky.setColors('#6a8fc0', '#e8c37a');
    this.mode = 'hub';
    this.player.teleport(this.hub.spawnPoint, Math.PI);
    this.player.setCheckpoint(this.hub.spawnPoint, Math.PI);
    this.player.checkpointIndex = -1;
    this.ui.updateLevelInfo(GameConfig.story.hub, '');
    this.ui.showMessage(`Welcome to ${GameConfig.story.hub}`, 2);
    this.music.stop();
  }

  _onStart() {
    this.audio.start();
    this.audio.resume();
    this.input.enablePointerLock();
    this._bindGlobalKeys();
    this._bindPauseMenu();
    this._wireLoop();
    this.engine.start();

    if (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)) {
      this.ui.enableTouchControls();
      this._bindTouchControls();
    }
  }

  _bindGlobalKeys() {
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape') this.togglePause();
      if (e.code === 'F1') this.debugOverlay.toggle();
      if (e.code === 'KeyM') {
        this.audio.setMuted(!this.audio.muted);
        this.ui.showMessage(this.audio.muted ? 'Muted' : 'Unmuted', 1);
      }
      if (e.code === 'KeyR' && !this.paused) this.player.respawn();

      if (this.debugOverlay.visible) this._handleDebugKeys(e.code);
    });
  }

  _handleDebugKeys(code) {
    if (code === 'KeyT') {
      this.player.teleport(this.player.lastCheckpoint.clone().add(new THREE.Vector3(0, 0.5, 0)), this.player.lastCheckpointYaw);
      console.log('[DEBUG] Teleported to last checkpoint.');
    }
    if (code === 'KeyI') {
      this.player.debugInvulnerable = !this.player.debugInvulnerable;
      console.log('[DEBUG] Invulnerable:', this.player.debugInvulnerable);
    }
    if (code === 'KeyL') {
      this.save.debugSessionOnly = true;
      this.player.health = this.player.maxHealth;
      this.player.energy = this.player.maxEnergy;
      console.log('[DEBUG] Granted test resources (session-only, not saved).');
    }
    const enemyManager = this.range?.enemyManager || this.dustwakeBasin?.ranchEnemies || null;
    if (code === 'KeyO' && enemyManager) {
      const ahead = this.player.position.clone();
      ahead.x += Math.sin(this.player.facingYaw) * 3;
      ahead.z += Math.cos(this.player.facingYaw) * 3;
      enemyManager.add(new TumbleUnit(this.world, this.engine.scene, [ahead.clone(), ahead.clone().add(new THREE.Vector3(3, 0, 0))]));
      console.log('[DEBUG] Spawned a TumbleUnit near the player (session-only).');
    }
    if (code === 'KeyP' && enemyManager) {
      let cleared = 0;
      for (const e of enemyManager.enemies) {
        if (e.alive && e.position.distanceTo(this.player.position) < 15) { e.defeat(); cleared++; }
      }
      console.log(`[DEBUG] Cleared ${cleared} nearby enemies.`);
    }
    if (code === 'KeyG') {
      this.save.debugSessionOnly = true;
      const levelId = this.dustwakeBasin ? 'dustwake-basin' : (this.range ? 'test-range' : 'hub');
      const badgeId = `debug-badge-${Date.now()}`;
      this.save.grantBadge(levelId, badgeId);
      if (this.hub) this.hub.refreshDoorVisuals();
      this.ui.updateCollectibles({ badges: this.save.totalBadges(), relics: this.save.totalRelics() });
      console.log('[DEBUG] Granted a test Bounty Badge (session-only, not saved). Total:', this.save.totalBadges());
    }
    if (code === 'KeyU') {
      this.save.debugSessionOnly = true;
      for (const d of GameConfig.hub.doors) this.save.unlockDoor(d.id);
      if (this.hub) this.hub.refreshDoorVisuals();
      console.log('[DEBUG] Force-unlocked all hub doors (session-only, not saved).');
    }
  }

  _bindPauseMenu() {
    const el = this.ui.el;
    document.getElementById('btn-resume').addEventListener('click', () => this.togglePause(false));
    document.getElementById('btn-hub').addEventListener('click', () => {
      this.togglePause(false);
      if (this.mode !== 'hub') this._enterHub();
      else this.ui.showMessage('Already at the hub', 1.5);
    });
    document.getElementById('btn-reset-save').addEventListener('click', () => {
      if (confirm('Reset all save data? This cannot be undone.')) {
        this.save.reset();
        this.ui.showMessage('Save data reset');
      }
    });
    document.getElementById('opt-music').value = this.save.data.settings.musicVolume;
    document.getElementById('opt-sfx').value = this.save.data.settings.sfxVolume;
    document.getElementById('opt-sens').value = this.save.data.settings.sensitivity;
    document.getElementById('opt-invert').checked = this.save.data.settings.invertY;
    this.audio.setMusicVolume(this.save.data.settings.musicVolume);
    this.audio.setSfxVolume(this.save.data.settings.sfxVolume);
    this.input.sensitivity = this.save.data.settings.sensitivity;
    this.input.invertY = this.save.data.settings.invertY;

    document.getElementById('opt-music').addEventListener('input', (e) => {
      this.save.data.settings.musicVolume = +e.target.value; this.audio.setMusicVolume(+e.target.value); this.save.persist();
    });
    document.getElementById('opt-sfx').addEventListener('input', (e) => {
      this.save.data.settings.sfxVolume = +e.target.value; this.audio.setSfxVolume(+e.target.value); this.save.persist();
    });
    document.getElementById('opt-sens').addEventListener('input', (e) => {
      this.save.data.settings.sensitivity = +e.target.value; this.input.sensitivity = +e.target.value; this.save.persist();
    });
    document.getElementById('opt-invert').addEventListener('change', (e) => {
      this.save.data.settings.invertY = e.target.checked; this.input.invertY = e.target.checked; this.save.persist();
    });
  }

  togglePause(force) {
    this.paused = force != null ? force : !this.paused;
    this.ui.setPaused(this.paused);
    if (!this.paused && document.pointerLockElement !== this.canvas) {
      this.canvas.requestPointerLock?.();
    }
    if (this.paused && document.pointerLockElement === this.canvas) {
      document.exitPointerLock?.();
    }
  }

  _wireLoop() {
    // Edge-triggered "just pressed" input must be latched once per rendered
    // frame, not re-read inside every fixed physics step: under a lag spike
    // multiple physics steps can run per rendered frame (see MAX_STEPS_PER_FRAME),
    // and reading InputManager.justPressed() fresh in each of them re-fires the
    // same key press repeatedly (e.g. double/triple jumps from a single tap).
    this.engine.onPreStep(() => {
      this.input.pollGamepad();
      this._frameJumpPressed = this.input.justPressed('jump');
      this._frameDodgePressed = this.input.justPressed('dodge');
      this._frameBootSlamPressed = this.input.justPressed('bootSlam');
      this._frameLariatPressed = this.input.justPressed('lariat');
      this._frameSidearmPressed = this.input.justPressed('sidearm');
      this._frameInteractPressed = this.input.justPressed('interact');
    });

    this.engine.onFixedUpdate((dt) => {
      if (this.paused) return;
      this.elapsed += dt;
      const move = this.input.getMoveAxis();
      const snapshot = {
        moveX: move.x, moveY: move.y, moveMagnitude: move.magnitude,
        jumpPressed: this._frameJumpPressed, jumpHeld: this.input.isDown('jump'),
        dodgePressed: this._frameDodgePressed,
        bootSlamPressed: this._frameBootSlamPressed,
      };
      const lariatPressed = this._frameLariatPressed;
      const sidearmPressed = this._frameSidearmPressed;
      const interactPressed = this._frameInteractPressed;
      this._frameJumpPressed = false;
      this._frameDodgePressed = false;
      this._frameBootSlamPressed = false;
      this._frameLariatPressed = false;
      this._frameSidearmPressed = false;
      this._frameInteractPressed = false;

      this.player.fixedUpdate(dt, snapshot, this.cameraYaw);
      if (lariatPressed) this.lariat.fire();
      if (sidearmPressed) this.ricochet.fire();
      this.lariat.update(dt);
      this.ricochet.update(dt);
      if (this.range) this.range.update(dt, this.elapsed, this.player);
      if (this.dustwakeBasin) this.dustwakeBasin.update(dt, this.elapsed, this.player);
      if (this.hub) this.hub.update(dt);

      // Walk-up-and-press-E interactions (hub doors/NPCs/bounty board, and
      // any future level content) - separate from the lariat's aimed cone.
      const zone = this.world.findNearestProximityZone(this.player.position);
      if (zone) {
        if (zone.prompt) this.ui.showPrompt(zone.prompt);
        if (interactPressed) zone.onInteract();
      } else {
        this.ui.hidePrompt();
      }

      // Track nearest passed checkpoint for respawn + debug teleport.
      const activeLevel = this._activeLevel();
      if (activeLevel) {
        for (let i = 0; i < activeLevel.checkpoints.length; i++) {
          const cp = activeLevel.checkpoints[i];
          if (this.player.position.distanceTo(cp.position) < 1.4) {
            if (this.player.checkpointIndex !== i) {
              this.player.checkpointIndex = i;
              this.player.setCheckpoint(cp.position, this.player.facingYaw);
              this.sfx.checkpoint();
              this.ui.showMessage('Checkpoint reached', 1.4);
            }
          }
        }
      }
    });

    this.engine.onRender((dt, alpha) => {
      this.cameraYaw = this.orbitCam.yaw;
      if (!this.paused) {
        this.orbitCam.update(dt, this.player.position, this.input, this.player.facingYaw);
        this.animator.update(dt, this.player);
        this.dustParticles.update(dt);
        this.sparkParticles.update(dt);
        this.dustParticles.setBudget(this.engine.quality.particleBudget);
        this.sparkParticles.setBudget(Math.floor(this.engine.quality.particleBudget * 0.6));
        this.ui.updateBars((this.player.health / this.player.maxHealth) * 100, (this.player.energy / this.player.maxEnergy) * 100);
      }
      this.input.endFrame();
      this._renderDebug();
    });
  }

  _renderDebug() {
    if (!this.debugOverlay.visible) return;
    const info = this.engine.getDrawCallInfo();
    const p = this.player;
    const lines = [
      `STARSPUR debug (F1 to hide)`,
      `FPS: ${this.engine.fps.toFixed(0)}  frame: ${this.engine.lastFrameMs.toFixed(2)}ms  quality: ${this.engine.quality.name}`,
      `draw calls: ${info.calls}  tris: ${info.triangles}`,
      `mode: ${this.mode}`,
      `--- player ---`,
      `state: ${p.state}  grounded: ${p.grounded}  onSlide: ${p.onSlideSurface}`,
      `pos: ${formatVec3(p.position)}`,
      `vel: ${formatVec3(p.velocity)}  speed: ${p.speed.toFixed(2)}`,
      `jumps left: ${p.jumpsRemaining}  coyote: ${p.coyoteTimer.toFixed(2)}  buffer: ${p.jumpBufferTimer.toFixed(2)}`,
      `checkpoint idx: ${p.checkpointIndex}`,
      `--- camera ---`,
      `yaw: ${this.orbitCam.yaw.toFixed(2)} pitch: ${this.orbitCam.pitch.toFixed(2)} dist: ${this.orbitCam.currentDistance.toFixed(2)}`,
      `--- combat ---`,
      `lariat cooldown: ${this.lariat.cooldown.toFixed(2)}  ricochet cooldown: ${this.ricochet.cooldown.toFixed(2)}  bolts: ${this.ricochet.bolts.length}`,
    ];
    if (this.range) {
      lines.push(
        `dummy hp: ${this.range.dummy.health}/${this.range.dummy.maxHealth}  gate open: ${this.range.gate.open}  switch: ${this.range.switch.activated}  crate alive: ${this.range.crate.alive}`,
        `--- enemies (${this.range.enemyManager.count}) ---`,
        ...this.range.enemyManager.debugLines(),
      );
    }
    if (this.hub) {
      lines.push(
        `--- hub doors ---`,
        ...this.hub.doors.map((d) => `  ${d.cfg.name}: ${d.state.unlocked ? 'UNLOCKED' : 'locked'} (needs ${d.cfg.badges}b/${d.cfg.relics}r)`),
      );
    }
    if (this.dustwakeBasin) {
      const db = this.dustwakeBasin;
      lines.push(
        `--- dustwake basin objectives ---`,
        ...db.manifest.objectives.map((o) => `  ${o.name}: ${db.badges.find((b) => b.badgeId === o.badgeId)?.collected ? 'DONE' : 'pending'}`),
        `  relic (${db.manifest.relic.name}): ${db.relic?.collected ? 'DONE' : 'pending'}`,
        `  ranch enemies remaining: ${db.ranchEnemies.enemies.filter((e) => e.alive).length}`,
      );
    }
    lines.push(
      `--- save ---`,
      `badges: ${this.save.totalBadges()}  relics: ${this.save.totalRelics()}  doors: [${this.save.data.doorsUnlocked.join(',')}]  debugSession: ${this.save.debugSessionOnly}`,
      `--- debug cheats (F1 active) ---`,
      `T: teleport to checkpoint   I: toggle invulnerable (${p.debugInvulnerable})   L: refill (session only)`,
      `O: spawn enemy near player   P: clear enemies within 15u (session only)`,
      `G: grant test badge   U: force-unlock all doors (session only)`,
    );
    this.debugOverlay.render(() => lines);
  }

  _bindTouchControls() {
    const stick = document.getElementById('touch-stick');
    const knob = document.getElementById('touch-stick-knob');
    let stickActive = false, stickId = null, stickOrigin = { x: 0, y: 0 };
    stick.addEventListener('touchstart', (e) => {
      const t = e.changedTouches[0];
      stickActive = true; stickId = t.identifier;
      const r = stick.getBoundingClientRect();
      stickOrigin = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    });
    window.addEventListener('touchmove', (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === stickId) {
          const dx = THREE.MathUtils.clamp((t.clientX - stickOrigin.x) / 42, -1, 1);
          const dy = THREE.MathUtils.clamp((t.clientY - stickOrigin.y) / 42, -1, 1);
          knob.style.transform = `translate(${dx * 30}px, ${dy * 30}px)`;
          this.input.setTouchMove(dx, -dy);
        }
      }
    }, { passive: true });
    window.addEventListener('touchend', (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === stickId) {
          stickActive = false; stickId = null;
          knob.style.transform = 'translate(0,0)';
          this.input.setTouchMove(0, 0);
        }
      }
    });

    const bindBtn = (id, action) => {
      const el = document.getElementById(id);
      el.addEventListener('touchstart', (e) => { e.preventDefault(); this.input.setTouchButton(action, true); }, { passive: false });
      el.addEventListener('touchend', (e) => { e.preventDefault(); this.input.setTouchButton(action, false); }, { passive: false });
    };
    bindBtn('touch-jump', 'jump');
    bindBtn('touch-dodge', 'dodge');
    bindBtn('touch-lariat', 'lariat');
    bindBtn('touch-fire', 'sidearm');

    // Touch-drag anywhere else on the canvas rotates the camera.
    let lookId = null, lastX = 0, lastY = 0;
    this.canvas.addEventListener('touchstart', (e) => {
      if (lookId != null) return;
      const t = e.changedTouches[0];
      lookId = t.identifier; lastX = t.clientX; lastY = t.clientY;
    });
    this.canvas.addEventListener('touchmove', (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === lookId) {
          this.input.setTouchLook((t.clientX - lastX) / 10, (t.clientY - lastY) / 10);
          lastX = t.clientX; lastY = t.clientY;
        }
      }
    }, { passive: true });
    const clearLook = (e) => {
      for (const t of e.changedTouches) if (t.identifier === lookId) { lookId = null; this.input.setTouchLook(0, 0); }
    };
    this.canvas.addEventListener('touchend', clearLook);
    this.canvas.addEventListener('touchcancel', clearLook);
  }
}

function nextFrame() {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}
