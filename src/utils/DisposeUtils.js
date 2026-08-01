// Recursively disposes geometries/materials/textures under an Object3D so
// switching levels doesn't leak GPU resources. Three.js has no automatic GC
// for this - removing a mesh from the scene graph alone does not free it.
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
    }
  });
}
