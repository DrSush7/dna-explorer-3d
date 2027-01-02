// The impact layer in 3D: a skyline above the DNA (one sample for each step along it), and under the magnifier three bars for each letter, one for each change.
import * as THREE from 'three';
import { rgb } from './impact.js';
const LETC = { A: [0.36, 0.86, 0.5], C: [0.33, 0.62, 1], G: [1, 0.8, 0.28], T: [1, 0.4, 0.42] };
const lin = (c) => { const k = new THREE.Color().setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace); return [k.r, k.g, k.b]; }, LC = Object.fromEntries(Object.entries(LETC).map(([k, v]) => [k, lin(v)]));
const RGB = Array.from({ length: 161 }, (_, i) => lin(rgb(i / 2)));
export const TALL = 50; // the score that fills the full height
export class Skyline {
  constructor(scene, quads = 1400, order = 2) {
    const g = this.geo = new THREE.BufferGeometry(), dyn = (n) => new THREE.BufferAttribute(new Float32Array(quads * 4 * n), n).setUsage(THREE.DynamicDrawUsage), I = new Uint32Array(quads * 6); for (let i = 0; i < quads; i++) I.set([0, 1, 2, 2, 1, 3].map((k) => k + i * 4), i * 6);
    g.setAttribute('position', dyn(3)); g.setAttribute('aC', dyn(4)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4); this.quads = quads; this.n = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'attribute vec4 aC; varying vec4 vC; void main(){ vC = aC; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec4 vC; void main(){ gl_FragColor = vC; }' })); this.mesh.frustumCulled = false; this.mesh.renderOrder = order; this.mesh.visible = false; scene.add(this.mesh);
    this.lg = new THREE.BufferGeometry(); this.lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(600 * 6), 3).setUsage(THREE.DynamicDrawUsage)); this.lg.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4); this.ln = 0; this.lines = new THREE.LineSegments(this.lg, new THREE.LineBasicMaterial({ color: 0xbfd9ff, transparent: true, opacity: 0.3, depthWrite: false })); this.lines.frustumCulled = false; this.lines.renderOrder = order; this.lines.visible = false; scene.add(this.lines);
    this.a = new THREE.Vector3(); this.b = new THREE.Vector3(); this.t = new THREE.Vector3(); this.u = new THREE.Vector3(); this.v = new THREE.Vector3(); this.w = new THREE.Vector3();
  }
  begin() { this.n = 0; this.ln = 0; }
  // a quad: a0 and b0 at the foot, a1 and b1 on top; colour at the foot and on top with its strength
  quad(a0, b0, a1, b1, c, lo, hi) { if (this.n >= this.quads) return; const P = this.geo.attributes.position.array, C = this.geo.attributes.aC.array, i = this.n++ * 4; [a0, b0, a1, b1].forEach((v, k) => { P[(i + k) * 3] = v.x; P[(i + k) * 3 + 1] = v.y; P[(i + k) * 3 + 2] = v.z; const j = (i + k) * 4; C[j] = c[0]; C[j + 1] = c[1]; C[j + 2] = c[2]; C[j + 3] = k < 2 ? lo : hi; }); }
  // S: [{ x0, x1, v, x }] columns along the DNA: v = average, drawn solid, x = highest, a faint tip above it; foot: distance from the axis, tall: height of a score of TALL
  lay(S, frame, foot, tall) { const { a, b, t, u, v, w } = this; const H = (q) => Math.max(0.05, Math.min(1.15, q / TALL) * tall); for (const s of S) { frame(s.x0, a, t, u); const a0 = a.clone().addScaledVector(u, foot), ua = u.clone(); frame(s.x1, b, t, u); v.copy(b).addScaledVector(u, foot); const bar = (h0, h1, q, lo, hi) => this.quad(a0.clone().addScaledVector(ua, h0), v.clone().addScaledVector(u, h0), a0.clone().addScaledVector(ua, h1), w.copy(v).addScaledVector(u, h1), RGB[Math.min(160, Math.round(q * 2))], lo, hi), h = H(s.v); bar(0, h, s.v, 0.25, 0.95); if (s.x > s.v + 1) bar(h, H(s.x), s.x, 0.24, 0.2); } }
  // one letter at x: three bars side by side. T: [{ to, v }]
  bars(x, T, frame, foot, tall, wide) { const { a, t, u } = this; frame(x, a, t, u); T.forEach((q, i) => { const d = (i - (T.length - 1) / 2) * wide * 1.15, h = Math.max(0.03, Math.min(1.15, q.v / TALL) * tall), k = a.clone().addScaledVector(t, d).addScaledVector(u, foot), f = (e, y) => k.clone().addScaledVector(t, e * wide / 2).addScaledVector(u, y); this.quad(f(-1, 0), f(1, 0), f(-1, h), f(1, h), LC[q.to], 0.55, 1); }); }
  // a thin line at a score, as a guide
  line(x0, x1, score, frame, foot, tall, step = 1.5) { const { a, t, u } = this, P = this.lg.attributes.position.array, y = foot + score / TALL * tall, n = Math.max(1, Math.min(200, Math.ceil((x1 - x0) / step))); let p = null; for (let i = 0; i <= n; i++) { frame(x0 + (x1 - x0) * i / n, a, t, u); const q = a.clone().addScaledVector(u, y); if (p && this.ln < 600) P.set([p.x, p.y, p.z, q.x, q.y, q.z], this.ln++ * 6); p = q; } }
  end() { const g = this.geo; this.lines.visible = this.ln > 0; this.lg.setDrawRange(0, this.ln * 2); if (this.ln) this.lg.attributes.position.needsUpdate = true; this.mesh.visible = this.n > 0; g.setDrawRange(0, this.n * 6); if (!this.n) return; for (const [k, m] of [['position', 3], ['aC', 4]]) { const a = g.attributes[k]; a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4 * m); a.needsUpdate = true; } }
  hide() { this.mesh.visible = false; this.lines.visible = false; }
}
