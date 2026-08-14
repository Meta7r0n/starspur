import * as THREE from 'three';
import { damp } from '../utils/MathUtils.js';

function flatMat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.7, metalness: 0.2, ...opts });
}

// A sliding gate that opens when its linked switch/plate/pressure trigger
// fires. Purely visual + collision; the trigger side lives in whatever
// creates it (Switch, PressurePlate, ...).
export class Gate {
  constructor(scene, world, { position, size = new THREE.Vector3(4, 5, 0.6), openOffset = new THREE.Vector3(0, 5, 0), color = 0x556070 } = {}) {
    this.scene = scene;
    this.world = world;
    this.closedPos = position.clone();
    this.openPos = position.clone().add(openOffset);
    this.open = false;
    this.progress = 0;

    const geo = new THREE.BoxGeometry(size.x, size.y, size.z);
    this.mesh = new THREE.Mesh(geo, flatMat(color, { emissive: 0x111318, emissiveIntensity: 0.3 }));
    this.mesh.position.copy(position);
    this.mesh.castShadow = true; this.mesh.receiveShadow = true;
    scene.add(this.mesh);

    this.collider = world.addBox({
      min: position.clone().sub(size.clone().multiplyScalar(0.5)),
      max: position.clone().add(size.clone().multiplyScalar(0.5)),
      ground: false, wall: true,
    });
  }

  setOpen(v) { this.open = v; }

  dispose() {
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }

  update(dt) {
    this.progress = damp(this.progress, this.open ? 1 : 0, 6, dt);
    const pos = this.closedPos.clone().lerp(this.openPos, this.progress);
    this.mesh.position.copy(pos);
    const half = new THREE.Vector3(this.mesh.geometry.parameters.width / 2, this.mesh.geometry.parameters.height / 2, this.mesh.geometry.parameters.depth / 2);
    this.collider.min.copy(pos.clone().sub(half));
    this.collider.max.copy(pos.clone().add(half));
    this.collider.wall = this.progress < 0.85;
  }
}

// A lever prop activated by the lariat (pull) or a ricochet bolt (shoot).
export class Switch {
  constructor(scene, world, position, onActivate, { color = 0xf4c430 } = {}) {
    this.scene = scene;
    this.activated = false;
    this.flashTimer = 0;

    this.base = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.15, 8), flatMat(0x3a3a3a));
    const base = this.base;
    base.position.copy(position).y -= 0.5;
    scene.add(base);
    this.lever = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.5, 0.12), flatMat(color, { emissive: color, emissiveIntensity: 0.5 }));
    this.lever.position.copy(position);
    scene.add(this.lever);
    this.baseRotation = 0.5;
    this.lever.rotation.z = this.baseRotation;

    this._onActivate = onActivate;
    world.addInteractable(position.clone(), 0.55, (source) => this._fire(source), 'switch');
  }

  _fire(source) {
    this.activated = !this.activated;
    this.flashTimer = 0.4;
    if (this._onActivate) this._onActivate(this.activated, source);
  }

  update(dt) {
    const targetRot = this.activated ? -this.baseRotation : this.baseRotation;
    this.lever.rotation.z = damp(this.lever.rotation.z, targetRot, 10, dt);
    if (this.flashTimer > 0) this.flashTimer -= dt;
  }

  dispose() {
    for (const mesh of [this.base, this.lever]) {
      this.scene.remove(mesh);
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }
}

// Boot-slam-only pressure plate.
export class PressurePlate {
  constructor(scene, world, position, onSlam, { color = 0xff4d4d } = {}) {
    this.scene = scene;
    this.mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.12, 8), flatMat(color, { emissive: color, emissiveIntensity: 0.25 }));
    this.mesh.position.copy(position);
    this.mesh.receiveShadow = true;
    scene.add(this.mesh);
    this.baseY = position.y;
    this._onSlam = onSlam;
    this.pressTimer = 0;
    world.addBootSlamTarget(position.clone(), 1.1, () => {
      this.pressTimer = 0.3;
      if (this._onSlam) this._onSlam();
    });
  }
  update(dt) {
    if (this.pressTimer > 0) this.pressTimer -= dt;
    const targetY = this.baseY + (this.pressTimer > 0 ? -0.06 : 0);
    this.mesh.position.y = damp(this.mesh.position.y, targetY, 10, dt);
  }

  dispose() {
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

// Breakable crate: destroyed by a boot slam landing nearby, or by enough
// ranged/melee damage once combat targets deal it (future enemies reuse the
// same damageable interface).
export class Crate {
  constructor(scene, world, position, { onBreak = null } = {}) {
    this.scene = scene;
    this.world = world;
    this.alive = true;
    this.mesh = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 1.1), flatMat(0x8a5a3a));
    this.mesh.position.copy(position);
    this.mesh.castShadow = true; this.mesh.receiveShadow = true;
    scene.add(this.mesh);
    this._onBreak = onBreak;

    this.collider = world.addBox({
      min: position.clone().sub(new THREE.Vector3(0.55, 0.55, 0.55)),
      max: position.clone().add(new THREE.Vector3(0.55, 0.55, 0.55)),
    });
    this.slamTarget = world.addBootSlamTarget(position.clone(), 1.0, () => this.break());
    this.damageTarget = world.addDamageable(position.clone(), 0.8, () => this.break(), 'crate');
  }

  break() {
    if (!this.alive) return;
    this.alive = false;
    const pos = this.mesh.position.clone();
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    const idx = this.world.staticColliders.indexOf(this.collider);
    if (idx >= 0) this.world.staticColliders.splice(idx, 1);
    this.world.removeDamageable(this.damageTarget);
    const si = this.world.bootSlamTargets.indexOf(this.slamTarget);
    if (si >= 0) this.world.bootSlamTargets.splice(si, 1);
    if (this._onBreak) this._onBreak(pos);
  }

  // Level teardown while the crate is still intact - same resource cleanup
  // as break(), minus the break FX callback (nothing actually broke).
  dispose() {
    if (!this.alive) return;
    this.alive = false;
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

// Simple standing practice dummy: absorbs hits, flashes, respawns after a
// delay. Used to validate lariat/ricochet damage feedback before real
// enemies exist (Milestone 5).
export class PracticeDummy {
  constructor(scene, world, position, { maxHealth = 60, sfx = null, particles = null } = {}) {
    this.scene = scene;
    this.position = position.clone();
    this.maxHealth = maxHealth;
    this.health = maxHealth;
    this.sfx = sfx;
    this.particles = particles;
    this.flashTimer = 0;
    this.downTimer = 0;

    const geo = new THREE.CapsuleGeometry(0.4, 1.0, 4, 6);
    this.material = flatMat(0x6f8f9c, { emissive: 0x000000 });
    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.position.copy(position);
    this.mesh.castShadow = true;
    scene.add(this.mesh);

    this.damageable = world.addDamageable(this.position, 0.6, (dmg) => this._hit(dmg), 'dummy');
  }

  _hit(dmg) {
    if (this.downTimer > 0) return;
    this.health -= dmg;
    this.flashTimer = 0.15;
    if (this.health <= 0) {
      this.downTimer = 2.5;
      this.mesh.visible = false;
      this.sfx?.robotDestroyed();
      this.particles?.burst(this.position, 16, { speed: 3, upBias: 2, life: 0.5, size: 0.35 });
    } else {
      this.sfx?.robotDamage();
    }
  }

  update(dt) {
    if (this.flashTimer > 0) {
      this.flashTimer -= dt;
      this.material.emissive.setHex(0xff3020);
      this.material.emissiveIntensity = 0.7;
    } else {
      this.material.emissiveIntensity = damp(this.material.emissiveIntensity, 0, 10, dt);
    }
    if (this.downTimer > 0) {
      this.downTimer -= dt;
      if (this.downTimer <= 0) {
        this.health = this.maxHealth;
        this.mesh.visible = true;
      }
    }
  }

  dispose() {
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
