/** The little motorboat that takes the cat home. It points along +x and floats at y = 0. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { canvas, texture } from './art';

type Flat = (color: string, roughness?: number, metalness?: number) => THREE.MeshStandardMaterial;
const L = 1.75;

export function makeBoat(flat: Flat, wood: THREE.MeshStandardMaterial) {
  const group = new THREE.Group();
  /** Everything that rocks; the foam stays flat on the water. */
  const body = new THREE.Group();
  body.rotation.order = 'YZX';
  group.add(body);
  const batches = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const put = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => {
    const p = (g.index ? g.toNonIndexed() : g).translate(x, y, z);
    for (const k of Object.keys(p.attributes)) if (!['position', 'normal', 'uv'].includes(k)) p.deleteAttribute(k);
    batches.set(m, [...(batches.get(m) ?? []), p]);
  };
  const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, r = 0.02) => put(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1)), m, x, y, z);

  const cream = flat('#fff6e8', 0.4);
  const coral = flat('#ea4530', 0.45);
  const navy = flat('#2b3a86', 0.45);
  const seat = flat('#ffd24a', 0.75);
  const dark = flat('#262138', 0.6);
  const chrome = flat('#e6e4f0', 0.25, 0.7);
  const deck = wood.clone();
  deck.color.set('#f0bd86');
  const glass = new THREE.MeshStandardMaterial({ color: '#a9dcff', transparent: true, opacity: 0.35, roughness: 0.05, side: THREE.DoubleSide, depthWrite: false });

  /* The hull: ribs from stern to bow, joined by strips. */
  const half = (t: number) => 0.72 * Math.pow(1 - Math.pow(Math.max(0, (t - 0.35) / 0.65), 2.3), 0.75) + 0.012;
  const rail = (t: number) => 0.46 + 0.26 * t * t;
  const keel = (t: number) => -0.24 + 0.62 * Math.pow(Math.max(0, (t - 0.55) / 0.45), 2.2);
  const xAt = (t: number, up: number) => -L + 2 * L * t + 0.22 * t * t * up;
  const N = 30;
  const strip = (at: (t: number, side: number) => number[], a: (t: number, side: number) => number[], m: THREE.Material) => {
    for (const s of [-1, 1]) {
      const v: number[] = [];
      const uv: number[] = [];
      for (let i = 0; i < N; i++) {
        const [t, u] = [i / N, (i + 1) / N];
        const q = [at(t, s), at(u, s), a(u, s), at(t, s), a(u, s), a(t, s)];
        if (s < 0) q.reverse();
        q.forEach((p) => { v.push(...p); uv.push(p[0], p[1]); });
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.computeVertexNormals();
      put(g, m);
    }
  };
  const line = (up: number, wide: number) => (t: number, s: number) => [xAt(t, up), THREE.MathUtils.lerp(keel(t), rail(t), up), s * half(t) * wide];
  for (const m of [coral, cream, navy]) m.side = THREE.DoubleSide;
  strip(line(0.42, 0.86), line(0, 0), coral);
  strip(line(0.74, 0.96), line(0.42, 0.86), cream);
  strip(line(0.86, 0.985), line(0.74, 0.96), navy);
  strip(line(1, 1), line(0.86, 0.985), cream);
  /* gunwale, inside walls, floor and front deck */
  strip((t, s) => [xAt(t, 1), rail(t) + 0.012, s * Math.max(0, half(t) - 0.09)], (t, s) => [xAt(t, 1), rail(t) + 0.012, s * half(t)], deck);
  strip((t, s) => [xAt(t, 0.4), 0.13, s * Math.max(0, half(t) - 0.12)], (t, s) => [xAt(t, 1), rail(t) + 0.01, s * Math.max(0, half(t) - 0.09)], cream);
  strip((t) => [xAt(t, 0.4), 0.13, 0], (t, s) => [xAt(t, 0.4), 0.13, s * Math.max(0, half(t) - 0.12)], deck);
  {
    const v: number[] = [];
    for (let i = 0; i < 14; i++) {
      const [t, u] = [0.62 + (i / 14) * 0.38, 0.62 + ((i + 1) / 14) * 0.38];
      const p = (k: number, s: number) => [xAt(k, 1), rail(k) + 0.016 + 0.04 * (1 - Math.abs(s)), s * half(k)];
      for (const s of [-1, 1]) { const q = [p(t, 0), p(u, 0), p(u, s), p(t, 0), p(u, s), p(t, s)]; if (s > 0) q.reverse(); q.forEach((w) => v.push(...w)); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(v.filter((_k, i) => i % 3 !== 1), 2));
    g.computeVertexNormals();
    const top = deck.clone();
    top.side = THREE.DoubleSide;
    put(g, top);
  }
  box(0.06, 0.62, 1.36, cream, -L + 0.02, 0.14, 0);

  /* windscreen, wheel, seats */
  for (const s of [-1, 0, 1]) {
    const g = new THREE.PlaneGeometry(s ? 0.42 : 0.62, 0.36).rotateY(Math.PI / 2).rotateZ(0.5);
    if (s) g.rotateY(-s * 0.75);
    put(g, glass, 0.52 - Math.abs(s) * 0.13, 0.8, s * 0.45);
  }
  put(new THREE.TorusGeometry(0.62, 0.018, 8, 26, Math.PI).rotateX(-Math.PI / 2).rotateY(-Math.PI / 2).scale(0.55, 1, 1), chrome, 0.26, 0.96, 0);
  put(new THREE.TorusGeometry(0.13, 0.018, 8, 22).rotateY(Math.PI / 2).rotateZ(0.5), dark, 0.3, 0.68, 0);
  put(new THREE.CylinderGeometry(0.02, 0.02, 0.24, 8).rotateZ(1.1), dark, 0.4, 0.63, 0);
  box(0.5, 0.3, 0.9, cream, -0.28, 0.28, 0, 0.05);
  box(0.48, 0.09, 0.86, seat, -0.28, 0.46, 0, 0.04);
  box(0.09, 0.34, 0.86, seat, -0.54, 0.62, 0, 0.04);
  box(0.36, 0.3, 1.1, cream, -1.25, 0.28, 0, 0.05);
  box(0.34, 0.08, 1.06, seat, -1.25, 0.46, 0, 0.04);

  /* outboard motor */
  box(0.34, 0.36, 0.3, coral, -L - 0.24, 0.72, 0, 0.09);
  box(0.36, 0.05, 0.31, cream, -L - 0.24, 0.68, 0);
  box(0.14, 0.75, 0.14, dark, -L - 0.2, 0.2, 0, 0.04);
  box(0.12, 0.16, 0.2, chrome, -L - 0.05, 0.42, 0);
  box(0.4, 0.04, 0.05, dark, -L + 0.08, 0.72, 0);

  /* life ring on the front deck, lamp and a flag at the stern */
  for (let i = 0; i < 8; i++) put(new THREE.TorusGeometry(0.17, 0.05, 10, 8, Math.PI / 4).rotateZ((i * Math.PI) / 4).rotateX(-Math.PI / 2).rotateZ(0.1), i % 2 ? coral : cream, 1.05, 0.73, 0);
  put(new THREE.CylinderGeometry(0.012, 0.012, 0.9, 8), chrome, -L + 0.12, 0.86, 0.55);
  const lamp = new THREE.MeshStandardMaterial({ color: '#fff3cf', emissive: '#ffe6a8', emissiveIntensity: 1.6 });
  put(new THREE.SphereGeometry(0.05, 14, 10), lamp, 1.72, 0.79, 0);
  batches.forEach((list, m) => { const o = new THREE.Mesh(mergeGeometries(list), m); o.castShadow = o.receiveShadow = true; body.add(o); });

  const print = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => { const [c, g] = canvas(w, h); draw(g); return texture(c); };
  /* the flag: a paw */
  const cloth = new THREE.PlaneGeometry(0.44, 0.28, 10, 1).translate(-0.22, 0, 0);
  const flag = new THREE.Mesh(cloth, new THREE.MeshStandardMaterial({
    side: THREE.DoubleSide, roughness: 0.9, map: print(352, 224, (g) => {
      g.fillStyle = '#ffd24a'; g.fillRect(0, 0, 352, 224); g.fillStyle = '#2b1f5a';
      g.beginPath(); g.ellipse(176, 142, 44, 36, 0, 0, 7); g.fill();
      for (const [x, y] of [[112, 100], [152, 64], [200, 64], [240, 100]]) { g.beginPath(); g.ellipse(x, y, 17, 22, (x - 176) * 0.006, 0, 7); g.fill(); }
    }),
  }));
  flag.position.set(-L + 0.12, 1.16, 0.55);
  body.add(flag);
  /* the name along both sides, following the hull */
  const mark = print(1024, 200, (g) => { g.fillStyle = '#2b3a86'; g.font = '116px "Dela Gothic One"'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('AfterByte', 512, 104); });
  const decal = new THREE.MeshStandardMaterial({ map: mark, transparent: true, roughness: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  for (const s of [-1, 1]) {
    const g = new THREE.PlaneGeometry(1.3, 0.254, 16, 1);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) * s - 0.75;
      const t = (x + L) / (2 * L);
      const up = p.getY(i) > 0 ? 0.77 : 0.39;
      const q = line(up, THREE.MathUtils.lerp(0.86, 0.96, (up - 0.42) / 0.32) + 0.012)(t, s);
      p.setXYZ(i, x, q[1], q[2]);
    }
    g.computeVertexNormals();
    body.add(new THREE.Mesh(g, decal));
  }

  const driver = new THREE.Object3D();
  driver.position.set(-0.52, 0.78, 0);
  body.add(driver);

  /* Foam: two lines spreading from the bow and churned water behind the motor. */
  const foam = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, power: { value: 0 }, tone: { value: new THREE.Color('#fff2ea') } },
    vertexShader: 'varying vec2 p; void main(){ p = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float t, power; uniform vec3 tone; varying vec2 p;
      float h(vec2 p){ uvec2 q = uvec2(ivec2(p)) * uvec2(1597334673U, 3812015801U); return float((q.x ^ q.y) * 1597334673U) / 4294967295.; }
      float n(vec2 q){ vec2 i = floor(q), f = fract(q); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main(){
        float back = 1.5 - p.x; float reach = 3. + 19. * power; float fade = 1. - smoothstep(reach * .35, reach, back);
        float w = n(vec2(p.x * 1.3 + t * 7., p.y * 3.)) * .6 + n(vec2(p.x * 3.1 + t * 11., p.y * 6.)) * .4;
        float arm = abs(abs(p.y) - (.18 + back * .3)); float wide = .08 + back * .05;
        float v = smoothstep(wide, wide * .3, arm + (w - .5) * wide * 1.4) * step(0., back);
        float tail = step(3.1, back) * smoothstep(.42 + back * .06, .2, abs(p.y) + (w - .5) * .7) * smoothstep(.36, .5, w + .25 * (1. - back / reach));
        float a = max(v, tail) * fade * smoothstep(.02, .3, power); if (a < .02) discard;
        gl_FragColor = vec4(tone, a * .92);
      }`,
  });
  const wake = new THREE.Mesh(new THREE.PlaneGeometry(26, 16).rotateX(-Math.PI / 2).translate(-10, 0.05, 0), foam);
  wake.renderOrder = 2;
  group.add(wake);
  group.visible = false;

  const pos = cloth.attributes.position;
  return {
    group, driver,
    /** `speed` from 0 to 1 lifts the bow and draws the foam; `dip` pushes the boat down when someone lands in it. */
    update(time: number, speed: number, turn: number, dip: number) {
      body.position.y = Math.sin(time * 2.1) * 0.035 + speed * 0.08 + Math.sin(time * 13) * 0.02 * speed - dip * 0.14;
      body.rotation.z = Math.sin(time * 1.7 + 1) * 0.02 + speed * 0.12;
      body.rotation.x = Math.sin(time * 1.3) * 0.035 + turn;
      foam.uniforms.t.value = time % 1000;
      foam.uniforms.power.value = speed;
      for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin(pos.getX(i) * 13 + time * (5 + speed * 12)) * 0.05 * Math.min(1, -pos.getX(i) * 6));
      pos.needsUpdate = true;
    },
  };
}
