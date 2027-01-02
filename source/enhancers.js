// Enhancers: stretches of DNA that switch a gene on from a distance (level 9, and a note on the cards of levels 4–6 and 8).
// Places: ENCODE Registry of candidate cis-regulatory elements V4 (Moore et al., Nature 2026), classes pELS and dELS.
// Links: ENCODE-rE2G (Gschwind et al., Nature 2026), predicted from open chromatin (DNase-seq) and 3D contacts in 1,458 samples of 369 cell and tissue types. Predictions, not proof.
// A link counts for a registry enhancer when at least half of the enhancer lies in the linked stretch; a gene's own promoter is left out, and so is anything over 5 Mb away.
// The files are assets of the artifact (/_blob/<id>), about 45,000 links each, by place in the genome. Written by test/enh/pack_enh.py (in tests.bin).
// one line per chromosome (1–22, X, Y, MT): first enhancer of each file in base 36, and the id of its asset
import { blob as blobOf } from './blob.js';
const ENH = [
  'gp93.178d1fc1a871eee5d97eaf5f948a82af 91cxy.91c7006b568946f3413663f75b66ff4c hfe7h.7e273e77f9817121edd34e3731c867a2 vw8kf.7d24f578b2be3ee2675d018552ac2e2b 1oef0p.daf9d4e9893aa532197b01d0bf09d6e6 2l6b32.a1d2d820a5a7cfef432a829a66d32b29 31s294.731c275910091ea41448650955dcb65f 3h91c5.7df124a852da4f44b928328a56aa8685',
  '7ya.3dc5b600f5062caac2b70790e5daf948 jt23x.f458135c4ea0955452bc90cd58c88879 18efnp.ca6549ee3b2e24bf775bb66e90063f85 1zmsk0.fe1c0c1a821c95d180de0aa1e46dd732 2wu6yl.eeb46607c50ecb01eb95652443b4a7cc 3mq1y4.6a5061ffee3941ec17cb685ab8f3f597',
  '1a3c.2b8e5030836f66a3457a7b339b039c3d o3cp7.9dbd65c521a68e6df2c902a5f6b79d24 138px5.900dd9a5454e0e7fd5acdeabcaebdf5e 23c8u3.52788f8aa581b617896baf908e4d8ff7 2pw0ne.cac6a327a88fe5f3755a0a734749073a',
  '7qa.f4bcd3748caf837217d02bcf6756feea ory2q.316828b81e6ff13c332a4ee627a2e7c7 1v4kg5.f432a45d5c4ac2250cd75311f25be650',
  '8vs.471cfc487bcd3a6ebfa485e8f3c3eceb xcgrj.a19d8612536d3a99b07cd6ca464993db 225ax5.fe6c8361f33a066d1e0d9fe90eb9de47 2hnhs1.c3ec033078532b609d2a89830945dcc0',
  '39pq.cd77c6b230f787034591b37c7478f4e0 iqy8e.b7e29d7ad1dcb6aba8ded4915a1cc034 wocy8.149aa3e65cbcb1d950fd53b0b162fbec 27lt9n.77ee0c73ff504dc81a2f3c608978225c',
  '148i.30f092ae025989441da22e251e527966 id7wz.dee1c241260cb008f35b3e7b364a3de4 1c4ppz.06d14725207806076c79511b8d5c941c 24p7xp.099d6ed5d33aeb88dc3efa34cb80e997',
  '4f5q.702de9420c2ebd089b70dad9afd02a95 gb0tk.5cdbec083407a16f5e536023377a2faf 15si6x.455dd71f11832c569e75842025344fbc 21jco7.e9ff53791cd916ed6705b95f0224c224',
  '8ov.0a497f8019c818717c2f5812b3ffcc5d 1gzkpw.77e3d4d602438a117c8351e355059701 224px0.16723fbc3f76d9c164cbd919ae2fa194',
  '1kuz.914582dec363825afc187aa84f85b923 pld2k.c19d95321fff0ce0b45a75c73ab27303 1acxss.a82482616e9c410c419a792d8c8c606c 1tx9kn.94ed7482312a14c79e400c445906e139',
  '43xw.3fdaef7ad0d30696b5384c6c72ffdebd hc503.1813fa99ad718a2a3dd29a010f1456d0 1397p6.b43428c8321e67274275398e4197eb0d 1swyxb.468afa557851d81bf5a12d9b855b80ed',
  '157r.5182972de89bec1d40a16f8a4c774602 ghnp7.97a8cf2327b657e5aed6c1b3d76e92d0 y3n8d.5aad746b95e1fb85fd996ad6ac3928a2 1ssisu.85877e048ad53a656e83dee6550d0330',
  'b7r2g.41526f16c3b3de45d25750d36a7e8ebc uuon2.6731d4e25fb4e6832dd746f0b84ffb51',
  'br61h.7fe8091521f01ea337bbd4859c2483eb 18t8hc.1be0efdba01e8552ac7437d5455353db',
  'c3yor.9c3c674bb4bc37214ddf4b6c39dbd24f 14cd12.be87b1b633d01fd8a7cf1b2c8f9d42f5',
  '7pu.71752799de1c313f797ff8e039e781d9 ec2ml.9bebf1e3c0ad00f0b83dd38191a34549 156l9o.637fc5e3c969f9653ce1f1790c0f1f21',
  '33b1.ac82a497aa225834c65bbb524c7febf0 gytij.8701a9f9f438c167a5973dcd33d345de rhsw5.8fa0d4d3a4823704390360cfa00c23b2 17r9bu.9669ba9df0af83a735410abce2ca5b77',
  '29yx.48bf62ad4202cec62bd93c34b1261bf0',
  '5m43.48b9b5a9c7a5617fb6144fe62b914f67 7tx5i.2e7bc13e1f8e6678927edbf5ca5501dc nqzjq.80c358643d340c98e696941dba04c856',
  '1agt.1d1a766e5afed114b16c6b962c55c847 jed74.b9e4c02ae5dbc39ca15c71c07162b375 u3pbs.875d587348fc2664aaa3f51392602a1b',
  '5co7n.bdd6e2be71d96325ec49a34575fe07b0',
  '6x8f4.71a8dff6bae0fdd3e80152839c0d958c m4rb9.ffa25b57293e3fcc2da813c8309ae9c5',
  '5dng.e459dca21d372b9fff4f25556b0e8a4a nvnj9.2177d1ada11f2f1fff2fa35b8db6cb78 1s57r0.0146e730610407838e9dd430ea10342d',
  '',
  '',
];
const ENHTAB = '4c77cafbb71bf4d44d5126d960a3c939';
import { esc, fmt } from './anatomy.js';
import { CELLS } from './atlas.js';
import { rampCss } from './ageing.js';
const gunzip = async (s) => new Uint8Array(await new Response(new Blob([Uint8Array.from(atob(s), (c) => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
const blob = (id) => blobOf(id, 'enhancers');
const reader = (a) => { let i = 0; const f = () => { let v = 0, s = 0, b; do { b = a[i++]; v += (b & 127) * 2 ** s; s += 7; } while (b & 128); return v; }; f.end = () => i === a.length; return f; }, zig = (v) => (v & 1 ? -(v + 1) / 2 : v / 2);
export async function openEnh(J) {
  const { n, m } = J, [P, len, A, near, K, D, T, mask, parts, top, score] = await Promise.all([J.pos, J.len, J.acc, J.near, J.k, J.gene, J.types, J.mask, J.parts, J.top, J.score].map(gunzip)), p = reader(P), a = reader(A), k = reader(K), d = reader(D), t = reader(T);
  const pos = new Int32Array(n), acc = new Int32Array(n), at = new Uint32Array(n + 1), g = new Int32Array(m), types = new Uint16Array(m), pAt = new Uint32Array(m + 1); let x = J.from, y = J.acc0, f = 0, o = 0;
  for (let i = 0; i < n; i++) { pos[i] = x += p(); acc[i] = y += zig(a()); const q = k(); let l = f += zig(d()); g[o] = J.genes[l]; for (let j = 1; j < q; j++) { l += d(); g[o + j] = J.genes[l]; } o += q; at[i + 1] = o; }
  for (let j = 0; j < m; j++) { types[j] = t(); let b = mask[j] | (mask[m + j] << 8), c = 0; while (b) { b &= b - 1; c++; } pAt[j + 1] = pAt[j] + c; }
  if (o !== m || x !== J.to || ![p, a, k, d, t].every((r) => r.end()) || pAt[m] !== parts.length || len.length !== n || score.length !== m || top.length !== 4 * m) throw new Error('enhancer file damaged');
  return { n, m, pos, len, acc, near, at, g, types, mask, parts, pAt, top, score };
}
// one link of a file: gene, number of cell types, how many in each of the 16 parts of the body, the three types with the highest score, that score
export function link(F, j) {
  const c = new Uint8Array(16), b = F.mask[j] | (F.mask[F.m + j] << 8); let q = F.pAt[j]; for (let i = 0; i < 16; i++) if (b >> i & 1) c[i] = F.parts[q++];
  const top = []; for (let z = 0; z < 3; z++) { const t = F.top[z * F.m + j] + ((F.top[3 * F.m + j] >> z & 1) << 8); if (t < 369) top.push(t); } return { g: F.g[j], n: F.types[j], parts: c, top, score: F.score[j] * 4 / 1000 };
}
export const elem = (F, i) => ({ s: F.pos[i], e: F.pos[i] + F.len[i] + 99, acc: `EH38E${String(F.acc[i]).padStart(7, '0')}`, near: !!(F.near[i >> 3] >> (7 - (i & 7)) & 1) });
let T = null, tP = null;
// { types: [name, part], groups, all: types per part, of(gi): { n, lo, hi } or null }
export const enhTab = () => T;
export function enhTable() {
  return tP || (tP = blob(ENHTAB).then(async (D) => {
    const [a, b, c, d] = (await Promise.all([D.genes, D.num, D.lo, D.hi].map(gunzip))).map(reader), M = new Map(); let g = 0; while (!a.end()) { g += a(); M.set(g, { n: b(), lo: zig(c()), hi: zig(d()) }); }
    const all = new Uint16Array(16); D.types.forEach((t) => all[t[1]]++); return (T = { types: D.types, groups: D.groups, all, n: D.n, links: D.links, genes: M.size, of: (gi) => M.get(gi) || null });
  }).catch((e) => { tP = null; throw e; }));
}
const parts = ENH.map((s) => (s ? s.split(' ') : []).map((x) => { const [a, id] = x.split('.'); return { from: parseInt(a, 36), id, file: null, used: 0 }; }));
let tick = 0; const KEEP = 6;
function load(q) { q.used = ++tick; if (!q.file) { q.file = blob(q.id).then(openEnh).catch((e) => { q.file = null; throw e; }); parts.flat().filter((z) => z.file).sort((a, b) => b.used - a.used).slice(KEEP).forEach((z) => { z.file = null; }); } return q.file; }
const files = (c, lo, hi) => { const L = parts[c] || []; return Promise.all(L.filter((q, i) => q.from <= hi && (i + 1 === L.length || L[i + 1].from > lo - 400)).map(load)); };
// every enhancer predicted to act on a gene, by place. start: the position lo and hi in the table count from (the gene's 5′ end)
export async function enhOf(gi, c, start) {
  const t = await enhTable(), r = t.of(gi); if (!r) return []; const out = []; for (const F of await files(c, start + r.lo, start + r.hi)) for (let i = 0; i < F.n; i++) for (let j = F.at[i]; j < F.at[i + 1]; j++) if (F.g[j] === gi) { const E = elem(F, i), o = []; for (let q = F.at[i]; q < F.at[i + 1]; q++) if (q !== j) o.push({ g: F.g[q], n: F.types[q] }); out.push({ ...E, ...link(F, j), also: o.sort((x, y) => y.n - x.n) }); }
  if (out.length !== r.n) throw new Error('enhancers missing'); return out;
}
// the enhancers that touch lo–hi, each with every gene it is predicted to act on, most cell types first
export async function enhIn(c, lo, hi) {
  await enhTable(); const out = []; for (const F of await files(c, lo, hi)) { let a = 0, b = F.n; while (a < b) { const m = (a + b) >> 1; if (F.pos[m] < lo - 400) a = m + 1; else b = m; } for (let i = a; i < F.n && F.pos[i] <= hi; i++) { const E = elem(F, i); if (E.e < lo) continue; const L = []; for (let j = F.at[i]; j < F.at[i + 1]; j++) L.push({ g: F.g[j], n: F.types[j] }); out.push({ ...E, L: L.sort((x, y) => y.n - x.n) }); } } return out;
}
// the registry's other 464,798 enhancers, for which the model predicts no gene: place, length, number and class only, one file per chromosome (test/enh/pack_rest.py)
const REST = '6718d40d3ae9ddd0ae96c632f4e2d327 81e41a4a2f715c3bcf6ff980961c10df 4ef6c3e064408f35f7b1d7df94f9ac34 efb82dc72a73d2f918ecbf185412f5bd 72d4c3ef36d06852b09e2fbdc61aa070 ae118e013b6ee676d6497667c87702e7 6e0579eab715bc1915d61cfba9bde632 7d8d01bf9ecdada1c349b1032f2fa27b 395c59b969ae4114204a179e9b2a7ac3 479a58cc2b402d1c062fbfd46ccb13c6 7ac2262ccd650befb76fd7bbf3e312f8 490a7e5d5df382a6c2c0179b5a2c8626 47288cad364d067a100336cd4d993473 b5aedb07f169f8e86be986e6b7e8ef7f 9cc998eca8a34073651843865f9bb70c dc2f0928172d5d140fcbfe2b8014ff33 7508ab2ad289679afe16bfaa16134973 ed6e1b47e6e46962398a94862a30cf2a 152d00ec2e7b4fe1a0e3c1d5b7257c6a bd3983aa5522211d661a6a74227af0ec bdb5ead6ea84b23ea4f64c6ea4449595 cc17fac6a9ce928e669e23d20afb6636 2a8999c2f1948aa83bac5e0c7dfe0fb2 efe750eb86cef006446db888e40b3311'.split(' '), restF = new Map();
function rest(c) {
  if (!REST[c]) return Promise.resolve(null);
  if (!restF.has(c)) restF.set(c, blob(REST[c]).then(async (J) => { const [P, len, A, near] = await Promise.all([J.pos, J.len, J.acc, J.near].map(gunzip)), p = reader(P), a = reader(A), n = J.n, pos = new Int32Array(n), acc = new Int32Array(n); let x = J.from, y = J.acc0; for (let i = 0; i < n; i++) { pos[i] = x += p(); acc[i] = y += zig(a()); } if (x !== J.to || !p.end() || !a.end() || len.length !== n) throw new Error('enhancer file damaged'); return { n, pos, len, acc, near }; }).catch((e) => { restF.delete(c); throw e; }));
  return restF.get(c);
}
// every enhancer of the registry that touches lo–hi, by place; L is empty where no gene is predicted
export async function enhAll(c, lo, hi) {
  const [out, F] = await Promise.all([enhIn(c, lo, hi), rest(c)]); if (F) { let a = 0, b = F.n; while (a < b) { const m = (a + b) >> 1; if (F.pos[m] < lo - 400) a = m + 1; else b = m; } for (let i = a; i < F.n && F.pos[i] <= hi; i++) { const E = elem(F, i); if (E.e >= lo) out.push({ ...E, L: [] }); } } return out.sort((x, y) => x.s - y.s || x.e - y.e);
}
// ── words ──
export const PART_SHORT = ['Blood & immune', 'Brain & nerves', 'Heart', 'Blood vessels', 'Lung', 'Liver', 'Kidney & bladder', 'Gut', 'Pancreas', 'Muscle', 'Skin', 'Bone, fat & connective', 'Breast', 'Reproductive', 'Embryo & stem cells', 'Adrenal & thyroid'];
export const away = (d) => (Math.abs(d) < 1 ? 'at the start' : `${fmt(Math.abs(Math.round(d)))} ${d < 0 ? 'upstream' : 'downstream'}`);
const big = (n) => n.toLocaleString();
// ── the bar under the picture ──
export const MINS = [1, 2, 5, 10, 50];
export class EnhBar {
  constructor({ host, onFilter, onStep, onLoop }) {
    this.part = -1; this.min = 1; const b = this.el = document.createElement('div'); b.id = 'enhbar'; host.append(b); this.cb = { onFilter, onStep, onLoop };
    b.innerHTML = `<div class="glass enhfil"><select aria-label="Part of the body"><option value="-1">Whole body</option>${PART_SHORT.map((t, i) => `<option value="${i}">${t}</option>`).join('')}</select><label><span>in at least</span><select class="enhmin" aria-label="Seen in at least this many cell types">${MINS.map((m) => `<option value="${m}">${m} cell type${m > 1 ? 's' : ''}</option>`).join('')}</select></label></div><div class="glass enhstep"><button type="button" data-s="-1" aria-label="Previous enhancer">‹</button><span>Enhancer</span><button type="button" data-s="1" aria-label="Next enhancer">›</button></div><button type="button" class="glass enhloop">Bring them together</button>`;
    const [p, m] = b.querySelectorAll('select'); p.onchange = () => { this.part = +p.value; onFilter(); }; m.onchange = () => { this.min = +m.value; onFilter(); };
    b.addEventListener('click', (e) => { const s = e.target.closest('[data-s]'); if (s) onStep(+s.dataset.s); else if (e.target.closest('.enhloop')) onLoop(); });
  }
  // does a link pass the filter? with a part of the body chosen, the cell types of that part count
  ok(E) { return (this.part < 0 ? E.n : E.parts[this.part]) >= this.min; }
  many(E) { return this.part < 0 ? E.n : E.parts[this.part]; }
  set(part, min) { this.part = part; this.min = min; const [p, m] = this.el.querySelectorAll('select'); p.value = part; m.value = min; }
  loop(on, can) { const b = this.el.querySelector('.enhloop'); b.textContent = on ? 'Let go' : 'Bring them together'; b.classList.toggle('on', on); b.disabled = !can; }
}
// ── the card of level 9 ──
// v: { name, desc, D: every link of the gene, V: those that pass the filter, sel, d(E): signed distance from the start, where(E): words, gene(g): name, bar, open }
export function enhCard(v) {
  const { D, V, sel, bar } = v, t = T, two = D.filter((E) => E.n > 1).length, far = D.reduce((m, E) => Math.max(m, Math.abs(v.d(E))), 0), med = D.map((E) => Math.abs(v.d(E))).sort((a, b) => a - b)[D.length >> 1], inP = bar.part >= 0;
  const some = V.length === D.length ? '' : `<p class="mnote">${big(V.length)} of ${big(D.length)} shown: ${inP ? `in ${t.groups[bar.part].toLowerCase()}, ` : ''}seen in at least ${bar.min} cell type${bar.min > 1 ? 's' : ''}. <button type="button" class="linkish enhall">Show all</button></p>`;
  const row = (E) => { const d = v.d(E), n = bar.many(E), of = inP ? t.all[bar.part] : t.types.length; return `<button type="button" class="enhrow${E === sel ? ' on' : ''}" data-e="${D.indexOf(E)}"><span>${away(d)}</span><i><b style="width:${Math.max(2, 100 * n / of).toFixed(1)}%"></b></i><em>${n}</em></button>`; }, L = [...V].sort((a, b) => bar.many(b) - bar.many(a) || b.score - a.score).slice(0, v.open ? 60 : 8);
  return `<div class="kicker" style="--c:#ffcf4d"><i></i>In focus · enhancers <em>predicted links</em></div><button class="x" aria-label="Close">✕</button><h2>${esc(v.name)}</h2><p class="fullname">${esc(v.desc)}</p>
    <p class="summary enhsum">An enhancer is a stretch of DNA that helps to switch a gene on, often from far away. <b>${big(D.length)} enhancer${D.length === 1 ? ' is' : 's are'}</b> predicted to act on ${esc(v.name)}${D.length > 1 ? `, ${two === D.length ? 'each' : big(two)} of them in more than one cell type. Half lie within ${fmt(med)} of its start, the farthest ${fmt(far)} away` : ''}.</p>${some}
    <section class="sec enhone">${sel ? enhOne(v) : '<p class="mnote">No enhancer passes this filter. Lower the number of cell types or choose the whole body.</p>'}</section>
    <section class="sec enhlist"><h3>Seen in the most cell types${inP ? ` of ${t.groups[bar.part].toLowerCase()}` : ''}</h3><div>${L.map(row).join('')}</div>${V.length > 8 ? `<button type="button" class="linkish enhmore">${v.open ? 'Show fewer' : `Show ${Math.min(60, V.length)}`}</button>` : ''}<p class="mnote">The bar and the number count the cell types ${inP ? `of this part of the body (${t.all[bar.part]} tested)` : `with the link, of ${t.types.length} tested`}.</p></section>
    <section class="sec"><h3>How this is known</h3><p class="mnote">ENCODE measured where the DNA lies open in 1,458 samples. A model then predicted which gene each open stretch acts on, mainly from how open it is, how far away it lies and how often the two places touch in the nucleus. It learned this from 10,356 pairs that were tested in one blood cell line by switching the enhancer off. There it found 7 in 10 of the real links, and 58% of its predictions were right. So a link is a good guess, not proof, and very distant enhancers are easily missed. In any one cell type a gene has about six.</p>
    <p class="mnote">The arcs only join places that belong together; the DNA does not run along them. The loop and its proteins are a drawing of the idea: how close the two places come, and for how long, is still being studied.</p>
    <p class="msource">Enhancers: ENCODE Registry of candidate cis-regulatory elements V4 (<a href="https://doi.org/10.1038/s41586-025-09909-9" target="_blank" rel="noopener">Moore et al., Nature 2026</a>). Links: ENCODE-rE2G from DNase-seq (<a href="https://doi.org/10.1038/s41586-026-10781-4" target="_blank" rel="noopener">Gschwind et al., Nature 2026</a>). The gene’s own promoter is left out. A public reference, not a measurement of your sample.</p></section>`;
}
function enhOne(v) {
  const E = v.sel, t = T, P = [...E.parts].map((n, i) => ({ i, n, of: t.all[i] })).filter((x) => x.n).sort((a, b) => b.n / b.of - a.n / a.of || b.n - a.n), miss = 16 - P.length;
  return `<h3>The chosen enhancer</h3><p class="enhbig">${away(v.d(E))}</p><p class="mline">${v.where(E)}</p>
    <dl class="facts"><div><dt>Seen in</dt><dd>${E.n} of ${t.types.length} cell types</dd></div><div><dt>Highest score</dt><dd>${E.score.toFixed(2)} of 1</dd></div><div><dt>Location</dt><dd class="mono">${v.chr}:${big(E.s)}–${big(E.e)}</dd></div><div><dt>Length</dt><dd>${E.e - E.s + 1} bp</dd></div><div><dt>Registry number</dt><dd class="mono">${E.acc}</dd></div><div><dt>Strongest in</dt><dd>${E.top.map((i) => esc(t.types[i][0])).join(', ')}</dd></div></dl>
    <button type="button" class="cta small enhgo">${v.loop ? 'Let the DNA go' : 'Bring it to the gene'}</button>
    <h4>Where in the body</h4><div class="enhparts">${P.map((x) => `<button type="button" data-p="${x.i}" title="Show only links seen in ${t.groups[x.i].toLowerCase()}"><span>${t.groups[x.i]}</span><i><b style="width:${Math.max(3, 100 * x.n / x.of).toFixed(0)}%"></b></i><em>${x.n}/${x.of}</em></button>`).join('')}</div>${miss ? `<p class="mnote">No link in the other ${miss} part${miss > 1 ? 's' : ''} of the body. Numbers are cell types with the link, of those tested.</p>` : ''}
    ${E.also.length ? `<h4>It may act on ${E.also.length} other gene${E.also.length > 1 ? 's' : ''} too</h4><div class="enhgenes">${E.also.slice(0, v.genes ? 99 : 10).map((x) => `<button type="button" data-gi="${x.g}" title="${x.n} cell type${x.n > 1 ? 's' : ''}">${esc(v.gene(x.g))} <small>${x.n}</small></button>`).join('')}${E.also.length > 10 && !v.genes ? `<button type="button" class="linkish enhgmore">${E.also.length - 10} more</button>` : ''}</div>` : ''}
    <div class="enhimp"></div><div class="enhtf"></div><div class="enhmeth"></div>`;
}
// the factors seen on the enhancer (UniBind) and its methylation in ten cell types (Human Methylation Atlas)
export function enhTfHTML(W, tab, fam) {
  const M = new Map(); W.forEach((w) => { if ((M.get(w.t) || 0) < w.n) M.set(w.t, w.n); }); const L = [...M].sort((a, b) => b[1] - a[1]); if (!L.length) return '<h4>Who sits on it</h4><p class="mnote">None of the 267 factors in UniBind was found on it. Many others were never tested.</p>';
  return `<h4>Who sits on it</h4><div class="enhfac">${L.slice(0, 12).map(([t, n]) => `<span style="--c:${fam[tab.factors[t].f].col}" title="seen here in ${n} cell type${n > 1 ? 's' : ''}">${esc(tab.factors[t].t)}</span>`).join('')}${L.length > 12 ? `<small>and ${L.length - 12} more</small>` : ''}</div><p class="mnote">Transcription factors with a place on this enhancer, those found in most cell types first (UniBind).</p>`;
}
export function enhMethHTML(A) {
  if (!A.n) return '<h4>Methyl groups on it</h4><p class="mnote">This enhancer has no CpG.</p>'; const m = CELLS.map((c, t) => { let s = 0, k = 0; for (let i = 0; i < A.n; i++) { const v = A.at(i, t); if (v >= 0) { s += v; k++; } } return k ? s / k : -1; });
  return `<h4>Methyl groups on it</h4><div class="enhms">${CELLS.map((c, t) => `<div title="${c.label}"><i style="background:${m[t] < 0 ? 'transparent' : rampCss(m[t])}"></i><span>${c.label}</span><b>${m[t] < 0 ? '–' : `${Math.round(m[t] * 100)}%`}</b></div>`).join('')}</div><p class="mnote">Average of its ${A.n} CpG${A.n > 1 ? 's' : ''}. An enhancer in use has usually lost its methyl groups, so a low number hints at the cells that use it. Human Methylation Atlas (Loyfer et al., Nature 2023), healthy donors.</p>`;
}
