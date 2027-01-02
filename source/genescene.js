// Level 4: one gene, promoter → termination region, with a zoom along its length.
//
// Fully zoomed out, the parts share the width schematically (a 2-Mb gene and its 1-kb promoter both stay visible).
// Zooming in brings every part towards one common scale: a part drawn at s0 units per bp goes to s0^(1−q)·s1^q, where q
// runs from 0 (whole gene) to 1 (deepest zoom, ~360 bp across the view, the same scale everywhere). So nothing shrinks
// under the pointer on the way in, and at the deepest zoom the spacing is true across part boundaries too.
//
// Predicted bends are drawn as kinks. A kink is spread over KW units so the helix never folds onto itself, which sets
// how many fit: a bend is drawn once its nearest stronger bend is at least KW units away at the current scale. That
// depends on the scale only, so bends don't come and go while panning, and every one of them is drawn at the deepest zoom.
import * as THREE from 'three';
import { Beads } from './beads.js';
import { LineVees, BEND_RGB, veeIcon } from './vee.js';
import { methColor } from './region.js';
import { Rna } from './rna.js';
import { Binders, sideOf } from './tfscene.js';
import { Trough, spans } from './elscene.js';
import { Skyline } from './impactscene.js';
import { css as impCol, topShare, Columns } from './impact.js';
import { TYPES, elTip } from './elements.js';
import { RCOL, RNAME, Turntable, geneRegions, lights, glowMat, px, fmt, esc } from './anatomy.js';

const L = 34, HALF = L / 2, EXT = 2.8, STEP = 0.05, X0 = -(HALF + EXT), NG = Math.round((L + 2 * EXT) / STEP) + 1;
const RH = 1.25, PITCH = 4.4, KW = 2.4, KW0 = 1.9, DEEP_BP = 360, NV = 26, G0 = 2 * Math.PI / PITCH * STEP, D2R = Math.PI / 180, TWO = 2.4;
const cl = THREE.MathUtils.clamp, sstep = (a, b, x) => { x = cl((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const _mc = new THREE.Color(), _tb = new THREE.Vector3(), _tl = new THREE.Vector3(), _tc = new THREE.Vector3(), _Z = new THREE.Vector3(0, 0, 1), _Y = new THREE.Vector3(0, 1, 0), _X = new THREE.Vector3(1, 0, 0);
const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _m4 = new THREE.Matrix4(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _s = new THREE.Vector3();

// bends have one colour; how far a V is open shows the angle
export const bendRGB = () => BEND_RGB;
const bendCss = (d, o = 1) => `rgba(${BEND_RGB.join(',')},${o})`;

// a tube whose rings are rewritten in place (no allocation while zooming)
class Tube {
  constructor(maxN, M, mat, closedNormals) {
    this.maxN = maxN; this.M = M; const v = (maxN + 1) * (M + 1);
    this.P = new Float32Array(v * 3); this.N = new Float32Array(v * 3); const I = new Uint32Array(maxN * M * 6); let k = 0;
    for (let j = 0; j < maxN; j++) for (let m = 0; m < M; m++) { const a = j * (M + 1) + m, b = a + M + 1; I[k++] = a; I[k++] = a + 1; I[k++] = b; I[k++] = b; I[k++] = a + 1; I[k++] = b + 1; }
    const g = this.geo = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.P, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(this.N, 3).setUsage(THREE.DynamicDrawUsage)); g.setIndex(new THREE.BufferAttribute(I, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.visible = false;
    this.cs = Float32Array.from({ length: M + 1 }, (_, m) => Math.cos(m / M * 2 * Math.PI)); this.sn = Float32Array.from({ length: M + 1 }, (_, m) => Math.sin(m / M * 2 * Math.PI));
  }
  // ring j: centre (x,y,z), two unit vectors across the tube, radius
  ring(j, x, y, z, ax, ay, az, bx, by, bz, r) {
    const { P, N, M, cs, sn } = this; let o = j * (M + 1) * 3;
    for (let m = 0; m <= M; m++, o += 3) { const c = cs[m], s = sn[m], nx = ax * c + bx * s, ny = ay * c + by * s, nz = az * c + bz * s; P[o] = x + nx * r; P[o + 1] = y + ny * r; P[o + 2] = z + nz * r; N[o] = nx; N[o + 1] = ny; N[o + 2] = nz; }
  }
  done(n) { const c = (n + 1) * (this.M + 1) * 3, g = this.geo; for (const k of ['position', 'normal']) { const a = g.attributes[k]; a.clearUpdateRanges(); a.addUpdateRange(0, c); a.needsUpdate = true; } g.setDrawRange(0, n * this.M * 6); this.mesh.visible = n > 0; }
  hide() { this.mesh.visible = false; }
  dispose() { this.geo.dispose(); }
}

export class GeneScene {
  constructor(layer, onRegion) {
    this.layer = layer; this.onRegion = onRegion;
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color('#03142a');
    this.camera = new THREE.PerspectiveCamera(36, innerWidth / innerHeight, 0.1, 400);
    lights(this.scene);
    this.helix = new THREE.Group(); this.methGrp = new THREE.Group(); this.refGrp = new THREE.Group(); this.scene.add(this.helix, this.methGrp, this.refGrp); this.beads = new Beads(this.scene, 160); this.beads.tall = 3.7; this.age = null; this.rna = new Rna(this.scene); this.tfB = new Binders(this.scene, { max: 1, scale: 0.82 }); this.tfB.glow = 1.7; this.tfW = null; this.E = null; this.elSel = null; this.hoverEl = null; this.tr = new Trough(this.scene, 1500); this.I = null; this.sky = new Skyline(this.scene, 2800); this._tp2 = new THREE.Vector3();
    this.t = 0; this.pointer = null; this.hover = -1; this.hoverCpG = -1; this.hoverBend = -1; this.ray = new THREE.Raycaster(); this.ndc = new THREE.Vector2();
    this.L = L; this.Rh = RH; this.turn = new Turntable(); this.camBase = new THREE.Vector3(0, 3, 40);
    // axis of the drawn helix on a fixed grid across the view (a little past both edges): point, tangent, two normals, twist
    const f = () => new Float32Array(NG * 3); this.aP = f(); this.aT = f(); this.aU = f(); this.aV = f(); this.kU = new Float32Array(NG); this.kV = new Float32Array(NG);
    this.th = new Float64Array(NG); this.th2 = new Float64Array(NG); this.Q = new THREE.Quaternion(); this.minY = 0; this.maxY = 0; this.shown = []; this.spin = 0;
    this.q = this.qT = 0; this.tA = 0; this.xA = 0; this.pan = 0; this.dirty = true; this.bendIn = 1;
    this.cylGeo = new THREE.CylinderGeometry(0.09, 0.09, 1, 6, 1, true);
    this.buildTrack();
  }
  fit() {
    this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix();
    const th = Math.tan(THREE.MathUtils.degToRad(18)) * 2, freeW = (innerWidth - (this.panel ? 430 : 60) - (this.left || 0)) / innerWidth;
    this.dist = Math.max(22, (L + 6) / (th * this.camera.aspect * freeW)); this._panel = this.panel; this._left = this.left; this.trackW = 0;
  }

  // ── what is shown ──
  show(g, st, meth, keepView) {
    const same = this.g === g; this.fit();
    if (same && !st && this.st) { st = this.st; meth = this.meth; } // the same gene again: nothing to reload
    this.g = g; this.st = st; this.meth = meth; if (!same) { this.bend = null; this.S = null; this.setAge(null); this.setRna(null); this.setElems(null); this.setImpact(null); this.elSel = null; }
    this.helix.traverse((o) => { if (o.isInstancedMesh) o.dispose(); }); (this.parts || []).forEach((p) => p.tubes.forEach((t) => t.dispose())); this.helix.clear();
    this.track.remove(); this.layer.innerHTML = '';
    const { regions, plus } = geneRegions(g, st);
    this.regions = regions; this.plus = plus;
    this.lo = Math.min(...regions.map((r) => r.a)); this.hi = Math.max(...regions.map((r) => r.b)); this.len = this.hi - this.lo + 1;
    // schematic widths: a fixed share for promoter and termination region, the rest by length with a floor
    const inner = regions.filter((r) => r.k !== 'promoter' && r.k !== 'terminator'), tot = inner.reduce((a, r) => a + r.len, 0), share = { promoter: 0.13, terminator: 0.11 };
    let raw = inner.map((r) => Math.max(r.len / tot, 0.09)); const rs = raw.reduce((a, b) => a + b, 0); raw = raw.map((x) => x / rs * 0.76);
    let ii = 0, t = 0, u = 0; regions.forEach((r) => { r.share = share[r.k] ?? raw[ii++]; r.t0 = t; t += r.len; r.u0 = u; u += r.share; r.ld = Math.log(r.share * L / r.len); });
    const main = inner.reduce((m, r) => (r.len > m.len ? r : m), inner[0]);
    this.lm = Math.log(cl(Math.exp(main.ld), L / DEEP_BP, L / 100)); // units per bp at the deepest zoom (tiny genes go deeper)
    // exons in transcription order, as offsets along the drawn stretch
    this.exons = st ? st.exons.map((e) => { const a = this.tOf(plus ? e[0] : e[1]); return [a, a + e[1] - e[0] + 1]; }) : [];
    if (!keepView || !same) { this.q = this.qT = 0; this.tA = 0; this.xA = -HALF; this.fly = null; } this.pan = 0;
    this.sg = regions.map(() => 0); this.rx = regions.map(() => 0); this.layMap(); this.prev = null;
    for (let i = 0; i < NG; i++) this.th[i] = (X0 + i * STEP) / STEP * G0;
    // meshes, one set per part
    this.parts = regions.map((r) => {
      const mat = glowMat(RCOL[r.k]), tubes = [0, 1].map(() => new Tube(350, 10, mat));
      const rung = new THREE.InstancedMesh(this.cylGeo, new THREE.MeshStandardMaterial({ color: new THREE.Color(RCOL[r.k]).lerp(new THREE.Color('#ffffff'), 0.45), roughness: 0.5 }), 170);
      rung.frustumCulled = false; rung.count = 0; tubes.forEach((x) => this.helix.add(x.mesh)); this.helix.add(rung); return { r, mat, tubes, rung };
    });
    // labels
    const mk = (cls, html) => { const el = document.createElement('div'); el.className = cls; el.innerHTML = html; this.layer.appendChild(el); return el; };
    this.lab = regions.map((r) => {
      const el = mk('rlabel', `<b>${RNAME[r.k]}</b><span>${fmt(r.len)}${r.k === 'promoter' || r.k === 'terminator' ? ' shown' : ''}</span><em class="rref"></em><i></i>`);
      el.style.setProperty('--c', RCOL[r.k]); el.onclick = () => this.onRegion(r); return el;
    });
    this.brace = mk('gbrace', '<span></span>'); this.braceT = ''; this._bh = this._tight = this._drop = null;
    this.end5 = mk('gend', '5′'); this.end3 = mk('gend', '3′'); this.endT = ['5', '3'];
    [this.end5, this.end3].forEach((el, i) => el.addEventListener('click', () => this.panBy(i ? 18 : -18)));
    this.tss = mk('gmark gm-tss', '<i></i><span>Transcription start</span>');
    const cds = regions.find((r) => r.k === 'cds');
    this.atg = cds ? mk('gmark gm-atg', '<i></i><span>Start codon</span>') : null; this.stop = cds ? mk('gmark gm-stop', '<i></i><span>Stop codon</span>') : null;
    this.exLab = Array.from({ length: 14 }, () => { const e = mk('elabel xl', ''); e.style.display = 'none'; return e; });
    this.vees = new LineVees(this.layer, NV); this.veeL = [];
    this.dirNote = mk('gnote', ''); this.noteT = '';
    this.layer.appendChild(this.track); this.tip = mk('ktip', '');
    this.buildMeth(meth, mk);
    if (this.refGene !== g) { this.refMeth = null; this.refGene = g; }
    this.buildRef();
    this.settle(); this.trackW = 0;
    this.camBase.set(0, 3, this.dist + 10); this.turn.reset(true);
  }
  // bends of the drawn stretch: { n, t: offsets from the 5′ end (ascending), d: degrees, au, av: direction in a frame carried along the axis }
  // regulatory elements (elements.js): [{ e, t0, t1 }] by place along the gene; null = layer off
  setElems(E) { this.E = E && E.length ? E : null; this.hoverEl = null; if (!this.E) this.tr.hide(); this.dirty = true; this.trackW = 0; }
  selElem(e) { this.elSel = e; this.dirty = true; this.trackW = 0; }
  // predicted impact (impact.js): [{ t0, v: highest score of each letter from t0 on }] by place along the gene; null = layer off
  setImpact(I) { this.I = I && I.length ? I : null; this.skyK = ''; this.In = this.I ? I.reduce((a, r) => a + r.v.length, 0) : 0; this.ageT = ''; this.winT = ''; if (!this.I) this.sky.hide(); this.dirty = true; this.trackW = 0; }
  drawImpact() {
    if (!this.I) return; const D = 0.05, n = Math.ceil(2 * HALF / D), k = `${this.w0}|${this.w1}`; if (k !== this.skyK) { this.skyK = k; const V = new Columns(n); for (const r of this.I) { const e = r.t0 + r.v.length; if (e < this.w0 || r.t0 > this.w1) continue; for (let i = Math.max(0, Math.floor(this.w0 - r.t0)); i < r.v.length && r.t0 + i <= this.w1; i++) { const a = Math.max(0, Math.floor((this.xOf(r.t0 + i) + HALF) / D)), b = Math.min(n - 1, Math.max(a, Math.ceil((this.xOf(r.t0 + i + 1) + HALF) / D) - 1)); V.add(a, b, r.v[i]); } } this.skyS = []; V.each((j, v, x) => this.skyS.push({ x0: j * D - HALF, x1: (j + 1) * D - HALF, v, x })); }
    this.sky.begin(); for (const s of [20, 30]) this.sky.line(-HALF, HALF, s, this.fr(), RH + 1.15, 2.6); this.sky.lay(this.skyS, this.fr(), RH + 1.15, 2.6); this.sky.end();
  }
  // the scored letters around a place of the strip, as in its column
  impactAt(u) { const N = Math.ceil(this.tkCv.clientWidth / 1.5) || 600; let n = 0, s = 0, x = 0; for (const r of this.I || []) for (let i = 0; i < r.v.length; i++) if (Math.abs(this.uOf(r.t0 + i + 0.5) - u) <= 1 / N) { n++; s += r.v[i]; if (r.v[i] > x) x = r.v[i]; } return n ? { n, v: s / n, x } : null; }
  // the frame of the DNA at x: its axis, its direction, and which way is up there
  fr() { const T = this.aT; return this._fr || (this._fr = (x, p, t, u) => { this.B(x, 0, 0, p); const i = cl(Math.round((x - X0) / STEP), 0, NG - 1) * 3; t.set(T[i], T[i + 1], T[i + 2]); u.set(0, 1, 0).addScaledVector(t, -t.y); if (u.lengthSq() > 1e-6) u.normalize(); else u.set(0, 0, 1); }); }
  drawElems() {
    if (!this.E) return; const fr = this.fr();
    const a = this.w0 - 2, b = this.w1 + 2, hit = this.E.filter((q) => q.t1 >= a && q.t0 <= b), L = this.elSp = spans(hit, (q) => [this.xOf(q.t0), this.xOf(q.t1)], -HALF, HALF, 0.15, this.elSel); this.tr.begin();
    for (const s of L) { const x0 = Math.max(-HALF - 0.6, s.a), x1 = Math.min(HALF + 0.6, s.b); if (x1 - x0 > 0.01) this.tr.add(s.q.e, x0, x1, fr, { rad: RH + 0.9, half: 1.0, cut0: x0 > s.a, cut1: x1 < s.b, hot: !!this.elSel && s.q.e.acc === this.elSel.acc }); } this.tr.end(this.t);
  }
  // the element whose trough lies under the pointer
  elAt(x, y) {
    if (!this.E || !this.elSp) return null; const n = this.near(x, y), [ax, ay] = px(this.B(n.x, 0, 0, _p), this.camera), [bx, by] = px(_p.setFromMatrixColumn(this.camera.matrixWorld, 1).multiplyScalar(-(RH + 1.0)).add(this.B(n.x)), this.camera), r = Math.hypot(ax - bx, ay - by); if (y < ay + r * 0.42 || n.d > r + 5) return null;
    let b = null, bd = 0.12; for (const s of this.elSp) { const d = n.x < s.a ? s.a - n.x : n.x > s.b ? n.x - s.b : 0; if (d < bd) { bd = d; b = s.q.e; if (!d) break; } } return b;
  }
  // measured CpGs and their methylation at the age on the slider (see ageing.js); null = layer off
  setAge(A) { this.age = A; this.beads.set(A); this.ageChanged = true; this.dirty = true; this.trackW = 0; this.winT = ''; }
  // RNA of the chosen cell (see rna.js): { n: strands, say: words for the caption }; null = off
  // the chosen transcription factor on the helix, at its place in the gene (tfscene.js counts along the DNA in base pairs of the drawing, 0.7 apart)
  setTf(w, play) {
    this.tfW = null; if (!w) return; const S = this, v = this.tfW = { l: Math.min(w.l, 12), w, from: -5, get o() { return S.xOf(w.o) / 0.7; } }; if (!play) return;
    const x = this.xOf(w.o), R = [-13, 9, -6, 13, 2, -10, 6].filter((q) => Math.abs(q - x) > 4).slice(0, 2); if (x < -HALF + 5) v.from = 5; this.tfB.search(v, R.map((q) => q / 0.7));
  }
  stepTf(dt) {
    const A = this.age, on = !!(A && A.tf && this.tfW), tag = this.tfTag; if (!on) { if (this.tfB.L.some((x) => x.v)) this.tfB.clear(); if (tag) tag.style.display = 'none'; return; }
    const v = this.tfW, m = this._tm || (this._tm = new THREE.Matrix4()), y = this._ty || (this._ty = new THREE.Vector3()), z = this._tz || (this._tz = new THREE.Vector3()); this.tfB.sel = v;
    this.tfB.update(dt, [v], () => A.fam(v.w), (o, p, q, force) => { const x = o * 0.7; if (!force && Math.abs(x) > HALF + 0.2) return false; const T = this.Tg(x); this.B(x, 0, 0, p); y.copy(this.Ng(x)); z.crossVectors(T, y).normalize(); const an = -0.62, s = sideOf(A.fam(v.w).k, v.l); y.multiplyScalar(Math.sin(an)).addScaledVector(z, Math.cos(an)).multiplyScalar(s).normalize(); p.addScaledVector(y, 0.55); z.crossVectors(T, y); q.setFromRotationMatrix(m.makeBasis(T, y, z)); return true; });
    const x = this.tfB.find(v); let e = tag; if (!e || !e.isConnected) { e = this.tfTag = document.createElement('div'); e.className = 'tftag'; this.layer.appendChild(e); } if (!x || !x.seen || x.k < 0.3) { e.style.display = 'none'; return; }
    e.style.display = ''; const t = A.label(v.w); if (e._t !== t) e.innerHTML = e._t = t; e.style.setProperty('--c', A.fam(v.w).col); const [a, b] = px(this._tp2.copy(x.g.position).addScaledVector(x.up, 2.4), this.camera); e.style.transform = `translate(${a.toFixed(1)}px,${(b + 26).toFixed(1)}px) translate(-50%,0)`;
  }
  setRna(D) { this.rnaD = D; this.rna.set(D); }
  frac(t) { const R = this.regions, a = R[1].u0, b = R[R.length - 1].u0; return cl((this.uOf(t) - a) / Math.max(1e-6, b - a), 0, 1); } // how much of the gene has been read at this place
  setBend(b) {
    this.bend = b; this.S = null; this.dirty = true; this.trackW = 0; if (!b || !b.n) return;
    const n = b.n, S = this.S = { n, t: b.t, d: b.d, au: b.au, av: b.av, sl: new Int32Array(n), sr: new Int32Array(n), x: new Float64Array(n) };
    const st = []; // nearest stronger bend on either side
    for (let i = 0; i < n; i++) { while (st.length && S.d[st[st.length - 1]] < S.d[i]) st.pop(); S.sl[i] = st.length ? st[st.length - 1] : -1; st.push(i); }
    st.length = 0;
    for (let i = n - 1; i >= 0; i--) { while (st.length && S.d[st[st.length - 1]] <= S.d[i]) st.pop(); S.sr[i] = st.length ? st[st.length - 1] : -1; st.push(i); }
    this.bendIn = 0; // the helix bends into shape
  }
  settle() { this.bendIn = 1; this.dirty = true; this.rebuild(0, true); this.prev = null; }

  // ── gene ↔ screen mapping ──
  tOf(pos) { return this.plus ? pos - this.lo : this.hi - pos; }      // genomic position → bp from the 5′ end of the stretch
  posOf(t) { return Math.round(this.plus ? this.lo + t : this.hi - t); }
  regAt(t) { const R = this.regions; let i = 0; while (i < R.length - 1 && t >= R[i + 1].t0) i++; return i; }
  uOf(t) { const r = this.regions[this.regAt(t)]; return r.u0 + cl((t - r.t0) / r.len, 0, 1) * r.share; }        // place on the whole-gene track, 0–1
  tOfU(u) { const R = this.regions; let i = 0; while (i < R.length - 1 && u >= R[i + 1].u0) i++; return R[i].t0 + cl((u - R[i].u0) / R[i].share, 0, 1) * R[i].len; }
  layMap() { // scale and left edge of every part at the current zoom; gene position tA sits at xA unless that would leave a gap at an end
    const R = this.regions, q = this.q; let tot = 0;
    for (let i = 0; i < R.length; i++) { this.sg[i] = Math.exp(R[i].ld + (this.lm - R[i].ld) * q); tot += this.sg[i] * R[i].len; }
    if (tot < L) { const k = L / tot; for (let i = 0; i < R.length; i++) this.sg[i] *= k; tot = L; }
    let x = 0; for (let i = 0; i < R.length; i++) { this.rx[i] = x; x += this.sg[i] * R[i].len; }
    const ra = this.regAt(this.tA), xa = this.rx[ra] + (this.tA - R[ra].t0) * this.sg[ra]; let off = this.xA - xa;
    if (off > -HALF) off = -HALF; else if (off + tot < HALF) off = HALF - tot;
    for (let i = 0; i < R.length; i++) this.rx[i] += off;
    this.xA = xa + off; this.xs = off; this.xe = off + tot;
    this.w0 = this.inv(-HALF); this.w1 = this.inv(HALF);
  }
  xOf(t, i = this.regAt(t)) { return this.rx[i] + (t - this.regions[i].t0) * this.sg[i]; }
  inv(x, m = this) { const R = this.regions; let i = 0; while (i < R.length - 1 && x >= m.rx[i + 1]) i++; return R[i].t0 + (x - m.rx[i]) / m.sg[i]; }
  gx(pos) { const t = this.tOf(pos); return t < -0.5 || t > this.len ? null : this.xOf(t); }
  get zoomed() { return this.q > 0.004 || this.qT > 0.004; }
  get windowBp() { return [Math.max(1, Math.floor(this.w0) + 1), Math.min(this.len, Math.ceil(this.w1)), this.len]; }

  // ── zoom and pan along the gene ──
  // f: natural log of the magnification asked for, at the gene position under the pointer
  zoomBy(f, sx, sy) {
    let x = sx == null ? 0 : this.xAt(sx, sy); x = cl(x, -HALF, HALF);
    this.fly = null; this.pan = 0; this.tA = cl(this.inv(x), 0, this.len); this.xA = x;
    const r = this.regions[this.regAt(this.tA)], range = Math.max(1.2, Math.abs(this.lm - r.ld));
    this.qT = cl(this.qT + f / range, 0, 1); this.dirty = true; if (this.onView) this.onView();
  }
  panBy(dx) { if (!this.zoomed) return; this.fly = null; this.pan = cl(this.pan + dx, -60, 60); }
  centreOn(t) { this.fly = null; this.pan = 0; this.tA = cl(t, 0, this.len); this.xA = 0; this.dirty = true; } // immediate (dragging the track)
  // glide to position t at zoom q; far apart, the view first pulls back far enough to see both places
  flyTo(t, q = this.qT) {
    const c0 = this.inv(0), d = Math.abs(this.uOf(t) - this.uOf(c0)); let qm = Math.min(this.q, q);
    if (d > 1e-9) { const r = this.regions[this.regAt(t)], need = Math.log(0.8 / d) / Math.max(1.2, this.lm - r.ld); qm = Math.min(qm, cl(need, 0, 1)); }
    this.fly = { t0: c0, t1: cl(t, 0, this.len), q0: this.q, q1: cl(q, 0, 1), qm, u: 0, dur: reduce() ? 0.01 : 0.9 + 0.7 * (Math.max(this.q, q) - qm) };
    this.pan = 0; this.qT = cl(q, 0, 1); if (this.onView) this.onView();
  }
  resetView() { this.turn.reset(); if (this.zoomed) this.flyTo(this.len / 2, 0); }
  // the strongest predicted bend, near the deepest zoom
  strongest() { const S = this.S; if (!S) return -1; let b = 0; for (let i = 1; i < S.n; i++) if (S.d[i] > S.d[b]) b = i; return b; }
  stepView(dt) {
    let ch = false;
    if (this.fly) {
      const f = this.fly; f.u = Math.min(1, f.u + dt / f.dur); const e = f.u * f.u * (3 - 2 * f.u), m = sstep(0.12, 0.88, f.u);
      const base = f.q0 + (f.q1 - f.q0) * e, dip = Math.min(f.q0, f.q1) - f.qm; this.q = Math.max(0, base - dip * Math.sin(Math.PI * f.u));
      const ua = this.uOf(f.t0), ub = this.uOf(f.t1); this.tA = f.u >= 1 ? f.t1 : this.regAt(f.t0) === this.regAt(f.t1) ? f.t0 + (f.t1 - f.t0) * m : this.tOfU(ua + (ub - ua) * m); this.xA = 0; ch = true;
      if (f.u >= 1) { this.fly = null; this.q = this.qT; if (this.onView) this.onView(); }
    } else {
      const d = this.qT - this.q; if (d) { this.q = Math.abs(d) < 2e-4 ? this.qT : this.q + d * (1 - Math.pow(0.0006, dt)); ch = true; if (this.q === this.qT && this.onView) this.onView(); }
      if (this.pan) { let d2 = this.pan * (1 - Math.pow(0.0008, dt)); if (Math.abs(this.pan) < 0.01) d2 = this.pan; this.pan -= d2; const t = this.inv(0); this.tA = t; this.xA = -d2; ch = true; }
    }
    return ch;
  }

  // ── geometry ──
  rebuild(dt, first) {
    this.prev = this.prev || { sg: this.sg.slice(), rx: this.rx.slice() };
    if (first) this.layMap(); else { this.prev.sg = this.sg.slice(); this.prev.rx = this.rx.slice(); this.layMap(); }
    // the twist belongs to the DNA: it moves with it, stretches while zooming, and winds back to the drawn pitch
    const th = this.th, n = this.th2; let R = this.regions, wound = true;
    if (!first) {
      const moved = this.prev.sg.some((v, i) => v !== this.sg[i]) || this.prev.rx.some((v, i) => v !== this.rx[i]);
      if (moved) {
        for (let i = 0, r = 0; i < NG; i++) {
          const x = X0 + i * STEP; while (r < R.length - 1 && x >= this.rx[r + 1]) r++;
          const xp = this.prev.rx[r] + (x - this.rx[r]) / this.sg[r] * this.prev.sg[r], f = (xp - X0) / STEP, j = cl(Math.floor(f), 0, NG - 2); n[i] = f < 0 ? th[0] + f * G0 : f > NG - 1 ? th[NG - 1] + (f - NG + 1) * G0 : th[j] + (th[j + 1] - th[j]) * (f - j);
        }
        th.set(n);
      }
      const k = 1 - Math.pow(0.02, dt), ia = cl(Math.round((this.xA - X0) / STEP), 0, NG - 1), g = (d) => { d = cl(d + (G0 - d) * k, G0 * 0.5, G0 * 1.7); if (Math.abs(d - G0) > G0 * 0.004) wound = false; else d = G0; return d; };
      n[ia] = th[ia]; for (let i = ia + 1; i < NG; i++) n[i] = n[i - 1] + g(th[i] - th[i - 1]); for (let i = ia - 1; i >= 0; i--) n[i] = n[i + 1] - g(th[i + 1] - th[i]); th.set(n);
    }
    if (this.spin) for (let i = 0; i < NG; i++) th[i] += this.spin * dt;
    // bends drawn at this scale
    const S = this.S, sh = this.shown = []; this.kU.fill(0); this.kV.fill(0); let all = true;
    if (S) {
      const ta = this.inv(X0 - KW), tb = this.inv(-X0 + KW); let a = lower(S.t, ta), e = lower(S.t, tb);
      for (let i = a, r = this.regAt(S.t[a] || 0); i < e; i++) {
        while (r < R.length - 1 && S.t[i] >= R[r + 1].t0) r++; const x = this.rx[r] + (S.t[i] - R[r].t0) * this.sg[r]; let w = 1;
        if (S.n > 14) { const l = S.sl[i], rr = S.sr[i], m = Math.min(l < 0 ? 1e9 : x - this.xOf(S.t[l]), rr < 0 ? 1e9 : this.xOf(S.t[rr]) - x); w = sstep(KW0, KW, m); }
        if (w < 1 && Math.abs(x) < HALF) all = false; if (w <= 0) continue;
        sh.push({ i, x, w }); const c = w * this.bendIn * S.d[i] * D2R / KW, i0 = Math.max(0, Math.ceil((x - KW / 2 - X0) / STEP)), i1 = Math.min(NG - 1, Math.floor((x + KW / 2 - X0) / STEP));
        for (let j = i0; j <= i1; j++) { this.kU[j] += c * S.au[i]; this.kV[j] += c * S.av[i]; }
      }
    }
    this.allShown = all; this.bent = sh.length > 0;
    this.layAxis(first ? 40 : 1, dt);
    this.drawHelix(); this.drawSheaths();
    return wound;
  }
  // the axis as straight runs with smooth kinks, worked out from the middle of the view both ways in a frame carried along
  // without twist, so each kink turns about its own axis (au·U + av·V). Then turned to run left → right with its widest
  // spread facing the viewer; that turn is carried from frame to frame so the picture never jumps.
  layAxis(it, dt) {
    const { aP: P, aT: T, aU: U, aV: V, kU, kV } = this, mid = (NG - 1) >> 1;
    for (const dir of [1, -1]) {
      let px_ = 0, py = 0, pz = 0, tx = 1, ty = 0, tz = 0, ux = 0, uy = 1, uz = 0, vx = 0, vy = 0, vz = 1;
      for (let i = mid; i >= 0 && i < NG; i += dir) {
        const o = i * 3; P[o] = px_; P[o + 1] = py; P[o + 2] = pz; T[o] = tx; T[o + 1] = ty; T[o + 2] = tz; U[o] = ux; U[o + 1] = uy; U[o + 2] = uz; V[o] = vx; V[o + 1] = vy; V[o + 2] = vz;
        const s = STEP * dir, a = kU[i] * s, b = kV[i] * s;
        if (a || b) {
          const nx = tx - a * vx + b * ux, ny = ty - a * vy + b * uy, nz = tz - a * vz + b * uz, m = Math.hypot(nx, ny, nz);
          ux -= b * tx; uy -= b * ty; uz -= b * tz; tx = nx / m; ty = ny / m; tz = nz / m;
          const d = ux * tx + uy * ty + uz * tz; ux -= d * tx; uy -= d * ty; uz -= d * tz; const mu = Math.hypot(ux, uy, uz); ux /= mu; uy /= mu; uz /= mu;
          vx = ty * uz - tz * uy; vy = tz * ux - tx * uz; vz = tx * uy - ty * ux;
        }
        px_ += tx * s; py += ty * s; pz += tz * s;
      }
    }
    const i0 = Math.round(EXT / STEP), i1 = NG - 1 - i0, Q = this.Q, o0 = i0 * 3, o1 = i1 * 3;
    for (let k = 0; k < it; k++) {
      _a.set(P[o1] - P[o0], P[o1 + 1] - P[o0 + 1], P[o1 + 2] - P[o0 + 2]).normalize().applyQuaternion(Q); // chord → left to right
      Q.premultiply(_q.setFromUnitVectors(_a, _X)).normalize();
      if (this.bent) { // roll about the chord
        let cy = 0, cz = 0, yy = 0, zz = 0, yz = 0, n = 0; const e = _m4.makeRotationFromQuaternion(Q).elements;
        for (let i = i0; i <= i1; i += 6) { const o = i * 3, y = e[1] * P[o] + e[5] * P[o + 1] + e[9] * P[o + 2], z = e[2] * P[o] + e[6] * P[o + 1] + e[10] * P[o + 2]; cy += y; cz += z; yy += y * y; zz += z * z; yz += y * z; n++; }
        yy = yy / n - (cy / n) ** 2; zz = zz / n - (cz / n) ** 2; yz = yz / n - cy * cz / n / n; const an = 0.5 * Math.atan2(2 * yz, yy - zz), sp = Math.hypot(yy - zz, 2 * yz);
        const r = -an * (it > 1 ? 1 : (1 - Math.pow(0.05, dt)) * Math.min(1, sp / 0.4)); this.rolling = Math.abs(an) > 0.004 && sp > 0.02; Q.premultiply(_q.setFromAxisAngle(_X, r));
      } else this.rolling = false;
    }
    const e = _m4.makeRotationFromQuaternion(Q).elements; let xa = 1e9, xb = -1e9, ya = 1e9, yb = -1e9, zs = 0;
    const rot = (A, o) => { const x = A[o], y = A[o + 1], z = A[o + 2]; A[o] = e[0] * x + e[4] * y + e[8] * z; A[o + 1] = e[1] * x + e[5] * y + e[9] * z; A[o + 2] = e[2] * x + e[6] * y + e[10] * z; };
    for (let i = 0; i < NG; i++) { const o = i * 3; rot(P, o); rot(T, o); rot(U, o); rot(V, o); if (i >= i0 && i <= i1) { xa = Math.min(xa, P[o]); xb = Math.max(xb, P[o]); ya = Math.min(ya, P[o + 1]); yb = Math.max(yb, P[o + 1]); zs += P[o + 2]; } }
    const mx = (xa + xb) / 2, my = (ya + yb) / 2, mz = zs / (i1 - i0 + 1); for (let i = 0; i < NG; i++) { P[i * 3] -= mx; P[i * 3 + 1] -= my; P[i * 3 + 2] -= mz; }
    this.minY = ya - my; this.maxY = yb - my;
  }
  // straight-space point (x along the helix, y and z across it) → world
  B(x, y = 0, z = 0, out = new THREE.Vector3()) {
    const f = cl((x - X0) / STEP, 0, NG - 1.001), i = f | 0, w = f - i, a = i * 3, b = a + 3, v = 1 - w, { aP: P, aU: U, aV: V, aT: T } = this, ex = x - (X0 + f * STEP), g = Math.abs(ex) > 0.06 ? ex : 0;
    return out.set(P[a] * v + P[b] * w + (U[a] * v + U[b] * w) * y + (V[a] * v + V[b] * w) * z + T[a] * g, P[a + 1] * v + P[b + 1] * w + (U[a + 1] * v + U[b + 1] * w) * y + (V[a + 1] * v + V[b + 1] * w) * z + T[a + 1] * g, P[a + 2] * v + P[b + 2] * w + (U[a + 2] * v + U[b + 2] * w) * y + (V[a + 2] * v + V[b + 2] * w) * z + T[a + 2] * g);
  }
  Tg(x) { const i = cl(Math.round((x - X0) / STEP), 0, NG - 1) * 3, T = this.aT; return new THREE.Vector3(T[i], T[i + 1], T[i + 2]); }
  Ng(x) { const t = this.Tg(x), n = new THREE.Vector3(0, 1, 0).addScaledVector(t, -t.y); return n.lengthSq() > 1e-6 ? n.normalize() : new THREE.Vector3(0, 0, 1); }
  // share of the DNA between two offsets that is exon
  exCov(a, b) { const E = this.exons; let c = 0; for (let i = this.exi || 0; i < E.length; i++) { if (E[i][1] <= a) { this.exi = i; continue; } if (E[i][0] >= b) break; c += Math.min(b, E[i][1]) - Math.max(a, E[i][0]); } return c / Math.max(1e-9, b - a); }
  drawHelix() {
    const { aP: P, aT: T, aU: U, aV: V, th } = this, xs = Math.max(this.xs, X0 + 0.02), xe = Math.min(this.xe, -X0 - 0.02), hasEx = this.exons.length > 0;
    const taper = (x) => (x < -HALF && this.xs < -HALF - 0.01 ? Math.max(0.06, 1 - (-HALF - x) / EXT) : x > HALF && this.xe > HALF + 0.01 ? Math.max(0.06, 1 - (x - HALF) / EXT) : 1); // the strand thins out where the gene goes on
    this.exi = 0;
    this.parts.forEach((pt, ri) => {
      const a = Math.max(xs, this.rx[ri]), b = Math.min(xe, this.rx[ri] + this.sg[ri] * pt.r.len);
      if (b - a < 0.01) { pt.tubes.forEach((t) => t.hide()); pt.rung.count = 0; pt.rung.visible = false; return; }
      const n = Math.max(3, Math.min(349, Math.ceil((b - a) / 0.12))), ds = (b - a) / n, inTx = hasEx && pt.r.k !== 'promoter' && pt.r.k !== 'terminator';
      for (let j = 0; j <= n; j++) {
        const x = a + ds * j, f = cl((x - X0) / STEP, 0, NG - 1.001), i = f | 0, w = f - i, v = 1 - w, o = i * 3, p = o + 3, g = (A, k) => A[o + k] * v + A[p + k] * w;
        const t0 = pt.r.t0 + (x - ds / 2 - this.rx[ri]) / this.sg[ri]; let rad = 0.22; if (inTx) rad = 0.185 + 0.115 * this.exCov(t0, t0 + ds / this.sg[ri]); rad *= taper(x);
        const cx = g(P, 0), cy = g(P, 1), cz = g(P, 2), ux = g(U, 0), uy = g(U, 1), uz = g(U, 2), vx = g(V, 0), vy = g(V, 1), vz = g(V, 2), tx = g(T, 0), ty = g(T, 1), tz = g(T, 2);
        const h = th[i] * v + th[i + 1] * w, dh = (th[i + 1] - th[i]) / STEP * RH, m = Math.hypot(1, dh);
        for (let s = 0; s < 2; s++) {
          const c = Math.cos(h + s * TWO), d = Math.sin(h + s * TWO), rx = ux * c + vx * d, ry = uy * c + vy * d, rz = uz * c + vz * d; // out from the axis
          const qx = (tx + dh * (vx * c - ux * d)) / m, qy = (ty + dh * (vy * c - uy * d)) / m, qz = (tz + dh * (vz * c - uz * d)) / m; // along the strand
          pt.tubes[s].ring(j, cx + rx * RH, cy + ry * RH, cz + rz * RH, rx, ry, rz, qy * rz - qz * ry, qz * rx - qx * rz, qx * ry - qy * rx, rad);
        }
      }
      pt.tubes.forEach((t) => t.done(n));
      // rungs: every tenth of a turn, at fixed phases of the twist, so they travel with the DNA
      let k = 0; const PH = Math.PI / 5, ia = Math.max(0, Math.ceil((a - X0) / STEP)), ib = Math.min(NG - 2, Math.floor((b - X0) / STEP)), R = this.exi; this.exi = 0;
      for (let i = ia; i < ib && k < 170; i++) {
        const c0 = Math.ceil(th[i] / PH), c1 = Math.ceil(th[i + 1] / PH); if (c1 <= c0) continue;
        const w = (c0 * PH - th[i]) / Math.max(1e-9, th[i + 1] - th[i]), x = X0 + (i + w) * STEP, h = c0 * PH, tp = taper(x); if (tp < 0.15) continue;
        this.B(x, Math.cos(h) * RH, Math.sin(h) * RH, _a); this.B(x, Math.cos(h + TWO) * RH, Math.sin(h + TWO) * RH, _b); _b.sub(_a); const len = _b.length(); _q.setFromUnitVectors(_Y, _s.copy(_b).multiplyScalar(1 / len));
        let fat = tp; if (inTx) { const t = this.inv(x), hw = 0.2 / this.sg[ri]; fat *= 0.82 + 0.6 * this.exCov(t - hw, t + hw); }
        _m4.compose(_a.addScaledVector(_b, 0.5), _q, _s.set(fat, len, fat)); pt.rung.setMatrixAt(k++, _m4);
      }
      this.exi = R; pt.rung.count = k; pt.rung.visible = k > 0; pt.rung.instanceMatrix.needsUpdate = true;
    });
  }
  // ── sheaths: CpG islands and the reference-methylation collars ──
  sheathOn(tube, x0, x1, r) {
    const a = Math.max(x0, -HALF - 1), b = Math.min(x1, HALF + 1); if (b - a < 0.02) { tube.hide(); return false; }
    const n = Math.max(2, Math.min(tube.maxN, Math.ceil((b - a) / 0.25))), { aU: U, aV: V } = this;
    for (let j = 0; j <= n; j++) { const x = a + (b - a) * j / n, i = cl(Math.round((x - X0) / STEP), 0, NG - 1) * 3; this.B(x, 0, 0, _p); tube.ring(j, _p.x, _p.y, _p.z, U[i], U[i + 1], U[i + 2], V[i], V[i + 1], V[i + 2], r); }
    tube.done(n); return true;
  }
  placeRing(m, x) { m.visible = Math.abs(x) <= HALF + 0.6; if (m.visible) { this.B(x, 0, 0, m.position); m.quaternion.setFromUnitVectors(_Z, this.Tg(x)); } }
  drawSheaths() {
    (this.isl || []).forEach((s) => { const x0 = this.xOf(s.t0), x1 = Math.max(x0 + 0.25, this.xOf(s.t1)); s.x0 = x0; s.x1 = x1; this.sheathOn(s.tube, x0, x1, RH + 0.62); this.placeRing(s.r0, x0); this.placeRing(s.r1, x1); });
    (this.ref || []).forEach((s) => { const x0 = this.rx[s.i] + 0.08, x1 = this.rx[s.i] + this.sg[s.i] * this.regions[s.i].len - 0.08; this.sheathOn(s.tube, x0, Math.max(x0 + 0.1, x1), RH + 0.4); this.placeRing(s.r0, x0); this.placeRing(s.r1, x1); });
    (this.lolli || []).forEach((l) => { l.x = this.xOf(l.t); l.grp.visible = !this.age && Math.abs(l.x) <= HALF + 0.3; if (l.grp.visible) l.grp.quaternion.setFromUnitVectors(_Y, this.bent ? this.Ng(l.x) : _Y); });
    this.drawElems(); this.drawImpact();
  }
  clearGrp(g) { g.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); g.clear(); }
  sheathSet(grp, col, r, op, rop, tube) {
    const t = new Tube(130, 40, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    const ring = () => new THREE.Mesh(new THREE.TorusGeometry(r, tube, 6, 64), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: rop })), r0 = ring(), r1 = ring(); grp.add(t.mesh, r0, r1); return { tube: t, r0, r1 };
  }
  setRefMeth(byPart, colorFn) { this.refMeth = byPart; this.refColor = colorFn; this.refGene = this.g; this.buildRef(); this.dirty = true; }
  buildRef() { // byPart = { promoter|utr5|utr3|terminator: { m: mean 0–1, n: CpGs with data, of: CpGs } } or null
    this.clearGrp(this.refGrp); this.ref = []; const R = this.refMeth, col = new THREE.Color();
    (this.regions || []).forEach((r, i) => {
      const chip = this.lab && this.lab[i] && this.lab[i].querySelector('.rref'), v = R && R[r.k];
      if (chip) { chip.innerHTML = v ? `${Math.round(v.m * 100)}%<small> methylated</small>` : ''; chip.style.display = v ? '' : 'none'; }
      if (!v || !this.refColor) { if (chip) chip.style.removeProperty('--m'); return; }
      this.refColor(v.m, col); if (chip) chip.style.setProperty('--m', '#' + col.getHexString());
      this.ref.push({ i, ...this.sheathSet(this.refGrp, col.clone(), RH + 0.4, 0.12, 0.85, 0.05) });
    });
  }
  buildMeth(meth, mk) {
    this.clearGrp(this.methGrp); this.lolli = []; this.isl = []; if (!meth) return;
    (meth.i || []).forEach(([s, e]) => {
      const a = Math.max(s, this.lo), b = Math.min(e, this.hi); if (b <= a) return; const ta = this.tOf(a), tb = this.tOf(b);
      this.isl.push({ t0: Math.min(ta, tb), t1: Math.max(ta, tb), el: mk('cgilabel', `CpG island <span>${fmt(e - s + 1)}</span>`), ...this.sheathSet(this.methGrp, '#ffb347', RH + 0.62, 0.13, 0.7, 0.035) });
    });
    const stalkGeo = new THREE.CylinderGeometry(0.035, 0.035, 1, 6), ballGeo = new THREE.SphereGeometry(0.22, 16, 12);
    (meth.c || []).forEach((c, j) => {
      const t = this.tOf(c[1]); if (t < 0 || t > this.len) return; const w = c[3].find((v) => v != null), grp = new THREE.Group();
      const stalk = new THREE.Mesh(stalkGeo, new THREE.MeshBasicMaterial({ color: '#dfe9f7', transparent: true, opacity: 0.7 })); stalk.scale.y = 1.5; stalk.position.y = RH + 1.15; grp.add(stalk);
      const ball = new THREE.Mesh(ballGeo, new THREE.MeshBasicMaterial({ color: w > 0 ? '#ffcf5a' : '#7dfcd6' })); ball.position.y = RH + 1.9; ball.userData.cj = j; grp.add(ball);
      this.methGrp.add(grp); this.lolli.push({ grp, ball, c, t, x: 0 });
    });
  }

  // ── the bend track: the whole gene as a thin strip, every predicted bend a tick as tall as its angle, and the window on show ──
  buildTrack() {
    const el = this.track = document.createElement('div'); el.className = 'gtrack glass';
    el.innerHTML = `<div class="gt-head"><b class="gt-b">Predicted bends along the gene</b><b class="gt-a">Measured CpGs along the gene</b><b class="gt-m">Disease mutations along the gene</b><b class="gt-i">Predicted impact of a change, along the gene</b><b class="gt-f">Transcription factors along the gene</b><b class="gt-s">Methylation along the gene, in the chosen cells</b><span class="gt-win"></span><span class="gt-leg" title="Each V is opened to the angle of its bend">${veeIcon(25)}25°<em></em>${veeIcon(50)}50°</span></div><div class="gt-wrap"><canvas></canvas><div class="gt-lens"><i></i></div><div class="gt-tip"></div></div>`;
    this.tkWrap = el.querySelector('.gt-wrap'); this.tkCv = el.querySelector('canvas'); this.tkLens = el.querySelector('.gt-lens'); this.tkTip = el.querySelector('.gt-tip'); this.tkWin = el.querySelector('.gt-win');
    const at = (e) => { const r = this.tkCv.getBoundingClientRect(); return cl((e.clientX - r.left) / r.width, 0, 1); }; let grab = null;
    this.tkWrap.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation(); const u = at(e), a = this.uOf(this.w0), b = this.uOf(this.w1), W = this.tkCv.clientWidth, pad = 8 / W; this.tkWrap.setPointerCapture(e.pointerId);
      grab = { d: this.zoomed && u > a - pad && u < b + pad ? (a + b) / 2 - u : null, u, moved: false };
    });
    this.tkWrap.addEventListener('pointermove', (e) => {
      const u = at(e); this.trackTip(u);
      if (!grab) return; if (Math.abs(u - grab.u) * this.tkCv.clientWidth > 2) grab.moved = true;
      if (grab.moved && this.zoomed) this.centreOn(this.tOfU(cl(u + (grab.d || 0), 0, 1)));
    });
    const up = () => { if (grab && !grab.moved) this.flyTo(this.tOfU(grab.u), this.zoomed ? this.qT : this.firstZoom(this.tOfU(grab.u))); grab = null; };
    this.tkWrap.addEventListener('pointerup', up); this.tkWrap.addEventListener('pointercancel', () => { grab = null; });
    this.tkWrap.addEventListener('pointerleave', () => { this.tkTip.style.display = 'none'; });
  }
  firstZoom(t) { const r = this.regions[this.regAt(t)]; return cl(Math.log(8) / Math.max(1.2, this.lm - r.ld), 0.15, 1); } // a click on the track goes in ~8×
  trackTip(u) {
    const t = this.tOfU(u), W = this.tkCv.clientWidth, r = this.regions[this.regAt(t)], S = this.S; let s = '';
    if (S) { const a = lower(S.t, this.tOfU(cl(u - 3 / W, 0, 1))), b = lower(S.t, this.tOfU(cl(u + 3 / W, 0, 1)) + 1e-6); let m = 0; for (let i = a; i < b; i++) m = Math.max(m, S.d[i]); if (b > a) s = b - a === 1 ? ` · bend of ${m.toFixed(0)}°` : ` · ${(b - a).toLocaleString()} bends here, up to ${m.toFixed(0)}°`; }
    if (this.I && !this.age) { const q = this.impactAt(u); s = !q ? ' · no scores here' : q.n < 3 ? ` · impact ${q.x.toFixed(1)}, ${topShare(q.x)}` : ` · ${q.n.toLocaleString()} letters, impact up to ${q.x.toFixed(1)}, average ${q.v.toFixed(1)}`; }
    this.tkTip.style.display = 'block'; this.tkTip.style.left = `${u * W}px`; this.tkTip.innerHTML = `<b style="color:${RCOL[r.k]}">${RNAME[r.k]}</b> bp ${(Math.floor(t) + 1).toLocaleString()}${s}`;
  }
  drawTrack() {
    const W = this.tkWrap.clientWidth, H = 26; if (!W || this.trackW === W) return; this.trackW = W; const dpr = Math.min(2, devicePixelRatio || 1), cv = this.tkCv; cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px';
    const c = cv.getContext('2d'); c.scale(dpr, dpr); c.clearRect(0, 0, W, H); const base = H - 4;
    this.regions.forEach((r) => { const x = r.u0 * W, w = r.share * W; c.fillStyle = RCOL[r.k]; c.globalAlpha = 0.09; c.fillRect(x, 0, w - 1, base); c.globalAlpha = 0.75; c.fillRect(x, base, w - 1, 1.5); });
    c.globalAlpha = 1; c.fillStyle = '#9ff0de'; this.exons.forEach(([a, b]) => { const x0 = this.uOf(a) * W, x1 = this.uOf(b) * W; c.fillRect(x0, base - 0.5, Math.max(1, x1 - x0), 3.5); });
    if (this.E) for (const t of [6, 2, 5, 7, 4, 1, 3, 0]) { c.fillStyle = TYPES[t].col; this.E.forEach((q) => { if (q.e.t !== t) return; const x0 = this.uOf(q.t0) * W; c.fillRect(x0, 0, Math.max(1.5, this.uOf(q.t1) * W - x0), 3); }); }
    this.track.classList.toggle('aged', !!this.age && !this.age.mut); this.track.classList.toggle('stemd', !!this.age && !!this.age.stem); this.track.classList.toggle('mutd', !!this.age && !!this.age.mut && !this.age.tf); this.track.classList.toggle('tfd', !!this.age && !!this.age.tf); this.track.classList.toggle('impd', !!this.I && !this.age);
    if (this.age && this.age.mut) { // mutations: stacked by kind, on a log scale so that single ones still show
      const A = this.age, w = 2.5, N = Math.ceil(W / w), ng = A.col.length, B = new Uint16Array(N * ng); let top = 1; for (let k = 0; k < A.n; k++) B[Math.max(0, Math.min(N - 1, Math.floor(this.uOf(A.off[k]) * N))) * ng + A.grp(k)]++;
      if (A.high) { // height = the highest predicted impact in each step of the strip
        const T = new Float32Array(N), K = new Int8Array(N).fill(-1); for (let k = 0; k < A.n; k++) { const i = Math.max(0, Math.min(N - 1, Math.floor(this.uOf(A.off[k]) * N))), v = A.imp(k); if (v != null && v >= T[i]) { T[i] = v; K[i] = A.grp(k); } }
        for (let i = 0; i < N; i++) if (K[i] >= 0) { const h = 2 + (base - 4) * Math.min(1, T[i] / 45); c.fillStyle = A.col[K[i]]; c.fillRect(i * w, base - 1 - h, w - 0.5, h); }
        if (A.sel >= 0) { const x = this.uOf(A.off[A.sel]) * W; c.fillStyle = '#fff'; c.fillRect(x - 0.75, 0, 1.5, base); } return;
      }
      for (let i = 0; i < N; i++) { let t = 0; for (let g = 0; g < ng; g++) t += B[i * ng + g]; top = Math.max(top, t); }
      for (let i = 0; i < N; i++) { let t = 0; for (let g = 0; g < ng; g++) t += B[i * ng + g]; if (!t) continue; let y = base - 1; const h = 4 + (base - 6) * Math.log(t) / Math.max(1.6, Math.log(top)); for (let g = 0; g < ng; g++) { const n = B[i * ng + g]; if (!n) continue; const d = h * n / t; c.fillStyle = A.col[g]; c.fillRect(i * w, y - d, w - 0.5, d); y -= d; } }
      if (A.sel >= 0) { const x = this.uOf(A.off[A.sel]) * W; c.fillStyle = '#fff'; c.fillRect(x - 0.75, 0, 1.5, base); } return;
    }
    const Z = this.beads.Z; if (Z) { // the change since the youngest age: up = gained, down = lost, on the same scale as the pins; colour = level; grey = no clear change
      const A = this.age, st = A.n < W / 14 ? 4 : A.n < W / 6 ? 2.4 : 1.4, mid = (base - 1) / 2; c.fillStyle = 'rgba(200,220,245,.28)'; c.fillRect(0, mid - 0.5, W, 1);
      for (const pass of [0, 1]) for (let k = 0; k < A.n; k++) { const d = A.chg(k), v = A.lev(k); if (v < 0 || !d === !!pass) continue; const x = this.uOf(A.off[k]) * W, h = d && Z.r ? cl(A.dif(k) / Z.r, -1, 1) * (mid - 1) : 0; c.fillStyle = d ? `#${methColor(v, _mc).getHexString()}` : 'rgba(138,154,178,.7)'; const y0 = Math.min(mid, mid - h), y1 = Math.max(mid, mid - h); c.fillRect(x - st / 2, y0 - (d ? 2 : 1.5), st, y1 - y0 + (d ? 4 : 3)); }
      return;
    }
    if (this.age && this.age.seq) { // every CpG, by sequencing: the average of each narrow stretch
      const A = this.age, w = 3, N = Math.ceil(W / w), S = new Float32Array(N), M = new Uint16Array(N); for (let k = 0; k < A.n; k++) { const v = A.lev(k); if (v < 0) continue; const i = Math.max(0, Math.min(N - 1, Math.floor(this.uOf(A.off[k]) * N))); S[i] += v; M[i]++; } for (let i = 0; i < N; i++) if (M[i]) { const v = S[i] / M[i], h = 3 + v * (base - 6); c.fillStyle = `#${methColor(v, _mc).getHexString()}`; c.fillRect(i * w, base - 1 - h, w - 0.6, h); } return;
    }
    if (this.age) { // every measured CpG: colour = its level at this age, tall = changes with age
      const A = this.age, st = A.n < W / 14 ? 4 : A.n < W / 6 ? 2.4 : 1.4; for (const pass of [0, 1]) for (let k = 0; k < A.n; k++) { const d = A.chg(k), v = A.lev(k); if (v < 0 || !d === !!pass) continue; const x = this.uOf(A.off[k]) * W, h = d ? base - 3 : 7; c.fillStyle = `#${methColor(v, _mc).getHexString()}`; c.globalAlpha = d ? 1 : 0.75; c.fillRect(x - st / 2, base - 1 - h, st, h); } c.globalAlpha = 1; return;
    }
    if (this.I && !this.age) { // predicted impact: the highest score in each step, for the letters that have one
      const w = 1.5, N = Math.ceil(W / w), T = new Columns(N); for (const r of this.I) for (let i = 0; i < r.v.length; i++) { const k = Math.max(0, Math.min(N - 1, Math.floor(this.uOf(r.t0 + i + 0.5) * N))); T.add(k, k, r.v[i]); }
      const H = (q) => 1.5 + (base - 7) * Math.min(1, q / 50); T.each((k, v, x) => { const h = H(v), y = H(x); c.fillStyle = impCol(x); c.globalAlpha = 0.3; c.fillRect(k * w, base - 1 - y, w, y - h); c.globalAlpha = 1; c.fillStyle = impCol(v); c.fillRect(k * w, base - 1 - h, w, h); }); return;
    }
    const S = this.S; if (!S) return; const N = Math.round(W * dpr), M = new Float32Array(N); for (let i = 0; i < S.n; i++) { const k = Math.min(N - 1, Math.floor(this.uOf(S.t[i]) * N)); if (S.d[i] > M[k]) M[k] = S.d[i]; }
    const wide = S.n < W / 5 ? 1.6 : 1 / dpr; for (let k = 0; k < N; k++) if (M[k]) { const h = 5 + (M[k] - 25) / 25 * (base - 7); c.fillStyle = bendCss(M[k], S.n > W * 2 ? 0.85 : 1); c.fillRect(k / dpr, base - 1 - h, wide, h); }
  }
  placeTrack() {
    this.drawTrack(); const W = this.trackW || 1, a = this.uOf(this.w0) * W, b = this.uOf(this.w1) * W, w = Math.max(9, b - a), on = this.zoomed;
    this.tkLens.style.transform = `translateX(${((a + b) / 2 - w / 2).toFixed(1)}px)`; this.tkLens.style.width = `${w.toFixed(1)}px`; this.tkLens.classList.toggle('on', on);
    const [p0, p1, n] = this.windowBp, where = `bp ${p0.toLocaleString()}–${p1.toLocaleString()} of ${n.toLocaleString()}`, any = this.shown.some((k) => Math.abs(k.x) < HALF), txt = on ? (!this.S ? '' : !any ? 'no bend of 25° or more in view' : this.allShown ? 'every bend in view is drawn' : 'major bends drawn, zoom in for the rest') : `${this.S ? this.S.n.toLocaleString() : this.bend ? 'no' : '…'} bend${this.S && this.S.n === 1 ? '' : 's'} of 25° or more in ${n.toLocaleString()} bp · scroll to zoom in`;
    if (this.I && !this.age) { const k = `i/${this.In}/${on}/${where}`; if (this.ageT !== k) { this.ageT = k; this.tkWin.textContent = `${on ? where + ' · ' : ''}${this.In.toLocaleString()} letters scored`; if (this.onWindow) this.onWindow(on ? where : ''); } this.where = where; this.winT = ''; return; }
    if (this.age && this.age.mut) { const k = `${this.age.n}/${on}/${where}/${this.age.high}`; if (this.ageT !== k) { this.ageT = k; this.tkWin.textContent = `${on ? where + ' · ' : ''}${this.age.tf ? this.age.words : `${this.age.n.toLocaleString()} disease mutation${this.age.n === 1 ? '' : 's'}${this.age.high ? ' · height = predicted impact' : ''}`}`; if (this.onWindow) this.onWindow(on ? where : ''); } this.where = where; this.winT = ''; return; }
    if (this.age && this.age.seq) { const k = `${this.age.n}/${on}/${where}`; if (this.ageT !== k) { this.ageT = k; this.tkWin.textContent = `${on ? where + ' · ' : ''}${this.age.words()}`; if (this.onWindow) this.onWindow(on ? where : ''); } this.where = where; this.winT = ''; return; }
    const A = this.age; if (A) { let m = 0, q = 0; for (let k = 0; k < A.n; k++) { if (A.lev(k) >= 0) m++; if (Math.abs(A.chg(k)) > (A.stem ? 2.4 : 0)) q++; } const key = `${m}/${q}/${on}/${where}/${A.stem}/${!!this.beads.Z}`; if (this.ageT !== key) { this.ageT = key; this.tkWin.textContent = `${on ? where + ' · ' : ''}${A.stem && !m ? 'no methylation measured in this cell here' : `${m} measured, ${q} ${A.stem ? 'differ between cell states' : `change with age${this.beads.Z ? '' : ' (tall ticks)'}`}${A.stem ? ' (tall ticks)' : ''}`}`; if (this.onWindow) this.onWindow(on ? where : ''); } this.where = where; this.winT = ''; return; } this.ageT = '';
    if (txt !== this.winT) { this.winT = txt; this.tkWin.textContent = txt; if (this.onWindow) this.onWindow(on ? where : ''); } this.where = where;
  }

  // ── pointer ──
  setPointer(x, y) { this.pointer = x == null ? null : { x, y }; }
  screenCenter() { this.camera.updateMatrixWorld(); const [x, y] = px(new THREE.Vector3(0, 0, 0), this.camera); return { x, y }; }
  screenOfRegion(k) {
    let i = (this.regions || []).findIndex((r) => r.k === k); if (i < 0 && k === 'cds') i = (this.regions || []).findIndex((r) => r.k === 'body'); if (i < 0) return this.screenCenter();
    const a = Math.max(-HALF, this.rx[i]), b = Math.min(HALF, this.rx[i] + this.sg[i] * this.regions[i].len); if (b < a) return this.screenCenter();
    this.camera.updateMatrixWorld(); const [x, y] = px(this.B((a + b) / 2), this.camera); return { x, y };
  }
  // place along the drawn helix nearest to a screen point; .d = how far off it is (px)
  near(x, y) { let best = 0, bd = 1e9; for (let xx = -HALF; xx <= HALF; xx += 0.2) { const [sx, sy] = px(this.B(xx, 0, 0, _p), this.camera), d = Math.hypot(sx - x, sy - y); if (d < bd) { bd = d; best = xx; } } return { x: best, d: bd }; }
  xAt(x, y) { let best = 0, bd = 1e9; for (let xx = -HALF; xx <= HALF; xx += 0.1) { const [sx, sy] = px(this.B(xx, 0, 0, _p), this.camera), d = Math.abs(sx - x) + Math.abs(sy - y) * 0.05; if (d < bd) { bd = d; best = xx; } } return best; }
  pickCpG(x, y) {
    if (!this.lolli || !this.lolli.length) return -1; let best = -1, bd = 14;
    this.lolli.forEach((l) => { if (!l.grp.visible) return; const [sx, sy] = px(l.ball.getWorldPosition(_p), this.camera), d = Math.hypot(sx - x, sy - y); if (d < bd) { bd = d; best = l.ball.userData.cj; } }); return best;
  }
  pick(x, y) {
    const n = this.near(x, y); this.hoverBend = -1; const [ax, ay] = px(this.B(n.x, 0, 0, _p), this.camera), [bx, by] = px(_p.setFromMatrixColumn(this.camera.matrixWorld, 1).multiplyScalar(RH + 0.45).add(this.B(n.x)), this.camera), rad = Math.max(14, Math.hypot(ax - bx, ay - by)), regOf = (x) => { for (let i = this.regions.length - 1; i >= 0; i--) if (x >= this.rx[i] - 1e-6) return i; return 0; };
    for (const k of this.shown) if (k.v && k.w > 0.5 && Math.abs(k.v.x - x) < 11 && y > k.v.y - 5 && y < k.v.y + k.v.len + 14) { this.hoverBend = k.i; this.hoverX = k.x; return regOf(k.x); }
    if (n.d > rad) return -1; let b = 0.55; this.shown.forEach((k) => { const d = Math.abs(k.x - n.x); if (k.w > 0.5 && d < b) { b = d; this.hoverBend = k.i; } }); this.hoverX = n.x;
    return regOf(n.x);
  }
  click(x, y) { const e = this.elAt(x, y); if (e && this.onElem && !(this.age && this.beads.hit(x, y, this.camera) >= 0)) { this.onElem(e); return; } if (this.age) { const k = this.beads.hit(x, y, this.camera); if (k >= 0 && this.onAge) { this.onAge(k); return; } } const cj = this.pickCpG(x, y); if (cj >= 0 && this.onCpG) { this.onCpG(cj); return; } const i = this.pick(x, y); if (i >= 0) this.onRegion(this.regions[i]); }

  update(dt) {
    this.t += dt; if (this._panel !== this.panel || this._left !== this.left) this.fit();
    let ch = this.stepView(dt) || this.dirty; if (this.bendIn < 1) { this.bendIn = Math.min(1, this.bendIn + dt / 0.9); ch = true; }
    const wantSpin = this.bent || this.zoomed ? 0 : 0.35; this.spin += (wantSpin - this.spin) * (1 - Math.pow(0.05, dt)); if (Math.abs(this.spin) < 0.004 && !wantSpin) this.spin = 0;
    if (ch || this.spin || this.rolling) { this.dirty = false; if (!this.rebuild(dt)) this.dirty = true; }
    const cam = this.camera, pinTop = this.age ? RH + this.beads.top(2.25) : 0, VH = this.S && this.S.n ? cl(innerHeight * 0.036, 17, 26) : 0, vh = VH ? VH + 15 : 0, LY = (this.age ? Math.max(3.7, pinTop + 0.15) : this.lolli.length ? 4.2 : this.isl.length ? 3.4 : 2.3) + vh / (this._unit || 20); // the lines over the parts leave room for the Vs that hang from them
    if (this.age) { if (ch || this.ageChanged) { this.ageChanged = false; this.beads.choose((t) => (t < this.w0 - 1 || t > this.w1 + 1 ? null : this.xOf(t)), -HALF, HALF, 0.42); } this.beads.lay((x) => { const u = this.bent ? this.Ng(x) : _Y, p = this.B(x, 0, 0, this._bp || (this._bp = new THREE.Vector3())).addScaledVector(u, RH - 0.05); return { p, u }; }, 1.75, this.t, this.hoverAge); const re = this._re || (this._re = new THREE.Vector3()); this.beads.ruler(this.layer, cam, this.B(-HALF - 0.5, 0, 0, re).addScaledVector(_Y, RH - 0.05), _Y); }
    if (this.rnaD) this.rna.update(dt, this, this.rx[1], this.rx[this.regions.length - 1], HALF);
    this.stepTf(dt);
    // labels, pins, helix, Vs and the brace have to fit between the top bar and the strip: move the helix up or down for that, and back off if need be
    const roof = this.zoomed ? 80 : 50, foot = innerHeight - (this.barOn ? 134 : 90), up = this.maxY + LY, dn = 2.6 - this.minY, k18 = 2 * Math.tan(18 * D2R), want = Math.max(this.dist, Math.min(this.dist * 1.45, innerHeight * (up + dn) / (k18 * Math.max(60, foot - roof - 96)))), ease = this.vd == null ? 1 : 1 - Math.pow(0.12, dt);
    this.vd = this.vd == null ? want : this.vd + (want - this.vd) * ease; const unit = this._unit = innerHeight / (this.vd * k18), y0 = Math.max(roof + 50 + up * unit, Math.min(foot - 46 - dn * unit, innerHeight / 2)), sy = (innerHeight / 2 - y0) / unit; this.sy = this.sy == null ? sy : this.sy + (sy - this.sy) * ease;
    this.camBase.lerp(_tb.set(Math.sin(this.t * 0.25) * 1.5, 4.5 - this.sy, this.vd), 0.05);
    this.turn.update(dt); this.turn.apply(cam, this.camBase, _tl.set(0, -this.sy, 0), _tc.set(0, 0, 0));
    const p = this.pointer; this.hoverAge = p && this.age ? this.beads.hit(p.x, p.y, cam) : -1; this.hoverCpG = p ? this.pickCpG(p.x, p.y) : -1; this.hoverBend = -1; this.hoverEl = p && this.hoverCpG < 0 && this.hoverAge < 0 ? this.elAt(p.x, p.y) : null; this.hover = p && this.hoverCpG < 0 && this.hoverAge < 0 && !this.hoverEl ? this.pick(p.x, p.y) : -1; if (this.E) this.tr.mat.uniforms.t.value = this.t;
    this.lolli.forEach((l, j) => { if (!l.grp.visible) return; const hot = l.ball.userData.cj === this.hoverCpG || l.ball.userData.cj === this.selCpG; l.ball.scale.setScalar(hot ? 1.6 : 1); this.B(l.x, 0, 0, l.grp.position).addScaledVector(this.bent ? this.Ng(l.x) : _Y, Math.sin(this.t * 1.6 + j) * 0.08); });
    this.parts.forEach((m, i) => { m.mat.emissiveIntensity += ((i === this.hover && this.hoverBend < 0 ? 0.9 : 0.25) - m.mat.emissiveIntensity) * 0.15; });
    this.placeTrack();
    const V = (x, y) => this.B(x, 0, 0, _p).addScaledVector(_Y, y), at = (el, x, y, s = '') => { el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)${s}`; }, vis = (el, on) => { const d = on ? '' : 'none'; if (el.style.display !== d) el.style.display = d; };
    this.isl.forEach((c) => { const a = Math.max(-HALF, c.x0), b = Math.min(HALF, c.x1); c.at = b > a ? px(V((a + b) / 2, this.age ? pinTop + 0.1 : RH + 0.95), cam) : null; });
    // all parts lie on one straight line over the gene, each in its own colour; the Vs hang from it, and a name that would run into its neighbour's moves up a row
    const boxes = [], vis1 = []; this.rl = []; let yl = 1e9; this.regions.forEach((r, i) => {
      const el = this.lab[i], a = Math.max(-HALF, this.rx[i]), b = Math.min(HALF, this.rx[i] + this.sg[i] * r.len), on = b - a > 0.12; vis(el, on); if (!on) return;
      const x0 = px(V(a, LY), cam)[0], x1 = px(V(b, LY), cam)[0]; for (let k = 0; k <= 8; k++) yl = Math.min(yl, px(V(a + (b - a) * k / 8, LY), cam)[1]); vis1.push({ el, i, r, x0: Math.min(x0, x1), x1: Math.max(x0, x1), w: Math.abs(x1 - x0) });
    });
    if (!this.zoomed) for (const x of [-HALF - 1.6, HALF + 1.6]) yl = Math.min(yl, px(this.B(x, 0, 0, _p), cam)[1] - 14 - vh);
    const RHt = 34 + (this.refMeth ? 18 : 0), rows = []; [...vis1].sort((a, b) => b.w - a.w).forEach((q) => { const sm = q.w < 92, sub_ = fmt(q.r.len).length + (q.r.k === 'promoter' || q.r.k === 'terminator' ? 6 : 0), tw = Math.max(RNAME[q.r.k].length * (sm ? 6.4 : 8.2), sub_ * (sm ? 5.9 : 6.8)) / 2 + 4, c = (q.x0 + q.x1) / 2; q.l = c - tw; q.rr = c + tw; q.row = 0; while (rows[q.row] && rows[q.row].some((o) => q.l < o.rr && q.rr > o.l)) q.row++; (rows[q.row] = rows[q.row] || []).push(q); });
    yl = Math.max(yl - 4, roof + 6 + Math.min(3, rows.length) * RHt + 8); this.yl = this.yl == null || Math.abs(this.yl - yl) > 200 ? yl : this.yl + (yl - this.yl) * ease; const y = this.yl;
    vis1.forEach((q) => { const { el, i } = q; at(el, q.x0, y, ' translate(0,-100%)'); el.style.width = `${Math.max(3, q.w - 2).toFixed(1)}px`; el.style.setProperty('--up', `${q.row * RHt}px`); el.classList.toggle('up', q.row > 0 && !vis1.some((o) => o.row < q.row && Math.abs((q.x0 + q.x1) / 2 - (o.l + o.rr) / 2) < (o.rr - o.l) / 2)); el.classList.toggle('noname', q.row > 2); el.classList.toggle('hot', i === this.hover); el.classList.toggle('narrow', q.w < 92); this.rl[i] = [q.x0, q.x1, y]; if (q.row < 3) boxes.push([q.l, q.rr, y - 8 - (q.row + 1) * RHt, y - 8 - q.row * RHt]); boxes.push([q.x0, q.x1, y - 5, y + 3]); });
    // a V hanging from the line for each bend drawn on the helix: its tip is the place of the bend, straight above it, and it is open to the bend's own angle
    this.veeL.length = 0; let lastV = -1e9; for (const k of this.shown) {
      k.v = null; if (this.veeL.length >= NV || Math.abs(k.x) > HALF + 0.05 || k.w * this.bendIn < 0.25) continue; const l = this.rl[this.regAt(this.S.t[k.i])]; if (!l) continue; const [tx, ty] = px(this.B(k.x, 0, 0, _p), cam), d = this.S.d[k.i], v = k.v = { x: cl(tx, l[0] + 1, l[1] - 1), y: l[2] - 1, deg: d, len: VH * k.w * this.bendIn, hot: k.i === this.hoverBend, tx, ty, num: '' };
      if (k.w > 0.6 && Math.abs(v.x - lastV) > 25) { v.num = `${Math.round(d)}°`; lastV = v.x; } this.veeL.push(v); boxes.push([v.x - 13, v.x + 13, y, y + v.len + 15]);
    }
    this.vees.lay(this.veeL);
    // brace under the gene body, with what the middle of the view is
    const R = this.regions, b0 = Math.max(-HALF, this.rx[1]), b1 = Math.min(HALF, this.rx[R.length - 1]); vis(this.brace, b1 - b0 > 0.3); let under = 0; const hintEl = this.hintEl || (this.hintEl = document.getElementById('lvhint')), floor = innerHeight - (this.barOn ? 134 : 90); // top of the bend track
    if (b1 - b0 > 0.3) { const BV = (x) => { this.B(x, 0, 0, _p); _p.y = this.bent ? this.minY - 2.3 : -2.4; return _p; }; let [x0, y0] = px(BV(b0), cam); const [x1] = px(BV(b1), cam), lowest = y0 - 1.1 * Math.abs(px(V(0, 1), cam)[1] - px(V(0, 0), cam)[1]); y0 = Math.min(y0, floor - 40); const drop = cl(floor - 20 - y0, 20, 74); if (this._drop !== Math.round(drop)) { this._drop = Math.round(drop); this.brace.firstChild.style.top = this._drop + 'px'; } at(this.brace, x0, y0); under = this._under = y0 + drop + 26; const tight = this.bent && lowest > y0 + drop - 4; if (tight !== this._tight) { this._tight = tight; this.brace.style.opacity = tight ? 0 : 1; } /* a gene that fills the height: no caption over its helix */ this.brace.style.width = `${(x1 - x0).toFixed(1)}px`; this.brace.classList.toggle('open5', this.rx[1] < -HALF - 0.01); this.brace.classList.toggle('open3', this.rx[R.length - 1] > HALF + 0.01); }
    const bt = this.whereText() + (this.rnaD ? ` · ${this.rnaD.say}` : ''); if (bt !== this.braceT) { this.braceT = bt; this.brace.firstChild.textContent = bt; } { const h = hintEl && !hintEl.classList.contains('quiet') && getComputedStyle(hintEl).display !== 'none' && y1Brace(this) > innerHeight - (this.barOn ? 172 : 128); if (h !== this._bh) { this._bh = h; this.brace.firstChild.style.opacity = h ? 0 : 1; } }
    // ends: 5′ and 3′, or how much more of the gene lies past the edge
    [[this.end5, -HALF - 1.6, this.xs < -HALF - 0.01, this.w0, 0], [this.end3, HALF + 1.6, this.xe > HALF + 0.01, this.len - this.w1, 1]].forEach(([el, x, more, bp, i]) => {
      const [ex, ey] = px(this.B(x, 0, 0, _p), cam); at(el, cl(ex, 44, innerWidth - 44), more ? Math.min(ey + 46, floor - 62) : ey, ' translate(-50%,-50%)'); const s = more ? (i ? `${fmt(Math.round(bp))} ›` : `‹ ${fmt(Math.round(bp))}`) : i ? '3′' : '5′';
      if (this.endT[i] !== s) { this.endT[i] = s; el.textContent = s; el.classList.toggle('more', more); el.title = more ? 'More of the gene this way' : ''; }
    });
    let last = null; const mark = (el, x, dy) => { if (!el) return; const on = Math.abs(x) <= HALF + 0.05; vis(el, on); if (!on) return; const [mx, my] = px(V(x, this.E ? -2.3 : -1.7), cam); let y = my + dy; if (last && Math.abs(mx - last[0]) < 118) y = Math.max(y, last[1] + 34); at(el, mx, y); last = [mx, y]; };
    mark(this.tss, this.rx[1], 0); const ci = R.findIndex((r) => r.k === 'cds'); if (ci >= 0) { mark(this.atg, this.rx[ci], 34); mark(this.stop, this.rx[ci] + this.sg[ci] * R[ci].len, 34); }
    // exon names, where an exon is wide enough to carry one
    const names = boxes.slice(); let k = 0; if (this.exons.length > 1) for (let i = Math.max(0, lowerEx(this.exons, this.w0)); i < this.exons.length && k < this.exLab.length; i++) { const [a, b] = this.exons[i]; if (a > this.w1) break; const xa = Math.max(-HALF, this.xOf(a)), xb = Math.min(HALF, this.xOf(b - 0.5)); if (xb - xa < 1.5) continue; const el = this.exLab[k++]; vis(el, true); const s = `Exon ${i + 1}`; if (el.textContent !== s) el.textContent = s; const [ex, ey] = px(V((xa + xb) / 2, RH + 0.35), cam); at(el, ex, ey, ' translate(-50%,-100%)'); names.push([ex - 24, ex + 24, ey - 14, ey]); } for (; k < this.exLab.length; k++) vis(this.exLab[k], false);
    [...this.isl].sort((a, b) => b.t1 - b.t0 - (a.t1 - a.t0)).forEach((c) => { let ok = !!c.at; if (ok) { if (!c.w) { vis(c.el, true); c.w = (c.el.offsetWidth || 90) / 2 + 4; } const x = c.at[0]; let y = c.at[1], r = 0; for (; r < 5; r++) { const h = names.find((n) => x - c.w < n[1] && x + c.w > n[0] && y - 14 < n[3] && y > n[2]); if (!h) break; y = h[2] - 1; } ok = r < 5 && c.at[1] - y < 48; if (ok) { names.push([x - c.w, x + c.w, y - 14, y]); at(c.el, x, y, ' translate(-50%,-100%)'); } } vis(c.el, ok); });
    const [nx, ny] = px(_p.set(0, Math.min(-7.9, (this.bent ? this.minY - 1 : 0) - 7.4), 0), cam); const noteY = Math.max(Math.min(ny, floor - 100), under), room = noteY + 52 < floor - (hintEl && !hintEl.classList.contains('quiet') ? 40 : 0); this.dirNote.style.opacity = room ? 1 : 0; at(this.dirNote, nx, noteY, ' translate(-50%,0)'); const nt = this.noteText(); if (nt !== this.noteT) { this.noteT = nt; this.dirNote.textContent = nt; }
    this.drawTip(p);
  }
  whereText() {
    const nm = this.g[0]; if (this.q < 0.05) return `One gene — ${nm}`; const m = (this.w0 + this.w1) / 2, E = this.exons, r = R_(this, m), inside = this.w0, out = this.w1;
    if (r.k === 'promoter' || r.k === 'terminator' || !E.length) return nm; const i = E.findIndex(([a, b]) => inside >= a && out <= b); if (i >= 0) return `${nm} — inside exon ${i + 1} of ${E.length}`;
    for (let j = 0; j < E.length - 1; j++) if (inside >= E[j][1] && out <= E[j + 1][0]) return `${nm} — inside intron ${j + 1} of ${E.length - 1}`;
    let a = -1, b = -1; E.forEach(([x, y], j) => { if (y > inside && x < out) { if (a < 0) a = j; b = j; } }); return a < 0 ? nm : a === b ? `${nm} — around exon ${a + 1} of ${E.length}` : `${nm} — exons ${a + 1}–${b + 1} of ${E.length}`;
  }
  noteText() {
    const S = this.S, vis = this.shown.filter((k) => k.w > 0.5 && Math.abs(k.x) < HALF).length; let lo = 1e9, hi = 0; this.sg.forEach((s, i) => { if (this.rx[i] < HALF - 0.05 && this.rx[i] + s * this.regions[i].len > -HALF + 0.05) { lo = Math.min(lo, s); hi = Math.max(hi, s); } }); const even = hi / lo < 1.06;
    const dir = `Drawn 5′→3′ in the direction of transcription${this.plus ? '' : ' — this gene is read from the reverse strand'}.`, sc = even ? ` To scale: ${fmt(Math.round(this.w1 - this.w0))} across.` : ' Part widths are schematic; sizes are real.';
    const b = !S ? '' : !vis ? (this.zoomed ? ' No bend of 25° or more in this stretch.' : '') : this.allShown ? ` Every bend of 25° or more predicted ${this.zoomed ? 'in this stretch' : 'along the gene'} is drawn${even ? ' at its true spacing,' : ','} at its own angle and in its own direction.` : ` Pink Vs on the lines: ${this.zoomed ? 'the larger bends in this stretch. Zoom further in to see every one.' : 'major bends predicted from the gene’s sequence. Scroll to zoom in and see every one.'}`;
    return dir + sc + b;
  }
  drawTip(p) {
    const T = this.tip; let h = this.hoverAge >= 0 && p && this.age ? this.age.tip(this.hoverAge) : '';
    if (!h && p && this.rnaD && this.hoverCpG < 0 && this.rna.hit(p.x, p.y, this.camera)) h = `<b style="color:#86e08f">RNA polymerase</b><span>Reads the gene from the start and copies it into RNA. The strand’s free 5′ end came out first.</span>`;
    if (!h && p && this.hoverEl) h = elTip(this.hoverEl, 'click for details');
    if (h) { /* a measured CpG, a polymerase or a regulatory element */ } else if (this.hoverCpG >= 0 && p) { const c = this.meth.c[this.hoverCpG]; h = `<b style="color:${c[3].find((v) => v != null) > 0 ? '#ffcf5a' : '#7dfcd6'}">${c[0]}</b><span>Epigenetic clock CpG · click for details</span>`; } else if (this.hover >= 0 && p) {
      const r = this.regions[this.hover], rv = this.refMeth && this.refMeth[r.k], S = this.S, j = this.hoverBend;
      if (j >= 0) h = `<b style="color:${bendCss(S.d[j])}">${this.bend.mapped ? 'Bend' : 'Predicted bend'} · ${S.d[j].toFixed(0)}°</b><span>bp ${(S.t[j] + 1).toLocaleString()} · genomic ${this.posOf(S.t[j]).toLocaleString()}</span>`;
      else { const t = this.inv(this.hoverX), e = this.exons.findIndex(([a, b]) => t >= a && t < b), it = this.exons.length > 1 && r.k !== 'promoter' && r.k !== 'terminator' && this.q > 0.02 ? ` · ${e >= 0 ? `exon ${e + 1}` : `intron ${Math.max(1, this.exons.filter(([a]) => a <= t).length)}`}` : '';
        h = `<b style="color:${RCOL[r.k]}">${RNAME[r.k]}</b><span>${fmt(r.len)} · ${r.a.toLocaleString()}–${r.b.toLocaleString()}${it}${r.k === 'cds' || r.k === 'body' ? ' · click to see exons' : ' · click to open it'}</span>${rv ? `<span>Reference: ${Math.round(rv.m * 100)}% methylated · ${rv.n} of ${rv.of} CpGs have data · click to see each CpG</span>` : ''}`; }
    }
    if (!h) { T.style.display = 'none'; return; } if (T._h !== h) { T._h = h; T.innerHTML = h; } T.style.display = 'block'; T.style.transform = `translate(${p.x + 16}px,${p.y + 14}px)`;
  }
}
const R_ = (S, t) => S.regions[S.regAt(t)], y1Brace = (S) => S._under || 0; // lower edge of the caption under the gene
const reduce = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
function lower(a, x) { let lo = 0, hi = a.length; while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] < x) lo = m + 1; else hi = m; } return lo; }
function lowerEx(E, x) { let i = 0; while (i < E.length && E[i][1] <= x) i++; return i; }
