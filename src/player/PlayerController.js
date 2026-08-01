import * as THREE from 'three';
import { clamp, damp, dampAngle } from '../utils/MathUtils.js';

export const PlayerState = {
  GROUNDED: 'grounded',
  AIRBORNE: 'airborne',
  DODGING: 'dodging',
  BOOT_SLAM: 'bootSlam',
  STUNNED: 'stunned',
  GRAPPLING: 'grappling',
};

const STEP_SNAP = 0.55;
const GROUND_EPS = 0.02;

export const PlayerTuning = {
  radius: 0.42,
  height: 1.7,
  walkSpeed: 3.6,
  runSpeed: 8.2,
  groundAccel: 55,
  groundDecel: 60,
  airAccel: 26,
  turnLambda: 18,
  gravity: -32,
  fallGravityMult: 1.55,
  lowJumpMult: 2.6,
  jumpVelocity: 10.2,
  doubleJumpVelocity: 9.2,
  maxFallSpeed: -34,
  coyoteTime: 0.12,
  jumpBufferTime: 0.15,
  dodgeSpeed: 13.5,
  dodgeDuration: 0.26,
  dodgeCooldown: 0.45,
  dodgeIFrames: 0.2,
  bootSlamSpeed: -26,
  bootSlamRadius: 3.4,
  bootSlamMinAirTime: 0.08,
  slideMaxSpeed: 9,
  slideAccel: 14,
  knockbackDrag: 6,
  voidY: -40,
  grapplePullSpeed: 17,
  grappleReleaseDist: 1.6,
  grappleMaxDuration: 1.6,
  grappleReleaseBoost: 1.15,
};

export class PlayerController {
  constructor(collisionWorld, tuning = PlayerTuning) {
    this.world = collisionWorld;
    this.t = tuning;

    this.position = new THREE.Vector3(0, 2, 0);
    this.velocity = new THREE.Vector3();
    this.facingYaw = 0;

    this.state = PlayerState.AIRBORNE;
    this.grounded = false;
    this.groundNormal = new THREE.Vector3(0, 1, 0);
    this.currentPlatform = null;
    this.onSlideSurface = false;

    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.jumpsRemaining = 2;
    this.jumpHeld = false;
    this.jumpCutAvailable = false;

    this.dodgeTimer = 0;
    this.dodgeCooldownTimer = 0;
    this.dodgeDir = new THREE.Vector3(0, 0, 1);
    this.invulnerable = false;
    this.debugInvulnerable = false;

    this.bootSlamAirTimer = 0;
    this.bootSlamLanded = false;
    this.bootSlamShockwaveCallback = null;

    this.knockbackVelocity = new THREE.Vector3();
    this.stunTimer = 0;

    this.airTime = 0;
    this.landedThisFrame = false;
    this.justJumpedThisFrame = false;
    this.lastCheckpoint = new THREE.Vector3(0, 2, 0);
    this.lastCheckpointYaw = 0;
    this.health = 100;
    this.maxHealth = 100;
    this.energy = 100;
    this.maxEnergy = 100;
    this.dead = false;

    this.onLand = null;
    this.onGrappleStart = null;
    this.onJump = null;
    this.onBootSlamImpact = null;
    this.onDodgeStart = null;
    this.onDamaged = null;
    this.onRespawn = null;
    this.onFootstep = null;
    this._distSinceStep = 0;
  }

  setCheckpoint(position, yaw = this.facingYaw) {
    this.lastCheckpoint.copy(position);
    this.lastCheckpointYaw = yaw;
  }

  teleport(position, yaw = this.facingYaw) {
    this.position.copy(position);
    this.velocity.set(0, 0, 0);
    this.facingYaw = yaw;
    this.grounded = false;
    this.state = PlayerState.AIRBORNE;
  }

  respawn() {
    this.position.copy(this.lastCheckpoint);
    this.facingYaw = this.lastCheckpointYaw;
    this.velocity.set(0, 0, 0);
    this.knockbackVelocity.set(0, 0, 0);
    this.state = PlayerState.AIRBORNE;
    this.grounded = false;
    this.jumpsRemaining = 2;
    this.health = this.maxHealth;
    this.dead = false;
    if (this.onRespawn) this.onRespawn();
  }

  applyKnockback(vec) {
    this.knockbackVelocity.add(vec);
    this.state = PlayerState.STUNNED;
    this.stunTimer = 0.35;
    this.grounded = false;
  }

  applyDamage(amount) {
    if (this.invulnerable || this.debugInvulnerable || this.dead) return;
    this.health = clamp(this.health - amount, 0, this.maxHealth);
    if (this.onDamaged) this.onDamaged(amount);
    if (this.health <= 0) {
      this.dead = true;
    }
  }

  requestJump() { this.jumpBufferTimer = this.t.jumpBufferTime; }
  requestDodge() { this._dodgeRequested = true; }
  requestBootSlam() { this._bootSlamRequested = true; }

  startGrapple(anchorPosition) {
    this.state = PlayerState.GRAPPLING;
    this.grappleAnchor = anchorPosition.clone();
    this.grappleTimer = 0;
    this.grounded = false;
    this.currentPlatform = null;
    if (this.onGrappleStart) this.onGrappleStart(anchorPosition);
  }

  _releaseGrapple(boost = true) {
    if (boost) {
      const dir = this.velocity.clone();
      if (dir.lengthSq() > 0.01) {
        dir.normalize();
        const speed = this.velocity.length() * this.t.grappleReleaseBoost;
        this.velocity.copy(dir).multiplyScalar(speed);
      }
      this.velocity.y = Math.max(this.velocity.y, 2.5);
    }
    this.state = PlayerState.AIRBORNE;
    this.grappleAnchor = null;
  }

  fixedUpdate(dt, input, cameraYaw) {
    const t = this.t;
    this.landedThisFrame = false;
    this.justJumpedThisFrame = false;

    if (this.dead) return;

    if (input.jumpPressed) this.requestJump();
    if (input.dodgePressed) this.requestDodge();
    if (input.bootSlamPressed) this.requestBootSlam();
    this.jumpHeld = input.jumpHeld;

    if (this.jumpBufferTimer > 0) this.jumpBufferTimer -= dt;
    if (this.coyoteTimer > 0) this.coyoteTimer -= dt;
    if (this.dodgeCooldownTimer > 0) this.dodgeCooldownTimer -= dt;
    if (this.stunTimer > 0) this.stunTimer -= dt;

    // ---- State transition requests (dodge / boot slam) ----
    if (this._dodgeRequested && this.dodgeCooldownTimer <= 0 && this.state !== PlayerState.DODGING && this.state !== PlayerState.BOOT_SLAM) {
      this._startDodge(input, cameraYaw);
    }
    this._dodgeRequested = false;

    if (this._bootSlamRequested && !this.grounded && this.state !== PlayerState.BOOT_SLAM && this.airTime > t.bootSlamMinAirTime) {
      this.state = PlayerState.BOOT_SLAM;
      this.velocity.set(0, t.bootSlamSpeed, 0);
      this.bootSlamLanded = false;
    }
    this._bootSlamRequested = false;

    switch (this.state) {
      case PlayerState.DODGING: this._updateDodge(dt); break;
      case PlayerState.BOOT_SLAM: this._updateBootSlam(dt, input, cameraYaw); break;
      case PlayerState.STUNNED: this._updateStunned(dt); break;
      case PlayerState.GRAPPLING: this._updateGrapple(dt); break;
      default: this._updateNormal(dt, input, cameraYaw); break;
    }

    if (this.state !== PlayerState.GRAPPLING) this._integrateAndCollide(dt);
    this._updateFacing(dt, input, cameraYaw);

    if (this.position.y < t.voidY) {
      this.respawn();
    }
  }

  _desiredHorizontalVelocity(input, cameraYaw, speedScale = 1) {
    const t = this.t;
    if (input.moveMagnitude <= 0.001) return { vx: 0, vz: 0, mag: 0, dirYaw: this.facingYaw };
    // input.x = strafe, input.y = forward, both camera-relative
    const worldDirX = Math.sin(cameraYaw) * input.moveY + Math.cos(cameraYaw) * input.moveX;
    const worldDirZ = Math.cos(cameraYaw) * input.moveY - Math.sin(cameraYaw) * input.moveX;
    const len = Math.hypot(worldDirX, worldDirZ) || 1;
    const nx = worldDirX / len, nz = worldDirZ / len;
    const speed = THREE.MathUtils.lerp(t.walkSpeed, t.runSpeed, input.moveMagnitude) * speedScale;
    return { vx: nx * speed, vz: nz * speed, mag: input.moveMagnitude, dirYaw: Math.atan2(nx, nz) };
  }

  _updateNormal(dt, input, cameraYaw) {
    const t = this.t;
    const wasGrounded = this.grounded;

    // Jump execution (buffered + coyote)
    const canJump = this.jumpBufferTimer > 0 && (this.grounded || this.coyoteTimer > 0 || this.jumpsRemaining > 0);
    if (canJump && (this.grounded || this.coyoteTimer > 0 || this.jumpsRemaining > 0)) {
      const usingCoyoteOrGround = this.grounded || this.coyoteTimer > 0;
      if (usingCoyoteOrGround || this.jumpsRemaining > 0) {
        const vel = usingCoyoteOrGround ? t.jumpVelocity : t.doubleJumpVelocity;
        this.velocity.y = vel;
        this.grounded = false;
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
        this.jumpsRemaining = usingCoyoteOrGround ? Math.max(0, this.jumpsRemaining - 1) : this.jumpsRemaining - 1;
        this.state = PlayerState.AIRBORNE;
        this.jumpCutAvailable = true;
        this.justJumpedThisFrame = true;
        this.airTime = 0;
        if (this.onJump) this.onJump(usingCoyoteOrGround ? 1 : 2);
      }
    }

    // Variable jump height: cut velocity if button released while ascending
    if (this.jumpCutAvailable && !this.jumpHeld && this.velocity.y > 0) {
      this.velocity.y *= 0.5;
      this.jumpCutAvailable = false;
    }

    // Horizontal movement
    const onSteep = this.grounded && this.onSlideSurface;
    if (onSteep) {
      // Steep slope: slide downhill, clamp terminal speed, minimal player steering.
      const downhill = this._slideDir || new THREE.Vector3(0, 0, 1);
      const targetSpeed = t.slideMaxSpeed;
      const curSpeed = Math.hypot(this.velocity.x, this.velocity.z);
      const newSpeed = Math.min(targetSpeed, curSpeed + t.slideAccel * dt);
      this.velocity.x = downhill.x * newSpeed;
      this.velocity.z = downhill.z * newSpeed;
    } else {
      const desired = this._desiredHorizontalVelocity(input, cameraYaw);
      if (this.grounded) {
        const accel = desired.mag > 0.001 ? t.groundAccel : t.groundDecel;
        this.velocity.x = damp(this.velocity.x, desired.vx, accel * 0.18, dt);
        this.velocity.z = damp(this.velocity.z, desired.vz, accel * 0.18, dt);
        if (desired.mag <= 0.001 && Math.hypot(this.velocity.x, this.velocity.z) < 0.04) {
          this.velocity.x = 0; this.velocity.z = 0;
        }
      } else {
        // Air control: steer without fully overriding momentum.
        const curSpeed = Math.hypot(this.velocity.x, this.velocity.z);
        this.velocity.x += (desired.vx - this.velocity.x) * clamp(t.airAccel * dt / Math.max(1, curSpeed * 0.3), 0, 1) * (desired.mag > 0 ? 1 : 0.3);
        this.velocity.z += (desired.vz - this.velocity.z) * clamp(t.airAccel * dt / Math.max(1, curSpeed * 0.3), 0, 1) * (desired.mag > 0 ? 1 : 0.3);
        const maxAirSpeed = Math.max(curSpeed, t.runSpeed * 1.05);
        const newSpeed = Math.hypot(this.velocity.x, this.velocity.z);
        if (newSpeed > maxAirSpeed && newSpeed > 0.001) {
          const s = maxAirSpeed / newSpeed;
          this.velocity.x *= s; this.velocity.z *= s;
        }
      }
    }

    // Gravity
    if (!this.grounded) {
      const g = this.velocity.y > 0 ? t.gravity : t.gravity * t.fallGravityMult;
      this.velocity.y = Math.max(t.maxFallSpeed, this.velocity.y + g * dt);
      this.airTime += dt;
    } else {
      this.airTime = 0;
      if (this.velocity.y < 0) this.velocity.y = 0;
    }

    if (wasGrounded && !this.grounded) {
      // just left ground this frame via ground-query below; coyote handled after integrate
    }
  }

  _startDodge(input, cameraYaw) {
    const t = this.t;
    let dir;
    if (input.moveMagnitude > 0.05) {
      const d = this._desiredHorizontalVelocity(input, cameraYaw);
      dir = new THREE.Vector3(d.vx, 0, d.vz).normalize();
    } else {
      dir = new THREE.Vector3(Math.sin(this.facingYaw), 0, Math.cos(this.facingYaw));
    }
    this.dodgeDir.copy(dir);
    this.state = PlayerState.DODGING;
    this.dodgeTimer = t.dodgeDuration;
    this.dodgeCooldownTimer = t.dodgeCooldown;
    this.invulnerable = true;
    this.velocity.x = dir.x * t.dodgeSpeed;
    this.velocity.z = dir.z * t.dodgeSpeed;
    if (this.grounded) this.velocity.y = 0;
    if (this.onDodgeStart) this.onDodgeStart();
  }

  _updateDodge(dt) {
    const t = this.t;
    this.dodgeTimer -= dt;
    if (!this.grounded) {
      this.velocity.y = Math.max(t.maxFallSpeed, this.velocity.y + t.gravity * dt);
    }
    const decel = 1 - dt / Math.max(dt, this.dodgeTimer + dt);
    if (this.dodgeTimer <= t.dodgeDuration - t.dodgeIFrames) this.invulnerable = false;
    if (this.dodgeTimer <= 0) {
      this.state = this.grounded ? PlayerState.GROUNDED : PlayerState.AIRBORNE;
      this.invulnerable = false;
      this.velocity.x *= 0.55;
      this.velocity.z *= 0.55;
    }
  }

  _updateBootSlam(dt, input, cameraYaw) {
    const t = this.t;
    if (!this.grounded) {
      this.velocity.y = Math.max(t.maxFallSpeed * 1.3, this.velocity.y + t.gravity * 1.6 * dt);
      this.velocity.x = damp(this.velocity.x, 0, 8, dt);
      this.velocity.z = damp(this.velocity.z, 0, 8, dt);
    } else if (!this.bootSlamLanded) {
      this.bootSlamLanded = true;
      this.velocity.set(0, 0, 0);
      if (this.onBootSlamImpact) this.onBootSlamImpact(this.position, t.bootSlamRadius);
      this._bootSlamRecovery = 0.22;
    } else {
      this._bootSlamRecovery -= dt;
      if (this._bootSlamRecovery <= 0) {
        this.state = PlayerState.GROUNDED;
      }
    }
  }

  _updateGrapple(dt) {
    const t = this.t;
    this.grappleTimer += dt;
    const toAnchor = this.grappleAnchor.clone().sub(this.position);
    const dist = toAnchor.length();

    if (dist < t.grappleReleaseDist || this.grappleTimer > t.grappleMaxDuration || this._dodgeRequested || this.jumpBufferTimer > 0) {
      this.jumpBufferTimer = 0;
      this._dodgeRequested = false;
      this._releaseGrapple(true);
      return;
    }

    const dir = toAnchor.multiplyScalar(1 / Math.max(0.0001, dist));
    this.velocity.copy(dir).multiplyScalar(t.grapplePullSpeed);
    this.position.addScaledVector(this.velocity, dt);
    this.world.resolveHorizontal(this.position, t.radius, this.position.y + 0.1, this.position.y + t.height - 0.1);
  }

  _updateStunned(dt) {
    const t = this.t;
    this.knockbackVelocity.multiplyScalar(Math.max(0, 1 - t.knockbackDrag * dt));
    this.velocity.x = this.knockbackVelocity.x;
    this.velocity.z = this.knockbackVelocity.z;
    if (!this.grounded) {
      this.velocity.y = Math.max(t.maxFallSpeed, this.velocity.y + t.gravity * dt);
    } else if (this.stunTimer <= 0) {
      this.velocity.y = 0;
    }
    if (this.stunTimer <= 0 && this.knockbackVelocity.length() < 0.5) {
      this.state = this.grounded ? PlayerState.GROUNDED : PlayerState.AIRBORNE;
    }
  }

  _integrateAndCollide(dt) {
    const t = this.t;
    const world = this.world;

    // Carry along current platform first (if any) so riding feels stable.
    if (this.currentPlatform && this.grounded) {
      const p = this.currentPlatform;
      this.position.x += p.velocity.x * dt;
      this.position.y += p.velocity.y * dt;
      this.position.z += p.velocity.z * dt;
    }

    // Horizontal integration + wall resolution
    this.position.x += this.velocity.x * dt;
    this.position.z += this.velocity.z * dt;
    world.resolveHorizontal(this.position, t.radius, this.position.y + 0.05, this.position.y + t.height);

    // Vertical integration
    const prevY = this.position.y;
    this.position.y += this.velocity.y * dt;

    const ground = world.queryGround(this.position.x, this.position.z, t.radius, prevY);
    const wasGrounded = this.grounded;

    if (ground) {
      const gap = this.position.y - ground.height;
      const steppingDown = wasGrounded && this.velocity.y <= 0 && gap < STEP_SNAP;
      const sinking = this.position.y <= ground.height + GROUND_EPS && this.velocity.y <= 0;
      if (sinking || steppingDown) {
        this.position.y = ground.height;
        this.velocity.y = 0;
        this.grounded = true;
        this.onSlideSurface = !ground.walkable;
        this._slideDir = ground.ramp ? world.rampDownhill(ground.ramp) : null;
        this.currentPlatform = ground.platform;
      } else {
        this.grounded = false;
        this.currentPlatform = null;
        this.onSlideSurface = false;
      }
    } else {
      this.grounded = false;
      this.currentPlatform = null;
      this.onSlideSurface = false;
    }

    if (wasGrounded && !this.grounded) {
      this.coyoteTimer = t.coyoteTime;
    }
    if (this.grounded) {
      this.jumpsRemaining = 2;
      this.jumpCutAvailable = false;
      if (!wasGrounded) {
        this.landedThisFrame = true;
        if (this.onLand) this.onLand(Math.abs(this.velocity.y) + Math.abs(prevY - this.position.y) * 10);
      }
    }

    if (this.state === PlayerState.AIRBORNE && this.grounded) this.state = PlayerState.GROUNDED;
    if (this.state === PlayerState.GROUNDED && !this.grounded) this.state = PlayerState.AIRBORNE;

    const hazard = world.isInHazard(this.position);
    if (hazard === 'void') this.respawn();
    else if (hazard === 'damage') this.applyDamage(999);
  }

  _updateFacing(dt, input, cameraYaw) {
    const speed = Math.hypot(this.velocity.x, this.velocity.z);
    if (speed > 0.35 && this.state !== PlayerState.STUNNED) {
      const targetYaw = Math.atan2(this.velocity.x, this.velocity.z);
      this.facingYaw = dampAngle(this.facingYaw, targetYaw, this.t.turnLambda, dt);
    }
    this._distSinceStep += speed * dt;
    const stepInterval = speed > this.t.runSpeed * 0.7 ? 2.6 : 3.6;
    if (this.grounded && this._distSinceStep > stepInterval) {
      this._distSinceStep = 0;
      if (this.onFootstep) this.onFootstep();
    }
  }

  get speed() { return Math.hypot(this.velocity.x, this.velocity.z); }
}
