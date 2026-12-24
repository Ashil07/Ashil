/** A wet road: scanned asphalt that mirrors the street in its puddles. */
import * as THREE from 'three';

export class WetRoad {
  mesh: THREE.Mesh;
  private target: THREE.WebGLRenderTarget;
  private mirror = new THREE.PerspectiveCamera();
  private matrix = new THREE.Matrix4();
  private uniforms = { tR: { value: null as THREE.Texture | null }, mR: { value: this.matrix }, uTime: { value: 0 }, uWet: { value: 1 }, uRain: { value: 1 }, uMirror: { value: 1 } };

  constructor(map: THREE.Texture, normalMap: THREE.Texture, private scale: number) {
    this.target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
    this.uniforms.tR.value = this.target.texture;
    const material = new THREE.MeshStandardMaterial({ map, normalMap, roughness: 0.82, color: '#9c96b8' });
    material.normalScale.set(0.5, 0.5);
    material.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.uniforms);
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nuniform mat4 mR; varying vec4 vR; varying vec3 vW;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvec4 wPos = modelMatrix * vec4(position, 1.); vW = wPos.xyz; vR = mR * wPos;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform sampler2D tR; uniform float uTime, uWet, uRain, uMirror; varying vec4 vR; varying vec3 vW;
          float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
          float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
            return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
          float fbm(vec2 p){ return vn(p) * .55 + vn(p * 2.1 + 7.) * .3 + vn(p * 4.7 + 3.) * .15; }
          vec2 ripple(vec2 p){ vec2 o = vec2(0.);
            for (int k = 0; k < 2; k++) { vec2 q = p * (1.6 + float(k) * .7) + float(k) * 11.3; vec2 id = floor(q);
              float r = h21(id); float t = fract(uTime * (.7 + r * .5) + r * 9.); vec2 c = fract(q) - .5 - (vec2(r, fract(r * 17.)) - .5) * .4;
              float d = length(c); float w = sin((d - t * .5) * 60.) * smoothstep(.07, .0, abs(d - t * .5)) * (1. - t);
              o += normalize(c + 1e-4) * w; }
            return o; }`)
        .replace('#include <opaque_fragment>', `
          float pud = smoothstep(.47, .6, fbm(vW.xz * vec2(.42, .75) + 3.7)) * uWet;
          vec2 grain = texture2D(normalMap, vNormalMapUv).xy * 2. - 1.;
          vec2 off = grain * mix(.05, .004, pud) + ripple(vW.xz) * .012 * pud * uRain;
          vec2 base = vR.xy / vR.w + off;
          float spread = mix(.03, .002, pud);
          vec3 refl = vec3(0.); float sum = 0.;
          for (int i = -4; i <= 4; i++) { float f = float(i) / 4.; float w = exp(-f * f * 2.5);
            vec2 q = base + vec2(grain.y * spread * .5 * f, spread * f * 1.7);
            refl += min(texture2D(tR, q).rgb, vec3(6.)) * w; sum += w; }
          refl /= sum;
          float graze = pow(1. - clamp(dot(normalize(vViewPosition), normalize(vNormal)), 0., 1.), 2.2);
          float amount = uWet * mix(.10 + .5 * graze, .32 + .62 * graze, pud);
          outgoingLight *= mix(1., mix(.62, .3, pud), uWet);
          outgoingLight += refl * amount * uMirror;
          #include <opaque_fragment>`);
    };
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(110, 26).rotateX(-Math.PI / 2), material);
    this.mesh.position.set(18, 0, 14.4);
    this.mesh.receiveShadow = true;
  }

  resize(w: number, h: number) {
    this.target.setSize(Math.max(2, Math.floor(w * this.scale)), Math.max(2, Math.floor(h * this.scale)));
  }

  set(time: number, wet: number, rain: number) {
    this.uniforms.uTime.value = time;
    this.uniforms.uWet.value = wet;
    this.uniforms.uRain.value = rain;
  }

  /** How much of the mirror picture shows, from 0 to 1. */
  fade(v: number) { this.uniforms.uMirror.value = v; }

  /** Draw the street upside down into a texture, from a camera mirrored under the road. */
  reflect(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, hide: THREE.Object3D[]) {
    const m = this.mirror;
    const at = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld);
    const turn = new THREE.Matrix4().extractRotation(camera.matrixWorld);
    const look = new THREE.Vector3(0, 0, -1).applyMatrix4(turn).add(at);
    m.position.set(at.x, -at.y, at.z);
    m.up.set(0, 1, 0).applyMatrix4(turn);
    m.up.y *= -1;
    m.lookAt(look.x, -look.y, look.z);
    m.updateMatrixWorld();
    m.projectionMatrix.copy(camera.projectionMatrix);
    this.matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    this.matrix.multiply(m.projectionMatrix).multiply(m.matrixWorldInverse.copy(m.matrixWorld).invert());
    const shown = hide.map((o) => o.visible);
    hide.forEach((o) => (o.visible = false));
    this.mesh.visible = false;
    const auto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(scene, m);
    renderer.setRenderTarget(null);
    renderer.shadowMap.autoUpdate = auto;
    this.mesh.visible = true;
    hide.forEach((o, i) => (o.visible = shown[i]));
  }
}
