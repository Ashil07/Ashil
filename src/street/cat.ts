/** The cat from my GitHub profile, built out of little cubes. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const COLORS: Record<string, string> = { O: '#f0883e', S: '#bd561d', W: '#fff4e6', E: '#1f1300', P: '#f778ba' };
const BODY = `
..........O...O.
O.........OO.OO.
O.........OOOOO.
O.........OEOEO.
.O........OOPOO.
.OOOSOOSOOOWWW..
..OOSOOSOOOOO...
..OOOOOOOOOOO...
..OWWWWWWOOOO...`;
const LEGS_A = '..O..O...O..O...\n..W..W...W..W...';
const LEGS_B = '...OO.....OO....\n...WW.....WW....';
const SIT = `
...O.....O......
...OO...OO......
...OOOOOOO......
...OEOOOEO......
...OOOPOOO......
....OWWWO.......
...OOWWWOO..O...
...OOWWWOO...O..
...OOWWWOO...O..
...OOOOOOOOOO...
...WW...WW......`;
const FALL = `
...O.....O....O.
...OO...OO...O..
...OOOOOOO...O..
...OEOOOEO..O...
.WOOOOPOOOOW....
...OOWEWOO......
...OOWWWOO......
...OOWWWOO......
...OOOOOOO......
..OO.....OO.....
..W.......W.....`;
const SLEEP = `
...O.....O......
...OO...OO......
...OOOOOOOSOO...
...OSSOSSOSOOO..
...OOOPOOOSOOOO.
..OOOWWWOOOOOOO.
.OOOOOOOOOOOOOO.`;

const PX = 0.031;

/** How many cubes deep each part is: thin tail and ears, a round body, a wide head. */
function depth(pose: string, x: number, y: number, rows: number): number[] {
  const legs = y >= rows - 2;
  if (pose === 'walk') {
    if (legs) return [-1.5, 1.5];
    if (x <= 1) return [0];
    if (y < 2 && x > 9) return [-1.5, 1.5];
    return x > 9 && y < 6 ? [-2, -1, 0, 1, 2] : [-1.5, -0.5, 0.5, 1.5];
  }
  if (x > 10 && pose !== 'sleep') return [0];
  if (y < 2) return [0.5];
  return pose === 'fall' && legs ? [0] : [-2, -1, 0, 1, 2];
}

function build(pose: string, sprite: string) {
  const rows = sprite.trim().split('\n');
  const cubes: THREE.BufferGeometry[] = [];
  const color = new THREE.Color();
  rows.forEach((row, y) =>
    [...row].forEach((k, x) => {
      if (!COLORS[k]) return;
      const zs = depth(pose, x, y, rows.length);
      zs.forEach((z) => {
        const front = pose === 'walk' ? Math.abs(z) === Math.max(...zs) : z === Math.max(...zs);
        const face = k === 'E' || k === 'P' || (pose !== 'walk' && k === 'W');
        const g = new THREE.BoxGeometry(PX, PX, PX);
        g.translate((x - 7) * PX, (rows.length - 1 - y + 0.5) * PX, z * PX);
        color.set(COLORS[face && !front ? 'O' : k]);
        const c = new Float32Array(72);
        for (let i = 0; i < 24; i++) color.toArray(c, i * 3);
        g.setAttribute('color', new THREE.BufferAttribute(c, 3));
        cubes.push(g);
      });
    }),
  );
  return mergeGeometries(cubes);
}

export type Spot = { x: number; y: number; z: number; ground: string; turn?: number };
type Leap = { from: THREE.Vector3; to: THREE.Vector3; t: number; time: number; lift: number; glide?: boolean };
const ramp = THREE.MathUtils.smoothstep;

export class Cat {
  group = new THREE.Group();
  private poses: Record<string, THREE.Mesh> = {};
  private leap: Leap | null = null;
  private ground = '';
  private idle = 0;
  private goal: Spot | null = null;
  private facing = 1;
  private startle = 0;
  /** Set while she is driving: she stays on this seat, wherever it goes. */
  ride: THREE.Object3D | null = null;
  private seat = new THREE.Vector3();
  /** How long the next jump into a seat takes by parachute, in seconds. 0 is a normal jump. */
  glide = 0;
  /** How far the parachute is open, or null when she isn't holding one. */
  chute: number | null = null;
  /** Where she would be without the swinging, for the camera to follow. */
  readonly path = new THREE.Vector3();
  moving = false;
  /** True once she is sitting in whatever she jumped into. */
  get landed() { return this.ground === 'seat' && !this.leap; }

  constructor(private still: boolean) {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
    const sprites: Record<string, [string, string]> = {
      a: ['walk', `${BODY}\n${LEGS_A}`], b: ['walk', `${BODY}\n${LEGS_B}`],
      sit: ['sit', SIT], fall: ['fall', FALL], sleep: ['sleep', SLEEP],
    };
    for (const [name, [pose, sprite]] of Object.entries(sprites)) {
      const m = new THREE.Mesh(build(pose, sprite), mat);
      m.castShadow = true;
      m.visible = false;
      this.poses[name] = m;
      this.group.add(m);
    }
  }

  private show(name: string) {
    for (const [k, m] of Object.entries(this.poses)) m.visible = k === name;
  }

  goTo(spot: Spot) {
    if (this.goal === spot) return;
    this.goal = spot;
    this.idle = 0;
    if (!this.ground || this.still) {
      this.group.position.set(spot.x, spot.y, spot.z);
      this.ground = spot.ground;
      this.leap = null;
    }
  }

  /** Clicked: a jump on the spot. */
  jump() {
    this.idle = 0;
    if (this.leap) return;
    const p = this.group.position.clone();
    this.leap = { from: p, to: p.clone(), t: 0, time: 0.55, lift: 0.55 };
    this.startle = 1.2;
  }

  wake() {
    this.idle = Math.min(this.idle, 1);
  }

  update(dt: number, time: number, lookX: number) {
    const p = this.group.position;
    const goal = this.goal;
    if (!goal) return;
    this.moving = true;
    this.startle -= dt;
    this.group.rotation.y = this.ride ? 0 : goal.turn ?? 0;
    if (this.ride) {
      const to = this.ride.getWorldPosition(this.seat);
      if (this.ground !== 'seat') {
        this.ground = 'seat';
        const far = p.distanceTo(to);
        this.leap = this.glide && !this.still ? { from: p.clone(), to: to.clone(), t: 0, time: this.glide, lift: 1.1, glide: true } : far < 26 && !this.still ? { from: p.clone(), to: to.clone(), t: 0, time: far < 7 ? 0.75 : 1.5, lift: far < 7 ? 0.45 : 3 } : null;
        this.facing = 1;
      }
      if (!this.leap) {
        this.chute = null;
        this.path.copy(to);
        p.copy(to);
        this.idle = 0;
        this.group.rotation.z = 0;
        this.group.scale.set(1, 1, 1);
        this.show('sit');
        return;
      }
    }
    if (!this.leap && !this.ride && this.ground !== goal.ground) {
      const to = new THREE.Vector3(goal.x, goal.y, goal.z);
      /* After a jump down the menu she joins from just off screen instead of crossing the whole street. */
      if (Math.abs(to.z - p.z) > 7 || Math.abs(to.y - p.y) > 6) p.set(to.x - 3.2, to.y, to.z);
      if (Math.abs(to.x - p.x) > 7) p.x = to.x - Math.sign(to.x - p.x) * 3.2;
      const far = p.distanceTo(to);
      this.leap = { from: p.clone(), to, t: 0, time: Math.min(1.5, 0.55 + far * 0.11), lift: Math.min(1.6, 0.35 + far * 0.12) };
      this.facing = Math.sign(goal.x - p.x) || 1;
      this.ground = goal.ground;
    }
    if (this.leap) {
      const l = this.leap;
      if (this.ride) l.to.copy(this.seat);
      l.t = Math.min(1, l.t + dt / l.time);
      if (l.glide) {
        /* A hop off the edge, a short drop, then the parachute catches her and she swings down under it. */
        const s = l.t;
        const fall = s < 0.08 ? 0 : s < 0.25 ? 0.2 * ((s - 0.08) / 0.17) ** 2 : 0.2 + 0.8 * ((s - 0.25) / 0.75);
        const across = s * 0.55 + ramp(s, 0, 1) * 0.45;
        const caught = Math.min(1, Math.max(0, (s - 0.25) / 0.17));
        this.chute = ramp(s, 0.19, 0.3);
        this.path.lerpVectors(l.from, l.to, across);
        this.path.y = l.from.y + (l.to.y - l.from.y) * fall + Math.sin(Math.min(1, s / 0.2) * Math.PI) * l.lift + Math.sin(caught * Math.PI) * 0.3;
        const swing = Math.sin((s - 0.2) * 13) * 0.3 * this.chute * (1 - ramp(s, 0.8, 1));
        p.copy(this.path);
        p.x += Math.sin(swing) * 1.5;
        p.y += (1 - Math.cos(swing)) * 1.5;
        this.group.scale.x = 1;
        this.group.rotation.z = swing;
        this.show('fall');
        if (s === 1) { this.leap = null; this.group.rotation.z = 0; }
        return;
      }
      p.lerpVectors(l.from, l.to, l.t);
      p.y += Math.sin(l.t * Math.PI) * l.lift;
      this.group.scale.x = 1;
      this.group.rotation.z = Math.sin(l.t * Math.PI * 2) * 0.12 * this.facing;
      this.show('fall');
      if (l.t === 1) {
        this.leap = null;
        this.group.rotation.z = 0;
      }
      return;
    }
    const dx = goal.x - p.x;
    if (Math.abs(dx) > 0.04) {
      const speed = Math.min(3.4, 0.9 + Math.abs(dx) * 0.9);
      this.facing = Math.sign(dx);
      p.x += Math.sign(dx) * Math.min(Math.abs(dx), speed * dt);
      p.z += (goal.z - p.z) * Math.min(1, dt * 4);
      this.group.scale.x = this.facing;
      this.show(Math.floor(time * (5 + speed * 2)) % 2 ? 'a' : 'b');
      this.idle = 0;
      return;
    }
    this.idle += dt;
    this.moving = this.idle < 0.5;
    const asleep = this.idle > 14 && !this.still;
    this.show(asleep ? 'sleep' : this.startle > 0 ? 'a' : 'sit');
    if (Math.abs(lookX - p.x) > 0.5) this.group.scale.x = lookX > p.x ? -1 : 1;
    this.group.scale.y = asleep ? 1 + Math.sin(time * 1.8) * 0.035 : 1;
  }
}
