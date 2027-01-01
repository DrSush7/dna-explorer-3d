// Opening zooms (~2 s), played over level 1: a human cell → into its nucleus, among the other organelles → into the chromosome
// territories, among the nuclear bodies → the chromosomes laid side by side (level 1). Relative sizes are roughly right
// (cell ~25 µm across, nucleus ~8 µm, mitochondria ~0.5 µm wide); the cell is cut away so its inside shows.
import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function fresnel(color, base, str, pow = 2) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uColor: { value: new THREE.Color(color) }, uBase: { value: base }, uStr: { value: str }, uPow: { value: pow }, uK: { value: 1 } },
    vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }',
    fragmentShader: 'uniform vec3 uColor; uniform float uBase, uStr, uPow, uK; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(1.0-abs(dot(normalize(vN),normalize(vV))), uPow); gl_FragColor = vec4(uColor, clamp((uBase+f*uStr)*uK, 0.0, 1.0)); }',
  });
}
const std = (color, opacity = 1, emissive = 0.12) => new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.05, transparent: true, opacity, emissive: new THREE.Color(color).multiplyScalar(emissive) });

// chromosome lengths (Mb, GRCh38) and where the territory lies: 0 toward the nuclear centre, 1 between, 2 toward the edge, as measured in human
// lymphoblasts (Boyle et al. 2001; weak or conflicting calls for 9, 12 and 20 count as 1; X and Y, weakly at the edge there, count as 2: X lies at the edge in fibroblasts too). Gene-rich ones tend to the centre
const CHR = [['1', 249, 0], ['2', 242, 2], ['3', 198, 2], ['4', 190, 2], ['5', 182, 1], ['6', 171, 1], ['7', 159, 2], ['8', 145, 2], ['9', 138, 1], ['10', 134, 1], ['11', 135, 2], ['12', 133, 1],
  ['13', 114, 2], ['14', 107, 1], ['15', 102, 1], ['16', 90, 0], ['17', 83, 0], ['18', 80, 2], ['19', 59, 0], ['20', 64, 1], ['21', 47, 1], ['22', 51, 0], ['X', 156, 2], ['Y', 57, 2]];

export class Opener {
  // ready(): level 1 is ready underneath ('left': another level is open already, so there is nothing to open up); reveal(k): 0…1, how far level 1 has emerged; done(): finished
  constructor({ ready, reveal, done }) {
    this.ready = ready; this.reveal = reveal; this.done = done;
    this.R = new THREE.WebGLRenderer({ antialias: true }); this.R.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    this.R.outputColorSpace = THREE.SRGBColorSpace; this.R.setSize(innerWidth, innerHeight);
    const box = this.box = document.createElement('div'); box.className = 'opener';
    box.appendChild(this.R.domElement);
    box.insertAdjacentHTML('beforeend', '<div class="olabels"></div><div class="ocap"><b></b><span></span></div><button class="oskip" type="button">Skip ›</button>');
    document.body.appendChild(box);
    this.labHost = box.querySelector('.olabels'); this.cap = box.querySelector('.ocap');
    box.querySelector('.oskip').onclick = (e) => { e.stopPropagation(); this.skip(); };
    box.addEventListener('click', () => this.skip());
    this.onKey = (e) => { if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') { e.preventDefault(); this.skip(); } };
    addEventListener('keydown', this.onKey, true);
    this.onResize = () => { this.R.setSize(innerWidth, innerHeight); this.cam.aspect = innerWidth / innerHeight; this.cam.updateProjectionMatrix(); };
    addEventListener('resize', this.onResize);
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color('#03142a'); this.scene.fog = new THREE.Fog('#03142a', 36, 80);
    this.cam = new THREE.PerspectiveCamera(46, innerWidth / innerHeight, 0.02, 200);
    this.scene.add(new THREE.HemisphereLight('#d6ecff', '#0a1f3d', 1.5));
    const d = new THREE.DirectionalLight('#ffffff', 1.9); d.position.set(8, 12, 14); this.scene.add(d);
    const d2 = new THREE.DirectionalLight('#5fb0ff', 0.8); d2.position.set(-10, -6, -8); this.scene.add(d2);
    this.labels = []; this.fadeA = []; this.N = V(-1.6, 0.4, -0.6); this.B0 = this.N.clone().add(V(0.35, 0.75, 6.0)); this.B1 = this.N.clone().add(V(0.2, 0.45, 4.7));
    this.build();
    box.style.visibility = 'hidden'; this.tS = -1; this.T0 = this.drift = 0; const go = () => { if (!this.over) this.raf = requestAnimationFrame(() => this.frame()); };
    if (this.R.extensions.has('KHR_parallel_shader_compile')) this.R.compileAsync(this.scene, this.cam).then(go, go); // its shaders, without stopping the page
    else { this.R.render(this.scene, this.cam); go(); }
  }
  label(text, at, t0, t1, cls = '') {
    const el = document.createElement('div'); el.className = 'olab ' + cls; el.innerHTML = `<i></i><span>${text}</span>`; this.labHost.appendChild(el);
    this.labels.push({ el, at, t0, t1 });
  }
  // cytoplasm objects fade out as the camera enters the nucleus
  cyto(obj) { obj.traverse((m) => { if (m.material) { m.material.transparent = true; m.userData.op = m.material.opacity; this.fadeA.push(m); } }); this.cell.add(obj); return obj; }

  build() {
    const r = rng(11), N = this.N, cell = this.cell = new THREE.Group(); this.scene.add(cell);
    // plasma membrane, cut away towards the viewer
    const cut = 0.9, ell = V(1, 0.8, 0.9);
    const mem = new THREE.Mesh(new THREE.SphereGeometry(10, 72, 54, Math.PI / 2 + cut, Math.PI * 2 - 2 * cut), fresnel('#7cc8ff', 0.05, 0.85, 2)); mem.scale.copy(ell);
    this.cyto(mem); this.memMat = mem.material;
    const cytosol = new THREE.Mesh(new THREE.SphereGeometry(9.8, 48, 36, Math.PI / 2 + cut, Math.PI * 2 - 2 * cut), std('#2a5d8f', 0.08)); cytosol.scale.copy(ell);
    cytosol.material.side = THREE.BackSide; cytosol.material.depthWrite = false; this.cyto(cytosol);
    const inCell = (p) => (p.x / 9.4) ** 2 + (p.y / 7.5) ** 2 + (p.z / 8.4) ** 2 < 1 && p.distanceTo(N) > 4.6;
    const spot = () => { for (;;) { const p = V((r() - 0.5) * 18, (r() - 0.5) * 14, (r() - 0.5) * 16); if (inCell(p)) return p; } };
    // nucleus: double envelope with pores (drawn sparser than the ~3,000 real ones), lamina underneath
    const nuc = this.nuc = new THREE.Group(); nuc.position.copy(N); this.scene.add(nuc);
    // the nucleus is cut away too, its opening towards the viewer (+z), so its inside shows
    const CUT = 0.9, capped = (rad, w, h) => { const g = new THREE.SphereGeometry(rad, w, h, 0, Math.PI * 2, CUT, Math.PI - CUT); g.rotateX(Math.PI / 2); return g; };
    this.env = [fresnel('#8fc2ff', 0.07, 0.9, 1.8), fresnel('#8fc2ff', 0.03, 0.5, 1.8)];
    nuc.add(new THREE.Mesh(capped(3.4, 64, 48), this.env[0]), new THREE.Mesh(capped(3.32, 48, 36), this.env[1]));
    const NP = 700, pores = new THREE.InstancedMesh(new THREE.TorusGeometry(0.045, 0.016, 5, 10), std('#9fc4ee', 0.7, 0.3), NP), m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
    let np = 0;
    for (let i = 0; i < NP; i++) {
      const u = Math.acos(1 - 2 * (i + 0.5) / NP), v = Math.PI * (1 + Math.sqrt(5)) * i, n = V(Math.sin(u) * Math.cos(v), Math.sin(u) * Math.sin(v), Math.cos(u));
      if (n.z > Math.cos(CUT) - 0.02) continue;
      q.setFromUnitVectors(V(0, 0, 1), n); m4.compose(n.clone().multiplyScalar(3.37), q, V(1, 1, 1)); pores.setMatrixAt(np++, m4);
    }
    pores.count = np;  nuc.add(pores);
    const lam = new THREE.Mesh(capped(3.26, 40, 30), new THREE.MeshBasicMaterial({ color: '#7fa8e8', wireframe: true, transparent: true, opacity: 0.06, depthWrite: false }));
    nuc.add(lam); this.lamMat = lam.material;
    // rough ER: sheets wrapping the nucleus (continuous with its outer membrane), studded with ribosomes
    const ribo = [];
    // (kept behind and beside the nucleus, clear of its opening towards the viewer)
    let er0 = null;
    for (let i = 0; i < 8; i++) {
      const rr = 3.85 + i * 0.26, e1 = V(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), e2 = V(r() - 0.5, r() - 0.5, r() - 0.5).cross(e1).normalize();
      let run = [];
      const flush = () => { if (run.length > 5) { const c = new THREE.CatmullRomCurve3(run); this.cyto(new THREE.Mesh(new THREE.TubeGeometry(c, run.length * 6, 0.11, 7), std('#4fb0d6', 0.72)));
        for (let k = 0; k < run.length * 5; k++) { const pnt = c.getPoint(r()); ribo.push(pnt.add(V(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(0.3))); } for (const q of run) { const sd = (q.x - N.x) ** 2 + (q.y - N.y) ** 2; if (q.z < N.z + 1 && (!er0 || sd > er0.sd)) { er0 = q.clone(); er0.sd = sd; } } } run = []; };
      for (let k = 0; k <= 64; k++) { const th = k / 64 * Math.PI * 2, d = e1.clone().multiplyScalar(Math.cos(th)).addScaledVector(e2, Math.sin(th)); d.y *= 0.85; if (d.z < 0.15) run.push(d.normalize().multiplyScalar(rr).add(N)); else flush(); }
      flush();
    }
    // smooth ER: a tubular network further out
    for (let i = 0; i < 6; i++) {
      const pts = [spot()]; for (let k = 0; k < 6; k++) { const p = pts[k].clone().add(V((r() - 0.5) * 3, (r() - 0.5) * 3, (r() - 0.5) * 3)); pts.push(inCell(p) ? p : pts[k].clone()); }
      this.cyto(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.07, 6), std('#6cc7c0', 0.6)));
    }
    // free ribosomes in the cytosol
    for (let i = 0; i < 1400; i++) ribo.push(spot());
    const rg = new THREE.BufferGeometry().setFromPoints(ribo);
    const dot = document.createElement('canvas'); dot.width = dot.height = 32; const cx = dot.getContext('2d'), gr = cx.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); cx.fillStyle = gr; cx.fillRect(0, 0, 32, 32);
    this.cyto(new THREE.Points(rg, new THREE.PointsMaterial({ color: '#ffe3a3', size: 0.07, map: new THREE.CanvasTexture(dot), transparent: true, opacity: 0.85, depthWrite: false })));
    // Golgi apparatus beside the nucleus, next to the centrosome; vesicles budding off its far (trans) face
    const Gp = N.clone().add(V(5.0, 1.8, 1.0)), golgi = new THREE.Group(); golgi.position.copy(Gp); golgi.rotation.set(0.2, -0.5, -0.6);
    for (let i = 0; i < 6; i++) { const g = new THREE.Mesh(new THREE.SphereGeometry(1.7 - i * 0.12, 32, 8, 0, Math.PI * 2, 0, 0.6), std('#e3a45c', 0.85)); g.scale.set(1, 0.32, 0.65); g.position.y = -i * 0.26; g.material.side = THREE.DoubleSide; golgi.add(g); }
    for (let i = 0; i < 9; i++) { const v = new THREE.Mesh(new THREE.SphereGeometry(0.12 + r() * 0.06, 12, 8), std('#f2c27e', 0.9)); v.position.set((r() - 0.5) * 2.6, -1.9 - r() * 0.6, (r() - 0.5) * 1.6); golgi.add(v); }
    this.cyto(golgi);
    // centrosome: two centrioles at right angles in a cloud of pericentriolar material; microtubules radiate from it
    const Cp = N.clone().add(V(3.9, -0.4, 2.2)), cen = new THREE.Group(); cen.position.copy(Cp);
    const ctr = new THREE.CylinderGeometry(0.1, 0.1, 0.42, 9, 1, true);
    const c1 = new THREE.Mesh(ctr, std('#c9f27a', 1, 0.4)), c2 = new THREE.Mesh(ctr, std('#c9f27a', 1, 0.4)); c2.rotation.x = Math.PI / 2; c2.position.set(0.18, 0.05, 0);
    cen.add(c1, c2, new THREE.Mesh(new THREE.SphereGeometry(0.45, 16, 12), std('#c9f27a', 0.12, 0.3))); this.cyto(cen);
    const mt = [];
    for (let i = 0; i < 70; i++) {
      const dir = V(r() - 0.5, r() - 0.5, r() - 0.5).normalize(); let p = Cp.clone(); const bend = V(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(0.06);
      for (let k = 0; k < 40; k++) { const nx = p.clone().addScaledVector(dir, 0.3); dir.add(bend).normalize(); if (!((nx.x / 9.6) ** 2 + (nx.y / 7.7) ** 2 + (nx.z / 8.6) ** 2 < 1) || nx.distanceTo(N) < 3.6) break; mt.push(p, nx); p = nx; }
    }
    this.cyto(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(mt), new THREE.LineBasicMaterial({ color: '#9fe3ff', transparent: true, opacity: 0.22, depthWrite: false })));
    // mitochondria (~0.5 µm wide, 1–3 µm long): outer membrane, matrix, folded cristae
    const mitoAt = [];
    for (let i = 0; i < 12; i++) {
      const g = new THREE.Group(), len = 1.0 + r() * 1.3; g.position.copy(spot()); g.rotation.set(r() * 3, r() * 3, r() * 3);
      g.add(new THREE.Mesh(new THREE.CapsuleGeometry(0.42, len, 8, 16), fresnel('#ff8a65', 0.12, 0.9, 1.6)));
      const mx = new THREE.Mesh(new THREE.CapsuleGeometry(0.34, len - 0.05, 6, 12), std('#a8462f', 0.55)); g.add(mx);
      for (let k = 0; k < 5; k++) { const cr = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.03, 14), std('#ffb08c', 0.8, 0.2)); cr.position.y = (k / 4 - 0.5) * len * 0.85; cr.scale.set(1, 1, 0.55); g.add(cr); }
      this.cyto(g); mitoAt.push(g.position);
    }
    // lysosomes, peroxisomes, vesicles
    const lys = []; for (let i = 0; i < 9; i++) { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28 + r() * 0.2, 2), std('#c58bff', 0.9, 0.25)); m.position.copy(spot()); this.cyto(m); lys.push(m.position); }
    for (let i = 0; i < 8; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.2 + r() * 0.1, 14, 10), std('#7fe0a0', 0.85, 0.25)); m.position.copy(spot()); this.cyto(m); }
    for (let i = 0; i < 26; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.1 + r() * 0.08, 10, 8), std('#bfe8ff', 0.6)); m.position.copy(spot()); this.cyto(m); }

    // ── inside the nucleus
    // nucleoli: dense, granular, where ribosomal RNA genes are transcribed (1–4 per nucleus)
    const noise = (geo, a, ph = r() * 9) => { const p = geo.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const u = v.clone().normalize(); v.multiplyScalar(1 + a * 0.5 * (Math.sin(u.x * 5.1 + ph) * Math.sin(u.y * 4.3 + ph * 0.7) + 0.6 * Math.sin(u.z * 7.7 + u.x * 3.1 + ph * 1.3))); p.setXYZ(i, v.x, v.y, v.z); } geo.computeVertexNormals(); return geo; };
    const nuo = [V(0.9, 0.7, -0.9), V(-1.3, -0.8, -0.2)];
    nuo.forEach((p, i) => { const m = new THREE.Mesh(noise(new THREE.IcosahedronGeometry(i ? 0.5 : 0.78, 3), 0.18), std('#f0b45a', 0.95, 0.25)); m.position.copy(p); nuc.add(m); });
    // nuclear speckles (splicing-factor stores), Cajal bodies, PML bodies — in the space between territories
    const free = (min) => { for (;;) { const p = V((r() - 0.5) * 5.6, (r() - 0.5) * 5.6, (r() - 0.5) * 5.6); if (p.length() < 2.9 && nuo.every((c) => c.distanceTo(p) > min)) return p; } };
    const spk = []; for (let i = 0; i < 22; i++) { const m = new THREE.Mesh(noise(new THREE.IcosahedronGeometry(0.12 + r() * 0.14, 3), 0.3), std('#ff7fb8', 0.9, 0.3)); m.position.copy(free(1.0)); nuc.add(m); spk.push(m.position); }
    const caj = []; for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), std('#7fffd4', 0.95, 0.4)); m.position.copy(free(1.1)); nuc.add(m); caj.push(m.position); }
    const pml = []; for (let i = 0; i < 12; i++) { const m = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.025, 6, 12), std('#ffd27f', 0.95, 0.4)); m.position.copy(free(0.9)); m.rotation.set(r() * 3, r() * 3, 0); nuc.add(m); pml.push(m.position); }
    // 46 chromosome territories (46,XY): each a tangle of chromatin filling its own region; homologues share a colour
    const T = []; CHR.forEach(([n, mb, cls], i) => { for (let h = 0; h < (n === 'X' || n === 'Y' ? 1 : 2); h++) T.push({ n, i, rad: 0.36 + 0.46 * Math.cbrt(mb / 249), want: [1.0, 1.7, 2.3][cls], p: V(r() - 0.5, r() - 0.5, r() - 0.5).normalize().multiplyScalar(0.6 + r() * 2.0) }); });
    for (let it = 0; it < 160; it++) for (const a of T) {
      const L = a.p.length() || 1; a.p.multiplyScalar(1 + (a.want - L) / L * 0.08);
      for (const b of T) if (a !== b) { const d = a.p.distanceTo(b.p), m = (a.rad + b.rad) * 0.85; if (d < m) a.p.addScaledVector(a.p.clone().sub(b.p).normalize(), (m - d) * 0.25); }
      for (const c of nuo) { const d = a.p.distanceTo(c), m = a.rad * 0.7 + 0.7; if (d < m) a.p.addScaledVector(a.p.clone().sub(c).normalize(), (m - d) * 0.3); }
      if (a.p.length() > 3.1 - a.rad) a.p.setLength(3.1 - a.rad);
    }
    this.terr = [];
    T.forEach((a) => {
      const col = new THREE.Color().setHSL((a.i * 0.618) % 1, 0.62, 0.6), pts = []; let x = a.p.clone();
      for (let k = 0; k < 110; k++) { x = x.clone().add(V(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(0.22)); if (x.distanceTo(a.p) > a.rad) x.sub(a.p).setLength(a.rad * 0.9).add(a.p); if (x.length() > 3.15) x.setLength(3.1); pts.push(x); }
      const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 260, 0.04, 5), std(col, 0.95, 0.22)); nuc.add(m); this.terr.push(m);
    });
    this.T = T;

  }
  caption(b, s) { if (this.capB === b) return; this.capB = b; this.cap.querySelector('b').textContent = b; this.cap.querySelector('span').textContent = s; this.cap.classList.remove('in'); void this.cap.offsetWidth; this.cap.classList.add('in'); }
  skip() { this.skipping = true; }
  // Two quick zooms, ~2 s in all: 0–0.9 s from the cell into its nucleus, 0.9–2 s into a chromosome territory as the chromosomes
  // emerge. It starts while the data still load (the loading bar shows under it) and waits inside the nucleus until level 1 is ready.
  frame() {
    const now = performance.now(), N = this.N, cam = this.cam;
    const dt = this.tS < 0 ? 0 : (now - this.tS) / 1000, ok = this.ready(); if (ok === 'left') return this.end(); if (this.tS < 0) this.box.style.visibility = 'visible'; this.tS = now;
    if (ok) this.T0 += dt; // wall clock: never long, even on a slow device
    else { this.T0 = Math.min(0.95, this.T0 + Math.min(dt, 0.05)); this.drift += Math.min(dt, 0.05); } // still loading: no jump over a busy moment, and a wait inside the nucleus
    if (ok && this.skipping && this.T0 < 1.6) this.T0 = 1.6; // skip: straight to the last 0.4 s
    const t = typeof window.__openerT === 'number' ? window.__openerT : this.T0;
    const k1 = ease(Math.min(1, t / 0.9)), pos = V(0, 4.5, 37).lerp(this.B1, k1), look = V(0, 0, 0).lerp(N, Math.min(1, k1 * 1.4));
    this.caption(t < 0.75 ? 'A human cell' : t < 1.45 ? 'Its nucleus' : 'Its chromosomes', '');
    const fc = 1 - sm(0.4, 0.85, t);
    for (const m of this.fadeA) m.material.opacity = m.userData.op * fc;
    this.memMat.uniforms.uK.value = fc; this.cell.visible = fc > 0.01;
    if (t > 0.9) {
      if (!this.tg) { const dir = look.clone().sub(pos).normalize(); let best = -1; for (const x of this.T) { const w = N.clone().add(x.p), v = w.clone().sub(pos), L = v.length(), c = v.dot(dir) / L; if (L > 0.9 && c > best) { best = c; this.tg = w; } } }
      const e = ease(Math.min(1, (t - 0.9) / 1.0));
      pos.lerp(this.tg.clone().addScaledVector(pos.clone().sub(this.tg).normalize(), 0.45), e * 0.95); look.lerp(this.tg, e);
      this.R.domElement.style.transform = `scale(${(1 + e * 0.8).toFixed(4)})`; this.box.style.opacity = String(1 - sm(1.35, 2.0, t));
      this.reveal(sm(1.15, 2.0, t));
    }
    const sw = Math.sin(this.drift * 0.7) * 0.22 * sm(0, 1.5, this.drift) * (1 - sm(1.0, 1.9, t)); pos.x += sw; pos.y += sw * 0.3; // a slow sway while it waits
    cam.position.copy(pos); cam.lookAt(look);
    this.R.render(this.scene, cam);
    if (t >= 2.0) return this.end();
    this.raf = requestAnimationFrame(() => this.frame());
  }
  end() {
    this.over = true;
    cancelAnimationFrame(this.raf); removeEventListener('keydown', this.onKey, true); removeEventListener('resize', this.onResize);
    this.reveal(1);
    this.scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    this.R.dispose(); this.R.forceContextLoss(); this.box.remove(); this.done();
  }
}
