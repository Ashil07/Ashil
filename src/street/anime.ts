/** What makes the street look drawn: stepped light, and ink where shapes meet. */
import * as THREE from 'three';
import { FullScreenQuad, Pass } from 'three/examples/jsm/postprocessing/Pass.js';

/** Light falls in two flat steps, like cel paint, with a little of the soft shading kept underneath. */
export function softenLight() {
  const chunk = THREE.ShaderChunk as Record<string, string>;
  const from = 'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );\n\n\tvec3 irradiance = dotNL * directLight.color;';
  const to = `float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
  float cel = smoothstep( .10, .17, dotNL ) * .5 + smoothstep( .46, .54, dotNL ) * .36;
	vec3 irradiance = mix( dotNL, cel, .72 ) * directLight.color;`;
  if (chunk.lights_physical_pars_fragment.includes(from)) chunk.lights_physical_pars_fragment = chunk.lights_physical_pars_fragment.replace(from, to);
}

export class InkPass extends Pass {
  private quad: FullScreenQuad;
  material: THREE.ShaderMaterial;

  constructor(camera: THREE.PerspectiveCamera) {
    super();
    this.material = new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, tDepth: { value: null }, px: { value: new THREE.Vector2() }, near: { value: camera.near }, far: { value: camera.far } },
      vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `uniform sampler2D tDiffuse, tDepth; uniform vec2 px; uniform float near, far; varying vec2 u;
        float dist(vec2 p){ float z = texture2D(tDepth, p).x * 2. - 1.; return 2. * near * far / (far + near - z * (far - near)); }
        void main(){
          vec4 c = texture2D(tDiffuse, u);
          float d = dist(u);
          /* On a flat surface 1/distance changes evenly, so only real edges and creases stand out. */
          float i = 1. / d;
          float a = 1. / dist(u + vec2(px.x, 0.)) + 1. / dist(u - vec2(px.x, 0.)) - 2. * i;
          float b = 1. / dist(u + vec2(0., px.y)) + 1. / dist(u - vec2(0., px.y)) - 2. * i;
          float e = max(max(a, b), -min(a, b) * .6) * d;
          float ink = smoothstep(.008, .03, e) * (1. - smoothstep(14., 34., d)) * smoothstep(.7, 1.9, d);
          c.rgb = mix(c.rgb, c.rgb * vec3(.2, .12, .3) + vec3(.012, .004, .03), ink * .82);
          gl_FragColor = c;
        }`,
    });
    this.quad = new FullScreenQuad(this.material);
  }

  resize(w: number, h: number, dpr: number) {
    (this.material.uniforms.px.value as THREE.Vector2).set(Math.max(1, dpr) / w, Math.max(1, dpr) / h);
  }

  render(renderer: THREE.WebGLRenderer, write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget) {
    this.material.uniforms.tDiffuse.value = read.texture;
    this.material.uniforms.tDepth.value = read.depthTexture;
    renderer.setRenderTarget(this.renderToScreen ? null : write);
    this.quad.render(renderer);
  }
}
