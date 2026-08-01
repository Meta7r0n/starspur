import * as THREE from 'three';

const GRAPPLE_RANGE = 16;
const SWITCH_RANGE = 9;
const MELEE_RANGE = 3.0;
const AIM_CONE_DOT = 0.55;

// The plasma lariat: one context-sensitive action that (in priority order)
// swings the player to a marked grapple anchor, activates a distant switch,
// or lands a short-range melee hit on whatever is directly in front of the
// player. All three read as "the same tool used differently," matching the
// brief's ability description.
export class LariatSystem {
  constructor(world, player, camera, sfx, particles, animator, scene) {
    this.world = world;
    this.player = player;
    this.camera = camera;
    this.sfx = sfx;
    this.particles = particles;
    this.animator = animator;
    this.scene = scene;
    this.cooldown = 0;
    this.ropeTimer = 0;

    const ropeGeo = new THREE.CylinderGeometry(0.025, 0.04, 1, 5);
    ropeGeo.translate(0, 0.5, 0);
    const ropeMat = new THREE.MeshBasicMaterial({ color: 0xf4c430 });
    this.ropeMesh = new THREE.Mesh(ropeGeo, ropeMat);
    this.ropeMesh.visible = false;
    scene.add(this.ropeMesh);
  }

  _origin() {
    return new THREE.Vector3(this.player.position.x, this.player.position.y + 1.1, this.player.position.z);
  }

  _forward() {
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    dir.y = 0;
    if (dir.lengthSq() < 1e-6) dir.set(Math.sin(this.player.facingYaw), 0, Math.cos(this.player.facingYaw));
    return dir.normalize();
  }

  canFire() { return this.cooldown <= 0; }

  fire() {
    if (this.cooldown > 0) return;
    this.cooldown = 0.22;
    const origin = this._origin();
    const forward = this._forward();
    this.animator?.triggerLariatSwing();

    const grapple = this.world.findNearestGrapplePoint(this.player.position, GRAPPLE_RANGE);
    if (grapple && this._inCone(origin, grapple.position, forward, GRAPPLE_RANGE)) {
      this.player.startGrapple(grapple.position);
      this.sfx.lariatPull();
      this._showRope(origin, grapple.position, 0.5);
      return 'grapple';
    }

    const sw = this.world.findNearestInteractable(this.player.position, SWITCH_RANGE);
    if (sw && this._inCone(origin, sw.position, forward, SWITCH_RANGE)) {
      sw.onActivate('lariat');
      this.sfx.lariatCrack();
      this._showRope(origin, sw.position, 0.25);
      this.particles?.burst(sw.position, 10, { speed: 2, upBias: 1.5, life: 0.35, size: 0.3 });
      return 'switch';
    }

    let target = null, bestDist = MELEE_RANGE;
    for (const d of this.world.damageables) {
      const dist = this.player.position.distanceTo(d.position);
      if (dist < bestDist && this._inCone(origin, d.position, forward, MELEE_RANGE, 0.25)) {
        target = d; bestDist = dist;
      }
    }
    if (target) {
      target.onHit(18, 'lariat');
      this.sfx.robotDamage();
      this._showRope(origin, target.position, 0.15);
      this.particles?.burst(target.position, 8, { speed: 2.5, upBias: 1.5, life: 0.3, size: 0.25 });
      return 'hit';
    }

    this.sfx.lariatCrack();
    return 'miss';
  }

  _inCone(origin, targetPos, forward, maxDist, minDot = AIM_CONE_DOT) {
    const to = targetPos.clone().sub(origin);
    const dist = to.length();
    if (dist > maxDist) return false;
    if (dist < 0.01) return true;
    to.normalize();
    return to.dot(forward) > minDot;
  }

  _showRope(from, to, duration) {
    this.ropeTimer = duration;
    this.ropeMesh.visible = true;
    this.ropeMesh.position.copy(from);
    const delta = to.clone().sub(from);
    const len = delta.length();
    this.ropeMesh.scale.set(1, len, 1);
    this.ropeMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
  }

  update(dt) {
    if (this.cooldown > 0) this.cooldown -= dt;
    if (this.ropeTimer > 0) {
      this.ropeTimer -= dt;
      if (this.ropeTimer <= 0) this.ropeMesh.visible = false;
    }
  }

  dispose() {
    this.scene.remove(this.ropeMesh);
    this.ropeMesh.geometry.dispose();
    this.ropeMesh.material.dispose();
  }
}
