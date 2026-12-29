// Patient overlay: colours the explorer by a differential-expression (DEG) results table.
//
// Privacy: the table is read with the File API, held in this module's memory and drawn. This module makes no network request,
// writes nothing to storage and nothing to the page's address. Clearing it, or closing or reloading the tab, removes it.

// ───────── reading tables ─────────
const norm = (s) => String(s ?? '').trim().toLowerCase().replace(/[\s.\-/()]+/g, '_').replace(/^_+|_+$/g, '').replace(/₂/g, '2');
const RX = {
  ens: /^(ensembl(_?(gene))?(_?id)?|ensg|gene_?id|geneid|ensembl_?gene_?id(_version)?)$/, sym: /^(gene_?symbols?|symbols?|gene_?names?|hgnc(_?symbol)?|external_?gene_?name|genes?|geneid|gene_?id|names?|feature(_?name)?|row_?names?|id|x|)$/,
  lfc: /^(log_?2?_?fold_?changes?|log_?2_?\(?fc\)?|log_?fc|lfc|l2fc|avg_log2?_?fc|log2_?ratio|log2_?fold|log2foldchange.*|.*_?log2_?(fc|fold_?change)|logfc.*)$/, fc: /^(fc|fold_?changes?|.*_fold_?change)$/,
  padj: /^(p_?adj(usted)?|adj(usted)?_?p(_?val(ue)?)?|p_?val(ue)?_?adj(usted)?|fdr|q_?val(ue)?s?|q|bh|benjamini.*|fdr_?p.*|padj.*|adj_p_val.*|fdr.*)$/, p: /^(p|p_?val(ue)?s?|pr?_?gt.*)$/, base: /^(base_?mean|log_?cpm|ave_?expr|mean_?expr.*|.*mean_?counts?)$/,
};
const num = (s, comma) => { if (s == null) return NaN; let t = String(s).trim(); if (!t || /^(na|nan|n\/a|null|none|-|inf|-inf)$/i.test(t)) return NaN; if (comma) t = t.replace(/\./g, '').replace(',', '.'); t = t.replace(/^[<≤]\s*/, '').replace('−', '-'); const v = +t; return Number.isFinite(v) ? v : NaN; };

function splitLine(l, d) {
  if (!l.includes('"')) return l.split(d); const out = []; let cur = '', q = false;
  for (let i = 0; i < l.length; i++) { const ch = l[i]; if (q) { if (ch === '"') { if (l[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; } else if (ch === '"') q = true; else if (ch === d) { out.push(cur); cur = ''; } else cur += ch; }
  out.push(cur); return out;
}
export function parseText(text) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r\n|\n|\r/).filter((l) => l.trim() && !/^#(?!\s*gene)/i.test(l)); if (lines.length < 2) throw new Error('This file has no rows.');
  // the separator that splits the heading and the rows the same way, into the most columns
  const probe = lines.slice(0, 12); let best = '\t', bs = -1;
  for (const d of ['\t', ',', ';', '|']) { const c = probe.map((l) => splitLine(l, d).length), m = Math.min(...c.slice(1)), h = c[0]; const s = m > 1 && h > 1 && (h === m || h === m - 1) ? m * 10 - (Math.max(...c.slice(1)) - m) * 5 : 0; if (s > bs) { bs = s; best = d; } }
  if (bs <= 0) throw new Error('The columns could not be told apart. Save the table as CSV or TSV and try again.');
  const rows = lines.map((l) => splitLine(l, best).map((x) => x.trim())), head = rows.shift(); if (rows[0] && head.length === rows[0].length - 1) head.unshift(''); // R's write.table leaves out the row-name heading
  return { head, rows, comma: best !== ',' && rows.slice(0, 40).filter((r) => r.some((x) => /^-?\d+,\d+(e-?\d+)?$/i.test(x))).length > 5 };
}
// a small .xlsx reader: unzip with the browser's own inflate, then pull the cells out of the sheet XML
async function inflate(u8, how) { return new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream(how))).arrayBuffer()); }
async function readXlsx(buf) {
  const u = new Uint8Array(buf), v = new DataView(buf); let e = u.length - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw new Error('This Excel file could not be opened.');
  const files = {}; let p = v.getUint32(e + 16, true); const n = v.getUint16(e + 10, true), dec = new TextDecoder();
  for (let i = 0; i < n; i++) { const m = v.getUint16(p + 10, true), cs = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), lo = v.getUint32(p + 42, true); files[dec.decode(u.subarray(p + 46, p + 46 + nl))] = { m, cs, lo }; p += 46 + nl + xl + cl; }
  const get = async (name) => { const f = files[name]; if (!f) return ''; const o = f.lo + 30 + v.getUint16(f.lo + 26, true) + v.getUint16(f.lo + 28, true), d = u.subarray(o, o + f.cs); return dec.decode(f.m === 8 ? await inflate(d, 'deflate-raw') : d); };
  const un = (s) => s.replace(/&(lt|gt|quot|apos|amp|#(\d+)|#x([\da-f]+));/gi, (_, k, a, b) => (a ? String.fromCodePoint(+a) : b ? String.fromCodePoint(parseInt(b, 16)) : { lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' }[k.toLowerCase()]));
  const texts = (x) => { let s = ''; for (const m of x.replace(/<rPh[\s\S]*?<\/rPh>/g, '').matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)) s += m[1]; return un(s); };
  const ss = []; for (const m of (await get('xl/sharedStrings.xml')).matchAll(/<si>([\s\S]*?)<\/si>|<si\/>/g)) ss.push(texts(m[1] || ''));
  const sheets = Object.keys(files).filter((k) => /^xl\/worksheets\/[^/]+\.xml$/.test(k)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })), out = [];
  const colOf = (r) => { let c = 0; for (let i = 0; i < r.length; i++) { const x = r.charCodeAt(i); if (x < 65) break; c = c * 26 + x - 64; } return c - 1; };
  for (const s of sheets) {
    const rows = []; for (const r of (await get(s)).matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) { const row = []; let nx = 0; for (const c of r[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) { const ref = /\br="([A-Z]+)/.exec(c[1]), t = /\bt="(\w+)"/.exec(c[1]), k = ref ? colOf(ref[1]) : nx; nx = k + 1; const val = /<v>([\s\S]*?)<\/v>/.exec(c[2] || ''); row[k] = t && t[1] === 's' ? ss[+(val || [])[1]] ?? '' : t && t[1] === 'inlineStr' ? texts(c[2] || '') : val ? un(val[1]) : ''; } for (let i = 0; i < row.length; i++) if (row[i] == null) row[i] = ''; if (row.some((x) => x !== '')) rows.push(row); }
    if (rows.length < 2) continue; const h = rows.findIndex((r) => r.some((x) => RX.lfc.test(norm(x)) || RX.fc.test(norm(x)))), a = Math.max(0, Math.min(h, 30)); out.push({ head: rows[a].map(String), rows: rows.slice(a + 1).map((r) => r.map(String)), comma: false, ok: h >= 0 });
  }
  if (!out.length) throw new Error('This Excel file has no table in it.'); return out.find((t) => t.ok) || out[0];
}
export async function readTable(file) {
  const buf = await file.arrayBuffer(), u = new Uint8Array(buf);
  if (u[0] === 0x50 && u[1] === 0x4b) return readXlsx(buf);
  if (u[0] === 0xd0 && u[1] === 0xcf) throw new Error('This is an old-style .xls file. Save it as .xlsx or CSV and try again.');
  const b = u[0] === 0x1f && u[1] === 0x8b ? await inflate(u, 'gzip') : u; return parseText(new TextDecoder(b[0] === 0xff && b[1] === 0xfe ? 'utf-16le' : 'utf-8').decode(b));
}
// which column is what: by heading, then by what the cells look like
export function guessColumns(T) {
  const H = T.head.map(norm), S = T.rows.slice(0, 300), W = Math.max(T.head.length, ...S.slice(0, 5).map((r) => r.length)), first = (rx, not = []) => { for (let i = 0; i < H.length; i++) if (!not.includes(i) && rx.test(H[i])) return i; return -1; };
  const share = (i, f) => S.filter((r) => f(r[i] || '')).length / Math.max(1, S.length), isEns = (x) => /ENSG\d{11}/.test(x), textish = (x) => /^[A-Za-z][\w.\-@/]*$/.test(x) && !/^(na|nan|up|down|ns|yes|no|true|false)$/i.test(x);
  let ens = -1; for (let i = 0; i < W && ens < 0; i++) if (share(i, isEns) > 0.5) ens = i;
  let sym = -1; for (let i = 0; i < H.length && sym < 0; i++) if (i !== ens && RX.sym.test(H[i]) && share(i, textish) > 0.4 && share(i, isEns) < 0.5) sym = i;
  const lfc0 = first(RX.lfc), fc = lfc0 < 0 ? first(RX.fc) : -1, padj = first(RX.padj, [lfc0]), p = padj < 0 ? first(RX.p, [lfc0]) : -1;
  if (sym < 0 && ens < 0) for (let i = 0; i < W && sym < 0; i++) if (share(i, textish) > 0.8) sym = i;
  return { ens, sym, lfc: lfc0 >= 0 ? lfc0 : fc, linear: lfc0 < 0 && fc >= 0, p: padj >= 0 ? padj : p, raw: padj < 0 && p >= 0, base: first(RX.base) };
}

// ───────── state ─────────
const UP = [[255, 206, 170], [255, 122, 84], [255, 48, 62]], DN = [[186, 212, 255], [92, 150, 255], [44, 92, 255]];
const mix3 = (R, t) => { const i = t < 0.5 ? 0 : 1, u = (t - i * 0.5) * 2; return R[i].map((v, k) => v + (R[i + 1][k] - v) * u); };
export const ovRGB = (l) => mix3(l >= 0 ? UP : DN, Math.min(1, Math.abs(l) / 4));
export const ovCss = (l) => `rgb(${ovRGB(l).map(Math.round).join(',')})`;
const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
export const signed = (v, d = 2) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(d);
export const fmtP = (p) => (Number.isNaN(p) ? 'not given' : p === 0 ? '< 1e-300' : p < 0.001 ? p.toExponential(1).replace('-', '−') : p.toFixed(3));
export const foldText = (l) => { const f = Math.pow(2, Math.abs(l)), s = f < 10 ? f.toFixed(1) : Math.round(f).toLocaleString(); return l >= 0 ? `${s}× baseline` : `1/${s} of baseline`; };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export class Overlay {
  // o: { G: genes, onChange(what), go(gi), slot: element for the panel at level 3, chrName(c) }
  constructor(o) { Object.assign(this, o); this.on = false; this.only = false; this.fc = 1; this.pmax = 0.05; this.ver = 0; this.tab = 'up'; this.sort = 'fc'; this.open = false; this.err = ''; this.build(); }
  index() {
    if (this.byEns) return; this.byEns = new Map(); this.bySym = new Map(); this.G.forEach((g, i) => { this.byEns.set(g[1], i); const k = g[0].toUpperCase(); this.bySym.set(k, this.bySym.has(k) || g[13] & 8 ? -2 : i); }); // -2: the name alone fits several genes
    this.G.forEach((g, i) => { const k = g[12] && g[12].toUpperCase(); if (k && !this.bySym.has(k)) this.bySym.set(k, i); }); // tables often carry a gene's older name
  }
  async load(file) {
    this.busy = true; this.err = ''; this.render(); await new Promise((r) => setTimeout(r, 30));
    try { const T = await readTable(file); this.take(T, file.name, false); } catch (e) { this.err = (e && e.message ? e.message : 'This file could not be read.') + (this.on ? ' The earlier table is still shown.' : ''); }
    this.busy = false; this.open = true; this.render();
  }
  take(T, name, sim) {
    const C = guessColumns(T); if (C.lfc < 0 || (C.ens < 0 && C.sym < 0)) { throw new Error(C.lfc < 0 ? `No log₂ fold change column found. Name it log2FoldChange, log2FC or logFC. Columns seen: ${T.head.filter(Boolean).slice(0, 8).join(', ')}.` : 'No gene column found. The table needs gene symbols or Ensembl IDs (ENSG…).'); }
    this.T = T; this.C = C; this.name = name; this.sim = sim; this.match();
  }
  match() {
    this.index(); const { T, C, G } = this, N = G.length; this.lfc = new Float32Array(N).fill(NaN); this.p = new Float64Array(N).fill(NaN); this.base = new Float32Array(N).fill(NaN); const have = new Uint8Array(N);
    const st = this.st = { rows: 0, hit: 0, dup: 0, amb: 0, na: 0, miss: [], missN: 0, noP: 0 };
    for (const r of T.rows) {
      let gi = -1, id = ''; const e = C.ens >= 0 ? r[C.ens] : '', s = C.sym >= 0 ? r[C.sym] : ''; if (!e && !s) continue; st.rows++;
      const m = /ENSG\d{11}/.exec(e || '') || /ENSG\d{11}/.exec(s || ''); if (m) gi = this.byEns.get(m[0]) ?? -1;
      if (gi < 0 && s) { let k = s.toUpperCase(); let x = this.bySym.get(k); if (x == null) { k = k.replace(/^SEPT(\d+)$/, 'SEPTIN$1').replace(/^MARCH(\d+)$/, 'MARCHF$1'); x = this.bySym.get(k); } if (x === -2) { st.amb++; continue; } gi = x ?? -1; }
      if (gi < 0) { st.missN++; id = s || e; if (st.miss.length < 6 && id && !/^(LOC|LINC|A[CLP]\d{6})/i.test(id)) st.miss.push(id); continue; }
      let l = num(r[C.lfc], T.comma); const p = C.p >= 0 ? num(r[C.p], T.comma) : NaN; if (C.linear && !Number.isNaN(l)) l = l > 0 ? Math.log2(l) : l < 0 ? -Math.log2(-l) : NaN;
      if (have[gi]) { st.dup++; if (!(p < this.p[gi] || (Number.isNaN(this.p[gi]) && !Number.isNaN(p)))) continue; } else st.hit++;
      have[gi] = 1; this.lfc[gi] = l; this.p[gi] = p; if (C.base >= 0) this.base[gi] = num(r[C.base], T.comma);
    }
    for (let i = 0; i < N; i++) if (have[i]) { if (Number.isNaN(this.lfc[i])) st.na++; else if (Number.isNaN(this.p[i])) st.noP++; }
    this.have = have; this.on = st.hit > 0; if (!this.on) { this.err = `None of the ${st.rows.toLocaleString()} rows matched a gene here. Check that the gene column holds human gene symbols or Ensembl IDs.`; this.T = null; } this.classify('load');
  }
  classify(what) {
    const N = this.G.length, S = this.sig = new Int8Array(N), up = [], dn = []; this.perChr = Array.from({ length: 25 }, () => [0, 0]);
    if (this.on) for (let i = 0; i < N; i++) { const l = this.lfc[i]; if (Number.isNaN(l) || Math.abs(l) < this.fc || l === 0) continue; if (this.C.p >= 0 && !(this.p[i] <= this.pmax)) continue; S[i] = l > 0 ? 1 : -1; (l > 0 ? up : dn).push(i); this.perChr[this.G[i][2]][l > 0 ? 0 : 1]++; }
    this.up = up; this.dn = dn; this.sortLists(); this.ver++; this.render(); this.onChange(what || 'thresholds');
  }
  sortLists() { const by = this.sort === 'p' && this.C && this.C.p >= 0 ? (a, b) => (this.p[a] - this.p[b]) || Math.abs(this.lfc[b]) - Math.abs(this.lfc[a]) : (a, b) => Math.abs(this.lfc[b]) - Math.abs(this.lfc[a]); this.up.sort(by); this.dn.sort(by); }
  clear() { this.on = this.only = false; this.T = this.C = this.lfc = this.p = this.base = this.have = this.st = null; this.name = this.err = ''; this.sim = false; this.up = []; this.dn = []; this.sig = new Int8Array(this.G.length); this.perChr = null; this.ver++; this.render(); this.onChange('clear'); }
  get floating() { return this.open && this.level !== 3; }
  isSig(gi) { return this.on && this.sig[gi] !== 0; }
  shows(gi) { return !this.only || !this.on || !(this.up.length + this.dn.length) || this.sig[gi] !== 0; }
  // linear RGB for the strand's vertex colours
  colour(gi, hot) { if (this.sig[gi]) return ovRGB(this.lfc[gi]).map(lin); const k = hot ? 0.28 : this.have[gi] ? 0.075 : 0.03; return [0.42 * k, 0.55 * k, 0.75 * k]; }
  cssOf(l) { return ovCss(l); }
  css(gi) { return this.sig[gi] ? ovCss(this.lfc[gi]) : '#8496ad'; }
  mark(gi) { return this.sig[gi] ? ` ${this.sig[gi] > 0 ? '▲' : '▼'}${Math.abs(this.lfc[gi]).toFixed(1)}` : ''; }
  // one line about a gene: { html, state }
  say(gi) {
    if (!this.on) return null; const src = this.sim ? 'simulated example' : 'this file'; if (!this.have[gi]) return { state: 'none', t: 'Not in ' + src, d: '' };
    const l = this.lfc[gi], p = this.p[gi], pl = this.C.raw ? 'p' : 'padj'; if (Number.isNaN(l)) return { state: 'none', t: `No fold change given in ${src}`, d: '' };
    const s = this.sig[gi], d = `log₂FC ${signed(l)}${this.C.p >= 0 ? ` · ${pl} ${fmtP(p)}` : ''}`; return { state: s > 0 ? 'up' : s < 0 ? 'down' : 'ns', t: s > 0 ? 'Significantly up' : s < 0 ? 'Significantly down' : Number.isNaN(p) && this.C.p >= 0 ? 'Not called (no adjusted p)' : 'Not significant', d, l, p };
  }

  // ───────── panel ─────────
  build() {
    const box = this.box = document.createElement('div'); box.id = 'ovbox'; this.slot.appendChild(box);
    this.float = document.createElement('div'); this.float.id = 'ovfloat'; this.float.innerHTML = '<button id="ovpill" type="button" class="glass"></button><div class="glass ovpanel" hidden></div>'; document.body.appendChild(this.float);
    this.pill = this.float.firstChild; this.panel = this.float.lastChild; this.pill.onclick = () => { this.open = !this.open; this.render(); };
    this.file = document.createElement('input'); this.file.type = 'file'; this.file.accept = '.csv,.tsv,.txt,.tab,.xlsx,.gz'; this.file.hidden = true; this.file.id = 'ovfile'; document.body.appendChild(this.file); this.file.onchange = () => { const f = this.file.files[0]; this.file.value = ''; if (f) this.load(f); };
    const veil = document.createElement('div'); veil.id = 'ovveil'; veil.innerHTML = '<div><b>Drop to colour the genome by this table</b><span>Read in this browser tab only. Nothing is uploaded.</span></div>'; document.body.appendChild(veil); let depth = 0; const files = (e) => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
    addEventListener('dragenter', (e) => { if (!files(e)) return; e.preventDefault(); depth++; veil.classList.add('on'); }); addEventListener('dragover', (e) => { if (files(e)) e.preventDefault(); });
    addEventListener('dragleave', (e) => { if (!files(e)) return; depth = Math.max(0, depth - 1); if (!depth) veil.classList.remove('on'); }); addEventListener('drop', (e) => { if (!files(e)) return; e.preventDefault(); depth = 0; veil.classList.remove('on'); const f = e.dataTransfer.files[0]; if (f) this.load(f); });
    box.addEventListener('click', (e) => this.click(e)); box.addEventListener('change', (e) => this.change(e)); box.addEventListener('input', (e) => { if (e.target.id === 'ovfc') { this.box.querySelector('#ovfcv').textContent = (+e.target.value).toFixed(2).replace(/0$/, ''); } });
    this.sig = new Int8Array(this.G.length); this.up = []; this.dn = [];
  }
  // at level 3 the panel sits in the gene panel; elsewhere it opens from a button at the top left
  place(level) { this.level = level; const home = level === 3 ? this.slot : this.panel; if (this.box.parentNode !== home) home.appendChild(this.box); this.float.style.display = level === 3 ? 'none' : ''; this.render(); }
  click(e) {
    const b = e.target.closest('[data-ov]'); if (!b) return; const k = b.dataset.ov;
    if (k === 'open') { this.open = true; this.render(); } else if (k === 'pick') this.file.click(); else if (k === 'sim') { this.err = ''; this.open = true; this.take(simulated(this.G), 'Simulated example', true); this.render(); }
    else if (k === 'fold') { this.open = false; this.render(); } else if (k === 'clear') { this.open = false; this.clear(); } else if (k === 'tab') { this.tab = b.dataset.v; this.render(); } else if (k === 'gene') this.go(+b.dataset.g); else if (k === 'more') { this.showAll = true; this.render(); }
  }
  change(e) {
    const t = e.target; if (t.id === 'ovfc') { this.fc = +t.value; this.classify(); } else if (t.id === 'ovp') { this.pmax = +t.value; this.classify(); } else if (t.id === 'ovonly') { this.only = t.checked; this.ver++; this.onChange('only'); }
    else if (t.id === 'ovsort') { this.sort = t.value; this.sortLists(); this.render(); } else if (t.dataset.col) { const v = +t.value, C = this.C; C[t.dataset.col] = v; if (t.dataset.col === 'lfc') C.linear = v >= 0 && RX.fc.test(norm(this.T.head[v])); if (t.dataset.col === 'p') C.raw = v >= 0 && RX.p.test(norm(this.T.head[v])) && !RX.padj.test(norm(this.T.head[v])); this.err = ''; const keep = this.T; this.match(); if (!this.on) this.T = keep, this.on = true, this.classify(); }
  }
  render() {
    const n = (x) => x.toLocaleString(), { on, st } = this; document.body.classList.toggle('ov-on', on);
    this.pill.innerHTML = on ? `<b>Patient overlay</b><i class="u">▲ ${n(this.up.length)}</i><i class="d">▼ ${n(this.dn.length)}</i>${this.sim ? '<em>simulated</em>' : ''}` : '<b>Patient overlay</b><span>colour by DEG results</span>'; this.pill.setAttribute('aria-expanded', this.open); this.panel.hidden = !this.open || this.level === 3;
    const privacy = '<p class="ovpriv">Read in this browser tab only: never uploaded, saved or put in the link. Clearing it, or closing or reloading the tab, removes it.</p>', err = this.err ? `<p class="overr" role="alert">${esc(this.err)}</p>` : '';
    const fold = this.level === 3 && (on || !this.open) ? '' : '<button data-ov="fold" class="mn" title="Minimise this panel" aria-label="Minimise this panel"><svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M2.5 7h9" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></button>';
    if (!on) {
      this.box.innerHTML = this.level === 3 && !this.open && !this.err ? '<button class="ovopen" data-ov="open"><b>Patient overlay</b><span>colour the strand by a DEG results table</span></button>'
        : `<div class="ovh"><b>Patient overlay</b><span>${fold}</span></div><p class="ovtxt">Load a differential-expression table to colour every gene by its log₂ fold change.</p><div class="ovdrop"><button class="cta small" data-ov="pick"${this.busy ? ' disabled' : ''}>${this.busy ? 'Reading…' : 'Choose a file'}</button><span>or drop one anywhere on the page</span></div>${err}<button class="ovlink" data-ov="sim">Try a simulated example</button><p class="ovpriv">CSV, TSV or Excel with a gene symbol or Ensembl ID, log₂ fold change and adjusted p (DESeq2, edgeR and limma tables work as they are).</p>${privacy}`; return;
    }
    const C = this.C, T = this.T, opt = (sel, none) => `${none ? `<option value="-1"${sel < 0 ? ' selected' : ''}>none</option>` : ''}${T.head.map((h, i) => `<option value="${i}"${i === sel ? ' selected' : ''}>${esc(h || `column ${i + 1}`)}</option>`).join('')}`;
    const list = this.tab === 'up' ? this.up : this.dn, cap = this.showAll ? 400 : 40, mx = Math.max(1, ...list.slice(0, 400).map((i) => Math.abs(this.lfc[i]))), ns = st.hit - st.na - this.up.length - this.dn.length, keepScroll = (this.box.querySelector('.ovlist') || {}).scrollTop || 0, sameTab = this._lt === this.tab, det = (this.box.querySelector('details') || {}).open;
    this.box.innerHTML = `<div class="ovh"><b>Patient overlay</b><span><button data-ov="clear" title="Remove this table from the tab">Clear</button>${fold}</span></div>
      <div class="ovname${this.sim ? ' sim' : ''}">${this.sim ? 'Simulated example — not real data' : esc(this.name)}</div>${err}
      <div class="ovleg"><span>−4</span><i style="background:linear-gradient(90deg,${ovCss(-4)},${ovCss(-2)},${ovCss(-0.01)},#5b6b80 50%,${ovCss(0.01)},${ovCss(2)},${ovCss(4)})"></i><span>+4</span><em>log₂ fold change</em></div>
      <div class="ovth"><label for="ovfc">Change of at least <b id="ovfcv">${+this.fc.toFixed(2)}</b></label><input type="range" id="ovfc" min="0" max="4" step="0.25" value="${this.fc}"><label for="ovp">${C.raw ? 'p (not adjusted)' : 'Adjusted p'} up to</label><select id="ovp"${C.p < 0 ? ' disabled' : ''}>${[0.1, 0.05, 0.01, 0.001].map((v) => `<option value="${v}"${v === this.pmax ? ' selected' : ''}>${v}</option>`).join('')}</select></div>
      <p class="ovcount"><b class="u">▲ ${n(this.up.length)} up</b><b class="d">▼ ${n(this.dn.length)} down</b><span>${n(Math.max(0, ns))} not significant</span></p>${C.p < 0 ? '<p class="ovwarn">No p-value column: genes are picked by fold change alone.</p>' : C.raw ? '<p class="ovwarn">No adjusted p column found, so raw p-values are used. Expect false positives.</p>' : ''}${C.linear ? '<p class="ovwarn">Only a linear fold change was found; it was converted to log₂.</p>' : ''}
      <label class="mtoggle"><input type="checkbox" id="ovonly"${this.only ? ' checked' : ''}> <span>Show only these genes</span></label>
      <div class="ovtabs"><button data-ov="tab" data-v="up" class="${this.tab === 'up' ? 'on' : ''}">▲ Up</button><button data-ov="tab" data-v="dn" class="${this.tab === 'dn' ? 'on' : ''}">▼ Down</button><select id="ovsort" aria-label="Sort by"><option value="fc">by fold change</option><option value="p"${this.sort === 'p' ? ' selected' : ''}${C.p < 0 ? ' disabled' : ''}>by ${C.raw ? 'p' : 'adjusted p'}</option></select></div>
      <div class="ovlist">${list.slice(0, cap).map((gi) => `<button data-ov="gene" data-g="${gi}" title="${esc(this.G[gi][8] || '')}"><b>${esc(this.G[gi][0])}</b><i><u style="width:${Math.min(100, Math.abs(this.lfc[gi]) / mx * 100).toFixed(0)}%;background:${ovCss(this.lfc[gi])}"></u></i><span>${signed(this.lfc[gi], 1)}</span></button>`).join('') || '<p class="ovtxt">No gene passes these limits.</p>'}${list.length > cap && !this.showAll ? `<button class="ovlink" data-ov="more">Show more of the ${n(list.length)}</button>` : ''}</div>
      <details${det ? ' open' : ''}><summary>${n(st.hit)} of ${n(st.rows)} rows matched a gene here</summary><p class="ovtxt">${st.missN ? `${n(st.missN)} rows name genes this explorer doesn’t hold (it leaves out pseudogenes and repeat RNA copies)${st.miss.length ? `, such as ${st.miss.slice(0, 4).map(esc).join(', ')}` : ''}. ` : ''}${st.amb ? `${n(st.amb)} rows use a symbol shared by several genes and need an Ensembl ID. ` : ''}${st.dup ? `${n(st.dup)} repeated rows: the one with the lowest p was kept. ` : ''}${st.na ? `${n(st.na)} matched genes have no fold change. ` : ''}${st.noP && C.p >= 0 ? `${n(st.noP)} have no adjusted p (DESeq2 leaves it empty for low counts and outliers) and count as not significant.` : ''}</p>
        <div class="ovcols"><label>Ensembl ID<select data-col="ens">${opt(C.ens, true)}</select></label><label>Symbol<select data-col="sym">${opt(C.sym, true)}</select></label><label>log₂ fold change<select data-col="lfc">${opt(C.lfc)}</select></label><label>Adjusted p<select data-col="p">${opt(C.p, true)}</select></label></div></details>${privacy}`;
    this._lt = this.tab; if (sameTab) { const l = this.box.querySelector('.ovlist'); if (l) l.scrollTop = keepScroll; }
  }
}

// A made-up table for demos: an interferon-like rise and a fall in oxidative phosphorylation on top of random noise.
export function simulated(G) {
  let s = 20261225; const rnd = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }, gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
  const UPS = /^(ISG15|IFI\d+[A-Z]*|IFIT\d[A-Z]?|IFITM\d|MX[12]|OAS[123L]|STAT[12]|IRF[1789]|CXCL(8|9|10|11)|GBP\d|IL6|IL1B|TNF|SOCS3|CDKN1A|CDKN2A|HLA-D[RPQ][AB]1)$/, DNS = /^(NDUF[ABSV]\d+|COX\d[A-C]\d?|ATP5\w+|UQCR\w+|PPARGC1A|SIRT[13]|FOXO3|TFAM|COL1A1|COL3A1|ELN)$/, rows = [];
  G.forEach((g) => {
    const pc = g[6] === 'pc'; if (rnd() > (pc ? 0.86 : g[6] === 'lnc' ? 0.28 : 0.12)) return; const base = Math.pow(10, 0.6 + rnd() * 3.4), k = UPS.test(g[0]) ? 1 : DNS.test(g[0]) ? -1 : rnd() < 0.028 ? (rnd() < 0.5 ? 1 : -1) : 0;
    const l = k ? k * (1.1 + Math.abs(gauss()) * 1.25) : gauss() * 0.34, z = k ? 3.6 + rnd() * 9 : Math.abs(gauss()), p = k ? Math.pow(10, -z) : Math.min(1, 0.3 + rnd() * 0.7);
    rows.push([g[1], g[0], base.toFixed(1), l.toFixed(3), base < 8 && !k ? 'NA' : p.toExponential(2)]);
  });
  return { head: ['ensembl_id', 'symbol', 'baseMean', 'log2FoldChange', 'padj'], rows, comma: false };
}
