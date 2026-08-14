import * as THREE from 'three';

// Original low-poly space-western drifter, built entirely from primitive
// geometry grouped into a simple animatable rig (no imported meshes/rigs).
// Silhouette: wide-brimmed helmet, short poncho, utility belt, magnetic boots.

export const PlayerColors = {
  skin: 0xd9a066,
  poncho: 0xb5502f,
  ponchoTrim: 0xf4c430,
  undersuit: 0x2b2f36,
  hat: 0x3a3630,
  hatTrim: 0xf4c430,
  visor: 0x4fe0e0,
  belt: 0x1c1c1c,
  buckle: 0xf4c430,
  boot: 0x24262b,
  bootGlow: 0x4fe0e0,
  glove: 0x3a2f28,
  gun: 0x8a8f98,
  gunAccent: 0xff4d4d,
};

function flatMat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.75, metalness: 0.05, ...opts });
}
function metalMat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.35, metalness: 0.75, ...opts });
}
function glowMat(color, intensity = 1.2) {
  return new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: intensity, flatShading: true, roughness: 0.4, metalness: 0.1 });
}

function mesh(geo, mat) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function buildLeg(colors) {
  const leg = new THREE.Group();
  const upper = mesh(new THREE.BoxGeometry(0.2, 0.4, 0.22), flatMat(colors.undersuit));
  upper.position.y = -0.2;
  leg.add(upper);

  const knee = new THREE.Group();
  knee.position.y = -0.4;
  upper.add(knee);

  const lower = mesh(new THREE.BoxGeometry(0.17, 0.38, 0.19), flatMat(colors.undersuit));
  lower.position.y = -0.19;
  knee.add(lower);

  const boot = mesh(new THREE.BoxGeometry(0.24, 0.18, 0.32), metalMat(colors.boot));
  boot.position.set(0, -0.38 - 0.06, 0.05);
  knee.add(boot);

  const glow = mesh(new THREE.BoxGeometry(0.25, 0.03, 0.08), glowMat(colors.bootGlow, 1.4));
  glow.position.set(0, -0.38 - 0.13, 0.12);
  knee.add(glow);

  return { group: leg, knee, boot };
}

function buildArm(colors, side) {
  const arm = new THREE.Group();
  const upper = mesh(new THREE.BoxGeometry(0.16, 0.34, 0.16), flatMat(colors.poncho));
  upper.position.y = -0.17;
  arm.add(upper);

  const elbow = new THREE.Group();
  elbow.position.y = -0.34;
  upper.add(elbow);

  const lower = mesh(new THREE.BoxGeometry(0.14, 0.3, 0.14), flatMat(colors.glove));
  lower.position.y = -0.15;
  elbow.add(lower);

  const hand = mesh(new THREE.SphereGeometry(0.09, 6, 4), flatMat(colors.glove));
  hand.position.y = -0.32;
  elbow.add(hand);

  if (side === 'right') {
    const gunBody = mesh(new THREE.BoxGeometry(0.08, 0.09, 0.22), metalMat(colors.gun));
    gunBody.position.set(0, -0.34, 0.1);
    elbow.add(gunBody);
    const gunTip = mesh(new THREE.BoxGeometry(0.05, 0.05, 0.05), glowMat(colors.gunAccent, 1.6));
    gunTip.position.set(0, -0.34, 0.24);
    elbow.add(gunTip);
  } else {
    const coil = mesh(new THREE.TorusGeometry(0.1, 0.028, 5, 10), flatMat(colors.ponchoTrim));
    coil.rotation.x = Math.PI / 2;
    coil.position.set(0, -0.32, 0.05);
    elbow.add(coil);
  }

  return { group: arm, elbow, hand };
}

export function buildPlayerModel(colors = PlayerColors) {
  const root = new THREE.Group();
  root.name = 'PlayerModel';

  const hips = new THREE.Group();
  hips.position.y = 0.95;
  root.add(hips);

  // Torso / poncho
  const torso = mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.5, 6), flatMat(colors.undersuit));
  torso.position.y = 0.34;
  hips.add(torso);

  const poncho = mesh(new THREE.CylinderGeometry(0.46, 0.3, 0.52, 8, 1, true), flatMat(colors.poncho, { side: THREE.DoubleSide }));
  poncho.position.y = 0.36;
  hips.add(poncho);

  const ponchoTrim = mesh(new THREE.TorusGeometry(0.46, 0.03, 5, 8), flatMat(colors.ponchoTrim));
  ponchoTrim.rotation.x = Math.PI / 2;
  ponchoTrim.position.y = 0.1;
  hips.add(ponchoTrim);

  const belt = mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.09, 8), flatMat(colors.belt));
  belt.position.y = 0.08;
  hips.add(belt);
  const buckle = mesh(new THREE.BoxGeometry(0.1, 0.08, 0.04), metalMat(colors.buckle));
  buckle.position.set(0, 0.08, 0.3);
  hips.add(buckle);

  // Head
  const neck = new THREE.Group();
  neck.position.y = 0.66;
  hips.add(neck);
  const head = mesh(new THREE.IcosahedronGeometry(0.21, 0), flatMat(colors.skin));
  head.position.y = 0.2;
  neck.add(head);

  const visor = mesh(new THREE.BoxGeometry(0.28, 0.08, 0.05), glowMat(colors.visor, 1.1));
  visor.position.set(0, 0.21, 0.18);
  neck.add(visor);

  const hatBrim = mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.04, 10), flatMat(colors.hat));
  hatBrim.position.y = 0.34;
  neck.add(hatBrim);
  const hatCrown = mesh(new THREE.CylinderGeometry(0.19, 0.24, 0.24, 8), flatMat(colors.hat));
  hatCrown.position.y = 0.47;
  neck.add(hatCrown);
  const hatTrim = mesh(new THREE.TorusGeometry(0.19, 0.025, 5, 8), flatMat(colors.hatTrim));
  hatTrim.rotation.x = Math.PI / 2;
  hatTrim.position.y = 0.36;
  neck.add(hatTrim);

  // Limbs
  const legL = buildLeg(colors);
  legL.group.position.set(-0.13, -0.05, 0);
  hips.add(legL.group);
  const legR = buildLeg(colors);
  legR.group.position.set(0.13, -0.05, 0);
  hips.add(legR.group);

  const armL = buildArm(colors, 'left');
  armL.group.position.set(-0.34, 0.55, 0);
  hips.add(armL.group);
  const armR = buildArm(colors, 'right');
  armR.group.position.set(0.34, 0.55, 0);
  hips.add(armR.group);

  root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });

  return {
    root, hips, torso, poncho, neck, head,
    legL: legL.group, legR: legR.group,
    armL: armL.group, armR: armR.group,
    bootGlowL: legL.boot, bootGlowR: legR.boot,
  };
}
