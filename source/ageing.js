// Methylation with age, by tissue: the data (am/{chromosome}.json), the slider bar, and the comparison shown on the cards.
// One record per CpG on the Illumina arrays that lies in a gene shown here (or within 1 kb): 37 base64 characters =
// gap to the previous CpG (5), cg number (5), then per tissue 3 characters = 18 bits: level at age 50 (8 bits, 0–250 = 0–100%,
// 255 no data) and change per decade (10 bits, 512 + percentage points × 20; 0 = no clear change).
// Blood: Hannum et al. 2013, 656 people (GSE40279). Other tissues: GTEx, Oliva et al. 2023 (GSE213478), ages in ten-year bands.
// Both refitted on 26 Dec 2026 with the cell mix taken into account (ageing/refit.py). ck: people in a second study not used here, and the share of changes that go the same way in it; few: the same in words where only a handful could be tested (ageing/replication.csv).
import { get } from './net.js';
import { esc } from './anatomy.js';
import { STATES, NM as NCELL, ORDER, stemAt } from './stem.js';
import { CELLS } from './atlas.js';
export const TIS = [
  { k: 'blood', n: 656, label: 'Blood', lo: 20, hi: 100, ck: [729, 96] }, { k: 'breast', n: 38, label: 'Breast', lo: 20, hi: 79, note: 'women', ck: [121, 92], big: 1 }, { k: 'colon', n: 224, label: 'Colon', lo: 20, hi: 79, ck: [334, 95] },
  { k: 'kidney', n: 50, label: 'Kidney', lo: 30, hi: 79, few: 'a second study (31 other people) could test 25 of the 31 changes, and all go the same way there.' }, { k: 'lung', n: 223, label: 'Lung', lo: 20, hi: 79, ck: [202, 95] }, { k: 'muscle', n: 47, label: 'Muscle', lo: 30, hi: 79, few: 'two more studies (48 men; 52 adults up to age 47) could test 5 of the 6 changes, and all go the same way in both.' },
  { k: 'ovary', n: 164, label: 'Ovary', lo: 20, hi: 79 }, { k: 'prostate', n: 123, label: 'Prostate', lo: 20, hi: 79, ck: [51, 78] }, { k: 'testis', n: 50, label: 'Testis', lo: 20, hi: 79 },
];
const NS = 12, NT = TIS.length, W = 10 + NT * 3 + NS, V64 = new Uint8Array(128); 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'.split('').forEach((c, i) => { V64[c.charCodeAt(0)] = i; });
const files = new Map();
export function ageFile(c) { // chromosome index → decoded arrays; null where neither study has data (X, Y, mtDNA)
  if (c > 21) return Promise.resolve(null);
  if (!files.has(c)) files.set(c, get(`am/${c}.json`).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(({ n, d }) => {
    const w = d.length / n, more = w === W; // an older copy of the file, without the cell states, is 37 characters wide
    const pos = new Int32Array(n), num = new Int32Array(n), lev = new Uint8Array(n * NT), chg = new Int16Array(n * NT), st = new Uint8Array(n * NS), v = (k) => V64[d.charCodeAt(k)]; let p = 0;
    for (let i = 0, o = 0; i < n; i++, o += w) {
      let g = 0, m = 0; for (let k = 0; k < 5; k++) { g = g * 64 + v(o + k); m = m * 64 + v(o + 5 + k); } pos[i] = p += g; num[i] = m;
      for (let t = 0; t < NT; t++) { const q = o + 10 + t * 3, x = v(q) << 12 | v(q + 1) << 6 | v(q + 2), s = x & 1023; lev[i * NT + t] = x >> 10; chg[i * NT + t] = s ? s - 512 : 0; }
      for (let t = 0; t < NS; t++) st[i * NS + t] = more ? v(o + 10 + NT * 3 + t) : 63; // 63 = not measured
    }
    return { n, pos, num, lev, chg, st };
  }).catch((e) => { files.delete(c); throw e; }));
  return files.get(c);
}
const lower = (P, x) => { let a = 0, b = P.length; while (a < b) { const m = (a + b) >> 1; if (P[m] < x) a = m + 1; else b = m; } return a; };
export const cgName = (n) => 'cg' + String(n).padStart(8, '0');
// percent methylation of site i in tissue t at an age: the fitted line, held flat where there is no clear change
export function levelAt(F, i, t, age) { const l = F.lev[i * NT + t]; if (l === 255) return -1; const T = TIS[t], a = Math.min(T.hi, Math.max(T.lo, age)); return Math.min(1, Math.max(0, l / 250 + F.chg[i * NT + t] / 2000 * (a - 50) / 10)); }
export const perDecade = (F, i, t) => F.chg[i * NT + t] / 20; // percentage points; 0 = no clear change
// change since the youngest age of that study, in percentage points
export const changeAt = (F, i, t, age) => (F.chg[i * NT + t] ? (levelAt(F, i, t, age) - levelAt(F, i, t, TIS[t].lo)) * 100 : 0);
// full height of the pins on the zoomed scale: the largest change of any CpG of the gene in this tissue, rounded up; 0 = none changes clearly
export function spanOf(F, lo, hi, t) { let m = 0; for (let i = lower(F.pos, lo); i < F.n && F.pos[i] <= hi; i++) if (hasData(F, i, t)) m = Math.max(m, Math.abs(changeAt(F, i, t, TIS[t].hi))); return m ? [2, 3, 5, 10, 15, 20, 30, 40, 50, 60, 80, 100].find((r) => m <= r * 1.02) || 100 : 0; }
export const hasData = (F, i, t) => F.lev[i * NT + t] !== 255;

const sg = (x) => `${x > 0 ? '+' : '−'}${Math.abs(x).toFixed(1)}`;
// losing methylation → cyan, gaining → orange, like the level ramp itself
export function changeCss(d) { const k = Math.min(1, Math.abs(d) / 5), a = [30, 48, 74], b = d < 0 ? [63, 212, 255] : [255, 122, 31]; const u = 0.3 + 0.7 * k; return `rgb(${a.map((x, i) => Math.round(x + (b[i] - x) * u)).join(',')})`; }

// The slider bar. One instance; the page tells it where it is (level) and gets a call on every change.
export class AgeBar {
  constructor({ onToggle, onChange, onTissue, onMode }) {
    this.mode = 'change'; try { if (localStorage.getItem('gse.ageMode') === 'level') this.mode = 'level'; } catch (e) { /* not remembered */ }
    this.on = false; this.t = 0; this.seq = -1; this.age = 50; this.play = 0; this.cb = { onToggle, onChange, onTissue, onMode }; try { const t = TIS.findIndex((x) => x.k === localStorage.getItem('gse.ageTissue')); if (t >= 0) this.t = t; } catch (e) { /* not remembered */ }
    const el = this.el = document.createElement('div'); el.id = 'agebar';
    el.innerHTML = `<button type="button" class="glass agebtn" aria-label="Methylation and age" title="Methylation and age"><i></i><span class="lg">Methylation and age</span><span class="sm">Age</span></button>
      <div class="glass agebox" role="group" aria-label="Methylation and age"><button type="button" class="ageplay" aria-label="Play from young to old" title="Play from young to old"></button>
      <select aria-label="Tissue or cell type"><optgroup label="Change with age (arrays)">${TIS.map((t, i) => `<option value="${i}">${t.label}${t.note ? ` (${t.note})` : ''} · ${t.n} people</option>`).join('')}</optgroup><optgroup label="Every CpG (sequencing, no ages)">${CELLS.map((c, i) => `<option value="s${i}">${c.label}</option>`).join('')}</optgroup></select><span class="ageseq"></span>
      <input type="range" min="20" max="100" step="1" aria-label="Age"><output></output><span class="agenone"></span><span class="agewho">Blood · 2,311 people</span><span class="mswap agemode" role="group" aria-label="What the height of a pin shows"><button type="button" data-m="change" title="Pin height = change since the youngest age, on a scale that fits this gene">Change</button><button type="button" data-m="level" title="Pin height = share methylated, 0–100%">0–100%</button></span><span class="ageleg" title="Colour: share of DNA copies methylated at that CpG"><em>0%</em><i></i><em>100%</em></span><button type="button" class="agex" aria-label="Turn this layer off" title="Turn this layer off">×</button></div>`;
    document.body.appendChild(el); const q = (s) => el.querySelector(s); this.btn = q('.agebtn'); this.box = q('.agebox'); this.sel = q('select'); this.rng = q('input'); this.out = q('output'); this.pb = q('.ageplay');
    this.modes = [...el.querySelectorAll('.agemode button')]; this.modes.forEach((b) => { b.onclick = () => { this.mode = b.dataset.m; try { localStorage.setItem('gse.ageMode', this.mode); } catch (e) { /* not remembered */ } this.paint(); this.cb.onMode(); }; });
    this.btn.onclick = () => this.toggle(true); q('.agex').onclick = () => this.toggle(false);
    this.sel.onchange = () => { const v = this.sel.value; if (v[0] === 's') this.setSeq(+v.slice(1)); else this.setTissue(+v); }; this.rng.oninput = () => { this.play = 0; this.setAge(+this.rng.value); }; this.pb.onclick = () => { if (this.play) { this.play = 0; this.paint(); return; } const T = this.T; if (this.age >= T.hi - 1) this.age = T.lo; this.play = 1; this.paint(); };
    ['pointerdown', 'wheel', 'keydown'].forEach((k) => el.addEventListener(k, (e) => { if (k !== 'keydown' || /Arrow|Home|End|Page| /.test(e.key)) e.stopPropagation(); }, { passive: true })); this.paint();
  }
  get T() { return this.telo ? { lo: 20, hi: 90 } : TIS[this.t]; }
  setTelo(v) { if (v === !!this.telo) return; this.telo = v; this.play = 0; this.el.classList.toggle('telo', v); if (v) this.el.classList.remove('nodata'); const T = this.T; this.age = Math.min(T.hi, Math.max(T.lo, this.age)); this.paint(); } // the telomere view shares the slider; its data are blood only
  toggle(on) { this.on = on; this.play = 0; this.paint(); this.cb.onToggle(on); }
  none(msg) { this.el.classList.toggle('nodata', !!msg); this.el.querySelector('.agenone').textContent = msg || ''; if (msg) { this.play = 0; this.paint(); } } // nothing measured here: say so instead of offering a slider that does nothing
  setSeq(c) { this.seq = c; this.play = 0; this.paint(); this.cb.onTissue(); } // a sequenced cell type (atlas.js): every CpG, no ages
  setTissue(t) { this.seq = -1; this.t = t; const T = TIS[t]; this.age = Math.min(T.hi, Math.max(T.lo, this.age)); try { localStorage.setItem('gse.ageTissue', T.k); } catch (e) { /* not remembered */ } this.paint(); this.cb.onTissue(); }
  setAge(a) { this.age = a; this.paint(); this.cb.onChange(); }
  start() { if (this.seq >= 0) return; const T = this.T; if (matchMedia('(prefers-reduced-motion: reduce)').matches) this.age = T.hi; else { this.age = T.lo; this.play = 1; } this.paint(); this.cb.onChange(); } // just switched on: run from young to old once
  step(dt) { if (!this.play || this.seq >= 0 || !(this.on || this.telo)) return; const T = this.T; this.age = Math.min(T.hi, this.age + dt * (T.hi - T.lo) / 6); if (this.age >= T.hi) this.play = 0; this.paint(); this.cb.onChange(); }
  paint() {
    const T = this.T; this.el.classList.toggle('on', this.on || !!this.telo || !!(this.mut && this.mut.on) || !!(this.stem && this.stem.on) || !!(this.tf && this.tf.on)); this.sel.value = this.seq >= 0 ? `s${this.seq}` : this.t; const sq = this.seq >= 0 && !this.telo; this.el.classList.toggle('seq', sq); if (sq) this.el.querySelector('.ageseq').textContent = `every CpG · healthy donors, ${CELLS[this.seq].n} samples pooled, no ages`; this.modes.forEach((b) => { const on = b.dataset.m === this.mode; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }); this.rng.min = T.lo; this.rng.max = T.hi; this.rng.value = this.age; this.out.textContent = `Age ${Math.round(this.age)}`;
    this.rng.style.setProperty('--p', `${((this.age - T.lo) / (T.hi - T.lo) * 100).toFixed(1)}%`); this.pb.innerHTML = this.play ? '<svg width="12" height="12" viewBox="0 0 12 12"><path d="M2 1h3v10H2zM7 1h3v10H7z" fill="currentColor"/></svg>' : '<svg width="12" height="12" viewBox="0 0 12 12"><path d="M2.5 1l8 5-8 5z" fill="currentColor"/></svg>'; this.pb.setAttribute('aria-label', this.play ? 'Pause' : 'Play from young to old');
  }
}

// the sites of one stretch as a scene needs them: map(pos) gives the place in that scene's own coordinates, or null outside it
export function sitesIn(F, lo, hi, map) {
  const S = []; for (let i = lower(F.pos, lo); i < F.n && F.pos[i] <= hi; i++) { const o = map(F.pos[i]); if (o != null) S.push([o, i]); }
  S.sort((a, b) => a[0] - b[0]); return { off: S.map((x) => x[0]), idx: S.map((x) => x[1]), n: S.length };
}

// ── on the cards ──
export function ageCard({ F, S, bar, sel, where, zoom }) {
  const t = bar.t, T = TIS[t]; if (!F) return '<p class="mnote">Neither study reports CpGs on chromosomes X and Y or in mitochondrial DNA.</p>';
  if (!S.n) return '<p class="mnote">The arrays measure no CpG in this stretch.</p>';
  let meas = 0, up = 0, dn = 0; S.idx.forEach((i) => { if (!hasData(F, i, t)) return; meas++; const d = perDecade(F, i, t); if (d > 0) up++; else if (d < 0) dn++; });
  const head = meas ? `In ${T.label.toLowerCase()}, <b>${up + dn}</b> of ${meas} measured CpG${meas > 1 ? 's' : ''} change${up + dn === 1 ? 's' : ''} clearly with age${up + dn === 1 ? `: it <span class="${up ? 'gain' : 'lose'}">${up ? 'gains' : 'loses'}</span> methylation` : up + dn ? `: ${[up ? `<span class="gain">${up} gain${up === 1 ? 's' : ''}</span>` : '', dn ? `<span class="lose">${dn} lose${dn === 1 ? 's' : ''}</span>` : ''].filter(Boolean).join(', ')} methylation` : ''}.` : `The ${T.label.toLowerCase()} study measured no CpG in this stretch.`;
  // comparison grid: the sites that change most in any tissue, in order along the gene
  const MAXC = 30; let cols = S.idx.map((i) => { let m = 0; for (let k = 0; k < NT; k++) m = Math.max(m, Math.abs(perDecade(F, i, k))); return [i, m]; }); const all = cols.length; if (all > MAXC) { const keep = new Set([...cols].sort((a, b) => b[1] - a[1]).slice(0, MAXC).map((x) => x[0])); if (sel != null) keep.add(sel); cols = cols.filter((x) => keep.has(x[0])); }
  const grid = `<div class="agegrid" style="--n:${cols.length}">${TIS.map((x, k) => `<button type="button" class="agt${k === t ? ' on' : ''}" data-t="${k}" title="${x.n} people">${x.label}</button><div class="agr">${cols.map(([i]) => { const h = hasData(F, i, k), d = perDecade(F, i, k); return `<i data-t="${k}" data-i="${i}" class="${h ? d ? '' : 'nc' : 'nd'}${i === sel ? ' sel' : ''}"${d ? ` style="background:${changeCss(d)}"` : ''}></i>`; }).join('')}</div>`).join('')}</div>
    <div class="agekey"><span><i style="background:${changeCss(-5)}"></i>loses</span><span><i class="nc"></i>no clear change</span><span><i style="background:${changeCss(5)}"></i>gains</span><span><i class="nd"></i>not measured</span></div>
    <p class="mnote">Each column is one CpG, 5′ to 3′${all > cols.length ? `; the ${cols.length} that change most of ${all}` : ''}. Click a square to see it. ${zoom ? (zoom.r ? `On the DNA, a pin’s height shows its change since age ${zoom.from}. The scale fits this gene and tissue (here ±${zoom.r} percentage points), so compare genes by the numbers, not by height. Colour shows the level itself. Small grey pins show no clear change.` : `On the DNA, all pins are small and grey: no CpG of this gene changes clearly in ${T.label.toLowerCase()}.`) : 'On the DNA, a pin’s colour and height both show its level: higher and more orange means more methylated.'}</p>`;
  const ck = `<p class="mnote">${T.few ? `Checked: ${T.few}` : T.ck ? `Checked: of all the ${T.label.toLowerCase()} changes in this app that a second study could test (${T.ck[0]} other people), ${T.ck[1]}% go the same way there.${T.big ? ' They are smaller there, though: about a third of the size shown here.' : ''}` : `Not checked yet: we found no second ${T.label.toLowerCase()} study with people’s ages.`}</p>`;
  return `<p class="mline agehead">${head}</p>${ck}${sel != null ? ageChart(F, sel, bar, where, !!zoom) : ''}<h4>Compared across tissues</h4>${grid}
    <p class="msource">Straight lines fitted across people of different ages, not the same people followed over time; a site counts as changing at a false-discovery rate under 5%. Tissue is a mix of cells, and the mix shifts with age. The fits take that out as far as the data allow: in blood through six white-cell types, in the other tissues through the main differences between samples, smoking, and how far the tissue had broken down after death. Some may remain. These are group averages and say nothing about one person’s age or health. Blood: Hannum et al., Mol Cell 2013. Other tissues: GTEx (Oliva et al., Nat Genet 2023), ages in ten-year bands. Blood and the other tissues come from different studies, so compare the direction of change, not small differences in level. Groups under 60 people reveal only the largest changes.</p>
    <p class="mnote">The arrays read one CpG in about 35. <button type="button" class="linkish seqgo">See every CpG, by sequencing ›</button></p>`;
}
function ageChart(F, i, bar, where, zoom) {
  const w = 336, h = 132, x0 = 34, x1 = w - 8, y0 = 8, y1 = h - 20, t = bar.t, T = TIS[t]; let s = '', lo = 0, hi = 1;
  if (zoom && hasData(F, i, t) && perDecade(F, i, t)) { // the axis closes in on the chosen tissue: at least 10 points high
    const a = levelAt(F, i, t, T.lo) * 100, b = levelAt(F, i, t, T.hi) * 100, half = Math.max(5, Math.ceil(Math.abs(a - b) * 0.65)); let m = Math.round((a + b) / 2); m = Math.min(100 - half, Math.max(half, m)); if (half < 50) { lo = (m - half) / 100; hi = (m + half) / 100; }
  }
  const X = (a) => x0 + (a - 20) / 80 * (x1 - x0), Y = (v) => y1 - (v - lo) / (hi - lo) * (y1 - y0), near = lo > 0 || hi < 1;
  for (const v of [lo, (lo + hi) / 2, hi]) s += `<line x1="${x0}" x2="${x1}" y1="${Y(v)}" y2="${Y(v)}" class="gl"/><text x="${x0 - 5}" y="${Y(v) + 3}" text-anchor="end">${Math.round(v * 100)}%</text>`; for (const a of [20, 40, 60, 80, 100]) s += `<text x="${X(a)}" y="${h - 6}" text-anchor="middle">${a}</text>`;
  const line = (k, c) => hasData(F, i, k) ? `<line x1="${X(TIS[k].lo)}" y1="${Y(levelAt(F, i, k, TIS[k].lo)).toFixed(1)}" x2="${X(TIS[k].hi)}" y2="${Y(levelAt(F, i, k, TIS[k].hi)).toFixed(1)}" class="${c}${perDecade(F, i, k) ? '' : ' flat'}"><title>${TIS[k].label}</title></line>` : '';
  s += `<clipPath id="agclip"><rect x="${x0}" y="${y0 - 1}" width="${x1 - x0}" height="${y1 - y0 + 2}"/></clipPath><g clip-path="url(#agclip)">`; TIS.forEach((_, k) => { if (k !== t) s += line(k, 'ot'); }); s += `${line(t, 'me')}</g>`; const now = hasData(F, i, t) ? levelAt(F, i, t, bar.age) : -1;
  s += `<line class="nowl" x1="${X(bar.age)}" x2="${X(bar.age)}" y1="${y0}" y2="${y1}"/>${now >= 0 ? `<circle class="nowc" cx="${X(bar.age)}" cy="${Y(now)}" r="4.5"/>` : ''}`; const d = perDecade(F, i, t);
  const said = now < 0 ? `Not measured in ${T.label.toLowerCase()}.` : d ? `${T.label}: ${Math.round(levelAt(F, i, t, T.lo) * 100)}% at ${T.lo}, ${Math.round(levelAt(F, i, t, T.hi) * 100)}% at ${T.hi} (${sg(d)} points per decade)` : `${T.label}: ${Math.round(now * 100)}%, no clear change with age`;
  return `<div class="agechart" data-i="${i}" data-lo="${lo}" data-hi="${hi}"><div class="agecap"><b>${cgName(F.num[i])}</b><span>${esc(where(F.pos[i]))}</span></div><svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(said)}">${s}</svg><p class="agesaid">${said}</p><p class="mnote">Bold: ${T.label.toLowerCase()}. Thin lines: the other tissues. Dashed: no clear change.${near ? ` The axis shows only ${Math.round(lo * 100)}–${Math.round(hi * 100)}%, so tissues outside it are not drawn.` : ''}</p></div>`;
}
// only the moving parts, while the slider runs
export function ageChartMove(root, F, bar) {
  const el = root && root.querySelector('.agechart'); if (!el) return; const i = +el.dataset.i, X = 34 + (bar.age - 20) / 80 * 294, lo = +el.dataset.lo, hi = +el.dataset.hi, l = el.querySelector('.nowl'), c = el.querySelector('.nowc'); l.setAttribute('x1', X); l.setAttribute('x2', X); if (c) { c.setAttribute('cx', X); c.setAttribute('cy', 112 - (levelAt(F, i, bar.t, bar.age) - lo) / (hi - lo) * 104); }
}
// one CpG in full, for the atom view: its chart over age, every tissue at the chosen age, every cell state. stem: the stem cell layer's bar (its cell is marked while it is on)
export function cpgCard({ F, i, bar, stem, where }) {
  const any = stem.on, row = (at, v, name, on, extra = '') => `<button type="button" class="cgm${on ? ' on' : ''}" ${at}><span>${name}</span><i><u style="width:${v < 0 ? 0 : (v * 100).toFixed(1)}%;background:${v < 0 ? 'none' : rampCss(v)}"></u></i><b>${v < 0 ? '–' : `${Math.round(v * 100)}%`}</b><em>${extra}</em></button>`;
  const cells = ORDER.map((s) => [STATES[s], s, stemAt(F, i, s)]).filter((x) => x[1] < NCELL && x[2] >= 0);
  return `${ageChart(F, i, bar, where, false)}<h4>By tissue, <span class="cgage">at age ${Math.round(bar.age)}</span></h4><div class="cgms tis">${TIS.map((x, t) => { const d = hasData(F, i, t) ? perDecade(F, i, t) : 0; return row(`data-t="${t}" title="${x.n} people"`, hasData(F, i, t) ? levelAt(F, i, t, bar.age) : -1, x.label, !any && t === bar.t, d ? `<span class="${d > 0 ? 'gain' : 'lose'}">${sg(d)}</span>` : ''); }).join('')}</div><p class="mnote">Small numbers: change in percentage points per decade, where it is clear.</p>
    ${cells.length ? `<h4>In stem cells and what they become</h4><div class="cgms">${cells.map(([x, s, v]) => row(`data-s="${s}" title="${esc(x.note)}"`, v, x.label, any && s === stem.s)).join('')}</div>` : '<p class="mnote">The stem cell studies have no value for this CpG.</p>'}
    <p class="msource">Group averages over many people and cells: the share of DNA copies with the methyl group. Blood: Hannum et al., Mol Cell 2013. Other tissues: GTEx (Oliva et al., Nat Genet 2023). Cells: Nazor et al. 2012 and Jung et al. 2015.</p>`;
}
export const rampCss = (v) => { const a = v < 0.5 ? [63, 212, 255] : [244, 241, 255], b = v < 0.5 ? [244, 241, 255] : [255, 122, 31], u = v < 0.5 ? v * 2 : v * 2 - 1; return `rgb(${a.map((x, k) => Math.round(x + (b[k] - x) * u)).join(',')})`; };
// only what moves while the age slider runs
export function cpgCardMove(root, F, bar) {
  if (!F || !root) return; ageChartMove(root, F, bar); const c = root.querySelector('.agechart'), h = root.querySelector('.cgage'); if (!c || !h) return; const i = +c.dataset.i; h.textContent = `at age ${Math.round(bar.age)}`;
  root.querySelectorAll('.cgms.tis .cgm').forEach((el) => { const t = +el.dataset.t; if (!hasData(F, i, t)) return; const v = levelAt(F, i, t, bar.age), u = el.querySelector('u'); u.style.width = `${(v * 100).toFixed(1)}%`; u.style.background = rampCss(v); el.querySelector('b').textContent = `${Math.round(v * 100)}%`; });
}
export const siteTip = (F, i, bar) => { const t = bar.t, T = TIS[t], d = perDecade(F, i, t), v = levelAt(F, i, t, bar.age); return `<b>${cgName(F.num[i])}</b><span>${v < 0 ? `not measured in ${T.label.toLowerCase()}` : `${T.label}, age ${Math.round(bar.age)}: ${Math.round(v * 100)}% methylated`}</span>${v >= 0 ? `<br><span>${d ? `${sg(changeAt(F, i, t, bar.age))} points since age ${T.lo} · ${sg(d)} per decade` : 'no clear change with age'} · click for details</span>` : ''}`; };
