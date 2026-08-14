import * as THREE from 'three';
import { EnemyBase, EnemyState } from './EnemyBase.js';
import { damp } from '../utils/MathUtils.js';
import { disposeObject3D } from '../utils/DisposeUtils.js';

export const TumbleUnitStats = {
  maxHealth: 24,
  radius: 0.45,
  height: 0.9,
  moveSpeed: 2.2,
  chaseSpeed: 3.6,
  detectRadius: 9,
  attackRange: 1.4,
  telegraphTime: 0.4,
  attackDuration: 0.3,
  attackCooldown: 1.0,
  contactDamage: 10,
  hitStunDuration: 0.3,
};

function flatMat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.5, metalness: 0.4, ...opts });
}

// Small spherical patrol robot: rolls along a fixed waypoint loop, extends
// short legs and lunges when it catches the player.
export class TumbleUnit extends EnemyBase {
  constructor(world, scene, waypoints, stats = TumbleUnitStats) {
    super(world, scene, waypoints[0], stats, 'TumbleUnit');
    this.waypoints = waypoints;
    this.wpIndex = 0;
    this.wpDir = 1;
    this.rollPhase = 0;

    this.group = new THREE.Group();
    this.group.position.copy(this.position);
    scene.add(this.group);

    this.body = new THREE.Mesh(new THREE.IcosahedronGeometry(this.radius, 1), flatMat(0x8a2f2f, { emissive: 0x1a0808, emissiveIntensity: 0.4 }));
    this.body.castShadow = true;
    this.group.add(this.body);
    const stripe = new THREE.Mesh(new THREE.TorusGeometry(this.radius * 0.98, 0.05, 5, 12), flatMat(0xf4c430, { emissive: 0xf4c430, emissiveIntensity: 0.5 }));
    stripe.rotation.x = Math.PI / 2;
    this.group.add(stripe);

    this.legs = [];
    for (let i = 0; i < 4; i++) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.3, 0.06), flatMat(0x2a2a2a, { metalness: 0.7 }));
      const a = (i / 4) * Math.PI * 2;
      leg.position.set(Math.cos(a) * this.radius * 0.7, -this.radius, Math.sin(a) * this.radius * 0.7);
      leg.scale.y = 0.001;
      this.group.add(leg);
      this.legs.push(leg);
    }
  }

  _updateBehavior(dt, player) {
    const s = this.stats;
    const dist = this.distanceToPlayer(player);
    const canSee = this.canSeePlayer(player);

    if (this.state === EnemyState.PATROL) {
      const target = this.waypoints[this.wpIndex];
      const to = target.clone().sub(this.position); to.y = 0;
      if (to.length() < 0.3) {
        this.wpIndex += this.wpDir;
        if (this.wpIndex >= this.waypoints.length) { this.wpIndex = this.waypoints.length - 2; this.wpDir = -1; }
        if (this.wpIndex < 0) { this.wpIndex = 1; this.wpDir = 1; }
      } else {
        to.normalize().multiplyScalar(s.moveSpeed);
        this._moveGrounded(dt, to);
        this.rollPhase += dt * 4;
      }
      if (canSee && dist < s.detectRadius) this.state = EnemyState.ALERT;
    } else if (this.state === EnemyState.ALERT) {
      if (!canSee || dist > s.detectRadius * 1.4) { this.state = EnemyState.PATROL; return; }
      if (dist < s.attackRange) {
        this.state = EnemyState.TELEGRAPH;
        this.stateTimer = s.telegraphTime;
        if (this.onTelegraph) this.onTelegraph(this.position);
      } else {
        const to = player.position.clone().sub(this.position); to.y = 0; to.normalize().multiplyScalar(s.chaseSpeed);
        this._moveGrounded(dt, to);
        this.rollPhase += dt * 6;
      }
    } else if (this.state === EnemyState.TELEGRAPH) {
      this.stateTimer -= dt;
      this._moveGrounded(dt, new THREE.Vector3());
      if (this.stateTimer <= 0) {
        this.state = EnemyState.ATTACK;
        this.stateTimer = s.attackDuration;
      }
    } else if (this.state === EnemyState.ATTACK) {
      this.stateTimer -= dt;
      if (this.attackCooldownTimer <= 0 && this.distanceToPlayer(player) < s.attackRange + 0.3 && !player.debugInvulnerable) {
        player.applyDamage(s.contactDamage);
        const kb = player.position.clone().sub(this.position).setY(0.3).normalize().multiplyScalar(6);
        player.applyKnockback(kb);
        this.attackCooldownTimer = s.attackCooldown;
        if (this.onAttackFire) this.onAttackFire(this.position);
      }
      if (this.stateTimer <= 0) this.state = EnemyState.ALERT;
    }
  }

  update(dt, player) {
    super.update(dt, player);
    if (!this.alive) return;
    this.group.position.copy(this.position);
    this.group.rotation.x = this.rollPhase;
    this.group.rotation.z = this.rollPhase * 0.6;
    const legsOut = this.state === EnemyState.TELEGRAPH || this.state === EnemyState.ATTACK ? 1 : 0;
    for (const leg of this.legs) leg.scale.y = damp(leg.scale.y, legsOut ? 1 : 0.001, 14, dt);
    const flashT = this.state === EnemyState.TELEGRAPH ? (Math.sin(this.stateTimer * 40) * 0.5 + 0.5) : 0;
    this.body.material.emissiveIntensity = damp(this.body.material.emissiveIntensity, 0.4 + flashT * 1.2, 20, dt);
  }

  dispose() { disposeObject3D(this.group); this.scene.remove(this.group); }
}
