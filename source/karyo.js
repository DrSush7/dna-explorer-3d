// Level 1 (karyotype) and level 2 (single chromosome) scenes.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { loadFibre, FibreView, FILL, seeds } from './fibre.js';
import { shapeOf, R0, UM, WIDE } from './chromshape.js';

const STAIN = {
  gneg: '#bcd6f2', gpos25: '#8fb4e2', gpos50: '#6592cf', gpos75: '#406db3', gpos100: '#244a8a',
  acen: '#ff7a95', gvar: '#9a8cff', stalk: '#b9c7e6',
};
const TELO = new THREE.Color('#ffc35a');
const stainCol = {}; for (const k in STAIN) stainCol[k] = new THREE.Color(STAIN[k]);

export const CHR_FACTS = {
  '1': 'The largest human chromosome, carrying about 8% of all our DNA.',
  '2': 'Formed by the fusion of two ancestral ape chromosomes — the remains of an extra centromere and inner telomeres can still be found.',
  '4': 'Home of HTT, the Huntington’s disease gene, near the tip of the short arm.',
  '6': 'Carries the HLA (MHC) region, the most variable stretch of the genome and central to immune recognition.',
  '7': 'Carries CFTR, the cystic fibrosis gene, on its long arm.',
  '9': 'Holds CDKN2A, one of the most frequently deleted tumour-suppressor loci in cancer, and the ABO blood-group gene.',
  '11': 'Carries the β-globin cluster (HBB) and the insulin gene (INS) on its short arm.',
  '13': 'An acrocentric chromosome: its short arm is a tiny stalk carrying ribosomal RNA genes. Home of BRCA2.',
  '14': 'Acrocentric; carries the antibody heavy-chain (IGH) locus near the end of its long arm.',
  '15': 'Acrocentric; imprinted region 15q11–q13 underlies Prader–Willi and Angelman syndromes.',
  '17': 'Gene-dense; carries TP53 and BRCA1.',
  '19': 'The most gene-dense chromosome, packed with zinc-finger transcription factor genes.',
  '21': 'The smallest chromosome. An extra copy (trisomy 21) causes Down syndrome.',
  '22': 'Acrocentric; the first human chromosome to be fully sequenced (1999).',
  'X': 'One copy in males, two in females (one silenced by XIST). Carries DMD, the largest human gene (~2.2 Mb).',
  'Y': 'Small and gene-poor; SRY on its short arm triggers male development.',
  'MT': 'A separate circular genome of 16,569 bp inside mitochondria: 13 protein genes, 22 tRNAs and 2 rRNAs, inherited from the mother.',
};

function bandAt(bands, bp) {
  let lo = 0, hi = bands.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (bands[m][0] <= bp) lo = m; else hi = m - 1; }
  return bands[lo];
}
export function bandName(ch, bp) { const b = ch.bands.length ? bandAt(ch.bands, bp) : null; return b ? `${ch.n}${b[2]}` : ''; }

function vnoise(a, b) { return Math.sin(a * 12.9898 + b * 78.233) * 0.5 + Math.sin(a * 3.1 + b * 1.7) * 0.5; }

// A chromatid as a tube along −y in its measured shape (chromshape.js), with banding colours; R: its radius. Where it meets its sister both are flat.
function chromatidGeo(ch, R, side, rings, segs) {
  const S = shapeOf(ch), H = S.h * R, pos = [], col = [], idx = [], c = new THREE.Color();
  for (let j = 0; j <= rings; j++) {
    const t = j / rings, y = H / 2 - t * H, d = Math.min(t, 1 - t) * S.h, r = S.r(t) * R, x = S.x(t) * R, bp = S.share(t) * ch.len;
    if (ch.bands.length) c.copy(stainCol[bandAt(ch.bands, bp)[3]] || stainCol.gneg); else c.copy(stainCol.gneg);
    if (d < 0.3) c.lerp(TELO, 1 - d / 0.3 * 0.4);
    for (let k = 0; k <= segs; k++) {
      const ph = (k % segs) / segs * Math.PI * 2, rr = r * (1 + 0.03 * vnoise(t * S.h * 2.1, ph * 2) * smooth(1, 2, d)), nx = Math.cos(ph), nz = Math.sin(ph);
      pos.push(Math.max(0, x + nx * rr) * side, y, nz * rr); col.push(c.r, c.g, c.b);
    }
  }
  for (let j = 0; j < rings; j++) for (let k = 0; k < segs; k++) { const a = j * (segs + 1) + k, b = a + segs + 1; if (side > 0) idx.push(a, a + 1, b, b, a + 1, b + 1); else idx.push(a, b, a + 1, b, b + 1, a + 1); } // counter-clockwise seen from outside, so the surface faces outward
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  const N = g.attributes.normal; for (let j = 0; j <= rings; j++) { const a = j * (segs + 1), b = a + segs, n = [0, 1, 2].map((m) => N.array[a * 3 + m] + N.array[b * 3 + m]), l = Math.hypot(...n) || 1; for (const q of [a, b]) N.setXYZ(q, n[0] / l, n[1] / l, n[2] / l); } // no seam where the ring closes
  return g;
}
function smooth(a, b, x) { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }

function chromMat() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.05 });
  m.userData.glow = { value: 0 };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uGlow = m.userData.glow;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGlow;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n if (!gl_FrontFacing) diffuseColor.rgb *= 0.28;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor.rgb * (0.03 + uGlow);');
  };
  return m;
}

function bgPoints(scene) {
  const n = 900, p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { p[i * 3] = (Math.random() - 0.5) * 220; p[i * 3 + 1] = (Math.random() - 0.5) * 140; p[i * 3 + 2] = -20 - Math.random() * 120; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: '#5fa8ff', size: 0.5, transparent: true, opacity: 0.35, depthWrite: false }));
  scene.add(pts); return pts;
}
function lights(scene) {
  scene.add(new THREE.HemisphereLight('#bfe0ff', '#06162c', 1.3));
  const d = new THREE.DirectionalLight('#ffffff', 2.0); d.position.set(5, 8, 10); scene.add(d);
  const r = new THREE.DirectionalLight('#4aa8ff', 1.2); r.position.set(-8, -4, -6); scene.add(r);
}

// overlay ticks for one chromosome, binned along its length (the strongest change in each bin, up and down apart)
function tickMesh(ov, c, len, bins, yOf, x0, lmax, h) {
  const U = new Float32Array(bins), D = new Float32Array(bins), G = ov.G; let n = 0;
  for (const gi of ov.up) if (G[gi][2] === c) { const k = Math.min(bins - 1, Math.floor((G[gi][3] + G[gi][4]) / 2 / len * bins)); U[k] = Math.max(U[k], ov.lfc[gi]); }
  for (const gi of ov.dn) if (G[gi][2] === c) { const k = Math.min(bins - 1, Math.floor((G[gi][3] + G[gi][4]) / 2 / len * bins)); D[k] = Math.max(D[k], -ov.lfc[gi]); }
  for (let k = 0; k < bins; k++) n += (U[k] > 0) + (D[k] > 0); if (!n) return null;
  const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ transparent: true, side: THREE.DoubleSide, toneMapped: false }), n), M = new THREE.Matrix4(), col = new THREE.Color(); let j = 0;
  for (let k = 0; k < bins; k++) for (const [A, s] of [[U, 1], [D, -1]]) { if (!A[k]) continue; const w = lmax * (0.3 + 0.7 * Math.min(1, A[k] / 4)); M.makeScale(w, h, 1); M.setPosition(s * (x0 + w / 2), yOf((k + 0.5) / bins), 0); m.setMatrixAt(j, M); m.setColorAt(j++, col.set(ov.cssOf(s * A[k]))); }
  m.frustumCulled = false; return m;
}

// ───────────────────────── Level 1: karyotype ─────────────────────────
// Candidate arrangements (chromosome indices per row). fit() picks whichever shows the chromosomes largest
// in the space left beside the info panel: 3 long rows on wide screens, 4–5 shorter rows on narrow ones.
const KARYO_LAYOUTS = [
  [[0, 1, 2, 3, 4, 5, 6, 7], [8, 9, 10, 11, 12, 13, 14, 15], [16, 17, 18, 19, 20, 21, 22, 23, 24]],
  [[0, 1, 2, 3, 4], [5, 6, 7, 8, 9, 10, 11], [12, 13, 14, 15, 16, 17], [18, 19, 20, 21, 22, 23, 24]],
  [[0, 1, 2], [3, 4, 5, 6], [7, 8, 9, 10, 11], [12, 13, 14, 15, 16, 17], [18, 19, 20, 21, 22, 23, 24]],
];
const KSCALE_H = 9.5,
  K_R = KSCALE_H / 2 / 10.69, // 10.69: length of chromosome 1 in widths of a chromatid
   K_SLOT = 4.6, K_ROWGAP = 3.1, K_HOVER = 1.34;

// one object of every material of the first view, to have its shaders compiled before the data are there
export function karyoSeed() {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(40, 1, 0.1, 500), g = new THREE.BufferGeometry(); scene.background = new THREE.Color('#03142a'); lights(scene); bgPoints(scene);
  for (const k of ['position', 'normal', 'color']) g.setAttribute(k, new THREE.Float32BufferAttribute(new Float32Array(9), 3)); g.setIndex([0, 1, 2]);
  scene.add(new THREE.Mesh(g, chromMat()), new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#ffb36b', emissive: '#ff8a3d', emissiveIntensity: 0.5, roughness: 0.4 }))); return { scene, camera };
}
export class KaryoScene {
  constructor(chroms, layer, onPick) {
    this.chroms = chroms; this.layer = layer; this.onPick = onPick;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#03142a');
    this.camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.1, 500);
    lights(this.scene); bgPoints(this.scene);
    this.items = []; this.hover = -1; this.t = 0; this.layoutIdx = -1;
    for (let c = 0; c < 25; c++) {
      const ch = chroms[c], grp = new THREE.Group();
      const mat = chromMat();
      if (c === 24) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.18, 12, 64), new THREE.MeshStandardMaterial({ color: '#ffb36b', emissive: '#ff8a3d', emissiveIntensity: 0.5, roughness: 0.4 }));
        ring.userData.c = c; grp.add(ring); mat.userData.ring = ring;
      } else {
        const S = shapeOf(ch), yOff = (S.vc - 0.5) * S.h * K_R; // put the centromere on the row line
        const homologs = (c === 22 || c === 23) ? [0] : [-0.5, 0.5];
        homologs.forEach((hxo) => [-1, 1].forEach((side) => {
          const m = new THREE.Mesh(chromatidGeo(ch, K_R, side, Math.round(30 + S.h * 5), 14), mat);
          m.position.set(hxo * 1.9, yOff, 0); m.userData.c = c; grp.add(m);
        }));
      }
      this.scene.add(grp);
      this.items.push({ c, grp, mat, phase: Math.random() * 6.28, home: new THREE.Vector3(), s: 1 });
    }
    this.camPos = new THREE.Vector3(0, 0, 44); this.camera.position.copy(this.camPos);
    this.ray = new THREE.Raycaster(); this.ndc = new THREE.Vector2(); this.pointer = null;
    this.labels = this.items.map((it) => {
      const el = document.createElement('div'); el.className = 'klabel';
      el.innerHTML = it.c === 24 ? 'mt' : chroms[it.c].n; layer.appendChild(el); return el;
    });
    this.tip = document.createElement('div'); this.tip.className = 'ktip'; layer.appendChild(this.tip);
    this.fit(true); this.camera.position.copy(this.camPos);
  }
  // patient overlay: a tick per changed stretch beside each chromosome, up to the right, down to the left, longer = larger change
  setOverlay(ov) {
    this.ov = ov && ov.on ? ov : null;
    this.items.forEach((it, i) => {
      if (it.tk) { this.scene.remove(it.tk); it.tk.traverse((o) => { if (o.isInstancedMesh) o.dispose(); }); it.tk = null; }
      const n = this.ov ? this.ov.perChr[it.c] : null; this.labels[i].innerHTML = (it.c === 24 ? 'mt' : this.chroms[it.c].n) + (n && n[0] + n[1] ? `<small><i class="u">▲${n[0]}</i> <i class="d">▼${n[1]}</i></small>` : '');
      if (!this.ov || it.c === 24) return; const ch = this.chroms[it.c], [up] = this.ext(it.c), S = shapeOf(ch), H = S.h * K_R;
      it.tk = tickMesh(this.ov, it.c, ch.len, Math.max(12, Math.round(H / 0.07)), (u) => up - S.v(u) * H, it.c === 22 || it.c === 23 ? 0.95 : 1.84, 0.46, 0.055); if (it.tk) this.scene.add(it.tk);
    });
  }
  // centromere-to-top / centromere-to-bottom extents in world units
  ext(c) {
    if (c === 24) return [1.3, 1.3];
    const S = shapeOf(this.chroms[c]), H = S.h * K_R; return [S.vc * H, (1 - S.vc) * H];
  }
  measure(rows) {
    let yTop = 0; const rowY = [];
    rows.forEach((row) => {
      const above = Math.max(...row.map((c) => this.ext(c)[0])), below = Math.max(...row.map((c) => this.ext(c)[1]));
      rowY.push(yTop - above); yTop -= above + below + K_ROWGAP;
    });
    const H = -yTop - K_ROWGAP + 1.4, W = Math.max(...rows.map((r) => r.length)) * K_SLOT;
    return { rowY, H, W };
  }
  placeLayout(i, snap) {
    const rows = KARYO_LAYOUTS[i], m = this.measure(rows);
    this.layoutIdx = i; this.gridH = m.H; this.gridW = m.W;
    rows.forEach((row, ri) => {
      const x0 = -((row.length - 1) * K_SLOT) / 2;
      row.forEach((c, k) => {
        const it = this.items[c];
        it.home.set(x0 + k * K_SLOT, m.rowY[ri] + m.H / 2 - 0.4, 0);
        if (snap) { it.grp.position.copy(it.home); if (it.base) it.base.copy(it.home); }
      });
    });
  }
  fit(snap) {
    const a = innerWidth / innerHeight;
    this.camera.aspect = a; this.camera.updateProjectionMatrix();
    const th = Math.tan(THREE.MathUtils.degToRad(20)) * 2;
    const freeW = (innerWidth - (this.panel ? 420 : 0) - (this.left || 0)) / innerWidth, freeH = (innerHeight - 190) / innerHeight;
    const zFor = (m) => Math.max((m.H + 3.2) / (th * freeH), (m.W + 3.4) / (th * a * freeW));
    let best = 0, bz = Infinity;
    KARYO_LAYOUTS.forEach((rows, i) => { const z = zFor(this.measure(rows)); if (z < bz - 0.01) { bz = z; best = i; } });
    if (best !== this.layoutIdx) this.placeLayout(best, snap || this.layoutIdx < 0);
    this.camPos.z = bz;
    this._panel = this.panel; this._left = this.left;
  }
  // screen position (CSS px) of a chromosome's middle, and its on-screen height — used by zoom transitions
  screenOf(c) {
    const it = this.items[c]; if (!it) return null;
    const [up, dn] = this.ext(c), v = new THREE.Vector3();
    it.grp.updateMatrixWorld();
    v.set(0, (up - dn) / 2, 0).applyMatrix4(it.grp.matrixWorld).project(this.camera);
    const top = new THREE.Vector3(0, up, 0).applyMatrix4(it.grp.matrixWorld).project(this.camera);
    const bot = new THREE.Vector3(0, -dn, 0).applyMatrix4(it.grp.matrixWorld).project(this.camera);
    return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight, h: Math.abs(top.y - bot.y) * 0.5 * innerHeight };
  }
  setPointer(x, y) { this.pointer = x == null ? null : { x, y }; }
  pickAt(x, y) {
    this.ndc.set(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.camera);
    const objs = []; this.items.forEach((it) => it.grp.children.forEach((m) => objs.push(m)));
    const h = this.ray.intersectObjects(objs, false)[0];
    if (h) return h.object.userData.c;
    // generous hit area: nearest chromosome centre on screen within 60 px
    let best = -1, bd = 60;
    this.items.forEach((it) => { const o = this.screenOf(it.c); const d = Math.hypot(o.x - x, Math.max(0, Math.abs(o.y - y) - o.h / 2)); if (d < bd) { bd = d; best = it.c; } });
    return best;
  }
  click(x, y) { const c = this.pickAt(x, y); if (c >= 0) this.onPick(c); }
  update(dt, counts) {
    this.t += dt;
    if (this._panel !== this.panel || this._left !== this.left) this.fit();
    const p = this.pointer;
    this.camera.position.lerp(new THREE.Vector3(this.camPos.x + (p ? (p.x / innerWidth - 0.5) * 3 : 0), this.camPos.y + (p ? -(p.y / innerHeight - 0.5) * 2 : 0) + Math.sin(this.t * 0.3) * 0.5, this.camPos.z), 0.04);
    this.camera.lookAt(0, 0, 0);
    this.hover = p ? this.pickAt(p.x, p.y) : -1;
    const v = new THREE.Vector3();
    const k = 1 - Math.pow(0.0005, dt), kz = 1 - Math.pow(0.002, dt);
    this.items.forEach((it, i) => {
      const hot = it.c === this.hover || it.c === this.picked;
      it.spin = (it.spin || 0) + (hot ? dt * 1.2 : 0);
      if (!hot) { const tgt = Math.round(it.spin / (Math.PI * 2)) * Math.PI * 2; it.spin += (tgt - it.spin) * k; }
      it.grp.rotation.y = Math.sin(this.t * 0.6 + it.phase) * 0.45 + it.spin;
      if (!it.base) it.base = it.grp.position.clone();
      it.base.x += (it.home.x - it.base.x) * kz; it.base.y += (it.home.y - it.base.y) * kz;
      it.base.z += ((hot ? 2.6 : 0) - it.base.z) * k;
      // hovered chromosome swells up (about its middle, so it grows evenly up and down)
      it.s += ((hot ? K_HOVER : 1) - it.s) * k;
      const [up, dn] = this.ext(it.c), mid = (up - dn) / 2;
      it.grp.scale.setScalar(it.s);
      it.grp.position.set(it.base.x, it.base.y - mid * (it.s - 1), it.base.z);
      it.grp.updateMatrixWorld(); if (it.tk) { it.tk.position.copy(it.grp.position); it.tk.scale.setScalar(it.s); }
      it.mat.userData.glow.value += ((hot ? 0.55 : 0) - it.mat.userData.glow.value) * k;
      if (it.mat.userData.ring) it.mat.userData.ring.rotation.x = this.t * 0.8;
      v.set(0, -dn - (it.c === 24 ? 0.1 : 0.6), 0).applyMatrix4(it.grp.matrixWorld).project(this.camera);
      const el = this.labels[i];
      el.style.transform = `translate(${((v.x * 0.5 + 0.5) * innerWidth).toFixed(1)}px,${((-v.y * 0.5 + 0.5) * innerHeight).toFixed(1)}px) translate(-50%,0)`;
      el.classList.toggle('hot', hot);
    });
    if (this.hover >= 0 && p) {
      const ch = this.chroms[this.hover];
      this.tip.style.display = 'block';
      this.tip.style.transform = `translate(${p.x + 18}px,${p.y + 12}px)`;
      this.tip.innerHTML = this.hover === 24
        ? `<b>Mitochondrial DNA</b><span>16.6 kb · circular · ${counts[24]} genes</span>`
        : `<b>Chromosome ${ch.n}</b><span>${(ch.len / 1e6).toFixed(1)} Mb · ${counts[this.hover].toLocaleString()} genes · click to open</span>${this.ov ? `<span class="ovt"><i class="u">▲ ${this.ov.perChr[this.hover][0]} up</i> <i class="d">▼ ${this.ov.perChr[this.hover][1]} down</i></span>` : ''}`;
    } else this.tip.style.display = 'none';
  }
}

// ───────────────────────── Level 2: one chromosome ─────────────────────────
// Drag turns the chromosome freely (with a little inertia); the wheel zooms toward the cursor. Zooming in
// reveals the architecture: cytoband names first, then gene names placed along the chromatids.
export const STAIN_INFO = {
  gneg: 'Light G-band — GC-rich, gene-dense, replicates early',
  gpos25: 'Dark G-band (25%) — AT-richer, fewer genes, replicates later',
  gpos50: 'Dark G-band (50%) — AT-rich, fewer genes, replicates late',
  gpos75: 'Dark G-band (75%) — AT-rich, gene-poor, replicates late',
  gpos100: 'Darkest G-band — AT-rich, gene-poor, replicates late',
  acen: 'Centromere — where sister chromatids are held together and spindle fibres attach',
  gvar: 'Variable heterochromatin — packed repeats whose size differs between people',
  stalk: 'Stalk — repeats including ribosomal-RNA genes',
};
export { bandAt };
const FAR = 45; // the view was tuned on a chromosome seen from this distance; `mag` is how much closer than that one is now, whatever the chromosome's length
const STEPS = [10, 5, 2, 1, 0.5, 0.2, 0.1, 0.05, 0.02];
export class ChromScene {
  // height ↔ place on the chromosome: thin places hold less DNA (chromshape.js); bands, names, genes and the thread all follow this
  yOf(bp) { return this.H / 2 - (this.S ? this.S.v(bp / this.chroms[this.c].len) : bp / this.chroms[this.c].len) * this.H; }
  bpOf(y) { const v = THREE.MathUtils.clamp((this.H / 2 - y) / this.H, 0, 1); return (this.S ? this.S.share(v) : v) * this.chroms[this.c].len; }
  // half the width of the pair at a height
  halfAt(y) { const v = (this.H / 2 - y) / this.H; return (this.S.x(v) + this.S.r(v)) * this.R; }
  get mag() { return this.zoom * FAR / this.camDist; }
  get zmax() { return Math.max(1.6, 9 * this.camDist / FAR); }
  constructor(chroms, layer) {
    this.chroms = chroms; this.layer = layer;
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color('#03142a');
    this.camera = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, 0.1, 500);
    lights(this.scene); bgPoints(this.scene);
    this.group = new THREE.Group(); this.scene.add(this.group);   // user orientation
    this.body = new THREE.Group(); this.group.add(this.body);       // chromatid meshes
    this.mat = chromMat();
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.06, 8, 80), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.ring.rotation.x = Math.PI / 2; this.group.add(this.ring); this.ring.visible = false;
    this.t = 0; this.pointer = null; this.hoverBp = -1;
    this.q = new THREE.Quaternion(); this.spinRate = 0.35; this.inertia = { x: 0, y: 0 }; this.dragging = false; this.lastInteract = -10;
    this.zoom = 1; this.zoomT = 1; this.focus = new THREE.Vector3(); this.focusT = new THREE.Vector3();
    this.ray = new THREE.Raycaster(); this.ndc = new THREE.Vector2();
    this.notes = ['Telomere', 'Short arm (p)', 'Centromere', 'Long arm (q)', 'Telomere ', 'Sister chromatids'].map((t) => {
      const el = document.createElement('div'); el.className = 'cnote'; const tip = t[0] === 'T'; el.innerHTML = `<span>${tip ? 'Telomere ›' : t}</span><i></i>`; if (tip) { el.classList.add('tiplink'); el.onclick = () => this.onTip && this.onTip(t === 'Telomere' ? 'p' : 'q'); } layer.appendChild(el); return el;
    });
    const pool = (n, cls) => Array.from({ length: n }, () => { const el = document.createElement('div'); el.className = cls; el.style.display = 'none'; layer.appendChild(el); return el; });
    this.bandEls = pool(48, 'cband'); this.geneEls = pool(36, 'cgene');
    this.geneEls.forEach((el) => {
      el.onclick = () => { if (this.onGene && el._g) this.onGene(el._g.gi); };
      el.onmouseenter = () => { if (el._g) { this.labelHover = { kind: 'gene', g: el._g }; this.labelHoverEl = el; } };
      el.onmouseleave = () => { if (this.labelHoverEl === el) { this.labelHover = this.labelHoverEl = null; } };
    });
    this.bandEls.forEach((el) => {
      el.onclick = () => { if (el._b) this.zoomToBand(el._b); };
      el.onmouseenter = () => { if (el._b) { this.labelHover = { kind: 'band', b: el._b }; this.labelHoverEl = el; } };
      el.onmouseleave = () => { if (this.labelHoverEl === el) { this.labelHover = this.labelHoverEl = null; } };
    });
    // a glowing sleeve that marks a whole band when its label is hovered
    this.bandSleeve = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 48, 1, true), new THREE.MeshBasicMaterial({ color: '#bfe8ff', transparent: true, opacity: 0.16, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.bandEdges = [0, 1].map(() => { const r = new THREE.Mesh(new THREE.TorusGeometry(1, 0.05, 8, 80), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })); r.rotation.x = Math.PI / 2; this.group.add(r); r.visible = false; return r; });
    this.group.add(this.bandSleeve); this.bandSleeve.visible = false;
    this.hl = document.createElement('div'); this.hl.className = 'chover'; layer.appendChild(this.hl);
    // small zoom controls (also the only zoom on touch screens)
    this.ctl = document.createElement('div'); this.ctl.className = 'zctl';
    this.ctl.innerHTML = '<button data-z="in" title="Zoom in">+</button><button data-z="out" title="Zoom out">−</button><button data-z="reset" title="Reset view">⟲</button><span class="zlev"></span><span class="sbar" title="Size in a dividing cell"><i></i><b></b></span>';
    this.ctl.querySelectorAll('button').forEach((b) => b.onclick = () => { const z = b.dataset.z; if (z === 'reset') this.reset(); else this.zoomBy(z === 'in' ? -420 : 420, null, null); });
    layer.appendChild(this.ctl); this.zlev = this.ctl.querySelector('.zlev'); this.sbar = this.ctl.querySelector('.sbar');
    // ── cut-away: past ~4× a window opens in the chromatid wall, showing the DNA packed inside ──
    this.cutOn = true; this.cutA = 0;
    this.cut = new THREE.Group(); this.group.add(this.cut); this.cut.visible = false; this.scene.add(seeds());
    this.shellPlanes = [new THREE.Plane(), new THREE.Plane(), new THREE.Plane()];
    this.slabPlanes = [new THREE.Plane(), new THREE.Plane()];
    this.mat.side = THREE.DoubleSide; this.mat.clipIntersection = true; this.mat.clippingPlanes = this.shellPlanes;
    this.setNoCut();
    const cbtn = document.createElement('button'); cbtn.dataset.z = 'cut'; cbtn.title = 'Cut-away of the chromatid when zoomed in (on/off)'; cbtn.textContent = '✂'; cbtn.className = 'on';
    cbtn.onclick = () => { this.cutOn = !this.cutOn; cbtn.classList.toggle('on', this.cutOn); }; this.cbtn = cbtn;
    this.ctl.insertBefore(cbtn, this.zlev);
    const lab = (t) => { const el = document.createElement('div'); el.className = 'cutlab'; el.innerHTML = `<i></i><span>${t}</span>`; el.style.display = 'none'; layer.appendChild(el); return el; };
    this.cutLabs = { scaf: lab('Protein scaffold — condensin, deep inside'), loop: lab('Chromatin loops'), nuc: lab('Nucleosomes — DNA wound on histones') };
    this.cutCap = document.createElement('div'); this.cutCap.className = 'cutcap'; this.cutCap.style.display = 'none'; layer.appendChild(this.cutCap);
    // the caption can be closed; that choice is remembered, and the i button brings it back
    try { this.capHidden = localStorage.getItem('gse.loopNoteHidden') === '1'; } catch (e) { this.capHidden = false; }
    const ibtn = document.createElement('button'); ibtn.dataset.z = 'info'; ibtn.title = 'About the cut-away'; ibtn.textContent = 'i'; ibtn.style.display = 'none';
    ibtn.onclick = () => this.setCapHidden(false);
    this.ctl.insertBefore(ibtn, this.zlev); this.infoBtn = ibtn;
    this.seg = document.createElement('div'); this.seg.className = 'segctl'; this.seg.setAttribute('role', 'group'); this.seg.setAttribute('aria-label', 'What to show of the chromosome'); this.seg.innerHTML = '<button type="button" data-v="skin" aria-pressed="false">Surface</button><button type="button" data-v="dna" class="on" aria-pressed="true">DNA inside</button>'; this.segb = [...this.seg.children]; this.segb.forEach((b) => (b.onclick = () => this.setInside(b.dataset.v === 'dna'))); this.ctl.append(this.seg);
    this.inside = true; this.dnaA = 0; this.fib = null; this.thr = null; this.genes = []; this.shown = []; this.pickedBp = -1;
  }
  setCapHidden(v) { this.capHidden = v; try { localStorage.setItem('gse.loopNoteHidden', v ? '1' : '0'); } catch (e) { /* not remembered */ } }
  // clipping planes that clip nothing (shell: an empty slab; interior hidden anyway)
  setNoCut() {
    this.shellPlanes[1].set(new THREE.Vector3(0, 1, 0), 1e4); this.shellPlanes[2].set(new THREE.Vector3(0, -1, 0), 1e4);
    this.shellPlanes[0].set(new THREE.Vector3(0, 0, 1), 1e4);
  }
  // the threads of this chromosome, asked for as soon as it is opened
  askThread() {
    const c = this.c; if (this.isMT || (this.thr && this.thr.c === c)) return; this.fibErr = false;
    loadFibre(c, this.chroms[c].len).then((T) => { if (this.c === c) this.thr = { c, T }; }, (e) => { console.warn(e); if (this.c === c) this.fibErr = true; });
  }
  // the DNA of both chromatids (fibre.js), built once per chromosome when its threads are here, and the scaffold: it lies deep inside and only shines through
  buildLoops() {
    if (this.isMT || this.fib) return; if (!this.thr || this.thr.c !== this.c) return; const ch = this.chroms[this.c], { H, R, S } = this;
    // the stain of each band, greyer: colour is for what has a name
    const cols = {}; for (const k in stainCol) { const c = stainCol[k].clone(), g = new THREE.Color().setScalar(0.3 * c.r + 0.59 * c.g + 0.11 * c.b); c.lerp(g, 0.45).multiplyScalar(0.33).addScalar(0.03); cols[k] = [c.r, c.g, c.b].map((v) => Math.sqrt(v) * 255); }
    const stain = ch.bands.map((b) => [b[1], cols[b[3]] || cols.gneg]); stain.push([ch.len + 1e4, stain.length ? stain[stain.length - 1][1] : cols.gneg]);
    const F = this.fib = new FibreView({ threads: this.thr.T, H, stain, R, axis: (k, t) => ({ x: (k ? 1 : -1) * S.x(t) * R, r: S.r(t) * R }) }); this.cut.add(F.group); // the scaffold lies deep inside and only shines through
    this.buildGenes();
  }
  buildGenes() {
    if (!this.fib) return; const F = this.fib, L = F.T[0].len; F.paint(this.genes, !!this.ov);
    // points along every gene, at most 60 kb apart: the one nearest the viewer carries its name
    const pts = [], own = [], face = [], o = [0, 0, 0]; this.genes.forEach((g, i) => { const n = Math.max(1, Math.min(24, Math.ceil(g.len / 60e3))); g.p0 = own.length; F.T.forEach((T, c) => { for (let k = 0; k < n; k++) { T.point(Math.min(L, Math.max(0, g.bp - g.len / 2 + g.len * (k + 0.5) / n)), o); const [ax, r] = F.axis(c, o[1]); pts.push(o[0], o[1], o[2]); face.push(ax, (o[0] - ax) / r, o[2] / r); own.push(i); } }); g.pn = own.length - g.p0; }); this.pk = { pts: new Float32Array(pts), own, face: new Float32Array(face) }; this.shown = [];
  }
  dropLoops() { if (this.fib) this.fib.dispose(); this.cut.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); this.cut.clear(); this.fib = null; this.pk = null; this.shown = []; this.nucAt = null; }
  setMark(q) { this.mark = q || null; }
  // what shines this frame: the gene that is pointed at, here or by its name (the rest steps back a little), and in gold the place that was searched for
  drawThread(dt) {
    const F = this.fib; if (!F || !this.cut.visible) return; const L = [], hot = this.hoverGi, W = new THREE.Color('#ffffff');
    if (hot >= 0) { const g = this.geneOf(hot); if (g) L.push({ key: hot, g, color: new THREE.Color(g.color).lerp(W, 0.45), glow: 0.38, x: 0.55 }); }
    if (this.mark) { const q = this.mark; L.push({ key: 'mark', g: { bp: (q.a + q.b) / 2, len: q.b - q.a }, min: 24, color: '#ffb02e', k: 0.8, glow: 0.1, x: 0.55 }); } F.light(L);
    const R = this.R, ch = this.chroms[this.c], len = ch.len, px = innerHeight * (this.renderer ? this.renderer.getPixelRatio() : 1) / 2 * this.camera.projectionMatrix.elements[5], all = this.inside || this.dnaA > 0.02;
    const up = Math.max(0.3, Math.abs(new THREE.Vector3(0, 1, 0).applyQuaternion(this.q).y)), half = all ? (this.zoom < 1.3 ? 1e3 : Math.tan(THREE.MathUtils.degToRad(19)) * (this.camDist / this.zoom + R * 2) * 1.06 / up + R * 2 * Math.sqrt(1 - Math.min(1, up * up)) + 0.4) : this.cutH + 0.75, yc = all ? this.group.worldToLocal(this.focus.clone()).y : this.cutY;
    F.frame(dt, { bp0: half > 99 ? 0 : this.bpOf(yc + half), bp1: half > 99 ? len : this.bpOf(yc - half), dim: hot >= 0 ? 1 : 0, scaf: !all, links: this.mag > (all ? 8.4 : 7), eye: this.group.worldToLocal(this.camera.position.clone()), body: [R * 0.84, R, this.H / 2, this.yOf((ch.cen[0] + ch.cen[1]) / 2)], y: all ? 0 : this.cutY, h: all ? 1e4 : this.cutH, beads: this.beadA || 0, px, wide: 2 * F.r * px / (this.camDist / this.zoom) / (this.renderer ? this.renderer.getPixelRatio() : 1) });
  }
  geneOf(gi) { return (this.byGi || (this.byGi = new Map(this.genes.map((g) => [g.gi, g])))).get(gi); }
  // what is under the pointer while the DNA is in view: the gene that colours the very thread pointed at, or none. pickedBp: that place on the chromosome
  pickGene(x, y) {
    this.pickedBp = -1; if (!this.pk || !this.fib || !(this.inside || this.seeThrough)) return -1; const at = this.bpAt(x, y); if (at < 0) return -1;
    const M = new THREE.Matrix4().multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse).multiply(this.group.matrixWorld).elements, slab = !this.inside, y0 = this.yOf(at), w = this.R * 2.6 + 0.9;
    const q = this.fib.pick(M, x, y, innerWidth / 2, innerHeight / 2, this.bpOf(y0 + w), this.bpOf(y0 - w), slab ? this.cutY || 0 : 0, slab ? this.cutH || 0 : 1e4, innerHeight / 2 * this.camera.projectionMatrix.elements[5]); if (!q) return -1;
    this.pickedBp = q.bp; return q.gene;
  }
  setInside(on) { this.inside = on; this.segb.forEach((b) => { const o = (b.dataset.v === 'dna') === on; b.classList.toggle('on', o); b.setAttribute('aria-pressed', o); }); if (on) this.prepareCut(); this.lastInteract = this.t; }
  show(c, genes) {
    this.c = c; this.t0 = this.t; const ch = this.chroms[c];
    this.body.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); this.body.clear();
    this.R = R0; this.S = c === 24 ? null : shapeOf(ch); this.H = this.S ? this.S.h * R0 : 22;
    if (c === 24) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(6, 0.7, 24, 160), new THREE.MeshStandardMaterial({ color: '#ffb36b', emissive: '#ff8a3d', emissiveIntensity: 0.35, roughness: 0.4 }));
      this.body.add(ring); this.isMT = true;
    } else {
      this.isMT = false;
      [-1, 1].forEach((side) => this.body.add(new THREE.Mesh(chromatidGeo(ch, this.R, side, Math.round(80 + this.S.h * 16), 30), this.mat)));
    }
    // labels that appear on zoom: band names (left of the chromosome) and gene names (right)
    this.bands = this.isMT ? [] : ch.bands.map((b, i) => ({ i, b0: b[0], b1: b[1], y: (this.yOf(b[0]) + this.yOf(b[1])) / 2, y0: this.yOf(b[0]), y1: this.yOf(b[1]), name: `${ch.n}${b[2]}`, stain: b[3] }));
    this.labelHover = null; this.labelHoverEl = null;
    this.byGi = null; this.genes = (genes || []).map((g) => this.placed(g)).sort((a, b) => b.pri - a.pri || b.len - a.len);
    this.q.identity(); this.group.quaternion.identity(); this.inertia.x = this.inertia.y = 0; this.spinRate = 0.35; this.lastInteract = -10;
    this.dropLoops(); this.cutA = 0; this.cut.visible = false; this.setNoCut(); this.dnaA = 0; this.seg.style.display = this.isMT ? 'none' : ''; this.askThread();
    this.zoom = this.zoomT = 1; this.focus.set(0, 0, 0); this.focusT.set(0, 0, 0); this.geneEls.forEach((el) => { el._k = null; }); this.fit(); this.setOverlay(this.ov);
    this.camera.position.set(0, 0, this.camDist); clearTimeout(this.pre); this.pre = setTimeout(() => { if (this.c !== c || this.fib || this.isMT || !this.renderer) return; this.buildLoops(); if (this.fib) setTimeout(() => { if (this.c === c && this.fib) this.warm(); }, 60); }, 1800); // made ready while one looks at the whole chromosome
  }
  placed(g) { const a = this.yOf(g.bp - g.len / 2), b = this.yOf(g.bp + g.len / 2); return { ...g, y: this.yOf(g.bp), hy: Math.abs(a - b) / 2 }; }
  // patient overlay: ticks along the chromosome (they face the viewer) while the whole of it is in view; closer in, the
  // gene names take over, changed genes first
  setOverlay(ov, genes) {
    this.ov = ov && ov.on ? ov : null; if (this.tk) { this.scene.remove(this.tk); this.tk.dispose(); this.tk = null; } if (this.c == null) return;
    if (genes) { this.byGi = null; this.genes = genes.map((g) => this.placed(g)).sort((a, b) => b.pri - a.pri || b.len - a.len); this.geneEls.forEach((el) => { el._k = null; }); this.labelHover = this.labelHoverEl = null; this._hk = null; this.buildGenes(); }
    if (this.ov && !this.isMT) { this.tk = tickMesh(this.ov, this.c, this.chroms[this.c].len, 260, (u) => this.yOf(u * this.chroms[this.c].len), this.R * 2.1, 1.9 * this.camDist / FAR, 0.07 * this.camDist / FAR); if (this.tk) this.scene.add(this.tk); }
  }
  placeTicks() {
    const A = this.tkA = this.tk ? THREE.MathUtils.clamp((2.1 - this.zoom) / 0.6, 0, 1) : 0; if (!this.tk) return; this.tk.visible = A > 0.01; if (!this.tk.visible) return; this.tk.material.opacity = A;
    const a = new THREE.Vector3(0, 1, 0).applyQuaternion(this.q), v = this.camera.position.clone().sub(this.focus), x = new THREE.Vector3().crossVectors(a, v); if (x.lengthSq() < 1e-6) return; x.normalize();
    this.tk.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, a, new THREE.Vector3().crossVectors(x, a)));
  }
  fit() { this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix(); const th = Math.tan(THREE.MathUtils.degToRad(19)) * 2; const H = this.isMT ? 22 : this.H || 22, W = this.isMT ? 24 : Math.max(24 * H / 25, this.R * 7.5); this.camDist = Math.max(H * 1.1 / (th * (innerHeight - (this.isMT ? 140 : 190)) / innerHeight), W / (th * this.camera.aspect)) + (this.isMT ? 0 : this.R); }
  setPointer(x, y) { this.pointer = x == null ? null : { x, y }; }
  // ── interaction ──
  applyRot(dx, dy) {
    const k = 0.0075, right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0), up = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 1);
    this.q.premultiply(new THREE.Quaternion().setFromAxisAngle(up, dx * k)).premultiply(new THREE.Quaternion().setFromAxisAngle(right, dy * k)).normalize();
  }
  rotateBy(dx, dy) { this.applyRot(dx, dy); this.inertia.x = dx; this.inertia.y = dy; this.lastInteract = this.t; this.lastMove = performance.now(); this.resetting = false; }
  grab() { this.dragging = true; this.inertia.x = this.inertia.y = 0; }
  release() { this.dragging = false; if (performance.now() - (this.lastMove || 0) > 90) this.inertia.x = this.inertia.y = 0; }
  zoomBy(deltaY, x, y) {
    const old = this.zoomT, nz = THREE.MathUtils.clamp(old * Math.exp(-deltaY * 0.0016), 1, this.zmax);
    if (nz === old) return;
    const P = x == null ? this.focusT.clone() : this.worldAt(x, y);
    if (P) this.focusT.copy(P).add(this.focusT.clone().sub(P).multiplyScalar(old / nz));
    if (nz <= 1.02) this.focusT.set(0, 0, 0);
    this.zoomT = nz; this.lastInteract = this.t; this.keepOnChromosome();
    if (nz >= 2 && this.cutOn) this.prepareCut();
  }
  // the zoom focus stays on the chromosome: along its long axis, at most a couple of radii to the side
  keepOnChromosome() {
    const a = new THREE.Vector3(0, 1, 0).applyQuaternion(this.q), f = this.focusT;
    const along = THREE.MathUtils.clamp(f.dot(a), -this.H / 2, this.H / 2), side = f.clone().addScaledVector(a, -f.dot(a));
    const lim = this.isMT ? 7 : this.R * 2.2; if (side.length() > lim) side.setLength(lim);
    f.copy(a).multiplyScalar(this.isMT ? 0 : along).add(side);
  }
  // the deepest zoom that keeps the camera outside the chromosome body, given how it is turned right now
  zoomCap() {
    const a = new THREE.Vector3(0, 1, 0).applyQuaternion(this.q), f = this.focusT, P = new THREE.Vector3();
    const Rc = this.isMT ? 7 : this.R * 2.1; let tExit = 0;
    for (let t = 0; t <= 60; t += 0.25) {
      P.set(f.x, f.y, f.z + t);
      let d;
      if (this.isMT) d = P.length(); else { const s = THREE.MathUtils.clamp(P.dot(a), -this.H / 2 - this.R, this.H / 2 + this.R); d = P.clone().addScaledVector(a, -s).length(); }
      if (d < Rc) tExit = t;
    }
    return THREE.MathUtils.clamp(this.camDist / (tExit + 2.2), 1, this.zmax);
  }
  // fill the view with one band
  zoomToBand(b) {
    const h = Math.max(0.04, Math.abs(b.y1 - b.y0));
    this.zoomT = THREE.MathUtils.clamp(this.H * 1.13 * 0.42 / h, Math.min(1.6, this.zmax), this.zmax);
    this.group.updateMatrixWorld(); this.focusT.copy(this.group.localToWorld(new THREE.Vector3(0, b.y, 0)));
    this.keepOnChromosome(); this.lastInteract = this.t; this.inertia.x = this.inertia.y = 0;
  }
  // look inside at one spot: zoom in on the ring at bp until the chromatid opens (the cut-away), turning the cut-away on if needed
  zoomInAt(bp) {
    const y = this.yOf(bp);
    this.group.updateMatrixWorld(); this.focusT.copy(this.group.localToWorld(new THREE.Vector3(0, y, 0))); this.keepOnChromosome();
    this.prepareCut(); // build and upload the cut-away first, so the zoom runs without a pause
    this.zoomT = Math.max(this.zoomT, Math.min(Math.max(1.7, 5.4 * this.camDist / FAR), this.zoomCap()));
    if (!this.cutOn) { this.cutOn = true; if (this.cbtn) this.cbtn.classList.add('on'); }
    this.lastInteract = this.t; this.inertia.x = this.inertia.y = 0; this.resetting = false;
  }
  // build the cut-away for the zoom target and draw it once off screen: its geometry goes to the GPU and its shaders compile
  // now, not halfway through the zoom
  prepareCut() { if (this.isMT || !this.renderer || this.fib) return; this.buildLoops(); if (this.fib) this.warm(); }
  warm() {
    if (!this.renderer) return; const R = this.renderer, vis = this.cut.visible; if (!this.warmRT) this.warmRT = new THREE.WebGLRenderTarget(8, 8);
    this.cut.visible = true; const back = this.fib ? this.fib.warm() : () => {}; const prev = R.getRenderTarget(); R.setRenderTarget(this.warmRT); R.render(this.scene, this.camera); R.setRenderTarget(prev); this.cut.visible = vis; back();
  }
  get seeThrough() { return !this.isMT && this.cutA > 0.6; }
  reset() { this.zoomT = 1; this.focusT.set(0, 0, 0); this.resetting = true; this.inertia.x = this.inertia.y = 0; this.lastInteract = this.t - 1.8; }
  // world point under the cursor on the plane through the focus, facing the camera
  worldAt(x, y) {
    this.ndc.set(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1); this.ray.setFromCamera(this.ndc, this.camera);
    const p = new THREE.Vector3(); return this.ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), p) ? p : null;
  }
  // base-pair position under the pointer, or −1: nearest point on the chromosome's long axis, in its own frame
  bpAt(x, y) {
    if (this.isMT) return -1;
    this.ndc.set(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.camera);
    const inv = this.group.matrixWorld.clone().invert(), r = this.ray.ray.clone().applyMatrix4(inv);
    const o = r.origin, d = r.direction.normalize(), u = new THREE.Vector3(0, 1, 0);
    const b = d.dot(u), w = o.clone(), den = 1 - b * b; if (den < 1e-6) return -1;
    const tRay = (b * w.dot(u) - w.dot(d)) / den, sAx = w.dot(u) + b * tRay; // closest points
    const pRay = o.clone().addScaledVector(d, tRay), pAx = new THREE.Vector3(0, sAx, 0);
    if (pRay.distanceTo(pAx) > this.R * 3.2 || Math.abs(sAx) > this.H / 2 + 0.2) return -1;
    return this.bpOf(sAx);
  }
  // screen point (CSS px) of local point (0, y, 0) pushed sideways on screen by xoff world units
  project(y, xoff = 0) {
    const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0);
    const v = this.group.localToWorld(new THREE.Vector3(0, y, 0)).addScaledVector(right, xoff).project(this.camera);
    return [(v.x * 0.5 + 0.5) * innerWidth, (-v.y * 0.5 + 0.5) * innerHeight];
  }
  screenOf(bp) {
    this.camera.updateMatrixWorld(); this.group.updateMatrixWorld();
    if (this.isMT || bp == null || bp < 0) { const [x, y] = this.project(0); const [, t] = this.project(this.isMT ? 6.7 : this.H / 2), [, b] = this.project(this.isMT ? -6.7 : -this.H / 2); return { x, y, h: Math.abs(b - t) }; }
    const yy = this.yOf(bp);
    const [x, y] = this.project(yy); return { x, y, h: 0 };
  }
  noteHTML(ch) {
    const mb = Math.round(ch.len / 1e6), T = this.fib.T, loops = Math.round((T[0].S.length + T[1].S.length) / 2), S = this.S;
    return `<button class="cx" aria-label="Hide this note" title="Hide this note">×</button><p class="ccm">All ${mb} million letters of this chromosome, packed as tightly as in a dividing cell. Every gene has the colour of its type; DNA without a gene is grey. Point at a gene to see what it is.</p>
      <p class="ccl"><u>Measured:</u> how tightly the DNA is packed, the shape of the chromosome, and how far along it a gene lies. <u>Simulated:</u> the path in between, so the side a gene faces and its depth.</p>
      <details class="ccl"><summary>How it is made</summary>Each chromatid is ${WIDE.toFixed(1)} µm wide and ${S.long.toFixed(1)} µm long, and holds one unbroken thread in about ${loops} loops of some 400,000 letters, with loops of some 80,000 on them. The thread fills ${Math.round(FILL * 100)}% of the space; measured are 32% to 45%. Neighbouring genes of one type differ in shade. Genes under 3,000 letters are drawn 3,000 long.
      <span>Shape and packing, human cells: Cisneros-Soberanis et al., J Cell Biol 2024; Ou et al., Science 2017. Loops: Gibcus et al., Science 2018 (chicken cells). No regular spiral is drawn, because Beckwith et al., Cell 2025, found none in human cells. The waist at the centromere is an assumption.</span></details>`;
  }
  // if the thread can't be loaded, the note says so and offers to try again
  waitNote(wait) {
    const on = !!(wait && this.fibErr); if (on === !!this.errOn) return; this.errOn = on; this.cutCap._c = -1; if (!on) { this.cutCap.style.display = 'none'; return; }
    this.cutCap.innerHTML = '<p class="ccm">The DNA of this chromosome could not be loaded.</p><p class="ccl"><button type="button" class="again">Try again</button></p>'; this.cutCap.querySelector('.again').onclick = () => this.askThread(); this.cutCap.classList.remove('mini'); this.cutCap.style.left = '50%'; this.cutCap.style.opacity = 1; this.cutCap.style.display = 'block';
  }
  updateCut(dt) {
    this.opened = this.cutOn && !this.isMT && (this.opened ? this.mag > 3.0 && this.zoom > 1.15 : this.mag > 3.5 && this.zoom > 1.25); const open = this.opened ? 1 : 0; if (!this.isMT && !this.fib && (this.inside || open > 0 || (this.cutOn && this.zoomT > 1.3)) && this.t - this.t0 > 0.15) this.prepareCut(); // opens as soon as the thread is here
    const ready = !!this.fib, wait = !this.isMT && !ready && (this.inside || open > 0); this.segb[1].classList.toggle('busy', wait && !this.fibErr); this.waitNote(wait);
    const wantD = this.inside && ready ? 1 : 0; this.dnaA += (wantD - this.dnaA) * Math.min(1, dt * 3.2); if (Math.abs(wantD - this.dnaA) < 0.004) this.dnaA = wantD;
    this.mat.transparent = this.dnaA > 0; this.mat.opacity = 1 - this.dnaA; this.mat.depthWrite = this.dnaA < 0.5; this.body.visible = this.dnaA < 0.99 || this.isMT; if (this.isMT) { this.mat.transparent = false; this.mat.opacity = 1; }
    const want = !ready ? 0 : Math.max(this.dnaA, open);
    this.cutA += (want - this.cutA) * Math.min(1, dt * 4);
    const L = this.cutLabs;
    if (this.cutA < 0.01) { this.cutAvoid = []; this.cut.visible = false; this.setNoCut(); for (const k in L) L[k].style.display = 'none'; if (!this.errOn) this.cutCap.style.display = 'none'; this.infoBtn.style.display = 'none'; document.body.classList.toggle('capon', !!this.errOn); return; }
    const h = this.cutA * Math.min(2.0, 0.3 * 25 / this.mag, this.H * 0.3);
    const yc = THREE.MathUtils.clamp(this.group.worldToLocal(this.focus.clone()).y, -this.H / 2 + h + 0.4, this.H / 2 - h - 0.4);
    this.cutH = h; this.cutY = yc;
    const a = new THREE.Vector3(0, 1, 0).applyQuaternion(this.q), C = this.group.localToWorld(new THREE.Vector3(0, yc, 0));
    const v = this.camera.position.clone().sub(C), perp = v.addScaledVector(a, -v.dot(a));
    const n = perp.lengthSq() > 1e-6 ? perp.normalize().negate() : new THREE.Vector3(0, 0, -1);
    if (this.dnaA > 0.02) { this.setNoCut(); this.slabPlanes[0].set(new THREE.Vector3(0, 1, 0), 1e4); this.slabPlanes[1].set(new THREE.Vector3(0, -1, 0), 1e4); } else {
    // shell: clip where all three hold — the half facing the camera, inside the slab
    this.shellPlanes[0].setFromNormalAndCoplanarPoint(n, C);
    this.shellPlanes[1].setFromNormalAndCoplanarPoint(a, C.clone().addScaledVector(a, h));
    this.shellPlanes[2].setFromNormalAndCoplanarPoint(a.clone().negate(), C.clone().addScaledVector(a, -h));
    // interior: show only inside the slab
    this.slabPlanes[0].setFromNormalAndCoplanarPoint(a.clone().negate(), C.clone().addScaledVector(a, h));
    this.slabPlanes[1].setFromNormalAndCoplanarPoint(a, C.clone().addScaledVector(a, -h)); }
    this.cut.visible = true;
    const beadA = this.beadA = smooth(5.9, 6.5, this.mag) * this.cutA;
    this.infoBtn.style.display = this.cutA > 0.5 && this.capHidden ? '' : 'none';
    if (this.cutA > 0.5 && !this.capHidden) {
      const ch = this.chroms[this.c];
      if (this.cutCap._c !== this.c) { this.cutCap._c = this.c; this.cutCap.innerHTML = this.noteHTML(ch); this.cutCap.querySelector('.cx').onclick = () => this.setCapHidden(true); }
      // centred in the space left free by the info card (it sits on the right when the window is wide)
      const card = document.getElementById('card'), cr = card && card.classList.contains('open') && !card.classList.contains('sf-collapsed') ? card.getBoundingClientRect() : null;
      const right = cr && cr.left > innerWidth * 0.4 ? cr.left - 14 : innerWidth - 14, left = 14;
      this.cutCap.style.left = ((left + right) / 2).toFixed(0) + 'px'; this.cutCap.style.maxWidth = Math.max(240, Math.min(this.inside && this.zoom < 2.2 ? 780 : 620, right - left - 12)).toFixed(0) + 'px';
      this.cutCap.classList.toggle('mini', this.inside && this.zoom < 2.2); this.cutCap.style.display = 'block'; this.cutCap.style.opacity = (this.cutA - 0.5) * 2;
    } else this.cutCap.style.display = 'none';
    document.body.classList.toggle('capon', this.cutCap.style.display !== 'none');
    // boxes the labels must keep clear of: the caption, the info card, and each other
    const avoid = [], rectOf = (e) => { const r = e.getBoundingClientRect(); return { l: r.left - 6, t: r.top - 6, r: r.right + 6, b: r.bottom + 6 }; };
    if (this.cutCap.style.display !== 'none') avoid.push(rectOf(this.cutCap));
    { const card = document.getElementById('card'); if (card && card.classList.contains('open') && !card.classList.contains('sf-collapsed')) avoid.push(rectOf(card)); }
    if (this.ctl && this.ctl.offsetParent) avoid.push(rectOf(this.ctl));
    this.cutAvoid = avoid; // the band and gene labels keep clear of these too
    // labels on the chromatid nearer the camera
    const camL = this.group.worldToLocal(this.camera.position.clone()), at = (T, y) => new THREE.Vector3(...T.scaffold(y, []));
    let part = null, best = Infinity; if (this.fib) for (const P of this.fib.T) { const d = at(P, yc).distanceTo(camL); if (d < best) { best = d; part = P; } }
    const place = (el, local, show, dx = 14) => {
      if (!show) { el.style.display = 'none'; return; }
      const w = this.group.localToWorld(local.clone()).project(this.camera), x = (w.x * 0.5 + 0.5) * innerWidth;
      let y = (-w.y * 0.5 + 0.5) * innerHeight;
      if (y < 60 || y > innerHeight - 30) { el.style.display = 'none'; return; }
      if (el.style.display === 'none') el.style.display = 'flex';
      if (!el._w) { el._w = el.offsetWidth; el._h = el.offsetHeight; }
      // slide the label up (its dot stays on the label's own line) until it clears the caption, the card and other labels
      const hit = (yy) => avoid.some((r) => x + dx < r.r && x + dx + el._w > r.l && yy - el._h / 2 < r.b && yy + el._h / 2 > r.t);
      let k = 0; while (k < 8 && hit(y)) { y -= el._h * 0.6 + 4; k++; }
      if (hit(y) || y < 60 || x + dx < 6 || x + dx + el._w > innerWidth - 6) { el.style.display = 'none'; return; }
      avoid.push({ l: x + dx - 4, t: y - el._h / 2 - 4, r: x + dx + el._w + 4, b: y + el._h / 2 + 4 });
      el.style.opacity = this.cutA; el.style.transform = `translate(${(x + dx).toFixed(1)}px,${y.toFixed(1)}px) translate(0,-50%)`;
    };
    if (part && this.mag > 2.4 && this.zoom > 1.3) {
      place(L.scaf, at(part, yc + h * 0.45), this.cutA > 0.4 && !this.inside);
      // a nucleosome in front carries the name; it keeps it until it has turned away
      let bb = null; if (beadA > 0.3) { const yt = yc - h * 0.55, N = this.nucAt, seen = (p) => Math.abs(p.y - yt) < h * 0.3 && p.clone().sub(at(part, p.y)).normalize().dot(camL.clone().sub(at(part, p.y)).normalize()) > 0.75; if (N && N.P === part && seen(N.p)) bb = N.p; else { const n = part.n, i0 = Math.round(this.bpOf(yt + 0.12) / 1000), i1 = Math.round(this.bpOf(yt - 0.12) / 1000); let bs = Infinity; for (let i = Math.max(0, i0); i < Math.min(n, i1); i++) { const j = (i + 1) * 3, d = Math.hypot(part.P[j] - camL.x, part.P[j + 1] - camL.y, part.P[j + 2] - camL.z); if (d < bs) { bs = d; bb = new THREE.Vector3(part.P[j], part.P[j + 1], part.P[j + 2]); } } this.nucAt = bb && { P: part, p: bb }; } }
      place(L.nuc, bb || new THREE.Vector3(), !!bb && beadA > 0.3, 10); L.loop.style.display = 'none';
    } else for (const k in L) L[k].style.display = 'none';
  }
  update(dt, hoverInfo, panelOpen) {
    this.t += dt;
    // orientation: user rotation + inertia; when left alone it turns slowly about its own long axis
    if (!this.dragging && (Math.abs(this.inertia.x) + Math.abs(this.inertia.y) > 0.05)) {
      const f = Math.pow(0.03, dt); this.inertia.x *= f; this.inertia.y *= f;
      this.applyRot(this.inertia.x * dt * 60, this.inertia.y * dt * 60); this.lastInteract = this.t;
    }
    if (this.resetting) { this.q.slerp(new THREE.Quaternion(), 1 - Math.pow(0.01, dt)); if (this.q.angleTo(new THREE.Quaternion()) < 0.01) { this.q.identity(); this.resetting = false; } }
    const idle = !this.dragging && this.t - this.lastInteract > 2.5;
    this.spinRate += ((idle ? (this.cutA > 0.5 ? 0.1 : 0.35) : 0) - this.spinRate) * Math.min(1, dt * 2);
    if (!this.resetting) this.q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.spinRate * dt));
    this.group.quaternion.copy(this.q);
    // zoom toward the focus point
    if (this.zoomT > 1.02) { this.keepOnChromosome(); this.zoomT = Math.min(this.zoomT, this.zoomCap()); }
    const kz = 1 - Math.pow(0.004, dt);
    this.zoom += (this.zoomT - this.zoom) * kz; this.focus.lerp(this.focusT, kz);
    this.camera.position.set(this.focus.x, this.focus.y + Math.sin(this.t * 0.4) * 0.8 / this.zoom, this.focus.z + this.camDist / this.zoom);
    this.camera.lookAt(this.focus);
    this.camera.updateMatrixWorld(); this.group.updateMatrixWorld();
    this.zlev.textContent = this.zoom > 1.05 ? `${this.zoom.toFixed(1)}×` : '';
    { const u = this.isMT ? 0 : innerHeight / 2 * this.camera.projectionMatrix.elements[5] / (this.camDist / this.zoom) / UM, n = u ? STEPS.find((v) => v * u <= 130) || 0.02 : 0, w = Math.round(n * u); this.sbar.style.display = n ? '' : 'none'; if (n && this._sb !== n + ':' + w) { this._sb = n + ':' + w; this.sbar.firstChild.style.width = w + 'px'; this.sbar.lastChild.textContent = n >= 1 ? `${n} µm` : `${Math.round(n * 1000)} nm`; } }
    this.updateCut(dt); this.placeTicks(); const beside = this.isMT ? this.R * 1.5 : this.R * 1.85 + (this.tkA || 0) * (this.R * 0.3 + 1.95 * this.camDist / FAR); // labels keep clear of the ticks
    const ch = this.chroms[this.c];
    // anatomy notes: only while the whole chromosome is in view and standing roughly upright
    const upright = new THREE.Vector3(0, 1, 0).applyQuaternion(this.q).y;
    const noteA = this.isMT ? 0 : THREE.MathUtils.clamp((1.35 - this.zoom) / 0.3, 0, 1) * THREE.MathUtils.clamp((Math.abs(upright) - 0.82) / 0.1, 0, 1);
    const hh = this.H / 2, yC = this.S ? hh - this.S.vc * this.H : 0, tip = this.H * 0.014;
    const ys = [hh - tip, (hh + yC) / 2, yC, (yC - hh) / 2, -hh + tip, yC - (yC + hh) * 0.75];
    this.notes.forEach((el, i) => {
      if (noteA < 0.02) { el.style.display = 'none'; return; }
      el.style.display = 'flex'; el.style.opacity = noteA;
      const [sx, sy] = this.project(ys[i], -beside - this.R * 0.1);
      el.style.transform = `translate(${(sx - 10).toFixed(1)}px,${sy.toFixed(1)}px) translate(-100%,-50%)`;
    });
    // zoom-in detail: band names on the left, gene names on the right — decluttered on screen
    const taken = (this.cutAvoid || []).map((r) => [r.l, r.t, r.r - r.l, r.b - r.t]), free = (x, y, w, h) => { for (const r of taken) if (x < r[0] + r[2] + 4 && x + w + 4 > r[0] && y < r[1] + r[3] + 2 && y + h + 2 > r[1]) return false; taken.push([x, y, w, h]); return true; };
    const W = innerWidth, Hh = innerHeight;
    // anchor labels just outside the chromosome's edge on screen (capped, so they stay visible when zoomed in)
    const edge = (y) => { const [x0, y0] = this.project(y), [x1] = this.project(y, beside); return [x0, y0, Math.min(Math.abs(x1 - x0) + 12, 230 + 130 * (this.tkA || 0))]; };
    const bandA = this.isMT ? 0 : THREE.MathUtils.clamp((this.zoom - 1.2) / 0.4, 0, 1);
    let nb = 0, bandLeft = Infinity, geneRight = -Infinity;
    if (bandA > 0.02) for (const b of this.bands) {
      if (nb >= this.bandEls.length) break;
      const [x0, ay, off] = edge(b.y), ax = Math.max(12 + b.name.length * 7.2 + 18, x0 - off);
      const w = 10 + b.name.length * 7.2;
      if (ay < 54 || ay > Hh - 20 || (ay > Hh - 66 && ax - w - 18 < 300) || !free(ax - w - 18, ay - 8, w + 18, 16)) continue;
      const el = this.bandEls[nb++]; el.style.display = 'flex'; el.style.opacity = bandA;
      if (el._k !== b.name) { el._k = b.name; el._b = b; el.innerHTML = `<span class="st-${b.stain}">${b.name}</span><i></i>`; }
      el.classList.toggle('hot', this.labelHover && this.labelHover.b === b);
      el.querySelector('i').style.width = '14px';
      el.style.transform = `translate(${ax.toFixed(1)}px,${ay.toFixed(1)}px) translate(-100%,-50%)`;
      bandLeft = Math.min(bandLeft, ax - w - 18);
    }
    for (let i = nb; i < this.bandEls.length; i++) this.bandEls[i].style.display = 'none';
    const inA = this.pk && !this.isMT ? THREE.MathUtils.clamp((this.cutA - 0.4) / 0.3, 0, 1) : 0, geneA = this.isMT ? 0 : Math.max(THREE.MathUtils.clamp(((this.tk ? this.zoom : Math.max(this.zoom, this.mag)) - 2.0) / 0.6, 0, 1), this.inside ? inA : 0), vp = new THREE.Vector3(), cx0 = this.project(0)[0], maxG = this.zoom < 1.6 ? 26 : this.geneEls.length;
    const pv = this.pk && inA > 0.02 ? new THREE.Matrix4().multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse).multiply(this.group.matrixWorld).elements : null, camL = this.group.worldToLocal(this.camera.position.clone()), was = new Set(this.shown), now = [];
    const spot = (g) => {
      const P = this.pk.pts, slab = !this.inside; if (slab && Math.abs(g.y - this.cutY) > this.cutH + g.hy + 0.6) return null; let b = null, bw = Infinity; const A = this.pk.face, lim = was.has(g) ? -0.15 : 0.15;
      for (let i = g.p0, j = i * 3; i < g.p0 + g.pn; i++, j += 3) { if (slab && Math.abs(P[j + 1] - this.cutY) > this.cutH * 0.97) continue; const cx = camL.x - A[j], cz = camL.z; if ((A[j + 1] * cx + A[j + 2] * cz) / (Math.hypot(cx, cz) || 1) < lim) continue; let w = pv[3] * P[j] + pv[7] * P[j + 1] + pv[11] * P[j + 2] + pv[15]; w -= 0.7 * (pv[0] * P[j] + pv[4] * P[j + 1] + pv[8] * P[j + 2] + pv[12]) / this.camera.projectionMatrix.elements[0]; if (g.pa === i) w -= 0.15; if (w < bw) { bw = w; b = i; } } // in front and towards the names; the point that had the name keeps it while another is hardly better
      if (b == null) return null; const j = b * 3, x = P[j], y = P[j + 1], z = P[j + 2], w = pv[3] * x + pv[7] * y + pv[11] * z + pv[15]; if (w <= 0) return null; g.pa = b;
      return [((pv[0] * x + pv[4] * y + pv[8] * z + pv[12]) / w * 0.5 + 0.5) * innerWidth, (0.5 - (pv[1] * x + pv[5] * y + pv[9] * z + pv[13]) / w * 0.5) * innerHeight];
    };
    let ng = 0; const full = !pv || this.nameT == null || this.t - this.nameT > 0.12 || !this.shown.length || !this.shown[0].pn; if (full) this.nameT = this.t;
    const edges = new Map(), edgeQ = (y) => { const k = Math.round(y * 20); let e = edges.get(k); if (!e) edges.set(k, e = edge(k / 20)); return e; }, rim = (panelOpen ? W - 404 : W) - 30;
    if (geneA > 0.02) for (const g of full ? this.genes : this.shown) {
      if (ng >= maxG) break;
      const S = pv ? spot(g) : null; if (inA > 0.5 && !S) continue; const E = edgeQ(g.y), x0 = E[0], off = E[2], ay = S ? S[1] : E[1], w = 12 + g.name.length * 7.4, ax = Math.min(rim - w, S ? Math.max(x0 + off, S[0] + 14) : x0 + off);
      if (ay < 54 || ay > Hh - 20 || !free(ax, ay - 8, w + 18, 16)) continue;
      const el = this.geneEls[ng++]; el.style.display = 'flex'; el.style.opacity = geneA;
      if (el._k !== g.gi) { el._k = g.gi; el._g = g; el.innerHTML = `<i></i><span style="color:${g.color}">${g.name}</span>`; }
      el.classList.toggle('hot', this.labelHover && this.labelHover.g === g);
      const I = el.firstChild, li = S ? Math.max(14, ax - S[0]) : 14; I.style.width = li.toFixed(0) + 'px'; I.style.marginLeft = (14 - li).toFixed(0) + 'px'; el.classList.toggle('at', !!S);
      el.style.transform = `translate(${ax.toFixed(1)}px,${ay.toFixed(1)}px) translate(0,-50%)`;
      geneRight = Math.max(geneRight, ax + w + 18); if (S) now.push(g);
    }
    for (let i = ng; i < this.geneEls.length; i++) this.geneEls[i].style.display = 'none'; this.shown = now;
    // hover: a gene or band label wins over the pointer on the chromosome itself
    if (this.labelHoverEl && this.labelHoverEl.style.display === 'none') this.labelHover = this.labelHoverEl = null;
    const p = this.pointer; let hov = null;
    if (this.labelHover) {
      const r = this.labelHoverEl.getBoundingClientRect(), L = this.labelHover;
      hov = L.kind === 'gene' ? { gi: L.g.gi, bp: L.g.bp, y: L.g.y, ax: r.right, ay: r.top + r.height / 2, side: 'right' }
        : { band: L.b, y: L.b.y, ax: r.left, ay: r.top + r.height / 2, side: 'left' };
    } else if (p && !this.dragging && (!this.canvas || document.elementFromPoint(p.x, p.y) === this.canvas)) {
      const pg = this.pickGene(p.x, p.y), bp = this.pickedBp >= 0 ? this.pickedBp : this.bpAt(p.x, p.y);
      if (bp >= 0) hov = { bp, free: pg < 0 && this.pickedBp >= 0, gi: pg >= 0 ? pg : undefined, y: this.yOf(bp), ax: p.x, ay: p.y, side: 'right' };
    }
    this.hoverBp = hov && hov.bp != null && !this.labelHover ? hov.bp : -1;
    const showBand = hov && hov.band, onG = hov && hov.gi != null && this.pk && this.cutA > 0.5; this.hoverGi = onG ? hov.gi : -1;
    this.drawThread(dt);
    this.bandSleeve.visible = !!showBand; this.bandEdges.forEach((r) => (r.visible = !!showBand));
    if (showBand) {
      const b = hov.band, h = Math.max(0.03, Math.abs(b.y1 - b.y0)), rr = this.R * 2;
      this.bandSleeve.position.set(0, b.y, 0); this.bandSleeve.scale.set(rr, h, rr);
      this.bandEdges[0].position.set(0, b.y0, 0); this.bandEdges[1].position.set(0, b.y1, 0); this.bandEdges.forEach((r) => r.scale.set(rr, rr, 1));
      this.bandSleeve.material.opacity = 0.13 + 0.05 * Math.sin(this.t * 4);
    }
    if (hov && (hoverInfo || this.bandInfo)) {
      if (!showBand) {
        this.ring.visible = !onG && !hov.free; this.ring.position.set(0, hov.y, 0);
        const s = this.S ? this.halfAt(hov.y) + this.R * 0.3 : this.R * 3;
        this.ring.scale.set(s, s, 1); this.ring.material.opacity = 0.6 + 0.3 * Math.sin(this.t * 6);
      } else this.ring.visible = false;
      const key = showBand ? 'b' + hov.band.i : 'g' + (hov.gi ?? '') + ':' + Math.round(hov.bp / 2000);
      if (this._hk !== key) { this._hk = key; this.hl.innerHTML = showBand ? (this.bandInfo ? this.bandInfo(hov.band) : '') : hoverInfo(hov.bp, hov.gi, hov.free); }
      this.hl.style.display = 'block';
      // the card sits beside the label columns: right of the gene names or left of the band names
      const bw = Math.min(300, this.hl.offsetWidth || 200), bh = this.hl.offsetHeight || 160;
      const rightLimit = (panelOpen ? innerWidth - 410 : innerWidth) - 12;
      const rightX = Math.max(hov.ax + 22, geneRight + 14), leftX = Math.min(hov.ax - 22, bandLeft - 14) - bw;
      let x;
      if (hov.side === 'left') x = leftX >= 8 ? leftX : rightX + bw <= rightLimit ? rightX : Math.max(8, leftX);
      else x = rightX + bw <= rightLimit ? rightX : leftX >= 8 ? leftX : Math.max(8, rightLimit - bw);
      let cy = THREE.MathUtils.clamp(hov.ay - bh / 2, 56, innerHeight - bh - 12);
      // keep clear of the cut-away note: sit above it when they would meet
      if (this.cutCap.style.display !== 'none') { const r = this.cutCap.getBoundingClientRect(); if (x < r.right && x + bw > r.left && cy + bh > r.top - 8) cy = Math.max(56, r.top - 8 - bh); }
      this.hl.style.transform = `translate(${x.toFixed(1)}px,${cy.toFixed(1)}px)`;
      // cut-away labels it would cover step aside for this moment
      for (const k in this.cutLabs) { const el = this.cutLabs[k]; if (el.style.display === 'none') continue; const r = el.getBoundingClientRect(); if (r.left < x + bw + 6 && r.right > x - 6 && r.top < cy + bh + 6 && r.bottom > cy - 6) el.style.display = 'none'; }
    } else { this.ring.visible = false; this.hl.style.display = 'none'; this._hk = null; }
  }
}
