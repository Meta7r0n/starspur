import * as THREE from 'three';
import { makeMottleTexture, makeHazardStripeTexture } from '../utils/ProceduralTextures.js';
import { disposeObject3D } from '../utils/DisposeUtils.js';
import { GameConfig } from '../data/GameConfig.js';

function boxMesh(w, h, d, color, opts = {}) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const mat = new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.8, metalness: 0.1, ...opts });
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function buildingFacade(scene, world, { position, size, color, roofColor, doorless = false }) {
  const group = new THREE.Group();
  group.position.copy(position);
  scene.add(group);
  const body = boxMesh(size.x, size.y, size.z, color);
  body.position.y = size.y / 2;
  group.add(body);
  const roof = boxMesh(size.x + 0.4, 0.4, size.z + 0.4, roofColor, { roughness: 0.6 });
  roof.position.y = size.y + 0.2;
  group.add(roof);
  if (!doorless) {
    const doorway = boxMesh(1.1, 1.8, 0.3, 0x120e0a);
    doorway.position.set(0, 0.9, size.z / 2 + 0.05);
    group.add(doorway);
  }
  world.addBox({
    min: new THREE.Vector3(position.x - size.x / 2, 0, position.z - size.z / 2),
    max: new THREE.Vector3(position.x + size.x / 2, size.y, position.z + size.z / 2),
    ground: false,
  });
  return group;
}

// The hub world: Last Chance Station. A compact, walkable frontier outpost
// with building facades (exteriors only - no interiors in this prototype,
// documented as a known simplification), three progression-gated doors, two
// dialogue NPCs, a bounty board, and a training-grounds entrance into the
// movement/combat/enemy test range.
export class Hub {
  constructor(scene, world, sfx, save) {
    this.scene = scene;
    this.world = world;
    this.sfx = sfx;
    this.save = save;
    this.group = new THREE.Group();
    this.group.name = 'Hub';
    scene.add(this.group);
    this.spawnPoint = new THREE.Vector3(0, 0.5, 8);
    this.doors = [];
    this.npcs = [];
    this.zones = [];
    this._build();
  }

  _build() {
    const groundTex = makeMottleTexture(256, '#9c8f6a', 18);
    groundTex.repeat.set(16, 16);
    const groundMat = new THREE.MeshStandardMaterial({ map: groundTex, flatShading: true, roughness: 0.9 });
    const ground = new THREE.Mesh(new THREE.CylinderGeometry(34, 34, 1, 20), groundMat);
    ground.position.y = -0.5;
    ground.receiveShadow = true;
    this.group.add(ground);
    this.world.addBox({ min: new THREE.Vector3(-34, -1, -34), max: new THREE.Vector3(34, 0, 34) });

    // Landing platform marker at spawn.
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, 0.15, 16), new THREE.MeshStandardMaterial({ color: 0x555a60, flatShading: true, metalness: 0.4, roughness: 0.5 }));
    pad.position.set(0, 0.08, 8);
    this.group.add(pad);
    const padRing = new THREE.Mesh(new THREE.TorusGeometry(3.6, 0.08, 6, 24), new THREE.MeshStandardMaterial({ color: 0xf4c430, emissive: 0xf4c430, emissiveIntensity: 0.6, flatShading: true }));
    padRing.rotation.x = Math.PI / 2;
    padRing.position.set(0, 0.16, 8);
    this.group.add(padRing);

    // Buildings around the landing pad.
    buildingFacade(this.scene, this.world, { position: new THREE.Vector3(-12, 0, 2), size: new THREE.Vector3(7, 4.5, 6), color: 0x8a5a3a, roofColor: 0x4a3020 }); // saloon
    buildingFacade(this.scene, this.world, { position: new THREE.Vector3(12, 0, 2), size: new THREE.Vector3(6, 3.6, 6), color: 0x6a6f78, roofColor: 0x33363b }); // repair shop
    buildingFacade(this.scene, this.world, { position: new THREE.Vector3(-11, 0, -14), size: new THREE.Vector3(5.5, 3.2, 5), color: 0x50494a, roofColor: 0x1c1a1b }); // jailhouse
    const obs = buildingFacade(this.scene, this.world, { position: new THREE.Vector3(11, 0, -14), size: new THREE.Vector3(5, 3.4, 5), color: 0x7f8a9c, roofColor: 0x2a3540, doorless: true }); // observatory
    const dome = new THREE.Mesh(new THREE.SphereGeometry(3, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x4fe0e0, flatShading: true, transparent: true, opacity: 0.5, emissive: 0x0a3030, emissiveIntensity: 0.3 }));
    dome.position.set(11, 3.4, -14);
    this.group.add(dome);

    this._addSign(new THREE.Vector3(-12, 0, 2 + 3.3), 'THE LAST CHANCE SALOON');
    this._addSign(new THREE.Vector3(12, 0, 2 + 3.3), 'GAULT REPAIR + SALVAGE');
    this._addSign(new THREE.Vector3(-11, 0, -14 + 2.8), 'STATION JAILHOUSE');

    // NPCs
    this._addNpc(GameConfig.hub.npcs[0], new THREE.Vector3(-9, 0, 4.5));
    this._addNpc(GameConfig.hub.npcs[1], new THREE.Vector3(9, 0, 4.5));

    // Bounty board
    this._addBountyBoard(new THREE.Vector3(0, 0, 3.5));

    // Training grounds entrance (archway -> TestRange)
    this._addArchway(new THREE.Vector3(0, 0, -8), 'Training Grounds', () => {
      if (this.onEnterTraining) this.onEnterTraining();
    });

    // Three major doors
    const doorPositions = [
      new THREE.Vector3(-22, 0, -18),
      new THREE.Vector3(0, 0, -26),
      new THREE.Vector3(22, 0, -18),
    ];
    GameConfig.hub.doors.forEach((cfg, i) => this._addDoor(cfg, doorPositions[i]));

    // Perimeter wall (keeps the hub bounded; also gives a "secret" ledge to
    // reach via advanced movement, per spec - a boot-slammable ledge behind
    // the observatory).
    this._wallRing();
    const secretLedge = boxMesh(3, 0.5, 3, 0xf4c430, { emissive: 0x332600, emissiveIntensity: 0.3 });
    secretLedge.position.set(16, 5.2, -18);
    this.group.add(secretLedge);
    this.world.addBox({ min: new THREE.Vector3(14.5, 4.95, -19.5), max: new THREE.Vector3(17.5, 5.45, -16.5) });
    this.world.addGrapplePoint(new THREE.Vector3(16, 6.4, -18), { tag: 'hub-secret' });

    const hemi = new THREE.HemisphereLight(0x9fc0e0, 0x4a3a28, 1.0);
    this.group.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff0d0, 2.0);
    sun.position.set(-18, 26, 12);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -36; sun.shadow.camera.right = 36;
    sun.shadow.camera.top = 36; sun.shadow.camera.bottom = -36;
    sun.shadow.camera.near = 1; sun.shadow.camera.far = 80;
    sun.shadow.bias = -0.0015;
    this.group.add(sun);
    this.scene.fog = new THREE.Fog(0xcbb98f, 30, 110);
  }

  _wallRing() {
    const segs = 24;
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const x = Math.cos(a) * 33, z = Math.sin(a) * 33;
      // Leave gaps near the three doors so they read as the real exits.
      const nearDoor = GameConfig.hub.doors.some((_, idx) => {
        const dp = [new THREE.Vector3(-22, 0, -18), new THREE.Vector3(0, 0, -26), new THREE.Vector3(22, 0, -18)][idx];
        return Math.hypot(x - dp.x, z - dp.z) < 6;
      });
      if (nearDoor) continue;
      const seg = boxMesh(3.2, 4, 1, 0x5a5148);
      seg.position.set(x, 2, z);
      seg.rotation.y = -a;
      this.group.add(seg);
      const half = new THREE.Vector3(1.6, 0, 0.5).applyAxisAngle(new THREE.Vector3(0, 1, 0), -a);
      this.world.addBox({ min: new THREE.Vector3(x - Math.abs(half.x) - 0.5, 0, z - Math.abs(half.z) - 0.5), max: new THREE.Vector3(x + Math.abs(half.x) + 0.5, 4, z + Math.abs(half.z) + 0.5), ground: false });
    }
  }

  _addSign(position, text) {
    const canvas = document.createElement('canvas');
    canvas.width = 256; canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#1a1510'; ctx.fillRect(0, 0, 256, 64);
    ctx.fillStyle = '#f4c430'; ctx.font = 'bold 22px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, 128, 32);
    const tex = new THREE.CanvasTexture(canvas);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.8), new THREE.MeshBasicMaterial({ map: tex }));
    sign.position.copy(position).setY(3.4);
    this.group.add(sign);
  }

  _addNpc(cfg, position) {
    const group = new THREE.Group();
    group.position.copy(position);
    this.group.add(group);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.4, 1.1, 7), new THREE.MeshStandardMaterial({ color: 0x6a4a35, flatShading: true }));
    body.position.y = 0.75; body.castShadow = true;
    group.add(body);
    const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 0), new THREE.MeshStandardMaterial({ color: 0xd9a066, flatShading: true }));
    head.position.y = 1.45;
    group.add(head);
    const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.05, 9), new THREE.MeshStandardMaterial({ color: 0x2a2620, flatShading: true }));
    hat.position.y = 1.58;
    group.add(hat);

    let lineIndex = 0;
    const zone = this.world.addProximityZone(position, 2.6, `Talk to ${cfg.name} (E)`, () => {
      const line = cfg.lines[lineIndex % cfg.lines.length];
      lineIndex++;
      if (this.onDialogue) this.onDialogue(cfg.name, line);
      this.sfx.uiSelect();
    });
    this.npcs.push({ cfg, group, zone });
  }

  _addBountyBoard(position) {
    const board = boxMesh(1.8, 1.2, 0.15, 0x3a2f22);
    board.position.copy(position).setY(1.1);
    this.group.add(board);
    const post = boxMesh(0.12, 1.1, 0.12, 0x2a2018);
    post.position.copy(position).setY(0.55);
    this.group.add(post);
    this.world.addProximityZone(position, 2.2, 'Check the Bounty Board (E)', () => {
      const b = this.save.totalBadges(), r = this.save.totalRelics();
      if (this.onDialogue) this.onDialogue('Bounty Board', `Recovered: ${b}/${GameConfig.collectibles.totalBadges} Bounty Badges, ${r}/${GameConfig.collectibles.totalRelics} Starspur Relics.`);
      this.sfx.uiSelect();
    });
  }

  _addArchway(position, label, onEnter) {
    const group = new THREE.Group();
    group.position.copy(position);
    this.group.add(group);
    const legL = boxMesh(0.5, 3, 0.5, 0x555a60, { metalness: 0.5 });
    legL.position.set(-1.6, 1.5, 0);
    group.add(legL);
    const legR = legL.clone();
    legR.position.set(1.6, 1.5, 0);
    group.add(legR);
    const top = boxMesh(3.6, 0.5, 0.5, 0xf4c430, { emissive: 0x332600, emissiveIntensity: 0.4 });
    top.position.set(0, 3.1, 0);
    group.add(top);
    this._addSign(position.clone().setY(0).add(new THREE.Vector3(0, 4, -0.3)), label.toUpperCase());
    this.world.addProximityZone(position, 3, `Enter ${label} (E)`, onEnter);
  }

  _addDoor(cfg, position) {
    const group = new THREE.Group();
    group.position.copy(position);
    this.group.add(group);
    const frame = boxMesh(6, 6, 1, 0x2a2a2a, { metalness: 0.6, roughness: 0.4 });
    frame.position.y = 3;
    group.add(frame);
    const panel = boxMesh(5, 5.4, 0.3, 0xc0392b, { metalness: 0.3, roughness: 0.5, emissive: 0x220000, emissiveIntensity: 0.3 });
    panel.position.set(0, 2.9, 0.55);
    group.add(panel);
    this._addSign(position.clone().setY(0).add(new THREE.Vector3(0, 7, 0)), cfg.name.toUpperCase());

    this.world.addBox({ min: new THREE.Vector3(position.x - 3, 0, position.z - 0.6), max: new THREE.Vector3(position.x + 3, 6, position.z + 0.6), ground: false });

    const state = { unlocked: this.save.data.doorsUnlocked.includes(cfg.id), panel };
    this._updateDoorVisual(state);

    this.world.addProximityZone(position, 3.4, `${cfg.name} (E)`, () => {
      const badges = this.save.totalBadges(), relics = this.save.totalRelics();
      const meets = badges >= cfg.badges && relics >= cfg.relics;
      if (!state.unlocked) {
        if (meets) {
          state.unlocked = true;
          this.save.unlockDoor(cfg.id);
          this._updateDoorVisual(state);
          this.sfx.door();
          if (this.onDialogue) this.onDialogue(cfg.name, `${cfg.name} grinds open. The way through is clear.`);
        } else {
          this.sfx.warning();
          if (this.onDialogue) this.onDialogue(cfg.name, `Locked. Needs ${cfg.badges} Bounty Badges and ${cfg.relics} Starspur Relics (you have ${badges}/${relics}).`);
        }
        return;
      }
      if (cfg.destination) {
        if (this.onEnterDoor) this.onEnterDoor(cfg);
      } else if (this.onDialogue) {
        this.onDialogue(cfg.name, 'This region is not built yet in this prototype.');
      }
    });

    this.doors.push({ cfg, state, position });
  }

  _updateDoorVisual(state) {
    state.panel.material.color.setHex(state.unlocked ? 0x2a8a5a : 0xc0392b);
    state.panel.material.emissive.setHex(state.unlocked ? 0x0a3a20 : 0x220000);
  }

  refreshDoorVisuals() {
    for (const d of this.doors) {
      d.state.unlocked = this.save.data.doorsUnlocked.includes(d.cfg.id);
      this._updateDoorVisual(d.state);
    }
  }

  update(dt) {}

  dispose() {
    disposeObject3D(this.group);
    this.scene.remove(this.group);
    this.scene.fog = null;
    this.world.clear();
  }
}
