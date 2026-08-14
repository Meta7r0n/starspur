// Owns the active enemy list: ticks them, wires shared audio/particle/debug
// callbacks once per enemy, and removes them from the scene on defeat.
export class EnemyManager {
  constructor(scene, world, sfx, particles) {
    this.scene = scene;
    this.world = world;
    this.sfx = sfx;
    this.particles = particles;
    this.enemies = [];
  }

  add(enemy) {
    enemy.onDamaged = () => {
      this.sfx.robotDamage();
      this.particles?.burst(enemy.position, 8, { speed: 2, upBias: 1.5, life: 0.3, size: 0.25 });
    };
    enemy.onDefeated = (pos) => {
      this.sfx.robotDestroyed();
      this.particles?.burst(pos, 22, { speed: 3.5, upBias: 2.5, life: 0.55, size: 0.4 });
    };
    enemy.onTelegraph = () => this.sfx.warning();
    enemy.onAttackFire = () => this.sfx.ricochetFire();
    enemy.onBurrowTrail = (pos) => this.particles?.burst(pos, 3, { speed: 0.5, upBias: 0.6, life: 0.4, size: 0.3 });
    this.enemies.push(enemy);
    return enemy;
  }

  update(dt, player) {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      e.update(dt, player);
      if (!e.alive && e.state === 'defeated') {
        // brief delay so death particles/sfx have already fired this frame
        if (!e._deferredRemove) { e._deferredRemove = 0.05; continue; }
        e._deferredRemove -= dt;
        if (e._deferredRemove <= 0) {
          e.dispose();
          this.enemies.splice(i, 1);
        }
      }
    }
  }

  clearAll() {
    for (const e of this.enemies) e.dispose();
    this.enemies.length = 0;
  }

  get count() { return this.enemies.length; }

  debugLines() {
    return this.enemies.map((e) => `  ${e.debugState()}`);
  }
}
