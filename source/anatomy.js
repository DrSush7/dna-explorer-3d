// Gene regions, shared helpers and the level-5 exon scene. (Level 4 is in genescene.js.)
import * as THREE from 'three';
import { Beads } from './beads.js';
import { Trough, spans } from './elscene.js';
import { Skyline } from './impactscene.js';
import { TYPES, elName } from './elements.js';

export const RCOL = { promoter: '#5ee08a', utr5: '#9fd8ff', cds: '#3fa0ff', utr3: '#9fd8ff', body: '#c58bff', terminator: '#ff6b6b' };
export const RNAME = { promoter: 'Promoter', utr5: '5′ UTR', cds: 'Coding region', utr3: '3′ UTR', body: 'Transcribed region', terminator: 'Termination region' };
const PROMOTER_BP = 1000, TERM_BP = 1000;

// Regions of a gene in transcription order (5′ → 3′ of the RNA).
export function geneRegions(g, st) {
  const plus = (st ? st.strand : g[5]) === 1;
  const txS = st ? Math.min(...st.exons.map((e) => e[0])) : g[3];
  const txE = st ? Math.max(...st.exons.map((e) => e[1])) : g[4];
  const R = [];
  const add = (k, a, b) => { if (b >= a) R.push({ k, a, b, len: b - a + 1 }); };
  if (plus) add('promoter', txS - PROMOTER_BP, txS - 1); else add('promoter', txE + 1, txE + PROMOTER_BP);
  if (st && st.cds) {
    const [cs, ce] = st.cds;
    if (plus) { add('utr5', txS, cs - 1); add('cds', cs, ce); add('utr3', ce + 1, txE); }
    else { add('utr5', ce + 1, txE); add('cds', cs, ce); add('utr3', txS, cs - 1); }
  } else add('body', txS, txE);
  if (plus) add('terminator', txE + 1, txE + TERM_BP); else add('terminator', txS - TERM_BP, txS - 1);
  return { regions: R, plus, txS, txE };
}

export function lights(scene) {
  scene.add(new THREE.HemisphereLight('#cfe8ff', '#071a33', 1.3));
  const d = new THREE.DirectionalLight('#ffffff', 2.0); d.position.set(4, 10, 12); scene.add(d);
  const r = new THREE.DirectionalLight('#4aa8ff', 1.0); r.position.set(-6, -5, -8); scene.add(r);
}
export function glowMat(color) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.1, emissive: new THREE.Color(color), emissiveIntensity: 0.25 });
  return m;
}
export function px(v, cam) { const p = v.clone().project(cam); return [(p.x * 0.5 + 0.5) * innerWidth, (-p.y * 0.5 + 0.5) * innerHeight, p.z]; }


// Drag-to-turn for the level-4 and level-5 scenes. The camera rig swings about the object's centre — yaw about the
// vertical, pitch about the horizontal — so the object follows the pointer (drag left → it turns left, drag up → it
// tips up) and never rolls. Turns stop short of edge-on / top-down, glide a little on release, and ease back on reset.
const _AX = new THREE.Vector3(1, 0, 0), _AY = new THREE.Vector3(0, 1, 0);
export class Turntable {
  constructor(maxYaw = 1.4, maxPitch = 1.1) {
    this.maxYaw = maxYaw; this.maxPitch = maxPitch; this.held = false;
    this.q = new THREE.Quaternion(); this._qp = new THREE.Quaternion(); this._l = new THREE.Vector3();
    this.reset(true);
  }
  reset(now) { this.yawT = this.pitchT = this.vy = this.vp = 0; if (now) this.yaw = this.pitch = 0; }
  hold() { this.held = true; this.vy = this.vp = 0; }
  release(glide) { this.held = false; if (!glide) this.vy = this.vp = 0; }
  drag(dx, dy, dtms) {
    const k = 0.006, cl = THREE.MathUtils.clamp, s = 1000 / Math.max(8, dtms);
    this.yawT = cl(this.yawT - dx * k, -this.maxYaw, this.maxYaw); this.pitchT = cl(this.pitchT - dy * k, -this.maxPitch, this.maxPitch);
    this.vy = cl(this.vy + (-dx * k * s - this.vy) * 0.35, -2, 2); this.vp = cl(this.vp + (-dy * k * s - this.vp) * 0.35, -2, 2);
  }
  update(dt) {
    if (!this.held && (this.vy || this.vp)) {
      const cl = THREE.MathUtils.clamp;
      this.yawT = cl(this.yawT + this.vy * dt, -this.maxYaw, this.maxYaw); this.pitchT = cl(this.pitchT + this.vp * dt, -this.maxPitch, this.maxPitch);
      const dec = Math.pow(0.003, dt); this.vy *= dec; this.vp *= dec;
      if (Math.abs(this.vy) < 0.02) this.vy = 0; if (Math.abs(this.vp) < 0.02) this.vp = 0;
    }
    const k = 1 - Math.pow(0.0003, dt); this.yaw += (this.yawT - this.yaw) * k; this.pitch += (this.pitchT - this.pitch) * k;
    this.q.setFromAxisAngle(_AY, this.yaw).multiply(this._qp.setFromAxisAngle(_AX, this.pitch));
  }
  // place the camera: base position and look point (unturned) swung about centre c
  apply(camera, base, look, c) {
    camera.position.copy(base).sub(c).applyQuaternion(this.q).add(c);
    camera.up.set(0, 1, 0).applyQuaternion(this.q);
    camera.lookAt(this._l.copy(look).sub(c).applyQuaternion(this.q).add(c)); camera.updateMatrixWorld();
  }
}

// Level 4 (the gene itself, with its zoom along the gene) lives in genescene.js.
const _tb = new THREE.Vector3(), _tl = new THREE.Vector3(), _tc = new THREE.Vector3();

// ───────────────────────── Level 5: exons & introns ─────────────────────────
export function exonModel(g, st) {
  // exons in transcription order with coding / UTR split
  const plus = st.strand === 1;
  const ex = st.exons.slice();
  const cds = st.cds;
  let cdsOff = 0;
  return ex.map((e, i) => {
    const len = e[1] - e[0] + 1;
    let c0 = -1, c1 = -1;
    if (cds) { c0 = Math.max(e[0], cds[0]); c1 = Math.min(e[1], cds[1]); if (c1 < c0) { c0 = c1 = -1; } }
    const codingLen = c0 >= 0 ? c1 - c0 + 1 : 0;
    // part lengths in transcription order
    let lead, trail;
    if (codingLen) { lead = plus ? c0 - e[0] : e[1] - c1; trail = len - codingLen - lead; } else { lead = len; trail = 0; }
    const isBefore = cds ? (plus ? e[1] < cds[0] : e[0] > cds[1]) : false;
    const o = { i, a: e[0], b: e[1], len, codingLen, lead, trail, cdsFrom: cdsOff, utrOnly: !codingLen, five: !codingLen && isBefore };
    cdsOff += codingLen;
    return o;
  });
}

export class ExonScene {
  constructor(layer, onPiece) {
    this.layer = layer; this.onPiece = onPiece; this.hoverI = -1; this.selI = -1; // a piece is an exon (even) or an intron (odd), in order
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color('#03142a');
    this.camera = new THREE.PerspectiveCamera(36, innerWidth / innerHeight, 0.1, 400);
    lights(this.scene);
    this.root = new THREE.Group(); this.scene.add(this.root); this.beads = new Beads(this.scene, 160); this.beads.tall = 5.2; this.tr = new Trough(this.scene, 1200); this.sky = new Skyline(this.scene, 2400); this.E = null; this.elSel = null; this.hoverEl = null; this.I = null; this.age = null; this.hoverAge = -1;
    this.t = 0; this.pointer = null; this.hover = -1; this.sel = -1; this.splice = 0; this.spliceT = 0; this.pan = 0; this.panT = 0;
    this.turn = new Turntable(); this.camBase = new THREE.Vector3(0, 3, 40);
    this.ray = new THREE.Raycaster(); this.ndc = new THREE.Vector2();
    const pts = []; for (let i = 0; i <= 24; i++) { const u = i / 24; pts.push(new THREE.Vector3(u, Math.sin(u * Math.PI), 0)); }
    this.arcGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.045, 6, false);
  }
  fit() {
    this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix();
    const th = Math.tan(THREE.MathUtils.degToRad(18)) * 2, freeW = (this.panel ? innerWidth - 430 : innerWidth - 60) / innerWidth;
    const span = Math.min(this.total || 34, 60) + 15;
    this.dist = Math.max(22, span / (th * this.camera.aspect * freeW)); this._panel = this.panel;
  }
  show(g, st, color) {
    this.fit(); this.root.clear(); this.layer.innerHTML = '';
    this.g = g; this.ex = exonModel(g, st); this.st = st; this.setAge(null); this.setElems(null); this.setImpact(null); this.elSel = null;
    const n = this.ex.length;
    // genomic layout (transcription order): exon widths by length (floored), introns log-compressed
    const plus = st.strand === 1;
    const introns = [];
    for (let i = 0; i < n - 1; i++) { const a = this.ex[i], b = this.ex[i + 1]; introns.push(plus ? b.a - a.b - 1 : a.a - b.b - 1); }
    this.introns = introns;
    const exW = this.ex.map((e) => Math.max(0.35, Math.sqrt(e.len) * 0.09));
    const inW = introns.map((l) => 0.5 + Math.log10(Math.max(10, l)) * 0.55);
    let total = exW.reduce((a, b) => a + b, 0) + inW.reduce((a, b) => a + b, 0);
    const target = Math.max(28, Math.min(n * 1.3, 90));
    const k = target / total; exW.forEach((w, i) => exW[i] = w * k); inW.forEach((w, i) => inW[i] = w * k);
    total = target;
    // spliced layout: the same exon widths as above, so splicing only removes the introns and closes the gaps
    // (true exon lengths are in the panel and the hover tip)
    const spW = exW.slice();
    let x = -total / 2, sx = -spW.reduce((a, b) => a + b, 0) / 2;
    this.parts = [];
    this.ex.forEach((e, i) => {
      const w = exW[i];
      const grp = new THREE.Group();
      // sub-blocks: leading UTR, coding, trailing UTR (in transcription order)
      const segs = e.codingLen ? [[e.lead, false], [e.codingLen, true], [e.trail, false]] : [[e.len, false]];
      let off = 0;
      segs.forEach(([l, coding]) => {
        if (l <= 0) return;
        const fw = l / e.len;
        const h = coding ? 1.7 : 0.85;
        const m = new THREE.Mesh(new THREE.BoxGeometry(1, h, coding ? 1.1 : 0.7), new THREE.MeshStandardMaterial({ color: coding ? '#19c9a8' : '#86e8d6', roughness: 0.35, emissive: coding ? '#0c7f6a' : '#2c8a7a', emissiveIntensity: 0.35 }));
        m.userData = { ei: i, fx: off + fw / 2, fw };
        grp.add(m); off += fw;
      });
      this.root.add(grp);
      this.parts.push({ e, grp, gx: x + w / 2, gw: w, sx: sx + spW[i] / 2, sw: spW[i] });
      x += w; sx += spW[i];
      if (i < n - 1) { const arc = new THREE.Mesh(this.arcGeo, new THREE.MeshStandardMaterial({ color: '#a77ae0', emissive: '#5b2f9a', emissiveIntensity: 0.4, transparent: true })); this.root.add(arc); this.parts[i].arc = arc; this.parts[i].inX = x; this.parts[i].inW = inW[i]; x += inW[i]; }
    });
    this.total = total; this.fit();
    // promoter / terminator end blocks, cap and tail for the spliced view
    const endBlock = (col, label) => { const m = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.8, 0.6), new THREE.MeshStandardMaterial({ color: col, transparent: true, emissive: col, emissiveIntensity: 0.2 })); this.root.add(m); return m; };
    this.prom = endBlock('#4d2a73'); this.term = endBlock('#4d2a73');
    this.cap = new THREE.Mesh(new THREE.SphereGeometry(0.42, 20, 14), new THREE.MeshStandardMaterial({ color: '#ffd27f', emissive: '#ffb347', emissiveIntensity: 0.6, transparent: true })); this.root.add(this.cap);
    this.tail = new THREE.Group(); for (let i = 0; i < 14; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), new THREE.MeshStandardMaterial({ color: '#ff9db0', emissive: '#ff6b88', emissiveIntensity: 0.5, transparent: true })); b.position.x = i * 0.36; this.tail.add(b); } this.root.add(this.tail);
    // labels
    const mk = (cls, html) => { const el = document.createElement('div'); el.className = cls; el.innerHTML = html; this.layer.appendChild(el); return el; };
    this.exLab = this.parts.map((p, i) => mk('elabel', `Exon ${i + 1}`));
    this.inLab = this.parts.slice(0, -1).map((p, i) => mk('ilabel', `Intron ${i + 1}`));
    this.promLab = mk('blabel', 'Promoter'); this.termLab = mk('blabel', 'Terminator');
    this.capLab = mk('blabel cap', '5′ cap'); this.tailLab = mk('blabel cap', 'Poly(A) tail');
    this.end5 = mk('gend', '5′'); this.end3 = mk('gend', '3′');
    this.title = mk('estate', '');
    this.tip = mk('ktip', '');
    this.splice = this.spliceT = 0; this.pan = this.panT = 0; this.sel = -1; this.selI = -1;
    this.camBase.set(0, 3, this.dist + 8); this.turn.reset(true);
  }
  screenCenter() { this.camera.updateMatrixWorld(); const [x, y] = px(new THREE.Vector3(this.pan, 0, 0), this.camera); return { x, y }; }
  setSplice(on) { this.spliceT = on ? 1 : 0; }
  // measured CpGs and their methylation at the age on the slider (see ageing.js). Their places: piece number + how far along it
  setAge(A) { this.age = A; this.beads.set(A); this.hoverAge = -1; }
  // regulatory elements (elements.js) under the DNA, and the predicted impact (impact.js) above the exons. Places as above
  setElems(E) { this.E = E && E.length ? E : null; this.hoverEl = null; if (!this.E) this.tr.hide(); }
  selElem(e) { this.elSel = e; }
  // L: [place, highest score of that letter, …]. Kept as columns along each exon, the highest score in each
  setImpact(L) { this.I = null; if (!L || !L.length || !this.parts) { this.sky.hide(); return; } const C = this.parts.map((q) => new Float32Array(Math.max(3, Math.min(400, Math.round(q.gw * 14), q.e.len))).fill(-1)); for (let i = 0; i < L.length; i += 2) { const q = Math.floor(L[i]); if (q & 1) continue; const c = C[q >> 1]; if (!c) continue; const k = Math.min(c.length - 1, Math.floor((L[i] - q) * c.length)); if (L[i + 1] > c[k]) c[k] = L[i + 1]; } this.I = C; }
  placeX(o) { const p = Math.min(this.parts.length * 2 - 2, Math.floor(o)), f = Math.min(1, o - p), q = this.parts[p >> 1]; if (!q) return null; return p & 1 ? (q.arc ? q.arc.position.x + f * q.arc.scale.x : null) : q.grp.position.x + (f - 0.5) * (q.wNow || 0); }
  stepLayers(vis, spliced) {
    if (!this.E && !this.I) return; const fr = (x, p, t, u) => { p.set(x, 0, 0); t.set(1, 0, 0); u.set(0, 1, 0); }, R = this.total / 2 + 3; let lo = Infinity, hi = -Infinity; for (let i = 0; i <= 160; i++) { const x = (i / 80 - 1) * R; if (vis(x) > 0.4) { lo = Math.min(lo, x); hi = Math.max(hi, x); } }
    this.spansL = []; if (this.E) { this.tr.begin(); if (!spliced && hi > lo) for (const s of spans(this.E, (q) => [this.placeX(q.t0), this.placeX(q.t1)], lo, hi, 0.22, this.elSel)) { const a = Math.max(lo, s.a), b = Math.min(hi, s.b); if (b <= a) continue; this.tr.add(s.q.e, a, b, fr, { rad: 1.25, half: 0.9, tilt: 0.3, step: 1, hot: !!this.elSel && s.q.e.acc === this.elSel.acc }); this.spansL.push([a, b, s.q.e]); } this.tr.end(this.t); }
    if (this.I) { this.sky.begin(); this.I.forEach((c, i) => { const q = this.parts[i], x0 = q.grp.position.x - q.wNow * 0.49, w = q.wNow * 0.98 / c.length; if (x0 + q.wNow < lo || x0 > hi) return; const S = []; for (let k = 0; k < c.length; k++) if (c[k] >= 0 && x0 + k * w >= lo && x0 + (k + 1) * w <= hi) S.push({ x0: x0 + k * w, x1: x0 + (k + 1) * w, v: c[k] }); this.sky.lay(S, fr, 1.05, 2.4); for (const s of [20, 30]) this.sky.line(Math.max(lo, x0), Math.min(hi, x0 + q.wNow * 0.98), s, fr, 1.05, 2.4, 99); }); this.sky.end(); }
  }
  elAt(x, y) { if (!this.spansL || !this.spansL.length || !this.E) return null; const a = this._ea || (this._ea = new THREE.Vector3()); let b = null, bd = 9; for (const [x0, x1, e] of this.spansL) { const [p, q] = px(a.set(x0, -1.1, 0), this.camera), [r] = px(a.set(x1, -1.1, 0), this.camera), [, t] = px(a.set((x0 + x1) / 2, -0.75, 0), this.camera), [, z] = px(a.set((x0 + x1) / 2, -1.45, 0), this.camera); if (y < t || y > z) continue; const d = x < p ? p - x : x > r ? x - r : 0; if (d < bd) { bd = d; b = e; } } return b; }
  stepAge(vis) {
    if (!this.age) return; const X = (o) => { const p = Math.floor(o), f = o - p, q = this.parts[p >> 1]; if (!q) return null; if (!(p & 1)) return q.grp.position.x + (f - 0.5) * (q.wNow || 0); return this.splice > 0.3 || !q.arc ? null : q.arc.position.x + f * q.arc.scale.x; };
    const p = this.pointer, U = this._au || (this._au = new THREE.Vector3(0, 1, 0)), f = this._af || (this._af = new THREE.Vector3()); this.beads.choose((o) => { const x = X(o); return x == null || vis(x) < 0.5 ? null : x; }, -this.total, this.total, 0.34);
    this.hoverAge = p ? this.beads.hit(p.x, p.y, this.camera) : -1; this.beads.lay((x, k) => { const o = this.age.off[k], q = Math.floor(o), a = this.parts[q >> 1]; return { p: f.set(x, q & 1 ? 0.45 + Math.sin((o - q) * Math.PI) * a.arc.scale.y : 0.75, 0), u: U }; }, 1.25, this.t, this.hoverAge); const q0 = this.parts[0]; if (q0) this.beads.ruler(this.layer, this.camera, f.set(q0.grp.position.x - (q0.wNow || 1) / 2 - 1.1, 0.75, 0), U);
  }
  setSel(i) { this.sel = i; this.selI = -1; }
  setPiece(p) { this.sel = p >= 0 && !(p & 1) ? p >> 1 : -1; this.selI = p >= 0 && p & 1 ? p >> 1 : -1; }
  // bring piece p into view, if the row is panned away from it
  reveal(p) { const q = this.parts && this.parts[p >> 1]; if (q) this.panT = this.pan = THREE.MathUtils.clamp(p & 1 ? q.inX + q.inW / 2 : q.gx, -this.lim, this.lim); }
  get lim() { return Math.max(0, this.total / 2 - (this.half || 26)); }
  screenOfPiece(p) {
    const q = this.parts && this.parts[p >> 1]; if (!q) return this.screenCenter(); this.camera.updateMatrixWorld();
    const [x, y] = px(p & 1 ? new THREE.Vector3(q.arc ? q.arc.position.x + q.arc.scale.x / 2 : q.gx, 1.2, 0) : new THREE.Vector3(q.grp.position.x, 0, 0), this.camera); return { x, y };
  }
  // the intron whose arc, or the gap under it, is at a screen point
  pickIntron(x, y) {
    if (this.splice > 0.5) return -1; let best = -1, bd = Infinity; const v = this._pv || (this._pv = new THREE.Vector3());
    for (let i = 0; i < this.parts.length - 1; i++) {
      const a = this.parts[i].arc, x0 = a.position.x, w = a.scale.x, [ax, ay] = px(v.set(x0, 0, 0), this.camera), [bx, by] = px(v.set(x0 + w, 0, 0), this.camera), l = Math.min(ax, bx) - 3, r = Math.max(ax, bx) + 3; if (x < l || x > r) continue;
      const [tx, ty] = px(v.set(x0 + w / 2, 0.45 + a.scale.y, 0), this.camera), u = Math.min(1, Math.max(0, (x - l) / (r - l))), h = Math.max(ay, by) - ty, top = ty + h * (1 - Math.sin(Math.PI * u)); if (y < top - 12 || y > Math.max(ay, by) + 14) continue;
      const d = Math.abs(x - tx); if (d < bd) { bd = d; best = i; }
    }
    return best;
  }
  panBy(d) { const lim = this.lim; this.panT = THREE.MathUtils.clamp(this.panT + d, -lim, lim); }
  setPointer(x, y) { this.pointer = x == null ? null : { x, y }; }
  pick(x, y) {
    this.ndc.set(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1); this.ray.setFromCamera(this.ndc, this.camera);
    const objs = []; this.parts.forEach((p) => p.grp.children.forEach((c) => objs.push(c)));
    const h = this.ray.intersectObjects(objs, false)[0];
    return h ? h.object.userData.ei : -1;
  }
  click(x, y) { if (!this.parts) return; if (this.age) { const k = this.beads.hit(x, y, this.camera); if (k >= 0 && this.onAge) { this.onAge(k); return; } } const el = this.elAt(x, y); if (el && this.onElem) { this.onElem(el); return; } const i = this.pick(x, y); if (i >= 0) { this.onPiece(i * 2); return; } const j = this.pickIntron(x, y); if (j >= 0) this.onPiece(j * 2 + 1); }
  update(dt, panelOpen) {
    this.t += dt; if (!this.parts) return; // the first gene's exons are still loading
    if (this._panel !== this.panel) this.fit();
    this.splice += (this.spliceT - this.splice) * Math.min(1, dt * 1.6);
    this.pan += (this.panT - this.pan) * 0.1;
    const s = this.splice, ease = s * s * (3 - 2 * s);
    const off = panelOpen && innerWidth > 900 ? 6.2 : 0;
    this.camBase.lerp(_tb.set(this.pan + off * 0.4 + Math.sin(this.t * 0.25) * 1.2, 5, this.dist), 0.06);
    this.turn.update(dt); this.turn.apply(this.camera, this.camBase, _tl.set(this.pan + off, 0, 0), _tc.set(this.pan, 0, 0));
    const p = this.pointer; this.hoverEl = p ? this.elAt(p.x, p.y) : null; this.hover = p && !this.hoverEl ? this.pick(p.x, p.y) : -1; this.hoverI = p && this.hover < 0 && !this.hoverEl ? this.pickIntron(p.x, p.y) : -1;
    const V = (x, y) => new THREE.Vector3(x, y, 0);
    let minX = Infinity, maxX = -Infinity;
    // a row longer than the free width fades out before the info card and at the left edge, instead of running under them
    const edge = this.panel ? innerWidth - 404 : innerWidth + 40, vis = (x) => { const [sx] = px(V(x, 0), this.camera); return Math.min(1, Math.max(0, (edge - sx) / 46)) * Math.min(1, Math.max(0, (sx + 14) / 46)); }, see = (m, a, tr) => { m.visible = a > 0.02; if (m.material) { const t = tr || a < 0.99; if (m.material.transparent !== t) { m.material.transparent = t; m.material.needsUpdate = true; } } };
    this.parts.forEach((pt, i) => {
      const x = THREE.MathUtils.lerp(pt.gx, pt.sx, ease), w = THREE.MathUtils.lerp(pt.gw, pt.sw, ease);
      pt.grp.position.x = x; pt.grp.position.y = Math.sin(this.t * 1.5 + i * 0.5) * 0.06;
      const hot = i === this.hover || i === this.sel;
      pt.grp.children.forEach((m) => { m.scale.x = w * m.userData.fw * 0.98; m.position.x = (m.userData.fx - 0.5) * w; m.material.emissiveIntensity = hot ? 0.95 : 0.35; });
      const av = pt.a = vis(x); pt.grp.visible = av > 0.02; pt.grp.children.forEach((m) => { see(m, av); m.material.opacity = av; });
      pt.grp.scale.y = pt.grp.scale.z = hot ? 1.12 : 1;
      pt.wNow = w; minX = Math.min(minX, x - w / 2); maxX = Math.max(maxX, x + w / 2);
      if (pt.arc) {
        const nx = this.parts[i + 1];
        const x0 = x + w / 2, x1 = THREE.MathUtils.lerp(nx.gx, nx.sx, ease) - THREE.MathUtils.lerp(nx.gw, nx.sw, ease) / 2;
        const gap = Math.max(0.001, x1 - x0);
        pt.arc.position.set(x0, 0.45, 0); pt.arc.scale.set(gap, (1.1 + ease * 2.2) * (1 - Math.max(0, ease - 0.7) / 0.3), 1);
        pt.arc.material.opacity = (1 - Math.max(0, (ease - 0.55) / 0.45)) * vis(x0 + gap / 2); pt.arc.visible = pt.arc.material.opacity > 0.02;
        const lit = i === this.hoverI || i === this.selI; pt.arc.material.emissiveIntensity = lit ? 1.5 : 0.4; pt.arc.scale.z = lit ? 2 : 1;
        const [lx, ly] = px(V(x0 + gap / 2, 0.45 + pt.arc.scale.y + (this.age ? 1.75 : 0.4)), this.camera);
        const el = this.inLab[i]; el.style.transform = `translate(${lx}px,${ly}px) translate(-50%,-100%)`;
        const [ga] = px(V(x0, 0), this.camera), [gb] = px(V(x1, 0), this.camera);
        el.style.opacity = pt.arc.material.opacity * (gb - ga > 58 || lit ? 1 : 0); el.classList.toggle('hot', lit);
      }
      const [ex, ey] = px(V(x, this.E ? -1.75 : -1.4), this.camera), [exa] = px(V(x - w / 2, 0), this.camera), [exb] = px(V(x + w / 2, 0), this.camera);
      const el = this.exLab[i]; el.style.transform = `translate(${ex}px,${ey}px) translate(-50%,0)`;
      const wpx = exb - exa, tx = wpx > 46 || hot ? `Exon ${i + 1}` : `${i + 1}`; if (el._t !== tx) el.textContent = el._t = tx;
      el.style.display = wpx > 6 || hot ? 'block' : 'none'; el.style.zIndex = hot ? 1 : ''; el.style.opacity = av; el.classList.toggle('hot', hot);
    });
    const fade = 1 - ease;
    const ve = (o) => vis(o.position.x);
    this.prom.position.set(minX - 1.5 * fade - 1.3 * (1 - ease), 0, 0); this.prom.material.opacity = fade * ve(this.prom); this.prom.visible = this.prom.material.opacity > 0.02;
    this.term.position.set(maxX + 1.5 * fade + 1.3 * (1 - ease), 0, 0); this.term.material.opacity = fade * ve(this.term); this.term.visible = this.term.material.opacity > 0.02;
    const show = Math.max(0, (ease - 0.75) / 0.25);
    this.cap.position.set(minX - 0.5, 0, 0); this.cap.material.opacity = show; this.cap.visible = show > 0.02;
    this.tail.position.set(maxX + 0.3, 0, 0); this.tail.children.forEach((b, i) => { b.material.opacity = show; b.position.y = Math.sin(this.t * 3 + i * 0.6) * 0.12 * show; }); this.tail.visible = show > 0.02;
    const place = (el, v, o = 1) => { const [x, y] = px(v, this.camera); el.style.transform = `translate(${x}px,${y}px) translate(-50%,0)`; el.style.opacity = o; el.style.display = o < 0.02 ? 'none' : 'block'; };
    place(this.promLab, V(this.prom.position.x, -1.3), fade * ve(this.prom)); place(this.termLab, V(this.term.position.x, -1.3), fade * ve(this.term));
    place(this.capLab, V(this.cap.position.x, -1.3), show); place(this.tailLab, V(this.tail.position.x + 2.4, -1.3), show);
    const [e5x, e5y] = px(V(minX - (ease ? 1.3 : 3.8) - (this.age && this.beads.Z && !ease ? 1.7 : 0.6), this.age && this.beads.Z && !ease ? 0 : 0.9), this.camera), [e3x, e3y] = px(V(maxX + (ease ? 5.8 : 3.8) + 0.6, 0.9), this.camera);
    this.end5.style.transform = `translate(${e5x}px,${e5y}px) translate(-50%,-50%)`; this.end3.style.transform = `translate(${e3x}px,${e3y}px) translate(-50%,-50%)`; this.end3.style.opacity = this.panel && e3x > innerWidth - 410 ? 0 : 1;
    const [tx, ty] = px(V(this.pan + off, this.age && this.beads.Z ? 3.1 + this.beads.top(0) : 6.2), this.camera);
    this.title.style.transform = `translate(${tx}px,${ty}px) translate(-50%,${innerWidth <= 760 ? '-75%' : '0'})`;
    this.title.textContent = ease > 0.5 ? 'Mature mRNA — introns spliced out, exons joined (widths compressed)' : `Gene as written in DNA — ${this.ex.length} exon${this.ex.length > 1 ? 's' : ''}, ${this.introns.length} intron${this.introns.length === 1 ? '' : 's'} (lengths compressed)${this.lim > 0.5 ? ' · scroll to move along it' : ''}`;
    this.stepAge(vis); this.stepLayers(vis, ease > 0.15); if (this.hoverEl && this.hoverAge < 0 && p) { this.hover = Math.max(0, this.hover); this.tip.style.display = 'block'; this.tip.style.transform = `translate(${p.x + 16}px,${p.y + 14}px)`; this.tip.innerHTML = `<b style="color:${TYPES[this.hoverEl.t].col}">${elName(this.hoverEl)}</b><span>${fmt(this.hoverEl.e - this.hoverEl.s + 1)} · click for its card</span>`; }
    else if (this.hoverAge >= 0 && p) { this.tip.style.display = 'block'; this.tip.style.transform = `translate(${p.x + 16}px,${p.y + 14}px)`; this.tip.innerHTML = this.age.tip(this.hoverAge); this.hover = Math.max(0, this.hover); }
    else if (this.hover >= 0 && p) {
      const e = this.ex[this.hover];
      this.tip.style.display = 'block'; this.tip.style.transform = `translate(${p.x + 16}px,${p.y + 14}px)`;
      this.tip.innerHTML = `<b>Exon ${this.hover + 1} of ${this.ex.length}</b><span>${fmt(e.len)}${e.codingLen ? ` · ${fmt(e.codingLen)} coding` : ' · untranslated'}${this.hover < this.introns.length ? ` · followed by a ${fmt(this.introns[this.hover])} intron` : ''}</span><br><span>Click to see its DNA in 3D</span>`;
    } else if (this.hoverI >= 0 && p) {
      this.tip.style.display = 'block'; this.tip.style.transform = `translate(${p.x + 16}px,${p.y + 14}px)`;
      this.tip.innerHTML = `<b>Intron ${this.hoverI + 1} of ${this.introns.length}</b><span>${fmt(this.introns[this.hoverI])} · spliced out of the RNA</span><br><span>Click to see its DNA in 3D</span>`;
    } else this.tip.style.display = 'none';
    // half the row that fits beside the card, in scene units: sets how far the row can be panned
    const [cx0] = px(V(this.pan, 0), this.camera), [cx1] = px(V(this.pan + 10, 0), this.camera), u = Math.max(4, Math.abs(cx1 - cx0)) / 10, right = this.panel ? innerWidth - 412 : innerWidth, freeL = cx0 / u, freeR = (right - cx0) / u;
    this.half = Math.max(8, Math.min(freeL, freeR) - 5);
  }
}

export function fmt(bp) { return bp < 1000 ? `${bp.toLocaleString()} bp` : bp < 1e6 ? `${(bp / 1000).toFixed(bp < 10000 ? 2 : 1)} kb` : `${(bp / 1e6).toFixed(2)} Mb`; }
export function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

const CODE = 'FFLLSSSSYY**CC*WLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG';
const MITO = 'FFLLSSSSYY**CCWWLLLLPPPPHHQQRRRRIIMMTTTTNNKKSS**VVVVAAAADDEEGGGG'; // vertebrate mitochondrial code
export function translate(seq, mito = false) {
  const B = { T: 0, C: 1, A: 2, G: 3 }; let out = ''; const CODE_ = mito ? MITO : CODE;
  for (let i = 0; i + 2 < seq.length; i += 3) { const a = B[seq[i]], b = B[seq[i + 1]], c = B[seq[i + 2]]; out += a == null || b == null || c == null ? 'X' : CODE_[a * 16 + b * 4 + c]; }
  return out;
}
// genes whose agreed reference protein (MANE Select 1.5) starts at a codon other than ATG; the first amino acid is still methionine
const ALT_START = new Set('BAG1 POLGARF C16orf82 CACNG8 DDX17 EIF4G2 GTF3A HCK HMHB1 KCTD11 MORN2 MRTFA MYC NELFB NFKBID NPTXR NPW NR1I2 PANK2 PIGX PRPS1L1 R3HCC1 RESP18 RNF187 SLC22A17 STIM2 SWI5 TEAD1 TEAD3 TEAD4 TRPV6 TUG1 TXNRD3 UFSP1 VEGFA WDR26 WT1'.split(' '));
export const altStart = (sym) => ALT_START.has(sym);
// the protein as the cell makes it: methionine first, and a TGA inside the reading frame read as selenocysteine (U)
const SELENO = new Set('DIO1 DIO2 DIO3 GPX1 GPX2 GPX3 GPX4 GPX6 MSRB1 SELENOF SELENOH SELENOI SELENOK SELENOM SELENON SELENOO SELENOP SELENOS SELENOT SELENOV SELENOW SEPHS2 TXNRD1 TXNRD2 TXNRD3'.split(' '));
// a few gene models begin partway through the coding sequence: the reading frame is then the one with no stop inside it
export function frameOf(seq, sym) { if (seq.startsWith('ATG') || altStart(sym)) return 0; let best = 0, low = Infinity; for (let f = 0; f < 3; f++) { const p = translate(seq.slice(f)), n = (p.slice(0, -1).match(/\*/g) || []).length; if (n < low) { low = n; best = f; } } return best; }
export function protein(seq, mito, sym) { let p = translate(mito ? seq : seq.slice(frameOf(seq, sym)), mito); if (altStart(sym)) p = 'M' + p.slice(1); const n = p.length - 1; return SELENO.has(sym) ? p.replace(/\*/g, (c, i) => (i < n ? 'U' : c)) : p; }
export function decode2bit(b64, n) {
  const bin = atob(b64), L = 'ACGT'; let s = '';
  for (let i = 0; i < n; i++) s += L[(bin.charCodeAt(i >> 2) >> (6 - 2 * (i & 3))) & 3];
  return s;
}
