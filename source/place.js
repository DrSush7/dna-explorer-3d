// What this page knows about any stretch of DNA (GRCh38, 1-based, both ends included): read from the same files as the views, for the card on the strand and for the download.
import { esc } from './anatomy.js';
import { tfIn, tfTab, tfTable, FAM } from './tf.js';
import { enhAll } from './enhancers.js';
import { elIn, elRow, elPlace, elName, TYPES } from './elements.js';
import { atlasIn, CELLS } from './atlas.js';
import { ageFile, cgName, rampCss } from './ageing.js';
import { mutsOf, mutCounts, GROUP } from './mutation.js';
import { lettersHeld, anyLetters, unknownIn, ALL } from './letters.js';
import { pieceRange, pieceCount } from './piecedata.js';
import { bandAt } from './karyo.js';
export const AUTO = 5e6, MOST = 2e7; // up to AUTO bases everything is read at once; up to MOST on a click; beyond that genes only
const lower = (P, x, n = P.length) => { let a = 0, b = n; while (a < b) { const m = (a + b) >> 1; if (P[m] < x) a = m + 1; else b = m; } return a; };
const RC = new Uint8Array(128).fill(78); [[65, 84], [84, 65], [67, 71], [71, 67], [78, 78]].forEach(([a, b]) => { RC[a] = b; });
export const flip = (s) => { let o = ''; for (let i = s.length - 1; i >= 0; i--) o += String.fromCharCode(RC[s.charCodeAt(i)]); return o; };
// X: what the page lends: G, chrFirst, chrTotal, CHR, CHROMS, structOf, smallGene
export function genesIn(X, c, a, b) { const o = [], lo = X.chrFirst[c]; for (let i = lo; i < lo + X.chrTotal[c]; i++) { if (X.G[i][3] > b) break; if (X.G[i][4] >= a) o.push(i); } return o; }
export function genesBeside(X, c, a, b) { const lo = X.chrFirst[c]; let l = -1, r = -1; for (let i = lo; i < lo + X.chrTotal[c]; i++) { const g = X.G[i]; if (g[4] < a && (l < 0 || g[4] > X.G[l][4])) l = i; if (g[3] > b) { r = i; break; } } return [l, r]; }
export const bandsOf = (X, c, a, b) => { const B = X.CHROMS[c].bands; if (!B || !B.length) return ''; const x = bandAt(B, a), y = bandAt(B, b); return !x ? '' : `${X.CHROMS[c].n}${x[2]}${y && y !== x ? `–${y[2]}` : ''}`; };
// arrays' CpGs of the stretch: indices into the ageing file
export async function arrayIn(c, a, b) { const F = await ageFile(c), I = []; if (F) for (let i = lower(F.pos, a, F.n); i < F.n && F.pos[i] <= b; i++) I.push(i); return { F, I }; }
// known disease mutations of the stretch, each once, with every gene it is listed under
export async function mutsIn(X, c, a, b, genes) {
  const M = new Map(); for (const gi of genes) { const st = await X.structOf(gi), Q = st && await mutsOf(c, gi - X.chrFirst[c], st); if (Q) for (const v of Q.L) { if (v.pos + Math.max(0, v.del - 1) < a || v.pos > b) continue; const m = M.get(v.id); if (m) m.genes.push(gi); else M.set(v.id, { v, genes: [gi] }); } }
  return [...M.values()].sort((x, y) => x.v.pos - y.v.pos || x.v.id - y.v.id);
}
// the stretches whose letters are on the page: first to last exon of every gene, and 1,000 bases on either side
export async function readable(X, c, a, b) {
  const R = []; for (const gi of genesIn(X, c, a - 1000, b + 1000)) { const st = await X.structOf(gi); if (!st) continue; const e = st.exons.flat(), x = Math.max(a, Math.min(...e) - 1000), y = Math.min(b, Math.max(...e) + 1000); if (y >= x) R.push([x, y]); }
  R.sort((x, y) => x[0] - y[0]); const U = []; for (const [x, y] of R) { const l = U[U.length - 1]; if (l && x <= l[1] + 1) l[1] = Math.max(l[1], y); else U.push([x, y]); } return U;
}
// + strand letters of a … b as character codes, 0 where the page has none
export async function lettersIn(X, c, a, b, say = () => {}) {
  if (ALL) return anyLetters(c, a, b, !genesIn(X, c, a, b).length); // every letter of the genome is here
  const q = await lettersHeld(c, a, b), U = await readable(X, c, a, b), hole = (x, y) => { for (let i = x - a; i <= y - a; i++) if (!q[i]) return true; return false; };
  if (U.some(([x, y]) => hole(x, y))) for (const gi of genesIn(X, c, a - 1000, b + 1000)) { // genes without a long intron, and the 1,000 bases beside every gene, come from the files of the gene view
    const st = await X.structOf(gi); if (!st) continue; const e = st.exons.flat(), lo = Math.min(...e) - 1000, hi = Math.max(...e) + 1000; if (hi < a || lo > b || !hole(Math.max(a, lo), Math.min(b, hi))) continue; say(X.G[gi][0]);
    for (const [from, s] of await X.smallGene(gi, st)) { const i0 = Math.max(0, a - from), i1 = Math.min(s.length, b - from + 1); for (let i = i0; i < i1; i++) if (!q[from + i - a]) q[from + i - a] = s.charCodeAt(i); }
  }
  return q;
}
// q (from a) → stretches of letters without a hole: [first position, letters]
export function runsOf(q, a) { const D = new TextDecoder('latin1'), o = []; let i = 0; while (i < q.length) { if (!q[i]) { i++; continue; } let j = i; while (j < q.length && q[j]) j++; o.push([a + i, D.decode(q.subarray(i, j))]); i = j; } return o; }
// where a position can be opened letter by letter: a named or coding gene first, an exon before an intron
export async function spotOf(X, c, p) {
  let best = null; for (const gi of genesIn(X, c, p - 1000, p + 1000)) {
    const st = await X.structOf(gi); if (!st) continue; const g = X.G[gi], n = pieceCount(st), pri = (g[6] === 'pc' ? 4 : 0) + (g[10] ? 2 : 0) - (g[13] & 2 ? 2 : 0), e = st.exons.flat(), lo = Math.min(...e), hi = Math.max(...e), plus = st.strand === 1;
    let s = null; if (p < lo || p > hi) { const d = p < lo ? lo - p : p - hi; if (d > 1000) continue; const up = (p < lo) === plus; s = { gi, part: up ? 'promoter' : 'terminator', at: up ? 1000 - d : d - 1, sc: pri - 8, d }; }
    else for (let k = 0; k < n; k++) { const r = pieceRange(st, k); if (p >= r[0] && p <= r[1]) { s = { gi, p: k, at: plus ? p - r[0] : r[1] - p, sc: pri + (k & 1 ? 0 : 3) }; break; } }
    if (s && (!best || s.sc > best.sc)) best = s;
  } return best;
}

// ── the card on the strand ──
const n0 = (n) => Math.round(n).toLocaleString('en-US'), pl = (n, one, many = one + 's') => `${n0(n)} ${n === 1 ? one : many}`, size = (n) => (n < 1000 ? pl(n, 'base') : n < 1e6 ? `${(n / 1000).toFixed(n < 1e4 ? 1 : 0).replace(/\.0$/, '')} kb` : `${(n / 1e6).toFixed(2)} Mb`);
export const placeTitle = (X, q) => `chr${q.c === 24 ? 'M' : X.CHR[q.c]}:${n0(q.a)}${q.b > q.a ? `–${n0(q.b)}` : ''}`;
const NAMED = 24; // genes shown by name on the card
export async function bestKnown(X, c, L) { const n = await mutCounts(c), v = (i) => n(i - X.chrFirst[c]); return L.slice().sort((x, y) => v(y) - v(x) || (X.G[y][6] === 'pc') - (X.G[x][6] === 'pc') || (X.G[x][13] & 2) - (X.G[y][13] & 2) || x - y).slice(0, NAMED).sort((x, y) => x - y); }
export const geneChips = (X, L) => L.map((i) => `<button type="button" data-g="${i}" style="--c:${X.color(i)}" title="${esc(X.G[i][8] || '')}">${esc(X.G[i][0])}</button>`).join('');
const KIND = { place: 'Region', band: 'Chromosome band', rs: 'Variant', cg: 'CpG', gap: 'DNA without a gene', el: 'Regulatory element' };
const sup = (n) => String(n).replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d]);
const CLIN = [[1, 'pathogenic or likely pathogenic'], [2, 'uncertain'], [4, 'conflicting'], [8, 'benign or likely benign'], [16, 'something else, such as drug response, risk factor or no class given']];
function variantHTML(q) {
  const v = q.rs, L = CLIN.filter(([k]) => v.clin & k).map((x) => x[1]), w = v.gwas, id = `rs${v.n}`;
  return `<section class="sec"><h3>${id}</h3>${L.length ? `<p class="summary"><b>ClinVar:</b> ${esc(L.join('; '))}.${L.length > 1 ? ' Several entries share this number, for example one for each new letter.' : ''}</p>` : ''}
    ${w ? `<p class="summary"><b>GWAS Catalog:</b> ${w.n >= 255 ? 'at least 255 results' : pl(w.n, 'result')}. Strongest: ${w.trait ? `“${esc(w.trait)}”` : 'a trait whose name could not be loaded'}, p ${w.e >= 255 ? 'below' : 'about'} 10⁻${sup(w.e)}.</p><p class="mnote">A statistical link in many people. It doesn’t show that this letter is the cause.</p>` : ''}
    ${v.also ? `<p class="mnote">This number is listed at ${v.also} places; this is the first.</p>` : ''}<p class="mnote">For research and information, not for diagnosis.</p></section>`;
}
export const linksHTML = (X, q) => {
  const ch = q.c === 24 ? 'MT' : X.CHR[q.c], pad = q.b - q.a < 20 ? 25 : 0, L = [[`https://www.ensembl.org/Homo_sapiens/Location/View?r=${ch}:${Math.max(1, q.a - pad)}-${q.b + pad}`, 'Ensembl'], [`https://genome.ucsc.edu/cgi-bin/hgTracks?db=hg38&position=chr${q.c === 24 ? 'M' : ch}:${Math.max(1, q.a - pad)}-${q.b + pad}`, 'UCSC']];
  if (q.rs) { const id = `rs${q.rs.n}`; L.unshift([`https://www.ncbi.nlm.nih.gov/snp/${id}`, 'dbSNP']); if (q.rs.clin) L.push([`https://www.ncbi.nlm.nih.gov/clinvar/?term=${id}`, 'ClinVar']); if (q.rs.gwas) L.push([`https://www.ebi.ac.uk/gwas/variants/${id}`, 'GWAS Catalog']); }
  return `<div class="links">${L.map(([u, t]) => `<a href="${u}" target="_blank" rel="noopener">${t}</a>`).join('')}</div>`;
};
export function placeCard(X, q, { whole }) {
  const n = q.b - q.a + 1, one = n === 1, g = genesIn(X, q.c, q.a, q.b), beside = g.length ? null : genesBeside(X, q.c, q.a, q.b), T = placeTitle(X, q), name = q.kind === 'rs' ? `rs${q.rs.n}` : q.kind === 'cg' ? cgName(q.cg) : q.kind === 'band' ? q.name : q.el ? elName(q.el) : '', col = (i) => X.color(i);
  const rank = (i) => { const r = X.G[i]; return (r[10] ? 6 : 0) + (r[6] === 'pc' ? 3 : 0) + (r[11] ? 1 : 0) - (r[13] & 2 ? 4 : 0); }, best = g.slice().sort((x, y) => rank(y) - rank(x) || x - y).slice(0, NAMED).sort((x, y) => x - y);
  return `<button class="x" aria-label="Close">×</button><div class="kicker" style="--c:#ffd27a"><i></i>In focus · ${one && q.kind === 'place' ? 'Position' : KIND[q.kind]}</div>
    <h2 class="plh">${esc(name || T)}</h2><p class="fullname">${name ? `<span class="mono">${T}</span> · ` : ''}${one ? 'one letter' : size(n)}${bandsOf(X, q.c, q.a, q.b) && q.kind !== 'band' ? ` · band ${bandsOf(X, q.c, q.a, q.b)}` : ''} · GRCh38</p>
    ${q.rs ? variantHTML(q) : ''}${q.el ? elPlace(q.el, `chr${X.CHR[q.c]}`) : ''}
    <section class="sec"><h3>${g.length ? (one ? 'It lies in' : `${pl(g.length, 'gene')} here`) : 'No gene here'}</h3>
      ${g.length ? `<div class="plg here">${geneChips(X, best)}</div>${g.length > best.length ? `<p class="mnote">Shown: the ${best.length} with the most known disease mutations.${n <= MOST ? ` The download lists all ${n0(g.length)}.` : ''}</p>` : ''}`
    : `<p class="summary">${beside.some((i) => i >= 0) ? 'Nearest genes:' : ''}</p><div class="plg">${beside.map((i, k) => (i < 0 ? '' : `<button type="button" data-g="${i}" style="--c:${col(i)}">${k ? '' : '← '}${esc(X.G[i][0])} <small>${(k ? X.G[i][3] - q.b : q.a - X.G[i][4]) < 2 ? 'next to it' : size((k ? X.G[i][3] - q.b : q.a - X.G[i][4]) - 1)}</small>${k ? ' →' : ''}</button>`)).join('')}</div>${n > 18000 && !whole ? `<button class="plbtn" type="button" data-do="scale">Draw it to scale ›</button>` : ''}`}</section>
    <section class="sec plfacts"><h3>${one ? 'On this letter' : 'Known about this DNA'}</h3>${n > MOST ? `<p class="summary">Too long to read at once: regulatory elements, factors, CpGs and mutations are counted up to ${MOST / 1e6} Mb.</p>` : n > AUTO ? '<button class="plbtn" type="button" data-do="count">Count regulatory elements, factors, CpGs and mutations ›</button>' : rowsHTML()}</section>
    <div class="plopen"></div>
    ${n <= MOST ? '<section class="sec dlbox"></section>' : ''}
    ${linksHTML(X, q)}
    <p class="source">Genes: GENCODE 50. Regulatory elements: ENCODE registry V4, links to genes predicted by ENCODE-rE2G. Factors: UniBind 2021. CpGs: Human Methylation Atlas; Hannum 2013 and GTEx for ageing. Mutations: ClinVar, 21 Dec 2026.${q.rs && q.rs.gwas ? ' Trait results: NHGRI-EBI GWAS Catalog, December 2026.' : ''}</p>`;
}
export const change = (v) => (v.del === 1 && v.alt.length === 1 ? `${v.ref}→${v.alt}` : !v.alt ? `−${v.del}` : !v.del ? `+${v.alt.length}` : `${v.del}→${v.alt.length}`); // letters of the + strand
const ROW = { el: 'Regulatory elements', enh: 'Enhancers', tf: 'Transcription factors', cpg: 'CpGs, sequenced', arr: 'CpGs on the arrays', mut: 'Disease mutations', let: 'Letters' };
export const rowsHTML = () => ['el', 'enh', 'tf', 'cpg', 'arr', 'mut', 'let'].map((k) => `<div class="plrow" data-k="${k}"><b>…</b><span>${ROW[k]}</span></div>`).join('');
// reads everything about the stretch and hands each part over as it comes: put(key, count, html)
export function readPlace(X, q, put) {
  const { c, a, b } = q, n = b - a + 1, one = n === 1, genes = genesIn(X, c, a, b), bad = (k) => (e) => { console.warn(e); put(k, null, 'could not be loaded'); };
  const gb = (i, t = '', d = '') => `<button type="button" class="gl" data-g="${i}"${d}>${esc(X.G[i][0])}${t}</button>`;
  const jobs = [
    (c === 24 ? Promise.resolve([]) : elIn(c, a, b)).then((L) => put('el', L.length, L.length && L.length <= 6 && !q.el ? `${L.length === 1 ? 'Regulatory element' : 'Regulatory elements'}<small>${L.map((e) => `<button type="button" class="gl" data-el="${e.s}-${e.e}" style="color:${TYPES[e.t].col}">${elName(e)}</button>`).join(' ')}</small>` : elRow(L))).catch(bad('el')),
    enhAll(c, a, b).then((L) => { const T = new Map(); L.forEach((e) => e.L.forEach((l) => T.set(l.g, Math.max(T.get(l.g) || 0, l.n)))); const top = [...T].sort((x, y) => y[1] - x[1]).slice(0, 5), acc = (g) => { const e = L.filter((z) => z.L.some((l) => l.g === g)).sort((x, y) => y.L.find((l) => l.g === g).n - x.L.find((l) => l.g === g).n)[0]; return e ? e.acc : ''; };
      put('enh', L.length, !L.length ? 'Enhancers' : `${L.length === 1 ? 'Enhancer' : 'Enhancers'}${T.size ? `<small>${L.some((e) => !e.L.length) ? `${n0(L.filter((e) => e.L.length).length)} with a predicted gene: ` : 'predicted to act on '}${top.map(([g]) => gb(g, '', ` data-acc="${acc(g)}"`)).join(' ')}${T.size > top.length ? ` and ${pl(T.size - top.length, 'other gene')}` : ''}</small>` : L.length ? '<small>no gene predicted</small>' : ''}`); }).catch(bad('enh')),
    tfIn(c, a, b).then((L) => { const D = tfTab(), M = new Map(); L.forEach((v) => { const m = M.get(v.t); if (!m) M.set(v.t, [1, v.n]); else { m[0]++; m[1] = Math.max(m[1], v.n); } }); const top = [...M].sort((x, y) => y[1][1] - x[1][1] || y[1][0] - x[1][0]).slice(0, 6);
      put('tf', L.length, !L.length ? 'Transcription factor places' : `${L.length === 1 ? 'Place' : 'Places'} of ${pl(M.size, 'transcription factor')}${top.length ? `<small>${n <= 2e4 ? 'in most cell types' : 'most widely seen'}: ${top.map(([t, m]) => `<i style="--c:${FAM[D.factors[t].f].col}" title="seen in ${pl(m[1], 'cell type')}">${esc(D.factors[t].t)}</i>`).join(' ')}</small>` : ''}`); }).catch(bad('tf')),
    // a CpG belongs to a stretch when its C or its G lies in it
    atlasIn(c, Math.max(1, a - (one ? 1 : 0)), b).then((L) => { const m = CELLS.map((_, t) => { let s = 0, k = 0; for (let i = 0; i < L.n; i++) { const v = L.at(i, t); if (v >= 0) { s += v; k++; } } return k ? s / k : -1; }), ok = m.filter((v) => v >= 0);
      put('cpg', L.n, !L.n ? 'CpGs' : `${L.n === 1 ? 'CpG' : 'CpGs'} read by sequencing${L.n ? `<span class="plm" role="img" aria-label="Average methylation in ten cell types: ${CELLS.map((x, t) => `${x.label} ${m[t] < 0 ? 'no value' : `${Math.round(m[t] * 100)}%`}`).join(', ')}">${CELLS.map((x, t) => `<i title="${esc(x.label)}: ${m[t] < 0 ? 'no value' : `${Math.round(m[t] * 100)}% methylated${L.n > 1 ? ' on average' : ''}`}" style="${m[t] < 0 ? 'background:none;border-style:dashed' : `background:${rampCss(m[t])}`}"></i>`).join('')}</span><small>${ok.length ? `${L.n > 1 ? 'average ' : ''}methylation in ten cell types: ${Math.round(Math.min(...ok) * 100)}–${Math.round(Math.max(...ok) * 100)}%` : 'no value in the ten cell types'}</small>` : ''}`); }).catch(bad('cpg')),
    arrayIn(c, Math.max(1, a - (one ? 1 : 0)), b).then(({ F, I }) => { put('arr', I.length, c > 21 ? 'no array values for this chromosome here' : `${I.length === 1 ? 'CpG' : 'CpGs'} with values for age and stem cells${I.length && I.length <= 6 ? `<small>${I.map((i) => `<button type="button" class="gl" data-cg="${F.pos[i]}">${cgName(F.num[i])}</button>`).join(' ')}</small>` : ''}`); }).catch(bad('arr')),
    mutsIn(X, c, a, b, genes).then((L) => { const by = GROUP.map((g, k) => [g, L.filter((m) => m.v.g === k).length]).filter((x) => x[1]); put('mut', L.length, !L.length ? 'Disease mutations in genes' : `Disease ${L.length === 1 ? 'mutation' : 'mutations'} in genes<small>${L.length && L.length <= 6 ? L.map((m) => `<button type="button" class="gl" data-g="${m.genes[0]}" data-mut="${m.v.id}">${change(m.v)} ${esc(m.v.dis[0] || GROUP[m.v.g].label)}</button>`).join(L.length > 1 ? '<br>' : ' ') : by.map(([g, k]) => `<i style="--c:${g.col}">${n0(k)} ${g.short.toLowerCase()}</i>`).join(' ')}</small>`, L); }).catch(bad('mut')),
    (ALL ? unknownIn(c, a, b).then((N) => { const u = N.reduce((s, [x, y]) => s + Math.min(b, y) - Math.max(a, x) + 1, 0); if (!u) return [[a, b]]; put('let', n - u, n === u ? `${one ? 'letter: GRCh38 doesn’t know it (N)' : 'known letters: GRCh38 doesn’t know any here (N)'}` : `of ${n0(n)} letters are known and can be read here<small>GRCh38 doesn’t know the other ${n0(u)} (N)</small>`); return null; }) : readable(X, c, a, b)).then(async (U) => { if (!U) return; const k = U.reduce((s, [x, y]) => s + y - x + 1, 0); if (k && n <= 120) { const s = await lettersIn(X, c, a, b); if (runsOf(s, a).length === 1 && s.every((x) => x)) { put('let', k, `${k === 1 ? 'Letter' : 'Letters'}, + strand<code>${new TextDecoder('latin1').decode(s)}</code>`); return; } }
      put('let', k, `of ${n0(n)} ${n === 1 ? 'letter' : 'letters'} can be read here${k < n ? '<small>The page holds the letters of genes and 1,000 bases on either side.</small>' : ''}`); }).catch(bad('let')),
  ]; return Promise.all(jobs);
}
