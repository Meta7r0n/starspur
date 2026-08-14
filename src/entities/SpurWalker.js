import * as THREE from 'three';
import { EnemyBase, EnemyState } from './EnemyBase.js';
import { damp } from '../utils/MathUtils.js';
import { disposeObject3D } from '../utils/DisposeUtils.js';

export const SpurWalkerStats = {
  maxHealth: 40,
  radius: 0.4,
  height: 1.6,
  detectRadius: 11,
  chargeRange: 8,
  chargeSpeed: 9,
  telegraphTime: 0.55,
  attackDuration: 0.6,
  attackCooldown: 1.4,
  contactDamage: 16,
  hitStunDuration: 0.4,
  dodgeStunDuration: 1.1,
  dodgeStunProximity: 1.6,
};

function flatMat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.55, metalness: 0.5, ...opts });
}

// Two-legged enforcement robot: stands sentry until it spots the player,
// then telegraphs (flashing chest light) and executes a short straight-line
// charge. Dodging through the charge window stuns it - it overcommits and
// stumbles.
export class SpurWalker extends EnemyBase {
  constructor(world, scene, position, stats = SpurWalkerStats) {
    super(world, scene, position, stats, 'SpurWalker');
    this.chargeDir = new THREE.Vector3(0, 0, 1);

    this.group = new THREE.Group();
    this.group.position.copy(this.position);
    scene.add(this.group);

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.7, 0.35), flatMat(0x3a3f47));
    torso.position.y = 0.9;
    torso.castShadow = true;
    this.group.add(torso);
    this.chestLight = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.05), flatMat(0xff4d4d, { emissive: 0xff4d4d, emissiveIntensity: 0.3 }));
    this.chestLight.position.set(0, 0.95, 0.19);
    this.group.add(this.chestLight);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.26), flatMat(0x24272c));
    head.position.y = 1.42;
    this.group.add(head);
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.05, 0.04), flatMat(0x4fe0e0, { emissive: 0x4fe0e0, emissiveIntensity: 0.9 }));
    eye.position.set(0, 1.44, 0.15);
    this.group.add(eye);

    this.legL = this._buildLeg(-0.15);
    this.legR = this._buildLeg(0.15);
  }

  _buildLeg(x) {
    const leg = new THREE.Group();
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.5, 0.14), flatMat(0x2a2d32));
    upper.position.y = -0.25;
    leg.add(upper);
    const lower = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.45, 0.12), flatMat(0x2a2d32));
    lower.position.y = -0.72;
    leg.add(lower);
    leg.position.set(x, 0.55, 0);
    this.group.add(leg);
    return leg;
  }

  _updateBehavior(dt, player) {
    const s = this.stats;
    const dist = this.distanceToPlayer(player);
    const canSee = this.canSeePlayer(player);

    if (this.state === EnemyState.PATROL || this.state === EnemyState.ALERT) {
      this.velocity.set(0, 0, 0);
      if (canSee && dist < s.detectRadius) {
        this.state = EnemyState.ALERT;
        if (dist < s.chargeRange && this.attackCooldownTimer <= 0) {
          this.state = EnemyState.TELEGRAPH;
          this.stateTimer = s.telegraphTime;
          this.chargeDir.copy(player.position).sub(this.position).setY(0).normalize();
          if (this.onTelegraph) this.onTelegraph(this.position);
        }
      } else if (this.state === EnemyState.ALERT) {
        this.state = EnemyState.PATROL;
      }
    } else if (this.state === EnemyState.TELEGRAPH) {
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) {
        this.state = EnemyState.ATTACK;
        this.stateTimer = s.attackDuration;
      }
    } else if (this.state === EnemyState.ATTACK) {
      this.stateTimer -= dt;
      this._moveGrounded(dt, this.chargeDir.clone().multiplyScalar(s.chargeSpeed));

      if ((player.invulnerable || player.debugInvulnerable) && this.distanceToPlayer(player) < s.dodgeStunProximity) {
        this.stun(s.dodgeStunDuration);
        this.attackCooldownTimer = s.attackCooldown;
        return;
      }
      if (this.attackCooldownTimer <= 0 && this.distanceToPlayer(player) < s.dodgeStunProximity && !player.debugInvulnerable) {
        player.applyDamage(s.contactDamage);
        const kb = player.position.clone().sub(this.position).setY(0.4).normalize().multiplyScalar(9);
        player.applyKnockback(kb);
        this.attackCooldownTimer = s.attackCooldown;
        if (this.onAttackFire) this.onAttackFire(this.position);
      }
      if (this.stateTimer <= 0) { this.state = EnemyState.ALERT; this.attackCooldownTimer = s.attackCooldown; }
    }
  }

  update(dt, player) {
    super.update(dt, player);
    if (!this.alive) return;
    this.group.position.copy(this.position);
    this.group.rotation.y = damp(this.group.rotation.y, this.facingYaw, 10, dt);

    const walking = this.state === EnemyState.ATTACK;
    const swing = walking ? Math.sin(performance.now() * 0.02) * 0.5 : 0;
    this.legL.rotation.x = damp(this.legL.rotation.x, swing, 12, dt);
    this.legR.rotation.x = damp(this.legR.rotation.x, -swing, 12, dt);

    const flashT = this.state === EnemyState.TELEGRAPH ? (Math.sin(this.stateTimer * 50) * 0.5 + 0.5) : (this.state === EnemyState.STUNNED ? 0.15 : 0.3);
    this.chestLight.material.emissiveIntensity = damp(this.chestLight.material.emissiveIntensity, flashT * 1.4, 20, dt);
  }

  dispose() { disposeObject3D(this.group); this.scene.remove(this.group); }
}
