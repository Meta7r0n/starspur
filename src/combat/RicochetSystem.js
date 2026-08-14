import * as THREE from 'three';

const MAX_BOLTS = 12;
const BOLT_SPEED = 26;
const MAX_BOUNCES = 3;
const MAX_LIFETIME = 2.2;
const BOLT_RADIUS = 0.12;

// Ricochet sidearm: fires an energy bolt that travels in a straight line
// until it hits something. Hits on a damageable or interactable stop it
// immediately; hits on a surface tagged `reflective` bounce it off that
// surface's normal instead, so players can bank shots around corners onto
// switches they can't see directly (the "ricochet puzzle" hook).
export class RicochetSystem {
  constructor(world, player, camera, sfx, particles, scene) {
    this.world = world;
    this.player = player;
    this.camera = camera;
    this.sfx = sfx;
    this.particles = particles;
    this.scene = scene;
    this.cooldown = 0;
    this.bolts = [];

    const geo = new THREE.SphereGeometry(BOLT_RADIUS, 6, 5);
    const mat = new THREE.MeshBasicMaterial({ color: 0xff5a4d });
    this._geo = geo; this._mat = mat;
  }

  canFire() { return this.cooldown <= 0; }

  fire() {
    if (this.cooldown > 0) return false;
    this.cooldown = 0.18;
    if (this.bolts.length >= MAX_BOLTS) {
      const oldest = this.bolts.shift();
      this.scene.remove(oldest.mesh);
    }

    const origin = new THREE.Vector3(this.player.position.x, this.player.position.y + 1.15, this.player.position.z);
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    origin.addScaledVector(dir, 0.6);

    const mesh = new THREE.Mesh(this._geo, this._mat);
    mesh.position.copy(origin);
    this.scene.add(mesh);
    this.bolts.push({ mesh, position: origin.clone(), velocity: dir.multiplyScalar(BOLT_SPEED), bounces: 0, life: 0 });
    this.sfx.ricochetFire();
    return true;
  }

  _reflect(collider, bolt) {
    const c = collider;
    const p = bolt.position;
    const cx = THREE.MathUtils.clamp(p.x, c.min.x, c.max.x);
    const cy = THREE.MathUtils.clamp(p.y, c.min.y, c.max.y);
    const cz = THREE.MathUtils.clamp(p.z, c.min.z, c.max.z);
    const n = new THREE.Vector3(p.x - cx, p.y - cy, p.z - cz);
    if (n.lengthSq() < 1e-6) {
      // The bolt is fully inside the box this step (common for thick walls
      // or oblique entry angles, where the per-step travel distance is less
      // than the box's thickness) - the clamp-to-surface vector degenerates
      // to zero because it's not touching any face yet. Falling back to a
      // fixed (0,1,0) normal here was a real bug: for a level-traveling
      // bolt (vy=0) that's a no-op reflection (v路N=0), so the bolt just
      // silently passed through while burning bounce budget. Use the axis
      // of *shallowest penetration from the box's bounds* instead - the
      // same minimum-translation-vector approach CollisionWorld.
      // resolveHorizontal() already uses for the equivalent "center inside
      // the box" case.
      const penX = Math.min(p.x - c.min.x, c.max.x - p.x);
      const penY = Math.min(p.y - c.min.y, c.max.y - p.y);
      const penZ = Math.min(p.z - c.min.z, c.max.z - p.z);
      if (penX <= penY && penX <= penZ) n.set(p.x - c.min.x < c.max.x - p.x ? -1 : 1, 0, 0);
      else if (penY <= penZ) n.set(0, p.y - c.min.y < c.max.y - p.y ? -1 : 1, 0);
      else n.set(0, 0, p.z - c.min.z < c.max.z - p.z ? -1 : 1);
    } else {
      n.normalize();
    }
    const vDotN = bolt.velocity.dot(n);
    bolt.velocity.addScaledVector(n, -2 * vDotN);
    bolt.position.addScaledVector(n, BOLT_RADIUS + 0.02);
    bolt.bounces++;
    this.sfx.ricochetPing();
    this.particles?.burst(bolt.position, 6, { speed: 1.5, upBias: 1, life: 0.25, size: 0.18 });
  }

  update(dt) {
    if (this.cooldown > 0) this.cooldown -= dt;

    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.life += dt;
      const step = b.velocity.clone().multiplyScalar(dt);
      b.position.add(step);
      b.mesh.position.copy(b.position);

      let hit = false;

      for (const d of this.world.damageables) {
        if (b.position.distanceTo(d.position) < d.radius + BOLT_RADIUS) {
          d.onHit(12, 'ricochet');
          this.sfx.robotDamage();
          this.particles?.burst(b.position, 10, { speed: 2.5, upBias: 1.5, life: 0.3, size: 0.25 });
          hit = true;
          break;
        }
      }

      if (!hit) {
        for (const it of this.world.interactables) {
          if (b.position.distanceTo(it.position) < it.radius + BOLT_RADIUS) {
            it.onActivate('ricochet');
            this.sfx.ricochetPing();
            this.particles?.burst(b.position, 8, { speed: 2, upBias: 1.5, life: 0.3, size: 0.25 });
            hit = true;
            break;
          }
        }
      }

      if (!hit) {
        for (const c of this.world.staticColliders) {
          if (c.type !== 'box') continue;
          const inside = b.position.x > c.min.x - BOLT_RADIUS && b.position.x < c.max.x + BOLT_RADIUS &&
            b.position.y > c.min.y - BOLT_RADIUS && b.position.y < c.max.y + BOLT_RADIUS &&
            b.position.z > c.min.z - BOLT_RADIUS && b.position.z < c.max.z + BOLT_RADIUS;
          if (!inside) continue;
          if (c.reflective && b.bounces < MAX_BOUNCES) {
            this._reflect(c, b);
          } else {
            hit = true;
            this.particles?.burst(b.position, 6, { speed: 1.5, upBias: 1, life: 0.25, size: 0.18 });
          }
          break;
        }
      }

      if (hit || b.life > MAX_LIFETIME || b.bounces > MAX_BOUNCES) {
        this.scene.remove(b.mesh);
        this.bolts.splice(i, 1);
      }
    }
  }

  dispose() {
    for (const b of this.bolts) this.scene.remove(b.mesh);
    this.bolts.length = 0;
    this._geo.dispose();
    this._mat.dispose();
  }
}
