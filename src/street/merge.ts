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

/**
 * For phones: every plain-coloured shape goes into one of a few big ones, with its colour kept on the shape itself.
 * Each separate paint costs a phone's processor about as much as drawing the shape does.
 */
export function pool(batches: Map<THREE.Material, THREE.BufferGeometry[]>, keep: THREE.Material[] = []) {
  const pooled = new Map<string, { like: THREE.MeshStandardMaterial; list: THREE.BufferGeometry[]; colors: { n: number; c: THREE.Color }[] }>();
  const near = (v: number, step: number) => Math.round(v / step) * step;
  for (const [m, list] of batches) {
    const s = m as THREE.MeshStandardMaterial;
    const plain = s.type === 'MeshStandardMaterial' && !s.map && !s.normalMap && !s.alphaMap && !s.emissiveMap && !s.transparent && !s.vertexColors
      && (s.emissive.getHex() === 0 || s.emissiveIntensity === 0) && !Object.hasOwn(s, 'onBeforeCompile');
    if (!plain || keep.includes(m)) continue;
    const key = [near(s.roughness, 0.25), near(s.metalness, 0.5), s.side, s.flatShading, near(s.envMapIntensity, 0.5)].join();
    let p = pooled.get(key);
    if (!p) pooled.set(key, (p = { like: s, list: [], colors: [] }));
    p.list.push(...list);
    p.colors.push(...list.map((g) => ({ n: g.attributes.position.count, c: s.color })));
    batches.delete(m);
  }
  return [...pooled.values()].map(({ like, list, colors }) => {
    const g = merge(list);
    const all = new Uint8Array(g.attributes.position.count * 4);
    let i = 0;
    for (const { n, c } of colors) {
      const four = [c.r, c.g, c.b, 1].map((v) => Math.round(Math.sqrt(Math.min(1, v)) * 255));
      for (let k = 0; k < n; k++, i += 4) all.set(four, i);
    }
    g.setAttribute('color', new THREE.BufferAttribute(all, 4, true));
    const m = like.clone();
    m.color.set('#ffffff');
    m.vertexColors = true;
    /* Kept as square roots, so dark colours do not turn into steps. */
    m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb *= vColor.rgb;'); };
    m.customProgramCacheKey = () => 'pool';
    return { g, m };
  });
}
