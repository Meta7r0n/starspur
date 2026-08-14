import * as THREE from 'three';
import { clamp, damp, dampAngle, angleDelta } from '../utils/MathUtils.js';

const MIN_PITCH = THREE.MathUtils.degToRad(-68);
const MAX_PITCH = THREE.MathUtils.degToRad(78);
const MIN_DIST = 2.6;
const MAX_DIST = 11.5;

function rayAABBDistance(origin, dir, min, max) {
  let tmin = 0, tmax = Infinity;
  for (const axis of ['x', 'y', 'z']) {
    const o = origin[axis], d = dir[axis];
    if (Math.abs(d) < 1e-9) {
      if (o < min[axis] || o > max[axis]) return Infinity;
    } else {
      let t1 = (min[axis] - o) / d;
      let t2 = (max[axis] - o) / d;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) return Infinity;
    }
  }
  return tmin >= 0 ? tmin : Infinity;
}

// Third-person orbital camera with smoothed follow, collision/occlusion
// avoidance, adjustable distance/angle, and a manual recenter.
export class OrbitCamera {
  constructor(camera, world) {
    this.camera = camera;
    this.world = world;
    this.yaw = Math.PI;
    this.pitch = THREE.MathUtils.degToRad(18);
    this.targetDistance = 6.5;
    this.currentDistance = 6.5;
    this.pivotHeight = 1.35;
    this.lookAtSmoothed = new THREE.Vector3();
    this._recenterTimer = 0;
    this.shakeTrauma = 0;
    this._initialized = false;
  }

  recenterBehind(facingYaw) {
    this._recenterTargetYaw = facingYaw + Math.PI;
    this._recentering = true;
  }

  addShake(amount) {
    this.shakeTrauma = clamp(this.shakeTrauma + amount, 0, 1);
  }

  update(dt, playerPosition, input, facingYaw) {
    const { dx, dy } = input.consumeLookDelta();
    const wheel = input.consumeWheel();

    if (!this._initialized) {
      this.lookAtSmoothed.copy(playerPosition).y += this.pivotHeight;
      this._initialized = true;
    }

    if (Math.abs(dx) > 0.001 || Math.abs(dy) > 0.001) {
      this.yaw -= dx * 0.0028;
      // Moving the mouse down (positive movementY) should tilt the look
      // direction down, i.e. pitch should increase (forward.y = -sin(pitch)
      // becomes more negative) for the non-inverted default. `-=` here was
      // backwards - it made the camera look up when the mouse moved down.
      this.pitch += dy * 0.0028;
      this._recentering = false;
    }
    this.pitch = clamp(this.pitch, MIN_PITCH, MAX_PITCH);

    if (input.justPressed('recenterCamera')) this.recenterBehind(facingYaw);
    if (this._recentering) {
      this.yaw = dampAngle(this.yaw, this._recenterTargetYaw, 6, dt);
      if (Math.abs(angleDelta(this.yaw, this._recenterTargetYaw)) < 0.02) {
        this._recentering = false;
      }
    }

    if (wheel !== 0) {
      this.targetDistance = clamp(this.targetDistance + wheel * 0.0026, MIN_DIST, MAX_DIST);
    }

    // Smooth follow target (slightly above player's feet).
    const desiredLookAt = new THREE.Vector3(playerPosition.x, playerPosition.y + this.pivotHeight, playerPosition.z);
    this.lookAtSmoothed.x = damp(this.lookAtSmoothed.x, desiredLookAt.x, 14, dt);
    this.lookAtSmoothed.y = damp(this.lookAtSmoothed.y, desiredLookAt.y, 10, dt);
    this.lookAtSmoothed.z = damp(this.lookAtSmoothed.z, desiredLookAt.z, 14, dt);

    // Ideal (uncollided) offset direction.
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const dir = new THREE.Vector3(Math.sin(this.yaw) * cp, sp, Math.cos(this.yaw) * cp);

    // Occlusion: raycast from pivot toward camera, clamp distance if blocked.
    let allowedDist = this.targetDistance;
    const rayOrigin = this.lookAtSmoothed;
    for (const c of this.world.staticColliders) {
      if (c.type !== 'box' || !c.wall) continue;
      const minPad = new THREE.Vector3(c.min.x - 0.25, c.min.y - 0.25, c.min.z - 0.25);
      const maxPad = new THREE.Vector3(c.max.x + 0.25, c.max.y + 0.25, c.max.z + 0.25);
      const hitT = rayAABBDistance(rayOrigin, dir, minPad, maxPad);
      if (hitT < allowedDist) allowedDist = Math.max(MIN_DIST * 0.5, hitT - 0.15);
    }

    // Snap in fast to avoid clipping, ease back out slowly to avoid pop/jitter.
    if (allowedDist < this.currentDistance) {
      this.currentDistance = damp(this.currentDistance, allowedDist, 24, dt);
    } else {
      this.currentDistance = damp(this.currentDistance, allowedDist, 5, dt);
    }
    this.currentDistance = clamp(this.currentDistance, MIN_DIST * 0.5, MAX_DIST);

    let shakeOffset = new THREE.Vector3();
    if (this.shakeTrauma > 0.001) {
      const s = this.shakeTrauma * this.shakeTrauma;
      shakeOffset.set((Math.random() - 0.5) * s * 0.3, (Math.random() - 0.5) * s * 0.3, 0);
      this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 1.6);
    }

    const camPos = rayOrigin.clone().addScaledVector(dir, this.currentDistance).add(shakeOffset);
    this.camera.position.copy(camPos);
    this.camera.lookAt(rayOrigin);
  }
}
