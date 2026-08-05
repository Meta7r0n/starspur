import * as THREE from 'three';
import { makeMottleTexture, makeHazardStripeTexture } from '../utils/ProceduralTextures.js';
import { disposeObject3D } from '../utils/DisposeUtils.js';
import { boxMesh, addWall, addCheckpointFlag, addGrapplePost, addSign, buildingFacade, addArchway } from './LevelKit.js';
import { Gate, Switch } from './Interactables.js';
import { BadgePickup, RelicPickup } from './Collectibles.js';
import { EnemyManager } from '../entities/EnemyManager.js';
import { TumbleUnit } from '../entities/TumbleUnit.js';
import { SpurWalker } from '../entities/SpurWalker.js';
import { ClaimJumper } from '../entities/ClaimJumper.js';
import { getLevelManifest } from '../data/LevelManifests.js';

const LEVEL_ID = 'dustwake-basin';

// Level 1: Dustwake Basin. An alien desert basin with a crashed cargo
// wagon, a stone arch gateway, a small frontier settlement, a climbable
// wind turbine, a robot-occupied ranch, and a ricochet-puzzle vault - the
// brief's Milestone 7 vertical slice.
export class DustwakeBasin {
  constructor(scene, world, sfx, particles, save, ui) {
    this.scene = scene;
    this.world = world;
    this.sfx = sfx;
    this.sparkParticles = particles;
    this.save = save;
    this.ui = ui;
    this.manifest = getLevelManifest(LEVEL_ID);
    this.group = new THREE.Group();
    this.group.name = 'DustwakeBasin';
    scene.add(this.group);

    this.spawnPoint = new THREE.Vector3(0, 1, 32);
    this.checkpoints = [];
    this.movers = [];
    this.badges = [];
    this.relic = null;
    this.onReturnToHub = null;

    this._build();
  }

  _build() {
    const groundTex = makeMottleTexture(256, '#b8905c', 26);
    groundTex.repeat.set(24, 24);
    const groundMat = new THREE.MeshStandardMaterial({ map: groundTex, flatShading: true, roughness: 0.95 });
    const ground = new THREE.Mesh(new THREE.BoxGeometry(90, 1, 80), groundMat);
    ground.position.set(0, -0.5, -2);
    ground.receiveShadow = true;
    this.group.add(ground);
    this.world.addBox({ min: new THREE.Vector3(-45, -1, -42), max: new THREE.Vector3(45, 0, 38) });

    // Perimeter walls
    addWall(this.group, this.world, 0, 0, 38.5, 90, 8, 1, 0x6b5a44);
    addWall(this.group, this.world, 0, 0, -42.5, 90, 8, 1, 0x6b5a44);
    addWall(this.group, this.world, -45.5, 0, -2, 1, 8, 80, 0x6b5a44);
    addWall(this.group, this.world, 45.5, 0, -2, 1, 8, 80, 0x6b5a44);

    this._buildIntro();
    this._buildArch();
    this._buildSettlement();
    this._buildTurbines();
    this._buildRanch();
    this._buildVault();
    this._buildRelic();

    addCheckpointFlag(this.group, this.checkpoints, new THREE.Vector3(0, 0.5, 30));
    addCheckpointFlag(this.group, this.checkpoints, new THREE.Vector3(0, 0.5, 10));
    addCheckpointFlag(this.group, this.checkpoints, new THREE.Vector3(-9, 0.5, -14));
    addCheckpointFlag(this.group, this.checkpoints, new THREE.Vector3(14, 0.5, -18));

    addArchway(this.group, this.world, new THREE.Vector3(10, 0, 32), 'Last Chance Station', () => {
      if (this.onReturnToHub) this.onReturnToHub();
    });

    const hemi = new THREE.HemisphereLight(0xd8b878, 0x4a3420, 0.95);
    this.group.add(hemi);
    const sun = new THREE.DirectionalLight(0xffe8b0, 2.1);
    sun.position.set(-24, 32, 10);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -48; sun.shadow.camera.right = 48;
    sun.shadow.camera.top = 45; sun.shadow.camera.bottom = -45;
    sun.shadow.camera.near = 1; sun.shadow.camera.far = 100;
    sun.shadow.bias = -0.0015;
    this.group.add(sun);
    this.scene.fog = new THREE.Fog(0xd9b57e, 35, 130);
  }

  _buildIntro() {
    // Crashed cargo wagon: a tilted cluster of boxes near spawn.
    const wagon = new THREE.Group();
    wagon.position.set(8, 0, 25);
    wagon.rotation.y = 0.4;
    wagon.rotation.z = 0.18;
    this.group.add(wagon);
    const body = boxMesh(4.2, 2, 2.4, 0x8a5a3a, { metalness: 0.2 });
    body.position.y = 1.1;
    wagon.add(body);
    for (const dx of [-1.6, 1.6]) {
      for (const dz of [-1, 1]) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.3, 8), boxMesh(1, 1, 1, 0x2a2a2a).material);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(dx, 0.5, dz * 1.3);
        wagon.add(wheel);
      }
    }
    this.world.addBox({ min: new THREE.Vector3(4.5, 0, 22), max: new THREE.Vector3(11.5, 2.4, 28) });
    // scattered crates
    for (let i = 0; i < 3; i++) {
      const c = boxMesh(0.8, 0.8, 0.8, 0x6f4a2f);
      c.position.set(4 + i * 1.1, 0.4, 21 - i * 0.6);
      c.rotation.y = i * 0.6;
      this.group.add(c);
      this.world.addBox({ min: c.position.clone().sub(new THREE.Vector3(0.4, 0.4, 0.4)), max: c.position.clone().add(new THREE.Vector3(0.4, 0.4, 0.4)) });
    }
  }

  _buildArch() {
    const pillarL = boxMesh(2, 7, 2, 0x8a7355, { roughness: 0.95 });
    pillarL.position.set(-4, 3.5, 16);
    this.group.add(pillarL);
    this.world.addBox({ min: new THREE.Vector3(-5, 0, 15), max: new THREE.Vector3(-3, 7, 17), ground: false });

    const pillarR = boxMesh(2, 7, 2, 0x8a7355, { roughness: 0.95 });
    pillarR.position.set(4, 3.5, 16);
    this.group.add(pillarR);
    this.world.addBox({ min: new THREE.Vector3(3, 0, 15), max: new THREE.Vector3(5, 7, 17), ground: false });

    const top = boxMesh(11, 1.6, 2.4, 0x8a7355, { roughness: 0.95 });
    top.position.set(0, 7.5, 16);
    this.group.add(top);
    this.world.addBox({ min: new THREE.Vector3(-5.5, 6.7, 14.8), max: new THREE.Vector3(5.5, 8.3, 17.2) });

    // Hidden grapple point around the side of the arch. Swinging to it and
    // releasing launches the player past the arch itself (the release
    // momentum is much too fast to land precisely back on the arch's own
    // roof) - a small rock outcrop sits right at the traced apex of that
    // swing (~7,7.7,15 measured via Playwright trace) to catch the landing,
    // with the relic waiting on top of it.
    addGrapplePost(this.group, this.world, new THREE.Vector3(6.5, 7.6, 16), 'arch-relic');
    const outcrop = boxMesh(3.6, 0.6, 5, 0x7a6248, { roughness: 0.95 });
    outcrop.position.set(7.3, 6.9 + 0.3, 14.5);
    this.group.add(outcrop);
    this.world.addBox({ min: new THREE.Vector3(5.5, 6.9, 12), max: new THREE.Vector3(9.1, 7.5, 17) });
  }

  _buildSettlement() {
    buildingFacade(this.scene, this.group, this.world, { position: new THREE.Vector3(-18, 0, 4), size: new THREE.Vector3(6, 3.2, 5.5), color: 0x9c7a4a, roofColor: 0x4a3020 });
    buildingFacade(this.scene, this.group, this.world, { position: new THREE.Vector3(-11, 0, 9), size: new THREE.Vector3(5, 2.8, 5), color: 0x8a6a45, roofColor: 0x3a2818 });
    addSign(this.group, new THREE.Vector3(-18, 3.1, 4 + 3.1), 'DUSTWAKE HOMESTEAD');
  }

  _buildTurbines() {
    // Decorative small turbine
    this._addTurbine(new THREE.Vector3(32, 0, 2), 5, 0.6);

    // Tall climbable turbine (the exploration objective)
    const base = new THREE.Vector3(22, 0, -8);
    this._addTurbine(base, 12, 1.0);

    const ledgeColor = 0x6f8f9c;
    const ledges = [
      new THREE.Vector3(24, 2.5, -8),
      new THREE.Vector3(25.5, 5, -6),
      new THREE.Vector3(23, 7.5, -4.5),
      new THREE.Vector3(20.5, 10, -6.5),
    ];
    for (const l of ledges) {
      const ledge = boxMesh(2.4, 0.5, 2.4, ledgeColor);
      ledge.position.copy(l);
      this.group.add(ledge);
      this.world.addBox({ min: l.clone().sub(new THREE.Vector3(1.2, 0.25, 1.2)), max: l.clone().add(new THREE.Vector3(1.2, 0.25, 1.2)) });
    }
    addGrapplePost(this.group, this.world, new THREE.Vector3(21, 11.2, -8), 'turbine-top');
    const top = boxMesh(3, 0.5, 3, 0xf4c430, { emissive: 0x332600, emissiveIntensity: 0.3 });
    top.position.set(22, 12, -8);
    this.group.add(top);
    this.world.addBox({ min: new THREE.Vector3(20.5, 11.75, -9.5), max: new THREE.Vector3(23.5, 12.25, -6.5) });

    this.badges.push(new BadgePickup(this.scene, this.group, this.save, this.sfx, this.ui, new THREE.Vector3(22, 12.9, -8), {
      levelId: LEVEL_ID, badgeId: this.manifest.objectives[0].badgeId, name: this.manifest.objectives[0].name,
    }));
  }

  _addTurbine(base, height, bladeScale) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.6, height, 8), new THREE.MeshStandardMaterial({ color: 0xb8b0a0, flatShading: true, metalness: 0.4, roughness: 0.5 }));
    pole.position.copy(base).setY(height / 2);
    pole.castShadow = true;
    this.group.add(pole);
    this.world.addBox({ min: new THREE.Vector3(base.x - 0.5, 0, base.z - 0.5), max: new THREE.Vector3(base.x + 0.5, height, base.z + 0.5), ground: false });

    const hub = new THREE.Group();
    hub.position.copy(base).setY(height);
    this.group.add(hub);
    for (let i = 0; i < 3; i++) {
      const blade = boxMesh(0.25 * bladeScale, 3.4 * bladeScale, 0.06 * bladeScale, 0xe6ded0);
      blade.position.y = 1.7 * bladeScale;
      const bladePivot = new THREE.Group();
      bladePivot.rotation.z = (i / 3) * Math.PI * 2;
      bladePivot.add(blade);
      hub.add(bladePivot);
    }
    this.movers.push({ kind: 'turbine', hub, speed: 0.5 + Math.random() * 0.3 });
  }

  _buildRanch() {
    // Fenced pen (low hazard-striped fencing, walkable over via jump but
    // visually bounding the "ranch" - matches spec's low-poly frontier look).
    const fenceTex = makeHazardStripeTexture(96);
    fenceTex.repeat.set(6, 1);
    const fenceMat = new THREE.MeshStandardMaterial({ map: fenceTex, flatShading: true });
    const fenceSpecs = [
      { x: -9, z: -30, w: 20, d: 0.4 },
      { x: -9, z: -15, w: 20, d: 0.4 },
      { x: -19, z: -22.5, w: 0.4, d: 15 },
    ];
    for (const f of fenceSpecs) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(f.w, 1.1, f.d), fenceMat);
      m.position.set(f.x, 0.55, f.z);
      this.group.add(m);
      this.world.addBox({ min: new THREE.Vector3(f.x - f.w / 2, 0, f.z - f.d / 2), max: new THREE.Vector3(f.x + f.w / 2, 1.1, f.z + f.d / 2), ground: false });
    }
    addSign(this.group, new THREE.Vector3(-9, 2.6, -15.3), 'RANCH - ROBOT ACTIVITY');

    this.ranchEnemies = new EnemyManager(this.scene, this.world, this.sfx, this.sparkParticles);
    const e1 = this.ranchEnemies.add(new TumbleUnit(this.world, this.scene, [new THREE.Vector3(-14, 0, -20), new THREE.Vector3(-5, 0, -20)]));
    const e2 = this.ranchEnemies.add(new SpurWalker(this.world, this.scene, new THREE.Vector3(-9, 0, -27)));
    const e3 = this.ranchEnemies.add(new ClaimJumper(this.world, this.scene, new THREE.Vector3(-14, 0, -25)));
    this._ranchTotal = 3;
    this._ranchBadgeGranted = false;

    this.ranchBadge = new BadgePickup(this.scene, this.group, this.save, this.sfx, this.ui, new THREE.Vector3(-9, 1.2, -22), {
      levelId: LEVEL_ID, badgeId: this.manifest.objectives[1].badgeId, name: this.manifest.objectives[1].name, active: false,
    });
    this.badges.push(this.ranchBadge);
  }

  _buildVault() {
    // Thicker than the TestRange practice wall on purpose: a thin panel let
    // a steep-angle bolt register two bounces in the same physics step
    // (entering and immediately re-exiting the box), netting a canceled-out
    // reflection instead of one clean bounce. More margin avoids that.
    const reflectiveWall = boxMesh(2, 4, 8, 0x3a4a55, { metalness: 0.7, roughness: 0.25, emissive: 0x102028, emissiveIntensity: 0.3 });
    reflectiveWall.position.set(7, 2, -24);
    this.group.add(reflectiveWall);
    this.world.addBox({ min: new THREE.Vector3(6, 0, -28), max: new THREE.Vector3(8, 4, -20), reflective: true, tag: 'vault-bank-wall' });

    // Switch position and the blocking-wall placement below were both
    // derived from an actual traced bolt trajectory (fired at yaw=PI/4
    // from roughly (9,0,-24), the marked firing spot), not hand-waved -
    // see the Milestone 7 bug writeup in README for why that mattered.
    // The traced bank shot crosses this wall's z-band (z -30.2..-29.8)
    // while x is still ~11.3-13.3 (it's already bent north of the band by
    // the time x reaches 14), so the wall's west edge starts at x=14 -
    // narrow enough to miss the diagonal bank path entirely, but still
    // wide enough to block a naive direct shot fired straight north at
    // the switch's x=16.
    addWall(this.group, this.world, 16.5, 0, -30, 5, 2.4, 0.4, 0x555a60);
    this.vaultGate = new Gate(this.scene, this.world, { position: new THREE.Vector3(16, 2.5, -37), size: new THREE.Vector3(5.6, 5, 0.6), openOffset: new THREE.Vector3(0, 5, 0) });
    this.vaultSwitch = new Switch(this.scene, this.world, new THREE.Vector3(16, 1.15, -33), (isOpen) => {
      this.vaultGate.setOpen(isOpen);
      this.sfx.door();
    });
    // Corridor walls run alongside the vault from the gate to the back -
    // sized to fully hug the gate's width so there's no gap to slip past.
    addWall(this.group, this.world, 13.2, 0, -39, 0.4, 5, 4, 0x555a60);
    addWall(this.group, this.world, 18.8, 0, -39, 0.4, 5, 4, 0x555a60);
    addSign(this.group, new THREE.Vector3(9, 3.6, -22.5), 'BANK A SHOT OFF THE CANYON WALL');

    this.badges.push(new BadgePickup(this.scene, this.group, this.save, this.sfx, this.ui, new THREE.Vector3(16, 1.2, -40), {
      levelId: LEVEL_ID, badgeId: this.manifest.objectives[2].badgeId, name: this.manifest.objectives[2].name,
    }));
  }

  _buildRelic() {
    this.relic = new RelicPickup(this.scene, this.group, this.save, this.sfx, this.ui, this.sparkParticles, new THREE.Vector3(8.0, 7.9, 13.7), {
      levelId: LEVEL_ID, relicId: this.manifest.relic.id, name: this.manifest.relic.name,
    });
  }

  update(dt, elapsed, player) {
    for (const mv of this.movers) {
      if (mv.kind === 'turbine') mv.hub.rotation.z += dt * mv.speed;
    }
    this.world.updatePlatforms(dt);
    for (const b of this.badges) b.update(dt, elapsed, player);
    if (this.relic) this.relic.update(dt, elapsed, player);
    if (this.vaultGate) this.vaultGate.update(dt);
    if (this.vaultSwitch) this.vaultSwitch.update(dt);
    if (player) this.ranchEnemies.update(dt, player);

    if (!this._ranchBadgeGranted && this.ranchEnemies.enemies.every((e) => !e.alive) && this.ranchEnemies.enemies.length === 0) {
      this._ranchBadgeGranted = true;
      this.ranchBadge.reveal();
      this.sfx.checkpoint();
      this.ui?.showMessage('The ranch is clear.', 2.5);
    }
  }

  dispose() {
    this.ranchEnemies.clearAll();
    // Badge/relic pickup meshes live in `this.group`, so disposeObject3D
    // below handles them; only the Interactables (which attach to `scene`
    // directly) need their own explicit dispose().
    if (this.vaultGate) this.vaultGate.dispose();
    if (this.vaultSwitch) this.vaultSwitch.dispose();
    disposeObject3D(this.group);
    this.scene.remove(this.group);
    this.scene.fog = null;
    this.world.clear();
  }
}
