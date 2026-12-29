// The mark of a DNA bend: a V that always faces the viewer, its tip at the bend and opened to exactly the bend's angle.
// Shared by the gene view (level 4), the promoter and end views (level 5) and the exon and intron views (level 6).
import * as THREE from 'three';
export const BEND = '#ff5cb8', BEND_RGB = [255, 92, 184];
const D2R = Math.PI / 180, UP = new THREE.Vector3(0, 1, 0), _d = new THREE.Vector3(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _m = new THREE.Matrix4(), _r = new THREE.Vector3(), _u = new THREE.Vector3(), _c = new THREE.Color();
// the same V as a small picture for a legend
export function veeIcon(deg, h = 11) { const w = Math.tan(deg / 2 * D2R) * h, W = w * 2 + 4; return `<svg class="veei" width="${W.toFixed(1)}" height="${h + 4}" viewBox="0 0 ${W.toFixed(1)} ${h + 4}" aria-hidden="true"><path d="M2 ${h + 2}L${(w + 2).toFixed(1)} 2L${(W - 2).toFixed(1)} ${h + 2}" fill="none" stroke="${BEND}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`; }
// The same marks on the lines over a gene (level 4), drawn on the page: the tip touches the line at the bend's place. A list entry is
// { x, y: tip on the screen, deg, len, hot, tx, ty: where the bend itself is on the helix }.
const NS = 'http://www.w3.org/2000/svg', el = (n, a, p) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); p.appendChild(e); return e; };
export class LineVees {
  constructor(layer, cap) {
    const s = this.svg = el('svg', { class: 'veelay', 'aria-hidden': 'true' }, layer), d = el('defs', {}, s), g = el('linearGradient', { id: 'veefan', x1: 0, y1: 0, x2: 0, y2: 1 }, d); el('stop', { offset: 0, 'stop-color': BEND, 'stop-opacity': 0.75 }, g); el('stop', { offset: 1, 'stop-color': BEND, 'stop-opacity': 0.06 }, g);
    this.lead = el('line', { class: 'veelead' }, s); this.ring = el('circle', { class: 'veering', r: 8 }, s);
    this.L = Array.from({ length: cap }, () => { const g = el('g', {}, s); g.style.display = 'none'; return { g, fan: el('path', { fill: 'url(#veefan)' }, g), arm: el('path', { class: 'veearm' }, g), num: el('text', { class: 'veenum' }, g), on: false, k: '' }; });
  }
  lay(V) {
    let hot = null; this.L.forEach((q, i) => {
      const v = V[i], on = !!v && v.len > 1; if (on !== q.on) { q.on = on; q.g.style.display = on ? '' : 'none'; } if (!on) return; if (v.hot) hot = v;
      const h = v.deg / 2 * D2R, dx = Math.sin(h) * v.len, dy = Math.cos(h) * v.len, k = `${dx.toFixed(1)}/${dy.toFixed(1)}/${v.num}`; q.g.setAttribute('transform', `translate(${v.x.toFixed(1)} ${v.y.toFixed(1)})`); q.g.classList.toggle('hot', !!v.hot); if (q.k === k) return; q.k = k;
      const p = `M${(-dx).toFixed(2)} ${dy.toFixed(2)}L0 0L${dx.toFixed(2)} ${dy.toFixed(2)}`; q.fan.setAttribute('d', p + 'Z'); q.arm.setAttribute('d', p); q.num.textContent = v.num || ''; q.num.setAttribute('y', (dy + 12).toFixed(1));
    });
    this.lead.style.display = this.ring.style.display = hot ? '' : 'none'; if (!hot) return; const t = hot.y + Math.cos(hot.deg / 2 * D2R) * hot.len + (hot.num ? 16 : 3);
    for (const [k, v] of [['x1', hot.x], ['y1', Math.min(t, hot.ty)], ['x2', hot.tx], ['y2', hot.ty - 8]]) this.lead.setAttribute(k, v.toFixed(1)); this.ring.setAttribute('cx', hot.tx.toFixed(1)); this.ring.setAttribute('cy', hot.ty.toFixed(1));
  }
}
export class Vees {
  constructor(parent, cap = 64, r = 0.055) {
    this.cap = cap; this.r = r; this.n = 0; this.g = new THREE.Group(); parent.add(this.g); const mat = () => new THREE.MeshBasicMaterial({ color: '#ffffff' });
    this.arm = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 10, 1), mat(), cap * 2); this.dot = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 8), mat(), cap * 3);
    const g = this.fg = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(cap * 9), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(cap * 9), 3)); // the glow between the arms: strongest at the tip
    this.fan = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    [this.arm, this.dot, this.fan].forEach((m) => { m.frustumCulled = false; this.g.add(m); }); this.arm.setColorAt(0, _c.set('#fff')); this.dot.setColorAt(0, _c); this.lay([], null);
  }
  // L: { p: place of the tip, deg, len: length of the arms, hot } — the arms open downwards on the screen
  lay(L, cam) {
    const n = this.n = Math.min(this.cap, L.length), P = this.fg.attributes.position, C = this.fg.attributes.color; if (cam) { _r.setFromMatrixColumn(cam.matrixWorld, 0); _u.setFromMatrixColumn(cam.matrixWorld, 1); }
    for (let i = 0; i < n; i++) {
      const v = L[i], h = v.deg / 2 * D2R, len = v.len * (v.hot ? 1.2 : 1), r = this.r * Math.min(1, v.len / 0.5) * (v.hot ? 1.3 : 1); _c.set(v.hot ? '#ffd0ea' : BEND);
      P.setXYZ(i * 3, v.p.x, v.p.y, v.p.z); C.setXYZ(i * 3, _c.r, _c.g, _c.b); this.dot.setMatrixAt(i * 3, _m.compose(v.p, _q.identity(), _s.set(r, r, r))); this.dot.setColorAt(i * 3, _c);
      for (const k of [0, 1]) {
        _d.copy(_u).multiplyScalar(-Math.cos(h)).addScaledVector(_r, (k ? 1 : -1) * Math.sin(h)); _p.copy(v.p).addScaledVector(_d, len / 2); this.arm.setMatrixAt(i * 2 + k, _m.compose(_p, _q.setFromUnitVectors(UP, _d), _s.set(r, len, r))); this.arm.setColorAt(i * 2 + k, _c);
        _p.copy(v.p).addScaledVector(_d, len); P.setXYZ(i * 3 + 1 + k, _p.x, _p.y, _p.z); C.setXYZ(i * 3 + 1 + k, 0, 0, 0); this.dot.setMatrixAt(i * 3 + 1 + k, _m.compose(_p, _q.identity(), _s.set(r, r, r))); this.dot.setColorAt(i * 3 + 1 + k, _c);
      }
    }
    this.arm.count = n * 2; this.dot.count = n * 3; this.fg.setDrawRange(0, n * 3); this.arm.visible = this.dot.visible = this.fan.visible = n > 0; if (!n) return;
    [this.arm, this.dot].forEach((m) => { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }); P.needsUpdate = C.needsUpdate = true;
  }
}
