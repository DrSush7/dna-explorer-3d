// Level 9: a gene and the enhancers predicted to act on it, along the DNA around it (enhancers.js has the data).
// Everything is to scale along the line, read in the gene's own direction: d = bases from the start of transcription, negative = upstream. Scroll zooms.
// Arcs join each enhancer to the gene's start. "Bring them together" lets the DNA between the chosen enhancer and the start loop out: the curve
// is θ(u) = A·sin 2πu (heading θ along the way u), whose ends move towards each other as A grows while the DNA keeps its length and runs on straight outside.
import * as THREE from 'three';
import { Turntable, lights, px, fmt, esc } from './anatomy.js';
import { Rna } from './rna.js';
import { away } from './enhancers.js';
const L = 34, HW = L / 2, RH = 0.5, PITCH = 1.9, NR = 1000, M = 6, MAXE = 2600, SEG = 40, NT = 200, GAP = 5.2, YEL = '#ffcf4d', GRN = '#5ee08a';
const cl = THREE.MathUtils.clamp, V3 = THREE.Vector3, UP = new V3(0, 1, 0), smooth = (x) => { x = cl(x, 0, 1); return x * x * (3 - 2 * x); }, still = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
const gapOf = (A) => { let s = 0; for (let i = 0; i < NT; i++) s += Math.cos(A * Math.sin((i + 0.5) / NT * 2 * Math.PI)); return s / NT; }; // distance of the two ends ÷ length between them
const lumpy = (seed, a = 0.12) => { const g = new THREE.SphereGeometry(1, 36, 26), p = g.attributes.position, v = new V3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const w = 1 + a * Math.sin(v.x * 4.7 + seed) * Math.cos(v.y * 4.1 + seed * 2) + a * 0.8 * Math.sin(v.z * 5.9 + v.x * 3.3 + seed) + a * 0.35 * Math.sin(v.x * 12 + v.y * 9) * Math.sin(v.y * 11 - v.z * 10); p.setXYZ(i, v.x * w, v.y * w, v.z * w); } g.computeVertexNormals(); return g; };
const COL = { bare: new THREE.Color('#2a4f86'), own: new THREE.Color('#3fa0ff'), ex: new THREE.Color('#9fe4ff'), pc: new THREE.Color('#8a6be8'), rna: new THREE.Color('#3f8f94') };

export class EnhScene {
  constructor(layer, { onPick, onGene, onState }) {
    this.layer = layer; this.cb = { onPick, onGene, onState }; this.scene = new THREE.Scene(); this.scene.background = new THREE.Color('#03142a'); this.camera = new THREE.PerspectiveCamera(36, innerWidth / innerHeight, 0.1, 400); lights(this.scene);
    this.turn = new Turntable(1.1, 0.8); this.t = 0; this.k = this.kT = 1e-4; this.c = this.cT = 0; this.phi = 0; this.f = this.fT = 0; this.A = 0; this.A1 = 2.3; this.sel = -1; this.hover = -1; this.E = []; this.Rh = RH; this.pan = 0; this.fly = null; this.dirty = true;
    // the DNA: two strands and their rungs, rewritten in place
    const vn = 2 * (NR + 1) * (M + 1), I = []; for (let s = 0; s < 2; s++) for (let j = 0; j < NR; j++) for (let m = 0; m < M; m++) { const a = (s * (NR + 1) + j) * (M + 1) + m, b = a + M + 1; I.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = this.geo = new THREE.BufferGeometry(), at = (n) => new THREE.BufferAttribute(new Float32Array(vn * n), n).setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', at(3)); g.setAttribute('normal', at(3)); g.setAttribute('color', at(3)); g.setIndex(I); g.boundingSphere = new THREE.Sphere(new V3(), 1e4);
    const dna = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.1, emissive: '#1a3c66', emissiveIntensity: 0.35 })); dna.frustumCulled = false; this.scene.add(dna);
    this.rung = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 5, 1, true), new THREE.MeshStandardMaterial({ color: '#8fb6e6', roughness: 0.6, transparent: true, opacity: 0.55 }), 760); this.rung.frustumCulled = false; this.scene.add(this.rung);
    // enhancers: glowing beads round the DNA
    this.bead = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 18, 12), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9 }), MAXE); this.bead.setColorAt(0, new THREE.Color()); this.bead.frustumCulled = false; this.bead.renderOrder = 2; this.scene.add(this.bead);
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.06, 8, 48), new THREE.MeshBasicMaterial({ color: '#c9b27a' })); this.scene.add(this.ring);
    // arcs: one tube per enhancer, bent by the graphics card
    const b = new THREE.InstancedBufferGeometry(), R = 5, U = [], J = []; for (let i = 0; i <= SEG; i++) for (let m = 0; m <= R; m++) U.push(i / SEG, m / R * 2 * Math.PI, 0); for (let i = 0; i < SEG; i++) for (let m = 0; m < R; m++) { const a = i * (R + 1) + m, c = a + R + 1; J.push(a, a + 1, c, c, a + 1, c + 1); }
    b.setAttribute('position', new THREE.Float32BufferAttribute(U, 3)); b.setIndex(J); this.aI = new THREE.InstancedBufferAttribute(new Float32Array(MAXE * 4), 4); this.aI.setUsage(THREE.DynamicDrawUsage); b.setAttribute('inst', this.aI); b.boundingSphere = new THREE.Sphere(new V3(), 1e4); b.instanceCount = 0; this.arcG = b;
    this.arcM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { K: { value: 1 }, C: { value: 0 }, Y: { value: 0 }, T: { value: 0 }, F: { value: 1 }, W: { value: 1 }, D: { value: 1 }, a: { value: new THREE.Color(YEL) }, b: { value: new THREE.Color(GRN) } },
      vertexShader: `attribute vec4 inst; uniform float K, C, Y, W; varying float vU, vS, vN; const float PI = 3.14159265;
        vec3 at(float u, float x0, float x1, float h, float z){ float s = sin(PI * u); return vec3(mix(x0, x1, u), Y + 0.75 + h * pow(s, 0.82), z * h * s); }
        void main(){ float x0 = (inst.x - C) * K, x1 = -C * K, l = abs(x1 - x0), h = 10.2 * (1.0 - exp(-l / 13.0)) + 0.25, u = position.x;
          vec3 p = at(u, x0, x1, h, inst.z), q = at(min(u + 0.012, 1.0), x0, x1, h, inst.z) - at(max(u - 0.012, 0.0), x0, x1, h, inst.z), t = normalize(q + vec3(1e-5, 0.0, 0.0)), n = normalize(cross(t, vec3(0.0, 0.0, 1.0)) + vec3(0.0, 0.0, 1e-4)), b = cross(t, n);
          float r = (0.022 + 0.05 * inst.y) * W * (inst.w > 1.5 ? 1.9 : 1.0); vU = u; vS = inst.w; vN = inst.y; p += (n * cos(position.y) + b * sin(position.y)) * r * step(0.5, inst.w); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); if (inst.w < 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`,
      fragmentShader: `uniform vec3 a, b; uniform float T, F, D; varying float vU, vS, vN;
        void main(){ float on = step(1.5, vS), g = fract(vU * 1.6 - T * 0.32), p = exp(-90.0 * (g - 0.5) * (g - 0.5)); float v = mix((0.05 + 0.62 * vN * vN) * D, 0.9, on); v += p * mix((0.03 + 0.35 * vN * vN) * D, 0.7, on); v *= mix(1.0, mix(0.34, 1.0, on), smoothstep(0.72, 1.0, vU)); gl_FragColor = vec4(mix(a, b, smoothstep(0.35, 0.95, vU)) * v * F, 1.0); }` });
    const arcs = this.arcs = new THREE.Mesh(b, this.arcM); arcs.frustumCulled = false; arcs.renderOrder = 3; this.scene.add(arcs);
    // the start of the gene: a bent arrow
    const gm = new THREE.MeshBasicMaterial({ color: GRN }); this.tss = new THREE.Group(); const c1 = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.6, 8), gm), c2 = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.1, 8), gm), c3 = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.5, 12), gm); c1.position.y = RH + 0.8; c2.rotation.z = Math.PI / 2; c2.position.set(0.55, RH + 1.6, 0); c3.rotation.z = -Math.PI / 2; c3.position.set(1.3, RH + 1.6, 0); this.tss.add(c1, c2, c3); this.scene.add(this.tss);
    // the proteins of the loop (a drawing): activators on the enhancer, Mediator between, and the polymerase with its helpers at the start
    const mat = (c, e) => new THREE.MeshStandardMaterial({ color: c, emissive: e, emissiveIntensity: 0.5, roughness: 0.55 }), blob = (seed, col, em, a) => { const m = new THREE.Mesh(lumpy(seed, a), mat(col, em)); m.visible = false; this.scene.add(m); return m; };
    this.prot = { act: [blob(1, '#ff8a5a', '#8a3414'), blob(2.4, '#ff6fae', '#8a2450'), blob(4.1, '#ffb14a', '#8a5410')], med: blob(3.3, '#a997ff', '#4a3aa8', 0.17), gtf: [blob(5.2, '#3fc6a0', '#12664e'), blob(6.6, '#59d98a', '#1c6a3a')] };
    this.rna = new Rna(this.scene);
    const mk = (cls, html = '') => { const e = document.createElement('div'); e.className = cls; e.innerHTML = html; layer.appendChild(e); return e; };
    this.cap = mk('enhcap'); this.gl = Array.from({ length: 30 }, () => { const e = document.createElement('button'); e.type = 'button'; e.className = 'enhg'; e.style.display = 'none'; layer.appendChild(e); e.onclick = () => { if (e._gi != null && e._gi !== this.D.gi) this.cb.onGene(e._gi); }; return e; });
    this.tk = Array.from({ length: 16 }, () => { const e = mk('enhtick'); e.style.display = 'none'; return e; }); this.tag = mk('enhtag'); this.tip = mk('enhtag tip'); this.tag.style.display = this.tip.style.display = 'none'; this.pl = ['Proteins on the enhancer', 'Mediator', 'Polymerase and its helpers'].map((t) => { const e = mk('enhp', t); e.style.display = 'none'; return e; });
    this._p = new V3(); this._q = new THREE.Quaternion(); this._m = new THREE.Matrix4(); this._s = new V3(); this._t = new V3(); this._n = new V3(); this._z = new V3(); this._c = new THREE.Color(); this.X = new Float32Array(NT + 1); this.Yc = new Float32Array(NT + 1); this.Th = new Float32Array(NT + 1); this.V = [];
  }
  fit() {
    this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix(); const th = Math.tan(THREE.MathUtils.degToRad(18)) * 2, small = innerWidth <= 900, freeW = (innerWidth - (this.panel ? 430 : 40) - (this.left || 0)) / innerWidth;
    this.dist = Math.max(21, 24 / th / Math.max(0.5, small ? 0.5 : (innerHeight - 190) / innerHeight), (L + 3) / (th * this.camera.aspect * freeW)); this._panel = this.panel; this._left = this.left; this.vh = this.dist * th; this.Y = -4.6; this.look = small ? -this.vh * 0.2 : -0.4; this.big = small ? 1.5 : 1; this.edge = Math.max(5, this.vh * this.camera.aspect * (0.5 + ((this.panel ? 200 : 0) + (this.left ? 152 : 0)) / innerWidth) - HW + 1.5); this.dirty = true;
  }
  // D: { gi, name, chr, lo, hi: ends of the gene (d), ex: [[d0, d1]…], genes: [{ gi, name, d0, d1, fwd, pc }] by d0, min, max: ends of the chromosome (d) }; E: the enhancers, each with .d
  show(D, E, sel) {
    this.fit(); this.D = D; this.E = E; this.V = E; this.sel = sel; this.f = this.fT = 0; this.A = 0; this.rna.set(null); this.fly = null; this.pan = 0; this.phi = 0; this.hover = -1; this.turn.reset(true);
    this.gb = D.genes; const [c, k] = this.home(); this.c = this.cT = c; this.k = this.kT = k; this.arcsNow(); this.dirty = true; this.update(0);
  }
  get kMin() { return L / Math.min(12e6, this.D.max - this.D.min + 1); }
  get kMax() { return L / 700; }
  // the opening view: the gene's start, the chosen enhancer and most of the others, weighted by the number of cell types
  home() {
    const V = this.V.length ? this.V : this.E, w = V.map((e) => e.n), T = w.reduce((a, b) => a + b, 0), by = V.map((e, i) => [e.d, w[i]]).sort((a, b) => a[0] - b[0]); let s = 0, lo = 0, hi = 0, a = null; for (const [d, x] of by) { s += x; if (a == null && s >= T * 0.06) a = lo = d; if (s <= T * 0.94) hi = d; }
    lo = Math.min(lo, 0); hi = Math.max(hi, 0, Math.min(this.D.hi, Math.max(hi, 0) + 3e5)); const e = this.E[this.sel]; if (e) { lo = Math.min(lo, e.d); hi = Math.max(hi, e.d); } const w0 = Math.max(6000, hi - lo) * 1.16; return [(lo + hi) / 2, cl(L / w0, this.kMin, this.kMax)];
  }
  setShown(V) { this.V = V; this.arcsNow(); this.dirty = true; }
  arcsNow() { const a = this.aI.array, S = new Set(this.V), n = Math.min(MAXE, this.E.length); this.E.forEach((e, i) => { if (i >= MAXE) return; e.on = S.has(e); e.w = Math.pow(Math.log(1 + e.m) / Math.log(370), 0.9); a.set([e.d, e.w, ((i * 0.618034) % 1 - 0.5) * 0.9, i === this.sel ? 2 : e.on ? 1 : 0], i * 4); }); this.aI.needsUpdate = true; this.arcG.instanceCount = n; this.arcM.uniforms.D.value = cl(Math.pow(26 / Math.max(26, this.V.length), 0.55), 0.2, 1); }
  select(i, go = true) { if (i !== this.sel) { if (this.fT) this.let(); this.sel = i; this.arcsNow(); this.dirty = true; } const e = this.E[i]; if (!e || !go) return; const x = (e.d - this.cT) * this.kT, x0 = -this.cT * this.kT; if (Math.abs(x) > HW - 1 || Math.abs(x0) > HW - 1 || Math.abs(x - x0) < 2.6) this.pair(0.62); }
  // bring the chosen enhancer and the start into view, their distance taking up this share of the width
  pair(q) { const e = this.E[this.sel]; if (!e) return; const k = cl(L * q / Math.max(300, Math.abs(e.d)), this.kMin, this.kMax); this.flyTo(e.d / 2, k); }
  flyTo(c, k) { this.fly = { c0: this.c, k0: this.k, c1: c, k1: k, u: 0, far: Math.abs(c - this.c) * Math.min(k, this.k) > L * 1.5 }; this.cT = c; this.kT = k; this.pan = 0; }
  zoomBy(f, sx, sy) { if (this.fT) return; const x = sx == null ? 0 : cl(this.xAt(sx, sy), -HW, HW), d = this.cT + x / this.kT, k = cl(this.kT * Math.exp(f), this.kMin, this.kMax); this.fly = null; this.cT = d - x / k; this.kT = k; this.keep(); }
  panBy(dx) { if (this.fT) return; this.fly = null; this.cT += dx / this.kT; this.keep(); }
  keep() { const h = L * 0.35 / this.kT; this.cT = cl(this.cT, this.D.min + h, Math.max(this.D.min + h, this.D.max - h)); }
  resetView() { this.turn.reset(); this.let(); const [c, k] = this.home(); this.flyTo(c, k); }
  bring() { const e = this.E[this.sel]; if (!e) return; this.pair(0.86); this.fT = 1; this.wait = 0.75; this.state(); }
  let() { if (!this.fT) return; this.fT = 0; this.rna.set(null); this.state(); }
  state() { if (this.cb.onState) this.cb.onState(); }
  // ── the path ── d → place, heading; the chosen enhancer and the start are the ends of the loop
  shape() {
    const e = this.E[this.sel], on = this.f > 0 && e; this.lo_ = null; if (!on) return; const a = Math.min(0, e.d), b = Math.max(0, e.d), len = (b - a) * this.k, g1 = cl(GAP / len, 0.05, 0.95); let lo = 0, hi = 2.4; for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; if (gapOf(m) > g1) lo = m; else hi = m; }
    const A = this.f * lo; let x = 0, y = 0; const { X, Yc, Th } = this; for (let i = 0; i <= NT; i++) { X[i] = x; Yc[i] = y; Th[i] = A * Math.sin(i / NT * 2 * Math.PI); const m = A * Math.sin((i + 0.5) / NT * 2 * Math.PI); x += Math.cos(m) / NT; y += Math.sin(m) / NT; }
    const mid = ((a + b) / 2 - this.c) * this.k, g = X[NT] * len; this.lo_ = { a, b, len, xa: mid - g / 2, xb: mid + g / 2, g };
  }
  at(d, p, t) {
    const o = this.lo_, k = this.k; if (!o) { p.set((d - this.c) * k, this.Y, 0); if (t) t.set(1, 0, 0); return p; }
    if (d <= o.a) { p.set(o.xa + (d - o.a) * k, this.Y, 0); if (t) t.set(1, 0, 0); return p; } if (d >= o.b) { p.set(o.xb + (d - o.b) * k, this.Y, 0); if (t) t.set(1, 0, 0); return p; }
    const u = (d - o.a) / (o.b - o.a) * NT, i = Math.min(NT - 1, u | 0), w = u - i, { X, Yc, Th } = this, th = Th[i] * (1 - w) + Th[i + 1] * w, z = this.f * Math.min(2, o.len * 0.07); p.set(o.xa + (X[i] * (1 - w) + X[i + 1] * w) * o.len, this.Y + (Yc[i] * (1 - w) + Yc[i + 1] * w) * o.len, z * Math.sin(u / NT * 2 * Math.PI)); if (t) t.set(Math.cos(th), Math.sin(th), 0); return p;
  }
  edges() { const o = this.lo_, m = HW + this.edge; if (!o) return [this.c - m / this.k, this.c + m / this.k]; return [Math.min(o.a, o.a - (o.xa + m) / this.k), Math.max(o.b, o.b + (m - o.xb) / this.k)]; }
  // for the polymerase and its RNA (rna.js): x = distance along the DNA from the start, in units of the picture
  B(x, y, z, out) { return this.at(x / this.k, out || new V3()); }
  Tg(x) { const t = new V3(); this.at(x / this.k, this._z, t); return t; }
  Ng(x) { const t = this.Tg(x); return new V3(-t.y, t.x, 0); }
  inv(x) { return x; } xOf(x) { return x; } frac(x) { return cl(x / this.run1, 0, 1); }
  colAt(d, w, out) {
    const D = this.D; if (d >= D.lo && d <= D.hi) { let ex = 0; for (const [a, b] of D.ex) if (b >= d - w && a <= d + w) { ex = 1; break; } out.copy(ex ? COL.ex : COL.own); return ex ? 0.17 : 0.125; }
    const G = this.gs; for (let i = 0; i < G.length; i++) if (d >= G[i].d0 && d <= G[i].d1) { out.copy(G[i].pc ? COL.pc : COL.rna); return 0.115; } out.copy(COL.bare); return 0.085;
  }
  rebuild() {
    this.shape(); const [d0, d1] = this.edges(), k = this.k, n = Math.min(NR, Math.max(60, Math.ceil((d1 - d0) * k / 0.11))), step = (d1 - d0) / n, { _p: p, _t: t, _c: c } = this, P = this.geo.attributes.position.array, N = this.geo.attributes.normal.array, C = this.geo.attributes.color.array, TW = 2 * Math.PI / PITCH;
    this.gs = this.gb.filter((g) => g.gi !== this.D.gi && g.d1 >= d0 && g.d0 <= d1).sort((a, b) => b.pc - a.pc); let nr = 0; const m4 = this._m, q = this._q, s = this._s, e = this._z;
    for (let j = 0; j <= n; j++) {
      const d = d0 + step * j, r = this.colAt(d, step / 2, c); this.at(d, p, t); const h = ((d - this.c) * k + this.phi) * TW, nx = -t.y, ny = t.x, dh = TW * RH, f = 1 / Math.hypot(1, dh), fade = this.lo_ ? 1 : 1;
      for (let i = 0; i < 2; i++) {
        const a = h + i * 2.4, ca = Math.cos(a), sa = Math.sin(a), rx = nx * ca, ry = ny * ca, rz = sa, cx = p.x + rx * RH, cy = p.y + ry * RH, cz = p.z + rz * RH, tx = (t.x - dh * nx * sa) * f, ty = (t.y - dh * ny * sa) * f, tz = dh * ca * f, bx = ty * rz - tz * ry, by = tz * rx - tx * rz, bz = tx * ry - ty * rx; let o = (i * (NR + 1) + j) * (M + 1) * 3;
        for (let m = 0; m <= M; m++, o += 3) { const u = m / M * 2 * Math.PI, x = Math.cos(u), y = Math.sin(u), vx = rx * x + bx * y, vy = ry * x + by * y, vz = rz * x + bz * y; P[o] = cx + vx * r; P[o + 1] = cy + vy * r; P[o + 2] = cz + vz * r; N[o] = vx; N[o + 1] = vy; N[o + 2] = vz; C[o] = c.r * fade; C[o + 1] = c.g * fade; C[o + 2] = c.b * fade; }
      }
    }
    for (let i = 0; i < 2; i++) for (let j = n + 1; j <= NR; j++) { const a = (i * (NR + 1) + n) * (M + 1) * 3, o = (i * (NR + 1) + j) * (M + 1) * 3; P.copyWithin(o, a, a + (M + 1) * 3); } // the unused rings fold up at the end
    for (const a of ['position', 'normal', 'color']) this.geo.attributes[a].needsUpdate = true;
    const PH = PITCH / 9, x0 = (d0 - this.c) * k + this.phi, x1 = (d1 - this.c) * k + this.phi; for (let i = Math.ceil(x0 / PH); i * PH < x1 && nr < 760; i++) { const d = this.c + (i * PH - this.phi) / k; this.at(d, p, t); const a = i * PH * TW, w = this.at_(a, a + 2.4); e.set(-t.y * (w[0] - w[2]), t.x * (w[0] - w[2]), w[1] - w[3]).multiplyScalar(RH); const len = e.length(); p.x += -t.y * (w[0] + w[2]) / 2 * RH; p.y += t.x * (w[0] + w[2]) / 2 * RH; p.z += (w[1] + w[3]) / 2 * RH; q.setFromUnitVectors(UP, e.multiplyScalar(1 / len)); this.rung.setMatrixAt(nr++, m4.compose(p, q, s.set(1, len, 1))); } this.rung.count = nr; this.rung.instanceMatrix.needsUpdate = true;
    this.beads(d0, d1); const U = this.arcM.uniforms; U.K.value = k; U.C.value = this.c; U.Y.value = this.Y; U.W.value = this.big * cl(this.vh / 24, 1, 2.2); U.F.value = 1 - smooth(this.f * 2.2); this.arcs.visible = this.f < 0.45;
    this.at(0, this.tss.position, t); this.tss.quaternion.setFromUnitVectors(new V3(1, 0, 0), t);
  }
  at_(a, b) { const o = this._w || (this._w = [0, 0, 0, 0]); o[0] = Math.cos(a); o[1] = Math.sin(a); o[2] = Math.cos(b); o[3] = Math.sin(b); return o; }
  size(e, i) { return (0.6 + 0.34 * e.w + (i === this.sel ? 0.2 : 0)) * (this.big > 1 ? 1.25 : 1); }
  beads(d0, d1) {
    let n = 0; const { _p: p, _t: t, _q: q, _m: m, _s: s, _c: c } = this, X = new V3(1, 0, 0); this.vis = []; this.ring.visible = false;
    for (let i = 0; i < this.E.length && n < MAXE; i++) { const e = this.E[i]; if (!e.on && i !== this.sel || e.d < d0 || e.d > d1) continue; this.at(e.d, p, t); const r = this.size(e, i), w = Math.max(i === this.sel ? 0.5 : 0.05 + 0.07 * e.w, (e.e - e.s) * this.k / 2); q.setFromUnitVectors(X, t); const dim = this.f > 0 && i !== this.sel ? 1 - 0.55 * smooth(this.f) : 1; this.bead.setMatrixAt(n, m.compose(p, q, s.set(w, r, r))); c.set(YEL).multiplyScalar((0.22 + 0.7 * e.w) * dim); if (i === this.sel) c.set('#ffe39a'); if (i === this.hover) c.set('#ffffff'); this.bead.setColorAt(n++, c); this.vis.push([i, p.x, p.y, p.z]); if (i === this.sel) { this.ring.visible = true; this.ring.position.copy(p); this.ring.scale.setScalar(r + 0.3); } }
    this.bead.count = n; this.bead.instanceMatrix.needsUpdate = true; this.bead.instanceColor.needsUpdate = true;
  }
  // the proteins at the neck of the loop
  proteins(dt) {
    const o = this.lo_, s = smooth((this.f - 0.72) / 0.28), P = this.prot, all = [...P.act, P.med, ...P.gtf]; if (!o || s <= 0) { if (P.med.visible) all.forEach((m) => { m.visible = false; }); this.pl.forEach((e) => { e.style.display = 'none'; }); return; }
    all.forEach((m) => { m.visible = true; }); const up = this.E[this.sel].d < 0, xe = up ? o.xa : o.xb, xs = up ? o.xb : o.xa, dir = up ? 1 : -1, y = this.Y, w = this.t, ba = (q) => 0.05 * Math.sin(w * 1.7 + q);
    P.act.forEach((m, i) => { m.position.set(xe + dir * [0.55, 0.95, 0.5][i], y + [1.1, 0.2, -0.75][i] + ba(i), [0.4, 1.0, 0.75][i]); m.scale.setScalar([0.72, 0.68, 0.6][i] * s); m.rotation.y = w * 0.1 + i; });
    P.med.position.set((xe + xs) / 2, y + 0.35 + ba(5), 0.75); P.med.scale.set(1.62 * s, 1.5 * s, 1.0 * s); P.med.rotation.z = 0.08 * Math.sin(w * 0.7);
    P.gtf.forEach((m, i) => { m.position.set(xs - dir * [0.7, 0.35][i], y + [0.75, -0.8][i] + ba(8 + i), [0.75, 0.75][i]); m.scale.setScalar([0.86, 0.66][i] * s); m.rotation.y = -w * 0.1 + i; });
    this.run1 = 11; this.rna.g.position.set(0, 0, 0); if (s >= 1 && !still()) { this.rt = (this.rt ?? 3.2) + dt; if (this.rt > 5.2) { this.rt = 0; this.runs = (this.runs || 0) + 1; this.rna.set({ n: 1, key: `loop${this.runs}` }); } }
    const u = innerHeight / this.vh; const mx = (a, b) => Math.max(a, b * u), [bx, by] = px(this._p.set((xe + xs) / 2, y, 0.8), this.camera), pt = (i, dx, dy) => { const e = this.pl[i]; e.style.display = ''; e.style.opacity = s; e._r = [bx + dx - 80, by + dy - 9, bx + dx + 80, by + dy + 9]; e.style.transform = `translate(${(bx + dx).toFixed(1)}px,${(by + dy).toFixed(1)}px) translate(-50%,-50%)`; }; pt(0, -dir * mx(86, 4.4), mx(34, 2.3)); pt(1, 0, mx(54, 3.3)); pt(2, dir * mx(92, 4.8), mx(34, 2.3));
  }
  xAt(sx, sy) { const r = this._r || (this._r = new THREE.Raycaster()), n = this._nd || (this._nd = new THREE.Vector2()); n.set(sx / innerWidth * 2 - 1, 1 - sy / innerHeight * 2); r.setFromCamera(n, this.camera); const o = r.ray.origin, d = r.ray.direction, u = Math.abs(d.z) > 1e-4 ? -o.z / d.z : 0; return o.x + d.x * u; }
  update(dt) {
    if (!this.D) return; dt = Math.min(dt, 0.1); this.t += dt; if (this.panel !== this._panel || this.left !== this._left || Math.abs(this.camera.aspect - innerWidth / innerHeight) > 1e-3) this.fit(); const c0 = this.c, k0 = this.k;
    if (this.fly) { const f = this.fly; f.u = Math.min(1, f.u + dt / (still() ? 0.01 : 1.05)); const e = smooth(f.u); this.k = Math.exp(Math.log(f.k0) + (Math.log(f.k1) - Math.log(f.k0)) * e); if (f.far) this.k *= Math.exp(-1.2 * Math.sin(Math.PI * e)); const w = f.k0 === f.k1 ? e : (1 / this.k - 1 / f.k0) / (1 / f.k1 - 1 / f.k0); this.c = f.c0 + (f.c1 - f.c0) * (f.far ? e : cl(w, 0, 1)); if (f.u >= 1) { this.fly = null; this.c = f.c1; this.k = f.k1; } }
    else if (this.c !== this.cT || this.k !== this.kT) { const e = 1 - Math.pow(0.0004, dt); const a = 1 / this.k, b = 1 / this.kT, n = Math.abs(Math.log(this.kT / this.k)) < 4e-4 && Math.abs(this.cT - this.c) * this.k < 0.004; if (n || !dt) { this.c = this.cT; this.k = this.kT; } else { this.k = 1 / (a + (b - a) * e); this.c += (this.cT - this.c) * e; } }
    if (this.c !== c0 || this.k !== k0) { const x = this.k === k0 ? 1e9 : (this.c * this.k - c0 * k0) / (this.k - k0); const xs = (x - c0) * k0; if (!(Math.abs(xs) < HW + this.edge)) this.phi += (this.c - c0) * k0; this.dirty = true; }
    if (this.fT !== this.f) { if (this.fT && this.wait > 0) this.wait -= dt; else { const v = dt / (still() ? 0.01 : this.fT ? 3 : 1.5); this.f = this.fT ? Math.min(1, this.f + v) : Math.max(0, this.f - v); this.dirty = true; if (!this.f) { this.rt = null; } } }
    if (this.dirty) { this.rebuild(); this.dirty = false; this.moved = true; } this.arcM.uniforms.T.value = still() ? 0 : this.t; this.turn.update(dt); this._look = this._look || new V3(); this._base = this._base || new V3(); this._o = this._o || new V3(0, 0, 0); this.turn.apply(this.camera, this._base.set(0, this.look + this.dist * 0.05, this.dist), this._look.set(0, this.look, 0), this._o);
    this.proteins(dt); this.rna.update(dt, this, 0.6, this.run1 || 11, 60); this.pick(); this.labels();
  }
  setPointer(x, y) { this.pointer = x == null ? null : { x, y }; }
  hit(x, y) { let b = -1, m = 15; const v = this._p; for (const [i, a, c, z] of this.vis || []) { const [sx, sy] = px(v.set(a, c, z), this.camera), d = Math.hypot(sx - x, sy - y) - 5 * this.E[i].w; if (d < m) { m = d; b = i; } } if (b >= 0 || this.f > 0.2) return b; m = 6;
    this.E.forEach((e, i) => { if (!e.on) return; const x0 = (e.d - this.c) * this.k, x1 = -this.c * this.k, l = Math.abs(x1 - x0), h = 10.2 * (1 - Math.exp(-l / 13)) + 0.25, z = this.aI.array[i * 4 + 2]; if (Math.max(x0, x1) < -HW - this.edge || Math.min(x0, x1) > HW + this.edge) return; for (let q = 1; q < 30; q++) { const u = q / 30, s = Math.sin(Math.PI * u), [sx, sy] = px(v.set(x0 + (x1 - x0) * u, this.Y + 0.75 + h * Math.pow(s, 0.82), z * h * s), this.camera), d = Math.hypot(sx - x, sy - y); if (d < m) { m = d; b = i; } } }); return b; }
  pick() { const q = this.pointer, h = q ? this.hit(q.x, q.y) : -1; if (h !== this.hover) { this.hover = h; this.beads(...this.edges()); } }
  click(x, y) { const i = this.hit(x, y); if (i >= 0) this.cb.onPick(i); }
  screenCenter() { this.camera.updateMatrixWorld(); const [x, y] = px(new V3(0, this.Y, 0), this.camera); return { x, y }; }
  screenOfGene() { this.camera.updateMatrixWorld(); const [x, y] = px(this.at(cl((this.D.lo + this.D.hi) / 2, this.c - HW / this.k, this.c + HW / this.k), new V3()), this.camera); return { x, y }; }
  labels() {
    const cam = this.camera, v = this._p, t = this._t, put = (e, x, y, s = '') => { e.style.display = ''; e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) ${s}`; }, side = this.panel ? innerWidth - 415 : innerWidth, left = (this.left || 0) + 6, u = innerHeight / this.vh, [d0, d1] = this.edges();
    // the chosen enhancer, and the one under the pointer
    const tag = (el, i) => { const e = this.E[i]; if (!e) { el.style.display = 'none'; return; } this.at(e.d, v, t); const [x, y] = px(v, cam); if (x < left - 20 || x > side + 20) { el.style.display = 'none'; return; } const h = `<b>${away(e.d)}</b><span>${e.n} cell type${e.n > 1 ? 's' : ''}</span>`; if (el._h !== h) el.innerHTML = el._h = h; const w = el.offsetWidth / 2 + 4, r = this.size(e, i) * u + 9; put(el, cl(x, left + w, side - w), y - r, 'translate(-50%,-100%)'); };
    if (this.f > 0.72) this.tag.style.display = 'none'; else tag(this.tag, this.sel); tag(this.tip, this.hover === this.sel ? -1 : this.hover); this.tip.style.zIndex = 5;
    // genes, the one in focus first, then coding ones by length; those that would overlap go to the next row or stay away
    const o0 = this.lo_, rows = [[], [], []], taken = this.f > 0.5 && o0 ? this.pl.filter((e) => e.style.display !== 'none').map((e) => e._r).filter(Boolean) : [], G = [this.gb.find((g) => g.gi === this.D.gi) || { gi: this.D.gi, name: this.D.name, d0: this.D.lo, d1: this.D.hi, fwd: true, pc: true }, ...this.gs.filter((g) => g.named).sort((a, b) => b.pc - a.pc || a.clone - b.clone || (b.d1 - b.d0) - (a.d1 - a.d0))]; let n = 0; const base = px(this._z.set(0, this.Y, 0), cam)[1] + (RH + 0.55) * u + 30, o = this.lo_, show = this.f < 0.05 || this.f > 0.95;
    for (const g of G) {
      if (n >= this.gl.length) break; const own = g.gi === this.D.gi, a = Math.max(g.d0, d0 + (this.edge + 0.3) / this.k * (o ? 0 : 1)), b = Math.min(g.d1, d1 - (this.edge + 0.3) / this.k * (o ? 0 : 1)); if (b < a) continue; const m = (a + b) / 2, inL = o && m > o.a && m < o.b; this.at(m, v, t); const [x, y] = px(v, cam), w = (g.name.length * (own ? 8.6 : 6.9) + 22) / 2; if (x - w < left || x + w > side) { if (!own) continue; }
      if (own && o && this.f > 0.95) { const e = this.gl[n++], [q, z] = px(this.tss.position, cam); e._gi = g.gi; e.className = 'enhg own'; if (e._h !== g.name) e.innerHTML = e._h = g.name; e.style.opacity = 1; const X = q + (this.E[this.sel].d < 0 ? 1 : -1) * (1.6 * u + w), Z = z - 2.6 * u; put(e, X, Z, 'translate(-50%,-50%)'); taken.push([X - w, Z - 10, X + w, Z + 10]); continue; }
      let row = 0; if (!inL) { while (row < 3 && rows[row].some(([p, q]) => x - w < q && x + w > p)) row++; if (row > 2) continue; rows[row].push([x - w, x + w]); }
      const nx = -t.y, ny = t.x, lx = inL ? x + nx * 1.5 * u + nx * w * 0.8 : x, ly = inL ? y - ny * 1.5 * u : 0; if (inL) { if (taken.some((r) => lx - w < r[2] && lx + w > r[0] && ly - 8 < r[3] && ly + 8 > r[1])) continue; taken.push([lx - w, ly - 8, lx + w, ly + 8]); }
      const e = this.gl[n++], h = `${g.fwd ? '' : '‹ '}${esc(g.name)}${g.fwd ? ' ›' : ''}`; if (e._h !== h) e.innerHTML = e._h = h; e._gi = g.gi; e.className = `enhg${own ? ' own' : g.pc ? '' : ' rna'}`; e.title = own ? '' : `Go to the enhancers of ${g.name}`; e.style.opacity = show ? 1 : 0.25; if (inL) put(e, lx, ly, 'translate(-50%,-50%)'); else put(e, cl(x, left + w, side - w), base + row * 19 + (this.f > 0.3 ? Math.max(30, 1.2 * u) * this.f : 0), 'translate(-50%,-50%)');
    }
    for (; n < this.gl.length; n++) this.gl[n].style.display = 'none';
    // the ruler: distance from the start
    const span = L / this.k, raw = span / (innerWidth < 700 ? 3 : 6), p10 = Math.pow(10, Math.floor(Math.log10(raw))), st = [1, 2, 5, 10].find((q) => q * p10 >= raw) * p10; let i = 0; const ty = base + 66; for (let d = Math.ceil((this.c - HW / this.k) / st) * st; d <= this.c + HW / this.k && i < this.tk.length; d += st) { const [x] = px(v.set((d - this.c) * this.k, this.Y, 0), cam); if (x < left + 20 || x > side - 20) continue; const e = this.tk[i++], h = Math.abs(d) < 1 ? 'start' : `${d < 0 ? '−' : '+'}${fmt(Math.abs(Math.round(d))).replace(/\.0+(?= )|(\.\d*?)0+(?= )/, '$1')}`; if (e._h !== h) e.innerHTML = e._h = h; e.style.opacity = 1 - smooth(this.f * 3); put(e, x, ty, 'translate(-50%,0)'); } for (; i < this.tk.length; i++) this.tk[i].style.display = 'none';
    const e = this.E[this.sel], cp = this.f > 0.02 ? (this.f >= 1 ? `The DNA between them loops out, and the enhancer helps to start ${esc(this.D.name)}. <i>A drawing, not to scale.</i>` : `${fmt(Math.abs(Math.round(e.d)))} of DNA loop out of the way`) : this.V.length ? `Each arc joins an enhancer to the start of ${esc(this.D.name)} <i>· predicted · brighter = more cell types</i>` : 'No enhancer passes this filter'; if (this.cap._h !== cp) this.cap.innerHTML = this.cap._h = cp; this.cap.style.left = `${(left + side) / 2}px`;
  }
}
