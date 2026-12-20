import * as THREE from './three.module.min.js';

let grad = null;
export function gradient() {
  if (grad) return grad;
  const d = new Uint8Array([110, 190, 255]);
  grad = new THREE.DataTexture(d, 3, 1, THREE.RedFormat);
  grad.minFilter = grad.magFilter = THREE.NearestFilter;
  grad.needsUpdate = true;
  return grad;
}

const cache = new Map();
// material cartoon (com cache por cor)
export function toon(color, extra) {
  if (!extra) {
    if (cache.has(color)) return cache.get(color);
    const m = new THREE.MeshToonMaterial({ color, gradientMap: gradient() });
    m.userData.shared = true;
    cache.set(color, m);
    return m;
  }
  return new THREE.MeshToonMaterial(Object.assign({ color, gradientMap: gradient() }, extra));
}

const outlineMat = new THREE.MeshBasicMaterial({ color: 0x1a1024, side: THREE.BackSide });
outlineMat.userData.shared = true;
// contorno estilo desenho (casco invertido)
export function outline(mesh, s = 1.07) {
  const o = new THREE.Mesh(mesh.geometry, outlineMat);
  o.scale.setScalar(s);
  o.userData.outline = true;
  mesh.add(o);
  return o;
}

export function shade(hex, f) {
  const c = new THREE.Color(hex);
  c.multiplyScalar(f);
  return c.getHex();
}

export function disposeTree(obj) {
  obj.traverse(o => {
    if (o.geometry && !o.geometry.userData.shared && !o.userData.outline) o.geometry.dispose();
    if (o.material) {
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      ms.forEach(m => { if (!m.userData.shared) { if (m.map) m.map.dispose(); m.dispose(); } });
    }
  });
}
