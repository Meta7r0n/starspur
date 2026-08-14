import * as THREE from 'three';
import { damp } from '../utils/MathUtils.js';

export const EnemyState = {
  PATROL: 'patrol',
  ALERT: 'alert',
  TELEGRAPH: 'telegraph',
  ATTACK: 'attack',
  STUNNED: 'stunned',
  DEFEATED: 'defeated',
};

// Shared skeleton for every robot enemy: data-driven stats, a small state
// machine (patrol -> alert -> telegraph -> attack, with stun/defeat as
// interrupts), wall-aware line-of-sight, and generic grounded movement built
// on the same CollisionWorld the player uses. Concrete enemies only need to
// implement `_updateBehavior(dt, player)` and their own visuals.
export class EnemyBase {
  constructor(world, scene, position, stats, tag) {
    this.world = world;
    this.scene = scene;
    this.position = position.clone();
    this.velocity = new THREE.Vector3();
    this.stats = stats;
    this.health = stats.maxHealth;
    this.radius = stats.radius ?? 0.5;
    this.height = stats.height ?? 1.2;
    this.tag = tag;

    this.state = EnemyState.PATROL;
    this.stateTimer = 0;
    this.attackCooldownTimer = 0;
    this.facingYaw = 0;
    this.alive = true;
    this.grounded = true;

    this.damageable = world.addDamageable(this.position, this.radius, (dmg, source) => this.onHit(dmg, source), tag);

    this.onDamaged = null;
    this.onDefeated = null;
    this.onTelegraph = null;
    this.onAttackFire = null;
    this.onStunned = null;
  }

  distanceToPlayer(player) { return this.position.distanceTo(player.position); }

  canSeePlayer(player) {
    const from = this.position.clone(); from.y += (this.stats.eyeHeight ?? this.height * 0.7);
    const to = player.position.clone(); to.y += 1.0;
    return this.world.hasLineOfSight(from, to);
  }

  onHit(damage, source) {
    if (!this.alive) return;
    this.health -= damage;
    if (this.onDamaged) this.onDamaged(damage, source);
    if (this.health <= 0) {
      this.defeat();
    } else if (this.state !== EnemyState.STUNNED) {
      this.stun(this.stats.hitStunDuration ?? 0.35);
    }
  }

  stun(duration) {
    if (!this.alive) return;
    this.state = EnemyState.STUNNED;
    this.stateTimer = duration;
    this.velocity.set(0, 0, 0);
    if (this.onStunned) this.onStunned();
  }

  defeat() {
    if (!this.alive) return;
    this.alive = false;
    this.state = EnemyState.DEFEATED;
    this.world.removeDamageable(this.damageable);
    if (this.onDefeated) this.onDefeated(this.position.clone());
  }

  // Moves along the XZ plane, resolves against walls, and snaps to ground -
  // the same primitives PlayerController uses, minus jump physics.
  _moveGrounded(dt, desiredVel) {
    this.velocity.x = desiredVel.x;
    this.velocity.z = desiredVel.z;
    this.position.x += this.velocity.x * dt;
    this.position.z += this.velocity.z * dt;
    this.world.resolveHorizontal(this.position, this.radius, this.position.y + 0.1, this.position.y + this.height);
    const ground = this.world.queryGround(this.position.x, this.position.z, this.radius, this.position.y);
    if (ground) {
      this.position.y = ground.height;
      this.grounded = true;
    } else {
      this.position.y -= 9 * dt;
      this.grounded = false;
    }
    if (desiredVel.lengthSq() > 0.01) {
      this.facingYaw = Math.atan2(desiredVel.x, desiredVel.z);
    }
  }

  update(dt, player) {
    if (!this.alive) return;
    if (this.attackCooldownTimer > 0) this.attackCooldownTimer -= dt;

    if (this.state === EnemyState.STUNNED) {
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) this.state = EnemyState.ALERT;
      return;
    }

    this._updateBehavior(dt, player);
  }

  // Subclasses override this.
  _updateBehavior(dt, player) {}

  debugState() {
    return `${this.tag} [${this.state}] hp:${this.health}/${this.stats.maxHealth}`;
  }
}
