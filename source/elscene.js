// How regulatory elements are drawn: a coloured trough under the DNA (levels 4 to 6), and stripes in the wide groove of the strand (level 3).
import * as THREE from 'three';
import { TYPES, LANES, silent } from './elements.js';
const COL = TYPES.map((t) => { const c = new THREE.Color(t.col); return [c.r, c.g, c.b]; }), WHITE = [1, 1, 1];
const M = 10; // steps across the trough
// frame(x, p, t, up): the point of the DNA's axis at x, its direction and which way is up there
export class Trough {
  constructor(scene, max = 900, order = 1) {
    this.max = max; const v = max * (M + 1), g = this.geo = new THREE.BufferGeometry(), dyn = (n) => new THREE.BufferAttribute(new Float32Array(v * n), n).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', dyn(3)); g.setAttribute('aC', dyn(4)); g.setAttribute('aE', dyn(4)); this.I = new Uint32Array(max * M * 6); g.setIndex(new THREE.BufferAttribute(this.I, 1).setUsage(THREE.DynamicDrawUsage)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { t: { value: 0 } },
      vertexShader: 'attribute vec4 aC; attribute vec4 aE; varying vec4 vC; varying vec4 vE; void main(){ vC = aC; vE = aE; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      // aE: distance to the nearer end, place across (−1 to 1), place along, 1 = silencer. Bright rims; a silencer carries a broken white line
      fragmentShader: 'uniform float t; varying vec4 vC; varying vec4 vE; void main(){ float rim = max(smoothstep(0.80, 0.97, abs(vE.y)), smoothstep(0.10, 0.03, vE.x)); float hot = step(1.5, vC.a), a = (vC.a - hot) * (0.34 + 0.66 * rim) + hot * (0.10 + 0.08 * sin(t * 3.0)); vec3 c = mix(vC.rgb, vec3(1.0), 0.25 * rim + 0.18 * hot); float s = vE.w * step(abs(vE.y), 0.12) * step(0.38, fract(vE.z * 1.6)); gl_FragColor = vec4(mix(c, vec3(1.0), s), max(a, 0.92 * s)); }' });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = order; this.mesh.visible = false; scene.add(this.mesh);
    this.r = this.q = 0; this.p = new THREE.Vector3(); this.T = new THREE.Vector3(); this.U = new THREE.Vector3(); this.Z = new THREE.Vector3();
  }
  begin() { this.r = this.q = 0; }
  // e: { t, k }, from x0 to x1; rad: how far from the axis; half: how far up the sides it reaches (radians); tilt: turned towards the reader; cut0, cut1: goes on past that end
  add(e, x0, x1, frame, { rad, half = 1.05, tilt = 0.25, step = 0.3, alpha = 0.62, hot = false, cut0 = false, cut1 = false }) {
    const n = Math.max(1, Math.min(160, Math.ceil((x1 - x0) / step))); if (this.r + n + 1 > this.max) return false; const P = this.geo.attributes.position.array, C = this.geo.attributes.aC.array, E = this.geo.attributes.aE.array, c = COL[e.t], sil = silent(e.k) ? 1 : 0, { p, T, U, Z } = this;
    for (let j = 0; j <= n; j++) {
      const x = x0 + (x1 - x0) * j / n; frame(x, p, T, U); Z.crossVectors(T, U).normalize(); const d = x1 - x0 < 0.5 ? 9 : Math.min(cut0 ? 9 : x - x0, cut1 ? 9 : x1 - x);
      for (let m = 0; m <= M; m++) {
        const y = m / M * 2 - 1, a = -Math.PI / 2 + tilt + y * half, cs = Math.cos(a) * rad, sn = Math.sin(a) * rad, i = (this.r + j) * (M + 1) + m; P[i * 3] = p.x + Z.x * cs + U.x * sn; P[i * 3 + 1] = p.y + Z.y * cs + U.y * sn; P[i * 3 + 2] = p.z + Z.z * cs + U.z * sn;
        C[i * 4] = c[0]; C[i * 4 + 1] = c[1]; C[i * 4 + 2] = c[2]; C[i * 4 + 3] = alpha + (hot ? 1 : 0); E[i * 4] = d; E[i * 4 + 1] = y; E[i * 4 + 2] = x; E[i * 4 + 3] = sil;
      }
      if (j < n) for (let m = 0; m < M; m++) { const A = (this.r + j) * (M + 1) + m, B = A + M + 1; this.I.set([A, A + 1, B, B, A + 1, B + 1], this.q); this.q += 6; }
    }
    this.r += n + 1; return true;
  }
  end(t = 0) { const g = this.geo, v = this.r * (M + 1); this.mat.uniforms.t.value = t; this.mesh.visible = this.q > 0; g.setDrawRange(0, this.q); if (!this.q) return; for (const [k, n] of [['position', 3], ['aC', 4], ['aE', 4]]) { const a = g.attributes[k]; a.clearUpdateRanges(); a.addUpdateRange(0, v * n); a.needsUpdate = true; } g.index.clearUpdateRanges(); g.index.addUpdateRange(0, this.q); g.index.needsUpdate = true; }
  hide() { this.mesh.visible = false; }
}
// the elements of a view as spans along it, none narrower than w; where they crowd, the more telling type stays on top. E: [{ e, … }], X(q): its two ends on the axis
const RANK = [8, 6, 2, 7, 5, 3, 1, 4], rank = (q, sel) => (sel && q.e.acc === sel.acc ? 99 : RANK[q.e.t] + (silent(q.e.k) ? 9 : 0));
export function spans(E, X, lo, hi, w, sel) {
  const o = []; for (const q of E) { let [a, b] = X(q); if (b < lo || a > hi) continue; if (b - a < w) { const m = (a + b) / 2; a = m - w / 2; b = m + w / 2; } const l = o[o.length - 1]; if (l && a < l.b - w * 0.55 && l.b - l.a <= w * 1.01) { if (rank(q, sel) > rank(l.q, sel)) l.q = q; continue; } o.push({ q, a: l && a < l.b + 0.015 ? Math.min(l.b + 0.015, b - 0.01) : a, b }); }
  return o;
}
// ── the strand ──
const tileGeo = new THREE.BoxGeometry(1, 1, 1), tileFar = new THREE.PlaneGeometry(1, 1);
const tileMat = new THREE.MeshBasicMaterial({ transparent: true, side: THREE.DoubleSide });
tileMat.onBeforeCompile = (s) => {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vFar;').replace('#include <project_vertex>', '#include <project_vertex>\nvFar = -mvPosition.z;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFar;').replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a *= smoothstep(190.0, 70.0, vFar);');
};
export const isTile = (g) => g === tileGeo || g === tileFar, LANE = 0.265; // radians from lane to lane
// L: [{ e, x: place on the strand, w: its length there, only: 8 = just its silencer stripe, 0 = without that, −1 = both }]; at(x, angle from the middle of the groove, p, along, out): a point there, the directions along the lane and outwards
export function tiles(L, at) {
  const V = []; L.forEach((q) => { if (q.only !== 8) V.push([q, LANES.indexOf(q.e.t), COL[q.e.t]]); if (silent(q.e.k) && q.only) V.push([q, 8, WHITE]); });
  const m = new THREE.InstancedMesh(tileGeo, tileMat, V.length), m4 = new THREE.Matrix4(), p = new THREE.Vector3(), a = new THREE.Vector3(), o = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Color(), P = new Float32Array(V.length * 6);
  V.forEach(([q, lane, col], i) => { at(q.x, (lane - 4) * LANE, p, a, o); b.crossVectors(o, a); P.set([p.x, p.y, p.z, o.x, o.y, o.z], i * 6); m4.makeBasis(a.multiplyScalar(Math.max(0.055, q.w) * 1.4), b.multiplyScalar(0.33), o.multiplyScalar(0.05)).setPosition(p); m.setMatrixAt(i, m4); m.setColorAt(i, c.setRGB(col[0] * 0.86, col[1] * 0.86, col[2] * 0.86)); });
  m.userData = { P, E: V.map((v) => v[0].e) }; m.renderOrder = 1; return m;
}
// the faint band the stripes lie on, with a line between the lanes. R: [[from, to], …] places on the strand
const bedMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide,
  vertexShader: 'varying vec2 vU; varying float vD; void main(){ vU = uv; vec4 q = modelViewMatrix * vec4(position, 1.0); vD = -q.z; gl_Position = projectionMatrix * q; }',
  fragmentShader: 'varying vec2 vU; varying float vD; void main(){ float l = vU.x * 9.0, f = abs(fract(l) - 0.5), ln = smoothstep(0.46, 0.5, f), e = step(8.93, l) + step(l, 0.07); gl_FragColor = vec4(vec3(0.16, 0.42, 0.85), (0.09 + 0.16 * ln + 0.42 * min(e, 1.0)) * smoothstep(150.0, 45.0, vD)); }' });
export function bed(R, at) {
  const P = [], U = [], I = [], p = new THREE.Vector3(), a = new THREE.Vector3(), o = new THREE.Vector3(), K = 6; for (const [x0, x1] of R) { const n = Math.max(1, Math.ceil((x1 - x0) / 0.45)), i0 = P.length / 3; for (let i = 0; i <= n; i++) for (let k = 0; k <= K; k++) { at(x0 + (x1 - x0) * i / n, (k / K - 0.5) * 9 * LANE, p, a, o); p.addScaledVector(o, -0.05); P.push(p.x, p.y, p.z); U.push(k / K, i); }
    for (let i = 0; i < n; i++) for (let k = 0; k < K; k++) { const q = i0 + i * (K + 1) + k; I.push(q, q + 1, q + K + 1, q + K + 1, q + 1, q + K + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); const m = new THREE.Mesh(g, bedMat); m.renderOrder = 0.5; return m;
}
export const tileLod = (m, far) => { const g = far ? tileFar : tileGeo; if (m.geometry !== g) m.geometry = g; };
