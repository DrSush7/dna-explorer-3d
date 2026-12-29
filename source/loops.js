// Inside a dividing chromosome (level 2): each chromatid as one continuous thread of DNA from one end to the other, so that every gene can be drawn where it lies.
// Real: the place along the chromosome (a point's height follows its base pair, within about 1% of the length). Simulated: the side it faces and its depth.
// The shape follows Gibcus et al., Science 2018 (Hi-C of dividing chicken cells): loops of about 400 kb, each with loops of about 80 kb on it, around a scaffold that turns once in 12 Mb.
// Loop borders and directions are pseudo-random but fixed: the same chromosome looks the same every time, and its two chromatids differ.
export const OUTER = 400e3, INNER = 80e3, TURN = 12e6;
const hash = (a, b, c) => { let t = (Math.imul(a + 1, 374761393) ^ Math.imul(b + 1, 668265263) ^ Math.imul(c + 1, 2147483647)) >>> 0; t = Math.imul(t ^ (t >>> 13), 1274126177); t ^= t >>> 16; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export class LoopPath {
  // axis(t): { x, r } of the chromatid's middle line and radius at the share t of its length
  constructor({ c, len, H, side, axis }) {
    this.len = len; this.H = H; this.axis = axis; this.k = side < 0 ? 0 : 1; this.c = c;
    const n = this.n = Math.max(8, Math.round(len / OUTER)); this.cut = new Float64Array(n + 1); for (let i = 1; i < n; i++) this.cut[i] = (i + 0.5 * (hash(c, i, 7 + this.k) - 0.5)) * len / n; this.cut[n] = len;
    this.pitch = TURN / len * H; this.amp = Math.min(0.24, Math.max(0.12, 0.12 * Math.sqrt(28 / (n / H)))); // fewer loops per length on a small chromosome: their small loops are drawn wider
  }
  loopAt(bp) { let a = 0, b = this.n - 1; while (a < b) { const m = (a + b + 1) >> 1; if (this.cut[m] <= bp) a = m; else b = m - 1; } return a; }
  scaffold(bp, o) { const H = this.H, t = bp / this.len, y = H / 2 - t * H, f = this.axis(t), th = -y / this.pitch * Math.PI * 2; o[0] = f.x + f.r * 0.2 * Math.cos(th); o[1] = y; o[2] = f.r * 0.2 * Math.sin(th); o[3] = f.r; o[4] = th; o[5] = f.x; return o; }
  // where the base pair bp lies: o = [x, y, z]
  point(bp, o) {
    bp = Math.min(this.len, Math.max(0, bp)); const S = this.scaffold(bp, this._s || (this._s = new Float64Array(6))), i = this.loopAt(bp), a = this.cut[i], b = this.cut[i + 1], u = (bp - a) / (b - a), r = S[3], K = this.k * 5 + 11;
    const m = (a + b) / 2, phi = -(this.H / 2 - m / this.len * this.H) / this.pitch * Math.PI * 2 + i * 2.39996 + this.k * 1.3, dx = Math.cos(phi), dz = Math.sin(phi), h = Math.sin(Math.PI * u), rho = r * (0.52 + 0.28 * hash(this.c, i, K)) * Math.pow(h, 0.9), w = r * (0.16 + 0.1 * hash(this.c, i, K + 1)) * Math.sin(2 * Math.PI * u);
    const k = Math.max(2, Math.round((b - a) / INNER)), j = Math.min(k - 1, Math.floor(k * u)), th = 2 * Math.PI * k * u, psi = 2 * Math.PI * hash(this.c, i * 16 + j, K + 2), A = r * this.amp * Math.min(1, h * 2.5), p = A * 0.75 * (1 - Math.cos(th)), q = A * 0.75 * Math.sin(th), up = Math.cos(psi) * 0.6, sd = Math.sin(psi);
    let x = S[0] - S[5] + dx * (rho + q) - dz * (w + p * sd), z = S[2] + dz * (rho + q) + dx * (w + p * sd); const d = Math.hypot(x, z), lim = r * 0.97; if (d > lim) { x *= lim / d; z *= lim / d; }
    o[0] = S[5] + x; o[1] = S[1] + p * up; o[2] = z; return o;
  }
}
// ── tubes along a path ── runs: [[from bp, to bp, radius, colour as [r, g, b] or a function of bp], …]; every run gets at least two rings
export function tubes(P, runs, step, rad) {
  let nr = 0, ni = 0; const N = runs.map(([a, b]) => { const n = Math.max(2, Math.ceil((b - a) / step) + 1); nr += n; ni += (n - 1) * rad * 6 + (rad - 2) * 6; return n; });
  const pos = new Float32Array(nr * rad * 3), nor = new Float32Array(nr * rad * 3), col = new Uint8Array(nr * rad * 3), idx = new Uint32Array(ni), C = [], S = []; for (let j = 0; j < rad; j++) { C.push(Math.cos(j / rad * 2 * Math.PI)); S.push(Math.sin(j / rad * 2 * Math.PI)); }
  let v = 0, e = 0; const p = [0, 0, 0], q = [0, 0, 0], l = [0, 0, 0]; let nx = 1, ny = 0, nz = 0;
  runs.forEach(([a, b, R, c], ri) => {
    const n = N[ri], fn = typeof c === 'function', v0 = v; let k = fn ? null : c;
    for (let i = 0; i < n; i++) {
      const bp = a + (b - a) * i / (n - 1), eps = Math.max(150, (b - a) / (n - 1) * 0.5); P.point(bp, p); P.point(Math.max(0, bp - eps), l); P.point(Math.min(P.len, bp + eps), q); let tx = q[0] - l[0], ty = q[1] - l[1], tz = q[2] - l[2]; const m = Math.hypot(tx, ty, tz) || 1; tx /= m; ty /= m; tz /= m;
      let d = nx * tx + ny * ty + nz * tz; nx -= d * tx; ny -= d * ty; nz -= d * tz; d = Math.hypot(nx, ny, nz); if (d < 1e-3) { if (Math.abs(ty) < 0.9) { nx = -ty * tx; ny = 1 - ty * ty; nz = -ty * tz; } else { nx = 1 - tx * tx; ny = -tx * ty; nz = -tx * tz; } d = Math.hypot(nx, ny, nz); } nx /= d; ny /= d; nz /= d; const bx = ty * nz - tz * ny, by = tz * nx - tx * nz, bz = tx * ny - ty * nx; if (fn) k = c(bp);
      for (let j = 0; j < rad; j++, v++) { const x = nx * C[j] + bx * S[j], y = ny * C[j] + by * S[j], z = nz * C[j] + bz * S[j]; pos[v * 3] = p[0] + x * R; pos[v * 3 + 1] = p[1] + y * R; pos[v * 3 + 2] = p[2] + z * R; nor[v * 3] = x; nor[v * 3 + 1] = y; nor[v * 3 + 2] = z; col[v * 3] = k[0]; col[v * 3 + 1] = k[1]; col[v * 3 + 2] = k[2]; }
      if (i) for (let j = 0; j < rad; j++) { const w = v0 + (i - 1) * rad, j2 = (j + 1) % rad; idx[e++] = w + j; idx[e++] = w + j2; idx[e++] = w + rad + j; idx[e++] = w + j2; idx[e++] = w + rad + j2; idx[e++] = w + rad + j; }
    }
    for (let j = 1; j < rad - 1; j++) { idx[e++] = v0; idx[e++] = v0 + j + 1; idx[e++] = v0 + j; const w = v - rad; idx[e++] = w; idx[e++] = w + j; idx[e++] = w + j + 1; } // closed ends
  });
  return { pos, nor, col, idx };
}
