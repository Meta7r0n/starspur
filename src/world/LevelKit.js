import * as THREE from 'three';

// Shared low-poly prop builders used by every hand-built world (TestRange,
// Hub, and campaign levels) so the same checkpoint flag / sign / wall /
// building silhouette reads consistently everywhere, instead of three
// slightly-diverging copies.

export function boxMesh(w, h, d, color, opts = {}) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const mat = new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.85, metalness: 0.05, ...opts });
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

// Standard outdoor 3-light rig: hemisphere ambient + a shadow-casting
// directional "sun" (key light) + a softer, non-shadow-casting directional
// "fill" from roughly the opposite side. Every level used to hand-roll its
// own hemi+sun pair with no fill light; any face angled away from the sun
// had only the hemisphere's ambient term to go on, which read as near-black
// on walls/character surfaces facing away from it - a real readability
// problem, not just an aesthetic one (see README critique notes). The fill
// light is deliberately cheap (no shadow map) since it only needs to raise
// the unlit-side floor, not add a second real shadow.
export function addOutdoorLighting(group, scene, {
  hemiSky, hemiGround, hemiIntensity = 3.2,
  sunColor, sunIntensity = 2.3, sunPos,
  fillColor = 0xa8c0d8, fillIntensity = 1.8, fillPos = null,
  shadowBounds = 40, shadowFar = 100,
  fogColor, fogNear = 35, fogFar = 130,
} = {}) {
  const hemi = new THREE.HemisphereLight(hemiSky, hemiGround, hemiIntensity);
  group.add(hemi);

  const sun = new THREE.DirectionalLight(sunColor, sunIntensity);
  sun.position.copy(sunPos);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -shadowBounds; sun.shadow.camera.right = shadowBounds;
  sun.shadow.camera.top = shadowBounds; sun.shadow.camera.bottom = -shadowBounds;
  sun.shadow.camera.near = 1; sun.shadow.camera.far = shadowFar;
  sun.shadow.bias = -0.0015;
  sun.shadow.normalBias = 0.02;
  group.add(sun);

  const fill = new THREE.DirectionalLight(fillColor, fillIntensity);
  fill.position.copy(fillPos || new THREE.Vector3(-sunPos.x, Math.max(8, sunPos.y * 0.35), -sunPos.z));
  group.add(fill);

  if (fogColor !== undefined) scene.fog = new THREE.Fog(fogColor, fogNear, fogFar);

  return { hemi, sun, fill };
}

export function addWall(group, world, x, y, z, w, h, d, color = 0x6f6a5c) {
  const m = boxMesh(w, h, d, color);
  m.position.set(x, y + h / 2, z);
  group.add(m);
  world.addBox({ min: new THREE.Vector3(x - w / 2, y, z - d / 2), max: new THREE.Vector3(x + w / 2, y + h, z + d / 2), ground: false });
  return m;
}

export function addCheckpointFlag(group, checkpointsArray, pos) {
  const flag = new THREE.Group();
  const pole = boxMesh(0.08, 2, 0.08, 0xdddddd, { metalness: 0.6, roughness: 0.3 });
  pole.position.y = 1;
  flag.add(pole);
  const cloth = boxMesh(0.7, 0.45, 0.04, 0xf4c430, { emissive: 0x332600, emissiveIntensity: 0.3 });
  cloth.position.set(0.4, 1.6, 0);
  flag.add(cloth);
  flag.position.copy(pos);
  group.add(flag);
  checkpointsArray.push({ position: pos.clone(), mesh: flag, id: `cp-${checkpointsArray.length}` });
  return flag;
}

export function addGrapplePost(group, world, pos, tag = 'post') {
  const post = new THREE.Group();
  const pole = boxMesh(0.1, pos.y, 0.1, 0x2a2a2a, { metalness: 0.7, roughness: 0.35 });
  pole.position.set(0, -pos.y / 2, 0);
  post.add(pole);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.06, 6, 12), new THREE.MeshStandardMaterial({ color: 0xf4c430, emissive: 0xf4c430, emissiveIntensity: 0.9, flatShading: true }));
  post.add(ring);
  post.position.copy(pos);
  group.add(post);
  world.addGrapplePoint(pos, { tag });
  return post;
}

export function addSign(group, position, text, { width = 3.2, height = 0.8, bg = '#1a1510', fg = '#f4c430', fontSize = 22 } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = fg; ctx.font = `bold ${fontSize}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 32);
  const tex = new THREE.CanvasTexture(canvas);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: tex }));
  sign.position.copy(position);
  group.add(sign);
  return sign;
}

export function buildingFacade(scene, group, world, { position, size, color, roofColor, doorless = false }) {
  const fGroup = new THREE.Group();
  fGroup.position.copy(position);
  group.add(fGroup);
  const body = boxMesh(size.x, size.y, size.z, color);
  body.position.y = size.y / 2;
  fGroup.add(body);
  const roof = boxMesh(size.x + 0.4, 0.4, size.z + 0.4, roofColor, { roughness: 0.6 });
  roof.position.y = size.y + 0.2;
  fGroup.add(roof);
  if (!doorless) {
    // A dark doorway silhouette (no walkable interior yet - see README gap
    // list) still needs a visible frame or it reads as a flat black hole
    // punched in the wall rather than a recessed opening.
    const frame = boxMesh(1.3, 2.0, 0.12, roofColor, { roughness: 0.7 });
    frame.position.set(0, 1.0, size.z / 2 + 0.08);
    fGroup.add(frame);
    const doorway = boxMesh(1.1, 1.8, 0.24, 0x231a12, { roughness: 1 });
    doorway.position.set(0, 0.9, size.z / 2 + 0.05);
    fGroup.add(doorway);
  }
  world.addBox({
    min: new THREE.Vector3(position.x - size.x / 2, 0, position.z - size.z / 2),
    max: new THREE.Vector3(position.x + size.x / 2, size.y, position.z + size.z / 2),
    ground: false,
  });
  return fGroup;
}

export function addArchway(group, world, position, label, onEnter, { legColor = 0x555a60, topColor = 0xf4c430 } = {}) {
  const aGroup = new THREE.Group();
  aGroup.position.copy(position);
  group.add(aGroup);
  const legL = boxMesh(0.5, 3, 0.5, legColor, { metalness: 0.5 });
  legL.position.set(-1.6, 1.5, 0);
  aGroup.add(legL);
  const legR = legL.clone();
  legR.position.set(1.6, 1.5, 0);
  aGroup.add(legR);
  const top = boxMesh(3.6, 0.5, 0.5, topColor, { emissive: 0x332600, emissiveIntensity: 0.4 });
  top.position.set(0, 3.1, 0);
  aGroup.add(top);
  if (label) addSign(group, position.clone().setY(0).add(new THREE.Vector3(0, 4, -0.3)), label.toUpperCase());
  if (onEnter) world.addProximityZone(position, 3, `Enter ${label || 'the archway'} (E)`, onEnter);
  return aGroup;
}
