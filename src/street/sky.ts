/** A painted sky: big summer clouds, an evening with stars and a moon, or a bright blue day. */
import * as THREE from 'three';
import { cloudArt } from './art';

export function makeSky(renderer: THREE.WebGLRenderer) {
  const uniforms = { day: { value: 0 }, dawn: { value: 0 }, sun: { value: new THREE.Vector3(0, -0.2, -1) }, clouds: { value: cloudArt() } };
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms,
    vertexShader: 'varying vec3 v; void main(){ v = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float day, dawn; uniform vec3 sun; uniform sampler2D clouds; varying vec3 v;
      vec3 hex(float r, float g, float b){ return pow(vec3(r, g, b) / 255., vec3(2.2)); }
      float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
      void main(){
        vec3 n = normalize(v); float y = max(n.y, 0.);
        vec3 dusk = mix(hex(255., 150., 120.), hex(214., 88., 150.), smoothstep(.0, .16, y));
        dusk = mix(dusk, hex(96., 62., 170.), smoothstep(.12, .36, y));
        dusk = mix(dusk, hex(28., 30., 96.), smoothstep(.32, .8, y));
        vec3 noon = mix(hex(214., 243., 255.), hex(70., 160., 245.), smoothstep(.0, .45, y));
        noon = mix(noon, hex(28., 108., 224.), smoothstep(.4, .95, y));
        vec2 g = vec2(atan(n.x, -n.z), y) * vec2(38., 46.); vec2 c = floor(g); float r = h(c);
        float star = step(.93, r) * smoothstep(.11, .0, length(fract(g) - .5 - (vec2(h(c + 3.), h(c + 7.)) - .5) * .6)) * smoothstep(.2, .5, y);
        dusk += star * 1.2 * (1. - dawn);
        vec3 rise = mix(hex(255., 214., 150.), hex(255., 158., 138.), smoothstep(.0, .13, y));
        rise = mix(rise, hex(206., 132., 188.), smoothstep(.1, .27, y));
        rise = mix(rise, hex(104., 134., 214.), smoothstep(.24, .7, y));
        float m = distance(n, normalize(vec3(-.52, .5, -.72)));
        dusk += hex(255., 240., 205.) * (smoothstep(.058, .054, m) * 1.5 + exp(-m * 9.) * .3) * (1. - dawn);
        float s = distance(n, normalize(sun)); float seen = smoothstep(-.012, .004, n.y);
        vec3 disc = (hex(255., 246., 214.) * smoothstep(.088, .082, s) * 2.2 * seen + hex(255., 176., 104.) * exp(-s * 4.6) * .6) * smoothstep(.02, .3, dawn);
        vec2 q = vec2(atan(n.x, -n.z) / 6.2832 * 1.6 + .5, clamp(y / .62, 0., 1.));
        vec4 k = texture2D(clouds, q); k.a *= smoothstep(.004, .05, n.y); float lit = k.r;
        vec3 duskCloud = mix(hex(92., 62., 160.), hex(255., 158., 150.), smoothstep(.25, .85, lit)); duskCloud = mix(duskCloud, hex(255., 222., 190.), smoothstep(.86, 1., lit) * .8);
        vec3 noonCloud = mix(hex(150., 190., 240.), vec3(1.), smoothstep(.3, .85, lit));
        vec3 riseCloud = mix(hex(176., 104., 168.), hex(255., 190., 150.), smoothstep(.25, .85, lit)); riseCloud = mix(riseCloud, hex(255., 238., 206.), smoothstep(.86, 1., lit) * .85);
        rise = mix(rise, riseCloud, k.a * .9 * (1. - smoothstep(.12, .05, s)));
        dusk = mix(mix(dusk, duskCloud, k.a * .94), rise, dawn) + disc; noon = mix(noon, noonCloud, k.a);
        gl_FragColor = vec4(mix(dusk, noon, day), 1.);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(110, 48, 24), material);
  mesh.position.x = 18;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const only = new THREE.Scene();
  const copy = new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), material);
  only.add(copy);
  const done: Partial<Record<'dusk' | 'dawn' | 'day', THREE.Texture>> = {};
  /** The light the sky gives at this time of day, worked out the first time it is needed. */
  const glow = (when: 'dusk' | 'dawn' | 'day') => (done[when] ??= (() => {
    const { day, dawn } = uniforms;
    const was = [day.value, dawn.value];
    [day.value, dawn.value] = { dusk: [0, 0], dawn: [0, 0.75], day: [1, 0] }[when];
    const t = pmrem.fromScene(only, 0.02, 0.1, 60).texture;
    [day.value, dawn.value] = was;
    return t;
  })());
  return { mesh, glow, sun: uniforms.sun.value, set(day: number, dawn: number) { uniforms.day.value = day; uniforms.dawn.value = dawn; } };
}
