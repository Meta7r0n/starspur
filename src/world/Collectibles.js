import * as THREE from 'three';

// Touch-to-collect Bounty Badge / Starspur Relic props. Auto-picked-up on
// overlap (no button press), matching the genre convention this project is
// drawing from. Grants through SaveManager directly (so it's real, tested
// persistence - see SaveManager.grantBadge/grantRelic), not a HUD-only
// counter.
export class BadgePickup {
  constructor(scene, group, save, sfx, ui, position, { levelId, badgeId, name = 'Bounty Badge', radius = 1.0, active = true } = {}) {
    this.scene = scene;
    this.save = save;
    this.sfx = sfx;
    this.ui = ui;
    this.levelId = levelId;
    this.badgeId = badgeId;
    this.name = name;
    this.position = position.clone();
    this.radius = radius;
    this.active = active;
    this.collected = save.data.badges[levelId]?.includes(badgeId) ?? false;
    this.onCollected = null;

    const geo = new THREE.ConeGeometry(0.4, 0.5, 5);
    const mat = new THREE.MeshStandardMaterial({ color: 0xf4c430, emissive: 0xf4c430, emissiveIntensity: 0.7, flatShading: true, metalness: 0.4, roughness: 0.4 });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.rotation.x = Math.PI;
    this.mesh.position.copy(position);
    this.mesh.castShadow = true;
    this.mesh.visible = this.active && !this.collected;
    group.add(this.mesh);
    this.phase = Math.random() * Math.PI * 2;
  }

  reveal() {
    this.active = true;
    this.mesh.visible = !this.collected;
  }

  update(dt, elapsed, player) {
    if (this.collected || !this.active) return;
    this.mesh.rotation.y = elapsed * 1.6;
    this.mesh.position.y = this.position.y + Math.sin(elapsed * 2 + this.phase) * 0.12;
    if (player.position.distanceTo(this.position) < this.radius) {
      this.collected = true;
      this.mesh.visible = false;
      this.save.grantBadge(this.levelId, this.badgeId);
      this.sfx.pickupBadge();
      this.ui?.showMessage(`Bounty Badge earned: ${this.name}`, 3);
      if (this.onCollected) this.onCollected();
    }
  }
}

export class RelicPickup {
  constructor(scene, group, save, sfx, ui, particles, position, { levelId, relicId, name = 'Starspur Relic', radius = 1.2 } = {}) {
    this.scene = scene;
    this.save = save;
    this.sfx = sfx;
    this.ui = ui;
    this.particles = particles;
    this.levelId = levelId;
    this.relicId = relicId;
    this.name = name;
    this.position = position.clone();
    this.radius = radius;
    this.collected = save.data.relics[levelId]?.includes(relicId) ?? false;

    const group2 = new THREE.Group();
    group2.position.copy(position);
    group.add(group2);
    this.group = group2;

    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.5, 0), new THREE.MeshStandardMaterial({ color: 0x4fe0e0, emissive: 0x4fe0e0, emissiveIntensity: 1.1, flatShading: true, metalness: 0.6, roughness: 0.2 }));
    core.castShadow = true;
    group2.add(core);
    this.core = core;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.05, 6, 16), new THREE.MeshStandardMaterial({ color: 0xf4c430, emissive: 0xf4c430, emissiveIntensity: 0.6, flatShading: true }));
    ring.rotation.x = Math.PI / 2;
    group2.add(ring);
    this.ring = ring;
    group2.visible = !this.collected;
    this.phase = Math.random() * Math.PI * 2;
  }

  update(dt, elapsed, player) {
    if (this.collected) return;
    this.core.rotation.y = elapsed * 1.1;
    this.core.rotation.x = elapsed * 0.7;
    this.ring.rotation.z = elapsed * 0.5;
    this.group.position.y = this.position.y + Math.sin(elapsed * 1.4 + this.phase) * 0.18;
    if (player.position.distanceTo(this.group.position) < this.radius) {
      this.collected = true;
      this.group.visible = false;
      this.save.grantRelic(this.levelId, this.relicId);
      this.sfx.pickupRelic();
      this.particles?.burst(this.group.position, 30, { speed: 4, upBias: 3.5, life: 0.9, size: 0.5 });
      this.ui?.showMessage(`Starspur Relic recovered: ${this.name}`, 4);
    }
  }
}
