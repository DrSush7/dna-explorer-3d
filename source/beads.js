// CpG beads on stems, shared by the gene view, the parts, the exons and the pieces. Colour = share methylated (0–100%).
// Height = the same share, or, with A.zoom(), the change since the youngest age on a scale that fits the gene (a ruler beside the DNA shows it).
// A = { off: places in the scene's own coordinates (ascending), n, lev(k): 0–1 or −1, chg(k): change per decade, 0 = none,
//       zoom(): { r: points at full height, from: youngest age } or null, dif(k): change since that age in points }
import * as THREE from 'three';
import { methColor } from './region.js';
import { px } from './anatomy.js';
const MID = 0.5, AMP = 0.42, _a = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
export class Beads {
  constructor(parent, cap = 240) {
    this.cap = cap; this.g = new THREE.Group(); parent.add(this.g);
    this.ball = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 18, 12), new THREE.MeshStandardMaterial({ color: '#8f8f8f', roughness: 0.55, emissive: '#ffffff', emissiveIntensity: 0.62 }), cap); this.stem = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.03, 0.03, 1, 6), new THREE.MeshBasicMaterial({ color: '#cfe0f5', transparent: true, opacity: 0.55 }), cap);
    // the beads glow in their own colour, so the ramp reads the same from every side
    this.ball.material.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance *= vColor.rgb;'); };
    this.ball.setColorAt(0, new THREE.Color('#fff')); // the colour attribute has to exist before the shader is built
    // on the zoomed scale: where each pin stood at the youngest age, and a bold stretch from there to where it is now
    this.foot = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffffff' }), cap); this.run = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 8), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85 }), cap);
    this.tall = 2.6; const e = this.rule = document.createElement('div'); e.className = 'pinrule'; e.innerHTML = '<span></span><i></i><b></b><b></b><b></b>'; e.setAttribute('aria-hidden', 'true');
    [this.ball, this.stem, this.foot, this.run].forEach((m) => { m.frustumCulled = false; m.count = 0; this.g.add(m); }); this.set(null);
  }
  get Z() { const A = this.A; return A && !A.mut && A.zoom ? A.zoom() : null; }
  top(plain) { return this.Z ? this.tall * (MID + AMP) + 0.35 : plain; } // how high the pins may reach: labels stay above
  // the ruler: foot and direction of a pin at the edge of the view. any = does something change clearly in view
  ruler(layer, cam, p, u, minX = 76) {
    const Z = this.Z, e = this.rule; if (!Z) { e.style.display = 'none'; return; } if (e.parentNode !== layer) layer.appendChild(e); e.style.display = '';
    const at = (h) => px(_a.copy(p).addScaledVector(u, this.tall * h), cam), [x, y0] = at(MID), [, y1] = at(MID + AMP), [, y2] = at(MID - AMP), h = Math.abs(y2 - y1) / 2, any = this.pick.some((b) => this.A.chg(b.k)), key = `${Z.r}/${Z.from}/${any}`;
    if (this.ruleT !== key) { this.ruleT = key; const [a, i, t, m, b] = e.children; t.textContent = any ? `+${Z.r} points` : ''; b.textContent = any ? `−${Z.r}` : ''; m.textContent = any ? `age ${Z.from}` : ''; i.style.display = any ? '' : 'none'; a.textContent = !Z.r ? 'No CpG of this gene changes clearly here' : any ? '' : 'No clear change with age here'; }
    e.style.transform = `translate(${Math.max(minX, x).toFixed(1)}px,${y0.toFixed(1)}px)`; if (Math.abs((this.ruleH || 0) - h) > 0.3) { this.ruleH = h; e.style.setProperty('--h', `${h.toFixed(1)}px`); }
  }
  get big() { return innerWidth < 700 ? 1.9 : 1; } // a phone shows the same scene much smaller
  set(A) { this.A = A; this.pick = []; this.g.visible = !!A; this.ball.count = this.stem.count = this.foot.count = this.run.count = 0; if (!A) this.rule.style.display = 'none'; }
  // one bead per small stretch of the view: the site there that changes most (else the first), so nothing piles up
  choose(xOf, x0, x1, bin) { if (this.A && this.A.mut) { this.heap(xOf, x0, x1, bin); return; } if (this.A && this.A.seq) { this.mean(xOf, x0, x1, bin); return; } bin *= this.big;
    const A = this.A; this.pick = []; if (!A) return; const best = new Map();
    for (let k = 0; k < A.n; k++) { const x = xOf(A.off[k]); if (x == null || x < x0 || x > x1 || A.lev(k) < 0) continue; const b = Math.floor((x - x0) / bin), s = Math.abs(A.chg(k)) + (k === A.sel ? 1e3 : 0), q = best.get(b); if (!q || s > q.s) best.set(b, { k, x, s }); }
    this.pick = [...best.values()].slice(0, this.cap);
  }
  // every CpG by sequencing: one bead per small stretch, at the average of its CpGs (b.m of b.c)
  mean(xOf, x0, x1, bin) { bin *= this.big; const A = this.A, B = new Map(); for (let k = 0; k < A.n; k++) { const x = xOf(A.off[k]); if (x == null || x < x0 || x > x1) continue; const v = A.lev(k); if (v < 0) continue; const b = Math.floor((x - x0) / bin); let q = B.get(b); if (!q) B.set(b, q = { k, x, c: 0, m: 0, x0: 0 }); q.c++; q.m += v; q.x0 += x; if (k === A.sel) q.k = k; } this.pick = [...B.values()].slice(0, this.cap); this.pick.forEach((q) => { q.m /= q.c; q.x = q.x0 / q.c; }); }
  // mutations: one bead per small stretch, taller where more are known; its colour is the most frequent kind there
  heap(xOf, x0, x1, bin) { bin *= this.big;
    const A = this.A, B = new Map(); this.pick = []; for (let k = 0; k < A.n; k++) { const x = xOf(A.off[k]); if (x == null || x < x0 || x > x1) continue; const b = Math.floor((x - x0) / bin), s = (A.high ? A.imp(k) ?? -1 : A.rank(k)) + (k === A.sel ? 1e3 : 0); let q = B.get(b); if (!q) B.set(b, q = { k, x, s, c: 0, by: new Array(A.col.length).fill(0) }); q.c++; q.by[A.grp(k)]++; if (s > q.s) { q.s = s; q.k = k; q.x = x; } }
    this.pick = [...B.values()].slice(0, this.cap); this.most = Math.max(3, Math.log2(this.pick.reduce((m, q) => Math.max(m, q.c), 1))); this.pick.forEach((q) => { q.g = q.k === A.sel || A.high ? A.grp(q.k) : q.by.indexOf(Math.max(...q.by)); });
  }
  // place(x) → { p: foot of the stem, u: its direction }
  lay(place, len, t = 0, hot = -1) {
    const A = this.A; if (!A) return; const m = this.m || (this.m = new THREE.Matrix4()), q = this.q || (this.q = new THREE.Quaternion()), v = this.v || (this.v = new THREE.Vector3()), s = this.s || (this.s = new THREE.Vector3()), c = this.c || (this.c = new THREE.Color()), Z = this.Z; let n = 0, nz = 0;
    for (const b of this.pick) {
      const { p, u } = place(b.x, b.k), d = A.chg(b.k), sel = b.k === A.sel, lev = b.m ?? A.lev(b.k), L = Z ? this.tall * (MID + (d && Z.r ? AMP * Math.max(-1, Math.min(1, A.dif(b.k) / Z.r)) : 0)) : len * (A.mut ? (A.high ? 0.22 + 1.5 * Math.min(1, (A.imp(b.k) || 0) / 45) : A.tf ? 0.42 + 1.08 * Math.log2(b.c) / this.most : Math.min(1.5, 0.42 + 0.17 * Math.log2(b.c))) + (sel && !A.high ? 0.3 : 0) : 0.28 + 0.9 * lev), r = (A.mut ? 0.17 + Math.min(0.12, 0.022 * Math.log2(b.c)) : d ? 0.25 + Math.min(0.13, Math.abs(d) * 0.024) : Z ? 0.12 : 0.16) * (sel || b.k === hot ? 1.45 : 1) * (d && !A.mut ? 1 + 0.05 * Math.sin(t * 2.4 + b.k) : 1) * this.big;
      q.setFromUnitVectors(UP, u); v.copy(p).addScaledVector(u, L / 2); this.stem.setMatrixAt(n, m.compose(v, q, s.set(this.big, L, this.big))); v.copy(p).addScaledVector(u, L); b.at = (b.at || new THREE.Vector3()).copy(v); this.ball.setMatrixAt(n, m.compose(v, q, s.set(r, r, r))); if (A.mut) c.set(A.col[b.g]); else if (Z && !d) c.set('#8a9ab2'); else methColor(lev, c); c.setRGB(c.r ** 1.6, c.g ** 1.6, c.b ** 1.6); this.ball.setColorAt(n, c); n++; // (the film curve greys pale colours; this undoes it)
      if (Z && d) { const b0 = this.tall * MID, g = this.big, w = Math.max(0.002, Math.abs(L - b0)), k = 0.085 * g; v.copy(p).addScaledVector(u, b0); this.foot.setMatrixAt(nz, m.compose(v, q, s.set(k, k, k))); v.copy(p).addScaledVector(u, (b0 + L) / 2); this.run.setMatrixAt(nz++, m.compose(v, q, s.set(0.06 * g, w, 0.06 * g))); }
    }
    this.foot.count = this.run.count = nz; if (nz) this.foot.instanceMatrix.needsUpdate = this.run.instanceMatrix.needsUpdate = true;
    this.ball.count = this.stem.count = n; this.ball.instanceMatrix.needsUpdate = this.stem.instanceMatrix.needsUpdate = true; if (this.ball.instanceColor) this.ball.instanceColor.needsUpdate = true;
  }
  hit(x, y, cam, rad = 13) { let b = -1, bd = rad; const v = this.w || (this.w = new THREE.Vector3()); if (!this.A) return -1; for (const q of this.pick) { if (!q.at) continue; v.copy(q.at); this.g.localToWorld(v).project(cam); const d = Math.hypot((v.x * 0.5 + 0.5) * innerWidth - x, (-v.y * 0.5 + 0.5) * innerHeight - y); if (d < bd) { bd = d; b = q.k; } } return b; }
}
