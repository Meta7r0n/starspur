import * as THREE from 'three';

const GROUND_PROBE_SAMPLES = [
  [0, 0],
  [0.7, 0], [-0.7, 0], [0, 0.7], [0, -0.7],
];

const MAX_WALKABLE_ANGLE_DEG = 48;

function boxHasXZOverlap(box, x, z, pad = 0) {
  return x >= box.min.x - pad && x <= box.max.x + pad && z >= box.min.z - pad && z <= box.max.z + pad;
}

// Slab-method ray-vs-AABB intersection; returns the entry distance along
// `dir` or Infinity if the ray misses. Shared by camera occlusion and enemy
// line-of-sight checks.
function rayBoxDistance(origin, dir, min, max) {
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

// A minimal, purpose-built collision system for a stylized platformer: no
// external physics engine, just box/ramp ground probing + cylinder-vs-box
// wall resolution, tuned for readable, non-jittery platforming.
export class CollisionWorld {
  constructor() {
    this.staticColliders = []; // { type:'box'|'ramp', min, max, ground, wall, tag, walkable, normal, angleDeg }
    this.platforms = [];       // { object3D, halfExtents, prevPos, velocity, ground, wall }
    this.grapplePoints = [];   // THREE.Vector3-tagged anchors for the lariat
    this.hazards = [];         // { min, max, kind: 'lava'|'void'|'damage' }
    this.interactables = [];   // { position, radius, onActivate(source), tag }
    this.damageables = [];     // { position, radius, onHit(damage, source), tag }
    this.ricochetSurfaces = []; // static box colliders tagged as reflective
    this.bootSlamTargets = []; // { position, radius, onSlam(playerPos) }
    this.proximityZones = [];  // { position, radius, prompt, onInteract() } - walk up + press E
  }

  addProximityZone(position, radius, prompt, onInteract) {
    const z = { position, radius, prompt, onInteract };
    this.proximityZones.push(z);
    return z;
  }

  removeProximityZone(z) {
    const i = this.proximityZones.indexOf(z);
    if (i >= 0) this.proximityZones.splice(i, 1);
  }

  findNearestProximityZone(position) {
    let best = null, bestDist = Infinity;
    for (const z of this.proximityZones) {
      const d = position.distanceTo(z.position);
      if (d < z.radius && d < bestDist) { best = z; bestDist = d; }
    }
    return best;
  }

  addBootSlamTarget(position, radius, onSlam) {
    const t = { position, radius, onSlam };
    this.bootSlamTargets.push(t);
    return t;
  }

  triggerBootSlam(position, radius) {
    for (const t of this.bootSlamTargets) {
      if (position.distanceTo(t.position) <= radius + t.radius) t.onSlam(position);
    }
  }

  addInteractable(position, radius, onActivate, tag = null) {
    const i = { position, radius, onActivate, tag };
    this.interactables.push(i);
    return i;
  }

  addDamageable(position, radius, onHit, tag = null) {
    const d = { position, radius, onHit, tag };
    this.damageables.push(d);
    return d;
  }

  removeDamageable(d) {
    const i = this.damageables.indexOf(d);
    if (i >= 0) this.damageables.splice(i, 1);
  }

  removeInteractable(it) {
    const i = this.interactables.indexOf(it);
    if (i >= 0) this.interactables.splice(i, 1);
  }

  findNearestInteractable(position, maxDist) {
    let best = null, bestDist = Infinity;
    for (const it of this.interactables) {
      const d = position.distanceTo(it.position);
      if (d < maxDist + it.radius && d < bestDist) { best = it; bestDist = d; }
    }
    return best;
  }

  addBox({ min, max, ground = true, wall = true, tag = null, reflective = false }) {
    const c = { type: 'box', min: new THREE.Vector3().copy(min), max: new THREE.Vector3().copy(max), ground, wall, tag, reflective };
    this.staticColliders.push(c);
    if (reflective) this.ricochetSurfaces.push(c);
    return c;
  }

  // Sloped top surface across a box footprint. axis 'x' or 'z' selects the
  // direction height changes along; height goes from lowY (at axis-min edge)
  // to highY (at axis-max edge).
  addRamp({ min, max, axis = 'z', lowY, highY, wall = false, tag = null }) {
    const run = axis === 'z' ? (max.z - min.z) : (max.x - min.x);
    const rise = highY - lowY;
    const angleDeg = THREE.MathUtils.radToDeg(Math.atan2(Math.abs(rise), Math.max(0.001, run)));
    const walkable = angleDeg <= MAX_WALKABLE_ANGLE_DEG;
    const c = {
      type: 'ramp', min: new THREE.Vector3().copy(min), max: new THREE.Vector3().copy(max),
      axis, lowY, highY, ground: true, wall, tag, walkable, angleDeg,
    };
    this.staticColliders.push(c);
    return c;
  }

  addPlatform(object3D, halfExtents, { ground = true, wall = false } = {}) {
    const p = {
      object3D, halfExtents: new THREE.Vector3().copy(halfExtents),
      prevPos: object3D.position.clone(), velocity: new THREE.Vector3(), ground, wall,
    };
    this.platforms.push(p);
    return p;
  }

  addGrapplePoint(position, { tag = null, radius = 9 } = {}) {
    const g = { position: position.clone(), tag, radius };
    this.grapplePoints.push(g);
    return g;
  }

  addHazard(min, max, kind = 'void') {
    const h = { min: new THREE.Vector3().copy(min), max: new THREE.Vector3().copy(max), kind };
    this.hazards.push(h);
    return h;
  }

  clear() {
    this.staticColliders.length = 0;
    this.platforms.length = 0;
    this.grapplePoints.length = 0;
    this.hazards.length = 0;
    this.interactables.length = 0;
    this.damageables.length = 0;
    this.ricochetSurfaces.length = 0;
    this.bootSlamTargets.length = 0;
    this.proximityZones.length = 0;
  }

  updatePlatforms(dt) {
    for (const p of this.platforms) {
      const cur = p.object3D.position;
      if (dt > 0) {
        p.velocity.subVectors(cur, p.prevPos).multiplyScalar(1 / dt);
      }
      p.prevPos.copy(cur);
    }
  }

  _platformBox(p) {
    const pos = p.object3D.position;
    return {
      min: new THREE.Vector3(pos.x - p.halfExtents.x, pos.y - p.halfExtents.y, pos.z - p.halfExtents.z),
      max: new THREE.Vector3(pos.x + p.halfExtents.x, pos.y + p.halfExtents.y, pos.z + p.halfExtents.z),
    };
  }

  rampHeightAt(ramp, x, z) {
    const t = ramp.axis === 'z'
      ? THREE.MathUtils.clamp((z - ramp.min.z) / Math.max(0.0001, ramp.max.z - ramp.min.z), 0, 1)
      : THREE.MathUtils.clamp((x - ramp.min.x) / Math.max(0.0001, ramp.max.x - ramp.min.x), 0, 1);
    return THREE.MathUtils.lerp(ramp.lowY, ramp.highY, t);
  }

  rampDownhill(ramp) {
    const dir = new THREE.Vector3();
    const downSign = ramp.highY > ramp.lowY ? -1 : 1;
    if (ramp.axis === 'z') dir.set(0, 0, downSign); else dir.set(downSign, 0, 0);
    return dir;
  }

  // Samples several points around the player's footprint and returns the
  // best ground candidate: { height, normal, platform, walkable, angleDeg, ramp }
  queryGround(centerX, centerZ, radius, referenceY) {
    let best = null;
    const consider = (height, normal, platform, walkable, angleDeg, ramp) => {
      if (height > referenceY + 2.5) return; // ignore ground far above us (e.g. overhangs)
      if (!best || height > best.height) best = { height, normal, platform, walkable, angleDeg, ramp };
    };

    for (const [ox, oz] of GROUND_PROBE_SAMPLES) {
      const x = centerX + ox * radius;
      const z = centerZ + oz * radius;
      for (const c of this.staticColliders) {
        if (!c.ground) continue;
        if (c.type === 'box') {
          if (boxHasXZOverlap(c, x, z)) consider(c.max.y, new THREE.Vector3(0, 1, 0), null, true, 0, null);
        } else if (c.type === 'ramp') {
          if (boxHasXZOverlap(c, x, z)) {
            const h = this.rampHeightAt(c, x, z);
            consider(h, new THREE.Vector3(0, 1, 0), null, c.walkable, c.angleDeg, c);
          }
        }
      }
      for (const p of this.platforms) {
        if (!p.ground) continue;
        const box = this._platformBox(p);
        if (boxHasXZOverlap(box, x, z)) consider(box.max.y, new THREE.Vector3(0, 1, 0), p, true, 0, null);
      }
    }
    return best;
  }

  // Cylinder-vs-box wall resolution. Mutates and returns the corrected position.
  resolveHorizontal(position, radius, bottomY, topY, maxIterations = 3) {
    let collided = false;
    for (let iter = 0; iter < maxIterations; iter++) {
      let pushed = false;
      const tryResolve = (box) => {
        if (topY < box.min.y || bottomY > box.max.y) return;
        const closestX = THREE.MathUtils.clamp(position.x, box.min.x, box.max.x);
        const closestZ = THREE.MathUtils.clamp(position.z, box.min.z, box.max.z);
        const dx = position.x - closestX;
        const dz = position.z - closestZ;
        const distSq = dx * dx + dz * dz;
        if (distSq >= radius * radius) return;
        const dist = Math.sqrt(distSq);
        let nx, nz;
        if (dist < 1e-5) {
          // Center is inside the box footprint; push out along the shallowest axis.
          const penLeft = position.x - box.min.x, penRight = box.max.x - position.x;
          const penNear = position.z - box.min.z, penFar = box.max.z - position.z;
          const minX = Math.min(penLeft, penRight);
          const minZ = Math.min(penNear, penFar);
          if (minX < minZ) { nx = penLeft < penRight ? -1 : 1; nz = 0; } else { nx = 0; nz = penNear < penFar ? -1 : 1; }
          position.x += nx * (radius + 0.01);
          position.z += nz * (radius + 0.01);
        } else {
          nx = dx / dist; nz = dz / dist;
          const push = radius - dist;
          position.x += nx * push;
          position.z += nz * push;
        }
        collided = true;
        pushed = true;
      };

      for (const c of this.staticColliders) {
        if (c.wall && c.type === 'box') tryResolve(c);
      }
      for (const p of this.platforms) {
        if (p.wall) tryResolve(this._platformBox(p));
      }
      if (!pushed) break;
    }
    return collided;
  }

  findNearestGrapplePoint(position, maxDist) {
    let best = null, bestDist = Infinity;
    for (const g of this.grapplePoints) {
      const d = position.distanceTo(g.position);
      if (d < maxDist && d < bestDist) { best = g; bestDist = d; }
    }
    return best;
  }

  isInHazard(position) {
    for (const h of this.hazards) {
      if (position.x >= h.min.x && position.x <= h.max.x &&
          position.y >= h.min.y && position.y <= h.max.y &&
          position.z >= h.min.z && position.z <= h.max.z) return h.kind;
    }
    return null;
  }

  // True if nothing solid (a wall box) sits between the two points - used so
  // enemies can't detect/attack the player through walls.
  hasLineOfSight(from, to) {
    const dir = new THREE.Vector3().subVectors(to, from);
    const dist = dir.length();
    if (dist < 1e-4) return true;
    dir.multiplyScalar(1 / dist);
    for (const c of this.staticColliders) {
      if (c.type !== 'box' || !c.wall) continue;
      const hitT = rayBoxDistance(from, dir, c.min, c.max);
      if (hitT < dist - 0.05) return false;
    }
    return true;
  }
}

export const MAX_WALKABLE_ANGLE = MAX_WALKABLE_ANGLE_DEG;
