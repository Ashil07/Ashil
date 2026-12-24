/** The little van at the end of the street. It points along +x and its origin is on the ground under its middle. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { boardArt, canvas, texture } from './art';

type Kit = {
  flat: (color: string, roughness?: number, metalness?: number) => THREE.MeshStandardMaterial;
  glow: (color: string, w: number, h: number, opacity: number, x: number, y: number, z: number, rx?: number, parent?: THREE.Object3D, track?: boolean) => THREE.Mesh;
};
const W = 1.48;
const BELT = 0.95;
const R = 0.3;
const AXLES = [-1.02, 1.08];

export function makeVan({ flat, glow }: Kit) {
  const group = new THREE.Group();
  group.rotation.order = 'YZX';
  const batches = new Map<THREE.Object3D, Map<THREE.Material, THREE.BufferGeometry[]>>();
  const put = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, parent: THREE.Object3D = group) => {
    const p = (g.index ? g.toNonIndexed() : g).translate(x, y, z);
    const b = batches.get(parent) ?? new Map<THREE.Material, THREE.BufferGeometry[]>();
    batches.set(parent, b);
    b.set(m, [...(b.get(m) ?? []), p]);
  };
  const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, r = 0.02, parent: THREE.Object3D = group) => put(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1)), m, x, y, z, parent);

  const mint = flat('#5fc9b4', 0.4);
  const cream = flat('#fff3e0', 0.45);
  const chrome = flat('#e6e4f0', 0.25, 0.7);
  const rubber = flat('#262138', 0.85);
  const lining = flat('#8a5a4a', 0.9);
  const seat = flat('#e2503f', 0.8);
  const glass = new THREE.MeshStandardMaterial({ color: '#a9dcff', transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0.1, side: THREE.DoubleSide, depthWrite: false });
  const lamp = new THREE.MeshStandardMaterial({ color: '#fff3cf', emissive: '#ffe6a8', emissiveIntensity: 1.6 });
  const tail = new THREE.MeshStandardMaterial({ color: '#ff4a3c', emissive: '#ff2a1c', emissiveIntensity: 0.9 });
  const amber = flat('#ffa93c', 0.4);

  const path = (pts: number[][]) => { const s = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath(); return s; };
  const hole = (s: THREE.Shape, pts: number[][]) => { s.holes.push(new THREE.Path(pts.map(([x, y]) => new THREE.Vector2(x, y)))); return s; };
  const panel = (s: THREE.Shape, m: THREE.Material, z: number, parent: THREE.Object3D = group) => put(new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2, curveSegments: 18 }), m, 0, 0, z - 0.015, parent);
  const pane = (pts: number[][], z: number, parent: THREE.Object3D = group) => put(new THREE.ShapeGeometry(path(pts)), glass, 0, 0, z, parent);
  const FRONT = [[1.47, 1.04], [1.14, 1.62], [0.54, 1.62], [0.54, 1.04]];
  const BACK = [[-0.68, 1.04], [-0.68, 1.62], [-1.5, 1.62], [-1.55, 1.04]];
  const MID = [[0.32, 1.04], [0.32, 1.6], [-0.46, 1.6], [-0.46, 1.04]];

  /* sides: the lower half in colour, the upper half cream, with holes for windows, wheels and the sliding door */
  for (const s of [-1, 1]) {
    const z = s * (W / 2);
    const low = new THREE.Shape();
    low.moveTo(-1.66, 0.3);
    for (const a of AXLES) { low.lineTo(a - 0.35, 0.3); low.absarc(a, 0.3, 0.35, Math.PI, 0, true); }
    ([[1.66, 0.3], [1.69, 0.6], [1.65, BELT], ...(s > 0 ? [[0.42, BELT], [0.42, 0.36], [-0.56, 0.36], [-0.56, BELT]] : []), [-1.68, BELT]]).forEach(([x, y]) => low.lineTo(x, y));
    low.closePath();
    panel(low, mint, z);
    const up = path([[1.65, BELT], [1.21, 1.7], [1.1, 1.79], [0.9, 1.82], [-1.46, 1.83], [-1.6, 1.79], [-1.66, 1.68], [-1.68, BELT], ...(s > 0 ? [[-0.56, BELT], [-0.56, 1.68], [0.42, 1.68], [0.42, BELT]] : [])]);
    hole(up, FRONT);
    hole(up, BACK);
    if (s < 0) hole(up, MID);
    panel(up, cream, z);
    pane(FRONT, z);
    pane(BACK, z);
    if (s < 0) pane(MID, z);
    if (s < 0) box(3.3, 0.035, 0.02, chrome, -0.01, BELT, z - 0.02);
    else { box(1.1, 0.035, 0.02, chrome, -1.13, BELT, z + 0.02); box(1.2, 0.035, 0.02, chrome, 1.04, BELT, z + 0.02); }
    box(0.1, 0.03, 0.03, chrome, 0.62, 0.86, z + s * 0.02);
    box(0.05, 0.16, 0.12, rubber, 1.36, 1.12, z + s * 0.12);
    box(0.02, 0.02, 0.12, rubber, 1.38, 1.05, z + s * 0.05);
    for (const a of AXLES) put(new THREE.TorusGeometry(0.36, 0.022, 6, 24, Math.PI), cream, a, 0.3, z + s * 0.015);
    box(0.95, 0.03, 0.02, chrome, -1.12, 1.0, z + s * 0.035);
  }

  /* the skin across the van: front, windscreen frame, roof, back */
  const across = (a: number[], b: number[], m: THREE.Material, w = W, z = 0, t = 0.04) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    put(new THREE.BoxGeometry(len + 0.015, t, w).rotateZ(Math.atan2(b[1] - a[1], b[0] - a[0])), m, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z);
  };
  across([1.66, 0.3], [1.69, 0.6], mint);
  across([1.69, 0.6], [1.65, BELT], mint);
  for (const z of [-1, 1]) across([1.65, BELT], [1.21, 1.7], cream, 0.09, z * (W / 2 - 0.04));
  across([1.65, BELT], [1.6, 1.035], cream);
  across([1.25, 1.63], [1.1, 1.79], cream);
  across([1.6, 1.035], [1.25, 1.63], glass, W - 0.16, 0, 0.012);
  across([1.1, 1.79], [0.9, 1.82], cream);
  across([0.9, 1.82], [-1.46, 1.83], cream);
  across([-1.46, 1.83], [-1.6, 1.79], cream);
  across([-1.6, 1.79], [-1.66, 1.66], cream);
  across([-1.66, 1.06], [-1.68, BELT], cream);
  for (const z of [-1, 1]) across([-1.66, 1.68], [-1.68, BELT], cream, 0.16, z * (W / 2 - 0.08));
  across([-1.66, 1.66], [-1.67, 1.06], glass, W - 0.3, 0, 0.012);
  across([-1.68, BELT], [-1.66, 0.3], mint);

  /* bumpers, lamps, badge, plates */
  box(0.12, 0.14, W + 0.08, cream, 1.72, 0.36, 0, 0.05);
  box(0.12, 0.14, W + 0.08, cream, -1.71, 0.36, 0, 0.05);
  const round = (r: number, d: number) => new THREE.CylinderGeometry(r, r, d, 26).rotateZ(Math.PI / 2);
  for (const s of [-1, 1]) {
    put(round(0.125, 0.05), chrome, 1.69, 0.72, s * 0.53);
    put(round(0.1, 0.07), lamp, 1.69, 0.72, s * 0.53);
    put(round(0.035, 0.05), amber, 1.7, 0.53, s * 0.6);
    box(0.04, 0.22, 0.1, tail, -1.7, 0.72, s * 0.62, 0.015);
    box(0.04, 0.07, 0.1, amber, -1.7, 0.57, s * 0.62, 0.015);
    glow('#ffe6a8', 0.8, 0.8, 0.5, 1.78, 0.72, s * 0.53, 0, group, false).rotation.y = Math.PI / 2;
    glow('#ff3a2a', 0.55, 0.55, 0.45, -1.76, 0.7, s * 0.62, 0, group, false).rotation.y = -Math.PI / 2;
  }
  put(round(0.09, 0.03), cream, 1.7, 0.78, 0);
  box(0.02, 0.05, 0.62, chrome, 1.705, 0.6, 0);
  const plate = new THREE.MeshStandardMaterial({ map: boardArt(['ASHIL 07'], '#fff9e8', '#1f7a4c', 512, 210, 74), roughness: 0.6 });
  for (const s of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.15), plate);
    p.position.set(s > 0 ? 1.785 : -1.775, 0.38, 0);
    p.rotation.y = (s * Math.PI) / 2;
    group.add(p);
  }

  /* inside: floor, two rows of seats, a wheel and a dashboard */
  box(3.1, 0.05, W - 0.06, lining, 0, 0.35, 0);
  box(2.5, 0.03, W - 0.08, flat('#f3dcc0', 0.9), -0.2, 1.79, 0);
  box(0.24, 0.24, W - 0.1, lining, 1.42, 0.92, 0, 0.06);
  for (const z of [-0.36, 0.36]) {
    box(0.5, 0.2, 0.58, seat, 0.72, 0.66, z, 0.07);
    box(0.14, 0.62, 0.56, seat, 0.44, 1.0, z, 0.06);
  }
  box(0.5, 0.2, W - 0.2, seat, -0.72, 0.62, 0, 0.07);
  box(0.14, 0.66, W - 0.2, seat, -1.0, 0.96, 0, 0.06);
  box(0.28, 0.14, 0.32, flat('#ffd24a', 0.9), 0.74, 0.83, 0.34, 0.05);
  put(new THREE.TorusGeometry(0.17, 0.018, 8, 28).rotateY(Math.PI / 2).rotateZ(0.5), rubber, 1.16, 1.08, 0.34);
  glow('#ffd9a0', 2.2, 1.5, 0.28, -0.1, 1.2, 0.2, 0, group, false);

  /* roof rack with luggage and a surfboard */
  for (const s of [-1, 1]) {
    box(1.9, 0.03, 0.03, chrome, -0.35, 1.95, s * 0.55);
    for (const x of [-1.2, -0.35, 0.5]) box(0.03, 0.12, 0.03, chrome, x, 1.9, s * 0.55);
  }
  for (const x of [-1.2, -0.65, -0.1, 0.5]) box(0.03, 0.03, 1.1, chrome, x, 1.95, 0);
  box(0.62, 0.24, 0.44, flat('#8a4a22', 0.7), -0.85, 2.09, 0.24, 0.04);
  for (const x of [-1.02, -0.68]) box(0.05, 0.255, 0.455, flat('#ffd24a', 0.6), x, 2.09, 0.24, 0.02);
  put(new THREE.CylinderGeometry(0.13, 0.13, 0.95, 20).rotateX(Math.PI / 2), flat('#3f6ae0', 0.9), -0.3, 2.1, 0.02);
  for (const z of [-0.3, 0.34]) put(new THREE.CylinderGeometry(0.135, 0.135, 0.05, 20).rotateX(Math.PI / 2), cream, -0.3, 2.1, z);
  const board = new THREE.Shape();
  board.moveTo(-1.0, 0);
  board.bezierCurveTo(-0.9, 0.26, 0.5, 0.3, 1.05, 0);
  board.bezierCurveTo(0.5, -0.3, -0.9, -0.26, -1.0, 0);
  put(new THREE.ExtrudeGeometry(board, { depth: 0.03, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2, curveSegments: 20 }).rotateX(-Math.PI / 2), flat('#ff7f9c', 0.35), 0.05, 1.99, -0.32);

  /* the sliding door */
  const door = new THREE.Group();
  group.add(door);
  const D = W / 2 + 0.012;
  panel(path([[-0.555, 0.37], [0.415, 0.37], [0.415, BELT], [-0.555, BELT]]), mint, D, door);
  panel(hole(path([[-0.555, BELT], [0.415, BELT], [0.415, 1.675], [-0.555, 1.675]]), MID), cream, D, door);
  pane(MID, D, door);
  box(0.97, 0.035, 0.02, chrome, -0.07, BELT, D + 0.02, 0.008, door);
  box(0.03, 0.12, 0.03, chrome, 0.33, 0.84, D + 0.025, 0.01, door);
  const [c, g] = canvas(1024, 420);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#fff3e0';
  g.font = '146px "Dela Gothic One"';
  g.fillText('AfterByte', 512, 170);
  g.font = '92px "Dela Gothic One"';
  g.fillText('アフターバイト', 512, 330);
  const name = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.353), new THREE.MeshStandardMaterial({ map: texture(c), transparent: true, roughness: 0.5, depthWrite: false }));
  name.position.set(-0.09, 0.62, D + 0.03);
  door.add(name);

  /* wheels */
  const wheels = AXLES.flatMap((x) => [-1, 1].map((s) => {
    const w = new THREE.Group();
    w.position.set(x, R, s * (W / 2 - 0.1));
    const disc = (r: number, d: number, m: THREE.Material, z = 0) => put(new THREE.CylinderGeometry(r, r, d, 28).rotateX(Math.PI / 2), m, 0, 0, z, w);
    disc(R, 0.17, rubber);
    disc(0.2, 0.18, cream, s * 0.004);
    disc(0.07, 0.2, chrome, s * 0.006);
    for (let i = 0; i < 6; i++) put(new THREE.CylinderGeometry(0.026, 0.026, 0.186, 10).rotateX(Math.PI / 2), rubber, Math.cos(i * 1.047) * 0.135, Math.sin(i * 1.047) * 0.135, s * 0.004, w);
    group.add(w);
    return w;
  }));

  batches.forEach((b, parent) => b.forEach((list, m) => {
    const o = new THREE.Mesh(mergeGeometries(list.map((q) => { for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k); return q; })), m);
    o.castShadow = m !== glass;
    o.receiveShadow = true;
    if (m === glass) o.renderOrder = 2;
    parent.add(o);
  }));

  /** Where the driver sits. She is a cat. */
  const driver = new THREE.Object3D();
  driver.position.set(0.76, 0.9, 0.36);
  group.add(driver);
  return {
    group, driver,
    /** 0 is shut, 1 is open: out a little, then back along the side. */
    setDoor(v: number) { door.position.set(-0.98 * THREE.MathUtils.smoothstep(v, 0.12, 1), 0, 0.075 * THREE.MathUtils.smoothstep(v, 0, 0.2)); },
    /** Turns the wheels for a distance driven, in metres. */
    roll(metres: number) { wheels.forEach((w) => (w.rotation.z = -metres / R)); },
  };
}
