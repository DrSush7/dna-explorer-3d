// Transcription factors in 3D: one schematic protein per family (tf.js, FAM), built to fit the grooves of the helix drawn here, and the way a factor
// finds its place: it drifts, touches the DNA, lets go, tries again, lands close by, slides along the groove and stays. The shapes follow what is
// known of each family’s way of holding DNA; they are drawings, not measured structures. Used under the magnifier (region.js, piece.js) and on the gene (genescene.js).
import * as THREE from 'three';
const V3 = THREE.Vector3, cl = THREE.MathUtils.clamp, PI = Math.PI, DX = 0.7, RH = 1.3, TW = PI * 2 / 10.5, UP = new V3(0, 1, 0);
// a point beside the DNA: u bases from the middle of the motif, r from the axis, f round the axis from the middle of the major groove at that base
const at = (u, r, f = 0) => { const a = u * TW + f; return new V3(u * DX, r * Math.cos(a), r * Math.sin(a)); };
class Build { // triangles of many small parts in one geometry, each with its colour
  constructor() { this.p = []; this.n = []; this.c = []; this.i = []; this.v = 0; }
  add(g, col, m) { if (m) g.applyMatrix4(m); const P = g.attributes.position, N = g.attributes.normal, I = g.index; for (let k = 0; k < P.count; k++) { this.p.push(P.getX(k), P.getY(k), P.getZ(k)); this.n.push(N.getX(k), N.getY(k), N.getZ(k)); this.c.push(col.r, col.g, col.b); } for (let k = 0; k < I.count; k++) this.i.push(I.getX(k) + this.v); this.v += P.count; g.dispose(); return this; }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i); return g; }
}
const curve = (pts) => new THREE.CatmullRomCurve3(pts), tube = (c, r, seg = 24, m = 7) => new THREE.TubeGeometry(c, seg, r, m, false);
// an alpha helix: a ribbon coiled round its path
function coil(c, R = 0.25, pitch = 0.46, r = 0.095) {
  const L = c.getLength(), n = Math.max(12, Math.round(L / pitch * 12)), f = c.computeFrenetFrames(n, false), P = []; for (let i = 0; i <= n; i++) { const a = i / 12 * PI * 2, p = c.getPointAt(i / n), k = Math.min(1, Math.min(i, n - i) / 5); P.push(p.addScaledVector(f.normals[i], Math.cos(a) * R * k).addScaledVector(f.binormals[i], Math.sin(a) * R * k)); } return tube(curve(P), r, n * 2, 6);
}
const ball = (p, x, y = x, z = x) => new THREE.SphereGeometry(1, 20, 14).applyMatrix4(new THREE.Matrix4().compose(p, new THREE.Quaternion(), new V3(x, y, z)));
// the soft outline of the protein: a lumpy ball
function lump(p, x, y = x, z = x, s = 0) { const g = new THREE.SphereGeometry(1, 30, 20), P = g.attributes.position, v = new V3(); for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); const w = 1 + 0.09 * Math.sin(v.x * 4.7 + s) * Math.cos(v.y * 4.1 + s * 2) + 0.07 * Math.sin(v.z * 5.9 + v.x * 2.7 + s * 3); P.setXYZ(i, v.x * w * x + p.x, v.y * w * y + p.y, v.z * w * z + p.z); } g.computeVertexNormals(); return g; }
const W = new THREE.Color('#ffffff');
// core: helices and loops; hull: the outline. L: length of the motif in bases. Local frame: x along the DNA, y towards the major groove at the middle
function shape(k, L, hex) {
  const C = new Build(), H = new Build(), main = new THREE.Color(hex), soft = main.clone().lerp(W, 0.12), dark = main.clone().multiplyScalar(0.62), pale = main.clone().lerp(W, 0.45), h = L / 2, both = (f) => [-1, 1].forEach(f), coils = (P, c = soft, R, p, r) => C.add(coil(curve(P), R, p, r), c), loop = (P, r = 0.09, c = dark) => C.add(tube(curve(P), r, P.length * 8), c), hull = (p, x, y, z, s) => H.add(lump(p, x, y, z, s), main);
  if (k === 'zf') { // one finger per three bases, winding along the major groove
    const n = cl(Math.round(L / 3), 2, 7), U = Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * 3); let last = null;
    U.forEach((u, i) => { coils([at(u - 1, 0.7, -0.1), at(u, 1.35, 0), at(u + 0.9, 2.15, 0.12)]); const a = at(u - 0.5, 1.95, -0.35), b = at(u - 0.2, 2.45, -0.15), c = at(u + 0.4, 2.35, 0.3); loop([a, b, c, at(u + 0.9, 2.15, 0.12)], 0.11, main); C.add(ball(at(u + 0.1, 1.95, -0.06), 0.17), new THREE.Color('#fff2b8')); hull(at(u, 1.9, 0), 0.86, 0.8, 0.8, i); if (last) loop([last, at(u - 1.6, 2.35, -0.1), a], 0.075); last = at(u + 0.9, 2.15, 0.12); });
  } else if (k === 'zip' || k === 'hlh') { // two partners, one helix each in the major groove on either side of the middle, held together above
    const top = k === 'zip' ? 5.2 : 3.1; both((s) => { const P = [new V3(s * 2.25, -1.1, s * 1.5), new V3(s * 1.95, 0.2, s * 1.52), new V3(s * 1.35, 1.5, s * 1.05), new V3(s * 0.75, 2.4, s * 0.5)]; if (k === 'zip') for (let y = 3; y <= top; y += 0.45) P.push(new V3(s * 0.34 * Math.cos(y * 1.15), y, s * 0.34 * Math.sin(y * 1.15))); else P.push(new V3(s * 0.5, 3.05, s * 0.35)); coils(P);
      if (k === 'hlh') { loop([new V3(s * 0.5, 3.05, s * 0.35), new V3(s * 0.95, 3.5, s * 0.75), new V3(s * 1.35, 3.0, s * 0.35)], 0.1, main); coils([new V3(s * 1.35, 3.0, s * 0.35), new V3(s * 0.8, 3.45, -s * 0.35), new V3(s * 0.2, 3.95, -s * 0.75)]); hull(new V3(s * 0.65, 3.1, 0), 1.15, 0.95, 1.05, s); } else hull(new V3(0, 4.1, 0), 0.72, 1.4, 0.72, s); hull(new V3(s * 1.75, 0.5, s * 1.3), 0.7, 1.7, 0.66, s + 2); });
  } else if (k === 'hox') { // the third helix lies in the major groove, two more across it
    coils([at(-2.4, 1.15, -0.25), at(0, 1.02, 0), at(2.4, 1.15, 0.25)], pale); coils([new V3(-1.35, 2.35, 0.75), new V3(0.1, 2.15, 0.6), new V3(1.4, 2.2, 0.35)]); coils([new V3(1.3, 2.75, -0.5), new V3(0, 2.75, -0.45), new V3(-1.3, 2.55, -0.55)]); loop([new V3(1.4, 2.2, 0.35), new V3(1.9, 2.6, -0.1), new V3(1.3, 2.75, -0.5)]); loop([new V3(-1.3, 2.55, -0.55), new V3(-2.1, 2.0, -0.6), at(-2.4, 1.15, -0.25)]); loop([new V3(-1.35, 2.35, 0.75), at(-3.2, 1.75, 1.6), at(-3.6, 1.4, 2.6)], 0.08); hull(new V3(0, 2.0, 0), 1.75, 1.1, 1.15, 1);
  } else if (k === 'nr') { // two halves (one on short motifs), each with a helix in the groove; the part that takes up the hormone above them
    const two = L >= 12, q = two ? cl(h - 3, 2.6, 5.2) : 0, side = two && Math.cos(q * TW) < 0 ? -1 : 1, U = two ? [-q, q] : [0]; U.forEach((u, i) => { const s = i ? 1 : -1; coils([at(u - 1.5, 1.1, -0.15), at(u, 1.05, 0), at(u + 1.5, 1.2, 0.15)], pale); coils([at(u - 1.2, 2.2, 0.45), at(u + 0.3, 2.1, 0.3), at(u + 1.3, 2.3, -0.1)]); [-0.5, 0.6].forEach((d) => C.add(ball(at(u + d, 1.75, -0.3), 0.15), new THREE.Color('#fff2b8'))); hull(at(u, 1.75, 0), 1.0, 0.95, 0.95, i);
      const b = new V3(two ? s * 1.15 : 0, side * 3.7, 0); loop([at(u, 2.3, 0.2), at(u, 2.0, 0.2).lerp(b, 0.55), b.clone().setY(side * 3.0)], 0.09); for (let j = 0; j < 3; j++) coils([b.clone().add(new V3(-0.75, (j - 1) * 0.55, 0.45 - j * 0.4)), b.clone().add(new V3(0.75, (j - 1) * 0.55, -0.35 + j * 0.35))], soft, 0.21, 0.42, 0.08); C.add(ball(b.clone().add(new V3(0, side * -0.1, 0.62)), 0.24), new THREE.Color('#fff2b8')); hull(b, 1.2, 1.15, 1.05, i + 3); });
  } else if (k === 'ets') { // a helix deep in the major groove, the rest resting on the backbones
    coils([at(-1.5, 0.95, -0.2), at(0.2, 1.0, 0), at(1.6, 1.7, 0.1), at(2.2, 2.4, 0.15)], pale); coils([new V3(-1.5, 2.6, 0.9), new V3(0, 2.55, 0.6), new V3(1.2, 2.9, 0.2)]); coils([new V3(1.1, 2.7, -0.9), new V3(-0.2, 2.5, -0.8), new V3(-1.5, 2.2, -0.9)]); for (let j = 0; j < 4; j++) loop([new V3(-1.7, 2.0 + j * 0.28, 0.6 - j * 0.42), new V3(-0.6, 2.05 + j * 0.3, 0.75 - j * 0.42), new V3(0.4, 1.95 + j * 0.3, 0.65 - j * 0.42)], 0.1, main); both((s) => loop([new V3(s * 1.1, 2.3, 0), at(s * 3, 1.9, -s * 0.9), at(s * 3.4, 1.55, -s * 0.9)], 0.1, main)); hull(new V3(0, 2.3, 0), 1.85, 1.25, 1.4, 2);
  } else if (k === 'fox') { // winged helix
    coils([at(-1.8, 1.05, -0.15), at(0, 0.98, 0), at(1.8, 1.15, 0.15)], pale); coils([new V3(-1.2, 2.5, 0.7), new V3(0.1, 2.45, 0.5), new V3(1.2, 2.7, 0.3)]); coils([new V3(1.1, 2.6, -0.7), new V3(-0.1, 2.4, -0.7), new V3(-1.2, 2.5, -0.7)]); both((s) => { const P = [new V3(s * 1.0, 2.2, 0), at(s * 3.2, 2.15, -s * 1.3), at(s * 4.6, 1.75, -s * 2.0), at(s * 5.4, 1.5, -s * 2.5), at(s * 4.4, 2.0, -s * 1.6), new V3(s * 1.2, 2.45, -s * 0.2)]; loop(P, 0.12, main); hull(at(s * 4.4, 1.8, -s * 1.9), 0.72, 0.55, 0.55, s); }); hull(new V3(0, 2.1, 0), 1.65, 1.15, 1.2, 4);
  } else if (k === 'hmg') { // an L of three helices in the minor groove
    const m = (u, r, f) => at(u, r, PI + f); coils([m(-3.4, 1.6, -0.35), m(-1.6, 1.5, -0.12), m(0, 1.55, 0)], pale); coils([m(0.6, 1.65, 0), m(1.7, 1.6, 0.12), m(3.0, 1.7, 0.3)], pale); coils([m(0.2, 1.9, 0), m(0.3, 2.9, 0.05), m(0.2, 3.9, 0.05)]); loop([m(3.0, 1.7, 0.3), m(3.6, 2.5, 0.2), m(1.4, 3.6, 0.1), m(0.2, 3.9, 0.05)], 0.1, main); hull(m(-1.7, 1.75, -0.1), 1.45, 0.85, 0.85, 1); hull(m(1.6, 1.8, 0.1), 1.2, 0.85, 0.85, 2); hull(m(0.2, 2.9, 0.05), 0.75, 1.25, 0.75, 3);
  } else if (k === 'ig') { // two barrels that close round the DNA from both sides
    both((s) => { const u = s * Math.min(h * 0.45, 3), c = new V3(u * DX * 0.9, 1.35, s * 2.0); for (let j = 0; j < 5; j++) { const a = j / 5 * PI * 2, y = Math.cos(a) * 0.52, z = Math.sin(a) * 0.52; loop([c.clone().add(new V3(-0.85, y * 1.15, z)), c.clone().add(new V3(0, y, z * 1.15)), c.clone().add(new V3(0.85, y * 1.15, z))], 0.12, j % 2 ? soft : main); } loop([c.clone().add(new V3(-0.6, -0.5, -s * 0.3)), new V3(u * DX * 0.5, 0.75, s * 0.95), c.clone().add(new V3(0.6, -0.5, -s * 0.3))], 0.12, pale); loop([c.clone().add(new V3(0.3, -0.7, 0)), new V3(u * DX, -0.5, s * 1.75), new V3(u * DX * 0.8, -1.2, s * 1.25)], 0.11, pale); hull(c, 1.2, 1.05, 0.95, s + 2);
      const d = new V3(s * 0.85, 3.0, s * 0.75); for (let j = 0; j < 4; j++) loop([d.clone().add(new V3(-0.55, (j - 1.5) * 0.32, 0.3 - j * 0.18)), d.clone().add(new V3(0.55, (j - 1.5) * 0.32, -0.25 + j * 0.16))], 0.11, j % 2 ? soft : main); loop([c.clone().add(new V3(0, 0.6, 0)), new V3(u * 0.55, 2.4, s * 1.5), d], 0.09); hull(d, 0.95, 0.9, 0.85, s + 5); });
  } else { coils([at(-1.6, 1.1, -0.15), at(0, 1.02, 0), at(1.6, 1.15, 0.15)], pale); coils([new V3(-1.1, 2.4, 0.6), new V3(1.1, 2.4, 0.3)]); coils([new V3(1.0, 2.9, -0.4), new V3(-1.0, 2.8, -0.5)]); loop([new V3(1.1, 2.4, 0.3), new V3(1.7, 2.8, 0), new V3(1.0, 2.9, -0.4)]); C.add(ball(new V3(0, 2.0, 0.7), 0.17), new THREE.Color('#fff2b8')); hull(new V3(0, 2.15, 0), 1.6, 1.15, 1.2, 6); }
  return { core: C.geo(), hull: H.geo() };
}
const CORE = new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.42, metalness: 0.05, emissive: '#ffffff', emissiveIntensity: 0.3 }); CORE.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance *= vColor.rgb;'); };
const skin = () => new THREE.ShaderMaterial({ uniforms: { k: { value: 1 } }, transparent: true, depthWrite: false, vertexColors: true, vertexShader: 'varying vec3 n, v, c; void main(){ c = color; vec4 p = modelViewMatrix * vec4(position, 1.0); n = normalize(normalMatrix * normal); v = normalize(-p.xyz); gl_Position = projectionMatrix * p; }', fragmentShader: 'uniform float k; varying vec3 n, v, c; void main(){ float f = 1.0 - abs(dot(normalize(n), normalize(v))); gl_FragColor = vec4(c, k * (0.13 + 0.62 * pow(f, 2.0))); }' });
// which side of the DNA the bulk of the protein sits on at the middle of its motif: 1 = major groove, −1 = minor
export const sideOf = (k, L) => (k === 'hmg' || (k === 'nr' && L >= 12 && Math.cos(cl(L / 2 - 3, 2.6, 5.2) * TW) < 0) ? -1 : 1);
const SH = new Map(), shapeOf = (k, L, col) => { const n = k === 'zf' ? cl(Math.round(L / 3), 2, 7) * 3 : k === 'nr' || k === 'ig' ? L : 0, id = `${k}/${n}`; if (!SH.has(id)) SH.set(id, shape(k, n || L, col)); return SH.get(id); };
const calm = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }, ease = (t) => t * t * (3 - 2 * t);
// one protein: k 0–1 how far it is there; path: what it does until it sits on its place
class One {
  constructor(parent) { this.g = new THREE.Group(); this.hm = skin(); this.core = new THREE.Mesh(undefined, CORE); this.hull = new THREE.Mesh(undefined, this.hm); this.core.renderOrder = 3; this.hull.renderOrder = 4; this.core.frustumCulled = this.hull.frustumCulled = false; this.g.add(this.core, this.hull); parent.add(this.g); this.g.visible = false; this.k = 0; this.v = null; this.pos = new V3(); this.q = new THREE.Quaternion(); }
  wear(v, fam) { const s = shapeOf(fam.k, v.l, fam.col); this.v = v; this.fam = fam; this.side = sideOf(fam.k, v.l); this.core.geometry = s.core; this.hull.geometry = s.hull; this.k = 0; this.out = false; this.path = null; this.T = 0; }
}
const HOPS = 2; // tries that fail before the third lands beside the place and slides onto it (counted in living cells: 84–97 on average; Chen et al. 2014)
export class Binders {
  // pose(o, pos, quat): puts the frame of place o into pos and quat, false = not in view; places(): what to show, the chosen one first
  constructor(parent, { max = 6, scale = 1 } = {}) { this.P = parent; this.max = max; this.scale = scale; this.L = []; this.t = 0; this.tags = []; this._p = new V3(); this._q = new THREE.Quaternion(); this._a = new V3(); this._b = new V3(); this._m = new THREE.Matrix4(); this.still = calm(); }
  clear() { this.L.forEach((x) => { x.v = null; x.g.visible = false; x.k = 0; }); this.play = null; }
  // begin: the chosen place v is searched for from now on; spots: places (in bases) to touch on the way
  search(v, spots) { this.play = this.still ? null : { v, spots }; }
  find(v) { return this.L.find((x) => x.v === v && !x.out); }
  update(dt, want, fam, pose) {
    dt = Math.min(dt, 0.1); this.t += dt; for (const x of this.L) if (x.v && !x.out && !want.includes(x.v)) x.out = true;
    for (const v of want) if (!this.find(v)) { let x = this.L.find((y) => !y.v); if (!x) { if (this.L.length > this.max + 6) continue; this.L.push(x = new One(this.P)); } x.wear(v, fam(v)); }
    if (this.play) { const x = this.find(this.play.v); if (x) { x.path = this.plan(this.play.v, this.play.spots); x.T = 0; x.k = Math.max(x.k, 0.01); this.play = null; } }
    let low = 0; for (const x of this.L) {
      if (!x.v) continue; const gone = x.out; x.k = cl(x.k + (gone ? -dt * 3.2 : dt * 2.2), 0, 1); if (gone && x.k <= 0) { x.v = null; x.g.visible = false; continue; }
      const seen = x.path ? this.walk(x, dt, pose) : pose(x.v.o, x.pos, x.q); x.g.visible = !!seen; x.seen = !!seen; if (!seen) continue;
      const e = ease(x.k), s = this.scale * (0.55 + 0.45 * e); this._a.set(0, x.side, 0).applyQuaternion(x.q); x.up = (x.up || new V3()).copy(this._a); x.g.position.copy(x.pos).addScaledVector(this._a, (1 - e) * 2.2); x.g.quaternion.copy(x.q); x.g.scale.setScalar(s); x.hm.uniforms.k.value = e * (x.v === this.sel ? this.glow || 1.15 : 0.62) * (x.flash > 0 ? 1 + 1.4 * x.flash : 1); if (x.flash > 0) x.flash = Math.max(0, x.flash - dt / 0.9); low = Math.max(low, 1);
    }
    return low;
  }
  // the timeline of a search: [length in s, kind, from, to]; places in bases
  plan(v, spots) { const S = spots.slice(0, HOPS), P = [[1.0, 'in', null, S[0] ?? v.o]]; S.forEach((o, i) => { const d = i % 2 ? -1.6 : 1.8; P.push([0.75, 'touch', o, o + d], [0.95, 'hop', o + d, i + 1 < S.length ? S[i + 1] : v.o + (v.from || 6)]); }); if (!S.length) P[0][3] = v.o + (v.from || 6); P.push([1.15, 'slide', v.o + (v.from || 6), v.o]); return { P, i: 0 }; }
  walk(x, dt, pose) {
    const w = x.path; x.T += dt; while (x.T > w.P[w.i][0]) { x.T -= w.P[w.i][0]; if (++w.i >= w.P.length) { x.path = null; x.flash = 1; if (this.onFound) this.onFound(x.v); return pose(x.v.o, x.pos, x.q); } }
    const [len, kind, a, b] = w.P[w.i], t = x.T / len, e = ease(t), p = this._p, q = this._q;
    if (kind === 'touch') { const sw = a + (b - a) * e; return pose(sw, x.pos, x.q, true); } if (kind === 'slide') return pose(a + (b - a) * (1 - (1 - t) ** 2), x.pos, x.q, true);
    // through the water: off the DNA, over and down again, turning
    if (!pose(b, p, q, true)) return false; const up = this._a.set(0, x.side, 0).applyQuaternion(q), far = 4.2;
    if (kind === 'in') { x.pos.copy(p).addScaledVector(up, far * (1 - e) * 1.5); x.pos.x += (1 - e) * 7; x.pos.z += Math.sin(t * 5) * (1 - e); x.q.copy(q).multiply(this._r(1.6 * (1 - e), 1.1 * (1 - e))); return true; }
    const p0 = x.p0 || (x.p0 = new V3()), q0 = x.q0 || (x.q0 = new THREE.Quaternion()); if (!pose(a, p0, q0, true)) return false; const u0 = this._b.set(0, x.side, 0).applyQuaternion(q0), h = Math.sin(t * PI) * far * 0.75; x.pos.lerpVectors(p0, p, e).addScaledVector(u0, h * (1 - e)).addScaledVector(up, h * e); x.q.copy(q0).slerp(q, e).multiply(this._r(0.9 * Math.sin(t * PI), 0.7 * Math.sin(t * PI * 2))); return true;
  }
  _r(a, b) { return (this._rq || (this._rq = new THREE.Quaternion())).setFromEuler((this._re || (this._re = new THREE.Euler())).set(a, b, 0)); }
}
// the frame at base u (slots, may be fractional) of the magnified helix: its middle, the way it runs and the middle of the major groove
export function grooveFrame(S, u, pos, quat) {
  const N = S.N, i = cl(Math.floor(u), 0, N - 2), f = u - i, A = S.slotA, a = S._ga || (S._ga = new V3()), T = S._gt || (S._gt = new V3()), y = S._gy || (S._gy = new V3()), z = S._gz || (S._gz = new V3()), m = S._gm || (S._gm = new THREE.Matrix4());
  pos.lerpVectors(A[i], A[i + 1], f); T.subVectors(A[Math.min(N - 1, i + 2)], A[Math.max(0, i - 1)]).normalize(); const [p1, p2] = S.slotP[i]; y.copy(p1).add(p2).addScaledVector(A[i], -2).negate(); y.applyAxisAngle(T, f * TW).addScaledVector(T, -y.dot(T)).normalize(); z.crossVectors(T, y); quat.setFromRotationMatrix(m.makeBasis(T, y, z)); return true;
}
// which places are drawn: the chosen one, then those seen in most cell types, as far as they do not get in each other’s way
export function pickPlaces(L, lo, hi, sel, max = 6) { const out = [], C = L.filter((v) => v.o >= lo && v.o <= hi).sort((a, b) => (b === sel) - (a === sel) || b.n - a.n || a.o - b.o); for (const v of C) { if (out.length >= max) break; if (out.every((w) => v.o1 < w.o0 - 1 || v.o0 > w.o1 + 1)) out.push(v); } return out; }
