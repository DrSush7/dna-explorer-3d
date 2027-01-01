// Level 1 (karyotype) and level 2 (single chromosome) scenes.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { LoopPath, tubes } from './loops.js';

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

// Centre (x) and radius of a chromatid at fraction t along it — the same formulas chromatidGeo uses.
function chromatidAt(ch, H, R, side, spread, t) {
  const tc = ch.cen ? (ch.cen[0] + ch.cen[1]) / 2 / ch.len : 0.5, capL = Math.min(0.08, R * 1.15 / H), d = Math.min(t, 1 - t);
  let r = R; if (d < capL) r *= Math.sqrt(Math.max(0, 1 - Math.pow(1 - d / capL, 2)));
  r *= 1 - 0.5 * Math.exp(-Math.pow((t - tc) / 0.022, 2));
  const dt = Math.abs(t - tc);
  return { x: side * (R * 0.42 + spread * R * (0.55 * smooth(0, 0.18, dt) + 0.5 * dt)), y: H / 2 - t * H, r };
}
// A chromatid as a tube along −y, with rounded ends, a centromere constriction and banding colours.
function chromatidGeo(ch, H, R, side, spread, rings, segs) {
  const tc = ch.cen ? (ch.cen[0] + ch.cen[1]) / 2 / ch.len : 0.5;
  const pos = [], nor = [], col = [], idx = [];
  const capL = Math.min(0.08, R * 1.15 / H);
  const c = new THREE.Color();
  for (let j = 0; j <= rings; j++) {
    const t = j / rings, y = H / 2 - t * H;
    const d = Math.min(t, 1 - t);
    let r = R;
    if (d < capL) r *= Math.sqrt(Math.max(0, 1 - Math.pow(1 - d / capL, 2)));
    r *= 1 - 0.5 * Math.exp(-Math.pow((t - tc) / 0.022, 2));
    const dt = Math.abs(t - tc);
    const x = side * (R * 0.42 + spread * R * (0.55 * smooth(0, 0.18, dt) + 0.5 * dt));
    const bp = t * ch.len;
    if (ch.bands.length) c.copy(stainCol[bandAt(ch.bands, bp)[3]] || stainCol.gneg); else c.copy(stainCol.gneg);
    if (d < 0.022) c.lerp(TELO, 1 - d / 0.022 * 0.4);
    for (let k = 0; k <= segs; k++) {
      const ph = k / segs * Math.PI * 2;
      const rr = r * (1 + 0.07 * vnoise(t * 40, ph * 2) * smooth(capL, capL * 2, d));
      const nx = Math.cos(ph), nz = Math.sin(ph);
      pos.push(x + nx * rr, y, nz * rr); nor.push(nx, 0, nz); col.push(c.r, c.g, c.b);
    }
  }
  for (let j = 0; j < rings; j++) for (let k = 0; k < segs; k++) {
    const a = j * (segs + 1) + k, b = a + segs + 1;
    idx.push(a, a + 1, b, b, a + 1, b + 1); // counter-clockwise seen from outside, so the surface faces outward
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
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
const KSCALE_H = 9.5, K_R = 0.42, K_SLOT = 4.1, K_ROWGAP = 3.1, K_HOVER = 1.34;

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
    this.scale = KSCALE_H / chroms[0].len;
    for (let c = 0; c < 25; c++) {
      const ch = chroms[c], grp = new THREE.Group();
      const mat = chromMat();
      if (c === 24) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.18, 12, 64), new THREE.MeshStandardMaterial({ color: '#ffb36b', emissive: '#ff8a3d', emissiveIntensity: 0.5, roughness: 0.4 }));
        ring.userData.c = c; grp.add(ring); mat.userData.ring = ring;
      } else {
        const H = ch.len * this.scale, cm = ch.cen ? (ch.cen[0] + ch.cen[1]) / 2 : ch.len / 2;
        const yOff = (cm / ch.len - 0.5) * H; // put the centromere on the row line
        const homologs = (c === 22 || c === 23) ? [0] : [-0.5, 0.5];
        homologs.forEach((hxo) => [-1, 1].forEach((side) => {
          const m = new THREE.Mesh(chromatidGeo(ch, H, K_R, side, 0.25, 140, 14), mat);
          m.position.set(hxo * 1.4, yOff, 0); m.userData.c = c; grp.add(m);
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
      if (!this.ov || it.c === 24) return; const ch = this.chroms[it.c], [up] = this.ext(it.c), H = ch.len * this.scale;
      it.tk = tickMesh(this.ov, it.c, ch.len, Math.max(12, Math.round(H / 0.07)), (u) => up - u * H, it.c === 22 || it.c === 23 ? 0.95 : 1.62, 0.55, 0.055); if (it.tk) this.scene.add(it.tk);
    });
  }
  // centromere-to-top / centromere-to-bottom extents in world units
  ext(c) {
    if (c === 24) return [1.3, 1.3];
    const ch = this.chroms[c], cm = ch.cen ? (ch.cen[0] + ch.cen[1]) / 2 : ch.len / 2;
    return [cm * this.scale, (ch.len - cm) * this.scale];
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
const ZMAX = 8;
export class ChromScene {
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
    this.ctl.innerHTML = '<button data-z="in" title="Zoom in">+</button><button data-z="out" title="Zoom out">−</button><button data-z="reset" title="Reset view">⟲</button><span class="zlev"></span>';
    this.ctl.querySelectorAll('button').forEach((b) => b.onclick = () => { const z = b.dataset.z; if (z === 'reset') this.reset(); else this.zoomBy(z === 'in' ? -420 : 420, null, null); });
    layer.appendChild(this.ctl); this.zlev = this.ctl.querySelector('.zlev');
    // ── cut-away: past ~4× a window opens in the chromatid wall, showing loops on a coiled scaffold ──
    this.cutOn = true; this.cutA = 0;
    this.cut = new THREE.Group(); this.group.add(this.cut); this.cut.visible = false;
    this.shellPlanes = [new THREE.Plane(), new THREE.Plane(), new THREE.Plane()];
    this.slabPlanes = [new THREE.Plane(), new THREE.Plane()];
    this.mat.side = THREE.DoubleSide; this.mat.clipIntersection = true; this.mat.clippingPlanes = this.shellPlanes;
    this.setNoCut();
    const cbtn = document.createElement('button'); cbtn.dataset.z = 'cut'; cbtn.title = 'Cut-away of the chromatid when zoomed in (on/off)'; cbtn.textContent = '✂'; cbtn.className = 'on';
    cbtn.onclick = () => { this.cutOn = !this.cutOn; cbtn.classList.toggle('on', this.cutOn); }; this.cbtn = cbtn;
    this.ctl.insertBefore(cbtn, this.zlev);
    const lab = (t) => { const el = document.createElement('div'); el.className = 'cutlab'; el.innerHTML = `<i></i><span>${t}</span>`; el.style.display = 'none'; layer.appendChild(el); return el; };
    this.cutLabs = { scaf: lab('Protein scaffold — condensin'), loop: lab('Chromatin loops'), nuc: lab('Nucleosomes — DNA wound on histones') };
    this.cutCap = document.createElement('div'); this.cutCap.className = 'cutcap'; this.cutCap.style.display = 'none'; layer.appendChild(this.cutCap);
    // the caption can be closed; that choice is remembered, and the i button brings it back
    try { this.capHidden = localStorage.getItem('gse.loopNoteHidden') === '1'; } catch (e) { this.capHidden = false; }
    const ibtn = document.createElement('button'); ibtn.dataset.z = 'info'; ibtn.title = 'About the cut-away'; ibtn.textContent = 'i'; ibtn.style.display = 'none';
    ibtn.onclick = () => this.setCapHidden(false);
    this.ctl.insertBefore(ibtn, this.zlev); this.infoBtn = ibtn;
    this.seg = document.createElement('div'); this.seg.className = 'segctl'; this.seg.setAttribute('role', 'group'); this.seg.setAttribute('aria-label', 'What to show of the chromosome'); this.seg.innerHTML = '<button type="button" data-v="skin" class="on" aria-pressed="true">Surface</button><button type="button" data-v="dna" aria-pressed="false">Genes inside</button>'; this.segb = [...this.seg.children]; this.segb.forEach((b) => (b.onclick = () => this.setInside(b.dataset.v === 'dna'))); this.ctl.append(this.seg);
    this.inside = false; this.dnaA = 0; this.loopsFor = -1; this.genes = [];
  }
  setCapHidden(v) { this.capHidden = v; try { localStorage.setItem('gse.loopNoteHidden', v ? '1' : '0'); } catch (e) { /* not remembered */ } }
  // clipping planes that clip nothing (shell: an empty slab; interior hidden anyway)
  setNoCut() {
    this.shellPlanes[1].set(new THREE.Vector3(0, 1, 0), 1e4); this.shellPlanes[2].set(new THREE.Vector3(0, -1, 0), 1e4);
    this.shellPlanes[0].set(new THREE.Vector3(0, 0, 1), 1e4);
  }
  // the DNA of both chromatids, each one thread from end to end (loops.js), its genes in their colours, and the scaffold; built once per chromosome
  buildLoops() {
    if (this.isMT || this.loopsFor === this.c) return; this.dropLoops(); this.loopsFor = this.c; const ch = this.chroms[this.c], { H, R } = this, len = ch.len, small = innerWidth < 900, step = small ? 9000 : 6000;
    this.paths = [-1, 1].map((side) => new LoopPath({ c: this.c, len, H, side, axis: (t) => chromatidAt(ch, H, R, side, 1.0, t) }));
    const glow = (o, k) => { const m = new THREE.MeshStandardMaterial({ ...o, clippingPlanes: this.slabPlanes }); m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor.rgb * ${k};`); }; m.customProgramCacheKey = () => 'glow' + k; return m; };
    this.loopMats = { dna: glow({ vertexColors: true, roughness: 0.6, metalness: 0.05 }, '0.07'), gene: glow({ vertexColors: true, roughness: 0.4, metalness: 0.05 }, '0.2'),
      scaf: new THREE.MeshStandardMaterial({ color: '#d98f35', emissive: '#ff8a1f', emissiveIntensity: 0.3, roughness: 0.35, clippingPlanes: this.slabPlanes }), knob: new THREE.MeshStandardMaterial({ color: '#f0c07a', emissive: '#ffb347', emissiveIntensity: 0.22, roughness: 0.4, clippingPlanes: this.slabPlanes }) };
    this.beadMat = new THREE.MeshStandardMaterial({ color: '#f1c2ff', emissive: '#9b45cf', emissiveIntensity: 0.4, roughness: 0.45, transparent: true, opacity: 0, clippingPlanes: this.slabPlanes });
    const fat = this.fat = Math.pow(this.paths[0].amp / 0.12, 0.8); // a small chromosome is drawn as long as a large one: fewer loops, thicker lines
    const cols = {}; for (const k in stainCol) { const c = stainCol[k].clone().lerp(new THREE.Color('#dcebff'), 0.2).multiplyScalar(0.5); cols[k] = [c.r * 255, c.g * 255, c.b * 255]; } let bi = 0; const B = ch.bands, stain = (bp) => { if (!B.length) return cols.gneg; if (bp < B[bi][0]) bi = 0; while (bi < B.length - 1 && bp >= B[bi][1]) bi++; return cols[B[bi][3]] || cols.gneg; };
    for (const P of this.paths) {
      this.cut.add(this.tubeMesh(P, [[0, len, R * (small ? 0.017 : 0.014) * fat, stain]], step, small ? 3 : 4, this.loopMats.dna));
      const sp = [], kn = []; for (let bp = len * 0.004; bp < len * 0.996; bp += len / H * 0.045) { const o = P.scaffold(bp, []); sp.push(new THREE.Vector3(o[0], o[1], o[2])); }
      this.cut.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(sp), sp.length * 2, R * 0.042, 7), this.loopMats.scaf)); for (let i = 0; i < sp.length; i += 3) kn.push(sp[i]);
      const im = new THREE.InstancedMesh(new THREE.SphereGeometry(R * 0.078, 9, 7), this.loopMats.knob, kn.length), m4 = new THREE.Matrix4(); kn.forEach((q, i) => { m4.makeTranslation(q.x, q.y, q.z); im.setMatrixAt(i, m4); }); this.cut.add(im);
    }
    this.buildGenes(step, small ? 4 : 5);
  }
  tubeMesh(P, runs, step, rad, mat) { const T = tubes(P, runs, step, rad), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(T.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(T.nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(T.col, 3, true)); g.setIndex(new THREE.BufferAttribute(T.idx, 1)); return new THREE.Mesh(g, mat); }
  // a gene is drawn from its first to its last base; one shorter than 10 kb would be too thin to see and is drawn 10 kb long
  geneRun(g, r = 1) { const L = Math.max(10e3, g.len), c = new THREE.Color(g.color); return [Math.max(0, g.bp - L / 2), Math.min(this.chroms[this.c].len, g.bp + L / 2), this.R * (g.len > 150e3 ? 0.023 : 0.03) * this.fat * r, [c.r * 255, c.g * 255, c.b * 255]]; }
  buildGenes(step = innerWidth < 900 ? 9000 : 6000, rad = innerWidth < 900 ? 4 : 5) {
    if (this.geneMeshes) this.geneMeshes.forEach((m) => { this.cut.remove(m); m.geometry.dispose(); }); this.geneMeshes = []; if (!this.paths || !this.genes.length) return; const runs = this.genes.map((g) => this.geneRun(g));
    for (const P of this.paths) { const m = this.tubeMesh(P, runs, step, rad, this.loopMats.gene); this.cut.add(m); this.geneMeshes.push(m); }
    // points along every gene, to find the one under the pointer: at most 60 kb apart
    const pts = [], own = []; this.genes.forEach((g, i) => { const n = Math.max(1, Math.min(24, Math.ceil(g.len / 60e3))); g.at = this.paths.map((P) => { const o = P.point(g.bp, [0, 0, 0]); return new THREE.Vector3(o[0], o[1], o[2]); }); for (const P of this.paths) for (let k = 0; k < n; k++) { const o = P.point(g.bp - g.len / 2 + g.len * (k + 0.5) / n, [0, 0, 0]); pts.push(o[0], o[1], o[2]); own.push(i); } }); this.pk = { pts: new Float32Array(pts), own };
  }
  dropLoops() { this.cut.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); this.cut.clear(); for (const k in this.loopMats || {}) this.loopMats[k].dispose(); if (this.beadMat) this.beadMat.dispose(); this.loopsFor = -1; this.paths = null; this.geneMeshes = null; this.pk = null; this.beads = null; this.beadY = null; this.hot = null; this.hotG = null; this.markMesh = null; }
  // nucleosomes near the middle of the view, one drawn for about a hundred
  buildBeads(yc) {
    if (this.beads) { this.cut.remove(this.beads); this.beads.geometry.dispose(); } this.beadY = yc; const { H, R } = this, len = this.chroms[this.c].len, b0 = Math.max(0, (H / 2 - yc - 1.7) / H * len), b1 = Math.min(len, (H / 2 - yc + 1.7) / H * len), L = this.beadPts = []; for (const P of this.paths) for (let bp = b0; bp < b1; bp += 21e3) { const o = P.point(bp, [0, 0, 0]); L.push(new THREE.Vector3(o[0], o[1], o[2])); }
    this.beads = new THREE.InstancedMesh(new THREE.SphereGeometry(R * 0.025, 8, 6), this.beadMat, Math.max(1, L.length)); const m4 = new THREE.Matrix4(); L.forEach((q, i) => { m4.makeTranslation(q.x, q.y, q.z); this.beads.setMatrixAt(i, m4); }); this.cut.add(this.beads);
  }
  // one gene on both chromatids, brighter; and the stretch that was searched for, in gold
  setHot(g) { const k = g ? g.gi : -1; if (this.hotG === k) return; this.hotG = k; if (this.hot) this.hot.forEach((m) => { this.cut.remove(m); m.geometry.dispose(); }); this.hot = null; if (!g || !this.paths) return; if (!this.hotMat) this.hotMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, clippingPlanes: this.slabPlanes }); const r = this.geneRun(g, 1.9); this.hot = this.paths.map((P) => { const m = this.tubeMesh(P, [r], 5000, 6, this.hotMat); this.cut.add(m); return m; }); }
  setMark(q) { this.mark = q || null; if (this.markMesh) this.markMesh.forEach((m) => { this.cut.remove(m); m.geometry.dispose(); }); this.markMesh = null; if (!q || !this.paths) return; const mid = (q.a + q.b) / 2, L = Math.max(24e3, q.b - q.a), c = new THREE.Color('#e0a63c').multiplyScalar(0.8); this.markMesh = this.paths.map((P) => { const m = this.tubeMesh(P, [[Math.max(0, mid - L / 2), Math.min(P.len, mid + L / 2), this.R * 0.046 * this.fat, [c.r * 255, c.g * 255, c.b * 255]]], 6000, 6, this.loopMats.gene); this.cut.add(m); return m; }); }
  // the gene under the pointer while the DNA is in view: the nearest within a few pixels, those in front first
  pickGene(x, y) {
    if (!this.pk || !(this.inside || this.seeThrough)) return -1; const M = new THREE.Matrix4().multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse).multiply(this.group.matrixWorld).elements, { pts, own } = this.pk, W = innerWidth / 2, Hh = innerHeight / 2, lim = this.inside ? 7 : 11; let best = -1, bs = Infinity;
    const slab = !this.inside, h = this.cutH || 0, yc = this.cutY || 0;
    for (let i = 0, j = 0; i < own.length; i++, j += 3) { const a = pts[j], b = pts[j + 1], c = pts[j + 2]; if (slab && Math.abs(b - yc) > h) continue; const w = M[3] * a + M[7] * b + M[11] * c + M[15]; if (w <= 0) continue; const dx = ((M[0] * a + M[4] * b + M[8] * c + M[12]) / w + 1) * W - x, dy = (1 - (M[1] * a + M[5] * b + M[9] * c + M[13]) / w) * Hh - y, d = Math.hypot(dx, dy); if (d > lim) continue; const sc = d / lim + w * 1.2; if (sc < bs) { bs = sc; best = own[i]; } }
    return best < 0 ? -1 : this.genes[best].gi;
  }
  setInside(on) { this.inside = on; this.segb.forEach((b) => { const o = (b.dataset.v === 'dna') === on; b.classList.toggle('on', o); b.setAttribute('aria-pressed', o); }); if (on) { this.buildLoops(); if (this.mark) this.setMark(this.mark); this.warm(); } this.lastInteract = this.t; }
  show(c, genes) {
    this.c = c; const ch = this.chroms[c];
    this.body.clear();
    this.H = 22; this.R = 1.15;
    if (c === 24) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(6, 0.7, 24, 160), new THREE.MeshStandardMaterial({ color: '#ffb36b', emissive: '#ff8a3d', emissiveIntensity: 0.35, roughness: 0.4 }));
      this.body.add(ring); this.isMT = true;
    } else {
      this.isMT = false;
      [-1, 1].forEach((side) => this.body.add(new THREE.Mesh(chromatidGeo(ch, this.H, this.R, side, 1.0, 420, 26), this.mat)));
    }
    // labels that appear on zoom: band names (left of the chromosome) and gene names (right)
    this.bands = this.isMT ? [] : ch.bands.map((b, i) => ({ i, b0: b[0], b1: b[1], y: this.H / 2 - (b[0] + b[1]) / 2 / ch.len * this.H, y0: this.H / 2 - b[0] / ch.len * this.H, y1: this.H / 2 - b[1] / ch.len * this.H, name: `${ch.n}${b[2]}`, stain: b[3] }));
    this.labelHover = null; this.labelHoverEl = null;
    this.byGi = null; this.genes = (genes || []).map((g) => ({ ...g, y: this.H / 2 - g.bp / ch.len * this.H })).sort((a, b) => b.pri - a.pri || b.len - a.len);
    this.q.identity(); this.group.quaternion.identity(); this.inertia.x = this.inertia.y = 0; this.spinRate = 0.35; this.lastInteract = -10;
    this.dropLoops(); this.cutA = 0; this.cut.visible = false; this.setNoCut(); this.dnaA = this.inside && !this.isMT ? 1 : 0; this.seg.style.display = this.isMT ? 'none' : ''; if (this.inside && !this.isMT) { this.buildLoops(); if (this.mark) this.setMark(this.mark); }
    this.zoom = this.zoomT = 1; this.focus.set(0, 0, 0); this.focusT.set(0, 0, 0); this.geneEls.forEach((el) => { el._k = null; }); this.setOverlay(this.ov);
    this.fit(); this.camera.position.set(0, 0, this.camDist); clearTimeout(this.pre); this.pre = setTimeout(() => { if (this.c === c && this.paths == null) this.prepareCut(); }, 1800); // made ready while one looks at the whole chromosome
  }
  // patient overlay: ticks along the chromosome (they face the viewer) while the whole of it is in view; closer in, the
  // gene names take over, changed genes first
  setOverlay(ov, genes) {
    this.ov = ov && ov.on ? ov : null; if (this.tk) { this.scene.remove(this.tk); this.tk.dispose(); this.tk = null; } if (this.c == null) return;
    if (genes) { const ch = this.chroms[this.c]; this.byGi = null; this.genes = genes.map((g) => ({ ...g, y: this.H / 2 - g.bp / ch.len * this.H })).sort((a, b) => b.pri - a.pri || b.len - a.len); this.geneEls.forEach((el) => { el._k = null; }); this.labelHover = this.labelHoverEl = null; this._hk = null; if (this.paths) { this.setHot(null); this.buildGenes(); } }
    if (this.ov && !this.isMT) { this.tk = tickMesh(this.ov, this.c, this.chroms[this.c].len, 260, (u) => this.H / 2 - u * this.H, this.R * 2.75, 1.9, 0.07); if (this.tk) this.scene.add(this.tk); }
  }
  placeTicks() {
    const A = this.tkA = this.tk ? THREE.MathUtils.clamp((2.1 - this.zoom) / 0.6, 0, 1) : 0; if (!this.tk) return; this.tk.visible = A > 0.01; if (!this.tk.visible) return; this.tk.material.opacity = A;
    const a = new THREE.Vector3(0, 1, 0).applyQuaternion(this.q), v = this.camera.position.clone().sub(this.focus), x = new THREE.Vector3().crossVectors(a, v); if (x.lengthSq() < 1e-6) return; x.normalize();
    this.tk.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, a, new THREE.Vector3().crossVectors(x, a)));
  }
  fit() { this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix(); const th = Math.tan(THREE.MathUtils.degToRad(19)) * 2; this.camDist = Math.max((22 + 3) / (th * (innerHeight - 140) / innerHeight), 12 / (th * this.camera.aspect * 0.5)); }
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
    const old = this.zoomT, nz = THREE.MathUtils.clamp(old * Math.exp(-deltaY * 0.0016), 1, ZMAX);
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
    const Rc = this.isMT ? 7 : this.R * 2.8; let tExit = 0;
    for (let t = 0; t <= 60; t += 0.25) {
      P.set(f.x, f.y, f.z + t);
      let d;
      if (this.isMT) d = P.length(); else { const s = THREE.MathUtils.clamp(P.dot(a), -this.H / 2 - this.R, this.H / 2 + this.R); d = P.clone().addScaledVector(a, -s).length(); }
      if (d < Rc) tExit = t;
    }
    return THREE.MathUtils.clamp(this.camDist / (tExit + 2.2), 1, ZMAX);
  }
  // fill the view with one band
  zoomToBand(b) {
    const h = Math.max(0.04, Math.abs(b.y1 - b.y0));
    this.zoomT = THREE.MathUtils.clamp(25 * 0.42 / h, 1.6, ZMAX);
    this.group.updateMatrixWorld(); this.focusT.copy(this.group.localToWorld(new THREE.Vector3(0, b.y, 0)));
    this.keepOnChromosome(); this.lastInteract = this.t; this.inertia.x = this.inertia.y = 0;
  }
  // look inside at one spot: zoom in on the ring at bp until the chromatid opens (the cut-away), turning the cut-away on if needed
  zoomInAt(bp) {
    const y = this.H / 2 - bp / this.chroms[this.c].len * this.H;
    this.group.updateMatrixWorld(); this.focusT.copy(this.group.localToWorld(new THREE.Vector3(0, y, 0))); this.keepOnChromosome();
    this.prepareCut(); // build and upload the cut-away first, so the zoom runs without a pause
    this.zoomT = Math.max(this.zoomT, Math.min(5.8, this.zoomCap()));
    if (!this.cutOn) { this.cutOn = true; if (this.cbtn) this.cbtn.classList.add('on'); }
    this.lastInteract = this.t; this.inertia.x = this.inertia.y = 0; this.resetting = false;
  }
  // build the cut-away for the zoom target and draw it once off screen: its geometry goes to the GPU and its shaders compile
  // now, not halfway through the zoom
  prepareCut() { if (this.isMT || !this.renderer) return; const fresh = this.loopsFor !== this.c; this.buildLoops(); if (fresh) { if (this.mark) this.setMark(this.mark); this.warm(); } }
  warm() {
    if (!this.renderer) return; const R = this.renderer, vis = this.cut.visible; if (!this.warmRT) this.warmRT = new THREE.WebGLRenderTarget(8, 8);
    this.cut.visible = true; const prev = R.getRenderTarget(); R.setRenderTarget(this.warmRT); R.render(this.scene, this.camera); R.setRenderTarget(prev); this.cut.visible = vis;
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
    return THREE.MathUtils.clamp((this.H / 2 - sAx) / this.H, 0, 1) * this.chroms[this.c].len;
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
    const ch = this.chroms[this.c], yy = this.H / 2 - bp / ch.len * this.H;
    const [x, y] = this.project(yy); return { x, y, h: 0 };
  }
  updateCut(dt) {
    const wantD = this.inside && !this.isMT ? 1 : 0; this.dnaA += (wantD - this.dnaA) * Math.min(1, dt * 3.2); if (Math.abs(wantD - this.dnaA) < 0.004) this.dnaA = wantD;
    this.mat.transparent = this.dnaA > 0; this.mat.opacity = 1 - this.dnaA; this.mat.depthWrite = this.dnaA < 0.5; this.body.visible = this.dnaA < 0.99 || this.isMT; if (this.isMT) { this.mat.transparent = false; this.mat.opacity = 1; }
    const want = this.cutOn && !this.isMT ? Math.max(this.dnaA, smooth(3.0, 4.2, this.zoom)) : this.dnaA;
    this.cutA += (want - this.cutA) * Math.min(1, dt * 4);
    const L = this.cutLabs;
    if (this.cutA < 0.01) { this.cutAvoid = []; this.cut.visible = false; this.setNoCut(); for (const k in L) L[k].style.display = 'none'; this.cutCap.style.display = 'none'; this.infoBtn.style.display = 'none'; return; }
    const h = this.cutA * Math.min(2.0, 0.3 * 25 / this.zoom);
    const yc = THREE.MathUtils.clamp(this.group.worldToLocal(this.focus.clone()).y, -this.H / 2 + h + 0.5, this.H / 2 - h - 0.5);
    const ycT = THREE.MathUtils.clamp(this.group.worldToLocal(this.focusT.clone()).y, -this.H / 2 + 0.9, this.H / 2 - 0.9);
    this.prepareCut(); this.cutH = h; this.cutY = yc;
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
    const beadA = smooth(5.0, 6.3, this.zoom) * this.cutA; this.beadMat.opacity = beadA; if (beadA > 0.01 && (this.beadY == null || Math.abs(ycT - this.beadY) > 0.7)) this.buildBeads(ycT); if (this.beads) this.beads.visible = beadA > 0.01;
    this.infoBtn.style.display = this.cutA > 0.5 && this.capHidden ? '' : 'none';
    if (this.cutA > 0.5 && !this.capHidden) {
      const ch = this.chroms[this.c];
      if (this.cutCap._c !== this.c) { this.cutCap._c = this.c; this.cutCap.innerHTML = `<button class="cx" aria-label="Hide this note" title="Hide this note">×</button><p class="ccm"><u>Measured:</u> how far along the chromosome a gene lies. <u>Simulated:</u> the side it faces and its depth.</p><p class="ccl">Each chromatid is one thread of DNA from end to end, with all its genes in colour. A gene’s place along it is drawn true to about 1% of the length. The thread is folded into about ${Math.round(ch.len / 400e3).toLocaleString()} loops of 400 kb, each with loops of 80 kb, around a scaffold that turns once in 12 Mb. <span>Loop sizes: Gibcus et al., Science 2018 (Hi-C of dividing chicken cells). Genes under 10 kb are drawn 10 kb long.</span></p>`; this.cutCap.querySelector('.cx').onclick = () => this.setCapHidden(true); }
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
    const camL = this.group.worldToLocal(this.camera.position.clone()), H = this.H, len = this.chroms[this.c].len, at = (P, y) => { const o = P.scaffold((H / 2 - y) / H * len, []); return new THREE.Vector3(o[0], o[1], o[2]); };
    let part = null, best = Infinity; if (this.paths) for (const P of this.paths) { const d = at(P, yc).distanceTo(camL); if (d < best) { best = d; part = P; } }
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
    if (part && this.zoom > 2.4) {
      place(L.scaf, at(part, yc + h * 0.45), this.cutA > 0.4);
      let bb = null, bs = Infinity; if (this.beads) for (let i = 0; i < this.beadPts.length; i += 7) { const p = this.beadPts[i]; if (Math.abs(p.y - (yc - h * 0.55)) > h * 0.25) continue; const d = p.distanceTo(camL); if (d < bs) { bs = d; bb = p; } }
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
    this.updateCut(dt); this.placeTicks(); const beside = this.R * (1.5 + 2.95 * (this.tkA || 0)); // labels keep clear of the ticks
    const ch = this.chroms[this.c];
    // anatomy notes: only while the whole chromosome is in view and standing roughly upright
    const upright = new THREE.Vector3(0, 1, 0).applyQuaternion(this.q).y;
    const noteA = this.isMT ? 0 : THREE.MathUtils.clamp((1.35 - this.zoom) / 0.3, 0, 1) * THREE.MathUtils.clamp((Math.abs(upright) - 0.82) / 0.1, 0, 1);
    const cm = ch.cen ? (ch.cen[0] + ch.cen[1]) / 2 / ch.len : 0.5;
    const ys = [this.H / 2 - 0.3, this.H / 2 - cm * this.H / 2, this.H / 2 - cm * this.H, this.H / 2 - (cm + (1 - cm) / 2) * this.H, -this.H / 2 + 0.3, this.H / 2 - (cm + (1 - cm) * 0.75) * this.H];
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
    const inA = this.pk && !this.isMT ? THREE.MathUtils.clamp((this.cutA - 0.4) / 0.3, 0, 1) : 0, geneA = this.isMT ? 0 : Math.max(THREE.MathUtils.clamp((this.zoom - 2.0) / 0.6, 0, 1), this.inside ? inA : 0), vp = new THREE.Vector3(), cx0 = this.project(0)[0], maxG = this.zoom < 1.6 ? 26 : this.geneEls.length;
    const spot = (g) => { let b = null; for (const q of g.at) { if (!this.inside && Math.abs(q.y - this.cutY) > this.cutH * 0.98) return null; const w = this.group.localToWorld(vp.copy(q)).project(this.camera), x = (w.x * 0.5 + 0.5) * innerWidth, y = (-w.y * 0.5 + 0.5) * innerHeight; if (!b || x > b[0]) b = [x, y]; } return b; }; // of the two copies, the one nearer the names
    let ng = 0;
    if (geneA > 0.02) for (const g of this.genes) {
      if (ng >= maxG) break;
      const S = inA > 0.02 && g.at ? spot(g) : null; if (inA > 0.5 && !S) continue; const E = edge(g.y), x0 = E[0], off = E[2], ay = S ? S[1] : E[1], w = 12 + g.name.length * 7.4, ax = Math.min(W - w - 30, S ? Math.max(x0 + off, S[0] + 14) : x0 + off);
      if (ay < 54 || ay > Hh - 20 || !free(ax, ay - 8, w + 18, 16)) continue;
      const el = this.geneEls[ng++]; el.style.display = 'flex'; el.style.opacity = geneA;
      if (el._k !== g.gi) { el._k = g.gi; el._g = g; el.innerHTML = `<i></i><span style="color:${g.color}">${g.name}</span>`; }
      el.classList.toggle('hot', this.labelHover && this.labelHover.g === g);
      const I = el.firstChild, li = S ? Math.max(14, ax - S[0]) : 14; I.style.width = li.toFixed(0) + 'px'; I.style.marginLeft = (14 - li).toFixed(0) + 'px'; el.classList.toggle('at', !!S);
      el.style.transform = `translate(${ax.toFixed(1)}px,${ay.toFixed(1)}px) translate(0,-50%)`;
      geneRight = Math.max(geneRight, ax + w + 18);
    }
    for (let i = ng; i < this.geneEls.length; i++) this.geneEls[i].style.display = 'none';
    // hover: a gene or band label wins over the pointer on the chromosome itself
    if (this.labelHoverEl && this.labelHoverEl.style.display === 'none') this.labelHover = this.labelHoverEl = null;
    const p = this.pointer; let hov = null;
    if (this.labelHover) {
      const r = this.labelHoverEl.getBoundingClientRect(), L = this.labelHover;
      hov = L.kind === 'gene' ? { gi: L.g.gi, bp: L.g.bp, y: L.g.y, ax: r.right, ay: r.top + r.height / 2, side: 'right' }
        : { band: L.b, y: L.b.y, ax: r.left, ay: r.top + r.height / 2, side: 'left' };
    } else if (p && !this.dragging && (!this.canvas || document.elementFromPoint(p.x, p.y) === this.canvas)) {
      const pg = this.pickGene(p.x, p.y), bp = pg >= 0 ? (this.byGi || (this.byGi = new Map(this.genes.map((g) => [g.gi, g])))).get(pg).bp : this.bpAt(p.x, p.y);
      if (bp >= 0) hov = { bp, gi: pg >= 0 ? pg : undefined, y: this.H / 2 - bp / ch.len * this.H, ax: p.x, ay: p.y, side: 'right' };
    }
    this.hoverBp = hov && hov.bp != null && !this.labelHover ? hov.bp : -1;
    const showBand = hov && hov.band, onG = hov && hov.gi != null && this.pk && this.cutA > 0.5; this.hoverGi = onG ? hov.gi : -1;
    this.setHot(onG ? (this.byGi || (this.byGi = new Map(this.genes.map((g) => [g.gi, g])))).get(hov.gi) : null);
    this.bandSleeve.visible = !!showBand; this.bandEdges.forEach((r) => (r.visible = !!showBand));
    if (showBand) {
      const b = hov.band, h = Math.max(0.03, Math.abs(b.y1 - b.y0)), rr = this.R * 2.75;
      this.bandSleeve.position.set(0, b.y, 0); this.bandSleeve.scale.set(rr, h, rr);
      this.bandEdges[0].position.set(0, b.y0, 0); this.bandEdges[1].position.set(0, b.y1, 0); this.bandEdges.forEach((r) => r.scale.set(rr, rr, 1));
      this.bandSleeve.material.opacity = 0.13 + 0.05 * Math.sin(this.t * 4);
    }
    if (hov && (hoverInfo || this.bandInfo)) {
      if (!showBand) {
        this.ring.visible = !onG; this.ring.position.set(0, hov.y, 0);
        const tc = Math.abs((this.H / 2 - hov.y) / this.H - cm), s = this.R * (1.5 + 1.6 * smooth(0, 0.18, tc));
        this.ring.scale.set(s, s, 1); this.ring.material.opacity = 0.6 + 0.3 * Math.sin(this.t * 6);
      } else this.ring.visible = false;
      const key = showBand ? 'b' + hov.band.i : 'g' + (hov.gi ?? '') + ':' + Math.round(hov.bp / 2000);
      if (this._hk !== key) { this._hk = key; this.hl.innerHTML = showBand ? (this.bandInfo ? this.bandInfo(hov.band) : '') : hoverInfo(hov.bp, hov.gi); }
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
