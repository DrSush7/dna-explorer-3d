// The picture of a level, with its glow, in the fewest full-screen steps: the scene is drawn once (half-float), the glow is made from a small
// copy of it, and one last pass adds the two, maps the tones and writes to the screen. Same look as three's UnrealBloomPass + OutputPass,
// whose shaders it uses, but without their extra full-screen passes; the glow is as wide on a sharp screen as on an ordinary one.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
export class Glow {
  constructor(renderer, { strength = 0.8, radius = 0.55, threshold = 0.62 } = {}) {
    this.R = renderer; this.strength = strength; this.renderToScreen = true;
    this.b = new UnrealBloomPass(new THREE.Vector2(16, 16), strength, radius, threshold);
    this.b.compositeMaterial.uniforms.bloomRadius.value = radius;
    const rt = (depth) => new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, depthBuffer: depth });
    this.rt = rt(true); this.out = null; this.mk = () => rt(false); this.q = new FullScreenQuad();
    // bright parts: on a sharp screen the small copy skips pixels, so four samples spread over the skipped ones keep thin lines from flickering
    this.hi = new THREE.ShaderMaterial({ uniforms: { t: { value: null }, o: { value: new THREE.Vector2() }, th: { value: threshold } }, vertexShader: VS, depthTest: false, depthWrite: false,
      fragmentShader: `uniform sampler2D t; uniform vec2 o; uniform float th; varying vec2 vUv;
        void main(){ vec4 c = 0.25 * (texture2D(t, vUv + o) + texture2D(t, vUv - o) + texture2D(t, vUv + vec2(o.x, -o.y)) + texture2D(t, vUv + vec2(-o.x, o.y)));
          gl_FragColor = mix(vec4(0.0), c, smoothstep(th, th + 0.01, dot(c.rgb, vec3(0.299, 0.587, 0.114)))); }` });
    // three adds the glow with its alpha as a factor (additive blending), so the same is done here
    this.fin = new THREE.ShaderMaterial({ uniforms: { t: { value: null }, g: { value: this.b.renderTargetsHorizontal[0].texture }, e: { value: 1 } }, vertexShader: VS, depthTest: false, depthWrite: false, toneMapped: false,
      fragmentShader: `uniform sampler2D t, g; uniform float e; varying vec2 vUv;
        vec3 fit(vec3 v){ vec3 a = v * (v + 0.0245786) - 0.000090537, b = v * (0.983729 * v + 0.4329510) + 0.238081; return a / b; }
        vec3 aces(vec3 c){ const mat3 I = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
          const mat3 O = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602)); return clamp(O * fit(I * (c * e / 0.6)), 0.0, 1.0); }
        void main(){ vec4 a = texture2D(t, vUv), b = texture2D(g, vUv); vec3 c = aces(a.rgb + b.rgb * b.a);
          gl_FragColor = vec4(mix(pow(c, vec3(0.41666)) * 1.055 - vec3(0.055), c * 12.92, vec3(lessThanEqual(c, vec3(0.0031308)))), 1.0); }` });
    this.setSize(innerWidth, innerHeight);
  }
  setSize(w, h) {
    const r = this.R.getPixelRatio(), W = Math.floor(w * r), H = Math.floor(h * r), k = Math.min(r, 1), B = this.b;
    this.rt.setSize(W, H); if (this.out) this.out.setSize(W, H); B.setSize(w * k, h * k);
    const s = Math.max(0, (W / B.renderTargetBright.width - 2) * 0.75); this.hi.uniforms.o.value.set(s / W, s / H);
  }
  pass(mat, target) { this.q.material = mat; this.R.setRenderTarget(target); this.q.render(this.R); }
  // → the texture drawn to, unless it went to the screen
  render(scene, camera) {
    const R = this.R, B = this.b, ac = R.autoClear; R.setRenderTarget(this.rt); R.render(scene, camera); R.autoClear = false;
    this.hi.uniforms.t.value = this.rt.texture; this.pass(this.hi, B.renderTargetBright); let src = B.renderTargetBright;
    for (let i = 0; i < B.nMips; i++) {
      const m = B.separableBlurMaterials[i], u = m.uniforms;
      u.colorTexture.value = src.texture; u.direction.value = UnrealBloomPass.BlurDirectionX; this.pass(m, B.renderTargetsHorizontal[i]);
      u.colorTexture.value = B.renderTargetsHorizontal[i].texture; u.direction.value = UnrealBloomPass.BlurDirectionY; this.pass(m, src = B.renderTargetsVertical[i]);
    }
    B.compositeMaterial.uniforms.bloomStrength.value = this.strength; this.pass(B.compositeMaterial, B.renderTargetsHorizontal[0]);
    this.fin.uniforms.t.value = this.rt.texture; this.fin.uniforms.e.value = R.toneMappingExposure;
    if (!this.renderToScreen && !this.out) { this.out = this.mk(); this.out.setSize(this.rt.width, this.rt.height); }
    this.pass(this.fin, this.renderToScreen ? null : this.out); R.autoClear = ac; if (this.renderToScreen) return null; R.setRenderTarget(null); return this.out.texture;
  }
  // everything this pass compiles, for warming up without waiting
  materials() { return [this.hi, ...this.b.separableBlurMaterials, this.b.compositeMaterial, this.fin]; }
}
