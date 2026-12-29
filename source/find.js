// What the search understands besides a gene: a place on GRCh38, a band, a chromosome, an rs number, a CpG number of the Illumina arrays.
// rs numbers: every variant of ClinVar (21 Dec 2026) and of the NHGRI-EBI GWAS Catalog (Dec 2026) that has one, 3,068,345 rows; CpG numbers: the 833,358 array CpGs with data on this page.
// The tables are assets of the artifact (/_blob/<id>), cut by number. Written by test/idx/pack_idx.py (in tests.bin).
// first number of each file in base 36, and the id of its asset
import { blob as blobOf } from './blob.js';
const RS = '8.7f19a5041edf8e9192cb366a5bf84613 1dbaf.325c6e5d889c22afa1df6989443f4ae8 46fh6.8f347703f45e00b74467f8994e0a8d21 6x9ch.6be3a6a7a3684eefb33c4606703f96b6 lfqk3.004ea36327d4e508cee4f623d0c55baf 192ixm.e3475a7a596636084c1b7d6bca86b99f 1y6yl8.c136db1794c29274747ca1342d84d893 2dpwds.af6273ac2c8a0eba3afdc6c2849ab965 2ht267.26e9b97e9fd5360d1acf983b0f85ad20 3bg9mv.e6ef5e1c036e43a52eb742e5c86c7b4d 642p99.c8d9e22e1bd3f9217fb87b4c5461d0a1 67nom3.a691ecbf616a8ae1c0e3f6fe86b1f06d 93hiv5.da4852fa4f524a6e18dfb9d3cf6edd2c ccibsf.9375437bae1a597b5fecbf1f0979f899 cg67tg.949cc3d7acba93983bc88acffad2cd43 cjv562.5cf04e31a8eac757b94089cc785385a9 cnju0g.5f3bfdc45ce6e04d0e25a0409c7e3c33 cr7ti4.fbc2a44b2cbe779133aa9f3fb25de373 cuwzb3.5e1a3570a12b9f167d5b4cfe5efbb2ec d611lv.df3b4596e258f54d0b974da1531127df g0agrn.29ce43b0a34a110a7ccda82479b96df1 jg3rh1.b945445a6a04b31ce5cae7edbd2524f0 l3lwpo.f24025fd4b78818637feeee09c1b3574 mrb7gd.1a7e00ca963c330fe6ee44d6cecee6c2 of2fu7.0be512d6d364243b0af6bb972b7afdfa q476sv.fb874b84e0f6f1ffaecdf0a0ab2fe703 tzbylb.3d9b4e9627cd6bc42751b27f79a465a3 ygm1yp.e0f076bdc4c6b71d20d669eba465334e zczvc3.64d728172663a73e4b226f181fb1a532 14uocq4.c54cd037d9c8b190fc1e163412692a1a 15frybl.4dbc08a225edbd27c3d8df6415be451a 15tkgbu.eb9f27386d14f5569a6e4b9193028c66';
const CG = 't.d90a3bddee2f0b82f00e5447ae8977d8 1ulm6.60dd18d57c54b46529eb95e95a00a864 3ruio.7c76170c91ce84e8d0a4e55784d1c885 5pnbe.0453307dccc72bf574bd65f101bbe035 7r5a6.357f2d1c0cefb1abe17c0d1b3051b2c2 9prn4.2407d0dcb210a8243f5e96efb490b0d7 bweps.e10aa4f8d05cf1fb1aff4fa1f6598852 e8ig1.2bdb966be5abea7da719f5533e224dc0';
const TRAITS = 'dd13e01ab740dc1a1b3c0c230ae2d90f';
const CI = { x: 22, y: 23, m: 24, mt: 24 }, chrOf = (s) => (s.toLowerCase() in CI ? CI[s.toLowerCase()] : +s - 1);
const NCV = [11, 12, 12, 12, 10, 12, 14, 11, 12, 11, 10, 12, 11, 9, 10, 10, 11, 10, 10, 11, 9, 11, 11, 10]; // RefSeq versions of the chromosomes that are GRCh38
const CH = '(2[0-2]|1\\d|[1-9]|x|y|mt?)', NUM = '(\\d[\\d,]*(?:\\.\\d+)?)\\s*(kb?|mb?|bp)?';
const R1 = new RegExp(`^(?:chr(?:omosome)?\\s*)?${CH}\\s*[: ]\\s*(?:g\\.)?${NUM}\\s*(?:-|\\.\\.|\\bto\\b|\\s)\\s*${NUM}$`, 'i');
const R2 = new RegExp(`^(?:chr(?:omosome)?\\s*)?${CH}\\s*:\\s*(?:g\\.)?${NUM}(?:[ :]*[acgtn]+[ :>/]+[acgtn]+)?$`, 'i'), R2b = new RegExp(`^chr(?:omosome)?\\s*${CH}\\s+${NUM}$`, 'i'), R3 = new RegExp(`^${CH}-(\\d+)-[acgt]+-[acgt]+$`, 'i');
const val = (s, u) => { const x = parseFloat(s.replace(/,/g, '')), k = (u || '')[0]; return Math.round(x * (k === 'k' || k === 'K' ? 1e3 : k === 'm' || k === 'M' ? 1e6 : 1)); };
// → { kind: 'place' | 'band' | 'chr' | 'rs' | 'cg' | 'bad', … } or null when the text isn't one of these
export function parsePlace(text, chroms) {
  const t = text.trim().replace(/[\u2010-\u2015\u2212]/g, '-').replace(/\s+/g, ' '); let m; if (!t) return null;
  if ((m = t.match(/^rs\s?(\d{1,10})$/i))) return { kind: 'rs', n: +m[1] };
  if ((m = t.match(/^cg\s?(\d{1,8})$/i))) return { kind: 'cg', n: +m[1] };
  if ((m = t.match(/^nc_0000(\d\d)\.(\d+):g\.(\d+)(?:_(\d+))?/i))) { const c = +m[1] - 1; if (c < 0 || c > 23) return null; if (+m[2] !== NCV[c]) return { kind: 'bad', say: `NC_0000${m[1]}.${m[2]} is another version of the genome. This page uses GRCh38 (NC_0000${m[1]}.${NCV[c]}).` }; return fit(c, +m[3], +(m[4] || m[3]), chroms); }
  if ((m = t.match(R3))) return fit(chrOf(m[1]), +m[2], +m[2], chroms);
  if ((m = t.match(R1))) { let a = val(m[2], m[3] || (m[2].includes('.') ? m[5] : '')), b = val(m[4], m[5] || (m[4].includes('.') ? m[3] : '')); if (b < a) [a, b] = [b, a]; return fit(chrOf(m[1]), a, b, chroms); }
  if ((m = t.match(R2) || t.match(R2b))) { const p = val(m[2], m[3]); return fit(chrOf(m[1]), p, p, chroms); }
  if ((m = t.match(new RegExp(`^chr(?:omosome)?\\s*${CH}$`, 'i')))) return { kind: 'chr', c: chrOf(m[1]) };
  if ((m = t.match(/^(?:chr)?(2[0-2]|1\d|[1-9]|x|y)\s*([pq])(\d{0,2}(?:\.\d{0,2})?)$/i))) {
    const c = chrOf(m[1]), k = (m[2] + m[3]).toLowerCase(), L = chroms[c].bands.filter((b) => b[2].toLowerCase().startsWith(k) && (!/\d\.?$/.test(k) || b[2].length === k.length || k.includes('.') || b[2][k.length] === '.' || k.length < 3)); if (!L.length) return null;
    return { kind: 'band', c, a: L[0][0] + 1, b: L[L.length - 1][1], name: `${chroms[c].n}${L.length === 1 ? L[0][2] : m[2].toLowerCase() + m[3]}` };
  }
  return null;
}
function fit(c, a, b, chroms) {
  const len = c === 24 ? 16569 : chroms[c].len, n = c === 24 ? 'Mitochondrial DNA' : `Chromosome ${chroms[c].n}`; if (a < 1 || a > len) return { kind: 'bad', say: `${n} ends at ${len.toLocaleString('en-US')}.` };
  return { kind: 'place', c, a, b: Math.min(b, len) };
}
export const placeName = (q, CHR) => `chr${q.c === 24 ? 'M' : CHR[q.c]}:${q.a.toLocaleString('en-US')}${q.b > q.a ? `–${q.b.toLocaleString('en-US')}` : ''}`;

// ── numbers ──
const list = (s) => (s.includes('@') ? [] : s.split(' ').map((x) => { const [a, id] = x.split('.'); return { from: parseInt(a, 36), id, file: null }; })), rsL = list(RS), cgL = list(CG);
const gunzip = async (s) => new Uint8Array(await new Response(new Blob([Uint8Array.from(atob(s), (c) => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
const blob = (id) => blobOf(id, 'lookup');
export async function openIdx(J) {
  const [a, p, fl, h, e, t] = await Promise.all([J.rs, J.pos, J.flag, J.hits, J.p, J.trait].map((x) => (x ? gunzip(x) : null))), n = J.n, num = new Float64Array(n), pos = new Float64Array(n); let i = 0, x = J.from, k = 0;
  for (; k < n; k++) { let v = 0, s = 0, b; do { b = a[i++]; v += (b & 127) * 2 ** s; s += 7; } while (b & 128); num[k] = x += v; pos[k] = p[k] + p[n + k] * 256 + p[2 * n + k] * 65536 + p[3 * n + k] * 16777216; }
  if (x !== J.to || i !== a.length || p.length !== 4 * n) throw new Error('lookup file damaged');
  let gw = null; if (fl) { gw = new Int32Array(n).fill(-1); let g = 0; for (k = 0; k < n; k++) if (fl[k] & 32) gw[k] = g++; if (g !== h.length || t.length !== 2 * g) throw new Error('lookup file damaged'); }
  return { n, num, pos, fl, gw, h, e, t };
}
async function rows(L, n) {
  let q = null; for (const x of L) if (x.from <= n) q = x; if (!q) return [];
  const F = await (q.file || (q.file = blob(q.id).then(openIdx).catch((e) => { q.file = null; throw e; }))); let a = 0, b = F.n; while (a < b) { const m = (a + b) >> 1; if (F.num[m] < n) a = m + 1; else b = m; } const out = []; for (; a < F.n && F.num[a] === n; a++) out.push([F, a]); return out;
}
const place = (x, chroms) => { let c = 0; while (c < 24 && x > chroms[c].len) x -= chroms[c++].len; return { c, p: x }; }; // counted through all chromosomes, one after the other
let trait = null; const traits = () => trait || (trait = blob(TRAITS).then((J) => gunzip(J.t)).then((u) => JSON.parse(new TextDecoder().decode(u))).catch((e) => { trait = null; throw e; }));
// clin: bits of what ClinVar says (1 pathogenic, 2 uncertain, 4 conflicting, 8 benign, 16 something else); gwas: { n: results, e: −log10 p of the strongest (255 = at least), trait } or null
export async function findRs(n, chroms) {
  const R = await rows(rsL, n), out = []; for (const [F, i] of R) { const f = F.fl[i], g = F.gw[i]; let gwas = null; if (g >= 0) { const T = await traits().catch(() => null), k = F.t[g] + F.t[F.h.length + g] * 256; gwas = { n: F.h[g], e: F.e[g], trait: T ? T[k] : '' }; } out.push({ ...place(F.pos[i], chroms), clin: f & 31, gwas }); } return out;
}
export async function findCg(n, chroms) { const R = await rows(cgL, n); return R.map(([F, i]) => place(F.pos[i], chroms)); }
