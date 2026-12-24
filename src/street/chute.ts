/** The cat's parachute. Its origin is where she holds the lines, and it follows her until she lets go. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

type Flat = (color: string, roughness?: number, metalness?: number) => THREE.MeshStandardMaterial;
const PANELS = 8;
const R = 0.95;
const OPEN = 1.2;
const RIM = 1.12;

export function makeChute(flat: Flat) {
  const group = new THREE.Group();
  group.visible = false;
  /** Every panel bulges between two lines, and its lower edge is cut in an arch. */
  const panel = (i: number) => {
    const g = new THREE.SphereGeometry(R, 8, 10, (i / PANELS) * Math.PI * 2, (Math.PI * 2) / PANELS, 0, OPEN);
    const pos = g.attributes.position;
    const uv = g.attributes.uv;
    const rim = Math.cos(OPEN) * R;
    for (let k = 0; k < pos.count; k++) {
      const arch = Math.sin(uv.getX(k) * Math.PI);
      const low = 1 - uv.getY(k);
      const out = 1 + arch * 0.07 * low;
      pos.setXYZ(k, pos.getX(k) * out, (pos.getY(k) - rim) * 0.88 + RIM + arch * 0.1 * low ** 4, pos.getZ(k) * out);
    }
    g.computeVertexNormals();
    return g;
  };
  const cloth = (color: string, odd: number) => {
    const m = new THREE.Mesh(mergeGeometries([...Array(PANELS / 2)].map((_, i) => panel(i * 2 + odd))), Object.assign(flat(color, 0.75), { side: THREE.DoubleSide }));
    m.castShadow = true;
    group.add(m);
  };
  cloth('#ea4530', 0);
  cloth('#fff6e8', 1);
  const up = new THREE.Vector3(0, 1, 0);
  const lines = [...Array(PANELS)].map((_, i) => {
    /* The sphere runs its angle from -x, so the seams sit here. */
    const a = (i / PANELS) * Math.PI * 2;
    const top = new THREE.Vector3(-Math.cos(a) * Math.sin(OPEN) * R, RIM, Math.sin(a) * Math.sin(OPEN) * R);
    const hand = new THREE.Vector3(top.x < 0 ? -0.17 : 0.13, 0, 0.02);
    const way = top.clone().sub(hand);
    return new THREE.CylinderGeometry(0.007, 0.007, way.length(), 5).translate(0, way.length() / 2, 0)
      .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, way.normalize())).translate(hand.x, hand.y, hand.z);
  });
  group.add(new THREE.Mesh(mergeGeometries(lines), flat('#4a2a55', 0.8)));

  let gone = 1;
  return {
    group,
    /** `open` goes from 0 to 1 while she holds it, and is null once she has let go: then the wind takes it. */
    update(dt: number, cat: THREE.Object3D, open: number | null, time: number) {
      if (open !== null) {
        gone = 0;
        group.visible = open > 0.01;
        group.position.set(0, 0.22, 0).applyEuler(cat.rotation).add(cat.position);
        group.rotation.copy(cat.rotation);
        /* It snaps open a little too wide, then settles and breathes. */
        const pop = open + Math.sin(open * Math.PI) * 0.18;
        const breath = Math.sin(time * 5) * 0.02 * open;
        group.scale.set(Math.max(0.01, pop ** 1.6 + breath), Math.max(0.01, open ** 0.6 - breath), Math.max(0.01, pop ** 1.6 + breath));
      } else if (gone < 1) {
        gone = Math.min(1, gone + dt / 1.1);
        group.position.x += dt * 2.2;
        group.position.y += dt * (0.9 - gone * 1.4);
        group.position.z += dt * 0.8;
        group.rotation.z -= dt * 1.5;
        group.scale.set(1 - gone * 0.55, 1 - gone * 0.8, 1 - gone * 0.55).multiplyScalar(1 - gone ** 3);
        group.visible = gone < 1;
      }
    },
    hide() { gone = 1; group.visible = false; },
  };
}
