// Recursively disposes geometries/materials/textures/shadow-map render
// targets under an Object3D so switching levels doesn't leak GPU resources.
// Three.js has no automatic GC for this - removing an object from the scene
// graph alone does not free it. Shadow-casting lights are an easy miss here:
// the renderer lazily allocates a shadow-map render-target texture the first
// time a light with castShadow renders, and nothing frees it automatically
// when the light itself is discarded.
export function disposeObject3D(root) {
  root.traverse((child) => {
    if (child.isMesh || child.isPoints || child.isLine) {
      child.geometry?.dispose();
      const materials = Array.isArray(child.material) ? child.material : [child.material];
      for (const mat of materials) {
        if (!mat) continue;
        for (const key of Object.keys(mat)) {
          const value = mat[key];
          if (value && value.isTexture) value.dispose();
        }
        mat.dispose();
      }
    } else if (child.isLight && child.shadow && child.shadow.map) {
      child.shadow.map.dispose();
      child.shadow.map = null;
    }
  });
}
