/** The laptop everything starts on. Lit like a real object, not like the cartoon around it. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { canvas, laptopArt, PAPER, texture } from './art';

/** Size of the screen, in metres. The page on it is laid out at 1600 by 1000. */
export const SCREEN = { w: 0.64, h: 0.4 };
const W = 0.672;
const D = 0.456;
const LID = 0.436;

/** Smooth metal and plastic: takes the stepped cartoon light back out of this one material. */
const makeReal = (small: boolean) => ({ clearcoat, clearcoatRoughness, ...p }: THREE.MeshPhysicalMaterialParameters) => {
  /* A phone does without the second, varnish layer. */
  const m = small ? new THREE.MeshStandardMaterial(p) : new THREE.MeshPhysicalMaterial({ ...p, clearcoat: clearcoat ?? 0, clearcoatRoughness: clearcoatRoughness ?? 0 });
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_pars_fragment>', (THREE.ShaderChunk.lights_physical_pars_fragment as string).replace('mix( dotNL, cel, .72 ) * directLight.color', 'dotNL * directLight.color / ( 1. + 3.2 * max( directLight.color.r, max( directLight.color.g, directLight.color.b ) ) )'));
  };
  m.customProgramCacheKey = () => 'real';
  return m;
};
const outline = (w: number, h: number, r: number) => {
  const s = new THREE.Shape();
  const [x, y] = [-w / 2, -h / 2];
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x + w, y + h - r);
  s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
  s.lineTo(x + r, y + h);
  s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(x, y + r);
  s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
};
/** A thin slab with rounded corners and a softened edge, lying in the x-y plane. */
const slab = (w: number, h: number, t: number, r: number, soft = 0.0022) =>
  new THREE.ExtrudeGeometry(outline(w - soft * 2, h - soft * 2, r), { depth: t - soft * 2, bevelEnabled: true, bevelThickness: soft, bevelSize: soft, bevelSegments: 4, curveSegments: 14 }).translate(0, 0, soft);
const sheet = (w: number, h: number, r: number) => {
  const g = new THREE.ShapeGeometry(outline(w, h, r), 12);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const p = g.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5);
  return g;
};

/* keyboard rows: width of each key in units, and what is printed on it */
const ROWS: [number, string][][] = [
  ['esc', 'F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F10', 'F11', 'F12', ''].map((k) => [14.5 / 14, k]),
  [...'`1234567890-='].map((k): [number, string] => [1, k]).concat([[1.5, 'delete']]),
  [[1.5, 'tab'], ...[...'QWERTYUIOP[]\\'].map((k): [number, string] => [1, k])],
  [[1.8, 'caps lock'], ...[...'ASDFGHJKL;’'].map((k): [number, string] => [1, k]), [1.7, 'return']],
  [[2.3, 'shift'], ...[...'ZXCVBNM,./'].map((k): [number, string] => [1, k]), [2.2, 'shift']],
  [[1, 'fn'], [1, 'ctrl'], [1, 'alt'], [1.25, 'cmd'], [5, ''], [1.25, 'cmd'], [1, 'alt'], [1, '‹'], [1, '^'], [1, '›']],
];

export function makeLaptop(small = false) {
  const real = makeReal(small);
  const group = new THREE.Group();
  const part = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = group, cast = false) => {
    const o = new THREE.Mesh(g, m);
    o.position.set(x, y, z);
    o.castShadow = cast;
    o.receiveShadow = true;
    parent.add(o);
    return o;
  };
  const flatUp = (g: THREE.BufferGeometry) => g.rotateX(-Math.PI / 2);

  const metal = real({ color: '#a3a6b2', metalness: 0.82, roughness: 0.5, envMapIntensity: 1.5 });
  const darker = real({ color: '#85889a', metalness: 0.7, roughness: 0.36, envMapIntensity: 1.4 });
  const well = real({ color: '#0b0c12', metalness: 0.2, roughness: 0.6 });
  const plastic = real({ color: '#15161d', metalness: 0, roughness: 0.52, clearcoat: 0.25, clearcoatRoughness: 0.5 });
  const glass = real({ color: '#050508', metalness: 0, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 0.9 });
  const polish = real({ color: '#e4e6ee', metalness: 1, roughness: 0.12, envMapIntensity: 2 });

  /* soft contact shadow, then the body: 16 mm thick, resting on four feet */
  const [uc, ug] = canvas(512, 390);
  ug.filter = 'blur(26px)';
  ug.fillStyle = '#ffffff';
  ug.fillRect(78, 72, 356, 246);
  const soft = texture(uc);
  soft.colorSpace = THREE.NoColorSpace;
  const under = new THREE.MeshBasicMaterial({ color: '#1a0716', map: soft, transparent: true, opacity: 0.8, depthWrite: false });
  part(new THREE.PlaneGeometry(1.0, 0.76).rotateX(-Math.PI / 2), under, 0, 0.002, 0.015).receiveShadow = false;
  for (const x of [-0.29, 0.29]) for (const z of [-0.18, 0.18]) part(new THREE.CylinderGeometry(0.012, 0.012, 0.004, 16), well, x, 0.003, z);
  part(flatUp(slab(W, D, 0.017, 0.024)), metal, 0, 0.005, 0, group, true);
  const Y = 0.022;
  /* thumb notch at the front edge, ports on the left side */
  part(new THREE.CapsuleGeometry(0.0045, 0.085, 6, 12).rotateZ(Math.PI / 2), darker, 0, Y - 0.0015, D / 2 - 0.0005);
  for (const [z, w] of [[-0.15, 0.018], [-0.115, 0.018], [-0.07, 0.008]]) part(new THREE.CapsuleGeometry(0.0026, w, 4, 10).rotateX(Math.PI / 2), well, -W / 2 + 0.0006, 0.0135, z);

  /* keyboard */
  const kw = 0.556;
  const u = kw / 14.5;
  const kz = -0.186;
  const rowH = (r: number) => (r === 0 ? 0.021 : 0.0375);
  const kh = ROWS.reduce((n, _r, i) => n + rowH(i), 0);
  part(flatUp(sheet(kw + 0.012, kh + 0.012, 0.009)), well, 0, Y + 0.0003, kz + kh / 2);
  const keys: THREE.BufferGeometry[] = [];
  /* Most keys are the same size, so each size is shaped once and copied. */
  const caps = new Map<string, THREE.BufferGeometry>();
  const cap = (w: number, d: number) => {
    const k = `${w.toFixed(4)} ${d.toFixed(4)}`;
    if (!caps.has(k)) caps.set(k, new RoundedBoxGeometry(w, 0.006, d, 2, 0.0024));
    return caps.get(k)!.clone();
  };
  const [lc, lg] = canvas(2048, Math.round((2048 * kh) / kw));
  const px = 2048 / kw;
  lg.fillStyle = '#ffffff';
  lg.textAlign = 'center';
  lg.textBaseline = 'middle';
  let z = kz;
  ROWS.forEach((row, r) => {
    let x = -kw / 2;
    const d = rowH(r);
    row.forEach(([units, label]) => {
      const w = units * u;
      keys.push(cap(w - 0.0046, d - 0.0046).translate(x + w / 2, 0, z + d / 2));
      const word = label.length > 1 && r > 0;
      lg.font = `500 ${r === 0 ? 26 : word ? 30 : 52}px Archivo, sans-serif`;
      lg.fillText(label, (x + w / 2 + kw / 2) * px, (z + d / 2 - kz) * px + 2);
      x += w;
    });
    z += d;
  });
  part(mergeGeometries(keys), plastic, 0, Y + 0.0022, 0);
  const legend = new THREE.MeshBasicMaterial({ alphaMap: texture(lc), color: '#d9dcec', transparent: true, depthWrite: false });
  (legend.alphaMap as THREE.Texture).colorSpace = THREE.NoColorSpace;
  legend.map = null;
  /* white letters on an empty canvas: the letters themselves are the mask */
  part(new THREE.PlaneGeometry(kw, kh).rotateX(-Math.PI / 2), legend, 0, Y + 0.0056, kz + kh / 2);

  /* speaker holes either side, trackpad below */
  const [sc, sg] = canvas(64, 512);
  sg.fillStyle = '#ffffff';
  for (let yy = 0; yy < 64; yy++) for (let xx = 0; xx < 8; xx++) { sg.beginPath(); sg.arc(4 + xx * 8, 4 + yy * 8, 1.9, 0, 7); sg.fill(); }
  const holes = new THREE.MeshBasicMaterial({ alphaMap: texture(sc), color: '#23242e', transparent: true, depthWrite: false });
  (holes.alphaMap as THREE.Texture).colorSpace = THREE.NoColorSpace;
  for (const s of [-1, 1]) part(new THREE.PlaneGeometry(0.026, kh).rotateX(-Math.PI / 2), holes, s * 0.307, Y + 0.0006, kz + kh / 2);
  part(flatUp(sheet(0.254, 0.162, 0.011)), well, 0, Y + 0.0003, 0.131);
  part(flatUp(sheet(0.2515, 0.1595, 0.01)), darker, 0, Y + 0.0006, 0.131);

  /* hinge and lid */
  part(new THREE.CylinderGeometry(0.0062, 0.0062, W - 0.13, 20).rotateZ(Math.PI / 2), well, 0, Y + 0.002, -D / 2 + 0.008);
  const lid = new THREE.Group();
  lid.position.set(0, Y + 0.0045, -D / 2 + 0.008);
  group.add(lid);
  part(slab(W, LID, 0.0085, 0.024, 0.0026), metal, 0, LID / 2, -0.0088, lid, true);
  part(sheet(W - 0.007, LID - 0.007, 0.021), glass, 0, LID / 2, 0.0002, lid);
  part(new THREE.CircleGeometry(0.0021, 20), real({ color: '#1b2350', roughness: 0.05, clearcoat: 1 }), 0, LID - 0.0085, 0.0006, lid);
  const words = laptopArt();
  const page = new THREE.MeshBasicMaterial({ color: '#000000', fog: false });
  const screen = part(sheet(SCREEN.w, SCREEN.h, 0.007), page, 0, LID / 2 - 0.001, 0.0008, lid);
  /* the mark on the back, turned to face whoever is about to open it */
  const [mc, mg] = canvas(256, 256);
  mg.fillStyle = '#ffffff';
  mg.font = '800 210px Archivo, sans-serif';
  mg.textAlign = 'center';
  mg.textBaseline = 'middle';
  mg.fillText('A', 128, 138);
  const cut = texture(mc);
  polish.alphaMap = cut;
  polish.alphaTest = 0.5;
  part(new THREE.PlaneGeometry(0.085, 0.085).rotateX(Math.PI), polish, 0, LID / 2, -0.0091, lid);

  const paper = new THREE.Color(PAPER);
  let live: { g: CanvasRenderingContext2D; map: THREE.Texture } | null = null;
  const made = {
    group, face: screen,
    /** Draws the page straight onto the screen, in the same 1600 by 1000 measure as the real text. */
    show(draw: (g: CanvasRenderingContext2D) => void) {
      if (!live) {
        const [c, g] = canvas(1024, 640);
        live = { g, map: texture(c) };
        page.map = live.map;
        page.needsUpdate = true;
      }
      const { g } = live;
      g.setTransform(0.64, 0, 0, 0.64, 0, 0);
      const back = g.createLinearGradient(0, 0, 0, 1000);
      back.addColorStop(0, '#181a2e');
      back.addColorStop(1, '#2a2d50');
      g.fillStyle = back;
      g.fillRect(0, 0, 1600, 1000);
      draw(g);
      live.map.needsUpdate = true;
    },
    /** 0 is shut, 1 is open. The screen wakes near the end, and stays empty until the real text has been animated over it. */
    setLid(v: number, typed: boolean) {
      if (!live && typed !== !!page.map) { page.map = typed ? words : null; page.needsUpdate = true; }
      lid.rotation.x = THREE.MathUtils.lerp(Math.PI / 2, -0.26, v);
      const on = THREE.MathUtils.smoothstep(v, 0.5, 0.8);
      if (typed || live) page.color.setScalar(on);
      else page.color.copy(paper).multiplyScalar(on);
    },
  };
  made.setLid(1, false);
  return made;
}
