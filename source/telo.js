// The telomere view: the tip of one chromosome arm. On top the whole telomere, at the same scale for every end and age, so that it really gets
// shorter as the age slider moves: ordinary DNA, the TTAGGG repeats with their shelterin proteins, and the t-loop that hides the end.
// Under it the magnifier with the real letters of this chromosome end, out to the single-stranded 3′ tip, where telomerase can add repeats
// and a cell division takes some away.
// Data: telo.json (built by telomere/build_telo.py). Letters: T2T-CHM13. Length and yearly change per end: Jain et al. 2026.
import { get } from './net.js';
import * as THREE from 'three';
import { PieceScene, KIND, glass } from './piece.js';
import { COMP } from './region.js';
import { px } from './anatomy.js';
const cl = THREE.MathUtils.clamp, K = 0.0042, SUB = 1200, OH = 60, STEP = 48, LOOP = 0.5, AGE0 = 47.5;
KIND.s = '#5b9bff'; KIND.t = '#ffbf47'; KIND.v = '#c58bff';
export const SHELT = [
  { k: 'TRF1', g: 'TERF1', col: '#2fd3b5', does: 'grips the double-stranded repeats' }, { k: 'TRF2', g: 'TERF2', col: '#4c8dff', does: 'grips the repeats and folds the end into the loop' },
  { k: 'RAP1', g: 'TERF2IP', col: '#a9c1ff', does: 'rides on TRF2' }, { k: 'TIN2', g: 'TINF2', col: '#ffe08a', does: 'ties TRF1, TRF2 and TPP1 together' },
  { k: 'TPP1', g: 'ACD', col: '#ff9ec4', does: 'carries POT1 and calls in telomerase' }, { k: 'POT1', g: 'POT1', col: '#ff5d73', does: 'covers the single-stranded tip' }];
export const TELOMERASE = [{ k: 'TERT', g: 'TERT', col: '#c77dff', does: 'the enzyme that writes the repeats' }, { k: 'TERC', g: 'TERC', col: '#7dfcd6', does: 'its RNA, holding the template' }, { k: 'dyskerin', g: 'DKC1', col: '#8fb2d6', does: 'keeps the RNA stable' }];

let dataP = null;
export function teloData() { if (!dataP) dataP = get('telo.json').then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).then((D) => { const M = D.ends.filter((e) => e.m); D.avg = { m: M.reduce((a, e) => a + e.m, 0) / M.length, b: M.reduce((a, e) => a + e.b[0], 0) / M.length }; D.rank = M.slice().sort((a, b) => a.m - b.m); return D; }).catch((e) => { dataP = null; throw e; }); return dataP; }
export const lengthAt = (D, e, age) => { const own = e.m != null; return (own ? e.m : D.avg.m) - (own ? e.b[0] : D.avg.b) * (age - AGE0); };
export const LO = 20, HI = 90;

function decode(s, n) { const b = atob(s); let o = ''; for (let i = 0; i < b.length; i++) { const x = b.charCodeAt(i); o += 'ACGT'[x >> 6] + 'ACGT'[x >> 4 & 3] + 'ACGT'[x >> 2 & 3] + 'ACGT'[x & 3]; } return o.slice(0, n); }
// one chromosome end as the magnifier needs it: base 0 lies 1,200 bases before the first repeat; the tip moves
const RX = /(TTAGGG)|(?:TTAGGGG|TTTAGGG|TTAAGGG|TTAGAGG|TCAGGG|TGAGGG|TTGGGG|CTAGGG|TTCGGG|TAAGGG|ATAGGG|TTACGG)/g;
export function teloPiece(D, e) {
  const q = decode(e.s, e.n).slice(D.sub - SUB), m = q.lastIndexOf('TTAGGGTTAGGGTTAGGG'), end = m > SUB ? m + 18 : q.length, kd = new Uint8Array(end); // from there on: perfect repeats in the same register
  RX.lastIndex = SUB; let x; while ((x = RX.exec(q)) && x.index < end) kd.fill(x[1] ? 1 : 2, x.index, x.index + x[0].length);
  const at = (o) => (o < end ? q[o] : 'TTAGGG'[(o - end) % 6]);
  const P = { sub: SUB, ref: end, dMin: 0, dMax: 0, len: 0, clocks: [], islands: [], own: [], bends: [], feats: [], known: true, isEx: false, cd: null, prot: null, at,
    base: (o) => (o >= 0 && o < P.dMax ? at(o) : null), kind: (o) => (o < 0 ? 'x' : o < SUB ? 's' : o >= end ? 't' : kd[o] === 1 ? 't' : 'v'),
    text(a, b) { let s = ''; for (let o = a; o < b; o++) s += P.base(o) || '·'; return s; },
    snap(o) { o = Math.round(o); for (let d = 0; d < 14; d++) for (const s of [d, -d]) { let k = 0; while (k < 6 && at(o + s - 6 + k) === 'GGTTAG'[k]) k++; if (k === 6) return o + s; } return o; } }; // ends come out in the register telomerase leaves: …GGTTAG-3′
  return P;
}

// a tube whose path is rewritten in place while the telomere moves
class LiveTube {
  constructor(n, rad, mat) {
    this.n = n; this.k = rad; const g = this.g = new THREE.BufferGeometry(), I = []; for (let i = 0; i < n - 1; i++) for (let j = 0; j < rad; j++) { const a = i * rad + j, b = i * rad + (j + 1) % rad; I.push(a, a + rad, b, b, a + rad, b + rad); }
    g.setIndex(I); for (const [a, s] of [['position', 3], ['normal', 3], ['color', 3]]) g.setAttribute(a, new THREE.BufferAttribute(new Float32Array(n * rad * s), s).setUsage(THREE.DynamicDrawUsage)); this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false;
  }
  set(X, Y, Z, r) {
    const { n, k } = this, P = this.g.attributes.position.array, N = this.g.attributes.normal.array; let ux = 0, uy = 0, uz = 1;
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1); let tx = X[b] - X[a], ty = Y[b] - Y[a], tz = Z[b] - Z[a]; const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
      let d = ux * tx + uy * ty + uz * tz; ux -= d * tx; uy -= d * ty; uz -= d * tz; d = Math.hypot(ux, uy, uz) || 1; ux /= d; uy /= d; uz /= d; const vx = ty * uz - tz * uy, vy = tz * ux - tx * uz, vz = tx * uy - ty * ux;
      for (let j = 0; j < k; j++) { const w = j / k * Math.PI * 2, c = Math.cos(w), s = Math.sin(w), q = (i * k + j) * 3, nx = c * ux + s * vx, ny = c * uy + s * vy, nz = c * uz + s * vz; N[q] = nx; N[q + 1] = ny; N[q + 2] = nz; P[q] = X[i] + nx * r; P[q + 1] = Y[i] + ny * r; P[q + 2] = Z[i] + nz * r; }
    }
    this.g.attributes.position.needsUpdate = this.g.attributes.normal.needsUpdate = true;
  }
  paint(f) { const C = this.g.attributes.color.array; for (let i = 0; i < this.n; i++) { const c = f(i); for (let j = 0; j < this.k; j++) C.set([c.r, c.g, c.b], (i * this.k + j) * 3); } this.g.attributes.color.needsUpdate = true; }
}
const glowing = (o) => { const m = new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.35, metalness: 0.1, emissive: '#ffffff', emissiveIntensity: 0.4, ...o }); m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance *= vColor.rgb;'); }; return m; };

const NS = 460, NC = 30, OW = 1.15; // samples along the strand, shelterin complexes, drawn length of the overhang (far longer than scale)
export class TeloScene extends PieceScene {
  constructor(layer, { onPos, onBack, onProtein, onState }) {
    super(layer, { onPos, onStep: () => {} }); this.onBack = onBack; this.onProtein = onProtein; this.onState = onState; this.TY = 6.5; this.vees.g.visible = false;
    this.ov = new THREE.Group(); this.scene.add(this.ov); this.st = [0, 1].map(() => { const t = new LiveTube(NS, 6, glowing()); this.ov.add(t.mesh); return t; });
    this.rg = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.022, 0.022, 1, 5), new THREE.MeshBasicMaterial({ color: '#9fb9da', transparent: true, opacity: 0.55 }), 230); this.rg.frustumCulled = false; this.ov.add(this.rg);
    this.pr = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 18, 12), new THREE.MeshStandardMaterial({ color: '#a8a8a8', roughness: 0.4, emissive: '#ffffff', emissiveIntensity: 0.4 }), NC * 6 + 8); this.pr.setColorAt(0, new THREE.Color('#fff')); this.pr.frustumCulled = false; this.ov.add(this.pr);
    this.pr.material.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance *= vColor.rgb;'); };
    this.tipBall = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 12), new THREE.MeshBasicMaterial({ color: '#fff3c9' })); this.ov.add(this.tipBall);
    this.ghost = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(160 * 3), 3)), new THREE.LineDashedMaterial({ color: '#ffdf9a', transparent: true, opacity: 0.55, dashSize: 0.22, gapSize: 0.18 })); this.ghost.frustumCulled = false; this.ov.add(this.ghost);
    // at the magnified tip: the ends of the two strands, telomerase with its RNA, and the enzyme that fills in the other strand
    const ball = (c, r) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), new THREE.MeshBasicMaterial({ color: c })); m.visible = false; this.helix.add(m); return m; }; this.end3 = ball('#fff3c9', 0.3); this.end5 = ball('#9fc4ff', 0.26);
    this.te = new THREE.Group(); this.te.visible = false; this.helix.add(this.te); const lump = (c, r, x, y, z, seed) => { const g = new THREE.IcosahedronGeometry(r, 5), p = g.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = v.clone().normalize(), f = 1 + 0.1 * Math.sin(n.x * 4.1 + seed) * Math.cos(n.y * 3.7 + seed * 2) + 0.07 * Math.sin(n.z * 6.3 + seed * 3); v.multiplyScalar(f); p.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); const m = new THREE.Mesh(g, glass(c)); m.position.set(x, y, z); return m; };
    this.te.add(lump('#c77dff', 2.75, 0.4, 0.2, -0.3, 1), lump('#a45cf0', 1.7, 2.9, 1.2, -0.8, 2.2), lump('#8fb2d6', 1.5, 3.6, -1.5, -1.2, 3.1)); const rp = []; for (let i = 0; i <= 26; i++) { const u = i / 26; rp.push(new THREE.Vector3(-1.6 + u * 6.4, -1.9 + Math.sin(u * 9) * 0.9 + u * 2.2, -1.4 + Math.cos(u * 7) * 0.9)); }
    this.te.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rp), 90, 0.11, 8), new THREE.MeshStandardMaterial({ color: '#7dfcd6', emissive: '#7dfcd6', emissiveIntensity: 0.5, roughness: 0.4 })));
    this.fi = lump('#5fa8ff', 1.7, 0, 0, 0, 4.4); this.fi.visible = false; this.helix.add(this.fi);
    this.X = new Float32Array(NS); this.Y = new Float32Array(NS); this.Z = new Float32Array(NS); this.m = null; this.mor = 1; this.morT = 1; this.off = null; this.extra = 0; this.Lbp = this.LT = 4000; this.L20 = 4600; this.job = null; this.follow = true; this.gE = this.cE = 0; this.tpl = null; this.dirty = true;
  }
  setScale() { this.zones = null; }
  fit() { super.fit(); this.slim = innerWidth < 760; if (this.ov) { this.TY = this.slim ? 13 : 6.5; this.HY = this.slim ? -6.5 : -2.6; this.helix.position.y = this.HY; } } // a phone has height to spare
  range() { const h = this.N / 2; return [h - 4, Math.max(h, this.gE + (this.job ? 17 : 9) - h)]; }
  get S() { return 1 + 0.42 * this.mor; } // the folded telomere takes less width, so it is shown larger
  W(p) { return p.multiplyScalar(this.S).add(this.ov.position); }
  jump(o) { const [a, b] = this.range(); this.moved = true; this.cT = cl(o + 0.5, a, b); this.follow = this.cT > b - 3; }
  panBy(d) { if (!this.P || !d) return; const [a, b] = this.range(), m = Math.max(Math.abs(d) * 0.05 / K, Math.abs(d) * 1.6); this.cT = cl(this.cT + Math.sign(d) * m, a, b); this.moved = true; this.follow = this.cT > b - 3; }
  clearJob() { this.job = null; this.tpl = null; this.te.visible = this.fi.visible = false; }
  setAge() { /* the methylation layer has nothing to show here */ }
  // e: this end's record; name: "17p"; back: label of the way back
  showEnd(P, { back }) {
    this.P = P; this.clearJob(); this.extra = 0; this.mor = this.morT = 1; this.off = null; this.layer.innerHTML = ''; this.lolli = []; this.islandLab = []; this.featLab = []; this.clearSleeves(); this.fit(); this.pathBp = null; this._u3 = null;
    const mk = (cls, html, tag = 'div') => { const el = document.createElement(tag); el.className = cls; el.innerHTML = html; this.layer.appendChild(el); return el; };
    this.backL = mk('pstep', `‹ ${back}`, 'button'); this.backL.type = 'button'; this.backL.onclick = () => this.onBack();
    this.lab = { sub: mk('tmark', '<b>Ordinary DNA</b><small>subtelomere</small>'), len: mk('tmark big', ''), end: mk('tmark', ''), gh: mk('tmark ghost', 'at 20') };
    this.let1 = []; this.let2 = []; for (let i = 0; i < this.N; i++) { this.let1.push(mk('hbase', '')); this.let2.push(mk('hbase b2', '')); } this.aaLab = []; this.aaN = 0; this.aa.count = 0; this.fan.geometry.setDrawRange(0, 0); this.hl = []; for (let i = 0; i < 7; i++) this.hl.push(mk('hmark', '')); this.hlN = 0;
    this.teLab = mk('hmark te', ''); this.title = mk('estate', ''); this.sub2 = mk('gnote', ''); this.tip = mk('ktip', ''); this.noseq = null;
    this.camBase.set(0, 3, this.dist + 8); this.turn.reset(true); this.follow = true; this.s = null; this.m = null;
    // colours along the overview: share of perfect repeats around each point
    const gold = new THREE.Color(KIND.t), vio = new THREE.Color(KIND.v), blue = new THREE.Color(KIND.s); this.colAt = (o) => { if (o < P.sub) return blue; let v = 0; for (let q = o - 24; q < o + 24; q += 4) if (q >= P.sub && P.kind(q) === 'v') v++; return new THREE.Color().copy(gold).lerp(vio, Math.min(1, v / 9)); };
  }
  setLength(bp, bp20, now) { this.LT = bp; this.L20 = bp20; if (now) { this.Lbp = bp; } this.dirty = true; }
  get total() { return this.LT + this.extra; }
  act(kind) { // 'loop' open or close · 'add' telomerase · 'divide' one cell division · 'reset'
    if (kind === 'loop') { if (this.job) this.clearJob(); this.morT = this.morT > 0.5 ? 0 : 1; this.state(); return; }
    if (kind === 'reset') { this.clearJob(); this.extra = 0; this.morT = 1; this.dirty = true; this.state(); return; }
    if (this.job) return; this.job = { kind, stage: 'open', t: 0, n: 0 }; this.morT = 0; this.follow = true; this.cT = this.range()[1]; this.state();
  }
  state() { if (this.onState) this.onState(); }
  stepJob(dt) {
    const J = this.job; if (!J) return; J.t += dt; const go = (s) => { J.stage = s; J.t = 0; this.state(); };
    if (J.stage === 'open') { if (J.t > 0.5 && this.mor < 0.06 && Math.abs(this.c - this.range()[1]) < 1.5) go(J.kind === 'add' ? 'dock' : 'short'); return; }
    if (J.kind === 'add') {
      if (J.stage === 'dock') { if (J.t > 1.1) go('copy'); }
      else if (J.stage === 'copy') { const per = 6 * 0.13 + 0.42, c = Math.min(STEP / 6, Math.floor(J.t / per)), n = c >= STEP / 6 ? STEP : c * 6 + Math.min(6, Math.floor((J.t - c * per) / 0.13)); if (n !== J.n) { J.n = n; this.touch = true; } this.tpl = this.tip0 + Math.min(STEP - 6, c * 6); if (c >= STEP / 6) { this.tpl = null; this.touch = true; go('leave'); } }
      else if (J.stage === 'leave') { if (J.t > 0.7) go('fill'); }
      else if (J.stage === 'fill') { const n = Math.min(STEP, Math.floor(J.t / 0.05)); if (n !== J.f) { J.f = n; this.touch = true; } if (n >= STEP && J.t > STEP * 0.05 + 0.4) this.done(STEP); }
    } else if (J.stage === 'short') { const n = Math.min(STEP, Math.floor(Math.max(0, J.t - 0.5) / 0.035)); if (n !== J.f) { J.f = n; this.touch = true; } if (n >= STEP && J.t > 3) go('trim'); }
    else if (J.stage === 'trim') { const n = Math.min(STEP, Math.floor(J.t / 0.03)); if (n !== J.n) { J.n = n; this.touch = true; } if (n >= STEP && J.t > 2) this.done(-STEP); }
  }
  done(d) { this.extra += d; this.tip0 += d; this.keep = this.tip0; this.job = null; this.tpl = null; this.touch = true; this.dirty = true; this.state(); }
  // where the two strands end right now
  ends() {
    const P = this.P, J = this.job; if (!J) { const w = P.sub + this.Lbp + this.extra; if (this.keep == null || Math.abs(this.keep - w) > 6 || this.want !== this.LT) { this.keep = P.snap(w); this.want = this.LT; } this.tip0 = this.keep; }
    const add = J && J.kind === 'add' ? J.n : 0, fill = J && J.kind === 'add' ? J.f || 0 : 0, cut = J && J.kind === 'divide' ? J.n : 0, sh = J && J.kind === 'divide' ? J.f || 0 : 0, g = this.tip0 + add - cut, c = this.tip0 - OH + fill - sh; if (g !== this.gE || c !== this.cE) { this.gE = g; this.cE = c; this.touch = true; } P.dMax = P.len = g;
  }
  featsNow(s) {
    const P = this.P, N = this.N, F = []; if (P.sub >= s && P.sub <= s + N) F.push({ k: 'junc', o: P.sub, label: 'Repeats begin', side: 1, col: KIND.t }); if (this.cE >= s && this.cE <= s + N) F.push({ k: 'junc', o: this.cE, label: 'One strand only', side: 1, col: '#ff8b9a' });
    const first = P.sub + 7; for (let j = Math.max(0, Math.floor((s - first) / 24) - 1); first + j * 24 < s + N; j++) { let o = first + j * 24; for (let d = 0; d < 6; d++) if (P.at(o + d) === 'T' && P.at(o + d + 1) === 'A' && P.at(o + d + 2) === 'G') { o += d; break; } if (o + 8 > this.cE - 1) break; if (o + 8 < s) continue; const q = SHELT[j & 1]; F.push({ k: 'trf', o, len: 8, label: q.k, col: q.col, sleeve: true }); }
    if (!this.te.visible) for (let o = this.cE + 3; o + 9 <= this.gE; o += 13) if (o + 9 > s && o < s + N) F.push({ k: 'pot', o, len: 9, label: 'POT1', col: SHELT[5].col, sleeve: true });
    return F;
  }
  refresh(s) {
    const P = this.P, N = this.N; P.feats = this.featsNow(s); super.refresh(s); const Z = this._z0 || (this._z0 = new THREE.Matrix4().makeScale(0, 0, 0)), c = new THREE.Color(); this.meth.count = N;
    // the strands stop where they stop: hide rungs and letters past each end, except the bases of the RNA template
    for (let i = 0; i < N; i++) {
      const o = s + i, tp = this.tpl != null && o >= this.tpl - 5 && o < this.tpl + 6; if (o >= this.gE || o < 0) { this.rungA.setMatrixAt(i, Z); this.let1[i].textContent = ''; }
      if (o >= this.cE || o < 0) { if (tp) { const r = (COMP[P.at(o)] || 'N').replace('T', 'U'); this.let2[i].textContent = r; this.let2[i].style.color = '#7dfcd6'; this.rungB.setColorAt(i, c.set('#7dfcd6')); if (o >= this.gE) this.rungB.setMatrixAt(i, Z); this.meth.setMatrixAt(i, new THREE.Matrix4().makeScale(1.25, 1.25, 1.25).setPosition(this.slotP[i][1])); this.meth.setColorAt(i, c.set('#7dfcd6')); } else { this.rungB.setMatrixAt(i, Z); this.let2[i].textContent = ''; } }
    }
    for (const im of [this.rungA, this.rungB, this.meth]) { im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; } this.meth.material.emissive.set('#1c5a4a');
    const cut = (k, to) => { // the tube is drawn up to the ring that lies nearest to the last base
      const g = this.bb[k].geometry, p = g.attributes.position, seg = g.parameters.tubularSegments, rad = g.parameters.radialSegments + 1, ring = (o) => { const i = o - s; if (i < 0) return 0; if (i >= N) return seg; const q = this.slotP[i][k]; let b = 0, bd = 1e9; for (let r = 0; r <= seg; r++) { const v = r * rad, w = v + (rad >> 1), d = Math.hypot((p.getX(v) + p.getX(w)) / 2 - q.x, (p.getY(v) + p.getY(w)) / 2 - q.y, (p.getZ(v) + p.getZ(w)) / 2 - q.z); if (d < bd) { bd = d; b = r; } } return b; };
      const i0 = s < 0 ? ring(0) : 0, i1 = to - s > N ? seg : to - s <= 0 ? 0 : ring(to - 1), per = (rad - 1) * 6; g.setDrawRange(i0 * per, Math.max(0, i1 - i0) * per); };
    cut(0, this.gE); cut(1, this.cE);
    const put = (m, o, k) => { const i = o - s; m.visible = i >= 0 && i < N; if (m.visible) m.position.copy(this.slotP[i][k]); }; put(this.end3, this.gE - 1, 0); put(this.end5, this.cE - 1, 1);
  }
  // the strand from the ordinary DNA to the tip: a straight stem whose last part curls round (morph 0 → 1) until the end meets the stem again
  path(Lbp, m, n, out) {
    const Lw = Lbp * K, S0 = -SUB * K, lw = Math.max(2.4, Lw * LOOP), a0 = Lw - lw, end = Lw + OW, ds = (end - S0) / (n - 1), R = lw / (2 * Math.PI); let x = S0, y = 0, th = 0; const [X, Y, Z, TH] = out;
    for (let i = 0; i < n; i++) {
      const s = S0 + i * ds, w = cl((s - a0) / 0.5, 0, 1) * cl((Lw - s) / 0.5 + 1, 0, 1), k = s > a0 && s < Lw ? -m / R : 0; X[i] = x; Y[i] = y * 0.93; const lift = s > a0 ? cl((s - a0) / lw, 0, 1.2) : 0; Z[i] = -y * 0.36 + m * 0.34 * lift + Math.sin(s * 0.8 + this.t * 0.5) * 0.05 * (1 - m * 0.5) * (w ? 1 : 1); if (TH) TH[i] = th;
      th += k * ds; x += Math.cos(th) * ds; y += Math.sin(th) * ds;
    }
    return { S0, ds, a0, Lw, R };
  }
  drawOverview() {
    const P = this.P, bp = this.gE - P.sub, m = this.mor, T = this.TH || (this.TH = new Float32Array(NS)), { X, Y, Z } = this, I = this.pi = this.path(bp, m, NS, [X, Y, Z, T]); let lo = 1e9, hi = -1e9; for (let i = 0; i < NS; i++) { lo = Math.min(lo, X[i]); hi = Math.max(hi, X[i]); }
    const want = -(lo + hi) / 2 * this.S; this.off = this.off == null ? want : this.off + (want - this.off) * 0.12; this.ov.scale.setScalar(this.S); this.ov.position.set(this.off, this.TY, 0);
    if (!this.A3) this.A3 = [0, 1].map(() => [new Float32Array(NS), new Float32Array(NS), new Float32Array(NS)]);
    const sE = I.Lw, w0 = this.t * 0.35; for (let i = 0; i < NS; i++) {
      const s = I.S0 + i * I.ds, ss = Math.max(0, s - sE), a = s / 0.52 * Math.PI * 2 + w0, r = 0.21 * (ss > 0 ? Math.max(0.35, 1 - ss * 2) : 1), nx = -Math.sin(T[i]), ny = Math.cos(T[i]);
      for (const k of [0, 1]) { const q = a + k * 2.4, c = Math.cos(q) * r, z = Math.sin(q) * r, f = k === 1 && ss > 0 ? Math.round((sE - I.S0) / I.ds) : i, A = this.A3[k]; if (f !== i) { A[0][i] = A[0][f]; A[1][i] = A[1][f]; A[2][i] = A[2][f]; } else { A[0][i] = X[i] + nx * c; A[1][i] = Y[i] + ny * c; A[2][i] = Z[i] + z; } }
    }
    this.st.forEach((t, k) => t.set(...this.A3[k], 0.062)); if (this.pathBp !== bp) { this.pathBp = bp; const pale = new THREE.Color('#fff0c4'), col = (i) => { const s = I.S0 + i * I.ds; return s > I.Lw ? pale : this.colAt(Math.round(P.sub + s / K)); }; this.st.forEach((t) => t.paint(col)); }
    // rungs
    const m4 = this._o4 || (this._o4 = new THREE.Matrix4()), q = this._oq || (this._oq = new THREE.Quaternion()), a = new THREE.Vector3(), b = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), sc = new THREE.Vector3(); let n = 0; const e1 = Math.round((sE - I.S0) / I.ds); for (let i = 1; i < e1 && n < 230; i += 2) { const [A, B] = this.A3; a.set(A[0][i], A[1][i], A[2][i]); b.set(B[0][i], B[1][i], B[2][i]); const mid = a.clone().add(b).multiplyScalar(0.5), d = b.sub(a), l = d.length(); q.setFromUnitVectors(up, d.normalize()); this.rg.setMatrixAt(n++, m4.compose(mid, q, sc.set(1, l, 1))); } this.rg.count = n; this.rg.instanceMatrix.needsUpdate = true;
    // shelterin: one complex drawn for every ~260 bases, riding on the outside; three POT1–TPP1 on the overhang
    const at = (s, h, z = 0) => { const u = cl((s - I.S0) / I.ds, 0, NS - 1.001), i = Math.floor(u), f = u - i, g = (A) => A[i] + (A[i + 1] - A[i]) * f, th = g(T); return a.set(g(X) - Math.sin(th) * h, g(Y) + Math.cos(th) * h, g(Z) + z); }; this.pts = []; n = 0; const c = this._oc || (this._oc = new THREE.Color()), add = (p, k, r) => { this.pr.setMatrixAt(n, m4.makeScale(r, r, r).setPosition(p)); this.pr.setColorAt(n++, c.set(SHELT[k].col)); this.pts.push([p.x, p.y, p.z, k]); };
    for (let j = 0; j < NC; j++) { const s = 0.42 + j * 1.1; if (s > I.Lw - 0.55) break; const w = Math.sin(this.t * 1.1 + j * 1.7) * 0.03; add(at(s, 0.36 + w), 0, 0.2); add(at(s + 0.38, 0.36 + w), 1, 0.2); add(at(s + 0.52, 0.62 + w), 2, 0.12); add(at(s + 0.19, 0.62 + w), 3, 0.15); add(at(s + 0.17, 0.87 + w), 4, 0.12); add(at(s + 0.21, 1.07 + w), 5, 0.125); }
    for (let j = 0; j < 3; j++) { const s = I.Lw + 0.22 + j * 0.33; add(at(s, 0.16), 5, 0.13); add(at(s + 0.05, 0.36), 4, 0.1); } this.pr.count = n; this.pr.instanceMatrix.needsUpdate = true; this.pr.instanceColor.needsUpdate = true; this.tipBall.position.copy(at(I.Lw + OW - 0.02, 0.04)); this.atS = at;
    // the same end at 20, as a dashed outline
    const g20 = this.L20 - bp; this.ghost.visible = g20 > 70; if (this.ghost.visible) { const G = this._g || (this._g = [new Float32Array(160), new Float32Array(160), new Float32Array(160)]), I2 = this.path(this.L20, m, 160, G), pos = this.ghost.geometry.attributes.position; for (let i = 0; i < 160; i++) pos.setXYZ(i, G[0][i], G[1][i], G[2][i] - 0.5); pos.needsUpdate = true; this.ghost.computeLineDistances(); let k = 0; for (let i = 0; i < 160; i++) if (G[0][i] + G[1][i] * 0.4 > G[0][k] + G[1][k] * 0.4) k = i; this.ghAt = [G[0][k], G[1][k], G[2][k] - 0.5]; const st = Math.max(0, Math.floor((Math.min(I.a0, I2.a0) - I2.S0) / I2.ds) - 1); this.ghost.geometry.setDrawRange(st, 160 - st); }
  }
  screenCenter() { this.camera.updateMatrixWorld(); const [x, y] = px(new THREE.Vector3(0, 1.4, 0), this.camera); return { x, y }; }
  // the nearest protein or stretch of DNA under the pointer
  pick(x, y) {
    if (!this.pi || !this.atS) return null; const v = this._pv || (this._pv = new THREE.Vector3()), scr = (a, b, c) => { this.W(v.set(a, b, c)).project(this.camera); return Math.hypot((v.x * 0.5 + 0.5) * innerWidth - x, (-v.y * 0.5 + 0.5) * innerHeight - y); }; let bd = 9, r = null;
    for (const p of this.pts) { const d = scr(p[0], p[1], p[2]); if (d < bd) { bd = d; r = { protein: p[3] }; } } if (r) return r; bd = 13; for (let i = 0; i < NS; i += 2) { const d = scr(this.X[i], this.Y[i], this.Z[i]); if (d < bd) { bd = d; r = { o: Math.round(this.P.sub + (this.pi.S0 + i * this.pi.ds) / K) }; } } if (r) r.o = cl(r.o, 0, this.gE - 1); return r;
  }
  click(x, y) { const r = this.pick(x, y); if (!r) return; if (r.protein != null) this.onProtein(SHELT[r.protein].g); else this.jump(r.o); }
  update(dt) {
    this.t += dt; const P = this.P; if (!P) return; if (this._panel !== this.panel) this.fit(); const [vb, vl, vc] = this._v, cam = this.camera, N = this.N;
    this.camBase.lerp(vb.set(Math.sin(this.t * 0.22) * 1.2, 3.2, this.dist), 0.06); this.turn.update(dt); this.turn.apply(cam, this.camBase, vl.set(0, 1.0, 0), vc.set(0, 1.0, 0));
    this.mor += (this.morT - this.mor) * Math.min(1, dt * 3.2); if (Math.abs(this.mor - this.morT) < 0.002) this.mor = this.morT; this.Lbp += (this.LT - this.Lbp) * Math.min(1, dt * 9); if (Math.abs(this.LT - this.Lbp) < 1) this.Lbp = this.LT;
    const had = this.s != null; this.ends(); if (!had) { this.c = this.cT = this.range()[1]; } this.stepJob(dt); this.ends(); const watch = this.job && ['fill', 'short'].includes(this.job.stage); if (watch) this.cT = cl(this.cE + 5, ...this.range()); else if (this.follow) this.cT = this.range()[1]; else this.cT = cl(this.cT, ...this.range());
    this.c += (this.cT - this.c) * Math.min(1, dt * 7); if (Math.abs(this.cT - this.c) < 0.002) this.c = this.cT; const start = this.c - N / 2, s = Math.floor(start), frac = start - s; this.ease = Math.pow(0.012, dt); if (!had) this.upv = null;
    const J = this.job, on = !!J && J.kind === 'add' && ['dock', 'copy', 'leave'].includes(J.stage); if (on !== this.te.visible) { this.te.visible = on; this.touch = true; }
    if (s !== this.s || this.touch || this.roll) { this.touch = false; this.s = s; this.refresh(s); if (this.onPos) this.onPos(!had); }
    this.helix.position.x = -frac * this.dx; this.helix.rotation.x = Math.sin(this.t * 0.5) * 0.1; this.drawOverview();
    // telomerase sits on the 3′ end; polymerase follows the end of the other strand
    if (on) { const u = this.axisAt(cl((this.tpl != null ? this.tpl + 0.5 : this.gE) - s - 0.5, 0, N - 1)), k = J.stage === 'dock' ? 1 - Math.pow(1 - cl(J.t / 0.9, 0, 1), 3) : J.stage === 'leave' ? 1 - cl(J.t / 0.7, 0, 1) : 1; u.x += (1 - k) * 7; u.y += (1 - k) * 4; if (!this._u3) this._u3 = u.clone(); this._u3.lerp(u, Math.min(1, dt * 9)); this.te.position.copy(this._u3); this.te.scale.setScalar(0.35 + 0.65 * k); this.te.rotation.x = Math.sin(this.t * 0.9) * 0.12; } else this._u3 = null;
    const fl = !!J && J.stage === 'fill'; this.fi.visible = fl && this.cE - s >= 0 && this.cE - s < N; if (this.fi.visible) this.fi.position.copy(this.axisAt(this.cE - s)); this.end3.scale.setScalar(1 + 0.12 * Math.sin(this.t * 4)); this.helix.updateMatrixWorld();
    // the magnifier on the overview, turned along the strand
    const I = this.pi, sc = cl((this.c - P.sub) * K, I.S0, I.Lw), p0 = this.atS(sc, 0).clone(), i0 = cl(Math.round((sc - I.S0) / I.ds), 0, NS - 1), th = this.TH[i0], w = 0.42; this.W(p0); for (const o of [this.lens, this.lensEdge]) { o.position.copy(p0); o.rotation.z = th; o.scale.set(w, 0.8 * this.S, 0.8); }
    const hx = N / 2 * this.dx, Q = this.callout.geometry.attributes.position, dx = Math.cos(th) * w / 2, dy = Math.sin(th) * w / 2, flip = dx < 0 ? -1 : 1; Q.setXYZ(0, p0.x - dx * flip, p0.y - dy * flip, p0.z); Q.setXYZ(1, -hx, this.HY + 2.1, 0); Q.setXYZ(2, p0.x + dx * flip, p0.y + dy * flip, p0.z); Q.setXYZ(3, hx, this.HY + 2.1, 0); Q.needsUpdate = true;
    this.labels(s, vb, vc);
  }
  labels(s, vb, vc) {
    const P = this.P, N = this.N, cam = this.camera, I = this.pi, V = this._q || (this._q = new THREE.Vector3()), S = this.S, O = this.ov.position, put = (el, x, y, z, tf) => { const [a, b] = px(V.set(x, y, z), cam); el.style.transform = `translate(${a.toFixed(1)}px,${b.toFixed(1)}px) ${tf}`; return [a, b]; }, on = (s, h) => { const p = this.W(this.atS(s, h)); return [p.x, p.y, p.z]; };
    put(this.backL, O.x + (this.X[0] + 0.9) * S, O.y, 0, 'translate(-100%,-50%)'); put(this.lab.sub, ...on(-SUB * K * 0.42, this.slim ? -1.6 : -0.75), 'translate(-50%,0)');
    const bp = this.gE - P.sub, mid = I.a0 * 0.55, ln = `<b>${(bp / 1000).toFixed(2)} kb of repeats</b><small>TTAGGG about ${(Math.round(bp / 60) * 10).toLocaleString()} times</small>`; if (this._ln !== ln) { this._ln = ln; this.lab.len.innerHTML = ln; } put(this.lab.len, ...on(mid, 1.5), 'translate(-50%,-100%)');
    const cls = this.mor > 0.5, et = cls ? '<b>T-loop</b><small>the 3′ end is tucked in</small>' : '<b>3′ end</b><small>one strand, drawn longer than it is</small>'; if (this._et !== et) { this._et = et; this.lab.end.innerHTML = et; } if (cls) put(this.lab.end, O.x + (I.a0 - I.R - 1.35) * S, O.y - I.R * 0.93 * S - (this.slim ? 4.2 : 0.35), 0, 'translate(-100%,-50%)'); else put(this.lab.end, ...on(I.Lw + OW, this.slim ? -1.4 : -0.6), 'translate(-70%,0)');
    this.lab.gh.style.display = this.ghost.visible && this.L20 - bp > 160 ? '' : 'none'; if (this.ghost.visible && this.ghAt) put(this.lab.gh, this.ghAt[0] * S + O.x, this.ghAt[1] * S + O.y, this.ghAt[2], 'translate(6px,-50%)');
    // letters
    const wp = this._w || (this._w = new THREE.Vector3()), cd = vb.copy(cam.position).sub(vc.set(0, this.HY, 0)), M = this.helix.matrixWorld; cd.x = 0; cd.normalize();
    for (let i = 0; i < N; i++) for (const [k, arr] of [[0, this.let1], [1, this.let2]]) { const el = arr[i]; if (!el.textContent) { el.style.opacity = 0; continue; } const p = this.slotP[i][k], ax = this.slotA[i]; wp.set(ax.x + (p.x - ax.x) * 1.42, ax.y + (p.y - ax.y) * 1.42, ax.z + (p.z - ax.z) * 1.42).sub(ax); const z = wp.y * cd.y + wp.z * cd.z; wp.add(ax).applyMatrix4(M); const [x, y] = px(wp, cam); el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%) scale(${(0.78 + 0.32 * cl(z / 1.8, -1, 1)).toFixed(3)})`; el.style.opacity = (0.28 + 0.72 * cl((z + 1.8) / 3.6, 0, 1)).toFixed(2); }
    const used = []; for (let i = 0; i < this.hlN; i++) { const q = this.hlP[i], el = this.hl[i]; if (!el._w) el._w = el.offsetWidth || 60; wp.copy(q.p).applyMatrix4(M); const [x, y] = px(wp, cam), l = q.side > 0 ? x : x - el._w / 2; let r = 0; while (used.some((u) => u.r === r && l < u.b + 8 && l + el._w > u.a - 8)) r++; used.push({ r, a: l, b: l + el._w }); el.style.transform = `translate(${l.toFixed(1)}px,${(y - r * 16).toFixed(1)}px) translate(0,-100%)`; }
    const J = this.job, t = !J ? '' : { open: 'Opening the loop…', dock: 'Telomerase binds the 3′ end', copy: 'Copying its RNA template: +6 bases, step along, repeat', leave: 'Telomerase lets go', fill: 'A polymerase fills in the other strand', short: 'The new copy stops short of the end…', trim: '…and the leftover single strand is trimmed' }[J.stage];
    this.teLab.style.display = this.te.visible ? '' : 'none'; if (this.te.visible) { this.teLab.textContent = this.tpl != null ? 'Telomerase · RNA template in green' : 'Telomerase'; wp.copy(this.te.position).applyMatrix4(M); put(this.teLab, wp.x + 1.2, wp.y + 3.4, 0, 'translate(-50%,-100%)'); }
    const a = Math.max(0, s), b = Math.min(this.gE, s + N), r = a >= P.sub ? `Bases ${(a - P.sub + 1).toLocaleString()}–${(b - P.sub).toLocaleString()} of the telomere${b === this.gE ? ' · the very end' : ''}` : b <= P.sub ? `${(P.sub - b).toLocaleString()} bases before the repeats` : 'Where the repeats begin'; this.title.textContent = t || r;
    const nt = t ? '' : b > P.ref ? 'Out here every repeat is the same, so they are drawn as perfect TTAGGG.' : a >= P.sub ? 'Real letters. Violet: imperfect repeats, usual near the start.' : 'Real letters from the complete T2T-CHM13 genome.'; if (this._nt !== nt) { this._nt = nt; this.sub2.textContent = nt; }
    let low = 0; for (const q of this.slotA) low = Math.min(low, q.y); put(this.title, 0, this.HY + low - this.Rh - 1.0, 0, 'translate(-50%,0)'); put(this.sub2, 0, this.HY + low - this.Rh - 1.9, 0, 'translate(-50%,0)');
    const p = this.pointer, h = p ? this.pick(p.x, p.y) : null; this.hover = h ? 0 : -1; if (h) { const q = h.protein != null ? SHELT[h.protein] : null; this.tip.innerHTML = q ? `<b style="color:${q.col}">${q.k}</b><span>${q.does}</span><br><span>click to open its gene, ${q.g}</span>` : `<b>${h.o < P.sub ? `${(P.sub - h.o).toLocaleString()} bases before the repeats` : `Base ${(h.o - P.sub + 1).toLocaleString()} of the telomere`}</b><span><span class="mono">${P.text(h.o, Math.min(h.o + 12, this.gE))}</span> · click to move the magnifier here</span>`; this.tip.style.display = 'block'; const tw = this.tip.offsetWidth; this.tip.style.transform = `translate(${Math.max(8, Math.min(p.x + 16, innerWidth - tw - 8))}px,${p.y + 14}px)`; } else this.tip.style.display = 'none';
  }
}
