/** Ashil's room: upstairs, across the road from the shops, with a window over the street and a shelf of manga. */
import * as THREE from 'three';
import { boardArt, coverArt, monitorArt, posterArt, spineArt, tatamiArt, texture, canvas, seeded } from './art';
import { series } from './content';
import { makeLaptop } from './laptop';
import { merge, pool } from './merge';

export const ROOM = { floor: 3.3, left: -6.2, right: -0.2, front: 11.5, back: 16.9, window: { x: -2.2, w: 2.9, low: 0.78, high: 2.3 }, shelfZ: 15.1 };
type Mat = THREE.MeshStandardMaterial;
type Kit = {
  inner: Mat; wood: Mat;
  tint: (m: Mat, color: string) => Mat;
  flat: (color: string, roughness?: number, metalness?: number) => Mat;
  boxGeo: (w: number, h: number, d: number) => THREE.BufferGeometry;
  glow: (color: string, w: number, h: number, o: number, x: number, y: number, z: number, rx?: number, parent?: THREE.Object3D, track?: boolean) => THREE.Mesh;
  stool: () => THREE.Group;
  /** A phone: join more, for fewer things to draw. */
  small: boolean;
};
type Book = { id: string; mesh: THREE.Mesh; home: THREE.Vector3; out: number; vol: number; kanji: string; color: string; name: string };

export function makeRoom({ inner, wood, tint, flat, boxGeo, glow, stool, small }: Kit) {
  const group = new THREE.Group();
  const { floor: F, left: L, right: R, front: Z0, back: Z1, window: win } = ROOM;
  const W = R - L;
  const D = Z1 - Z0;
  const cx = (L + R) / 2;
  const cz = (Z0 + Z1) / 2;
  const batches = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const put = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => {
    const p = (g.index ? g.toNonIndexed() : g).translate(x, y, z);
    batches.set(m, [...(batches.get(m) ?? []), p]);
  };
  const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number) => put(boxGeo(w, h, d), m, x, F + y, z);
  const glowing = (color: string, power: number, map: THREE.Texture | null = null) => new THREE.MeshStandardMaterial({ color: map ? '#222' : color, map, emissive: color, emissiveMap: map, emissiveIntensity: power, roughness: 0.4 });

  const wall = tint(inner, '#7fa3b8');
  const beam = tint(wood, '#7d6255');
  const pine = tint(wood, '#d8b088');
  const pale = flat('#efeaf6', 0.7);
  const black = flat('#241f3a', 0.5);
  const tatami = new THREE.MeshStandardMaterial({ map: tatamiArt(), roughness: 0.95 });

  /* shell, with a hole for the window */
  const wl = win.x - win.w / 2;
  const wr = win.x + win.w / 2;
  put(new THREE.PlaneGeometry(W, D).rotateX(-Math.PI / 2), tatami, cx, F, cz);
  box(W, 0.12, D, beam, cx, -0.08, cz);
  box(W, 0.1, D, tint(wood, '#a98a78'), cx, 2.72, cz);
  box(wl - L, 2.7, 0.14, wall, (L + wl) / 2, 1.35, Z0);
  box(R - wr, 2.7, 0.14, wall, (R + wr) / 2, 1.35, Z0);
  box(win.w, win.low, 0.14, wall, win.x, win.low / 2, Z0);
  box(win.w, 2.7 - win.high, 0.14, wall, win.x, (2.7 + win.high) / 2, Z0);
  box(0.14, 2.7, D, wall, L, 1.35, cz);
  box(0.14, 2.7, D, wall, R, 1.35, cz);
  box(W, 2.7, 0.14, wall, cx, 1.35, Z1);
  for (const x of [L + 0.1, R - 0.1]) box(0.12, 2.7, 0.06, beam, x, 1.35, Z0 + 0.09);
  box(W, 0.1, 0.06, beam, cx, 2.45, Z0 + 0.09);
  box(0.06, 0.1, D, beam, R - 0.09, 2.45, cz);
  box(W, 0.09, 0.04, beam, cx, 0.05, Z0 + 0.08);
  box(0.04, 0.09, D, beam, R - 0.08, 0.05, cz);
  for (const x of [-4.6, -2.8, -1]) box(0.09, 0.09, D, beam, x, 2.64, cz);

  /* window: a wooden frame with both sashes pushed aside */
  for (const y of [win.low, win.high]) box(win.w + 0.16, 0.08, 0.22, pine, win.x, y, Z0 + 0.02);
  for (const x of [wl, wr]) box(0.08, win.high - win.low, 0.22, pine, x, (win.high + win.low) / 2, Z0 + 0.02);
  const paper = new THREE.MeshStandardMaterial({ color: '#fff1dc', emissive: '#ffb98a', emissiveIntensity: 0.25, roughness: 0.9, side: THREE.DoubleSide });
  for (const s of [-1, 1]) {
    const x = s < 0 ? wl - 0.24 : wr + 0.2;
    const w = 0.5;
    const h = win.high - win.low;
    const y = (win.high + win.low) / 2;
    put(new THREE.PlaneGeometry(w, h), paper, x, F + y, Z0 + 0.11);
    for (const k of [-w / 2, 0, w / 2]) box(0.03, h, 0.03, pine, x + k, y, Z0 + 0.12);
    for (let k = 0; k <= 4; k++) box(w, 0.03, 0.03, pine, x, win.low + (h * k) / 4, Z0 + 0.12);
  }
  /* little bulbs along the top of the window */
  const bulb = glowing('#ffd48a', 2.4);
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    const x = wl - 0.2 + (win.w + 0.4) * t;
    const y = win.high + 0.02 - Math.abs(Math.sin(t * Math.PI * 3)) * 0.16;
    put(new THREE.SphereGeometry(0.024, 10, 8), bulb, x, F + y, Z0 + 0.2);
    if (i % 2 === 0) glow('#ffc070', 0.42, 0.42, 0.4, x, F + y, Z0 + 0.22, 0, group, false);
  }

  /* desk */
  const dx = -2.15;
  const dz = Z0 + 0.52;
  box(2.9, 0.05, 0.74, pine, dx, 0.64, dz);
  for (const s of [-1.38, 1.38]) for (const k of [-0.3, 0.3]) box(0.06, 0.62, 0.06, pine, dx + s, 0.31, dz + k);
  box(0.5, 0.46, 0.6, tint(wood, '#b98e68'), dx + 1.05, 0.38, dz);
  for (const y of [0.27, 0.42, 0.56]) box(0.1, 0.02, 0.03, black, dx + 1.05, y, dz + 0.31);
  /* monitor, keyboard, laptop */
  const desk = 0.665;
  const screen = glowing('#ffffff', 0.85, monitorArt());
  const monitor = new THREE.Group();
  monitor.position.set(-1.35, F + desk, Z0 + 0.42);
  monitor.rotation.y = -0.28;
  const part = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = group) => {
    const o = new THREE.Mesh(g, m);
    o.position.set(x, y, z);
    o.castShadow = o.receiveShadow = true;
    parent.add(o);
    return o;
  };
  part(new THREE.BoxGeometry(1.0, 0.6, 0.04), black, 0, 0.42, 0, monitor);
  part(new THREE.PlaneGeometry(0.95, 0.55), screen, 0, 0.42, 0.022, monitor).castShadow = false;
  part(new THREE.BoxGeometry(0.06, 0.2, 0.04), black, 0, 0.1, -0.02, monitor);
  part(new THREE.BoxGeometry(0.3, 0.015, 0.2), black, 0, 0.01, 0, monitor);
  glow('#7fb4ff', 1.9, 1.3, 0.16, 0, 0.42, 0.05, 0, monitor, false);
  group.add(monitor);
  box(0.46, 0.02, 0.16, pale, -1.55, desk + 0.01, Z0 + 0.74);
  for (let r = 0; r < 3; r++) for (let k = 0; k < 10; k++) box(0.034, 0.012, 0.034, (k + r) % 7 === 0 ? flat('#e2304a') : black, -1.74 + k * 0.042, desk + 0.026, Z0 + 0.7 + r * 0.042);
  const mug = flat('#e2304a', 0.4);
  put(new THREE.CylinderGeometry(0.045, 0.04, 0.1, 20), mug, -3.12, F + desk + 0.05, Z0 + 0.8);
  put(new THREE.TorusGeometry(0.03, 0.009, 8, 16), mug, -3.17, F + desk + 0.05, Z0 + 0.8);
  const laptop = makeLaptop(small);
  laptop.group.position.set(-2.2, F + desk, Z0 + 0.6);
  laptop.group.rotation.y = -0.2;
  group.add(laptop.group);
  /* desk lamp */
  const lampRed = flat('#ffc02e', 0.45);
  const tube = (pts: number[][], r: number, m: THREE.Material) => put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, F + y, z))), 20, r, 8), m, 0, 0, 0);
  put(new THREE.CylinderGeometry(0.09, 0.1, 0.025, 24), lampRed, -3.35, F + desk + 0.012, Z0 + 0.4);
  tube([[-3.35, desk, Z0 + 0.4], [-3.42, desk + 0.3, Z0 + 0.36], [-3.3, desk + 0.5, Z0 + 0.42], [-3.18, desk + 0.5, Z0 + 0.5]], 0.012, lampRed);
  put(new THREE.ConeGeometry(0.12, 0.15, 24, 1, true).rotateZ(0.35), Object.assign(flat('#ffc02e', 0.45), { side: THREE.DoubleSide }), -3.14, F + desk + 0.45, Z0 + 0.5);
  put(new THREE.SphereGeometry(0.04, 12, 10), bulb, -3.12, F + desk + 0.41, Z0 + 0.5);
  glow('#ffc070', 1.1, 1.1, 0.4, -3.12, F + desk + 0.36, Z0 + 0.6, 0, group, false);
  /* stack of manga and a plant on the desk */
  series.forEach((s, i) => box(0.3 - i * 0.012, 0.045, 0.2, flat(s.color, 0.6), -2.9 + (i % 2) * 0.02, desk + 0.024 + i * 0.047, Z0 + 0.62));
  const pot = flat('#fff3e2', 0.6);
  const leaf = flat('#46a86c', 0.8);
  const r = seeded(4);
  put(new THREE.CylinderGeometry(0.07, 0.055, 0.12, 16), pot, -0.86, F + win.low + 0.1, Z0 + 0.06);
  for (let i = 0; i < 9; i++) put(new THREE.SphereGeometry(0.05 + r() * 0.03, 10, 8).scale(1, 1.2, 1), leaf, -0.86 + (r() - 0.5) * 0.16, F + win.low + 0.22 + r() * 0.14, Z0 + 0.06 + (r() - 0.5) * 0.12);
  /* paper lamp hanging from the ceiling */
  const shade = glowing('#ffd9a4', 0.55);
  put(new THREE.SphereGeometry(0.27, 28, 18).scale(0.85, 0.72, 0.85), shade, -1.05, F + 2.28, 14.55);
  put(new THREE.CylinderGeometry(0.006, 0.006, 0.4, 5), black, -1.05, F + 2.6, 14.55);
  const st = stool();
  st.position.set(-2.35, F, Z0 + 1.35);
  group.add(st);
  /* rug and cushion */
  put(new THREE.CylinderGeometry(1.05, 1.05, 0.02, 44), flat('#e2607a', 0.95), -2.4, F + 0.012, Z0 + 1.75);
  put(new THREE.TorusGeometry(0.98, 0.025, 6, 60).rotateX(Math.PI / 2), flat('#fff3e2', 0.95), -2.4, F + 0.02, Z0 + 1.75);

  /* travel poster on the shelf wall: a hint of where the trip ends */
  const poster = part(new THREE.PlaneGeometry(0.78, 1.1), new THREE.MeshStandardMaterial({ map: posterArt(), roughness: 0.7 }), R - 0.075, F + 1.55, 13.68);
  poster.rotation.y = -Math.PI / 2;

  /* ---------- the shelf ---------- */
  const shelf = new THREE.Group();
  shelf.position.set(R - 0.24, F, ROOM.shelfZ);
  shelf.rotation.y = -Math.PI / 2;
  group.add(shelf);
  const SW = 1.9;
  const ROW = 0.47;
  const plank = (w: number, h: number, d: number, x: number, y: number, z: number) => part(boxGeo(w, h, d), pine, x, y, z, shelf);
  for (const s of [-1, 1]) plank(0.05, ROW * 4 + 0.12, 0.34, (s * SW) / 2, (ROW * 4 + 0.12) / 2, 0);
  plank(SW, ROW * 4 + 0.1, 0.02, 0, (ROW * 4 + 0.1) / 2, -0.16);
  for (let i = 0; i <= 4; i++) plank(SW - 0.02, 0.04, 0.34, 0, 0.06 + i * ROW, 0);
  const books: Book[] = [];
  const spines = new THREE.BoxGeometry(0.1, 0.35, 0.25);
  series.forEach((s, row) => {
    const y = 0.08 + (3 - row) * ROW;
    const tag = part(new THREE.PlaneGeometry(0.42, 0.075), new THREE.MeshStandardMaterial({ map: boardArt([s.name], '#fff6e6', '#3a2450', 560, 100, 74), roughness: 0.7 }), -SW / 2 + 0.26, y - 0.02, 0.176, shelf);
    tag.castShadow = false;
    const side = flat(s.color, 0.6);
    const pages = flat('#f4ead8', 0.95);
    s.skills.forEach((k, i) => {
      const spine = new THREE.MeshStandardMaterial({ map: spineArt(k.name, s.kanji, s.color, i + 1), roughness: 0.55 });
      const b = part(spines, [side, side, pages, pages, spine, pages] as unknown as THREE.Material, -SW / 2 + 0.12 + i * 0.106, y + 0.177, 0.02, shelf);
      b.userData.skill = k.name;
      books.push({ id: k.name, mesh: b, home: b.position.clone(), out: 0, vol: i + 1, kanji: s.kanji, color: s.color, name: k.name });
    });
    /* the rest of the row */
    const end = -SW / 2 + 0.12 + s.skills.length * 0.106;
    if (row === 0) {
      const g = new THREE.SphereGeometry(0.13, 26, 18);
      part(g, new THREE.MeshStandardMaterial({ map: globe(), roughness: 0.4 }), end + 0.95, y + 0.17, 0, shelf);
      part(new THREE.CylinderGeometry(0.06, 0.08, 0.04, 20), black, end + 0.95, y + 0.02, 0, shelf);
    } else if (row === 1) {
      part(new THREE.CylinderGeometry(0.08, 0.06, 0.14, 16), pot, end + 1.1, y + 0.07, 0, shelf);
      for (let i = 0; i < 12; i++) part(new THREE.SphereGeometry(0.045 + r() * 0.03, 10, 8), leaf, end + 1.1 + (r() - 0.5) * 0.24, y + 0.18 + r() * 0.12, (r() - 0.5) * 0.16, shelf);
    } else if (row === 2) {
      for (let i = 0; i < 4; i++) part(boxGeo(0.34 - (i % 2) * 0.03, 0.05, 0.24), flat(['#ffd24a', '#7fd0c4', '#ff9db5', '#6f8df0'][i], 0.7), end + 0.95, y + 0.026 + i * 0.051, 0, shelf);
    } else {
      part(new THREE.BoxGeometry(0.5, 0.26, 0.28), tint(wood, '#c79a70'), end + 0.95, y + 0.13, 0, shelf);
      part(new THREE.PlaneGeometry(0.3, 0.12), new THREE.MeshStandardMaterial({ map: boardArt(['努力'], '#fff6e6', '#d8284a', 300, 120, 86) }), end + 0.95, y + 0.14, 0.142, shelf);
    }
    /* filler volumes so the row looks lived in */
    for (let i = 0; i < 5 + ((row * 2) % 3); i++) {
      const h = 0.29 + r() * 0.05;
      const o = part(new THREE.BoxGeometry(0.05 + r() * 0.03, h, 0.22), flat(['#5d5488', '#6f669c', '#4c4674', '#8178ae'][(i + row) % 4], 0.75), end + 0.06 + i * 0.084, y + h / 2, -0.01, shelf);
      if (i === 4 + ((row * 2) % 3)) { o.rotation.z = -0.16; o.position.x += 0.03; }
    }
  });
  function globe() {
    const [c, g] = canvas(256, 128);
    g.fillStyle = '#3f8ff0';
    g.fillRect(0, 0, 256, 128);
    g.fillStyle = '#7fd48a';
    for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse(r() * 256, 30 + r() * 70, 14 + r() * 22, 8 + r() * 14, r() * 3, 0, 7); g.fill(); }
    return texture(c);
  }

  const place = (g: THREE.BufferGeometry, m: THREE.Material) => {
    const o = new THREE.Mesh(g, m);
    o.castShadow = m !== paper && m !== bulb && m !== shade;
    o.receiveShadow = true;
    group.add(o);
  };
  if (small) pool(batches, [paper, bulb, shade]).forEach(({ g, m }) => place(g, m));
  batches.forEach((list, m) => place(merge(list), m));

  let chosen: string | null = null;
  let hover: string | null = null;
  const to = new THREE.Vector3();
  return {
    group, books, face: laptop.face, setLid: laptop.setLid, show: laptop.show,
    choose(id: string | null) {
      chosen = id;
      const b = books.find((k) => k.id === id);
      /* The cover is only painted the first time a volume comes off the shelf. */
      if (b && !b.mesh.userData.cover) {
        const cover = new THREE.MeshBasicMaterial({ map: coverArt(b.name, b.kanji, b.color, b.vol), color: '#c4c4c4', fog: false });
        const m = [...(b.mesh.material as unknown as THREE.Material[])];
        m[1] = cover;
        b.mesh.material = m as unknown as THREE.Material;
        b.mesh.userData.cover = true;
      }
    },
    hover(id: string | null) { hover = id; },
    /** Slides volumes in and out. Returns true while something moves. */
    update(dt: number, time: number, narrow: boolean, still: boolean) {
      let moving = false;
      for (const b of books) {
        const goal = b.id === chosen ? 1 : b.id === hover ? 0.12 : 0;
        const before = b.out;
        b.out = still ? goal : THREE.MathUtils.damp(b.out, goal, goal === 1 ? 4.2 : 6, dt);
        if (Math.abs(b.out - goal) < 0.001) b.out = goal;
        if (before !== b.out) moving = true;
        if (before === b.out && goal !== 1) continue;
        /* first straight out of the row, then around to show the cover */
        const slide = THREE.MathUtils.smoothstep(b.out, 0, 0.45);
        const turn = THREE.MathUtils.smoothstep(b.out, 0.35, 1);
        to.set(narrow ? 0 : -0.42, narrow ? 1.5 : 1.28, 1.35);
        b.mesh.position.set(THREE.MathUtils.lerp(b.home.x, to.x, turn), THREE.MathUtils.lerp(b.home.y, to.y, turn), b.home.z + slide * 0.3 + turn * (to.z - 0.3));
        b.mesh.rotation.set(0, turn * (Math.PI / 2 - 0.18 + (still ? 0 : Math.sin(time * 0.9) * 0.1)), 0);
        b.mesh.scale.setScalar(1 + turn * (narrow ? 0.5 : 0.95));
      }
      return moving;
    },
  };
}
