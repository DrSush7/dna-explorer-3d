// Downloads: everything this page knows about a region, a gene or a list of genes, as one ZIP of plain tables, with a README that says what is what and where it comes from.
// Tables (.csv) count from 1 and include both ends; BED files count from 0 and leave the end out, as the format asks. All positions are GRCh38, + strand.
import { esc } from './anatomy.js';
import { tfIn, tfTab } from './tf.js';
import { enhAll, enhOf, enhTab, enhTable, PART_SHORT } from './enhancers.js';
import { elIn, elCsv, EL_HEAD } from './elements.js';
import { hasImpact, impactIn } from './impact.js';
import { atlasIn, CELLS } from './atlas.js';
import { TIS, cgName, levelAt, perDecade } from './ageing.js';
import { STATES, NS, stemAt } from './stem.js';
import { GROUP, mutsOf } from './mutation.js';
import { ALL } from './letters.js';
import { genesIn, arrayIn, mutsIn, lettersIn, runsOf, bandsOf, placeTitle, flip } from './place.js';
// ── ZIP ──
const CRC = new Uint32Array(256); for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; CRC[i] = c >>> 0; }
export const crc32 = (u) => { let c = 0xffffffff; for (let i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const pack = async (u) => { try { return new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()); } catch (e) { return null; } };
export async function zip(files, when = new Date()) { // files: [{ name, text }]
  const E = new TextEncoder(), out = [], dir = []; let at = 0; const time = when.getHours() << 11 | when.getMinutes() << 5 | when.getSeconds() >> 1, date = (when.getFullYear() - 1980) << 9 | (when.getMonth() + 1) << 5 | when.getDate();
  for (const f of files) {
    const name = E.encode(f.name), u = E.encode(f.text), z = await pack(u), ok = z && z.length < u.length, d = ok ? z : u, H = (sig, cd) => { const h = new DataView(new ArrayBuffer(cd ? 46 : 30)); let o = 0; const w = (n, v) => { if (n === 2) h.setUint16(o, v, true); else h.setUint32(o, v, true); o += n; }; w(4, sig); if (cd) w(2, 20); w(2, 20); w(2, 0x0800); w(2, ok ? 8 : 0); w(2, time); w(2, date); w(4, crc); w(4, d.length); w(4, u.length); w(2, name.length); w(2, 0); if (cd) { w(2, 0); w(2, 0); w(2, 0); w(4, 0); w(4, at); } return new Uint8Array(h.buffer); }, crc = crc32(u);
    dir.push(H(0x02014b50, true), name); const h = H(0x04034b50, false); out.push(h, name, d); at += h.length + name.length + d.length;
  }
  const n = dir.reduce((s, x) => s + x.length, 0), e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, n, true); e.setUint32(16, at, true);
  return new Blob([...out, ...dir, new Uint8Array(e.buffer)], { type: 'application/zip' });
}
// ── saving ── on claude.ai through the app (signed-in people only), on a site of its own as a normal download, otherwise by copying
let cap; export const saver = () => cap || (cap = window.claude && window.claude.use ? window.claude.use('downloads').catch(() => null) : Promise.resolve(undefined));
export async function save(name, data) { // → 'saved' | 'declined' | 'none' | 'failed'
  const d = await Promise.race([saver(), new Promise((r) => setTimeout(() => r(null), 8000))]);
  if (d === undefined) { const a = document.createElement('a'), u = URL.createObjectURL(data instanceof Blob ? data : new Blob([data])); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); return 'saved'; }
  if (!d) return 'none'; try { await d.save({ filename: name, data }); return 'saved'; } catch (e) { return e && (e.code === 'declined' || e.code === 'rate_limited') ? 'declined' : /unavailable|not_granted|capability/.test(e && e.code) ? 'none' : 'failed'; }
}
// ── tables ──
const cellOf = (v) => { if (v == null) return ''; const s = String(v); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export const csv = (head, rows) => [head, ...rows].map((r) => r.map(cellOf).join(',')).join('\r\n') + '\r\n';
const fold = (s) => s.replace(/(.{60})(?=.)/g, '$1\n'), fasta = (L) => L.map(([h, s]) => `>${h}\n${fold(s)}\n`).join(''), pct = (v) => (v < 0 ? '' : (v * 100).toFixed(1)), chr = (X, c) => `chr${c === 24 ? 'M' : X.CHR[c]}`, sgn = (s) => (s === 1 ? '+' : '-');
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(',');
async function bedOf(X, L) { // BED12, exons of the Ensembl canonical transcript
  const o = []; for (const gi of L) { const g = X.G[gi], st = await X.structOf(gi); if (!st) continue; const E = st.exons.slice().sort((a, b) => a[0] - b[0]), s = E[0][0] - 1, e = E[E.length - 1][1], cds = st.cds; o.push([chr(X, g[2]), s, e, g[0], 0, sgn(st.strand), cds ? Math.min(...cds) - 1 : s, cds ? Math.max(...cds) : s, rgb(X.color(gi)), E.length, E.map((x) => x[1] - x[0] + 1).join(','), E.map((x) => x[0] - 1 - s).join(',')].join('\t')); } return o.length ? o.join('\n') + '\n' : '';
}
const GENE_HEAD = ['gene', 'ensembl_id', 'chromosome', 'start', 'end', 'strand', 'biotype', 'full_name', 'other_name', 'length', 'exons', 'coding_letters'];
async function geneRow(X, gi) { const g = X.G[gi], st = await X.structOf(gi); return [g[0], g[1], chr(X, g[2]), g[3], g[4], sgn(g[5]), g[7], g[8], g[12] || '', g[4] - g[3] + 1, st ? st.exons.length : '', await X.codingLen(gi)]; }
const MUT_HEAD = ['clinvar_variation_id', 'chromosome', 'first_position', 'letters_replaced', 'reference_letters', 'new_letters', 'effect_group', 'class', 'review_stars', 'genes', 'conditions', 'alphagenome_avi_phred'];
const mutRow = (X, c, { v, genes }, ref) => [v.id, chr(X, c), v.pos, v.del, v.del ? ref || v.ref || '' : '', v.alt, GROUP[v.g].label, v.lp ? 'likely pathogenic' : 'pathogenic', v.stars, genes.map((i) => X.G[i][0]).join(';'), v.dis.join(';'), v.avi == null ? '' : v.avi.toFixed(2)];
const about = (X) => [
  ['genes.csv, genes.bed', 'Genes: GENCODE release 50 (Ensembl 116), names from HGNC via NCBI Gene. Exons: the Ensembl canonical transcript. genes.bed is BED12 and opens in genome browsers.'],
  ['letters.fa', 'Reference letters, GRCh38 (GenBank GCA_000001405.15), + strand. ' + (ALL ? 'The whole region in one record.' : 'One record for each stretch the page holds: genes from first to last exon and 1,000 bases on either side.') + ' N is a letter the reference doesn’t know.'],
  ['transcripts.fa, coding.fa, promoters.fa', 'Letters in the gene’s own reading direction. transcripts.fa: the spliced RNA (written with T). coding.fa: from start to stop codon. promoters.fa: the 1,000 bases before the start of transcription, a convention, not a measured border.'],
  ['regulatory_elements.csv', 'Every element of the ENCODE Registry of candidate cis-regulatory elements V4 (Moore et al., Nature 2026) that touches the region. encode_class: PLS promoter-like, within 200 letters of a known start of transcription; pELS enhancer-like, up to 2,000 letters from a start; dELS enhancer-like, farther; CA-H3K4me3, CA-CTCF and CA-TF open DNA with that mark or a factor; CA open only; TF a factor on DNA that is hardly open. The classes are signals summed up over 1,679 samples, not proof of a job. silencer_evidence: elements the authors list as silencers, by the factor REST or by a STARR-seq test in K562 cells; empty does not mean that it is none.'],
  ['predicted_impact.csv', 'AlphaGenome Variant Impact (AVI), a prediction by Google DeepMind (Cheng et al., medRxiv 2026, doi 10.64898/2026.09.16.26363192): one score for each change of a letter to A, C, G or T on the + strand, rounded to 0.5; empty = the letter itself. 10 = among the top 10% of all changes in the genome, 20 = top 1%, 30 = top 0.1%. Included are exons, 30 letters beside them, the 1,000 letters before each start the promoter-like and enhancer-like elements of ENCODE’s registry (PLS, pELS and dELS in regulatory_elements.csv), and those of its other types where at least one change reaches 20. For research only, not for clinical use. Terms: https://deepmind.google.com/science/alphagenome/output-terms.'],
  ['enhancers.csv', 'Places: ENCODE Registry of cCREs V4 (Moore et al., Nature 2026), classes pELS (up to 2,000 bases from a gene start) and dELS (farther). Genes: ENCODE-rE2G (Gschwind et al., Nature 2026), predicted in 1,458 samples of 369 cell and tissue types; empty = no gene predicted within 5 million bases. A prediction, not proof. In its authors’ own CRISPR test (one blood cell line) the model found 70% of the known links, and 58% of its predictions were right.'],
  ['factor_sites.csv', 'UniBind 2021, human, Robust collection (Puig et al., BMC Genomics 2021;22:482; CC BY 4.0): a ChIP-seq peak and the factor’s own motif agree. Places of one factor that overlap by half or more are joined by this page. Motifs: JASPAR (CC BY 4.0). 267 of more than 1,600 likely human factors; most places were seen in one cell type only.'],
  ['cpg_atlas.csv', 'Percent methylated in healthy sorted cells, whole-genome bisulfite sequencing: Human Methylation Atlas (Loyfer et al., Nature 2023, doi 10.1038/s41586-022-05580-6, CC BY 4.0; GEO GSE186458), samples of one cell type pooled by this page. Stored in steps of 1/35 (2.9 points); empty = fewer than 5 reads. The position is the C on the + strand.'],
  ['cpg_arrays.csv', 'CpGs of the Illumina arrays. level_…: percent methylated at age 50; change_…: percentage points per ten years, empty = no clear change (false discovery rate 5%). Blood: Hannum et al., Mol Cell 2013 (GSE40279). Other tissues: GTEx (Oliva et al., Nat Genet 2023; GSE213478). Refitted for this page with the cell mix taken into account. Ovary and testis have no second study yet. state_…: percent methylated in stem cells, progenitors and tissue (GSE31848, Nazor et al., Cell Stem Cell 2012; GSE63409, Jung et al., Nat Commun 2015, CC BY 4.0). All are averages or fits over groups of people or cell lines, never one person’s values. Please cite the studies.'],
  ['mutations.csv', 'Small pathogenic and likely pathogenic variants in genes: ClinVar (NCBI), 21 December 2026. ClinVar is not meant for diagnosis or medical decisions without a genetics professional. Uncertain, conflicting and benign variants, and larger changes, are not in this table.\n  alphagenome_avi_phred: AlphaGenome Variant Impact score, a prediction by Google DeepMind (Cheng et al. 2026), via Ensembl VEP. Its use is subject to the AlphaGenome Output Terms of Use: https://deepmind.google.com/science/alphagenome/output-terms. Not for clinical use.'],
];
const url = 'https://claude.ai/artifact/9oxvzZMPx7U5GLaTaFASmP', host = () => (window.claude ? url : location.origin + location.pathname);
function readme(X, title, files, notes) {
  const has = new Set(files.map((f) => f.name)), D = new Date();
  return [`DNA Explorer 3D: ${title}`, `Made on ${D.toISOString().slice(0, 10)} at ${host()}`, '', 'Genome: GRCh38 (hg38). Tables (.csv): positions count from 1, start and end are both included. .bed: counts from 0, the end is not included.', 'For research and information, not for diagnosis.', '', ...notes.flatMap((n) => [n, '']), 'FILES AND SOURCES', '',
    ...about(X).filter(([n]) => n.split(', ').some((x) => has.has(x))).flatMap(([n, t]) => [n.split(', ').filter((x) => has.has(x)).join(', '), `  ${t}`, ''])].join('\n');
}
async function areaTables(X, c, a, b, say) {
  const genes = genesIn(X, c, a, b), F = [], add = (name, text) => text && F.push({ name, text }), note = [], tryIt = async (what, fn) => { say(`Reading ${what}`); try { await fn(); } catch (e) { console.warn(e); note.push(`NOT COMPLETE: ${what} could not be loaded and are missing here. Try again.`); } };
  let q = null; const ref = (v) => (q && v.del && v.pos >= a && v.pos + v.del - 1 <= b && v.del <= 200 ? ((s) => (s.length === v.del ? s : null))(runsOf(q.subarray(v.pos - a, v.pos - a + v.del), 0).map((r) => r[1]).join('')) : null);
  await tryIt('genes', async () => { const R = []; for (const gi of genes) R.push(await geneRow(X, gi)); if (R.length) { add('genes.csv', csv(GENE_HEAD, R)); add('genes.bed', await bedOf(X, genes)); } });
  await tryIt('letters', async () => { q = await lettersIn(X, c, a, b, (g) => say(`Reading letters of ${g}`)); const R = runsOf(q, a), held = R.reduce((s, r) => s + r[1].length, 0); if (R.length) add('letters.fa', fasta(R.map(([p, s]) => [`${chr(X, c)}:${p}-${p + s.length - 1} GRCh38 + strand`, s]))); if (held < b - a + 1) note.push(`Letters: ${held.toLocaleString('en-US')} of ${(b - a + 1).toLocaleString('en-US')} are on the page. For the rest use Ensembl or UCSC.`); });
  await tryIt('regulatory elements', async () => { const L = c === 24 ? [] : await elIn(c, a, b); if (L.length) add('regulatory_elements.csv', csv(EL_HEAD, L.map((e) => elCsv(e, chr(X, c))))); });
  if (hasImpact) await tryIt('predicted impact', async () => { const I = await impactIn(c, a, b); if (!I.n) return; if (I.n > 2e6) { note.push(`Predicted impact: left out, because ${I.n.toLocaleString('en-US')} letters are too many for one table. Choose a region of less than about 8 million letters.`); return; } const R = []; for (const r of I.R) for (let p = r.s; p <= r.e; p++) { const l = q ? String.fromCharCode(q[p - a]).toUpperCase() : '', k = l ? 'ACGT'.indexOf(l) : -1; if (k < 0) continue; const t = I.three(p); R.push([chr(X, c), p, l, ...[0, 1, 2, 3].map((i) => { if (i === k) return ''; const v = t[i > k ? i - 1 : i]; return v < 0 ? '' : v; })]); } if (R.length) add('predicted_impact.csv', csv(['chromosome', 'position', 'reference', 'to_A', 'to_C', 'to_G', 'to_T'], R)); });
  await tryIt('enhancers', async () => { const L = await enhAll(c, a, b); if (L.length) add('enhancers.csv', csv(['accession', 'chromosome', 'start', 'end', 'class', 'predicted_genes', 'cell_types_per_gene'], L.map((e) => [e.acc, chr(X, c), e.s, e.e, e.near ? 'pELS' : 'dELS', e.L.map((l) => X.G[l.g][0]).join(';'), e.L.map((l) => l.n).join(';')]))); });
  await tryIt('transcription factors', async () => { const L = await tfIn(c, a, b), D = tfTab(); if (L.length) add('factor_sites.csv', csv(['chromosome', 'start', 'end', 'strand', 'factor', 'jaspar_motif', 'cell_types', 'cell_type_names'], L.map((v) => [chr(X, c), v.p, v.p + v.l - 1, v.st ? '-' : '+', D.factors[v.t].t, D.motifs[v.m].id, v.n, [...v.c].map((i) => D.cells[i][0]).join(';')]))); });
  await tryIt('CpGs', async () => { const L = await atlasIn(c, a, b); if (L.n) add('cpg_atlas.csv', csv(['chromosome', 'position', ...CELLS.map((x) => x.k.replace(/-/g, '_'))], Array.from({ length: L.n }, (_, i) => [chr(X, c), L.pos[i], ...CELLS.map((_x, t) => pct(L.at(i, t)))]))); });
  await tryIt('CpGs of the arrays', async () => { const { F: A, I } = await arrayIn(c, a, b); if (I.length) add('cpg_arrays.csv', csv(['cpg', 'chromosome', 'position', ...TIS.flatMap((t) => [`level_${t.k}`, `change_${t.k}`]), ...STATES.slice(0, NS).map((s) => `state_${s.k}`)], I.map((i) => [cgName(A.num[i]), chr(X, c), A.pos[i], ...TIS.flatMap((t, k) => { const l = levelAt(A, i, k, 50); return [pct(l), l < 0 || !perDecade(A, i, k) ? '' : perDecade(A, i, k).toFixed(2)]; }), ...STATES.slice(0, NS).map((_s, k) => pct(stemAt(A, i, k)))]))); });
  await tryIt('disease mutations', async () => { const L = await mutsIn(X, c, a, b, genes); if (L.length) add('mutations.csv', csv(MUT_HEAD, L.map((m) => mutRow(X, c, m, ref(m.v))))); });
  return { F, note, genes };
}
const safe = (s) => s.replace(/[^\w.-]+/g, '_');
// one stretch of DNA
export async function regionFiles(X, q, say) {
  const { F, note } = await areaTables(X, q.c, q.a, q.b, say), T = placeTitle(X, q).replace('–', '-'), name = q.kind === 'band' ? `${q.name}, ` : q.kind === 'rs' ? `rs${q.rs.n}, ` : q.kind === 'cg' ? `${cgName(q.cg)}, ` : '', B = bandsOf(X, q.c, q.a, q.b);
  if (!F.length) note.push('Nothing is known on this page about this stretch.');
  F.unshift({ name: 'README.txt', text: readme(X, `${name}${T}`, F, [`Region: ${T} (${(q.b - q.a + 1).toLocaleString('en-US')} letters${B ? `, band ${B}` : ''}).`, ...note]) }); return { files: F, name: `DNA-Explorer-3D_${safe(T.replace(/,/g, '').replace(':', '_'))}.zip` };
}
const ENH_HEAD = ['gene', 'accession', 'chromosome', 'start', 'end', 'class', 'distance_to_gene_start', 'cell_types', 'cell_types_by_part_of_body', 'highest_scores_in', 'highest_score', 'other_predicted_genes'];
async function enhRows(X, gi) {
  const t = await enhTable(); if (!t.of(gi)) return []; const g = X.G[gi], plus = g[5] === 1, tss = plus ? g[3] : g[4], L = await enhOf(gi, g[2], tss);
  return L.sort((x, y) => x.s - y.s).map((e) => [g[0], e.acc, chr(X, g[2]), e.s, e.e, e.near ? 'pELS' : 'dELS', Math.round(((e.s + e.e) / 2 - tss) * (plus ? 1 : -1)), e.n, [...e.parts].map((n, i) => (n ? `${PART_SHORT[i]}:${n}` : '')).filter(Boolean).join(';'), e.top.map((i) => enhTab().types[i][0]).join(';'), e.score.toFixed(3), e.also.map((o) => X.G[o.g][0]).join(';')]);
}
// one gene: its stretch with 1,000 bases on either side, its RNA, and the enhancers predicted to act on it, however far away
export async function geneFiles(X, gi, say) {
  const g = X.G[gi], a = Math.max(1, g[3] - 1000), b = Math.min(X.CHROMS[g[2]].len, g[4] + 1000), { F, note } = await areaTables(X, g[2], a, b, say), h = (k) => `${g[0]} ${g[1]} ${k}`;
  say('Reading its RNA'); try { const { rna, cds, prom } = await X.rnaLetters(gi); const at = F.findIndex((f) => f.name === 'letters.fa') + 1; [['transcripts.fa', rna, 'spliced RNA, Ensembl canonical transcript'], ['coding.fa', cds, 'coding sequence'], ['promoters.fa', prom, '1,000 bases before the start']].filter((x) => x[1]).reverse().forEach(([n, s, k]) => F.splice(at, 0, { name: n, text: fasta([[h(k), s]]) })); } catch (e) { console.warn(e); note.push('NOT COMPLETE: the RNA could not be loaded. Try again.'); }
  say('Reading its enhancers'); try { const R = await enhRows(X, gi); if (R.length) { F.push({ name: `enhancers_of_${safe(g[0])}.csv`, text: csv(ENH_HEAD, R) }); note.push(`enhancers_of_${safe(g[0])}.csv lists every enhancer predicted to act on ${g[0]}, however far away. enhancers.csv lists those that lie in the region, whatever gene they act on. Distances: negative = before the gene’s start, in its reading direction.`); } } catch (e) { console.warn(e); note.push('NOT COMPLETE: its enhancers could not be loaded. Try again.'); }
  F.unshift({ name: 'README.txt', text: readme(X, `${g[0]} (${g[1]})`, F, [`Region: ${chr(X, g[2])}:${a}-${b}, the gene and 1,000 bases on either side.`, ...note]) }); return { files: F, name: `DNA-Explorer-3D_${safe(g[0])}.zip` };
}
// a list of genes: one row each, and their exons, RNA, promoters, enhancers and mutations
export const LISTMAX = 500;
export async function listFiles(X, L, missing, say) {
  const rows = [], rna = [], cds = [], prom = [], enh = [], mut = new Map(), note = [], bad = new Set(); let k = 0; if (missing.length) note.push(`Not found: ${missing.join(', ')}.`);
  for (const gi of L) {
    const g = X.G[gi], h = (t) => `${g[0]} ${g[1]} ${t}`; say(`${++k} of ${L.length}: ${g[0]}`); let ne = '', nm = 0, what = '', from = '';
    try { const r = await X.rnaLetters(gi); if (r.rna) rna.push([h('spliced RNA'), r.rna]); if (r.cds) cds.push([h('coding sequence'), r.cds]); if (r.prom) prom.push([h('1,000 bases before the start'), r.prom]); } catch (e) { bad.add('RNA'); }
    try { const R = await enhRows(X, gi); ne = R.length; enh.push(...R); } catch (e) { bad.add('enhancers'); }
    try { const Q = await mutsOf(g[2], gi - X.chrFirst[g[2]], await X.structOf(gi)); if (Q) { nm = Q.L.length; for (const v of Q.L) { const key = v.id, m = mut.get(key); if (m) m.genes.push(gi); else mut.set(key, { c: g[2], v, genes: [gi] }); } } } catch (e) { bad.add('mutations'); }
    try { [what, from] = await X.whatItDoes(gi); } catch (e) { bad.add('descriptions'); }
    rows.push([...await geneRow(X, gi), ne, nm, what, from]);
  }
  const F = [{ name: 'genes.csv', text: csv([...GENE_HEAD, 'enhancers', 'disease_mutations', 'what_it_does', 'text_from'], rows) }, { name: 'genes.bed', text: await bedOf(X, L) }];
  if (rna.length) F.push({ name: 'transcripts.fa', text: fasta(rna) }); if (cds.length) F.push({ name: 'coding.fa', text: fasta(cds) }); if (prom.length) F.push({ name: 'promoters.fa', text: fasta(prom) }); if (enh.length) F.push({ name: 'enhancers.csv', text: csv(ENH_HEAD, enh) });
  if (mut.size) F.push({ name: 'mutations.csv', text: csv(MUT_HEAD, [...mut.values()].map((m) => mutRow(X, m.c, m))) });
  if (bad.size) note.unshift(`NOT COMPLETE: some ${[...bad].join(', ')} could not be loaded. Try again.`);
  note.push('enhancers.csv: every enhancer predicted to act on a gene of the list, however far away. Distances: negative = before the gene’s start, in its reading direction.', 'Regulatory elements, factor places and CpGs are not part of a list. Download a single gene or region for them.');
  F.unshift({ name: 'README.txt', text: readme(X, `${L.length} genes`, F, note) }); return { files: F, name: `DNA-Explorer-3D_${L.length}_genes.zip` };
}
// ── the box on a card ── make: (say) → { files, name }
const kb = (n) => (n < 1024 ? `${n} B` : n < 1048576 ? `${Math.round(n / 1024)} KB` : `${(n / 1048576).toFixed(1)} MB`);
export function exportBox(el, { title = 'Download', what, make }) {
  let R = null, busy = false, Z = null, dead = false; el.innerHTML = `<h3>${esc(title)}</h3><p class="summary dlwhat">${esc(what)}</p><button class="dlbtn" type="button">Download tables and letters</button><p class="mnote dlsay" role="status"></p><div class="dlfiles"></div>`;
  const btn = el.querySelector('.dlbtn'), sayEl = el.querySelector('.dlsay'), list = el.querySelector('.dlfiles'), say = (t) => { if (el.isConnected) sayEl.textContent = t; };
  const show = () => { list.innerHTML = R.files.map((f, i) => `<div><span>${esc(f.name)}</span><small>${kb(f.text.length)}</small><button type="button" data-i="${i}">Copy</button></div>`).join(''); list.querySelectorAll('button').forEach((b) => (b.onclick = async () => { try { await navigator.clipboard.writeText(R.files[+b.dataset.i].text); b.textContent = 'Copied'; } catch (e) { b.textContent = 'Not allowed'; } setTimeout(() => { b.textContent = 'Copy'; }, 1600); })); };
  btn.onclick = async () => {
    if (busy) return; busy = true; btn.disabled = true;
    try {
      if (!R) { R = await make(say); Z = await zip(R.files); if (!el.isConnected) return; show(); }
      say(`${R.files.length} files, ${kb(Z.size)} as a ZIP`); const r = await save(R.name, Z);
      say(r === 'saved' ? `Saved as ${R.name}` : r === 'declined' ? 'Not saved. Press the button to try again, or copy a file below.' : r === 'none' ? 'Saving a file needs a signed-in Claude account here. You can copy each file below.' : 'The file could not be saved. You can copy each file below.');
      if (r === 'none') { btn.hidden = true; dead = true; }
    } catch (e) { console.warn(e); say('That didn’t work. Check your connection and try again.'); R = null; }
    busy = false; btn.disabled = false; if (!dead) btn.textContent = R ? 'Save again' : 'Download tables and letters';
  };
}
