import * as THREE from 'three';
import { damp, clamp } from '../utils/MathUtils.js';
import { PlayerState } from './PlayerController.js';

// Drives the grouped procedural rig from PlayerModel based on controller
// state. All motion is sine/lerp-driven (no baked animation clips).
export class PlayerAnimator {
  constructor(model) {
    this.model = model;
    this.phase = 0;
    this.leanX = 0;
    this.leanZ = 0;
    this.squash = 1;
    this.bootPulse = 0;
    this.armSwingOverrideTimer = 0;
  }

  triggerLariatSwing() { this.armSwingOverrideTimer = 0.35; }

  update(dt, controller) {
    const m = this.model;
    const speed = controller.speed;
    const speedT = clamp(speed / controller.t.runSpeed, 0, 1);

    if (controller.grounded && speed > 0.2) {
      this.phase += dt * (6 + speedT * 7);
    } else if (!controller.grounded) {
      this.phase += dt * 4;
    }

    m.root.position.set(controller.position.x, controller.position.y, controller.position.z);
    m.root.rotation.y = controller.facingYaw;

    // Squash/stretch feedback for jump/land/bootslam.
    let targetSquash = 1;
    if (controller.state === PlayerState.BOOT_SLAM) targetSquash = controller.bootSlamLanded ? 1.25 : 0.85;
    else if (!controller.grounded && controller.velocity.y > 2) targetSquash = 0.92;
    else if (!controller.grounded && controller.velocity.y < -2) targetSquash = 1.06;
    this.squash = damp(this.squash, targetSquash, 10, dt);
    m.hips.scale.set(1 / Math.sqrt(this.squash), this.squash, 1 / Math.sqrt(this.squash));

    // Bob while idle/walking
    const bob = controller.grounded ? Math.sin(this.phase) * 0.02 * (0.3 + speedT) : 0;
    m.hips.position.y = 0.95 + bob;

    if (controller.state === PlayerState.DODGING) {
      this._poseDodge(dt);
    } else if (controller.state === PlayerState.BOOT_SLAM) {
      this._poseBootSlam(controller);
    } else if (controller.state === PlayerState.GRAPPLING) {
      this._poseGrapple(dt);
    } else if (!controller.grounded) {
      this._poseAirborne(controller);
    } else {
      this._poseLocomotion(speedT, controller);
    }

    if (this.armSwingOverrideTimer > 0) {
      this.armSwingOverrideTimer -= dt;
      const t = 1 - this.armSwingOverrideTimer / 0.35;
      const swing = Math.sin(t * Math.PI) * 2.4;
      m.armL.rotation.x = -swing;
    }

    // Lean into turns / horizontal velocity direction relative to facing.
    const localX = controller.velocity.x * Math.cos(-controller.facingYaw) - controller.velocity.z * Math.sin(-controller.facingYaw);
    this.leanZ = damp(this.leanZ, clamp(-localX * 0.05, -0.25, 0.25), 8, dt);
    m.hips.rotation.z = this.leanZ;
  }

  _poseLocomotion(speedT, controller) {
    const m = this.model;
    const amp = 0.55 + speedT * 0.5;
    const swing = Math.sin(this.phase) * amp * (controller.speed > 0.15 ? 1 : 0.06);
    m.legL.rotation.x = swing;
    m.legR.rotation.x = -swing;
    m.armR.rotation.x = damp(m.armR.rotation.x, -swing * 0.8, 14, 1 / 60);
    m.armL.rotation.x = damp(m.armL.rotation.x, swing * 0.8, 14, 1 / 60);
    m.hips.rotation.x = damp(m.hips.rotation.x, -Math.abs(Math.cos(this.phase)) * 0.03 * (controller.speed > 0.15 ? 1 : 0), 10, 1 / 60);
  }

  _poseAirborne(controller) {
    const m = this.model;
    const rising = controller.velocity.y > 0;
    m.legL.rotation.x = damp(m.legL.rotation.x, rising ? -0.5 : 0.35, 10, 1 / 60);
    m.legR.rotation.x = damp(m.legR.rotation.x, rising ? -0.35 : 0.5, 10, 1 / 60);
    m.armL.rotation.x = damp(m.armL.rotation.x, -0.9, 10, 1 / 60);
    m.armR.rotation.x = damp(m.armR.rotation.x, -0.6, 10, 1 / 60);
    m.hips.rotation.x = damp(m.hips.rotation.x, rising ? -0.08 : 0.1, 10, 1 / 60);
  }

  _poseDodge(dt) {
    const m = this.model;
    m.hips.rotation.x = damp(m.hips.rotation.x, 0.55, 20, dt);
    m.legL.rotation.x = damp(m.legL.rotation.x, 0.3, 20, dt);
    m.legR.rotation.x = damp(m.legR.rotation.x, 0.3, 20, dt);
    m.armL.rotation.x = damp(m.armL.rotation.x, -0.6, 20, dt);
    m.armR.rotation.x = damp(m.armR.rotation.x, -0.6, 20, dt);
  }

  _poseGrapple(dt) {
    const m = this.model;
    m.armL.rotation.x = damp(m.armL.rotation.x, -2.6, 20, dt);
    m.armR.rotation.x = damp(m.armR.rotation.x, -0.6, 20, dt);
    m.legL.rotation.x = damp(m.legL.rotation.x, -0.3, 12, dt);
    m.legR.rotation.x = damp(m.legR.rotation.x, 0.3, 12, dt);
    m.hips.rotation.x = damp(m.hips.rotation.x, -0.15, 12, dt);
  }

  _poseBootSlam(controller) {
    const m = this.model;
    if (!controller.bootSlamLanded) {
      m.legL.rotation.x = damp(m.legL.rotation.x, 0.15, 16, 1 / 60);
      m.legR.rotation.x = damp(m.legR.rotation.x, 0.15, 16, 1 / 60);
      m.armL.rotation.x = damp(m.armL.rotation.x, -1.9, 16, 1 / 60);
      m.armR.rotation.x = damp(m.armR.rotation.x, -1.9, 16, 1 / 60);
      m.hips.rotation.x = damp(m.hips.rotation.x, 0.25, 16, 1 / 60);
    } else {
      m.legL.rotation.x = damp(m.legL.rotation.x, 0.45, 12, 1 / 60);
      m.legR.rotation.x = damp(m.legR.rotation.x, 0.45, 12, 1 / 60);
      m.armL.rotation.x = damp(m.armL.rotation.x, 0.2, 12, 1 / 60);
      m.armR.rotation.x = damp(m.armR.rotation.x, 0.2, 12, 1 / 60);
    }
  }
}
