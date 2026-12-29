// A stylised, cut-away human cell with named regions that can be highlighted.
import * as THREE from 'three';

const LEVEL_GLOW = [0.12, 0.45, 1.0, 1.55, 2.3];
const LEVEL_PARTICLES = [3, 12, 28, 60, 120];
const LEVEL_SAT = [0.15, 0.6, 1, 1, 1];

function fresnelMat(color, base = 0.04, str = 0.75, pow = 2.2) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uColor: { value: new THREE.Color(color) }, uBase: { value: base }, uStr: { value: str }, uPow: { value: pow }, uGlow: { value: 0 }, uDim: { value: 1 } },
    vertexShader: `varying vec3 vN; varying vec3 vV;
      void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `uniform vec3 uColor; uniform float uBase, uStr, uPow, uGlow, uDim; varying vec3 vN; varying vec3 vV;
      void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), uPow);
        float a = clamp((uBase + f*uStr) * uDim + uGlow*(0.12 + f*0.55), 0.0, 1.0);
        gl_FragColor = vec4(uColor*(1.0 + uGlow*1.4), a); }`,
  });
}
function stdMat(color, opacity = 0.9) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.05, transparent: true, opacity, emissive: new THREE.Color(color).multiplyScalar(0.08) });
}

export class CellScene {
  constructor() {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.canvas = this.renderer.domElement;
    this.canvas.className = 'cellcanvas';
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(38, 1.6, 0.1, 200);
    this.camera.position.set(0, 6, 34);
    this.scene.add(new THREE.HemisphereLight('#cfe8ff', '#0b2040', 1.4));
    const d = new THREE.DirectionalLight('#ffffff', 1.8); d.position.set(8, 12, 14); this.scene.add(d);
    const d2 = new THREE.DirectionalLight('#5fb0ff', 0.8); d2.position.set(-10, -6, -8); this.scene.add(d2);
    this.root = new THREE.Group(); this.scene.add(this.root);
    this.regions = {};
    this.camTarget = new THREE.Vector3(); this.camLook = new THREE.Vector3(); this.camDist = 34;
    this.camPosT = new THREE.Vector3(0, 6, 34); this.lookT = new THREE.Vector3();
    this.active = ['cyto']; this.color = new THREE.Color('#3fd4ff'); this.level = 2; this.t = 0;
    this.drag = null; this.yaw = 0; this.yawT = 0; this.pitch = 0;
    this.build();
    this.bindDrag();
  }

  reg(key, obj, kind, base) {
    (this.regions[key] ||= { meshes: [] }).meshes.push(obj);
    obj.userData.kind = kind; obj.userData.base = base;
    obj.traverse?.(() => {});
    this.root.add(obj);
    return obj;
  }

  build() {
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    // ── cell membrane with a cut-away facing the viewer
    const cut = 0.85;
    const memGeo = new THREE.SphereGeometry(10, 72, 54, Math.PI / 2 + cut, Math.PI * 2 - 2 * cut);
    const mem = new THREE.Mesh(memGeo, fresnelMat('#7cc8ff', 0.05, 0.85, 2.0)); mem.scale.set(1, 0.8, 0.9);
    this.reg('pm', mem, 'fresnel', { color: '#7cc8ff', str: 0.85, base: 0.05 });
    const rimGeo = new THREE.SphereGeometry(10.05, 72, 54, Math.PI / 2 + cut, Math.PI * 2 - 2 * cut);
    const rim = new THREE.Mesh(rimGeo, new THREE.MeshBasicMaterial({ color: '#9fd8ff', wireframe: true, transparent: true, opacity: 0.035 }));
    rim.scale.copy(mem.scale); this.root.add(rim);
    const cyto = new THREE.Mesh(new THREE.SphereGeometry(9.7, 48, 36, Math.PI / 2 + cut, Math.PI * 2 - 2 * cut), stdMat('#2a5d8f', 0.07));
    cyto.scale.copy(mem.scale); cyto.material.depthWrite = false; cyto.material.side = THREE.BackSide;
    this.reg('cyto', cyto, 'std', { color: '#2a5d8f', opacity: 0.07 });

    // ── nucleus
    const N = V(-2.4, 0.5, -0.8);
    const env = new THREE.Mesh(new THREE.SphereGeometry(3.4, 48, 36), fresnelMat('#8fc2ff', 0.06, 0.9, 1.8)); env.position.copy(N);
    this.reg('nenv', env, 'fresnel', { color: '#8fc2ff', str: 0.9, base: 0.06 });
    const pores = new THREE.InstancedMesh(new THREE.TorusGeometry(0.16, 0.05, 6, 12), stdMat('#cfe6ff', 0.9), 60);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s1 = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
    for (let i = 0; i < 60; i++) {
      const u = Math.acos(1 - 2 * (i + 0.5) / 60), v = Math.PI * (1 + Math.sqrt(5)) * i;
      const n = V(Math.sin(u) * Math.cos(v), Math.cos(u), Math.sin(u) * Math.sin(v));
      p.copy(n).multiplyScalar(3.4).add(N); q.setFromUnitVectors(V(0, 0, 1), n); m4.compose(p, q, s1); pores.setMatrixAt(i, m4);
    }
    this.reg('nenv', pores, 'std', { color: '#cfe6ff', opacity: 0.9 });
    const npl = new THREE.Mesh(new THREE.SphereGeometry(3.25, 32, 24), stdMat('#3d6fb3', 0.08)); npl.position.copy(N); npl.material.depthWrite = false;
    this.reg('nucleus', npl, 'std', { color: '#3d6fb3', opacity: 0.08 });
    const rnd = mulberry(7);
    for (let c = 0; c < 7; c++) {
      const pts = []; let x = V((rnd() - 0.5) * 3, (rnd() - 0.5) * 3, (rnd() - 0.5) * 3);
      for (let k = 0; k < 9; k++) { x = x.clone().add(V((rnd() - 0.5) * 2.2, (rnd() - 0.5) * 2.2, (rnd() - 0.5) * 2.2)); if (x.length() > 2.6) x.setLength(2.4); pts.push(x.clone().add(N)); }
      const t = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, 0.11, 6, false), stdMat('#6d8fe0', 0.85));
      this.reg('chromatin', t, 'std', { color: '#6d8fe0', opacity: 0.85 });
    }
    const nuo = new THREE.Mesh(new THREE.IcosahedronGeometry(1.05, 3), stdMat('#3f5fc4', 0.95)); nuo.position.copy(N).add(V(0.9, 0.9, 0.9));
    this.reg('nucleolus', nuo, 'std', { color: '#3f5fc4', opacity: 0.95 });
    for (let i = 0; i < 7; i++) {
      const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28 + rnd() * 0.12, 1), stdMat('#b7c8ff', 0.9));
      b.position.copy(N).add(V((rnd() - 0.5) * 3.6, (rnd() - 0.5) * 3.6, (rnd() - 0.5) * 3.6).clampLength(0, 2.6));
      this.reg('speckle', b, 'std', { color: '#b7c8ff', opacity: 0.9 });
    }
    // ── endoplasmic reticulum: folded sheets wrapping the nucleus, studded with ribosomes
    const riboOnER = [];
    for (let i = 0; i < 4; i++) {
      const r = 4.1 + i * 0.55;
      const tor = new THREE.Mesh(new THREE.TorusGeometry(r, 0.16, 8, 120, Math.PI * (1.15 + 0.15 * i)), stdMat('#4fb0d6', 0.75));
      tor.position.copy(N); tor.rotation.set(0.5 + i * 0.35, -0.6 + i * 0.5, 0.3 * i);
      this.reg('er', tor, 'std', { color: '#4fb0d6', opacity: 0.75 });
      tor.updateMatrixWorld();
      for (let k = 0; k < 26; k++) { const a = rnd() * Math.PI * (1.15 + 0.15 * i); riboOnER.push(V(Math.cos(a) * r, Math.sin(a) * r, 0.18).applyMatrix4(tor.matrixWorld)); }
    }
    // ── Golgi: a stack of curved cisternae
    const Gp = V(3.4, 2.7, 0.9);
    for (let i = 0; i < 5; i++) {
      const g = new THREE.Mesh(new THREE.SphereGeometry(2.0 - i * 0.18, 32, 8, 0, Math.PI * 2, 0, 0.55), stdMat('#e3a45c', 0.85));
      g.scale.set(1, 0.35, 0.7); g.position.copy(Gp).add(V(0, -i * 0.33, 0)); g.rotation.z = -0.5; g.material.side = THREE.DoubleSide;
      this.reg('golgi', g, 'std', { color: '#e3a45c', opacity: 0.85 });
    }
    // ── mitochondria: outer membrane, cristae, matrix
    const mitoPos = [[4.6, -1.6, 1.7, 0.3], [-1.2, -4.3, 1.9, 1.2], [1.9, -3.6, -2.1, -0.4], [5.3, 1.2, -1.9, 0.9], [-6.0, -2.4, 0.9, 1.9], [0.2, 4.4, 2.2, 2.4]];
    mitoPos.forEach(([x, y, z, rot], i) => {
      const grp = new THREE.Group(); grp.position.set(x, y, z); grp.rotation.set(rot * 0.7, rot, rot * 0.4);
      const om = new THREE.Mesh(new THREE.CapsuleGeometry(0.75, 1.9, 8, 18), fresnelMat('#ff8a65', 0.08, 0.9, 1.6));
      const mx = new THREE.Mesh(new THREE.CapsuleGeometry(0.62, 1.75, 6, 14), stdMat('#9c3f2c', 0.35));
      mx.material.depthWrite = false;
      grp.add(om, mx);
      const cr = [];
      for (let k = 0; k < 6; k++) {
        const c = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.07, 6, 18, Math.PI * 1.4), stdMat('#ffb38a', 0.95));
        c.position.y = -1.05 + k * 0.42; c.rotation.set(Math.PI / 2, 0, k * 1.1); grp.add(c); cr.push(c);
      }
      this.root.add(grp);
      this.regions.mito_om ||= { meshes: [] }; this.regions.mito_om.meshes.push(om); om.userData = { kind: 'fresnel', base: { color: '#ff8a65', str: 0.9, base: 0.08 } };
      this.regions.mito_mx ||= { meshes: [] }; this.regions.mito_mx.meshes.push(mx); mx.userData = { kind: 'std', base: { color: '#9c3f2c', opacity: 0.35 } };
      this.regions.mito_im ||= { meshes: [] };
      cr.forEach((c) => { this.regions.mito_im.meshes.push(c); c.userData = { kind: 'std', base: { color: '#ffb38a', opacity: 0.95 } }; });
      if (i === 0) { this.focusMito = grp; }
    });
    this.regions.mito = { meshes: [...this.regions.mito_om.meshes, ...this.regions.mito_mx.meshes, ...this.regions.mito_im.meshes] };
    // ── small organelles
    const ball = (key, pos, r, col, op = 0.9, detail = 2) => {
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, detail), stdMat(col, op)); m.position.set(...pos);
      return this.reg(key, m, 'std', { color: col, opacity: op });
    };
    [[2.4, 0.4, 3.2], [-4.2, 3.6, 1.4], [6.1, -0.4, 1.2], [-0.6, -1.8, 3.9]].forEach((q2) => ball('lyso', q2, 0.55, '#a274e0'));
    [[-3.6, -4.5, -1.0], [3.9, -4.1, 0.3], [1.0, 1.7, 3.7]].forEach((q2) => {
      ball('perox', q2, 0.42, '#6fdca3', 0.55);
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.2), stdMat('#d8ffe8', 0.95)); core.position.set(...q2); this.reg('perox', core, 'std', { color: '#d8ffe8', opacity: 0.95 });
    });
    [[6.3, -3.0, -0.6], [-6.5, 1.1, -1.3]].forEach((q2) => ball('lipid', q2, 0.85, '#f4d36a', 0.92, 3));
    [[7.3, 1.9, 1.4], [-1.1, 6.0, 1.0], [2.1, -6.1, 0.6], [-6.9, -3.4, -1.0]].forEach((q2) => {
      ball('endo', q2, 0.5, '#74c9b6', 0.5);
      for (let k = 0; k < 3; k++) ball('endo', [q2[0] + (rnd() - 0.5) * 0.4, q2[1] + (rnd() - 0.5) * 0.4, q2[2] + (rnd() - 0.5) * 0.4], 0.12, '#c9fff3', 0.95, 1);
    });
    for (let i = 0; i < 16; i++) {
      const a = rnd() * Math.PI * 2, base = i < 8 ? Gp.clone().add(V(Math.cos(a) * 2.2, -1.2 + rnd() * 1.4, Math.sin(a) * 1.4)) : V((rnd() - 0.5) * 14, (rnd() - 0.5) * 11, (rnd() - 0.3) * 10).clampLength(0, 7.4);
      ball('vesicle', base.toArray(), 0.2 + rnd() * 0.08, '#cfe0ff', 0.92, 1);
    }
    // ── centrosome & microtubules (cytoskeleton)
    const C = V(0.9, -1.3, 1.5);
    [[0, 0, 0], [Math.PI / 2, 0, 0]].forEach((r) => {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.62, 12), stdMat('#ef9cc4', 0.95)); c.position.copy(C); c.rotation.set(...r);
      this.reg('centro', c, 'std', { color: '#ef9cc4', opacity: 0.95 });
    });
    for (let i = 0; i < 22; i++) {
      const dir = V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.3).normalize();
      const end = C.clone().addScaledVector(dir, 7.5); end.set(end.x, end.y * 0.82, end.z * 0.88); end.clampLength(0, 8.6);
      const mid = C.clone().lerp(end, 0.5).add(V((rnd() - 0.5) * 1.5, (rnd() - 0.5) * 1.5, (rnd() - 0.5) * 1.5));
      const t = new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(C, mid, end), 24, 0.035, 4), stdMat('#8fb8e6', 0.55));
      this.reg('cytosk', t, 'std', { color: '#8fb8e6', opacity: 0.55 });
    }
    // ── ribosomes (free + ER-bound)
    const nR = 260 + riboOnER.length;
    const ribo = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.075, 0), stdMat('#e2efff', 0.95), nR);
    for (let i = 0; i < nR; i++) {
      if (i < riboOnER.length) p.copy(riboOnER[i]);
      else { p.set((rnd() - 0.5) * 17, (rnd() - 0.5) * 13, (rnd() - 0.5) * 15); if (p.clone().divide(V(1, 0.8, 0.9)).length() > 8.8 || p.distanceTo(N) < 3.8) { i--; continue; } }
      m4.compose(p, q.identity(), s1); ribo.setMatrixAt(i, m4);
    }
    this.reg('ribosome', ribo, 'std', { color: '#e2efff', opacity: 0.95 });
    // ── cilium on top
    const cil = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 4.2, 6, 12), stdMat('#9fe0d0', 0.9)); cil.position.set(-0.8, 10.0, 0.4); cil.rotation.z = 0.12;
    this.reg('cilium', cil, 'std', { color: '#9fe0d0', opacity: 0.9 });
    const bb = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.5, 10), stdMat('#c8fff2', 0.95)); bb.position.set(-0.6, 7.75, 0.4);
    this.reg('cilium', bb, 'std', { color: '#c8fff2', opacity: 0.95 });
    // ── synapse: a nerve-like projection ending in a terminal full of vesicles
    const axon = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(9.4, -1.4, 0), V(12, -2.2, 0.4), V(14.6, -2.0, -0.2)]), 40, 0.55, 12), fresnelMat('#b6a6ff', 0.06, 0.8, 1.8));
    this.reg('synapse', axon, 'fresnel', { color: '#b6a6ff', str: 0.8, base: 0.06 });
    const bouton = new THREE.Mesh(new THREE.SphereGeometry(1.35, 32, 24), fresnelMat('#b6a6ff', 0.06, 0.85, 1.8)); bouton.position.set(15.6, -2.1, -0.2);
    this.reg('synapse', bouton, 'fresnel', { color: '#b6a6ff', str: 0.85, base: 0.06 });
    for (let i = 0; i < 9; i++) {
      const v = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 1), stdMat('#ddd6ff', 0.95));
      v.position.set(15.6 + (rnd() - 0.4) * 1.6, -2.1 + (rnd() - 0.5) * 1.6, -0.2 + (rnd() - 0.5) * 1.6);
      this.reg('synapse', v, 'std', { color: '#ddd6ff', opacity: 0.95 });
    }
    // ── junctions: a patch of protein bridges on the left edge
    for (let i = 0; i < 9; i++) {
      const j = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.4, 6), stdMat('#ffc890', 0.95));
      j.position.set(-9.9, -1.6 + (i % 3) * 0.7, -0.8 + Math.floor(i / 3) * 0.7); j.rotation.z = Math.PI / 2;
      this.reg('junction', j, 'std', { color: '#ffc890', opacity: 0.95 });
    }
    // ── extracellular matrix under the cell
    for (let i = 0; i < 9; i++) {
      const pts = []; for (let k = 0; k < 6; k++) pts.push(V(-14 + k * 5.6, -9.6 - rnd() * 1.6, -6 + i * 1.5 + (rnd() - 0.5) * 1.2));
      const f = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.12, 6), stdMat('#cdb07e', 0.75));
      this.reg('ecm', f, 'std', { color: '#cdb07e', opacity: 0.75 });
    }
    // ── secreted molecules drifting away from the cell
    const sp = new Float32Array(160 * 3);
    for (let i = 0; i < 160; i++) { const d = V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize().multiplyScalar(11 + rnd() * 6); sp.set([d.x, d.y * 0.85, d.z], i * 3); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    const secr = new THREE.Points(sg, new THREE.PointsMaterial({ color: '#ffd27f', size: 0.32, transparent: true, opacity: 0.35, depthWrite: false }));
    this.reg('secreted', secr, 'points', { color: '#ffd27f', opacity: 0.35 });
    this.secr = secr;

    // centres
    for (const k in this.regions) {
      const box = new THREE.Box3();
      this.regions[k].meshes.forEach((m) => { m.updateWorldMatrix(true, true); box.expandByObject(m); });
      const sph = box.getBoundingSphere(new THREE.Sphere());
      this.regions[k].center = sph.center; this.regions[k].radius = sph.radius;
    }
    // focus overrides for distributed regions
    const fm = this.focusMito; fm.updateWorldMatrix(true, true);
    const fc = new THREE.Vector3().setFromMatrixPosition(fm.matrixWorld);
    ['mito', 'mito_im', 'mito_om', 'mito_mx'].forEach((k) => { this.regions[k].center = fc.clone(); this.regions[k].radius = 2.2; });
    this.regions.pm.radius = 12; this.regions.cyto.radius = 11; this.regions.secreted.center.set(0, 0, 0); this.regions.secreted.radius = 15;
    this.regions.ribosome.center.copy(N).add(V(2.5, -1, 2)); this.regions.ribosome.radius = 4;
    this.regions.vesicle.center.copy(Gp); this.regions.vesicle.radius = 4;
    this.regions.cytosk.center.copy(C); this.regions.cytosk.radius = 8;
    this.regions.lyso.radius = Math.min(this.regions.lyso.radius, 7);

    // activity sparks around the highlighted region
    const n = 140, pa = new Float32Array(n * 3), seed = new Float32Array(n);
    for (let i = 0; i < n; i++) { const d = V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize().multiplyScalar(0.4 + rnd()); pa.set([d.x, d.y, d.z], i * 3); seed[i] = rnd(); }
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pa, 3)); pg.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    this.sparkMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uColor: { value: new THREE.Color('#ffffff') }, uT: { value: 0 }, uScale: { value: 2 }, uPR: { value: this.renderer.getPixelRatio() } },
      vertexShader: `uniform float uT, uScale, uPR; attribute float aSeed; varying float vA;
        void main(){ vec3 p = position * uScale; float a = uT*(0.3+aSeed*0.6) + aSeed*6.28;
          p.xz = mat2(cos(a), -sin(a), sin(a), cos(a)) * p.xz; p.y += sin(uT*1.3 + aSeed*12.0)*0.25*uScale;
          vec4 mv = modelViewMatrix * vec4(p,1.0); gl_Position = projectionMatrix*mv;
          gl_PointSize = (10.0 + aSeed*12.0) * uPR * 4.0 / max(-mv.z, 1.0); vA = 0.5 + 0.5*sin(uT*3.0 + aSeed*20.0); }`,
      fragmentShader: `uniform vec3 uColor; varying float vA; void main(){ float d = length(gl_PointCoord-0.5); float a = smoothstep(0.5,0.0,d); gl_FragColor = vec4(uColor, a*vA); }`,
    });
    this.sparks = new THREE.Points(pg, this.sparkMat); this.sparks.frustumCulled = false; this.root.add(this.sparks);
    this.applyStyles();
  }

  bindDrag() {
    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => { this.drag = { x: e.clientX, y: e.clientY }; c.setPointerCapture(e.pointerId); });
    c.addEventListener('pointermove', (e) => { if (!this.drag) return; this.yawT += (e.clientX - this.drag.x) * 0.008; this.pitch = THREE.MathUtils.clamp(this.pitch + (e.clientY - this.drag.y) * 0.005, -0.6, 0.6); this.drag = { x: e.clientX, y: e.clientY }; });
    c.addEventListener('pointerup', () => { this.drag = null; });
  }

  mount(host) {
    host.appendChild(this.canvas);
    this.host = host;
    this.resize();
  }
  resize() {
    if (!this.host) return;
    const w = this.host.clientWidth || 340, h = this.host.clientHeight || 220;
    this.renderer.setSize(w, h, false); this.canvas.style.width = w + 'px'; this.canvas.style.height = h + 'px';
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }

  show(regions, color) {
    this.active = regions.filter((r) => this.regions[r]);
    if (!this.active.length) this.active = ['cyto'];
    this.color.set(color);
    this.sparkMat.uniforms.uColor.value.set(color);
    const R = this.regions[this.active[0]];
    const dist = THREE.MathUtils.clamp(R.radius * 3.0, 7, 40);
    this.lookT.copy(R.center);
    this.camPosT.copy(R.center).add(new THREE.Vector3(0.25, 0.32, 1).normalize().multiplyScalar(dist));
    this.yawT = 0; this.pitch = 0;
    this.sparks.position.copy(R.center);
    this.sparkMat.uniforms.uScale.value = Math.min(R.radius, 6) * 0.9 + 0.6;
    this.applyStyles();
  }
  setLevel(i) { this.level = i; this.applyStyles(); }

  applyStyles() {
    const prim = this.active[0], sec = new Set(this.active.slice(1));
    const g = LEVEL_GLOW[this.level];
    const hsl = {}; this.color.getHSL(hsl);
    const hc = new THREE.Color().setHSL(hsl.h, hsl.s * LEVEL_SAT[this.level], Math.min(0.75, hsl.l * (this.level === 0 ? 0.7 : 1)));
    const touched = new Set();
    const styl = (m, mode) => {
      if (touched.has(m) && mode !== 'hi') return; touched.add(m);
      const b = m.userData.base, k = m.userData.kind, mat = m.material;
      if (k === 'fresnel') {
        mat.uniforms.uColor.value.set(mode === 'normal' ? b.color : mode === 'dim' ? b.color : hc);
        mat.uniforms.uGlow.value = mode === 'hi' ? g : mode === 'sec' ? g * 0.35 : 0;
        mat.uniforms.uDim.value = mode === 'dim' ? 0.45 : 1;
      } else if (k === 'points') {
        mat.color.set(mode === 'hi' ? hc : b.color); mat.opacity = mode === 'hi' ? Math.min(1, 0.25 + g * 0.35) : mode === 'dim' ? 0.08 : b.opacity;
        mat.size = mode === 'hi' ? 0.3 + g * 0.12 : 0.28;
      } else {
        if (mode === 'hi' || mode === 'sec') {
          const f = mode === 'hi' ? g : g * 0.35;
          mat.color.copy(hc); mat.emissive.copy(hc).multiplyScalar(0.25 + f * 0.75);
          mat.opacity = Math.max(b.opacity, mode === 'hi' ? (this.level === 0 ? 0.35 : 0.9) : 0.7);
        } else {
          mat.color.set(b.color); mat.emissive.set(b.color).multiplyScalar(0.06);
          mat.opacity = mode === 'dim' ? b.opacity * 0.28 : b.opacity;
        }
      }
    };
    const hiMeshes = new Set(this.regions[prim].meshes);
    this.regions[prim].meshes.forEach((m) => styl(m, 'hi'));
    sec.forEach((r) => this.regions[r]?.meshes.forEach((m) => { if (!hiMeshes.has(m)) styl(m, 'sec'); }));
    for (const k in this.regions) this.regions[k].meshes.forEach((m) => styl(m, k === 'pm' || k === 'cyto' ? 'normal' : 'dim'));
    if (prim !== 'pm' && !sec.has('pm')) { const mem = this.regions.pm.meshes[0]; mem.material.uniforms.uDim.value = 0.7; }
    this.sparks.geometry.setDrawRange(0, LEVEL_PARTICLES[this.level]);
  }

  render(dt) {
    this.t += dt;
    this.yaw += (this.yawT + Math.sin(this.t * 0.25) * 0.22 - this.yaw) * Math.min(1, dt * 3);
    const k = 1 - Math.pow(0.02, dt);
    (this.camCur ||= this.camera.position.clone()).lerp(this.camPosT, k);
    this.camLook.lerp(this.lookT, k);
    const off = this.camCur.clone().sub(this.camLook);
    off.applyAxisAngle(Y_AXIS, this.yaw);
    const right = new THREE.Vector3().crossVectors(off, Y_AXIS).normalize();
    off.applyAxisAngle(right, this.pitch);
    this.camera.position.copy(this.camLook).add(off);
    this.camera.lookAt(this.camLook);
    this.sparkMat.uniforms.uT.value = this.t;
    this.secr.rotation.y += dt * 0.05;
    const pulse = 1 + Math.sin(this.t * 2.4) * 0.12;
    this.regions[this.active[0]]?.meshes.forEach((m) => { if (m.userData.kind === 'fresnel') m.material.uniforms.uGlow.value = LEVEL_GLOW[this.level] * pulse; });
    this.renderer.render(this.scene, this.camera);
  }
}

const Y_AXIS = new THREE.Vector3(0, 1, 0);
function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
