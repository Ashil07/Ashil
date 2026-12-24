/** Where the van goes: a road along the cliffs, up to a headland with a path of red gates and the sunrise. */
import * as THREE from 'three';
import { boardArt, canvas, seeded, texture } from './art';
import { papers, wins } from './content';

const ss = THREE.MathUtils.smoothstep;
const lerp = THREE.MathUtils.lerp;

/* ---------- the lie of the land, in metres. The sea is at 0 and lies towards -z. ---------- */
export const PATH_X = 4;
export const GATES = wins.map((_w, i) => -2.5 - i * 5.5);
export const LAST_GATE = GATES[GATES.length - 1] - 16.5;
export const RACK = { x: 6.15, z: GATES[GATES.length - 1] - 9.5 };
const START = -80;
const PARK = 7.5;
const roadZ = (x: number) => (1 - ss(x, -34, -11)) * (2.3 * Math.sin(x * 0.088) + 1.1 * Math.sin(x * 0.041 + 1));
const roadY = (x: number) => 4 + 8 * ss(x, -84, -13);
const head = (x: number) => ss(x, -12, -5) * (1 - ss(x, 15, 23));
const edge = (x: number) => lerp(roadZ(x) - 4.6, LAST_GATE - 6 + ((x - PATH_X) / 9) ** 2 * 9, head(x)) + Math.sin(x * 0.9) * 0.4 + Math.sin(x * 2.3) * 0.2;
export function ground(x: number, z: number) {
  let y = roadY(x) + head(x) * (2.6 * ss(-z, 0, 30) - 1.5 * ss(-z, -LAST_GATE + 1, -LAST_GATE + 7));
  const up = z - (roadZ(x) + 8);
  if (up > 0) y += ss(up, 0, 16) * (9 + Math.sin(x * 0.21) * 2.5) + Math.sin(x * 0.8 + z * 0.5) * 0.25 * ss(up, 0, 3);
  const off = Math.min(Math.abs(z - roadZ(x)) - 3.2, head(x) > 0.5 && z < 0 ? Math.abs(x - PATH_X) - 1.8 : 99);
  y += ss(off, 0, 2.5) * (Math.sin(x * 1.3) * Math.cos(z * 1.1) * 0.12 + 0.05);
  return lerp(y, -3, ss(edge(x) - z, 0, 3.6 + Math.sin(x * 1.7) * 0.8));
}
/** Where the van is after `t` of the drive (0 to 1), and which way it points. */
export function vanOnRoad(t: number, out: THREE.Object3D) {
  const x = lerp(START, PARK, t);
  const at = (k: number) => { const m = ss(k, -9, 5); return new THREE.Vector3(k, roadY(k) + 0.03, roadZ(k) + lerp(-1.25, 1.1, m)); };
  const p = at(x);
  const q = at(x + 0.4).sub(at(x - 0.4));
  out.position.copy(p);
  out.rotation.y = -Math.atan2(q.z, q.x);
  out.rotation.z = Math.atan2(q.y, q.x);
  return x - START;
}

type Kit = {
  put: (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, shift?: boolean) => void;
  block: (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number) => void;
  tube: (points: number[][], r: number, m: THREE.Material, seg?: number) => void;
  tree: (x: number, z: number, h: number, size: number, y?: number) => void;
  lantern: (x: number, y: number, z: number, r: number, red: boolean, parent?: THREE.Object3D) => void;
  flat: (color: string, roughness?: number, metalness?: number) => THREE.MeshStandardMaterial;
  tint: (m: THREE.MeshStandardMaterial, color: string) => THREE.MeshStandardMaterial;
  wood: THREE.MeshStandardMaterial;
  plaster: THREE.MeshStandardMaterial;
  asphalt: THREE.Texture;
  small: boolean;
};

/** Built in slices: each `yield` lets the page draw a frame in between. */
export function* makeCoast({ put, block, tube, tree, lantern, flat, tint, wood, plaster, asphalt, small }: Kit) {
  const group = new THREE.Group();
  const rand = seeded(23);
  const own = (g: THREE.BufferGeometry, m: THREE.Material, cast = false) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; group.add(o); return o; };

  /* land */
  {
    const [x0, x1, z0, z1, s] = [-104, 46, LAST_GATE - 14, 34, 0.75];
    const nx = Math.round((x1 - x0) / s);
    const nz = Math.round((z1 - z0) / s);
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, nx, nz).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
    const p = g.attributes.position;
    const uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { p.setY(i, ground(p.getX(i), p.getZ(i))); uv.setXY(i, p.getX(i), p.getZ(i)); }
    g.computeVertexNormals();
    const n = g.attributes.normal;
    const col = new Float32Array(p.count * 3);
    const c = new THREE.Color();
    const [grass, light, rock, deep, gravel] = ['#4f9a5b', '#8cc46a', '#a08fb0', '#6a5f8e', '#e6d3b8'].map((k) => new THREE.Color(k));
    for (let i = 0; i < p.count; i++) {
      const [x, z] = [p.getX(i), p.getZ(i)];
      const patch = 0.5 + 0.5 * Math.sin(x * 0.55 + Math.sin(z * 0.4) * 2) * Math.cos(z * 0.6 + Math.sin(x * 0.3));
      c.copy(grass).lerp(light, Math.round(patch * 3) / 3);
      if (head(x) > 0.6 && z < 1 && z > LAST_GATE - 3 && Math.abs(x - PATH_X) < 1.7) c.copy(gravel);
      c.lerp(rock.clone().lerp(deep, ss(-p.getY(i), -9, 1)), 1 - ss(n.getY(i), 0.55, 0.78));
      c.toArray(col, i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    own(g, new THREE.MeshStandardMaterial({ vertexColors: true, map: plaster.map, roughness: 0.95 }), true);
  }

  yield;
  /* road: asphalt, edge lines, a broken middle line, a white rail on the sea side */
  const ribbon = (from: number, to: number, left: (x: number) => number, right: (x: number) => number, lift: number, step = 0.8) => {
    const n = Math.max(1, Math.round((to - from) / step));
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i <= n; i++) {
      const x = lerp(from, to, i / n);
      for (const z of [left(x), right(x)]) { pos.push(x, roadY(x) + lift, z); uv.push(x / 3.2, z / 3.2); }
      if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
  const map = asphalt.clone();
  map.repeat.set(1, 1);
  const wide = (x: number) => 2.7 + 1.2 * ss(x, -11, -5);
  own(ribbon(-104, 13, (x) => roadZ(x) - 2.7, (x) => roadZ(x) + wide(x), 0.03), new THREE.MeshStandardMaterial({ map, color: '#a39cc0', roughness: 0.85 }));
  const paint = new THREE.MeshStandardMaterial({ color: '#fbf6ff', roughness: 0.8 });
  own(ribbon(-104, 11, (x) => roadZ(x) - 2.42, (x) => roadZ(x) - 2.3, 0.045), paint);
  own(ribbon(-104, -10, (x) => roadZ(x) + 2.3, (x) => roadZ(x) + 2.42, 0.045), paint);
  for (let x = -102; x < -12; x += 4) put(ribbon(x, x + 2, (k) => roadZ(k) - 0.06, (k) => roadZ(k) + 0.06, 0.045), paint, 0, 0, 0, false);
  const rail = flat('#f3f0ff', 0.45);
  const steel = flat('#8f8ab0', 0.5);
  for (const y of [0.62, 0.42]) tube(Array.from({ length: 60 }, (_, i) => { const x = lerp(-100, -9, i / 59); return [x, roadY(x) + y, roadZ(x) - 3.05]; }), 0.055, rail, 220);
  for (let x = -100; x < -9; x += 2.2) block(0.08, 0.8, 0.08, steel, x, roadY(x) + 0.34, roadZ(x) - 3.12);

  yield;
  /* telegraph poles against the sky, and a sign that says where this goes */
  const cement = tint(plaster, '#8f88a8');
  const rubber = flat('#1d1a30', 0.8);
  const poles: number[][] = [];
  for (let x = -98; x < -14; x += 15) {
    const [y, z] = [roadY(x), roadZ(x) - 3.75];
    poles.push([x, y, z]);
    put(new THREE.CylinderGeometry(0.08, 0.12, 6.6, 10), cement, x, y + 3.1, z);
    block(0.07, 0.08, 1.4, rubber, x, y + 6, z);
    block(0.07, 0.08, 1.1, rubber, x, y + 5.55, z);
  }
  for (let i = 0; i + 1 < poles.length; i++) for (const [o, h] of [[-0.6, 6.08], [0.6, 6.08], [0, 5.6]]) {
    const [a, b] = [poles[i], poles[i + 1]];
    tube([[a[0], a[1] + h, a[2] + o], [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + h - 0.5, (a[2] + b[2]) / 2 + o], [b[0], b[1] + h, b[2] + o]], 0.014, rubber, 18);
  }
  {
    const x = -20;
    const z = roadZ(x) + 4.4;
    for (const o of [-0.5, 0.5]) block(0.07, 2.5, 0.07, steel, x, roadY(x) + 1.2, z + o);
    const s = own(new THREE.PlaneGeometry(1.5, 0.75), new THREE.MeshStandardMaterial({ map: boardArt(['神社', 'Shrine, straight on'], '#1f5fd0', '#ffffff', 900, 450, 190), roughness: 0.5 }));
    s.position.set(x - 0.05, roadY(x) + 2.15, z);
    s.rotation.y = -Math.PI / 2;
  }

  yield;
  /* cherry trees and pines on the hill side */
  for (const [x, z, h, s] of [[-72, 7.6, 4.2, 1.9], [-55, 8.2, 4.6, 2.1], [-41, 7.4, 4.3, 1.9], [-29, 7.8, 4.8, 2.2], [-19, 7.6, 4.2, 1.9], [-3.6, -6.2, 4.4, 2.1], [11.2, -9.2, 4.6, 2.2], [-2.4, -17, 4.2, 1.9], [11.4, -21.5, 4.5, 2.1], [-3, -29.5, 4, 1.8]]) {
    const zz = z > 0 ? roadZ(x) + z : z;
    tree(x, zz, h, s, ground(x, zz) - 0.1);
  }

  yield;
  /* gates */
  const red = flat('#ea4530', 0.5);
  const ink = flat('#2c2440', 0.6);
  const rope = flat('#f0d9a4', 0.9);
  const paper = Object.assign(flat('#fffaf0', 0.9), { side: THREE.DoubleSide });
  const cedar = tint(wood, '#d8a878');
  const beam = (w: number, t: number, d: number, rise: number) => {
    const s = new THREE.Shape();
    s.moveTo(-w / 2, rise);
    s.quadraticCurveTo(0, -rise * 0.55, w / 2, rise);
    s.lineTo(w / 2 + t * 0.35, rise + t);
    s.quadraticCurveTo(0, t - rise * 0.55, -w / 2 - t * 0.35, rise + t);
    s.closePath();
    return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 20 }).translate(0, 0, -d / 2);
  };
  const torii = (z: number, k: number) => {
    const y = ground(PATH_X, z);
    for (const s of [-1, 1]) {
      put(new THREE.CylinderGeometry(0.13 * k, 0.15 * k, 2.95 * k, 20).rotateZ(s * 0.035), red, PATH_X + s * 1.42 * k, y + 1.45 * k, z, false);
      put(new THREE.CylinderGeometry(0.19 * k, 0.21 * k, 0.42 * k, 20), ink, PATH_X + s * 1.47 * k, y + 0.16 * k, z, false);
    }
    put(new THREE.BoxGeometry(3.5 * k, 0.19 * k, 0.15 * k), red, PATH_X, y + 2.28 * k, z, false);
    put(beam(3.75 * k, 0.17 * k, 0.26 * k, 0.09 * k), red, PATH_X, y + 2.93 * k, z, false);
    put(beam(4.05 * k, 0.13 * k, 0.36 * k, 0.1 * k), ink, PATH_X, y + 3.1 * k, z, false);
    return y;
  };
  const plaqueArt = (big: string, line: string) => {
    const [c, g] = canvas(1024, 480);
    g.fillStyle = '#23204a';
    g.fillRect(0, 0, 1024, 480);
    g.strokeStyle = '#ffd24a';
    g.lineWidth = 18;
    g.strokeRect(24, 24, 976, 432);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const fit = (t: string, size: number, font: string, y: number, color: string) => {
      g.font = `${size}px ${font}`;
      g.font = `${Math.min(size, Math.floor((size * 880) / g.measureText(t).width))}px ${font}`;
      g.fillStyle = color;
      g.fillText(t, 512, y);
    };
    fit(big, 176, '"Dela Gothic One"', 184, '#ffd24a');
    fit(line, 96, '"Dela Gothic One"', 348, '#fff6e6');
    return texture(c);
  };
  GATES.forEach((z, i) => {
    const y = torii(z, 1);
    const art = plaqueArt(wins[i].place, wins[i].event);
    const p = own(new THREE.PlaneGeometry(1.62, 0.76), new THREE.MeshBasicMaterial({ map: art, color: '#d2d2d2', fog: false }));
    p.position.set(PATH_X, y + 2.56, z + 0.24);
    p.rotation.x = 0.1;
    put(new THREE.BoxGeometry(1.72, 0.86, 0.06).rotateX(0.1), red, PATH_X, y + 2.56, z + 0.2, false);
    for (const s of [-1, 1]) lantern(PATH_X + s * 1.12, y + 1.86, z + 0.05, 0.13, s > 0, group);
  });
  {
    /* the last gate, twice the size, with a straw rope and paper streamers */
    const y = torii(LAST_GATE, 1.9);
    const sag = (t: number) => y + 4.05 - Math.sin(Math.PI * t) * 0.5;
    const line = Array.from({ length: 13 }, (_, i) => [PATH_X - 2.6 + (5.2 * i) / 12, sag(i / 12), LAST_GATE + 0.05]);
    tube(line, 0.085, rope, 60);
    for (const t of [0.2, 0.4, 0.6, 0.8]) for (let k = 0; k < 4; k++) put(new THREE.PlaneGeometry(0.17, 0.2).rotateZ(k % 2 ? 0.35 : -0.35), paper, PATH_X - 2.6 + 5.2 * t + (k % 2 ? 0.06 : -0.03), sag(t) - 0.2 - k * 0.15, LAST_GATE + 0.12 + k * 0.005, false);
  }

  yield;
  /* stone path and stone lamps */
  const stone = tint(plaster, '#cfc8dc');
  for (let z = -1.5; z > LAST_GATE - 1; z -= 0.72) block(2.1 + rand() * 0.12, 0.12, 0.62, stone, PATH_X + (rand() - 0.5) * 0.06, ground(PATH_X, z) + 0.02, z);
  const flame = new THREE.MeshStandardMaterial({ color: '#ffd9a0', emissive: '#ffb95c', emissiveIntensity: 1.5 });
  const toro = (x: number, z: number) => {
    const y = ground(x, z);
    put(new THREE.CylinderGeometry(0.22, 0.27, 0.16, 6), stone, x, y + 0.06, z);
    put(new THREE.CylinderGeometry(0.09, 0.12, 0.62, 10), stone, x, y + 0.44, z);
    put(new THREE.CylinderGeometry(0.22, 0.14, 0.1, 6), stone, x, y + 0.79, z);
    put(new THREE.CylinderGeometry(0.135, 0.135, 0.22, 6), flame, x, y + 0.94, z, false);
    put(new THREE.ConeGeometry(0.34, 0.2, 6), stone, x, y + 1.14, z);
    put(new THREE.SphereGeometry(0.055, 10, 8), stone, x, y + 1.27, z);
  };
  GATES.forEach((z) => { for (const s of [-1, 1]) toro(PATH_X + s * 2.15, z - 2.7); });

  yield;
  /* a small shrine among the trees */
  {
    const [x, z] = [10.2, GATES[2] - 1];
    const y = ground(x, z);
    block(2.6, 0.5, 2.2, stone, x, y + 0.2, z);
    block(1.9, 1.5, 1.5, cedar, x, y + 1.2, z);
    for (const k of [-0.9, 0.9]) block(0.14, 1.6, 0.14, red, x - 0.98, y + 1.25, z + k * 0.85);
    const s = new THREE.Shape();
    s.moveTo(-1.7, 0);
    s.quadraticCurveTo(-0.5, 0.25, 0, 1.15);
    s.quadraticCurveTo(0.5, 0.25, 1.7, 0);
    s.lineTo(1.6, -0.14);
    s.quadraticCurveTo(0, 0.5, -1.6, -0.14);
    put(new THREE.ExtrudeGeometry(s, { depth: 2.8, bevelEnabled: false, curveSegments: 14 }).translate(0, 0, -1.4), flat('#3a4a88', 0.5), x, y + 2.0, z, false);
    put(new THREE.CylinderGeometry(0.1, 0.1, 3, 10).rotateX(Math.PI / 2), ink, x, y + 3.12, z, false);
  }

  yield;
  /* the rack of wooden wishes: papers hang here, and one is left for the visitor */
  const wishes: THREE.Mesh[] = [];
  let hang = (_name: string) => {};
  {
    const rack = new THREE.Group();
    const y = ground(RACK.x, RACK.z);
    rack.position.set(RACK.x, y, RACK.z);
    rack.rotation.y = -0.3;
    group.add(rack);
    const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, yy: number, z: number) => { const o = new THREE.Mesh(g, m); o.position.set(x, yy, z); o.castShadow = o.receiveShadow = true; rack.add(o); return o; };
    for (const x of [-0.95, 0.95]) add(new THREE.BoxGeometry(0.09, 1.9, 0.09), red, x, 0.93, 0);
    for (const h of [1.62, 1.0]) add(new THREE.BoxGeometry(1.95, 0.06, 0.05), cedar, 0, h, 0);
    for (const s of [-1, 1]) add(new THREE.BoxGeometry(2.3, 0.05, 0.42).rotateX(s * 0.5), flat('#3a4a88', 0.5), 0, 1.96, s * 0.17);
    const face = (title: string, small_: string) => {
      const [c, g] = canvas(512, 384);
      g.drawImage(wood.map!.image as CanvasImageSource, 0, 0, 512, 384);
      g.fillStyle = 'rgba(255,222,176,.72)';
      g.fillRect(0, 0, 512, 384);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = '#3a1c2a';
      const words = title.split(' ');
      const rows: string[] = [];
      g.font = '62px "Yusei Magic"';
      for (const w of words) { const l = rows[rows.length - 1]; if (l && g.measureText(`${l} ${w}`).width < 420) rows[rows.length - 1] = `${l} ${w}`; else rows.push(w); }
      rows.slice(0, 3).forEach((r, i) => g.fillText(r, 256, 222 + (i - (Math.min(3, rows.length) - 1) / 2) * 62 - (small_ ? 18 : 0)));
      g.font = '34px "Yusei Magic"';
      g.fillStyle = '#c03a2c';
      g.fillText(small_, 256, 336);
      if (!title) {
        /* a cat, drawn the way people draw on these */
        g.strokeStyle = '#3a1c2a';
        g.lineWidth = 9;
        g.lineJoin = g.lineCap = 'round';
        g.beginPath();
        [[176, 300], [166, 176], [190, 128], [226, 166], [286, 166], [322, 128], [346, 176], [336, 300]].forEach(([x, yy], i) => (i ? g.lineTo(x, yy) : g.moveTo(x, yy)));
        g.closePath();
        g.stroke();
        for (const x of [224, 288]) { g.beginPath(); g.arc(x, 220, 9, 0, 7); g.fill(); }
        g.beginPath();
        g.arc(244, 246, 13, 0, Math.PI);
        g.arc(270, 246, 13, 0, Math.PI);
        g.stroke();
      }
      return texture(c);
    };
    const s = new THREE.Shape();
    [[-0.24, -0.17], [0.24, -0.17], [0.24, 0.1], [0, 0.2], [-0.24, 0.1]].forEach(([x, yy], i) => (i ? s.lineTo(x, yy) : s.moveTo(x, yy)));
    s.closePath();
    const front = new THREE.ShapeGeometry(s);
    const uv = front.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) + 0.24) / 0.48, (uv.getY(i) + 0.17) / 0.37);
    const back = new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: false });
    const texts = [...papers.slice(0, 5).map((p) => [p.title, p.where]), ...Array.from({ length: Math.max(0, 5 - papers.length) }, () => ['', ''])];
    texts.splice(1, 0, ['Your project here', '']);
    texts.forEach(([title, where], i) => {
      const x = -0.6 + (i % 3) * 0.6;
      const h = i < 3 ? 1.33 : 0.71;
      const w = add(back, cedar, x, h, 0.045);
      w.rotation.z = (rand() - 0.5) * 0.09;
      const f = new THREE.Mesh(front, new THREE.MeshStandardMaterial({ map: face(title, where), roughness: 0.8 }));
      f.position.z = 0.023;
      w.add(f);
      for (const k of [-1, 1]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.18, 6), red); c.position.set(k * 0.035, 0.24, 0.01); c.rotation.z = k * 0.35; w.add(c); }
      w.userData.mine = i === 1;
      if (i === 1) hang = (name) => { (f.material as THREE.MeshStandardMaterial).map = face('Thank you', name.slice(0, 18)); };
      wishes.push(w);
    });
  }

  yield;
  /* grass and flowers where the camera passes */
  {
    const blade = new THREE.BufferGeometry();
    const v: number[] = [];
    for (let i = 0; i < 5; i++) { const a = i * 1.26; const [x, z] = [Math.cos(a) * 0.05, Math.sin(a) * 0.05]; v.push(x - 0.022, 0, z, x + 0.022, 0, z, x * 2.6, 0.2 + (i % 3) * 0.06, z * 2.6); }
    blade.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    blade.setAttribute('normal', new THREE.Float32BufferAttribute(v.map((_k, i) => (i % 3 === 1 ? 1 : 0)), 3));
    const scatter = (g: THREE.BufferGeometry, colors: string[], count: number, lift: number) => {
      const m = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.95 }), count);
      const o = new THREE.Object3D();
      let n = 0;
      for (let tries = 0; n < count && tries < count * 8; tries++) {
        const near = rand() < 0.5;
        const x = near ? -96 + rand() * 90 : -7 + rand() * 22;
        const z = near ? roadZ(x) + (rand() < 0.3 ? -3.4 - rand() * 0.9 : 3 + rand() * rand() * 9) : 3 - rand() * -(LAST_GATE - 4);
        if (!near && (Math.abs(x - PATH_X) < 1.6 || (z > -3 && x > -7))) continue;
        if (edge(x) > z - 0.3) continue;
        o.position.set(x, ground(x, z) + lift, z);
        o.rotation.set(0, rand() * 7, 0);
        o.scale.setScalar(0.7 + rand() * 0.9);
        o.updateMatrix();
        m.setMatrixAt(n, o.matrix);
        m.setColorAt(n, new THREE.Color(colors[Math.floor(rand() * colors.length)]));
        n++;
      }
      m.count = n;
      /* Drawn last and left out of the depth picture, so each blade doesn't get its own ink outline. */
      (m.material as THREE.Material).depthWrite = false;
      m.renderOrder = 1;
      m.receiveShadow = true;
      group.add(m);
    };
    scatter(blade, ['#4f9a5b', '#6fb85e', '#9ccf6c', '#3f8a5a'], small ? 1600 : 4200, 0);
    scatter(new THREE.IcosahedronGeometry(0.045, 0).translate(0, 0.2, 0), ['#ff8fb0', '#ffd24a', '#ffffff', '#b99cff'], small ? 260 : 620, 0);
  }

  yield;
  /* islands on the horizon */
  const isle = new THREE.MeshBasicMaterial({ color: '#9b74b6', fog: false });
  for (const [x, z, w, h] of [[-560, -300, 120, 46], [-330, -430, 80, 26], [-170, -470, 60, 20], [-95, -520, 34, 12], [150, -520, 90, 30], [300, -440, 120, 52]]) {
    const o = own(new THREE.SphereGeometry(1, 20, 10, 0, 7, 0, Math.PI / 2), isle);
    o.scale.set(w, h, w * 0.5);
    o.position.set(x, -0.4, z);
    o.receiveShadow = false;
  }

  /* sea */
  const sea = new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, dawn: { value: 0 }, day: { value: 0 }, sun: { value: new THREE.Vector3(0, 0, -1) } },
    vertexShader: 'varying vec3 w; void main(){ vec4 p = modelMatrix * vec4(position, 1.); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: `uniform float t, dawn, day; uniform vec3 sun; varying vec3 w;
      vec3 hex(float r, float g, float b){ return pow(vec3(r, g, b) / 255., vec3(2.2)); }
      float h(vec2 p){ uvec2 q = uvec2(ivec2(p)) * uvec2(1597334673U, 3812015801U); return float((q.x ^ q.y) * 1597334673U) / 4294967295.; }
      float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main(){
        vec3 d = w - cameraPosition; float far = length(d); d /= far;
        float f = pow(1. - abs(d.y), 5.);
        vec3 deep = mix(mix(hex(44., 38., 118.), hex(84., 108., 186.), dawn), hex(20., 122., 196.), day);
        vec3 glow = mix(mix(hex(226., 122., 140.), hex(255., 196., 146.), dawn), hex(196., 236., 252.), day);
        vec3 c = mix(deep, glow, clamp(f * .95, 0., 1.));
        /* Flat brush strokes for waves: long and thin, fading with distance. */
        float a = n2(w.xz * vec2(.22, .8) + vec2(t * .16, t * .35)) * .6 + n2(w.xz * vec2(.6, 2.1) - vec2(t * .22, -t * .3)) * .4;
        float near = 1. - smoothstep(20., 90., far);
        c = mix(c, c * 1.45 + .012, smoothstep(.56, .6, a) * (.25 + .5 * near));
        /* Seen from above the strokes and the light calm down, so the water doesn't turn into a pattern. */
        float low = 1. - smoothstep(.2, .62, abs(d.y));
        c = mix(c, vec3(1.), smoothstep(.72, .75, a) * near * (.18 + .32 * low));
        /* The path of light under the sun. */
        float al = dot(normalize(d.xz), normalize(sun.xz));
        float lane = smoothstep(.93, 1., al) * smoothstep(-.03, .05, sun.y);
        float s = n2(w.xz * vec2(.45, 1.7) + vec2(t * .3, t * .7));
        c += hex(255., 214., 150.) * smoothstep(.66 - lane * .34, .72 - lane * .3, s) * lane * .55 * (1. - day * .6) * (.12 + .88 * low);
        gl_FragColor = vec4(c, 1.);
      }`,
  });
  const water = new THREE.Mesh(new THREE.CircleGeometry(800, 96).rotateX(-Math.PI / 2), sea);
  group.add(water);
  return { group, water, sea: sea.uniforms, wishes, hang };
}
export type Coast = ReturnType<typeof makeCoast> extends Generator<unknown, infer R> ? R : never;
