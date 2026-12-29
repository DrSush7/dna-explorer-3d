// Level 6, data side: one exon or one intron with the bases there are for it, its splice signals, codons and bends.
// A gene's pieces are numbered in transcription order: exon 1, intron 1, exon 2, … (even = exon, odd = intron).
import { exonModel, translate, altStart, frameOf, decode2bit } from './anatomy.js';
import { wedgeStep, mmul, rotAxis, FLANK_BP } from './region.js';

// Introns up to WHOLE bases come whole in intr/, longer ones as their first HEAD and last TAIL bases, unless the gene's record says that
// more are whole (gencode/letters.py). The letters between come from the genome's own files a moment later (letters.js).
export const HEAD = 150, TAIL = 250, WHOLE = 600;
// first gene of each intr/ file (written by gencode/letters.py)
export const INTR = [0,1735,3433,4873,6245,7933,9218,10625,12105,13677,15327,16749,18450,19828,20889,22416,23985,25809,27243,28818,30185,31737,33492,34952,36551,38053,39759,41599,42952,44449,46060,47726,49261,50867,52684,54653,56288,57125];
const FL = 60;                                     // bases of each neighbour kept beside a piece
const RC = { A: 'T', T: 'A', G: 'C', C: 'G', N: 'N' };
const revcomp = (s) => { let o = ''; for (let i = s.length - 1; i >= 0; i--) o += RC[s[i]] || 'N'; return o; };
export const pieceName = (p) => (p & 1 ? `Intron ${(p + 1) / 2}` : `Exon ${p / 2 + 1}`);
export const pieceCount = (st) => st.exons.length * 2 - 1;

// genomic [a, b] of piece p, 1-based inclusive
export function pieceRange(st, p) {
  if (!st || !st.exons || p < 0 || p > st.exons.length * 2 - 2) return null; // a piece that this gene does not have
  const E = st.exons, i = p >> 1; if (!(p & 1)) return [E[i][0], E[i][1]];
  return st.strand === 1 ? [E[i][1] + 1, E[i + 1][0] - 1] : [E[i + 1][1] + 1, E[i][0] - 1];
}

// One gene's record from intr/{f}.json → bases per piece in transcription order; an intron is { five: all its bases, three: null } or
// { five: its first, three: its last }. Record: [2-bit bases as base64, count, N runs?, 1 = every intron is whole | list of those that
// are as well]. Order on the + strand by position: every exon of a gene without a coding sequence, then every intron; an intron that
// isn't whole gives its lower end first, then its upper end.
export function unpackIntrons(rec, st) {
  if (!rec) return null;
  let all = decode2bit(rec[0], rec[1]);
  if (rec[2]) { const a = all.split(''); rec[2].forEach(([o, n]) => { for (let i = o; i < o + n; i++) a[i] = 'N'; }); all = a.join(''); }
  const plus = st.strand === 1, more = new Set(Array.isArray(rec[3]) ? rec[3] : []), out = { exons: null, introns: [] }, n = st.exons.length; let o = 0;
  const take = (k) => { const s = all.slice(o, o + k); o += k; return s; }, idx = (k) => (plus ? k : n - 1 - k);
  if (!st.cds) { out.exons = new Array(n); for (let k = 0; k < n; k++) { const i = idx(k), s = take(st.exons[i][1] - st.exons[i][0] + 1); out.exons[i] = plus ? s : revcomp(s); } }
  for (let k = 0; k < n - 1; k++) {
    const i = plus ? k : n - 2 - k, [a, b] = pieceRange(st, i * 2 + 1), len = b - a + 1;
    if (len <= 0) { out.introns[i] = { five: '', three: null }; continue; }
    if (len <= WHOLE || rec[3] === 1 || more.has(k)) { const s = take(len); out.introns[i] = { five: plus ? s : revcomp(s), three: null }; continue; }
    const lo = take(plus ? HEAD : TAIL), hi = take(plus ? TAIL : HEAD);
    out.introns[i] = plus ? { five: lo, three: hi } : { five: revcomp(hi), three: revcomp(lo) };
  }
  return o === all.length ? out : null;
}
// the same from the letters of the gene's whole stretch (letters.js: + strand, character codes)
export function unpackGene(q, st) {
  const plus = st.strand === 1, n = st.exons.length, lo = Math.min(...st.exons.map((e) => e[0])), hi = Math.max(...st.exons.map((e) => e[1]));
  if (!plus) { const C = new Uint8Array(128).fill(78); C[65] = 84; C[84] = 65; C[67] = 71; C[71] = 67; const r = new Uint8Array(q.length); for (let i = 0, j = q.length - 1; j >= 0; i++, j--) r[i] = C[q[j]]; q = r; }
  const D = new TextDecoder('latin1'), cut = ([a, b]) => (b < a ? '' : D.decode(plus ? q.subarray(a - lo, b - lo + 1) : q.subarray(hi - b, hi - a + 1)));
  return { exons: st.cds ? null : st.exons.map(cut), introns: Array.from({ length: n - 1 }, (_, i) => ({ five: cut(pieceRange(st, i * 2 + 1)), three: null })) };
}

// src: { mature: spliced RNA of a coding gene (5′ UTR + CDS + 3′ UTR) | null, intr: unpackIntrons() or unpackGene() | null, prom, term, cds }
export function buildPiece({ g, st, p, src = {}, bend = null, me = null, mito = false, chrLen = Infinity }) {
  const R0 = pieceRange(st, p); if (!R0) return null;
  const ex = exonModel(g, st), plus = st.strand === 1, isEx = !(p & 1), i = p >> 1, nP = pieceCount(st), [a, b] = pieceRange(st, p), len = Math.max(0, b - a + 1);
  const total = ex.reduce((s, e) => s + e.len, 0), mature = src.mature && src.mature.length === total ? src.mature : null;
  const off = []; ex.reduce((s, e, k) => ((off[k] = s), s + e.len), 0);
  const exSeq = (k) => (mature ? mature.slice(off[k], off[k] + ex[k].len) : src.intr && src.intr.exons ? src.intr.exons[k] : null);
  const inSeq = (k) => (src.intr ? src.intr.introns[k] : null);
  const kindEx = (k) => { const e = ex[k]; return e.codingLen ? 'u'.repeat(e.lead) + 'c'.repeat(e.codingLen) + 'u'.repeat(e.trail) : 'u'.repeat(e.len); };
  // bases beside the piece, walking on through short neighbours
  const grab = (dir) => {
    let s = '', k = '';
    for (let q = p + dir; s.length < FL; q += dir) {
      let t, kk, more = true;
      if (q < 0) { t = src.prom; kk = t && 'd'.repeat(t.length); more = false; } else if (q >= nP) { t = src.term; kk = t && 'd'.repeat(t.length); more = false; }
      else if (q & 1) { const r = inSeq(q >> 1); if (!r) break; t = r.three == null ? r.five : dir > 0 ? r.five : r.three; kk = 'i'.repeat(t.length); more = r.three == null; }
      else { t = exSeq(q >> 1); kk = t && kindEx(q >> 1); }
      if (!t) break; const need = FL - s.length;
      if (dir > 0) { s += t.slice(0, need); k += kk.slice(0, need); } else { s = t.slice(-need) + s; k = kk.slice(-need) + k; }
      if (!more) break;
    }
    return { s, k };
  };
  const L = grab(-1), R = grab(1), segs = []; let own = null;
  if (isEx) own = exSeq(i); else { const r = inSeq(i); if (r) own = r.three == null ? r.five : r; }
  if (own && own.five != null) segs.push({ a: -L.s.length, s: L.s + own.five }, { a: len - own.three.length, s: own.three + R.s });
  else if (own) segs.push({ a: -L.s.length, s: L.s + own + R.s });
  const ownKind = isEx ? kindEx(i) : null;
  const P = {
    g, st, ex, p, i, isEx, len, a, b, plus, nP, segs, whole: !!own && own.five == null, known: own ? (own.five != null ? own.five.length + own.three.length : own.length) : 0,
    dMin: segs.length ? -L.s.length : 0, dMax: segs.length ? len + R.s.length : len, L, R, mito,
    base(o) { for (const q of segs) { const j = o - q.a; if (j >= 0 && j < q.s.length) return q.s[j]; } return null; },
    kind(o) { if (o < 0) return L.k[L.k.length + o] || 'x'; if (o >= len) return R.k[o - len] || 'x'; return ownKind ? ownKind[o] : 'i'; },
    text(x, y) { let s = ''; for (let o = x; o < y; o++) s += P.base(o) || '·'; return s; },
    pos(o) { return plus ? a + o : b - o; }, off(pos) { return plus ? pos - a : b - pos; },
  };
  P.parts = segs.map((q) => { const x = Math.max(0, q.a), y = Math.min(len, q.a + q.s.length); return { o: x, s: q.s.slice(x - q.a, y - q.a) }; }).filter((q) => q.s);
  // the coding frame
  if (isEx && ex[i].codingLen) {
    const e = ex[i]; P.cd = { from: e.cdsFrom, len: e.codingLen, lead: e.lead, total: ex.reduce((s, x) => s + x.codingLen, 0) };
    P.prot = src.cds && (mito || !frameOf(src.cds, g[0])) ? translate(src.cds, mito) : null; if (P.prot && altStart(g[0])) P.prot = 'M' + P.prot.slice(1); P.cds = src.cds || null;
    P.codon = (o) => { const k = o - e.lead; if (k < 0 || k >= e.codingLen) return -1; return Math.floor((e.cdsFrom + k) / 3); };
  }
  // predicted bends of the whole gene (offsets from the 5′ end of the 1-kb promoter window), cut to this piece
  const txS = Math.min(...st.exons.map((e) => e[0])), txE = Math.max(...st.exons.map((e) => e[1])), t0 = plus ? a - (txS - FLANK_BP) : txE + FLANK_BP - b;
  P.bends = []; P.hasBend = !!bend;
  if (bend) for (let k = 0; k < bend.n; k++) { const o = bend.t[k] - t0; if (o >= -FL && o < len + FL) P.bends.push({ o, deg: bend.d[k], au: bend.au[k], av: bend.av[k] }); }
  P.own = P.bends.filter((x) => x.o >= 0 && x.o < len);
  P.top = P.own.reduce((m, x) => (!m || x.deg > m.deg ? x : m), null);
  // CpG islands and clock CpGs that fall in it
  P.islands = []; P.clocks = [];
  ((me && me.i) || []).forEach(([x, y]) => { const u = Math.max(x, a), v = Math.min(y, b); if (v >= u) { const q = [P.off(u), P.off(v)]; P.islands.push([Math.min(...q), Math.max(...q)]); } });
  ((me && me.c) || []).forEach((c, j) => { const o = P.off(plus ? c[1] : c[1] + 1); if (o >= 0 && o < len) P.clocks.push({ o, up: (c[3].find((v) => v != null) || 0) > 0, id: c[0], j, c }); });
  P.feats = isEx ? exonFeats(P) : intronFeats(P);
  return P;
}

const AA3 = { A: 'Ala', R: 'Arg', N: 'Asn', D: 'Asp', C: 'Cys', Q: 'Gln', E: 'Glu', G: 'Gly', H: 'His', I: 'Ile', L: 'Leu', K: 'Lys', M: 'Met', F: 'Phe', P: 'Pro', S: 'Ser', T: 'Thr', W: 'Trp', Y: 'Tyr', V: 'Val', '*': 'Stop', X: '?' };
export const AA_COL = { np: '#ffc46b', po: '#7fe3c4', ba: '#7fb0ff', ac: '#ff8b98', st: '#ff5468' };
export const AA_NAME = { np: 'water-repelling', po: 'polar', ba: 'basic (+)', ac: 'acidic (−)' };
const AA_CLASS = {}; 'AVLIMFWPG'.split('').forEach((c) => (AA_CLASS[c] = 'np')); 'STNQYC'.split('').forEach((c) => (AA_CLASS[c] = 'po')); 'KRH'.split('').forEach((c) => (AA_CLASS[c] = 'ba')); 'DE'.split('').forEach((c) => (AA_CLASS[c] = 'ac'));
// the amino acid that codon k stands for; a TGA inside the reading frame is read as selenocysteine
export function residue(P, k) {
  if (!P.prot || k < 0 || k >= P.prot.length) return null;
  const c = P.prot[k]; if (c === '*' && k < P.prot.length - 1) return { c: 'U', n: 'Sec', col: AA_COL.po };
  return { c, n: AA3[c] || '?', col: c === '*' ? AA_COL.st : AA_COL[AA_CLASS[c]] || '#8fa8c8' };
}

function exonFeats(P) {
  const F = [], e = P.ex[P.i], n = P.ex.length, C = P.cd, plain = P.mito || P.g[6] === 'mir' || P.g[6] === 'sno' || P.g[6] === 'pse'; // no promoter-to-poly(A) transcript of their own
  if (P.i > 0) F.push({ o: 0, len: 0, k: 'junc', label: P.L.s ? `${pieceName(P.p - 1)} ends` : '', side: -1, col: '#c7a6ff' }); else F.push({ o: 0, len: 0, k: 'junc', label: plain ? 'Gene start' : 'Transcription start', side: 1, col: '#5ee08a', major: true });
  if (P.i < n - 1) F.push({ o: P.len, len: 0, k: 'junc', label: `${pieceName(P.p + 1)} begins`, side: 1, col: '#c7a6ff' }); else F.push({ o: P.len, len: 0, k: 'junc', label: plain ? 'Gene end' : 'Poly(A) site', side: -1, col: '#ffd27f', major: true, end: true });
  if (C && C.from === 0) F.push({ o: C.lead, len: Math.min(3, C.len), k: 'atg', label: 'Start codon', col: '#7fffd4', major: true, sleeve: true });
  if (C && C.from + C.len === C.total) { const l = Math.min(3, C.len); F.push({ o: C.lead + C.len - l, len: l, k: 'stop', label: 'Stop codon', col: '#ff8a8a', major: true, sleeve: true }); }
  if (P.i === n - 1 && P.whole && P.st.cds && e.trail + (e.codingLen ? 0 : e.len) >= 20) {
    const from = Math.max(0, P.len - 50), s = P.text(from, P.len); for (const h of ['AATAAA', 'ATTAAA']) { const j = s.lastIndexOf(h); if (j >= 0) { P.pas = { o: from + j, s: h, fromEnd: P.len - from - j }; F.push({ o: from + j, len: 6, k: 'pas', label: 'Poly(A) signal', col: '#ff9de2', major: true, sleeve: true }); break; } }
  }
  return F;
}
// 5′ splice site against the U1-matching consensus CAG|GTAAGT; polypyrimidine share and best yUnAy match near the 3′ end
const DON = 'CAGGTAAGT', isY = (c) => c === 'C' || c === 'T';
function intronFeats(P) {
  const n = P.len, F = [{ o: 0, len: 0, k: 'junc', label: `${pieceName(P.p - 1)} ends`, side: -1, col: '#7fe8d2' }, { o: n, len: 0, k: 'junc', label: `${pieceName(P.p + 1)} begins`, side: 1, col: '#7fe8d2' }];
  if (!P.segs.length || n < 10) return F;
  const five = P.text(0, 2), three = P.text(n - 2, n); P.ends = `${five}–${three}`;
  const d9 = P.text(-3, 6); let m = 0, kn = 0; for (let k = 0; k < 9; k++) { if (d9[k] === DON[k]) m++; if (d9[k] !== '·') kn++; } P.donor = { s: d9, m, n: kn };
  F.push({ o: 0, len: Math.min(6, n), k: 'don', label: `5′ splice site · ${five}`, short: '5′ splice site', col: '#7dfcd6', major: true, sleeve: true });
  F.push({ o: n - 2, len: 2, k: 'acc', label: `${three} · 3′ splice site`, short: '3′ splice site', col: '#7dfcd6', major: true, sleeve: true });
  if (n >= 60) {
    const t = P.text(n - 20, n - 4); let y = 0; kn = 0; for (const c of t) { if (c !== '·' && c !== 'N') kn++; if (isY(c)) y++; }
    P.ppt = { share: kn ? y / kn : 0 }; F.push({ o: n - 20, len: 16, k: 'ppt', label: P.ppt.share >= 0.7 ? 'Polypyrimidine tract' : 'Polypyrimidine tract (weak)', short: 'Polypyrimidine tract', col: '#8db4ff', major: true, sleeve: true });
    let best = null; for (let r = 18; r <= 44; r++) { // r = distance of the A from the end of the intron
      const o = n - r; if (P.base(o) !== 'A') continue; const sc = (P.base(o - 2) === 'T' ? 3 : 0) + (isY(P.base(o - 3)) ? 1 : 0) + (isY(P.base(o + 1)) ? 1 : 0), dist = Math.max(0, 21 - r, r - 34);
      if (sc >= 4 && (!best || sc > best.sc || (sc === best.sc && dist < best.dist))) best = { o, r, sc, dist, s: P.text(o - 3, o + 2) };
    }
    P.bp = best; if (best) F.push({ o: best.o - 3, len: 5, k: 'bp', at: best.o, label: 'Likely branch point', short: 'Branch point?', col: '#ff9de2', major: true, sleeve: true });
  }
  return F;
}

// ── the helix's own path ──
// Where there are letters, every step takes its roll, tilt and twist from the wedge model (region.js). Where there are none (the
// middle of a long intron that isn't packed whole), the axis turns by each predicted bend's own angle and direction (ab/) and runs
// straight in between, with the average twist. Frames are worked out for a stretch around the magnifier and lined up with the
// previous stretch, so the helix never jumps while it slides.
const TW = 34.3 * Math.PI / 180, HW = 9, PROF = [];
{ let s = 0; for (let u = -HW; u <= HW; u++) s += PROF[u + HW] = 1 + Math.cos(Math.PI * u / (HW + 1)); for (let k = 0; k < PROF.length; k++) PROF[k] /= s; }
// a site's angle is measured between two 15-bp chords of the axis averaged over 11 bp, which see only part of a turn that is
// spread over 2·HW+1 steps: make up for it, so the turn that is drawn measures the angle that is stated
const GAIN = (() => {
  const y = []; let th = 0, h = 0; for (let u = -24; u <= 24; u++) { y.push(h); if (u >= -HW && u <= HW) th += PROF[u + HW]; h += th; }
  const av = (o) => { let s = 0; for (let k = -5; k <= 5; k++) s += y[o + 24 + k]; return s / 11; };
  return 15 / (av(15) - 2 * av(0) + av(-15));
})();
const rotZ = (w) => { const c = Math.cos(w), s = Math.sin(w); return Float64Array.of(c, -s, 0, s, c, 0, 0, 0, 1); };
const I3 = () => Float64Array.of(1, 0, 0, 0, 1, 0, 0, 0, 1);
export function pathModel(P, lo, hi, prev, half = 500) {
  if (prev && prev.p === P && prev.a <= lo && prev.b >= hi) return prev;
  const a = Math.max(P.dMin, lo - half), b = Math.max(a + 1, Math.min(P.dMax - 1, hi + half)), n = b - a + 1;
  const X = new Float32Array(n * 3), Y = new Float32Array(n * 3), Z = new Float32Array(n * 3), S = new Float64Array(n * 3);
  let M = rotZ(TW * a), B = I3(), o = [0, 0, 0], free = !P.base(a); if (!free) M = I3();
  const near = P.bends.filter((x) => x.o >= a - HW && x.o <= b + HW && !P.base(Math.round(x.o)));
  let j0 = 0;
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) { X[i * 3 + k] = M[k * 3]; Y[i * 3 + k] = M[k * 3 + 1]; Z[i * 3 + k] = M[k * 3 + 2]; S[i * 3 + k] = o[k]; }
    if (i === n - 1) break;
    const q = a + i, c0 = P.base(q), c1 = P.base(q + 1);
    if (c0 && c1) {
      const [r, t, w] = wedgeStep(c0, c1), h = rotZ(w / 2 * Math.PI / 180), Mw = mmul(mmul(M, h), rotAxis(t, r, 0, Math.hypot(r, t) * Math.PI / 180));
      o = [o[0] + Mw[2], o[1] + Mw[5], o[2] + Mw[8]]; M = mmul(Mw, h); free = false;
    } else {
      if (!free) { B = mmul(M, rotZ(-TW * q)); free = true; }
      let rx = 0, ry = 0; while (j0 < near.length && near[j0].o < q - HW) j0++;
      for (let j = j0; j < near.length && near[j].o <= q + HW; j++) { const w = PROF[Math.round(q - near[j].o) + HW] || 0, d = near[j].deg * GAIN * w * Math.PI / 180; rx += near[j].au * d; ry += near[j].av * d; }
      const m = Math.hypot(rx, ry), half1 = m > 1e-9 ? rotAxis(rx, ry, 0, m / 2) : null; if (half1) B = mmul(B, half1);
      o = [o[0] + B[2], o[1] + B[5], o[2] + B[8]]; if (half1) B = mmul(B, half1); M = mmul(B, rotZ(TW * (q + 1)));
    }
  }
  // line up with the previous stretch at a base they share
  const at = prev && prev.p === P ? Math.max(a, prev.a, Math.min(b, prev.b, (lo + hi) >> 1)) : null;
  let Rm = null;
  if (at != null && at >= prev.a && at <= prev.b && at <= b) { // (a long jump to the left leaves no shared base)
    const f = (m, k) => { const q = (at - m.a) * 3; return [m.X[q + k], m.Y[q + k], m.Z[q + k]]; }, N = { a, X, Y, Z }; Rm = new Float64Array(9);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) { const u = f(prev, r), v = f(N, c); Rm[r * 3 + c] = u[0] * v[0] + u[1] * v[1] + u[2] * v[2]; }
  }
  const O = new Float32Array(n * 3);
  if (Rm) for (const V of [X, Y, Z, S]) for (let i = 0; i < n; i++) { const x = V[i * 3], y = V[i * 3 + 1], z = V[i * 3 + 2]; for (let r = 0; r < 3; r++) V[i * 3 + r] = Rm[r * 3] * x + Rm[r * 3 + 1] * y + Rm[r * 3 + 2] * z; }
  O.set(S); return { p: P, a, b, n, X, Y, Z, P: O };
}
