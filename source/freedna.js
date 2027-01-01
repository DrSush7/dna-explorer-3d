// DNA without a gene, letter by letter, in the same 3D views as a gene's exons and introns. Only where every letter of the genome is on the site (letters.js: ALL).
// A stretch is what lies between two genes: after the last exon of one and 1,000 bases more, up to 1,000 bases before the first exon of the next (those bases belong to
// the genes' own promoter and termination views). The exons are those of the one transcript that the page draws for each gene. Other transcripts can be longer: P.longer
// names the genes that reach into a part with them, so that it is never called DNA without a gene. A long stretch is read in parts of about 50,000 letters, always on the + strand.
import { anyLetters, unknownIn } from './letters.js';
import { bendModel } from './region.js';
import { genesIn } from './place.js';
export const FREE = -2; // stands in for the gene's number while DNA without a gene is open
const WHOLE = 75000, STEP = 50000, FL = 60, cover = new Map();
// what the genes of a chromosome take up, joined where they touch: [first, last, gene at the first end, gene at the last end]
function covered(X, c) {
  if (!cover.has(c)) cover.set(c, (async () => {
    const R = []; for (let i = X.chrFirst[c]; i < X.chrFirst[c] + X.chrTotal[c]; i++) { const st = await X.structOf(i); if (!st) continue; let lo = Infinity, hi = 0; for (const [a, b] of st.exons) { if (a < lo) lo = a; if (b > hi) hi = b; } R.push([lo - 1000, hi + 1000, i, i]); }
    if (!R.length) throw new Error('genes not loaded'); R.sort((p, q) => p[0] - q[0]); const U = []; for (const r of R) { const l = U[U.length - 1]; if (l && r[0] <= l[1] + 1) { if (r[1] > l[1]) { l[1] = r[1]; l[3] = r[3]; } } else U.push(r.slice()); } return U;
  })().catch((e) => { cover.delete(c); throw e; }));
  return cover.get(c);
}
// the stretch around a position, null if a gene's views have that letter: a … b, the genes on either side (−1 = the chromosome ends there), its parts, its unknown letters
export async function stretchAt(X, c, p) {
  const U = await covered(X, c), len = X.CHROMS[c].len; if (p < 1 || p > len) return null; let lo = 0, hi = U.length; while (lo < hi) { const m = (lo + hi) >> 1; if (U[m][1] < p) lo = m + 1; else hi = m; } if (lo < U.length && U[lo][0] <= p) return null;
  const a = lo ? U[lo - 1][1] + 1 : 1, b = lo < U.length ? U[lo][0] - 1 : len, n = b - a + 1, K = n <= WHOLE ? 1 : Math.round(n / STEP), at = (k) => a + Math.floor(n * k / K);
  const unk = await unknownIn(c, a, b), S = { c, a, b, n, K, gl: lo ? U[lo - 1][3] : -1, gr: lo < U.length ? U[lo][2] : -1, unk, part: (k) => [at(k), at(k + 1) - 1], find: (q) => { let k = Math.min(K - 1, Math.max(0, Math.floor((q - a) / n * K))); while (k > 0 && q < at(k)) k--; while (k < K - 1 && q >= at(k + 1)) k++; return k; } };
  S.blank = (k) => { const [x, y] = S.part(k); return unk.some(([u, v]) => u <= x && v >= y); }; // nothing but unknown letters
  S.next = (k, d) => { for (k += d; k >= 0 && k < K; k += d) if (!S.blank(k)) return k; return -1; }; return S;
}
// the nearest known letter to a position inside an unknown stretch [x, y] of chromosome c
export const nearestKnown = (X, c, p, [x, y]) => { const l = x > 1 ? x - 1 : 0, r = y < X.CHROMS[c].len ? y + 1 : 0; return !l ? r : !r ? l : p - l <= r - p ? l : r; };
// bends of 25° or more by the wedge model, worked out 10,000 letters at a time so that the page keeps moving
async function bendsOf(s) {
  const o = [], W = 10000, M = 100; for (let a = 0; a < s.length; a += W) { const x = Math.max(0, a - M), y = Math.min(s.length, a + W + M); for (const q of bendModel(s.slice(x, y)).sites) if (q.o + x >= a && q.o + x < a + W) o.push({ ...q, o: q.o + x }); await new Promise((r) => setTimeout(r)); } return o;
}
const made = new Map(); // the last parts, ready to walk on into: key → promise of a piece
export function freePiece(X, S, k) {
  const key = `${S.c}/${S.a}/${k}`; if (made.has(key)) { const v = made.get(key); made.delete(key); made.set(key, v); return v; }
  const v = make(X, S, k).catch((e) => { made.delete(key); throw e; }); made.set(key, v); v.then((P) => { v.P = P; }, () => {}); while (made.size > 5) made.delete(made.keys().next().value); return v;
}
export const freeReady = (S, k) => { const v = made.get(`${S.c}/${S.a}/${k}`); return v && v.P || null; };
// one part as the helix and the atoms need it (the same fields as piecedata.js buildPiece)
async function make(X, S, k) {
  const { c } = S, [a, b] = S.part(k), len = b - a + 1, x = Math.max(1, a - FL), y = Math.min(X.CHROMS[c].len, b + FL), all = new TextDecoder('latin1').decode(await anyLetters(c, x, y, true)), l = a - x, own = all.slice(l, l + len), bends = await bendsOf(all);
  const P = { free: true, S, c, p: k, nP: S.K, i: -1, isEx: false, gi: FREE, g: [`${X.name(c)}:${a}-${b}`, '', c, a, b, 1, 'free', '', ''], st: null, ex: [], len, a, b, plus: true, mito: c === 24, segs: [{ a: -l, s: all }], whole: true, known: len, dMin: -l, dMax: len + y - b, L: { s: all.slice(0, l), k: 'd'.repeat(l) }, R: { s: all.slice(l + len), k: 'd'.repeat(y - b) },
    base(o) { return all[o + l] || null; }, kind(o) { return o >= -l && o < len + y - b ? 'd' : 'x'; }, text(u, v) { let t = ''; for (let o = u; o < v; o++) t += P.base(o) || '·'; return t; }, pos(o) { return a + o; }, off(p) { return p - a; },
    parts: [{ o: 0, s: own }], hasBend: true, bends: bends.map((q) => ({ ...q, o: q.o - l })), islands: [], clocks: [], feats: [] };
  P.own = P.bends.filter((q) => q.o >= 0 && q.o < len); P.top = P.own.reduce((m, q) => (!m || q.deg > m.deg ? q : m), null); P.longer = genesIn(X, c, a, b); P.nm = P.longer.length ? 'DNA outside the transcript' : 'DNA without a gene'; P.unknown = S.unk.reduce((s, [u, v]) => s + Math.max(0, Math.min(v, b) - Math.max(u, a) + 1), 0); return P;
}
