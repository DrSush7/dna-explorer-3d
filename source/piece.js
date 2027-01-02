// Level 6: one exon or one intron in 3D. Like the promoter view (region.js): an overview of the whole piece on top, and under it
// a sliding magnifier with the real double helix, base by base, turning and bending as the wedge model predicts.
// Exons carry their codons and the amino acids they stand for; introns their splice signals. The magnifier runs a little past
// both ends, so the exon–intron junctions can be read across.
import * as THREE from 'three';
import { RegionScene, BASE_COL, COMP, methColor } from './region.js';
import { px, fmt } from './anatomy.js';
import { BEND } from './vee.js';
import { HEAD, TAIL, pieceName, pieceCount, residue, pathModel } from './piecedata.js';

export const KIND = { c: '#19c9a8', u: '#5fa79c', i: '#a77ae0', d: '#7fb8ff', x: '#35506e' };
const cl = THREE.MathUtils.clamp, PAD = 18; // bases the magnifier may show beyond either end
const LONG = 1200, E5 = 60, E3 = 100; // on the overview of an intron over LONG bases its first E5 and last E3 bases, with the splice signals, are enlarged
const X1 = new THREE.Vector3(1, 0, 0);
// a glass sleeve: clear when looked through, bright along its outline
export const glass = (c) => new THREE.ShaderMaterial({ uniforms: { c: { value: new THREE.Color(c) } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  vertexShader: 'varying vec3 n, v; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.0); n = normalize(normalMatrix * normal); v = normalize(-p.xyz); gl_Position = projectionMatrix * p; }',
  fragmentShader: 'uniform vec3 c; varying vec3 n, v; void main(){ float f = 1.0 - abs(dot(normalize(n), normalize(v))); gl_FragColor = vec4(c, 0.025 + 0.42 * pow(f, 2.6)); }' });

export class PieceScene extends RegionScene {
  constructor(layer, { onPos, onStep }) {
    super(layer, onPos); this.onStep = onStep; this.P = null; this.over = 0; this.overT = 0;
    this.TY = 6.4; this.HY = -2.6; this.lens.position.y = this.lensEdge.position.y = this.TY; this.helix.position.y = this.HY; this.helixHalo.visible = false; this.track.visible = false; this.ticks.visible = false;
    // backbones coloured base by base: coding, untranslated, intron, other DNA
    this.bbMat = this.bbMat.map(() => { const m = new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.35, metalness: 0.15, emissive: '#ffffff', emissiveIntensity: 0.42 }); m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance *= vColor.rgb;'); }; return m; });
    this.bb.forEach((m, k) => { m.material = this.bbMat[k]; });
    this.trk = new THREE.Group(); this.scene.add(this.trk);
    // amino acids above the codons
    this.nAA = 18; this.aa = new THREE.InstancedMesh(new THREE.SphereGeometry(0.46, 24, 16), new THREE.MeshStandardMaterial({ roughness: 0.32, metalness: 0.05, emissive: '#ffffff', emissiveIntensity: 0.12 }), this.nAA); this.aa.count = 0; this.aa.frustumCulled = false; this.helix.add(this.aa);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(this.nAA * 5 * 6), 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(this.nAA * 5 * 6), 3));
    this.fan = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.75 })); this.fan.frustumCulled = false; this.helix.add(this.fan);
    this.sl = new THREE.Group(); this.helix.add(this.sl); this.callout.material.opacity = 0.22;
  }
  fit() { super.fit(); this.dist = Math.max(this.dist, 19 / (Math.tan(THREE.MathUtils.degToRad(18)) * 2)); }
  // overview scale: even along the piece; a long intron gives its two ends, where the splice signals sit, more room
  setScale() {
    const P = this.P, n = Math.max(1, P.len), L = this.L; this.zones = null;
    const cut = !P.isEx && !P.whole && P.known; this.e5 = cut ? HEAD : E5; this.e3 = cut ? TAIL : E3; if (P.free) { this.e5 = this.e3 = 0; if (n > LONG) this.zones = [[0, 0], [0, 0], [n, L], [n, L]]; } else if (!P.isEx && (n > LONG || cut)) this.zones = [[0, 0], [this.e5, 0.1 * L], [n - this.e3, 0.85 * L], [n, L]]; // DNA without a gene has no ends of its own to enlarge
  }
  tx(o) {
    const n = Math.max(1, this.len), L = this.L, u = o + 0.5; if (!this.zones) return -L / 2 + u / n * L;
    const Z = this.zones; let i = this.P.free ? 1 : 0; while (!this.P.free && i < 2 && u > Z[i + 1][0]) i++; const [a, x] = Z[i], [b, y] = Z[i + 1]; return -L / 2 + x + (u - a) / (b - a) * (y - x);
  }
  ox(x) {
    const n = Math.max(1, this.len), L = this.L, v = x + L / 2; if (!this.zones) return v / L * n - 0.5;
    const Z = this.zones; let i = this.P.free ? 1 : 0; while (!this.P.free && i < 2 && v > Z[i + 1][1]) i++; const [a, p] = Z[i], [b, q] = Z[i + 1]; return a + (v - p) / (q - p) * (b - a) - 0.5;
  }
  range() { // where the magnifier's middle may go
    const P = this.P, lo = Math.max(P.dMin, -PAD), hi = Math.min(P.dMax, P.len + PAD), h = this.N / 2; return hi - lo <= this.N ? [(lo + hi) / 2, (lo + hi) / 2] : [lo + h, hi - h];
  }
  jump(o) { if (!this.P) return; this.moved = true; const [a, b] = this.range(); this.cT = cl(o + 0.5, a, b); this.over = 0; }
  // Scroll over the helix reads on base by base; over the overview (or with Shift) it slides along that at an even pace, never
  // slower than the helix; pushing on past an end steps to the next piece. In a short piece both are the same.
  panBy(d, fast = false) {
    if (!this.P || !d) return; this.moved = true; const [a, b] = this.range(), p = this.pointer, quick = fast || !this.zones || (p && this.onTrack(p.x, p.y)), x = quick ? this.ox(this.tx(this.cT - 0.5) + d * 0.09) + 0.5 - this.cT : 0, m = Math.max(Math.abs(x), Math.abs(d) * (this.zones ? 3 : 1.6)), to = this.cT + Math.sign(d) * m, now = performance.now();
    if ((d > 0 && this.cT >= b - 0.01) || (d < 0 && this.cT <= a + 0.01)) {
      if (now - this.overT > 700 || Math.sign(this.over) !== Math.sign(d)) this.over = 0; this.over += d; this.overT = now;
      if (Math.abs(this.over) > 9 && now - this.bornT > 700) { this.over = 0; this.onStep(d > 0 ? 1 : -1, true); }
      return;
    }
    this.over = 0; this.overT = now; this.cT = cl(to, a, b);
  }
  window() { const s = this.s == null ? Math.floor(this.cT - this.N / 2) : this.s; return [s, s + this.N]; }

  // keep: the same piece again with more data (its bases have arrived): leave the magnifier and the turn where they are
  show(P, { keep = false, at = null } = {}) {
    this.skyFoot = innerWidth <= 480 ? 4.2 : 2; this.barFoot = P.isEx && P.cd ? 3.75 : 1.0; this.barTall = P.isEx && P.cd ? 1.25 : 1.7;
    this.setAge(null, true); this.setElems(null); this.setImpact(null); this.tickOn = false; this.ticks.visible = false; this.P = P; this.len = Math.max(1, P.len); this.info = { clocks: P.clocks, islands: P.islands, an: null }; this.rna = false; this.seq = null; this.bm = null; this.setScale();
    this.layer.innerHTML = ''; this.deco.clear(); this.trk.traverse((m) => { if (m.geometry) m.geometry.dispose(); }); this.trk.clear(); this.fit(); this.clearSleeves(); this.lolli = []; this.islandLab = []; this.featLab = []; this.rule = [];
    const L = this.L, TY = this.TY, mk = (cls, html, tag = 'div') => { const el = document.createElement(tag); el.className = cls; el.innerHTML = html; this.layer.appendChild(el); return el; };
    const mat = (c, o = 1) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.35, emissive: c, emissiveIntensity: 0.32, transparent: o < 1, opacity: o });
    const box = (x0, x1, c, h, d, o) => { const m = new THREE.Mesh(new THREE.BoxGeometry(Math.max(0.03, x1 - x0), h, d), mat(c, o)); m.position.set((x0 + x1) / 2, TY, 0); this.trk.add(m); return m; };
    const rod = (x0, x1, c, r, o) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, Math.max(0.03, x1 - x0), 14), mat(c, o)); m.rotation.z = Math.PI / 2; m.position.set((x0 + x1) / 2, TY, 0); this.trk.add(m); return m; };
    const X = (o) => this.tx(o - 0.5); // left edge of base o
    if (P.isEx) {
      const e = P.ex[P.i], S = e.codingLen ? [[0, e.lead, 'u'], [e.lead, e.lead + e.codingLen, 'c'], [e.lead + e.codingLen, P.len, 'u']] : [[0, P.len, 'u']];
      S.forEach(([a, b, k]) => { if (b > a) box(X(a), X(b), KIND[k], k === 'c' ? 1.0 : 0.56, k === 'c' ? 0.7 : 0.5); });
      if (P.cd && P.len <= 700) for (let o = 0; o < P.len; o++) if (P.kind(o) === 'c' && (P.cd.from + o - P.cd.lead) % 3 === 0 && o > e.lead) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.02, 1.0, 0.02), new THREE.MeshBasicMaterial({ color: '#06362f' })); m.position.set(X(o), TY, 0.36); this.trk.add(m); }
    } else if (this.zones) {
      // the whole intron at one even scale, with a mark at round numbers of bases; only its two ends are drawn larger (paler here)
      const { e5, e3 } = this, cut = !P.whole && P.known, a = X(e5), b = X(P.len - e3), n = P.len, ring = (x, c, r, t) => { const m = new THREE.Mesh(new THREE.TorusGeometry(r, t, 10, 40), new THREE.MeshBasicMaterial({ color: c })); m.rotation.y = Math.PI / 2; m.position.set(x, TY, 0); this.trk.add(m); };
      if (P.free) rod(a, b, KIND.d, 0.2); else { rod(-L / 2, a, '#d9b8ff', 0.24); rod(b, L / 2, '#d9b8ff', 0.24); rod(a, b, KIND.i, cut ? 0.13 : 0.24, cut ? 0.75 : 1); ring(a, '#f1e6ff', 0.27, 0.035); ring(b, '#f1e6ff', 0.27, 0.035); }
      let st = 1; for (const k of [100, 200, 500, 1e3, 2e3, 5e3, 1e4, 2e4, 5e4, 1e5, 2e5, 5e5, 1e6]) { st = k; if (n / k <= 6) break; }
      for (let o = st; o < n - e3; o += st) { const x = X(o); if (x < a + 0.35 || x > b - 0.35) continue; ring(x, P.free ? '#cfe3ff' : '#cdb6f5', P.free ? 0.21 : 0.25, 0.022); this.rule.push({ el: mk('pmid tick', o >= 1e6 ? `${+(o / 1e6).toFixed(1)} Mb` : o >= 1000 ? `${+(o / 1000).toFixed(1)} kb` : `${o}`), x }); }
      if (!P.free) this.rule.push({ el: mk('pmid', innerWidth < 760 ? `${e5}` : `first ${e5} bases`), x: (a - L / 2) / 2, end: -1 }, { el: mk('pmid', innerWidth < 760 ? `${e3}` : `last ${e3} bases`), x: (b + L / 2) / 2, end: 1 });
      this.midLab = { el: mk('pmid', cut ? `${n.toLocaleString()} bases · letters loaded for both ends only` : `${n.toLocaleString()} bases${P.free ? '' : ' · both ends enlarged'}`), x: (a + b) / 2 };
    } else rod(-L / 2, L / 2, P.free ? KIND.d : KIND.i, P.free ? 0.2 : 0.24);
    if (!this.zones) this.midLab = null;
    // the neighbours: a stub on either side, and buttons to step there
    const stub = (dir) => {
      const q = P.p + dir, x = dir * (L / 2 + 0.12), x2 = dir * (L / 2 + 1.5), lo = Math.min(x, x2), hi = Math.max(x, x2), flank = P.free || q < 0 || q >= P.nP, F = P.free ? P.beside[dir < 0 ? 0 : 1] : null; if (P.free && !F) return { el: mk('pstep', ''), x: dir * (L / 2 + 0.8) }; // the chromosome ends here
      if (flank) rod(lo, hi, '#4d6fae', 0.2, 0.55); else if (q & 1) rod(lo, hi, KIND.i, 0.17, 0.6); else box(lo, hi, KIND.c, 0.8, 0.5, 0.45);
      const name = F ? F.name : q < 0 ? 'Promoter' : q >= P.nP ? 'Terminator' : pieceName(q), el = mk('pstep', dir < 0 ? `‹ ${name}` : `${name} ›`, 'button'); el.type = 'button'; el.title = `Go to ${name}`; el.onclick = () => this.onStep(dir); return { el, x: dir * (L / 2 + 0.8) };
    };
    this.stepL = stub(-1); this.stepR = stub(1);
    // bends on the overview: a V under the track for the strongest bend of each small stretch
    const nb = Math.round(L / (this.zones ? 0.5 : 0.27)), best = new Map(); for (const b of P.own) { const k = Math.round((this.tx(b.o) + L / 2) / L * nb), c = best.get(k); if (!c || b.deg > c.deg) best.set(k, b); }
    this.veeL = [...best.values()].map((b) => ({ p: new THREE.Vector3(this.tx(b.o), TY - (P.isEx ? 0.56 : 0.3), 0), deg: b.deg, len: b === P.top ? 0.95 : 0.62 }));
    // CpG islands and clock CpGs, drawn as in the promoter view
    P.islands.forEach(([o0, o1]) => { const x0 = X(o0), x1 = X(o1 + 1), w = Math.max(0.2, x1 - x0), sh = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.78, w, 40, 1, true), new THREE.MeshBasicMaterial({ color: '#ffb347', transparent: true, opacity: 0.15, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })); sh.rotation.z = Math.PI / 2; sh.position.set((x0 + x1) / 2, TY, 0); this.deco.add(sh); this.islandLab.push({ el: mk('cgilabel', 'CpG island'), x: (x0 + x1) / 2 }); });
    this.rule = this.rule.filter((r) => { const free = !this.islandLab.some((q) => Math.abs(q.x - r.x) < 1.9); if (!free) r.el.remove(); return free; });
    P.clocks.forEach((k) => { const g = new THREE.Group(); g.position.set(this.tx(k.o), TY, 0); const st = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.2, 6), new THREE.MeshBasicMaterial({ color: '#dfe9f7', transparent: true, opacity: 0.7 })); st.position.y = 1.05; g.add(st); const b = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), new THREE.MeshBasicMaterial({ color: k.up ? '#ffcf5a' : '#7dfcd6' })); b.position.y = 1.7; g.add(b); this.deco.add(g); this.lolli.push({ g, b, k }); });
    // landmarks with a name under the overview
    const pin = (f, html, c) => { const x = f.k === 'junc' ? X(f.o) : this.tx(f.o + (f.len ? (f.len - 1) / 2 : 0)), el = mk('rmark', `<i style="background:${c}"></i><span style="color:${c}">${html}</span>`); el.onclick = () => this.jump(f.at != null ? f.at : f.o + (f.len || 0) / 2); this.featLab.push({ el, x }); };
    P.feats.filter((f) => f.major).forEach((f) => pin(f, f.short || f.label, f.col));
    if (P.top) pin({ o: P.top.o, len: 0, k: 'bend' }, `Strongest bend · ${Math.round(P.top.deg)}°`, BEND);
    // letters, amino-acid names, junction names
    this.let1 = []; this.let2 = []; for (let i = 0; i < this.N; i++) { this.let1.push(mk('hbase', '')); this.let2.push(mk('hbase b2', '')); }
    this.aaLab = []; for (let i = 0; i < this.nAA; i++) this.aaLab.push(mk('aalab', '')); this.aaN = 0; this.hl = []; for (let i = 0; i < 7; i++) this.hl.push(mk('hmark', '')); this.hlN = 0;
    this.atomGo = mk('pstep atomgo', 'See the atoms ›', 'button'); this.atomGo.type = 'button'; this.atomGo.onclick = () => { let o = cl(Math.round(this.cT - 0.5), 0, this.len - 1); if (P.mut && P.mut.n) o = P.mut.o; else o = this.tfMid() ?? o; if (this.onBase) this.onBase(o); }; this._hb = -1; this.hoverB = null;
    this.title = mk('estate', ''); this.mutLab = mk('mutlab', ''); this.tip = mk('ktip', '');
    this.noseq = !P.known && !P.loading && P.len ? mk('gnote', 'The letters could not be loaded, so the helix is drawn without them. Its bends are the model’s predictions for the real sequence.') : null;
    if (!keep) {
      this.at = at; this.moved = false; this.c = this.cT = this.home(); this.m = null; if (at == null) { this.camBase.set(0, 3, this.dist + 8); this.turn.reset(true); } this.bornT = performance.now(); this.over = 0;
    } else { const [a, b] = this.range(); if (this.moved) this.cT = cl(this.cT, a, b); else this.c = this.cT = this.home(); this.m = null; }
    this.s = null;
  }
  // the same piece with one mutation made or undone: the letters before it stay exactly where they are on the screen
  swap(P, cut) {
    const s = this.s, m = this.m, up = this.upv; this.moved = true; this.show(P, { keep: true });
    if (m && s != null) { this.m = { ...m, p: P, b: Math.min(m.b, cut - 1) }; this.s = s; this.upv = up; this.refresh(s); } this.pop = 1;
  }
  setMut(M) { this.P.mut = M; if (this.s != null) this.refresh(this.s); }
  home() { const [a, b] = this.range(); if (typeof this.at === 'number') return cl(this.at + 0.5, a, b); return this.at === 'end' ? b : this.at === 'start' ? a : cl(this.N / 2 - 12, a, b); }
  screenCenter() { this.camera.updateMatrixWorld(); const [x, y] = px(new THREE.Vector3(0, this.HY + 0.6, 0), this.camera); return { x, y }; }
  onTrack(x, y) { return this.trackAt(x, y) >= 0; }
  trackAt(x, y, wide = false) { // base under the pointer on the overview, −1 beside it; wide: anywhere to its left or right too
    if (!this.P) return -1; this.ndc.set(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1); this.ray.setFromCamera(this.ndc, this.camera);
    const p = this._hp || (this._hp = new THREE.Vector3()); if (!this.ray.ray.intersectPlane(this._pl || (this._pl = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0)), p)) return -1;
    if (!wide && (p.y < this.TY - 1.15 || p.y > this.TY + 2.1 || Math.abs(p.x) > this.L / 2 + 0.05)) return -1; return cl(Math.round(this.ox(p.x)), 0, this.len - 1);
  }
  // the base pair of the magnified helix under the pointer, or null
  letterAt(x, y) {
    if (!this.P || this.s == null) return null; const M = this.helix.matrixWorld, v = this._lv || (this._lv = new THREE.Vector3()); let best = null, bd = 13;
    for (let i = 0; i < this.N; i++) { const o = this.s + i; if (!this.P.base(o) || o < 0 || o >= this.P.len) continue; const [a, b] = px(v.copy(this.slotP[i][0]).lerp(this.slotA[i], -0.45).applyMatrix4(M), this.camera), [c, d] = px(v.copy(this.slotP[i][1]).lerp(this.slotA[i], -0.45).applyMatrix4(M), this.camera), l = (c - a) ** 2 + (d - b) ** 2 || 1, t = cl(((x - a) * (c - a) + (y - b) * (d - b)) / l, 0, 1), q = Math.hypot(a + (c - a) * t - x, b + (d - b) * t - y); if (q < bd) { bd = q; best = o; } }
    return best;
  }
  screenOfBase(o) { const i = cl(o - (this.s ?? 0), 0, this.N - 1); this.camera.updateMatrixWorld(); const [x, y] = px((this._lv || (this._lv = new THREE.Vector3())).copy(this.slotA[i]).applyMatrix4(this.helix.matrixWorld), this.camera); return { x, y }; }
  scrub(x, y) { const o = this.trackAt(x, y, true); if (o >= 0) this.jump(o); } // the magnifier follows a finger or mouse dragged along the overview
  nearBend(o) { const w = Math.max(3, Math.abs(this.ox(this.tx(o) + 0.12) - o)); let b = null; for (const q of this.P.own) { if (q.o < o - w) continue; if (q.o > o + w) break; if (!b || q.deg > b.deg) b = q; } return b; }
  click(x, y) { if (this.age) { const k = this.beads.hit(x, y, this.camera); if (k >= 0) { this.jump(this.age.off[k]); if (this.onAge) this.onAge(k); return; } } const o = this.trackAt(x, y); if (o >= 0) { const b = this.nearBend(o), e = this.elAtO(o); this.jump(b ? b.o : o); if (e && this.onElem) this.onElem(e); return; } const k = this.letterAt(x, y); if (k != null && this.onBase) this.onBase(k); }

  clearSleeves() { this.sl.children.forEach((m) => { m.geometry.dispose(); m.material.dispose(); }); this.sl.clear(); this.hlN = 0; }
  refresh(s) {
    const P = this.P, N = this.N; this.bm = this.m = pathModel(P, s - 2, s + N + 2, this.m); super.bendWindow(s - this.m.a);
    const col = new THREE.Color(), kc = {}; for (const k in KIND) kc[k] = new THREE.Color(KIND[k]);
    // backbones: one colour per base
    this.bb.forEach((m) => { const g = m.geometry, n = g.attributes.position.count, rings = N * 8 + 1, per = n / rings, C = new Float32Array(n * 3); for (let j = 0; j < rings; j++) { const o = s + Math.round(-1 + j / (rings - 1) * (N + 5 / 6)), c = kc[P.kind(o)] || kc.x; for (let v = 0; v < per; v++) C.set([c.r, c.g, c.b], (j * per + v) * 3); } g.setAttribute('color', new THREE.BufferAttribute(C, 3)); });
    const m4 = new THREE.Matrix4(), clk = new Map(); P.clocks.forEach((k) => clk.set(k.o, k.up));
    for (let i = 0; i < N; i++) {
      const o = s + i, b = P.base(o), b2 = b ? COMP[b] || 'N' : null, out = o < P.dMin || o >= P.dMax;
      this.rungA.setColorAt(i, col.set(b ? BASE_COL[b] : out ? '#203550' : '#6f88a8')); this.rungB.setColorAt(i, col.set(b2 ? BASE_COL[b2] : out ? '#203550' : '#6f88a8'));
      const A = this.let1[i], B = this.let2[i]; A.textContent = b || ''; A.style.color = b ? BASE_COL[b] : ''; B.textContent = b2 || ''; B.style.color = b2 ? BASE_COL[b2] : '';
      if (!this.age && (clk.has(o) || clk.has(o - 1))) { const p = this.slotP[i][0].clone(), u = p.clone().sub(this.slotA[i]).normalize().multiplyScalar(0.42); m4.makeScale(1.35, 1.35, 1.35).setPosition(p.add(u)); this.meth.setColorAt(i, col.set(clk.get(o) ?? clk.get(o - 1) ? '#ffcf5a' : '#7dfcd6')); } else m4.makeScale(0, 0, 0);
      this.meth.setMatrixAt(i, m4);
    }
    [this.rungA, this.rungB, this.meth].forEach((im) => { im.instanceColor.needsUpdate = true; }); this.meth.instanceMatrix.needsUpdate = true;
    this.codons(s); this.sleeves(s); this.markMut(s);
  }
  axisAt(u, out = new THREE.Vector3()) { // helix axis at slot u, running straight on past the window's ends
    const A = this.slotA, n = A.length, i = cl(Math.floor(u), 0, n - 2); return out.copy(A[i]).addScaledVector(this._d || (this._d = new THREE.Vector3()), 0).lerpVectors(A[i], A[i + 1], u - i);
  }
  codons(s) {
    const P = this.P, N = this.N, pos = this.fan.geometry.attributes.position, colr = this.fan.geometry.attributes.color, m4 = new THREE.Matrix4(), c = new THREE.Color(); let n = 0, v = 0, prev = null; this.aaP = []; this.aaPop = [];
    const seg = (a, b, k) => { pos.setXYZ(v, a.x, a.y, a.z); colr.setXYZ(v++, k.r, k.g, k.b); pos.setXYZ(v, b.x, b.y, b.z); colr.setXYZ(v++, k.r, k.g, k.b); };
    if (P.cd && P.prot) {
      const by = new Map(); for (let i = 0; i < N; i++) { const o = s + i; if (o < 0 || o >= P.len || P.kind(o) !== 'c') continue; const k = P.codon(o); if (!by.has(k)) by.set(k, []); by.get(k).push(i); }
      for (const [k, S] of by) {
        const r = residue(P, k); if (!r || n >= this.nAA) continue; const first = S[0], last = S[S.length - 1];
        // a codon cut by the edge of the magnifier waits until it is in view; one cut by the junction is shown with the bases it has here
        const o0 = P.cd.lead + k * 3 - P.cd.from, whole = o0 >= P.cd.lead && o0 + 3 <= P.cd.lead + P.cd.len; if (whole ? S.length < 3 : S.length < Math.min(3, Math.min(o0 + 3, P.cd.lead + P.cd.len) - Math.max(o0, P.cd.lead))) continue;
        const chg = P.chg && P.chg.get(k), mid = this.axisAt((first + last) / 2), bead = mid.clone().add(new THREE.Vector3(0, 3.1, 0)), a = this.axisAt(first - 0.32), b = this.axisAt(last + 0.32); a.y += 2.35; b.y += 2.35; const m = a.clone().add(b).multiplyScalar(0.5); c.set(chg ? P.mut.col : r.col);
        seg(a, b, c); seg(a, a.clone().setY(a.y - 0.2), c); seg(b, b.clone().setY(b.y - 0.2), c); seg(m, bead, c); if (prev) seg(prev, bead, new THREE.Color('#56789c')); prev = bead;
        const z = (whole ? 1 : 0.72) * (chg && P.chg.size < 9 ? 1.32 : 1); m4.makeScale(z, z, z).setPosition(bead); this.aa.setMatrixAt(n, m4); this.aa.setColorAt(n, c.set(r.col)); if (chg) this.aaPop.push({ n, bead, z });
        const el = this.aaLab[n]; el.innerHTML = innerWidth < 760 ? r.c : `${k === 0 ? 'Start' : r.n}<small>${whole ? (r.c === '*' ? '' : k + 1) : 'split'}</small>${chg && chg !== 1 ? `<em>was ${chg}</em>` : ''}`; el.style.color = r.col; el.classList.toggle('chg', !!chg); this.aaP.push(bead); n++;
      }
    }
    this.aa.count = n; this.aaN = n; this.aa.instanceMatrix.needsUpdate = true; if (this.aa.instanceColor) this.aa.instanceColor.needsUpdate = true; this.fan.geometry.setDrawRange(0, v); pos.needsUpdate = colr.needsUpdate = true;
    this.aaLab.forEach((el, i) => { el.style.display = i < n ? '' : 'none'; });
  }
  // landmarks on the helix itself: a glass sleeve over the bases of each splice signal or codon of note, a ring at each junction
  sleeves(s) {
    this.clearSleeves(); const P = this.P, N = this.N, R = this.Rh; this.hlP = [];
    for (const f of P.feats) {
      if (f.k === 'junc') {
        const u = f.o - s - 0.5; if (u < -0.4 || u > N - 0.6) continue; const p = this.axisAt(u), d = this.axisAt(u + 0.5).sub(this.axisAt(u - 0.5)).normalize();
        const m = new THREE.Mesh(new THREE.TorusGeometry(R + 0.62, 0.035, 8, 72), new THREE.MeshBasicMaterial({ color: f.col, transparent: true, opacity: 0.95 })); m.position.copy(p); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), d); this.sl.add(m);
        if (f.label) this.hlP.push({ p: p.clone().add(new THREE.Vector3(f.side * 0.25, 2.55, 0)), f, side: f.side }); continue;
      }
      if (!f.sleeve) continue; const a = Math.max(-0.5, f.o - s - 0.5), b = Math.min(N - 0.5, f.o + f.len - s - 0.5); if (b - a < 0.6) continue;
      const pts = []; for (let k = 0; k <= 8; k++) pts.push(this.axisAt(a + (b - a) * k / 8));
      const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, R + 0.42, 36, false), glass(f.col)); this.sl.add(m);
      if (f.at != null && f.at >= s && f.at < s + N) { const q = this.slotP[f.at - s][0], z = new THREE.Mesh(new THREE.SphereGeometry(0.34, 20, 14), new THREE.MeshBasicMaterial({ color: f.col })); z.position.copy(q); this.sl.add(z); }
      if (!P.isEx || f.k === 'pas') this.hlP.push({ p: this.axisAt((a + b) / 2).add(new THREE.Vector3(0, 2.55, 0)), f, side: 0 });
    }
    this.hlP.length = Math.min(this.hlP.length, this.hl.length); this.hlN = this.hlP.length;
    this.hl.forEach((el, i) => { const q = this.hlP[i]; el.style.display = q ? '' : 'none'; if (q) { el.textContent = q.side < 0 ? `${q.f.label} ▸` : q.side > 0 ? `◂ ${q.f.label}` : q.f.label; el.style.color = q.f.col; el._w = 0; } });
  }
  // the changed letters: a coloured glass sleeve over them, or a ring where letters are missing
  markMut(s) {
    if (!this.mutLab) return; const P = this.P, N = this.N, M = P.mut; this.mutAt = null; this.mutLab.style.display = 'none'; this.mutMesh = null; const hot = new Set(); if (M) for (let k = 0; k < M.n; k++) hot.add(M.o + k);
    for (let i = 0; i < N; i++) { const on = hot.has(s + i); this.let1[i].classList.toggle('hot', on); this.let2[i].classList.toggle('hot', on); } if (!M) return;
    const a = Math.max(-0.5, M.o - s - 0.5), b = Math.min(N - 0.5, M.o + M.n - s - 0.5); if (M.n ? b - a < 0.6 : a < -0.4 || M.o - s > N - 0.4) return;
    let m; if (M.n) { const pts = []; for (let k = 0; k <= 8; k++) pts.push(this.axisAt(a + (b - a) * k / 8)); const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), Math.max(4, Math.round((b - a) * 6)), this.Rh + 0.5, 40, false), t = glass(M.col); t.fragmentShader = t.fragmentShader.replace('0.025 + 0.42', '0.10 + 0.75'); m = new THREE.Mesh(g, t); this.sl.add(m); }
    for (const u of M.n ? [a, b] : [M.o - s - 0.5]) { const d = this.axisAt(u + 0.5).sub(this.axisAt(u - 0.5)).normalize(), r = new THREE.Mesh(new THREE.TorusGeometry(this.Rh + 0.52, M.n ? 0.045 : 0.09, 10, 72), new THREE.MeshBasicMaterial({ color: M.col })); r.position.copy(this.axisAt(u)); r.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), d); this.sl.add(r); }
    this.mutMesh = m || null; this.mutAt = this.axisAt(M.n ? (a + b) / 2 : M.o - s - 0.5); this.mutLab.style.display = ''; this.mutLab.style.color = M.col; this.mutLab.innerHTML = M.label; this.mutLab._w = 0;
  }
  update(dt) {
    this.t += dt; const P = this.P; if (!P) return; if (this._panel !== this.panel) this.fit();
    const [vb, vl, vc] = this._v, cam = this.camera;
    this.camBase.lerp(vb.set(Math.sin(this.t * 0.22) * 1.2, 3.2, this.dist), 0.06); this.turn.update(dt); this.turn.apply(cam, this.camBase, vl.set(0, 1.0, 0), vc.set(0, 1.0, 0));
    this.c += (this.cT - this.c) * Math.min(1, dt * 7); if (Math.abs(this.cT - this.c) < 0.002) this.c = this.cT;
    const start = this.c - this.N / 2, s = Math.floor(start), frac = start - s;
    this.ease = Math.pow(0.012, dt); if (this.s == null) this.upv = null;
    if (s === this.s && this.roll) this.refresh(s);
    if (s !== this.s) { const first = this.s == null; this.s = s; this.refresh(s); if (this.onPos) this.onPos(first); }
    this.helix.position.x = -frac * this.dx; this.rotBase = Math.sin(this.t * 0.5) * 0.1; this.noRoll = !!P.isEx; this.stepTf(dt); this.helix.rotation.x = this.rotBase + this.tfRoll; this.helix.updateMatrixWorld(); this.tagTf();
    this.stepAge(P.isEx ? 0.45 : 0.24); this.stepElems(); this.stepImpact(); this.vees.lay(this.veeL, cam);
    // the magnifier on the overview
    const lim = this.L / 2 + 1.55, xa = cl(this.tx(this.c - this.N / 2 - 0.5), -lim, lim), xb = cl(this.tx(this.c + this.N / 2 - 0.5), -lim, lim), w = Math.max(0.2, xb - xa), xc = (xa + xb) / 2;
    this.lens.scale.x = this.lensEdge.scale.x = w; this.lens.position.x = this.lensEdge.position.x = xc;
    const top = P.cd || !P.isEx ? 3.9 : 2.2, hx = (this.N / 2) * this.dx, Q = this.callout.geometry.attributes.position; Q.setXYZ(0, xc - w / 2, this.TY - 0.63, 0); Q.setXYZ(1, -hx, this.HY + top, 0); Q.setXYZ(2, xc + w / 2, this.TY - 0.63, 0); Q.setXYZ(3, hx, this.HY + top, 0); Q.needsUpdate = true;
    this.lolli.forEach((l, j) => { l.g.position.y = this.TY + Math.sin(this.t * 1.6 + j) * 0.05; l.b.scale.setScalar(Math.abs(l.k.o - this.c) < this.N / 2 ? 1.45 : 1); });
    const V = this._q || (this._q = new THREE.Vector3()), put = (el, x, y, z, tf) => { const [a, b] = px(V.set(x, y, z), cam); el.style.transform = `translate(${a.toFixed(1)}px,${b.toFixed(1)}px) ${tf}`; return [a, b]; };
    // names over the overview, none on top of another: CpG islands from left to right as far as there is room, the length one row higher if there are islands
    const wide = (c) => c.w || (c.w = c.el.offsetWidth || 60), up = !this.age && this.rule.length ? 26 : 0; let end = -1e9; const [xl] = px(V.set(this.stepL.x, 0, 0), cam), [xr] = px(V.set(this.stepR.x, 0, 0), cam); let from = xl + wide(this.stepL) / 2 + 6, to = xr - wide(this.stepR) / 2 - 6;
    // where the magnifier's frame would cross a name on the line, the name of an end moves up over it and a mark in kb goes
    const [fa] = px(V.set(xc - w / 2, this.TY, 0), cam), [fb] = px(V.set(xc + w / 2, this.TY, 0), cam); if (!this.age) this.rule.forEach((c) => { const [x] = px(V.set(c.x, this.TY, 0), cam), h = wide(c) / 2; c.over = x + h > fa - 3 && x - h < fb + 3; if (c.over && c.end < 0) from = Math.max(from, x + h + 6); if (c.over && c.end > 0) to = Math.min(to, x - h - 6); });
    const iy = this.TY + (this.age ? this.beads.top(1.85) + (this.beads.Z ? 0 : 0.45) : 1.0), row = up ? Math.min(0, px(V.set(0, this.TY + 0.42, 0), cam)[1] - 15 - px(V.set(0, iy, 0), cam)[1]) : 0; // on small screens the names keep a row's distance from the marks in kb
    this.islandLab.slice().sort((a, b) => a.x - b.x).forEach((c) => { const [x] = put(c.el, c.x, iy, 0, `translate(-50%,-100%) translateY(${row.toFixed(1)}px)`), h = wide(c) / 2, on = x - h > Math.max(end, from) && x + h < to; if (on) end = x + h + 8; const v = on ? '' : 'hidden'; if (c.el.style.visibility !== v) c.el.style.visibility = v; });
    if (this.midLab) put(this.midLab.el, this.midLab.x, this.TY + (this.age ? this.beads.top(1.7) + 0.2 : 1.0), 0, `translate(-50%,-100%) translateY(${(row - (end > -1e8 ? 18 : 0)).toFixed(1)}px)`);
    { let last = -1e9; this.rule.slice().sort((a, b) => a.x - b.x).forEach((c) => { c.el.style.display = this.age ? 'none' : ''; if (this.age) return; const [x] = put(c.el, c.x, this.TY + 0.42, 0, `translate(-50%,-100%) translateY(${c.over && c.end ? -12 : 0}px)`), h = wide(c) / 2, on = x - h > last && !(c.over && !c.end); if (on) last = x + h + 5; const v = on ? '' : 'hidden'; if (c.el.style.visibility !== v) c.el.style.visibility = v; }); }
    const sy = this.TY + (this.age && this.age.mut ? 2.25 : this.age && this.beads.Z ? this.beads.top(0) + 0.75 : 0.8); for (const c of [this.stepL, this.stepR]) put(c.el, c.x, sy, 0, `translate(-50%,-100%) translateY(${-up}px)`);
    const rows = [], fl = this._fl = []; this.featLab.map((c) => { const [x, y] = px(V.set(c.x, this.TY - 1.35, 0), cam); if (!c.w) c.w = c.el.offsetWidth || 80; return { c, x, y }; }).sort((a, b) => a.x - b.x).forEach((q) => { let r = 0; while (rows[r] != null && rows[r] > q.x - q.c.w / 2 - 8) r++; rows[r] = q.x + q.c.w / 2; q.c.el.style.transform = `translate(${q.x.toFixed(1)}px,${(q.y + r * 16).toFixed(1)}px) translate(-50%,0)`; q.c.el.classList.toggle('stacked', r > 0); fl.push([q.x, q.y + r * 16, q.c.w]); });
    // letters ride outside each strand; those behind the axis fade
    const wp = this._w || (this._w = new THREE.Vector3()), cd = vb.copy(cam.position).sub(vc.set(0, this.HY, 0)); cd.x = 0; cd.normalize();
    const M = this.helix.matrixWorld;
    for (let i = 0; i < this.N; i++) for (const [k, arr] of [[0, this.let1], [1, this.let2]]) {
      const el = arr[i]; if (!el.textContent) { el.style.opacity = 0; continue; }
      const p = this.slotP[i][k], ax = this.slotA[i]; wp.set(ax.x + (p.x - ax.x) * 1.42, ax.y + (p.y - ax.y) * 1.42, ax.z + (p.z - ax.z) * 1.42).sub(ax); const z = wp.y * cd.y + wp.z * cd.z; wp.add(ax).applyMatrix4(M); const [x, y] = px(wp, cam);
      el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%) scale(${(0.78 + 0.32 * cl(z / 1.8, -1, 1)).toFixed(3)})`; el.style.opacity = (0.28 + 0.72 * cl((z + 1.8) / 3.6, 0, 1)).toFixed(2);
    }
    const ride = (el, p, tf) => { wp.copy(p).applyMatrix4(M); const [x, y] = px(wp, cam); el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) ${tf}`; return [x, y]; };
    for (let i = 0; i < this.aaN; i++) ride(this.aaLab[i], wp.copy(this.aaP[i]).setY(this.aaP[i].y + 0.62), 'translate(-50%,-100%)');
    const used = []; for (let i = 0; i < this.hlN; i++) { const q = this.hlP[i], el = this.hl[i]; if (!el._w) el._w = el.offsetWidth || 90; wp.copy(q.p).applyMatrix4(M); const [x, y] = px(wp, cam), l = q.side < 0 ? x - el._w : q.side > 0 ? x : x - el._w / 2; let r = 0; while (used.some((u) => u.r === r && l < u.b + 8 && l + el._w > u.a - 8)) r++; used.push({ r, a: l, b: l + el._w }); el.style.transform = `translate(${l.toFixed(1)}px,${(y - r * 16).toFixed(1)}px) translate(0,-100%)`; }
    // just swapped: the new letter and its amino acid settle in
    if (this.pop > 0 || this._popped) { this.pop = Math.max(0, (this.pop || 0) - dt / 0.9); const k = this.pop, w = 1 + 0.9 * k * Math.abs(Math.cos(k * 7)), m4 = this._pm || (this._pm = new THREE.Matrix4()); if (P.chg && P.chg.size < 9) { for (const q of this.aaPop) this.aa.setMatrixAt(q.n, m4.makeScale(q.z * w, q.z * w, q.z * w).setPosition(q.bead)); this.aa.instanceMatrix.needsUpdate = true; } this.layer.style.setProperty('--pop', (1 + 0.8 * k).toFixed(3)); this._popped = this.pop > 0; }
    // one line on what is under the magnifier
    const a = Math.max(0, s), b = Math.min(P.len, s + this.N), name = P.free ? '' : pieceName(P.p).toLowerCase(), near = P.own.reduce((m, q) => (Math.abs(q.o - this.c) < 14 && (!m || q.deg > m.deg) ? q : m), null);
    const here = P.feats.filter((f) => f.k !== 'junc' && f.o + f.len > s && f.o < s + this.N).map((f) => (f.short || f.label).toLowerCase().replace('poly(a)', 'poly(A)'));
    this.title.textContent = P.loading ? 'Loading the bases…' : (b <= a ? '' : P.free ? `${P.chr}:${P.pos(a).toLocaleString()}–${P.pos(b - 1).toLocaleString()}` : `Bases ${(a + 1).toLocaleString()}–${b.toLocaleString()} of ${name}`) + (near ? ` · a ${Math.round(near.deg)}° bend` : '') + (P.known && b > a && !P.base((a + b) >> 1) ? ' · letters not loaded here, see the card' : here.length ? ` · ${here.slice(0, 2).join(', ')}` : '');
    let low = 0; for (const q of this.slotA) low = Math.min(low, q.y * Math.cos(this.tfRoll) - q.z * Math.sin(this.tfRoll)); low -= this.tfRoom(); if (this.mutAt) { wp.copy(this.mutAt); wp.y = low - this.Rh - 0.75; wp.applyMatrix4(M); const [x, y] = px(wp, cam); if (!this.mutLab._w) this.mutLab._w = this.mutLab.offsetWidth || 120; this.mutLab.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,0)`; } this._ttl = put(this.title, 0, this.HY + low - this.Rh - (this.mutAt ? 1.95 : 1.15), 0, 'translate(-50%,0)')[1]; this.title.style.visibility = this.mutAt && (innerHeight < 660 || innerWidth < 760) ? 'hidden' : ''; if (this.noseq) put(this.noseq, 0, this.HY + low - this.Rh - (this.mutAt ? 2.75 : 2.2), 0, 'translate(-50%,0)');
    // pointing at the overview
    const p = this.pointer; this.hover = p ? this.trackAt(p.x, p.y) : -1; this.hoverB = p && this.hover < 0 && this.hoverAge < 0 ? this.letterAt(p.x, p.y) : null;
    { const i = this.hoverB != null ? this.hoverB - this.s : -1; if (i !== this._hb) { for (const j of [this._hb, i]) if (j >= 0 && j < this.N) { this.let1[j].classList.toggle('pt', j === i); this.let2[j].classList.toggle('pt', j === i); } this._hb = i; } }
    { const e = this.atomGo, on = P.known > 0 && !P.loading; e.style.display = on ? '' : 'none'; if (on) { if (!this.title._w || this.title._t !== this.title.textContent) { this.title._t = this.title.textContent; this.title._w = this.title.offsetWidth || 200; } const [tx, ty] = px(V.set(0, this.HY + low - this.Rh - (this.mutAt ? 1.95 : 1.15), 0), cam); e.style.transform = innerWidth < 760 ? `translate(${tx.toFixed(1)}px,${(ty + 26).toFixed(1)}px) translate(-50%,0)` : `translate(${(tx + this.title._w / 2 + 14).toFixed(1)}px,${(ty - 3).toFixed(1)}px)`; } }
    if (this.hoverAge >= 0 && p) { this.hover = 0; this.tip.style.display = 'block'; this.tip.innerHTML = this.age.tip(this.hoverAge); this.tip.style.transform = `translate(${Math.max(8, Math.min(p.x + 16, innerWidth - this.tip.offsetWidth - 8))}px,${p.y + 14}px)`; }
    else if (this.hover >= 0) {
      const o = this.hover, q = this.nearBend(o), ctx = P.base(o) ? P.text(Math.max(0, o - 4), Math.min(P.len, o + 5)) : '', f = P.feats.find((f) => f.k !== 'junc' && o >= f.o - 1 && o <= f.o + f.len), r = P.cd && P.prot ? residue(P, P.codon(o)) : null;
      this.tip.style.display = 'block'; this.tip.innerHTML = `<b>${P.free ? `${P.chr}:${P.pos(o).toLocaleString()}` : `Base ${(o + 1).toLocaleString()} of ${P.len.toLocaleString()}`}</b>${f ? `<span>${f.label}</span><br>` : r ? `<span>${r.n} ${P.codon(o) + 1}</span><br>` : ''}${this.elLine(o)}${this.impLine(o)}${q ? `<span>${Math.round(q.deg)}° bend at ${(P.free ? P.pos(q.o) : q.o + 1).toLocaleString()}</span><br>` : ''}<span>${ctx ? `<span class="mono">${ctx}</span> · ` : ''}click or drag to move the magnifier</span>`;
      const tw = this.tip.offsetWidth; this.tip.style.transform = `translate(${Math.max(8, Math.min(p.x + 16, innerWidth - (innerWidth > 760 ? this.panel || 0 : 0) - tw - 8))}px,${p.y + 14}px)`;
    } else if (p && this.hoverB != null) {
      const o = this.hoverB, b = P.base(o), h = `<b>${b}–${COMP[b]} · ${P.free ? P.pos(o).toLocaleString() : `base ${(o + 1).toLocaleString()}`}</b><span>click to see its atoms</span>`; this.tip.style.display = 'block'; if (this.tip.innerHTML !== h) this.tip.innerHTML = h; this.tip.style.transform = `translate(${p.x + 14}px,${p.y - 58}px)`;
    } else this.tip.style.display = 'none';
  }
}
