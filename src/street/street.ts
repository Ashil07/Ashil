/** The street itself: buildings, shops, light, rain, camera. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { FILM, InkPass, softenLight } from './anime';
import { LeanFinish } from './lean';
import { papers, RENT_X, shops, stops, VAN_X, winId, wins, type Shop } from './content';
import { bladeArt, blossomArt, boardArt, canvas, glowArt, lanternArt, muralArt, nextPainting, norenArt, openArt, petalArt, seeded, shutterArt, signArt, stopArt, texture, vendingArt, windowArt } from './art';
import { makeSky } from './sky';
import { Cat, type Spot } from './cat';
import { WetRoad } from './road';
import { makeRoom, ROOM } from './room';
import { SCREEN } from './laptop';
import { makeVan } from './van';
import { makeBoat } from './boat';
import { makeChute } from './chute';
import { type Coast, GATES, ground, LAST_GATE, makeCoast, PATH_X, RACK, vanOnRoad } from './coast';
import { merge, pool } from './merge';

const OPEN_H = 2.5;
const FLOOR = 0.16;
const TOP = FLOOR + OPEN_H;
const SLAB = 3.72;
const REPEAT = 1.7; // metres of shutter covered by one scan

type Bay = { shop: Shop; shutter: THREE.Mesh; room: THREE.Group; open: number; goal: number; rattle: number; leak: THREE.Mesh };
export type StreetEvents = { onShop: (id: string) => void; onCat: () => void; onHover: (id: string | null) => void; onBook: (id: string) => void; onVan: () => void; onWish: () => void; onSite: (id: string) => void; onRide: (engine: number, sea: number) => void; onScreen: (matrix: string, opacity: number, full: boolean) => void };
type View = { p: [number, number, number]; l: [number, number, number] };

/** One object for each kind of material and shape, so the same shader isn't worked out hundreds of times. */
function oneOfEach(from: THREE.Object3D, many: number, seen?: (o: THREE.Object3D) => boolean) {
  const kinds = new Map<string, THREE.Object3D>();
  const look = (o: THREE.Object3D) => {
    const m = o as THREE.Mesh;
    if (!m.material || (seen && !seen(o))) return;
    const instanced = o instanceof THREE.InstancedMesh ? (o.instanceColor ? 2 : 1) : 0;
    const key = [[m.material].flat().map((x) => x.uuid), Object.keys(m.geometry?.attributes ?? {}), o.type, instanced, o.receiveShadow].join();
    if (!kinds.has(key)) kinds.set(key, o);
  };
  if (seen) from.traverseVisible(look); else from.traverse(look);
  const all = [...kinds.values()];
  return Array.from({ length: Math.ceil(all.length / many) }, (_, i) => {
    const picks = new THREE.Scene();
    picks.traverse = (visit) => all.slice(i * many, (i + 1) * many).forEach(visit);
    picks.traverseVisible = () => {};
    return picks;
  });
}

export async function createStreet(el: HTMLCanvasElement, events: StreetEvents, onLoad: (part: number) => void) {
  softenLight();
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const small = Math.min(innerWidth, innerHeight) < 600 || matchMedia('(pointer: coarse)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas: el, antialias: false, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.localClippingEnabled = true;
  renderer.debug.checkShaderErrors = import.meta.env.DEV;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 900);

  /* ---------- files ---------- */
  const manager = new THREE.LoadingManager();
  /* The bar is half downloads, half building the street and getting its shaders ready. */
  manager.onProgress = (_u, done, total) => onLoad((done / total) * 0.5);
  let built = 0;
  /** Lets the browser breathe between heavy steps, so the page never freezes while it opens. */
  const breathe = () => { onLoad(0.5 + (0.3 * ++built) / 16); return new Promise<void>((done) => setTimeout(done)); };
  const images = new THREE.TextureLoader(manager);
  const load = (name: string, color = false, metres = 1) =>
    images.loadAsync(`/tex/${name}.webp`).then(async (t) => {
      await (t.image as HTMLImageElement).decode();
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = small ? 4 : 8;
      t.repeat.setScalar(1 / metres);
      if (color) t.colorSpace = THREE.SRGBColorSpace;
      return t;
    });
  const pbr = async (name: string, metres: number, color: THREE.ColorRepresentation = '#fff', rough = 1) => {
    /* Phones skip the bump pictures: hard to see at that size, and three fewer lookups for every dot on the screen. */
    if (small) return new THREE.MeshStandardMaterial({ map: await load(`${name}_Diffuse`, true, metres), color, roughness: rough * 0.8 });
    const [map, normalMap, arm] = await Promise.all([load(`${name}_Diffuse`, true, metres), load(`${name}_nor_gl`, false, metres), load(`${name}_arm`, false, metres)]);
    return new THREE.MeshStandardMaterial({ map, normalMap, normalScale: new THREE.Vector2(0.45, 0.45), roughnessMap: arm, aoMap: arm, color, roughness: rough });
  };
  /* What nobody sees at the start: it downloads while the page is already open. */
  const gltf = new GLTFLoader();
  const pictures = new THREE.TextureLoader();
  /** Hands out empty places at once and fills them when the model arrives. */
  const prop = (n: string) => {
    const slots: { place: THREE.Group; color?: string }[] = [];
    return {
      clone(color?: string) { const place = new THREE.Group(); slots.push({ place, color }); return place; },
      async load() {
        const { scene: model } = await gltf.loadAsync(`/props/${n}/${n}.gltf`);
        const painted = new Map<string, THREE.Material>();
        return () => {
          for (const { place, color } of slots) {
            const one = model.clone();
            one.traverse((o) => {
              if (!(o instanceof THREE.Mesh)) return;
              o.castShadow = o.receiveShadow = true;
              if (!color) return;
              if (!painted.has(color)) painted.set(color, Object.assign((o.material as THREE.MeshStandardMaterial).clone(), { color: new THREE.Color(color) }));
              o.material = painted.get(color)!;
            });
            place.add(one);
          }
          return model;
        };
      },
    };
  };
  const [basket, crate, carton] = ['wicker_basket_01', 'plastic_crate_01', 'cardboard_box_01'].map(prop);

  const files = Promise.all([
    pbr('painted_plaster_wall', 2.6), pbr('plastered_wall_04', 2.4), pbr('terrazzo_tiles', 1.2, '#e6cfd6', 0.55), pbr('wood_table_worn', 1.1),
    pbr('concrete_pavement', 1.9, '#c3bed6', 0.7),
    load('painted_metal_shutter_Diffuse', true), load('painted_metal_shutter_nor_gl'), load('painted_metal_shutter_arm'),
    load('asphalt_02_Diffuse', true), load('asphalt_02_nor_gl'),
    document.fonts.load('40px "Dela Gothic One"', 'A祭'), document.fonts.load('40px "Yusei Magic"', 'A祭'), document.fonts.load('800 40px Archivo'), document.fonts.load('500 40px Archivo'),
  ]);
  /* The sky bakes its own light, which can happen while the pictures are still on their way. */
  const sky = makeSky(renderer);
  sky.glow('dusk');
  const [plaster, inner, terrazzo, wood, pave, steelMap, steelNor, steelArm, roadMap, roadNor] = await files;
  const arriving = Promise.all([basket, crate, carton].map((p) => p.load().catch((e) => { console.warn(e); return null; })));
  const shots = shops.map((s) => (s.image ? Object.assign(pictures.load(s.image), { colorSpace: THREE.SRGBColorSpace, anisotropy: 8 }) : null));
  await breathe();
  /* ---------- helpers ---------- */
  const tint = (m: THREE.MeshStandardMaterial, color: string, extra: THREE.MeshStandardMaterialParameters = {}) => { const c = m.clone(); c.color.set(color); c.setValues(extra); return c; };
  const flat = (color: string, roughness = 0.7, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  /** A box whose texture is measured in metres, so bricks and stains stay the same size everywhere. */
  const boxGeo = (w: number, h: number, d: number) => {
    const g = new THREE.BoxGeometry(w, h, d);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    const n = g.attributes.normal;
    for (let i = 0; i < uv.count; i++) {
      const [u, v] = Math.abs(n.getX(i)) > 0.5 ? [d, h] : Math.abs(n.getY(i)) > 0.5 ? [w, d] : [w, h];
      uv.setXY(i, uv.getX(i) * u, uv.getY(i) * v);
    }
    return g;
  };
  const batches = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const put = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, shift = true) => {
    g.translate(x, y, z);
    if (shift && g.attributes.uv) {
      const uv = g.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) + x * 0.37, uv.getY(i) + y * 0.5);
    }
    const list = batches.get(m);
    if (list) list.push(g); else batches.set(m, [g]);
  };
  const block = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number) => put(boxGeo(w, h, d), m, x, y, z);
  const tube = (points: number[][], r: number, m: THREE.Material, seg = 24) =>
    put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...(p as [number, number, number])))), seg, r, 5), m, 0, 0, 0, false);
  const add = <T extends THREE.Object3D>(o: T, x = 0, y = 0, z = 0, parent: THREE.Object3D = scene) => { o.position.set(x, y, z); parent.add(o); return o; };
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = scene) => {
    const o = add(new THREE.Mesh(g, m), x, y, z, parent);
    o.castShadow = o.receiveShadow = true;
    return o;
  };
  const glowMap = glowArt();
  const nightOnly: { m: THREE.Material & { opacity: number }; o: number }[] = [];
  const glow = (color: string, w: number, h: number, opacity: number, x: number, y: number, z: number, rx = 0, parent: THREE.Object3D = scene, track = true) => {
    const m = new THREE.MeshBasicMaterial({ map: glowMap, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const o = add(new THREE.Mesh(new THREE.PlaneGeometry(w, h), m), x, y, z, parent);
    o.rotation.x = rx;
    if (track) nightOnly.push({ m, o: opacity });
    return o;
  };
  const lit: { m: THREE.MeshStandardMaterial; night: number; day: number }[] = [];
  const emissive = (map: THREE.Texture | null, power: number, day = 0.1, color = '#ffffff') => {
    const m = new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: color, emissiveIntensity: power, roughness: 0.45, color: map ? '#4a4a4a' : color });
    lit.push({ m, night: power, day });
    return m;
  };

  /* ---------- materials ---------- */
  const shikkui = tint(plaster, '#f3e6dc');
  const peach = tint(plaster, '#f2c3a7');
  const teal = tint(plaster, '#8fcfcb');
  const plum = tint(plaster, '#b79bd0');
  const cement = tint(plaster, '#b3b0c4');
  const dark = tint(plaster, '#6f6796');
  const timber = tint(wood, '#7d6255');
  const cedar = tint(wood, '#c79a70');
  const iron = flat('#3a3654', 0.6, 0.3);
  const black = flat('#241f3a', 0.55);
  const rubber = flat('#1d1a30', 0.8);
  const white = flat('#f1eef6', 0.6);
  const brass = flat('#e2a93c', 0.35, 0.8);
  const vermilion = flat('#e2402f', 0.55);
  const tile = flat('#4b5a94', 0.42, 0.1);
  const leaf = flat('#3f9d62', 0.8);

  /* ---------- buildings ---------- */
  const A = [-2.15, 13.85], B = [15.1, 23.9], C = [23.9, 29.3], WALL = [29.3, 34.3], D = [34.3, 38.9];
  block(110, FLOOR, 2.0, pave, 18, FLOOR / 2 - 0.005, 0.9);
  block(110, 0.2, 0.18, tint(plaster, '#d9d4e4'), 18, 0.085, 1.95);

  /** A tiled roof over the pavement: rows of round kawara running down to the street. */
  const eave = (from: number, to: number, y: number, back: number, out: number, drop: number, mat: THREE.Material) => {
    const run = out - back;
    const len = Math.hypot(run, drop);
    const slope = Math.atan2(drop, run);
    const slab = boxGeo(to - from, 0.07, len).rotateX(slope);
    put(slab, mat, (from + to) / 2, y - drop / 2, (back + out) / 2);
    const n = Math.round((to - from) / 0.24);
    for (let i = 0; i <= n; i++) {
      const x = from + ((to - from) * i) / n;
      put(new THREE.CylinderGeometry(0.062, 0.062, len, 7, 1, true, Math.PI, Math.PI).rotateX(Math.PI / 2 + slope), mat, x, y - drop / 2 + 0.03, (back + out) / 2, false);
      put(new THREE.CylinderGeometry(0.07, 0.07, 0.03, 12).rotateX(Math.PI / 2), mat, x, y - drop + 0.035, out + 0.01, false);
    }
    block(to - from, 0.1, 0.05, timber, (from + to) / 2, y - drop - 0.05, out - 0.05);
    for (let x = from + 0.2; x < to; x += 0.6) block(0.06, 0.06, run, timber, x, y - drop - 0.05, (back + out) / 2);
    put(new THREE.CylinderGeometry(0.1, 0.1, to - from, 10).rotateZ(Math.PI / 2), mat, (from + to) / 2, y + 0.06, back + 0.04, false);
  };

  const front = (from: number, to: number, bays: { x: number; w: number }[], low: THREE.Material, high: THREE.Material, height: number, roof: THREE.Material, depth = 5) => {
    let at = from;
    for (const b of [...bays, { x: to + 5, w: 10 }]) {
      const l = Math.min(b.x - b.w / 2, to);
      if (l > at) {
        block(l - at, TOP, 0.42, low, (l + at) / 2, TOP / 2, -0.12);
        if (l - at < 1) block(0.16, SLAB, 0.1, timber, (l + at) / 2, SLAB / 2, 0.13);
      }
      at = b.x + b.w / 2;
    }
    block(to - from, SLAB - TOP, 0.42, low, (from + to) / 2, (SLAB + TOP) / 2, -0.12);
    block(to - from, height - SLAB, 0.35, high, (from + to) / 2, (height + SLAB) / 2, -0.16);
    /* dark timber frame over the plaster upstairs */
    for (const y of [SLAB + 0.35, (height + SLAB) / 2 + 0.85, height - 0.12]) block(to - from, 0.13, 0.08, timber, (from + to) / 2, y, 0.04);
    const n = Math.round((to - from) / 2);
    for (let i = 0; i <= n; i++) block(0.13, height - SLAB, 0.09, timber, from + 0.07 + ((to - from - 0.14) * i) / n, (height + SLAB) / 2, 0.045);
    eave(from - 0.15, to + 0.15, SLAB + 0.16, 0, 1.25, 0.3, roof);
    eave(from - 0.25, to + 0.25, height + 0.42, -0.6, 0.75, 0.42, roof);
    eave(from - 0.25, to + 0.25, height + 1.15, -2.2, -0.6, 0.72, roof);
    for (const x of [from + 0.02, to - 0.02]) block(0.3, height, depth, high, x, height / 2, -depth / 2);
    block(to - from, height, 0.2, dark, (from + to) / 2, height / 2, -depth);
  };
  const bay = (id: string) => shops.filter((s) => (id === 'A') === s.x < 14).map((s) => ({ x: s.x, w: s.width }));
  front(A[0], A[1], bay('A'), peach, shikkui, 6.9, tile);
  front(B[0], B[1], bay('B'), teal, shikkui, 6.4, flat('#2f8f8b', 0.42, 0.1));
  front(C[0], C[1], [{ x: RENT_X, w: 3.4 }], cedar, cedar, 7.2, tile);
  front(D[0], D[1], [], plum, shikkui, 6.5, flat('#a8506a', 0.42, 0.1));
  for (const [x, w] of [[(WALL[0] + WALL[1]) / 2, WALL[1] - WALL[0]], [-6.9, 9.4]]) {
    block(w, 2.7, 0.3, shikkui, x, 1.35, -0.3);
    block(w, 0.95, 0.06, timber, x, 0.6, -0.13);
    for (let k = -w / 2 + 0.1; k < w / 2; k += 0.32) block(0.03, 0.95, 0.03, cedar, x + k, 0.6, -0.09);
    eave(x - w / 2, x + w / 2, 3.0, -0.32, 0.12, 0.2, tile);
  }
  block(16, 6.5, 6, dark, -19.8, 3.25, -3);
  block(18, 8, 6, dark, 48.2, 4, -3);
  block(120, 5, 1, dark, 18, 2.5, -13);

  /* upstairs: paper windows, balconies, air conditioners, washing */
  const rand = seeded(77);
  const panes = ['#ffb84d', '#ff9d5c', '#ffd98a', '#ff8a5c'].map((c, i) => emissive(windowArt(c, i + 3), [0.95, 0.75, 0.85, 0.7][i], 0.12));
  const unlit = new THREE.MeshStandardMaterial({ color: '#4d5aa0', roughness: 0.15, metalness: 0.2 });
  const windowAt = (x: number, y: number, pane: THREE.Material, w = 1.25, h = 1.2) => {
    block(w + 0.16, h + 0.16, 0.1, timber, x, y, 0.04);
    put(new THREE.PlaneGeometry(w, h), pane, x, y, 0.095, false);
    for (let i = -2; i <= 2; i++) block(0.028, h, 0.03, timber, x + (i * w) / 5, y, 0.11);
    for (const o of [-0.25, 0, 0.25]) block(w, 0.024, 0.03, timber, x, y + o * h, 0.11);
    block(0.06, h, 0.05, timber, x, y, 0.12);
  };
  const balcony = (x: number, y: number, w: number) => {
    block(w, 0.06, 0.55, cedar, x, y, 0.32);
    block(w, 0.06, 0.06, cedar, x, y + 0.72, 0.56);
    for (let k = -w / 2 + 0.04; k <= w / 2; k += 0.16) block(0.03, 0.7, 0.03, cedar, x + k, y + 0.36, 0.56);
  };
  const cooler = (x: number, y: number) => {
    block(0.86, 0.58, 0.34, white, x, y, 0.3);
    put(new THREE.CylinderGeometry(0.22, 0.22, 0.03, 24).rotateX(Math.PI / 2), black, x - 0.12, y, 0.48, false);
    for (let i = 0; i < 5; i++) put(new THREE.TorusGeometry(0.045 * (i + 1), 0.006, 4, 24), white, x - 0.12, y, 0.5, false);
    for (const s of [-0.3, 0.3]) block(0.04, 0.05, 0.42, iron, x + s, y - 0.32, 0.22);
  };
  [[-0.75, 0], [1.1, 4], [4.05, 2], [7.7, 1], [9.0, 4], [11.7, 0], [13, 3]].forEach(([x, k]) => windowAt(x, 5.35, k === 4 ? unlit : panes[k], x > 12.5 ? 0.8 : 1.25));
  [[16.3, 1], [19.5, 0], [21.6, 4]].forEach(([x, k]) => windowAt(x, 5.1, k === 4 ? unlit : panes[k], 1.05, 1.05));
  [[25.2, 2], [26.6, 0], [28, 0]].forEach(([x, k]) => windowAt(x, 5.4, panes[k], 0.95, 1.3));
  [[35.6, 2], [37.6, 4]].forEach(([x, k]) => windowAt(x, 5.05, k === 4 ? unlit : panes[k], 1.1, 1.05));
  windowAt(35.5, 1.75, panes[1], 1.3, 1.1);
  for (const [x, c] of [[37.4, cedar]] as [number, THREE.Material][]) { block(1.0, 2.1, 0.08, c, x, FLOOR + 1.05, 0.13); block(0.05, 0.05, 0.08, brass, x + 0.38, 1.2, 0.2); }
  balcony(4.05, 4.5, 2);
  balcony(26.6, 4.5, 4.4);
  cooler(8.35, 4.55);
  cooler(20.6, 4.4);
  ['#ff6f8f', '#fff3dc', '#4f8df0', '#ffc93c'].forEach((c, i) => {
    const g = new THREE.PlaneGeometry(0.38, 0.5 + (i % 2) * 0.16, 6, 6);
    const pos = g.attributes.position;
    for (let k = 0; k < pos.count; k++) pos.setZ(k, Math.sin(pos.getX(k) * 14 + i) * 0.03);
    g.computeVertexNormals();
    put(g, Object.assign(flat(c, 0.95), { side: THREE.DoubleSide }), 3.4 + i * 0.44, 5.0 - (i % 2) * 0.08, 0.62, false);
  });
  block(1.9, 0.02, 0.02, white, 4.05, 5.3, 0.62);

  await breathe();
  /* signs that stick out over the street */
  const blade = (x: number, y: number, text: string, back: string, ink: string, h = 2.1) => {
    const face = emissive(bladeArt(text, back, ink), 0.95, 0.15);
    block(0.16, h, 0.6, iron, x, y, 0.62);
    for (const s of [-1, 1]) put(new THREE.PlaneGeometry(0.52, h - 0.08).rotateY((s * Math.PI) / 2), face, x + s * 0.083, y, 0.62, false);
    for (const o of [-0.35, 0.35]) block(0.05, 0.05, 0.4, iron, x, y + o * h, 0.16);
  };
  blade(-1.95, 5.3, '花嫁衣装', '#e6304c', '#ffffff');
  blade(2.35, 5.5, '洋服店', '#0f9a94', '#ffffff', 1.7);
  blade(6.0, 5.3, '食料品店', '#ffc02e', '#b3201c');
  blade(10.3, 5.4, '履歴書', '#2c55d8', '#ffffff', 1.8);
  blade(13.6, 5.2, '喫茶', '#7a3ce0', '#ffffff', 1.4);
  blade(15.3, 5.0, '魚の見守り', '#1496d4', '#ffffff', 2.1);
  blade(18.05, 5.1, '便利屋', '#f0567a', '#ffffff', 1.6);
  blade(23.7, 5.1, '材木店', '#8a4a22', '#ffe9c4', 1.6);
  blade(29.1, 5.4, '写真館', '#e2402f', '#ffffff', 1.4);

  /* paper lanterns */
  const shade = (r: number) => {
    const line = Array.from({ length: 25 }, (_, i) => { const t = i / 24; return new THREE.Vector2(r * (0.5 + 0.5 * Math.pow(Math.sin(Math.PI * (0.1 + t * 0.8)), 0.6)) * (1 + (i % 2) * 0.035), (t - 0.5) * r * 2.5); });
    return new THREE.LatheGeometry(line, 24);
  };
  const paperRed = emissive(lanternArt('祭', '#ff3b2a', '#fff3dc'), 1.25, 0.2);
  const paperWhite = emissive(lanternArt('春', '#ffe9c0', '#d8284a'), 0.95, 0.2);
  const lantern = (x: number, y: number, z: number, r: number, red: boolean, parent: THREE.Object3D = scene) => {
    put(shade(r).rotateY(rand() * 0.6 - 0.3), red ? paperRed : paperWhite, x, y, z, false);
    for (const s of [-1, 1]) put(new THREE.CylinderGeometry(r * 0.52, r * 0.52, r * 0.2, 16), black, x, y + s * r * 1.28, z, false);
    put(new THREE.CylinderGeometry(0.006, 0.006, r * 1.6, 5), rubber, x, y + r * 2.1, z, false);
    glow(red ? '#ff5a3c' : '#ffd08a', r * 7, r * 7, 0.26, x, y, z + 0.1, 0, parent);
  };
  for (const [x, red] of [[-1.93, 1], [1.95, 1], [5.85, 1], [9.75, 1], [13.62, 1], [15.32, 0], [18.1, 0], [20.9, 0], [23.7, 0], [29.07, 1], [34.12, 1], [38.6, 0]]) lantern(x, 2.45, 0.5, 0.2, !!red);

  /* power poles: transformers, cables, and a string of festival lanterns */
  const lampGlass = emissive(null, 3.2, 0.2, '#fff0cf');
  const poles = [-3.4, 14.45, 34.3];
  for (const x of poles) {
    put(new THREE.CylinderGeometry(0.1, 0.15, 7.8, 12), cement, x, 3.9, 1.65);
    for (let y = 1; y < 2.4; y += 0.18) put(new THREE.CylinderGeometry(0.147 - y * 0.006, 0.149 - y * 0.006, 0.09, 12), y % 0.36 < 0.18 ? flat('#ffc02e', 0.7) : black, x, y, 1.65, false);
    block(1.7, 0.09, 0.09, iron, x, 7.1, 1.65);
    block(1.3, 0.09, 0.09, iron, x, 6.6, 1.65);
    for (const s of [-0.75, -0.3, 0.3, 0.75]) put(new THREE.CylinderGeometry(0.035, 0.05, 0.16, 8), white, x + s, 7.22, 1.65, false);
    for (const s of [-0.32, 0.32]) {
      put(new THREE.CylinderGeometry(0.2, 0.2, 0.62, 18), cement, x + s, 5.95, 1.65, false);
      put(new THREE.CylinderGeometry(0.21, 0.21, 0.05, 18), iron, x + s, 6.28, 1.65, false);
    }
    tube([[x, 5.3, 1.7], [x + 0.08, 5.6, 2.2], [x + 0.12, 5.65, 2.9]], 0.03, iron, 12);
    block(0.2, 0.09, 0.56, iron, x + 0.13, 5.65, 3.1);
    block(0.15, 0.03, 0.42, lampGlass, x + 0.13, 5.59, 3.12);
    glow('#fff0cf', 1.7, 1.7, 0.4, x + 0.13, 5.56, 3.2);
  }
  const spans = [-26, ...poles, 58];
  for (let s = 0; s < spans.length - 1; s++) {
    const [a, b] = [spans[s], spans[s + 1]];
    for (let i = 0; i < 6; i++) {
      const y = [7.3, 7.3, 7.2, 6.65, 6.2, 6.0][i];
      const o = [-0.75, 0.3, 0.75, -0.4, 0.1, 0.05][i];
      tube([[a + o, y, 1.65], [(a + b) / 2 + o, y - 0.35 - rand() * 0.6, 1.65 + (rand() - 0.5) * 0.3], [b + o, y, 1.65]], i > 3 ? 0.02 : 0.012, rubber, 40);
    }
    if (s > 0 && s < spans.length - 2) {
      const sag = (t: number) => 4.75 - Math.sin(Math.PI * t) * 0.45;
      const n = Math.round((b - a) / 1.15);
      tube(Array.from({ length: 9 }, (_, i) => [a + ((b - a) * i) / 8, sag(i / 8), 1.7]), 0.01, rubber, 40);
      for (let i = 1; i < n; i++) lantern(a + ((b - a) * i) / n, sag(i / n) - 0.3, 1.7, 0.13, i % 2 === 0);
    }
  }

  await breathe();
  /* cherry trees leaning over the walls */
  const blossom = new THREE.MeshStandardMaterial({ map: blossomArt(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 1, emissive: '#ff8fb8', emissiveIntensity: 0.14 });
  const tree = (x: number, z: number, h: number, size: number, y = 0) => {
    const bark = tint(wood, '#5d3a4a');
    const lean = (rand() - 0.5) * 0.8;
    tube([[x, y, z], [x + 0.12, y + h * 0.4, z], [x + lean, y + h * 0.8, z + 0.2]], 0.17, bark, 14);
    const heads = Array.from({ length: 7 }, (_, i) => new THREE.Vector3(x + lean + Math.cos(i * 0.9) * size * (0.35 + rand() * 0.5), y + h + (rand() - 0.25) * size * 0.75, z + Math.sin(i * 1.7) * size * 0.4));
    for (const c of heads) {
      tube([[x + lean * 0.7, y + h * 0.55, z + 0.1], [(x + lean + c.x) / 2, (y + h * 0.75 + c.y) / 2, z], [c.x, c.y, c.z]], 0.06, bark, 8);
      for (let i = 0; i < 17; i++) {
        const d = new THREE.Vector3(rand() - 0.5, rand() - 0.42, rand() - 0.5).normalize();
        const g = new THREE.PlaneGeometry(1, 1).scale(size * 0.62, size * 0.62, 1).rotateZ(rand() * 7).rotateX((rand() - 0.5) * 1.6).rotateY((rand() - 0.5) * 2.2);
        const n = g.attributes.normal;
        for (let k = 0; k < n.count; k++) n.setXYZ(k, d.x, d.y * 0.9 + 0.2, d.z * 0.5 + 0.5);
        put(g, blossom, c.x + d.x * size * 0.42, c.y + d.y * size * 0.34, c.z + d.z * size * 0.4, false);
      }
    }
  };
  tree(-8.4, -1.7, 4.6, 1.9);
  tree(-4.4, -2.3, 5.3, 2.1);
  tree(14.5, -2.6, 5.6, 1.6);
  tree(30.7, -1.6, 4.7, 1.8);
  tree(33.3, -2.2, 5.5, 1.9);
  tree(41.2, -1, 4.8, 2);

  /* vending machines, a bicycle, plant pots, the shop's own board */
  const vending = (x: number, z: number, seed: number, body: string) => {
    block(1.02, 1.86, 0.7, flat(body, 0.4), x, FLOOR + 0.95, z);
    put(new THREE.PlaneGeometry(0.96, 1.78), emissive(vendingArt(seed, body), 0.5, 0.12), x, FLOOR + 0.95, z + 0.353, false);
    glow('#bfe6ff', 2.6, 1.8, 0.22, x, FLOOR + 0.02, z + 1, -Math.PI / 2);
    glow('#bfe6ff', 2, 2.6, 0.12, x, 1.1, z + 0.42);
  };
  vending(-2.75, 0.3, 5, '#e8304a');
  vending(14.48, 0.3, 11, '#2c6df0');
  const cycle = (x: number, z: number, color: string) => {
    const paint = flat(color, 0.4, 0.2);
    for (const o of [-0.52, 0.52]) {
      put(new THREE.TorusGeometry(0.31, 0.022, 8, 34), rubber, x + o, FLOOR + 0.33, z, false);
      for (let i = 0; i < 9; i++) put(new THREE.CylinderGeometry(0.003, 0.003, 0.6, 4).rotateZ((i / 9) * Math.PI), white, x + o, FLOOR + 0.33, z, false);
      put(new THREE.TorusGeometry(0.35, 0.02, 4, 20, 2.2).rotateZ(0.45), paint, x + o, FLOOR + 0.33, z, false);
    }
    const y = FLOOR;
    tube([[x - 0.52, y + 0.33, z], [x - 0.1, y + 0.3, z], [x + 0.4, y + 0.72, z]], 0.02, paint, 10);
    tube([[x - 0.1, y + 0.3, z], [x - 0.22, y + 0.8, z]], 0.018, paint, 4);
    tube([[x - 0.52, y + 0.33, z], [x - 0.2, y + 0.68, z]], 0.012, paint, 4);
    tube([[x + 0.52, y + 0.33, z], [x + 0.38, y + 0.95, z]], 0.018, paint, 4);
    tube([[x + 0.2, y + 0.98, z - 0.26], [x + 0.38, y + 0.98, z - 0.08], [x + 0.38, y + 0.98, z + 0.08], [x + 0.2, y + 0.98, z + 0.26]], 0.014, iron, 12);
    put(new THREE.SphereGeometry(0.1, 14, 8).scale(1.5, 0.45, 0.9), black, x - 0.23, y + 0.84, z, false);
    put(new THREE.CylinderGeometry(0.19, 0.14, 0.22, 4, 1, true).rotateY(Math.PI / 4), Object.assign(flat('#c98352', 0.8), { side: THREE.DoubleSide }), x + 0.66, y + 0.8, z, false);
  };
  cycle(5.9, 0.62, '#1ab5a8');
  cycle(33.6, 0.4, '#ff7f9c');
  const pot = (x: number, z: number, s: number, flower?: string) => {
    put(new THREE.CylinderGeometry(0.16 * s, 0.12 * s, 0.26 * s, 14), flat(flower ? '#4f8df0' : '#c96a45', 0.7), x, FLOOR + 0.13 * s, z, false);
    for (let i = 0; i < 9; i++) put(new THREE.IcosahedronGeometry((0.09 + rand() * 0.05) * s, 1), i % 3 === 0 && flower ? flat(flower, 0.8) : leaf, x + (rand() - 0.5) * 0.26 * s, FLOOR + (0.32 + rand() * 0.28) * s, z + (rand() - 0.5) * 0.26 * s, false);
  };
  pot(-1.85, 0.75, 1.2, '#ff7fa8');
  pot(9.55, 0.7, 1.1, '#ffd24a');
  pot(9.95, 0.8, 0.85);
  pot(18.0, 0.7, 1.1, '#ff7fa8');
  pot(20.85, 0.7, 1.0);
  pot(29.0, 0.75, 1.2, '#ffd24a');
  pot(38.55, 0.7, 1.2, '#ff7fa8');
  const easel = flat('#2f4a3c', 0.85);
  easel.map = boardArt(['営業中', 'Open today'], '#2f4a3c', '#fff3dc', 384, 512, 100);
  easel.color.set('#ffffff');
  put(new THREE.BoxGeometry(0.52, 0.74, 0.03).rotateX(-0.16), easel, 13.45, FLOOR + 0.42, 1.0, false);
  for (const s of [-0.27, 0.27]) put(new THREE.BoxGeometry(0.04, 0.86, 0.04).rotateX(-0.16), cedar, 13.45 + s, FLOOR + 0.42, 1.0, false);
  const paintOnRoad = new THREE.MeshStandardMaterial({ map: stopArt(), transparent: true, roughness: 0.7, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  add(new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.6).rotateX(-Math.PI / 2), paintOnRoad), 3.4, 0.008, 4.1).receiveShadow = true;
  const line = add(new THREE.Mesh(new THREE.PlaneGeometry(110, 0.14).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#f6f2ff', transparent: true, opacity: 0.8, roughness: 0.7, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })), 18, 0.007, 2.5);
  line.receiveShadow = true;
  /** A little wooden stool, for visitors and cats. */
  const stool = () => {
    const s = new THREE.Group();
    mesh(new THREE.CylinderGeometry(0.21, 0.2, 0.05, 24), cedar, 0, 0.42, 0, s);
    for (let i = 0; i < 4; i++) { const l = mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.42, 8), timber, Math.cos(i * 1.57 + 0.78) * 0.15, 0.2, Math.sin(i * 1.57 + 0.78) * 0.15, s); l.rotation.set(Math.sin(i * 1.57 + 0.78) * 0.12, 0, -Math.cos(i * 1.57 + 0.78) * -0.12); }
    return s;
  };

  /* ---------- shops ---------- */
  const bays: Bay[] = [];
  /** The screens that open a real website. */
  const sites: THREE.Mesh[] = [];
  /* On a phone the signs are small, so they glow less and the writing stays clear. */
  const signPower = small ? 0.72 : 0.9;
  const clip = new THREE.Plane(new THREE.Vector3(0, -1, 0), TOP + 0.03);
  const bulb = emissive(null, 2.6, 2.2, '#ffd9a0');
  const railMat = flat('#6d7278', 0.45, 0.8);
  for (const [i, shop] of shops.entries()) {
    await breathe();
    const { x, width: w } = shop;
    const repeat: [number, number] = [w / REPEAT, OPEN_H / REPEAT];
    const nor = steelNor.clone();
    const arm = steelArm.clone();
    nor.repeat.set(...repeat);
    arm.repeat.set(...repeat);
    const paint = new THREE.MeshStandardMaterial({
      map: shutterArt(shop, steelMap.image as CanvasImageSource, 31 + i * 7, repeat, i === 0), normalMap: nor, roughnessMap: arm, roughness: 0.6, metalness: 0.1,
      clippingPlanes: [clip], clipShadows: true, side: THREE.DoubleSide,
    });
    paint.normalScale.set(0.9, 0.9);
    const shutter = mesh(new THREE.PlaneGeometry(w, OPEN_H), paint, x, FLOOR + OPEN_H / 2, -0.12);
    shutter.userData.shop = shop.id;
    const bar = new THREE.MeshStandardMaterial({ color: '#8b9096', metalness: 0.8, roughness: 0.4, clippingPlanes: [clip] });
    mesh(new THREE.BoxGeometry(w, 0.09, 0.05), bar, 0, -OPEN_H / 2 + 0.045, 0.02, shutter);
    for (const s of [-0.28, 0.28]) mesh(new THREE.TorusGeometry(0.05, 0.011, 6, 16, Math.PI), bar, s * w, -OPEN_H / 2 + 0.09, 0.05, shutter);
    for (const s of [-1, 1]) block(0.07, OPEN_H, 0.16, railMat, x + s * (w / 2 - 0.02), FLOOR + OPEN_H / 2, -0.06);
    block(w, 0.03, 0.6, tint(plaster, '#9a92b0'), x, FLOOR + 0.005, 0.02);

    const sign = signArt(shop, i === 0);
    const face = emissive(sign, signPower, 0.5);
    const board = add(new THREE.Group(), x, TOP + 0.52, 0.3);
    board.rotation.x = 0.1;
    mesh(new THREE.BoxGeometry(w + 0.14, 0.86, 0.2), iron, 0, 0, 0, board);
    mesh(new THREE.PlaneGeometry(w + 0.04, 0.78), face, 0, 0, 0.102, board).castShadow = false;
    glow(shop.sign.back, w * 1.5, 3, 0.1, x, 2.1, 0.14);
    glow(shop.sign.back, w * 1.5, 2.6, 0.2, x, FLOOR + 0.02, 1.0, -Math.PI / 2);
    const leak = glow('#ffbe6b', w * 1.05, 0.7, 0.5, x, FLOOR + 0.02, 0.05, -Math.PI / 2);

    const room = add(new THREE.Group(), x, 0, 0);
    room.visible = false;
    furnish(shop, room, w, shots[i]);
    bays.push({ shop, shutter, room, open: 0, goal: 0, rattle: 0, leak });
  }

  /** What you see when the shutter is up. */
  function furnish(shop: Shop, room: THREE.Group, w: number, picture: THREE.Texture | null) {
    const D3 = 3.1;
    const rw = w + 0.3;
    const paint = tint(inner, { dulhan: '#ffd3d3', clothing: '#c9efe6', grocery: '#ffe9b0', resumeforge: '#c3d0ff', moodmate: '#d9ccff', do4u: '#ffd0d8', timber: '#f3d3a6' }[shop.id]!);
    const shell = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => mesh(g, m, x, y, z, room);
    shell(boxGeo(rw, 2.9, 0.1), paint, 0, 1.6, -D3 - 0.05);
    for (const s of [-1, 1]) shell(boxGeo(0.1, 2.9, D3 - 0.3), paint, s * (rw / 2), 1.6, -D3 / 2 - 0.15);
    shell(boxGeo(rw, 0.1, D3), terrazzo, 0, FLOOR - 0.05, -D3 / 2 - 0.1);
    shell(boxGeo(rw, 0.1, D3), white, 0, 3.0, -D3 / 2 - 0.1);
    const cloth0 = mesh(new THREE.PlaneGeometry(w - 0.06, 0.56), new THREE.MeshStandardMaterial({ map: norenArt(shop.mark, shop.sign.back), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9 }), 0, TOP - 0.3, -0.34, room);
    room.userData.noren = cloth0;
    mesh(new THREE.CylinderGeometry(0.02, 0.02, w, 8).rotateZ(Math.PI / 2), cedar, 0, TOP - 0.03, -0.34, room);
    /* tube light and its fitting */
    mesh(new THREE.BoxGeometry(1.25, 0.05, 0.09), white, 0, 2.78, -D3 + 0.2, room);
    mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.2, 10).rotateZ(Math.PI / 2), bulb, 0, 2.73, -D3 + 0.22, room);
    /** Makes a screen or board pressable, with a label saying where it goes. */
    const pressable = (m: THREE.Mesh, x: number, y: number, z: number) => {
      if (!shop.link) return;
      m.userData.site = shop.id;
      sites.push(m);
      const hint = mesh(new THREE.PlaneGeometry(1.02, 0.17), new THREE.MeshBasicMaterial({ map: openArt(shop.link.label), transparent: true, depthWrite: false }), x, y, z, room);
      hint.castShadow = false;
      m.userData.hint = hint;
    };
    if (picture) {
      const pw = Math.min(2.25, w - 0.5);
      const ph = pw / 1.6;
      mesh(new THREE.BoxGeometry(pw + 0.09, ph + 0.09, 0.07), black, 0, 1.72, -D3 + 0.06, room);
      const screen = new THREE.MeshBasicMaterial({ map: picture, color: '#d5d5d5', toneMapped: true });
      const site = mesh(new THREE.PlaneGeometry(pw, ph), screen, 0, 1.72, -D3 + 0.1, room);
      site.castShadow = false;
      pressable(site, -pw / 2 + 0.58, 1.72 - ph / 2 + 0.14, -D3 + 0.115);
    }
    const top = tint(wood, '#e8ab74');
    const table = (x: number, z: number, tw: number, th: number, td: number) => {
      mesh(boxGeo(tw, 0.06, td), top, x, FLOOR + th, z, room);
      mesh(boxGeo(tw - 0.1, th - 0.05, td - 0.1), tint(wood, '#b5774c'), x, FLOOR + th / 2 - 0.02, z, room);
    };
    const cloth = (x: number, y: number, z: number, color: string, len: number) => {
      const g = new THREE.CylinderGeometry(0.1, 0.24, len, 26, 8, true);
      const pos = g.attributes.position;
      for (let k = 0; k < pos.count; k++) {
        const a = Math.atan2(pos.getZ(k), pos.getX(k));
        const low = 0.5 - pos.getY(k) / len;
        const f = 1 + Math.sin(a * 9) * 0.16 * low;
        pos.setXYZ(k, pos.getX(k) * f * 0.62, pos.getY(k), pos.getZ(k) * f);
      }
      g.computeVertexNormals();
      mesh(g, Object.assign(flat(color, 0.8), { side: THREE.DoubleSide }), x, y - len / 2, z, room);
    };
    const S = w / 2;
    if (shop.id === 'dulhan' || shop.id === 'clothing') {
      const colors = shop.id === 'dulhan' ? ['#8e1230', '#c22a3e', '#b3761e', '#6d1040', '#a8182d', '#d06a2c'] : ['#e8dcc4', '#2b5f8a', '#b5532f', '#d6a63a', '#38604a', '#efe7d8'];
      for (const s of shop.id === 'dulhan' ? [-1] : [-1, 1]) {
        mesh(new THREE.CylinderGeometry(0.018, 0.018, 2.1, 8).rotateX(Math.PI / 2), brass, s * (S - 0.28), 2.3, -1.6, room);
        for (let i = 0; i < 6; i++) cloth(s * (S - 0.28), 2.26, -0.75 - i * 0.33, colors[(i + (s > 0 ? 3 : 0)) % 6], shop.id === 'dulhan' ? 1.55 : 0.95);
      }
      if (shop.id === 'dulhan') {
        /* a bridal kimono on its stand */
        const robe = new THREE.MeshStandardMaterial({ map: kimono(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.8 });
        const k = mesh(new THREE.PlaneGeometry(1.2, 1.2), robe, 1.28, 1.2, -1.75, room);
        k.rotation.y = -0.75;
        const rail = mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.3, 8).rotateZ(Math.PI / 2), black, 1.28, 1.8, -1.77, room);
        rail.rotation.y = -0.75;
      } else table(0, -1.5, 1.2, 0.8, 0.55);
    } else if (shop.id === 'grocery') {
      const fruit = (x: number, y: number, z: number, color: string, r: number) => {
        const m = new THREE.InstancedMesh(new THREE.SphereGeometry(r, 14, 10), flat(color, 0.35), 26);
        const t = new THREE.Matrix4();
        for (let i = 0; i < 26; i++) { const a = i * 2.4; const d = Math.sqrt(i / 26) * 0.17; m.setMatrixAt(i, t.setPosition(Math.cos(a) * d * 1.3, 0.06 * (1 - d * 4) + (i % 3) * 0.012, Math.sin(a) * d)); }
        m.castShadow = true;
        add(m, x, y, z, room);
      };
      [[-1.05, '#c9281b'], [-0.35, '#e98a1c'], [0.35, '#3f1c52'], [1.05, '#4d8a27']].forEach(([x, c], i) => {
        const b = (i % 2 ? crate : basket).clone();
        b.scale.setScalar(i % 2 ? 1 : 0.95);
        table(x as number, -1.05, 0.66, 0.5, 0.6);
        add(b, x as number, FLOOR + 0.53, -1.05, room);
        fruit(x as number, FLOOR + (i % 2 ? 0.8 : 0.68), -1.05, c as string, 0.052);
      });
    } else if (shop.id === 'resumeforge') {
      table(-0.55, -1.5, 1.5, 0.76, 0.7);
      const page = flat('#f7f2e6', 0.9);
      for (let i = 0; i < 9; i++) mesh(new THREE.BoxGeometry(0.21, 0.004, 0.297), page, -0.95 + rand() * 0.02, FLOOR + 0.795 + i * 0.005, -1.45 + rand() * 0.02, room).rotation.y = (rand() - 0.5) * 0.35;
      for (let i = 0; i < 4; i++) mesh(new THREE.BoxGeometry(0.21, 0.003, 0.297), page, -0.55 + i * 0.24, FLOOR + 0.795, -1.45 + (i % 2) * 0.06, room).rotation.y = 0.2 - i * 0.15;
      mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.03, 20), black, 0.02, FLOOR + 0.8, -1.68, room);
      mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.42, 8), brass, 0.02, FLOOR + 1.0, -1.68, room);
      mesh(new THREE.ConeGeometry(0.13, 0.13, 24, 1, true), Object.assign(flat('#1d5c44', 0.4), { side: THREE.DoubleSide }), 0.02, FLOOR + 1.22, -1.66, room);
      add(stool(), 0.85, FLOOR, -1.3, room);
    } else if (shop.id === 'moodmate') {
      /* a low tea table with cushions, and the question the app asks every day */
      const t = mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.06, 40), top, 0, FLOOR + 0.36, -1.7, room);
      mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.33, 20), tint(wood, '#b5774c'), 0, -0.19, 0, t);
      ['#ffd24a', '#ff8fb0', '#8fa8ff'].forEach((c, i) => {
        const a = 0.5 + i * 1.1;
        mesh(new THREE.CylinderGeometry(0.25, 0.27, 0.1, 28), flat(c, 0.95), Math.cos(a) * 0.98 - 0.05, FLOOR + 0.05, -1.72 + Math.sin(a) * 0.72, room);
      });
      const clay = flat('#3f8f88', 0.35);
      mesh(new THREE.SphereGeometry(0.13, 28, 18).scale(1, 0.8, 1), clay, -0.08, 0.13, -0.1, t);
      mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.03, 20), clay, -0.08, 0.24, -0.1, t);
      mesh(new THREE.SphereGeometry(0.018, 10, 8), brass, -0.08, 0.265, -0.1, t);
      mesh(new THREE.CylinderGeometry(0.014, 0.024, 0.14, 10).rotateZ(-0.9), clay, 0.08, 0.15, -0.1, t);
      mesh(new THREE.TorusGeometry(0.1, 0.01, 8, 24, Math.PI), black, -0.08, 0.2, -0.1, t);
      for (const [x, z] of [[-0.36, 0.12], [0.12, 0.3], [0.38, 0.02]]) mesh(new THREE.CylinderGeometry(0.045, 0.034, 0.075, 18), white, x, 0.07, z, t);
      const board = mesh(new THREE.PlaneGeometry(1.7, 0.72), new THREE.MeshBasicMaterial({ map: boardArt(['How was today?', 'Write it down, talk it through'], '#fff6e6', '#6a4fd0', 1020, 432, 94), color: '#dcdcdc' }), 0, 1.72, -3.04, room);
      pressable(board, 0, 1.24, -3.02);
    } else if (shop.id === 'do4u') {
      for (const [x, y, z, r] of [[-0.75, 0, -1.7, 0.3], [-0.78, 0.36, -1.72, -0.2], [0.82, 0, -1.9, 0.6]]) { const c = carton.clone(); c.rotation.y = r; c.scale.setScalar(0.9); add(c, x, FLOOR + y, z, room); }
      const c = crate.clone();
      add(c, 0.75, FLOOR, -1.25, room);
      mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.35, 8), top, 0.45, FLOOR + 0.68, -2.6, room).rotation.z = 0.12;
      mesh(new THREE.ConeGeometry(0.12, 0.3, 14), flat('#c99b3a', 0.95), 0.53, FLOOR + 0.12, -2.6, room);
    } else {
      const bark = tint(wood, '#5d4129');
      const cut = new THREE.MeshStandardMaterial({ color: '#d29a5c', map: ringMap(), roughness: 0.8 });
      /* low enough to leave the screen in view */
      for (let r = 0; r < 3; r++) for (let i = 0; i < 5 - r; i++) {
        const R = 0.17;
        mesh(new THREE.CylinderGeometry(R, R, 1.5, 22).rotateX(Math.PI / 2), [bark, cut, cut] as unknown as THREE.Material, -0.72 + r * R + i * R * 2.02, FLOOR + R + r * R * 1.75, -2.1, room);
      }
      for (let i = 0; i < 5; i++) mesh(boxGeo(0.05, 2.2, 0.2), tint(wood, i % 2 ? '#d8a878' : '#b98556'), 1.1 - (i % 2) * 0.03, 1.25, -2.5 + i * 0.19, room).rotation.z = -0.04;
    }
  }
  function kimono() {
    const [c, g] = canvas(512, 512);
    const shape = () => { g.beginPath(); [[210, 20], [20, 34], [10, 262], [142, 266], [150, 160], [120, 500], [392, 500], [362, 160], [370, 266], [502, 262], [492, 34], [302, 20]].forEach(([x, y]) => g.lineTo(x, y)); g.closePath(); };
    shape();
    g.save();
    g.clip();
    const p = g.createLinearGradient(0, 0, 0, 512);
    p.addColorStop(0, '#d81e3f');
    p.addColorStop(1, '#ff6a55');
    g.fillStyle = p;
    g.fillRect(0, 0, 512, 512);
    g.drawImage(blossom.map!.image as CanvasImageSource, 230, 270, 260, 260);
    g.drawImage(blossom.map!.image as CanvasImageSource, 0, 120, 180, 180);
    g.fillStyle = '#ffd24a';
    g.fillRect(140, 190, 232, 50);
    g.restore();
    g.fillStyle = '#ffffff';
    g.beginPath();
    [[210, 20], [262, 180], [302, 20], [284, 20], [256, 110], [230, 20]].forEach(([x, y]) => g.lineTo(x, y));
    g.fill();
    shape();
    g.lineWidth = 5;
    g.strokeStyle = '#4a1230';
    g.stroke();
    return texture(c);
  }
  function ringMap() {
    const [c, g] = canvas(256, 256);
    g.fillStyle = '#e0ab6c';
    g.fillRect(0, 0, 256, 256);
    for (let i = 1; i < 14; i++) { g.strokeStyle = `rgba(110,60,20,${0.35 + (i % 3) * 0.15})`; g.lineWidth = 3; g.beginPath(); g.ellipse(128 + i, 128 - i * 0.6, i * 9, i * 8.6, 0.4, 0, 7); g.stroke(); }
    return texture(c);
  }

  /* ---------- the empty shop, open and lit, for whoever comes next ---------- */
  const rent = add(new THREE.Group(), RENT_X, 0, 0);
  {
    const paint = tint(inner, '#e6dcf7');
    const s = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => mesh(g, m, x, y, z, rent);
    s(boxGeo(3.7, 2.9, 0.1), paint, 0, 1.6, -3.1);
    for (const k of [-1, 1]) s(boxGeo(0.1, 2.9, 2.8), paint, k * 1.85, 1.6, -1.6);
    s(boxGeo(3.7, 0.1, 3.1), terrazzo, 0, FLOOR - 0.05, -1.6);
    s(boxGeo(3.7, 0.1, 3.1), white, 0, 3, -1.6);
    s(new THREE.CylinderGeometry(0.006, 0.006, 0.6, 6), rubber, 0, 2.68, -1.5);
    s(new THREE.SphereGeometry(0.06, 18, 14), bulb, 0, 2.34, -1.5);
    glow('#ffc37a', 1, 1, 0.3, 0, 2.34, -1.42, 0, rent);
    add(stool(), 0.75, FLOOR, -0.95, rent);
    for (const k of [-0.55, 0.55]) s(new THREE.CylinderGeometry(0.008, 0.008, 0.6, 5), iron, k - 0.45, 2.55, -0.3);
    const b = s(new THREE.BoxGeometry(1.5, 0.75, 0.04), [wood, wood, wood, wood, new THREE.MeshStandardMaterial({ map: boardArt(['Your project here'], '#fff6e6', '#d8284a', 900, 450, 80), roughness: 0.7 }), wood] as unknown as THREE.Material, -0.45, 1.9, -0.3);
    b.rotation.z = 0.02;
    for (const [x, y, z, r] of [[-1.35, 0, -2.4, 0.3], [-1.3, 0.38, -2.42, -0.15]]) { const k = add(carton.clone(), x, FLOOR + y, z, rent); k.rotation.y = r; }
    const face = emissive(boardArt(['貸物件  For rent'], '#fff6e6', '#d8284a', 1024, 256, 108), 0.75, 0.1);
    const board = add(new THREE.Group(), 0, TOP + 0.52, 0.3, rent);
    board.rotation.x = 0.1;
    mesh(new THREE.BoxGeometry(3.54, 0.86, 0.2), iron, 0, 0, 0, board);
    mesh(new THREE.PlaneGeometry(3.44, 0.78), face, 0, 0, 0.102, board).castShadow = false;
  }

  /* ---------- the painted wall behind the van ---------- */
  mesh(new THREE.PlaneGeometry(3.3, 2.06), new THREE.MeshStandardMaterial({ map: muralArt(), roughness: 0.8 }), VAN_X - 0.2, 1.5, -0.05).castShadow = false;

  /* ---------- things on the pavement ---------- */
  const place = (o: { clone(): THREE.Object3D }, x: number, y: number, z: number, r = 0, s = 1) => { const c = o.clone(); c.rotation.y = r; c.scale.setScalar(s); return add(c, x, y, z); };
  const yellow = { clone: () => crate.clone('#ffd98a') };
  place(yellow, 10.1, FLOOR, 0.45, 0.2);
  place(yellow, 10.12, FLOOR + 0.27, 0.45, -0.1);
  place(carton, 21.2, FLOOR, 0.5, -0.3);
  place(basket, 7.0, FLOOR, 0.6, 0.3);

  await breathe();
  /* ---------- Ashil's room, across the road ---------- */
  const inside3d = small && !still;
  const den = makeRoom({ inner, wood, tint, flat, boxGeo, glow, stool, small });
  scene.add(den.group);
  /* On phones the name is part of the laptop's own picture, so it can never slip off the screen. */
  if (inside3d) den.show(() => {});

  const flush = (parent: THREE.Object3D) => {
    const place = (g: THREE.BufferGeometry, m: THREE.Material) => {
      const o = new THREE.Mesh(g, m);
      o.castShadow = o.receiveShadow = true;
      parent.add(o);
    };
    if (small) pool(batches).forEach(({ g, m }) => place(g, m));
    batches.forEach((list, m) => place(merge(list), m));
    batches.clear();
  };
  flush(scene);
  /* Everything so far is the town. It is put away while the van is out on the coast, and the other way round. */
  const town = new THREE.Group();
  town.add(...scene.children.filter((o) => o !== den.group));
  scene.add(town);
  await breathe();
  const van = makeVan({ flat, glow });
  scene.add(van.group);
  /* The coast, the boat and the parachute are built once the page is open. */
  let coast: Coast | null = null;
  let boat!: ReturnType<typeof makeBoat>;
  let chute!: ReturnType<typeof makeChute>;

  await breathe();
  /* ---------- road, sky, light, rain ---------- */
  roadMap.repeat.set(110 / 3.2, 26 / 3.2);
  roadNor.repeat.copy(roadMap.repeat);
  const road = new WetRoad(roadMap, roadNor, small ? 0.3 : 0.38);
  town.add(road.mesh);
  scene.add(sky.mesh);
  await breathe();
  scene.fog = new THREE.FogExp2('#4a3a86', 0.016);
  const hemi = new THREE.HemisphereLight('#6f8fd0', '#2a2018', 0.5);
  const sun = new THREE.DirectionalLight('#a9c0ff', 0.5);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(small ? 1024 : 2048);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 12, bottom: -6, near: 1, far: 50 });
  scene.add(hemi, sun, sun.target);
  const lamps = poles.slice(0, 2).map((x) => {
    const l = new THREE.SpotLight('#ffe0b0', 50, 24, 1.15, 0.8, 1.6);
    l.position.set(x + 0.13, 5.5, 3.1);
    l.target.position.set(x + 0.4, 0, 1.6);
    l.castShadow = !small;
    l.shadow.mapSize.setScalar(1024);
    l.shadow.bias = -0.0008;
    l.shadow.normalBias = 0.03;
    scene.add(l, l.target);
    return l;
  });
  const follow = new THREE.PointLight('#ffb09a', 5, 9, 1.4);
  scene.add(follow);
  const spill = new THREE.SpotLight('#ffc987', 0, 13, 0.85, 0.8, 1.2);
  scene.add(spill, spill.target);
  const inside = [0, 1].map(() => {
    const p = new THREE.PointLight('#ffdcae', 0, 9, 1.4);
    scene.add(p);
    return { p, bay: null as Bay | null };
  });
  const roomLight = new THREE.PointLight('#ffe3bd', 0, 9, 1.5);
  scene.add(roomLight);

  const drops = still ? 0 : small ? 260 : 620;
  const rainGeo = new THREE.BufferGeometry();
  {
    const p = new Float32Array(drops * 6);
    const e = new Float32Array(drops * 2);
    for (let i = 0; i < drops; i++) {
      const at = [(rand() - 0.5) * 17, rand() * 9, rand() * 9 + 0.9];
      p.set([...at, ...at], i * 6);
      e.set([0, 1], i * 2);
    }
    rainGeo.setAttribute('position', new THREE.BufferAttribute(p, 3));
    rainGeo.setAttribute('end', new THREE.BufferAttribute(e, 1));
  }
  const rainMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, cx: { value: 0 }, a: { value: 1 } },
    vertexShader: `attribute float end; uniform float t, cx; varying float f; void main(){ vec3 p = position; float s = 8. + fract(p.x * 7.) * 3.;
      p.x = mod(p.x - cx + 8.5, 17.) - 8.5 + cx; p.y = mod(p.y - t * s, 9.) + end * .32; p.x += end * .02; f = end; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
    fragmentShader: 'uniform float a; varying float f; void main(){ gl_FragColor = vec4(vec3(.75, .82, 1.), a * .2 * (1. - f)); }',
  });
  const rain = new THREE.LineSegments(rainGeo, rainMat);
  rain.frustumCulled = false;
  scene.add(rain);

  const count = still ? 0 : small ? 90 : 220;
  const petalGeo = new THREE.BufferGeometry();
  petalGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(Array.from({ length: count * 3 }, (_, i) => (i % 3 === 0 ? rand() * 20 : i % 3 === 1 ? rand() * 8 : rand() * 9 - 0.2))), 3));
  petalGeo.setAttribute('seed', new THREE.BufferAttribute(new Float32Array(Array.from({ length: count }, () => rand())), 1));
  const petalMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { t: rainMat.uniforms.t, cx: rainMat.uniforms.cx, k: { value: 500 }, map: { value: petalArt() }, light: { value: 0.8 }, off: { value: new THREE.Vector2() } },
    vertexShader: `attribute float seed; uniform vec2 off; uniform float t, cx, k; varying float s, a; void main(){ vec3 p = position; float f = t * (.35 + seed * .4);
      p.y = mod(p.y - f, 8.); p.x += sin(t * .9 + seed * 40.) * .5 - t * .45; p.x = mod(p.x - cx + 10., 20.) - 10. + cx; p.z += cos(t * .7 + seed * 20.) * .3; p.yz += off;
      s = seed; a = t * (1. + seed * 2.) + seed * 30.; vec4 m = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * m; gl_PointSize = k * (.055 + seed * .05) / max(.6, -m.z); }`,
    fragmentShader: `uniform sampler2D map; uniform float light; varying float s, a; void main(){ vec2 q = gl_PointCoord - .5; float c = cos(a), n = sin(a); q = mat2(c, -n, n, c) * q; q.y /= .35 + .65 * abs(sin(a * 1.7)); q += .5;
      if (q.x < 0. || q.y < 0. || q.x > 1. || q.y > 1.) discard; float m = texture2D(map, q).a; if (m < .4) discard; gl_FragColor = vec4(mix(vec3(1., .42, .62), vec3(1., .82, .9), s) * light, .95); }`,
  });
  const petals = new THREE.Points(petalGeo, petalMat);
  petals.frustumCulled = false;
  scene.add(petals);

  /* ---------- cat ---------- */
  const cat = new Cat(still);
  scene.add(cat.group);
  const roof = SLAB - 0.03;
  const deskSpot: Spot = { x: -2.9, y: ROOM.floor + 0.875, z: ROOM.front + 0.6, ground: 'desk' };
  const spots: Spot[] = stops.map((id) => {
    if (id === 'rent') return { x: RENT_X + 0.75, y: FLOOR + 0.445, z: -0.95, ground: 'chair' };
    const s = shops.find((k) => k.id === id);
    if (s) return { x: s.x + s.width * 0.36, y: FLOOR, z: 0.72, ground: 'floor' };
    if (id === 'intro' || id === 'home') return deskSpot;
    if (id === 'skills') return { x: ROOM.right - 0.26, y: ROOM.floor + 2.02, z: ROOM.shelfZ + 0.55, ground: 'shelf', turn: -Math.PI / 2 };
    if (id === 'van' || id === 'drive') return { x: VAN_X - 1.7, y: 0, z: 4.7, ground: 'kerb' };
    const g = wins.findIndex((_w, k) => winId(k) === id);
    if (g >= 0) return { x: PATH_X + 1.0, y: ground(PATH_X, GATES[g]) + 0.08, z: GATES[g] + 0.75, ground: id };
    if (id === 'gates') return { x: PATH_X + 0.8, y: ground(PATH_X, -1.4) + 0.08, z: -1.4, ground: id };
    if (id === 'papers' || id === 'contact') return { x: RACK.x - 1.5, y: ground(RACK.x - 1.5, RACK.z) + 0.04, z: RACK.z + 0.4, ground: 'rack' };
    return { x: 0.9, y: roof, z: 1.0, ground: 'A' };
  });

  /* ---------- picture finishing ---------- */
  const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: small ? 2 : 4 });
  const composer = new EffectComposer(renderer, target);
  for (const t of [composer.renderTarget1, composer.renderTarget2]) t.depthTexture = new THREE.DepthTexture(4, 4);
  composer.addPass(new RenderPass(scene, camera));
  const lines = new InkPass(camera);
  composer.addPass(lines);
  const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.38, 0.7, 0.86);
  composer.addPass(bloom);
  const output = new OutputPass();
  composer.addPass(output);
  const film = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, t: { value: 0 }, v: { value: 1 }, iris: { value: new THREE.Vector4(0.5, 0.5, 9, 1) } },
    vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform float t, v; uniform vec4 iris; varying vec2 u; float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + t) * 43758.5453); }
      void main(){ vec3 c = texture2D(tDiffuse, u).rgb; ${FILM}
        gl_FragColor = vec4(c, 1.); }`,
  });
  composer.addPass(film);
  const lean = small ? new LeanFinish(camera, film.uniforms, () => bloom.strength) : null;
  /** Where the scene is first drawn, before the finishing. */
  const sheet = lean?.target ?? target;

  /* ---------- camera ---------- */
  let narrow = false;
  den.group.updateMatrixWorld(true);
  const facing = { c: den.face.getWorldPosition(new THREE.Vector3()), n: den.face.getWorldDirection(new THREE.Vector3()) };
  /** Close enough that the laptop screen is all you see. On a tall phone the whole laptop stays in view instead. */
  const screenView = (): View => {
    const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const [a, b] = [SCREEN.h / 2 / t, SCREEN.w / 2 / (t * camera.aspect)];
    const d = camera.aspect > 1.45 ? Math.min(a, b) * 0.97 : Math.max(a, b) * 1.1;
    const p = facing.c.clone().addScaledVector(facing.n, d);
    return { p: p.toArray(), l: facing.c.toArray() };
  };
  const views = (): View[] => stops.map((id) => {
    const s = shops.find((k) => k.id === id);
    if (s) {
      const o = narrow ? 0 : -0.95;
      const d = s.width > 3 ? 6.6 : 5.6;
      return { p: [s.x + o * 1.25, 1.65, d], l: [s.x + o, narrow ? 1.35 : 2.0, 0] };
    }
    if (id === 'rent') return narrow ? { p: [RENT_X, 1.6, 6.4], l: [RENT_X, 1.2, 0] } : { p: [RENT_X - 1.6, 1.55, 5.7], l: [RENT_X - 1.1, 1.8, 0] };
    if (id === 'street') return narrow ? { p: [-4.6, 1.9, 10.5], l: [1.4, 1.6, 0] } : { p: [-7.4, 1.75, 7.6], l: [0.6, 2.95, 0] };
    const F = ROOM.floor;
    if (id === 'intro') return screenView();
    if (id === 'home') return narrow ? { p: [-2.6, F + 1.62, 16.6], l: [-2.45, F + 0.72, 11.5] } : { p: [-4.35, F + 1.6, 16.5], l: [-3.15, F + 1.32, 11.5] };
    if (id === 'skills') return narrow ? { p: [-5, F + 1.3, ROOM.shelfZ], l: [-0.4, F + 0.62, ROOM.shelfZ] } : { p: [-4.5, F + 1.3, 13.95], l: [-0.4, F + 1.12, 13.95] };
    if (id === 'van') return narrow ? { p: [VAN_X - 0.1, 1.9, 11.4], l: [VAN_X - 0.1, 0.5, 3.5] } : { p: [VAN_X - 2.1, 1.5, 9.9], l: [VAN_X - 1.35, 1.35, 3.5] };
    const top = ground(PATH_X, 0);
    if (id === 'drive' || id === 'gates') return narrow ? { p: [PATH_X, top + 2, 9], l: [PATH_X, top + 0.9, -10] } : { p: [PATH_X - 1.1, top + 1.75, 8], l: [PATH_X - 2.6, top + 2.05, -10] };
    const g = wins.findIndex((_w, k) => winId(k) === id);
    if (g >= 0) {
      const h = ground(PATH_X, GATES[g]);
      return narrow ? { p: [PATH_X, h + 1.75, GATES[g] + 5.1], l: [PATH_X, h + 1.15, GATES[g]] } : { p: [PATH_X - 0.75, h + 1.6, GATES[g] + 5], l: [PATH_X - 1.35, h + 1.95, GATES[g]] };
    }
    const r = ground(RACK.x, RACK.z);
    if (id === 'papers') return narrow ? { p: [RACK.x - 0.7, r + 1.5, RACK.z + 3], l: [RACK.x, r + 0.7, RACK.z] } : { p: [RACK.x - 1.5, r + 1.45, RACK.z + 3], l: [RACK.x - 0.75, r + 1.2, RACK.z] };
    return narrow ? { p: [PATH_X, r + 1.8, LAST_GATE + 14], l: [PATH_X, r + 1.5, LAST_GATE] } : { p: [PATH_X - 0.1, r + 2, LAST_GATE + 14], l: [PATH_X - 1.88, r + 2.3, LAST_GATE] };
  });
  const VAN = stops.indexOf('van');
  const RENT = stops.indexOf('rent');
  /** How much of the way from the van to the gates is spent in town, before the wipe. */
  const TOWN = 0.17;
  const SKILLS = stops.indexOf('skills');
  let path = views();
  let leave = new THREE.CatmullRomCurve3();
  const plan = () => {
    path = views();
    const w = ROOM.window;
    leave = new THREE.CatmullRomCurve3([new THREE.Vector3(...path[SKILLS].p), new THREE.Vector3(w.x - 0.4, ROOM.floor + 1.5, 13.9), new THREE.Vector3(w.x, ROOM.floor + 1.5, 11.5), new THREE.Vector3(w.x - 1.4, ROOM.floor + 0.6, 9.6), new THREE.Vector3(...path[SKILLS + 1].p)], false, 'centripetal');
  };
  plan();
  const pos = new THREE.Vector3(...path[0].p);
  const look = new THREE.Vector3(...path[0].l);
  const mouse = new THREE.Vector2();
  const sway = new THREE.Vector2();
  let at = 0;
  let day = 0;
  let dawn = 0;
  let away = false;
  let dayGoal = 0;
  let quality = Math.min(devicePixelRatio, small ? 1.5 : 1.3);
  const lowest = small ? 1.25 : 0.7;
  /* Phones draw lighter while things move, and sharp inside an open shop, where there is something to read. */
  let clear = Math.min(devicePixelRatio, 2.5);
  let sharp = false;
  const density = () => (sharp ? Math.max(clear, quality) : quality);

  /* The canvas's own size, not the window's: a phone's address bar changes the window but not the canvas. */
  let [wide, high] = [0, 0];
  function resize() {
    const w = (wide = el.clientWidth || innerWidth);
    const h = (high = el.clientHeight || innerHeight);
    narrow = w / h < 0.9;
    camera.aspect = w / h;
    camera.fov = narrow ? Math.min(72, THREE.MathUtils.radToDeg(2 * Math.atan(2.05 / (6.6 * camera.aspect)))) : Math.max(38, Math.min(50, 66 / camera.aspect));
    camera.updateProjectionMatrix();
    plan();
    const quality = density();
    renderer.setPixelRatio(quality);
    renderer.setSize(w, h, false);
    if (lean) lean.resize(w * quality, h * quality, quality);
    else { composer.setPixelRatio(quality); composer.setSize(w, h); }
    road.resize(w * quality, h * quality);
    lines.resize(w * quality, h * quality, quality);
    petalMat.uniforms.k.value = (h * quality) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
  }
  resize();
  const refit = () => { if (el.clientWidth !== wide || el.clientHeight !== high) resize(); };
  addEventListener('resize', refit);

  const [cA, cB] = [new THREE.Color(), new THREE.Color()];
  /** Night, sunrise and midday versions of one value, mixed for this moment. */
  const mixColor = (night: string, morning: string, noon: string, out: THREE.Color) => out.set(night).lerp(cA.set(morning), dawn).lerp(cB.set(noon), day);
  const mix3 = (night: number, morning: number, noon: number) => THREE.MathUtils.lerp(THREE.MathUtils.lerp(night, morning, dawn), noon, day);
  function light() {
    const n = 1 - day;
    sky.set(day, dawn);
    scene.environment = sky.glow(day > 0.5 ? 'day' : away ? 'dawn' : 'dusk');
    scene.environmentIntensity = mix3(away ? 0.35 : 0.5, 0.75, 0.75);
    mixColor('#54408f', '#ffb9a0', '#bfe4ff', (scene.fog as THREE.FogExp2).color);
    (scene.fog as THREE.FogExp2).density = mix3(0.015, 0.0085, 0.008);
    mixColor('#a9b6ff', '#ffdccb', '#cfe6ff', hemi.color);
    mixColor('#a9809c', '#e0a3a8', '#ffd9c4', hemi.groundColor);
    hemi.intensity = mix3(0.95, 1.7, 1.95);
    mixColor('#c9a8ff', '#ffc18a', '#fff0cf', sun.color);
    sun.intensity = mix3(0.7, 2.4, 2.8);
    lamps.forEach((l) => (l.intensity = away ? 0 : 42 * n));
    follow.intensity = away ? 7 * n * (1 - dawn) : 4.5 * n;
    follow.distance = away ? 14 : 9;
    lit.forEach((e) => (e.m.emissiveIntensity = e.night + (e.day - e.night) * day));
    nightOnly.forEach((e) => (e.m.opacity = e.o * n * (1 - dawn * 0.5)));
    bloom.strength = mix3(small ? 0.26 : 0.38, 0.16, 0.07);
    film.uniforms.v.value = 1 - day * 0.7;
    rainMat.uniforms.a.value = n * 0.8;
    rain.visible = n > 0.02 && !away;
    petalMat.uniforms.light.value = mix3(0.75, 1, 1.1);
    if (coast) { coast.sea.day.value = day; coast.sea.dawn.value = dawn; }
    renderer.toneMappingExposure = 1.08;
  }

  /* ---------- pointer ---------- */
  const ray = new THREE.Raycaster();
  let hovered: string | null = null;
  const pick = (e: PointerEvent | MouseEvent) => {
    ray.setFromCamera(new THREE.Vector2((e.clientX / wide) * 2 - 1, 1 - (e.clientY / high) * 2), camera);
    if (at > 0.6 && ray.intersectObject(cat.group, true).some((h) => h.object.visible)) return 'cat';
    if (at < SKILLS + 0.4) {
      const hit = ray.intersectObjects(den.books.map((b) => b.mesh), false)[0];
      return hit ? `book:${hit.object.userData.skill}` : null;
    }
    if (at > VAN - 0.5) {
      if (away) { const w = coast && at > stops.length - 2.5 && ray.intersectObjects(coast.wishes, false)[0]; return w && w.object.userData.mine ? 'wish' : null; }
      return ray.intersectObject(van.group, true).length ? 'van' : null;
    }
    const shown = ray.intersectObjects(sites, false).find((h) => bays.some((b) => b.goal && b.open > 0.6 && b.shop.id === h.object.userData.site));
    if (shown) return `site:${shown.object.userData.site}`;
    const p = new THREE.Vector3();
    if (!ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), p)) return null;
    if (p.y < FLOOR || p.y > SLAB) return null;
    if (Math.abs(p.x - RENT_X) < 1.7) return 'rent';
    return bays.find((b) => Math.abs(p.x - b.shop.x) < b.shop.width / 2)?.shop.id ?? null;
  };
  const onUi = (e: Event) => (e.target as Element | null)?.closest?.('a,button,[data-ui]');
  const move = (e: PointerEvent) => {
    mouse.set(e.clientX / wide - 0.5, e.clientY / high - 0.5);
    cat.wake();
    if (e.pointerType === 'touch') return;
    const id = onUi(e) || sail ? null : pick(e);
    if (id !== hovered) {
      hovered = id;
      den.hover(id?.startsWith('book:') ? id.slice(5) : null);
      const b = bays.find((k) => k.shop.id === id);
      if (b && !b.goal) b.rattle = 0.45;
      events.onHover(id);
    }
  };
  const click = (e: MouseEvent) => {
    if (sail) { if (sail.t > 0.5) skipSail(); return; }
    if (onUi(e)) return;
    const id = pick(e);
    if (id === 'cat') { cat.jump(); events.onCat(); } else if (id?.startsWith('book:')) events.onBook(id.slice(5));
    else if (id === 'van') events.onVan();
    else if (id === 'wish') events.onWish();
    else if (id?.startsWith('site:')) events.onSite(id.slice(5));
    else if (id) events.onShop(id);
  };
  addEventListener('pointermove', move, { passive: true });
  addEventListener('click', click);

  /* ---------- every frame ---------- */
  let scroll = 0;
  let frame = 0;
  let previous = performance.now();
  let slow = 0;
  let rested = 0;
  let steady = false;
  let fast = 0;
  let running = true;
  let bookShadow = false;
  let boot = still ? 1 : 0;
  let begun = still;
  let relight = false;
  /** The boat trip home: seconds since it began, when the wipe starts, and what to do once the screen is covered. */
  let sail: { t: number; close: number; done: () => void; splash: number } | null = null;
  /** After the trip the wipe opens again on the laptop. Counts from 0 to 1. */
  let reopen = 1;
  const SAIL = { arrive: 4.4, jump: 2.75, land: 6.35, go: 6.8, close: 10.8 };
  const skipSail = () => { if (sail) sail.close = Math.min(sail.close, sail.t); };
  const quay = new THREE.Vector3(PATH_X - 1, 0, LAST_GATE - 25);
  const inward = new THREE.CubicBezierCurve3(new THREE.Vector3(-58, 0, quay.z - 40), new THREE.Vector3(-34, 0, quay.z - 30), new THREE.Vector3(-14, 0, quay.z), quay);
  const outward = new THREE.CubicBezierCurve3(quay, new THREE.Vector3(quay.x + 10, 0, quay.z), new THREE.Vector3(quay.x + 7, 0, quay.z - 16), new THREE.Vector3(quay.x + 1, 0, quay.z - 110));
  const edge: Spot[] = [LAST_GATE + 0.6, LAST_GATE - 5].map((z, k) => ({ x: PATH_X - 0.2 - k * 0.5, y: ground(PATH_X - 0.2 - k * 0.5, z) + 0.05, z, ground: `edge${k}` }));
  const cliff = new THREE.Vector3(PATH_X - 2.4, ground(PATH_X, LAST_GATE - 2) + 3.1, LAST_GATE - 2.2);
  const heading = new THREE.Vector3();
  const beside = new THREE.Vector3();
  const heard = new THREE.Vector2();
  const vP = new THREE.Vector3();
  const vL = new THREE.Vector3();
  const vQ = new THREE.Vector3();
  const tick = (now: number) => {
    if (!running) return;
    requestAnimationFrame(tick);
    const raw = (now - previous) / 1000;
    /* Sharp pictures cost more, so while you read there are half as many of them. */
    if ((sharp || steady) && raw < 0.027) return;
    previous = now;
    step(Math.min(raw, 0.05), now / 1000);
    /* Slow computer: draw fewer pixels rather than drop frames. */
    if (small) {
      const reading = !sail && Math.abs(scroll - at) < 0.02 && bays.some((b) => b.goal === 1 && b.open === 1);
      rested = reading ? rested + raw : 0;
      if (sharp !== (rested > 0.25 && clear > quality * 1.1)) { sharp = !sharp; slow = 0; resize(); }
    }
    if (sharp) {
      slow = raw > 0.055 && raw < 0.25 ? slow + 1 : Math.max(0, slow - 0.5);
      if (slow > 20) { clear *= 0.82; slow = 0; resize(); }
    } else if (steady && limit === Infinity && raw < 0.25) {
      slow = raw > 0.045 ? slow + 1 : Math.max(0, slow - 0.5);
      if (slow > 40 && quality > 1) { quality = 1; slow = 0; resize(); }
    } else if (!steady && raw < 0.25 && frame > 40 && limit === Infinity) {
      slow = raw > 0.026 ? slow + 1 : Math.max(0, slow - 0.5);
      fast = raw < 0.018 ? fast + 1 : 0;
      if (slow > 40 && quality > lowest) { quality = Math.max(lowest, quality * 0.82); slow = 0; resize(); }
      /* Still slow at the lightest: an even 30 pictures a second looks smoother than an uneven 40. */
      else if (small && slow > 90) { steady = true; slow = 0; }
    }
  };
  /** Lays the real, selectable text exactly over the laptop's screen by handing the browser the same projection. */
  const pageM = new THREE.Matrix4();
  const pagePx = new THREE.Matrix4().set(SCREEN.w / 1600, 0, 0, -SCREEN.w / 2, 0, -SCREEN.h / 1000, 0, SCREEN.h / 2, 0, 0, 1, 0, 0, 0, 0, 1);
  let pageShown = true;
  function screenPage() {
    const o = THREE.MathUtils.smoothstep(boot, 0.5, 0.66) * (1 - THREE.MathUtils.smoothstep(at, 0.6, 0.8));
    if (o === 0 && !pageShown) return;
    pageShown = o > 0;
    const w = wide;
    const h = high;
    den.face.updateWorldMatrix(true, false);
    const m = pageM.set(w / 2, 0, 0, w / 2, 0, -h / 2, 0, h / 2, 0, 0, 0, 0, 0, 0, 0, 1)
      .multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse).multiply(den.face.matrixWorld).multiply(pagePx).elements;
    if (m[15] < 0.01) return events.onScreen('none', 0, false);
    const css = Array.from(m, (v, i) => { const n = v / m[15]; return (i % 4 === 3 && i !== 15 && Math.abs(n) < 2e-7) ? 0 : i === 10 ? 1 : i % 4 === 2 || (i >= 8 && i < 12) ? 0 : n; });
    events.onScreen(`matrix3d(${css.map((v) => v.toFixed(9)).join(',')})`, o, boot > 0.93 && at < 0.1 && camera.aspect > 1.45);
  }
  /** How far the visitor can get while the rest is still being built: the room, then the street, then everywhere. */
  let limit = SKILLS;
  let mirror = 0;
  let stood = 0;
  function step(dt: number, time: number, draw = true) {
    frame++;
    const goal = Math.min(scroll, limit);
    at = still ? goal : THREE.MathUtils.damp(at, goal, 5, dt);
    const i = Math.min(stops.length - 2, Math.max(0, Math.floor(at)));
    const k = THREE.MathUtils.smoothstep(at - i, 0.12, 0.88);
    vP.fromArray(path[i].p).lerp(vQ.fromArray(path[i + 1].p), k);
    vL.fromArray(path[i].l).lerp(vQ.fromArray(path[i + 1].l), k);
    /* Leaving the room: over to the open window, out through it, then down to the street. */
    if (stops[i] === 'skills') {
      leave.getPoint(k, vP);
      const turn = THREE.MathUtils.smoothstep(k, 0, 0.42);
      const land = THREE.MathUtils.smoothstep(k, 0.45, 1);
      vL.fromArray(path[i].l).lerp(vQ.set(0.5, 2.6, 0), turn).lerp(vQ.fromArray(path[i + 1].l), land);
    }
    /* From the van to the gates: a last look at the town, the wipe, then the coast road. */
    const u = THREE.MathUtils.clamp((at - VAN) / 2, 0, 1);
    const trip = (u - TOWN) / (1 - TOWN);
    if (away !== u > TOWN) {
      away = u > TOWN;
      town.visible = !away;
      relight = true;
    }
    if (coast) coast.group.visible = away;
    const parked = THREE.MathUtils.smoothstep(at, VAN + 1.93, VAN + 1.99);
    van.group.visible = at > SKILLS + 0.6;
    if (away) {
      const s = THREE.MathUtils.clamp(trip / 0.9, 0, 1);
      const go = Math.min(1, s < 0.75 ? s * 1.09 : 0.8175 + (1 - (1 - (s - 0.75) / 0.25) ** 1.5) * 0.1825);
      van.roll(vanOnRoad(go, van.group));
      if (!still && go < 1) van.group.position.y += Math.sin(time * 17) * 0.006 + Math.sin(time * 7.3) * 0.008;
      van.setDoor(parked);
    } else {
      const pull = THREE.MathUtils.smoothstep(u, 0.115, TOWN + 0.05);
      van.group.position.set(VAN_X + pull * pull * 5, 0, 3.6);
      van.group.rotation.set(0, 0, still ? 0 : u > 0.07 ? Math.sin(time * 40) * 0.0016 : 0);
      van.roll(pull * pull * 5);
      van.setDoor(THREE.MathUtils.smoothstep(at, VAN - 0.45, VAN - 0.1) * (1 - THREE.MathUtils.smoothstep(u, 0.065, 0.1)));
    }
    van.group.updateMatrixWorld();
    if (u > 0 && u < 1) {
      const c = van.group.position;
      if (!away) {
        const e = THREE.MathUtils.smoothstep(u, 0, 0.12);
        vP.fromArray(path[VAN].p).lerp(vQ.set(VAN_X + 0.2, 1.35, narrow ? 9.4 : 7.6), e);
        vL.fromArray(path[VAN].l).lerp(vQ.set(VAN_X + 0.35, 1.1, 3.6), e);
      } else {
        /* Beside the van with the sea behind it, then round to the back, then on to the first gate. */
        const turn = THREE.MathUtils.smoothstep(trip, 0.3, 0.62);
        const back = narrow ? 1.5 : 1;
        const a = THREE.MathUtils.lerp(1.42, 3.02, turn);
        const far = THREE.MathUtils.lerp(6.4, 8.2, turn) * back;
        vP.set(c.x + Math.cos(a) * far, c.y + THREE.MathUtils.lerp(2.5, 2.9, turn), c.z + Math.sin(a) * far);
        vL.set(c.x + THREE.MathUtils.lerp(0.5, 5, turn), c.y + THREE.MathUtils.lerp(1.3, 1.5, turn), c.z - turn * 1.6);
        const land = THREE.MathUtils.smootherstep(trip, 0.72, 1);
        vP.lerp(vQ.fromArray(path[VAN + 2].p), land);
        vL.lerp(vQ.fromArray(path[VAN + 2].l), land);
        vP.y = Math.max(vP.y, ground(vP.x, vP.z) + 0.9);
      }
    }
    for (const b of bays) if (b.goal && b.open > 0) {
      const near = Math.max(0, 1 - Math.abs(at - stops.indexOf(b.shop.id))) * THREE.MathUtils.smoothstep(b.open, 0.1, 1);
      const screen = narrow && sites.find((m) => m.userData.site === b.shop.id);
      if (screen) {
        /* On a phone, walk right up to the screen so it fills the width above the card and can be read. */
        const tall = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
        const far = (screen.geometry as THREE.PlaneGeometry).parameters.width / (0.9 * 2 * tall * camera.aspect);
        screen.getWorldPosition(vQ);
        vQ.y -= 0.34 * far * tall;
        vL.lerp(vQ, near);
        vQ.z += far;
        vQ.y += 0.4;
        vP.lerp(vQ, near);
        continue;
      }
      vP.z -= near * (narrow ? 0.7 : 2.1);
      vP.y -= near * 0.1;
      vL.y -= near * (narrow ? 0.05 : 0.45);
      if (!narrow) { vP.x += near * 0.35; vL.x += near * 0.18; }
    }
    if (sail) {
      sail.t += dt;
      const t = sail.t;
      const into = THREE.MathUtils.clamp(t / SAIL.arrive, 0, 1);
      const out = Math.max(0, t - SAIL.go);
      const trackIn = 1 - Math.pow(1 - into, 2.1);
      const trackOut = Math.min(0.999, 0.0105 * out * out + 0.012 * out ** 3);
      const track = out > 0 ? outward : inward;
      const q = out > 0 ? trackOut : trackIn;
      track.getPoint(q, boat.group.position);
      track.getTangent(q, heading);
      const before = boat.group.rotation.y;
      boat.group.rotation.y = -Math.atan2(heading.z, heading.x);
      const spin = dt > 0 ? THREE.MathUtils.clamp((boat.group.rotation.y - before) / dt, -1, 1) : 0;
      const pace = out > 0 ? THREE.MathUtils.smoothstep(out, 0, 1.6) : Math.pow(1 - into, 0.8);
      if (!sail.splash && cat.ride && cat.landed) sail.splash = t;
      const dip = sail.splash ? Math.exp(-(t - sail.splash) * 3.2) * Math.cos((t - sail.splash) * 9) : 0;
      boat.update(time, pace, -spin * 0.16 * pace, dip);
      boat.group.visible = true;
      boat.group.updateMatrixWorld(true);
      /* Through the last gate to the edge, down to the water after her, then off behind the boat. */
      const b = boat.group.position;
      const reach = THREE.MathUtils.smootherstep(t, 0, 2.7);
      /* Straight out through the gate first, and only then to the side, so no post passes in front. */
      const aside = THREE.MathUtils.smootherstep(t, 1.35, 2.75);
      const x = THREE.MathUtils.lerp(vP.x, cliff.x, aside);
      vP.lerp(cliff, reach).setX(x);
      vL.lerp(vQ.set(Math.max(-26, b.x * 0.75), 5.6, quay.z), aside);
      const drop = THREE.MathUtils.smootherstep(t, SAIL.jump, SAIL.jump + 1.3);
      if (drop > 0 && cat.ride) {
        /* Beside her under the parachute, a little closer as the boat gets near. */
        const low = THREE.MathUtils.smootherstep(t, SAIL.jump + 1.2, SAIL.land);
        const wide = narrow ? 1.25 : 1;
        vP.lerp(vQ.set(-4.6 + low * 0.8, 1.1 + low * 0.42, 5.2 - low * 0.8).multiplyScalar(THREE.MathUtils.lerp(wide, 1, low)).add(cat.path), drop);
        vL.lerp(vQ.copy(cat.path).add(beside.set(0.5 - low * 0.3, 0.55 - low * 0.38, 0)), drop);
      }
      const chase = THREE.MathUtils.smootherstep(t, SAIL.go + 0.2, SAIL.go + 2.6);
      if (chase > 0) {
        heading.setY(0).normalize();
        vP.lerp(vQ.set(b.x - heading.x * (narrow ? 8.5 : 6.6) + 0.9, 2.15, b.z - heading.z * (narrow ? 8.5 : 6.6)), chase);
        vL.lerp(vQ.set(b.x + heading.x * 3, 1.35, b.z + heading.z * 3), chase);
      }
      if (t > sail.close + 0.95) {
        const done = sail.done;
        sail = null;
        boat.group.visible = false;
        chute.hide();
        reopen = 0;
        scroll = at = 0;
        boot = 0;
        begun = true;
        done();
        step(0, time);
        return;
      }
    }
    pos.copy(vP);
    look.copy(vL);
    if (!still) sway.lerp(mouse, 1 - Math.exp(-3 * dt));
    const indoor = 1 - THREE.MathUtils.smoothstep(at, SKILLS + 0.05, SKILLS + 0.5);
    /* The opening: in front of a shut laptop, the lid lifts, then the camera moves into the screen. */
    if (begun && boot < 1) {
      boot = Math.min(1, boot + dt / (scroll > 0.04 ? 0.7 : 2.9));
      /* The lid stops moving at 0.62, and its shadow need not follow every single picture on a phone. */
      bookShadow = boot === 1 || (boot < 0.66 && (!small || frame % 3 === 0));
    }
    den.setLid(THREE.MathUtils.smootherstep(boot, 0.08, 0.62), boot === 1);
    if (boot < 1) {
      const e = 1 - THREE.MathUtils.smootherstep(boot, 0.34, 1);
      pos.lerp(vQ.copy(facing.c).addScaledVector(facing.n, narrow ? 1.9 : 1.35).setY(facing.c.y + 0.36), e);
      pos.x += e * (narrow ? 0.12 : 0.42);
      look.lerp(vQ.copy(facing.c).setY(facing.c.y - 0.06), e);
    }
    const free = THREE.MathUtils.smoothstep(at, 0.05, 0.7);
    camera.position.set(pos.x + sway.x * (0.45 - indoor * 0.25) * free, pos.y - sway.y * (0.22 - indoor * 0.1) * free, pos.z);
    camera.lookAt(look.x + sway.x * 0.1 * free, look.y, look.z);
    camera.updateMatrixWorld();
    screenPage();
    {
      const iris = film.uniforms.iris.value as THREE.Vector4;
      const r = away ? THREE.MathUtils.smoothstep(u, TOWN + 0.004, TOWN + 0.06) : 1 - THREE.MathUtils.smoothstep(u, 0.11, TOWN - 0.004);
      van.driver.getWorldPosition(vQ).project(camera);
      if (sail) {
        const shut = 1 - THREE.MathUtils.smoothstep(sail.t, sail.close, sail.close + 0.85);
        cat.group.getWorldPosition(vQ).setY(vQ.y + 0.2).project(camera);
        if (vQ.z > 1 || Math.abs(vQ.x) > 1.2 || Math.abs(vQ.y) > 1.2) vQ.set(0, 0, 0);
        iris.set(vQ.x * 0.5 + 0.5, vQ.y * 0.5 + 0.5, shut === 1 ? 9 : shut * shut * 1.35 * Math.max(1, camera.aspect) - 0.016, camera.aspect);
      } else if (reopen < 1) {
        reopen = Math.min(1, reopen + dt / 1.1);
        iris.set(0.5, 0.5, reopen === 1 ? 9 : THREE.MathUtils.smoothstep(reopen, 0.08, 1) ** 2 * 1.35 * Math.max(1, camera.aspect) - 0.016, camera.aspect);
      } else if (u > 0.1 && u < 0.24) iris.set(vQ.x * 0.5 + 0.5, vQ.y * 0.5 + 0.54, r * r * 1.35 * Math.max(1, camera.aspect) - 0.016, camera.aspect);
      else iris.set(0.5, 0.5, 9, camera.aspect);
    }
    const rise = away ? THREE.MathUtils.smoothstep(trip, 0.05, 1) * 0.6 + THREE.MathUtils.smoothstep(at, VAN + 2, stops.length - 1) * 0.4 : 0;
    if (Math.abs(rise - dawn) > 0.002 || (rise === 0 && dawn > 0)) { dawn = rise; relight = true; }
    const ride = sail ? (sail.t > sail.close ? 0.25 : sail.t < SAIL.arrive ? 0.25 + sail.t * 0.12 : sail.t < SAIL.go ? 0.2 : Math.min(1, 0.4 + (sail.t - SAIL.go) * 0.35)) : trip > 0 && trip < 1 ? THREE.MathUtils.smoothstep(trip, 0, 0.05) * (1 - THREE.MathUtils.smoothstep(trip, 0.86, 0.92)) * 0.85 + 0.15 : u > 0.09 && !away ? 0.3 : 0;
    const surf = away ? 0.35 + 0.65 * THREE.MathUtils.smoothstep(at, VAN + 1.5, stops.length - 1) : 0;
    if (Math.abs(ride - heard.x) > 0.03 || Math.abs(surf - heard.y) > 0.03 || (!ride && heard.x) || (!surf && heard.y)) { heard.set(ride, surf); events.onRide(ride, surf); }

    den.group.visible = at < SKILLS + 0.75;
    if (den.group.visible && den.update(dt, time, narrow, still) && frame % 2) bookShadow = true;
    let shadows = bookShadow || frame % (small ? 12 : 4) === 0 && (cat.moving || frame < 30) || (at > VAN - 0.5 && at < VAN + 2 && frame % (small ? 4 : 2) === 0);
    for (const b of bays) {
      const speed = b.goal > b.open ? 1 / 1.75 : 1 / 1.25;
      const before = b.open;
      b.open = still ? b.goal : THREE.MathUtils.clamp(b.open + Math.sign(b.goal - b.open) * dt * speed, 0, 1);
      if (Math.abs(b.goal - b.open) < 0.002) b.open = b.goal;
      const moving = before !== b.open;
      b.rattle = Math.max(0, b.rattle - dt);
      const e = b.open * b.open * (3 - 2 * b.open);
      const shake = moving ? Math.sin(time * 71) * 0.006 : b.rattle > 0 ? Math.sin(time * 90) * 0.012 * b.rattle : 0;
      b.shutter.position.y = FLOOR + OPEN_H / 2 + e * (OPEN_H - 0.05) + Math.abs(shake);
      b.shutter.position.z = -0.12 + shake * 0.7;
      b.room.visible = b.open > 0;
      (b.leak.material as THREE.MeshBasicMaterial).opacity = (0.42 + e * 0.2) * (1 - day);
      if (moving) shadows = shadows || frame % (small ? 5 : 2) === 0;
      const cloth = b.room.userData.noren as THREE.Mesh;
      if (b.room.visible && !still) cloth.rotation.x = Math.sin(time * 1.3 + b.shop.x) * 0.05;
    }
    for (const l of inside) {
      if (l.bay && l.bay.open === 0) l.bay = null;
      const e = l.bay ? l.bay.open : 0;
      l.p.intensity = e * (4.6 - day * 1.2);
      if (l.bay) {
        const x = l.bay.shop.x;
        l.p.position.set(x, 2.35, -1.2);
        if (l.bay.goal) {
          spill.position.set(x, 2.2, -1.4);
          spill.target.position.set(x, 0, 2.6);
        }
      }
    }
    for (const b of bays) if (b.open > 0 && !inside.some((l) => l.bay === b)) { const free = inside.find((l) => !l.bay); if (free) free.bay = b; }

    /* The label grows under the pointer. The screen itself stays as it is: any brighter and the whole shop glows. */
    for (const s of sites) {
      const k = s.userData.hint.scale;
      k.setScalar(k.x + ((hovered === `site:${s.userData.site}` ? 1.22 : 1) - k.x) * Math.min(1, dt * 12));
    }
    spill.intensity = Math.max(0, ...bays.filter((b) => b.shop.x === spill.position.x).map((b) => b.open)) * 20 * (1 - day * 0.8);
    /* Out on the coast this one bulb travels with the camera, so the gates never go dark. */
    bookShadow = false;
    roomLight.position.set(camera.position.x + 1, camera.position.y + 1.4, camera.position.z - 1.5);
    roomLight.intensity = away ? 5 * (1 - day) : 0;
    if (!away && at > RENT - 1 && at < VAN) {
      roomLight.position.set(RENT_X, 2.1, -1.55);
      roomLight.intensity = 6.5 * (1 - THREE.MathUtils.smoothstep(Math.abs(at - RENT), 0.4, 0.95));
    }
    /* In the room the same bulb hangs in the paper lamp, and the far street lamp lights the desk. */
    if (at < SKILLS + 1.5) {
      roomLight.position.set(-3.1, ROOM.floor + 1.6, 14.3);
      roomLight.intensity = 4.4 * indoor * (1 - day * 0.5);
      if (!inside[1].bay) {
        const shelf = THREE.MathUtils.smoothstep(at, SKILLS - 0.85, SKILLS - 0.25);
        inside[1].p.position.set(THREE.MathUtils.lerp(-2.7, -3.0, shelf), ROOM.floor + 1.5, THREE.MathUtils.lerp(12.5, 14.6, shelf));
        inside[1].p.intensity = 2.6 * indoor * (1 - day * 0.5);
      }
      if (indoor > 0) follow.position.set(-2.2, ROOM.floor + 1.4, 10.6);
    }
    lamps.forEach((l, k) => {
      const x = poles[k + (look.x > 16 ? 1 : 0)];
      if (l.position.x !== x + 0.16) { l.position.x = x + 0.16; l.target.position.x = x + 0.4; shadows = true; }
    });

    if (Math.abs(day - dayGoal) > 0.001 || frame < 3 || relight) {
      day = still ? dayGoal : THREE.MathUtils.damp(day, dayGoal, 3.2, dt);
      if (Math.abs(day - dayGoal) <= 0.002) day = dayGoal;
      relight = false;
      light();
    }
    const fx = Math.round(look.x / 2) * 2;
    const fz = away ? Math.round(Math.max(look.z, pos.z - 9) / 2) * 2 : 0;
    const fy = away ? Math.round(ground(fx, fz) * 2) / 2 : 1.5;
    if (sun.target.position.x !== fx || sun.target.position.z !== fz || sun.target.position.y !== fy) { sun.target.position.set(fx, fy, fz); shadows = true; }
    if (away) sun.position.set(fx - 11, fy + 12, fz + 3);
    else sun.position.set(fx + 7, 13, 13);
    if (away) follow.position.set(van.group.position.x + 4.5, van.group.position.y + 0.8, van.group.position.z);
    else if (indoor === 0) follow.position.set(look.x + 0.6, 3.1, 2.6);
    if (away && coast) {
      sky.mesh.position.copy(camera.position);
      sky.mesh.scale.setScalar(7);
      sky.sun.set(0, THREE.MathUtils.lerp(-0.1, 0.125, dawn), -1);
      coast.sea.sun.value.copy(sky.sun);
      coast.sea.t.value = time % 1000;
      coast.water.position.set(camera.position.x, 0, camera.position.z);
      (petalMat.uniforms.off.value as THREE.Vector2).set(camera.position.y - 4, camera.position.z - 9);
    } else {
      sky.mesh.position.set(18, 0, 0);
      sky.mesh.scale.setScalar(1);
      (petalMat.uniforms.off.value as THREE.Vector2).set(0, 0);
    }
    cat.ride = sail ? (sail.t > SAIL.jump ? boat.driver : null) : u > 0.035 && at < VAN + 1.99 ? van.driver : null;
    cat.goTo(sail ? edge[sail.t < 1.45 ? 0 : 1] : spots[Math.round(at)]);
    cat.glide = sail ? SAIL.land - SAIL.jump : 0;
    cat.update(dt, time, look.x + mouse.x * 8);
    if (sail) chute.update(dt, cat.group, cat.chute, time);
    road.set(time, 1 - day * 0.86, still ? 0 : 1 - day);
    rainMat.uniforms.t.value = time % 1000;
    rainMat.uniforms.cx.value = camera.position.x;
    film.uniforms.t.value = still ? 0 : time % 10;
    if (!draw) return;
    renderer.shadowMap.needsUpdate = shadows || frame < 3;
    const hide = coast ? [rain, petals, den.group, coast.group] : [rain, petals, den.group];
    if (small) {
      /* Drawing the street twice is what makes a phone stutter, so its mirror is only refreshed while you stand still. */
      const calmly = Math.abs(goal - at) < 0.01;
      mirror = THREE.MathUtils.damp(mirror, calmly && !away ? 1 : 0, calmly ? 4 : 9, dt);
      road.fade(mirror);
      stood = calmly ? stood + 1 : 0;
      if (limit > SKILLS && !away && at > SKILLS + 0.2 && stood % 20 === 1) road.reflect(renderer, scene, camera, hide);
    } else if (limit > SKILLS && (at > SKILLS + 0.2 && !away && frame % 2 === 0 || (indoor > 0 && frame % 8 === 0))) road.reflect(renderer, scene, camera, hide);
    if (lean) lean.render(renderer, scene, camera); else composer.render(dt);
  }
  light();
  /** Gets shaders ready in the background. Left to itself the browser does them one by one and freezes. */
  const prepare = (what: THREE.Object3D) => {
    renderer.setRenderTarget(sheet);
    const p = renderer.compileAsync(what, camera, scene);
    renderer.setRenderTarget(null);
    return p;
  };
  /** Draws one view where nobody sees it, so it doesn't stutter the first time it is on screen. */
  const rehearse = (p: number[], l: number[], shown: THREE.Object3D, hidden: THREE.Object3D) => {
    const was = [shown.visible, hidden.visible];
    [shown.visible, hidden.visible] = [true, false];
    const eye = new THREE.PerspectiveCamera(60, camera.aspect, 0.1, 900);
    eye.position.set(p[0], p[1], p[2]);
    eye.lookAt(l[0], l[1], l[2]);
    renderer.setRenderTarget(sheet);
    renderer.render(scene, eye);
    renderer.setRenderTarget(null);
    [shown.visible, hidden.visible] = was;
  };
  await breathe();
  scene.updateMatrixWorld(true);
  {
    const passes = new THREE.Scene();
    const quad = new THREE.BufferGeometry();
    quad.setAttribute('position', new THREE.Float32BufferAttribute([-1, 3, 0, -1, -1, 0, 3, -1, 0], 3));
    quad.setAttribute('uv', new THREE.Float32BufferAttribute([0, 2, 0, 0, 2, 0], 2));
    const last = new THREE.Scene();
    if (lean) {
      const m = lean.materials();
      for (const k of m.off) passes.add(new THREE.Mesh(quad, k));
      last.add(new THREE.Mesh(quad, m.on));
    } else {
      output.material.defines = { SRGB_TRANSFER: '', NEUTRAL_TONE_MAPPING: '' };
      const b = bloom as unknown as { separableBlurMaterials: THREE.Material[]; compositeMaterial: THREE.Material; materialHighPassFilter: THREE.Material; blendMaterial: THREE.Material };
      for (const m of [lines.material, ...b.separableBlurMaterials, b.compositeMaterial, b.materialHighPassFilter, b.blendMaterial, output.material]) passes.add(new THREE.Mesh(quad, m));
      last.add(new THREE.Mesh(quad, film.material));
    }
    /* Only what the opening shows. The rest follows in `finish`. */
    step(0.016, 0, false);
    const view = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const ready = [...oneOfEach(scene, 999, (o) => !o.frustumCulled || view.intersectsObject(o)), passes].map(prepare);
    ready.push(renderer.compileAsync(last, camera));
    let left = ready.length;
    ready.forEach((p) => p.then(() => onLoad(1 - 0.1 * --left)));
    await Promise.all(ready);
  }
  step(0.016, 0);

  /* ---------- the rest, once the page is open ---------- */
  let gone = false;
  let hurry = scrollY > innerHeight * 0.3 || still;
  let calm = 0;
  let named = false;
  let since = 0;
  /** Waits for a quiet moment: after the opening, or as soon as the visitor scrolls on. Then a few milliseconds of work per frame. */
  const rest = () => new Promise<void>((done) => {
    const go = () => { since = performance.now(); done(); };
    if (!gone && since && performance.now() - since < 7) return done();
    const wait = () => {
      if (gone) return;
      if (boot === 1 && !calm && (!inside3d || named)) calm = performance.now() + (small ? 300 : 1500);
      /* A phone cannot build and scroll at once, so it builds in the pauses, or when the visitor has caught up with what is ready. */
      const gliding = small && boot === 1 && Math.abs(Math.min(scroll, limit) - at) > 0.004;
      if (hurry || (!gliding && (scroll > 0.04 || (calm && performance.now() > calm)))) setTimeout(go); else requestAnimationFrame(wait);
    };
    if (hurry) wait(); else requestAnimationFrame(wait);
  });
  /* Nothing inside a hidden part needs its place worked out. */
  const dozes = (o: THREE.Object3D) => { o.updateMatrixWorld = function (force) { if (this.visible) THREE.Object3D.prototype.updateMatrixWorld.call(this, force); }; };
  [town, den.group, van.group, ...bays.map((b) => b.room)].forEach(dozes);
  const finish = async () => {
    for (let paint = nextPainting(); paint; paint = nextPainting()) { await rest(); renderer.initTexture(paint()); }
    let busy: Promise<unknown>[] = [];
    for (const some of oneOfEach(town, 3)) { await rest(); busy.push(prepare(some)); }
    await Promise.all(busy);
    await rest();
    rehearse([6, 1.8, 9], [8, 1.6, 0], town, den.group);
    limit = VAN;
    for (const when of ['day', 'dawn'] as const) { await rest(); sky.glow(when); }
    for (const fill of await arriving) if (fill) { await rest(); await prepare(fill()); }

    const slices = makeCoast({ put, block, tube, tree, lantern, flat, tint, wood, plaster, asphalt: roadMap, small });
    let part = slices.next();
    while (!part.done) { await rest(); part = slices.next(); }
    const shore = part.value;
    shore.group.visible = false;
    await rest();
    flush(shore.group);
    boat = makeBoat(flat, wood);
    chute = makeChute(flat);
    shore.group.add(boat.group);
    await rest();
    scene.add(shore.group, chute.group);
    shore.group.updateMatrixWorld(true);
    busy = [];
    for (const some of [...oneOfEach(shore.group, 3), ...oneOfEach(chute.group, 3)]) { await rest(); busy.push(prepare(some)); }
    await Promise.all(busy);
    coast = shore;
    [shore.group, chute.group].forEach(dozes);
    relight = true;
    await rest();
    const v = path[VAN + 2];
    rehearse(v.p, v.l, shore.group, town);
    limit = Infinity;
  };
  const finished = finish().catch((e) => { console.error(e); limit = coast ? Infinity : VAN; });
  /* Someone who arrives further down needs all of it at once. */
  if (hurry) await finished;
  previous = performance.now();
  requestAnimationFrame(tick);
  const visible = () => { const on = !document.hidden; if (on && !running) { running = true; previous = performance.now(); requestAnimationFrame(tick); } else if (!on) running = false; };
  document.addEventListener('visibilitychange', visible);

  return {
    /** Starts the opening, or skips it for someone who arrives further down the page. */
    begin(skip: boolean) { begun = true; if (skip) boot = 1; },
    finished,
    /** Whether the laptop's page is drawn in the scene, and what draws it. */
    inside: inside3d,
    showPage: den.show,
    /** The name has finished arriving, so the rest of the building may go on. */
    nameDone() { named = true; },
    setScroll(v: number) { if (!sail) scroll = v; },
    /** The motorboat fetches the cat; `done` runs while the screen is covered, just before the page starts over. */
    sail(done: () => void) { if (!coast) done(); else if (!sail) sail = { t: 0, close: SAIL.close, done, splash: 0 }; },
    /** The empty plaque takes the visitor's name once their message is on its way. */
    hang: (...said: Parameters<Coast['hang']>) => coast?.hang(...said),
    skipSail,
    setOpen(id: string | null) { bays.forEach((b) => (b.goal = b.shop.id === id ? 1 : 0)); },
    setBook(id: string | null) { den.choose(id); },
    setDay(v: boolean) { dayGoal = v ? 1 : 0; },
    jump() { cat.jump(); },
    /** For checking the page: draw one exact moment. */
    debug: { step, renderer, scene, composer, get quality() { return density(); }, density(v: number) { quality = clear = v; resize(); }, get limit() { return limit; }, snap(v: number) { scroll = at = v; boot = 1; begun = true; }, set boot(v: number) { boot = v; begun = false; } },
    dispose() {
      gone = true;
      running = false;
      removeEventListener('resize', refit);
      removeEventListener('pointermove', move);
      removeEventListener('click', click);
      document.removeEventListener('visibilitychange', visible);
      composer.dispose();
      lean?.dispose();
      renderer.dispose();
    },
  };
}
export type Street = Awaited<ReturnType<typeof createStreet>>;
