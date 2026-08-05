import * as THREE from 'three';
import { EnemyBase, EnemyState } from './EnemyBase.js';
import { damp } from '../utils/MathUtils.js';
import { disposeObject3D } from '../utils/DisposeUtils.js';

export const ClaimJumperStats = {
  maxHealth: 20,
  radius: 0.4,
  height: 1.0,
  burrowSpeed: 1.8,
  emergeRange: 4,
  attackRange: 1.3,
  telegraphTime: 0.35,
  attackDuration: 0.35,
  attackCooldown: 1.0,
  contactDamage: 12,
  hitStunDuration: 0.3,
  surfaceDuration: 4.5,
  trailInterval: 0.35,
};

function flatMat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.7, metalness: 0.3, ...opts });
}

// Burrows under the ground and tunnels toward the player, leaving a dust
// trail; emerges either on proximity or when yanked out with the lariat.
// While buried it cannot be hit by conventional damage - only the lariat's
// pull (an `interactable`, not a `damageable`) affects it, per spec.
export class ClaimJumper extends EnemyBase {
  constructor(world, scene, position, stats = ClaimJumperStats) {
    super(world, scene, position, stats, 'ClaimJumper');
    this.burrowed = true;
    this.trailTimer = 0;
    this.surfaceTimer = 0;
    this.onBurrowTrail = null;

    // Buried: not damageable yet, but can be pulled out via the lariat.
    this.world.removeDamageable(this.damageable);
    this.pullInteractable = world.addInteractable(this.position, this.radius + 0.3, () => this._forceEmerge(), 'claimjumper-buried');

    this.group = new THREE.Group();
    this.group.position.copy(this.position);
    scene.add(this.group);

    this.body = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.0, 6), flatMat(0x9c7a4a, { emissive: 0x1a1000, emissiveIntensity: 0.25 }));
    this.body.rotation.x = Math.PI;
    this.body.castShadow = true;
    this.group.add(this.body);
    const claw = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.3, 4), flatMat(0x555555, { metalness: 0.7 }));
    claw.position.set(0.2, 0.3, 0.1);
    claw.rotation.z = -0.4;
    this.group.add(claw);

    this._setBuriedVisual(true);
  }

  _setBuriedVisual(buried) {
    this.group.scale.setScalar(buried ? 0.25 : 1);
    this.group.position.y = this.position.y - (buried ? this.height * 0.4 : 0);
  }

  _forceEmerge() {
    if (!this.alive || !this.burrowed) return;
    this.burrowed = false;
    this.world.removeInteractable(this.pullInteractable);
    this.damageable = this.world.addDamageable(this.position, this.radius, (dmg, source) => this.onHit(dmg, source), this.tag);
    this.state = EnemyState.ALERT;
    this.surfaceTimer = this.stats.surfaceDuration;
    if (this.onEmerge) this.onEmerge(this.position);
  }

  _reburrow() {
    this.burrowed = true;
    this.world.removeDamageable(this.damageable);
    this.pullInteractable = this.world.addInteractable(this.position, this.radius + 0.3, () => this._forceEmerge(), 'claimjumper-buried');
    this.state = EnemyState.PATROL;
  }

  _updateBehavior(dt, player) {
    const s = this.stats;

    if (this.burrowed) {
      const to = player.position.clone().sub(this.position); to.y = 0;
      const dist = to.length();
      if (dist > 0.2) { to.normalize().multiplyScalar(s.burrowSpeed); this._moveGrounded(dt, to); }
      this.pullInteractable.position.copy(this.position);
      this.trailTimer -= dt;
      if (this.trailTimer <= 0) {
        this.trailTimer = s.trailInterval;
        if (this.onBurrowTrail) this.onBurrowTrail(this.position);
      }
      if (dist < s.emergeRange) this._forceEmerge();
      return;
    }

    // Surfaced: behaves like a simple melee attacker with a time limit before
    // re-burrowing. This uses its own `surfaceTimer`, deliberately separate
    // from `stateTimer` - the base class's generic hit-stun countdown also
    // lives in `stateTimer`, and sharing one field meant recovering from a
    // stun read as "surface time expired" and re-buried immediately.
    this.surfaceTimer -= dt;
    if (this.state !== EnemyState.TELEGRAPH && this.state !== EnemyState.ATTACK && this.surfaceTimer <= 0) {
      this._reburrow();
      return;
    }

    const dist = this.distanceToPlayer(player);
    if (this.state === EnemyState.ALERT) {
      if (dist < s.attackRange) {
        this.state = EnemyState.TELEGRAPH;
        this.stateTimer = s.telegraphTime;
        if (this.onTelegraph) this.onTelegraph(this.position);
      } else {
        const to = player.position.clone().sub(this.position); to.y = 0; to.normalize().multiplyScalar(s.burrowSpeed * 1.6);
        this._moveGrounded(dt, to);
      }
    } else if (this.state === EnemyState.TELEGRAPH) {
      if (this.stateTimer <= 0) { this.state = EnemyState.ATTACK; this.stateTimer = s.attackDuration; }
    } else if (this.state === EnemyState.ATTACK) {
      if (this.attackCooldownTimer <= 0 && dist < s.attackRange + 0.3 && !player.debugInvulnerable) {
        player.applyDamage(s.contactDamage);
        const kb = player.position.clone().sub(this.position).setY(0.3).normalize().multiplyScalar(6);
        player.applyKnockback(kb);
        this.attackCooldownTimer = s.attackCooldown;
        if (this.onAttackFire) this.onAttackFire(this.position);
      }
      if (this.stateTimer <= 0) { this.state = EnemyState.ALERT; this.surfaceTimer = s.surfaceDuration; }
    }
  }

  update(dt, player) {
    super.update(dt, player);
    if (!this.alive) return;
    this._setBuriedVisual(this.burrowed);
    if (!this.burrowed) this.group.position.copy(this.position);
    this.group.rotation.y = damp(this.group.rotation.y, this.facingYaw, 8, dt);
    const flashT = this.state === EnemyState.TELEGRAPH ? (Math.sin(this.stateTimer * 45) * 0.5 + 0.5) : 0.25;
    this.body.material.emissiveIntensity = damp(this.body.material.emissiveIntensity, 0.25 + flashT, 15, dt);
  }

  defeat() {
    if (this.burrowed) this.world.removeInteractable(this.pullInteractable);
    else this.world.removeDamageable(this.damageable);
    this.alive = false;
    this.state = EnemyState.DEFEATED;
    if (this.onDefeated) this.onDefeated(this.position.clone());
  }

  dispose() { disposeObject3D(this.group); this.scene.remove(this.group); }
}
