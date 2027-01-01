// From stem cell to tissue: how the same promoter is methylated, and how much RNA the gene makes, in stem cells, in the blood cells they give rise to, and in tissue.
// Methylation of states 0–11 rides in the ageing file (ageing.js): 12 characters per CpG, 0–62 = 0–100% methylated, 63 = not measured.
// stem.json holds the rest: RNA per gene and cell type, and methylation of states 12–13 at the CpGs of an older array.
import { get } from './net.js';
import { esc } from './anatomy.js';
import { strands } from './rna.js';
export const NS = 12;
// `of` groups the states by study, because only a comparison inside one study is clean; m = methylation samples, r = place in stem.json, rn = RNA samples; as = how a sentence names them
export const STATES = [
  { k: 'esc', label: 'Embryonic stem cells', short: 'ES cells', m: 19, r: 0, rn: 107, of: 'p', note: 'grown in the laboratory', as: 'ES cells' },
  { k: 'ipsc', label: 'iPS cells', short: 'iPS cells', m: 29, r: 1, rn: 52, of: 'p', note: 'adult cells reprogrammed back to a pluripotent state', as: 'iPS cells' },
  { k: 'npc', label: 'Nerve precursors', short: 'Nerve prec.', m: 9, r: -1, rn: 0, of: 'p', note: 'made in the dish from ES and iPS cells over 22 to 42 days; this study has no RNA for them', as: 'nerve precursors' },
  { k: 'hsc', label: 'Blood stem cells', abbr: 'HSC', short: 'HSC', m: 5, r: 4, rn: 4, of: 'b', note: 'hematopoietic stem cells, sorted from bone marrow', as: 'blood stem cells' },
  { k: 'mpp', label: 'Multipotent', abbr: 'MPP', short: 'MPP', m: 5, r: 5, rn: 4, of: 'b', note: 'multipotent progenitors, the stem cell’s first step', as: 'multipotent progenitors' },
  { k: 'lmpp', label: 'Lymphoid-primed', abbr: 'LMPP', short: 'LMPP', m: 5, r: 6, rn: 3, of: 'b', note: 'lymphoid-primed multipotent progenitors', as: 'lymphoid-primed progenitors' },
  { k: 'cmp', label: 'Myeloid', abbr: 'CMP', short: 'CMP', m: 5, r: 7, rn: 4, of: 'b', note: 'common myeloid progenitors', as: 'myeloid progenitors' },
  { k: 'gmp', label: 'White-cell branch', abbr: 'GMP', short: 'GMP', m: 5, r: 8, rn: 4, of: 'b', note: 'granulocyte-macrophage progenitors', as: 'the white-cell branch' },
  { k: 'mep', label: 'Red-cell branch', abbr: 'MEP', short: 'MEP', m: 5, r: 9, rn: 4, of: 'b', note: 'megakaryocyte-erythroid progenitors', as: 'the red-cell branch' },
  { k: 'fetal', label: 'Fetal tissue', short: 'Fetal', m: 37, r: 17, rn: 12, of: 't', note: 'whole tissue; methylation from 10 organs, RNA from 7', as: 'fetal tissue' },
  { k: 'adult', label: 'Adult tissue', short: 'Adult', m: 23, r: 18, rn: 20, of: 't', note: 'whole tissue; methylation from 13 organs, RNA from 12', as: 'adult tissue' },
  { k: 'prim', label: 'Cells from tissue', short: 'Primary', m: 22, r: 19, rn: 31, of: 't', note: 'fibroblasts, muscle, skin and other mature cells grown in culture', as: 'cells from tissue' },
  { k: 'msc', label: 'Mesenchymal', abbr: 'MSC', short: 'MSC', m: 4, r: 2, rn: 4, of: 's', note: 'mesenchymal stem cells, among them lines from bone marrow and fat, grown in culture' },
  { k: 'nsc', label: 'Neural', abbr: 'NSC', short: 'NSC', m: 2, r: 3, rn: 2, of: 's', note: 'neural stem cell lines, grown in culture; only two, and such lines differ a lot from one another' },
  // mature blood cells: RNA only
  { k: 'clp', label: 'Lymphoid progenitors', short: 'Lymphoid', m: 0, r: 10, rn: 3, of: 'm', note: 'common lymphoid progenitors', as: 'lymphoid progenitors' },
  { k: 'ery', label: 'Red-cell precursors', short: 'Red cells', m: 0, r: 11, rn: 3, of: 'm', note: 'erythroblasts, on their way to red blood cells', as: 'red-cell precursors' },
  { k: 'mono', label: 'Monocytes', short: 'Monocytes', m: 0, r: 12, rn: 4, of: 'm', note: 'from blood', as: 'monocytes' },
  { k: 'bcell', label: 'B cells', short: 'B cells', m: 0, r: 13, rn: 4, of: 'm', note: 'from blood', as: 'B cells' },
  { k: 'cd4', label: 'CD4 T cells', short: 'CD4 T', m: 0, r: 14, rn: 4, of: 'm', note: 'from blood', as: 'CD4 T cells' },
  { k: 'cd8', label: 'CD8 T cells', short: 'CD8 T', m: 0, r: 15, rn: 4, of: 'm', note: 'from blood', as: 'CD8 T cells' },
  { k: 'nk', label: 'NK cells', short: 'NK', m: 0, r: 16, rn: 4, of: 'm', note: 'natural killer cells, from blood', as: 'NK cells' },
];
export const NM = 14, ORDER = [0, 1, 2, 12, 13, 3, 4, 5, 6, 7, 8, 14, 15, 16, 17, 18, 19, 20, 9, 10, 11]; // NM: states up to here can have methylation
export const BLOCK = { p: { label: 'Pluripotent cells', col: '#c77dff' }, s: { label: 'Stem cells from tissue', col: '#ff8fc7' }, b: { label: 'Blood: stem cell to progenitor', col: '#ff8a5a' }, m: { label: 'Mature blood cells', col: '#ffc27a' }, t: { label: 'Tissue', col: '#3fd4ff' } };

// ── stem.json ──
let X = null, xP = null;
const A64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/', V = new Uint8Array(128); for (let i = 0; i < 64; i++) V[A64.charCodeAt(i)] = i;
export function stemData() {
  return xP || (xP = get('stem.json').then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).then((D) => {
    const at = new Map(), old = new Map(), v = (s, i) => V[s.charCodeAt(i)]; let g = 0; D.g.forEach((d, i) => { g += d; at.set(g, i); });
    for (let i = 0; i < D.m.length; i += 7) { let n = 0; for (let j = 0; j < 5; j++) n = n * 64 + v(D.m, i + j); old.set(n, [v(D.m, i + 5) / 62, v(D.m, i + 6) / 62]); }
    const sq = new Set(); g = 0; (D.sq || []).forEach((d) => sq.add(g += d)); // genes whose array probe missed RNA that sequencing finds
    return (X = { ...D, at, old, sq, W: D.states.length * 2 + 2 });
  }).catch((e) => { xP = null; throw e; }));
}
// RNA of one gene: per cell type { c: 0 off · 1 found in a minority of samples · 2 on, lv: log2 level, rk: share of genes below it in that cell }, null where not measured
export function rnaOf(gi) {
  if (!X || !X.at.has(gi)) return null; const o = X.at.get(gi) * X.W, v = (i) => V[X.d.charCodeAt(o + i)], n = X.states.length, out = [];
  for (let k = 0; k < n; k++) {
    const x = v(k * 2) << 6 | v(k * 2 + 1), c = x >> 10; if (c === 3) { out.push(null); continue; }
    const lv = X.off + (x & 1023) * X.step, q = X.q[X.states[k]]; let a = 0, b = 100; while (a < b) { const m = (a + b + 1) >> 1; if (q[m] <= lv) a = m; else b = m - 1; } out.push({ c, lv, rk: a });
  }
  const far = [v(n * 2), v(n * 2 + 1)].map((x) => (x === 63 ? -1 : x)); return { k: out, far, sq: X.sq.has(gi) }; // sq: ES and iPS cells read by sequencing; far: the progenitor and the mature cell furthest from the blood stem cell, where every donor agrees
}

export const stemAt = (F, i, s) => { if (s >= NM) return -1; if (s >= NS) { const o = X && X.old.get(F.num[i]); return o ? o[s - NS] : -1; } const v = F.st[i * NS + s]; return v === 63 ? -1 : v / 62; }; // −1 = not measured
export const stemAny = (F, i) => { for (let s = 0; s < NS; s++) if (F.st[i * NS + s] !== 63) return true; return false; };
// how much a CpG differs between the states, 0–1: the spread that makes a site worth looking at
export function stemSpread(F, i) { let lo = 2, hi = -1; for (let s = 0; s < NS; s++) { const v = stemAt(F, i, s); if (v < 0) continue; if (v < lo) lo = v; if (v > hi) hi = v; } return hi < 0 ? 0 : hi - lo; }
const pc = (v) => `${Math.round(v * 100)}%`;

// ── the bar ── (shares its place with the ageing slider and the mutation bar)
export class StemBar {
  constructor({ host, onToggle, onPick }) {
    this.on = false; this.s = 3; this.cb = { onToggle, onPick }; this.host = host;
    const b = this.btn = document.createElement('button'); b.type = 'button'; b.className = 'glass agebtn stembtn'; b.innerHTML = '<i></i><span class="lg">Stem cell to tissue</span><span class="sm">Stem cells</span>'; b.title = 'Stem cell to tissue'; b.setAttribute('aria-label', b.title); b.onclick = () => this.toggle(true); host.appendChild(b);
    const x = this.box = document.createElement('div'); x.className = 'glass stembox'; x.setAttribute('role', 'group'); x.setAttribute('aria-label', 'Stem cell to tissue');
    x.innerHTML = `<div class="schips">${ORDER.map((s) => { const t = STATES[s]; return `<button type="button" class="schip" data-s="${s}" style="--c:${BLOCK[t.of].col}" title="${esc(t.label)}${t.of === 's' ? ' stem cells' : ''} · ${esc(t.note)}"><i></i>${esc(t.short)}</button>`; }).join('')}</div>
      <span class="smsg"></span><span class="ageleg" title="Share of DNA copies methylated at that CpG"><em>0%</em><i></i><em>100%</em></span><button type="button" class="agex" aria-label="Turn this layer off" title="Turn this layer off">×</button>`; host.appendChild(x);
    x.onclick = (e) => { const q = e.target.closest('button'); if (!q) return; if (q.dataset.s) this.pick(+q.dataset.s); else if (q.classList.contains('agex')) this.toggle(false); };
  }
  toggle(on) { this.on = on; this.paint(); this.cb.onToggle(on); }
  pick(s) { this.s = s; this.paint(this.msg); const c = this.box.querySelector('.schip.on'); if (c) c.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' }); this.cb.onPick(); }
  paint(msg) {
    this.msg = msg || ''; this.host.classList.toggle('stem', this.on); const q = (x) => this.box.querySelector(x);
    this.box.querySelectorAll('.schip').forEach((c) => { const on = +c.dataset.s === this.s; c.classList.toggle('on', on); c.setAttribute('aria-pressed', String(on)); });
    q('.smsg').textContent = this.msg; this.box.classList.toggle('nodata', !!msg);
    const c = q('.schips'); c.classList.toggle('more', c.scrollWidth > c.clientWidth + 2);
  }
}

// ── on the card ──
export const SHOW = ['POU5F1', 'KLF1', 'HLF', 'RUNX1', 'SOX2', 'NEUROD1'];
const ramp = (v) => { const A = [63, 212, 255], B = [244, 241, 255], C = [255, 122, 31], t = v < 0.5 ? v * 2 : (v - 0.5) * 2, P = v < 0.5 ? A : B, Q = v < 0.5 ? B : C; return `rgb(${P.map((q, i) => Math.round(q + (Q[i] - q) * t)).join(',')})`; };
// promoter methylation per state. The two states from the older array have few CpGs, so they count only where those few speak for the whole promoter: in the states where all CpGs are known, both averages must agree within 12 points.
export function promOf(F, I) {
  const mean = (L, s) => { let a = 0, n = 0; L.forEach((i) => { const v = stemAt(F, i, s); if (v >= 0) { a += v; n++; } }); return n ? a / n : -1; };
  const M = STATES.map((t, s) => (s < NS ? mean(I, s) : -1)), few = I.filter((i) => stemAt(F, i, NS) >= 0); let ok = few.length > 0;
  for (let s = 0; s < NS && ok; s++) if (M[s] >= 0 && Math.abs(mean(few, s) - M[s]) > 0.12) ok = false;
  if (ok) for (let s = NS; s < NM; s++) M[s] = mean(few, s); return { M, few: few.length, ok };
}
const on = (x) => !!x && x.c === 2, off = (x) => !!x && x.c === 0, times = (d) => { const f = 2 ** Math.abs(d); return f >= 100 ? 'over 100 times' : f >= 10 ? `about ${Math.round(f / 5) * 5} times` : `about ${Math.round(f)} times`; };
// what the two columns say together, in at most three sentences
export function reading(M, R) {
  const out = [], has = M.some((v) => v >= 0), avg = (...a) => { const L = a.map((s) => M[s]).filter((v) => v >= 0); return L.length ? L.reduce((x, y) => x + y, 0) / L.length : -1; };
  const path = (a, b, up, A, B) => { // methylation in the same two cells: does it fit what the RNA does?
    if (a < 0 || b < 0) return ''; const d = b - a; if (Math.abs(d) < 0.15) return ` Its promoter methylation is about the same in both (${pc(a)} and ${pc(b)}), so this mark alone doesn’t explain it.`;
    return ` Promoter methylation ${(d < 0) === up ? 'fits' : 'does not fit the usual pattern'}: ${pc(a)} in ${A}, ${pc(b)} in ${B}.`;
  };
  if (R) {
    const E = R.k, pl = [E[0], E[1]], ti = [E[17], E[18], E[19]], P = avg(0, 1), T = avg(10), quiet = (L) => L.every((x) => x && x.c < 2 && x.rk < 50), offIn = (L, a, b) => (L.every(off) ? `off in ${a}` : `off in most ${b} samples`), pOff = offIn(pl, 'ES and iPS cells', 'ES and iPS'), tOff = offIn(ti, 'tissue', 'tissue'), Cap = (t) => t[0].toUpperCase() + t.slice(1);
    const blood = E.slice(4, 10), strong = ti.filter((x) => on(x) && x.rk >= 60), si = strong.length === 1 ? ti.indexOf(strong[0]) : 1, TI = 9 + si, TN = ['fetal tissue', 'adult tissue', 'cells grown from tissue'][si], PN = 'ES and iPS cells';
    if (quiet(pl) && blood.every((x) => on(x) && x.rk >= 75)) out.push(`<b>On in blood stem cells and every progenitor, ${pOff}.</b>${path(P, M[3], true, PN, 'blood stem cells')}`);
    else if (pl.every(on) && quiet(ti)) out.push(`<b>On in ES and iPS cells, ${tOff}.</b>${path(P, T, false, PN, 'adult tissue')}`);
    else if (quiet(pl) && strong.length) out.push(`<b>${Cap(pOff)}, on in ${strong.length === 1 ? TN : 'tissue'}.</b>${path(P, M[TI], true, PN, TN)}`);
    else if (pl.every(on) && E[18] && !R.sq) { const d = E[18].lv - (E[0].lv + E[1].lv) / 2; if (Math.abs(d) >= 2) out.push(on(E[18]) ? `<b>Much ${d > 0 ? 'more' : 'less'} RNA in adult tissue than in ES and iPS cells.</b>${path(P, T, d > 0, PN, 'adult tissue')}` : `<b>On in ES and iPS cells, off in most adult tissue samples.</b>${path(P, T, false, PN, 'adult tissue')}`); }
    const [f, g] = R.far, H = E[4], say = (r, t, m) => { const x = E[r], d = x.lv - H.lv, w = !on(H) && on(x) ? `<b>Off in blood stem cells, on in ${t.as}.</b>` : on(H) && !on(x) ? `<b>On in blood stem cells, off in ${t.as}.</b>` : `<b>${times(d)[0].toUpperCase() + times(d).slice(1)} ${d > 0 ? 'more' : 'less'} RNA in ${t.as} than in blood stem cells.</b>`; return w + (m >= 0 ? path(M[3], m, d > 0, 'blood stem cells', t.as) : ''); };
    // a headline needs more than traces: "on" from off must reach the top quarter of genes, and mature cells get one only for a clean switch or a change of 16 times and more
    const sw = (r) => (!on(H) && on(E[r]) ? E[r].rk >= 75 : on(H) && !on(E[r]) ? H.rk >= 75 : null), F0 = f >= 0 ? sw(f) : false;
    if (F0 || F0 === null) { const s = STATES.findIndex((t) => t.r === f); out.push(say(f, STATES[s], M[s])); } else if (g >= 0 && (sw(g) || (sw(g) === null && Math.abs(E[g].lv - H.lv) >= 4 && Math.max(E[g].rk, H.rk) >= 75))) out.push(say(g, STATES.find((t) => t.r === g), -1));
    const all = E.filter((x) => x), lowM = has && Math.max(...M.filter((v) => v >= 0)) < 0.25;
    if (!out.length && all.length && all.every(on)) out.push('<b>On in every cell state.</b>' + (lowM ? ' The promoter is unmethylated throughout, as it is for most genes that every cell needs.' : ''));
    else if (!out.length && all.length && all.every((x) => x.c < 2)) out.push(lowM ? '<b>Unmethylated everywhere, yet no RNA found in most samples of any cell here.</b> An unmethylated promoter lets a gene be used; it does not switch it on.' : '<b>No RNA found in most samples of any cell here.</b> It may make very little, or work mainly in cells that are not on this list.');
  }
  if (!out.length && has) { const L = M.filter((v) => v >= 0), lo = Math.min(...L), hi = Math.max(...L); if (hi - lo < 0.15) out.push(`Promoter methylation is much the same in every cell state (${pc(lo)} to ${pc(hi)}).`); }
  return out;
}
export function stemCard({ F, I, gi, xy = false, sel, picks = '', open = false }) {
  const { M, few, ok } = F && I.length ? promOf(F, I) : { M: STATES.map(() => -1), few: 0, ok: false }, R = rnaOf(gi), has = M.some((v) => v >= 0);
  if (!has && !R) return `<p class="mnote">Neither this gene’s promoter methylation nor its RNA was measured in these studies.</p>${picks}`;
  const rna = (x, n) => (!x ? '<i class="r"></i><b title="Not measured">—</b>' : x.c === 0 ? `<i class="r"></i><b class="off" title="RNA not detected (${n} samples)">off</b>` : `<i class="r"><u style="width:${x.rk}%"${x.c === 1 ? ' class="part"' : ''}></u></i><b title="${x.c === 1 ? 'Detected in fewer than half' : 'Detected in at least half'} of ${n} samples. More RNA than ${x.rk}% of genes in this cell">${x.c === 1 ? 'some' : x.rk}</b>`);
  const row = (t, s) => { const v = M[s], y = R ? R.k[t.r] : null, few2 = s >= NS && s < NM && has && !ok, rn = R && R.sq && s < 2 ? X.sn[s] : t.rn; return `<button type="button" class="srow${s === sel ? ' on' : ''}" data-s="${s}" title="${esc(t.note)} · ${t.m || 'no'} methylation samples, ${R && R.sq && s < 2 ? `RNA sequenced in ${rn} lines` : `${t.rn || 'no'} RNA samples`}"><span>${esc(t.label)}${t.abbr ? ` <em>${t.abbr}</em>` : ''}</span><i>${v < 0 ? '' : `<u style="width:${(v * 100).toFixed(1)}%;background:${ramp(v)}"></u>`}</i><b${v < 0 ? ` title="${few2 && few ? 'Too few CpGs were measured here to speak for the whole promoter' : 'Not measured'}"` : ''}>${v < 0 ? '—' : pc(v)}</b>${rna(t.r < 0 ? null : y, rn)}</button>`; };
  let h = '<div class="shead"><span></span><span title="Share of DNA copies methylated, averaged over the promoter’s CpGs">Methylation</span><span title="How this gene ranks among all genes in that cell: 95 = more RNA than 95% of them">RNA rank</span></div>', last = '';
  ORDER.forEach((s) => {
    const t = STATES[s]; if (t.of === 'm') { if (last !== 'm') h += mat(); last = 'm'; return; } if (t.of !== last) { last = t.of; h += `<div class="sgrp" style="--c:${BLOCK[t.of].col}">${BLOCK[t.of].label}</div>`; } h += row(t, s);
  });
  function mat() { return R && R.k[10] ? `<details class="smat"${open || sel >= NM ? ' open' : ''}><summary>Mature blood cells <em>RNA only</em></summary>${ORDER.filter((s) => s >= NM).map((s) => row(STATES[s], s)).join('')}</details>` : ''; }
  const L = reading(M, R);
  return `${L.map((x) => `<p class="mline">${x}</p>`).join('')}<div class="slad">${h}</div>
    <p class="mnote">${has ? `<b>Methylation:</b> average of ${I.length} CpG${I.length > 1 ? 's' : ''} in the 1.5 kb around the start of transcription. Click a row to colour the DNA by that cell. ` : `<b>Methylation:</b> ${xy ? 'not included for chromosomes X and Y' : 'no CpG was measured near the start of transcription'}. Click a row to see the RNA of that cell. `}<b>RNA rank:</b> 95 means more RNA than 95% of genes in that cell; off means none detected, though very small amounts can be missed.</p>
    <p class="mnote"><b class="rnakey">The green strand</b> is RNA being copied from the gene: when RNA was found in the chosen cell, one polymerase runs along the gene once and lets it go at the end. It shows the direction and that the gene is read, not how much. The RNA rank says how much RNA the cell holds, which depends both on how fast it is made and on how long it lasts. Click the cell again to repeat it.</p>
    <p class="mnote">Across 17,440 protein-coding genes in blood stem cells, 78% of those with a promoter under 25% methylated are on, against 14% of those above 60%. The two usually agree, but not always.</p>${picks}
    <p class="msource">Compare rows inside one block; between blocks, part of any difference is the laboratory and the method. ES, iPS, nerve, mesenchymal and neural cells and all tissue: Nazor et al., Cell Stem Cell 2012 (GSE31848, GSE30653 and, for RNA, the array GSE30652). For 2,834 genes the array found no RNA in ES and iPS cells but sequencing of 30 other lines did (Choi et al., Nature Biotechnology 2015, GSE73211): there those two rows come from sequencing, and what the same probe reads as “off” elsewhere is left out as not measured. Mesenchymal and neural stem cell methylation comes from an older array, aligned with five cell types measured on both. Blood methylation, bone marrow of five healthy donors: Jung et al., Nature Communications 2015 (GSE63409). Blood RNA, sequenced from other donors, three or four per cell type: Corces et al., Nature Genetics 2016 (GSE74246); it does not tell the two DNA strands apart, so a low rank can come from a gene lying opposite, and sorted cells are never perfectly pure. ES, iPS and the stem cells from tissue were grown in culture. Tissue is a mixture of cell types, and the organs sampled for methylation and RNA are not all the same. Group averages: they say nothing about one person.</p>`;
}
// what the gene view draws and says for one cell: strands of RNA and a few words
export function rnaDraw(gi, s) {
  const t = STATES[s], R = X && rnaOf(gi), x = R && t.r >= 0 ? R.k[t.r] : null, who = t.abbr || t.as;
  return { n: strands(x), cell: who, say: !x ? `RNA not measured in ${who}` : x.c === 0 ? `no RNA found in ${who}` : x.c === 1 ? `RNA in only some samples of ${who}` : `RNA rank ${x.rk} in ${who}` };
}
export const stemTip = (F, i, s, hint) => { const v = stemAt(F, i, s), d = stemSpread(F, i); return `<b>${STATES[s].label}</b><span>${v < 0 ? 'not measured here' : `${pc(v)} methylated`}</span><br><span>${d > 0.2 ? `differs by ${pc(d)} between cell states` : 'much the same in every cell state'} · ${hint}</span>`; };
