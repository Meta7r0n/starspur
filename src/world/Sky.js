import * as THREE from 'three';
import { makeStarfieldTexture } from '../utils/ProceduralTextures.js';

// Procedural sky: a large inverted sphere with a vertical gradient plus a
// starfield layer, driven by simple hex colors so each level/time-of-day can
// swap palettes without new assets.
export class ProceduralSky {
  constructor(scene, { topColor = '#3a6ea8', bottomColor = '#e8c37a', starIntensity = 0 } = {}) {
    this.scene = scene;
    const geo = new THREE.SphereGeometry(300, 24, 16);
    const uniforms = {
      topColor: { value: new THREE.Color(topColor) },
      bottomColor: { value: new THREE.Color(bottomColor) },
      offset: { value: 20 },
      exponent: { value: 0.7 },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms,
      side: THREE.BackSide,
      fog: false,
      vertexShader: `
        varying vec3 vWorldPosition;
        void main() {
          vec4 worldPosition = modelMatrix * vec4(position, 1.0);
          vWorldPosition = worldPosition.xyz;
          gl_Position = projectionMatrix * viewMatrix * worldPosition;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 bottomColor;
        uniform float offset;
        uniform float exponent;
        varying vec3 vWorldPosition;
        void main() {
          float h = normalize(vWorldPosition + vec3(0.0, offset, 0.0)).y;
          gl_FragColor = vec4(mix(bottomColor, topColor, max(pow(max(h, 0.0), exponent), 0.0)), 1.0);
        }
      `,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.renderOrder = -1000;
    scene.add(this.mesh);
    this.uniforms = uniforms;

    if (starIntensity > 0) {
      const starTex = makeStarfieldTexture(512, 1100);
      const starGeo = new THREE.SphereGeometry(280, 16, 12);
      const starMat = new THREE.MeshBasicMaterial({ map: starTex, side: THREE.BackSide, transparent: true, opacity: starIntensity, fog: false });
      this.stars = new THREE.Mesh(starGeo, starMat);
      this.stars.renderOrder = -999;
      scene.add(this.stars);
    }
  }

  setColors(topColor, bottomColor) {
    this.uniforms.topColor.value.set(topColor);
    this.uniforms.bottomColor.value.set(bottomColor);
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.scene.remove(this.mesh);
    if (this.stars) {
      this.stars.geometry.dispose();
      this.stars.material.dispose();
      this.stars.material.map.dispose();
      this.scene.remove(this.stars);
    }
  }
}
