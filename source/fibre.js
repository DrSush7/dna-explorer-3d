// Inside a dividing chromosome (level 2): all of its DNA at the density that is measured, one unbroken thread in each chromatid.
// The path comes ready-made, one point per 1,000 letters (fib/{c}.bin, made by source/fibre/fibre.c): a chain relaxed inside the chromatid, in loops of about 400 kb with loops of about 80 kb on them.
// Everything is drawn from that one list of points on the graphics card: the thread as a round band that always faces the viewer, bent smoothly through the points; near by,
// one ball for every 200 letters (a nucleosome) with the DNA between them. A gene is the same thread from its first to its last thousand letters, thicker and brighter; where other DNA lies in front of it, it shines through.
import * as THREE from 'three';
import { get } from './net.js';
export const KB = 1000;
// share of the chromatid's space that the thread fills: 32% (counted from nucleosomes, Cisneros-Soberanis et al. 2024) to 45% (measured by tomography, Ou et al. 2017)
export const FILL = 0.4, STEP = 1.145; // STEP: mean distance of neighbouring points in units of a, measured on the files (t_fibre.mjs)
export const THREAD = Math.sqrt(FILL / (Math.PI * STEP)); // radius of the thread in units of a, the side of the cube that 1,000 letters have to themselves

export function readFibre(buf, len) {
  const D = new DataView(buf); if (D.getUint32(0, true) !== 0x31424946) throw new Error('fib: not a thread file'); let o = 4;
  return [0, 1].map(() => {
    const n = D.getUint32(o, true), m = D.getUint32(o + 4, true), g = D.getFloat32(o + 8, true), s = [12, 16, 20].map((k) => D.getFloat32(o + k, true)); o += 24;
    const d = new Int8Array(buf, o, 3 * n), P = new Float32Array((n + 3) * 3); o += 3 * n + (3 * n % 2); // one spare point before and two after the thread, for the curve through its ends
    for (let k = 0; k < 3; k++) { let c = 0; for (let i = 0, j = k * n; i < n; i++, j++) { c += d[j]; P[(i + 1) * 3 + k] = s[k] + c * g; } P[k] = P[3 + k]; P[(n + 1) * 3 + k] = P[(n + 2) * 3 + k] = P[n * 3 + k]; }
    const S = []; for (let i = 0; i < m; i++, o += 6) S.push([D.getInt16(o, true) / 2000, D.getInt16(o + 2, true) / 2000, D.getInt16(o + 4, true) / 2000]); while (o % 4) o++;
    return new Thread(P, n, g * 36, S, len);
  });
}
const cache = new Map();
export function loadFibre(c, len) {
  let p = cache.get(c); if (!p) { p = get(`fib/${c}.bin`).then((r) => { if (!r.ok) throw new Error(`fib ${r.status}`); return r.arrayBuffer(); }).then((b) => readFibre(b, len)); p.catch(() => cache.delete(c)); cache.set(c, p); while (cache.size > 3) cache.delete(cache.keys().next().value); }
  return p;
}
export class Thread {
  constructor(P, n, a, S, len) { this.P = P; this.n = n; this.a = a; this.S = S; this.len = len; }
  // where the base pair bp lies: o = [x, y, z], on the same curve as the one drawn
  point(bp, o) {
    const P = this.P, s = Math.min(this.n - 1, Math.max(0, bp / KB - 0.5)), i = Math.min(this.n - 2, Math.floor(s)), u = s - i, j = i * 3, u2 = u * u, u3 = u2 * u;
    for (let k = 0; k < 3; k++) { const a = P[j + k], b = P[j + 3 + k], c = P[j + 6 + k], d = P[j + 9 + k]; o[k] = 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u2 + (3 * b - a - 3 * c + d) * u3); }
    return o;
  }
  // the scaffold's middle line at the height y
  scaffold(y, o) { const S = this.S; let a = 0, b = S.length - 1; while (a < b) { const m = (a + b) >> 1; if (S[m][1] <= y) b = m; else a = m + 1; } const q = S[a]; o[0] = q[0]; o[1] = q[1]; o[2] = q[2]; return o; }
}

// ── drawing ──
const CURVE = `attribute vec3 p0, p1, p2, p3; attribute vec4 c1, c2; uniform float uR, uPush, uMin, uPx, uLit, uDim; uniform vec3 uCol;
  varying vec3 vC; varying float vY;
  // on the side turned away and not near a tip or the waist: other DNA lies in front of it for certain, so it is not drawn. uEye: the camera; uBody: middle line, radius, half height, height of the waist
  uniform vec3 uEye; uniform vec4 uBody;
  bool away(vec3 p){ if (uLit > 0.5 || uBody.z - abs(p.y) < 1.3 * uBody.y || abs(p.y - uBody.w) < 1.5 * uBody.y) return false; float a = p.x < 0.0 ? -uBody.x : uBody.x; vec2 e = uEye.xz - vec2(a, 0.0); float l = length(e); return l > abs(uEye.y - p.y) && dot(p.xz - vec2(a, 0.0), e) < -0.3 * uBody.y * l; }
  vec3 at(float u){ return 0.5 * (2.0 * p1 + (p2 - p0) * u + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * u * u + (3.0 * p1 - p0 - 3.0 * p2 + p3) * u * u * u); }
  vec3 along(float u){ return 0.5 * ((p2 - p0) + 2.0 * (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * u + 3.0 * (3.0 * p1 - p0 - 3.0 * p2 + p3) * u * u); }
  vec3 tone(float u){ vec4 c = mix(c1, c2, u); vec3 k = c.rgb * c.rgb; return mix(k * c.a * uDim, uCol * (0.55 + 0.45 * c.a), uLit); }`;
const LIGHT = `vec3 lit(vec3 c, vec3 n){ float d = max(dot(n, vec3(0.3637, 0.5819, 0.7274)), 0.0), b = max(dot(n, vec3(-0.7428, -0.3714, 0.5571)), 0.0);
    return c * (0.16 + 0.17 * (n.y * 0.5 + 0.5) + 1.02 * d) + c * vec3(0.10, 0.26, 0.5) * b; }`;
const CUT = `if (abs(vY - uY) > uH) discard;`;
const bandMat = (o = {}) => new THREE.ShaderMaterial({ uniforms: { uX: { value: 1 }, uDim: { value: 1 }, uEye: { value: new THREE.Vector3() }, uBody: { value: new THREE.Vector4(0, 1, 0, 0) }, uR: { value: 1 }, uPush: { value: 0 }, uMin: { value: 0.5 }, uPx: { value: 1 }, uLit: { value: 0 }, uCol: { value: new THREE.Color() }, uA: { value: 1 }, uGlow: { value: 0 }, uY: { value: 0 }, uH: { value: 1e4 } },
  vertexShader: `${CURVE} varying float vV; varying vec3 vS, vN;
    void main(){ float u = position.x; vec3 p = at(u), t = along(u); vec4 m = modelViewMatrix * vec4(p, 1.0); vec3 T = normalize(normalMatrix * t), e = normalize(-m.xyz), s = cross(T, e); float l = length(s); s = l > 1e-3 ? s / l : vec3(1.0, 0.0, 0.0); vec3 n = cross(s, T);
      float r = max(uR, uMin * -m.z / uPx); m.xyz += s * position.y * r + e * uPush + T * (position.x - 0.5) * r * 0.5; vV = position.y; vS = s; vN = n; vC = tone(u); vY = p.y; gl_Position = away(p1) ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * m; }`,
  fragmentShader: `uniform float uA, uGlow, uX, uY, uH; varying vec3 vC; varying float vV, vY; varying vec3 vS, vN; ${LIGHT}
    void main(){ ${CUT} float k = sqrt(max(0.0, 1.0 - vV * vV)); vec3 n = normalize(vS * vV + vN * k); gl_FragColor = vec4((lit(vC, n) * (0.35 + 0.65 * k) + vC * uGlow) * uX, uA); }`, side: THREE.DoubleSide, toneMapped: false, ...o });
// a nucleosome for every 200 letters: five to a point of the thread, in a loose zigzag around its middle line; hash keeps them where they are from frame to frame
const BEAD = `uniform float uBase, uZ, uY, uH; float hash(float n){ return fract(sin(mod(n, 6971.0) * 12.9898) * 43758.5453); }
  vec3 bead(float k, out float h){ float u = k / 5.0, m = (uBase + float(gl_InstanceID)) * 5.0 + k; vec3 t = normalize(along(u)), r = abs(t.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0), n = normalize(cross(t, r)), b = cross(t, n); h = hash(m);
    float w = mod(m * 2.62, 6.28318) + 1.3 * h; return at(u) + (n * cos(w) + b * sin(w)) * uZ * (0.8 + 0.5 * hash(m + 0.5)); }`;
const beadMat = (o = {}) => new THREE.ShaderMaterial({ uniforms: { uX: { value: 1 }, uDim: { value: 1 }, uEye: { value: new THREE.Vector3() }, uBody: { value: new THREE.Vector4(0, 1, 0, 0) }, uR: { value: 1 }, uPush: { value: 0 }, uPx: { value: 1 }, uLit: { value: 0 }, uCol: { value: new THREE.Color() }, uA: { value: 1 }, uGlow: { value: 0 }, uY: { value: 0 }, uH: { value: 1e4 }, uBase: { value: 0 }, uZ: { value: 0 } },
  vertexShader: `${CURVE} ${BEAD} void main(){ float h; vec3 p = bead(position.x, h); vec4 m = modelViewMatrix * vec4(p, 1.0); m.xyz += normalize(-m.xyz) * uPush; vC = tone(position.x / 5.0) * (0.88 + 0.24 * h); vY = p.y; gl_Position = projectionMatrix * m; if ((c1.a < 0.07 && uLit < 0.5) || abs(vY - uY) > uH || away(p1)) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 2.0 * uR * uPx / -m.z; }`,
  fragmentShader: `uniform float uA, uGlow, uX, uY, uH; varying vec3 vC; varying float vY; ${LIGHT} void main(){ ${CUT} vec2 q = gl_PointCoord * 2.0 - 1.0; q.y = -q.y; float d = dot(q, q); if (d > 1.0) discard; vec3 n = vec3(q, sqrt(1.0 - d)); gl_FragColor = vec4((lit(vC, n) * (0.4 + 0.6 * n.z) + vC * uGlow) * uX, uA); }`, toneMapped: false, ...o });
const linkMat = (o = {}) => new THREE.ShaderMaterial({ uniforms: beadMat().uniforms, vertexShader: `${CURVE} ${BEAD} void main(){ float h; vec3 p = bead(position.x, h); vec4 m = modelViewMatrix * vec4(p, 1.0); m.xyz += normalize(-m.xyz) * uPush; vC = tone(position.x / 5.0); vY = p.y; gl_Position = away(p1) || c1.a < 0.07 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * m; }`,
  fragmentShader: `uniform float uA, uY, uH; varying vec3 vC; varying float vY; void main(){ ${CUT} gl_FragColor = vec4(vC * 0.8, uA); }`, toneMapped: false, ...o });
// the shape of one piece of thread: k steps along it, two sides
const band = (k) => { const p = [], x = []; for (let i = 0; i <= k; i++) { p.push(i / k, -1, 0, i / k, 1, 0); if (i) { const a = i * 2 - 2; x.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } } return [p, x]; };
const SHAPES = { mid: band(2), near: band(3), bead: [[0, 1, 2, 3, 4].flatMap((k) => [k, 0, 0])], link: [[0, 1, 2, 3, 4, 5].flatMap((k) => [k, 0, 0]), [0, 1, 1, 2, 2, 3, 3, 4, 4, 5]] };

// one drawn stretch of a thread; it only points into the thread's list, so a stretch costs no memory and can be moved to another gene at once
class Stretch {
  constructor(shape, B, mat, kind = THREE.Mesh) {
    this.g = new THREE.InstancedBufferGeometry(); this.B = B; const g = this.g; this.use(shape);
    this.o = new kind(g, mat); this.o.frustumCulled = false; this.o.visible = false; this.i0 = -1;
  }
  use(shape) { if (this.shape === shape) return; this.shape = shape; const q = this.B.shapes[shape] || (this.B.shapes[shape] = (([p, x]) => [new THREE.Float32BufferAttribute(p, 3), x ? new THREE.Uint16BufferAttribute(x, 1) : null])(SHAPES[shape])); this.g.setAttribute('position', q[0]); this.g.setIndex(q[1]); }
  // points i0 … i1 of the thread
  set(i0, i1) {
    const B = this.B, n = Math.min(i1, B.n - 1) - i0; if (n < 1) { this.g.instanceCount = 0; return; }
    if (i0 !== this.i0) { this.i0 = i0; for (let k = 0; k < 4; k++) this.g.setAttribute('p' + k, new THREE.InterleavedBufferAttribute(B.pos, 3, (i0 + k) * 3)); this.g.setAttribute('c1', new THREE.InterleavedBufferAttribute(B.col, 4, i0 * 4, true)); this.g.setAttribute('c2', new THREE.InterleavedBufferAttribute(B.col, 4, (i0 + 1) * 4, true)); }
    this.g.instanceCount = n;
  }
}
let MATS = null;
function materials() {
  if (MATS) return MATS;
  const X = { depthFunc: THREE.GreaterDepth, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }; // behind other DNA: the brighter colour counts, so many strands behind one another don't add up to a fog
  const M = MATS = { far: bandMat(), near: bandMat(), lit: bandMat({ transparent: true }), litX: bandMat(X), bead: beadMat(), link: linkMat(), litB: beadMat({ transparent: true }), litBX: beadMat(X), scaf: bandMat(X) };
  for (const k of ['lit', 'litX', 'litB', 'litBX', 'scaf']) M[k].uniforms.uLit.value = 1; M.scaf.uniforms.uCol.value.set('#ffa63d'); M.scaf.uniforms.uX.value = 0.16;
  return M;
}
// one tiny piece for every material, never seen: the page compiles what it finds in its scenes while nothing else is going on
export function seeds() {
  const g = new THREE.Group(), M = materials(), B = { n: 3, shapes: {}, pos: new THREE.InstancedInterleavedBuffer(new Float32Array(18), 3, 1), col: new THREE.InstancedInterleavedBuffer(new Uint8Array(16), 4, 1) };
  for (const k in M) { const q = new Stretch(k === 'link' ? 'link' : k.includes('B') || k === 'bead' ? 'bead' : 'mid', B, M[k], k === 'link' ? THREE.LineSegments : k.includes('B') || k === 'bead' ? THREE.Points : THREE.Mesh); q.set(0, 1); g.add(q.o); } g.visible = false; return g;
}
const srgb = (c) => [c.r, c.g, c.b].map((v) => Math.sqrt(Math.max(0, v)) * 255); // the shader squares it again
const MAXLIT = 48;
export class FibreView {
  // threads: the two chromatids; axis(k, t): { x, r } of chromatid k at the share t of its length; H: its length as drawn
  constructor({ threads, H, R, axis, stain }) {
    this.T = threads; this.H = H; this.R = R; this.group = new THREE.Group(); const a = this.a = threads[0].a; this.r = a * THREAD; this.stain = stain;
    const NT = 2048, AX = [0, 1].map((k) => { const A = new Float32Array(NT * 2 + 2); for (let i = 0; i <= NT; i++) { const f = axis(k, i / NT); A[i * 2] = f.x; A[i * 2 + 1] = f.r; } return A; }); this.axis = (k, y) => { const i = Math.min(NT, Math.max(0, Math.round((0.5 - y / H) * NT))) * 2; return [AX[k][i], AX[k][i + 1]]; };
    const shapes = {}; this.B = threads.map((T, k) => {
      const A = AX[k];
      const col = new Uint8Array((T.n + 1) * 4), sh = new Uint8Array(T.n); // how deep each point lies: the middle is dark
      for (let i = 0; i < T.n; i++) { const j = (i + 1) * 3, e = Math.min(NT, Math.max(0, Math.round((0.5 - T.P[j + 1] / H) * NT))) * 2, x = T.P[j] - A[e], z = T.P[j + 2], q = Math.sqrt(x * x + z * z) / Math.max(1e-3, A[e + 1]), t = Math.min(1, Math.max(0, (q - 0.5) / 0.42)), g = Math.min(1, Math.abs(T.P[j]) / (R * 0.34)); sh[i] = 255 * (0.2 + 0.8 * t * t * (3 - 2 * t)) * (0.3 + 0.7 * g * (2 - g)); }
      const K = this.K = Math.max(2, Math.round(T.n / 45000) + 1), m = Math.ceil(T.n / K), D = new Float32Array((m + 3) * 3); let L = 0;
      const P = T.P; for (let i = 0, j = 3; i < m; i++) { const e = Math.min(T.n, i * K + K) * 3 + 3, w = 3 / (e - j); let x = 0, y = 0, z = 0; for (; j < e; j += 3) { x += P[j]; y += P[j + 1]; z += P[j + 2]; } const o = i * 3 + 3; D[o] = x *= w; D[o + 1] = y *= w; D[o + 2] = z *= w; if (i) { x -= D[o - 3]; y -= D[o - 2]; z -= D[o - 1]; L += Math.sqrt(x * x + y * y + z * z); } } for (let d = 0; d < 3; d++) { D[d] = D[3 + d]; D[(m + 1) * 3 + d] = D[(m + 2) * 3 + d] = D[m * 3 + d]; }
      this.rFar = this.r * Math.sqrt(T.n * STEP * a / L);
      const far = { n: m, shapes, pos: new THREE.InstancedInterleavedBuffer(D, 3, 1), col: new THREE.InstancedInterleavedBuffer(new Uint8Array((m + 1) * 4), 4, 1) };
      const SP = new Float32Array((T.S.length + 3) * 3); for (let i = 0; i < T.S.length + 3; i++) SP.set(T.S[Math.min(T.S.length - 1, Math.max(0, i - 1))], i * 3);
      const scaf = { n: T.S.length, shapes, pos: new THREE.InstancedInterleavedBuffer(SP, 3, 1), col: new THREE.InstancedInterleavedBuffer(new Uint8Array((T.S.length + 1) * 4).fill(255), 4, 1) };
      return { n: T.n, sh, far, scaf, shapes, pos: new THREE.InstancedInterleavedBuffer(T.P, 3, 1), col: new THREE.InstancedInterleavedBuffer(col, 4, 1) };
    });
    this.M = materials();
    this.S = this.B.map((B) => { const s = { far: new Stretch('mid', B.far, this.M.far), near: new Stretch('near', B, this.M.near), bead: new Stretch('bead', B, this.M.bead, THREE.Points), link: new Stretch('link', B, this.M.link, THREE.LineSegments) }; for (const k in s) { this.group.add(s[k].o); s[k].o.renderOrder = 1; } for (const k of ['bead', 'link']) s[k].o.onBeforeRender = (r, sc, c, g, m) => { m.uniforms.uBase.value = s[k].i0; m.uniformsNeedUpdate = true; }; return s; });
    this.Z = this.B.map((B) => { const q = new Stretch('mid', B.scaf, this.M.scaf); q.set(0, B.scaf.n - 1); q.o.visible = true; q.o.renderOrder = 2; this.group.add(q.o); return q; });
    this.lit = new Map(); this.pool = [];
  }
  // colours: every gene in the colour of its type, neighbours in three shades; DNA without a gene in the grey of its band. Long genes first, so that a short one inside a long one is seen.
  // own: for every point the gene that coloured it, the same one that pointing at it finds
  // measured: with a patient table the colour is a value, so it is not shaded, and the changed genes lie on top
  paint(genes, measured) {
    const n = this.T[0].n, C = new Uint8Array(n * 3), own = this.own = new Int32Array(n).fill(-1); let i = 0; for (const [end, c] of this.stain) { const e = Math.min(n, Math.round(end / KB)); for (; i < e; i++) { C[i * 3] = c[0]; C[i * 3 + 1] = c[1]; C[i * 3 + 2] = c[2]; } }
    const k = new Map(), L = this.genes = genes.slice().sort((a, b) => (measured ? (a.pri >= 20) - (b.pri >= 20) : 0) || b.len - a.len);
    L.forEach((g, q) => { const sh = measured ? 0 : g.gi % 3, t = g.color + sh; let c = k.get(t); if (!c) k.set(t, c = srgb(new THREE.Color(g.color).multiplyScalar([0.8, 0.5, 0.3][sh]))); g.c8 = c; const [i0, i1] = this.range(g, 3); for (let j = i0; j <= i1 && j < n; j++) own[j] = q; });
    // a gene that lies wholly under shorter ones gets a thousand letters back, from the one among them that has most
    const has = new Int32Array(L.length); for (let j = 0; j < n; j++) if (own[j] >= 0) has[own[j]]++;
    if (!measured) L.forEach((g, q) => { if (has[q]) return; const [i0, i1] = this.range(g, 3), m = (i0 + i1) / 2; let b = -1, bs = 0; for (let j = i0; j <= i1 && j < n; j++) { const v = has[own[j]] - Math.abs(j - m) * 1e-4; if (has[own[j]] > 1 && v > bs) { bs = v; b = j; } } if (b >= 0) { has[own[b]]--; own[b] = q; has[q] = 1; } });
    for (let j = 0; j < n; j++) if (own[j] >= 0) { const c = L[own[j]].c8; C[j * 3] = c[0]; C[j * 3 + 1] = c[1]; C[j * 3 + 2] = c[2]; }
    // from far away one point stands for several: the gene with the least to show gives the colour, so that none is lost
    const K = this.K, F0 = this.B[0].far, pickF = new Int32Array(F0.n); for (let i = 0; i < F0.n; i++) { let b = i * K, o = own[b]; for (let j = i * K + 1; j < Math.min(n, i * K + K); j++) if (own[j] >= 0 && (o < 0 || has[own[j]] < has[o])) { o = own[j]; b = j; } pickF[i] = b; }
    for (const B of this.B) { const A = B.col.array, sh = B.sh; for (let i = 0, j = 0, q = 0; i < n; i++, j += 3, q += 4) { A[q] = C[j]; A[q + 1] = C[j + 1]; A[q + 2] = C[j + 2]; A[q + 3] = sh[i]; } A.copyWithin(n * 4, (n - 1) * 4, n * 4); B.col.needsUpdate = true;
      const F = B.far, E = F.col.array; for (let i = 0; i <= F.n; i++) for (let m = 0, j = pickF[Math.min(i, F.n - 1)] * 4; m < 4; m++) E[i * 4 + m] = A[j + m]; F.col.needsUpdate = true; }
  }
  // the points a gene covers; min: in thousands of letters, for those too short to be seen
  range(g, min = 3) { const c = g.bp / KB, h = Math.max(min, g.len / KB) / 2; const i0 = Math.max(0, Math.min(this.T[0].n - 2, Math.floor(c - h))); return [i0, Math.min(this.T[0].n - 1, Math.max(i0 + 1, Math.ceil(c + h) - 1))]; }
  slot() { const s = this.pool.pop(); if (s) return s; const o = { A: 0, col: new THREE.Color(), k: [] }; for (const B of this.B) { const q = { lit: new Stretch('mid', B, this.M.lit), litX: new Stretch('mid', B, this.M.litX), litF: new Stretch('mid', B.far, this.M.lit), litFX: new Stretch('mid', B.far, this.M.litX), litB: new Stretch('bead', B, this.M.litB, THREE.Points), litBX: new Stretch('bead', B, this.M.litBX, THREE.Points) }; for (const k in q) { const X = k.endsWith('X'); q[k].o.renderOrder = X ? 2 : 3; // first what shines through the plain thread, then what lies open: that stays crisp
        q[k].o.onBeforeRender = (r, sc, c, g, m) => { const u = m.uniforms; u.uCol.value.copy(o.col); u.uA.value = X ? 1 : o.A; u.uX.value = X ? o.x * o.A : 1; u.uGlow.value = o.glow; if (u.uBase) u.uBase.value = q[k].i0; m.uniformsNeedUpdate = true; }; this.group.add(q[k].o); } o.k.push(q); } return o; }
  // which genes shine: list of { key, g, color, glow, x } (x: how strongly they show through the DNA in front); the others fade
  light(L) {
    const want = new Set(); for (const e of L) { want.add(e.key); let s = this.lit.get(e.key); if (!s) { if (this.lit.size >= MAXLIT) continue; s = this.slot(); s.A = 0; const [a, b] = this.range(e.g, e.min || 3); for (const q of s.k) for (const k in q) { const f = k.startsWith('litF') ? this.K : 1; q[k].i0 = -1; q[k].set(Math.floor(a / f), Math.ceil(b / f)); } s.i = [a, b]; s.far = b - a >= 4 * this.K; this.lit.set(e.key, s); } s.want = 1; s.col.set(e.color).multiplyScalar(e.k || 1); s.glow = e.glow == null ? 0.12 : e.glow; s.x = e.x == null ? 0.3 : e.x; }
    for (const [k, s] of this.lit) if (!want.has(k)) s.want = 0;
  }
  // i0, i1: the points in view; beads: 0 = thread, 1 = nucleosomes; px: pixels per unit at distance 1
  frame(dt, { bp0, bp1, dim = 0, scaf = true, links = true, eye, body, y = 0, h = 1e4, beads = 0, px, wide }) { // wide: how many pixels wide the thread would be
    const near = wide > 3.4, shape = wide > 9 ? 'near' : 'mid';
    const Q = 500, r = this.r, M = this.M, zig = this.a * 0.27, rb = this.a * 0.25; // a ball of 11 nm where a is 22.8 nm
    M.scaf.uniforms.uR.value = this.R * 0.042;
    this.dim = (this.dim || 0) + (dim - (this.dim || 0)) * Math.min(1, dt * 6);
    for (const k in M) { const u = M[k].uniforms; u.uDim.value = 1 - 0.55 * this.dim; u.uEye.value.copy(eye); u.uBody.value.set(...body); u.uPx.value = px; u.uY.value = y; u.uH.value = h; }
    for (const k of ['far', 'near', 'bead', 'link']) M[k].uniforms.uH.value = h + 0.4; // the thread goes on behind the edge of the opening
    const thin = 1 - 0.92 * Math.max(0, beads * 2 - 1), ball = Math.min(1, beads * 2), hr = near ? r * 1.25 : this.rFar * 0.9; M.far.uniforms.uR.value = this.rFar; M.near.uniforms.uR.value = r * thin; M.lit.uniforms.uR.value = M.litX.uniforms.uR.value = hr * thin; M.lit.uniforms.uPush.value = M.litX.uniforms.uPush.value = hr * 0.5; M.lit.uniforms.uMin.value = M.litX.uniforms.uMin.value = 1.1;
    for (const k of ['bead', 'link', 'litB', 'litBX']) { const u = M[k].uniforms; u.uZ.value = zig; u.uR.value = rb * ball * (k[0] === 'l' && k !== 'link' ? 1.18 : 1); u.uPush.value = k[0] === 'l' && k !== 'link' ? rb * 0.5 : 0; }
    for (const z of this.Z) z.o.visible = scaf;
    const n = this.T[0].n, i0 = Math.max(0, Math.floor(bp0 / KB / Q) * Q), i1 = Math.min(n - 1, Math.ceil(bp1 / KB / Q) * Q);
    for (const s of this.S) { s.far.o.visible = !near; s.near.o.visible = near && beads < 0.9; s.bead.o.visible = beads > 0.02; s.link.o.visible = links && beads > 0.5; for (const k in s) if (s[k].o.visible) { if (k === 'far') s[k].set(Math.floor(i0 / this.K), Math.ceil(i1 / this.K)); else { if (k === 'near') s[k].use(shape); s[k].set(i0, i1); } } }
    for (const [key, s] of this.lit) { s.A += (s.want - s.A) * Math.min(1, dt * (s.want ? 7 : 4)); if (!s.want && s.A < 0.02) { for (const q of s.k) for (const k in q) q[k].o.visible = false; this.lit.delete(key); this.pool.push(s); continue; } const see = s.i[1] >= i0 && s.i[0] <= i1; for (const q of s.k) { q.lit.use(shape); q.litX.use(shape); const f = !near && s.far; q.litF.o.visible = see && f; q.litFX.o.visible = see && f && s.x > 0; q.lit.o.visible = see && !f && beads < 0.98; q.litX.o.visible = q.lit.o.visible && s.x > 0; q.litB.o.visible = see && beads > 0.02; q.litBX.o.visible = see && beads > 0.02 && s.x > 0; } }
  }
  // everything drawable for one picture, so that the graphics card has the data and the shaders before they are needed; returns the way back
  warm() {
    const all = [], s = this.slot(); for (const k of [...this.S, ...s.k]) for (const q in k) all.push(k[q]); const was = all.map((q) => q.o.visible); for (const q of all) { q.i0 = -1; q.set(0, 1); q.o.visible = true; }
    return () => { all.forEach((q, i) => { q.o.visible = was[i]; q.i0 = -1; }); this.pool.push(s); };
  }
  // the thousand letters under the pointer: of all points whose thread is drawn there the one in front; if the pointer is in a gap, the nearest within a few pixels. M: local → clip matrix elements; px: pixels per unit at distance 1
  pick(M, x, y, W, Hh, bp0, bp1, yc, h, px) {
    let best = -1, bs = Infinity, near = -1, ns = 49; const i0 = Math.max(0, Math.floor(bp0 / KB)), i1 = Math.min(this.T[0].n, Math.ceil(bp1 / KB)), r = this.a * 0.62 * px; // W, Hh: half the window
    for (const T of this.T) { const P = T.P; for (let i = i0, j = (i0 + 1) * 3; i < i1; i++, j += 3) { const a = P[j], b = P[j + 1], c = P[j + 2]; if (Math.abs(b - yc) > h) continue; const w = M[3] * a + M[7] * b + M[11] * c + M[15]; if (w <= 0) continue; const dx = ((M[0] * a + M[4] * b + M[8] * c + M[12]) / w + 1) * W - x; if (dx > 60 || dx < -60) continue; const dy = (1 - (M[1] * a + M[5] * b + M[9] * c + M[13]) / w) * Hh - y, d = dx * dx + dy * dy, q = Math.max(1.5, r / w); if (d < q * q) { if (w < bs) { bs = w; best = i; } } else if (best < 0 && d < ns) { ns = d; near = i; } } }
    if (best < 0) best = near; return best < 0 ? null : { bp: (best + 0.5) * KB, gene: this.own[best] >= 0 ? this.genes[this.own[best]].gi : -1 };
  }
  dispose() { const g = new Set(); this.group.traverse((o) => { if (o.geometry) g.add(o.geometry); }); this.pool.forEach((s) => s.k.forEach((q) => { for (const k in q) g.add(q[k].g); })); g.forEach((x) => x.dispose()); this.group.clear(); this.lit.clear(); this.pool = []; }
}
