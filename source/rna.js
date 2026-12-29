// RNA being made (level 4, stem cell layer): one polymerase travels once from the transcription start to the end of the last exon,
// trailing the RNA it has copied so far. There the RNA is let go and drifts off, the polymerase runs on a little and is gone.
// It runs when a cell with RNA of this gene is chosen; it says that the gene is read there, not how much.
import * as THREE from 'three';
const CAP = 4, SEG = 34, M = 6, PEGS = 15, GOLD = 2.39996, V3 = () => new THREE.Vector3(), cl = THREE.MathUtils.clamp, UP = new THREE.Vector3(0, 1, 0);
export const RNA_COL = '#86e08f';
const SECS = 9; // one run along the part in view
export const strands = (x) => (!x || x.c === 0 ? 0 : 1);
export class Rna {
  constructor(parent) {
    this.g = new THREE.Group(); parent.add(this.g); this.g.visible = false; this.L = []; this.free = []; this.key = ""; this.id = 0; this.t = 0;
    const vn = CAP * (SEG + 1) * (M + 1), I = []; this.P = new Float32Array(vn * 3); this.N = new Float32Array(vn * 3);
    for (let s = 0; s < CAP; s++) for (let j = 0; j < SEG; j++) for (let m = 0; m < M; m++) { const a = (s * (SEG + 1) + j) * (M + 1) + m, b = a + M + 1; I.push(a, a + 1, b, b, a + 1, b + 1); }
    const geo = this.geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(this.P, 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('normal', new THREE.BufferAttribute(this.N, 3).setUsage(THREE.DynamicDrawUsage)); geo.setIndex(I); geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
    this.tube = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#35c75a', emissive: '#22b84a', emissiveIntensity: 0.62, roughness: 0.5 }));
    const pegG = new THREE.CylinderGeometry(0.035, 0.035, 1, 5); pegG.translate(0, 0.5, 0);
    this.peg = new THREE.InstancedMesh(pegG, new THREE.MeshStandardMaterial({ color: '#7fe593', emissive: '#4fcf6b', emissiveIntensity: 0.45, roughness: 0.5 }), CAP * PEGS);
    this.cap = new THREE.InstancedMesh(new THREE.SphereGeometry(0.2, 14, 10), new THREE.MeshStandardMaterial({ color: '#ffe28a', emissive: '#ffcf4d', emissiveIntensity: 0.55, roughness: 0.4 }), CAP);
    // the polymerase: a lumpy two-lobed clamp round the DNA
    const pg = new THREE.SphereGeometry(1, 40, 28), pp = pg.attributes.position, v = V3();
    for (let i = 0; i < pp.count; i++) { v.fromBufferAttribute(pp, i); const w = 1 + 0.1 * Math.sin(v.x * 5.1 + 1.2) * Math.cos(v.y * 4.3) + 0.08 * Math.sin(v.z * 6.7 + v.x * 3.1) + 0.035 * Math.sin(v.x * 13 + v.y * 9) * Math.sin(v.y * 12 - v.z * 11) - 0.2 * Math.exp(-26 * (v.y - 0.25) * (v.y - 0.25)) * (v.z > -0.2 ? 1 : 0.35); pp.setXYZ(i, v.x * w, v.y * w, v.z * w); } pg.computeVertexNormals();
    this.pol = new THREE.InstancedMesh(pg, new THREE.MeshStandardMaterial({ color: '#2b8f58', emissive: '#17693c', emissiveIntensity: 0.45, roughness: 0.6 }), CAP);
    [this.tube, this.peg, this.cap, this.pol].forEach((m) => { m.frustumCulled = false; this.g.add(m); }); this.tube.renderOrder = 1; this.pol.renderOrder = 2;
    this.still = (() => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } })();
  }
  // D = { n: 1 if RNA was found in the cell, key: gene and cell } or null = off. A new key starts a run; the same one never repeats it
  set(D) {
    this.D = D; this.on = !!D; this.g.visible = this.on; if (!D) { this.L = []; this.free = []; return; } if (D.key === this.key) return;
    this.key = D.key; this.free = []; this.L.forEach((q) => { q.out = true; }); if (D.n) this.L.push({ k: 0, i: this.id, ph: this.id++ * GOLD, side: 1, age: 0 });
  }
  // S: the gene scene (gives the axis and the mapping of the gene onto it); x0–x1: the part of the view that is transcribed
  update(dt, S, x0, x1, HALF) {
    if (!this.on || (!this.L.length && !this.free.length)) { this.g.visible = false; this.at = []; return; } this.g.visible = true;
    dt = this.dt = Math.min(dt, 0.1); this.t += this.still ? 0 : dt; const a = Math.max(x0, -HALF - 1), b = Math.min(x1, HALF + 1), W = Math.max(2, b - a), L = this.L, big = innerWidth < 700 ? 1.6 : 1.3;
    for (const q of L) {
      q.age += dt; if (q.t == null) q.t = S.inv(this.still ? (a + b) / 2 : a); q.x = S.xOf(q.t); q.k = q.out ? q.k - dt * (q.run ? 0.9 : 3.2) : Math.min(1, q.k + dt * 1.7);
      if (this.still) { if (q.age > 6) q.out = true; continue; } if (q.out && !q.run) continue;
      if (q.x < a - 0.5) q.x = a - 0.5; q.x += W / SECS * dt; q.t = S.inv(q.x); // zoomed in past it: it comes in from the edge
      if (!q.run && q.x >= x1) { q.run = 1; q.out = q.bare = true; this.free.push({ q: { ...q }, x: x1, f: S.frac(S.inv(x1)), a: 0 }); } // the end of the last exon: the RNA is let go
    }
    this.L = L.filter((q) => !(q.out && q.k <= 0) && q.x <= HALF + 1.4); this.draw(S, big);
  }
  angle(q) { return (q.side ? -0.75 : -2.3) + 0.4 * Math.sin(q.ph * 1.7); } // mostly below the DNA, to the front and the back in turn
  draw(S, big) {
    const { P, N } = this, m4 = this.m4 || (this.m4 = new THREE.Matrix4()), q4 = this.q4 || (this.q4 = new THREE.Quaternion()), s = this.s || (this.s = V3()), r = this.r || (this.r = V3()), T = this.T || (this.T = V3()), Nn = this.Nn || (this.Nn = V3()), B = this.B || (this.B = V3()), d = this.d || (this.d = V3()), e1 = this.e1 || (this.e1 = V3()), e2 = this.e2 || (this.e2 = V3()), c = this.c || (this.c = V3()), pv = this.pv || (this.pv = V3()), tg = this.tg || (this.tg = V3()), n1 = this.n1 || (this.n1 = V3()), n2 = this.n2 || (this.n2 = V3()), mb = this.mb || (this.mb = new THREE.Matrix4());
    let ns = 0, np = 0, nc = 0, nq = 0; const t = this.t; this.at = [];
    const frame = (x) => { S.B(x, 0, 0, r); T.copy(S.Tg(x)); Nn.copy(S.Ng(x)); B.crossVectors(T, Nn).normalize(); };
    const strand = (q, len, off, fade) => { // from the polymerase out to the free 5′ end
      if (ns >= CAP || len < 0.12) return; const an = this.angle(q);
      d.copy(Nn).multiplyScalar(Math.sin(an) * 0.95).addScaledVector(B, Math.cos(an)).addScaledVector(T, -0.5 + 0.18 * Math.sin(q.ph)).normalize();
      e1.crossVectors(d, T).normalize(); e2.crossVectors(d, e1); const root = S.Rh * 1.25; let o = ns * (SEG + 1) * (M + 1) * 3; const bend = 0.3 + 0.2 * Math.sin(q.ph * 2.3), w = 0.1 * big * fade;
      const pt = (u, out) => { const l = u * len, am = Math.min(1, l * 0.55), sw = am * (0.34 + 0.03 * len), y = 0.5 * Math.sin(l * 1.5 - t * 1.1 + q.ph) * sw * 1.6 + 0.16 * am * Math.cos(l * 5.6 + q.ph), z = 0.5 * Math.cos(l * 1.15 - t * 0.9 + q.ph * 1.3) * sw * 1.6 + 0.16 * am * Math.sin(l * 5.6 + q.ph); return out.copy(r).addScaledVector(d, root + l + off).addScaledVector(e1, y).addScaledVector(e2, z).addScaledVector(T, -bend * l * l * 0.06); };
      pt(0, pv); pt(1 / SEG, c); n1.copy(e1);
      for (let j = 0; j <= SEG; j++) {
        pt(j / SEG, c); tg.copy(c); if (j < SEG) { pt((j + 0.5) / SEG, n2); tg.subVectors(n2, c); } else tg.subVectors(c, pv); tg.normalize(); n1.addScaledVector(tg, -n1.dot(tg)).normalize(); n2.crossVectors(tg, n1);
        for (let k = 0; k <= M; k++, o += 3) { const a = k / M * Math.PI * 2, x = Math.cos(a), y = Math.sin(a), nx = n1.x * x + n2.x * y, ny = n1.y * x + n2.y * y, nz = n1.z * x + n2.z * y; P[o] = c.x + nx * w; P[o + 1] = c.y + ny * w; P[o + 2] = c.z + nz * w; N[o] = nx; N[o + 1] = ny; N[o + 2] = nz; }
        const every = Math.max(2, Math.round(SEG * 0.36 / len)); if (j && j < SEG && j % every === 0 && np < CAP * PEGS) { q4.setFromUnitVectors(UP, n2); this.peg.setMatrixAt(np++, m4.compose(c, q4, s.set(big * fade, 0.27 * big * fade, big * fade))); } pv.copy(c);
      }
      this.cap.setMatrixAt(nc++, m4.compose(c, q4.identity(), s.setScalar(big * fade))); ns++;
    };
    for (const q of this.L) {
      if (nq >= CAP || q.k <= 0) continue; frame(q.x); const k = q.k * q.k * (3 - 2 * q.k), len = q.bare ? 0 : (0.5 + 5 * S.frac(q.t)) * k;
      strand(q, len, 0, Math.min(1, k * 1.4));
      const an = this.angle(q); r.addScaledVector(Nn, Math.sin(an) * S.Rh * 0.82).addScaledVector(B, Math.cos(an) * S.Rh * 0.82); mb.makeBasis(T, Nn, B); q4.setFromRotationMatrix(mb); this.pol.setMatrixAt(nq++, m4.compose(r, q4, s.set(0.62 * k, 0.86 * k, 0.86 * k))); this.at.push(r.clone());
    }
    for (let i = this.free.length - 1; i >= 0; i--) { const f = this.free[i]; f.a += this.dt; if (f.a > 2.6) { this.free.splice(i, 1); continue; } frame(f.x); const u = f.a / 2.6; strand(f.q, (0.5 + 5 * f.f) * (1 - u ** 4), 5.5 * u * u, Math.max(0.5, 1 - 0.6 * u * u)); }
    this.geo.setDrawRange(0, ns * SEG * M * 6); for (const k of ['position', 'normal']) { const a = this.geo.attributes[k]; a.clearUpdateRanges(); a.addUpdateRange(0, ns * (SEG + 1) * (M + 1) * 3); a.needsUpdate = true; } this.tube.visible = ns > 0;
    [[this.peg, np], [this.cap, nc], [this.pol, nq]].forEach(([m, n]) => { m.count = n; m.instanceMatrix.needsUpdate = true; m.visible = n > 0; });
  }
  hit(x, y, cam) { if (!this.on) return false; const v = this.hv || (this.hv = V3()); return (this.at || []).some((p) => { v.copy(p).project(cam); return Math.hypot((v.x * 0.5 + 0.5) * innerWidth - x, (-v.y * 0.5 + 0.5) * innerHeight - y) < 15; }); }
}
