import * as THREE from 'three';

// A single pooled THREE.Points burst-particle system (dust, sparks, debris).
// Kept intentionally simple: fixed-size buffers, CPU-updated, budget-capped
// by QualitySettings so effects degrade gracefully instead of tanking FPS.
export class ParticleSystem {
  constructor(scene, texture, { maxParticles = 300, size = 0.35, blending = THREE.AdditiveBlending, color = 0xffffff } = {}) {
    this.scene = scene;
    this.max = maxParticles;
    this.positions = new Float32Array(maxParticles * 3);
    this.velocities = new Float32Array(maxParticles * 3);
    this.life = new Float32Array(maxParticles);
    this.maxLife = new Float32Array(maxParticles);
    this.sizes = new Float32Array(maxParticles);
    this.alive = new Uint8Array(maxParticles);
    this.cursor = 0;

    this.alphas = new Float32Array(maxParticles);

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geometry.setAttribute('aSize', new THREE.BufferAttribute(this.sizes, 1));
    this.geometry.setAttribute('aAlpha', new THREE.BufferAttribute(this.alphas, 1));
    this.geometry.setDrawRange(0, 0);

    // Custom shader so each point can carry its own size/alpha (PointsMaterial
    // only exposes a single uniform size, which reads as a flat particle blob).
    this.material = new THREE.ShaderMaterial({
      uniforms: { map: { value: texture }, uColor: { value: new THREE.Color(color) }, uScale: { value: 400 } },
      vertexShader: `
        attribute float aSize;
        attribute float aAlpha;
        varying float vAlpha;
        uniform float uScale;
        void main() {
          vAlpha = aAlpha;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * (uScale / max(0.001, -mvPosition.z));
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        uniform sampler2D map;
        uniform vec3 uColor;
        varying float vAlpha;
        void main() {
          vec4 tex = texture2D(map, gl_PointCoord);
          gl_FragColor = vec4(uColor * tex.rgb, tex.a * vAlpha);
          if (gl_FragColor.a < 0.01) discard;
        }
      `,
      transparent: true,
      depthWrite: false,
      blending,
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    scene.add(this.points);
    this._activeCount = 0;
    this.budget = maxParticles;
  }

  setBudget(n) { this.budget = Math.min(this.max, Math.max(0, n)); }

  emit(position, velocity, life = 0.6, size = 0.35, jitter = 0.3) {
    if (this._activeCount >= this.budget) return;
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.max;
    this.alive[i] = 1;
    this.life[i] = life;
    this.maxLife[i] = life;
    this.sizes[i] = size;
    this.alphas[i] = 1;
    this.positions[i * 3] = position.x + (Math.random() - 0.5) * jitter;
    this.positions[i * 3 + 1] = position.y + (Math.random() - 0.5) * jitter;
    this.positions[i * 3 + 2] = position.z + (Math.random() - 0.5) * jitter;
    this.velocities[i * 3] = velocity.x + (Math.random() - 0.5) * 0.6;
    this.velocities[i * 3 + 1] = velocity.y + (Math.random() - 0.5) * 0.6;
    this.velocities[i * 3 + 2] = velocity.z + (Math.random() - 0.5) * 0.6;
    this._activeCount++;
  }

  burst(position, count, { speed = 3, upBias = 2, life = 0.6, size = 0.4, gravity = true } = {}) {
    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const r = Math.random() * speed;
      const vel = new THREE.Vector3(Math.cos(theta) * r, Math.random() * upBias, Math.sin(theta) * r);
      this.emit(position, vel, life * (0.7 + Math.random() * 0.6), size * (0.6 + Math.random() * 0.8));
    }
    this._gravity = gravity;
  }

  update(dt) {
    let active = 0;
    for (let i = 0; i < this.max; i++) {
      if (!this.alive[i]) continue;
      this.life[i] -= dt;
      if (this.life[i] <= 0) { this.alive[i] = 0; this.sizes[i] = 0; continue; }
      this.velocities[i * 3 + 1] -= 4.5 * dt; // gravity
      this.positions[i * 3] += this.velocities[i * 3] * dt;
      this.positions[i * 3 + 1] += this.velocities[i * 3 + 1] * dt;
      this.positions[i * 3 + 2] += this.velocities[i * 3 + 2] * dt;
      const lifeT = this.life[i] / this.maxLife[i];
      this.alphas[i] = Math.max(0, lifeT);
      active++;
    }
    this._activeCount = active;
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.aSize.needsUpdate = true;
    this.geometry.attributes.aAlpha.needsUpdate = true;
    this.geometry.setDrawRange(0, this.max);
  }

  dispose() {
    this.scene.remove(this.points);
    this.geometry.dispose();
    this.material.dispose();
  }
}
