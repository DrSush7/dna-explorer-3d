// Predicted impact: Google DeepMind's AlphaGenome Variant Impact (AVI) score for every change of one letter, in exons, 30 letters beside them, and 1,000 letters before each start (levels 4 to 6, 8).
// Files and index come from avi/pack_site.py; without them (impactdata.js empty) the page offers nothing.
import { bytes } from './blob.js';
import { AVI, AVI_N } from './impactdata.js';
export const hasImpact = AVI.length > 0, IMPACT_N = AVI_N;
const LET = 'ACGT', B36 = (s) => parseInt(s, 36), parts = AVI.map((r) => (r ? r.split(' ') : []).map((x) => { const [a, b, id] = x.split('.'); return { from: B36(a), to: B36(b), id, file: null, used: 0 }; }));
async function open(buf) {
  const u = new Uint8Array(await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()), h = new DataView(u.buffer, u.byteOffset, 8), n = h.getUint32(0, true), r = h.getUint32(4, true); let i = 8, p = 0, o = 0;
  const num = () => { let v = 0, s = 1, b; do { b = u[i++]; v += (b & 127) * s; s *= 128; } while (b & 128); return v; }, S = new Int32Array(r), L = new Int32Array(r), O = new Int32Array(r); for (let k = 0; k < r; k++) { S[k] = p += num(); L[k] = num(); O[k] = o; o += L[k]; p += L[k]; } if (o !== n || u.length !== i + 3 * n) throw new Error('impact file damaged');
  return { S, L, O, V: [u.subarray(i, i + n), u.subarray(i + n, i + 2 * n), u.subarray(i + 2 * n, i + 3 * n)] };
}
let tick = 0; const load = (q) => { q.used = ++tick; if (!q.file) { q.file = bytes(q.id, 'predicted impact').then(open).catch((e) => { q.file = null; throw e; }); parts.flat().filter((z) => z.file).sort((a, b) => b.used - a.used).slice(8).forEach((z) => { z.file = null; }); } return q.file; };
// the scored letters in lo–hi: runs [{ s, e, F, o }] by place
export async function impactIn(c, lo, hi) {
  const F = await Promise.all((parts[c] || []).filter((q) => q.from <= hi && q.to >= lo).map(load)), R = []; for (const f of F) { let a = 0, b = f.S.length; while (a < b) { const m = (a + b) >> 1; if (f.S[m] + f.L[m] - 1 < lo) a = m + 1; else b = m; } for (; a < f.S.length && f.S[a] <= hi; a++) { const s = Math.max(lo, f.S[a]), e = Math.min(hi, f.S[a] + f.L[a] - 1); R.push({ s, e, f, o: f.O[a] + s - f.S[a] }); } }
  return new Impact(R);
}
const val = (x) => (x ? (x - 1) / 2 : -1);
export class Impact {
  constructor(R) { this.R = R; this.n = R.reduce((a, r) => a + r.e - r.s + 1, 0); }
  find(p) { let a = 0, b = this.R.length - 1; while (a <= b) { const m = (a + b) >> 1, r = this.R[m]; if (p < r.s) b = m - 1; else if (p > r.e) a = m + 1; else return r; } return null; }
  // the three scores of a letter, in the order of A, C, G, T without itself; −1 = none
  three(p) { const r = this.find(p); if (!r) return null; const i = r.o + p - r.s, V = r.f.V; return [val(V[0][i]), val(V[1][i]), val(V[2][i])]; }
  max(p) { const t = this.three(p); return t ? Math.max(t[0], t[1], t[2]) : -1; }
  // f(position, highest score) for every scored letter
  each(f) { for (const r of this.R) { const V = r.f.V; for (let p = r.s, i = r.o; p <= r.e; p++, i++) { const a = V[0][i], b = V[1][i], c = V[2][i], m = a > b ? (a > c ? a : c) : b > c ? b : c; f(p, (m - 1) / 2); } } }
}
// ref: the letter on the + strand; changes written on the strand that is shown
const CP = { A: 'T', T: 'A', G: 'C', C: 'G' };
export const changes = (ref, t, minus) => [...LET].filter((x) => x !== ref).map((x, i) => ({ to: minus ? CP[x] : x, v: t[i] })).filter((x) => x.v >= 0).sort((a, b) => (a.to < b.to ? -1 : 1));
// what a score means: the share of all possible changes in the genome that score at least as high
export const topShare = (v) => { const p = 100 * 10 ** (-v / 10); return p >= 99.5 ? 'all' : `top ${p >= 10 ? Math.round(p) : p >= 1 ? p.toFixed(1).replace(/\.0$/, '') : Number(p.toPrecision(1))}%`; };
// colour: dim blue below 10, then through teal and yellow (20) to orange (30) and pink (40 and more)
const STOP = [[0, 0x2a, 0x45, 0x70], [10, 0x2f, 0xa8, 0xc9], [20, 0xf5, 0xd5, 0x4a], [30, 0xff, 0x7a, 0x3c], [40, 0xff, 0x3d, 0x94]];
export function rgb(v) { const x = Math.max(0, Math.min(40, v)); let i = 1; while (i < 4 && x > STOP[i][0]) i++; const a = STOP[i - 1], b = STOP[i], f = (x - a[0]) / (b[0] - a[0]); return [1, 2, 3].map((k) => (a[k] + (b[k] - a[k]) * f) / 255); }
export const css = (v) => `rgb(${rgb(v).map((x) => Math.round(x * 255)).join(',')})`;
export const ink = (v) => css(Math.max(v, 7.5)); // for figures: never darker than can be read
// letters gathered into columns: v = the average of their scores (each letter by its highest change), x = the highest among them
export class Columns {
  constructor(n) { this.x = new Float32Array(n).fill(-1); this.s = new Float64Array(n); this.k = new Uint32Array(n); this.n = n; }
  add(a, b, v) { for (let j = a; j <= b; j++) { if (v > this.x[j]) this.x[j] = v; this.s[j] += v; this.k[j]++; } }
  each(f) { for (let j = 0; j < this.n; j++) if (this.k[j]) f(j, this.s[j] / this.k[j], this.x[j]); }
}
// the places where a change would matter most: best letters, at least gap apart
export function peaks(I, k = 6, gap = 12) { const L = []; I.each((p, v) => { if (L.length < 400 || v > L[L.length - 1].v) { L.push({ p, v }); if (L.length > 800) { L.sort((a, b) => b.v - a.v); L.length = 400; } } }); L.sort((a, b) => b.v - a.v || a.p - b.p); const o = []; for (const x of L) { if (o.every((y) => Math.abs(y.p - x.p) >= gap)) o.push(x); if (o.length >= k) break; } return o; }
export const shares = (I) => { const n = [0, 0, 0, 0]; I.each((p, v) => { n[v >= 30 ? 3 : v >= 20 ? 2 : v >= 10 ? 1 : 0]++; }); return n; };
