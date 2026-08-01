import * as THREE from 'three';
import { makeMottleTexture, makeHazardStripeTexture } from '../utils/ProceduralTextures.js';
import { Gate, Switch, PressurePlate, Crate, PracticeDummy } from './Interactables.js';
import { EnemyManager } from '../entities/EnemyManager.js';
import { TumbleUnit } from '../entities/TumbleUnit.js';
import { SpurWalker } from '../entities/SpurWalker.js';
import { ClaimJumper } from '../entities/ClaimJumper.js';
import { LanternEye } from '../entities/LanternEye.js';
import { disposeObject3D } from '../utils/DisposeUtils.js';

function boxMesh(w, h, d, color, opts = {}) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const mat = new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.85, metalness: 0.05, ...opts });
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

// A dedicated, level-agnostic proving ground for the movement system:
// flat ground, ramps (walkable + too-steep), stairs, moving platforms,
// a narrow corridor for camera-collision testing, and a void pit for
// respawn testing.
export class TestRange {
  constructor(scene, world, sfx, particles) {
    this.scene = scene;
    this.world = world;
    this.sfx = sfx;
    this.sparkParticles = particles;
    this.group = new THREE.Group();
    this.group.name = 'TestRange';
    scene.add(this.group);
    this.movers = [];
    this.spawnPoint = new THREE.Vector3(0, 2, 6);
    this.checkpoints = [];
    this._build();
  }

  _build() {
    const groundTex = makeMottleTexture(256, '#8a7654', 22);
    groundTex.repeat.set(20, 20);
    const groundMat = new THREE.MeshStandardMaterial({ map: groundTex, flatShading: true, roughness: 0.95 });

    // Main ground slab. Stops short of the void pit (z > 24.7) so that area
    // has no floor collider at all - it's a real hole, not just a hazard
    // trigger sitting underneath solid ground.
    const groundDepth = 44.7;
    const ground = new THREE.Mesh(new THREE.BoxGeometry(60, 1, groundDepth), groundMat);
    ground.position.set(0, -0.5, -20 + groundDepth / 2);
    ground.receiveShadow = true;
    this.group.add(ground);
    this.world.addBox({ min: new THREE.Vector3(-30, -1, -20), max: new THREE.Vector3(30, 0, 24.7) });

    // Perimeter walls (keep player + camera tests bounded)
    this._wall(-30.5, 0, 10, 1, 6, 60);
    this._wall(30.5, 0, 10, 1, 6, 60);
    this._wall(0, 0, -20.5, 60, 6, 1);

    // ---- Ramp: walkable (approx 22deg) ----
    const rampW = boxMesh(4, 0.4, 8, 0xc96a3d);
    rampW.position.set(-10, 1, 4);
    // visually approximate: rotate mesh to match slope for readability
    const riseW = 3, runW = 8;
    rampW.rotation.x = -Math.atan2(riseW, runW);
    rampW.position.y = riseW / 2;
    this.group.add(rampW);
    this.world.addRamp({
      min: new THREE.Vector3(-12, 0, 0), max: new THREE.Vector3(-8, 4, 8),
      axis: 'z', lowY: 0, highY: riseW, tag: 'ramp-walkable',
    });

    // ---- Ramp: too steep (slide test, ~62deg - above the 48deg walkable cap) ----
    const riseS = 5.6, runS = 3;
    const rampS = boxMesh(4, 0.4, runS, 0xff4d4d);
    rampS.rotation.x = -Math.atan2(riseS, runS);
    rampS.position.set(-10, riseS / 2, 11 + runS / 2);
    this.group.add(rampS);
    this.world.addRamp({
      min: new THREE.Vector3(-12, 0, 11), max: new THREE.Vector3(-8, 6, 11 + runS),
      axis: 'z', lowY: 0, highY: riseS, tag: 'ramp-steep',
    });
    // platform at top of steep ramp so it's reachable to test the slide
    const steepTop = boxMesh(4, 1, 3, 0x8a7654);
    steepTop.position.set(-10, riseS - 0.5, 11 + runS + 1.5);
    this.group.add(steepTop);
    this.world.addBox({ min: new THREE.Vector3(-12, riseS - 1, 11 + runS), max: new THREE.Vector3(-8, riseS, 11 + runS + 3) });

    // ---- Stairs (step-snap test) ----
    for (let i = 0; i < 6; i++) {
      const step = boxMesh(4, 0.5, 1.4, 0xb08a5a);
      step.position.set(10, 0.25 + i * 0.5, -2 - i * 1.4);
      this.group.add(step);
      this.world.addBox({
        min: new THREE.Vector3(8, i * 0.5, -2.7 - i * 1.4),
        max: new THREE.Vector3(12, 0.5 + i * 0.5, -1.3 - i * 1.4),
      });
    }

    // ---- Floating ledges (gap jump + ledge forgiveness test) ----
    const ledgeYs = [0.5, 0.9, 0.5];
    for (let i = 0; i < 3; i++) {
      const ledge = boxMesh(2.6, 0.6, 2.6, 0x6f8f9c);
      ledge.position.set(2 + i * 4.2, ledgeYs[i] + 0.3, 24 + i * 0.4);
      this.group.add(ledge);
      this.world.addBox({
        min: new THREE.Vector3(ledge.position.x - 1.3, 0, ledge.position.z - 1.3),
        max: new THREE.Vector3(ledge.position.x + 1.3, ledgeYs[i] + 0.6, ledge.position.z + 1.3),
      });
    }

    // ---- Moving platform: horizontal shuttle ----
    const shuttle = boxMesh(3, 0.5, 3, 0xf4c430, { metalness: 0.4, roughness: 0.5 });
    shuttle.position.set(-2, 1.5, -8);
    this.group.add(shuttle);
    const shuttleCollider = this.world.addPlatform(shuttle, new THREE.Vector3(1.5, 0.25, 1.5));
    this.movers.push({ mesh: shuttle, kind: 'shuttle', origin: shuttle.position.clone(), axis: 'x', range: 5, speed: 0.6 });
    this.world.addBox({ min: new THREE.Vector3(-4, 0, -10), max: new THREE.Vector3(0, 1.25, -6), ground: true, wall: false });

    // ---- Moving platform: vertical elevator ----
    const elevator = boxMesh(3, 0.5, 3, 0x4fe0e0, { metalness: 0.4, roughness: 0.5, emissive: 0x0c3d3d, emissiveIntensity: 0.4 });
    elevator.position.set(8, 1.5, -8);
    this.group.add(elevator);
    this.world.addPlatform(elevator, new THREE.Vector3(1.5, 0.25, 1.5));
    this.movers.push({ mesh: elevator, kind: 'elevator', origin: elevator.position.clone(), axis: 'y', range: 4, speed: 0.45 });

    // ---- Narrow corridor for camera-collision testing ----
    const corridorLen = 10;
    this._wall(20, 0, -5, 0.6, 4, corridorLen, 0x333333);
    this._wall(24, 0, -5, 0.6, 4, corridorLen, 0x333333);
    const corridorFloor = boxMesh(4, 0.4, corridorLen, 0x555555);
    corridorFloor.position.set(22, -0.2, -5);
    this.group.add(corridorFloor);
    this.world.addBox({ min: new THREE.Vector3(20, -0.4, -10), max: new THREE.Vector3(24, 0, 0) });

    // ---- Void pit (respawn test) ----
    // Ground has no collider past z=24.7, so this is a real hole; the hazard
    // just speeds up the respawn instead of waiting for the voidY fallback.
    this.world.addHazard(new THREE.Vector3(-30, -25, 24.7), new THREE.Vector3(30, 3, 60), 'void');

    // Hazard stripes marking the pit edge
    const stripeTex = makeHazardStripeTexture(128);
    stripeTex.repeat.set(10, 1);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(60, 0.05, 0.6), new THREE.MeshStandardMaterial({ map: stripeTex, flatShading: true }));
    stripe.position.set(0, 0.03, 24.7);
    this.group.add(stripe);

    // ---- Grapple points (plasma lariat traversal) ----
    this._addGrapplePost(new THREE.Vector3(4, 3.6, 10));
    this._addGrapplePost(new THREE.Vector3(0, 7.2, 32));

    // ---- Combat testbed: practice dummy, ricochet wall, switch+gate, crate, pressure plate ----
    this.dummy = new PracticeDummy(this.scene, this.world, new THREE.Vector3(-20, 1.4, 4), { sfx: this.sfx, particles: this.sparkParticles });

    const ricochetWall = boxMesh(0.6, 4, 8, 0x3a4a55, { metalness: 0.7, roughness: 0.25, emissive: 0x102028, emissiveIntensity: 0.3 });
    ricochetWall.position.set(-26, 2, 6);
    this.group.add(ricochetWall);
    this.world.addBox({ min: new THREE.Vector3(-26.3, 0, 2), max: new THREE.Vector3(-25.7, 4, 10), reflective: true, tag: 'ricochet-test-wall' });

    this.gate = new Gate(this.scene, this.world, { position: new THREE.Vector3(-20, 2.5, 13), size: new THREE.Vector3(4, 5, 0.6), openOffset: new THREE.Vector3(0, 5, 0) });
    this.switch = new Switch(this.scene, this.world, new THREE.Vector3(-20, 1.2, 10.3), (isOpen) => { this.gate.setOpen(isOpen); this.sfx.door(); });
    this._wall(-22.3, 0, 13, 0.4, 5, 6, 0x555a60);
    this._wall(-17.7, 0, 13, 0.4, 5, 6, 0x555a60);

    this.crate = new Crate(this.scene, this.world, new THREE.Vector3(-20, 0.55, 16), {
      onBreak: (pos) => { this.sfx.robotDestroyed(); this.sparkParticles?.burst(pos, 20, { speed: 3.5, upBias: 2.5, life: 0.5, size: 0.4 }); },
    });
    this.plate = new PressurePlate(this.scene, this.world, new THREE.Vector3(-20, 0.06, 18.5), () => {
      this.gate.setOpen(true);
      this.sfx.checkpoint();
    });

    this.props = [this.gate, this.switch, this.plate, this.dummy];

    // ---- Enemy sandbox: one of each of the four simplest enemy classes ----
    this.enemyManager = new EnemyManager(this.scene, this.world, this.sfx, this.sparkParticles);
    this.enemyManager.add(new TumbleUnit(this.world, this.scene, [
      new THREE.Vector3(16, 0, 8), new THREE.Vector3(24, 0, 8),
    ]));
    this.enemyManager.add(new SpurWalker(this.world, this.scene, new THREE.Vector3(20, 0, 15)));
    this.enemyManager.add(new ClaimJumper(this.world, this.scene, new THREE.Vector3(16, 0, 20)));
    this.enemyManager.add(new LanternEye(this.world, this.scene, new THREE.Vector3(25, 0, 19)));

    // Checkpoints
    this._addCheckpoint(new THREE.Vector3(0, 0.5, 6));
    this._addCheckpoint(new THREE.Vector3(10, 3.5, -8));
    this._addCheckpoint(new THREE.Vector3(-10, 6, 19));
    this._addCheckpoint(new THREE.Vector3(-20, 0.5, 4));

    // Lighting
    const hemi = new THREE.HemisphereLight(0x8fb8d8, 0x3a2f22, 0.9);
    this.group.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff2d8, 2.2);
    sun.position.set(-20, 30, -10);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -35;
    sun.shadow.camera.right = 35;
    sun.shadow.camera.top = 35;
    sun.shadow.camera.bottom = -35;
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 90;
    sun.shadow.bias = -0.0015;
    this.group.add(sun);
    this.sun = sun;

    this.scene.fog = new THREE.Fog(0xcfd8e8, 40, 160);
  }

  _wall(x, y, z, w, h, d, color = 0x6f6a5c) {
    const m = boxMesh(w, h, d, color);
    m.position.set(x, y + h / 2, z);
    this.group.add(m);
    this.world.addBox({ min: new THREE.Vector3(x - w / 2, y, z - d / 2), max: new THREE.Vector3(x + w / 2, y + h, z + d / 2), ground: false });
  }

  _addGrapplePost(pos) {
    const post = new THREE.Group();
    const pole = boxMesh(0.1, pos.y, 0.1, 0x2a2a2a, { metalness: 0.7, roughness: 0.35 });
    pole.position.set(0, -pos.y / 2, 0);
    post.add(pole);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.06, 6, 12), new THREE.MeshStandardMaterial({ color: 0xf4c430, emissive: 0xf4c430, emissiveIntensity: 0.9, flatShading: true }));
    post.add(ring);
    post.position.copy(pos);
    this.group.add(post);
    this.world.addGrapplePoint(pos, { tag: 'post' });
    return post;
  }

  _addCheckpoint(pos) {
    const flag = new THREE.Group();
    const pole = boxMesh(0.08, 2, 0.08, 0xdddddd, { metalness: 0.6, roughness: 0.3 });
    pole.position.y = 1;
    flag.add(pole);
    const cloth = boxMesh(0.7, 0.45, 0.04, 0xf4c430, { emissive: 0x332600, emissiveIntensity: 0.3 });
    cloth.position.set(0.4, 1.6, 0);
    flag.add(cloth);
    flag.position.copy(pos);
    flag.position.y -= 0; // pole base sits at pos.y
    this.group.add(flag);
    this.checkpoints.push({ position: pos.clone(), mesh: flag, id: `cp-${this.checkpoints.length}` });
  }

  update(dt, elapsed, player) {
    for (const mv of this.movers) {
      if (mv.kind === 'shuttle') {
        mv.mesh.position.x = mv.origin.x + Math.sin(elapsed * mv.speed) * mv.range;
      } else if (mv.kind === 'elevator') {
        mv.mesh.position.y = mv.origin.y + (Math.sin(elapsed * mv.speed) * 0.5 + 0.5) * mv.range;
      }
    }
    this.world.updatePlatforms(dt);
    for (const p of this.props) p.update(dt);
    if (player) this.enemyManager.update(dt, player);
  }

  dispose() {
    this.enemyManager.clearAll();
    disposeObject3D(this.group);
    this.scene.remove(this.group);
    this.scene.fog = null;
    this.world.clear();
  }
}
