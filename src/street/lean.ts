import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { DIST, FILM, INK } from './anime';

const vertexShader = 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }';
type Uniforms = Record<string, THREE.IUniform>;

/**
 * The picture finishing for phones: ink, glow, colours and film in one go.
 * A phone's graphics chip is slow at redrawing the whole screen, and the desktop version does that five times.
 */
export class LeanFinish {
  target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 2, depthTexture: new THREE.DepthTexture(4, 4) });
  private small = [0, 1, 2].map(() => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }));
  private bright = new THREE.ShaderMaterial({
    uniforms: { map: { value: null }, px: { value: new THREE.Vector2() } }, vertexShader, depthTest: false, depthWrite: false,
    fragmentShader: `uniform sampler2D map; uniform vec2 px; varying vec2 u;
      vec3 k(vec2 o){ vec3 c = min(texture2D(map, u + o * px).rgb, vec3(12.)); return c * smoothstep(.86, .9, dot(c, vec3(.299, .587, .114))); }
      void main(){ gl_FragColor = vec4((k(vec2(-1.)) + k(vec2(1., -1.)) + k(vec2(-1., 1.)) + k(vec2(1.))) * .25, 1.); }`,
  });
  private blur = new THREE.ShaderMaterial({
    uniforms: { map: { value: null }, way: { value: new THREE.Vector2() } }, vertexShader, depthTest: false, depthWrite: false,
    fragmentShader: `uniform sampler2D map; uniform vec2 way; varying vec2 u;
      void main(){ vec3 c = vec3(0.); float n = 0.; for (int i = -6; i <= 6; i++) { float f = float(i); float w = exp(-f * f * .07) + .22 * exp(-f * f * .02); c += texture2D(map, u + way * f).rgb * w; n += w; } gl_FragColor = vec4(c / n, 1.); }`,
  });
  private last: THREE.ShaderMaterial;
  private quad = new FullScreenQuad();

  constructor(camera: THREE.PerspectiveCamera, film: Uniforms, private strength: () => number) {
    this.last = new THREE.ShaderMaterial({
      uniforms: { ...film, tDiffuse: { value: this.target.texture }, tDepth: { value: this.target.depthTexture }, glow: { value: this.small[0].texture }, power: { value: 0 }, px: { value: new THREE.Vector2() }, near: { value: camera.near }, far: { value: camera.far } },
      vertexShader, depthTest: false, depthWrite: false,
      fragmentShader: `uniform sampler2D tDiffuse, tDepth, glow; uniform vec2 px; uniform float near, far, power, t, v; uniform vec4 iris; varying vec2 u;
        ${DIST}
        float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + t) * 43758.5453); }
        void main(){
          vec4 k = texture2D(tDiffuse, u);
          { vec4 c = k; ${INK} k = c; }
          gl_FragColor = vec4(k.rgb + texture2D(glow, u).rgb * power, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          vec3 c = gl_FragColor.rgb;
          ${FILM}
          gl_FragColor = vec4(c, 1.);
        }`,
    });
  }

  resize(w: number, h: number, dpr: number) {
    this.target.setSize(Math.floor(w), Math.floor(h));
    const [sw, sh] = [Math.max(2, Math.floor(w / 6)), Math.max(2, Math.floor(h / 6))];
    this.small.forEach((s) => s.setSize(sw, sh));
    this.bright.uniforms.px.value.set(1.5 / w, 1.5 / h);
    this.last.uniforms.px.value.set(Math.max(1, dpr) / w, Math.max(1, dpr) / h);
  }

  /** Everything whose shader should be ready before the first picture. */
  materials = () => ({ off: [this.bright, this.blur], on: this.last });

  private pass(renderer: THREE.WebGLRenderer, material: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) {
    this.quad.material = material;
    renderer.setRenderTarget(to);
    this.quad.render(renderer);
  }

  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    renderer.setRenderTarget(this.target);
    renderer.render(scene, camera);
    const [a, b, c] = this.small;
    this.bright.uniforms.map.value = this.target.texture;
    this.pass(renderer, this.bright, c);
    const { map, way } = this.blur.uniforms;
    map.value = c.texture;
    way.value.set(1.6 / c.width, 0);
    this.pass(renderer, this.blur, b);
    map.value = b.texture;
    way.value.set(0, 1.6 / c.height);
    this.pass(renderer, this.blur, a);
    /* One glow does the work of the desktop's five, so it has to be stronger. */
    this.last.uniforms.power.value = this.strength() * 2.2;
    this.pass(renderer, this.last, null);
  }

  dispose() {
    [this.target, ...this.small].forEach((t) => t.dispose());
    [this.bright, this.blur, this.last].forEach((m) => m.dispose());
    this.quad.dispose();
  }
}
