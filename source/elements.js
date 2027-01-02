// Regulatory elements: every element of ENCODE's registry V4 (Moore et al., Nature 2026), all eight types, and the silencers its authors found among them. Shown on the strand, under the DNA of a gene or a piece, on the cards and in the downloads.
// Files: 32,768 elements each or so, by place, written by test/enh/pack_ccre.py (in tests.bin), checked back against ENCODE's own table by test/enh/check_ccre.mjs.
// one line per chromosome (1–22, X, Y, MT): first start of each file in base 36, and the file's name
import { bytes } from './blob.js';
import { esc } from './anatomy.js';
const MAN = [
  '7qq.236c8a155665de02c0802e6faf0b3b5b fy2as.ff40b1d242e76b0c312ffb9d93a680e4 ztg8l.2dce58c262bbc3949938ee59c2d94019 1stnch.1597af7fc43921bf458f30b2bb66603a 2tmtlv.102853f913fa9931e8e7be7afe7da3e9 3hat33.1e358dd88d7b5dc9ea9874ac6a298e8b',
  '7ya.b9159cc74548ab325d5f2ef8ef7091f5 k05xk.04365c93790f7900a30289b710304d39 16rzmw.046e7cba1dd08da689aa48f172e68fc6 1zs2ra.7470b7cba153d7f26ad4cec56e4e0d09 2r7bo4.fa92465c6e6f02bdbf43cfcdab03a7d2 3g3r4x.b5e3f470b9f5a0d4a495141a9f705dae',
  '7ra.e0edebedc0090c01e69cb31a331a215f mmgh5.f404697f0174e7b26119fd6c4683b4f5 16dnjm.8dce1a73d2840107c7749faf4638a97c 21h16s.dcbce080c81dcd160036407a502864c1 2nb43x.7dce4e98920da503a44654caa60fba3b',
  '7qa.de76319d00006a51922ce2e187cccdc1 nnagh.8bdb893d5f803527cd64c1595991410a 1i2otl.a6918bc5bb2025a9c6397b38924c13cf 2d1a2c.02272c6cc8b11382bb51ac7b40f1e6f4',
  '8vs.33d80d82119b83377f0876616e8e2453 vvzak.2fff1549d13bace620e0e452dd43529b 1nlkvu.a5ec47f6890fc63db7f2479761ac2b8e 2db1ar.78bf97af6c395ec887f886f7a13f7b65',
  '1xz2.1619313af9cdee0ac438c1f8985d4b45 k8jsz.e6aa77fc3051bca698dbe5e5446305e3 1diyfw.308c8f7ac66170d42c5ce6d196073027 27pu4s.92dadd61278f23a7a864e09ef699bce3',
  '7q1.546793ba6aa69ce4f5078f403165e7c2 kfnp2.5ab803cd74d49fd362709d3c4bef6410 1c7aof.9f61f4223fb0a4b853822bf13ee9f5c9 21cqdc.4970612ceeb69454c689305afc2741d9',
  '1iv4.86a690a5850198b03ac33fa13a02d626 laaxz.77703c561d6fe7f38745afd875f4e905 1beb2c.6bbf05434019ee8a6fcfdc97c9116413 1zkxyb.90f1e5821f368cec579784ea74416faa',
  '7pu.87b6c0ac3831c4f508d6b890aa374071 17ka46.41ab3b60c267512d05f8ab92b072ae2e 1uqjpj.caa063bdbf103b9c64a1d3f0992b4d16',
  '7xh.7768e286e1a9fa3c78429e06c2d9959c s4qd8.0dc4ec9caa8e2ded9bfbf9d790b63c43 1k0qjc.8eb3ede9634eecb1cccfb9cbb354c0cb',
  '2r6e.79275586e0aba7f796c6da6cb2c7e470 rg58g.d498f05bc1218c371b2732ac18f316f6 1ibrkw.157cf4b620d1d15465fe14c81ef15c09',
  '836.5fe841c96c926c0fa79a371b9ccce5ab tdnrb.c149f3383cb7b1485f65ce3d39e6f0ab 1kk8mx.9dc7cb499e86401363abbd9c26cc5efc',
  '9iyq6.400c42776c8771879699693be10d22c4 13ffml.05b58ea7518ad042aa4049eba2e2b22b',
  'awvy3.474ceb4de7ab88514c702c03bf748040 15akmw.91546930f00ab81e90c9ea5cf18be7c9',
  'a4dor.ea2c0601e1a9a1dec2d141b0ce1554ba 13b0wp.fdf54482ef182b556dce4d4b17e256d0',
  '7pu.1cc1cbe889a60d0fd98358a21671665e vi4z9.2ccee635a601ac39607dd7477407d0cd',
  '1k6b.f8fae45ebf0bdf4fa90cd7377549ee5d k2qtg.7e1472fa8e843d99f75cf489a17d2589 10enk8.71b203501ac3899d6577432cd04d720d',
  '7q6.bb115817effd57130517dab4bb1a1601 q4g6m.ef339d65ef1ba5de705ed2c9318a1286',
  '1ip0.0d228c100555f3590118da04ead5b806 ht8re.57fd1c3bf0ecd155d7b9639f40269062',
  '1agt.8c30a03ae626260ba0e63ca8e23e5919 mt30c.693c2fb42efc62497aae125f76edd05f',
  '2zv3t.c546463047bc8de104081d7d85d57203',
  '69m2h.a7dc632dd251d836ad04ea58193977f8',
  'ad1.efb9a791fdf38465c41255b703505fa9 14ziks.1ba9393e880846741f465e143d94bb1e',
  '1nm7c.cdbfc467debaecccb137485be58bcc29',
  '',
];
// the types as the registry numbers them here; the colours follow ENCODE's own, a little lighter for the dark ground. n: in the genome, say: what was measured
export const TYPES = [
  { k: 'PLS', name: 'Promoter', many: 'promoters', col: '#ff4040', n: 47532, say: 'open DNA with much H3K4me3, within 200 letters of a known start of transcription' },
  { k: 'pELS', name: 'Near enhancer', many: 'near enhancers', col: '#ff9a1f', n: 249464, say: 'open DNA with much H3K27ac, up to 2,000 letters from a known start' },
  { k: 'dELS', name: 'Distant enhancer', many: 'distant enhancers', col: '#ffd21f', n: 1469205, say: 'open DNA with much H3K27ac, more than 2,000 letters from any known start' },
  { k: 'CA-H3K4me3', name: 'Open, H3K4me3', many: 'open with H3K4me3', col: '#ffaaaa', n: 79246, say: 'open DNA with the promoter mark H3K4me3, but little H3K27ac and no known start within 200 letters' },
  { k: 'CA-CTCF', name: 'Open, CTCF', many: 'open with CTCF', col: '#1fb8ff', n: 126034, say: 'open DNA with much CTCF, the protein at the feet of many DNA loops, and little H3K4me3 or H3K27ac' },
  { k: 'CA-TF', name: 'Open, a factor', many: 'open with a factor', col: '#b65cff', n: 26102, say: 'open DNA with a transcription factor on it, and little H3K4me3, H3K27ac or CTCF' },
  { k: 'CA', name: 'Open only', many: 'open only', col: '#10dc98', n: 245985, say: 'open DNA with little H3K4me3, H3K27ac or CTCF, and no factor found on it' },
  { k: 'TF', name: 'A factor only', many: 'with a factor only', col: '#eab0ff', n: 105286, say: 'DNA that is hardly open and has little of the three marks, but carries a transcription factor' },
];
export const ALLN = TYPES.reduce((s, t) => s + t.n, 0), SILN = 9972, SILCOL = '#ffffff';
// the order in which the types lie side by side on the strand; the last lane holds the silencers
export const LANES = [0, 3, 1, 2, 6, 5, 7, 4];
export const typeOf = (k) => k & 7, silent = (k) => k > 7;
// what is known of a silencer: bits 3 to 6 of its kind
export function silWords(k) {
  const o = []; if (k & 8) o.push('The factor REST sits on it. It works as a silencer in most cells, where REST is made, and as an enhancer in neurons, which have no REST.'); if (k & 16) o.push('The factor REST sits on it, and it doesn’t carry the marks of an enhancer.');
  if (k & 96) o.push(`In a test in K562 blood cancer cells (STARR-seq) it held a test gene down, p below ${k & 64 ? '0.01' : '0.05'}.`); return o;
}
export const silShort = (k) => [k & 8 ? 'REST, silencer and enhancer' : '', k & 16 ? 'REST, silencer' : '', k & 64 ? 'STARR-seq in K562, p < 0.01' : k & 32 ? 'STARR-seq in K562, p < 0.05' : ''].filter(Boolean);
const gunzip = async (b) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
export async function openEl(buf) {
  const u = await gunzip(buf), h = new DataView(u.buffer, u.byteOffset, 20), n = h.getUint32(0, true), last = h.getUint32(8, true), pe = 20 + h.getUint32(16, true); let i = 20, x = h.getUint32(4, true), y = h.getUint32(12, true);
  const num = () => { let v = 0, s = 1, b; do { b = u[i++]; v += (b & 127) * s; s *= 128; } while (b & 128); return v; }, pos = new Int32Array(n), acc = new Int32Array(n);
  for (let j = 0; j < n; j++) pos[j] = x += num(); if (i !== pe || x !== last) throw new Error('element file damaged'); for (let j = 0; j < n; j++) { const v = num(); acc[j] = y += v & 1 ? -(v + 1) / 2 : v / 2; } if (u.length !== i + 2 * n) throw new Error('element file damaged');
  return { n, pos, acc, len: u.subarray(i, i + n), kind: u.subarray(i + n, i + 2 * n) };
}
const parts = MAN.map((s) => (s ? s.split(' ') : []).map((x) => { const [a, id] = x.split('.'); return { from: parseInt(a, 36), id, file: null, used: 0 }; }));
export const fileList = () => parts.map((L) => L.map((q) => q.id));
let tick = 0; const KEEP = 14;
function load(q) { q.used = ++tick; if (!q.file) { q.file = bytes(q.id, 'regulatory elements').then(openEl).catch((e) => { q.file = null; throw e; }); parts.flat().filter((z) => z.file).sort((a, b) => b.used - a.used).slice(KEEP).forEach((z) => { z.file = null; }); } return q.file; }
export const elFiles = (c, lo, hi) => { const L = parts[c] || []; return Promise.all(L.filter((q, i) => q.from <= hi && (i + 1 === L.length || L[i + 1].from > lo - 400)).map(load)); };
const first = (F, lo) => { let a = 0, b = F.n; while (a < b) { const m = (a + b) >> 1; if (F.pos[m] < lo - 400) a = m + 1; else b = m; } return a; };
export const elem = (F, i) => ({ s: F.pos[i], e: F.pos[i] + F.len[i] + 99, k: F.kind[i], t: F.kind[i] & 7, acc: `EH38E${String(F.acc[i]).padStart(7, '0')}` });
export const within = (files, lo, hi, get = elem) => { const out = []; for (const F of files) for (let i = first(F, lo); i < F.n && F.pos[i] <= hi; i++) if (F.pos[i] + F.len[i] + 99 >= lo) out.push(get(F, i)); return out; };
// every element that touches lo–hi (from 1, both ends included), by place: { s, e, k: kind, t: type, acc }
export const elIn = async (c, lo, hi) => within(await elFiles(c, lo, hi), lo, hi);
// ── words ──
const n0 = (n) => n.toLocaleString('en-US'), dot = (t) => `<i style="background:${TYPES[t].col}"></i>`;
export const elName = (e) => `${TYPES[e.t].name}${silent(e.k) ? ', silencer' : ''}`;
export const elTip = (e, hint) => `<b style="color:${TYPES[e.t].col}">${elName(e)}</b><span>${n0(e.e - e.s + 1)} letters · ${e.acc}</span>${hint ? `<br><span>${hint}</span>` : ''}`;
export const countBy = (L) => { const n = TYPES.map(() => 0); let s = 0; L.forEach((e) => { n[e.t]++; if (silent(e.k)) s++; }); return { n, s }; };
const SRC = '<p class="source">Elements and types: ENCODE Registry of candidate cis-regulatory elements V4. Silencers: its REST and STARR-seq sets. Both: <a href="https://doi.org/10.1038/s41586-025-09909-9" target="_blank" rel="noopener">Moore et al., Nature 2026</a>.</p>';
export const typeList = () => `<ul class="tffam">${TYPES.map((t, i) => `<li>${dot(i)}<div><b>${t.name}</b><span>${t.say[0].toUpperCase()}${t.say.slice(1)}. ${n0(t.n)} in the genome.</span></div></li>`).join('')}<li><i class="silk"></i><div><b>Silencer</b><span>An element of any type with signs that it holds genes down. ${n0(SILN)} are known here, and that is far from all: they come from the factor REST in 29 experiments and from one test in one blood cancer cell line. An element without this mark may still be a silencer.</span></div></li></ul>`;
export const HOW = '<p class="mnote">ENCODE sorts these stretches by what was measured on them, over 1,679 samples of cells and tissues taken together: how open the DNA is, two marks on the histones (H3K4me3 and H3K27ac), and the factor CTCF. The type is a signal, not proof of a job, and in any one cell type most of them are quiet.</p>';
// one element in full. act: is it an enhancer with predicted genes (filled in later)
export function elOne(e, { chrom, at = '', read = true, head = true } = {}) {
  const t = TYPES[e.t]; return `${head ? `<div class="tfhead elhead" style="--c:${t.col}"><b>${t.name}</b><span>${t.k}</span></div><p class="mnote">${chrom}:${n0(e.s)}–${n0(e.e)} · ${n0(e.e - e.s + 1)} letters · <span class="mono">${e.acc}</span>${at ? ` · ${at}` : ''}</p>` : `<p class="mnote">In ENCODE: <b style="color:${t.col}">${t.k}</b>, <span class="mono">${e.acc}</span></p>`}
    <p class="summary">${t.say[0].toUpperCase()}${t.say.slice(1)}.</p>${silent(e.k) ? `<p class="summary elsil"><b>Also a silencer.</b> ${silWords(e.k).join(' ')}</p>` : ''}<div class="elact"></div><div class="elimp"></div><div class="eltf"></div><div class="elmeth"></div>${read ? '<button type="button" class="ageon elread">Read its letters ›</button>' : ''}`;
}
// the section on the cards of a gene, a part, a piece. L: the elements here, V: those shown, sel: the chosen one, only: type picked (8 = silencers) or −1
export function elCard({ L, V, sel, only, on, chrom, at, read, open, where }) {
  const head = `<h3>Regulatory elements</h3>`; if (!on) return `${head}<button type="button" class="ageon elon">Show them under the DNA ›</button><p class="mnote">Promoters, enhancers, CTCF sites and silencers from ENCODE.</p>`;
  if (!L) return `${head}<p class="mnote">Loading…</p>`; if (!L.length) return `${head}<p class="mnote">ENCODE lists none ${where}.</p><button type="button" class="linkish eloff">Hide this layer</button>`;
  const c = countBy(L), chip = (i, col, name, n) => `<button type="button" data-t="${i}" class="${only === i ? 'on' : ''}" aria-pressed="${only === i}">${col}${name}<small>${n0(n)}</small></button>`, k = sel ? V.indexOf(sel) : -1;
  return `${head}<p class="summary"><b>${n0(L.length)}</b> ${where}, drawn as coloured troughs under the DNA.</p><div class="tfchips elchips">${TYPES.map((t, i) => (c.n[i] ? chip(i, dot(i), t.name, c.n[i]) : '')).join('')}${c.s ? chip(8, '<i class="silk"></i>', 'Silencer', c.s) : ''}</div>
    <div class="elstep"><button type="button" data-d="-1" aria-label="Previous element">‹</button><span>${k >= 0 ? `${n0(k + 1)} of ${n0(V.length)}` : `${n0(V.length)} to step through`}</span><button type="button" data-d="1" aria-label="Next element">›</button></div>
    <div class="elsel">${sel ? elOne(sel, { chrom, at, read }) : '<p class="mnote">Click one under the DNA, or step through them.</p>'}</div>
    <details class="tfdet" data-d="types"${open ? ' open' : ''}><summary>What the types mean</summary>${typeList()}${HOW}</details><button type="button" class="linkish eloff">Hide this layer</button>${SRC}`;
}
// the legend on the strand's panel. off: types left out
export const elLegend = (off) => `${LANES.map((i) => `<button type="button" data-t="${i}" aria-pressed="${!off.has(i)}" title="${esc(TYPES[i].say)}">${dot(i)}<span>${TYPES[i].name}</span><em>${n0(TYPES[i].n)}</em></button>`).join('')}<button type="button" data-t="8" aria-pressed="${!off.has(8)}" title="Elements of any type with signs that they hold genes down"><i class="silk"></i><span>Silencer</span><em>${n0(SILN)}</em></button><p>Every stretch that ENCODE lists, each where it lies, as a band of stripes in the wide groove: one lane for each type. Stripes are drawn wider than to scale. Click one to see what is known there, click a type to hide it.</p><p>The types are signals measured over 1,679 samples, not proof of a job. Most silencers are still unknown.</p>`;
// a place on the strand that is one element
export const elPlace = (e, chrom) => `<section class="sec elsec">${elOne(e, { chrom, read: false, head: false })}${SRC}</section>`;
export const elRow = (L) => { const c = countBy(L); return `${L.length === 1 ? 'Regulatory element' : 'Regulatory elements'}${L.length ? `<small>${TYPES.map((t, i) => (c.n[i] ? `<i style="--c:${t.col}">${n0(c.n[i])} ${c.n[i] === 1 ? t.name.toLowerCase().replace('ctcf', 'CTCF').replace('h3k4me3', 'H3K4me3') : t.many}</i>` : '')).filter(Boolean).join(' ')}${c.s ? ` <i style="--c:#fff">${n0(c.s)} silencer${c.s === 1 ? '' : 's'}</i>` : ''}</small>` : ''}`; };
export const EL_HEAD = ['accession', 'chromosome', 'start', 'end', 'encode_class', 'type', 'silencer_evidence'], elCsv = (e, chrom) => [e.acc, chrom, e.s, e.e, TYPES[e.t].k, TYPES[e.t].name.toLowerCase().replace('ctcf', 'CTCF').replace('h3k4me3', 'H3K4me3'), silShort(e.k).join('; ')];
