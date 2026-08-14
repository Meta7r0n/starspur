import * as THREE from 'three';
import { EnemyBase, EnemyState } from './EnemyBase.js';
import { damp } from '../utils/MathUtils.js';
import { disposeObject3D } from '../utils/DisposeUtils.js';

export const LanternEyeStats = {
  maxHealth: 18,
  radius: 0.35,
  height: 0.6,
  hoverHeight: 3.2,
  detectRadius: 14,
  fireRange: 12,
  boltSpeed: 7,
  fireCooldown: 1.8,
  telegraphTime: 0.3,
  contactDamage: 8,
  hitStunDuration: 0.4,
  pulledStunDuration: 1.6,
};

function flatMat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.4, metalness: 0.5, ...opts });
}

// Floating searchlight drone: hovers at a fixed altitude above an anchor
// point, fires slow energy bolts at the player when it has line of sight,
// and can be yanked out of the air by the lariat (a direct hit from the
// lariat forces it to the ground and stuns it far longer than normal
// damage would, instead of just chipping health).
export class LanternEye extends EnemyBase {
  constructor(world, scene, anchor, stats = LanternEyeStats) {
    const start = anchor.clone(); start.y += stats.hoverHeight;
    super(world, scene, start, stats, 'LanternEye');
    this.anchor = anchor.clone();
    this.bobPhase = Math.random() * Math.PI * 2;
    this.fireTimer = stats.fireCooldown * Math.random();
    this.bolts = [];
    this.pulledDown = false;

    this.group = new THREE.Group();
    this.group.position.copy(this.position);
    scene.add(this.group);

    this.body = new THREE.Mesh(new THREE.OctahedronGeometry(this.radius, 0), flatMat(0x2a3540, { emissive: 0x0a1015, emissiveIntensity: 0.3 }));
    this.body.castShadow = true;
    this.group.add(this.body);
    this.eye = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), flatMat(0xff5a3a, { emissive: 0xff5a3a, emissiveIntensity: 1.0 }));
    this.eye.position.y = -0.15;
    this.group.add(this.eye);

    const boltGeo = new THREE.SphereGeometry(0.12, 6, 5);
    const boltMat = new THREE.MeshBasicMaterial({ color: 0xff5a3a });
    this._boltGeo = boltGeo; this._boltMat = boltMat;
  }

  onHit(damage, source) {
    if (!this.alive) return;
    if (source === 'lariat' && !this.pulledDown) {
      // Deliberately does NOT go through this.stun()/EnemyState.STUNNED:
      // the base update() short-circuits and skips _updateBehavior() while
      // stunned, but the fall-to-ground animation below IS this enemy's
      // _updateBehavior, so it needs to keep running every frame.
      this.pulledDown = true;
      this.stateTimer = this.stats.pulledStunDuration;
      if (this.onDamaged) this.onDamaged(damage, source);
      this.health -= damage;
      if (this.health <= 0) this.defeat();
      return;
    }
    super.onHit(damage, source);
  }

  _updateBehavior(dt, player) {
    const s = this.stats;
    if (this.pulledDown) {
      const groundY = this.anchor.y;
      this.position.y = damp(this.position.y, groundY + this.radius, 10, dt);
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) { this.pulledDown = false; this.state = EnemyState.ALERT; }
      this._updateBolts(dt, player);
      return;
    }

    const hoverTarget = this.anchor.y + s.hoverHeight + Math.sin(performance.now() * 0.0012 + this.bobPhase) * 0.4;
    this.position.y = damp(this.position.y, hoverTarget, 4, dt);
    this.position.x = damp(this.position.x, this.anchor.x, 2, dt);
    this.position.z = damp(this.position.z, this.anchor.z, 2, dt);

    const dist = this.distanceToPlayer(player);
    const canSee = this.canSeePlayer(player);
    if (canSee && dist < s.detectRadius) {
      this.state = EnemyState.ALERT;
      this.facingYaw = Math.atan2(player.position.x - this.position.x, player.position.z - this.position.z);
      if (dist < s.fireRange) {
        this.fireTimer -= dt;
        if (this.fireTimer <= 0) {
          this.fireTimer = s.fireCooldown;
          this._fireBolt(player);
        }
      }
    } else {
      this.state = EnemyState.PATROL;
    }

    this._updateBolts(dt, player);
  }

  _fireBolt(player) {
    const dir = player.position.clone().add(new THREE.Vector3(0, 1, 0)).sub(this.position).normalize();
    const mesh = new THREE.Mesh(this._boltGeo, this._boltMat);
    mesh.position.copy(this.position);
    this.scene.add(mesh);
    this.bolts.push({ mesh, position: this.position.clone(), velocity: dir.multiplyScalar(this.stats.boltSpeed), life: 0 });
    if (this.onAttackFire) this.onAttackFire(this.position);
  }

  _updateBolts(dt, player) {
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.life += dt;
      b.position.addScaledVector(b.velocity, dt);
      b.mesh.position.copy(b.position);
      const hitPlayer = b.position.distanceTo(player.position.clone().add(new THREE.Vector3(0, 0.9, 0))) < 0.6;
      if (hitPlayer && !player.debugInvulnerable && !player.invulnerable) {
        player.applyDamage(this.stats.contactDamage);
        player.applyKnockback(b.velocity.clone().setY(1).normalize().multiplyScalar(4));
      }
      if (hitPlayer || b.life > 3.5) {
        this.scene.remove(b.mesh);
        this.bolts.splice(i, 1);
      }
    }
  }

  update(dt, player) {
    const wasStunnedByBase = this.state === 'stunned';
    super.update(dt, player);
    if (!this.alive) return;
    // Bolts already in flight keep flying even while this drone is stunned
    // from a non-lariat hit (base update() skips _updateBehavior then).
    if (wasStunnedByBase) this._updateBolts(dt, player);
    this.group.position.copy(this.position);
    this.group.rotation.y += dt * 0.6;
  }

  defeat() {
    for (const b of this.bolts) this.scene.remove(b.mesh);
    this.bolts.length = 0;
    super.defeat();
  }

  dispose() {
    // Bolts share one geometry/material instance (this._boltGeo/_boltMat) -
    // dispose those once here rather than per-mesh via disposeObject3D,
    // which would double-dispose the shared resources.
    for (const b of this.bolts) this.scene.remove(b.mesh);
    this.bolts.length = 0;
    disposeObject3D(this.group);
    this.scene.remove(this.group);
    this._boltGeo.dispose();
    this._boltMat.dispose();
  }
}
