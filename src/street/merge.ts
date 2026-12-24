import * as THREE from 'three';

const PARTS = [['position', 3], ['normal', 3], ['uv', 2]] as const;

/** Joins shapes into one, much faster than the three.js helper because it copies whole arrays. */
export function merge(list: THREE.BufferGeometry[]) {
  const points = list.reduce((n, g) => n + g.attributes.position.count, 0);
  const corners = list.reduce((n, g) => n + (g.index?.count ?? g.attributes.position.count), 0);
  const out = new THREE.BufferGeometry();
  for (const [name, size] of PARTS) {
    const all = new Float32Array(points * size);
    let at = 0;
    for (const g of list) {
      const a = g.attributes[name];
      if (a) all.set(a.array, at);
      at += g.attributes.position.count * size;
    }
    out.setAttribute(name, new THREE.BufferAttribute(all, size));
  }
  const index = points > 65535 ? new Uint32Array(corners) : new Uint16Array(corners);
  let i = 0;
  let first = 0;
  for (const g of list) {
    const from = g.index?.array;
    const n = from ? from.length : g.attributes.position.count;
    for (let k = 0; k < n; k++) index[i++] = first + (from ? from[k] : k);
    first += g.attributes.position.count;
  }
  out.setIndex(new THREE.BufferAttribute(index, 1));
  return out;
}
