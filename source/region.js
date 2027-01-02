// Level 5 for the non-coding parts of a gene: promoter, 5′ UTR, 3′ UTR, termination region.
// Top: an overview track of the whole part (CpG sites, CpG islands, clock CpGs, sequence landmarks).
// Bottom: a magnifier — the real bases under the lens, as a DNA double helix (promoter, terminator)
// or a single RNA strand (UTRs, which are read as mRNA). Scroll or drag slides the lens.
import * as THREE from 'three';
import { Binders, grooveFrame, pickPlaces } from './tfscene.js';
import { Trough, spans } from './elscene.js';
import { Skyline } from './impactscene.js';
import { ink as impCol, topShare } from './impact.js';
import { TYPES, elName } from './elements.js';
import { RCOL, Turntable } from './anatomy.js';
import { Beads } from './beads.js';
import { Vees, BEND } from './vee.js';

export const REGION_TITLE = { promoter: 'Promoter', utr5: '5′ UTR', utr3: '3′ UTR', terminator: 'Termination region' };
export const BASE_COL = { A: '#5ee08a', T: '#ff6b6b', U: '#ff6b6b', G: '#ffcf5a', C: '#4aa8ff', N: '#56708f' };
export const COMP = { A: 'T', T: 'A', G: 'C', C: 'G', N: 'N' };
export const FLANK_BP = 1000;

// The pieces of a gene part in transcription order, as genomic [a, b] ranges (1-based, inclusive).
export function partPieces(part, g, st, chrLen) {
  const plus = (st ? st.strand : g[5]) === 1;
  const txS = st ? Math.min(...st.exons.map((e) => e[0])) : g[3];
  const txE = st ? Math.max(...st.exons.map((e) => e[1])) : g[4];
  let P = [];
  if (part === 'promoter') P = plus ? [[txS - FLANK_BP, txS - 1]] : [[txE + 1, txE + FLANK_BP]];
  else if (part === 'terminator') P = plus ? [[txE + 1, txE + FLANK_BP]] : [[txS - FLANK_BP, txS - 1]];
  else if (st && st.cds) {
    const [cs, ce] = st.cds, low = (part === 'utr5') === plus;
    for (const [a, b] of st.exons) { if (low) { if (a < cs) P.push([a, Math.min(b, cs - 1)]); } else if (b > ce) P.push([Math.max(a, ce + 1), b]); }
    P.sort((x, y) => x[0] - y[0]); if (!plus) P.reverse();
  }
  P = P.map(([a, b]) => [Math.max(1, a), chrLen ? Math.min(chrLen, b) : b]).filter(([a, b]) => b >= a);
  return { pieces: P, plus, len: P.reduce((s, [a, b]) => s + b - a + 1, 0) };
}
// genomic position → offset along the part (0-based, transcription order); −1 if outside
export function toOffset(geo, pos) {
  let o = 0;
  for (const [a, b] of geo.pieces) { if (pos >= a && pos <= b) return o + (geo.plus ? pos - a : b - pos); o += b - a + 1; }
  return -1;
}
export function toGenomic(geo, o) {
  for (const [a, b] of geo.pieces) { const n = b - a + 1; if (o < n) return geo.plus ? a + o : b - o; o -= n; }
  return -1;
}

// ── sequence analysis (all from the sequence itself) ──
const PAS_VARIANTS = ['AGTAAA', 'TATAAA', 'CATAAA', 'GATAAA', 'AATATA', 'AATACA', 'AATAGA', 'ACTAAA', 'AAGAAA', 'AATGAA'];
export function analyse(part, seq, ctx = {}) {
  const out = { feats: [], cpgs: [], facts: [] };
  if (!seq) return out;
  const n = seq.length; let gc = 0, c = 0, g = 0, nn = 0;
  for (let i = 0; i < n; i++) { const b = seq[i]; if (b === 'G') { g++; gc++; } else if (b === 'C') { c++; gc++; } else if (b === 'N') nn++; if (b === 'C' && seq[i + 1] === 'G') out.cpgs.push(i); }
  const eff = Math.max(1, n - nn);
  out.gc = gc / eff; out.oe = c && g ? out.cpgs.length * eff / (c * g) : 0;
  const add = (o, len, k, label, major) => out.feats.push({ o, len, k, label, major });
  if (part === 'promoter') {
    add(n, 0, 'tss', 'Transcription start', true);
    // TATA box (TATAWAW core of the TATAWAWR consensus) in the classic window, ~40–20 bp upstream of the start
    const re = /TATA[AT]A[AT]/g; let m; out.tata = null;
    const w0 = Math.max(0, n - 40), sub = seq.slice(w0, Math.max(w0, n - 18));
    while ((m = re.exec(sub))) { out.tata = { o: w0 + m.index, s: m[0] }; re.lastIndex = m.index + 1; }
    if (out.tata) add(out.tata.o, 7, 'tata', 'TATA box', true);
    // CpG-island test on the 500 bp nearest the start (Gardiner-Garden & Frommer criteria)
    const px5 = seq.slice(-500); let g5 = 0, c5 = 0, cg5 = 0;
    for (let i = 0; i < px5.length; i++) { const b = px5[i]; if (b === 'G') g5++; else if (b === 'C') { c5++; if (px5[i + 1] === 'G') cg5++; } }
    out.prox = { gc: (g5 + c5) / Math.max(1, px5.length), oe: c5 && g5 ? cg5 * px5.length / (c5 * g5) : 0, n: px5.length };
  } else if (part === 'utr5') {
    add(n, 0, 'atg', 'Start codon', true);
    out.uatg = [];
    for (let i = seq.indexOf('ATG'); i >= 0; i = seq.indexOf('ATG', i + 1)) { out.uatg.push(i); add(i, 3, 'uatg', 'upstream ATG', false); }
    if (ctx.cds) { // Kozak: positions −6…−1 from the UTR, +1…+4 from the coding sequence
      const k = seq.slice(-6).padStart(6, '·') + ctx.cds.slice(0, 4);
      const m3 = k[3] === 'A' || k[3] === 'G', p4 = k[9] === 'G';
      out.kozak = { s: k, strength: m3 && p4 ? 'strong' : m3 || p4 ? 'adequate' : 'weak', m3, p4 };
    }
  } else if (part === 'utr3') {
    add(0, 0, 'stop', 'Stop codon', true);
    out.pas = null; const tail = 50, from = Math.max(0, n - tail);
    for (const hex of ['AATAAA', 'ATTAAA'].concat(PAS_VARIANTS)) {
      const i = seq.lastIndexOf(hex); if (i >= from) { out.pas = { o: i, s: hex, fromEnd: n - i, canonical: hex === 'AATAAA' || hex === 'ATTAAA' }; break; }
    }
    if (out.pas) add(out.pas.o, 6, 'pas', 'Poly(A) signal', true);
    add(n, 0, 'end', 'Poly(A) site', true);
    out.are = [];
    for (let i = seq.indexOf('ATTTA'); i >= 0; i = seq.indexOf('ATTTA', i + 1)) { out.are.push(i); add(i, 5, 'are', 'AUUUA', false); }
  } else if (part === 'terminator') {
    add(0, 0, 'end', 'Poly(A) site', true);
    const head = seq.slice(0, 40); let gt = 0; for (const b of head) if (b === 'G' || b === 'T') gt++;
    out.dse = { gt: gt / Math.max(1, head.length) };
    // most G/T-rich 10-nt stretch in the first 40 nt
    let best = -1, bs = -1; for (let i = 0; i + 10 <= head.length; i++) { let s = 0; for (let j = i; j < i + 10; j++) if (head[j] === 'G' || head[j] === 'T') s++; if (s > bs) { bs = s; best = i; } }
    if (best >= 0 && bs >= 7) { out.dse.o = best; out.dse.s = head.slice(best, best + 10); add(best, 10, 'dse', 'GU-rich element', true); }
  }
  (ctx.juncs || []).forEach((o) => add(o, 0, 'junc', 'Exon junction', false));
  return out;
}

// ── intrinsic (sequence-directed) curvature ──
// Wedge model (Bolshoy, McNamara, Harrington & Trifonov 1991, PNAS 88:2312): every base-pair step tilts the helix by its own
// roll and tilt and turns it by its own twist, estimated from gel-mobility and circularisation data on 54 DNA fragments.
// Values as tabulated by Goodsell & Dickerson 1994 (Nucleic Acids Res. 22:5497, Table 1); a complementary step (e.g. TT for
// AA) has the same roll and twist and the opposite tilt. Steps in phase with the helical repeat add up into curvature
// (AA/TT steps, i.e. A-tracts, most of all); out of phase they cancel. The same model underlies the CURVATURE program used to
// map bend sites in MYC and the globin genes.
const WEDGE = { AA: [-6.5, 3.2, 35.62], GA: [-2.7, -4.6, 36.9], AG: [8.4, -0.3, 27.7], GG: [1.2, -1.8, 33.67], AT: [2.6, 0, 31.5],
  AC: [-0.9, -0.7, 34.4], GC: [-5, 0, 40], TA: [0.9, 0, 36], CA: [1.6, 3.1, 34.5], CG: [6.7, 0, 29.8] };
const CMPL = { A: 'T', T: 'A', G: 'C', C: 'G' };
export function wedgeStep(a, b) { const w = WEDGE[a + b]; if (w) return w; const c = WEDGE[(CMPL[b] || 'N') + (CMPL[a] || 'N')]; return c ? [c[0], -c[1], c[2]] : [0, 0, 34.3]; }
const D2R = Math.PI / 180;
export function mmul(A, B) { const C = new Float64Array(9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) C[i * 3 + j] = A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j]; return C; }
export function rotAxis(x, y, z, ang) {
  const n = Math.hypot(x, y, z); if (n < 1e-12 || Math.abs(ang) < 1e-12) return Float64Array.of(1, 0, 0, 0, 1, 0, 0, 0, 1);
  x /= n; y /= n; z /= n; const c = Math.cos(ang), s = Math.sin(ang), t = 1 - c;
  return Float64Array.of(t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c);
}
export const BEND_MIN = 25; // degrees within 31 bp that count as a bend site
// Base-pair frames along the sequence: X (towards the major groove), Y (long axis, towards strand 1), Z (helix axis), and
// origins P (rise 1 per bp). Then the helix axis smoothed over one turn (11 bp), its bend over ±15 bp, and bend sites.
export function bendModel(seq) {
  if (!seq) return null;
  const n = seq.length, X = new Float32Array(n * 3), Y = new Float32Array(n * 3), Z = new Float32Array(n * 3), P = new Float32Array(n * 3);
  let M = Float64Array.of(1, 0, 0, 0, 1, 0, 0, 0, 1), o = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) { X[i * 3 + k] = M[k * 3]; Y[i * 3 + k] = M[k * 3 + 1]; Z[i * 3 + k] = M[k * 3 + 2]; P[i * 3 + k] = o[k]; }
    if (i === n - 1) break;
    const [r, t, w] = wedgeStep(seq[i], seq[i + 1]), half = rotAxis(0, 0, 1, w / 2 * D2R), wedge = rotAxis(t, r, 0, Math.hypot(r, t) * D2R);
    const Mw = mmul(mmul(M, half), wedge);
    o = [o[0] + Mw[2], o[1] + Mw[5], o[2] + Mw[8]];
    M = mmul(Mw, half);
  }
  // helix axis: positions averaged over 11 bp
  const S = new Float32Array(n * 3), H = 5;
  for (let i = 0; i < n; i++) { let c = 0; const a = Math.max(0, i - H), b = Math.min(n - 1, i + H); for (let j = a; j <= b; j++) { S[i * 3] += P[j * 3]; S[i * 3 + 1] += P[j * 3 + 1]; S[i * 3 + 2] += P[j * 3 + 2]; c++; } S[i * 3] /= c; S[i * 3 + 1] /= c; S[i * 3 + 2] /= c; }
  const W = 15, curv = new Float32Array(n), sv = (i, j, out) => { out[0] = S[j * 3] - S[i * 3]; out[1] = S[j * 3 + 1] - S[i * 3 + 1]; out[2] = S[j * 3 + 2] - S[i * 3 + 2]; return out; };
  const u = [0, 0, 0], v = [0, 0, 0];
  for (let i = W; i < n - W; i++) {
    sv(i - W, i, u); sv(i, i + W, v);
    curv[i] = Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (Math.hypot(...u) * Math.hypot(...v) || 1)))) / D2R;
  }
  // bend sites: local peaks (±25 bp) of at least BEND_MIN°; each with the axis of its turn in a frame carried along the axis
  // without twist (parallel transport), so the sites keep their real directions relative to one another
  const T = new Float32Array(n * 3), U = new Float32Array(n * 3);
  let tu = [0, 1, 0];
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1); sv(a, b, u); const L = Math.hypot(...u) || 1; const t = [u[0] / L, u[1] / L, u[2] / L];
    let d = tu[0] * t[0] + tu[1] * t[1] + tu[2] * t[2]; tu = [tu[0] - d * t[0], tu[1] - d * t[1], tu[2] - d * t[2]];
    let m = Math.hypot(...tu); if (m < 1e-6) { tu = Math.abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]; d = tu[0] * t[0] + tu[1] * t[1] + tu[2] * t[2]; tu = [tu[0] - d * t[0], tu[1] - d * t[1], tu[2] - d * t[2]]; m = Math.hypot(...tu); }
    tu = [tu[0] / m, tu[1] / m, tu[2] / m];
    T.set(t, i * 3); U.set(tu, i * 3);
  }
  const sites = [];
  for (let i = W; i < n - W; i++) {
    if (curv[i] < BEND_MIN) continue;
    let peak = true; for (let j = Math.max(W, i - 25); j <= Math.min(n - W - 1, i + 25); j++) if (curv[j] > curv[i] || (curv[j] === curv[i] && j < i)) { peak = false; break; }
    if (!peak) continue;
    sv(i - W, i, u); sv(i, i + W, v);
    const ax = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], am = Math.hypot(...ax) || 1;
    const tt = [T[i * 3], T[i * 3 + 1], T[i * 3 + 2]], uu = [U[i * 3], U[i * 3 + 1], U[i * 3 + 2]];
    const vv = [tt[1] * uu[2] - tt[2] * uu[1], tt[2] * uu[0] - tt[0] * uu[2], tt[0] * uu[1] - tt[1] * uu[0]];
    sites.push({ o: i, deg: Math.round(curv[i] * 2) / 2, au: (ax[0] * uu[0] + ax[1] * uu[1] + ax[2] * uu[2]) / am, av: (ax[0] * vv[0] + ax[1] * vv[1] + ax[2] * vv[2]) / am });
  }
  const gaps = sites.slice(1).map((x, k) => x.o - sites[k].o);
  return { n, X, Y, Z, P, curv, sites, maxDeg: curv.reduce((a, b) => (b > a ? b : a), 0), meanGap: gaps.length ? gaps.reduce((a, b) => a + b, 0) / gaps.length : 0 };
}

// reference-methylation colour ramp: open / unmethylated (cyan) → half (pale) → methylated (orange); grey = no reference data
const M_LO = new THREE.Color('#3fd4ff'), M_MID = new THREE.Color('#f4f1ff'), M_HI = new THREE.Color('#ff7a1f'), M_NONE = new THREE.Color('#5a6f8c');
export function methColor(v, out = new THREE.Color()) {
  if (v == null || v < 0) return out.copy(M_NONE);
  return v < 0.5 ? out.lerpColors(M_LO, M_MID, v * 2) : out.lerpColors(M_MID, M_HI, (v - 0.5) * 2);
}
export const METH_CSS = 'linear-gradient(90deg,#3fd4ff,#f4f1ff 50%,#ff7a1f)';
export const FEAT_COL = { bend: BEND, tss: '#5ee08a', tata: '#ff9de2', atg: '#7fffd4', uatg: '#b6ffe9', stop: '#ff8a8a', pas: '#ff9de2', end: '#ffd27f', are: '#ffb3c7', dse: '#ffcf7a', junc: '#c7a6ff' };
function px(v, cam) { const p = v.clone().project(cam); return [(p.x * 0.5 + 0.5) * innerWidth, (-p.y * 0.5 + 0.5) * innerHeight, p.z]; }
function lights(scene) {
  scene.add(new THREE.HemisphereLight('#cfe8ff', '#071a33', 1.3));
  const d = new THREE.DirectionalLight('#ffffff', 2.0); d.position.set(4, 10, 12); scene.add(d);
  const r = new THREE.DirectionalLight('#4aa8ff', 1.0); r.position.set(-6, -5, -8); scene.add(r);
}

export class RegionScene {
  constructor(layer, onPos) {
    this.layer = layer; this.onPos = onPos;
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color('#03142a');
    this.camera = new THREE.PerspectiveCamera(36, innerWidth / innerHeight, 0.1, 400);
    lights(this.scene);
    this.t = 0; this.pointer = null; this.hover = -1; this.ray = new THREE.Raycaster(); this.ndc = new THREE.Vector2();
    this.L = 32; this.TY = 4.4; this.HY = -1.9;       // track length, track y, helix y
    this.N = 44; this.dx = 0.7; this.Rh = 1.3; this.twist = Math.PI * 2 / 10.5; this.groove = 2.4;
    this.c = 0; this.cT = 0; this.s = null; this.rna = false; this.len = 1;
    this.turn = new Turntable(); this.camBase = new THREE.Vector3(0, 3, 40); this._v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    // ── magnified helix: fixed slots, recoloured as the sequence slides through ──
    this.helix = new THREE.Group(); this.helix.position.y = this.HY; this.scene.add(this.helix);
    const N = this.N, slot = (i) => (i - (N - 1) / 2) * this.dx;
    this.slotP = []; // [p1, p2] local points of each slot
    for (let i = 0; i < N; i++) {
      const th = i * this.twist;
      this.slotP.push([new THREE.Vector3(slot(i), Math.cos(th) * this.Rh, Math.sin(th) * this.Rh), new THREE.Vector3(slot(i), Math.cos(th + this.groove) * this.Rh, Math.sin(th + this.groove) * this.Rh)]);
    }
    this.slotP0 = this.slotP.map(([a, b]) => [a.clone(), b.clone()]);
    this.slotA = this.slotP.map(([a]) => new THREE.Vector3(a.x, 0, 0)); this.slotA0 = this.slotA.map((v) => v.clone());
    this.bm = null; this.bent = false; this.upv = null; this.roll = 0;
    const bbCurve = (k) => { const pts = []; for (let i = -6; i <= (N - 1) * 6 + 6; i++) { const u = i / 6, th = u * this.twist + k * this.groove; pts.push(new THREE.Vector3(slot(0) + u * this.dx, Math.cos(th) * this.Rh, Math.sin(th) * this.Rh)); } return new THREE.CatmullRomCurve3(pts); };
    this.bbMat = [0, 1].map(() => new THREE.MeshStandardMaterial({ color: '#7fb8ff', roughness: 0.35, metalness: 0.15, emissive: '#1d4f8f', emissiveIntensity: 0.5, transparent: true }));
    this.bb = [0, 1].map((k) => { const m = new THREE.Mesh(new THREE.TubeGeometry(bbCurve(k), N * 8, 0.17, 10, false), this.bbMat[k]); this.helix.add(m); return m; });
    this.bbGeo0 = this.bb.map((m) => m.geometry);
    const halfGeo = new THREE.CylinderGeometry(0.115, 0.115, 1, 10);
    const rungMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4, emissive: '#ffffff', emissiveIntensity: 0.22 });
    this.rungA = new THREE.InstancedMesh(halfGeo, rungMat, N); this.rungB = new THREE.InstancedMesh(halfGeo, rungMat.clone(), N);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
    const place = (im, i, a, b) => { const d = b.clone().sub(a), l = d.length(); q.setFromUnitVectors(Y, d.normalize()); m4.compose(a.clone().add(b).multiplyScalar(0.5), q, new THREE.Vector3(1, l, 1)); im.setMatrixAt(i, m4); };
    this.placeRungs = () => { for (let i = 0; i < N; i++) { const [p1, p2] = this.slotP[i], mid = p1.clone().add(p2).multiplyScalar(0.5); place(this.rungA, i, p1, mid); place(this.rungB, i, mid, p2); } this.rungA.instanceMatrix.needsUpdate = true; this.rungB.instanceMatrix.needsUpdate = true; };
    this.placeRungs();
    for (let i = 0; i < N; i++) { this.rungA.setColorAt(i, new THREE.Color('#8fa8c8')); this.rungB.setColorAt(i, new THREE.Color('#8fa8c8')); }
    this.helix.add(this.rungA, this.rungB);
    // methyl marks: a small sphere on the C of each CpG in view (gold on clock CpGs)
    this.meth = new THREE.InstancedMesh(new THREE.SphereGeometry(0.2, 14, 10), new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#ffcf5a', emissiveIntensity: 0.6 }), N);
    this.meth.count = N; for (let i = 0; i < N; i++) { this.meth.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0)); this.meth.setColorAt(i, new THREE.Color('#ffcf5a')); }
    this.helix.add(this.meth);
    // ── overview track ──
    this.track = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, this.L, 6, 20), new THREE.MeshStandardMaterial({ color: '#5ee08a', roughness: 0.35, emissive: '#5ee08a', emissiveIntensity: 0.3 }));
    this.track.rotation.z = Math.PI / 2; this.track.position.y = this.TY; this.scene.add(this.track);
    this.ticks = new THREE.InstancedMesh(new THREE.BoxGeometry(0.035, 0.85, 0.12), new THREE.MeshBasicMaterial({ color: '#ffcf5a', transparent: true, opacity: 0.85 }), 3000);
    this.ticks.count = 0; this.scene.add(this.ticks);
    this.deco = new THREE.Group(); this.scene.add(this.deco);
    // lens on the track + callout lines down to the helix
    this.lens = new THREE.Mesh(new THREE.BoxGeometry(1, 1.25, 1.05), new THREE.MeshBasicMaterial({ color: '#dff1ff', transparent: true, opacity: 0.13, depthWrite: false }));
    this.lensEdge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1.25, 1.05)), new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9 }));
    this.lens.position.y = this.lensEdge.position.y = this.TY; this.scene.add(this.lens, this.lensEdge);
    this.callout = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Array(12).fill(0), 3)), new THREE.LineBasicMaterial({ color: '#bfe8ff', transparent: true, opacity: 0.35 }));
    this.scene.add(this.callout);
    this.helixHalo = new THREE.Mesh(new THREE.CylinderGeometry(this.Rh + 0.9, this.Rh + 0.9, N * this.dx + 1.2, 40, 1, true), new THREE.MeshBasicMaterial({ color: '#bfe8ff', transparent: true, opacity: 0.03, side: THREE.BackSide, depthWrite: false }));
    this.helixHalo.rotation.z = Math.PI / 2; this.helixHalo.position.y = this.HY; this.scene.add(this.helixHalo);
    this.tfs = new Binders(this.helix); this.tfSel = null; this.tfRoll = 0; this.tfTags = []; this.vees = new Vees(this.scene, 90, 0.05); this.veeL = []; this.beads = new Beads(this.scene, 120); this.beads.tall = 3; this.age = null; this.hoverAge = -1; this.E = null; this.elSel = null; this.elD = false; this.trA = new Trough(this.scene, 900); this.trB = new Trough(this.scene, 260); this.I = null; this.skyA = new Skyline(this.scene, 1200); this.skyB = new Skyline(this.scene, 220); this.skyFoot = 2.0; this.skyTall = 2.6; this.barFoot = 1.0;
    this.fit();
  }
  // regulatory elements (elements.js): [{ e, segs: [[first, last offset], …] }] by place along the part; null = layer off
  setElems(E) { this.E = E && E.length ? E : null; this.elD = true; if (!this.E) { this.trA.hide(); this.trB.hide(); } }
  selElem(e) { this.elSel = e; this.elD = true; }
  // predicted impact (impact.js): { top: highest score of each letter, −1 = none; three: (offset) => [{ to, v }] }; null = layer off
  setImpact(I) { this.I = I || null; this.skyD = true; if (!this.I) { this.skyA.hide(); this.skyB.hide(); } }
  impLine(o) { if (!this.I) return ''; const T = this.I.three(o); if (!T || !T.length) return ''; const m = Math.max(...T.map((q) => q.v)); return `<span>Impact ${T.map((q) => `<b class="impt" style="color:${impCol(q.v)}">${q.to} ${q.v.toFixed(1)}</b>`).join(' ')} · ${topShare(m)}</span><br>`; }
  stepImpact() {
    if (!this.I) return; const top = this.I.top, h = this.L / 2;
    if (this.skyD) { this.skyD = false; const n = 900, D = this.L / n, V = new Float32Array(n).fill(-1); for (let o = 0; o < top.length; o++) { if (top[o] < 0) continue; const a = Math.max(0, Math.floor((this.tx(o - 0.5) + h) / D)), b = Math.min(n - 1, Math.max(a, Math.ceil((this.tx(o + 0.5) + h) / D) - 1)); for (let j = a; j <= b; j++) if (top[o] > V[j]) V[j] = top[o]; }
      const S = []; V.forEach((v, j) => { if (v >= 0) S.push({ x0: j * D - h, x1: (j + 1) * D - h, v }); }); const fr = (x, p, t, u) => { p.set(x, this.TY, 0); t.set(1, 0, 0); u.set(0, 1, 0); }; this.skyA.begin(); for (const s of [20, 30]) this.skyA.line(-h, h, s, fr, this.skyFoot, this.skyTall); this.skyA.lay(S, fr, this.skyFoot, this.skyTall); this.skyA.end(); }
    const N = this.N, s = this.s, M = this.helix.matrixWorld, A = this.slotA, v = this._ev || (this._ev = new THREE.Vector3()), at = (u, p) => { const i = Math.max(0, Math.min(N - 2, Math.floor(u))); return p.lerpVectors(A[i], A[i + 1], u - i).applyMatrix4(M); }, fr = (u, p, t, up) => { at(u - 0.5, v); at(u + 0.5, t).sub(v).normalize(); at(u, p); up.set(0, 1, 0).addScaledVector(t, -t.y).normalize(); }, w = A[0].distanceTo(A[1]) * 0.24;
    this.skyB.begin(); for (let i = 0; i < N; i++) { const T = this.I.three(Math.round(s) + i); if (T && T.length) this.skyB.bars(i, T, fr, this.Rh + this.barFoot, this.barTall || 1.7, w); } this.skyB.end();
  }
  elAtO(o) { if (!this.E) return null; const w = Math.max(0, this.len / this.L * 0.09); let b = null, bd = w + 0.01; for (const q of this.E) for (const [a, z] of q.segs) { const d = o < a ? a - o : o > z ? o - z : 0; if (d < bd) { bd = d; b = q.e; } } return b; }
  elLine(o) { const e = this.elAtO(o); return e ? `<span style="color:${TYPES[e.t].col}">${elName(e)}</span><br>` : ''; }
  stepElems() {
    if (!this.E) return; const sel = this.elSel;
    if (this.elD) { this.elD = false; const S = this.E.flatMap((q) => q.segs.map((g) => ({ e: q.e, g }))), fr = (x, p, t, u) => { p.set(x, this.TY, 0); t.set(1, 0, 0); u.set(0, 1, 0); }, h = this.L / 2; this.trA.begin();
      for (const s of spans(S, (q) => [this.tx(q.g[0] - 0.5), this.tx(q.g[1] + 0.5)], -h, h, 0.15, sel)) { const a = Math.max(-h, s.a), b = Math.min(h, s.b); if (b > a) this.trA.add(s.q.e, a, b, fr, { rad: 1.02, half: 0.95, tilt: 0.35, step: 1, hot: !!sel && s.q.e.acc === sel.acc }); } this.trA.end(this.t); }
    const N = this.N, s = this.s, M = this.helix.matrixWorld, A = this.slotA, v = this._ev || (this._ev = new THREE.Vector3()), at = (u, p) => { const i = Math.max(0, Math.min(N - 2, Math.floor(u))); return p.lerpVectors(A[i], A[i + 1], u - i).applyMatrix4(M); }, fr = (u, p, t, up) => { at(u - 0.5, v); at(u + 0.5, t).sub(v).normalize(); at(u, p); up.set(0, 1, 0).addScaledVector(t, -t.y).normalize(); };
    this.trB.begin(); for (const q of this.E) for (const [o0, o1] of q.segs) { const a = o0 - s - 0.5, b = o1 - s + 0.5; if (b < -0.3 || a > N - 0.7) continue; this.trB.add(q.e, Math.max(-0.7, a), Math.min(N - 0.3, b), fr, { rad: this.Rh + 1.15, half: 0.72, tilt: 0.2, step: 1, alpha: 0.3, cut0: a < -0.7, cut1: b > N - 0.3, hot: !!sel && q.e.acc === sel.acc }); } this.trB.end(this.t); this.trA.mat.uniforms.t.value = this.t;
  }
  // measured CpGs and their methylation at the age on the slider (see ageing.js); null = layer off
  setAge(A, quiet) { this.age = A; this._tfk = ''; this._tfl = '?'; if (!A || !A.tf) this.tfSel = null; this.asDna(!!(A && A.tf)); this.beads.set(A); this.ageChanged = true; this.ageAt = new Map(); if (A) A.off.forEach((o, k) => { if (!A.mut || !this.ageAt.has(o) || k === A.sel) this.ageAt.set(o, k); }); (this.lolli || []).forEach((l) => { l.g.visible = !A; }); this.ticks.visible = !A && this.tickOn !== false; if (!quiet && this.s != null && this.info) this.refresh(this.s); }
  // a UTR is shown as RNA; factors sit on the DNA it is copied from, so with that layer on the magnifier shows the double strand
  asDna(on) { const r = !on && !!this.info && (this.info.part === 'utr5' || this.info.part === 'utr3'); if (r === this.rna || !this.bb) return; this.rna = r; this.bb[1].visible = this.rungB.visible = !r; this.bbMat[0].color.set(r ? '#c58bff' : '#7fb8ff'); this.bbMat[0].emissive.set(r ? '#5b2f9a' : '#1d4f8f'); }
  // ── transcription factors under the magnifier (tfscene.js) ── w: the chosen place; play: show how the factor finds it
  setTf(w, play) {
    this.tfSel = w; this._tfk = ''; if (!w || !play) { this.tfs.play = null; return; }
    const N = this.N, c = Math.max(N / 2, Math.min(Math.max(N / 2, this.len - N / 2), w.o)), a = c - N / 2, hot = [0.13, 0.86, 0.3, 0.72, 0.05, 0.95].map((q) => a + 2 + q * (N - 5)).filter((o) => Math.abs(o - w.o) > 8).slice(0, 2); w.from = w.o - a > N * 0.55 ? -6 : 6; this.tfs.search(w, hot);
  }
  stepTf(dt) {
    const A = this.age, N = this.N; if (!A || !A.tf) { if (this.tfs.L.some((x) => x.v)) this.tfs.clear(); if (this.tfRoll) { this.tfRoll *= Math.pow(0.02, dt); if (Math.abs(this.tfRoll) < 0.01) this.tfRoll = 0; } this.tfTags.forEach((e) => { e.style.display = 'none'; }); if (this._tfl) { this._tfl = ''; this.layer.classList.remove('tfl'); [this.let1, this.let2].forEach((L) => L && L.forEach((e) => e.classList.remove('tfon'))); } return; }
    const key = `${this.s}/${this.tfSel ? this.tfSel.k : -1}`; if (this._tfk !== key) { this._tfk = key; this.tfWant = pickPlaces(A.list, this.s - 0.4, this.s + N - 0.6, this.tfSel); }
    const w = this.tfSel; this.tfs.sel = w; this.tfs.update(dt, this.tfWant, A.fam, (o, p, q, force) => { const u = o - this.s; if (!force && (u < -0.4 || u > N - 0.6)) return false; return grooveFrame(this, u, p, q); });
    // turn the helix so that the chosen protein is on the upper side, a little towards the reader
    const x = w && this.tfs.find(w); if (x && !this.noRoll && grooveFrame(this, w.o - this.s, this._rp || (this._rp = new THREE.Vector3()), this._rq || (this._rq = new THREE.Quaternion()))) { const y = (this._ry || (this._ry = new THREE.Vector3())).set(0, x.side, 0).applyQuaternion(this._rq); let d = 0.62 - Math.atan2(y.z, y.y) - (this.rotBase || 0) - this.tfRoll; d = Math.atan2(Math.sin(d), Math.cos(d)); this.tfRoll += d * (1 - Math.pow(0.06, dt)); }
    // the letters of the chosen motif stand out once its factor sits there
    const lit = w && x && !x.path ? `${this.s}/${w.o0}/${w.o1}` : w ? `${this.s}/-` : '-'; if (this._tfl !== lit) { this._tfl = lit; const on = lit.split('/').length === 3; this.layer.classList.toggle('tfl', on); if (on) this.layer.style.setProperty('--tfc', A.fam(w).col); for (let i = 0; i < N; i++) { const h = on && this.s + i >= w.o0 && this.s + i <= w.o1; this.let1[i].classList.toggle('tfon', h); this.let2[i].classList.toggle('tfon', h); } }
  }
  // the middle of the chosen motif, if it is in view: the atoms open there
  tfMid() { const w = this.age && this.age.tf && this.tfSel, [a, b] = this.window(); return w && w.o1 >= a && w.o0 < b ? Math.max(0, Math.min(this.len - 1, Math.round(w.o))) : null; }
  // the names of the proteins, above or below them; the chosen one first, none on top of another
  tagTf() {
    const A = this.age; if (!A || !A.tf) return; const M = this.helix.matrixWorld, v = this._tv || (this._tv = new THREE.Vector3()), c = this._tc || (this._tc = new THREE.Vector3()), L = this.tfs.L.filter((x) => x.v && !x.out && x.seen && x.k > 0.35), used = []; L.sort((a, b) => (b.v === this.tfSel) - (a.v === this.tfSel) || b.v.n - a.v.n);
    L.forEach((x, i) => { let e = this.tfTags[i]; if (!e || !e.isConnected) { e = this.tfTags[i] = document.createElement('button'); e.type = 'button'; this.layer.appendChild(e); } const sel = x.v === this.tfSel; e.className = `tftag${sel ? ' on' : ''}`; e.onclick = () => { if (this.onAge && x.v && A.list[x.v.k] === x.v) this.onAge(x.v.k); }; const t = A.label(x.v); if (e._t !== t) { e.innerHTML = e._t = t; e._w = 0; } e.style.display = ''; e.style.setProperty('--c', x.fam.col); e._w = e._w || e.offsetWidth || 50;
      const tall = { zip: 5.4, hlh: 4.2, nr: x.v.l >= 12 ? 4.8 : 4.8, hmg: 3.9, ig: 4 }[x.fam.k] || 3.4; const [ax, ay] = px(c.copy(x.g.position).applyMatrix4(M), this.camera), [bx, by] = px(v.copy(x.g.position).addScaledVector(x.up, tall).applyMatrix4(M), this.camera), X = (ax + bx) / 2, over = Math.min(x.path ? ay : by, ay - 62 * this.tk) - 24, busy = (this._fl || []).some((q) => Math.abs(q[0] - X) < (q[2] + e._w) / 2 + 4 && Math.abs(q[1] - over) < 22), up = !this.noRoll && !busy && (!!x.path || by < ay + 6); let y = up ? Math.min(x.path ? ay : by, ay - 62 * this.tk) - 24 : (this.noRoll || busy || x.path ? ay + 62 * this.tk : Math.max(by, ay + 58 * this.tk)) + 2, r = 0; const hit = () => used.some((u) => Math.abs(u[0] - X) < (u[2] + e._w) / 2 + 5 && Math.abs(u[1] - y) < 23); while (hit() && r++ < 5) y += up ? -23 : 23; if (!up && y + (sel ? 32 : 22) > (this._ttl ?? 1e9)) { if (!sel) { e.style.display = 'none'; return; } y = this.noRoll ? this._ttl - 32 : over; for (let i = 0; i < 4 && !this.noRoll && (this._fl || []).some((q) => Math.abs(q[0] - X) < (q[2] + e._w) / 2 + 4 && Math.abs(q[1] - y) < 21); i++) y -= 17; } used.push([X, y, e._w]); e.style.transform = `translate(${X.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,0)`; });
    for (let i = L.length; i < this.tfTags.length; i++) this.tfTags[i].style.display = 'none';
  }
  // room for the proteins between the helix and the line under it
  tfRoom() { const on = this.age && this.age.tf ? 1 : 0, w = this._room || 0; this._room = w + (on - w) * 0.12; if (Math.abs(on - this._room) < 0.01) this._room = on; if (!this._room) return 0; const [, y] = px(new THREE.Vector3(0, this.HY - this.Rh - 1.25, 0), this.camera), k = 24 * this.tk; return this._room * Math.max(0, Math.min(2.7, (innerHeight - (innerWidth < 760 ? 150 : 148) - y) / k)); }
  get tk() { const [, a] = px(new THREE.Vector3(0, this.HY, 0), this.camera), [, b] = px(new THREE.Vector3(0, this.HY + 1, 0), this.camera); return Math.abs(a - b) / 24; } // size on the screen against the usual one
  // beads on the overview, and a methyl mark on each measured C under the magnifier
  stepAge(up = 0.3) {
    const A = this.age; this.hoverAge = -1; if (!A) return; if (this.ageChanged) { this.ageChanged = false; this.beads.choose((o) => this.tx(o), -this.L / 2 - 1, this.L / 2 + 1, 0.36); }
    const p = this.pointer; if (p) this.hoverAge = this.beads.hit(p.x, p.y, this.camera); const U = this._au || (this._au = new THREE.Vector3(0, 1, 0)), f = this._af || (this._af = new THREE.Vector3()); this.beads.lay((x) => ({ p: f.set(x, this.TY + up, 0), u: U }), 1.35, this.t, this.hoverAge); this.beads.ruler(this.layer, this.camera, f.set(-this.L / 2 - 0.45, this.TY + up, 0), U);
    const m4 = this._am || (this._am = new THREE.Matrix4()), c = this._ac || (this._ac = new THREE.Color()), v = this._av || (this._av = new THREE.Vector3());
    if (!A.tf) for (let i = 0; i < this.N; i++) { const k = this.ageAt.get(this.s + i); if (k == null || A.lev(k) < 0) continue; const q = this.slotP[i][0], s = A.mut ? (k === A.sel ? 1.9 : 1) : (A.chg(k) ? 1.75 : 1.15) * (k === A.sel ? 1.3 : 1); v.copy(q).sub(this.slotA[i]).normalize().multiplyScalar(0.42).add(q); this.meth.setMatrixAt(i, m4.makeScale(s, s, s).setPosition(v)); this.meth.setColorAt(i, A.mut ? c.set(A.col[A.grp(k)]) : methColor(A.lev(k), c)); }
    this.meth.instanceMatrix.needsUpdate = true; if (this.meth.instanceColor) this.meth.instanceColor.needsUpdate = true;
  }
  fit() {
    this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix();
    const th = Math.tan(THREE.MathUtils.degToRad(18)) * 2, freeW = (this.panel ? innerWidth - 430 : innerWidth - 60) / innerWidth;
    this.dist = Math.max(24, Math.max((this.L + 9) / (th * this.camera.aspect * freeW), 14.5 / th)); this._panel = this.panel;
  }
  tx(o) { return -this.L / 2 + (o + 0.5) / Math.max(1, this.len) * this.L; }
  // info: { part, len, seq|null, an (analyse result), islands:[[o0,o1]], clocks:[{o, up, id}], color }
  show(info) {
    this.info = info; this.part = info.part; this.len = Math.max(1, info.len); this.seq = info.seq || null;
    this.rna = info.part === 'utr5' || info.part === 'utr3';
    // curved DNA (promoter and termination region, the parts drawn as genomic DNA): the magnifier bends the helix along the wedge model
    this.bm = info.bend && this.seq ? bendModel(this.seq) : null;
    if (this.bm && info.an && !info.an.feats.some((f) => f.k === 'bend')) {
      const top = [...this.bm.sites].sort((a, b) => b.deg - a.deg).slice(0, 3).map((x) => x.o);
      this.bm.sites.forEach((x) => info.an.feats.push({ o: x.o, len: 0, k: 'bend', deg: x.deg, label: `Bend ${Math.round(x.deg)}°`, major: top.includes(x.o) }));
    }
    if (!this.bm && this.bent) this.straighten();
    this.setAge(null, true); this.setElems(null); this.setImpact(null); this.layer.innerHTML = ''; this.deco.clear(); this.fit();
    const col = new THREE.Color(RCOL[info.part] || '#9fd8ff');
    this.track.material.color.copy(col); this.track.material.emissive.copy(col);
    this.bb[1].visible = this.rungB.visible = !this.rna;
    this.bbMat[0].color.set(this.rna ? '#c58bff' : '#7fb8ff'); this.bbMat[0].emissive.set(this.rna ? '#5b2f9a' : '#1d4f8f');
    // CpG ticks
    const an = info.an || { cpgs: [], feats: [] }; const m4 = new THREE.Matrix4();
    const cp = an.cpgs.slice(0, this.ticks.instanceMatrix.count);
    cp.forEach((o, i) => { m4.makeTranslation(this.tx(o), this.TY, 0); this.ticks.setMatrixAt(i, m4); });
    this.ticks.count = cp.length; this.ticks.instanceMatrix.needsUpdate = true;
    // a new part starts with the reference layer cleared (gold ticks, gold methyl marks) until setMeth() colours it
    this.ticks.material.color.set('#ffcf5a'); this.ticks.material.opacity = 0.85; this.meth.material.emissive.set('#ffcf5a');
    if (this.ticks.instanceColor) { const w = new THREE.Color('#ffffff'); for (let i = 0; i < cp.length; i++) this.ticks.setColorAt(i, w); this.ticks.instanceColor.needsUpdate = true; }
    const mk = (cls, html, parent = this.layer) => { const el = document.createElement('div'); el.className = cls; el.innerHTML = html; parent.appendChild(el); return el; };
    // CpG islands: translucent sheaths around the track
    this.islandLab = []; this.islandSh = []; this.methVals = null; this.mb = null;
    (info.islands || []).forEach(([o0, o1]) => {
      const x0 = this.tx(o0), x1 = this.tx(o1), len = Math.max(0.2, Math.abs(x1 - x0));
      const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, len, 40, 1, true), new THREE.MeshBasicMaterial({ color: '#ffb347', transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
      sh.rotation.z = Math.PI / 2; sh.position.set((x0 + x1) / 2, this.TY, 0); this.deco.add(sh); this.islandSh.push({ sh, o0, o1 });
      [Math.min(x0, x1), Math.min(x0, x1) + len].forEach((x) => { const r = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.03, 6, 48), new THREE.MeshBasicMaterial({ color: '#ffcf7a', transparent: true, opacity: 0.75 })); r.rotation.y = Math.PI / 2; r.position.set(x, this.TY, 0); this.deco.add(r); });
      this.islandLab.push({ el: mk('cgilabel', 'CpG island'), x: (x0 + x1) / 2, o: (o0 + o1) / 2 });
    });
    // clock CpGs: lollipops above the track
    this.lolli = [];
    const stalkGeo = new THREE.CylinderGeometry(0.03, 0.03, 1, 6), ballGeo = new THREE.SphereGeometry(0.2, 16, 12);
    (info.clocks || []).forEach((k, j) => {
      const g = new THREE.Group(); g.position.set(this.tx(k.o), this.TY, 0);
      const st = new THREE.Mesh(stalkGeo, new THREE.MeshBasicMaterial({ color: '#dfe9f7', transparent: true, opacity: 0.7 })); st.scale.y = 1.2; st.position.y = 0.95; g.add(st);
      const b = new THREE.Mesh(ballGeo, new THREE.MeshBasicMaterial({ color: k.up ? '#ffcf5a' : '#7dfcd6' })); b.position.y = 1.6; b.userData.o = k.o; g.add(b);
      this.deco.add(g); this.lolli.push({ g, b, k });
    });
    // landmarks: pins under the track; the major ones get a label
    this.featLab = []; this.veeL = [];
    (an.feats || []).forEach((f) => {
      const x = this.tx(Math.min(this.len - 1, f.o)) + (f.o >= this.len ? this.L / this.len * 0.5 : 0);
      const c = FEAT_COL[f.k] || '#ffffff';
      if (f.k === 'bend') this.veeL.push({ p: new THREE.Vector3(x, this.TY - 0.3, 0), deg: f.deg, len: f.major ? 0.95 : 0.62 }); else { const pin = new THREE.Mesh(new THREE.ConeGeometry(f.major ? 0.16 : 0.08, f.major ? 0.5 : 0.32, 10), new THREE.MeshBasicMaterial({ color: c }));
      pin.position.set(x, this.TY - (f.major ? 0.7 : 0.6), 0); this.deco.add(pin); }
      if (f.major) { const el = mk('rmark', `<i style="background:${c}"></i><span style="color:${c}">${f.label}</span>`); el.onclick = () => this.jump(f.o + (f.len || 0) / 2); this.featLab.push({ el, x }); }
    });
    // nucleosomes on the overview track (genomic DNA parts only): a core of eight histones with 147 bp wrapped ~1.65 turns,
    // one every ~190 bp. Promoter: the typical layout at an active promoter from genome-wide maps (Schones et al. 2008;
    // Valouev et al. 2011) — ~150 bp kept free around the start (the +1 nucleosome begins ~40 bp inside the gene, so about −110 to +40), the −1 nucleosome just upstream of that gap,
    // phasing fading further out. Termination region: spacing only. Not measured for this gene.
    this.nucs = [];
    if (!this.rna && (info.part === 'promoter' || info.part === 'terminator')) {
      const prom = info.part === 'promoter', Lb = this.len;
      const list = prom ? [[-184, '−1', 1], [-374, '−2', 0.85], [-564, '−3', 0.7], [-754, '−4', 0.55], [-944, '−5', 0.42]].map(([bp, n, a]) => [Lb + bp, n, a])
        : [110, 300, 490, 680, 870].map((o) => [o, '', 0.55]);
      const coreGeo = new THREE.CylinderGeometry(0.52, 0.52, 0.46, 32), turns = 1.65, pts = [];
      for (let i = 0; i <= 90; i++) { const u = i / 90, th = -Math.PI / 2 - turns * Math.PI + u * turns * 2 * Math.PI; pts.push(new THREE.Vector3(Math.cos(th) * 0.64, Math.sin(th) * 0.64, (u - 0.5) * 0.56)); }
      const wrapGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.07, 8);
      list.forEach(([o, n, a]) => {
        if (o < 0 || o >= Lb) return;
        const g = new THREE.Group(), x = this.tx(o); g.position.set(x, this.TY, -0.3); // beads on the string
        const core = new THREE.Mesh(coreGeo, new THREE.MeshStandardMaterial({ color: '#e7a25c', roughness: 0.55, emissive: '#7a4216', emissiveIntensity: 0.35, transparent: true, opacity: a }));
        core.rotation.x = Math.PI / 2; g.add(core);
        g.add(new THREE.Mesh(wrapGeo, new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.35, roughness: 0.4, transparent: true, opacity: Math.min(1, a + 0.15) })));
        this.deco.add(g); this.nucs.push({ o, n, g });
      });
      if (prom) {
        const x0 = this.tx(Lb - 110), x1 = this.tx(Lb - 1), sh = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, x1 - x0, 32, 1, true), new THREE.MeshBasicMaterial({ color: '#7fe8ff', transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
        sh.rotation.z = Math.PI / 2; sh.position.set((x0 + x1) / 2, this.TY, 0); this.deco.add(sh);
      }
      const lab = (o, html, c) => { const el = mk('rmark nucmark', `<i style="background:${c}"></i><span style="color:${c}">${html}</span>`); el.onclick = () => this.jump(o); this.featLab.push({ el, x: this.tx(o) }); };
      if (prom) { lab(Lb - 184, '−1 nucleosome', '#f2b56e'); lab(Lb - 55, 'Nucleosome-free gap', '#7fe8ff'); }
      else lab(110, 'Nucleosomes ~190 bp apart', '#f2b56e');
    }
    // ends of the track, with coordinates relative to the gene
    const ends = { promoter: ['−1,000', '−1 · start'], terminator: ['+1 past the end', '+1,000'], utr5: ['mRNA 5′ end', 'before ATG'], utr3: ['after stop', 'mRNA 3′ end'] }[info.part] || ['', ''];
    this.endL = mk('tend', `<b>5′</b><span>${ends[0]}</span>`); this.endR = mk('tend r', `<b>3′</b><span>${ends[1]}</span>`);
    // helix letters
    this.let1 = []; this.let2 = [];
    for (let i = 0; i < this.N; i++) { this.let1.push(mk('hbase', '')); this.let2.push(mk('hbase b2', '')); }
    this.title = mk('estate', ''); this.posLab = mk('lenslab', '');
    this.tip = mk('ktip', ''); this._hb = -1; this.hoverB = null; this.atomGo = null; if (this.seq) { const b = document.createElement('button'); b.type = 'button'; b.className = 'pstep atomgo'; b.textContent = 'See the atoms ›'; b.onclick = () => { if (this.onBase) this.onBase(this.tfMid() ?? Math.round(this.cT - 0.5)); }; this.layer.appendChild(b); this.atomGo = b; }
    if (!this.seq && !info.loading) this.noseq = mk('gnote', 'Sequence for this region isn’t in the bundled data, so the magnifier shows the helix without letters. CpG islands and clock sites still come from their annotations.');
    else this.noseq = null;
    // start the lens on the landmark the part is defined by
    const W = this.N;
    const start = info.part === 'promoter' || info.part === 'utr5' ? this.len - W / 2 : W / 2;
    this.c = this.cT = THREE.MathUtils.clamp(start, W / 2, Math.max(W / 2, this.len - W / 2)); this.s = null;
    this.camBase.set(0, 3, this.dist + 8); this.turn.reset(true);
  }
  // the base of the magnified stretch under the pointer, or null (the UTRs are a single strand here)
  letterAt(x, y) {
    if (!this.seq || this.s == null) return null; const M = this.helix.matrixWorld, v = this._lv || (this._lv = new THREE.Vector3()), cl = THREE.MathUtils.clamp; let best = null, bd = 13;
    for (let i = 0; i < this.N; i++) { const o = this.s + i; if (o < 0 || o >= this.len || !this.seq[o]) continue; const [a, b] = px(v.copy(this.slotP[i][0]).lerp(this.slotA[i], -0.45).applyMatrix4(M), this.camera), [c, d] = px(v.copy(this.rna ? this.slotA[i] : this.slotP[i][1]).lerp(this.slotA[i], this.rna ? 0 : -0.45).applyMatrix4(M), this.camera), l = (c - a) ** 2 + (d - b) ** 2 || 1, t = cl(((x - a) * (c - a) + (y - b) * (d - b)) / l, 0, 1), q = Math.hypot(a + (c - a) * t - x, b + (d - b) * t - y); if (q < bd) { bd = q; best = o; } }
    return best;
  }
  wait(on) { if (this.atomGo) this.atomGo.textContent = on ? 'Loading…' : 'See the atoms ›'; }
  jump(o) { this.cT = THREE.MathUtils.clamp(o, this.N / 2, Math.max(this.N / 2, this.len - this.N / 2)); }
  panBy(d) { this.cT = THREE.MathUtils.clamp(this.cT + d * Math.max(1.6, this.len / 260), this.N / 2, Math.max(this.N / 2, this.len - this.N / 2)); }
  window() { const s = Math.max(0, this.s == null ? Math.floor(this.cT - this.N / 2) : this.s); return [s, Math.min(this.len, s + this.N)]; }
  screenCenter() { this.camera.updateMatrixWorld(); const [x, y] = px(new THREE.Vector3(0, (this.TY + this.HY) / 2, 0), this.camera); return { x, y }; }
  setPointer(x, y) { this.pointer = x == null ? null : { x, y }; }
  trackAt(x, y) {
    this.ndc.set(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1); this.ray.setFromCamera(this.ndc, this.camera);
    const p = new THREE.Vector3(); if (!this.ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), p)) return -1;
    if (Math.abs(p.y - this.TY) > 1.1 && !(p.y > this.TY && p.y < this.TY + 2.1)) return -1;
    if (p.x < -this.L / 2 - 0.3 || p.x > this.L / 2 + 0.3) return -1;
    return THREE.MathUtils.clamp(Math.floor((p.x + this.L / 2) / this.L * this.len), 0, this.len - 1);
  }
  click(x, y) { if (this.age) { const k = this.beads.hit(x, y, this.camera); if (k >= 0) { this.jump(this.age.off[k]); if (this.onAge) this.onAge(k); return; } } const o = this.trackAt(x, y); if (o >= 0) { this.jump(o); const e = this.elAtO(o); if (e && this.onElem) this.onElem(e); return; } const k = this.letterAt(x, y); if (k != null && this.onBase) this.onBase(k); }
  get hoverAny() { return this.hover >= 0; }
  // Reference methylation: vals[i] (0–1, or −1 for no data) lines up with an.cpgs[i]; null switches the layer off.
  setMeth(vals) {
    const cp = (this.info && this.info.an && this.info.an.cpgs) || [];
    this.methVals = vals && vals.length === cp.length ? vals : null; this.mb = new Map();
    if (this.methVals) cp.forEach((o, i) => { if (this.methVals[i] >= 0) this.mb.set(o, this.methVals[i]); });
    const col = new THREE.Color(), on = !!this.methVals;
    this.ticks.material.color.set(on ? '#ffffff' : '#ffcf5a'); this.ticks.material.opacity = on ? 1 : 0.85;
    // with the layer on, ticks get wider and taller so their colour reads against the track
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = on ? new THREE.Vector3(3, 1.3, 1.8) : new THREE.Vector3(1, 1, 1), pos = new THREE.Vector3();
    for (let i = 0; i < this.ticks.count; i++) {
      this.ticks.setColorAt(i, on ? methColor(this.methVals[i], col) : col.set('#ffffff'));
      this.ticks.setMatrixAt(i, m4.compose(pos.set(this.tx(cp[i]), this.TY, 0), q, sc));
    }
    if (this.ticks.instanceColor) this.ticks.instanceColor.needsUpdate = true;
    this.ticks.instanceMatrix.needsUpdate = true;
    this.meth.material.emissive.set(on ? '#2a2a33' : '#ffcf5a');
    // CpG-island sheaths take the average methylation of the CpGs inside them
    (this.islandSh || []).forEach(({ sh, o0, o1 }) => {
      let n = 0, t = 0; cp.forEach((o, i) => { if (on && o >= o0 && o <= o1 && this.methVals[i] >= 0) { n++; t += this.methVals[i]; } });
      sh.material.color.set(on && n ? methColor(t / n, col) : '#ffb347'); sh.material.opacity = on && n ? 0.26 : 0.16;
    });
    if (this.s != null) this.refresh(this.s);
  }
  straighten() {
    this.bent = false; this.upv = null; this.roll = 0;
    this.slotP0.forEach(([a, b], i) => { this.slotP[i][0].copy(a); this.slotP[i][1].copy(b); this.slotA[i].copy(this.slotA0[i]); });
    this.bb.forEach((m, k) => { if (m.geometry !== this.bbGeo0[k]) m.geometry.dispose(); m.geometry = this.bbGeo0[k]; });
    this.placeRungs(); this.helixHalo.visible = true;
  }
  // Which way is down changes with every base the window moves on, and flips where the stretch is nearly straight. The view keeps
  // the way it had and eases over to the new one, so the helix rolls gently instead of jumping. x: along the window, y: up.
  steady(x, y) {
    const p = this.upv; this.roll = 0;
    if (p) {
      const c = p.clone().addScaledVector(x, -p.dot(x)); if (c.lengthSq() > 1e-4) { c.normalize(); this.roll = Math.atan2(y.clone().cross(c).dot(x), y.dot(c)) * (this.ease ?? 0); if (Math.abs(this.roll) < 0.004) this.roll = 0; y.applyAxisAngle(x, this.roll).normalize(); }
      p.copy(y);
    } else this.upv = y.clone();
  }
  // lay the magnified helix along the model's axis for bases s … s+N−1: chord along x, the bulge downward, centred
  bendWindow(s) {
    const bm = this.bm, N = this.N, n = bm.n; this.bent = true; this.helixHalo.visible = false;
    const v3 = (arr, o) => new THREE.Vector3(arr[o * 3], arr[o * 3 + 1], arr[o * 3 + 2]);
    const A = [], Xs = [], Ys = [];
    for (let i = -1; i <= N; i++) { // one extra base pair at each end, straight on past the ends of the part
      const o = s + i, oc = Math.max(0, Math.min(n - 1, o));
      A.push(v3(bm.P, oc).addScaledVector(v3(bm.Z, oc), o - oc)); Xs.push(v3(bm.X, oc)); Ys.push(v3(bm.Y, oc));
    }
    const x = A[N].clone().sub(A[1]).normalize(), mid = A[1].clone().add(A[N]).multiplyScalar(0.5);
    const bulge = A[(N >> 1) + 1].clone().sub(mid); bulge.addScaledVector(x, -bulge.dot(x));
    let y = bulge.lengthSq() > 0.04 ? bulge.normalize().negate() : new THREE.Vector3(0, 1, 0).addScaledVector(x, -x.y);
    if (y.lengthSq() < 1e-6) y = new THREE.Vector3(0, 0, 1).addScaledVector(x, -x.z);
    y.normalize(); this.steady(x, y); const z = x.clone().cross(y);
    const cen = new THREE.Vector3(); for (let i = 1; i <= N; i++) cen.add(A[i]); cen.multiplyScalar(1 / N);
    const loc = (w, out) => out.set(w.dot(x), w.dot(y), w.dot(z));
    const AL = A.map((a) => loc(a.clone().sub(cen), new THREE.Vector3()).multiplyScalar(this.dx));
    const XL = Xs.map((u) => loc(u, new THREE.Vector3())), YL = Ys.map((v) => loc(v, new THREE.Vector3()));
    // strand 1 sits 111° from the major-groove direction, strand 2 a further 137° round (the minor groove between them)
    const A1 = Math.PI - 1.2, ring = (j, a, out) => out.copy(AL[j]).addScaledVector(XL[j], Math.cos(a) * this.Rh).addScaledVector(YL[j], Math.sin(a) * this.Rh);
    for (let i = 0; i < N; i++) { this.slotA[i].copy(AL[i + 1]); ring(i + 1, A1, this.slotP[i][0]); ring(i + 1, A1 + this.groove, this.slotP[i][1]); }
    this.placeRungs();
    // backbones: 6 samples per base pair; the frame turns from one base pair to the next by its own twist
    const tmpX = new THREE.Vector3(), tmpY = new THREE.Vector3(), zz = new THREE.Vector3(), a = new THREE.Vector3();
    for (let k = 0; k < 2; k++) {
      const pts = [];
      for (let j = 0; j <= N; j++) {
        zz.crossVectors(XL[j], YL[j]).normalize();
        const tw = Math.atan2(XL[j + 1].dot(YL[j]), XL[j + 1].dot(XL[j])); // twist to the next base pair
        for (let q = 0; q < 6; q++) {
          const f = q / 6, ang = (k ? A1 + this.groove : A1) + f * tw;
          a.lerpVectors(AL[j], AL[j + 1], f);
          tmpX.copy(XL[j]); tmpY.copy(YL[j]);
          pts.push(a.clone().addScaledVector(tmpX, Math.cos(ang) * this.Rh).addScaledVector(tmpY, Math.sin(ang) * this.Rh));
        }
      }
      const m = this.bb[k]; if (m.geometry !== this.bbGeo0[k]) m.geometry.dispose();
      m.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), N * 8, 0.17, 10, false);
    }
  }
  refresh(s) {
    if (this.bm) this.bendWindow(s); else if (this.bent) this.straighten();
    const aged = !!this.age; this.meth.material.emissive.set(this.methVals || aged ? '#2a2a33' : '#ffcf5a');
    const N = this.N, seq = this.seq, col = new THREE.Color(), cg = new Set(), clk = new Map();
    if (seq) for (let i = Math.max(0, s - 1); i < s + N; i++) if (seq[i] === 'C' && seq[i + 1] === 'G') { cg.add(i); }
    (this.info.clocks || []).forEach((k) => clk.set(k.o, k.up));
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < N; i++) {
      const o = s + i, b = seq && o < this.len ? seq[o] : null, inside = o < this.len;
      const b2 = b ? COMP[b] || 'N' : null;
      col.set(b ? BASE_COL[b] || BASE_COL.N : '#8fa8c8'); if (!inside) col.set('#203550');
      this.rungA.setColorAt(i, col); col.set(b2 ? BASE_COL[b2] : '#8fa8c8'); if (!inside) col.set('#203550'); this.rungB.setColorAt(i, col);
      this.let1[i].textContent = b ? (this.rna && b === 'T' ? 'U' : b) : '';
      this.let1[i].style.color = b ? BASE_COL[b] : ''; this.let2[i].textContent = !this.rna && b2 ? b2 : ''; this.let2[i].style.color = b2 ? BASE_COL[b2] : '';
      // methyl mark on the C of a CpG (strand 1) — bigger and coloured on clock sites
      const isC = cg.has(o), clockHere = clk.has(o) || clk.has(o - 1);
      if ((isC || clockHere) && !aged) {
        const p = this.slotP[i][0].clone(), outv = p.clone().sub(this.slotA[i]).normalize().multiplyScalar(0.42);
        // with a reference methylation layer on, the mark's size and colour show the CpG's level (clock sites keep their own colours)
        const bm = this.methVals && !clockHere ? this.mb.get(o) : undefined, ref = this.methVals && !clockHere;
        const sc = clockHere ? 1.35 : ref ? (bm != null ? 0.6 + 0.75 * bm : 0.6) : 0.85;
        m4.makeScale(sc, sc, sc).setPosition(p.add(outv));
        this.meth.setColorAt(i, clockHere ? col.set(clk.get(o) ?? clk.get(o - 1) ? '#ffcf5a' : '#7dfcd6') : ref ? methColor(bm, col) : col.set('#ffe2a8'));
      } else m4.makeScale(0, 0, 0);
      this.meth.setMatrixAt(i, m4);
      this.let1[i].classList.toggle('cg', isC || (o > 0 && cg.has(o - 1)));
    }
    [this.rungA, this.rungB, this.meth].forEach((im) => { im.instanceColor.needsUpdate = true; });
    this.meth.instanceMatrix.needsUpdate = true;
  }
  update(dt) {
    this.t += dt;
    if (this._panel !== this.panel) this.fit();
    const off = this.panel && innerWidth > 900 ? 0 : 0;
    const [vb, vl, vc] = this._v;
    this.camBase.lerp(vb.set(off + Math.sin(this.t * 0.22) * 1.2, 3.2, this.dist), 0.06);
    this.turn.update(dt); this.turn.apply(this.camera, this.camBase, vl.set(off, 1.2, 0), vc.set(0, 1.2, 0));
    // slide the sequence through the lens: integer part re-colours the slots, fraction moves the helix
    this.c += (this.cT - this.c) * Math.min(1, dt * 7);
    const start = this.c - this.N / 2, s = Math.floor(start), frac = start - s;
    this.ease = Math.pow(0.012, dt); if (this.s == null) this.upv = null;
    if (s === this.s && this.roll) this.refresh(s);
    if (s !== this.s) { const first = this.s == null; this.s = s; this.refresh(s); if (!first && this.onPos) this.onPos(s); }
    this.helix.position.x = -frac * this.dx;
    this.rotBase = (this.bm ? 0 : s * this.twist) + Math.sin(this.t * 0.5) * (this.bm ? 0.12 : 0.25); this.stepTf(dt); this.helix.rotation.x = this.rotBase + this.tfRoll;
    this.helix.updateMatrixWorld();
    this.stepAge(0.24); this.stepElems(); this.stepImpact(); this.tagTf(); this.vees.lay(this.veeL, this.camera);
    // lens + callout
    let w = Math.max(0.16, this.N / this.len * this.L), xc = -this.L / 2 + (this.c / this.len) * this.L;
    if (this.len <= this.N) { w = this.L + 0.5; xc = 0; }
    this.lens.scale.x = this.lensEdge.scale.x = w; this.lens.position.x = this.lensEdge.position.x = xc;
    const hx = (this.N / 2) * this.dx, P = this.callout.geometry.attributes.position;
    P.setXYZ(0, xc - w / 2, this.TY - 0.63, 0); P.setXYZ(1, -hx, this.HY + this.Rh + 0.5, 0); P.setXYZ(2, xc + w / 2, this.TY - 0.63, 0); P.setXYZ(3, hx, this.HY + this.Rh + 0.5, 0); P.needsUpdate = true;
    (this.lolli || []).forEach((l, j) => { l.g.position.y = this.TY + Math.sin(this.t * 1.6 + j) * 0.06; const inW = Math.abs(l.k.o - this.c) < this.N / 2; l.b.scale.setScalar(inW ? 1.45 : 1); });
    const V = (x, y, z = 0) => new THREE.Vector3(x, y, z);
    const put = (el, v, tf = 'translate(-50%,-50%)') => { const [x, y] = px(v, this.camera); el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) ${tf}`; };
    (this.islandLab || []).forEach((c) => put(c.el, V(c.x, this.TY + (this.age ? this.beads.top(1.85) + 0.3 : 0.95)), 'translate(-50%,-100%)'));
    const rows = [], fl = this._fl = []; (this.featLab || []).map((c) => { const [x, y] = px(V(c.x, this.TY - 1.14), this.camera); if (!c.w) c.w = c.el.offsetWidth || 80; return { c, x, y }; }).sort((a, b) => a.x - b.x).forEach((q) => {
      let r = 0; while (rows[r] != null && rows[r] > q.x - q.c.w / 2 - 6) r++; rows[r] = q.x + q.c.w / 2;
      q.c.el.style.transform = `translate(${q.x.toFixed(1)}px,${(q.y + r * 17).toFixed(1)}px) translate(-50%,0)`; q.c.el.classList.toggle('stacked', r > 0); fl.push([q.x, q.y + r * 17, q.c.w]);
    });
    put(this.endL, V(-this.L / 2 - 0.6, this.TY - (this.age && this.beads.Z ? 0.55 : 0)), 'translate(-100%,-50%)'); put(this.endR, V(this.L / 2 + 0.6, this.TY), 'translate(0,-50%)');
    // letters ride on the helix, outside each strand; letters behind the axis fade
    const wp = new THREE.Vector3(), cd = this.camera.position.clone().sub(vc.set(0, this.HY, 0)); cd.x = 0; cd.normalize();
    for (let i = 0; i < this.N; i++) {
      for (const [k, arr] of [[0, this.let1], [1, this.let2]]) {
        const el = arr[i]; if (!el.textContent) { el.style.opacity = 0; continue; }
        const p = this.slotP[i][k], ax = this.slotA[i]; wp.set(ax.x + (p.x - ax.x) * 1.42, ax.y + (p.y - ax.y) * 1.42, ax.z + (p.z - ax.z) * 1.42).applyMatrix4(this.helix.matrixWorld);
        const [x, y] = px(wp, this.camera); const z = (wp.y - this.HY) * cd.y + wp.z * cd.z;
        el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%) scale(${(0.78 + 0.32 * THREE.MathUtils.clamp(z / 1.8, -1, 1)).toFixed(3)})`;
        el.style.opacity = (0.28 + 0.72 * THREE.MathUtils.clamp((z + 1.8) / 3.6, 0, 1)).toFixed(2);
      }
    }
    const [a, b] = this.window();
    const name = { promoter: 'promoter', terminator: 'termination region', utr5: this.rna ? '5′ UTR (read as mRNA)' : '5′ UTR, shown as DNA', utr3: this.rna ? '3′ UTR (read as mRNA)' : '3′ UTR, shown as DNA' }[this.part];
    const onNuc = (this.nucs || []).find((q) => Math.abs(q.o - this.c) < 73);
    this.title.textContent = (this.seq ? `Under the magnifier — bases ${(a + 1).toLocaleString()}–${b.toLocaleString()} of the ${name}` : `The ${name} — ${this.len.toLocaleString()} bp`)
      + (onNuc ? ` · wrapped on ${onNuc.n ? `the ${onNuc.n}` : 'a'} nucleosome` : this.part === 'promoter' && this.c > this.len - 110 ? ' · in the nucleosome-free gap' : '');
    (this.nucs || []).forEach((q, j) => { q.g.rotation.z = Math.sin(this.t * 0.6 + j) * 0.05; });
    const rl = this.tfRoll, low = (this.bent ? Math.min(0, ...this.slotA.map((a) => a.y * Math.cos(rl) - a.z * Math.sin(rl))) : 0) - this.tfRoom(); // a bent helix can bow below its usual line, and a protein can hang there
    put(this.title, V(0, this.HY + low - this.Rh - 1.25), 'translate(-50%,0)'); this._ttl = px(V(0, this.HY + low - this.Rh - 1.25), this.camera)[1];
    if (this.atomGo) { if (this._tw !== this.title.textContent) { this._tw = this.title.textContent; this._tws = this.title.offsetWidth || 260; } const [tx, ty] = px(V(0, this.HY + low - this.Rh - 1.25), this.camera), fits = innerWidth >= 760 && tx + this._tws / 2 + 122 < innerWidth - (this.panel ? 400 : 0); this.atomGo.style.transform = fits ? `translate(${(tx + this._tws / 2 + 14).toFixed(1)}px,${(ty - 3).toFixed(1)}px)` : `translate(${tx.toFixed(1)}px,${(ty + 22).toFixed(1)}px) translate(-50%,0)`; if (this._low !== !fits) { this._low = !fits; document.body.classList.toggle('lowgo', !fits); } }
    if (this.noseq) put(this.noseq, V(0, this.HY + low - this.Rh - 2.3), 'translate(-50%,0)');
    put(this.posLab, V(xc, this.TY - 1.75), 'translate(-50%,0)'); this.posLab.textContent = '';
    // hover: anywhere on the track shows the position; click moves the lens there
    const p = this.pointer; this.hover = p ? this.trackAt(p.x, p.y) : -1; this.hoverB = p && this.hover < 0 && this.hoverAge < 0 ? this.letterAt(p.x, p.y) : null;
    { const i = this.hoverB != null ? this.hoverB - this.s : -1; if (i !== this._hb) { for (const j of [this._hb, i]) if (j >= 0 && j < this.N) { this.let1[j].classList.toggle('pt', j === i); this.let2[j].classList.toggle('pt', j === i); } this._hb = i; } }
    if (this.hoverAge >= 0 && p) { this.hover = 0; this.tip.style.display = 'block'; this.tip.style.transform = `translate(${p.x + 16}px,${p.y + 14}px)`; this.tip.innerHTML = this.age.tip(this.hoverAge); }
    else if (this.hover >= 0 && p) {
      const o = this.hover, rel = this.part === 'promoter' ? `${(o - this.len).toLocaleString()} from the start` : this.part === 'terminator' ? `+${(o + 1).toLocaleString()} past the end` : `base ${(o + 1).toLocaleString()} of ${this.len.toLocaleString()}`;
      const ctx = this.seq ? this.seq.slice(Math.max(0, o - 3), o + 4) : '';
      this.tip.style.display = 'block'; this.tip.style.transform = `translate(${p.x + 16}px,${p.y + 14}px)`;
      let cpg = '';
      if (this.methVals) { // snap to the nearest CpG within about a tick's width, so pointing at a tick reads that CpG
        const cp = this.info.an.cpgs, tol = Math.max(2, Math.ceil(this.len / this.L * 0.16));
        let lo = 0, hi = cp.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (cp[m] < o) lo = m + 1; else hi = m; }
        let best = -1; for (const j of [lo - 1, lo]) if (j >= 0 && j < cp.length && Math.abs(cp[j] - o) <= tol && (best < 0 || Math.abs(cp[j] - o) < Math.abs(cp[best] - o))) best = j;
        if (best >= 0) {
          const c = cp[best], v = this.methVals[best], at = this.part === 'promoter' ? `${(c - this.len).toLocaleString()}` : this.part === 'terminator' ? `+${(c + 1).toLocaleString()}` : `base ${(c + 1).toLocaleString()}`;
          cpg = `<span>CpG at ${at} · ${v >= 0 ? Math.round(v * 100) + '% methylated in the reference' : 'no reference data here'}</span>`;
        }
      }
      this.tip.innerHTML = `<b>${rel}</b>${cpg}${this.elLine(o)}${this.impLine(o)}<span>${ctx ? `<span class="mono">${ctx}</span> · ` : ''}click to move the magnifier here</span>`;
    } else if (p && this.hoverB != null) {
      const o = this.hoverB, b = this.seq[o], h = `<b>${this.rna ? b.replace('T', 'U') : `${b}–${{ A: 'T', T: 'A', G: 'C', C: 'G' }[b] || 'N'}`} · ${this.part === 'promoter' ? `${(o - this.len).toLocaleString()} from the start` : this.part === 'terminator' ? `+${(o + 1).toLocaleString()} past the end` : `base ${(o + 1).toLocaleString()}`}</b><span>click to see its atoms${this.rna ? ' in the DNA' : ''}</span>`; this.tip.style.display = 'block'; if (this._bt !== h) { this._bt = h; } this.tip.innerHTML = h; this.tip.style.transform = `translate(${p.x + 14}px,${p.y - 58}px)`;
    } else this.tip.style.display = 'none';
  }
}
