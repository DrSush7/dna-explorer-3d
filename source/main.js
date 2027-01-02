import * as THREE from 'three';
import { Glow } from './glow.js';
import { Quality } from './quality.js';
import { get } from './net.js';
import { rowsOf } from './genelist.js';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { RegionScene, REGION_TITLE, partPieces, toOffset, toGenomic, analyse, methColor, METH_CSS, bendModel, BEND_MIN } from './region.js';
import { composeCard } from './content.js';
import { shapeOf } from './chromshape.js';
import { CellScene } from './cellscene.js';
import { Opener } from './intro.js';
import { foldable, minimiser } from './strandfold.js';
import { NucLens } from './nucleo.js';
import { Overlay, ovCss, ovRGB, signed, fmtP, foldText } from './overlay.js';
import { KaryoScene, karyoSeed, ChromScene, CHR_FACTS, bandName, bandAt, STAIN_INFO } from './karyo.js';
import { GeneScene } from './genescene.js';
import { PieceScene } from './piece.js';
import { TeloScene, teloData, teloPiece, lengthAt } from './telo.js';
import { teloCard, endOf, endsBars, tissueRows, genomeEnds, chromEnds } from './telocard.js';
import { AgeBar, TIS, ageFile, sitesIn, levelAt, perDecade, changeAt, spanOf, hasData, ageCard, ageChartMove, siteTip, cpgCard, cpgCardMove } from './ageing.js';
import { StemBar, STATES, SHOW, stemAt, stemAny, stemSpread, stemCard, stemTip, stemData, rnaOf, rnaDraw, promOf, reading } from './stem.js';
import { parsePlace, findRs, findCg } from './find.js';
import { placeCard, readPlace, placeTitle, rowsHTML, spotOf, genesIn, genesBeside, flip, bestKnown, geneChips, change, AUTO } from './place.js';
import { exportBox, regionFiles, geneFiles, listFiles, saver, LISTMAX } from './export.js';
import { MutBar, mutsOf, siteOf, applyMut, mutPiece, markLabel, describe, mutCard, mutTip, shortName, FAMOUS, GROUP } from './mutation.js';
import { buildPiece, pieceRange, unpackIntrons, unpackGene, residue, pieceName, INTR, HEAD, TAIL, AA_COL, AA_NAME } from './piecedata.js';
import { EnhBar, enhTable, enhOf, enhIn, enhCard, enhTfHTML, enhMethHTML } from './enhancers.js';
import { EnhScene } from './enhscene.js';
import { elFiles, elIn, within, elem, elCard, elOne, elLegend, elTip, silent } from './elements.js';
import { tiles, bed, tileLod, isTile } from './elscene.js';
import { hasImpact, inElements, impactIn, IMPACT_N, changes, topShare, css as impCss, ink as impInk, peaks, shares, profile } from './impact.js';
import { AtomScene, BASE_NAME, PURINE, ELEM, AA_FULL, hbonds } from './atoms.js';
import { lettersOf, anyLetters, unknownIn, ALL } from './letters.js';
import { FREE, stretchAt, freePiece, freeReady, nearestKnown } from './freedna.js';
import { TfBar, FAM, tfTable, tfIn, tfCard, tfTip } from './tf.js';
import { CELLS, atlasOf, atlasIn, seqRows, seqCard } from './atlas.js';
import { ExonScene, geneRegions, exonModel, RCOL, RNAME, protein, altStart, decode2bit, fmt } from './anatomy.js';

const CLOCKS = ['Horvath clock (2013)', 'Hannum clock (2013)', 'PhenoAge (2018)', 'DunedinPACE (2022)'];
const CLOCK_SHORT = ['Horvath', 'Hannum', 'PhenoAge', 'DunedinPACE'];
const LENS_NAMES = () => HALLMARKS.concat(CLOCKS);
let showMeth = true;
const HALLMARKS = ['Genomic instability', 'Telomere attrition', 'Epigenetic alterations', 'Loss of proteostasis', 'Disabled macroautophagy',
  'Deregulated nutrient sensing', 'Mitochondrial dysfunction', 'Cellular senescence', 'Stem cell exhaustion',
  'Altered intercellular communication', 'Chronic inflammation', 'Dysbiosis'];

// ───────────────────────── configuration ─────────────────────────
const GROUPS = {
  pc:   { label: 'Protein-coding', sub: 'genes that encode proteins', color: '#3fd4ff' },
  lnc:  { label: 'lncRNA', sub: 'long non-coding RNA genes', color: '#c58bff' },
  mir:  { label: 'microRNA', sub: 'short regulatory RNAs', color: '#ffb547' },
  sno:  { label: 'Small ncRNA', sub: 'snRNA · snoRNA · rRNA · mt-tRNA · 7SL · Y RNA · vault RNA', color: '#58f0a8' },
  igtr: { label: 'Immune receptor segments', sub: 'antibody & T-cell receptor gene segments', color: '#ff7d93' },
  pse:  { label: 'Regulatory pseudogenes', sub: 'pseudogenes shown in a published study to regulate something', color: '#e6d36a' },
};
// two more ways to thin the strand (field 13 of a gene's row): 1 = in the lab's expression panel, 2 = no official (HGNC) name yet
const VIEW = { lab: false, anon: true }, inLab = (gi) => (G[gi][13] & 1) > 0, noName = (gi) => (G[gi][13] & 2) > 0, refBroken = (gi) => (G[gi][13] & 4) > 0;
const viewShows = (gi) => (!VIEW.lab || inLab(gi)) && (VIEW.anon || !noName(gi));
for (const k in GROUPS) GROUPS[k].on = true;
const BIOTYPE_LABEL = {
  protein_coding: 'protein-coding', lncRNA: 'long non-coding RNA', miRNA: 'microRNA', snoRNA: 'small nucleolar RNA',
  scaRNA: 'small Cajal body RNA', rRNA: 'ribosomal RNA', Mt_tRNA: 'mitochondrial tRNA', Mt_rRNA: 'mitochondrial rRNA',
  vault_RNA: 'vault RNA', ribozyme: 'ribozyme', snRNA: 'small nuclear RNA', misc_RNA: 'small cytoplasmic RNA', sRNA: 'small RNA',
  processed_pseudogene: 'processed pseudogene', unprocessed_pseudogene: 'duplicated pseudogene', transcribed_processed_pseudogene: 'transcribed processed pseudogene', transcribed_unprocessed_pseudogene: 'transcribed duplicated pseudogene', rRNA_pseudogene: 'ribosomal RNA pseudogene',
};
const CHR = [...Array(22)].map((_, i) => String(i + 1)).concat(['X', 'Y', 'MT']);
const MT = 24;

const TAU = Math.PI * 2;
// Gene bodies are drawn to scale along the strand: one world unit = 10 kb (mtDNA, a tiny ring: 100 bp), so one helical
// turn (PITCH) is 135 kb. Only the empty DNA between genes is shortened (log scale). Genes shorter than MIN_GENE (3.5 kb)
// are drawn at that length so they stay visible; genes overlapping on the same strand ride on rails outside the backbone.
const BP_PER_UNIT = 1e4, BP_PER_UNIT_MT = 100;
const MIN_GENE = 0.35, GENE_TAPER = 0.3;
const LANE_DR = 0.62, MAX_LANE = 4;
function gapUnits(bp) { return 0.5 + 1.25 * Math.log10(1 + Math.max(0, bp) / 2000); }
// Two ways to lay the strand out. WHOLE = false: genes close together, long DNA without a gene shortened. WHOLE = true: every base of the
// chromosome at the same 10 kb a unit, from its first to its last. Either way a stretch without a gene that the first way shortens
// (longer than about 18 kb) carries a plain grey band with its coordinates (GAPS).
let WHOLE = false;
const PITCH = 13.5;        // length of one helical turn
const R = 2.1;             // helix radius
const GROOVE = 2.3;        // angular offset of the second backbone (major/minor groove)
const BB_R = 0.24;         // backbone tube radius
const SLEEVE_R = 0.52;     // gene sleeve radius
const CHR_GAP = 125;       // empty space between chromosome molecules
const LEAD = 16;           // bare DNA before the first / after the last gene of a chromosome
const CHUNK = 100;
const AHEAD = 340, BEHIND = 70;
const RUNG_STEP = PITCH / 10.5;

// ───────────────────────── state ─────────────────────────
let G = [];                // [symbol, ensg, chrIdx, start, end, strand, group, biotype, description]
let vis = [], pos = null, gPos = null, anchors = null;
let GAPS = [], GAPT = null; // stretches without a gene, per chromosome; what is known inside them (gaps.json)
let gKey = null, gS0 = null, gS1 = null, gLane = null, chrMap = [], maxSpan = 1; // gene start (sort key), drawn span, rail
let chrStart = [], chrEnd = [], chrMaxBp = new Array(25).fill(0), chrCount = new Array(25).fill(0);
let mt = null, firstS = 0, lastS = 0;
let f = 0, fVel = 0, dist = 11.5, distT = 11.5;
const ALPHA0 = 0.55; // default side angle of the strand camera
// Strand view orbit: a rotation of the camera about the point it looks at, stored in the strand's own frame so it rides
// along as you travel. Drags turn it about the screen's vertical and horizontal axes, so the strand follows the pointer
// (drag left → the strand swings left) and the picture never rolls. rotA / rotB: release spin (rad/s) about those axes.
const orbitQ = new THREE.Quaternion(), orbitQT = new THREE.Quaternion(), upTmp = new THREE.Vector3(), baseDirL = new THREE.Vector3(0.64, 0.39, 0.66);
let rotA = 0, rotB = 0;
const ROT_MAX = 2; // rad/s cap on the release spin
const ORBIT_MAXZ = 0.93; // never line the camera up with the strand (within ~22° of its axis)
let tween = null, selected = -1, hovered = -1;
let started = false;
let lens = -1;
let viewOff = 0;

// ───────────────────────── geometry helpers ─────────────────────────
const UP = new THREE.Vector3(0, 1, 0);
const FA = new THREE.Vector3(), FN = new THREE.Vector3(), FB = new THREE.Vector3(), FT = new THREE.Vector3();
const _t1 = new THREE.Vector3(), _t2 = new THREE.Vector3();

// ── the folded strand ──
// Each chromosome's DNA follows a precomputed fold (fold.json, made offline by fold/fold_sim.py) inside its own territory:
// the strand wanders across the territory as it progresses, so other stretches of the same chromosome a few Mb away
// along the DNA lie alongside it. Same-type Hi-C subcompartments were pulled together and A/B pushed apart (Rao et al.
// 2014, GM12878, lifted to hg38); chrX is drawn as the inactive X (superdomains split at DXZ4, superloops to FIRRE,
// ICCE, XIST and x75; Darrow et al. 2016). Chromosomes are chained end to end with a gap, so another chromosome only
// comes into view at a chromosome's end. Fold samples are 10 units apart; between them a Catmull-Rom curve.
let FOLD = null, FOLD_META = null; const FOLDS = {};
// a fold for each layout: fold.json (genes close together) and fold_whole.json (everything to scale)
async function foldFor(whole) {
  const n = whole ? 'fold_whole.json' : 'fold.json'; if (!FOLDS[n]) { const q = await get(n); if (!q.ok) throw new Error(q.status); FOLDS[n] = readFold(await q.json()); } return FOLDS[n];
}
function readFold(o) {
  const FOLD = [];
  for (const k in o.chr) {
    const e = o.chr[k], bin = atob(e.p), u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const q = new Int16Array(u8.buffer), P = new Float32Array(q.length);
    for (let i = 0; i < q.length; i++) P[i] = q[i] / o.scale;
    const side = new Int8Array(e.n).fill(1); let i = 0;
    for (const [, run, sg] of (e.side || '').matchAll(/(\d+)([+-])/g)) { side.fill(sg === '+' ? 1 : -1, i, Math.min(e.n, i + +run)); i += +run; }
    FOLD[+k] = { P, n: e.n, L: e.L, d: e.L / (e.n - 1), lab: e.lab, bead: e.bead, side };
  }
  return [FOLD, { xi: o.xi, contacts: o.contacts }];
}
const _fe = new THREE.Vector3();
function foldTan(F, t, v) {
  const P = F.P, n = F.n; let u = THREE.MathUtils.clamp(t / F.d, 0, n - 1);
  let k = Math.floor(u); if (k > n - 2) k = n - 2; const x = u - k, x2 = x * x;
  const i0 = Math.max(0, k - 1) * 3, i1 = k * 3, i2 = (k + 1) * 3, i3 = Math.min(n - 1, k + 2) * 3;
  const a = -0.5 + 2 * x - 1.5 * x2, b = -5 * x + 4.5 * x2, c = 0.5 + 4 * x - 4.5 * x2, d = -x + 1.5 * x2;
  return v.set(a * P[i0] + b * P[i1] + c * P[i2] + d * P[i3], a * P[i0 + 1] + b * P[i1 + 1] + c * P[i2 + 1] + d * P[i3 + 1],
    a * P[i0 + 2] + b * P[i1 + 2] + c * P[i2 + 2] + d * P[i3 + 2]).normalize();
}
function foldAt(F, t, v) {
  const P = F.P, n = F.n, u = t / F.d;
  if (u <= 0) { foldTan(F, 0, _fe); return v.set(P[0], P[1], P[2]).addScaledVector(_fe, t); }
  if (u >= n - 1) { foldTan(F, F.L, _fe); const j = (n - 1) * 3; return v.set(P[j], P[j + 1], P[j + 2]).addScaledVector(_fe, t - F.L); }
  let k = Math.floor(u); if (k > n - 2) k = n - 2; const x = u - k, x2 = x * x, x3 = x2 * x;
  const i0 = Math.max(0, k - 1) * 3, i1 = k * 3, i2 = (k + 1) * 3, i3 = Math.min(n - 1, k + 2) * 3;
  const a = -0.5 * x3 + x2 - 0.5 * x, b = 1.5 * x3 - 2.5 * x2 + 1, c = -1.5 * x3 + 2 * x2 + 0.5 * x, d = 0.5 * x3 - 0.5 * x2;
  return v.set(a * P[i0] + b * P[i1] + c * P[i2] + d * P[i3], a * P[i0 + 1] + b * P[i1 + 1] + c * P[i2 + 1] + d * P[i3 + 1],
    a * P[i0 + 2] + b * P[i1 + 2] + c * P[i2 + 2] + d * P[i3 + 2]);
}
// chromosome territories chained end to end: each starts a gap's length past the previous one's far end, a little aside
let segs = [];
function buildSegs() {
  segs = []; const O = new THREE.Vector3(), E = new THREE.Vector3(); let k = 0;
  for (let c = 0; c < 25; c++) {
    if (isNaN(chrStart[c])) continue;
    const F = FOLD && FOLD[c] ? FOLD[c] : null, len = chrEnd[c] - chrStart[c];
    segs.push({ c, a: chrStart[c], b: chrEnd[c], O: O.clone(), F, k: F ? F.L / Math.max(1e-6, len) : 1 });
    if (F) { const j = (F.n - 1) * 3; E.set(F.P[j], F.P[j + 1], F.P[j + 2]); } else E.set(0, 0, -len);
    O.add(E).add(_fe.set(26 * Math.sin(k * 2.3 + 0.5), 14 * Math.cos(k * 1.9 + 0.3), -(CHR_GAP - 12)));
    k++;
  }
}
function segFind(s) {
  let lo = 0, hi = segs.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (segs[m].a <= s) lo = m; else hi = m - 1; }
  return lo;
}
function segPoint(sg, s, v) { return sg.F ? foldAt(sg.F, (s - sg.a) * sg.k, v).add(sg.O) : v.set(0, 0, -(s - sg.a)).add(sg.O); }
function segTan(sg, s, v) { return sg.F ? foldTan(sg.F, (s - sg.a) * sg.k, v) : v.set(0, 0, -1); }
const _h0 = new THREE.Vector3(), _h1 = new THREE.Vector3(), _h2 = new THREE.Vector3(), _h3 = new THREE.Vector3(), _h4 = new THREE.Vector3();
function axisAt(s, v) {
  if (!segs.length) return v.set(0, 0, -s);
  const i = segFind(s), sg = segs[i];
  if (mt && sg.c === MT && s >= mt.s0) {
    const u = (s - mt.s0) / mt.r;
    return v.copy(mt.C).addScaledVector(mt.side, -mt.r * Math.cos(u)).addScaledVector(mt.T0, mt.r * Math.sin(u));
  }
  if (s <= sg.b || i === segs.length - 1) return segPoint(sg, s, v);
  // the gap between two chromosomes: a smooth curve from one's end to the next one's start
  const n = segs[i + 1], L = n.a - sg.b, u = (s - sg.b) / L, u2 = u * u, u3 = u2 * u;
  segPoint(sg, sg.b, _h0); segPoint(n, n.a, _h1);
  segTan(sg, sg.b, _h2).multiplyScalar(L); segTan(n, n.a, _h3).multiplyScalar(L);
  return v.copy(_h0).multiplyScalar(2 * u3 - 3 * u2 + 1).addScaledVector(_h2, u3 - 2 * u2 + u)
    .addScaledVector(_h1, -2 * u3 + 3 * u2).addScaledVector(_h3, u3 - u2);
}
function tangentAt(s, v) {
  if (!segs.length) return v.set(0, 0, -1);
  const i = segFind(s), sg = segs[i];
  if (mt && sg.c === MT && s >= mt.s0) { const u = (s - mt.s0) / mt.r; return v.copy(mt.side).multiplyScalar(Math.sin(u)).addScaledVector(mt.T0, Math.cos(u)).normalize(); }
  if (s <= sg.b || i === segs.length - 1) return segTan(sg, s, v);
  axisAt(s + 0.05, _h4); axisAt(s - 0.05, v); return v.subVectors(_h4, v).normalize();
}
function frameAt(s) {
  axisAt(s, FA); tangentAt(s, FT);
  FN.crossVectors(FT, UP).normalize();
  FB.crossVectors(FN, FT);
}
function bbPoint(k, s, out) {
  frameAt(s);
  const th = TAU * s / PITCH + k * GROOVE;
  return out.copy(FA).addScaledVector(FN, R * Math.cos(th)).addScaledVector(FB, R * Math.sin(th));
}

class Buf { constructor() { this.p = []; this.n = []; this.c = []; this.i = []; } }
const _a = new THREE.Vector3(), _p = new THREE.Vector3(), _q = new THREE.Vector3(), _tt = new THREE.Vector3(),
  _r = new THREE.Vector3(), _b = new THREE.Vector3(), _n = new THREE.Vector3();

function tube(buf, k, a, b, step, M, radiusFn, col, lane = 0) {
  const n = Math.max(2, Math.ceil((b - a) / step)), ds = (b - a) / n;
  const P = new Float32Array((n + 3) * 3), A = new Float32Array((n + 1) * 3);
  for (let j = -1; j <= n + 1; j++) {
    bbPoint(k, a + ds * j, _p);
    if (lane) _p.sub(FA).multiplyScalar(1 + lane * LANE_DR / R).add(FA); // an outer rail for overlapping genes
    const o = (j + 1) * 3; P[o] = _p.x; P[o + 1] = _p.y; P[o + 2] = _p.z;
    if (j >= 0 && j <= n) { A[j * 3] = FA.x; A[j * 3 + 1] = FA.y; A[j * 3 + 2] = FA.z; }
  }
  const base = buf.p.length / 3, i0 = buf.i.length;
  const cs = new Float32Array(M + 1), sn = new Float32Array(M + 1);
  for (let m = 0; m <= M; m++) { cs[m] = Math.cos(m / M * TAU); sn[m] = Math.sin(m / M * TAU); }
  const bp = buf.p, bn = buf.n, bc = buf.c;
  for (let j = 0; j <= n; j++) {
    const o = (j + 1) * 3;
    _tt.set(P[o + 3] - P[o - 3], P[o + 4] - P[o - 2], P[o + 5] - P[o - 1]).normalize();
    _p.set(P[o], P[o + 1], P[o + 2]);
    _r.set(_p.x - A[j * 3], _p.y - A[j * 3 + 1], _p.z - A[j * 3 + 2]);
    _r.addScaledVector(_tt, -_r.dot(_tt)).normalize();
    _b.crossVectors(_tt, _r);
    const rad = radiusFn(j / n), cc = typeof col === 'function' ? col(j / n) : col;
    for (let m = 0; m <= M; m++) {
      const nx = _r.x * cs[m] + _b.x * sn[m], ny = _r.y * cs[m] + _b.y * sn[m], nz = _r.z * cs[m] + _b.z * sn[m];
      bp.push(_p.x + nx * rad, _p.y + ny * rad, _p.z + nz * rad);
      bn.push(nx, ny, nz);
      bc.push(cc[0], cc[1], cc[2]);
    }
  }
  const bi = buf.i;
  for (let j = 0; j < n; j++) for (let m = 0; m < M; m++) {
    const A0 = base + j * (M + 1) + m, B0 = A0 + M + 1;
    bi.push(A0, A0 + 1, B0, B0, A0 + 1, B0 + 1);
  }
  return { v0: base, vn: (n + 1) * (M + 1), f0: i0 / 3, fn: (bi.length - i0) / 3 };
}
function toGeo(buf) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(buf.p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(buf.n, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(buf.c, 3));
  g.setIndex(buf.i);
  return g;
}

// ───────────────────────── renderer / scene ─────────────────────────
const canvasHost = document.getElementById('scene');
const renderer = (() => {
  try { return new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' }); } catch (e) { // without WebGL there is nothing to draw: say so instead of loading for ever
    const m = document.getElementById('loadmsg'); m.textContent = 'This page draws in 3D and needs WebGL, which this browser doesn’t offer. Turn on graphics (hardware) acceleration in its settings, or try another browser.'; m.style.cssText = 'max-width:min(420px,86vw);text-align:center;line-height:1.6;color:#dbe9fb'; document.querySelector('#loading .track').style.display = 'none'; const i = document.getElementById('intro'); if (i) i.classList.add('gone'); throw e;
  }
})();
const quality = new Quality((q) => { renderer.setPixelRatio(quality.ratio()); glow.setSize(innerWidth, innerHeight); document.body.classList.toggle('lite', q.lite); if (window.__bokeh && window.__bokeh.uniforms.uPR) window.__bokeh.uniforms.uPR.value = renderer.getPixelRatio(); });
document.body.classList.toggle('lite', quality.step.lite); renderer.setPixelRatio(quality.ratio());
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.localClippingEnabled = true; // the chromosome cut-away at level 2
canvasHost.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const BG = new THREE.Color('#03142a');
scene.background = BG;
scene.fog = new THREE.FogExp2(BG, 0.0105);
const camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.1, 700);
scene.add(camera);
scene.add(new THREE.HemisphereLight('#9fd6ff', '#061a33', 1.1));
const key = new THREE.DirectionalLight('#ffffff', 1.5); key.position.set(6, 9, 4); camera.add(key);
const rim = new THREE.DirectionalLight('#4aa8ff', 1.4); rim.position.set(-8, -3, -10); camera.add(rim);
camera.add(key.target, rim.target); // both lamps move with the camera; aimed at the world's origin, their direction changed from place to place and some stretches were overexposed

const glow = new Glow(renderer, { strength: 0.8, radius: 0.55, threshold: 0.62 });

// materials
const backboneMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.25, emissive: '#06213f', emissiveIntensity: 1 });
const sleeveMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.05, transparent: true, opacity: 0.93 });
sleeveMat.onBeforeCompile = (sh) => {
  sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>',
    '#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor.rgb * mix(0.22, 0.75, smoothstep(12.0, 70.0, length(vViewPosition)));');
};
const rungMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5, metalness: 0.1 });
const nodeMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.35, metalness: 0.2 });
const ringMat = new THREE.MeshBasicMaterial({ color: '#bfe8ff', transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
const haloMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.BackSide });
const cylGeo = new THREE.CylinderGeometry(0.1, 0.1, 1, 8, 1, true), cylFar = new THREE.CylinderGeometry(0.1, 0.1, 1, 4, 1, true);
const lolliStalkGeo = new THREE.CylinderGeometry(0.045, 0.045, 1, 6, 1, true), lolliBallGeo = new THREE.SphereGeometry(0.28, 14, 10);
const lolliStalkMat = new THREE.MeshBasicMaterial({ color: '#dfe9f7', transparent: true, opacity: 0.55 }), lolliBallMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
const LOLLI_UP = new THREE.Color('#ffcf5a'), LOLLI_DN = new THREE.Color('#7dfcd6');
const sphGeo = new THREE.SphereGeometry(1, 14, 10), sphMid = new THREE.SphereGeometry(1, 8, 6), sphFar = new THREE.SphereGeometry(1, 6, 4);
const SHARED = new Set([cylGeo, cylFar, sphGeo, sphMid, sphFar]);
const ringGeo = new THREE.TorusGeometry(R + 0.7, 0.07, 8, 80);

const BASECOL = ['#2f7fd8', '#7cc4ff', '#1d5aa8', '#a8dcff'].map((h) => new THREE.Color(h));
const OVBASE = [new THREE.Color('#4d6078'), new THREE.Color('#3f5067')];
const BBCOL = [new THREE.Color('#3d84c8'), new THREE.Color('#3576b8')];
const groupLin = {};
for (const k in GROUPS) { const c = new THREE.Color(GROUPS[k].color); groupLin[k] = [c.r, c.g, c.b]; }

// ───────────────────────── background bokeh ─────────────────────────
(function makeBokeh() {
  const n = 1400, box = 320;
  const p = new Float32Array(n * 3), sz = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    p[i * 3] = (Math.random() - 0.5) * box; p[i * 3 + 1] = (Math.random() - 0.5) * box; p[i * 3 + 2] = (Math.random() - 0.5) * box;
    sz[i] = Math.random() < 0.12 ? 60 + Math.random() * 120 : 8 + Math.random() * 30;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('aSize', new THREE.BufferAttribute(sz, 1));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uCam: { value: new THREE.Vector3() }, uBox: { value: box }, uPR: { value: renderer.getPixelRatio() } },
    vertexShader: `uniform vec3 uCam; uniform float uBox; uniform float uPR; attribute float aSize; varying float vA;
      void main(){ vec3 q = mod(position - uCam + uBox*0.5, uBox) - uBox*0.5 + uCam;
        vec4 mv = modelViewMatrix * vec4(q,1.0); gl_Position = projectionMatrix * mv;
        float d = -mv.z; gl_PointSize = aSize * uPR * 9.0 / max(d, 1.0);
        vA = smoothstep(170.0, 30.0, d) * smoothstep(3.0, 14.0, d); }`,
    fragmentShader: `varying float vA; void main(){ float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.05, d); gl_FragColor = vec4(0.35, 0.65, 1.0, a * vA * 0.22); }`,
  });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = -1;
  scene.add(pts);
  window.__bokeh = m;
})();

// ───────────────────────── layout ─────────────────────────
// Positions along the strand come from all genes, whatever the filters show: hiding a group leaves its genes' DNA in
// place (bare), so the strand — and its fold — never changes shape.
let laidOut = false;
let ov = null; // the patient overlay (overlay.js): a DEG table held in this tab only
function layout() {
  vis = [];
  for (let i = 0; i < G.length; i++) if (isVis(i)) vis.push(i);
  pos = new Float64Array(vis.length);
  anchors = new Float32Array(vis.length * 3).fill(NaN);
  if (!laidOut) layoutAll();
  for (let j = 0; j < vis.length; j++) pos[j] = gKey[vis[j]];
}
function layoutAll() {
  laidOut = true;
  gPos = new Float64Array(G.length).fill(NaN); gKey = new Float64Array(G.length).fill(NaN);
  gS0 = new Float64Array(G.length).fill(NaN); gS1 = new Float64Array(G.length).fill(NaN); gLane = new Uint8Array(G.length);
  chrStart = new Array(25).fill(NaN); chrEnd = new Array(25).fill(NaN); chrMap = new Array(25).fill(null); maxSpan = 1;
  let s = 0, prevChr = -1;
  for (let k = 0; k < G.length;) {
    const c = G[k][2]; let k1 = k + 1; while (k1 < G.length && G[k1][2] === c) k1++;
    if (prevChr >= 0) s = chrEnd[prevChr] + CHR_GAP;
    chrStart[c] = s;
    // genomic position → strand position: linear inside stretches covered by genes, shortened across the gaps between them (or linear throughout)
    const u = c === MT ? BP_PER_UNIT_MT : BP_PER_UNIT, B = [], S = [], U = [], len = c === MT || !CHROMS ? 0 : CHROMS[c].len;
    let b0 = G[k][3], b1 = G[k][4];
    for (let j = k + 1; j < k1; j++) { const g = G[j]; if (g[3] <= b1) { b1 = Math.max(b1, g[4]); continue; } U.push([b0, b1]); b0 = g[3]; b1 = g[4]; }
    U.push([b0, b1]);
    if (WHOLE && len) { B.push(1, len); S.push(s, s + (len - 1) / u); s += (len - 1) / u; }
    else {
      if (len) { B.push(1); S.push(s); } s += LEAD;
      U.forEach(([a, b], i) => { if (i) s += c === MT ? (a - U[i - 1][1]) / u : gapUnits(a - U[i - 1][1]); B.push(a); S.push(s); s += (b - a) / u; B.push(b); S.push(s); });
      s += LEAD; if (len) { B.push(len); S.push(s); }
    }
    chrMap[c] = { bp: Float64Array.from(B), s: Float64Array.from(S), u }; chrEnd[c] = s;
    GAPS[c] = []; if (len) for (let i = 0; i <= U.length; i++) { // k: its number along the chromosome (gaps.json)
      const a = i ? U[i - 1][1] + 1 : 1, b = i < U.length ? U[i][0] - 1 : len, n = b - a + 1; if (n / u > (i && i < U.length ? gapUnits(n) : LEAD)) GAPS[c].push({ c, k: i, a, b, s0: bpToS(c, a), s1: bpToS(c, b) });
    }
    // each gene from its real start to its real end; same-strand overlaps go to the first free rail
    const laneEnd = [new Array(MAX_LANE + 1).fill(-Infinity), new Array(MAX_LANE + 1).fill(-Infinity)];
    for (let gi = k; gi < k1; gi++) {
      const g = G[gi];
      let a = bpToS(c, g[3]), b = bpToS(c, g[4]);
      gKey[gi] = a;
      if (b - a < MIN_GENE) { const m = (a + b) / 2; a = m - MIN_GENE / 2; b = m + MIN_GENE / 2; }
      gS0[gi] = a; gS1[gi] = b; gPos[gi] = a + Math.min((b - a) / 2, 4); maxSpan = Math.max(maxSpan, b - a);
      const L = laneEnd[strandK(gi)]; let lane = -1;
      for (let l = 0; l <= MAX_LANE; l++) if (L[l] + 0.06 <= a) { lane = l; break; }
      if (lane < 0) { lane = 0; for (let l = 1; l <= MAX_LANE; l++) if (L[l] < L[lane]) lane = l; }
      L[lane] = Math.max(L[lane], b); gLane[gi] = lane;
    }
    prevChr = c; k = k1;
  }
  firstS = chrStart[G[0][2]];
  lastS = prevChr >= 0 ? chrEnd[prevChr] : 0;
  mt = null; buildSegs();
  if (!isNaN(chrStart[MT])) {
    const s0 = chrStart[MT], L = chrEnd[MT] - s0, r = L / TAU;
    const P0 = segs.find((x) => x.c === MT).O.clone(), T0 = new THREE.Vector3(0, 0, -1);
    const side = new THREE.Vector3().crossVectors(T0, UP).normalize();
    mt = { s0, r, T0, side, C: P0.clone().addScaledVector(side, r) };
  }
  buildChunkInfo();
}
function isVis(gi) { return gi >= 0 && GROUPS[G[gi][6]].on && viewShows(gi) && (!ov || ov.shows(gi)); }
function viewAllow(gi) { let ch = false; if (VIEW.lab && !inLab(gi)) { VIEW.lab = false; ch = true; } if (!VIEW.anon && noName(gi)) { VIEW.anon = true; ch = true; } return ch; } // a gene asked for by name is shown whatever the filters say
// make sure a gene is drawn: switch its type back on, or drop the overlay's "only these genes" filter, if that hides it
function ensureVis(gi) { if (gi < 0 || isVis(gi)) return; GROUPS[G[gi][6]].on = true; viewAllow(gi); if (ov && !ov.shows(gi)) { ov.only = false; ov.render(); } syncFilters(); relayout(gi); }
function lowerBound(arr, x) { let lo = 0, hi = arr.length; while (lo < hi) { const m = (lo + hi) >> 1; if (arr[m] < x) lo = m + 1; else hi = m; } return lo; }
function nearestVisIndex(s) {
  const k = lowerBound(pos, s);
  if (k <= 0) return 0; if (k >= pos.length) return pos.length - 1;
  return (s - pos[k - 1] < pos[k] - s) ? k - 1 : k;
}
function visIndexOf(gi) { if (!isVis(gi)) return -1; const s = gKey[gi]; let k = lowerBound(pos, s); while (k < vis.length && vis[k] !== gi) k++; return k < vis.length ? k : -1; }
// strand position ↔ genomic position on chromosome c (piecewise linear through the layout's breakpoints)
function bpToS(c, bp) {
  const M = chrMap[c]; if (!M) return NaN; const B = M.bp, S = M.s, n = B.length;
  if (bp <= B[0]) return S[0] - (B[0] - bp) / M.u; if (bp >= B[n - 1]) return S[n - 1] + (bp - B[n - 1]) / M.u;
  let lo = 0, hi = n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (B[m] <= bp) lo = m; else hi = m; }
  return S[lo] + (bp - B[lo]) / Math.max(1, B[hi] - B[lo]) * (S[hi] - S[lo]);
}
function sToBp(c, s) {
  const M = chrMap[c]; if (!M) return NaN; const B = M.bp, S = M.s, n = S.length;
  if (s <= S[0]) return B[0] - (S[0] - s) * M.u; if (s >= S[n - 1]) return B[n - 1] + (s - S[n - 1]) * M.u;
  let lo = 0, hi = n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S[m] <= s) lo = m; else hi = m; }
  return B[lo] + (s - S[lo]) / Math.max(1e-9, S[hi] - S[lo]) * (B[hi] - B[lo]);
}
// the shortest gene covering strand position s (else the nearest gene)
function geneAtS(s) {
  let best = -1, bw = Infinity;
  for (let k = lowerBound(pos, s - maxSpan - 1), hi = lowerBound(pos, s + MIN_GENE); k < hi; k++) {
    const gi = vis[k], w = gS1[gi] - gS0[gi]; if (gS0[gi] <= s && gS1[gi] >= s && w < bw) { best = gi; bw = w; }
  }
  return best >= 0 ? best : vis.length ? vis[nearestVisIndex(s)] : -1;
}
// the stretch without a gene at strand position s, or null; and all that touch s0 … s1
function gapsIn(c, s0, s1) { const L = GAPS[c] || []; let a = 0, b = L.length; while (a < b) { const m = (a + b) >> 1; if (L[m].s1 < s0) a = m + 1; else b = m; } const out = []; for (; a < L.length && L[a].s0 <= s1; a++) out.push(L[a]); return out; }
function gapAt(s, c = chrAtS(s)) { return c >= 0 ? gapsIn(c, s, s)[0] || null : null; }
function chrAtS(s) { for (let c = 0; c < 25; c++) if (s >= chrStart[c] - CHR_GAP * 0.5 && s <= chrEnd[c] + CHR_GAP * 0.5) return c; return -1; }
function strandK(gi) { return G[gi][5] === 1 ? 0 : 1; }
function anchorOf(k, out) {
  if (isNaN(anchors[k * 3])) {
    const gi = vis[k], s = gPos[gi];
    bbPoint(strandK(gi), s, out); axisAt(s, _a);
    out.sub(_a).multiplyScalar(1.6 + gLane[gi] * LANE_DR / R).add(_a);
    anchors[k * 3] = out.x; anchors[k * 3 + 1] = out.y; anchors[k * 3 + 2] = out.z;
  }
  return out.set(anchors[k * 3], anchors[k * 3 + 1], anchors[k * 3 + 2]);
}

// ───────────────────────── chunks ─────────────────────────
const chunks = new Map();
let pickMeshes = [];

// ── stretches without a gene ── drawn as a plain, see-through band around bare grey DNA; striped where hg38 doesn't know most of the letters
const GAPCOL = [0.075, 0.105, 0.15], BAND_R = R + 0.62;
const gapMix = (L, s) => { for (const q of L) if (s >= q.s0 && s <= q.s1) return Math.min(1, Math.min(s - q.s0, q.s1 - s) / 0.35); return 0; };
const unread = (q) => { const t = GAPT && GAPT.chr[q.c]; return t ? t[q.k * 3] * 1000 / (q.b - q.a + 1) : 0; }; // share of its letters that hg38 lacks
const bandMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide,
  vertexShader: 'attribute vec4 aB; varying vec4 vB; varying vec3 vN; varying vec3 vV; void main(){ vB = aB; vec4 mv = modelViewMatrix*vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = -mv.xyz; gl_Position = projectionMatrix*mv; }',
  fragmentShader: `varying vec4 vB; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2), e = smoothstep(0.13, 0.03, vB.y), st = vB.w * step(0.5, fract(vB.x * 0.42 + vB.z * 2.0));
    float a = (0.055 + 0.26 * f + 0.10 * st + 0.34 * e) * smoothstep(240.0, 60.0, length(vV)); vec3 c = mix(vec3(0.30, 0.38, 0.50), vec3(0.52, 0.62, 0.76), e); gl_FragColor = vec4(c, a); }` });
function bandMesh(L) { // aB: strand position, distance to the band's nearer end, place around it (0–1), 1 = letters unknown
  const M = 24, P = [], N = [], A = [], I = [];
  for (const [q, a, b] of L) {
    const n = Math.max(2, Math.ceil((b - a) / 0.6)), i0 = P.length / 3, un = unread(q) > 0.5 ? 1 : 0;
    for (let i = 0; i <= n; i++) { const s = a + (b - a) * i / n; frameAt(s); const d = Math.min(s - q.s0, q.s1 - s);
      for (let j = 0; j <= M; j++) { const th = j / M * TAU, cx = Math.cos(th), sy = Math.sin(th), nx = FN.x * cx + FB.x * sy, ny = FN.y * cx + FB.y * sy, nz = FN.z * cx + FB.z * sy; P.push(FA.x + nx * BAND_R, FA.y + ny * BAND_R, FA.z + nz * BAND_R); N.push(nx, ny, nz); A.push(s, d, j / M, un); } }
    for (let i = 0; i < n; i++) for (let j = 0; j < M; j++) { const x = i0 + i * (M + 1) + j, y = x + M + 1; I.push(x, y, x + 1, x + 1, y, y + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aB', new THREE.Float32BufferAttribute(A, 4)); g.setIndex(I);
  const m = new THREE.Mesh(g, bandMat); m.renderOrder = 2; return m;
}

function hash(i) { let x = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); return ((x ^ (x >>> 16)) >>> 0) / 4294967296; }

function buildChunk(ci) {
  const __t0 = performance.now();
  const s0 = ci * CHUNK, s1 = s0 + CHUNK, grey = !!(ov && ov.on); // with the overlay on, the DNA itself steps back so the changed genes stand out
  const group = new THREE.Group();
  const bb = new Buf();
  const rungs = [], rgap = [], bands = [];
  const caps = [];
  for (let c = 0; c < 25; c++) {
    if (isNaN(chrStart[c])) continue;
    const a = Math.max(s0, chrStart[c]), b = Math.min(s1, chrEnd[c]);
    if (b - a < 0.01) continue;
    const gp = gapsIn(c, a, b);
    for (let k = 0; k < 2; k++) {
      const col = grey ? [0.055 - k * 0.01, 0.085 - k * 0.012, 0.13 - k * 0.016] : [BBCOL[k].r, BBCOL[k].g, BBCOL[k].b];
      tube(bb, k, a, b, 0.2, 9, () => BB_R, gp.length ? (u) => { const m = gapMix(gp, a + u * (b - a)); return m ? col.map((v, i) => v + (GAPCOL[i] * (k ? 0.85 : 1) - v) * m) : col; } : col);
    }
    for (let s = Math.ceil(a / RUNG_STEP) * RUNG_STEP; s < b; s += RUNG_STEP) { rungs.push(s); rgap.push(gp.length ? gapMix(gp, s) > 0.5 : false); }
    if (gp.length) bands.push(...gp.map((q) => [q, Math.max(a, q.s0), Math.min(b, q.s1)]));
    if (c !== MT) {
      if (chrStart[c] >= s0 && chrStart[c] < s1) caps.push(chrStart[c]);
      if (chrEnd[c] >= s0 && chrEnd[c] < s1) caps.push(chrEnd[c]);
    }
  }
  let bbMesh = null;
  if (bb.p.length) { bbMesh = new THREE.Mesh(toGeo(bb), backboneMat); bbMesh.userData = { ci }; group.add(bbMesh); }

  // rungs: two coloured halves + nucleotide nodes
  if (rungs.length) {
    const halves = new THREE.InstancedMesh(cylGeo, rungMat, rungs.length * 2);
    const nodes = new THREE.InstancedMesh(sphGeo, nodeMat, rungs.length * 4 + caps.length * 2);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), ctr = new THREE.Vector3(), dir = new THREE.Vector3();
    const p0 = new THREE.Vector3(), p1 = new THREE.Vector3(), mid = new THREE.Vector3();
    let ni = 0;
    rungs.forEach((s, j) => {
      bbPoint(0, s, p0); bbPoint(1, s, p1);
      mid.addVectors(p0, p1).multiplyScalar(0.5);
      dir.subVectors(p1, p0); const L = dir.length(); dir.normalize();
      q.setFromUnitVectors(UP, dir);
      const t = Math.floor(hash(Math.round(s / RUNG_STEP)) * 4), pair = [t, t ^ 1];
      for (let h = 0; h < 2; h++) {
        ctr.copy(p0).addScaledVector(dir, L * (h === 0 ? 0.25 : 0.75));
        m4.compose(ctr, q, sc.set(1, L * 0.5, 1));
        halves.setMatrixAt(j * 2 + h, m4); halves.setColorAt(j * 2 + h, grey || rgap[j] ? OVBASE[h] : BASECOL[pair[h]]);
        ctr.copy(mid).addScaledVector(dir, h === 0 ? -0.2 : 0.2);
        m4.compose(ctr, q, sc.setScalar(0.19)); nodes.setMatrixAt(ni, m4); nodes.setColorAt(ni++, grey || rgap[j] ? OVBASE[h] : BASECOL[pair[h]]);
        ctr.copy(h === 0 ? p0 : p1);
        m4.compose(ctr, q, sc.setScalar(0.34)); nodes.setMatrixAt(ni, m4); nodes.setColorAt(ni++, grey || rgap[j] ? OVBASE[1] : BBCOL[h]);
      }
    });
    caps.forEach((s) => {
      for (let k = 0; k < 2; k++) { bbPoint(k, s, p0); m4.compose(p0, q.identity(), sc.setScalar(0.36)); nodes.setMatrixAt(ni, m4); nodes.setColorAt(ni++, BBCOL[k]); }
    });
    nodes.count = ni;
    group.add(halves, nodes); group.userData.lod = [halves, nodes];
  }
  caps.forEach((s) => {
    frameAt(s);
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.copy(FA); ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), FT);
    group.add(ring);
  });

  // stretches without a gene: a plain band
  const band = bands.length ? bandMesh(bands) : null; if (band) { band.userData = { ci }; group.add(band); }

  // gene sleeves
  const sb = new Buf();
  const lo = lowerBound(pos, s0 - maxSpan - 1), hi = lowerBound(pos, s1 + MIN_GENE);
  const ranges = new Map();
  const faceGene = [];
  for (let k = lo; k < hi; k++) {
    // the part of each gene that falls in this chunk, drawn to scale with rounded ends
    const gi = vis[k], a = gS0[gi], b = gS1[gi]; if (b <= s0 || a >= s1) continue;
    const pa = Math.max(a, s0), pb = Math.min(b, s1), lane = gLane[gi], T = Math.min(GENE_TAPER, (b - a) / 2);
    const col = baseCol(gi), sr = (inLens(gi) && !(ov && ov.on && !ov.sig[gi]) ? SLEEVE_R : SLEEVE_R * 0.72) * (lane ? 0.8 : 1), r0 = lane ? 0.08 : BB_R * 0.75;
    const r = tube(sb, strandK(gi), pa, pb, 0.09, 12, (u) => {
      const x = pa + u * (pb - pa), e = Math.min(x - a, b - x);
      return r0 + (sr - r0) * Math.pow(Math.sin(Math.PI / 2 * Math.min(1, e / T)), 0.5);
    }, col, lane);
    ranges.set(gi, r);
    for (let x = 0; x < r.fn; x++) faceGene.push(gi);
  }
  // epigenetic-clock CpG lollipops: gold = more methylation raises the age estimate, mint = less methylation does
  if (showMeth) {
    // each clock CpG at its real genomic position (from the chromosome's meth shard, loaded on first need)
    const lp = [];
    for (let k = lowerBound(pos, s0 - maxSpan - 20), kh = lowerBound(pos, s1 + 20); k < kh; k++) {
      const gi = vis[k]; if (!G[gi][11] || !inLens(gi)) continue;
      const c = G[gi][2], sh = methShard(c), me = sh && sh[gi - chrFirst[c]]; if (!me || !me.c) continue;
      for (const cp of me.c) { const s = bpToS(c, cp[1]); if (s >= s0 && s < s1) lp.push([s, strandK(gi), (cp[3].find((v) => v != null) || 0) > 0, gLane[gi]]); }
    }
    if (lp.length) {
      const stalks = new THREE.InstancedMesh(lolliStalkGeo, lolliStalkMat, lp.length), balls = new THREE.InstancedMesh(lolliBallGeo, lolliBallMat, lp.length);
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), b0 = new THREE.Vector3(), b1 = new THREE.Vector3(), rr = new THREE.Vector3(), aa = new THREE.Vector3();
      lp.forEach(([s, k, plus, lane], j) => {
        bbPoint(k, s, b0); axisAt(s, aa); rr.subVectors(b0, aa); b0.addScaledVector(rr, lane * LANE_DR / R); rr.normalize();
        b1.copy(b0).addScaledVector(rr, SLEEVE_R + 1.35); b0.addScaledVector(rr, SLEEVE_R * 0.7);
        q.setFromUnitVectors(UP, rr);
        m4.compose(b0.clone().lerp(b1, 0.5), q, sc.set(1, b0.distanceTo(b1), 1)); stalks.setMatrixAt(j, m4);
        m4.compose(b1, q, sc.setScalar(1)); balls.setMatrixAt(j, m4); balls.setColorAt(j, plus ? LOLLI_UP : LOLLI_DN);
      });
      group.add(stalks, balls);
    }
  }
  // histone-mark glow (chromatin states), when that layer is on
  if (showChrom) for (let c = 0; c < 25; c++) {
    if (isNaN(chrStart[c]) || c === MT) continue;
    const a = Math.max(s0, chrStart[c]), b = Math.min(s1, chrEnd[c]); if (b - a < 0.01) continue;
    const D = csShard(c); if (D && D.a.length) group.add(auraMesh(a, b, c, D));
  }
  let sleeve = null;
  if (sb.p.length) {
    sleeve = new THREE.Mesh(toGeo(sb), sleeveMat);
    sleeve.userData = { faceGene: Int32Array.from(faceGene), ranges, ci };
    group.add(sleeve);
  }
  scene.add(group);
  const chunk = { ci, group, sleeve, ranges, bb: bbMesh, band, ctr: axisAt(s0 + CHUNK / 2, new THREE.Vector3()), lod: 0 };
  chunk.half = Math.max(axisAt(s0, new THREE.Vector3()).distanceTo(chunk.ctr), axisAt(s1, new THREE.Vector3()).distanceTo(chunk.ctr));
  chunks.set(ci, chunk); setLod(chunk); if (showEl) layTiles(chunk);
  for (const gi of tourSet) if (ranges.has(gi) && gi !== selected) tint(gi, restTint(gi));
  if (selected >= 0 && ranges.has(selected)) tint(selected, selTint(selected, 1.75));
  if (hovered >= 0 && ranges.has(hovered) && hovered !== selected) tint(hovered, selTint(hovered, 1.6));
  refreshPick();
  (window.__ct || (window.__ct = [])).push(performance.now() - __t0);
}
// far parts of the strand are a few pixels across: their beads and rungs are drawn with fewer faces
const LOD = [[cylGeo, sphGeo], [cylFar, sphMid], [cylFar, sphFar]];
function setLod(ch) {
  const m = ch.group.userData.lod; if (!m) return; const d = ch.ctr.distanceTo(camera.position) - ch.half, n = d < 34 ? 0 : d < 105 ? 1 : 2;
  if (n !== ch.lod) { ch.lod = n; m[0].geometry = LOD[n][0]; m[1].geometry = LOD[n][1]; if (ch.tiles) tileLod(ch.tiles, n > 0); }
}
function disposeChunk(ch) {
  scene.remove(ch.group);
  ch.group.traverse((o) => { if (o.geometry && !SHARED.has(o.geometry) && o.geometry !== ringGeo && o.geometry !== lolliStalkGeo && o.geometry !== lolliBallGeo && !isTile(o.geometry)) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); });
  chunks.delete(ch.ci);
}
function disposeAll() { [...chunks.values()].forEach(disposeChunk); refreshPick(); }
function refreshPick() { pickMeshes = [...chunks.values()].filter((c) => c.sleeve).map((c) => c.sleeve); }
// Other stretches of the same chromosome that the fold brings near the camera are drawn too (never another
// chromosome: those only come into view across the gap at a chromosome's end).
let chunkC = null, chunkLo = 0;
function buildChunkInfo() {
  chunkLo = Math.floor(firstS / CHUNK); const n = Math.floor(lastS / CHUNK) - chunkLo + 1;
  chunkC = new Float32Array(n * 5);
  const v = new THREE.Vector3(), ctr = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const ci = chunkLo + i, s0 = ci * CHUNK, mid = s0 + CHUNK / 2;
    axisAt(mid, ctr); let r = 0;
    for (let x = s0; x <= s0 + CHUNK; x += 10) r = Math.max(r, axisAt(x, v).distanceTo(ctr));
    const c = chrAtS(mid), inside = c >= 0 && c !== MT && mid >= chrStart[c] && mid <= chrEnd[c];
    chunkC.set([ctr.x, ctr.y, ctr.z, r + 6, inside ? c : -1], i * 5);
  }
}
const NEAR_R = 175;
function nearChunks(need0, need1) {
  const c = chrAtS(f); if (c < 0 || c === MT || !chunkC) return [];
  const a = Math.floor(chrStart[c] / CHUNK), b = Math.floor(chrEnd[c] / CHUNK), P = camera.position, out = [];
  for (let ci = a; ci <= b; ci++) {
    if (ci >= need0 - 1 && ci <= need1 + 1) continue;
    const j = (ci - chunkLo) * 5; if (j < 0 || j >= chunkC.length || chunkC[j + 4] !== c) continue;
    const d = Math.hypot(chunkC[j] - P.x, chunkC[j + 1] - P.y, chunkC[j + 2] - P.z) - chunkC[j + 3];
    if (d < NEAR_R + (chunks.has(ci) ? 45 : 0)) out.push([d, ci]);
  }
  out.sort((x, y) => x[0] - y[0]); return out.slice(0, 14).map((x) => x[1]);
}
function sWindow() { return [Math.floor((f - BEHIND) / CHUNK), Math.floor((f + AHEAD) / CHUNK)]; }
function updateChunks() {
  const [need0, need1] = sWindow();
  const near = nearChunks(need0, need1), nearSet = new Set(near);
  for (const ch of [...chunks.values()]) if ((ch.ci < need0 - 1 || ch.ci > need1 + 1) && !nearSet.has(ch.ci)) disposeChunk(ch);
  // build the nearest missing chunk along the strand first, then the nearest neighbouring stretch; one per frame
  const order = [];
  for (let c = need0; c <= need1; c++) order.push(c);
  order.sort((a, b) => Math.abs((a + 0.5) * CHUNK - f) - Math.abs((b + 0.5) * CHUNK - f));
  for (const c of order.concat(near)) { if (!chunks.has(c) && c * CHUNK < lastS + CHUNK && (c + 1) * CHUNK > firstS - CHUNK) { buildChunk(c); return 1; } }
  return 0;
}
function inLens(gi) { return lens < 0 || ((G[gi][9] || 0) >> lens & 1) === 1; }
const DIM = 0.11;
function baseCol(gi) { const c = ov && ov.on ? ov.colour(gi) : groupLin[G[gi][6]]; return inLens(gi) ? c : [c[0] * DIM, c[1] * DIM, c[2] * DIM]; }
// highlight strength: full for short genes, gentler for long ones so a long selected gene doesn't flood the view
function selTint(gi, base) { return 1 + (base - 1) * THREE.MathUtils.clamp(10 / Math.max(0.1, gS1[gi] - gS0[gi]), 0.45, 1); }
function tint(gi, factor) { // a long gene can span several chunks
  const col = factor > 1 ? (ov && ov.on ? ov.colour(gi, true) : groupLin[G[gi][6]]) : baseCol(gi);
  for (const ch of chunks.values()) {
    const r = ch.sleeve && ch.ranges.get(gi); if (!r) continue;
    const attr = ch.sleeve.geometry.getAttribute('color');
    for (let v = r.v0; v < r.v0 + r.vn; v++) attr.setXYZ(v, col[0] * factor, col[1] * factor, col[2] * factor);
    attr.needsUpdate = true;
  }
}
// clock-CpG positions for the strand: meth shards are fetched on first need; chunks of that chromosome rebuild once it arrives
const methReady = new Map();
// Histone marks as chromatin states: Roadmap Epigenomics 15-state ChromHMM (5 core histone marks) for GM12878 (E116), the
// hg38 lift — the same cell line as the Hi-C fold. cstate/{c}.json (base64 of): varint n, then n × [gap from previous end][length] varints
// + state byte; quiescent stretches are left out. Drawn as a soft glow round the strand, coloured by state group.
const NUC_PROM = 'This DNA is wound on nucleosomes — 147 bp wrapped about 1.65 times round a core of eight histones (two each of H2A, H2B, H3 and H4), one every ~190 bp. At an active promoter about 150 bp around the start are free of them, so transcription factors and RNA polymerase can bind. The +1 nucleosome begins about 40 bp past the start, inside the gene, and the −1 nucleosome sits just before the gap. Further upstream the spacing holds but the positions blur. Drawn from genome-wide averages in human T cells and granulocytes (Schones et al. 2008; Valouev et al. 2011), not measured for this gene. Silent promoters show neither the gap nor the regular rows.';
const NUC_TERM = 'Past the gene’s end the DNA is wound on nucleosomes too — 147 bp wrapped about 1.65 times round a core of eight histones, one every ~190 bp. Their exact positions here vary more from cell to cell, so they are drawn at typical spacing only, not measured for this gene.';
const CS_GROUPS = [
  { n: 'Active promoter', m: 'H3K4me3', c: '#3ddc84' }, { n: 'Transcribed', m: 'H3K36me3', c: '#2fd3c0' },
  { n: 'Enhancer', m: 'H3K4me1 · H3K27ac', c: '#ffb547' }, { n: 'Heterochromatin · ZNF repeats', m: 'H3K9me3', c: '#8193c4' },
  { n: 'Bivalent (poised)', m: 'H3K4me3 + H3K27me3', c: '#ff7fb8' }, { n: 'Polycomb-repressed', m: 'H3K27me3', c: '#b08bff' }];
const CS_OF = [[0, 1], [0, 0.8], [1, 0.75], [1, 0.8], [1, 0.42], [2, 1], [2, 0.9], [3, 0.8], [3, 0.75], [4, 0.95], [4, 0.8], [4, 0.85], [5, 0.95], [5, 0.5]];
const CS_RGB = CS_GROUPS.map((g) => new THREE.Color(g.c));
let showChrom = false; const csReady = new Map();
function csShard(c) {
  if (csReady.has(c)) return csReady.get(c);
  csReady.set(c, null);
  loadJSON(`cstate/${c}.json`).then((j) => {
    let o = { a: new Int32Array(0), b: new Int32Array(0), s: new Uint8Array(0) };
    if (j && j.b64) {
      const bin = atob(j.b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); let p = 0; const vi = () => { let n = 0, m = 1, x; do { x = u[p++]; n += (x & 127) * m; m *= 128; } while (x & 128); return n; };
      const n = vi(), a = new Int32Array(n), b = new Int32Array(n), st = new Uint8Array(n); let end = 0;
      for (let i = 0; i < n; i++) { a[i] = end + vi(); b[i] = a[i] + vi(); st[i] = u[p++]; end = b[i]; }
      o = { a, b, s: st };
    }
    csReady.set(c, o);
    if (showChrom) { for (const ch of [...chunks.values()]) if (ch.ci * CHUNK < chrEnd[c] && (ch.ci + 1) * CHUNK > chrStart[c]) disposeChunk(ch); refreshPick(); }
  });
  return null;
}
// ENCODE's regulatory elements (elements.js) as stripes in the wide groove, a lane for each type
let showEl = false; const elOff = new Set(), EL_MID = (GROOVE + TAU) / 2;
const grooveAt = (x, off, p, along, out) => { frameAt(x); const th = TAU * x / PITCH + EL_MID + off, c = Math.cos(th), s = Math.sin(th), w = TAU / PITCH * R; out.copy(FN).multiplyScalar(c).addScaledVector(FB, s); along.copy(FT).addScaledVector(FN, -s * w).addScaledVector(FB, c * w).normalize(); p.copy(FA).addScaledVector(out, R); };
async function layTiles(ch) {
  const s0 = ch.ci * CHUNK, s1 = s0 + CHUNK, tok = ch.tok = {}; try {
    const L = [], B = []; for (let c = 0; c < 24; c++) {
      if (isNaN(chrStart[c])) continue; const a = Math.max(s0, chrStart[c]), b = Math.min(s1, chrEnd[c]); if (b - a < 0.01) continue; const lo = Math.max(1, Math.floor(sToBp(c, a))), hi = Math.min(CHROMS ? CHROMS[c].len : 3e8, Math.ceil(sToBp(c, b)));
      B.push([a, b]); const F = await elFiles(c, lo, hi); if (ch.tok !== tok) return; within(F, lo, hi, (f, i) => { const k = f.kind[i], out = elOff.has(k & 7); if (out && (k < 8 || elOff.has(8))) return; const e = elem(f, i); e.c = c; const x = bpToS(c, (e.s + e.e) / 2); if (x >= s0 && x < s1) L.push({ e, x, w: bpToS(c, e.e + 1) - bpToS(c, e.s), only: out ? 8 : elOff.has(8) ? 0 : -1 }); });
    }
    if (ch.tok !== tok || chunks.get(ch.ci) !== ch || !showEl) return; dropTiles(ch); if (B.length) { ch.bed = bed(B, grooveAt); ch.group.add(ch.bed); } if (!L.length) return; ch.tiles = tiles(L, grooveAt); tileLod(ch.tiles, ch.lod > 0); ch.group.add(ch.tiles);
  } catch (e) { console.warn(e); if (showEl && !layTiles.said) { layTiles.said = true; say('The regulatory elements could not be loaded. Check your connection'); } }
}
function dropTiles(ch) { if (ch.bed) { ch.group.remove(ch.bed); ch.bed.geometry.dispose(); ch.bed = null; } if (ch.tiles) { ch.group.remove(ch.tiles); ch.tiles.dispose(); ch.tiles = null; } }
function tilesAll() { for (const ch of chunks.values()) { ch.tok = null; if (showEl) layTiles(ch); else dropTiles(ch); } hoverTile = null; }
function setEl(on) { showEl = on; layTiles.said = false; const t = document.getElementById('eltog'), l = document.getElementById('elleg'); if (t) { t.checked = on; l.hidden = !on; } tilesAll(); }
// the stripe under the pointer, if nothing lies in front of it
let hoverTile = null; const _tp = new THREE.Vector3();
function tileAt(x, y, front = Infinity) {
  if (!showEl) return null; camera.updateMatrixWorld(); let best = null, bd = 1e9; const C = camera.position, W = innerWidth, H = innerHeight;
  for (const ch of chunks.values()) { if (!ch.tiles || ch.lod > 1) continue; const { P, E } = ch.tiles.userData; for (let i = 0; i < E.length; i++) {
    const o = i * 6, dx = C.x - P[o], dy = C.y - P[o + 1], dz = C.z - P[o + 2], d = Math.hypot(dx, dy, dz); if (d > 75 || d > front + 0.4 || (dx * P[o + 3] + dy * P[o + 4] + dz * P[o + 5]) / d < 0.08) continue;
    _tp.set(P[o], P[o + 1], P[o + 2]).project(camera); if (_tp.z > 1) continue; const q = Math.hypot((_tp.x * 0.5 + 0.5) * W - x, (-_tp.y * 0.5 + 0.5) * H - y); if (q > Math.max(6, Math.min(16, 170 / d))) continue; const k = q + d * 0.8; if (k < bd) { bd = k; best = E[i]; } } }
  return best;
}
function overStrand(x, y) {
  const p = pickAll(x, y), e = tileAt(x, y, p ? p.d : Infinity), tip = document.getElementById('tip'); if (e) { if (hoverTile !== e) { setHover(-1); nucLens.hide(); hoverTile = e; tip.innerHTML = elTip(e, 'click to see what is known there'); } tip.style.display = 'block'; renderer.domElement.style.cursor = 'pointer'; return; }
  if (hoverTile) { hoverTile = null; tip.style.display = 'none'; renderer.domElement.style.cursor = 'grab'; } setHover(p ? p.gi : -1, p);
}
// colour of the strand stretch [bp0, bp1): the states in it blended by how much of it they cover (quiescent = no glow)
function csColor(D, bp0, bp1, out) {
  out.setRGB(0, 0, 0); if (!D || bp1 <= bp0) return out;
  let lo = 0, hi = D.b.length; while (lo < hi) { const m = (lo + hi) >> 1; if (D.b[m] <= bp0) lo = m + 1; else hi = m; }
  const span = bp1 - bp0;
  for (let i = lo, k = 0; i < D.a.length && D.a[i] < bp1 && k < 600; i++, k++) {
    const ov = Math.min(bp1, D.b[i]) - Math.max(bp0, D.a[i]); if (ov <= 0) continue;
    const [g, w] = CS_OF[D.s[i]] || [-1, 0]; if (g < 0) continue; const f = ov / span * w;
    out.r += CS_RGB[g].r * f; out.g += CS_RGB[g].g * f; out.b += CS_RGB[g].b * f;
  }
  return out;
}
const AURA_R = R + 0.95;
const auraMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide, vertexColors: true,
  vertexShader: 'varying vec3 vC; varying vec3 vN; varying vec3 vV; void main(){ vC = color; vec4 mv = modelViewMatrix*vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }',
  fragmentShader: 'varying vec3 vC; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(1.0-abs(dot(normalize(vN),normalize(vV))), 1.6); gl_FragColor = vec4(vC*(0.03+0.4*f), 1.0); }',
});
function auraMesh(a, b, c, D) {
  const step = 0.35, n = Math.max(2, Math.ceil((b - a) / step)), M = 18, P = [], N = [], C = [], I = [], col = new THREE.Color();
  for (let i = 0; i <= n; i++) {
    const s = a + (b - a) * i / n; frameAt(s);
    const bp0 = sToBp(c, s - (b - a) / n / 2), bp1 = sToBp(c, s + (b - a) / n / 2); csColor(D, Math.min(bp0, bp1), Math.max(bp0, bp1), col);
    for (let j = 0; j < M; j++) { const th = j / M * TAU, cx = Math.cos(th), sy = Math.sin(th); const nx = FN.x * cx + FB.x * sy, ny = FN.y * cx + FB.y * sy, nz = FN.z * cx + FB.z * sy; P.push(FA.x + nx * AURA_R, FA.y + ny * AURA_R, FA.z + nz * AURA_R); N.push(nx, ny, nz); C.push(col.r, col.g, col.b); }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < M; j++) { const q = i * M + j, r = i * M + (j + 1) % M; I.push(q, q + M, r, r, q + M, r + M); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I);
  const m = new THREE.Mesh(g, auraMat); m.renderOrder = 3; return m;
}
function methShard(c) {
  if (methReady.has(c)) return methReady.get(c);
  methReady.set(c, null);
  if (!methCache.has(c)) methCache.set(c, loadJSON(`meth/${c}.json`));
  Promise.resolve(methCache.get(c)).then((o) => o || {}, () => ({})).then((o) => {
    methReady.set(c, o);
    for (const ch of [...chunks.values()]) if (ch.ci * CHUNK < chrEnd[c] && (ch.ci + 1) * CHUNK > chrStart[c]) disposeChunk(ch);
    refreshPick();
  });
  return null;
}

// halo for the selected gene
let halo = null;
function setHalo(gi) {
  if (halo) { scene.remove(halo); halo.geometry.dispose(); halo = null; }
  if (!isVis(gi)) return;
  const b = new Buf(), a = gS0[gi] - 0.25, e = gS1[gi] + 0.25, T = Math.min(0.5, (e - a) / 2);
  tube(b, strandK(gi), a, e, 0.09, 18, (u) => { const x = a + u * (e - a), d = Math.min(x - a, e - x); return 0.3 + 0.75 * Math.pow(Math.sin(Math.PI / 2 * Math.min(1, d / T)), 0.5); }, [1, 1, 1], gLane[gi]);
  halo = new THREE.Mesh(toGeo(b), haloMat); halo.userData.k = THREE.MathUtils.clamp(8 / (gS1[gi] - gS0[gi]), 0.3, 1); // long genes: a softer glow
  haloMat.color.set(GROUPS[G[gi][6]].color);
  scene.add(halo);
}

// a place that was searched for: a golden sleeve round the strand
let place = null, placeMark = null;
const placeMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { t: { value: 0 }, k: { value: 1 } },
  vertexShader: 'varying vec3 vN; varying vec3 vV; varying float d; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); d = length(mv.xyz); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }',
  fragmentShader: 'uniform float t; uniform float k; varying float d; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(1.0-abs(dot(normalize(vN),normalize(vV))), 1.4); gl_FragColor = vec4(vec3(1.0,0.78,0.32)*(0.012+0.13*f)*k*(0.85+0.15*sin(t))*smoothstep(3.0,16.0,d), 1.0); }' });
function drawPlaceMark() {
  if (placeMark) { scene.remove(placeMark); placeMark.traverse((o) => o.geometry && o.geometry !== ringGeo && o.geometry.dispose()); placeMark = null; } if (!place) return;
  let a = bpToS(place.c, place.a), b = bpToS(place.c, place.b); if (isNaN(a)) return; const tiny = b - a < 0.4; if (tiny) { const m = (a + b) / 2; a = m - 0.2; b = m + 0.2; }
  placeMat.uniforms.k.value = b - a < 30 ? 1 : 0.6; const g = new THREE.Group(), RR = R + 1.15, M = 28, lim = 900, ends = b - a > lim ? [[a, a + lim / 2], [b - lim / 2, b]] : [[a, b]]; // a very long place: only its two ends are wrapped
  for (const [x, y] of ends) { const n = Math.max(1, Math.ceil((y - x) / 0.7)), P = [], N = [], I = []; for (let i = 0; i <= n; i++) { frameAt(x + (y - x) * i / n); for (let j = 0; j <= M; j++) { const th = j / M * TAU, cx = Math.cos(th), sy = Math.sin(th), nx = FN.x * cx + FB.x * sy, ny = FN.y * cx + FB.y * sy, nz = FN.z * cx + FB.z * sy; P.push(FA.x + nx * RR, FA.y + ny * RR, FA.z + nz * RR); N.push(nx, ny, nz); } }
    for (let i = 0; i < n; i++) for (let j = 0; j < M; j++) { const q = i * (M + 1) + j, z = q + M + 1; I.push(q, z, q + 1, q + 1, z, z + 1); } const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); geo.setIndex(I); const m = new THREE.Mesh(geo, placeMat); m.renderOrder = 4; g.add(m); }
  for (const s of tiny ? [(a + b) / 2] : [a, b]) { frameAt(s); const q = new THREE.Mesh(ringGeo, placeRing); q.scale.setScalar(RR / (R + 0.7)); q.position.copy(FA); q.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), FT); g.add(q); }
  placeMark = g; scene.add(g);
}
const placeRing = new THREE.MeshBasicMaterial({ color: '#ffd27a', transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false });

// ───────────────────────── camera ─────────────────────────
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), lookTmp = new THREE.Vector3(), posTmp = new THREE.Vector3();
function gapness(s) {
  if (!segs.length) return 0;
  const i = segFind(s), sg = segs[i];
  if (i >= segs.length - 1 || s <= sg.b) return 0;
  const u = (s - sg.b) / (segs[i + 1].a - sg.b);
  return Math.sin(Math.PI * THREE.MathUtils.clamp(u, 0, 1));
}
let gapS = 0;
// which side of the strand the camera sits on: precomputed (fold/camside.py) so that, where the fold brings another
// stretch of the chromosome alongside, the camera looks across the strand toward it; swings over the top when it changes
let camSide = 1;
const ACROSS = 8;
function sideAt(s) {
  const c = chrAtS(s), F = c >= 0 && FOLD ? FOLD[c] : null; if (!F || s < chrStart[c] || s > chrEnd[c]) return 1;
  const sg = segs[segFind(s)], i = Math.round((s - chrStart[c]) * sg.k / F.d); return F.side[Math.max(0, Math.min(F.n - 1, i))];
}
function cameraTargets() {
  frameAt(f);
  const n = FN.clone(), bv = FB.clone();
  const gp = gapness(f + 20) * 0.6 + gapness(f) * 0.4;
  gapS += (gp - gapS) * 0.08;
  const d = dist + gapS * 14, beta = ALPHA0 + (Math.PI - 2 * ALPHA0) * (1 - camSide) / 2;
  axisAt(f - 8.5 - gapS * 10, posTmp);
  posTmp.addScaledVector(n, Math.cos(beta) * d).addScaledVector(bv, Math.sin(beta) * d);
  axisAt(f + 1.5 + gapS * 95, lookTmp).addScaledVector(n, -camSide * ACROSS * (1 - gapS));
  // the user's orbit, applied about the look point in the right-handed frame (n, bv, n×bv)
  _t3.crossVectors(n, bv);
  _o.subVectors(posTmp, lookTmp); toLocal(_o, n, bv, _t3, baseDirL).normalize();
  toLocal(_o, n, bv, _t3, _l).applyQuaternion(orbitQ); fromLocal(_l, n, bv, _t3, _o); posTmp.copy(lookTmp).add(_o);
  _l.set(0, 1, 0).applyQuaternion(orbitQ); fromLocal(_l, n, bv, _t3, upTmp);
}
const _t3 = new THREE.Vector3(), _o = new THREE.Vector3(), _l = new THREE.Vector3(), _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _cu = new THREE.Vector3(), _cr = new THREE.Vector3();
function toLocal(v, a, b, c, out) { return out.set(v.dot(a), v.dot(b), v.dot(c)); }
function fromLocal(l, a, b, c, out) { return out.copy(a).multiplyScalar(l.x).addScaledVector(b, l.y).addScaledVector(c, l.z); }
// turn the strand view by yaw (about the screen's vertical axis) and pitch (about its horizontal axis), in radians;
// positive yaw swings the strand left, positive pitch swings it up
function orbitBy(yaw, pitch) {
  if (!yaw && !pitch) return;
  frameAt(f); _t3.crossVectors(FN, FB);
  camera.updateMatrixWorld(); _cu.setFromMatrixColumn(camera.matrixWorld, 1); _cr.setFromMatrixColumn(camera.matrixWorld, 0);
  for (const [axis, ang] of [[_cu, yaw], [_cr, pitch]]) {
    if (!ang) continue;
    _qa.setFromAxisAngle(toLocal(axis, FN, FB, _t3, _l).normalize(), ang); _qb.copy(_qa).multiply(orbitQT);
    const z0 = Math.abs(_o.copy(baseDirL).applyQuaternion(orbitQT).z), z1 = Math.abs(_o.copy(baseDirL).applyQuaternion(_qb).z);
    if (z1 > ORBIT_MAXZ && z1 > z0) continue; // would look straight down the strand: stop at the limit
    const u0 = _o.set(0, 1, 0).applyQuaternion(orbitQT).y, u1 = _o.set(0, 1, 0).applyQuaternion(_qb).y;
    if (u1 < 0.17 && u1 < u0) continue; // would tip past ~80° and turn the strand upside down: stop there
    orbitQT.copy(_qb);
  }
}
function clampF(v) { return THREE.MathUtils.clamp(v, firstS + 4, lastS - 4); }

// ───────────────────────── labels ─────────────────────────
const labelHost = document.getElementById('labels');
const POOL = 64;
const pool = [];
for (let i = 0; i < POOL; i++) {
  const el = document.createElement('div'); el.className = 'glabel'; el.style.display = 'none';
  el.addEventListener('click', (e) => { e.stopPropagation(); if (el._gi < 0) return; if (el._far) jumpTo(gPos[el._gi]); else goGene(el._gi); });
  el.addEventListener('pointerdown', labelDown);
  el.addEventListener('pointerenter', () => setHover(el._gi, el._far ? { far: true, s: gPos[el._gi] } : null));
  el.addEventListener('pointerleave', () => setHover(-1));
  labelHost.appendChild(el); pool.push(el);
}
const chrLabel = document.createElement('div'); chrLabel.className = 'chrlabel'; labelHost.appendChild(chrLabel);
const swimLabel = document.createElement('div'); swimLabel.className = 'chrlabel swimlabel'; labelHost.appendChild(swimLabel);
const _v = new THREE.Vector3(), _w = new THREE.Vector3();
// ── coordinates of the stretches without a gene, on the strand ──
const gapPool = Array.from({ length: 9 }, () => { const e = document.createElement('button'); e.type = 'button'; e.className = 'gaplab'; e.style.display = 'none'; e.onclick = (v) => { v.stopPropagation(); const q = e._q; if (q) goPlace({ c: q.c, a: q.a, b: q.b, kind: 'gap' }); }; labelHost.appendChild(e); return e; });
const bpN = (n) => Math.round(n).toLocaleString('en-US');
const fmtMb = (n) => (n < 1e6 ? `${Math.round(n / 1000).toLocaleString('en-US')} kb` : `${(n / 1e6).toFixed(n < 1e7 ? 2 : 1)} Mb`);
function gapTip(q) {
  const t = GAPT && GAPT.chr[q.c], n = q.b - q.a + 1, N = t ? t[q.k * 3] : 0, E = t ? t[q.k * 3 + 1] : 0, F = t ? t[q.k * 3 + 2] : 0;
  return `<b>${fmtMb(n)} without a gene</b><span class="mono">chr${CHR[q.c]}:${bpN(q.a)}–${bpN(q.b)}</span>${t ? `<em class="tlen">${N * 1000 > n / 2 ? 'mostly letters that hg38 doesn’t know' : `${E.toLocaleString()} enhancer${E === 1 ? '' : 's'} · ${F.toLocaleString()} factor place${F === 1 ? '' : 's'}`}</em>` : ''}<em class="tfar">${WHOLE ? '' : 'drawn shorter than it is · '}click for what is known here</em>`;
}
function updateGapLabels(W, H) {
  const L = [], c = chrAtS(f);
  if (level === 3 && c >= 0 && c !== MT && !jump) for (const q of gapsIn(c, f - 12, f + 150)) {
    // closed up: one label under the band. To scale: one at either end, and a mark every million bases between them
    const at = !WHOLE || q.s1 - q.s0 < 16 ? [[(q.s0 + q.s1) / 2, 0]] : [[q.s0 + 1.5, 1], [q.s1 - 1.5, 2]];
    if (WHOLE && q.b - q.a > 2.5e6) for (let m = Math.ceil(q.a / 1e6) * 1e6; m < q.b; m += 1e6) { const s = bpToS(c, m); if (s > f - 12 && s < f + 150 && s - q.s0 > 12 && q.s1 - s > 12) at.push([s, 3, m]); }
    for (const [s, k, m] of at) { if (s < f - 12 || s > f + 150) continue; frameAt(s); _v.copy(FA).addScaledVector(FB, -(R + 1.7)); const d = camera.position.distanceTo(_v); _w.copy(_v).project(camera); if (_w.z > 1 || Math.abs(_w.x) > 0.98 || Math.abs(_w.y) > 0.95) continue; L.push({ q, k, m, d, o: d - (k === 3 ? 0 : Math.min(40, (q.b - q.a) / 5e4)), x: (_w.x * 0.5 + 0.5) * W, y: (-_w.y * 0.5 + 0.5) * H }); }
  }
  L.sort((a, b) => a.o - b.o); const put = [];
  for (const l of L) { if (put.length >= gapPool.length) break; const sc = THREE.MathUtils.clamp(30 / l.d, 0.62, 1.05), w = 86 * sc, h = 34 * sc; if (put.some((z) => Math.abs(z.x - l.x) < (z.w + w) && Math.abs(z.y - l.y) < h)) continue; l.sc = sc; l.w = w; put.push(l); }
  gapPool.forEach((e, i) => {
    const l = put[i]; if (!l) { e.style.display = 'none'; e._q = null; return; } const key = `${l.q.c}.${l.q.k}.${l.k}.${l.m || 0}`;
    if (e._key !== key) { e._key = key; const n = fmtMb(l.q.b - l.q.a + 1); e.classList.toggle('mark', l.k === 3); e.innerHTML = l.k === 3 ? `<b>${(l.m / 1e6).toFixed(0)} Mb</b>` : l.k === 1 ? `<b>${bpN(l.q.a)} ›</b><small>${n} without a gene</small>` : l.k === 2 ? `<b>‹ ${bpN(l.q.b)}</b><small>${n} without a gene</small>` : `<b>${bpN(l.q.a)}–${bpN(l.q.b)}</b><small>${n} without a gene</small>`; }
    e._q = l.q; e.style.display = 'block'; e.style.opacity = THREE.MathUtils.clamp(1.25 - (l.d - 20) / 110, 0, 1).toFixed(3); e.style.transform = `translate(${l.x.toFixed(1)}px,${l.y.toFixed(1)}px) translate(-50%,0) scale(${l.sc.toFixed(3)})`;
  });
  // travelling through a long one: the way out of it
  const q = level === 3 && c >= 0 && !tween && !jump ? gapAt(f, c) : null, on = !!q && q.s1 - f > 45;
  if (on) { const n = q.k < 1e9 ? G.findIndex((g, i) => i >= chrFirst[c] && g[2] === c && g[3] > q.b) : -1; skipBtn._s = n >= 0 ? gPos[n] : NaN; const t = n >= 0 ? `Skip to the next gene, ${G[n][0]} · ${fmtMb(q.b - sToBp(c, f))} on ›` : ''; if (skipBtn.textContent !== t) skipBtn.textContent = t; skipBtn.style.display = t ? 'block' : 'none'; } else skipBtn.style.display = 'none';
}
const skipBtn = document.createElement('button'); skipBtn.type = 'button'; skipBtn.id = 'skipbtn'; skipBtn.style.display = 'none'; document.body.appendChild(skipBtn); skipBtn.onclick = () => { if (!isNaN(skipBtn._s)) flyTo(skipBtn._s); };
// ── the switch: genes close together, or every base to scale ──
let wholeWait = false;
const wholeCtl = document.getElementById('wholectl');
function paintWhole(bad = false) { wholeCtl.querySelectorAll('button').forEach((b) => { const on = (b.dataset.w === '1') === WHOLE; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); wholeCtl.classList.toggle('wait', wholeWait); wholeCtl.title = bad ? 'Could not be loaded. Check your connection and try again.' : 'DNA without genes: shortened, or drawn to scale'; const n = document.getElementById('wholenote'); if (n) n.innerHTML = WHOLE ? 'Every stretch is drawn to scale now; grey bands hold no gene.' : 'Long DNA without a gene is shortened to a grey band with its coordinates. “To scale” at the bottom left opens it up.'; }
async function setWhole(on, at = null) { // at: { c, bp } to look at afterwards (default: the place in view)
  if (wholeWait) return; if (on === WHOLE) { if (at) flyTo(bpToS(at.c, at.bp)); return; }
  const flash = level === 3 && !reduceMotion(); wholeWait = true; paintWhole(); if (flash) warpEl.classList.add('on');
  try {
    const [F, M] = await foldFor(on); if (flash) await new Promise((q) => setTimeout(q, 240));
    const c = at ? at.c : Math.max(0, chrAtS(f)), bp = at ? at.bp : sToBp(c, THREE.MathUtils.clamp(f, chrStart[c], chrEnd[c]));
    if (tourI >= 0) tourClose(); WHOLE = on; FOLD = F; FOLD_META = M; laidOut = false; tween = null; jump = null; fVel = 0; glide = 0; nbrS = NaN; setHover(-1);
    layout(); disposeAll(); f = clampF(bpToS(c, bp)); for (let i = 0; i < 6; i++) updateChunks();
    camSide = sideAt(f); cameraTargets(); camera.position.copy(posTmp); camLook.copy(lookTmp); camera.up.copy(upTmp); if (selected >= 0) setHalo(selected); drawPlaceMark(); drawMinimap(); lastHudK = -1; wholeWait = false; paintWhole(); { const b = card.querySelector('[data-do="scale"]'); if (b) b.style.display = WHOLE ? 'none' : ''; }
  } catch (e) { console.warn(e); wholeWait = false; paintWhole(true); }
  setTimeout(() => warpEl.classList.remove('on'), 120);
}
wholeCtl.querySelectorAll('button').forEach((b) => (b.onclick = (e) => { e.stopPropagation(); dismissIntro(); setWhole(b.dataset.w === '1'); }));
function updateLabels() {
  updateGapLabels(window.innerWidth, window.innerHeight);
  const W = window.innerWidth, H = window.innerHeight;
  const lo = lowerBound(pos, f - 24), hi = Math.min(pos.length, lowerBound(pos, f + 175));
  const cand = [];
  for (let k = lo; k < hi; k++) {
    if (lens >= 0 && !inLens(vis[k]) && vis[k] !== selected) continue;
    anchorOf(k, _v);
    const d = camera.position.distanceTo(_v);
    _w.copy(_v).project(camera);
    if (_w.z > 1 || _w.z < -1 || Math.abs(_w.x) > 1.05 || Math.abs(_w.y) > 1.05) continue;
    cand.push({ k, d, o: d + (noName(vis[k]) ? 18 : 0), x: (_w.x * 0.5 + 0.5) * W, y: (-_w.y * 0.5 + 0.5) * H });
  }
  // genes on neighbouring stretches that the fold brings alongside (or the next chromosome at an end): labelled too, up to 24
  if (level === 3 && !jump) {
    const [n0, n1] = sWindow(), far = [];
    for (const ci of chunks.keys()) {
      if (ci >= n0 && ci <= n1) continue;
      for (let k = lowerBound(pos, ci * CHUNK), e = lowerBound(pos, (ci + 1) * CHUNK); k < e; k++) {
        if (lens >= 0 && !inLens(vis[k]) && vis[k] !== selected) continue;
        anchorOf(k, _v); const d = camera.position.distanceTo(_v); if (d > 110) continue;
        _w.copy(_v).project(camera);
        if (_w.z > 1 || _w.z < -1 || Math.abs(_w.x) > 1.0 || Math.abs(_w.y) > 1.0) continue;
        far.push({ k, d, o: d + (noName(vis[k]) ? 25 : 0), far: true, x: (_w.x * 0.5 + 0.5) * W, y: (-_w.y * 0.5 + 0.5) * H });
      }
    }
    far.sort((a, b) => a.o - b.o); cand.push(...far.slice(0, 24));
  }
  cand.sort((a, b) => a.o - b.o); // genes with a name first where there isn't room for all
  for (let i = 0; i < POOL; i++) {
    const el = pool[i], c = cand[i];
    if (!c) { el.style.display = 'none'; el._gi = -1; continue; }
    const gi = vis[c.k];
    const lk = ov && ov.on ? ov.ver : 0;
    if (el._gi !== gi || el._lk !== lk) {
      el._gi = gi; el._lk = lk; el.textContent = G[gi][0] + (lk ? ov.mark(gi) : '');
      el.style.setProperty('--c', lk ? ov.css(gi) : GROUPS[G[gi][6]].color);
    }
    const quiet = lk ? !ov.sig[gi] : noName(gi);
    if (el._far !== !!c.far) { el._far = !!c.far; el.classList.toggle('far', el._far); el.title = el._far ? 'On a nearby stretch of DNA — click to swim across' : ''; }
    const hot = gi === selected || gi === hovered;
    // labels on a neighbouring stretch stay readable even though that stretch is further off
    const sc = (c.far ? THREE.MathUtils.clamp(32 / c.d, 0.78, 1.2) : THREE.MathUtils.clamp(26 / c.d, 0.5, 1.45)) * (hot ? 1.25 : 1);
    const op = hot ? 1 : c.far ? THREE.MathUtils.clamp(1.3 - (c.d - 30) / 120, 0.62, 1) : THREE.MathUtils.clamp(1.15 - (c.d - 18) / 110, 0, 1);
    el.style.display = op < 0.03 ? 'none' : 'block';
    el.style.opacity = (quiet && !hot ? op * 0.5 : op).toFixed(3);
    el.style.transform = `translate(${c.x.toFixed(1)}px,${c.y.toFixed(1)}px) translate(-50%,-100%) scale(${(quiet && !hot ? sc * 0.86 : sc).toFixed(3)})`;
    el.classList.toggle('hot', hot);
    el.style.zIndex = String(1000 - i);
  }
  // chromosome title near the start of each chromosome
  let shown = false;
  for (let c = 0; c < 25 && !shown; c++) {
    if (isNaN(chrStart[c])) continue;
    const s = chrStart[c] + 2;
    if (s < f - 30 || s > f + 220) continue;
    frameAt(s); _v.copy(FA).addScaledVector(FB, R + 4.2);
    const d = camera.position.distanceTo(_v);
    _w.copy(_v).project(camera);
    if (_w.z > 1 || Math.abs(_w.x) > 1.2 || Math.abs(_w.y) > 1.2) continue;
    chrLabel.innerHTML = c === MT
      ? `<span>Mitochondrial DNA</span><small>a separate, circular genome · 16.6 kb · 37 genes</small>`
      : `<span>Chromosome ${CHR[c]}</span><small>${chrCount[c].toLocaleString()} genes shown</small>`;
    const sc = THREE.MathUtils.clamp(40 / d, 0.4, 1.6);
    chrLabel.style.transform = `translate(${((_w.x * 0.5 + 0.5) * W).toFixed(1)}px,${((-_w.y * 0.5 + 0.5) * H).toFixed(1)}px) translate(-50%,-100%) scale(${sc.toFixed(3)})`;
    chrLabel.style.opacity = THREE.MathUtils.clamp(1.2 - (d - 20) / 160, 0, 1).toFixed(3);
    shown = true;
  }
  chrLabel.style.display = shown ? 'block' : 'none';
  // near the end of a chromosome: an invitation to swim on to the next one
  let swim = false;
  const c = chrAtS(f), nx = c >= 0 ? nextChr(c, 1) : -1;
  if (nx >= 0 && !glide && f > chrEnd[c] - 70 && f < chrEnd[c] + 6) {
    frameAt(chrEnd[c]); _v.copy(FA).addScaledVector(FB, R + 3.2);
    const d = camera.position.distanceTo(_v);
    _w.copy(_v).project(camera);
    if (_w.z < 1 && Math.abs(_w.x) < 1.1 && Math.abs(_w.y) < 1.1) {
      swimLabel.innerHTML = `<small>scroll on to swim to</small><span>${nx === MT ? 'mitochondrial DNA' : 'Chromosome ' + CHR[nx]} ›</span>`;
      const sc = THREE.MathUtils.clamp(34 / d, 0.5, 1.3);
      swimLabel.style.transform = `translate(${((_w.x * 0.5 + 0.5) * W).toFixed(1)}px,${((-_w.y * 0.5 + 0.5) * H).toFixed(1)}px) translate(-50%,-100%) scale(${sc.toFixed(3)})`;
      swimLabel.style.opacity = THREE.MathUtils.clamp(1.3 - (d - 16) / 90, 0, 1).toFixed(3);
      swim = true;
    }
  }
  swimLabel.style.display = swim ? 'block' : 'none';
  // at either end of a nuclear chromosome: the way into its telomere
  let tip = null; if (c >= 0 && c < 24 && !glide && tourI < 0) { if (f - chrStart[c] < 60) tip = [chrStart[c], 'p']; else if (chrEnd[c] - f < 60) tip = [chrEnd[c], 'q']; }
  if (tip) { frameAt(tip[0]); _v.copy(FA); const d = camera.position.distanceTo(_v); _w.copy(_v).project(camera); if (_w.z < 1 && Math.abs(_w.x) < 1 && Math.abs(_w.y) < 0.85 && d < 90) { tipBtn.dataset.t = `${c}${tip[1]}`; tipBtn.style.transform = `translate(${((_w.x * 0.5 + 0.5) * W).toFixed(1)}px,${((-_w.y * 0.5 + 0.5) * H).toFixed(1)}px) translate(-50%,-50%)`; } else tip = null; }
  tipBtn.style.display = tip ? 'block' : 'none';
}
const tipBtn = document.createElement('button'); tipBtn.type = 'button'; tipBtn.className = 'tipbtn'; tipBtn.textContent = 'Zoom into the telomere ›'; tipBtn.style.display = 'none'; labelHost.appendChild(tipBtn); tipBtn.onclick = () => goTelo(+tipBtn.dataset.t.slice(0, -1), tipBtn.dataset.t.slice(-1));

// ───────────────────────── interaction ─────────────────────────
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
// what's under the pointer: a gene sleeve (gi) and/or a strand position (s); far = on a neighbouring stretch of the
// chromosome that the fold brings alongside, not the stretch being travelled
function pickAll(x, y) {
  ndc.set(x / window.innerWidth * 2 - 1, -(y / window.innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const meshes = [];
  for (const ch of chunks.values()) { if (ch.sleeve) meshes.push(ch.sleeve); if (ch.bb) meshes.push(ch.bb); if (ch.band) meshes.push(ch.band); }
  const H = ray.intersectObjects(meshes, false); let h = H[0];
  if (h && h.object.geometry.getAttribute('aB')) { // a see-through band: a gene just behind it wins
    const g = H.find((x) => x.object.userData.faceGene && x.distance < h.distance + 9), bb = H.find((x) => !x.object.geometry.getAttribute('aB')); if (g) h = g; else { const d = bb ? bb.distance : Infinity; const s = h.object.geometry.getAttribute('aB').getX(h.face.a), ci = h.object.userData.ci, [n0, n1] = sWindow(); if (ci >= n0 && ci <= n1) return { gi: -1, s, far: false, gap: gapAt(s), d }; return { gi: -1, s, far: true, d }; }
  }
  if (!h) return level === 3 ? nearFarStrand(x, y) : null;
  const ci = h.object.userData.ci, [need0, need1] = sWindow(), far = ci < need0 || ci > need1;
  const gi = h.object.userData.faceGene ? (h.object.userData.faceGene[h.faceIndex] ?? -1) : -1;
  let s = NaN;
  if (far) { // nearest strand position to the hit, within that chunk
    let bd = Infinity;
    for (let x = ci * CHUNK; x <= ci * CHUNK + CHUNK; x += 0.5) { const d = axisAt(x, _v).distanceToSquared(h.point); if (d < bd) { bd = d; s = x; } }
  }
  return { gi, s, far, d: h.distance };
}
function nearFarStrand(x, y) {
  const [n0, n1] = sWindow(), kpx = innerHeight / 2 / Math.tan(camera.fov * Math.PI / 360); let bd = Infinity, bs = NaN; camera.updateMatrixWorld();
  for (const ci of chunks.keys()) {
    if (ci >= n0 && ci <= n1) continue;
    for (let s = ci * CHUNK; s <= ci * CHUNK + CHUNK; s += 1) {
      if (s < firstS || s > lastS) continue;
      axisAt(s, _v); const dist = camera.position.distanceTo(_v); if (dist > 150) continue;
      const q = _v.project(camera); if (q.z > 1 || q.z < -1) continue;
      // within the drawn width of the strand (backbones, rungs and genes' sleeves), and never less than 18 px
      const tol = Math.max(18, (R + 1.2) * kpx / dist), dx = (q.x * 0.5 + 0.5) * innerWidth - x, dy = (-q.y * 0.5 + 0.5) * innerHeight - y, d = Math.hypot(dx, dy);
      if (d < tol && d / tol < bd) { bd = d / tol; bs = s; }
    }
  }
  return isNaN(bs) ? null : { gi: -1, s: bs, far: true };
}
function pickAt(x, y) { const p = pickAll(x, y); return p ? p.gi : -1; }
const COMP_TXT = { a: 'Hi-C subcompartment A1 — active, gene-rich', b: 'Hi-C subcompartment A2 — active', c: 'Hi-C subcompartment B1 — quiet (Polycomb)',
  d: 'Hi-C subcompartment B2 — silent heterochromatin', e: 'Hi-C subcompartment B3 — silent, at the nuclear lamina', f: 'Hi-C subcompartment B4 — silent zinc-finger cluster', n: '' };
function compAt(s) {
  const c = chrAtS(s), F = c >= 0 && FOLD ? FOLD[c] : null; if (!F || s < chrStart[c] || s > chrEnd[c]) return '';
  if (c === 22) return 'drawn as the inactive X (superdomains & superloops)';
  if (c === 23) return 'A/B estimated from gene density (no Hi-C for chrY in this cell line)';
  const sg = segs[segFind(s)], i = Math.min(F.lab.length - 1, Math.max(0, Math.round((s - chrStart[c]) * sg.k / F.bead)));
  return COMP_TXT[F.lab[i]] || '';
}
function farNote(s) {
  const c = chrAtS(s); if (c < 0) return '';
  const bp = sToBp(c, s), here = sToBp(c, THREE.MathUtils.clamp(f, chrStart[c], chrEnd[c])), d = Math.abs(bp - here);
  return `the same DNA molecule, ${fmtLen(Math.round(d))} ${bp > here ? 'further on' : 'further back'} along it — folded alongside`;
}
let hoverFarS = NaN, hoverGap = null;
function ovLine(gi) { const o = ov && ov.say(gi); return o ? `<em class="tov ${o.state}">${esc(o.t)}${o.d ? ' · ' + esc(o.d) : ''}</em>` : ''; }
function setHover(gi, p = null) {
  const gapH = p && p.gap || null; if (gapH || hoverGap) { if (gapH === hoverGap) return; const was = hoverGap; hoverGap = gapH;
    if (gapH) { if (hovered >= 0 && hovered !== selected) tint(hovered, restTint(hovered)); hovered = -1; hoverFarS = NaN; setHover.farG = false; nucLens.hide(); renderer.domElement.style.cursor = 'pointer'; const t = document.getElementById('tip'); t.innerHTML = gapTip(gapH); t.style.display = 'block'; return; }
    if (was && gi < 0 && !(p && p.far)) { document.getElementById('tip').style.display = 'none'; renderer.domElement.style.cursor = 'grab'; return; } }
  const farS = p && p.far ? p.s : NaN, farG = !!(p && p.far && gi >= 0);
  if (gi === hovered && gi >= 0 && farG === !!setHover.farG) return;
  if (gi < 0 && hovered < 0 && (isNaN(farS) ? isNaN(hoverFarS) : Math.abs(farS - hoverFarS) < 0.5)) return;
  if (gi !== hovered) {
    ahead(gi); if (hovered >= 0 && hovered !== selected) tint(hovered, restTint(hovered));
    hovered = gi;
    if (hovered >= 0 && hovered !== selected) tint(hovered, selTint(hovered, 1.6));
  }
  hoverFarS = farS; setHover.farG = farG;
  renderer.domElement.style.cursor = gi >= 0 || !isNaN(farS) ? 'pointer' : 'grab';
  const tip = document.getElementById('tip');
  if (gi >= 0 && level === 3) nucLens.show(G[gi][4] - G[gi][3] + 1, G[gi][0]); else nucLens.hide();
  if (gi >= 0) {
    const g = G[gi];
    const len = g[4] - g[3] + 1, small = len < MIN_GENE * (g[2] === MT ? BP_PER_UNIT_MT : BP_PER_UNIT);
    tip.innerHTML = `<b style="color:${GROUPS[g[6]].color}">${esc(g[0])}</b><span>${esc(g[8] || BIOTYPE_LABEL[g[7]] || g[7])}</span><em class="tlen">${fmtLen(len)}${small ? ' · <span class="tscale">not to scale — drawn larger so it stays visible</span>' : ''}</em>${ovLine(gi)}${farG ? `<em class="tfar">On ${farNote(gKey[gi])} · click to swim across</em>` : ''}`;
    tip.style.display = 'block';
  } else if (!isNaN(farS)) {
    const c = chrAtS(farS), comp = compAt(farS);
    tip.innerHTML = `<b>Chromosome ${CHR[c]} · ${(sToBp(c, farS) / 1e6).toFixed(2)} Mb</b><span>${farNote(farS)}</span>${comp ? `<em class="tlen">${esc(comp)}</em>` : ''}<em class="tfar">click to swim across</em>`;
    tip.style.display = 'block';
  } else tip.style.display = 'none';
}
// swim across to a neighbouring stretch: the camera leaves its spot and glides through the space between the strands
// a pointer to the nearest neighbouring stretch when the fold puts it off-screen (behind or beside the camera)
const nbrEl = document.createElement('button'); nbrEl.className = 'nbrhint'; nbrEl.type = 'button'; document.body.appendChild(nbrEl);
let nbrT = 0, nbrS = NaN;
nbrEl.addEventListener('click', (e) => { e.stopPropagation(); if (!isNaN(nbrS)) jumpTo(nbrS); });
function updateNbrHint(now) {
  if (now - nbrT < 220) return; nbrT = now;
  const hide = () => { nbrS = NaN; nbrEl.style.display = 'none'; };
  if (level !== 3 || jump || tween || drag) return hide();
  const c = chrAtS(f); if (c < 0 || c === MT || !chunkC || f < chrStart[c] || f > chrEnd[c]) return hide();
  const [n0, n1] = sWindow(), a = Math.floor(chrStart[c] / CHUNK), b = Math.floor(chrEnd[c] / CHUNK);
  let best = Infinity, bs = NaN, seen = false;
  camera.updateMatrixWorld();
  for (let ci = a; ci <= b && !seen; ci++) {
    if (ci >= n0 - 3 && ci <= n1 + 3) continue;
    const j = (ci - chunkLo) * 5; if (chunkC[j + 4] !== c) continue;
    if (Math.hypot(chunkC[j] - camLook.x, chunkC[j + 1] - camLook.y, chunkC[j + 2] - camLook.z) - chunkC[j + 3] > 130) continue;
    for (let x = ci * CHUNK; x <= ci * CHUNK + CHUNK; x += 4) {
      const d = axisAt(x, _w).distanceTo(camLook); if (d > 140) continue;
      if (d < best) { best = d; bs = x; }
      const q = _w.project(camera); if (q.z < 1 && Math.abs(q.x) < 0.9 && Math.abs(q.y) < 0.85) { seen = true; break; } // a neighbour is already in view
    }
  }
  if (seen || !(best < 125)) return hide();
  const p = axisAt(bs, _w).project(camera), behind = p.z > 1;
  let dx = behind ? -p.x : p.x, dy = behind ? -p.y : p.y; const m = Math.hypot(dx, dy) || 1; dx /= m; dy /= m;
  const L0 = innerWidth > 900 ? 270 : 0, L1 = innerWidth > 900 && card.classList.contains('open') ? 400 : 0, cx = (L0 + innerWidth - L1) / 2, cy = innerHeight / 2, rx = (innerWidth - L0 - L1) / 2 - 150, ry = innerHeight / 2 - 160, k = Math.min(rx / Math.abs(dx || 1e-6), ry / Math.abs(dy || 1e-6));
  const bp = sToBp(c, bs), here = sToBp(c, f), diff = Math.abs(bp - here);
  nbrS = bs;
  nbrEl.innerHTML = `<i style="transform:rotate(${Math.atan2(-dy, dx)}rad)">➜</i><span>More of chromosome ${CHR[c]} lies ${behind ? 'behind you' : 'just out of view'} · ${fmtLen(Math.round(diff))} ${bp > here ? 'further on' : 'further back'}<em>click to swim across</em></span>`;
  nbrEl.style.left = (cx + dx * k) + 'px'; nbrEl.style.display = 'flex'; const sk = skipBtn.style.display === 'block' ? skipBtn.getBoundingClientRect().top - nbrEl.offsetHeight / 2 - 10 : 1e9; nbrEl.style.top = Math.min(cy - dy * k, sk) + 'px'; // clear of the button that skips to the next gene
}
let jump = null;
function jumpTo(s) {
  s = clampF(s); fVel = 0; tween = null; glide = 0;
  jump = { from: camera.position.clone(), look: camLook.clone(), up: camera.up.clone(), t0: performance.now(), dur: 1900 };
  f = s; camSide = sideAt(s); setHover(-1); nbrS = NaN; nbrEl.style.display = 'none';
}
let lastPointer = { x: 0, y: 0 };
let drag = null;
const el = renderer.domElement;
el.style.cursor = 'grab';
// two fingers on a gene: pinch zooms along it, moving both slides along it
const touches = new Map(); let pinch = null;
const pinchNow = () => { const [a, b] = [...touches.values()]; return { d: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
el.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'touch') {
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if ((level === 4 || level === 9) && touches.size === 2) { pinch = pinchNow(); const T = turnable(); if (T) T.release(false); drag = null; el.setPointerCapture(e.pointerId); return; }
  }
  if (pinch) return;
  drag = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, id: e.pointerId, touch: e.pointerType === 'touch', moved: 0, t: performance.now() };
  rotA = rotB = 0;
  el.setPointerCapture(e.pointerId); el.style.cursor = 'grabbing'; dismissIntro();
  if (level === 2 && chromS) chromS.grab();
  drag.scrub = level === 6 && !!pieceS.P && pieceS.onTrack(e.clientX, e.clientY); // on the overview of an exon or intron: drag the magnifier along
  const T = turnable(); if (T && !drag.scrub) T.hold();
});
// levels 4–6: the gene / part model turns under the pointer (see Turntable in anatomy.js)
function turnable() { if (level < 4) return null; const S = activeScene(); return S && S.turn ? S.turn : null; }
const touchEnd = (e) => { touches.delete(e.pointerId); if (pinch && touches.size < 2) { pinch = touches.size ? { ended: true } : null; } };
['pointerup', 'pointercancel'].forEach((k) => addEventListener(k, touchEnd, true));
el.addEventListener('pointermove', (e) => {
  if (touches.has(e.pointerId)) touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinch) {
    if (touches.size >= 2 && !pinch.ended && (level === 4 || level === 9) && !switching) { const p = pinchNow(), S = activeScene(); S.zoomBy(Math.log(p.d / pinch.d), p.x, p.y); S.panBy((pinch.x - p.x) * 0.05); pinch = p; }
    return;
  }
  lastPointer = { x: e.clientX, y: e.clientY };
  if (level !== 3) {
    const S = activeScene(); if (S) S.setPointer(e.clientX, e.clientY);
    if (drag) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.moved += Math.abs(dx) + Math.abs(dy);
      if (drag.scrub && drag.moved > 3) pieceS.scrub(e.clientX, e.clientY);
      const T = turnable(); if (T && !drag.scrub && drag.moved > 3) { const tn = performance.now(); T.drag(dx, dy, tn - drag.t); drag.t = tn; }
      if (level === 2 && drag.moved > 4) chromS.rotateBy(dx, dy);
      drag.x = e.clientX; drag.y = e.clientY;
    }
    return;
  }
  const tip = document.getElementById('tip');
  tip.style.transform = `translate(${e.clientX + 16}px, ${e.clientY + 14}px)`;
  if (drag) {
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
    if (drag.touch) { orbitBy(-dx * 0.006, 0); fVel = 0; f = clampF(f + dy * 0.16); tween = null; }
    else {
      // mouse: the strand follows the pointer — drag left and it swings left, drag up and it swings up — and keeps
      // turning a little on release
      orbitBy(-dx * 0.006, -dy * 0.006);
      const tn = performance.now(), dtm = Math.max(8, tn - drag.t); drag.t = tn;
      // release spin: smoothed pointer speed, capped so a quick flick glides a little (≤ ~20°) instead of spinning away
      rotA = THREE.MathUtils.clamp(rotA + (-dx * 0.006 / (dtm / 1000) - rotA) * 0.35, -ROT_MAX, ROT_MAX);
      rotB = THREE.MathUtils.clamp(rotB + (-dy * 0.006 / (dtm / 1000) - rotB) * 0.35, -ROT_MAX, ROT_MAX);
    }
  } else if (!pickPending) { pickPending = true; }
});
let pickPending = false;
// Gene labels sit over the strand and are dense: a press on one that moves more than a few pixels becomes a strand drag
// (pointer captured by the canvas from then on); a press that stays put is still a click that opens the gene.
let labelPress = null;
function labelDown(e) { if (level === 3 && e.pointerType === 'mouse' && e.button === 0) labelPress = { x: e.clientX, y: e.clientY, id: e.pointerId }; }
addEventListener('pointermove', (e) => {
  const p = labelPress; if (!p || e.pointerId !== p.id || drag || level !== 3) return;
  if (Math.abs(e.clientX - p.x) + Math.abs(e.clientY - p.y) < 6) return;
  labelPress = null;
  drag = { x: p.x, y: p.y, x0: p.x, y0: p.y, id: p.id, touch: false, moved: 7, t: performance.now() };
  rotA = rotB = 0; try { el.setPointerCapture(p.id); } catch (err) { /* pointer already released */ }
  el.style.cursor = 'grabbing'; dismissIntro();
}, true);
addEventListener('pointerup', () => { labelPress = null; }, true);
el.addEventListener('pointerup', (e) => {
  if (level !== 3) {
    if (level === 2 && chromS) chromS.release();
    const T = turnable(); if (T) T.release(!!drag && drag.moved >= 6 && performance.now() - drag.t <= 90);
    if (drag && drag.moved < 6) levelClick(e.clientX, e.clientY);
    drag = null; el.style.cursor = 'grab'; return;
  }
  if (drag && drag.moved < 6) {
    const p = pickAll(e.clientX, e.clientY), t = tileAt(e.clientX, e.clientY, p ? p.d : Infinity);
    if (t) goPlace({ c: t.c, a: t.s, b: t.e, kind: 'el', el: t }); else if (p && p.far) jumpTo(p.gi >= 0 ? gPos[p.gi] : p.s);
    else if (p && p.gi >= 0) goGene(p.gi);
    else if (p && p.gap) goPlace({ c: p.gap.c, a: p.gap.a, b: p.gap.b, kind: 'gap' });
  }
  if (!drag || drag.moved < 6 || drag.touch || performance.now() - drag.t > 90) rotA = rotB = 0;
  drag = null; el.style.cursor = hovered >= 0 ? 'pointer' : 'grab';
});
el.addEventListener('pointercancel', () => { if (level === 2 && chromS) chromS.release(); const T = turnable(); if (T) T.release(false); rotA = rotB = 0; drag = null; });
el.addEventListener('pointerleave', () => { if (level !== 3) { const S = activeScene(); if (S) S.setPointer(null); return; } if (!drag) { if (hoverTile) { hoverTile = null; document.getElementById('tip').style.display = 'none'; } setHover(-1); } });
window.addEventListener('wheel', (e) => {
  if (e.target.closest && e.target.closest('.glass')) return;
  e.preventDefault(); dismissIntro();
  if (level >= 5 && level !== 9) { if (!switching) activeScene().panBy((e.deltaY + e.deltaX) * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1) * 0.02, e.shiftKey); return; }
  if (level === 4 || level === 9) { // scroll or pinch zooms along the gene at the pointer; sideways scroll (or Shift) slides along it
    if (switching) return; const u = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1, dx = (e.shiftKey ? e.deltaY || e.deltaX : e.deltaX) * u, dy = e.shiftKey ? 0 : e.deltaY * u;
    const S = activeScene(); if (Math.abs(dx) > Math.abs(dy)) S.panBy(dx * 0.03); else if (dy) S.zoomBy(THREE.MathUtils.clamp(-dy * (e.ctrlKey ? 0.012 : 0.0026), -0.7, 0.7), e.clientX, e.clientY); return;
  }
  if (level === 2) { if (!switching) chromS.zoomBy(e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1), e.clientX, e.clientY); return; }
  if (level !== 3) return;
  const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
  // Ctrl/⌘ + wheel (also a trackpad pinch) zooms; the plain wheel travels along the strand
  if (e.ctrlKey || e.metaKey) { distT = THREE.MathUtils.clamp(distT + e.deltaY * unit * 0.04, 5, 34); return; }
  // at either end of a chromosome, scrolling on swims across the empty gap to the next (or previous) chromosome;
  // more scrolling the same way lets the swim carry on, scrolling the other way stops it
  const dir = Math.sign(e.deltaY);
  if (glide && tween) { if (dir === glide || !dir) return; }
  glide = 0;
  const c = chrAtS(f), n = c >= 0 && dir ? nextChr(c, dir) : -1;
  if (n >= 0 && (dir > 0 ? f >= chrEnd[c] - SWIM_EDGE : f <= chrStart[c] + SWIM_EDGE)) { swimTo(n, dir); return; }
  const boost = e.shiftKey ? 8 : 1;
  fVel += e.deltaY * unit * 0.0016 * boost * 60;
  tween = null;
}, { passive: false });
let glide = 0; // direction of a swim between chromosomes in progress (0 = none)
const SWIM_EDGE = 10;
function nextChr(c, d) { const i = segs.findIndex((sg) => sg.c === c), j = i + d; return i >= 0 && j >= 0 && j < segs.length ? segs[j].c : -1; }
function swimTo(n, dir) {
  fVel = 0; glide = dir;
  tween = { from: f, to: clampF(dir > 0 ? chrStart[n] + LEAD - 4 : chrEnd[n] - LEAD + 4), t0: performance.now(), dur: 2600 };
}
const keys = new Set();
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') { if (e.key === 'Escape') e.target.blur(); return; }
  if (e.key === '/') { e.preventDefault(); openSearch(); return; }
  if (e.key === 'Escape' || e.key === 'Backspace') { goBack(); return; }
  if (level === 3 && (e.key === ']' || e.key === 'n')) { stepGene(1); return; }
  if (level === 3 && (e.key === '[' || e.key === 'p')) { stepGene(-1); return; }
  if (level === 4 && /^[1-5]$/.test(e.key)) { stopIdx = +e.key - 1; renderExpr(); return; }
  if (level === 5 && lvPart === 'cds' && (e.key === 's' || e.key === 'S')) { toggleSplice(); return; }
  if ((level === 4 || level === 9) && geneKey(e)) return; if (level === 9 && (e.key === '[' || e.key === ']')) { enhStep(e.key === '[' ? -1 : 1); return; }
  if (level >= 5 && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !switching) { e.preventDefault(); const d = (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 8 : 2.2); activeScene().panBy(d, e.shiftKey); return; }
  if (level === 6 && (e.key === '[' || e.key === ']')) { stepPiece(e.key === '[' ? -1 : 1); return; }
  if (e.key === '0' && turnable()) { turnable().reset(); return; }
  if (level !== 3) return;
  if (e.key === '+' || e.key === '=') { strandZoom(-3); return; }
  if (e.key === '-' || e.key === '_') { strandZoom(3); return; }
  if (e.key === '0') { resetStrandView(); return; }
  keys.add(e.key); dismissIntro();
});
window.addEventListener('keyup', (e) => keys.delete(e.key));

function strandZoom(d) { distT = THREE.MathUtils.clamp(distT + d, 5, 34); }
function resetStrandView() {
  orbitQT.identity(); distT = 11.5; rotA = rotB = 0; // the slerp in the loop eases back the short way
}
function geneKey(e) {
  const S = activeScene(); if (e.key === '+' || e.key === '=') S.zoomBy(0.6); else if (e.key === '-' || e.key === '_') S.zoomBy(-0.6);
  else if (e.key === 'ArrowLeft') S.panBy(-6); else if (e.key === 'ArrowRight') S.panBy(6); else if (e.key === '0') S.resetView(); else return false;
  e.preventDefault(); return true;
}
document.querySelectorAll('#turnctl button').forEach((b) => b.addEventListener('click', (e) => {
  e.stopPropagation(); const z = b.dataset.z; if (level === 4 || level === 9) { const S = activeScene(); if (z === 'reset') S.resetView(); else S.zoomBy(z === 'in' ? 0.8 : -0.8); return; }
  const T = turnable(); if (T) T.reset();
}));
document.querySelectorAll('#strandctl button').forEach((b) => b.addEventListener('click', (e) => {
  e.stopPropagation();
  const z = b.dataset.z; if (z === 'in') strandZoom(-3); else if (z === 'out') strandZoom(3); else resetStrandView();
}));
function stepGene(d) {
  let k = selected >= 0 ? visIndexOf(selected) : nearestVisIndex(f);
  if (k < 0) k = nearestVisIndex(f);
  k = THREE.MathUtils.clamp(k + d, 0, vis.length - 1);
  highlightGene(vis[k], true);
}

// fly / warp
const warpEl = document.getElementById('warp');
function flyTo(s) {
  s = clampF(s);
  const d = Math.abs(s - f);
  fVel = 0;
  if (d > 1800) {
    warpEl.classList.add('on');
    setTimeout(() => {
      f = clampF(s - 90 * Math.sign(s - f || 1)); disposeAll();
      camSide = sideAt(f); cameraTargets(); camera.position.copy(posTmp); camLook.copy(lookTmp); camera.up.copy(upTmp);
      tween = { from: f, to: s, t0: performance.now() + 120, dur: 1300 };
      setTimeout(() => warpEl.classList.remove('on'), 140);
    }, 260);
  } else {
    tween = { from: f, to: s, t0: performance.now(), dur: THREE.MathUtils.clamp(d * 2.2, 500, 2200) };
  }
}
const ease = (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);

// ───────────────────────── selection & card ─────────────────────────
const card = document.getElementById('card');
function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function fmtLen(bp) { return bp < 1000 ? `${bp} bp` : bp < 1e6 ? `${(bp / 1000).toFixed(1)} kb` : `${(bp / 1e6).toFixed(2)} Mb`; }
const STOPS = [
  { v: -4, lab: '−4', fold: '1/16 of baseline', fill: 0.07, tone: 'down2', title: 'Strongly reduced' },
  { v: -2, lab: '−2', fold: '1/4 of baseline', fill: 0.28, tone: 'down1', title: 'Reduced' },
  { v: 0, lab: '0', fold: 'baseline', fill: 0.5, tone: 'base', title: 'Baseline' },
  { v: 2, lab: '+2', fold: '4× baseline', fill: 0.74, tone: 'up1', title: 'Raised' },
  { v: 4, lab: '+4', fold: '16× baseline', fill: 1, tone: 'up2', title: 'Strongly raised' },
];
let stopIdx = 2, curCard = null, cell = null;
const chrFirst = new Array(25).fill(-1);
const shardCache = new Map();
function loadShard(c) {
  if (!shardCache.has(c)) shardCache.set(c, get(`cards/${c}.json`).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).catch((e) => { shardCache.delete(c); throw e; }));
  return shardCache.get(c);
}
function renderExpr() {
  if (!card.querySelector('.meter')) return;
  const st = STOPS[stopIdx];
  card.querySelector('.meter-fill').style.width = `${st.fill * 100}%`;
  card.querySelector('.meter').dataset.tone = st.tone;
  card.querySelectorAll('.stop').forEach((b, i) => b.classList.toggle('on', i === stopIdx));
  const txt = curCard ? curCard.levels5[stopIdx] : 'Loading…';
  card.querySelector('.expr-read').innerHTML =
    `<div class="expr-title"><b>${st.title}</b><span>log₂FC ${st.lab} · ${st.fold}</span></div><p${curCard && curCard.uncharacterised && st.v !== 0 ? ' class="soft"' : ''}>${esc(txt)}</p>`;
  if (cell) cell.setLevel(stopIdx);
}
// the overlay's value for this gene: which of the five readings it is nearest to (baseline unless the change is significant)
function ovStop(gi) { return ov.sig[gi] ? THREE.MathUtils.clamp(Math.round(ov.lfc[gi] / 2) + 2, 0, 4) : 2; }
function fillOv(gi) {
  const chip = card.querySelector('.ovchip'), pin = card.querySelector('.meter-pin'), read = card.querySelector('.ovread'); if (!chip) return; if (read) read.remove();
  const o = ov && ov.say(gi); chip.hidden = !o; pin.hidden = true; if (!o) return;
  chip.className = 'ovchip ' + o.state; chip.innerHTML = `<b>${o.state === 'up' ? '▲ ' : o.state === 'down' ? '▼ ' : ''}${esc(o.t)}</b>${o.d ? `<span>${esc(o.d)}</span>` : ''}${ov.sim ? '<em>simulated example</em>' : ''}`; if (o.l == null) return;
  const l = THREE.MathUtils.clamp(o.l, -4, 4), F = STOPS.map((x) => x.fill), i = Math.min(3, Math.floor((l + 4) / 2)), at = F[i] + (F[i + 1] - F[i]) * ((l + 4) / 2 - i);
  pin.hidden = false; pin.style.left = `calc(3px + (100% - 6px) * ${at.toFixed(4)})`; pin.style.setProperty('--c', ov.css(gi)); pin.innerHTML = `<span>${signed(o.l, 1)}</span>`;
  const sig = o.state === 'up' || o.state === 'down', st = STOPS[ovStop(gi)];
  card.querySelector('.stops').insertAdjacentHTML('afterend', `<p class="ovread">${ov.sim ? 'Simulated value' : 'From your table'}: log₂FC ${signed(o.l)}, about ${foldText(o.l)}. ${sig ? `The reading below is the nearest of the five, ${st.lab}.` : 'It doesn’t pass your limits, so the reading below stays at baseline.'}</p>`);
}
function setLens(i) {
  lens = i;
  const sel = document.getElementById('lens'); if (sel) sel.value = String(i);
  document.getElementById('lensnav').classList.toggle('on', i >= 0);
  updateLensCount();
  disposeAll(); drawMinimap();
  if (selected >= 0) setHalo(selected);
  if (i >= 0 && !(selected >= 0 && inLens(selected))) {
    // travel to the nearest gene in the lens so something lights up straight away
    const k0 = nearestVisIndex(f); let best = -1;
    for (let d = 0; d < vis.length && best < 0; d++) {
      if (k0 + d < vis.length && inLens(vis[k0 + d])) best = k0 + d;
      else if (k0 - d >= 0 && inLens(vis[k0 - d])) best = k0 - d;
    }
    if (best >= 0 && Math.abs(pos[best] - f) > 30) flyTo(pos[best] - 6);
  }
}
function updateLensCount() {
  const el = document.getElementById('lenscount'); if (!el) return;
  if (lens < 0) { el.textContent = ''; return; }
  let n = 0; for (const gi of vis) if (inLens(gi)) n++;
  el.textContent = `${n.toLocaleString()} genes`;
}
function lensStep(d) {
  if (lens < 0) return;
  let k = selected >= 0 ? visIndexOf(selected) : nearestVisIndex(f);
  for (let j = k + d; j >= 0 && j < vis.length; j += d) if (inLens(vis[j])) { if (level === 3) highlightGene(vis[j], true); else goGene(vis[j]); return; }
}
function selectGene(gi, { fly = false } = {}) {
  if (gi < 0) return;
  ensureVis(gi);
  if (selected >= 0) tint(selected, restTint(selected));
  selected = gi; tint(gi, selTint(gi, 1.75)); setHalo(gi);
  if (fly) flyTo(gPos[gi]);
  const g = G[gi], grp = GROUPS[g[6]];
  const k = visIndexOf(gi);
  lvGene = gi;
  const prev = k > 0 ? vis[k - 1] : -1, next = k < vis.length - 1 ? vis[k + 1] : -1;
  const rel = chrMaxBp[g[2]] ? (g[3] / chrMaxBp[g[2]]) : 0;
  curCard = null; if (ov && ov.on) stopIdx = ovStop(gi);
  card.innerHTML = `
    <button class="x" aria-label="Close">×</button>
    <div class="kicker" style="--c:${grp.color}"><i></i>${esc(grp.label)}<em class="kind"></em></div>
    <h2>${esc(g[0])}</h2>
    <p class="fullname">${esc(g[8] || '')}${g[12] ? ` <span class="was">· also known as ${esc(g[12])}</span>` : ''}</p>
    <div class="ovchip" hidden></div>
    <section class="sec anat"><h3>Gene anatomy <span class="badge">Ensembl canonical</span></h3><div class="anat-list">Loading structure…</div><div class="anat-info"></div></section>
    <div class="chrbar"><div class="chrbar-track"><div class="chrbar-dot" style="left:${(rel * 100).toFixed(2)}%;--c:${grp.color}"></div></div>
      <div class="chrbar-lab"><span>${g[2] === MT ? 'mtDNA' : 'chr' + CHR[g[2]]}</span><span>${g[2] === MT ? (g[3] / 1000).toFixed(1) + ' kb' : (g[3] / 1e6).toFixed(2) + ' Mb'}</span></div></div>
    <section class="sec">
      <h3>What it does <span class="badge sumbadge"></span></h3>
      <p class="summary">Loading…</p>
      ${g[13] & 4 ? '<p class="summary pnote">The reference genome carries a version of this gene that can’t make the full protein. Some other people carry a version that can (GENCODE).</p>' : ''}
    </section>
    <section class="sec">
      <h3>Where it acts</h3>
      <div class="scene"><div class="scene-cap"></div></div>
      <div class="where"></div>
    </section>
    <section class="sec expr">
      <h3>If expression changes</h3>
      <div class="meter" data-tone="base"><div class="meter-fill"></div><div class="meter-pin" hidden></div></div>
      <div class="stops">${STOPS.map((s, i) => `<button class="stop" data-i="${i}">${s.lab}</button>`).join('')}</div>
      <div class="expr-read"></div>
      <p class="fc-note">Fold change refers to the gene’s RNA level versus baseline. Protein amount and activity usually follow, but not always.</p>
    </section>
    <dl class="facts">
      <div><dt>Location</dt><dd class="mono">${g[2] === MT ? 'MT' : 'chr' + CHR[g[2]]}:${g[3].toLocaleString()}–${g[4].toLocaleString()}</dd></div>
      <div><dt>Strand</dt><dd>${g[5] === 1 ? 'forward (+)' : 'reverse (−)'}</dd></div>
      <div><dt>Gene length</dt><dd>${fmtLen(g[4] - g[3] + 1)}</dd></div>
      <div><dt>Ensembl</dt><dd class="mono">${esc(g[1])}</dd></div>
    </dl>
    ${CURVED[g[0]] ? `<section class="sec"><h3>DNA that bends by itself</h3><p class="summary">${esc(CURVED[g[0]])}</p><p class="summary pnote bendpred"></p><button class="seebend">See the promoter bend ›</button></section>` : `<section class="sec bendsec" hidden><h3>DNA that bends by itself <span class="badge">predicted</span></h3><p class="summary pnote bendpred"></p></section>`}
    <dl class="facts more"></dl>
    <div class="hms"></div>
    <div class="nbrs">
      <button class="nb" data-g="${prev}" ${prev < 0 ? 'disabled' : ''}>← ${prev >= 0 ? esc(G[prev][0]) : ''}</button>
      <button class="nb" data-g="${next}" ${next < 0 ? 'disabled' : ''}>${next >= 0 ? esc(G[next][0]) : ''} →</button>
    </div>
    <section class="sec dlbox"></section>
    <div class="links">
      <a href="https://www.ensembl.org/Homo_sapiens/Gene/Summary?g=${esc(g[1])}" target="_blank" rel="noopener">Ensembl</a>
      <a href="https://www.genecards.org/cgi-bin/carddisp.pl?gene=${encodeURIComponent(g[0].replace('_PAR_Y', ''))}" target="_blank" rel="noopener">GeneCards</a>
      <a href="https://www.ncbi.nlm.nih.gov/gene/?term=${esc(g[1])}" target="_blank" rel="noopener">NCBI Gene</a>
    </div>
    <p class="source"></p>`;
  card.classList.add('open');
  card.scrollTop = 0;
  card.querySelector('.x').onclick = closeCard;
  fillAnatomy(gi);
  card.querySelectorAll('.stop').forEach((b) => b.onclick = () => { stopIdx = +b.dataset.i; renderExpr(); });
  card.querySelectorAll('.nb').forEach((b) => b.onclick = () => { const x = +b.dataset.g; if (x >= 0) goGene(x); });
  exportBox(card.querySelector('.dlbox'), { title: 'Download this gene', what: `Its place and exons, letters, RNA, enhancers, factor places, methylation and disease mutations, as tables with their sources.`, make: (t) => geneFiles(X, gi, t) });
  const sb = card.querySelector('.seebend'); if (sb) sb.onclick = () => goPart(gi, 'promoter');
  if (!cell) { try { cell = new CellScene(); } catch (e) { console.warn('cell scene unavailable', e); } }
  if (cell) cell.mount(card.querySelector('.scene'));
  fillOv(gi); renderExpr();
  loadShard(g[2]).then((recs) => {
    if (selected !== gi || level !== 4 || !card.querySelector('.kind')) return;
    const r = recs[gi - chrFirst[g[2]]] || {};
    curCard = composeCard(g, r);
    fillCard(g, r, curCard);
  }).catch(() => { const sm = card.querySelector('.anat ~ .sec .summary'); if (selected === gi && level === 4 && sm) sm.textContent = 'Could not load this gene’s details. Check your connection and click the gene again.'; });
  try { if (/^[A-Za-z0-9_-]+$/.test(g[0])) history.replaceState(null, '', '#' + g[0]); } catch (e) { /* ignore */ }
  dismissIntro();
}
function fillCard(g, r, c) {
  const grp = GROUPS[g[6]];
  card.querySelector('.kind').textContent = c.kindLabel && c.kindLabel.toLowerCase() !== grp.label.toLowerCase() ? c.kindLabel : '';
  if (r.n && g[6] === 'pc') card.querySelector('.fullname').textContent = r.n + (g[12] ? ` · also known as ${g[12]}` : '');
  card.querySelector('.summary').textContent = c.summary; { let e = card.querySelector('.pgstudy'); if (e) e.remove(); if (c.study) { e = document.createElement('p'); e.className = 'summary pgstudy'; e.innerHTML = `<b>One study reports:</b> ${esc(c.study[0])} <a href="https://pubmed.ncbi.nlm.nih.gov/${+c.study[1]}/" target="_blank" rel="noopener">Read it on PubMed</a>. <small>This is one study, not a settled fact.</small>`; card.querySelector('.summary').after(e); } }
  const bdg = card.querySelector('.sumbadge');
  bdg.textContent = c.curated ? 'Curated' : g[6] === 'pc' ? (r.u ? 'From UniProt' : '') : r.pm ? 'From a published study' : 'From genomic context';
  if (r.pg) { const q = r.pg.replace('~', ''), a = document.createElement('a'); a.href = `https://pubmed.ncbi.nlm.nih.gov/?term=${encodeURIComponent(q)}`; a.target = '_blank'; a.rel = 'noopener'; a.textContent = `Studies of ${q} (PubMed)`; card.querySelector('.links').prepend(a); }
  if (r.pm) { const a = document.createElement('a'); a.href = `https://pubmed.ncbi.nlm.nih.gov/${+r.pm}/`; a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'The study (PubMed)'; card.querySelector('.links').prepend(a); }
  bdg.className = 'badge sumbadge' + (c.curated ? ' cur' : '');
  card.querySelector('.where').innerHTML = c.where.map((w, i) => `<span class="wchip${i === 0 ? ' on' : ''}" style="--c:${grp.color}">${esc(w)}</span>`).join('') + (c.whereNote ? `<p class="mnote" style="flex-basis:100%;margin:4px 0 0">${c.whereNote}</p>` : '');
  card.querySelector('.scene-cap').textContent = c.where[0] || '';
  card.querySelector('.facts.more').innerHTML = (c.facts || []).map(([k, v]) => `<div class="wide"><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('');
  const hm = r.h || 0, chips = [];
  for (let i = 0; i < HALLMARKS.length; i++) if (hm >> i & 1) chips.push(`<button class="hchip" data-h="${i}">${esc(HALLMARKS[i])}</button>`);
  const cm = (G[selected >= 0 ? selected : 0][9] >> 12) & 15, cchips = [];
  for (let i = 0; i < 4; i++) if (cm >> i & 1) cchips.push(`<button class="hchip clk" data-h="${12 + i}">${esc(CLOCKS[i])}</button>`);
  card.querySelector('.hms').innerHTML = (chips.length ? `<h3>Hallmarks of ageing</h3><div class="hlist">${chips.join('')}</div>${c.curated ? '' : '<p class="mnote">Assigned by key words in the gene’s GO annotations, not by an ageing study.</p>'}` : '') + (cchips.length ? `<h3>Epigenetic clocks using CpGs in this gene</h3><div class="hlist">${cchips.join('')}</div>` : '');
  card.querySelectorAll('.hchip').forEach((b) => b.onclick = () => { const gi = selected; goStrand(gi, () => setLens(+b.dataset.h)); });
  card.querySelector('.source').textContent = c.source || (c.curated ? 'Curated summary written for this explorer.' : g[6] === 'pc' ? '' : 'Genomic context computed from GRCh38 gene coordinates.');
  if (cell) {
    cell.show(c.regions, grp.color);
    card.querySelectorAll('.wchip').forEach((b, i) => b.onclick = () => {
      card.querySelectorAll('.wchip').forEach((x, j) => x.classList.toggle('on', j === i));
      cell.show([c.regions[i], ...c.regions.filter((_, j) => j !== i)], grp.color); cell.setLevel(stopIdx);
      card.querySelector('.scene-cap').textContent = c.where[i];
    });
    cell.setLevel(stopIdx);
  }
  renderExpr();
}
// the overlay changed: redraw what it colours
function ovChanged(what) {
  backboneMat.roughness = ov.on ? 0.85 : 0.42; backboneMat.metalness = ov.on ? 0 : 0.25; rungMat.roughness = ov.on ? 0.85 : 0.5; nodeMat.roughness = ov.on ? 0.85 : 0.35; sleeveMat.roughness = ov.on ? 0.55 : 0.28; // matte, so highlights on unchanged DNA don't outshine the genes
  relayout(); if (karyo) { karyo.setOverlay(ov); chromS.setOverlay(ov, lvChr >= 0 ? genesFor(lvChr) : null); }
  if (what === 'clear') stopIdx = 2;
  if (level === 1) renderGenomeInfo(); else if (level === 2) renderChromInfo(lvChr); else if (level === 4 && lvGene >= 0) { if (ov.on) stopIdx = ovStop(lvGene); fillOv(lvGene); renderExpr(); }
  if (level === 3 && selected >= 0) tint(selected, selTint(selected, 1.75)); lastHudK = -1;
}
function closeCard() {
  if (level >= 4) { goBack(); return; }
  if (level === 1 || level === 2) { card.classList.remove('open'); return; }
  card.classList.remove('open'); if (place) { place = null; drawPlaceMark(); }
  if (selected >= 0) tint(selected, restTint(selected));
  selected = -1; setHalo(tourPrimary);
  try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* ignore */ }
}

// ───────────────────────── filters ─────────────────────────
function syncFilters() {
  document.querySelectorAll('.fchip[data-g]').forEach((c) => c.classList.toggle('off', !GROUPS[c.dataset.g].on));
  const a = document.getElementById('vlab'), b = document.getElementById('vanon'); if (a) { a.checked = VIEW.lab; b.checked = VIEW.anon; }
}
function relayout(keepGene) {
  // positions don't depend on the filters (see layout), so the view stays put; only which genes are drawn changes
  layout(); countChr(); disposeAll(); updateLensCount();
  if (selected >= 0 && level === 3 && !isVis(selected)) closeCard();
  if (keepGene != null && keepGene >= 0) f = clampF(gPos[keepGene]);
  if (selected >= 0) setHalo(selected);
  drawMinimap();
}
function buildFilters() {
  const host = document.getElementById('filters');
  const counts = {}; G.forEach((g) => counts[g[6]] = (counts[g[6]] || 0) + 1);
  host.innerHTML = Object.entries(GROUPS).map(([k, v]) =>
    `<button class="fchip" data-g="${k}" style="--c:${v.color}" title="${esc(v.sub)}"><i></i><span>${esc(v.label)}</span><b>${(counts[k] || 0).toLocaleString()}</b></button>`).join('')
    + `<label class="mtoggle vtoggle" title="The genes of the lab’s own RNA expression panel"><input type="checkbox" id="vlab"> <span>Lab panel only</span><b>${G.filter((g) => g[13] & 1).length.toLocaleString()}</b></label>
    <label class="mtoggle vtoggle" title="Known from their transcripts only; shown by their Ensembl or clone name"><input type="checkbox" id="vanon" checked> <span>Genes with no name yet</span><b>${G.filter((g) => g[13] & 2).length.toLocaleString()}</b></label>`;
  document.getElementById('vlab').onchange = (e) => { VIEW.lab = e.target.checked; relayout(); }; document.getElementById('vanon').onchange = (e) => { VIEW.anon = e.target.checked; relayout(); };
  host.querySelectorAll('.fchip').forEach((b) => b.onclick = () => {
    const k = b.dataset.g;
    const onCount = Object.values(GROUPS).filter((x) => x.on).length;
    if (GROUPS[k].on && onCount === 1) return;
    GROUPS[k].on = !GROUPS[k].on; syncFilters(); relayout();
  });
}
function buildLens() {
  const host = document.getElementById('lenswrap');
  host.innerHTML = `<label for="lens">Ageing lens</label>
    <select id="lens"><option value="-1">Off — show every gene</option>
      <optgroup label="Hallmarks of ageing">${HALLMARKS.map((h, i) => `<option value="${i}">${esc(h)}</option>`).join('')}</optgroup>
      <optgroup label="Epigenetic clocks — genes holding clock CpGs">${CLOCKS.map((h, i) => `<option value="${12 + i}">${esc(h)}</option>`).join('')}</optgroup></select>
    <div id="lensnav"><span id="lenscount"></span><button id="lprev" title="Previous gene in lens">‹ prev</button><button id="lnext" title="Next gene in lens">next ›</button></div>
    <label class="mtoggle"><input type="checkbox" id="methtog" checked> <span>Epigenetic-clock CpG sites</span><i class="lp up"></i><i class="lp dn"></i></label>
    <label class="mtoggle ctoggle"><input type="checkbox" id="chromtog"> <span>Histone marks (chromatin states)</span></label>
    <div id="chromleg" hidden>${CS_GROUPS.map((g) => `<div><i style="background:${g.c}"></i><span>${esc(g.n)}</span><em>${esc(g.m)}</em></div>`).join('')}<p>Roadmap Epigenomics chromatin states from five histone marks in GM12878 blood cells (the cell line of the fold), lifted to hg38. Unmarked (quiescent) DNA has no glow. One cell type: other tissues differ.</p></div>
    <label class="mtoggle ctoggle etoggle"><input type="checkbox" id="eltog"> <span>Regulatory elements (ENCODE)</span></label>
    <div id="elleg" hidden>${elLegend(elOff)}</div>`;
  document.getElementById('lens').onchange = (e) => setLens(+e.target.value);
  document.getElementById('methtog').onchange = (e) => { showMeth = e.target.checked; disposeAll(); };
  document.getElementById('chromtog').onchange = (e) => { showChrom = e.target.checked; document.getElementById('chromleg').hidden = !showChrom; disposeAll(); };
  document.getElementById('eltog').onchange = (e) => setEl(e.target.checked);
  document.getElementById('elleg').onclick = (e) => { const b = e.target.closest('[data-t]'); if (!b) return; const t = +b.dataset.t; if (elOff.has(t)) elOff.delete(t); else elOff.add(t); b.setAttribute('aria-pressed', String(!elOff.has(t))); tilesAll(); };
  document.getElementById('lprev').onclick = () => lensStep(-1);
  document.getElementById('lnext').onclick = () => lensStep(1);
}
function countChr() { chrCount.fill(0); vis.forEach((gi) => chrCount[G[gi][2]]++); }

// ───────────────────────── minimap ─────────────────────────
const mm = document.getElementById('minimap'), mmc = document.getElementById('mmcanvas'), mmDot = document.getElementById('mmdot'), mmTip = document.getElementById('mmtip');
let mmSpans = [];
function drawMinimap() {
  const W = mm.clientWidth - 28, H = 30, dpr = Math.min(2, window.devicePixelRatio || 1);
  mmc.width = W * dpr; mmc.height = H * dpr; mmc.style.width = W + 'px'; mmc.style.height = H + 'px';
  const ctx = mmc.getContext('2d'); ctx.scale(dpr, dpr); ctx.clearRect(0, 0, W, H);
  const present = []; for (let c = 0; c < 25; c++) if (!isNaN(chrStart[c])) present.push(c);
  const gap = 3, total = present.reduce((a, c) => a + (chrEnd[c] - chrStart[c]), 0);
  const avail = W - gap * (present.length - 1);
  let x = 0; mmSpans = [];
  present.forEach((c) => {
    const w = Math.max(6, (chrEnd[c] - chrStart[c]) / total * avail);
    mmSpans.push({ c, x, w });
    ctx.fillStyle = 'rgba(120,180,255,0.10)';
    roundRect(ctx, x, 3, w, H - 6, 4); ctx.fill();
    x += w + gap;
  });
  for (let k = 0; k < vis.length; k++) {
    const xx = sToX(pos[k]); if (xx == null) continue;
    const on = inLens(vis[k]);
    if (ov && ov.on) { const sg = ov.sig[vis[k]]; ctx.globalAlpha = sg ? (on ? 1 : 0.15) : 0.12; ctx.fillStyle = sg ? ovCss(ov.lfc[vis[k]]) : '#7f93ad'; if (sg) ctx.fillRect(xx, sg > 0 ? 4 : H / 2, 1.5, H / 2 - 4); else ctx.fillRect(xx, H / 2 - 1.5, 1, 3); continue; }
    ctx.globalAlpha = lens < 0 ? 0.55 : on ? 0.95 : 0.06;
    ctx.fillStyle = lens >= 0 && on ? '#ffffff' : GROUPS[G[vis[k]][6]].color; ctx.fillRect(xx, 7, 1, H - 14);
  }
  ctx.globalAlpha = 1;
  const labs = document.getElementById('mmlabels');
  labs.innerHTML = mmSpans.map((sp) => `<span style="left:${sp.x + sp.w / 2}px">${sp.w > 13 ? CHR[sp.c] : ''}</span>`).join('');
}
function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function sToX(s) {
  for (const sp of mmSpans) { const a = chrStart[sp.c], b = chrEnd[sp.c]; if (s >= a && s <= b) return sp.x + (s - a) / (b - a) * sp.w; }
  for (let i = 0; i < mmSpans.length - 1; i++) { const sp = mmSpans[i]; if (s > chrEnd[sp.c] && s < chrStart[mmSpans[i + 1].c]) return sp.x + sp.w + 1.5; }
  return null;
}
function xToS(x) {
  for (const sp of mmSpans) if (x >= sp.x - 1.5 && x <= sp.x + sp.w + 1.5) { const u = THREE.MathUtils.clamp((x - sp.x) / sp.w, 0, 1); return { s: chrStart[sp.c] + u * (chrEnd[sp.c] - chrStart[sp.c]), c: sp.c }; }
  return null;
}
mm.addEventListener('pointermove', (e) => {
  const r = mmc.getBoundingClientRect(); const hit = xToS(e.clientX - r.left);
  if (!hit) { mmTip.style.display = 'none'; return; }
  const gi = geneAtS(hit.s), g = G[gi], bp = Math.max(1, sToBp(hit.c, hit.s));
  mmTip.style.display = 'block'; mmTip.style.left = (e.clientX - r.left) + 'px';
  mmTip.innerHTML = `${hit.c === MT ? 'mtDNA · ' + (bp / 1000).toFixed(1) + ' kb' : 'chr' + CHR[hit.c] + ' · ' + (bp / 1e6).toFixed(1) + ' Mb'} · <b>${esc(g[0])}</b>`;
});
mm.addEventListener('pointerleave', () => mmTip.style.display = 'none');
mm.addEventListener('click', (e) => { const r = mmc.getBoundingClientRect(); const hit = xToS(e.clientX - r.left); if (hit) { dismissIntro(); flyTo(hit.s); } });

// ───────────────────────── search ─────────────────────────
const q = document.getElementById('q'), sug = document.getElementById('sug');
let lower = [];
let sugItems = [], sugIdx = 0;
// what was typed, if it isn't a gene: { icon colour, name, text, right, go } rows, shown first
let findT = 0, findTok = 0, findRows = [];
const bandGenes = (p) => { const n = genesIn(X, p.c, p.a, p.b).length; return `${n.toLocaleString()} gene${n === 1 ? '' : 's'}`; };
function findPlace(text) {
  const p = CHROMS && parsePlace(text, CHROMS); if (!p) { const L = geneList(text); return L ? [{ col: '#ffd27a', name: `${L.found.length} genes`, text: `Download their data as tables${L.missing.length ? ` · not found: ${L.missing.slice(0, 3).join(', ')}${L.missing.length > 3 ? ' …' : ''}` : ''}`, right: 'list', go: () => goList(text) }] : []; }
  const c = p.c == null ? '' : p.c === MT ? 'MT' : 'chr' + CHR[p.c], len = p.b - p.a + 1;
  if (p.kind === 'bad') return [{ col: '#ff8b98', name: 'Not here', text: p.say, right: '', go: null }];
  if (p.kind === 'chr') return [{ col: '#ffd27a', name: p.c === MT ? 'Mitochondrial DNA' : `Chromosome ${CHR[p.c]}`, text: `${chrTotal[p.c].toLocaleString()} genes`, right: c, go: () => goChromosome(p.c) }];
  if (p.kind === 'band') return [{ col: '#ffd27a', name: p.name, text: `Band · ${fmtLen(len)} · ${bandGenes(p)}`, right: c, go: () => goPlace(p) }];
  if (p.kind === 'place') { const G1 = genesIn(X, p.c, p.a, p.b); return [{ col: '#ffd27a', name: placeTitle(X, p), text: `${len === 1 ? 'Position' : `Region · ${fmtLen(len)}`} · ${G1.length === 1 ? `in ${G[G1[0]][0]}` : bandGenes(p)}`, right: '', go: () => goPlace(p) }]; }
  const id = p.kind === 'rs' ? `rs${p.n}` : `cg${String(p.n).padStart(8, '0')}`; return [{ col: '#ffd27a', name: id, text: 'Looking it up …', right: '', go: null, wait: p }];
}
async function findNumber(p) { // rs and cg numbers sit in files that are read when asked for
  const tok = ++findTok, id = p.kind === 'rs' ? `rs${p.n}` : `cg${String(p.n).padStart(8, '0')}`; let R;
  try { R = p.kind === 'rs' ? await findRs(p.n, CHROMS) : await findCg(p.n, CHROMS); } catch (e) { console.warn(e); if (tok === findTok) { findRows = [{ col: '#ff8b98', name: id, text: 'Could not be looked up. Check your connection and try again.', right: '', go: null }]; paintSug(); } return null; }
  if (tok !== findTok) return null; const x = R[0];
  if (!x) findRows = p.kind === 'rs' ? [{ col: '#ff8b98', name: id, text: 'Not in ClinVar or the GWAS Catalog. Look it up in dbSNP ›', right: '', url: `https://www.ncbi.nlm.nih.gov/snp/${id}` }] : [{ col: '#ff8b98', name: id, text: 'None of the 833,358 array CpGs here has this number.', right: '', go: null }];
  else { const g = genesIn(X, x.c, x.p, x.p)[0], w = g >= 0 ? `in ${G[g][0]}` : 'between genes', q2 = { c: x.c, a: x.p, b: x.p, kind: p.kind, ...(p.kind === 'rs' ? { rs: { n: p.n, clin: x.clin, gwas: x.gwas, also: R.length > 1 ? R.length : 0 } } : { cg: p.n }) };
    if (p.kind === 'cg') q2.b = x.p + 1; findRows = [{ col: '#ffd27a', name: id, text: `${p.kind === 'rs' ? `Variant ${w}${x.clin & 1 ? ' · ClinVar: pathogenic' : ''}${x.gwas ? ` · ${x.gwas.trait}` : ''}` : `CpG ${w}`}`, right: x.c === MT ? 'MT' : 'chr' + CHR[x.c], go: () => goPlace(q2) }]; }
  paintSug(); return findRows[0];
}
// a list of genes: at least two names, split by commas, semicolons or spaces, and at least half of them known
let nameMap = null;
function geneList(text) {
  const T = [...new Set(text.split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean))]; if (T.length < 2) return null;
  if (!nameMap) { nameMap = new Map(); G.forEach((g, i) => { if (g[12]) nameMap.set(g[12].toLowerCase(), i); }); G.forEach((g, i) => { nameMap.set(g[0].toLowerCase(), i); nameMap.set(g[1].toLowerCase(), i); }); }
  const found = [], missing = [], seen = new Set(); for (const t of T) { const i = nameMap.get(t.toLowerCase().replace(/^(ensg\d+)\.\d+$/, '$1')); if (i == null) missing.push(t); else if (!seen.has(i)) { seen.add(i); found.push(i); } }
  return found.length >= 2 && found.length >= missing.length ? { found, missing } : null;
}
let listWant = '';
function goList(text) { listWant = text; if (level === 1) renderGenomeInfo(); else goGenome(); setTimeout(() => { const e = card.querySelector('.listsec'); if (e) e.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, 60); }
function fillList() {
  const box = card.querySelector('.listsec'); if (!box) return; const L = CHROMS && listWant ? geneList(listWant) : null;
  box.innerHTML = `<h3>Data for a list of genes</h3><p class="summary">Paste names or Ensembl IDs, up to ${LISTMAX}.</p><textarea class="listin" rows="4" spellcheck="false" aria-label="Gene names" placeholder="TP53, BRCA1, SIRT1 …">${esc(listWant)}</textarea><p class="mnote listsay"></p><div class="dlbox"></div>`;
  const ta = box.querySelector('textarea'), sayEl = box.querySelector('.listsay'), dl = box.querySelector('.dlbox'), upd = () => {
    listWant = ta.value; const names = ta.value.trim(), r = names ? geneList(names) || (nameMap && nameMap.has(names.toLowerCase()) ? { found: [nameMap.get(names.toLowerCase())], missing: [] } : null) : null;
    sayEl.textContent = !names ? '' : !r ? 'No gene of this list is known here yet.' : `${r.found.length.toLocaleString()} found${r.missing.length ? `. Not found: ${r.missing.slice(0, 8).join(', ')}${r.missing.length > 8 ? ` and ${r.missing.length - 8} more` : ''}` : ''}${r.found.length > LISTMAX ? `. Only the first ${LISTMAX} are used` : ''}`;
    if (r) exportBox(dl, { title: '', what: 'One row per gene, with exons, RNA, promoter, enhancers and disease mutations.', make: (t) => listFiles(X, r.found.slice(0, LISTMAX), r.missing, t) }); else dl.innerHTML = '';
  }; let T = 0; ta.oninput = () => { clearTimeout(T); T = setTimeout(upd, 250); }; if (L || listWant) upd();
}
function runSearch() {
  const t = q.value.trim().toLowerCase(); findTok++; clearTimeout(findT); findRows = [];
  if (!t) { sug.style.display = 'none'; sugItems = []; return; }
  findRows = findPlace(q.value); if (findRows[0] && findRows[0].wait) { const w = findRows[0].wait; findT = setTimeout(() => findNumber(w), 320); }
  const exact = [], was = [], pre = [], con = []; // was: the name typed is the gene's old one
  for (let i = 0; i < G.length; i++) {
    const s = lower[i];
    if (s === t || G[i][1].toLowerCase() === t) exact.push(i);
    else if (G[i][12] && G[i][12].toLowerCase() === t) was.push(i);
    else if (s.startsWith(t)) pre.push(i);
    else if (t.length >= 3 && (s.includes(t) || (G[i][8] && G[i][8].toLowerCase().includes(t)))) con.push(i);
    if (exact.length + pre.length > 400) break;
  }
  pre.sort((a, b) => lower[a].length - lower[b].length || (lower[a] < lower[b] ? -1 : 1));
  sugGenes = findRows.length && !/^(\d+|x|y)[pq]$/.test(t) ? [] : exact.concat(was, pre, con).slice(0, 9); sugIdx = 0; paintSug();
}
let sugGenes = [];
function paintSug() {
  sugItems = findRows.concat(sugGenes); sugIdx = Math.min(sugIdx, Math.max(0, sugItems.length - 1));
  if (!sugItems.length) { sug.innerHTML = `<div class="none">Nothing found for “${esc(q.value)}”. Try a gene, a place such as chr7:156,791,000, a band such as 8q24, or an rs or cg number.</div>`; sug.style.display = 'block'; return; }
  sug.innerHTML = sugItems.map((gi, i) => {
    if (typeof gi === 'object') return `<div class="si pl${gi.go || gi.url ? '' : ' off'} ${i === sugIdx ? 'on' : ''}" data-i="${i}"><i style="background:${gi.col}"></i><b>${esc(gi.name)}</b><span>${esc(gi.text)}</span><em>${esc(gi.right)}</em></div>`;
    const g = G[gi];
    return `<div class="si ${i === sugIdx ? 'on' : ''}" data-i="${i}"><i style="background:${GROUPS[g[6]].color}"></i><b>${esc(g[0])}</b><span>${g[12] ? `also ${esc(g[12])} · ` : ''}${esc(g[8] || '')}</span><em>${ov && ov.on && ov.sig[gi] ? `<span style="color:${ov.css(gi)}">${ov.mark(gi)}</span> ` : ''}${g[2] === MT ? 'MT' : 'chr' + CHR[g[2]]}</em></div>`;
  }).join('');
  sug.style.display = 'block'; { const k = sugItems[Math.max(0, sugIdx)]; if (typeof k === 'number') ahead(k); }
  sug.querySelectorAll('.si').forEach((d) => d.onmousedown = (e) => { e.preventDefault(); pick(sugItems[+d.dataset.i]); });
}
function pick(x) {
  if (typeof x === 'object') { if (x.wait) { const w = x.wait; clearTimeout(findT); findNumber(w).then((r) => { if (r && r.go) pick(r); }); return; } if (x.url) { window.open(x.url, '_blank', 'noopener'); return; } if (!x.go) return; q.value = ''; findRows = []; sug.style.display = 'none'; closeSearch(); dismissIntro(); x.go(); return; }
  q.value = ''; sug.style.display = 'none'; closeSearch(); dismissIntro(); goGene(x);
}
// a pasted column of names keeps its separators
q.addEventListener('paste', (e) => { const t = (e.clipboardData || window.clipboardData).getData('text'); if (!/[\r\n\t]/.test(t)) return; e.preventDefault(); const v = t.trim().replace(/[\r\n\t]+/g, /^(chr)?[\dxymt]+\t\d+\t\d+/i.test(t.trim()) ? ' ' : ', '); q.setRangeText(v, q.selectionStart, q.selectionEnd, 'end'); runSearch(); });
// search lives behind the magnifier button on the breadcrumb bar (or the / key)
function openSearch() { document.body.classList.add('searching'); setTimeout(() => q.focus(), 0); }
function closeSearch() { document.body.classList.remove('searching'); q.blur(); }
document.getElementById('searchbtn').onclick = () => (document.body.classList.contains('searching') ? closeSearch() : openSearch());
q.addEventListener('keydown', (e) => { if (e.key === 'Escape') { q.value = ''; sug.style.display = 'none'; closeSearch(); } });
q.addEventListener('input', runSearch);
q.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault(); if (!sugItems.length) return;
    sugIdx = (sugIdx + (e.key === 'ArrowDown' ? 1 : -1) + sugItems.length) % sugItems.length;
    sug.querySelectorAll('.si').forEach((d, i) => d.classList.toggle('on', i === sugIdx));
  } else if (e.key === 'Enter') { if (sugItems.length) pick(sugItems[sugIdx]); }
});
q.addEventListener('blur', () => setTimeout(() => { sug.style.display = 'none'; if (!q.value && document.activeElement !== q) document.body.classList.remove('searching'); }, 140));
q.addEventListener('focus', () => { if (q.value) runSearch(); });

// ───────────────────────── HUD ─────────────────────────
const hudChr = document.getElementById('hud-chr'), hudPos = document.getElementById('hud-pos'), hudGene = document.getElementById('hud-gene');

// ───────────────────────── tour: things worth a look on the to-scale strand ─────────────────────────
// Each stop flies to a place on the strand, straightens the view, lights up the genes involved and shows a short caption.
// go: { g: gene to aim at, at: bp to aim at (default: the gene's start), back: units the camera stops short }
// genes whose DNA has experimentally mapped intrinsic bends (curved without any protein bound)
const CURVED = {
  MYC: 'Gel-mobility mapping found 12 intrinsic bend sites across MYC, roughly every 700 bp but less regular in its exons (Ohki et al. 1998, Nucleic Acids Res.). Before the gene, two curved stretches lie about 450 to 1,700 bases upstream of its P1 promoter; the 400 bases next to the promoter are unusually straight (Kumar & Leffak 1989, Nucleic Acids Res.). The bends drawn here are predicted, not these mapped ones: only 4 of the 12 mapped stretches hold a predicted bend, about as many as by chance.',
  HBB: 'Intrinsic bend sites recur about every 680 bp through the ε- and β-globin gene region; 5 were mapped around this gene (Wada-Kiyama & Kiyama 1996, DNA Res.). The authors suggest that such sites may help place nucleosomes rather than fold the DNA.',
  HBE1: 'Intrinsic bend sites recur about every 680 bp through the ε- and β-globin gene region; 10 were mapped around this gene (Wada-Kiyama & Kiyama 1996, DNA Res.). The authors suggest that such sites may help place nucleosomes rather than fold the DNA.',
  IGHM: 'Eleven intrinsic bend sites, about 650 bp apart, were mapped in the immunoglobulin μ locus; the row of sites runs on across the MYC–IGH rearrangements of three lymphoma cell lines (Ohki et al. 1998, Nucleic Acids Res.).',
};
const BEND_TRUST = 'How far to trust them: on 94,876 DNA pieces whose readiness to close into a loop was measured (Basu et al. 2020, Nature), the direction of a bend this strong lay within 45° of the measured one in 63–69% of pieces (25% by chance). But the model says little about how easily a piece loops (r = 0.1), and in MYC its bends mostly miss the sites mapped in gels.';
const BEND_INFO = 'Every base-pair step tilts the helix a little, by its own roll and tilt, and turns it by its own twist (the wedge model of Bolshoy, McNamara, Harrington & Trifonov 1991, PNAS; values as tabulated by Goodsell & Dickerson 1994). Steps that recur once per helical turn (~10.5 bp) add up — AA/TT steps in A-tracts most of all — and the DNA curves with no protein bound; out of phase, they cancel. The helix here is laid along that model’s path using this stretch’s real sequence; each pink V marks a predicted bend of 25° or more within 31 bp and is opened to that angle. ' + BEND_TRUST;
// full stretch drawn at level 4 (promoter … termination region): for the genes above, the model run on their bundled sequence;
// for every other gene, sites from ab/{chr}_{k}.json — the same model run over the whole genome (hg38, gencode/bends.c): all
// 8.1 M bends ≥ 25°, one file per 32 Mb, 4 base64 characters per bend (gap 12 bits, (deg−25)·2 6 bits, direction 6 bits; a gap
// of 4095 with the rest set means "no bend, keep going"). Directions are for the + strand and mirrored for − strand genes, whose
// sites also move by one base: read along the other strand, the model's peaks fall one base further on.
let bendData = null; const AB_BIN = 32e6, abFiles = new Map();
const B64V = new Uint8Array(128); 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'.split('').forEach((ch, i) => { B64V[ch.charCodeAt(0)] = i; });
function bendFile(c, k) {
  const key = `${c}_${k}`;
  if (!abFiles.has(key)) abFiles.set(key, get(`ab/${key}.json`).then((r) => { if (r.status === 404) return { d: '' }; if (!r.ok) throw new Error(r.status); return r.json(); }).then((j) => {
    const s = j.d, m = s.length >> 2, P = new Int32Array(m), D = new Uint8Array(m), A = new Uint8Array(m); let p = k * AB_BIN, n = 0;
    for (let i = 0; i < s.length; i += 4) {
      const v = B64V[s.charCodeAt(i)] << 18 | B64V[s.charCodeAt(i + 1)] << 12 | B64V[s.charCodeAt(i + 2)] << 6 | B64V[s.charCodeAt(i + 3)];
      p += v >> 12; if ((v & 4095) === 4095) continue; P[n] = p; D[n] = v >> 6 & 63; A[n++] = v & 63;
    }
    return { P: P.subarray(0, n), D: D.subarray(0, n), A: A.subarray(0, n) };
  }).catch((e) => { abFiles.delete(key); throw e; }));
  return abFiles.get(key);
}
// → { n, t: bp from the 5′ end of the stretch (ascending), d: degrees, au, av: direction, meanGap, maxDeg, len, mapped }
function bendOf(gi, st) {
  const g = G[gi], sym = g[0], fin = (o) => { let m = 0; for (const x of o.d) m = Math.max(m, x); return { min: BEND_MIN, maxDeg: m, meanGap: o.n > 1 ? (o.t[o.n - 1] - o.t[0]) / (o.n - 1) : 0, ...o }; };
  if (CURVED[sym]) {
    if (!bendData) bendData = loadJSON('bend.json');
    return bendData.then((B) => {
      const e = B && B[sym]; if (!e) return null; const m = bendModel(e.seq), S = m.sites;
      return { ...fin({ n: S.length, t: Float64Array.from(S, (x) => x.o), d: Float32Array.from(S, (x) => x.deg), au: Float32Array.from(S, (x) => x.au), av: Float32Array.from(S, (x) => x.av), len: e.seq.length, mapped: true }), maxDeg: m.maxDeg };
    });
  }
  const { regions, plus } = geneRegions(g, st), c = g[2], lo = Math.max(1, Math.min(...regions.map((r) => r.a))), hi = Math.min(CHROMS[c].len, Math.max(...regions.map((r) => r.b))), t5 = plus ? Math.min(...regions.map((r) => r.a)) : Math.max(...regions.map((r) => r.b));
  const ks = []; for (let k = Math.floor(lo / AB_BIN); k <= Math.floor(hi / AB_BIN); k++) ks.push(k);
  return Promise.all(ks.map((k) => bendFile(c, k))).then((F) => {
    const T = [], D = [], AU = [], AV = [];
    F.forEach(({ P, D: d, A }) => { for (let i = lowerBound(P, lo); i < P.length && P[i] <= hi; i++) { const a = (plus ? A[i] : (32 - A[i]) & 63) / 32 * Math.PI; T.push(plus ? P[i] - t5 : t5 - P[i] - 1); D.push(BEND_MIN + d[i] / 2); AU.push(Math.cos(a)); AV.push(Math.sin(a)); } });
    if (!plus) [T, D, AU, AV].forEach((x) => x.reverse());
    return fin({ n: T.length, t: Float64Array.from(T), d: Float32Array.from(D), au: Float32Array.from(AU), av: Float32Array.from(AV), len: hi - lo + 1, mapped: false });
  }).catch(() => null);
}
function fillBendPred(gi, bd) {
  const el = card.querySelector('.bendpred'); if (!el || lvGene !== gi) return; const sec = card.querySelector('.bendsec');
  if (!bd) { if (sec) { sec.hidden = false; el.textContent = 'The bend data for this gene could not be loaded. Check your connection and open the gene again.'; } return; }
  if (sec) sec.hidden = false;
  const kb = (bd.len / 1000).toFixed(1), many = bd.n > 1 ? `, on average ${Math.round(bd.meanGap).toLocaleString()} bp apart` : '';
  if (bd.mapped) {
    el.textContent = bd.n ? `Predicted from its sequence: ${bd.n} bend${bd.n > 1 ? 's' : ''} of ${bd.min}° or more along the ${kb} kb drawn here${many} — each marked by a pink V opened to its angle.`
      : `Predicted from its sequence: no bend reaches ${bd.min}° along the ${kb} kb drawn here (strongest ${Math.round(bd.maxDeg)}°), so the gene is drawn straight. The mapped sites may involve weaker bends or features this model doesn’t capture.`;
  } else el.textContent = bd.n
    ? `From its sequence alone, the wedge model predicts ${bd.n.toLocaleString()} bend${bd.n > 1 ? 's' : ''} of ${bd.min}° or more along the ${kb} kb drawn here${many}. The strip under the gene marks every one, taller for a sharper bend, and each pink V is opened to its bend’s angle. ${bd.n > 14 ? 'At full view the helix shows the major bends; zoom into a stretch and the rest appear, until every bend in view is drawn at its true spacing, angle and direction.' : 'The helix shows them all, each at its own angle and direction.'} Steps that recur once per helical turn — A·T runs most of all — add up, so the DNA curves with no protein bound. In a cell most of this DNA is also wound on nucleosomes, which these shapes leave out. ${BEND_TRUST}`
    : `From its sequence alone, the wedge model predicts no bend of ${bd.min}° or more along the ${kb} kb drawn here, so the gene is drawn straight. Weaker curvature isn’t drawn.`;
  if (bd.n) {
    const b = document.createElement('button'); b.className = 'seebend gostrong'; b.textContent = `Zoom to its strongest bend (${Math.round(bd.maxDeg)}°) ›`; el.after(b);
    b.onclick = () => { const i = geneS.strongest(); if (i >= 0) geneS.flyTo(geneS.S.t[i], 0.94); };
  }
}
const TOUR = [
  { title: 'A giant gene', sub: 'DMD · 2.24 Mb ≈ 16 turns of the helix', go: { g: 'DMD', back: 5 }, hi: ['DMD'],
    text: 'Dystrophin, the muscle protein missing in Duchenne muscular dystrophy, comes from one of the longest human genes: 2.24 Mb, about 16 turns of the helix at this scale. RNA polymerase needs roughly 16 hours to copy it once. Scroll forward to travel its length. Only RBFOX1 (2.47 Mb), CNTNAP2 and PTPRD are longer.' },
  { title: 'Genes inside a gene', sub: 'two microRNAs in DMD’s introns', go: { g: 'MIR3915', back: 7 }, hi: ['DMD', 'MIR3915', 'MIR548F5'],
    text: 'MIR3915 and MIR548F5 sit inside introns of DMD, on the same strand, so they ride the outer rail beside its sleeve, about 58 kb apart. Intronic microRNAs like these are often processed from introns that the host gene’s RNA splices out.' },
  { title: 'Read from both strands', sub: 'XIST and TSIX overlap by 8.6 kb', go: { g: 'XIST', at: 73815000, back: 3 }, hi: ['XIST', 'TSIX'],
    text: 'XIST (reverse strand) and TSIX (forward strand) overlap by 8.6 kb, so the same stretch of DNA is read in both directions: watch them on the two backbones. XIST RNA coats one of the two X chromosomes in female cells and silences it. In mice, Tsix keeps Xist off on the active X; in humans the role of TSIX is less clear.' },
  { title: 'The body plan, in gene order', sub: 'HOXA cluster · 11 genes in 107 kb', go: { g: 'HOXA1', back: 6 }, hi: ['HOXA1', 'HOXA2', 'HOXA3', 'HOXA4', 'HOXA5', 'HOXA6', 'HOXA7', 'HOXA9', 'HOXA10', 'HOXA11', 'HOXA13', 'HOTAIRM1', 'HOTTIP', 'HOXA-AS2', 'HOXA-AS3', 'HOXA10-AS', 'HOXA11-AS'],
    text: 'The 11 HOXA genes sit within about 107 kb. HOXA1, where you start, acts toward the head end of the embryo; HOXA13, at the far end, toward the tail and the tips of the fingers and toes. Along the cluster, genes are switched on in the same order as the body regions they shape (collinearity). Antisense lncRNAs such as HOTAIRM1 and HOTTIP are read from the other strand.' },
  { title: 'One gene, 48 copies', sub: 'SNORD115 repeats on chr15', go: { g: 'SNORD115-1', back: 5 }, hi: '^SNORD115-',
    text: '48 copies of the same 82-bp snoRNA gene, SNORD115, repeat about every 2 kb across 99 kb. Each copy is far smaller than its bead (they are enlarged to stay visible), so here they crowd onto the rails. The region is imprinted: only the father’s copy is used. SNORD115 helps control the RNA of the serotonin receptor HTR2C, and loss of the neighbouring SNORD116 copies is central to Prader–Willi syndrome.' },
  { title: 'Genes nested 22 deep', sub: 'protocadherins · 57 genes in 727 kb', go: { g: 'PCDHA1', back: -12 }, turn: 0.6, dist: 28, glow: 1, hi: '^PCDH[ABG]',
    text: 'The protocadherin clusters pack 57 genes into 727 kb, all on one strand. In the PCDHA and PCDHG clusters each gene has its own first exon and promoter but shares the same final exons, so their spans nest inside each other, up to 22 deep, and pile up into the thick, layered band you see here. Each neuron switches on a few at random, a molecular barcode that lets its own branches recognise and avoid each other.' },
  { title: 'DNA cut and rejoined', sub: 'IGH antibody locus · 91 segments', go: { g: 'IGHA2', back: 5 }, hi: { group: 'igtr', chr: 13, from: 105e6 },
    text: 'At the tip of chromosome 14, 91 antibody gene segments line up: the constant genes first (IGHA, IGHE, IGHG, IGHD, IGHM), then the J, D and a long run of V segments. In each developing B cell one V, one D and one J are joined and the DNA between them is cut out (V(D)J recombination); later, class switching swaps the constant gene. So this stretch is physically different in every B cell.' },
  { title: 'Genes that aren’t genes yet', sub: 'T-cell receptor α/δ locus · 114 segments', go: { g: 'TRDV2', back: 6 }, hi: '^TRD', glow: 1.5,
    text: 'The 412 antibody and T-cell receptor segments are listed here as their own type, not as protein-coding genes, because none is a complete gene in inherited DNA: a V, (D) and J segment must first be joined to a C segment inside a single B or T cell. Here on chromosome 14 the T-cell receptor δ segments (lit) sit inside the α locus, between its 45 V and 56 J segments, so a T cell that joins an α V to an α J cuts δ out. In RNA-seq, reads on these segments mostly reflect how many B, plasma or T cells are in the sample rather than changes in gene activity.' },
  { title: 'A compact circle', sub: 'mitochondrial DNA · 16.6 kb ring', go: { g: 'MT-TF', back: 6 }, hi: '^MT-T',
    text: 'The mitochondrial genome is a 16,569-bp ring with almost no space between its genes: 13 protein genes, 2 rRNA genes and 22 tRNA genes. The tRNA genes, lit up, sit between the others and mark where the long transcripts are cut apart. This ring is drawn 100× larger than the nuclear chromosomes (100 bp per unit) so its genes can be seen.' },
  { title: 'A longevity neighbourhood', sub: 'TOMM40 ends 92 bp before APOE', go: { g: 'TOMM40', back: 4 }, hi: ['TOMM40', 'APOE', 'APOC1'],
    text: 'TOMM40, APOE and APOC1 sit almost end to end on chromosome 19: TOMM40 stops just 92 bp before APOE starts. Variants of APOE (ε2, ε3, ε4) are the most consistently replicated genetic association with human longevity, and ε4 is the strongest common genetic risk factor for late-onset Alzheimer’s disease.' },
  { title: 'A chromosome folded on itself', sub: 'inactive X · superloops at DXZ4', go: { g: 'DANT1', back: 6 }, hi: ['DANT1', 'DANT2', 'FIRRE', 'XIST', 'NBDY'], dist: 20,
    text: 'The strands around you are other stretches of this same X chromosome. In female cells one X is silenced and folds into two huge domains that meet at the DXZ4 repeat, between DANT1 and DANT2. DXZ4 also loops out to touch FIRRE, the ICCE repeat inside NBDY, XIST and a site near 76 Mb, tens of Mb away along the DNA (Rao et al. 2014; Darrow et al. 2016). This X is drawn that way. Click a nearby strand to swim across to it.' },
  { title: 'DNA that bends by itself', sub: 'MYC · intrinsic curvature', go: { g: 'MYC', back: 4 }, hi: ['MYC'], action: { label: 'See MYC bend ›', part: null },
    text: 'Some DNA is curved before any protein binds: each base-pair step tilts the helix a little, and steps that recur once per turn add up (A·T runs most of all). Gel-mobility mapping found 12 bend sites across MYC, about 700 bp apart (Ohki et al. 1998). The kinks drawn on a gene are predictions: the standard wedge model, run on MYC’s own letters, gives 13 bends of 25° or more in 8.7 kb. They keep about the same spacing but mostly fall elsewhere: 4 of the 12 mapped stretches hold one, about as many as by chance. Open the gene to see them as kinks, or its promoter to watch the helix bend.' },
  { title: 'One letter, one disease', sub: 'HBB · the sickle-cell mutation', go: { g: 'HBB', back: 4 }, hi: ['HBB', 'HBD', 'HBG1', 'HBG2', 'HBE1'], action: { label: 'Swap the letter ›', mut: 15333 },
    text: 'HBB makes one half of adult haemoglobin. If a single A in its first exon becomes a T, the seventh codon calls for valine instead of glutamate, and the red cells of people with two such copies turn stiff and sickle-shaped when oxygen runs low. Its neighbours are sister genes: HBE1, HBG1 and HBG2 do the same job before birth. Open it to see the letter change.' },
  { title: 'The gene that guards the ends', sub: 'TERT · 1.25 Mb from the tip of 5p', go: { g: 'TERT', back: 5 }, hi: ['TERT'], action: { label: 'Fly to the telomere ›', telo: 'p' },
    text: 'TERT makes the working part of telomerase, the enzyme that adds TTAGGG repeats to chromosome ends. It happens to sit near an end itself: 1.25 Mb from the tip of chromosome 5. Most body cells keep it switched off, so their telomeres shorten as they divide. Fly on to the tip to see the repeats, and what age does to them.' },
  { title: 'A CpG that counts the years', action: { label: 'Watch it change with age ›', age: 11044644 }, sub: 'ELOVL2 · an ageing-clock CpG', go: { g: 'ELOVL2', at: 11044644, back: 5 }, hi: [], quiet: true, meth: true,
    text: 'The gold lollipop just upstream of ELOVL2 marks CpG cg16867657. Its methylation rises so steadily with age that it is one of the best single markers of age known, and it is part of the Hannum clock. Gold means more methylation here pushes the age estimate up.' },
];
let tourI = -1, tourSet = new Set(), tourS = 0, tourPrimary = -1, tourT0 = 0;
const _tourUp = new THREE.Vector3(0, 1, 0);
const tourEl = document.getElementById('tourcard');
function tourGenes(st) {
  if (Array.isArray(st.hi)) return st.hi.map((n) => lower.indexOf(n.toLowerCase())).filter((gi) => gi >= 0);
  if (typeof st.hi === 'string') { const re = new RegExp(st.hi); return G.map((g, i) => (re.test(g[0]) ? i : -1)).filter((gi) => gi >= 0); }
  const q = st.hi; return G.map((g, i) => (g[6] === q.group && g[2] === q.chr && g[3] >= q.from ? i : -1)).filter((gi) => gi >= 0);
}
let tourGlow = 1.6;
function restTint(gi) { return tourSet.has(gi) ? selTint(gi, tourGlow) : 1; } // a gene's glow when nothing points at it
function buildTour() {
  const box = document.getElementById('tourwrap'); if (!box) return;
  box.innerHTML = `<label>Worth a look on the strand</label><div class="tlist">${TOUR.map((st, i) => `<button class="tstop" data-i="${i}"><i>${i + 1}</i><b>${esc(st.title)}</b><span>${esc(st.sub)}</span></button>`).join('')}</div>`;
  box.querySelectorAll('.tstop').forEach((b) => b.onclick = () => tourGo(+b.dataset.i));
}
function tourGo(i) {
  if (level !== 3) return;
  const st = TOUR[i], main = lower.indexOf(st.go.g.toLowerCase()); if (main < 0) return;
  dismissIntro();
  const gs = tourGenes(st);
  // make sure every gene in the story is shown (a hidden gene type is switched back on)
  let need = false; for (const gi of gs.concat(main)) { if (!GROUPS[G[gi][6]].on) { GROUPS[G[gi][6]].on = true; need = true; } if (viewAllow(gi)) need = true; if (ov && !ov.shows(gi)) { ov.only = false; ov.render(); need = true; } }
  if (need) { syncFilters(); relayout(main); }
  if (st.meth && !showMeth) { showMeth = true; const t = document.getElementById('methtog'); if (t) t.checked = true; disposeAll(); }
  tourGlow = st.glow || 1.6;
  const old = [...tourSet]; tourSet = new Set(gs); old.forEach((gi) => { if (gi !== selected && gi !== hovered) tint(gi, restTint(gi)); });
  if (selected >= 0 && card.classList.contains('open')) closeCard();
  gs.forEach((gi) => tint(gi, restTint(gi)));
  tourI = i; tourPrimary = st.quiet ? -1 : main; setHalo(tourPrimary); // quiet stops leave the gene unlit so a small mark shows
  const c = G[main][2];
  tourS = clampF((typeof st.go.at === 'number' ? bpToS(c, st.go.at) : gS0[main]) - (st.go.back ?? 4));
  // straight view, or a stop's own side angle (a turn about the strand frame's up axis) and distance
  if (st.turn) orbitQT.setFromAxisAngle(_tourUp, st.turn); else orbitQT.identity();
  rotA = rotB = 0; distT = st.dist || 11.5;
  flyTo(tourS); tourT0 = performance.now();
  renderTour();
}
function renderTour() {
  document.querySelectorAll('.tstop').forEach((b) => b.classList.toggle('on', +b.dataset.i === tourI));
  document.body.classList.toggle('touring', tourI >= 0);
  if (tourI < 0) { tourEl.classList.remove('on'); return; }
  const st = TOUR[tourI];
  tourEl.innerHTML = `<button class="tx" aria-label="Close">×</button><div class="tk">Worth a look · ${tourI + 1} of ${TOUR.length}</div><h3>${esc(st.title)}</h3><p>${esc(st.text)}</p>
    ${st.action ? `<button class="tact">${esc(st.action.label)}</button>` : ''}
    <div class="tnav"><button data-d="-1" ${tourI === 0 ? 'disabled' : ''}>‹ Previous</button><button data-d="1" ${tourI === TOUR.length - 1 ? 'disabled' : ''}>Next ›</button></div>`;
  tourEl.classList.add('on');
  tourEl.querySelector('.tx').onclick = tourClose;
  tourEl.querySelectorAll('.tnav button').forEach((b) => b.onclick = () => tourGo(tourI + +b.dataset.d));
  const act = tourEl.querySelector('.tact');
  if (act) act.onclick = () => { const gi = lower.indexOf(st.go.g.toLowerCase()); tourClose(); if (gi >= 0) { if (st.action.mut) goMut(gi, st.action.mut, true); else if (st.action.telo) goTelo(G[gi][2], st.action.telo); else if (st.action.age) goAge(gi, st.action.age, 0); else if (st.action.part) goPart(gi, st.action.part); else goGene(gi); } };
}
function tourClose() {
  const old = [...tourSet]; tourSet = new Set(); tourI = -1;
  old.forEach((gi) => { if (gi !== selected && gi !== hovered) tint(gi, 1); });
  if (selected < 0) setHalo(-1);
  tourPrimary = -1;
  renderTour();
}

let lastHudK = -1;
function updateHud() {
  const xx = sToX(f); if (xx != null) mmDot.style.transform = `translateX(${xx}px)`;
  const gi = geneAtS(f); if (gi < 0) return;
  const c = G[gi][2], gap = gapAt(f, c), bp = THREE.MathUtils.clamp(Math.round(sToBp(c, f)), 1, CHROMS && CHROMS[c] ? CHROMS[c].len : Infinity), key = (gap ? 'g' + gap.k : gi) + '|' + Math.round(bp / (c === MT ? 100 : 1e4));
  if (key === lastHudK) return; lastHudK = key;
  const g = G[gi];
  if (level === 3 && c !== lvChr) { lvChr = c; updateCrumbs(); } // the breadcrumb follows you along the strand
  hudChr.textContent = c === MT ? 'mtDNA' : 'Chromosome ' + CHR[c];
  hudPos.textContent = c === MT ? `${(bp / 1000).toFixed(1)} kb` : `${(bp / 1e6).toFixed(2)} Mb`;
  hudGene.innerHTML = gap ? '<i style="background:#7f93ad"></i><b>no gene here</b>' : `<i style="background:${GROUPS[g[6]].color}"></i><b>${esc(g[0])}</b>`;
}


// ───────────────────────── zoom levels ─────────────────────────
// 1 genome (karyotype) · 2 chromosome · 3 DNA strand · 4 gene anatomy · 5 exons & introns
let level = 3, lvChr = -1, lvGene = -1, lvExon = -1, lvPart = 'cds', CHROMS = null;
let karyo = null, chromS = null, geneS = null, exonS = null, regionS = null, pieceS = null, teloS = null, atomS = null, enhS = null;
const chrTotal = new Array(25).fill(0);
const lvLayer = { 1: document.getElementById('lv1'), 2: document.getElementById('lv2'), 4: document.getElementById('lv4'), 5: document.getElementById('lv5'), 6: document.getElementById('lv6'), 7: document.getElementById('lv7'), 8: document.getElementById('lv8'), 9: document.getElementById('lv9'), 10: document.getElementById('lv10') };
const structCache = new Map(), seqCache = new Map(), stObj = new Map();
function loadJSON(url) { return get(url).then((r) => (r.ok ? r.json() : null)).catch(() => null); }
// a gene's files are asked for while the pointer still rests on it, so that it opens without waiting for them
let aheadT = 0, aheadGi = -1;
function ahead(gi, letters) {
  clearTimeout(aheadT); if (!(gi >= 0) || !G[gi] || (gi === aheadGi && !letters) || (navigator.connection && navigator.connection.saveData)) return; const c = G[gi][2], no = () => {};
  aheadT = setTimeout(() => { aheadGi = gi; loadShard(c).catch(no); structOf(gi).then((st) => st && Promise.all([bendOf(gi, st), ...(letters ? [intrOf(gi, st), st.cds ? seqOf(gi) : 0, ...['p', 't', 'u'].map((k) => dnaShard(k, c))] : [])])).catch(no); }, letters ? 60 : 160);
}
function structOf(gi) {
  const c = G[gi][2];
  if (!structCache.has(c)) structCache.set(c, loadJSON(`struct/${c}.json`));
  return structCache.get(c).then((a) => { const r = a && a[gi - chrFirst[c]]; if (!r) return null; if (!stObj.has(gi)) stObj.set(gi, { strand: r[0], exons: r[1], cds: r[2] || null }); return stObj.get(gi); });
}
function seqOf(gi) {
  const c = G[gi][2];
  if (!seqCache.has(c)) seqCache.set(c, loadJSON(`seq/${c}.json`));
  return seqCache.get(c).then((o) => { const r = o && o[gi - chrFirst[c]]; return r ? decode2bit(r[1], r[0]) : null; });
}
const methCache = new Map();
function methOf(gi) {
  const c = G[gi][2];
  if (!methCache.has(c)) methCache.set(c, loadJSON(`meth/${c}.json`));
  return methCache.get(c).then((o) => (o && o[gi - chrFirst[c]]) || null);
}
const isFree = () => (level === 6 || level === 8) && lvGene === FREE, noGene = () => lvGene < 0 && lvGene !== FREE; // FREE: DNA without a gene is open (freedna.js), G[FREE] its record
const rankOf = (n) => (n === 9 ? 3.5 : n); // the enhancers' level shows more of the DNA than the gene's own
function sceneOf(n) { return n === 1 ? karyo : n === 2 ? chromS : n === 4 ? geneS : n === 5 ? (lvPart === 'cds' ? exonS : regionS) : n === 6 ? pieceS : n === 7 ? teloS : n === 8 ? atomS : n === 9 ? enhS : null; }
function activeScene() { return sceneOf(level); }

async function setupLevels() {
  karyo = new KaryoScene(CHROMS, lvLayer[1], (c) => goChromosome(c));
  await breathe(); chromS = new ChromScene(CHROMS, lvLayer[2]);
  chromS.onGene = (gi) => goStrand(gi);
  chromS.bandInfo = chromBandHTML; chromS.canvas = renderer.domElement; chromS.renderer = renderer;
  minimiser(chromS.cutCap, foldable(chromS.cutCap, { edge: 'bottom', shown: () => level === 2 && +chromS.cutCap.style.opacity > 0.5, gapR: 62, label: 'note' }), '.cx', 'note');
  ov = new Overlay({ G, slot: document.getElementById('ovslot'), onChange: ovChanged, go: (gi) => { if (level === 3) { ensureVis(gi); highlightGene(gi, true); } else if (level >= 4) goGene(gi); else goStrand(gi); } });
  await breathe(); geneS = new GeneScene(lvLayer[4], onRegion);
  geneS.onCpG = (j) => showCpG(j);
  geneS.onWindow = (t) => { const w = document.getElementById('gwin'); w.textContent = t; w.hidden = !t || level !== 4; };
  exonS = new ExonScene(lvLayer[5], (p) => goPiece(lvGene, p));
  pieceS = new PieceScene(lvLayer[7], { onPos: onPiecePos, onStep: stepPiece });
  pieceS.onBase = (o) => goAtoms(o); atomS = new AtomScene(lvLayer[9], { onBase: () => { if (level === 8) atomPanel(); }, onStep: stepAtoms, onMeth: atomMeth, onAa: () => atomShow('.atomaa') });
  enhS = new EnhScene(lvLayer[10], { onPick: (i) => enhPick(i), onGene: (gi) => goEnh(gi, { keep: true }), onState: () => enhButtons() });
  chromS.onTip = (arm) => goTelo(lvChr, arm);
  await breathe(); teloS = new TeloScene(lvLayer[8], { onBack: () => goBack(), onProtein: (g) => { if (hasGene(g)) goGene(lower.indexOf(g.toLowerCase())); }, onState: () => teloButtons() });
  await breathe(); regionS = new RegionScene(lvLayer[6], (p) => onRegionPos(p)); regionS.onBase = (o) => goAtomsPart(o);
  document.getElementById('crumbs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-lv]'); if (!b) return;
    const n = +b.dataset.lv;
    if (n === 1) goGenome(); else if (n === 2) goChromosome(lvChr); else if (n === 3 && isFree()) leaveFree(); else if (n === 3) goStrand(lvGene >= 0 ? lvGene : -1); else if (n === 4) goGene(lvGene); else if (n === 5 && level === 8 && lvPart !== 'cds') goBack(); else if (n === 5 && (level === 6 || level === 8)) goExons(lvGene, lvPiece); else if (n === 6 && level === 8) goBack();
  });
  document.getElementById('backbtn').onclick = goBack;
}
function layerOf(n) { const S = sceneOf(n); return n === 3 ? labelHost : S ? S.layer : null; }
function setLevelNow(n, keep) {
  nbrEl.style.display = 'none';
  if (n !== 7) ageBar.setTelo(false);
  level = n; document.body.dataset.level = String(n); document.body.classList.toggle('free', isFree()); ov.place(n);
  const act = layerOf(n);
  for (const k in lvLayer) lvLayer[k].style.display = (lvLayer[k] === act || lvLayer[k] === keep) ? 'block' : 'none';
  labelHost.style.display = keep === labelHost ? 'block' : '';
  document.getElementById('tip').style.display = 'none';
  const S = activeScene(); if (S) S.setPointer(null);
  if (n !== 3) { setHover(-1); }
  card.classList.remove('fresh'); void card.offsetWidth; card.classList.add('fresh');
  updateCrumbs(); flashHint();
}

// ───────── zoom transitions ─────────
// The outgoing level's last frame is frozen into a texture; the incoming level renders live. Both are drawn
// through one zoom about the object that was clicked: going deeper, the old view magnifies into that object
// while the new level grows out of it; going back, the reverse. HTML labels of both levels get the same
// transform, so they ride along with the pictures.
const TRV = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const blitQuad = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { t: { value: null } }, vertexShader: TRV, depthTest: false, depthWrite: false,
  fragmentShader: `uniform sampler2D t; varying vec2 vUv; void main(){ gl_FragColor = texture2D(t, vUv); }` }));
const zoomQuad = new FullScreenQuad(new THREE.ShaderMaterial({
  depthTest: false, depthWrite: false,
  uniforms: { tP: { value: null }, tC: { value: null }, res: { value: new THREE.Vector2() }, F: { value: new THREE.Vector2() }, C: { value: new THREE.Vector2() }, T: { value: new THREE.Vector2() },
    Z: { value: 1 }, K: { value: 3 }, a: { value: 0 }, blur: { value: 0 }, bg: { value: new THREE.Vector3(3 / 255, 20 / 255, 42 / 255) } },
  vertexShader: TRV,
  fragmentShader: `uniform sampler2D tP, tC; uniform vec2 res, F, C, T; uniform float Z, K, a, blur; uniform vec3 bg; varying vec2 vUv;
    float inside(vec2 uv, float w){ vec2 e = min(uv, 1.0 - uv) * res / min(res.x, res.y); return smoothstep(0.0, w, min(e.x, e.y)); }
    void main(){
      vec2 p = vUv * res;
      vec2 up = (F + (p - T) / Z) / res, f = F / res;
      vec3 cp = vec3(0.0);
      for (int i = 0; i < 8; i++) { vec2 q = f + (up - f) * (1.0 - blur * float(i) * 0.012); cp += texture2D(tP, clamp(q, 0.0, 1.0)).rgb; }
      cp = mix(bg, cp / 8.0, inside(up, 0.004));
      vec2 uc = (C + (p - T) * K / Z) / res;
      vec3 cc = texture2D(tC, clamp(uc, 0.0, 1.0)).rgb;
      float m = a * inside(uc, 0.05);
      gl_FragColor = vec4(mix(cp, cc, m), 1.0);
    }` }));
let rtFrozen = null;
function frozenTarget() {
  const v = renderer.getDrawingBufferSize(new THREE.Vector2());
  if (!rtFrozen || rtFrozen.width !== v.x || rtFrozen.height !== v.y) { if (rtFrozen) rtFrozen.dispose(); rtFrozen = new THREE.WebGLRenderTarget(v.x, v.y, { type: THREE.HalfFloatType }); }
  return rtFrozen;
}
function renderLevelToTexture(n) {
  glow.renderToScreen = false; const x = drawLevel(n); glow.renderToScreen = true; return x;
}
function captureFrame() {
  const t = renderLevelToTexture(level), rt = frozenTarget();
  blitQuad.material.uniforms.t.value = t;
  renderer.setRenderTarget(rt); blitQuad.render(renderer); renderer.setRenderTarget(null);
  return rt.texture;
}
const smooth01 = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
const sstep = (a, b, x) => smooth01((x - a) / (b - a));
function cardShown() { return card.classList.contains('open') && !card.classList.contains('sf-collapsed'); }
function viewCenter() { const side = cardShown() && innerWidth > 900; return { x: side ? (innerWidth - 410) / 2 : innerWidth / 2, y: innerHeight / 2 + 10 }; }
function projCss(v, cam) { cam.updateMatrixWorld(); const p = v.clone().project(cam); return { x: (p.x * 0.5 + 0.5) * innerWidth, y: (-p.y * 0.5 + 0.5) * innerHeight }; }
// where, inside level n, the next level down lives (the point to magnify into)
function focusIn(n, tg) {
  try {
    if (n === 1) { const o = karyo.screenOf(tg.c ?? (tg.gi >= 0 ? G[tg.gi][2] : lvChr)); if (o) return o; }
    if (n === 2 && tg.tip) return chromS.screenOf(tg.tip === 'p' ? 0 : CHROMS[tg.c].len);
    if (n === 2 && tg.bp != null) return chromS.screenOf(tg.bp);
    if (n === 2) { const gi = tg.gi; return chromS.screenOf(gi >= 0 && !tg.atStart ? (G[gi][3] + G[gi][4]) / 2 : null); }
    if (n === 3) { const gi = tg.gi >= 0 ? tg.gi : selected; if (isVis(gi)) { const o = projCss(bbPoint(strandK(gi), gPos[gi], new THREE.Vector3()), camera); if (o.x > 0 && o.x < innerWidth && o.y > 0 && o.y < innerHeight) return o; } }
    if (n === 9) return enhS.screenOfGene();
    if (n === 4) return geneS.screenOfRegion(tg.part || 'cds');
    if (n === 6 && tg.base != null) return pieceS.screenOfBase(tg.base);
    if (n === 5) return tg.piece >= 0 && lvPart === 'cds' ? exonS.screenOfPiece(tg.piece) : activeScene().screenCenter();
  } catch (e) { /* fall through */ }
  return viewCenter();
}
// the middle of level n's main object, on screen (what the zoom lands on)
function anchorIn(n, tg) {
  try {
    if (n === 1) return projCss(new THREE.Vector3(0, 0, 0), karyo.camera);
    if (n === 2) return chromS.screenOf(null);
    if (n === 3) return focusIn(3, tg);
    if (n === 4) return geneS.screenCenter();
    if (n >= 5) return activeScene().screenCenter();
  } catch (e) { /* fall through */ }
  return viewCenter();
}
const PAIR_K = { 1: 4, 2: 5, 3: 4, 4: 3, 5: 4, 6: 2.5, 7: 2.5 }; // zoom factor from level n to n+1
function zoomK(a, b) { const lo = Math.min(a, b), hi = Math.max(a, b); let k = 1; for (let n = lo; n < hi; n++) k *= PAIR_K[n]; return Math.min(k, 7); }
let switching = false, trans = null;
const reduceMotion = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
function goLevel(n, setup, tg = {}) {
  if (switching) return; switching = true;
  const from = level, dir = Math.sign(rankOf(n) - rankOf(from));
  let frozen = null, F0 = null, C0 = null;
  try {
    frozen = captureFrame();
    if (dir > 0) F0 = focusIn(from, tg); else if (dir < 0) C0 = anchorIn(from, tg);
    if (from === 1 && dir > 0 && tg.c != null) karyo.picked = tg.c;
  } catch (e) { console.error(e); frozen = null; }
  const fromLayer = layerOf(from);
  try { setup && setup(); } catch (e) { console.error(e); }
  if (karyo) karyo.picked = -1;
  const toLayer = layerOf(n);
  setLevelNow(n, fromLayer !== toLayer ? fromLayer : null);
  if (n === 3) { drawMinimap(); lastHudK = -1; }
  if (!frozen) { if (fromLayer && fromLayer !== toLayer) fromLayer.style.display = n === 3 && fromLayer === labelHost ? '' : 'none'; switching = false; return; }
  const rm = reduceMotion();
  trans = { from, to: n, dir: rm ? 0 : dir, frozen, F0, C0, tg, K: n === 9 || from === 9 ? 4 : zoomK(from, n), fromLayer, toLayer, t0: performance.now(), dur: (rm ? 300 : dir > 0 ? 1000 : dir < 0 ? 850 : 420) * (window.__tscale || 1) };
}
function setLayerXf(L, origin, tx, ty, s, o) {
  if (!L) return;
  L.style.transformOrigin = `${origin.x}px ${origin.y}px`;
  L.style.transform = `translate(${tx}px,${ty}px) scale(${s})`;
  L.style.opacity = o;
}
function clearLayerXf(L) { if (!L) return; L.style.transform = ''; L.style.transformOrigin = ''; L.style.opacity = ''; }
function transFrame(dt, now) {
  const tr = trans;
  const u = Math.min(1, (now - tr.t0) / tr.dur);
  stepLevel(level, dt, now);
  const live = renderLevelToTexture(level);
  const pr = renderer.getPixelRatio(), H = innerHeight;
  const gl = (o) => new THREE.Vector2(o.x * pr, (H - o.y) * pr);
  const U = zoomQuad.material.uniforms;
  let d, F, C, K = tr.K, parentL, childL;
  if (tr.dir > 0) { d = ease(u); F = tr.F0; C = anchorIn(level, tr.tg); U.tP.value = tr.frozen; U.tC.value = live; parentL = tr.fromLayer; childL = tr.toLayer; }
  else if (tr.dir < 0) { d = 1 - ease(u); F = focusIn(level, tr.tg); C = tr.C0; U.tP.value = live; U.tC.value = tr.frozen; parentL = tr.toLayer; childL = tr.fromLayer; }
  else { d = ease(u); K = 1; F = C = viewCenter(); U.tP.value = tr.frozen; U.tC.value = live; parentL = tr.fromLayer; childL = tr.toLayer; }
  const Z = Math.pow(K, d), k01 = K > 1 ? (Z - 1) / (K - 1) : d;
  const T = { x: F.x + (C.x - F.x) * smooth01(k01), y: F.y + (C.y - F.y) * smooth01(k01) };
  const a = K > 1 ? sstep(0.28, 0.78, d) : d;
  U.res.value.set(innerWidth * pr, H * pr); U.F.value.copy(gl(F)); U.C.value.copy(gl(C)); U.T.value.copy(gl(T));
  U.Z.value = Z; U.K.value = K; U.a.value = a; U.blur.value = K > 1 ? Math.sin(Math.PI * d) * 1.2 : 0;
  renderer.setRenderTarget(null); zoomQuad.render(renderer);
  if (tr.fromLayer !== tr.toLayer) {
    setLayerXf(parentL, F, T.x - F.x, T.y - F.y, Z, 1 - sstep(0.1, 0.5, d));
    setLayerXf(childL, C, T.x - C.x, T.y - C.y, Z / K, sstep(0.5, 0.95, d));
  }
  if (u >= 1) endTransition();
}
function endTransition() {
  const tr = trans; trans = null; switching = false;
  clearLayerXf(tr.fromLayer); clearLayerXf(tr.toLayer);
  if (tr.fromLayer && tr.fromLayer !== tr.toLayer) tr.fromLayer.style.display = tr.fromLayer === labelHost ? '' : 'none';
}

function goBack() {
  if (level === 9) goGene(lvGene);
  else if (level === 7) { const c = lvChr, a = chrFirst[c]; if (teloFrom === 3) goStrand(lvArm === 'p' ? a : a + chrTotal[c] - 1); else if (teloFrom === 1) goGenome(); else goChromosome(c, { tip: lvArm }); }
  else if (isFree()) { if (level === 6) leaveFree(); else openFree(atomS.P, Math.round(atomS.cT), { base: Math.round(atomS.cT) }); }
  else if (level === 8) { const P = atomS.P, o = Math.round(atomS.cT), u = atomUtr(P, o); if (P.part || u >= 0) goPart(lvGene, lvPart, P.part ? o : u); else goPiece(lvGene, P.p, o, false, { base: o }); }
  else if (level === 6) goExons(lvGene, lvPiece);
  else if (level === 5) goGene(lvGene, { part: lvPart });
  else if (level === 4) goStrand(lvGene);
  else if (level === 3) { const k = nearestVisIndex(f); const gi = vis.length ? vis[k] : -1; goChromosome(gi >= 0 ? G[gi][2] : 0, { gi }); }
  else if (level === 2) goGenome();
}
// the hint pill says how to use each level, then gets out of the way
let hintT = 0;
function flashHint() { const h = document.getElementById('lvhint'); h.classList.remove('quiet'); clearTimeout(hintT); hintT = setTimeout(() => h.classList.add('quiet'), 5500); }
function updateCrumbs() {
  const c = lvChr >= 0 ? (lvChr === MT ? 'mtDNA' : (level >= 6 && innerWidth < 1500 ? 'Chr ' : 'Chromosome ') + CHR[lvChr]) : '';
  const items = [[1, 'Genome']], tight = level === 8 && innerWidth < 1500;
  if (level >= 2 && lvChr >= 0) items.push([2, c]);
  if (level === 7) items.push([7, `Telomere · ${lvArm === 'p' ? 'short' : 'long'} arm`]);
  else if (level >= 3) items.push([3, tight ? 'Strand' : 'DNA strand']);
  if (level >= 4 && lvGene >= 0) items.push([4, G[lvGene][0]]);
  if (level === 9) items.push([9, 'Enhancers']);
  if (isFree()) items.push([6, tight || innerWidth < 1200 ? (curPiece.longer.length ? 'Outside' : 'No gene') : curPiece.nm]); else if (level >= 5 && level !== 7 && level !== 9) items.push([5, lvPart === 'cds' ? (tight ? 'Exons' : 'Exons & introns') : REGION_TITLE[lvPart]]);
  if ((level === 6 || level === 8) && lvPiece >= 0 && !isFree()) items.push([6, pieceName(lvPiece)]); if (level === 8) items.push([8, atomCrumb()]);
  document.getElementById('crumbs').innerHTML = items.map(([n, t], i) => `${i ? '<i>›</i>' : ''}<button data-lv="${n}" class="${n === level ? 'on' : ''}">${esc(t)}</button>`).join('');
  { const cb = document.getElementById('crumbs'); cb.scrollLeft = cb.scrollWidth; } // on a narrow screen the level you are on stays in sight
  { const w = document.getElementById('gwin'), on = level === 4 && geneS && geneS.zoomed; w.hidden = !on; if (on) w.textContent = geneS.where || ''; }
  document.getElementById('backbtn').style.visibility = level > 1 ? 'visible' : 'hidden';
  const hint = document.getElementById('lvhint');
  hint.textContent = ['', 'Hover a chromosome to bring it forward · click to zoom in', 'Point at a gene to see what it is · click it to enter the DNA · drag to turn · scroll to zoom', 'Drag to turn the strand · scroll to travel along it, and on to the next chromosome · Ctrl+scroll or +/− to zoom · click a gene to open it',
    'Scroll to zoom into a stretch of the gene · drag to turn it · click a part to open it · 0 or ⟲ resets the view', lvPart === 'cds' ? 'Click an exon or intron to see its DNA in 3D · drag to turn · scroll to move along · press S to splice' : 'Scroll to slide the magnifier along the sequence · click the track to jump there · click a letter to see its atoms',
    'Scroll to read on, and past an end to the next piece · drag along the overview to travel fast · click a letter to see its atoms', '', 'Scroll or ← → to go on, base by base · drag to turn it · click a methyl group, an amino acid or another pair', 'Scroll to zoom · Shift+scroll or ← → to move along · click an enhancer or a gene · drag to turn'][level];
}

// ── level 1 ──
function goGenome() { const c = lvChr; goLevel(1, () => { lvChr = -1; renderGenomeInfo(); }, { c }); }
function ovGenomeHTML() {
  if (!ov || !ov.on) return ''; const P = ov.perChr, mx = Math.max(1, ...P.map((x) => Math.max(x[0], x[1]))), tot = chrTotal;
  return `<section class="sec"><h3>${ov.sim ? 'Simulated example' : 'Your table'}, by chromosome</h3><div class="ovbars">${P.map(([u, d], c) => (u + d || c < 24 ? `<button data-c="${c}" title="${u} up, ${d} down of ${tot[c].toLocaleString()} genes"><i>${d ? `<em>${d}</em>` : ''}<u class="d" style="width:${(d / mx * 100).toFixed(1)}%"></u></i><b>${c === MT ? 'mt' : CHR[c]}</b><i><u class="u" style="width:${(u / mx * 100).toFixed(1)}%"></u>${u ? `<em>${u}</em>` : ''}</i></button>` : '')).join('')}</div><p class="ovcap"><span class="d">◀ down</span><span class="u">up ▶</span></p></section>`;
}
function ovChromHTML(c) {
  if (!ov || !ov.on) return ''; const a = chrFirst[c], b = a + chrTotal[c], S = []; for (let i = a; i < b; i++) if (ov.sig[i]) S.push(i); S.sort((x, y) => Math.abs(ov.lfc[y]) - Math.abs(ov.lfc[x])); const [u, d] = ov.perChr[c];
  return `<section class="sec"><h3>${ov.sim ? 'Simulated example' : 'Your table'}, this chromosome</h3><p class="summary"><b class="ovu">▲ ${u} up</b> · <b class="ovd">▼ ${d} down</b> of ${chrTotal[c].toLocaleString()} genes${S.length ? '. Largest changes:' : '.'}</p>${S.length ? `<div class="hlist" style="margin-top:8px">${S.slice(0, 10).map((i) => `<button class="fgene" data-g="${i}" style="--c:${ov.css(i)}">${esc(G[i][0])}${ov.mark(i)}</button>`).join('')}</div>` : ''}</section>`;
}
function renderGenomeInfo() {
  const total = CHROMS.slice(0, 24).reduce((a, c) => a + c.len, 0);
  const counts = {}; G.forEach((g) => counts[g[6]] = (counts[g[6]] || 0) + 1);
  card.innerHTML = `
    <button class="x" aria-label="Close">×</button>
    <div class="kicker" style="--c:#3fd4ff"><i></i>In focus · Genome</div>
    <h2>The human genome</h2>
    <p class="fullname">23 pairs of chromosomes in the nucleus, plus a small circular genome in every mitochondrion.</p>
    <dl class="facts">
      <div><dt>Nuclear DNA</dt><dd>${(total / 1e9).toFixed(2)} billion bp</dd></div>
      <div><dt>Chromosomes</dt><dd>22 autosome pairs + X, Y</dd></div>
      <div><dt>Genes shown here</dt><dd>${G.length.toLocaleString()}</dd></div>
      <div><dt>Mitochondrial DNA</dt><dd>16,569 bp · ${chrTotal[MT]} genes</dd></div>
    </dl>
    <section class="sec"><h3>Gene types</h3>${Object.entries(GROUPS).map(([k, v]) => `<div class="tbar"><span><i style="background:${v.color}"></i>${esc(v.label)}</span><b>${(counts[k] || 0).toLocaleString()}</b><em style="width:${((counts[k] || 0) / G.length * 100).toFixed(1)}%;background:${v.color}"></em></div>`).join('')}</section>
    <section class="sec"><h3>Which genes</h3><p class="summary">The reference gene list GENCODE 50, except pseudogenes, unconfirmed genes and repeat copies of small RNAs. ${(counts.pse || 0)} pseudogenes are in because a published study shows them regulating something. ${G.filter((g) => g[13] & 2).length.toLocaleString()} genes have no official name yet; most are long non-coding RNAs whose job is unknown.</p>
      <p class="summary">Every exon and every intron is here letter by letter, up to the longest intron of 1,240,120 letters${ALL ? ', and so is all DNA between the genes' : ''}.</p></section>
    <section class="sec cover"><h3>How much of the genome you see</h3>
      <div class="covbar" role="img" aria-label="67% in genes, 28% without a gene, 5% unknown letters"><i style="width:66.9%;background:#3fd4ff"></i><i style="width:28.3%;background:#8fa3bd"></i><i style="width:4.8%;background:#33445e"></i></div>
      <ul class="covl"><li style="--c:#3fd4ff"><b>67%</b> lies in genes and is drawn to scale${ALL ? '' : '; 63% can be read letter by letter'}</li><li style="--c:#8fa3bd"><b>28%</b> holds no gene; on the strand it is a grey band with its coordinates, shortened or to scale</li><li style="--c:#33445e"><b>5%</b> are letters that GRCh38 doesn’t know: most of Y’s long arm, a stretch beside the centromere of chromosome 1, and the short arms of 13, 14, 15, 21 and 22 are the largest</li></ul>
      <p class="summary">DNA without a gene isn’t empty: 331,793 of ENCODE’s 1,718,669 enhancers (19%) and 21% of the transcription factor places shown here lie in it.</p>${ALL ? '<p class="summary"><b>Every letter that GRCh38 knows can be read here</b>, 2.94 billion of them, with or without a gene. Search any place, such as chr8:128,000,000, and choose “Read the letters here”.</p>' : ''}</section>
    <section class="sec listsec"></section>
    ${ovGenomeHTML()}
    <section class="sec muttop"></section>
    <section class="sec agetop"></section>
    <section class="sec endsec"></section>
    <section class="sec"><h3>Reading a karyotype</h3>
      <p class="summary">Each pair holds one chromosome from each parent: the same genes in the same order, with slightly different DNA sequences. Pairs 1–22 are autosomes, numbered roughly from largest to smallest; X and Y are the sex chromosomes. The stripes are G-bands — the pattern each chromosome shows when stained, used to name locations such as 7q31.2.</p></section>
    <section class="sec"><h3>Where these chromosomes live</h3><p class="summary">Inside the nucleus of almost every cell, among the cell’s other organelles. There each chromosome is unwound and folded into its own territory; it condenses into the shapes shown here only when the cell divides.</p><button class="replay" type="button">▶ Replay the zoom: cell → nucleus → chromosomes</button></section>
    <section class="sec"><h3>Jump to a chromosome</h3><div class="chrgrid">${CHROMS.map((c, i) => `<button data-c="${i}">${c.n === 'MT' ? 'mt' : c.n}</button>`).join('')}</div></section>
    <p class="source">Genes: GENCODE release 50 (GRCh38.p14, Ensembl 116), names from HGNC via NCBI Gene (26 Dec 2026). Bands and centromeres: GRCh38 cytoband table (UCSC, via bioframe).</p>`;
  card.classList.add('open');
  card.querySelector('.x').onclick = () => card.classList.remove('open');
  card.querySelectorAll('.chrgrid button, .ovbars button').forEach((b) => b.onclick = () => goChromosome(+b.dataset.c));
  card.querySelector('.replay').onclick = () => startOpener(); fillList(); renderMutTop(); renderAgeTop(); fillEnds('.endsec', genomeEnds);
}

// ── level 2 ──
function goChromosome(c, tg = {}) { goLevel(2, () => { lvChr = c; lvGene = -1; chromS.mark = place && place.c === c ? place : null; chromS.show(c, genesFor(c)); renderChromInfo(c); }, { c, ...tg }); }
// genes of one chromosome for the zoom-in labels, most recognisable first
const ANON = /^(ENSG|LINC\d|LOC\d|A[CLP]\d{6}|[A-Z]{1,2}\d{6}\.)/;
function genesFor(c) {
  const a = chrFirst[c], n = chrTotal[c], out = [];
  const on = ov && ov.on;
  for (let i = a; i < a + n; i++) { const g = G[i]; if ((on && !ov.shows(i)) || !viewShows(i)) continue; const sg = on && ov.sig[i]; out.push({ gi: i, bp: (g[3] + g[4]) / 2, name: g[0] + (sg ? ov.mark(i) : ''), color: on ? ov.css(i) : GROUPS[g[6]].color, len: g[4] - g[3], pri: (g[10] ? 6 : 0) + (g[6] === 'pc' ? 3 : g[6] === 'mir' ? 1 : 0) + (g[11] ? 1 : 0) - (ANON.test(g[0]) ? 4 : 0) + (sg ? 20 + Math.abs(ov.lfc[i]) : 0) }); }
  return out;
}
function geneNear(c, bp) {
  const a = chrFirst[c], n = chrTotal[c]; if (n <= 0) return -1;
  let lo = a, hi = a + n - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (G[m][3] <= bp) lo = m; else hi = m - 1; }
  if (lo + 1 < a + n && Math.abs(G[lo + 1][3] - bp) < Math.abs(bp - G[lo][4])) return lo + 1;
  return lo;
}
const shardNow = new Map(); // gene texts of a chromosome once they are here: hovering can't wait for them
// what a gene does, as its own card says it; nothing for one without a known job
function hoverText(g, d) { if (!d) return ''; if (d.cur && d.cur.sum) return d.cur.sum; if (d.s) return d.s; try { return composeCard(g, d).summary || ''; } catch (e) { return ''; } }
const firstWords = (t, n = 190) => { if (t.length <= n) return t; const k = t.slice(0, n).lastIndexOf('. '); return k > 60 ? t.slice(0, k + 1) : t.slice(0, t.lastIndexOf(' ', n)).replace(/[,;:]$/, '') + ' …'; };
function chromHoverHTML(bp, giIn, free) {
  const c = lvChr, ch = CHROMS[c]; let gi = giIn != null && giIn >= 0 ? giIn : -1;
  if (gi < 0 && free) for (let i = chrFirst[c], e = i + chrTotal[c]; i < e && G[i][3] <= bp + 500; i++) if (G[i][4] >= bp - 500) { gi = i; break; } // pointed at inside the chromosome: a gene whose type is hidden, or none
  if (gi < 0 && free) { const n = geneNear(c, bp), d = n < 0 ? 0 : Math.max(G[n][3] - bp, bp - G[n][4]), b = ch.bands.length ? bandAt(ch.bands, bp) : null; return `<div class="vcard"><b class="long">DNA without a gene</b><em>${esc(bandName(ch, bp))} · ${(bp / 1e6).toFixed(2)} Mb</em>${n >= 0 ? `<small>nearest gene: ${esc(G[n][0])}, ${fmtLen(d)} away</small>` : ''}${b ? `<div class="bandln"><span class="st-${b[3]}">${esc(ch.n + b[2])}</span> ${esc(STAIN_INFO[b[3]] || '')}</div>` : ''}<div class="nbs hintln">click to enter the DNA near here</div></div>`; }
  if (gi < 0) gi = geneNear(c, bp); if (gi < 0) return '';
  const g = G[gi], grp = GROUPS[g[6]];
  const clk = g[11] ? `<div class="clk">◉ ${g[11].length} epigenetic-clock CpG${g[11].length > 1 ? 's' : ''}</div>` : '';
  const band = ch.bands.length ? bandAt(ch.bands, bp) : null;
  let inBand = 0; if (band) { const lo = chrFirst[c], hi = lo + chrTotal[c]; for (let i = lo; i < hi; i++) { if (G[i][3] > band[1]) break; if (G[i][4] >= band[0]) inBand++; } }
  const bandLine = band ? `<div class="bandln"><span class="st-${band[3]}">${esc(ch.n + band[2])}</span> ${esc(STAIN_INFO[band[3]] || '')}${inBand ? ` · ${inBand} gene${inBand > 1 ? 's' : ''} in this band` : ''}</div>` : '';
  const inIt = giIn != null && giIn >= 0 || free; let does = '';
  if (inIt) { const S = shardNow.get(c); if (S === undefined) { shardNow.set(c, null); loadShard(c).then((a) => { shardNow.set(c, a); if (chromS) chromS._hk = null; }, () => shardNow.delete(c)); } else if (S) does = firstWords(hoverText(g, S[gi - chrFirst[c]])); }
  const also = []; if (inIt) for (let i = chrFirst[c], e = i + chrTotal[c]; i < e && G[i][3] <= bp + 500; i++) if (i !== gi && G[i][4] >= bp - 500) also.push(G[i][0]); // other genes over the same place
  return `<div class="vcard gene"><b${g[0].length > 12 ? ' class="long"' : ''} style="color:${grp.color}">${esc(g[0])}</b><em>${esc(bandName(ch, (g[3] + g[4]) / 2))} · ${(g[3] / 1e6).toFixed(2)}–${(g[4] / 1e6).toFixed(2)} Mb</em>${g[8] ? `<small>${esc(g[8].slice(0, 90))}</small>` : ''}
    <div class="vty"><i style="background:${grp.color}"></i><span>${esc((BIOTYPE_LABEL[g[7]] || grp.label).replace(/^./, (x) => (/^microRNA/.test(BIOTYPE_LABEL[g[7]] || '') ? x : x.toUpperCase())))} · <span class="nw">${fmtLen(g[4] - g[3])} · ${g[5] > 0 ? '+' : '−'} strand</span></span></div>${ovLine(gi)}${does ? `<p class="vdo">${esc(does)}</p>` : ''}${clk}${also.length ? `<div class="bandln">Same place: ${esc(also.slice(0, 3).join(', '))}${also.length > 3 ? ` and ${also.length - 3} more` : ''}</div>` : ''}${inIt ? '' : bandLine}<div class="nbs hintln">${chromS && chromS.seeThrough ? 'click to enter the DNA here' : 'click to look inside here'}</div></div>`;
}
// card for a whole cytoband (hovering its label at level 2)
function chromBandHTML(b) {
  const c = lvChr, lo = chrFirst[c], hi = lo + chrTotal[c], inB = [];
  for (let i = lo; i < hi; i++) { if (G[i][3] > b.b1) break; if (G[i][4] >= b.b0) inB.push(i); }
  const pri = (g) => (g[10] ? 6 : 0) + (g[6] === 'pc' ? 3 : g[6] === 'mir' ? 1 : 0) + (g[11] ? 1 : 0) - (ANON.test(g[0]) ? 4 : 0);
  const top = inB.slice().sort((x, y) => pri(G[y]) - pri(G[x]) || (G[y][4] - G[y][3]) - (G[x][4] - G[x][3])).slice(0, 6);
  const clocks = inB.filter((i) => G[i][11]).length;
  return `<div class="vcard"><b class="st-${b.stain}">${esc(b.name)}</b><em>${(b.b0 / 1e6).toFixed(2)}–${(b.b1 / 1e6).toFixed(2)} Mb · ${fmtLen(b.b1 - b.b0)}</em><small>${esc(STAIN_INFO[b.stain] || '')}</small>
    <div class="nbh">${inB.length ? `${inB.length} gene${inB.length > 1 ? 's' : ''} in this band${inB.length > top.length ? ', best known' : ''}` : 'No genes shown in this band'}</div>
    <div class="nbs v">${top.map((i) => `<span style="color:${GROUPS[G[i][6]].color}">${esc(G[i][0])}</span>`).join('')}</div>
    ${clocks ? `<div class="clk">◉ ${clocks} with epigenetic-clock CpGs</div>` : ''}<div class="nbs hintln">click the label to zoom into this band</div></div>`;
}
function renderChromInfo(c) {
  const ch = CHROMS[c], a = chrFirst[c], n = chrTotal[c];
  const counts = {}; for (let i = a; i < a + n; i++) counts[G[i][6]] = (counts[G[i][6]] || 0) + 1;
  const feat = []; for (let i = a; i < a + n; i++) if (G[i][10]) feat.push(i);
  const cenMid = ch.cen ? (ch.cen[0] + ch.cen[1]) / 2 : 0;
  const isMT = c === MT;
  card.innerHTML = `
    <button class="x" aria-label="Close">×</button>
    <div class="kicker" style="--c:#ffc35a"><i></i>In focus · Chromosome</div>
    <h2>${isMT ? 'Mitochondrial DNA' : 'Chromosome ' + ch.n}</h2>
    <p class="fullname">${esc(CHR_FACTS[ch.n] || (c < 22 ? 'An autosome: everyone carries two copies, one from each parent.' : ''))}</p>
    <dl class="facts">
      <div><dt>Length</dt><dd>${isMT ? '16,569 bp' : (ch.len / 1e6).toFixed(1) + ' Mb'}</dd></div>
      <div><dt>Genes shown here</dt><dd>${n.toLocaleString()}</dd></div>
      ${isMT ? '' : `<div><dt>Short arm (p)</dt><dd>${(cenMid / 1e6).toFixed(1)} Mb</dd></div>
      <div><dt>Long arm (q)</dt><dd>${((ch.len - cenMid) / 1e6).toFixed(1)} Mb</dd></div>
      <div><dt>Centromere</dt><dd>${(ch.cen[0] / 1e6).toFixed(1)}–${(ch.cen[1] / 1e6).toFixed(1)} Mb</dd></div>
      <div><dt>G-bands</dt><dd>${ch.bands.length}</dd></div>
      <div><dt>In a dividing cell</dt><dd>${shapeOf(ch).long.toFixed(1)} µm long</dd></div>
      <div><dt>Stretched out</dt><dd>${(ch.len * 0.34e-7).toFixed(1)} cm of DNA</dd></div>`}
    </dl>
    ${isMT ? '' : '<section class="sec endsec"></section>'}
    <section class="sec"><h3>Gene density along the chromosome</h3><canvas class="dens" width="680" height="90"></canvas><div class="dens-lab"><span>${isMT ? '0' : 'p-ter'}</span><span class="dl-clk">● genes with epigenetic-clock CpGs</span><span>${isMT ? '16.6 kb' : 'q-ter'}</span></div></section>
    <section class="sec"><h3>Gene types</h3>${Object.entries(GROUPS).map(([k, v]) => `<div class="tbar"><span><i style="background:${v.color}"></i>${esc(v.label)}</span><b>${(counts[k] || 0).toLocaleString()}</b><em style="width:${((counts[k] || 0) / Math.max(1, n) * 100).toFixed(1)}%;background:${v.color}"></em></div>`).join('')}</section>
    ${ovChromHTML(c)}
    ${feat.length ? `<section class="sec"><h3>Featured genes</h3><div class="hlist">${feat.map((i) => `<button class="fgene" data-g="${i}" style="--c:${GROUPS[G[i][6]].color}">${esc(G[i][0])}</button>`).join('')}</div></section>` : ''}
    <button class="cta">Enter the DNA strand ›</button>
    <p class="source">${isMT ? 'mtDNA genes are shown in order around the circle on the strand view.' : 'Banding: GRCh38 cytobands. Hover the chromosome to read the genes at each position.'}</p>`;
  card.classList.add('open');
  card.querySelector('.x').onclick = () => card.classList.remove('open');
  card.querySelectorAll('.fgene').forEach((b) => b.onclick = () => goGene(+b.dataset.g));
  card.querySelector('.cta').onclick = () => goStrand(a, null, true); if (!isMT) fillEnds('.endsec', (D) => chromEnds(D, c));
  // density sparkline
  const cv = card.querySelector('.dens'), ctx = cv.getContext('2d'), bins = 136, h = new Array(bins).fill(0);
  const L = isMT ? 16569 : ch.len;
  for (let i = a; i < a + n; i++) h[Math.min(bins - 1, Math.floor(G[i][3] / L * bins))]++;
  const mx = Math.max(...h, 1);
  ctx.clearRect(0, 0, 680, 90);
  if (!isMT) ch.bands.forEach((b) => { if (b[3] === 'acen') { ctx.fillStyle = 'rgba(255,122,149,.35)'; ctx.fillRect(b[0] / L * 680, 0, (b[1] - b[0]) / L * 680, 90); } });
  h.forEach((v, i) => { const y = v / mx * 80; const gr = ctx.createLinearGradient(0, 90 - y, 0, 90); gr.addColorStop(0, '#7fd8ff'); gr.addColorStop(1, 'rgba(63,212,255,.15)'); ctx.fillStyle = gr; ctx.fillRect(i * 5, 90 - y, 4, y); });
  for (let i = a; i < a + n; i++) if (G[i][11]) { ctx.fillStyle = '#ffcf5a'; ctx.beginPath(); ctx.arc(G[i][3] / L * 680, 6, 3, 0, 6.3); ctx.fill(); }
}
function levelClick(x, y) {
  if (level === 1) karyo.click(x, y);
  // level 2: a click on the chromosome first opens the see-through (cut-away) view at that spot; a click there enters the DNA
  else if (level === 2) { const pg = chromS.pickGene(x, y), bp = chromS.pickedBp >= 0 ? chromS.pickedBp : chromS.bpAt(x, y); if (pg >= 0) goStrand(pg); else if (bp >= 0) { if (!chromS.seeThrough) chromS.zoomInAt(bp); else { const gi = geneNear(lvChr, bp); if (gi >= 0) goStrand(gi); } } else if (lvChr === MT) goStrand(chrFirst[MT]); }
  else if (level === 4) geneS.click(x, y);
  else if (level >= 5) activeScene().click(x, y);
}

// ── level 3 ──
function highlightGene(gi, fly) {
  if (selected >= 0) tint(selected, restTint(selected));
  ensureVis(gi);
  selected = gi; tint(gi, selTint(gi, 1.75)); setHalo(gi);
  if (fly) flyTo(gPos[gi]);
}
function goStrand(gi, after, atStart) {
  const tg = { gi: gi == null ? -1 : gi, atStart, c: gi != null && gi >= 0 ? G[gi][2] : lvChr };
  goLevel(3, () => {
    card.classList.remove('open');
    if (gi != null && gi >= 0) {
      lvChr = G[gi][2];
      ensureVis(gi);
      f = clampF(gPos[gi] - (atStart ? 20 : 0)); tween = null; fVel = 0;
      if (!atStart) highlightGene(gi, false); else { if (selected >= 0) tint(selected, restTint(selected)); selected = -1; setHalo(-1); }
      if (place && placeFrom === gi && place.c === lvChr) { f = placeAt(place); placeFrom = -1; openPlace(); }
    }
    disposeAll(); for (let i = 0; i < 6; i++) updateChunks();
    camSide = sideAt(f); cameraTargets(); camera.position.copy(posTmp); camLook.copy(lookTmp); camera.up.copy(upTmp);
    if (after) after();
  }, tg);
}

// ── any place in the genome ── (find.js: what the search understands; place.js: what is known there; export.js: downloads)
let placeTok = 0, placeFrom = -1; // placeFrom: the gene that was opened from the card of the place
const X = { get G() { return G; }, chrFirst, chrTotal, CHR, name: (c) => (c === MT ? 'MT' : 'chr' + CHR[c]), get CHROMS() { return CHROMS; }, structOf, color: (i) => GROUPS[G[i][6]].color,
  codingLen: (gi) => structOf(gi).then((st) => (st && st.cds ? exonModel(G[gi], st).reduce((a, e) => a + e.codingLen, 0) : 0)),
  // RNA, coding sequence and promoter in the gene's own reading direction
  async rnaLetters(gi) {
    const st = await structOf(gi); if (!st) return {}; const prom = await partSeq(gi, 'promoter').catch(() => null); let rna = null, cds = null;
    if (st.cds) { cds = await seqOf(gi); if (cds) { const [a, b] = await Promise.all([partSeq(gi, 'utr5'), partSeq(gi, 'utr3')]); rna = (a || '') + cds + (b || ''); } } else { const i = await intrOf(gi, st); rna = i && i.exons ? i.exons.join('') : null; }
    return { rna, cds, prom };
  },
  // the letters of a gene that come with the page: [[first position, + strand letters], …]
  async smallGene(gi, st) {
    const [{ rna, prom }, term, intr] = await Promise.all([X.rnaLetters(gi), partSeq(gi, 'terminator').catch(() => null), intrOf(gi, st).catch(() => null)]), plus = st.strand === 1, e = st.exons.flat(), lo = Math.min(...e), hi = Math.max(...e), out = [], put = (a, t) => { if (t) out.push([a, plus ? t : flip(t)]); };
    if (prom) put(plus ? lo - prom.length : hi + 1, prom); if (term) put(plus ? hi + 1 : lo - term.length, term);
    if (rna && rna.length === st.exons.reduce((n, x) => n + x[1] - x[0] + 1, 0)) { let o = 0; for (const [a, b] of st.exons) { put(a, rna.slice(o, o + b - a + 1)); o += b - a + 1; } }
    if (intr) intr.introns.forEach((r, i) => { if (r && r.three == null) put(pieceRange(st, i * 2 + 1)[0], r.five); }); return out;
  },
  whatItDoes: (gi) => loadShard(G[gi][2]).then((R) => { const r = R[gi - chrFirst[G[gi][2]]] || {}, c = composeCard(G[gi], r); return [c.summary, c.curated ? 'written for this explorer' : G[gi][6] === 'pc' ? (r.u ? 'UniProt 2026_04, CC BY 4.0' : 'automatic') : r.pm ? `one study, PubMed ${r.pm}` : 'automatic, from its surroundings']; }),
};
// where on the strand a place is looked at: its middle, or its start when it is longer than the view
function placeAt(q) { const a = bpToS(q.c, q.a), b = bpToS(q.c, q.b); return clampF(q.at != null && b - a > 60 ? bpToS(q.c, q.at) : b - a > 60 ? a + 14 : (a + b) / 2); }
function goPlace(q) {
  if (switching || !CHROMS) return; dismissIntro(); if (tourI >= 0) tourClose(); q = { ...q, a: Math.max(1, q.a), b: Math.min(CHROMS[q.c].len, q.b) };
  if (level === 3) { place = q; placeFrom = -1; if (selected >= 0) tint(selected, restTint(selected)); selected = -1; setHalo(-1); drawPlaceMark(); flyTo(placeAt(q)); openPlace(); return; }
  goLevel(3, () => {
    place = q; placeFrom = -1; lvChr = q.c; if (lvGene === FREE) lvGene = -1; f = placeAt(q); tween = null; fVel = 0; if (selected >= 0) tint(selected, restTint(selected)); selected = -1; setHalo(-1); disposeAll(); for (let i = 0; i < 6; i++) updateChunks();
    camSide = sideAt(f); cameraTargets(); camera.position.copy(posTmp); camLook.copy(lookTmp); camera.up.copy(upTmp); drawPlaceMark(); openPlace();
  }, { gi: -1, c: q.c, bp: (q.a + q.b) / 2 });
}
function openPlace() {
  const q = place, tok = ++placeTok, here = () => tok === placeTok && place === q && level === 3; if (!q) return; const n = q.b - q.a + 1, mid = Math.round((q.a + q.b) / 2);
  card.innerHTML = placeCard(X, q, { whole: WHOLE }); card.classList.add('open'); card.scrollTop = 0; card.querySelector('.x').onclick = closeCard;
  const open = (fn) => { placeFrom = -1; fn(); }, wire = (box) => {
    box.querySelectorAll('[data-g]').forEach((b) => (b.onclick = () => { const gi = +b.dataset.g; placeFrom = gi; if (b.dataset.mut) goMut(gi, +b.dataset.mut, true); else if (b.dataset.acc != null) goEnh(gi, { acc: b.dataset.acc }); else goGene(gi); }));
    box.querySelectorAll('[data-el]').forEach((b) => (b.onclick = async () => { const [s, e] = b.dataset.el.split('-').map(Number), E = (await elIn(q.c, s, e)).find((x) => x.s === s); if (E) goPlace({ c: q.c, a: s, b: e, kind: 'el', el: E }); }));
    box.querySelectorAll('[data-cg]').forEach((b) => (b.onclick = async () => { const p = +b.dataset.cg, s = await spotOf(X, q.c, p); if (!s && ALL) { mutBar.on = false; tfBar.on = false; stemBar.on = false; ageBar.on = true; ageBar.paint(); ageWant = { gi: FREE, pos: p }; waitOn(b, goFree(q.c, p)); return; } if (!s) { say('This CpG lies outside the genes drawn here'); return; } placeFrom = s.gi; goAge(s.gi, p); }));
  }, spot = (s, p) => { placeFrom = s.gi; if (s.part) goPart(s.gi, s.part, s.at); else goPiece(s.gi, s.p, s.at); };
  wire(card); if (q.el) elFill(card.querySelector('.elsec'), q.c, q.el, here);
  const read = () => readPlace(X, q, (k, num, html, L) => {
    if (!here()) return; const r = card.querySelector(`.plrow[data-k="${k}"]`); if (!r) return; r.classList.toggle('no', !num); r.innerHTML = `<b>${num == null ? '–' : num.toLocaleString('en-US')}</b><span>${html}</span>`; wire(r);
    if (k === 'mut' && q.rs && L) { const S = L.filter((m) => m.v.pos === q.a && m.v.del === 1 && m.v.alt.length === 1), o = card.querySelector('.plopen'); if (S.length) { o.insertAdjacentHTML('afterbegin', S.map((m) => `<button class="plbtn hot" type="button" data-g="${m.genes[0]}" data-mut="${m.v.id}">Make this change: ${change(m.v)}${m.v.dis[0] ? ` <small>${esc(m.v.dis[0])}</small>` : ''} ›</button>`).join('')); wire(o); } }
  });
  const gs = genesIn(X, q.c, q.a, q.b), chips = card.querySelector('.plg.here'); if (gs.length > 24) bestKnown(X, q.c, gs).then((L) => { if (here()) { chips.innerHTML = geneChips(X, L); wire(chips); } }).catch((e) => console.warn(e));
  const cnt = card.querySelector('[data-do="count"]'); if (cnt) cnt.onclick = () => { cnt.outerHTML = rowsHTML(); read(); }; else if (n <= AUTO) read();
  const sc = card.querySelector('[data-do="scale"]'); if (sc) sc.onclick = async () => { await setWhole(true, { c: q.c, bp: q.at || q.a }); if (place === q && WHOLE) { flyTo(placeAt(q)); openPlace(); } };
  const at = n <= 2000 ? mid : q.at || q.a; if (n <= 2000 || (ALL && !gs.length)) spotOf(X, q.c, at).then(async (s) => {
    if (!here() || (!s && !ALL)) return; const o = card.querySelector('.plopen'), add = (text, go) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'plbtn rdhere'; b.textContent = text; b.onclick = () => go(b); o.append(b); };
    if (s) { add(`Read the letters here, in ${G[s.gi][0]}: ${s.part ? REGION_TITLE[s.part].toLowerCase() : pieceName(s.p).toLowerCase()} ›`, () => spot(s, at)); o.lastChild.onpointerenter = () => ahead(s.gi, true); return; }
    const [u] = await unknownIn(q.c, at, at); if (!here()) return; if (!u) { add('Read the letters here ›', (b) => waitOn(b, goFree(q.c, at))); return; }
    const k = nearestKnown(X, q.c, at, u); o.insertAdjacentHTML('beforeend', `<p class="summary">GRCh38 doesn’t know the letters here: ${u[1] === u[0] ? 'one is missing' : `a gap of ${fmt(u[1] - u[0] + 1)}, ${u[0].toLocaleString('en-US')}–${u[1].toLocaleString('en-US')}`}.</p>`); if (k) add(`Read the nearest known letters, from ${k.toLocaleString('en-US')} ›`, (b) => waitOn(b, readAt(q.c, k)));
  }).catch((e) => console.warn(e));
  const dl = card.querySelector('.dlbox'); if (dl) exportBox(dl, { what: 'Genes and exons, letters, regulatory elements, enhancers and their genes, factor places, methylation, predicted impact and disease mutations of this stretch, as tables with their sources.', make: (t) => regionFiles(X, q, t) });
  try { history.replaceState(null, '', `#chr${q.c === MT ? 'M' : CHR[q.c]}:${q.a}-${q.b}`); } catch (e) { /* ignore */ }
}
// ── level 4 ──
function enterGene(gi, keepView) {
  lvGene = gi; lvChr = G[gi][2];
  ensureVis(gi);
  f = clampF(gPos[gi]); tween = null; fVel = 0;
  geneS.show(G[gi], null, null, keepView);
  selectGene(gi);
  Promise.all([structOf(gi), methOf(gi)]).then(([st, me]) => {
    if (lvGene !== gi) return; if (geneS.st !== st || !st) geneS.show(G[gi], st, me, true);
    const had = geneS.g === G[gi] && geneS.bend; // coming back to the same gene: its bends are already in
    return (had ? Promise.resolve(had) : bendOf(gi, st)).then((bd) => { if (lvGene === gi) { if (geneS.bend !== bd) geneS.setBend(bd); fillBendPred(gi, bd); } });
  });
}
function goGene(gi, tg = {}) { if (gi < 0) return; dismissIntro(); goLevel(4, () => enterGene(gi, !!tg.part), { gi, c: G[gi][2], ...tg }); }
const REGION_INFO = {
  promoter: 'The stretch just upstream of the transcription start site where RNA polymerase II and transcription factors assemble. Many human promoters sit in CpG islands; others use a TATA box about 25–30 bp upstream. The 1 kb shown is the conventional promoter window, not a measured boundary.',
  utr5: 'Copied into the mRNA but not translated. It helps the ribosome find the start codon and can control how efficiently the mRNA is translated.',
  cds: 'From the start codon (ATG) to the stop codon: the part the ribosome reads, three bases (one codon) per amino acid. In the genome it is interrupted by introns, which are spliced out of the RNA.',
  utr3: 'After the stop codon. It carries the polyadenylation signal (often AAUAAA) and binding sites for microRNAs and RNA-binding proteins that control how long the mRNA lasts and where it goes.',
  body: 'The DNA copied into RNA, from the transcription start to the end of the last exon. For a non-coding gene, this RNA is the final product.',
  terminator: 'Transcription ends downstream of the poly(A) site: after the RNA is cut and given its poly(A) tail, RNA polymerase II runs on briefly before releasing the DNA. The 1 kb shown is schematic.',
};
let curStruct = null, curMeth = null;
function cpgWhere(pos, gi, st, dist) {
  if (gi === FREE) { const L = genesIn(X, G[FREE][2], pos, pos); return L.length ? `in ${G[L[0]][0]}, outside the transcript drawn here` : 'DNA without a gene'; }
  if (dist) return `intergenic · ${fmt(dist)} from this gene’s start`;
  const g = G[gi], plus = st ? st.strand === 1 : g[5] === 1; if (!plus) pos += 1; // positions are the + strand’s C; a reverse-strand gene’s own C is the next base
  const s = st ? Math.min(...st.exons.map((e) => e[0])) : g[3], e = st ? Math.max(...st.exons.map((x) => x[1])) : g[4];
  const tss = plus ? s : e;
  if (pos < s || pos > e) {
    const up = plus ? pos < s : pos > e, d = Math.abs(pos - tss);
    return up ? `promoter · ${fmt(d)} upstream of the transcription start` : `downstream · ${fmt(plus ? pos - e : s - pos)} past the gene end`;
  }
  if (!st) return 'inside the gene';
  const ex = st.exons;
  for (let k = 0; k < ex.length; k++) if (pos >= ex[k][0] && pos <= ex[k][1]) {
    const cds = st.cds, coding = cds && pos >= cds[0] && pos <= cds[1];
    return `exon ${k + 1}${cds ? (coding ? ' · coding' : ' · UTR') : ''}${k === 0 ? ' · near the start' : ''}`;
  }
  for (let k = 0; k < ex.length - 1; k++) { const a = Math.min(ex[k][1], ex[k + 1][1]), b = Math.max(ex[k][0], ex[k + 1][0]); if (pos > Math.min(ex[k][1], ex[k + 1][0]) && pos < Math.max(ex[k][1], ex[k + 1][0])) return `intron ${k + 1}`; }
  return 'inside the gene';
}
function weightsHTML(ws) {
  return ws.map((w, k) => w == null ? '' : `<span class="cw ${w > 0 ? 'up' : 'dn'}">${CLOCK_SHORT[k]} ${w > 0 ? '↑' : '↓'}</span>`).join('');
}
function methHTML(gi, st, me) {
  const cg = (me && me.c) || [], isl = (me && me.i) || [];
  const g = G[gi], plus = st ? st.strand === 1 : g[5] === 1;
  const s = st ? Math.min(...st.exons.map((e) => e[0])) : g[3], e = st ? Math.max(...st.exons.map((x) => x[1])) : g[4];
  const islWhere = ([a, b]) => { const tss = plus ? s : e; if (a <= tss + 500 && b >= tss - 500) return 'at the promoter'; if (b < s || a > e) return ((plus && b < s) || (!plus && a > e)) ? 'upstream' : 'downstream'; return 'in the gene body'; };
  return `<div class="meth"><h4>Methylation landscape</h4>
    <p class="mline"><b>${me && me.p ? 'Promoter sits in a CpG island' : 'No CpG island at the promoter'}</b> — ${me && me.p ? 'like about 69% of protein-coding genes. Island promoters are normally unmethylated when the gene is active; methylating them switches the gene off.' : 'this promoter is CpG-poor, as is typical for many tissue-specific genes.'}</p>
    <div class="agebox4"></div><div class="mrefbox4"></div>
    ${isl.length ? `<div class="islist">${isl.map((x) => `<span><i></i>${fmt(x[1] - x[0] + 1)} island ${islWhere(x)}</span>`).join('')}</div>` : ''}
    ${cg.length ? `<h4>Epigenetic clock sites <span class="badge">${cg.length}</span></h4>
      <p class="mnote">CpGs whose methylation level, measured across thousands of people, is used to estimate age, or, for DunedinPACE, how fast a person is ageing. ↑ means higher methylation here pushes that clock’s estimate up, ↓ means it pushes it down.</p>
      ${cg.map((c, j) => `<button class="cgrow" data-j="${j}"><b>${c[0]}</b><span>${esc(cpgWhere(c[1], gi, st, c[4]))}</span><div>${weightsHTML(c[3])}</div></button>`).join('')}` : ''}
    <p class="msource">CpG islands: UCSC islands touched by the Illumina 450K and EPIC arrays, hg38 annotation (Zhou lab). Clock sites and directions: published models, via biolearn. No age can be worked out here: the models’ weights are left out, because some are licensed.</p></div>`;
}
function showCpG(j) {
  if (!curMeth || !curMeth.c || !curMeth.c[j]) return;
  geneS.selCpG = j;
  card.querySelectorAll('.cgrow').forEach((b) => b.classList.toggle('on', +b.dataset.j === j));
  const row = card.querySelector(`.cgrow[data-j="${j}"]`); if (row) row.scrollIntoView({ block: 'center', behavior: 'smooth' });
}
function fillAnatomy(gi) {
  Promise.all([structOf(gi), methOf(gi)]).then(([st, me]) => {
    if (lvGene !== gi) return;
    curStruct = st; curMeth = me;
    const box = card.querySelector('.anat-list'); if (!box) return;
    const { regions } = geneRegions(G[gi], st);
    const ex = st ? exonModel(G[gi], st) : null;
    const mature = ex ? ex.reduce((a, e) => a + e.len, 0) : 0;
    box.innerHTML = regions.map((r) => `<button class="areg" data-k="${r.k}" style="--c:${RCOL[r.k]}"><i></i><b>${RNAME[r.k]}</b><span>${fmt(r.len)}${r.k === 'promoter' || r.k === 'terminator' ? ' (shown)' : ''}</span></button>`).join('') +
      (st ? `<div class="anat-sum">${ex.length} exon${ex.length > 1 ? 's' : ''} · ${G[gi][6] === 'mir' ? 'hairpin' : 'mature RNA'} ${fmt(mature)}${st.cds ? ` · coding ${fmt(ex.reduce((a, e) => a + e.codingLen, 0))}` : ''}</div><button class="cta small go-ex">${ex.length > 1 ? 'Explore exons & introns' : 'Explore its exon'} ›</button>`
          : `<div class="anat-sum">No exon structure available for this gene; the transcribed region uses the gene’s annotated span.</div>`);
    box.insertAdjacentHTML('beforeend', methHTML(gi, st, me));
    if (mref4 && mref4.gi === gi && mref4.sel === mrefSel && mref4.state !== 'loading') { renderMrefBox4(); if (geneSceneOn(gi) && mref4.parts) geneS.setRefMeth(mref4.parts, methColor); }
    else applyMref4();
    ageRefresh();
    box.querySelectorAll('.cgrow').forEach((b) => b.onclick = () => showCpG(+b.dataset.j));
    box.querySelectorAll('.areg').forEach((b) => b.onclick = () => onRegion(regions.find((r) => r.k === b.dataset.k)));
    const go = box.querySelector('.go-ex'); if (go) go.onclick = () => goExons(gi);
  });
}
function onRegion(r) {
  if (!r) return;
  if ((r.k === 'cds' || r.k === 'body') && curStruct && lvGene >= 0) { goExons(lvGene); return; }
  if (REGION_TITLE[r.k] && lvGene >= 0) { goPart(lvGene, r.k); return; }
  const info = card.querySelector('.anat-info'); if (!info) return;
  card.querySelectorAll('.areg').forEach((b) => b.classList.toggle('on', b.dataset.k === r.k));
  info.innerHTML = `<div class="ainfo" style="--c:${RCOL[r.k]}"><b>${RNAME[r.k]}</b><span class="mono">${(G[lvGene][2] === MT ? 'MT' : 'chr' + CHR[G[lvGene][2]])}:${r.a.toLocaleString()}–${r.b.toLocaleString()} · ${fmt(r.len)}</span><p>${REGION_INFO[r.k]}</p></div>`;
  info.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

// ── level 5 ──
let curSeq = null, spliced = false;
function goExons(gi, from = -1) { // from: the piece we are coming back from
  goLevel(5, () => {
    lvGene = gi; spliced = false; lvExon = from >= 0 && !(from & 1) ? from >> 1 : -1; lvPart = 'cds'; lvPiece = -1;
    const fill = (st) => {
      if (!st || lvGene !== gi || level !== 5 && !switching) return;
      curStruct = st;
      if (from < 0 || exonS.g !== G[gi]) exonS.show(G[gi], st, GROUPS[G[gi][6]].color); else exonS.setSplice(false);
      if (from >= 0) { exonS.setPiece(from); const [x0, x1] = [exonS.screenOfPiece(from).x, cardShown() ? innerWidth - 420 : innerWidth - 20]; if (x0 < 20 || x0 > x1) exonS.reveal(from); }
      renderExonPanel(gi, st, from);
      if (st.cds) seqOf(gi).then((sq) => { if (lvGene === gi && level === 5) { curSeq = sq; renderSeq(); } });
    };
    if (from >= 0 && stObj.has(gi)) fill(stObj.get(gi)); else structOf(gi).then(fill);
  }, { gi, part: 'cds', piece: from });
}
function toggleSplice() { if (!curStruct || curStruct.exons.length < 2) return; spliced = !spliced; exonS.setSplice(spliced); const b = card.querySelector('.splice'); if (b) b.textContent = spliced ? 'Show the gene as DNA' : 'Splice it → mature mRNA'; }
function renderExonPanel(gi, st, from = -1) {
  const g = G[gi], grp = GROUPS[g[6]], ex = exonModel(g, st);
  curSeq = null;
  const plus = st.strand === 1, introns = [];
  for (let i = 0; i < ex.length - 1; i++) introns.push(plus ? ex[i + 1].a - ex[i].b - 1 : ex[i].a - ex[i + 1].b - 1);
  const mature = ex.reduce((a, e) => a + e.len, 0), intr = introns.reduce((a, b) => a + b, 0), coding = ex.reduce((a, e) => a + e.codingLen, 0);
  card.innerHTML = `
    <button class="x" aria-label="Back">×</button>
    <div class="kicker" style="--c:${grp.color}"><i></i>In focus · Exons & introns</div>
    <h2>${esc(g[0])}</h2>
    <p class="fullname">Canonical transcript, drawn 5′→3′. ${ex.length > 1 ? 'Exons are kept in the mature RNA; introns are spliced out.' : 'This gene has a single exon, so there is nothing to splice.'}</p>
    <dl class="facts">
      <div><dt>Exons</dt><dd>${ex.length}</dd></div>
      <div><dt>Introns</dt><dd>${introns.length}</dd></div>
      <div><dt>${g[6] === 'mir' ? 'Hairpin RNA' : 'Mature RNA'}</dt><dd>${fmt(mature)}</dd></div>
      <div><dt>Intron DNA</dt><dd>${fmt(intr)}${mature + intr ? ` · ${(intr / (mature + intr) * 100).toFixed(0)}% of gene` : ''}</dd></div>
      ${st.cds ? `<div><dt>Coding sequence</dt><dd>${fmt(coding)}</dd></div><div><dt>Protein</dt><dd>${Math.floor(coding / 3) - 1} amino acids</dd></div>` : ''}
    </dl>
    ${ex.length > 1 ? '<button class="cta splice">Splice it → mature mRNA</button>' : ''}
    <section class="sec"><h3>Exons and introns</h3><div class="extable">${ex.map((e, i) => `<div class="exrow" data-i="${i}"><button class="exo" data-p="${i * 2}" title="See exon ${i + 1} in 3D"><b>${i + 1}</b><span>${fmt(e.len)}</span><em class="${e.codingLen ? 'cod' : 'utr'}">${e.codingLen ? (e.codingLen === e.len ? 'coding' : 'coding + UTR') : 'untranslated'}</em></button>${i < introns.length ? `<button class="ino" data-p="${i * 2 + 1}" title="See intron ${i + 1} in 3D">intron ${fmt(introns[i])}</button>` : ''}</div>`).join('')}</div><p class="mnote">Click an exon or an intron to see its DNA in 3D.</p></section>
    <section class="sec meth"><h4>Methylation</h4><div class="agebox4"></div></section>
    <section class="sec seqsec"><h3>${st.cds ? 'Coding sequence' : 'Sequence'}</h3><div class="seqbox">${st.cds ? 'Loading sequence…' : `This is a non-coding gene, so it has no coding sequence.${ex.length > 1 ? ' Its exons are still joined by splicing to make the final RNA.' : ''} Click an exon to read its bases.`}</div></section>
    <p class="source">Exon structure: Ensembl canonical transcript, GENCODE 50. Coding sequence: cut from GRCh38 with these exons.</p>`;
  card.classList.add('open'); card.scrollTop = 0;
  card.querySelector('.x').onclick = goBack;
  if (ex.length > 1) card.querySelector('.splice').onclick = toggleSplice; ageRefresh();
  // pointing at a row lights up its exon or intron in the scene; the piece you came back from stays marked
  card.querySelectorAll('.exrow button').forEach((b) => { const p = +b.dataset.p; b.onclick = () => goPiece(gi, p); b.onpointerenter = () => exonS.setPiece(p); b.onpointerleave = () => exonS.setPiece(from); b.classList.toggle('on', p === from); });
  const row = from >= 0 && card.querySelector(`.exrow button[data-p="${from}"]`), box = row && row.closest('.extable'); if (box) box.scrollTop = Math.max(0, row.offsetTop - box.offsetTop - box.clientHeight / 2);
}
function renderSeq() {
  const box = card.querySelector('.seqbox'); if (!box || !curStruct || !curStruct.cds) return;
  if (!curSeq) { box.textContent = 'Coding sequence not available for this gene.'; return; }
  const ex = exonModel(G[lvGene], curStruct);
  const mito = G[lvGene][2] === MT;
  const prot = protein(curSeq, mito, G[lvGene][0]), sec = (prot.match(/U/g) || []).length, cut = !mito && !curSeq.startsWith('ATG') && !altStart(G[lvGene][0]);
  let a = -1, b = -1;
  if (lvExon >= 0 && ex[lvExon].codingLen) { a = ex[lvExon].cdsFrom; b = a + ex[lvExon].codingLen; }
  const fmtSeq = (s, off) => s.replace(/(.{3})/g, '$1 ').replace(/((?:\S{3} ){20})/g, '$1\n');
  const head = curSeq.slice(0, 3), tail = curSeq.length % 3 === 0 ? curSeq.slice(-3) : '';
  let html;
  if (a >= 0) html = esc(curSeq.slice(0, a)) + '<mark>' + esc(curSeq.slice(a, b)) + '</mark>' + esc(curSeq.slice(b));
  else html = `<span class="atg">${head}</span>${esc(curSeq.slice(3, curSeq.length - tail.length))}<span class="stp">${tail}</span>`;
  box.innerHTML = `
    <div class="seqmeta">${fmt(curSeq.length)} · starts <b class="atg">${head}</b>${tail ? ` · ends <b class="stp">${tail}</b>` : ''}${a >= 0 ? ` · <mark>exon ${lvExon + 1}</mark> = bases ${a + 1}–${b}` : ''}${mito ? ' · mitochondrial genetic code' : ''}</div>
    <pre class="dna">${html}</pre>
    ${altStart(G[lvGene][0]) ? `<p class="mnote">This protein starts at ${head} instead of ATG. The ribosome still puts methionine (M) first.</p>` : ''}${cut ? '<p class="mnote">This gene’s model has no ATG start codon, so the beginning of the protein may be missing here.</p>' : ''}${sec ? `<p class="mnote">U is selenocysteine: in this gene ${sec === 1 ? 'one TGA' : `${sec} TGA codons`} inside the reading frame ${sec === 1 ? 'is' : 'are'} read as this rare amino acid, not as a stop.</p>` : ''}
    ${refBroken(lvGene) ? `<p class="mnote">The reference genome carries a version of this gene that can’t make the full protein.${/\*./.test(prot) ? ' Each * inside the protein is a stop.' : ''}</p>` : ''}
    <h4>Protein (translated)</h4>
    <pre class="aa">${esc(prot.replace(/(.{10})/g, '$1 '))}</pre>
    <div class="copyrow"><button data-c="dna">Copy DNA</button><button data-c="aa">Copy protein</button><span class="copied"></span></div>`;
  box.querySelectorAll('.copyrow button').forEach((bt) => bt.onclick = async () => {
    try { await navigator.clipboard.writeText(bt.dataset.c === 'dna' ? curSeq : prot.replace(/\*$/, '')); box.querySelector('.copied').textContent = 'Copied'; }
    catch (e) { box.querySelector('.copied').textContent = 'Copy blocked — select the text instead'; }
  });
  if (a >= 0) { const m = box.querySelector('mark'); if (m) m.scrollIntoView({ block: 'nearest' }); }
}

// ── level 5 · promoter, UTRs, terminator ──
const dnaCache = new Map();
function dnaShard(kind, c) { const key = kind + c; if (!dnaCache.has(key)) dnaCache.set(key, loadJSON(`dna/${kind}${c}.json`)); return dnaCache.get(key); }
function withN(seq, runs) { if (!runs || !runs.length) return seq; const a = seq.split(''); runs.forEach(([o, n]) => { for (let i = o; i < o + n && i < a.length; i++) a[i] = 'N'; }); return a.join(''); }
// sequence of one gene part in transcription order, or null when it isn't bundled
async function partSeq(gi, part) {
  const c = G[gi][2], k = String(gi - chrFirst[c]);
  if (part === 'utr5' || part === 'utr3') {
    const o = await dnaShard('u', c), r = o && o[k]; if (!r) return null;
    const all = withN(decode2bit(r[2], r[0] + r[1]), r[3]);
    return part === 'utr5' ? (r[0] ? all.slice(0, r[0]) : null) : (r[1] ? all.slice(r[0]) : null);
  }
  const o = await dnaShard(part === 'promoter' ? 'p' : 't', c), r = o && o[k]; if (!r) return null;
  return withN(decode2bit(r[1], r[0]), r[2]);
}
// ── reference methylation (opt-in layer) ──
// Per-CpG methylation from the UCSC Human Methylation Atlas (Loyfer et al., Nature 2023: deep whole-genome bisulfite
// sequencing of sorted cells from healthy donors). Files mref/{chr}.json hold, per cell type and gene, one string per part
// (promoter, terminator, 5′ UTR, 3′ UTR): one character per CpG in sequence order, base-36 level 0–35 or '.' for no data.
const MREF = [
  { id: 'blood-granulocytes', label: 'Blood · granulocytes' }, { id: 'blood-t-cells', label: 'Blood · T cells' },
  { id: 'liver-hepatocytes', label: 'Liver · hepatocytes' }, { id: 'neurons', label: 'Brain · neurons' }, { id: 'skeletal-muscle', label: 'Skeletal muscle' },
];
let mrefSel = -1; // -1 = off
const mrefCache = new Map();
function mrefShard(t, c) { if (!mrefCache.has(c)) mrefCache.set(c, loadJSON(`mref/${c}.json`).catch(() => null)); return mrefCache.get(c).then((a) => a && a[t]); }
const MREF_SLOT = { promoter: 0, terminator: 1, utr5: 2, utr3: 3 };
const decodeMref = (str) => Array.from(str, (ch) => (ch === '.' ? -1 : parseInt(ch, 36) / 35));
async function loadPartMref(P) {
  if (mrefSel < 0 || !P.seq) return null;
  const c = G[P.gi][2], k = String(P.gi - chrFirst[c]), sh = await mrefShard(mrefSel, c), r = sh && sh[k], str = r && r[MREF_SLOT[P.part]];
  if (!str) return null;
  const v = decodeMref(str); return v.length === P.an.cpgs.length ? v : null;
}
async function applyMref() {
  const P = curPart; if (!P) return;
  const want = mrefSel; P.mref = null; P.mrefState = want < 0 ? 'off' : 'loading'; renderMrefBox(); regionS.setMeth(null);
  if (want < 0) return;
  const v = await loadPartMref(P);
  if (curPart !== P || mrefSel !== want) return;
  P.mref = v; P.mrefState = v ? 'on' : 'none'; regionS.setMeth(v); renderMrefBox();
}
function mrefSummary(P) {
  const v = P.mref, n = v.length, have = v.filter((x) => x >= 0), m = have.length ? have.reduce((a, b) => a + b, 0) / have.length : 0;
  const hi = have.filter((x) => x >= 0.7).length, lo = have.filter((x) => x <= 0.3).length;
  let near = '';
  if (P.part === 'promoter') { // CpGs in the 500 bp nearest the start
    const idx = P.an.cpgs.map((o, i) => (o >= P.geo.len - 500 && v[i] >= 0 ? v[i] : null)).filter((x) => x != null);
    if (idx.length) near = `<div><dt>Nearest the start (−500…−1)</dt><dd>${Math.round(idx.reduce((a, b) => a + b, 0) / idx.length * 100)}% · ${idx.length} CpGs</dd></div>`;
  }
  return `<dl class="facts mref-facts"><div><dt>Average methylation</dt><dd>${Math.round(m * 100)}%</dd></div>${near}<div><dt>CpGs with reference data</dt><dd>${have.length} of ${n}</dd></div><div><dt>Mostly methylated · mostly open</dt><dd>${hi} · ${lo}</dd></div></dl>`;
}
function renderMrefBox() {
  const box = card.querySelector('.mrefbox'), P = curPart; if (!box || !P) return;
  const opts = `<option value="-1">Off</option>${MREF.map((m, i) => `<option value="${i}"${i === mrefSel ? ' selected' : ''}>${m.label}</option>`).join('')}`;
  let body = '';
  if (!P.seq) body = '<p class="mnote">Needs the DNA sequence of this part, which isn’t bundled for this gene.</p>';
  else if (P.mrefState === 'loading') body = '<p class="mnote">Loading reference methylation…</p>';
  else if (P.mrefState === 'none') body = '<p class="mnote">No reference methylation for this part — the atlas has no covered CpGs here, or its data isn’t bundled for this gene.</p>';
  else if (P.mrefState === 'on') body = `${mrefSummary(P)}<div class="mref-leg"><span>unmethylated</span><i style="background:${METH_CSS}"></i><span>methylated</span></div>
    <p class="mnote">On the track and the helix each CpG takes its colour (and, on the helix, its size) from its methylation level; grey means the atlas has no data for that CpG. CpG-island sheaths take the average of the CpGs inside them.</p>`;
  box.innerHTML = `<div class="mref-row"><label for="mrefsel">Reference methylation</label><select id="mrefsel">${opts}</select></div>${body}
    <p class="mnote mref-src">${mrefSel >= 0 ? `Reference only: healthy ${MREF[mrefSel].label.toLowerCase()} from the Human Methylation Atlas (whole-genome bisulfite sequencing, Loyfer et al., Nature 2023; UCSC hg38). It is not a measurement of your sample.` : 'Off. Pick a cell type to colour every CpG here by its methylation in a public reference methylome. It is not a measurement of your sample.'}</p>`;
  box.querySelector('#mrefsel').onchange = (e) => { mrefSel = +e.target.value; if (mrefSel >= 0) atCell = mrefSel; if (mrefSel >= 0 && (ageBar.on || mutBar.on || tfBar.on)) ageOff(box); applyMref(); };
}
// Level 4: the same reference, summarised per part (mean of the part's CpGs) and drawn as a tinted collar on each part.
const MREF_PARTS = ['promoter', 'utr5', 'utr3', 'terminator'];
let mref4 = null; // { gi, sel, parts | null, state }
async function geneMrefParts(gi, sel) {
  const c = G[gi][2], sh = await mrefShard(sel, c), r = sh && sh[String(gi - chrFirst[c])]; if (!r) return null;
  const out = {}; let any = false;
  for (const k of MREF_PARTS) {
    const s = r[MREF_SLOT[k]]; if (!s) continue;
    let n = 0, t = 0; for (const ch of s) if (ch !== '.') { n++; t += parseInt(ch, 36) / 35; }
    if (n) { out[k] = { m: t / n, n, of: s.length }; any = true; }
  }
  return any ? out : null;
}
// The gene card is shared by levels 3 and 4: the per-part numbers show on both, the collars only on the level-4 helix.
const geneSceneOn = (gi) => level === 4 && geneS.g === G[gi];
async function applyMref4() {
  const gi = lvGene, want = mrefSel; if (gi < 0) return;
  mref4 = { gi, sel: want, parts: null, state: want < 0 ? 'off' : 'loading' }; if (geneSceneOn(gi)) geneS.setRefMeth(null); renderMrefBox4();
  if (want < 0) return;
  const parts = await geneMrefParts(gi, want);
  if (lvGene !== gi || mrefSel !== want) return;
  mref4 = { gi, sel: want, parts, state: parts ? 'on' : 'none' }; if (geneSceneOn(gi)) geneS.setRefMeth(parts, methColor); renderMrefBox4();
}
function renderMrefBox4() {
  const box = card.querySelector('.mrefbox4'); if (!box) return;
  const M = mref4 && mref4.gi === lvGene ? mref4 : { state: mrefSel < 0 ? 'off' : 'loading' };
  const opts = `<option value="-1">Off</option>${MREF.map((m, i) => `<option value="${i}"${i === mrefSel ? ' selected' : ''}>${m.label}</option>`).join('')}`;
  let body = '';
  if (M.state === 'loading') body = '<p class="mnote">Loading reference methylation…</p>';
  else if (M.state === 'none') body = '<p class="mnote">No reference methylation for this gene’s promoter, UTRs or termination region (no bundled sequence, or no CpGs the atlas covers).</p>';
  else if (M.state === 'on') {
    const col = new THREE.Color();
    body = `<div class="mref-parts">${MREF_PARTS.filter((k) => M.parts[k]).map((k) => { const v = M.parts[k]; methColor(v.m, col);
      return `<button class="mref-part" data-k="${k}"><i style="background:#${col.getHexString()}"></i><b>${RNAME[k]}</b><span>${Math.round(v.m * 100)}%</span><small>${v.n} CpG${v.n > 1 ? 's' : ''}</small></button>`; }).join('')}</div>
      <div class="mref-leg"><span>unmethylated</span><i style="background:${METH_CSS}"></i><span>methylated</span></div>
      <p class="mnote">Average over each part’s CpGs; the collar on each part of the helix takes that colour. Open a part to see every CpG.</p>`;
  }
  box.innerHTML = `<div class="mref-row"><label for="mrefsel4">Reference methylation</label><select id="mrefsel4">${opts}</select></div>${body}
    <p class="mnote mref-src">${mrefSel >= 0 ? `Reference only: healthy ${MREF[mrefSel].label.toLowerCase()} from the Human Methylation Atlas (Loyfer et al., Nature 2023). It is not a measurement of your sample.` : 'Off. Pick a cell type to tint this gene’s promoter, UTRs and termination region by their methylation in a public reference methylome. It is not a measurement of your sample.'}</p>`;
  box.querySelector('#mrefsel4').onchange = (e) => { mrefSel = +e.target.value; if (mrefSel >= 0) atCell = mrefSel; if (mrefSel >= 0 && (ageBar.on || mutBar.on || tfBar.on)) ageOff(box); applyMref4(); };
  box.querySelectorAll('.mref-part').forEach((b) => (b.onclick = () => goPart(lvGene, b.dataset.k)));
}
let curPart = null;
function goPart(gi, part, at = null) { // at: a base to put under the magnifier
  goLevel(5, () => {
    lvGene = gi; lvPart = part; lvExon = -1; curPart = null;
    regionS.show({ part, len: 1, seq: null, an: null, loading: true });
    card.innerHTML = `<div class="kicker" style="--c:${RCOL[part]}"><i></i>In focus · ${esc(REGION_TITLE[part])}</div><h2>${esc(G[gi][0])}</h2><p class="fullname">Loading…</p>`;
    card.classList.add('open');
    const utr = part === 'utr5' || part === 'utr3'; Promise.all([structOf(gi), methOf(gi), partSeq(gi, part), part === 'utr5' ? seqOf(gi) : Promise.resolve(null), utr ? structOf(gi).then((st) => (geneS.g === G[gi] && geneS.bend ? geneS.bend : bendOf(gi, st))).catch(() => null) : null]).then(([st, me, seq, cds, bd]) => {
      if (lvGene !== gi || lvPart !== part || level !== 5) return;
      const geo = partPieces(part, G[gi], st, CHROMS[G[gi][2]].len);
      if (seq && seq.length !== geo.len) { console.warn('sequence length mismatch', G[gi][0], part, seq.length, geo.len); seq = null; }
      const juncs = []; let acc = 0; geo.pieces.slice(0, -1).forEach(([a, b]) => { acc += b - a + 1; juncs.push(acc); });
      const an = analyse(part, seq, { cds, juncs });
      // bends of the DNA this stretch of RNA is copied from (promoter and termination region: worked out in the scene from their letters)
      let bends = null; if (utr && bd) { const t5 = Math[geo.plus ? 'min' : 'max'](...geneRegions(G[gi], st).regions.map((r) => (geo.plus ? r.a : r.b))); bends = []; for (let i = 0; i < bd.n; i++) { const o = toOffset(geo, Math.round(geo.plus ? t5 + bd.t[i] : t5 - bd.t[i])); if (o >= 0) bends.push({ o, deg: bd.d[i] }); } const top = [...bends].sort((a, b) => b.deg - a.deg).slice(0, geo.len > 400 ? 3 : 1); bends.forEach((b) => an.feats.push({ o: b.o, len: 0, k: 'bend', deg: b.deg, label: `Bend ${Math.round(b.deg)}°`, major: top.includes(b) })); }
      const islands = [];
      ((me && me.i) || []).forEach(([a, b]) => {
        const offs = []; for (const [pa, pb] of geo.pieces) { const x = Math.max(a, pa), y = Math.min(b, pb); if (y >= x) offs.push(toOffset(geo, x), toOffset(geo, y)); }
        if (offs.length) islands.push([Math.min(...offs), Math.max(...offs)]);
      });
      const clocks = [];
      ((me && me.c) || []).forEach((c, j) => { const o = toOffset(geo, geo.plus ? c[1] : c[1] + 1); if (o >= 0) clocks.push({ o, up: (c[3].find((v) => v != null) || 0) > 0, id: c[0], j, c }); });
      curPart = { gi, part, geo, seq, an, bends, islands, clocks, st, me, mref: null, mrefState: mrefSel < 0 ? 'off' : 'loading' };
      regionS.show({ part, len: geo.len, seq, an, islands, clocks, bend: part === 'promoter' || part === 'terminator' }); if (at != null) { regionS.jump(at); regionS.c = regionS.cT; }
      renderPartPanel();
      if (mrefSel >= 0) applyMref();
    });
  }, { gi, part });
}
function relPos(part, len, o) { return part === 'promoter' ? `${(o - len).toLocaleString()}` : part === 'terminator' ? `+${(o + 1).toLocaleString()}` : `${(o + 1).toLocaleString()}`; }
const PART_SUB = {
  promoter: 'The 1 kb of DNA just upstream of where transcription starts, read 5′→3′ along the gene’s own strand.',
  utr5: 'The stretch of mRNA between its 5′ end and the start codon — copied from DNA, never translated.',
  utr3: 'The stretch of mRNA after the stop codon, up to the poly(A) site where the tail is added.',
  terminator: 'The 1 kb of DNA just past the poly(A) site, where RNA polymerase II lets go of the gene.',
};
function renderPartPanel() {
  const P = curPart; if (!P) return;
  const { gi, part, geo, seq, an } = P, g = G[gi], chr = g[2] === MT ? 'MT' : 'chr' + CHR[g[2]];
  const lo = Math.min(...geo.pieces.map((p) => p[0])), hi = Math.max(...geo.pieces.map((p) => p[1]));
  const facts = [['Location', `<span class="mono">${chr}:${lo.toLocaleString()}–${hi.toLocaleString()}</span>`], ['Length', fmt(geo.len) + (geo.pieces.length > 1 ? ` · ${geo.pieces.length} exon pieces` : '')]];
  if (seq) facts.push(['GC content', `${(an.gc * 100).toFixed(1)}%`], ['CpG sites', `${an.cpgs.length} · obs/exp ${an.oe.toFixed(2)}`]);
  const notes = [];
  if (part === 'promoter') {
    facts.push(['CpG island at the start', P.me && P.me.p ? 'Yes' : 'No']);
    if (seq) facts.push(['TATA box', an.tata ? `<span class="mono">${an.tata.s}</span> at ${an.tata.o - geo.len}` : 'None at −40…−20']);
    if (seq && an.prox) { const isl = an.prox.gc >= 0.5 && an.prox.oe >= 0.6; notes.push(`Nearest the start (−500 to −1): GC ${(an.prox.gc * 100).toFixed(0)}%, CpG observed/expected ${an.prox.oe.toFixed(2)} — ${isl ? 'CpG-island-like (GC ≥ 50% and obs/exp ≥ 0.6).' : 'below the classic CpG-island threshold (GC ≥ 50% and obs/exp ≥ 0.6).'} ${isl || (P.me && P.me.p) ? 'Island promoters are typical of genes used in many cell types; they are normally kept unmethylated while the gene is on.' : 'CpG-poor promoters are more common among genes switched on in particular cell types.'}${an.tata ? ` It also carries a TATA box (<span class="mono">${an.tata.s}</span>), where TATA-binding protein docks to position RNA polymerase II.` : ''}`); }
  } else if (part === 'utr5') {
    if (seq) facts.push(['Upstream ATGs', an.uatg.length ? `${an.uatg.length}` : 'None']);
    if (an.kozak) facts.push(['Start-codon context', `<span class="mono kz">${an.kozak.s.slice(0, 6).toLowerCase()}<b>${an.kozak.s.slice(6, 9)}</b>${an.kozak.s[9]}</span> · ${an.kozak.strength}`]);
    if (an.kozak) notes.push(`Ribosomes scan from the 5′ cap and usually start at the first ATG in good context. A purine (A/G) at −3 ${an.kozak.m3 ? 'is present' : 'is missing'} and a G at +4 ${an.kozak.p4 ? 'is present' : 'is missing'}, so this start codon’s context is <b>${an.kozak.strength}</b>.${an.uatg && an.uatg.length ? ` The ${an.uatg.length} upstream ATG${an.uatg.length > 1 ? 's' : ''} can catch some ribosomes first and dampen translation.` : ''}`);
  } else if (part === 'utr3') {
    if (seq) facts.push(['Poly(A) signal', an.pas ? `<span class="mono">${an.pas.s}</span> · ${an.pas.fromEnd} nt before the end${an.pas.canonical ? '' : ' (variant)'}` : 'None in the last 50 nt'], ['AU-rich elements', `${an.are.length} × AUUUA`]);
    if (seq) notes.push(`${an.pas ? `The ${an.pas.canonical ? '' : 'variant '}hexamer ${an.pas.s.replace(/T/g, 'U')} tells the cleavage machinery to cut ~10–30 nt downstream and add the poly(A) tail.` : 'No canonical poly(A) hexamer sits near the end; cleavage may rely on weaker variants or on an alternative site.'} ${an.are.length >= 3 ? 'Clusters of AUUUA motifs are typical of short-lived mRNAs (cytokines, growth genes).' : ''}`);
  } else if (part === 'terminator' && seq) {
    facts.push(['G/T in first 40 nt', `${Math.round(an.dse.gt * 100)}%${an.dse.s ? ` · <span class="mono">${an.dse.s}</span>` : ''}`]);
    notes.push('Just past the poly(A) site most genes carry a GU- or U-rich downstream element that holds the cleavage complex in place. After cleavage, the exonuclease XRN2 chews into the RNA still attached to polymerase and knocks it off the DNA, usually within a few kilobases.');
  }
  const bm = regionS.bm, curved = CURVED[g[0]];
  if (seq && bm) {
    const top = bm.sites.length ? bm.sites.reduce((a, b) => (b.deg > a.deg ? b : a)) : null;
    facts.push(['Predicted bends ≥ 25°', `${bm.sites.length}`], ['Strongest predicted bend', top ? `${Math.round(top.deg)}° over 31 bp at ${relPos(part, geo.len, top.o)}` : `${Math.round(bm.maxDeg)}° (none ≥ 25°)`]);
  }
  if (P.bends) { const top = P.bends.length ? P.bends.reduce((a, b) => (b.deg > a.deg ? b : a)) : null; facts.push(['Predicted bends ≥ 25°', top ? `${P.bends.length} · strongest ${Math.round(top.deg)}°` : 'None']); if (top) notes.push('The pink Vs on the line mark predicted bends of the DNA double helix this stretch is copied from. The RNA under the magnifier is a single strand and doesn’t keep them.'); }
  // methylation in this part
  const isl = P.islands.length ? `<div class="islist">${P.islands.map(([a, b]) => `<span><i></i>CpG island · ${relPos(part, geo.len, a)} to ${relPos(part, geo.len, b)}</span>`).join('')}</div>` : '<p class="mnote">No annotated CpG island overlaps this part.</p>';
  const clk = P.clocks.length ? P.clocks.map((k) => `<button class="cgrow" data-o="${k.o}"><b>${k.id}</b><span>position ${relPos(part, geo.len, k.o)}</span><div>${weightsHTML(k.c[3])}</div></button>`).join('') : '<p class="mnote">None of the four clocks uses a CpG inside this part.</p>';
  card.innerHTML = `
    <button class="x" aria-label="Back">×</button>
    <div class="kicker" style="--c:${RCOL[part]}"><i></i>In focus · ${esc(REGION_TITLE[part])}</div>
    <h2>${esc(g[0])}</h2>
    <p class="fullname">${PART_SUB[part]}</p>
    ${ALL && outerOf(P) ? `<button type="button" class="ageon beyond">Read on ${part === 'promoter' ? 'before' : 'after'} these 1,000 letters ›</button>` : ''}
    <dl class="facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
    ${notes.length ? `<p class="summary pnote">${notes.join(' ')}</p>` : ''}
    ${part === 'promoter' || part === 'terminator' ? `<section class="sec"><h3>Nucleosomes <span class="badge">typical layout</span></h3><p class="summary pnote">${part === 'promoter' ? NUC_PROM : NUC_TERM}</p></section>` : ''}
    ${seq && bm ? `<section class="sec"><h3>DNA that bends by itself <span class="badge">${curved ? 'intrinsic curvature' : 'predicted'}</span></h3>${curved ? `<p class="summary">${esc(curved)}</p>` : ''}<p class="summary pnote">${esc(BEND_INFO)}${curved ? '' : ' No experiment has mapped bends in this gene.'}</p></section>` : ''}
    <section class="sec lenssec"><h3>Under the magnifier</h3><div class="lensread"></div></section>
    <section class="sec meth"><h4>Methylation</h4><div class="agebox4"></div><div class="mrefbox"></div>${isl}<h4>Epigenetic clock sites</h4>${clk}</section>
    <section class="sec"><h3>Full sequence <span class="badge">${seq ? fmt(seq.length) : 'not bundled'}</span></h3><div class="seqbox pseq"></div></section>
    <section class="sec"><h3>What this part does</h3><p class="summary">${REGION_INFO[part]}</p></section>
    <p class="source">${seq ? 'Sequence: GRCh38 reference. ' : ''}Exon structure: Ensembl canonical transcript, GENCODE 50. CpG islands: UCSC islands from the Illumina 450K and EPIC hg38 annotation; clock sites: published models via biolearn.</p>`;
  card.classList.add('open'); card.scrollTop = 0;
  card.querySelector('.x').onclick = goBack;
  card.querySelectorAll('.cgrow').forEach((b) => b.onclick = () => regionS.jump(+b.dataset.o)); const by = card.querySelector('.beyond'); if (by) by.onclick = () => waitOn(by, readAt(G[gi][2], outerOf(P), gi));
  renderMrefBox(); renderPartSeq(); renderLensRead(); ageRefresh();
}
const SEQ_MARK = { tata: 'mk-tata', pas: 'mk-pas', uatg: 'mk-atg', are: 'mk-are', dse: 'mk-dse' };
// The full sequence is drawn once, as 40-base lines of 10-base blocks. When the magnifier moves, only the
// lines it leaves or enters are redrawn, and the box scrolls so the bases under the lens sit in its middle.
const SEQ_LINE = 40;
function seqLineHTML(P, li, a, b) {
  const s = P.seq, rna = P.rna, from = li * SEQ_LINE, to = Math.min(s.length, from + SEQ_LINE);
  let html = '';
  for (let k = from; k < to; k += 10) {
    const kEnd = Math.min(to, k + 10); let blk = '', run = '', rc = null;
    const flush = () => { if (run) blk += rc ? `<span class="${rc}">${run}</span>` : run; run = ''; };
    for (let i = k; i < kEnd; i++) {
      let c = P.cls[i] || (P.cg && ((s[i] === 'C' && s[i + 1] === 'G') || (s[i] === 'G' && s[i - 1] === 'C')) ? 'cg' : ''); if (i >= a && i < b) c = (c ? c + ' ' : '') + 'inlens';
      if (c !== rc) { flush(); rc = c; }
      run += rna && s[i] === 'T' ? 'U' : s[i];
    }
    flush();
    html += `<span class="blk" data-o="${k}">${blk}</span>${kEnd < to ? ' ' : ''}`;
  }
  return html;
}
function renderPartSeq() {
  const P = curPart, box = card.querySelector('.pseq'); if (!P || !box) return;
  if (!P.seq) { box.innerHTML = '<p class="mnote">The DNA sequence of this part isn’t in the bundled data for this gene.</p>'; return; }
  const s = P.seq; P.rna = P.part === 'utr5' || P.part === 'utr3';
  P.cls = new Array(s.length).fill('');
  P.an.cpgs.forEach((i) => { P.cls[i] = 'cg'; if (i + 1 < s.length) P.cls[i + 1] = 'cg'; });
  P.an.feats.forEach((f) => { if (SEQ_MARK[f.k]) for (let i = f.o; i < f.o + f.len && i < s.length; i++) P.cls[i] = SEQ_MARK[f.k]; });
  const [a, b] = regionS.window(); P.lensAB = [a, b];
  const nLines = Math.ceil(s.length / SEQ_LINE);
  let lines = ''; for (let li = 0; li < nLines; li++) lines += `<span class="sl" data-l="${li}">${seqLineHTML(P, li, a, b)}</span>`;
  box.innerHTML = `<div class="seqmeta">${P.rna ? 'Shown as RNA (U for T). ' : ''}<span class="cg">CpG</span>${P.part === 'promoter' ? ' · <span class="mk-tata">TATA box</span>' : ''}${P.part === 'utr5' ? ' · <span class="mk-atg">upstream AUG</span>' : ''}${P.part === 'utr3' ? ' · <span class="mk-pas">poly(A) signal</span> · <span class="mk-are">AUUUA</span>' : ''}${P.part === 'terminator' ? ' · <span class="mk-dse">GU-rich element</span>' : ''} · <span class="inlens">under the magnifier</span> · click any block to move the magnifier there</div>
    <pre class="dna pseqpre">${lines}</pre><div class="copyrow"><button data-c="seq">Copy sequence</button><span class="copied"></span></div>`;
  P.pre = box.querySelector('pre'); P.lineEls = P.pre.querySelectorAll('.sl');
  P.pre.onclick = (e) => { const blk = e.target.closest('.blk'); if (blk) regionS.jump(+blk.dataset.o + 5); };
  box.querySelector('[data-c]').onclick = async () => { try { await navigator.clipboard.writeText(P.rna ? s.replace(/T/g, 'U') : s); box.querySelector('.copied').textContent = 'Copied'; } catch (e) { box.querySelector('.copied').textContent = 'Copy blocked — select the text instead'; } };
  centerSeqOnLens(false);
}
function updateSeqLens() {
  const P = curPart; if (!P || !P.seq || !P.pre || !P.pre.isConnected) return;
  const [a, b] = regionS.window(), [oa, ob] = P.lensAB || [0, 0];
  if (a === oa && b === ob) return;
  const touched = new Set();
  for (const [x, y] of [[oa, ob], [a, b]]) for (let li = Math.floor(x / SEQ_LINE); li <= Math.floor(Math.max(x, y - 1) / SEQ_LINE); li++) touched.add(li);
  touched.forEach((li) => { const el = P.lineEls[li]; if (el) el.innerHTML = seqLineHTML(P, li, a, b); });
  P.lensAB = [a, b];
  centerSeqOnLens(true);
}
function centerSeqOnLens(smooth) {
  const P = curPart; if (!P || !P.pre) return;
  const [a, b] = P.lensAB, mid = Math.floor((a + Math.max(a, b - 1)) / 2), el = P.lineEls[Math.floor(mid / SEQ_LINE)]; if (!el) return;
  const top = Math.max(0, Math.round(el.offsetTop - (P.pre.clientHeight - el.offsetHeight) / 2));
  if (smooth && top === P.lastTop) return; P.lastTop = top;
  try { P.pre.scrollTo({ top, behavior: smooth ? 'smooth' : 'auto' }); } catch (e) { P.pre.scrollTop = top; }
}
function renderLensRead() {
  const P = curPart, box = card.querySelector('.lensread'); if (!P || !box) return;
  const [a, b] = regionS.window();
  const where = `${relPos(P.part, P.geo.len, a)} to ${relPos(P.part, P.geo.len, b - 1)}`;
  if (!P.seq) { box.innerHTML = `<p class="mnote">Positions ${where}. Scroll over the scene or drag to move along the ${REGION_TITLE[P.part].toLowerCase()}.</p>`; return; }
  const rna = (P.part === 'utr5' || P.part === 'utr3') && !tfBar.on, w = P.seq.slice(a, b), COMPL = { A: 'T', T: 'A', G: 'C', C: 'G', N: 'N' };
  const paint = (x) => x.split('').map((c) => `<i class="b${c}">${rna && c === 'T' ? 'U' : c}</i>`).join('');
  const inside = P.an.feats.filter((f) => f.major && f.o + Math.max(1, f.len) > a && f.o < b).map((f) => f.label);
  const cgs = P.an.cpgs.filter((i) => i >= a && i < b).length;
  box.innerHTML = `<div class="lensmeta">Positions ${where}${cgs ? ` · ${cgs} CpG${cgs > 1 ? 's' : ''}` : ''}${inside.length ? ` · ${inside.join(', ')}` : ''}</div>
    <div class="lensseq">${rna ? `<span class="lab">5′</span>${paint(w)}<span class="lab">3′</span>` : `<span class="lab">5′</span>${paint(w)}<span class="lab">3′</span><br><span class="lab">3′</span>${paint(w.split('').map((c) => COMPL[c] || 'N').join(''))}<span class="lab">5′</span>`}</div>`;
}
let lensRaf = 0, lensT = 0;
function onRegionPos() {
  // the highlighted lines follow the magnifier every frame; the small 'under the magnifier' panel settles a moment later
  if (!lensRaf) lensRaf = requestAnimationFrame(() => { lensRaf = 0; updateSeqLens(); });
  clearTimeout(lensT); lensT = setTimeout(renderLensRead, 90); tfMoved();
}

// ── level 6 · one exon or intron ──
let lvPiece = -1, curPiece = null; const intrFiles = new Map(), geneSrc = { gi: -1, p: null, v: null };
function intrOf(gi, st) {
  let f = INTR.length - 1; while (f > 0 && INTR[f] > gi) f--;
  if (!intrFiles.has(f)) { intrFiles.set(f, get(`intr/${f}.json`).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).catch((e) => { intrFiles.delete(f); throw e; })); }
  return intrFiles.get(f).then((o) => unpackIntrons(o[String(gi - INTR[f])], st));
}
// The long introns come with the page as their two ends; the letters between arrive from the genome's own files (letters.js) a moment later and replace them.
// v.more: a promise while they are on their way and after; v.wait: on their way; v.bad: they did not come
const cutAt = (v, p) => !!(v && v.src && v.src.intr && (p & 1) && v.src.intr.introns[p >> 1] && v.src.intr.introns[p >> 1].three != null);
function wholeIntrons(gi, st, v) {
  const E = st.exons.flat(), ends = v.src.intr; v.wait = true; v.bad = false;
  v.more = lettersOf(G[gi][2], Math.min(...E), Math.max(...E)).then((q) => {
    const all = unpackGene(q, st); if (!ends.introns.every((a, i) => { const w = all.introns[i].five; return a.three == null ? w === a.five : w.startsWith(a.five) && w.endsWith(a.three); })) throw new Error('letters differ from the ends');
    v.src.intr = all; v.wait = false; if (mutX && !mutX.X && !mutX.wait) mutX = null;
    if (level === 8 && lvGene === gi && geneSrc.v === v && curPiece && !curPiece.of && !curPiece.part && !curPiece.isEx && !curPiece.whole) { const P = atomPieceAt(curPiece.p); if (P) atomTo(P, Math.round(atomS.cT)); }
  }).catch((e) => { console.warn(e); v.wait = false; v.bad = true; });
}
// everything a gene's pieces are made from: spliced RNA, introns, flanking DNA, bends, methylation marks
function pieceSource(gi) {
  if (geneSrc.gi === gi) return geneSrc.p;
  geneSrc.gi = gi; geneSrc.v = null;
  geneSrc.p = structOf(gi).then((st) => {
    if (!st) return null; let failed = false;
    return Promise.all([st.cds ? Promise.all([seqOf(gi), dnaShard('u', G[gi][2])]) : null, intrOf(gi, st).catch(() => { failed = true; return null; }), partSeq(gi, 'promoter'), partSeq(gi, 'terminator'), geneS.g === G[gi] && geneS.bend ? geneS.bend : bendOf(gi, st), methOf(gi)]).then(async ([co, intr, prom, term, bend, me]) => {
      let cds = null, mature = null;
      if (co && co[0]) { const [u5, u3] = await Promise.all([partSeq(gi, 'utr5'), partSeq(gi, 'utr3')]); cds = co[0]; mature = (u5 || '') + cds + (u3 || ''); }
      const v = { st, src: { mature, cds, intr, prom, term }, bend, me, failed }; if (intr && intr.introns.some((r) => r.three != null)) wholeIntrons(gi, st, v); if (geneSrc.gi === gi) { geneSrc.v = v; if (failed) geneSrc.gi = -1; } return v;
    });
  });
  return geneSrc.p;
}
function goPiece(gi, p, at = null, again = false, tg = null) { // again: the same piece, now with more letters
  const step = level === 6 && lvGene === gi, open = (f, o) => (again ? f() : goLevel(6, f, o));
  open(() => {
    lvGene = gi; lvChr = G[gi][2]; lvPart = 'cds'; lvPiece = p; const draw = (v, keep) => {
      const P = buildPiece({ g: G[gi], st: v.st, p, src: v.src || {}, bend: v.bend || null, me: v.me || null, mito: G[gi][2] === MT }); if (!P) return; P.loading = !v.src; P.failed = !!v.failed; P.bad = !!v.bad;
      curPiece = P; P.gi = gi; pieceS.show(P, { keep, at }); renderPiecePanel();
    };
    if (again) { pieceSource(gi).then((v) => { if (v && lvGene === gi && lvPiece === p && level === 6) { draw(v, true); if (mutBar.on || tfBar.on) ageRefresh(); } }).catch((e) => console.warn(e)); return; }
    const src = () => pieceSource(gi).then((v) => (v && v.wait && cutAt(v, p) ? v.more.then(() => v) : v));
    if (geneSrc.gi === gi && geneSrc.v && !(geneSrc.v.wait && cutAt(geneSrc.v, p))) { curStruct = geneSrc.v.st; draw(geneSrc.v, false); return; }
    const st = stObj.get(gi); if (st) draw({ st }, false); else { curPiece = null; pieceS.P = null; pieceS.layer.innerHTML = ''; card.innerHTML = `<h2>${esc(G[gi][0])}</h2><p class="fullname">Loading…</p>`; card.classList.add('open'); }
    src().then((v) => { if (!v || lvGene !== gi || lvPiece !== p || level !== 6) return; curStruct = v.st; draw(v, !!st); }).catch((e) => console.warn(e));
  }, { gi, part: 'cds', piece: p, step, ...tg });
}
// ── level 8 · the atoms, base pair by base pair ── (scene in atoms.js; its coordinates are part of the code)
// A walk along the gene's own DNA: promoter (−1), exons and introns (0 … nP − 1), termination region (nP). UTRs are shown as the exon they lie in.
const COMPL = { A: 'T', T: 'A', G: 'C', C: 'G' }, isUtr = (p) => p === 'utr5' || p === 'utr3';
const atomUtr = (P, o) => { if (!isUtr(lvPart) || !P || P.part || !P.isEx || P.kind(o) !== 'u' || !curStruct) return -1; return toOffset(partPieces(lvPart, G[P.gi], curStruct, CHROMS[G[P.gi][2]].len), P.pos(o)); }; // place in the UTR it was opened from, −1 = no longer in it
const atomCrumb = () => { if (isFree()) { const P = atomS.P, o = Math.round(atomS.cT), b = P && P.base(o); return P ? `${b ? `${b}–${COMPL[b] || 'N'} · ` : ''}${P.pos(o).toLocaleString()}` : ''; } const P = atomS.P, o = Math.round(atomS.cT), b = P && P.base(o), u = atomUtr(P, o), n = u >= 0 ? (u + 1).toLocaleString() : P && P.part === 'promoter' ? `−${(P.len - o).toLocaleString()}` : P && P.part ? `+${(o + 1).toLocaleString()}` : (o + 1).toLocaleString(); return b ? `${b}–${COMPL[b] || 'N'} · ${n}` : `Base ${n}`; };
// one stretch of the gene as the atom view needs it; v: the gene's letters (pieceSource)
function atomPiece(gi, v, p) {
  const st = v.st, nP = st.exons.length * 2 - 1, mito = G[gi][2] === MT, make = (q) => buildPiece({ g: G[gi], st, p: q, src: v.src || {}, bend: v.bend || null, me: v.me || null, mito });
  if (p >= 0 && p < nP) { const P = make(p); if (!P || !P.len) return null; P.gi = gi; P.loading = false; return P; } if (p < -1 || p > nP) return null;
  const part = p < 0 ? 'promoter' : 'terminator', seq = v.src && (p < 0 ? v.src.prom : v.src.term), geo = partPieces(part, G[gi], st, CHROMS[G[gi][2]].len), n = make(p < 0 ? 0 : nP - 1); if (!seq || seq.length !== geo.len || !geo.pieces.length) return null;
  const [a, b] = geo.pieces[0], len = geo.len, plus = geo.plus, nx = (o) => (p < 0 ? (o >= len ? o - len : -1) : o < 0 ? n.len + o : -1), near = (o) => { const q = n ? nx(o) : -1; return q >= 0 && q < n.len && Math.abs(o < 0 ? o : o - len) < 24 ? q : -1; };
  const P = { g: G[gi], gi, st, ex: st.exons, p, part, i: -1, isEx: false, len, a, b, plus, nP, known: len, whole: true, mito, own: [], bends: [], clocks: [], feats: [], islands: [],
    base(o) { if (o >= 0 && o < len) return seq[o]; const q = near(o); return q < 0 ? null : n.base(q); }, kind(o) { if (o >= 0 && o < len) return 'd'; const q = near(o); return q < 0 ? 'x' : n.kind(q); },
    text(x, y) { let t = ''; for (let o = x; o < y; o++) t += P.base(o) || '·'; return t; }, pos(o) { return plus ? a + o : b - o; }, off(pos) { return plus ? pos - a : b - pos; } }; return P;
}
const atomName = (P) => (P.free ? P.nm : P.part ? REGION_TITLE[P.part] : pieceName(P.p));
function openAtoms(P, o, tg) {
  mutAuto = 0; atomNearDone = !(ageBar.on || stemBar.on);
  goLevel(8, () => { curPiece = P; if (!P.of) mutP0 = P; if (P.part) { lvPart = P.part; lvPiece = -1; } else if (!isUtr(lvPart)) { lvPart = 'cds'; lvPiece = P.p; } else lvPiece = -1; atomS.names = innerWidth > 760; atomS.methAt = atomMethAt; atomS.show(P, o); renderAtoms(); atomButtons(); card.scrollTop = 0; atomSites(); ageRefresh(); }, { gi: lvGene, ...tg });
}
function goAtoms(o) { const P = curPiece; if (level !== 6 || switching || !P || !P.base(o)) return; o = Math.max(0, Math.min(P.len - 1, o)); openAtoms(P, o, { base: o }); }
// from the promoter, a UTR or the termination region: the letters of the whole gene are needed to walk on past its ends
let atomWaits = false;
function goAtomsPart(o) {
  const C = curPart; if (level !== 5 || switching || atomWaits || !C || !C.seq) return; const { gi, part, geo } = C; o = Math.max(0, Math.min(geo.len - 1, o)); atomWaits = true; regionS.wait(true);
  pieceSource(gi).then((v) => {
    atomWaits = false; regionS.wait(false); if (level !== 5 || switching || lvGene !== gi || lvPart !== part || !v) return; curStruct = v.st; const nP = v.st.exons.length * 2 - 1; let P = null, x = o;
    if (!isUtr(part)) P = atomPiece(gi, v, part === 'promoter' ? -1 : nP); else { const pos = toGenomic(geo, o); for (let p = 0; p < nP && !P; p += 2) { const q = atomPiece(gi, v, p); if (q && pos >= q.a && pos <= q.b) { P = q; x = q.off(pos); } } }
    if (P && P.base(x)) openAtoms(P, x, { base: o, part });
  }).catch((e) => { atomWaits = false; regionS.wait(false); console.warn(e); });
}
// past the end of one stretch the pairs run on into the next; r: how far past
function stepAtoms(dir, r) { if (level !== 8 || switching || !curPiece) return; if (curPiece.free && !atomPieceAt(curPiece.p + dir)) { freeEnd(dir); return; } const P = atomPieceAt(curPiece.p + dir); if (P) atomTo(P, dir > 0 ? Math.max(0, r) : P.len + Math.min(-1, r)); }
const atomPieceAt = (p) => (isFree() ? freeNext(p) : geneSrc.v && geneSrc.gi === lvGene ? atomPiece(lvGene, geneSrc.v, p) : null);
function atomTo(P, o) { curPiece = P; if (P.free) setFree(P); mutP0 = P; if (P.part) { lvPart = P.part; lvPiece = -1; } else { lvPart = 'cds'; lvPiece = P.p; } atomS.show(P, o, { keep: true }); atomSites(); if (mutBar.on || tfBar.on) ageRefresh(); else atomPanel(); }
// ── methylation at the atoms ── every CpG in view and how many DNA copies carry the methyl group. The arrays of the two layers come first (atF, atM);
// where they have no value in the chosen tissue or cell, the sequencing of the Human Methylation Atlas fills in (atA), always marked as such
let atF = null, atM = null, atomNearDone = true, atA = null, atErr = false, atCell = -1; // atCell: the sequenced cell type chosen here or on levels 4–5, −1 = none yet
const seqOn = () => ageBar.on && ageBar.seq >= 0, seqCell = () => (seqOn() ? ageBar.seq : atCell >= 0 ? atCell : !stemBar.on && TIS[ageBar.t].k === 'muscle' ? 4 : 0);
function pickCell(t) { if (seqOn()) { atCell = t; ageBar.setSeq(t); return; } atCell = t; atomS.sig = ''; atomButtons(); renderAtoms(); }
function atomSeqLoad() {
  const P = curPiece, Q = P.of || P; atA = null; atErr = false;
  atlasOf(G[lvGene][2], Q.a - 30, Q.b + 30).then((A) => { if (curPiece !== P || level !== 8) return; atA = A; atomS.sig = ''; renderAtoms(); }).catch((e) => { console.warn(e); if (curPiece !== P || level !== 8) return; atErr = true; atomS.sig = ''; renderAtoms(); });
}
// the ten sequenced levels of the CpG with its C at cg, found by its place in the genome; null = the genome has no CpG there (a mutation made this one)
function atomSeq(cg) {
  const P = atomS.P, Q = P.of || P; let o = cg; if (P.of) { const M = P.mut; if (cg >= M.o && cg < M.o + M.n) return null; if (cg >= M.o + M.n) o = cg - (P.len - Q.len); }
  const p = Q.pos(o); return atA ? atA.at(Q.plus ? p : p - 1) : null;
}
function atomSites() {
  atomSeqLoad(); const P = curPiece, c = G[lvGene][2], Q = P.of || P; atM = null; if (c > 21) { atF = null; atM = new Map(); atomS.sig = ''; return; }
  ageFile(c).then((F) => { if (curPiece !== P || level !== 8) return; const S = sitesIn(F, Q.a - 30, Q.b + 30, (p) => { const o = Q.off(Q.plus ? p : p + 1); return P.of ? P.sh(o) : o; }); atF = F; atM = new Map(S.off.map((o, k) => [o, S.idx[k]])); atomS.sig = ''; atomJump(); renderAtoms(); }).catch((e) => { console.warn(e); if (curPiece === P) { atM = null; atomS.sig = ''; } });
}
const atomNow = () => (stemBar.on ? { s: stemBar.s, who: STATES[stemBar.s].label } : { t: ageBar.t, who: `${TIS[ageBar.t].label}, age ${Math.round(ageBar.age)}` });
// the array value in the chosen tissue or cell, −1 = none
function atomArr(cg) { const i = atM ? atM.get(cg) : null; if (i == null || seqOn()) return -1; const w = atomNow(); return w.s != null ? stemAt(atF, i, w.s) : levelAt(atF, i, w.t, ageBar.age); }
// what the atoms show: { v: share or −1, i: array record, seq: the value is from sequencing, t: its cell type, say }
function atomMethAt(cg) {
  if (!atM) return { v: -1, i: null, say: 'Loading its methylation…' }; const i = atM.has(cg) ? atM.get(cg) : null, a = atomArr(cg), who = atomNow().who; if (a >= 0) return { v: a, i, say: `${who}: ${Math.round(a * 100)}% of DNA copies carry it` };
  if (seqOn() && atA) { const L = atomSeq(cg), C = CELLS[seqCell()]; return !L ? { v: -1, i, say: 'Not known: the reference genome has no CpG here' } : L[seqCell()] >= 0 ? { v: L[seqCell()], i, seq: true, t: seqCell(), say: `${C.label}, by sequencing: ${Math.round(L[seqCell()] * 100)}% of DNA copies carry it` } : { v: -1, i, t: seqCell(), say: `Not known: fewer than 5 sequencing reads in ${C.of}` }; }
  const why = i == null ? 'no array probe reads this CpG' : `no array value in ${who.replace(/, age.*/, '').toLowerCase()}`; if (atErr) return { v: -1, i, say: `Not known: ${why}, and the sequencing data did not load` }; if (!atA) return { v: -1, i, say: 'Loading its methylation…' };
  const t = seqCell(), L = atomSeq(cg); if (!L) return { v: -1, i, say: 'Not known: the reference genome has no CpG here' };
  return L[t] >= 0 ? { v: L[t], i, seq: true, t, say: `${CELLS[t].label}, by sequencing: ${Math.round(L[t] * 100)}% of DNA copies carry it (${why})` } : { v: -1, i, t, say: `Not known: ${why}, and fewer than 5 sequencing reads in ${CELLS[t].of}` };
}
// the CpGs before and after base o that are measured in the chosen tissue or cell
function atomNear(o) { let a = null, b = null; if (atM && atomS.P) for (const x of atM.keys()) { if (x < 0 || x >= atomS.P.len - 1 || atomArr(x) < 0) continue; if (x + 1 < o && (a == null || x > a)) a = x; if (x > o && (b == null || x < b)) b = x; } return [a, b]; }
// a layer was just switched on: go to the nearest measured CpG if none is here
function atomJump() { if (atomNearDone || !atM || !(ageBar.on || stemBar.on)) return; atomNearDone = true; const o = Math.round(atomS.cT), cg = atomS.cpg(o); if (cg >= 0 && atomArr(cg) >= 0) return; const [a, b] = atomNear(o), to = a == null ? b : b == null ? a : o - a < b - o ? a : b; if (to != null) atomS.jump(to); }
function atomLayer() {
  ageShow = false;  const c = G[lvGene][2], none = c > 21 && ageBar.seq < 0 ? 'No ages here: no array value for X, Y or mitochondrial CpGs. Shown: sequencing' : ''; ageBar.none(ageBar.on ? none : ''); if (stemBar.on) stemBar.paint(c > 21 ? 'No stem cell values for X, Y or mitochondrial CpGs. Shown: sequencing' : ''); if (!ageBar.on && !stemBar.on) atomNearDone = false;
  atomButtons(); if (stemBar.on) stemData().then(() => { if (level === 8) { atomS.sig = ''; atomJump(); renderAtoms(); } }).catch(() => {}); else atomJump(); atomS.sig = ''; renderAtoms();
}
function atomMeth(cg) { if (cg !== atomS.cpg(Math.round(atomS.cT))) atomS.go(cg); renderAtoms(); atomShow('.atomme'); }
function atomShow(sel) { setTimeout(() => { const e = card.querySelector(sel); if (!e) return; if (card.classList.contains('sf-collapsed')) { const b = card.querySelector('.sf-open'); if (b) b.click(); } card.scrollTo({ top: Math.max(0, e.offsetTop - 14), behavior: 'smooth' }); e.classList.remove('flash'); void e.offsetWidth; e.classList.add('flash'); }, 130); }
let atomT = 0;
function atomPanel() { const P = atomS.P, o = Math.round(atomS.cT); if (isUtr(lvPart) && atomUtr(P, o) < 0) { lvPart = 'cds'; lvPiece = P.p; } updateCrumbs(); clearTimeout(atomT); if (!card.querySelector('.atomcard')) renderAtoms(); else atomT = setTimeout(() => { if (level === 8) renderAtoms(); }, 90); }
function atomMethHTML(P, o) {
  const cg = atomS.cpg(o), x = G[lvGene][2] > 21, [a, b] = atomNear(o), nb = (q, d) => (q == null ? '' : `<button type="button" class="ageon anear" data-o="${q}">${d < 0 ? '‹ ' : ''}${(d < 0 ? o - q : q - o).toLocaleString()} bases ${d < 0 ? 'back' : 'on'}${d > 0 ? ' ›' : ''}</button>`), near = !seqOn() && (a != null || b != null) ? `<p class="mnote">Next CpGs an array reads in ${esc(atomNow().who.replace(/, age.*/, '').toLowerCase().replace(/^ips /, 'iPS '))}</p><div class="anears">${nb(a, -1)}${nb(b, 1)}</div>` : '';
  if (cg < 0) return near ? `<section class="sec atomme"><h3>Methylation</h3><p class="summary">This pair is not part of a CpG, the place where our DNA is usually methylated.</p>${near}</section>` : '';
  const i = atM ? atM.get(cg) : null, about = '<p class="summary">A C followed by a G, a CpG. Enzymes can add a methyl group (one carbon, three hydrogens) to carbon 5 of the C. It points into the major groove and leaves the pairing as it is. The G on the other strand faces a C of its own, so both strands usually carry the mark.</p>', clk = geneSrc.gi === P.gi && geneSrc.v && geneSrc.v.me && geneSrc.v.me.c ? geneSrc.v.me.c.find((c) => (P.of || P).off(P.plus ? c[1] : c[1] + 1) === cg) : null;
  const now = atomMethAt(cg), c = G[lvGene][2], seq = atErr ? '<h4>By sequencing, in ten cell types</h4><p class="mnote warnline">These values could not be loaded. Check your connection. <button type="button" class="linkish seqre">Try again</button></p>' : !atA ? '<p class="mnote">Loading the sequencing data…</p>' : seqRows({ L: atomSeq(cg), t: seqCell(), on: !!now.seq, arr: i != null, made: !!P.of, chr: c === 22 ? 'X' : c === 23 ? 'Y' : c === MT ? 'MT' : '' });
  const solid = '<p class="mnote">On the atoms the methyl group is solid where at least half of the DNA copies carry it and see-through where fewer do. Both strands get the same value: arrays and sequencing count the CpG as one.</p>';
  if (i == null) { const L = atA && atomSeq(cg), C = CELLS[seqCell()], head = !atM || (!atA && !atErr) ? '<b>Loading…</b>' : now.seq ? `<b>${Math.round(now.v * 100)}% in ${C.of}</b>, read by sequencing.` : L && L.some((v) => v >= 0) ? `<b>Not known in ${C.of}</b>: fewer than 5 reads.` : '<b>Not known.</b>';
    return `<section class="sec atomme"><h3>Methylation at this CpG</h3><p class="summary">${head}${!atM ? '' : ` ${x ? 'The array studies here leave out X, Y and mitochondrial DNA' : 'No array probe reads this CpG, as is the case for most'}, so there is no value by age or tissue.`}</p>${seq}${solid}${about}${near}</section>`; }
  return `<section class="sec atomme"><h3>Methylation at this CpG</h3>${now.seq && seqOn() ? `<p class="summary">The atoms show <b>${CELLS[now.t].of}: ${Math.round(now.v * 100)}%</b>, read by sequencing.</p>` : now.seq ? `<p class="summary">The arrays have no value in ${esc(atomNow().who.replace(/, age.*/, '').toLowerCase().replace(/^ips /, 'iPS '))}, so the atoms show <b>${CELLS[now.t].of}, read by sequencing: ${Math.round(now.v * 100)}%</b>.</p>` : ''}${cpgCard({ F: atF, i, bar: ageBar, stem: stemBar, where: (p) => `${'chr' + CHR[c]}:${p.toLocaleString()} · ${cpgWhere(p, lvGene, curStruct, 0)}` })}${seq}${clk ? `<p class="summary"><b>An epigenetic-clock CpG.</b> Its level helps to estimate age from DNA.</p>${weightsHTML(clk[3])}` : ''}${solid}${about}${near}</section>`;
}
function atomAaHTML(P, o) {
  const cod = atomS.codonAt(o); if (!cod) return ''; const r = residue(P, cod.k), w = [0, 1, 2].map((i) => (cod.o0 + i >= P.cd.lead && cod.o0 + i < P.cd.lead + P.cd.len ? P.base(cod.o0 + i) : null)), whole = w.every(Boolean), rna = whole ? w.join('').replace(/T/g, 'U') : '', nb = [-1, 1].map((d) => { const q = residue(P, cod.k + d); return q && q.c !== '*' ? `${q.n} ${(cod.k + d + 1).toLocaleString()}` : null; });
  if (r.c === '*') return `<section class="sec atomaa"><h3>The stop codon</h3><p class="summary">${whole ? `<b>${w.join('')}</b> (${rna} in the RNA)` : 'This codon'} stands for no amino acid. The ribosome lets go here, so the chain ends with ${nb[0] || 'the one before'}.</p></section>`;
  const cls = { np: 'repels water', po: 'polar, likes water', ba: 'positively charged', ac: 'negatively charged' }[Object.keys(AA_COL).find((k) => AA_COL[k] === r.col)] || '';
  return `<section class="sec atomaa"><h3 style="color:${r.col}">${AA_FULL[r.c] || r.n} ${(cod.k + 1).toLocaleString()}</h3><p class="summary">${whole ? `The codon <b>${w.join('')}</b> stands for it.` : 'Its codon is split between two exons; splicing joins the letters.'} The cell reads it from the RNA copy${whole ? ` (${rna})` : ''}, not from the DNA itself.${cls ? ` Its side chain ${cls === 'repels water' ? 'repels water' : `is ${cls}`}.` : ''}${nb.some(Boolean) ? ` Peptide bonds join it to ${nb.filter(Boolean).join(' and ')}.` : ''}</p><p class="mnote">DNA and chain are drawn to the same scale. A codon’s three pairs take up 10 Å of the double helix (19 Å unwound, as here), one amino acid adds 3.1 Å to the chain. The chain is drawn stretched out; in the finished protein it is folded.</p></section>`;
}
function renderAtoms() {
  if (card.querySelector('.atomcard')) card.classList.remove('fresh'); // the card changes quietly while one walks along
  const S = atomS, P = S.P, o = Math.round(S.cT), b = P.base(o), g = G[P.gi], nm = atomName(P), chr = g[2] === MT ? 'MT' : 'chr' + CHR[g[2]], y = card.classList.contains('open') ? card.scrollTop : 0, keep = !!card.querySelector('.atomcard'); if (!b || !COMPL[b]) { card.innerHTML = `<div class="atomcard"></div><button class="x" aria-label="Back">×</button><h2>${esc(P.free ? `${P.chr}:${P.pos(o).toLocaleString()}` : g[0])}</h2><p class="fullname">${b === 'N' ? 'The reference genome has no known letter here.' : 'The letters of this stretch aren’t loaded.'}</p>`; card.querySelector('.x').onclick = goBack; return; }
  const u = atomUtr(P, o), place = P.free ? freePlace(P, o) : P.part === 'promoter' ? `promoter, ${(P.len - o).toLocaleString()} base${P.len - o > 1 ? 's' : ''} before the start` : P.part ? `termination region, ${(o + 1).toLocaleString()} past the end` : `${u >= 0 ? `${REGION_TITLE[lvPart]}, base ${(u + 1).toLocaleString()} · ` : ''}${nm.toLowerCase()}, base ${(o + 1).toLocaleString()} of ${P.len.toLocaleString()}`;
  const c = COMPL[b], H = hbonds(b), cg = S.cpg(o), F = [['Place', `<span class="mono">${chr}:${P.pos(o).toLocaleString()}</span>`], ['In', place], ['This strand', `${BASE_NAME[b]} (${b})<br>${PURINE[b] ? 'a purine, two rings' : 'a pyrimidine, one ring'}`], ['Other strand', `${BASE_NAME[c]} (${c})<br>${PURINE[c] ? 'a purine, two rings' : 'a pyrimidine, one ring'}`]];
  if (P.cd && P.prot && P.kind(o) === 'c') { const k = P.codon(o), r = residue(P, k), o0 = P.cd.lead + k * 3 - P.cd.from, w = [0, 1, 2].map((i) => P.base(o0 + i) && o0 + i >= P.cd.lead && o0 + i < P.cd.lead + P.cd.len ? P.base(o0 + i) : null); if (r) F.push(['Codon', `${w.every(Boolean) ? `<span class="mono kz">${w.map((x, i) => (o0 + i === o ? `<b>${x}</b>` : x)).join('')}</span> · ` : ''}letter ${o - o0 + 1} of 3`], [r.c === '*' ? 'Stands for' : 'Amino acid', r.c === '*' ? 'stop' : `${r.n} ${k + 1}`]); }
  const hb = H.map((h) => `<li><span class="mono">${h.a}</span> of ${BASE_NAME[b].toLowerCase()} and <span class="mono">${h.b}</span> of ${BASE_NAME[c].toLowerCase()} · ${h.d.toFixed(2)} Å</li>`).join('');
  const mut = P.mut && P.mut.n && o >= P.mut.o && o < P.mut.o + P.mut.n && P.of ? `<p class="summary"><b style="color:${P.mut.col}">This is the mutated letter.</b></p>` : '', me = atomMethHTML(P, o);
  card.innerHTML = `<div class="atomcard"></div>
    <button class="x" aria-label="Back">×</button>
    <div class="kicker" style="--c:${BASE_COL_[b]}"><i></i>In focus · one base pair</div>
    <h2>${b}–${c}</h2><p class="fullname">${esc(P.free ? nm : g[0])} · ${BASE_NAME[b]} opposite ${BASE_NAME[c].toLowerCase()}</p>${mut}
    <dl class="facts">${F.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
    ${cg >= 0 || ageBar.on || stemBar.on ? me : ''}${atomAaHTML(P, o)}
    <section class="sec"><h3>What holds the pair together</h3><p class="summary">${H.length === 3 ? 'Three hydrogen bonds. A–T pairs have two, one reason why DNA rich in G and C is harder to pull apart.' : 'Two hydrogen bonds. G–C pairs have three, one reason why DNA rich in A and T is easier to pull apart.'} In the helix, neighbouring pairs also lie flat on each other, 3.4 Å apart, and this stacking holds it together even more.</p><ul class="hbl">${hb}</ul></section>
    <section class="sec"><h3>What joins it to the next</h3><p class="summary">On each strand the phosphate of one unit is bound to carbon 3′ of the sugar before it, through O3′. This chain of sugars and phosphates, in the colour of the strand, runs 5′ to 3′ downwards on the left and upwards on the right. No bond along the way depends on the letters.</p></section>
    ${cg >= 0 || ageBar.on || stemBar.on ? '' : me}
    <section class="sec atmsec"><h3>The atoms</h3><div class="akey">${Object.entries({ ...ELEM, ...(P.cd ? { S: ['#ffe14d', 'sulfur'] } : {}) }).map(([k, e]) => `<span><i style="background:${e[0]}"></i>${e[1]}</span>`).join('')}</div><p class="summary">Each unit is a phosphate, a sugar and a base. The tinted plates are the rings: the bases in the colours of their letters, the sugar in the colour of the strand. Numbers with a mark (C1′ to C5′) belong to the sugar.${b === 'T' || c === 'T' ? ' Thymine carries a methyl group (CH₃) of its own; RNA uses uracil in its place, the same molecule without it.' : ''}</p></section>
    <section class="sec"><h3>How exact is this?</h3><p class="summary">Each pair is standard B-DNA, with coordinates from X-ray diffraction of DNA fibres. It differs from the same pair in two DNA crystals (PDB 1BNA and 355D) by 0.45 to 0.72 Å on average over its atoms.</p><p class="summary">So that you can see the pairs side by side, the helix is unwound. The strands uncoil but are not stretched: bond lengths stay within 0.02 Å of the helix. “Twist into a helix” shows the real shape: one turn every ten pairs. The predicted bends are too gentle to see at this scale and are left out, and so are the hydrogen atoms.</p></section>
    <p class="source">Base pairs: the B-DNA model that Chandrasekaran &amp; Arnott fitted to X-ray diffraction of DNA fibres (J Biomol Struct Dyn 1996;13:1015, Table I), as provided with PyMOL and 3DNA. Compared with crystal structures 1BNA and 355D (RCSB PDB). The unwound form was computed for this page.${P.cd ? ' Amino acids: PyMOL’s fragments, with common side-chain positions (Lovell et al. 2000).' : ''} Letters: GRCh38.</p>`;
  card.classList.add('open'); if (keep) card.scrollTop = y; card.querySelector('.x').onclick = goBack; card.querySelectorAll('.anear').forEach((q) => (q.onclick = () => atomS.jump(+q.dataset.o))); const mc = card.querySelector('.atomme');
  if (mc) mc.addEventListener('click', (e) => { if (e.target.closest('.seqre')) { atomSeqLoad(); renderAtoms(); return; } const q = e.target.closest('[data-t],[data-s],[data-c]'); if (!q) return; if (q.dataset.c != null) { pickCell(+q.dataset.c); return; } if (q.dataset.t != null) { const t = +q.dataset.t; if (!ageBar.on) { ageBar.t = t; ageBar.toggle(true); } ageBar.setTissue(t); } else { if (!stemBar.on) stemBar.toggle(true); stemBar.pick(+q.dataset.s); } }); if (mutBar.on) renderMutCard(); if (tfBar.on) renderTfCard(); setTimeout(renderElCard); setTimeout(renderImpCard);
}
const BASE_COL_ = { A: '#5ee08a', T: '#ff6b6b', G: '#ffcf5a', C: '#4aa8ff' }, atomBar = document.createElement('div'); atomBar.id = 'atombar'; atomBar.innerHTML = '<button type="button" class="glass" data-a="shape"></button><button type="button" class="glass" data-a="names"></button><div class="cgstep glass" role="group" aria-label="Go from CpG to CpG"><button type="button" data-a="cg-" aria-label="Previous CpG" title="Previous CpG, where methyl groups sit">‹</button><span>CpG</span><button type="button" data-a="cg+" aria-label="Next CpG" title="Next CpG, where methyl groups sit">›</button></div><label class="glass seqpick" title="Where no array probe reads a CpG, the methyl group shows this cell type from the Human Methylation Atlas (sequencing)"><span>seq.</span><select aria-label="Sequenced cell type for CpGs that no array probe reads"></select></label>'; document.body.appendChild(atomBar);
{ const q = atomBar.querySelector('select'); q.innerHTML = CELLS.map((c, t) => `<option value="${t}">${c.label}</option>`).join(''); q.onchange = () => pickCell(+q.value); ['wheel', 'keydown', 'pointerdown'].forEach((k) => q.addEventListener(k, (e) => e.stopPropagation(), { passive: true })); }
// the next CpG of any kind on either side, on past the end of this stretch into the next; null = none before the gene's end
function nextCpg(d) {
  let P = curPiece, o = Math.round(atomS.cT); const at = atomS.cpg(o); if (at >= 0 && d < 0) o = at; if (at >= 0 && d > 0) o = at + 1;
  for (let n = 0; P && n < 9; n++) { for (let x = d > 0 ? o + 1 : o - 1; x >= 0 && x < P.len; x += d) if (P.base(x) === 'C' && P.base(x + 1) === 'G') return { P, o: x }; const Q = atomPieceAt(P.p + d); if (!Q) return null; P = Q; o = d > 0 ? -1 : Q.len; } return null;
}
function stepCpg(d) { const q = nextCpg(d); if (!q) { const h = document.getElementById('lvhint'); h.textContent = `No CpG ${d > 0 ? 'after' : 'before'} this one ${isFree() ? 'in the letters loaded so far' : 'in or beside the gene'}`; flashHint(); return; } if (q.P === curPiece || q.P.p === curPiece.p) atomS.jump(q.o); else atomTo(q.P, q.o); }
function atomAct(a) { if (level !== 8 || switching) return; if (a === 'cg-' || a === 'cg+') { stepCpg(a === 'cg+' ? 1 : -1); return; } if (a === 'names') atomS.names = !atomS.names; else if (a === 'shape') atomS.setShape(!atomS.helix); atomButtons(); }
function atomButtons() { atomBar.querySelector('select').value = seqCell(); const q = (a) => atomBar.querySelector(`[data-a="${a}"]`); q('names').textContent = atomS.names ? 'Hide atom names' : 'Show atom names'; q('names').hidden = atomS.helix; q('shape').textContent = atomS.helix ? 'Unwind it' : 'Twist into a helix'; }
atomBar.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (b) atomAct(b.dataset.a); });
// dir −1 / +1: the neighbouring piece, or the promoter / termination region past the gene's ends. Pushing the magnifier over an
// end lands at the near end of the next piece, so a gene can be read from start to finish.
function stepPiece(dir, through) {
  if (level !== 6 || !curPiece || switching) return; if (curPiece.free) { stepFree(dir, through); return; } const q = curPiece.p + dir;
  if (q < 0) { if (!through) goPart(lvGene, 'promoter'); return; } if (q >= curPiece.nP) { if (!through) goPart(lvGene, 'terminator'); return; }
  goPiece(lvGene, q, through ? (dir > 0 ? 'start' : 'end') : 'start');
}
const PIECE_SUB = { mir: 'The hairpin of a microRNA gene. The mature microRNA, about 22 bases long, is cut out of it.', sno: 'A small RNA gene: a single exon, with nothing to splice.', ex: 'Kept in the mature RNA.', in: 'Copied into RNA, then cut out by the spliceosome before the RNA leaves the nucleus.' };
function renderPiecePanel() {
  const P = curPiece; if (!P) return; if (P.free) { renderFreePanel(P); return; } const g = G[P.gi], grp = GROUPS[g[6]], e = P.isEx ? P.ex[P.i] : null, C = P.cd, chr = g[2] === MT ? 'MT' : 'chr' + CHR[g[2]], nm = pieceName(P.p), total = P.isEx ? P.ex.length : P.ex.length - 1;
  const a1 = C ? Math.floor(C.from / 3) + 1 : 0, a2 = C ? Math.min(Math.floor((C.from + C.len - 1) / 3) + 1, Math.floor(C.total / 3) - 1) : 0;
  const F = [['Location', `<span class="mono">${chr}:${P.a.toLocaleString()}–${P.b.toLocaleString()}</span>`], ['Length', fmt(P.len)]], notes = [];
  if (P.known) { let gc = 0, n = 0; P.parts.forEach((q) => { for (const c of q.s) { if (c !== 'N') n++; if (c === 'G' || c === 'C') gc++; } }); F.push(['GC content', `${(gc / Math.max(1, n) * 100).toFixed(0)}%${P.whole ? '' : ' of the bases shown'}`]); if (P.whole) { let k = 0; const s = P.parts[0] ? P.parts[0].s : ''; for (let i = s.indexOf('CG'); i >= 0; i = s.indexOf('CG', i + 2)) k++; F.push(['CpG sites', k.toLocaleString()]); } }
  if (P.hasBend) F.push(['Predicted bends ≥ 25°', P.own.length ? `${P.own.length.toLocaleString()}${P.own.length > 2 ? ` · one per ${fmt(Math.round(P.len / P.own.length))}` : ''}` : 'None']);
  const lc = (s) => s.toLowerCase(), prev = P.p > 0 ? pieceName(P.p - 1).toLowerCase() : '';
  if (P.isEx) {
    if (C) {
      F.push(['Codes for', a1 > a2 ? 'the stop codon only' : `amino acid${a1 === a2 ? ` ${a1}` : `s ${a1}–${a2}`} of ${Math.floor(C.total / 3) - 1}`]);
      const f0 = C.from % 3, f1 = (C.from + C.len) % 3; if (C.len === P.len && P.i > 0 && P.i < P.ex.length - 1) {
        F.push(['Reading frame', `${f0 ? `begins ${f0} base${f0 > 1 ? 's' : ''} into a codon` : 'begins with a whole codon'}`]);
        notes.push(P.len % 3 === 0 ? `Its length is a multiple of three (${P.len} = 3 × ${P.len / 3}), so an RNA that skips this exon keeps its reading frame and only loses these amino acids.` : `Its length is not a multiple of three (${P.len} bp), so an RNA that skips this exon would be read in the wrong frame from ${pieceName(P.p + 2).toLowerCase()} on.`);
      }
      if (f0 && P.i > 0) notes.push(`The first codon here is split: ${f0} of its bases ${f0 > 1 ? 'sit' : 'sits'} at the end of ${pieceName(P.p - 2).toLowerCase()}, and splicing ${prev} out joins them.`);
      if (e.lead || e.trail) notes.push(`${e.lead ? `Its first ${e.lead.toLocaleString()} bases are 5′ UTR` : ''}${e.lead && e.trail ? '; its' : e.trail ? 'Its' : ''}${e.trail ? ` last ${e.trail.toLocaleString()} bases are 3′ UTR` : ''}: in the RNA, but not translated.`);
    } else F.push(['Codes for', P.st.cds ? 'nothing: it is untranslated (UTR)' : 'no protein: this is an RNA gene']);
    const sp = []; if (P.i > 0 && P.L.s && P.L.k.endsWith('i')) sp.push(`${lc(P.L.s.slice(-6))}|<b>${P.text(0, Math.min(3, P.len))}</b>`); if (P.i < P.ex.length - 1 && P.R.s && P.R.k[0] === 'i') sp.push(`<b>${P.text(Math.max(0, P.len - 3), P.len)}</b>|${lc(P.R.s.slice(0, 6))}`); if (sp.length) F.push([sp.length > 1 ? 'Edges (intron in small letters)' : 'Edge (intron in small letters)', `<span class="mono kz">${sp.join(' … ')}</span>`]);
    if (P.pas) notes.push(`The poly(A) signal ${P.pas.s.replace(/T/g, 'U')} sits ${P.pas.fromEnd} bases before the end; it marks where the RNA is cut and given its tail.`);
  } else {
    const gl = Math.max(...P.st.exons.map((x) => x[1])) - Math.min(...P.st.exons.map((x) => x[0])) + 1; F.push(['Share of the gene', `${(P.len / gl * 100).toFixed(P.len / gl < 0.1 ? 1 : 0)}%`]);
    if (P.ends) {
      F.push(['Splice sites', `<span class="mono">${P.ends}</span>${P.ends === 'GT–AG' ? ' · the usual pair' : P.ends === 'GC–AG' ? ' · about 1 in 100 introns' : P.ends === 'AT–AC' ? ' · about 1 in 1,000 introns' : ' · unusual'}`]);
      F.push(['5′ splice site', `<span class="mono kz">${P.donor.n === 9 ? `${P.donor.s.slice(0, 3)}|` : ''}<b>${P.donor.s.slice(3)}</b></span> · ${P.donor.m} of ${P.donor.n} match`]);
      if (P.ppt) F.push(['Polypyrimidine tract', `${Math.round(P.ppt.share * 100)}% C or T`]);
      if (P.ppt) F.push(['Likely branch point', P.bp ? `<span class="mono kz">${P.bp.s.slice(0, 3)}<b>${P.bp.s[3]}</b>${P.bp.s[4]}</span> · ${P.bp.r} bases before the end` : 'no clear match']);
    }
  }
  const own = P.parts, blocks = own.map((q, j) => `<div class="pcs" data-j="${j}"></div>${j < own.length - 1 ? `<p class="gapline"><span>${(P.len - HEAD - TAIL).toLocaleString()} bases, not packed with the page</span></p>` : ''}`).join('');
  const aas = C && P.prot ? P.prot.slice(a1 - 1, Math.floor((C.from + C.len - 1) / 3) + 1) : '';
  let nest = ''; if (!P.isEx && P.len > 300) { const c = g[2], L = []; for (let i = lowerBoundG(c, P.a); i < G.length && G[i][2] === c && G[i][3] <= P.b; i++) if (G[i][4] <= P.b && i !== P.gi) L.push(i); if (L.length) nest = `<section class="sec"><h3>Genes inside this intron <span class="badge">${L.length}</span></h3><div class="hlist">${L.slice(0, 14).map((i) => `<button class="fgene" data-g="${i}" style="--c:${GROUPS[G[i][6]].color}">${esc(G[i][0])}</button>`).join('')}${L.length > 14 ? `<span class="mnote">and ${L.length - 14} more</span>` : ''}</div></section>`; }
  const clk = P.clocks.map((k) => `<button class="cgrow" data-o="${k.o}"><b>${k.id}</b><span>base ${(k.o + 1).toLocaleString()} of ${lc(nm)}</span><div>${weightsHTML(k.c[3])}</div></button>`).join('');
  const what = P.isEx ? (C ? 'Exons are the stretches that stay in the finished RNA. In the coding part the ribosome reads three bases at a time; each bead above the helix is the amino acid its codon stands for, coloured by chemistry. The protein is not built on the DNA: the beads show the reading, not a real contact.' : 'Exons are the stretches that stay in the finished RNA. This one has no coding bases, so there are no codons to read.')
    : 'The spliceosome finds an intron by a few short signals. U1 RNA pairs with the 5′ splice site (best with CAG|GTAAGT), U2 with the branch point, and U2AF holds the polypyrimidine tract and the AG at the end. The branch-point A then attacks the 5′ splice site, the intron closes into a loop with a tail (a lariat), and the exons on either side are joined.';
  card.innerHTML = `
    <button class="x" aria-label="Back">×</button>
    <div class="kicker" style="--c:${P.isEx ? '#19c9a8' : '#c7a6ff'}"><i></i>In focus · ${nm} of ${total}</div>
    <h2>${esc(g[0])}</h2>
    <p class="fullname">${P.isEx ? (P.nP === 1 && PIECE_SUB[g[6]]) || PIECE_SUB.ex : PIECE_SUB.in} ${P.whole ? (P.isEx ? '' : `All ${P.len.toLocaleString()} letters are here.`) : !P.known ? '' : `Its first ${HEAD} and last ${TAIL} letters, where the splice signals sit, are here.`}</p>
    ${P.whole || !P.known || P.isEx ? '' : '<p class="mnote warnline">The letters between could not be loaded. Check your connection. <button type="button" class="linkish lettersre">Try again</button></p>'}
    <div class="pnav"><button data-d="-1">‹ ${P.p > 0 ? pieceName(P.p - 1) : 'Promoter'}</button><button data-d="1">${P.p < P.nP - 1 ? pieceName(P.p + 1) : 'Terminator'} ›</button></div>
    ${P.failed ? '<p class="mnote warnline">The bases could not be loaded. Check your connection, then open this piece again.</p>' : ''}
    <dl class="facts">${F.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
    ${notes.length ? `<p class="summary pnote">${notes.join(' ')}</p>` : ''}
    <section class="sec lenssec"><h3>Under the magnifier</h3><div class="lensread"></div></section>
    ${C && P.prot ? `<div class="aaleg">${Object.entries(AA_NAME).map(([k, v]) => `<span><i style="background:${AA_COL[k]}"></i>${v}</span>`).join('')}</div>` : ''}
    <section class="sec"><h3>How it bends <span class="badge">predicted</span></h3><p class="summary pnote">${P.hasBend ? (P.own.length ? `The model finds ${P.own.length.toLocaleString()} bend${P.own.length > 1 ? 's' : ''} of 25° or more here. The pink Vs under the overview mark ${P.own.length > pieceS.veeL.length ? 'the strongest in each small stretch' : 'each one'}, opened to the bend’s angle.` : 'The model finds no bend of 25° or more here. The helix still wavers a little from base to base.') : 'The bend data could not be loaded.'} Where letters are shown, every step of the helix takes its own tilt and twist from its two bases.${!P.isEx && !P.whole ? ' Where the letters aren’t loaded, the helix keeps the average twist and turns by each predicted bend’s own angle and direction.' : ''}</p>${P.top ? `<button class="seebend">Go to the strongest bend (${Math.round(P.top.deg)}°) ›</button>` : ''}</section>
    ${nest}
    <section class="sec meth"><h4>Methylation</h4><div class="agebox4"></div>${clk ? `<h4>Epigenetic clock sites</h4>${clk}` : ''}</section>
    <section class="sec"><h3>${P.whole ? 'Full sequence' : P.known ? 'Sequence of both ends' : 'Sequence'} <span class="badge">${P.known ? fmt(P.known) : P.loading ? '…' : 'not loaded'}</span></h3><div class="seqbox pseq">${own.length ? `<div class="seqmeta">DNA, 5′→3′ on the gene’s strand${P.isEx ? (C && (e.lead || e.trail) ? ' · <span class="mk-utr">UTR</span>' : '') : ' · <span class="mk-ss">splice sites</span> · <span class="cg">CpG</span> · <span class="mk-bp">branch point</span> · <span class="mk-ppt">pyrimidine tract</span>'} · <span class="inlens">under the magnifier</span> · click a block to go there</div>${blocks}<div class="copyrow">${own.map((q, j) => `<button data-s="${j}">${own.length > 1 ? (j ? `Copy last ${TAIL}` : `Copy first ${HEAD}`) : 'Copy sequence'}</button>`).join('')}<span class="copied"></span></div>` : `<p class="mnote">${P.loading ? 'Loading…' : 'The letters could not be loaded.'}</p>`}</div></section>
    ${aas ? `<section class="sec"><h3>Amino acids from this exon <span class="badge">${a1 > a2 ? 'stop' : a1 === a2 ? a1 : `${a1}–${a2}`}</span></h3><pre class="aa">${esc(aas.replace(/(.{10})/g, '$1 '))}</pre></section>` : ''}
    <section class="sec"><h3>${P.isEx ? 'What an exon is' : 'How an intron is cut out'}</h3><p class="summary">${what}</p></section>
    <p class="source">Exon structure: Ensembl canonical transcript, GENCODE 50. ${P.known ? 'Sequence: GRCh38. ' : ''}Bends: wedge model (Bolshoy et al., PNAS 1991).${P.isEx ? '' : ' Splice-site consensus CAG|GTAAGT: Roca et al., Genome Res 2008. Branch point: best match to yUnAy (Gao et al., Nucleic Acids Res 2008), a guess from sequence, not a measurement.'}</p>`;
  card.classList.add('open'); card.scrollTop = 0;
  card.querySelector('.x').onclick = goBack;
  card.querySelectorAll('.pnav button').forEach((b) => b.onclick = () => stepPiece(+b.dataset.d));
  const lr = card.querySelector('.lettersre'); if (lr) lr.onclick = () => { const v = geneSrc.gi === P.gi && geneSrc.v; if (!v || v.wait) return; lr.textContent = 'Loading…'; wholeIntrons(P.gi, v.st, v); v.more.then(() => { if (level === 6 && lvGene === P.gi && lvPiece === P.p) goPiece(P.gi, P.p, null, true); }); };
  card.querySelectorAll('.cgrow').forEach((b) => b.onclick = () => pieceS.jump(+b.dataset.o));
  card.querySelectorAll('.fgene').forEach((b) => b.onclick = () => goGene(+b.dataset.g));
  wirePiece(P, own);
}
// what the cards of a gene's piece and of DNA without a gene share: the letters, the way to the strongest bend, copying
function wirePiece(P, own) {
  const C = P.cd, e = P.isEx ? P.ex[P.i] : null, sb = card.querySelector('.seebend'); if (sb) sb.onclick = () => pieceS.jump(P.top.o);
  // sequence blocks: the same 40-base lines as in the promoter view, one block per bundled stretch
  P.view = own.map((q, j) => {
    const long = q.s.length > 24000, cls = long ? {} : new Array(q.s.length).fill(''), mark = (x, l, c) => { for (let o = Math.max(0, x - q.o); o < Math.min(q.s.length, x - q.o + l); o++) cls[o] = c; };
    if (P.isEx) { if (C) { mark(0, e.lead, 'mk-utr'); mark(P.len - e.trail, e.trail, 'mk-utr'); } P.feats.forEach((f) => { if (f.k === 'atg') mark(f.o, f.len, 'mk-atg'); if (f.k === 'stop') mark(f.o, f.len, 'mk-stop'); if (f.k === 'pas') mark(f.o, f.len, 'mk-pas'); }); }
    else P.feats.forEach((f) => { if (f.k === 'ppt') mark(f.o, f.len, 'mk-ppt'); }), P.feats.forEach((f) => { if (f.k === 'don' || f.k === 'acc') mark(f.o, f.len, 'mk-ss'); if (f.k === 'bp') mark(f.o, f.len, 'mk-bp'); });
    const V = { seq: q.s, cls, o: q.o, ab: [0, 0], add: P.free ? P.a - 1 : 0 }, box = card.querySelector(`.pcs[data-j="${j}"]`), n = Math.ceil(q.s.length / SEQ_LINE); V.cg = !P.isEx; if (long) return longSeq(V, box, n); let h = ''; for (let l = 0; l < n; l++) h += `<span class="sl">${seqLineHTML(V, l, 0, 0)}</span>`;
    box.innerHTML = `<pre class="dna pseqpre">${h}</pre>`; V.pre = box.firstChild; V.lines = V.pre.children; V.pre.onclick = (ev) => { const b = ev.target.closest('.blk'); if (b) pieceS.jump(V.o + +b.dataset.o + 5); }; return V;
  });
  card.querySelectorAll('.copyrow button').forEach((b) => b.onclick = async () => { const m = card.querySelector('.copyrow .copied'); try { await navigator.clipboard.writeText(own[+b.dataset.s].s); m.textContent = 'Copied'; } catch (err) { m.textContent = 'Copy blocked — select the text instead'; } });
  pieceSeqLens(false); pieceLensRead(); ageRefresh();
}
// ── DNA without a gene, letter by letter ── (freedna.js; levels 6 and 8 with G[FREE] as the record; only on a site that has every letter)
const waitOn = (b, job) => { const t = b.textContent; b.disabled = true; b.textContent = 'Loading…'; Promise.resolve(job).catch((e) => { console.warn(e); b.disabled = false; b.textContent = 'That didn’t load. Try again ›'; }).then((ok) => { if (ok === false) { b.disabled = false; b.textContent = t; } }); };
let freeTok = 0;
function setFree(P) { // what the rest of the page needs to know while it is open
  if (!P.chr) { P.chr = X.name(P.c); P.beside = [besideOf(P, -1), besideOf(P, 1)]; } const same = G[FREE] === P.g; G[FREE] = P.g; lvGene = FREE; lvChr = P.c; lvPart = 'cds'; lvPiece = P.p; curPiece = P; curStruct = null; curPart = null;
  if (!same) { tfQ = null; seqV = null; } mutBar.on = false; stemBar.on = false; mutSel = null; mutX = null;
}
// what lies next to a part: the next part, a gene's promoter or termination region, or null at the end of the chromosome
function besideOf(P, d) {
  const S = P.S, k = S.next(P.p, d); if (k >= 0) { const [a, b] = S.part(P.p), [u, v] = S.part(k), gap = d > 0 ? u - b - 1 : a - v - 1; return { k, gap, name: gap ? `Past ${fmt(gap)} unknown` : d > 0 ? 'Read on' : 'Read back' }; }
  const gi = d > 0 ? S.gr : S.gl; if (gi < 0) return null; const plus = G[gi][5] === 1, part = (d > 0) === plus ? 'promoter' : 'terminator'; return { gi, part, at: part === 'promoter' ? 0 : 999, name: G[gi][0] };
}
// opens the letters at a position of DNA that no gene's views have; the promise gives false if something else was opened meanwhile
function goFree(c, pos, tg = {}) {
  const tok = ++freeTok, lv = level, pl = place, gi = lvGene; return stretchAt(X, c, pos).then((S) => { if (!S) throw new Error(`no free DNA at ${c}:${pos}`); return freePiece(X, S, S.find(pos)); })
    .then((P) => { if (tok !== freeTok || switching || level !== lv || place !== pl || lvGene !== gi) return false; openFree(P, pos - P.a, tg); return true; });
}
// any position: in a gene's own view if there is one, else here; not: the gene to leave out, when the way leads out of it
function readAt(c, pos, not = -1) { return spotOf(X, c, pos).then((s) => { if (!s || s.gi === not) return goFree(c, pos); placeFrom = -1; if (s.part) goPart(s.gi, s.part, s.at); else goPiece(s.gi, s.p, s.at); return true; }); }
function openFree(P, at, tg = {}) { goLevel(6, () => { setFree(P); pieceS.show(P, { at }); renderPiecePanel(); freeAhead(P); }, { gi: -1, c: P.c, piece: P.p, ...tg }); }
const freeAhead = (P) => [-1, 1].forEach((d) => { const q = P.beside[d < 0 ? 0 : 1]; if (q && q.k >= 0 && !q.gap) freePiece(X, P.S, q.k).then((Q) => { if (!Q.chr) { Q.chr = X.name(Q.c); Q.beside = [besideOf(Q, -1), besideOf(Q, 1)]; } }, () => {}); }); // the parts on either side, so that one can walk on without a wait
function stepFree(dir, through) {
  const P = curPiece, q = P.beside[dir < 0 ? 0 : 1]; if (!q) return; if (q.gi >= 0) { if (!through) goPart(q.gi, q.part, q.at); return; } const tok = ++freeTok;
  freePiece(X, P.S, q.k).then((Q) => { if (tok !== freeTok || level !== 6 || switching || curPiece !== P) return; openFree(Q, dir > 0 ? 'start' : 'end'); }).catch((e) => { console.warn(e); const h = document.getElementById('lvhint'); h.textContent = 'The next letters didn’t load. Check your connection and try again'; flashHint(); });
}
function freeNext(p) { const P = curPiece, q = P && P.beside ? P.beside[p < P.p ? 0 : 1] : null; if (!q || !(q.k >= 0) || q.gap || q.k !== p) return null; const Q = freeReady(P.S, q.k); if (Q) { if (!Q.chr) { Q.chr = X.name(Q.c); Q.beside = [besideOf(Q, -1), besideOf(Q, 1)]; } freeAhead(Q); } return Q; }
function freeEnd(dir) { const q = curPiece.beside[dir < 0 ? 0 : 1], h = document.getElementById('lvhint'); h.textContent = !q ? 'The chromosome ends here' : q.gi >= 0 ? `Here begins what belongs to ${G[q.gi][0]}. Go back one level to open it` : q.gap ? `Here begin ${fmt(q.gap)} that GRCh38 doesn’t know` : 'The next letters are on their way'; flashHint(); if (q && q.k >= 0 && !q.gap) freeAhead(curPiece); }
function freePlace(P, o) { const p = P.pos(o), I = genesIn(X, P.c, p, p); if (I.length) return `${esc(G[I[0]][0])}, outside the transcript drawn here`; const L = genesBeside(X, P.c, p, p).map((i, k) => [i, i < 0 ? 0 : k ? G[i][3] - p : p - G[i][4]]).filter((x) => x[0] >= 0).sort((a, b) => a[1] - b[1])[0]; return `DNA without a gene${L ? `, ${fmt(L[1])} from ${esc(G[L[0]][0])}` : ''}`; }
function leaveFree() { const P = curPiece, p = P.pos(Math.max(0, Math.min(P.len - 1, Math.round((level === 8 ? atomS.cT : pieceS.cT) - 0.5)))); goPlace(place && place.c === P.c && place.a <= P.b && place.b >= P.a ? place : { c: P.c, a: p, b: p, kind: 'place' }); }
// the letter just outside a gene's promoter or termination region, 0 at the end of the chromosome
function outerOf(Q) { const g = G[Q.gi]; if (!['promoter', 'terminator'].includes(Q.part) || !Q.geo.pieces.length) return 0; const p = (Q.part === 'promoter') === (g[5] === 1) ? Math.min(...Q.geo.pieces.map((x) => x[0])) - 1 : Math.max(...Q.geo.pieces.map((x) => x[1])) + 1; return p >= 1 && p <= CHROMS[g[2]].len ? p : 0; }
function renderFreePanel(P) {
  const S = P.S, s = P.parts[0].s, big = (n) => n.toLocaleString(), nm = (i) => `<button type="button" class="gl" data-g="${i}">${esc(G[i][0])}</button>`; let gc = 0, cc = 0, gg = 0, cg = 0, n = 0; for (let i = 0; i < s.length; i++) { const x = s[i]; if (x !== 'N') n++; if (x === 'C') { cc++; if (s[i + 1] === 'G') cg++; } else if (x === 'G') gg++; } gc = cc + gg;
  const F = [['Length', fmt(P.len)], ['GC content', n ? `${(gc / n * 100).toFixed(0)}%` : '–'], ['CpG sites', `${big(cg)}${cc && gg ? ` · obs/exp ${(cg * n / (cc * gg)).toFixed(2)}` : ''}`], ['Predicted bends ≥ 25°', P.own.length ? `${big(P.own.length)}${P.own.length > 2 ? ` · one per ${fmt(Math.round(P.len / P.own.length))}` : ''}` : 'None']]; if (P.unknown) F.push(['Unknown letters (N)', big(P.unknown)]);
  const btn = (q, d) => (q ? `<button data-d="${d}">${d < 0 ? '‹ ' : ''}${esc(q.name)}${d > 0 ? ' ›' : ''}</button>` : ''), sides = S.gl >= 0 && S.gr >= 0 ? `between ${nm(S.gl)} and ${nm(S.gr)}` : S.gl >= 0 ? `after ${nm(S.gl)}, the last gene here` : S.gr >= 0 ? `before ${nm(S.gr)}, the first gene here` : '';
  card.innerHTML = `
    <button class="x" aria-label="Back">×</button>
    <div class="kicker" style="--c:#7fb8ff"><i></i>In focus · ${P.nm}</div>
    <h2 class="plh">${P.chr}:${big(P.a)}–${big(P.b)}</h2>
    <p class="fullname">${sides ? `It lies ${sides}. ` : ''}${S.K > 1 ? `Part ${big(P.p + 1)} of ${big(S.K)} of this stretch of ${fmt(S.n)}. ` : ''}${P.unknown ? 'All known letters' : 'All letters'} are here, read along the + strand.</p>${P.longer.length ? `<p class="mnote">${P.longer.slice(0, 3).map(nm).join(', ')}${P.longer.length > 3 ? ` and ${P.longer.length - 3} more` : ''} reach${P.longer.length === 1 ? 'es' : ''} into it with other transcripts. This page draws one for each gene, Ensembl’s canonical one.</p>` : ''}
    <div class="pnav">${btn(P.beside[0], -1)}${btn(P.beside[1], 1)}</div>
    <dl class="facts">${F.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
    <section class="sec lenssec"><h3>Under the magnifier</h3><div class="lensread"></div></section>
    <section class="sec"><h3>How it bends <span class="badge">predicted</span></h3><p class="summary pnote">${P.own.length ? `The model finds ${big(P.own.length)} bend${P.own.length > 1 ? 's' : ''} of 25° or more here. The pink Vs under the overview mark ${P.own.length > pieceS.veeL.length ? 'the strongest in each small stretch' : 'each one'}, opened to the bend’s angle.` : 'The model finds no bend of 25° or more here. The helix still wavers a little from base to base.'} Every step of the helix takes its own tilt and twist from its two bases.</p>${P.top ? `<button class="seebend">Go to the strongest bend (${Math.round(P.top.deg)}°) ›</button>` : ''}</section>
    <section class="sec meth"><h4>Methylation</h4><div class="agebox4"></div></section>
    <section class="sec"><h3>Full sequence <span class="badge">${fmt(P.len)}</span></h3><div class="seqbox pseq"><div class="seqmeta">DNA, 5′→3′ on the + strand · <span class="cg">CpG</span> · <span class="inlens">under the magnifier</span> · click a block to go there</div><div class="pcs" data-j="0"></div><div class="copyrow"><button data-s="0">Copy sequence</button><span class="copied"></span></div></div></section>
    <section class="sec"><h3>${P.longer.length ? 'What else is here?' : 'Is there nothing here?'}</h3><p class="summary">${P.longer.length ? '' : 'No gene that this page shows. '}This page leaves out most pseudogenes and genes that are not confirmed, so there may be one of those. DNA between genes also holds enhancers and places where transcription factors attach; those known here are listed above. About half of our genome is made of repeats, which are not marked here.</p></section>
    <p class="source">Letters: GRCh38 reference (GenBank GCA_000001405.15), not one person’s DNA. Genes: GENCODE 50. Bends: wedge model (Bolshoy et al., PNAS 1991).</p>`;
  card.classList.add('open'); card.scrollTop = 0; card.querySelector('.x').onclick = goBack; card.querySelectorAll('.pnav button').forEach((b) => b.onclick = () => stepPiece(+b.dataset.d)); card.querySelectorAll('.gl[data-g]').forEach((b) => (b.onclick = () => goGene(+b.dataset.g)));
  wirePiece(P, P.parts);
}
function lowerBoundG(c, pos) { let lo = chrFirst[c], hi = lo + chrTotal[c]; while (lo < hi) { const m = (lo + hi) >> 1; if (G[m][3] < pos) lo = m + 1; else hi = m; } return lo; }
// a sequence too long to lay out in full: only the lines in view exist, on a sheet as tall as all of them
const SEQ_H = 17;
function longSeq(V, box, n) {
  box.innerHTML = `<div class="seqgo"><span class="seqat"></span><label>Go to base <input type="text" inputmode="numeric" size="9" aria-label="Go to base"></label></div><pre class="dna pseqpre long"><div class="sheet" style="height:${n * SEQ_H}px"><div class="part"></div></div></pre>`;
  const pre = box.querySelector('pre'), part = box.querySelector('.part'), at = box.querySelector('.seqat'), inp = box.querySelector('input'); let i0 = -1, i1 = -1; V.long = true; V.pre = pre;
  V.draw = (force) => {
    const t = pre.scrollTop, h = pre.clientHeight || 300, a = Math.max(0, Math.floor(t / SEQ_H) - 12), b = Math.min(n, Math.ceil((t + h) / SEQ_H) + 12), v0 = Math.max(0, Math.floor((t - 6) / SEQ_H)), v1 = Math.min(n, Math.floor((t + h - 6) / SEQ_H));
    at.textContent = `${V.add ? '' : 'Letters '}${(V.add + V.o + v0 * SEQ_LINE + 1).toLocaleString()}–${(V.add + Math.min(V.o + V.seq.length, V.o + v1 * SEQ_LINE)).toLocaleString()}`; if (!force && a === i0 && b === i1) return; i0 = a; i1 = b;
    let s = ''; for (let l = a; l < b; l++) s += `<span class="sl">${seqLineHTML(V, l, V.ab[0], V.ab[1])}</span>`; part.style.transform = `translateY(${a * SEQ_H}px)`; part.innerHTML = s;
  };
  V.center = (l, smooth) => { const top = Math.max(0, Math.round(l * SEQ_H - (pre.clientHeight - SEQ_H) / 2)); if (top === V.top) return; V.top = top; pre.scrollTo({ top, behavior: smooth && Math.abs(top - pre.scrollTop) < 1500 ? 'smooth' : 'auto' }); };
  pre.addEventListener('scroll', () => V.draw(false), { passive: true }); pre.onclick = (ev) => { const b = ev.target.closest('.blk'); if (b) pieceS.jump(V.o + +b.dataset.o + 5); };
  inp.onkeydown = (e) => { if (e.key !== 'Enter') return; const k = parseInt(inp.value.replace(/[^0-9]/g, ''), 10) - V.add; if (k >= 1 || (V.add && k === k)) { pieceS.jump(Math.max(1, Math.min(V.o + V.seq.length, k)) - 1); inp.blur(); } }; V.draw(true); return V;
}
function pieceSeqLens(smooth) {
  const P = curPiece; if (!P || !P.view) return; const [s, t] = pieceS.window();
  for (const V of P.view) {
    const a = Math.max(0, s - V.o), b = Math.min(V.seq.length, t - V.o), [oa, ob] = V.ab, on = b > a; if ((on ? a : 0) === oa && (on ? b : 0) === ob) continue; V.ab = on ? [a, b] : [0, 0]; const T = new Set();
    if (V.long) { V.draw(true); if (on) V.center(Math.floor((a + b) / 2 / SEQ_LINE), smooth); continue; }
    for (const [x, y] of [[oa, ob], V.ab]) if (y > x) for (let l = Math.floor(x / SEQ_LINE); l <= Math.floor((y - 1) / SEQ_LINE); l++) T.add(l);
    T.forEach((l) => { if (V.lines[l]) V.lines[l].innerHTML = seqLineHTML(V, l, V.ab[0], V.ab[1]); });
    if (on) { const el = V.lines[Math.floor((a + b) / 2 / SEQ_LINE)]; if (el) { const top = Math.max(0, Math.round(el.offsetTop - (V.pre.clientHeight - el.offsetHeight) / 2)); if (top !== V.top) { V.top = top; V.pre.scrollTo({ top, behavior: smooth ? 'smooth' : 'auto' }); } } }
  }
}
function pieceLensRead() {
  const P = curPiece, box = card.querySelector('.lensread'); if (!P || !box) return; const [s, t] = pieceS.window(), a = Math.max(P.dMin, s), b = Math.min(P.dMax, t), CM = { A: 'T', T: 'A', G: 'C', C: 'G', N: 'N' };
  const x = Math.max(0, s), y = Math.min(P.len, t), sites = P.own.filter((q) => q.o >= s && q.o < t), inside = P.feats.filter((f) => f.k !== 'junc' && f.o + f.len > s && f.o < t).map((f) => f.short || f.label);
  const meta = `${P.free ? `${P.chr}:${P.pos(x).toLocaleString()}–${P.pos(y - 1).toLocaleString()}` : `Bases ${(x + 1).toLocaleString()}–${y.toLocaleString()}`}${sites.length ? ` · bend${sites.length > 1 ? 's' : ''} of ${sites.map((q) => `${Math.round(q.deg)}°`).join(' and ')}` : ' · no bend of 25° or more'}${inside.length ? ` · ${inside.join(', ')}` : ''}`;
  let any = false, top = '', bot = '', aa = ''; for (let o = a; o < b; o++) { const c = P.base(o), out = o < 0 || o >= P.len ? ' out' : ''; if (c) any = true; top += `<i class="b${c || 'N'}${out}">${c || '·'}</i>`; bot += `<i class="b${c ? CM[c] : 'N'}${out}">${c ? CM[c] : '·'}</i>`; if (P.cd && P.prot) { const k = P.codon(o), r = !out && k >= 0 ? residue(P, k) : null, m = r && (o - P.cd.lead + P.cd.from) % 3 === 1; aa += m ? `<i style="color:${r.col}">${r.c}</i>` : ' '; } }
  box.innerHTML = `<div class="lensmeta">${meta}</div>${any ? `<div class="lensseq">${aa.trim() ? `<span class="lab">aa</span><span class="aarow">${aa}</span><br>` : ''}<span class="lab">5′</span>${top}<span class="lab">3′</span><br><span class="lab">3′</span>${bot}<span class="lab">5′</span></div>${s < 0 || t > P.len ? '<p class="mnote">Dimmed bases belong to the neighbouring piece.</p>' : ''}` : `<p class="mnote">${P.loading ? 'Loading the bases…' : 'The letters of this stretch aren’t loaded. The helix here turns with the predicted bends.'}</p>`}`;
}
let pcRaf = 0, pcT = 0;
function onPiecePos(first) { if (first) return; if (!pcRaf) pcRaf = requestAnimationFrame(() => { pcRaf = 0; pieceSeqLens(true); }); clearTimeout(pcT); pcT = setTimeout(pieceLensRead, 90); tfMoved(); }

// ── methylation with age, by tissue ── (levels 4–6; data, bar and card in ageing.js, beads in beads.js)
let ageF = null, ageS = null, ageA = null, ageSel = null, ageTok = 0, ageWant = null, ageErr = false, ageShow = false; // ageShow: just switched on, so bring a measured CpG under the magnifier
const ageBar = new AgeBar({
  onToggle: (on) => { ageShow = on; if (on) { if (mutBar.on) { mutSwap(false); mutBar.on = false; } stemBar.on = false; tfBar.on = false; noMref(); } stemBar.paint(); ageRefresh(); },
  onTissue: () => { if (level === 8) { atomS.sig = ''; atomLayer(); return; } if (ageBar.seq >= 0 || (ageA && ageA.seq)) { ageShow = false; if (ageBar.seq >= 0 && ageA && ageA.seq && seqV) seqPaint(); else ageRefresh(); return; } pickAgeSite(false); renderAgeCard(); paintAge(); }, onChange: () => { if (level === 7) { teloAge(); return; } if (level === 8) { cpgCardMove(card, atF, ageBar); return; } ageChartMove(card, ageF, ageBar); paintAge(); }, onMode: () => { renderAgeCard(); paintAge(); },
});
// the zoomed scale of the pins: one for the whole gene as drawn, in the chosen tissue; null = heights on 0–100%
let ageZ = { k: '' };
function ageZoom() {
  if (ageBar.mode !== 'change' || !ageF || noGene()) return null; const k = `${isFree() ? G[FREE][0] : lvGene}/${ageBar.t}`;
  if (ageZ.k !== k || ageZ.F !== ageF) { const g = G[lvGene], own = geneS.g === g; ageZ = { k, F: ageF, r: spanOf(ageF, own ? geneS.lo : g[3] - 1000, own ? geneS.hi : g[4] + 1000, ageBar.t), from: TIS[ageBar.t].lo }; } return ageZ;
}
const noMref = () => { if (mrefSel >= 0) { mrefSel = -1; if (level === 4) applyMref4(); else if (level === 5 && curPart) applyMref(); } };
// the reference list takes over: close the ageing section above it without the card jumping under the reader’s eyes
function ageOff(box) { const y = box.getBoundingClientRect().top; if (mutBar.on) mutBar.toggle(false); else if (stemBar.on) stemBar.toggle(false); else if (tfBar.on) tfBar.toggle(false); else ageBar.toggle(false); setTimeout(() => { card.scrollTop += box.getBoundingClientRect().top - y; }); }
const ageScenes = () => [geneS, exonS, regionS, pieceS, atomS].filter(Boolean), deep = () => level === 6 || level === 8, deepS = () => (level === 8 ? atomS : pieceS);
function paintAge() { if (geneS && geneS.age) geneS.trackW = 0; } // the beads take their colours every frame; the strip is drawn on demand
// where the measured CpGs of the current view sit: genomic range and a map into the scene's own coordinates
function agePlace(raw) { // raw: a position is a base, not a CpG
  const st = curStruct, gi = lvGene; if (noGene()) return null; const C1 = (plus, pos) => (plus || raw ? pos : pos + 1); // the C on the gene's own strand
  if (level === 4 && geneS.g === G[gi]) return { S: geneS, lo: geneS.lo, hi: geneS.hi, map: (p) => { const t = geneS.tOf(p); return t < 0 || t > geneS.len ? null : t; } };
  if (level === 5 && lvPart !== 'cds' && curPart && curPart.gi === gi) { const g = curPart.geo; return { S: regionS, lo: Math.min(...g.pieces.map((q) => q[0])) - 1, hi: Math.max(...g.pieces.map((q) => q[1])), map: (p) => { const o = toOffset(g, C1(g.plus, p)); return o < 0 ? null : o; } }; }
  if (deep() && curPiece && curPiece.gi === gi) { const P = curPiece; return { S: deepS(), lo: P.a - 1, hi: P.b, map: (p) => { const o = P.off(C1(P.plus, p)); return o < 0 || o >= P.len ? null : o; } }; }
  if (level === 5 && lvPart === 'cds' && st && exonS.g === G[gi]) {
    const plus = st.strand === 1, E = st.exons, n = E.length, lo = Math.min(...E.map((e) => e[0])), hi = Math.max(...E.map((e) => e[1])), R = []; for (let q = 0; q < n * 2 - 1; q++) { const i = q >> 1; R.push(q & 1 ? (plus ? [E[i][1] + 1, E[i + 1][0] - 1] : [E[i + 1][1] + 1, E[i][0] - 1]) : E[i]); }
    return { S: exonS, lo, hi, map: (p) => { const q = R.findIndex(([a, b]) => p >= a && p <= b); if (q < 0) return null; const [a, b] = R[q], f = (p - a + 0.5) / (b - a + 1); return q + Math.min(0.999, plus ? f : 1 - f); } };
  }
  return null;
}
async function ageRefresh() {
  elRefresh(); impRefresh();
  geneS.barOn = ageBar.on || mutBar.on || stemBar.on || tfBar.on; rnaShow(); const tok = ++ageTok; await null; ageScenes().forEach((S) => S.setAge(null)); ageA = null; mutA = null; tfA = null;
  if (tfBar.on) { mutBar.paint(); stemBar.paint(); renderAgeCard(); renderMutCard(); renderStemCard(); tfRefresh(tok); if (level === 8) atomLayer(); return; } tfBar.paint(); setTimeout(() => { if (tok === ageTok && !tfBar.on) renderTfCard(); });
  if (mutBar.on) { renderAgeCard(); renderStemCard(); mutRefresh(tok); return; } mutBar.paint(); renderMutCard();
  if (level === 8) { if (!stemBar.on) stemBar.paint(); atomLayer(); return; }
  if (stemBar.on) { renderAgeCard(); stemRefresh(tok); return; } stemBar.paint(); renderStemCard();
  if (!ageBar.on || level < 4 || level >= 7 || noGene()) { renderAgeCard(); return; }
  if (ageBar.seq >= 0) { seqRefresh(tok); return; }
  ageBar.none(G[lvGene][2] > 21 ? 'No ages here: neither study reports X, Y or mitochondrial CpGs. Choose a sequenced cell type instead' : ''); ageErr = false; let F = null; try { F = await ageFile(G[lvGene][2]); } catch (e) { ageErr = true; } if (tok !== ageTok) return;
  const W = agePlace(); ageF = F; ageS = F && W ? sitesIn(F, W.lo, W.hi, W.map) : null; if (!F || !W) { renderAgeCard(); return; }
  const bar = ageBar, S = ageS; ageA = { off: S.off, n: S.n, lev: (k) => levelAt(F, S.idx[k], bar.t, bar.age), chg: (k) => perDecade(F, S.idx[k], bar.t), dif: (k) => changeAt(F, S.idx[k], bar.t, bar.age), zoom: ageZoom, tip: (k) => siteTip(F, S.idx[k], bar), sel: -1 };
  let went = null; if (ageWant && ageWant.gi === lvGene) { const k = S.idx.findIndex((i) => F.pos[i] === ageWant.pos); if (k >= 0) { ageSel = S.idx[k]; went = S.off[k]; } ageWant = null; }
  pickAgeSite(true); W.S.onAge = (k) => { ageSel = S.idx[k]; ageA.sel = k; renderAgeCard(); showAgeChart(); W.S.ageChanged = true; }; W.S.setAge(ageA); renderAgeCard();
  if (ageShow && went == null && ageA.sel >= 0 && (level === 6 || (level === 5 && lvPart !== 'cds'))) W.S.jump(S.off[ageA.sel]); if (ageShow && bar.mode === 'change' && ageA.off.some((_, k) => ageA.chg(k))) bar.start(); ageShow = false;
  if (went != null) { if (level === 4) geneS.flyTo(went, 0.55); showAgeChart(); }
}
// ── every CpG of the view, by sequencing ── (the second half of the bar's list; data and card in atlas.js)
let seqV = null, seqSel = 0; // seqV: { gi, n, pos(k), at(k, t), off }, along the gene; seqSel: position of the chosen CpG
async function seqRefresh(tok) {
  const gi = lvGene, c = G[gi][2], W = agePlace(); ageBar.none(''); ageErr = false; ageF = ageS = null; seqV = null; renderAgeCard(); if (!W) return; let A = null; try { A = await atlasIn(c, W.lo, W.hi); } catch (e) { console.warn(e); ageErr = true; } if (tok !== ageTok) return; if (ageErr) { renderAgeCard(); return; }
  const S = []; for (let k = 0; k < A.n; k++) { const o = W.map(A.pos[k]); if (o != null) S.push([o, k]); } S.sort((a, b) => a[0] - b[0]); const idx = S.map((x) => x[1]), V = seqV = { gi, n: S.length, off: S.map((x) => x[0]), pos: (k) => A.pos[idx[k]], at: (k, t) => A.at(idx[k], t) }, B = () => W.S.beads.pick;
  ageA = { seq: true, off: V.off, n: V.n, lev: (k) => V.at(k, ageBar.seq), chg: () => 0, dif: () => 0, sel: -1, words: () => `${V.n.toLocaleString()} CpGs, read by sequencing`, tip: (k) => { const b = B().find((x) => x.k === k), v = V.at(k, ageBar.seq), C = CELLS[ageBar.seq]; return b && b.c > 1 ? `<b>${Math.round(b.m * 100)}%</b> on average in ${C.of}<br><span>${b.c.toLocaleString()} CpGs close together</span><br><span>click for one of them</span>` : `<b>${v < 0 ? 'Too few reads' : `${Math.round(v * 100)}%`}</b> in ${C.of}<br><span>${tfChr()}:${V.pos(k).toLocaleString()}</span>`; } };
  ageA.sel = seqSel ? idx.findIndex((i) => A.pos[i] === seqSel) : -1; W.S.onAge = (k) => seqPick(k, false); W.S.setAge(ageA); if (ageShow && V.n && (level === 6 || (level === 5 && lvPart !== 'cds'))) { const [a, b] = W.S.window(), m = (a + b) / 2, k = V.off.reduce((q, o, i) => (Math.abs(o - m) < Math.abs(V.off[q] - m) ? i : q), 0); if (V.off[k] < a || V.off[k] >= b) W.S.jump(V.off[k]); } ageShow = false; renderAgeCard();
}
function seqPaint() { const W = agePlace(); if (W) W.S.ageChanged = true; paintAge(); geneS.ageT = ''; renderAgeCard(); }
function seqPick(k, jump) { if (!seqV || !ageA || !ageA.seq) return; ageA.sel = k; seqSel = seqV.pos(k); const W = agePlace(); if (W) { W.S.ageChanged = true; if (jump) { if (level === 4) geneS.flyTo(seqV.off[k], 0.75); else if (W.S.jump) W.S.jump(seqV.off[k]); } } paintAge(); renderAgeCard(); }
function seqBox(box) {
  if (!seqV || seqV.gi !== lvGene) { box.innerHTML = '<div class="agesec"><h4>Every CpG, by sequencing</h4><p class="mnote">Loading…</p></div>'; return; } const c = G[lvGene][2], st = curStruct, g = lvGene, go = level === 6 || (level === 5 && lvPart !== 'cds');
  box.innerHTML = `<div class="agesec"><h4>Every CpG, by sequencing</h4>${seqCard({ V: seqV, t: ageBar.seq, sel: ageA ? ageA.sel : -1, go, chr: c === 22 ? 'X' : c === 23 ? 'Y' : c === MT ? 'MT' : '', where: (p) => `${tfChr()}:${p.toLocaleString()} · ${cpgWhere(p, g, st, 0)}` })}</div>`;
  box.onclick = (e) => { if (e.target.closest('.seqatom')) { const o = Math.round(seqV.off[ageA.sel]); if (level === 6) goAtoms(o); else goAtomsPart(o); return; } const q = e.target.closest('[data-c]'); if (!q) return; const y = card.scrollTop; if (q.dataset.k != null) seqPick(+q.dataset.k, true); if (+q.dataset.c !== ageBar.seq) ageBar.setSeq(+q.dataset.c); card.scrollTop = y; };
}
// the site on the chart: keep the one already chosen while it is in view, else the one that changes most in this tissue
function pickAgeSite(keep) {
  const F = ageF, S = ageS; if (!F || !S || !S.n) { ageSel = null; return; }
  if (!(S.idx.includes(ageSel) && (keep || hasData(F, ageSel, ageBar.t)))) { let b = -1, m = -1; S.idx.forEach((i) => { const d = hasData(F, i, ageBar.t) ? Math.abs(perDecade(F, i, ageBar.t)) + 0.001 : 0; if (d > m) { m = d; b = i; } }); ageSel = b; }
  if (ageA) { ageA.sel = S.idx.indexOf(ageSel); const W = agePlace(); if (W) W.S.ageChanged = true; }
}
function showAgeChart() { const c = card.querySelector('.agechart'); if (c) c.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
function renderAgeCard() {
  const box = card.querySelector('.agebox4'); if (!box) return;
  if (!ageBar.on || level < 4) { box.innerHTML = '<button type="button" class="ageon">See how it changes with age ›</button><p class="mnote">From measurements in nine tissues, ages 20 to 100. Or every CpG by sequencing, in ten cell types.</p>'; box.firstChild.onclick = () => { if (level < 4) { mutBar.on = false; tfBar.on = false; ageBar.on = true; ageBar.paint(); goGene(lvGene >= 0 ? lvGene : selected); } else ageBar.toggle(true); }; return; }
  if (ageErr) { box.innerHTML = '<p class="mnote warnline">The ageing data could not be loaded. Check your connection and turn the layer on again.</p>'; return; }
  if (ageBar.seq >= 0) { renderStemCard(); seqBox(box); return; }
  if (!ageS && ageF) { box.innerHTML = '<p class="mnote">Loading…</p>'; return; }
  renderStemCard(); const g = lvGene, st = curStruct; box.innerHTML = `<div class="agesec"><h4>Methylation and age</h4>${ageCard({ F: ageF, S: ageS || { n: 0, idx: [] }, bar: ageBar, sel: ageSel, zoom: ageZoom(), where: (p) => `${G[g][2] === MT ? 'MT' : 'chr' + CHR[G[g][2]]}:${p.toLocaleString()} · ${cpgWhere(p, g, st, 0)}` })}</div>`;
  box.onclick = (e) => { if (e.target.closest('.seqgo')) { ageBar.setSeq(({ breast: 9, colon: 6, kidney: 7, lung: 5, muscle: 4, prostate: 8 })[TIS[ageBar.t].k] || 0); return; } const q = e.target.closest('[data-t]'); if (!q) return; const t = +q.dataset.t, i = q.dataset.i != null ? +q.dataset.i : null; if (i != null) ageSel = i; if (t !== ageBar.t) ageBar.setTissue(t); if (i != null && ageA) { ageSel = i; ageA.sel = ageS.idx.indexOf(i); } const W = agePlace(); if (W) { W.S.ageChanged = true; if (i != null && ageA && ageA.sel >= 0 && W.S.jump) W.S.jump(ageS.off[ageA.sel]); } renderAgeCard(); };
}
// from a list or the tour: open the gene with the layer on, at one CpG, in one tissue
function goAge(gi, pos, t) { ageWant = { gi, pos }; if (t != null) { ageBar.t = t; const T = TIS[t]; ageBar.age = Math.min(T.hi, Math.max(T.lo, ageBar.age)); } mutBar.on = false; tfBar.on = false; ageBar.on = true; ageBar.paint(); if (level === 4 && lvGene === gi) ageRefresh(); else goGene(gi); }
// ── disease mutations ── (levels 4–6; data, bar and card text in mutation.js)
let mutQ = null, mutSel = null, mutA = null, mutI = [], mutX = null, mutP0 = null, mutWant = null, mutAuto = 0, mutErr = false, mutNote = '', mutTopP = null; // mutX: the chosen mutation worked out on the letters
const mutBar = ageBar.mut = new MutBar({ host: ageBar.el,
  onToggle: (on) => { if (on) { ageBar.on = false; ageBar.play = 0; stemBar.on = false; tfBar.on = false; noMref(); } else mutSwap(false); ageBar.paint(); stemBar.paint(); ageRefresh(); if (on) card.scrollTop = 0; },
  onFilter: () => { mutSwap(false); ageRefresh(); }, onStep: (d) => mutStep(d), onSwap: (on) => mutSwap(on) });
let mutHigh = false; // bead height: how many are known, or how strong AlphaGenome's prediction is
const mutShown = (v) => !mutBar.hide.has(v.g), mutOrder = () => (mutQ && mutQ.Q ? (mutQ.st.strand === 1 ? mutQ.Q.L : mutQ.R || (mutQ.R = mutQ.Q.L.slice().reverse())).filter(mutShown) : []);
const mutSwapped = () => !!(deep() && curPiece && curPiece.of), famousOf = (v) => FAMOUS.find((f) => f[0] === v.id) || null, mutRank = (v) => (famousOf(v) ? 100 : 0) + v.stars * 2 + (v.dis.length ? 1 : 0) - v.lp + (v.at ? 0 : -20) + (v.ty < 4 ? 3 : 0); // which one to show first
async function mutRefresh(tok) {
  if (level < 4 || level === 7 || level === 9 || lvGene < 0) { mutBar.paint(); renderMutCard(); return; }
  const gi = lvGene, c = G[gi][2]; mutErr = false; let st = null, Q = null; if (!mutQ || mutQ.gi !== gi) mutBar.paint({ msg: 'Loading…' });
  try { st = await structOf(gi); Q = mutQ && mutQ.gi === gi ? mutQ.Q : await mutsOf(c, gi - chrFirst[c], st); } catch (e) { mutErr = true; } if (tok !== ageTok) return;
  if (!mutQ || mutQ.gi !== gi) { mutQ = { gi, Q, st }; mutSel = null; mutX = null; if (Q) Q.L.forEach((v) => { v.at = siteOf(v, st); }); }
  if (deep() && curPiece && curPiece.gi === gi && !curPiece.of) mutP0 = curPiece; const inP = deep() && !mutP0.part;
  if (Q && mutWant && mutWant.gi === gi) { const v = Q.L.find((x) => x.id === mutWant.id); if (v) mutBar.hide.delete(v.g); }
  const W = agePlace(true); if (!Q || !W) { mutI = []; mutNote = ''; mutSel = null; mutPaint(); renderMutCard(); return; }
  const plus = st.strand === 1, off = [], idx = []; for (const v of mutOrder()) { const o = level === 5 && lvPart === 'cds' ? (v.at ? v.at.p + (v.at.o + 0.5) / (Math.abs(st.rg[v.at.p][1] - st.rg[v.at.p][0]) + 1) : null) : inP ? (v.at && v.at.p === mutP0.p ? v.at.o : null) : W.map(plus || !v.del ? v.pos : v.pos + v.del - 1); if (o != null) { off.push(o); idx.push(v); } }
  mutI = idx; let went = false; if (mutWant && mutWant.gi === gi) { const v = Q.L.find((x) => x.id === mutWant.id); if (v) { mutPick(v); went = true; if (mutWant.swap) mutAuto = v.id; } mutWant = null; }
  if (!went && (!mutSel || !mutShown(mutSel) || !(idx.includes(mutSel) || level === 4))) { let b = null; for (const v of idx) if (!b || mutRank(v) > mutRank(b)) b = v; if (b || deep() || !mutSel) mutPick(b); went = !!b; }
  mutNote = idx.length ? '' : `No known disease mutation ${inP ? `in this ${mutP0.isEx ? 'exon' : 'intron'}` : level === 5 || level === 8 ? 'in this part' : 'of these kinds'}`;
  const hint = deep() ? 'click to go there' : 'click for details', S = W.S, near = (k) => { const q = S.beads && S.beads.pick.find((b) => b.k === k); return q ? q.c : 1; };
  mutA = { mut: true, off, n: off.length, col: GROUP.map((g) => g.col), grp: (k) => idx[k].g, rank: (k) => mutRank(idx[k]), imp: (k) => idx[k].avi, high: mutHigh && Q.scored > 0, lev: () => 1, chg: () => 1, name: (k) => shortName(idx[k], st).replace(/ letters?$/, ''), tip: (k) => mutTip(idx[k], st, near(k), hint), sel: idx.indexOf(mutSel) };
  S.onAge = (k) => { mutSwap(false); mutPick(idx[k]); mutLand(false); renderMutCard(true); }; S.setAge(mutA);
  if (deep()) { if (mutSwapped() && level === 8) atomS.setMut(curPiece.mut); else { mutLand(level === 8 && !went ? (mutHere() ? null : false) : went); if (mutSwapped()) mutSwap(true); } } else if (went && level === 5 && lvPart !== 'cds' && mutA.sel >= 0) S.jump(mutA.off[mutA.sel]);
  mutPaint(); renderMutCard(); mutSource(gi);
}
// the letters of the gene, needed to say what a mutation does; they arrive a moment later
function mutSource(gi) {
  const v = mutSel, have = geneSrc.gi === gi && geneSrc.v; if (!v || (mutX && mutX.v === v && !mutX.wait)) { mutPlay(); return; }
  const done = (q) => { if (!q || lvGene !== gi || mutSel !== v || !mutBar.on) return; let X = null; try { X = applyMut(v, q.st, q.src || {}, G[gi][2] === MT); } catch (e) { console.warn(e); } mutX = { v, X, D: describe(v, q.st, q.src || {}, X && X.M, X && X.R) }; mutPaint(); renderMutCard(); mutPlay(); };
  if (have) { done(geneSrc.v); return; } mutX = { v, wait: true }; pieceSource(gi).then(done).catch((e) => { console.warn(e); done({ st: mutQ.st, src: {} }); });
}
// arriving from a list or the tour: show the usual letters first, then swap
function mutPlay() { if (!mutAuto || level !== 6 || !mutSel || mutSel.id !== mutAuto || !mutP0 || !mutP0.known || !mutX || !mutX.X) return; const id = mutAuto; mutAuto = 0; setTimeout(() => { if (level === 6 && mutBar.on && mutSel && mutSel.id === id && !mutSwapped()) mutSwap(true); }, window.__hold ? 0 : 1700); }
function mutPick(v) { mutSel = v; if (!v || (mutX && mutX.v !== v)) mutX = null; if (mutA) { mutA.sel = mutI.indexOf(v); const W = agePlace(true); if (W) { W.S.ageChanged = true; if (W.S.ageAt && level >= 5) W.S.setAge(mutA); } if (geneS) geneS.trackW = 0; } if (v && mutA) mutSource(lvGene); mutPaint(); }
const mutHere = () => !!(mutSel && mutI.some((v, k) => mutA && Math.abs(mutA.off[k] - atomS.cT) < 1.5)); // a known mutation is already in view
function mutMark() { if (!mutP0 || !mutSel || !mutSel.at || mutSel.at.p !== mutP0.p) return null; const n = Math.min(mutSel.del, mutP0.len - mutSel.at.o); return { o: mutSel.at.o, n, col: GROUP[mutSel.g].col, label: markLabel(mutSel, mutP0.plus, false) }; }
function mutLand(go) { if (!deep() || !mutP0) return; const m = mutBar.on ? mutMark() : null, S = deepS(); if (!mutSwapped()) S.setMut(m); if (go === null) return; if (m) S.jump(m.o + (level === 8 ? 0 : Math.max(0, m.n - 1) / 2)); else if (level === 8 && mutA && mutA.sel >= 0) S.jump(mutA.off[mutA.sel]); }
function mutSwap(on) {
  if (!deep() || !curPiece || !mutP0 || mutP0.gi !== lvGene) return; if (!on && !mutSwapped()) return; let P = mutP0; if (on) { if (!mutX || !mutX.X || mutX.v !== mutSel || mutX.X.M.at.p !== mutP0.p) return; P = mutPiece(mutP0, mutSel, mutX.X); }
  const cut = Math.min(on ? P.mut.o : curPiece.mut ? curPiece.mut.o : 0, mutSel && mutSel.at ? mutSel.at.o : 0); if (!on) P.mut = mutMark(); curPiece = P; if (level === 8) { atomS.show(P, on ? P.mut.o : mutSel && mutSel.at ? mutSel.at.o : atomS.cT, { keep: true }); atomSites(); } else pieceS.swap(P, cut);
  if (mutA) { const S = deepS(); S.age = null; const sh = on ? P.sh : (o) => o; S.setAge({ ...mutA, off: mutA.off.map((o) => { const q = sh(o); return q == null ? P.mut.o : q; }) }); } if (level === 8) { renderAtoms(); mutPaint(); return; } pieceLensRead(); mutPaint(); renderMutCard();
}
function mutStep(d) {
  const L = mutOrder(); if (!L.length) return; let i = L.indexOf(mutSel); if (i < 0) { const p = deep() && mutP0 ? mutP0.p : 0; i = L.findIndex((v) => v.at && v.at.p >= p); if (i < 0) i = 0; if (d > 0) i--; } const v = L[(i + d + L.length) % L.length]; mutSwap(false);
  if (deep() && v.at && v.at.p !== mutP0.p) { mutWant = { gi: lvGene, id: v.id }; if (level === 8) { const P = atomPieceAt(v.at.p); if (P) { atomTo(P, v.at.o); return; } } else { goPiece(lvGene, v.at.p); return; } } mutPick(v); if (deep()) mutLand(true); else { const W = agePlace(true), k = mutI.indexOf(v); if (W && k >= 0 && level === 4 && geneS.zoomed) geneS.flyTo(mutA.off[k]); else if (W && k >= 0 && level === 5 && lvPart !== 'cds') W.S.jump(mutA.off[k]); } renderMutCard();
}
function mutPaint() { if (!mutBar.on) { mutBar.paint(); return; } const Q = mutQ && mutQ.gi === lvGene ? mutQ.Q : null, L = Q ? mutOrder() : [], msg = mutErr ? 'The mutation data could not be loaded.' : !Q ? 'No small disease mutation is known in this gene.' : mutNote || (deep() && mutX && mutX.D ? mutX.D.big : ''), can = deep() && Q && mutSel && mutX && mutX.X && mutX.v === mutSel; mutBar.paint({ by: Q ? Q.by : null, at: L.indexOf(mutSel) + 1, of: L.length, swap: can ? mutSwapped() : null, msg: deep() || !Q || mutErr || mutNote ? msg : '' }); mutBar.box.classList.toggle('deep', deep()); }
function mutSection() { // the card's own section: on top while the layer is on
  if (level === 7 || level === 9 || lvGene < 0 || !card.querySelector('h2')) return null; let s = card.querySelector('.mutsec'); if (!s) { s = document.createElement('section'); s.className = 'sec mutsec'; }
  const top = card.querySelector('.pnav') || card.querySelector('.ovchip') || card.querySelector('.fullname'), low = card.querySelector('.agebox4'), sec = low && low.closest('.sec, .meth'), ex = card.querySelector('.expr'); if (mutBar.on && level >= 4) { if (top && top.nextElementSibling !== s) top.after(s); } else if (ex) { if (ex.previousElementSibling !== s) ex.before(s); } else if (sec) { if (sec.previousElementSibling !== s) sec.before(s); } else return null; return s;
}
function renderMutCard(show) {
  if (level < 3 || level === 7 || level === 9) return; const s = mutSection(), gi = lvGene; if (!s) return;
  if (!mutBar.on || level < 4) {
    mutTop().then((T) => { if (!s.isConnected || lvGene !== gi || (mutBar.on && level >= 4)) return; const n = T.n[gi]; s.hidden = !n; if (!n) { s.innerHTML = ''; return; } s.innerHTML = `<h3>Disease mutations</h3><button type="button" class="ageon muton">See ${n === 1 ? 'the one known here' : `the ${n.toLocaleString()} known here`} ›</button><p class="mnote">Pick one and watch the letters, and the protein, change.</p>`; s.querySelector('button').onclick = () => { if (level < 4) { ageBar.on = false; tfBar.on = false; mutBar.on = true; ageBar.paint(); goGene(lvGene); } else mutBar.toggle(true); }; }).catch(() => { s.hidden = true; }); return;
  }
  s.hidden = false; const Q = mutQ && mutQ.gi === gi ? mutQ.Q : undefined;
  if (mutErr) { s.innerHTML = '<h3>Disease mutations</h3><p class="mnote warnline">The mutation data could not be loaded. Check your connection and turn the layer on again.</p>'; return; }
  if (Q === undefined) { s.innerHTML = '<h3>Disease mutations</h3><p class="mnote">Loading…</p>'; return; }
  if (!Q) { s.innerHTML = '<h3>Disease mutations</h3><p class="mnote">ClinVar lists no small pathogenic mutation in this gene. That can mean it is little studied, that changes in it do no harm, or that they are not survivable.</p>'; return; }
  const v = mutSel, L = mutOrder(), X = mutX && mutX.v === v ? mutX : null, keep = card.scrollTop; s.innerHTML = `<h3>Disease mutations</h3>${mutCard({ Q, v, D: X && X.D, R: X && X.X && X.X.R, can: !!(X && X.X && v.at), swapped: mutSwapped(), lv: level === 8 ? 6 : level, chrom: G[gi][2] === MT ? 'MT' : 'chr' + CHR[G[gi][2]], at: L.indexOf(v) + 1, of: L.length, high: mutHigh, famous: v && famousOf(v), here: mutNote ? `${mutNote}.` : '' })}`; card.scrollTop = keep;
  s.querySelectorAll('.mswap button').forEach((b) => (b.onclick = () => mutSwap(b.dataset.s === '1'))); s.querySelectorAll('.mhgt button').forEach((b) => (b.onclick = () => { const h = b.dataset.h === '1'; if (h === mutHigh) return; mutHigh = h; if (mutA) { mutA.high = h; const W = agePlace(true); if (W && W.S.age) { W.S.age.high = h; W.S.ageChanged = true; } if (geneS) geneS.trackW = 0; } renderMutCard(); })); const go = s.querySelector('.mgo'); if (go) go.onclick = () => goMut(gi, v.id, true); if (show) s.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}
const mutTop = () => mutTopP || (mutTopP = get('mut/top.json').then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).catch((e) => { mutTopP = null; throw e; }));
// from a card, a list or the tour: open the exon or intron with this mutation; swap: then change the letters
function goMut(gi, id, swap) {
  const c = G[gi][2], from = level; structOf(gi).then((st) => mutsOf(c, gi - chrFirst[c], st).then((Q) => { const v = Q && Q.L.find((x) => x.id === id), at = v && siteOf(v, st); if (!at || switching || level !== from) return; mutSwap(false); ageBar.on = false; ageBar.play = 0; stemBar.on = false; tfBar.on = false; noMref(); mutBar.on = true; mutWant = { gi, id, swap }; mutSel = null; ageBar.paint(); mutBar.paint(); goPiece(gi, at.p); })).catch((e) => { console.warn(e); const h = document.getElementById('lvhint'); h.textContent = 'The mutation data could not be loaded. Check your connection and try again.'; flashHint(); });
}
function renderMutTop() {
  const box = card.querySelector('.muttop'); if (!box) return; const L = FAMOUS.map((f) => [f, lower.indexOf(f[1].toLowerCase())]).filter((x) => x[1] >= 0);
  box.innerHTML = `<h3>Mutations worth seeing</h3><div class="mlist">${L.map(([f, gi]) => `<button type="button" data-g="${gi}" data-id="${f[0]}"><b>${esc(f[2])}</b><small>${esc(f[1])}</small></button>`).join('')}</div><p class="mnote">Each opens the exon or intron it sits in, then swaps the letters.</p>`;
  box.querySelectorAll('button').forEach((b) => (b.onclick = () => goMut(+b.dataset.g, +b.dataset.id, true)));
}
// ── from stem cell to tissue ── (levels 4–6; the values ride in the ageing file, see stem.js)
let stemF = null, stemS = null, stemA = null, stemReady = false, stemErr = false, stemOpen = false;
const stemBar = ageBar.stem = new StemBar({ host: ageBar.el,
  onToggle: (on) => { if (on) { ageBar.on = false; ageBar.play = 0; tfBar.on = false; if (mutBar.on) { mutSwap(false); mutBar.on = false; } noMref(); } ageBar.paint(); mutBar.paint(); ageRefresh(); if (on) card.scrollTop = 0; },
  onPick: () => { if (level === 8) { renderAtoms(); return; } rnaShow(true); if (stemA) { const W = agePlace(); if (W) { W.S.ageChanged = true; if (geneS) geneS.trackW = 0; } } renderStemCard(); } });
const rnaShow = (again) => { if (!geneS) return; if (!stemBar.on || again) geneS.rna.key = ''; geneS.setRna(stemBar.on && stemReady && level === 4 && lvGene >= 0 ? { ...rnaDraw(lvGene, stemBar.s), key: `${lvGene}/${stemBar.s}` } : null); };
async function stemRefresh(tok) {
  if (level < 4 || level >= 7 || lvGene < 0) { stemBar.paint(); renderStemCard(); return; }
  const c = G[lvGene][2]; let F = null, X = null; stemF = null; stemErr = false; if (!stemReady) renderStemCard(); [F, X] = await Promise.all([c > 21 ? null : ageFile(c).catch(() => null), stemData().catch(() => null)]); if (tok !== ageTok) return;
  stemReady = !!X; stemErr = !X || (c < 22 && !F); stemF = F; rnaShow(); const W = agePlace();
  stemBar.paint(c === MT ? 'No data here: these studies left out mitochondrial DNA' : c > 21 ? (level === 4 ? '' : 'RNA only, on the card: no CpG on X or Y is included here') : !F ? 'The data didn’t load. Close this and try again' : !W ? 'Loading…' : '');
  if (!F || !W) { stemS = null; renderStemCard(); return; }
  const S = sitesIn(F, W.lo, W.hi, W.map), keep = []; for (let k = 0; k < S.n; k++) if (stemAny(F, S.idx[k])) keep.push(k);
  stemS = { off: keep.map((k) => S.off[k]), idx: keep.map((k) => S.idx[k]), n: keep.length };
  const bar = stemBar, Q = stemS;
  stemA = { stem: true, off: Q.off, n: Q.n, lev: (k) => stemAt(F, Q.idx[k], bar.s), chg: (k) => stemSpread(F, Q.idx[k]) * 12, tip: (k) => stemTip(F, Q.idx[k], bar.s, 'click for details'), sel: -1 };
  W.S.onAge = (k) => { stemSel = Q.idx[k]; stemA.sel = k; renderStemCard(true); W.S.ageChanged = true; }; W.S.setAge(stemA);
  if (!Q.n && level !== 4) stemBar.paint('No CpG of these studies is measured in this stretch');
  renderStemCard();
}
let stemSel = null;
// the gene's promoter CpGs: the 1.5 kb around the start of transcription, as the rest of the app defines it
function stemProm() {
  const F = stemF, st = curStruct; if (!F || !st || lvGene < 0) return [];
  const plus = st.strand === 1, tss = plus ? Math.min(...st.exons.map((e) => e[0])) : Math.max(...st.exons.map((e) => e[1]));
  const a = plus ? tss - 1000 : tss - 500, b = plus ? tss + 500 : tss + 1000, out = [];
  for (let i = 0; i < F.n; i++) { const p = F.pos[i]; if (p >= a && p <= b && stemAny(F, i)) out.push(i); }
  return out;
}
function stemSection() {
  if (level >= 7 || lvGene < 0 || !card.querySelector('h2')) return null; let s = card.querySelector('.stemsec'); if (!s) { s = document.createElement('section'); s.className = 'sec stemsec'; }
  const top = card.querySelector('.pnav') || card.querySelector('.ovchip') || card.querySelector('.fullname'), low = card.querySelector('.agebox4'), sec = low && low.closest('.sec, .meth');
  if (stemBar.on && level >= 4) { if (top && top.nextElementSibling !== s) top.after(s); } else if (sec) { if (sec.nextElementSibling !== s) sec.after(s); } else return null; return s;
}
function renderStemCard(show) {
  if (level < 4 || level >= 7) return; const s = stemSection(); if (!s) return;
  if (!stemBar.on) { s.innerHTML = '<h4>From stem cell to tissue</h4><button type="button" class="ageon stemon">See this gene in stem cells ›</button><p class="mnote">Its promoter methylation and its RNA, side by side: in ES and iPS cells, in blood stem cells and what they become, and in tissue.</p>'; s.querySelector('button').onclick = () => stemBar.toggle(true); return; }
  const c = G[lvGene][2]; if (!stemReady || (c < 22 && !stemF)) { s.innerHTML = `<h3>From stem cell to tissue</h3><p class="mnote">${stemErr ? 'The data didn’t load. Close this layer and try again.' : 'Loading…'}</p>`; return; }
  const keep = card.scrollTop;
  const other = SHOW.map((n) => [n, lower.indexOf(n.toLowerCase())]).filter(([n, i]) => i >= 0 && i !== lvGene).slice(0, 5);
  const picks = other.length ? `<p class="mpick">Clearest in <span>${other.map(([n, i]) => `<button type="button" class="fgene" data-g="${i}">${esc(n)}</button>`).join(' · ')}</span></p>` : '';
  s.innerHTML = `<h3>From stem cell to tissue</h3>${stemCard({ F: stemF, I: stemProm(), gi: lvGene, xy: c > 21, sel: stemBar.s, picks, open: stemOpen })}`; card.scrollTop = keep;
  const mat = s.querySelector('.smat'); if (mat) mat.ontoggle = () => { stemOpen = mat.open; };
  s.querySelectorAll('button.srow').forEach((b) => (b.onclick = () => stemBar.pick(+b.dataset.s)));
  s.querySelectorAll('.fgene').forEach((b) => (b.onclick = () => goGene(+b.dataset.g)));
  if (show) s.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}
// ── enhancers ── (level 9, and a note on the cards of levels 4–6 and 8; data, bar and card in enhancers.js, the picture in enhscene.js)
let enhQ = null, enhView = {}, enhTok = 0; // enhQ: the gene on show { gi, st, tss, dir, D: its links, V: those shown, sel }
const enhBar = new EnhBar({ host: document.body, onFilter: () => enhFilter(), onStep: (d) => enhStep(d), onLoop: () => enhBring() });
{ const b = document.createElement('button'); b.type = 'button'; b.className = 'glass agebtn enhbtn'; b.innerHTML = '<i><u></u></i><span class="lg">Enhancers</span><span class="sm">Enhancers</span>'; b.title = 'Enhancers: distant DNA that switches this gene on'; b.setAttribute('aria-label', b.title); b.onclick = () => goEnh(lvGene); ageBar.el.append(b); }
const say = (t) => { const h = document.getElementById('lvhint'); h.textContent = t; flashHint(); }, enhD = (Q, p) => Q.dir * (p - Q.tss), enhMid = (e) => (e.s + e.e) / 2, chrName = (c) => (c === MT ? 'mitochondrial DNA' : `chr${CHR[c]}`);
// want: { acc: the enhancer to choose, keep: stay on this level }
async function goEnh(gi, want = {}) {
  if (gi == null || gi < 0 || switching) return; dismissIntro(); const tok = ++enhTok, from = level, g = G[gi], c = g[2], start = g[5] === 1 ? g[3] : g[4]; let D, st;
  try { const t = await enhTable(); if (!t.of(gi)) { if (tok === enhTok) say(`No enhancer is predicted to act on ${g[0]}. ENCODE looked at protein-coding genes and some RNA genes`); return; } [D, st] = await Promise.all([enhOf(gi, c, start), structOf(gi)]); } catch (e) { console.warn(e); if (tok === enhTok) say('The enhancers could not be loaded. Check your connection and try again'); return; }
  if (tok !== enhTok || switching || level !== from) return; const plus = (st ? st.strand : g[5]) === 1, ex = st ? st.exons : [[g[3], g[4]]], lo = Math.min(...ex.map((e) => e[0])), hi = Math.max(...ex.map((e) => e[1])), Q = { gi, tss: plus ? lo : hi, dir: plus ? 1 : -1, D };
  D.forEach((e) => { e.d = enhD(Q, enhMid(e)); }); D.sort((a, b) => a.d - b.d); const span = (a, b) => { const x = enhD(Q, a), y = enhD(Q, b); return x < y ? [x, y] : [y, x]; }, L = [], cl_ = CHROMS[c].len; for (let i = chrFirst[c]; i < chrFirst[c] + chrTotal[c]; i++) { const q = G[i], [d0, d1] = i === gi ? span(lo, hi) : span(q[3], q[4]); if (d1 < -12e6 || d0 > 12e6) continue; L.push({ gi: i, name: q[0], d0, d1, fwd: (q[5] === 1) === plus, pc: q[6] === 'pc' || q[7] === 'protein_coding', named: !/^ENSG/.test(q[0]), clone: /^[A-Z]{2}\d{6}\.\d+$/.test(q[0]) ? 1 : 0 }); } L.sort((a, b) => a.d0 - b.d0);
  const [a, b] = span(lo, hi), [m0, m1] = span(1, cl_); Q.S = { gi, name: g[0], chr: chrName(c), lo: a, hi: b, ex: ex.map((e) => span(e[0], e[1])).sort((x, y) => x[0] - y[0]), genes: L, min: m0, max: m1 };
  const show = () => { lvGene = gi; lvChr = c; enhQ = Q; enhView = {}; if (!want.keep) enhBar.set(-1, 1); enhShown(); let i = want.acc ? D.findIndex((e) => e.acc === want.acc) : -1; if (i >= 0 && !enhBar.ok(D[i])) { enhBar.set(-1, 1); enhShown(); } if (i < 0) i = enhBest(); Q.sel = i; enhS.show(Q.S, D, i); enhS.setShown(Q.V); enhCardNow(); };
  if (from === 9) { show(); updateCrumbs(); card.scrollTop = 0; } else goLevel(9, () => { if (tfBar.on || mutBar.on || stemBar.on || ageBar.on) geneS.setAge(null); show(); }, { gi, c });
}
const enhShown = () => { enhQ.D.forEach((e) => { e.m = enhBar.many(e); }); enhQ.V = enhQ.D.filter((e) => enhBar.ok(e)); };
// first choice: the link seen in the most cell types among those 20 kb away or more, if it comes near the best one of all; else closer ones
function enhBest() { let b = -1; const top = Math.max(0, ...enhQ.V.map((e) => e.m)); for (const far of [20000, 5000, 0]) { enhQ.D.forEach((e, i) => { if (enhBar.ok(e) && Math.abs(e.d) >= far && e.m >= top * 0.4 && (b < 0 || e.m > enhQ.D[b].m || (e.m === enhQ.D[b].m && e.score > enhQ.D[b].score))) b = i; }); if (b >= 0) return b; } return b; }
function enhFilter() { if (level !== 9 || !enhQ) return; enhShown(); if (enhQ.sel < 0 || !enhBar.ok(enhQ.D[enhQ.sel])) enhQ.sel = enhBest(); enhView = {}; enhS.setShown(enhQ.V); enhS.select(enhQ.sel, false); enhS.arcsNow(); enhCardNow(); }
function enhPick(i) { if (!enhQ || level !== 9) return; enhQ.sel = i; enhView.genes = false; enhS.select(i); enhCardNow(); }
function enhStep(d) { if (!enhQ || !enhQ.V.length) return; const L = enhQ.V, k = L.indexOf(enhQ.D[enhQ.sel]); enhPick(enhQ.D.indexOf(L[(Math.max(0, k) + (k < 0 && d > 0 ? 0 : d) + L.length) % L.length])); }
function enhBring() { if (!enhQ || enhQ.sel < 0) return; if (enhS.fT) enhS.let(); else enhS.bring(); if (enhS.fT && innerWidth <= 900) card.scrollTop = 0; }
function enhButtons() { if (!enhQ) return; const on = !!enhS.fT; enhBar.loop(on, enhQ.sel >= 0); const b = card.querySelector('.enhgo'); if (b) b.textContent = on ? 'Let the DNA go' : 'Bring it to the gene'; }
// where an enhancer lies, in words
function enhWhere(e) {
  const c = G[enhQ.gi][2], p = enhMid(e), S = enhQ.S.genes, d = enhD(enhQ, p), own = S.find((g) => g.gi === enhQ.gi), inn = S.filter((g) => d >= g.d0 && d <= g.d1 && g.pc && g.named).sort((x, y) => x.clone - y.clone), nm = (g) => `<b>${esc(g.name)}</b>`; if (own && d >= own.d0 && d <= own.d1) return `Inside ${nm(own)} itself, ${enhQ.S.ex.some(([a, b]) => d >= a && d <= b) ? 'in an exon' : 'in an intron'}.`;
  if (inn.length) return `Inside another gene, ${inn.slice(0, 2).map(nm).join(' and ')}.`; let a = null, b = null; for (const g of S) { if (!g.pc || !g.named || g.clone) continue; if (g.d1 < d && (!a || g.d1 > a.d1)) a = g; if (g.d0 > d && !b) b = g; } const between = a && b ? `Between ${nm(a)} and ${nm(b)}` : 'Between genes', skip = S.filter((g) => g.pc && g.named && !g.clone && g.gi !== enhQ.gi && (d < 0 ? g.d0 > d && g.d1 < 0 : g.d1 < d && g.d0 > 0)).length; return `${between}.${skip ? ` It skips ${skip} other protein-coding gene${skip > 1 ? 's' : ''} on the way.` : ''}`;
}
function enhCardNow() {
  if (level !== 9 && !switching || !enhQ) return; const Q = enhQ, g = G[Q.gi], sel = Q.sel >= 0 ? Q.D[Q.sel] : null, y = card.querySelector('.enhsum') && card.dataset.enh === String(Q.gi) ? card.scrollTop : 0; card.dataset.enh = Q.gi;
  card.innerHTML = enhCard({ name: g[0], desc: g[8] || 'Gene', D: Q.D, V: Q.V, sel, d: (e) => e.d, where: enhWhere, gene: (i) => G[i][0], chr: chrName(g[2]), bar: enhBar, loop: !!enhS.fT, ...enhView }); card.classList.add('open'); card.scrollTop = y; enhButtons();
  card.querySelector('.x').onclick = () => card.classList.remove('open'); const on = (q, f) => card.querySelectorAll(q).forEach((b) => (b.onclick = () => f(b))); on('.enhrow', (b) => enhPick(+b.dataset.e)); on('.enhgo', enhBring); on('.enhmore', () => { enhView.open = !enhView.open; enhCardNow(); }); on('.enhgmore', () => { enhView.genes = true; enhCardNow(); });
  on('.enhall', () => { enhBar.set(-1, 1); enhFilter(); }); on('.enhparts button', (b) => { enhBar.set(enhBar.part === +b.dataset.p ? -1 : +b.dataset.p, 1); enhFilter(); }); on('.enhgenes [data-gi]', (b) => goEnh(+b.dataset.gi, { acc: sel.acc, keep: false })); if (!sel) return;
  const c = g[2], still_ = () => card.isConnected && enhQ === Q && Q.D[Q.sel] === sel, put = (q, h) => { const e = card.querySelector(q); if (e && still_()) e.innerHTML = h; };
  impOf(c, sel.s, sel.e, (h) => { put('.enhimp', h); return still_() && card.querySelector('.enhimp'); });
  Promise.all([tfIn(c, sel.s, sel.e), tfTable()]).then(([W, T]) => put('.enhtf', enhTfHTML(W.filter((w) => w.p >= sel.s && w.p + w.l - 1 <= sel.e), T, FAM))).catch(() => put('.enhtf', '')); atlasIn(c, sel.s, sel.e).then((A) => put('.enhmeth', enhMethHTML(A))).catch(() => put('.enhmeth', ''));
}
// the note on the other levels: how many act on the gene (level 4), which ones lie in the stretch or under the base on show (5, 6 and 8)
function enhStretch() {
  if (level === 8) { const P = atomS.P, p = P && P.pos(Math.round(atomS.cT)); return p ? [p, p] : null; } if (level === 6) return curPiece && curPiece.a ? [curPiece.a, curPiece.b] : null;
  if (level === 5 && geneS.regions && geneS.g === G[lvGene]) { if (lvPart === 'cds' && geneS.st) { const E = geneS.st.exons.flat(); return [Math.min(...E), Math.max(...E)]; } const r = geneS.regions.find((q) => q.k === lvPart); return r ? [r.a, r.b] : null; } return null;
}
let enhNoteK = '';
function renderEnhNote() {
  if (switching && level === 9 || level < 4 || level === 7 || level === 9 || noGene() || !card.querySelector('h2')) return; const ref = card.querySelector('.tfsec') || card.querySelector('.mutsec'); if (!ref || ref.hidden && !card.querySelector('.tfsec')) return; let s = card.querySelector('.enhsec'); if (!s) { s = document.createElement('section'); s.className = 'sec enhsec'; s.hidden = true; }
  const free = lvGene === FREE, low = tfBar.on ? [...card.querySelectorAll('.sec')].filter((e) => e !== s).pop() : ref; if (low && low.nextElementSibling !== s) low.after(s); const gi = lvGene, r = enhStretch(), key = `${gi}/${level}/${r}`; if (s.dataset.k === key) return; s.dataset.k = key; const c = G[gi][2], me = () => s.isConnected && s.dataset.k === key, nm = (x) => `<b>${esc(G[x.g][0])}</b>`;
  if (level === 4) { enhTable().then((T) => { if (!me()) return; const t = T.of(gi); s.hidden = !t; if (!t) return; const far = Math.max(Math.abs(t.lo), Math.abs(t.hi)); s.innerHTML = `<h3>Enhancers</h3><p class="summary"><b>${t.n.toLocaleString()} stretch${t.n === 1 ? '' : 'es'} of DNA</b> ${t.n === 1 ? 'is' : 'are'} predicted to help switch ${esc(G[gi][0])} on, from up to ${fmt(far)} away.</p><button type="button" class="ageon enhopen">See them around the gene ›</button>`; s.querySelector('.enhopen').onclick = () => goEnh(gi); }).catch(() => {}); return; }
  if (!r) { s.hidden = true; return; } enhIn(c, r[0], r[1]).then((L) => { if (!me()) return; s.hidden = !L.length && level === 8; if (s.hidden) return; const own = L.filter((e) => e.L.some((x) => x.g === gi)), what = level === 8 ? 'This base pair' : `Th${free ? 'is stretch' : level === 6 ? `is ${curPiece.isEx ? 'exon' : 'intron'}` : 'is stretch'}`;
    if (!L.length) { s.innerHTML = `<h3>Enhancers</h3><p class="mnote">No predicted enhancer in this ${free ? 'stretch' : level === 6 ? (curPiece.isEx ? 'exon' : 'intron') : 'part'}.</p>`; return; }
    const acts = (e) => `${e.L.slice(0, 3).map(nm).join(', ')}${e.L.length > 3 ? ` and ${e.L.length - 3} more` : ''}`, top = [...L].sort((a, b) => b.L[0].n - a.L[0].n).slice(0, 5); s.innerHTML = level === 8 ? `<h3>Enhancer</h3><p class="summary">This base pair lies in an enhancer. It is predicted to act on ${acts(L[0])}.</p><button type="button" class="ageon" data-n="0">See it with its genes ›</button>`
      : `<h3>Enhancers</h3><p class="summary">${what} holds <b>${L.length.toLocaleString()} predicted enhancer${L.length === 1 ? '' : 's'}</b>${free ? '' : ', '}${free ? '' : own.length ? `${own.length === L.length ? (L.length === 1 ? 'acting' : 'all of them acting') : `${own.length.toLocaleString()} of them acting`} on ${esc(G[gi][0])} itself` : 'for other genes only'}.</p>${top.map((e, i) => `<button type="button" class="enhin" data-n="${i}"><span class="mono">${e.s.toLocaleString()}</span><em>acts on ${acts(e)}</em></button>`).join('')}${L.length > 5 ? '<p class="mnote">The five seen in the most cell types.</p>' : ''}`;
    s.querySelectorAll('[data-n]').forEach((b) => (b.onclick = () => { const e = (level === 8 ? L : top)[+b.dataset.n], to = e.L.some((x) => x.g === gi) ? gi : e.L[0].g; goEnh(to, { acc: e.acc }); })); }).catch(() => { s.hidden = true; });
}
// ── regulatory elements ── (elements.js; on the strand in layTiles, here under the DNA of levels 4–6 and on the cards)
let elOn = true, elQ = null, elV = [], elSel = null, elOnly = -1, elTok = 0, elErr = false, elOpen = false; try { elOn = localStorage.getItem('gse.elements') !== 'off'; } catch (e) { /* not remembered */ } // elQ: every element of the view; elV: those shown
const elLevel = () => (level >= 4 && level !== 7 && level !== 9) && !noGene();
async function elRefresh() {
  const tok = ++elTok; await null; if (tok !== elTok) return; elBtn.setAttribute('aria-pressed', String(elOn)); const W = elLevel() ? agePlace(true) : null, clear = () => ageScenes().forEach((S) => S.setElems && S.setElems(null));
  if (!W || !elOn) { clear(); elQ = null; renderElCard(); return; }
  const c = G[lvGene][2], lo = level === 8 ? (enhStretch() || [0])[0] : Math.max(1, W.lo), hi = level === 8 ? lo : W.hi, key = `${lvGene}/${level === 8 ? 8 : `${level}/${lvPart}/${lvPiece}`}/${lo}-${hi}`; if (!lo) { elQ = null; renderElCard(); return; }
  if (!elQ || elQ.key !== key || !elQ.L) { const fresh = !elQ || elQ.gi !== lvGene; elQ = { key, gi: lvGene, c, L: null }; if (fresh) { elSel = null; elOnly = -1; } renderElCard(); try { const L = c === MT || !(hi >= lo) || !isFinite(hi) ? [] : await elIn(c, lo, hi); if (tok !== elTok) return; elQ.L = L; elErr = false; } catch (e) { console.warn(e); if (tok !== elTok) return; elErr = true; elQ = null; renderElCard(); return; } }
  // where each lies in the view: one stretch along a gene or a piece; in a spliced UTR it can be cut by introns
  const walk = level === 5 && isUtr(lvPart), g = G[lvGene], put = (e) => { const a = Math.max(e.s, lo), b = Math.min(e.e, hi); if (walk) { const segs = []; for (let p = a; p <= b; p++) { const o = W.map(p); if (o == null) continue; const l = segs[segs.length - 1]; if (l && Math.abs(o - l[2]) === 1) { l[0] = Math.min(l[0], o); l[1] = Math.max(l[1], o); l[2] = o; } else segs.push([o, o, o]); } return segs.length ? { e, segs } : null; } let a1 = a, b1 = b; while (a1 < b1 && a1 < a + 3 && W.map(a1) == null) a1++; while (b1 > a1 && b1 > b - 3 && W.map(b1) == null) b1--; const x = W.map(a1), y = W.map(b1); return x == null || y == null ? null : { e, segs: [[Math.min(x, y), Math.max(x, y)]] }; };
  const E = level === 8 ? elQ.L.map((e) => ({ e, segs: [] })) : elQ.L.map(put).filter(Boolean); E.forEach((q) => { if (q.segs.length) { q.t0 = q.segs[0][0]; q.t1 = Math.max(...q.segs.map((s) => s[1])) + 1; } }); if (level !== 8) E.sort((p, q) => p.t0 - q.t0); elQ.E = E; elShow(g);
}
function elShow() {
  if (!elQ || !elQ.E) return; const ok = (e) => elOnly < 0 || (elOnly === 8 ? silent(e.k) : e.t === elOnly), V = elQ.E.filter((q) => ok(q.e)); elV = V.map((q) => q.e); if (elSel && !elV.some((e) => e.acc === elSel.acc)) elSel = null; else if (elSel) elSel = elV.find((e) => e.acc === elSel.acc);
  const W = agePlace(true), S = W && W.S; if (S && S.setElems) { S.onElem = (e) => elPick(e, { from3d: true }); S.setElems(V); S.selElem(elSel); } renderElCard();
}
function elPick(e, { from3d = false, move = false } = {}) {
  elSel = e; const W = agePlace(true), S = W && W.S; if (S && S.selElem) S.selElem(e); const q = e && elQ && elQ.E.find((x) => x.e === e); if (move && q && S) { const m = (q.t0 + q.t1) / 2; if (level === 4) { if (geneS.zoomed) geneS.flyTo(m); } else if (S.jump && level !== 8) S.jump(Math.round(m)); }
  renderElCard(); const s = card.querySelector('.elsec'); if (from3d && s && innerWidth > 760) card.scrollTo({ top: Math.max(0, s.offsetTop - 12), behavior: 'smooth' });
}
function elStep(d) { const n = elV.length; if (!n) return; let i = elSel ? elV.indexOf(elSel) : -1; if (i < 0 && level !== 4) { const W = agePlace(true), m = W && W.S.window ? W.S.window().reduce((a, b) => a + b, 0) / 2 : 0; i = elQ.E.filter((q) => elV.includes(q.e)).findIndex((q) => q.t1 > m); if (i < 0) i = d > 0 ? -1 : 0; else i = d > 0 ? i - 1 : i; } else if (i < 0) i = d > 0 ? -1 : 0; elPick(elV[(i + d + n) % n], { move: true }); }
// to its letters: the piece or part of this gene it lies in, else the open DNA
async function elRead(e) {
  const mid = (e.s + e.e) >> 1, gi = lvGene, st = gi === FREE ? null : await structOf(gi), g = gi === FREE ? null : G[gi]; if (st && g[2] === elQ.c) {
    const plus = st.strand === 1, X2 = st.exons.flat(), lo = Math.min(...X2), hi = Math.max(...X2); if (mid >= lo && mid <= hi) { for (let p = 0; p < st.exons.length * 2 - 1; p++) { const [a, b] = pieceRange(st, p); if (mid >= a && mid <= b) { elWant = e.acc; goPiece(gi, p, plus ? mid - a : b - mid); return; } } }
    const d = mid < lo ? lo - mid : mid - hi; if (d <= 1000) { const up = (mid < lo) === plus; elWant = e.acc; goPart(gi, up ? 'promoter' : 'terminator', up ? 1000 - d : d - 1); return; }
  }
  elWant = e.acc; try { await readAt(elQ.c, mid); } catch (er) { console.warn(er); elWant = null; }
}
let elWant = null;
// what else is known of one: the genes it is predicted to act on, the factors on it, its methylation
function elFill(box, c, e, here) {
  const put = (q, h) => { const n = box.querySelector(q); if (n && here()) n.innerHTML = h; return n; };
  if (e.t === 1 || e.t === 2) enhIn(c, e.s, e.e).then((L) => { const E = L.find((x) => x.acc === e.acc), g = E ? E.L : []; const n = put('.elact', g.length ? `<p class="mline">Predicted to act on ${g.slice(0, 6).map((x) => `<button type="button" class="gl" data-gi="${x.g}" title="in ${x.n} cell type${x.n > 1 ? 's' : ''}">${esc(G[x.g][0])}</button>`).join(' ')}${g.length > 6 ? ` and ${g.length - 6} more` : ''}</p>` : '<p class="mnote">No gene is predicted for it.</p>'); if (n) n.querySelectorAll('[data-gi]').forEach((b) => (b.onclick = () => goEnh(+b.dataset.gi, { acc: e.acc }))); }).catch(() => {});
  impOf(c, e.s, e.e, (h) => put('.elimp', h), e.t < 3);
  Promise.all([tfIn(c, e.s, e.e), tfTable()]).then(([W, T]) => put('.eltf', enhTfHTML(W.filter((w) => w.p >= e.s && w.p + w.l - 1 <= e.e), T, FAM).replace('on this enhancer', 'on this stretch'))).catch(() => {}); atlasIn(c, e.s, e.e).then((A) => put('.elmeth', enhMethHTML(A).replace('This enhancer has', 'This stretch has').replace('An enhancer in use', 'A stretch in use'))).catch(() => {});
}
function renderElCard() {
  if (!elLevel() || (switching && level === 9) || !card.querySelector('h2')) return; if (elWant && elQ && elQ.E) { const e = elV.find((x) => x.acc === elWant); elWant = null; if (e) { elPick(e); return; } }
  let s = card.querySelector('.elsec'); if (!s) { const at = level === 8 && card.querySelector('.atmsec'), ref = at || card.querySelector('.tfsec') || card.querySelector('.mutsec'); if (!ref) return; s = document.createElement('section'); s.className = 'sec elsec'; if (!at && (tfBar.on || ref.classList.contains('mutsec'))) ref.after(s); else ref.before(s); }
  const where = level === 8 ? 'at this base pair' : level === 4 ? 'in and beside this gene' : lvGene === FREE ? 'in this stretch' : level === 6 ? `in this ${curPiece && curPiece.isEx ? 'exon' : 'intron'}` : 'in this part'; if (elErr && elOn) { s.innerHTML = '<h3>Regulatory elements</h3><p class="mnote warnline">They could not be loaded. Check your connection and open this view again.</p>'; return; }
  if (level === 8 && elOn && !elErr) { const r = enhStretch(); if (r && (!elQ || elQ.key !== `${lvGene}/8/${r[0]}-${r[0]}`)) { elRefresh(); return; } }
  if (level === 8 && elOn && elQ && elQ.L) { const e = elQ.L[0]; s.hidden = !e; if (!e) return; const k = `8/${e.acc}`; if (s.dataset.k === k) return; s.dataset.k = k; s.innerHTML = `<h3>Regulatory element</h3><p class="mnote">This base pair lies in one:</p>${elOne(e, { chrom: chrName(elQ.c), read: false })}`; elFill(s, elQ.c, e, () => s.isConnected && s.dataset.k === k); return; }
  s.hidden = false; s.dataset.k = ''; const y = card.scrollTop; s.innerHTML = elCard({ L: elQ ? elQ.L && elQ.E && elQ.E.map((q) => q.e) : null, V: elV, sel: elSel, only: elOnly, on: elOn, chrom: elQ ? chrName(elQ.c) : '', at: '', read: !(deep() || (level === 5 && lvPart !== 'cds')), open: elOpen, where }); card.scrollTop = y;
  const on = (q, f) => s.querySelectorAll(q).forEach((b) => (b.onclick = () => f(b))); on('.elon', () => elToggle(true)); on('.eloff', () => elToggle(false)); on('.elchips [data-t]', (b) => { const t = +b.dataset.t; elOnly = elOnly === t ? -1 : t; elShow(); }); on('.elstep [data-d]', (b) => elStep(+b.dataset.d)); on('.elread', () => elRead(elSel)); const d = s.querySelector('details'); if (d) d.ontoggle = () => { elOpen = d.open; };
  if (elSel && elQ && elOn) { const e = elSel; elFill(s, elQ.c, e, () => s.isConnected && elSel === e); }
}
function elToggle(on) { elOn = on; try { localStorage.setItem('gse.elements', on ? 'on' : 'off'); } catch (e) { /* not remembered */ } elRefresh(); }
const elBtn = document.createElement('button'); elBtn.type = 'button'; elBtn.className = 'glass agebtn elbtn'; elBtn.innerHTML = '<i></i><span class="lg">Elements</span><span class="sm">Elements</span>'; elBtn.title = 'Regulatory elements under the DNA: promoters, enhancers, CTCF sites, silencers (ENCODE)'; elBtn.setAttribute('aria-label', elBtn.title); elBtn.onclick = () => elToggle(!elOn); ageBar.el.append(elBtn);
// ── predicted impact ── (impact.js, impactscene.js; only where the page carries the scores: impactdata.js)
let impOn = false, impQ = null, impTok = 0, impErr = false; // impQ: { key, c, I, W }
const impHide = () => ageScenes().forEach((S) => S.setImpact && S.setImpact(null)), anyLayer = () => ageBar.on || mutBar.on || stemBar.on || tfBar.on;
async function impRefresh() {
  if (!hasImpact) return; const tok = ++impTok; await null; if (tok !== impTok) return; impBtn.setAttribute('aria-pressed', String(impOn)); const W = elLevel() ? agePlace(true) : null; if (!W || !impOn) { impHide(); impQ = null; renderImpCard(); return; }
  const c = G[lvGene][2], lo = level === 8 ? (enhStretch() || [0])[0] : Math.max(1, W.lo), hi = level === 8 ? lo : W.hi, key = `${lvGene}/${level === 8 ? 8 : `${level}/${lvPart}/${lvPiece}`}/${lo}-${hi}`; if (!lo) { impQ = null; renderImpCard(); return; }
  if (!impQ || impQ.key !== key || !impQ.I) { impQ = { key, c, I: null }; renderImpCard(); try { const I = hi >= lo && isFinite(hi) ? await impactIn(c, lo, hi) : await impactIn(c, 1, 0); if (tok !== impTok) return; impQ.I = I; impErr = false; } catch (e) { console.warn(e); if (tok !== impTok) return; impErr = true; impQ = null; renderImpCard(); return; } }
  impShow(W); renderImpCard();
}
function impShow(W) {
  const I = impQ && impQ.I; if (!I || level === 8) return; const S = W.S, flat = level !== 4 && !(level === 5 && lvPart === 'cds') && S && S.len > 0, top = flat ? new Float32Array(S.len).fill(-1) : null, at = new Map(); if (flat) { I.each((p, v) => { const o = W.map(p); if (o != null && o >= 0 && o < top.length) { top[o] = v; at.set(o, p); } }); impQ.at = at; }
  if (!I.n || anyLayer()) { impHide(); return; } if (!S || !S.setImpact) return;
  if (level === 4) { const runs = I.R.map((r) => { const a = W.map(r.s), b = W.map(r.e), n = r.e - r.s + 1; if (a == null || b == null) return null; const v = new Float32Array(n), t0 = Math.min(a, b), up = b >= a; for (let i = 0; i < n; i++) v[up ? i : n - 1 - i] = I.max(r.s + i); return { t0, v }; }).filter(Boolean).sort((p, q) => p.t0 - q.t0); S.setImpact(runs); return; }
  if (level === 5 && lvPart === 'cds') { const L = [], on = new Map(); I.each((p, v) => { const o = W.map(p); if (o != null && !(Math.floor(o) & 1)) { L.push(o, v); on.set(p, o); } }); impQ.on = on; S.setImpact(L); return; }
  const memo = new Map();
  S.setImpact({ top, three: (o) => { if (!(top[o] >= 0)) return null; let r = memo.get(o); if (!r) { const p = at.get(o); r = impThree(p); memo.set(o, r); } return r; } });
}
// the three changes of a letter, on the strand that is shown; the letter itself comes from the sequence under the magnifier
const impThree = (p) => { const t = impQ.I.three(p), ref = impRef(p); return t && ref ? changes(ref, t, impMinus()) : []; }, impMinus = () => lvGene >= 0 && G[lvGene][5] < 0;
function impRef(p) { const W = agePlace(true), S = W && W.S, o = level === 8 ? 0 : W && W.map(p), x = level === 8 ? atomS.P && atomS.P.base(Math.round(atomS.cT)) : o == null ? '' : deep() && curPiece ? curPiece.base(o) : S && S.seq ? S.seq[o] : ''; const l = (x || '').toUpperCase().replace('U', 'T'); return 'ACGT'.includes(l) && l ? (impMinus() ? COMPL[l] : l) : ''; }
function renderImpCard() {
  if (!hasImpact || !elLevel() || (lvGene === FREE && !inElements) || !card.querySelector('h2')) { const s = card.querySelector('.impsec'); if (s) s.remove(); return; }
  if (level === 8 && impOn && !impErr) { const r = enhStretch(); if (r && (!impQ || impQ.key !== `${lvGene}/8/${r[0]}-${r[0]}`)) { impRefresh(); return; } }
  let s = card.querySelector('.impsec'); if (!s) { const at = level === 8 && card.querySelector('.atmsec'), ref = at || card.querySelector('.elsec') || card.querySelector('.mutsec'); if (!ref) return; s = document.createElement('section'); s.className = 'sec impsec'; if (at) at.before(s); else ref.after(s); } const head = '<h3>Predicted impact</h3>', src = '<p class="source">Scores: AlphaGenome Variant Impact, Google DeepMind (<a href="https://doi.org/10.64898/2026.09.16.26363192" target="_blank" rel="noopener">Cheng et al., medRxiv 2026</a>), rounded to 0.5. A prediction for research, not for medical decisions.</p>';
  const on = () => s.querySelectorAll('[data-imp]').forEach((b) => (b.onclick = () => { const k = b.dataset.imp; if (k === 'on' || k === 'off') impToggle(k === 'on'); else impJump(+k); }));
  if (!impOn) { s.innerHTML = `${head}<button type="button" class="ageon" data-imp="on">Show what a change at each letter would do ›</button><p class="mnote">Every possible change of one letter, scored by a model: in exons, at their edges, in promoters${inElements ? ' and in regulatory elements' : ''}.</p>`; on(); return; }
  if (impErr) { s.innerHTML = `${head}<p class="mnote warnline">The scores could not be loaded. Check your connection and open this view again.</p>`; return; } const I = impQ && impQ.I; if (!I) { s.innerHTML = `${head}<p class="mnote">Loading…</p>`; return; }
  const key = '<div class="impkey"><i></i><span>0</span><span>10<small>top 10%</small></span><span>20<small>top 1%</small></span><span>30<small>top 0.1%</small></span><span>40</span></div>';
  if (!I.n || (impQ.at && !impQ.at.size)) { s.innerHTML = `${head}<p class="mnote">No scores here. They cover exons, 30 letters beside them, 1,000 letters before the start of each gene${inElements ? ', ENCODE’s enhancers and promoter-like elements, and its other elements where a change reaches 20' : ''}.</p><button type="button" class="linkish" data-imp="off">Hide this layer</button>`; on(); return; }
  if (level === 8) { const T = impThree(I.R[0].s); s.innerHTML = `${head}<div class="impone">${T.map((q) => `<div><b style="color:${impInk(q.v)}">${q.v.toFixed(1)}</b><span>if it became ${q.to}</span><small>${topShare(q.v)}</small></div>`).join('')}</div>${key}${src}`; return; }
  const In = impQ.at ? { n: impQ.at.size, each: (f) => impQ.at.forEach((p) => f(p, I.max(p))) } : impQ.on ? { n: impQ.on.size, each: (f) => impQ.on.forEach((_, p) => f(p, I.max(p))) } : I, n = shares(In), N = In.n, pc = (k) => { const x = 100 * k / N; return x >= 10 || !x ? `${Math.round(x)}%` : `${x.toFixed(1)}%`; }, P = peaks(In);
  s.innerHTML = `${head}<p class="summary">${anyLayer() ? 'Close the other layer to see it on the DNA. ' : level === 4 ? 'The skyline above the DNA and the strip below show, for each letter, the change that would matter most. '  : level === 5 && lvPart === 'cds' ? 'The skyline above the exons shows, at each place, the change that would matter most. ' : 'The skyline shows, for each letter, the change that would matter most. Under the magnifier each letter has three bars, one for each change, in the colour of the new letter. '}<b>${pc(n[2] + n[3])}</b> of the ${N.toLocaleString('en-US')} letters scored here have a change that reaches 20, the top 1% of all changes; in the whole genome 1.4% do. The thin lines mark 20 and 30. Where one column holds many letters, the solid part is their average and the faint tip the highest.</p>${key}
    <h4>Most sensitive letters</h4><div class="tfchips impchips">${P.map((x) => `<button type="button" data-imp="${x.p}"><i style="background:${impCss(x.v)}"></i>${impName(x.p)}<small>${x.v.toFixed(1)}</small></button>`).join('')}</div>
    <p class="mnote">The model weighs what a change would do to gene activity, splicing, open DNA and bound factors in many cell types, and to the protein. It doesn’t say in which cells, nor whether the effect is harmful.</p><button type="button" class="linkish" data-imp="off">Hide this layer</button>${src}`; on();
}
// the line on the card of an element: put(html) → the box it went into. all: a promoter- or enhancer-like one, every one is scored; of the other types only those where a change reaches 20 are on the page
function impOf(c, s, e, put, all = true) {
  if (!inElements) return; impactIn(c, s, e).then((I) => { const q = profile(I, s, e); if (!all && !(q && q.top >= 20)) { put('<p class="mnote">No change of one letter here is predicted to reach 20, the top 1% of all changes in the genome (AlphaGenome).</p>'); return; } if (!q) return; const n = put(`<p class="mline">Predicted impact of changing one letter: up to <b style="color:${impInk(q.top)}">${q.top.toFixed(1)}</b>, ${topShare(q.top)} of all changes in the genome; average ${q.mean.toFixed(1)}.</p>${q.svg}<p class="mnote impends"><span class="mono">${s.toLocaleString('en-US')}</span><button type="button" class="linkish">Read the strongest letter ›</button><span class="mono">${e.toLocaleString('en-US')}</span></p>`), b = n && n.querySelector('button'); if (b) b.onclick = () => readAt(c, q.at).catch((x) => console.warn(x)); }).catch((x) => console.warn(x));
}
// a place in words: in a gene its chromosome position, in a part or piece its number there
const impName = (p) => { const o = level > 4 && impQ.at && lvGene !== FREE ? [...impQ.at].find(([, q]) => q === p) : null; return o ? `letter ${(o[0] + 1).toLocaleString('en-US')}` : p.toLocaleString('en-US'); };
function impJump(p) { const W = agePlace(true), S = W && W.S, o = W && W.map(p); if (o == null) return; if (level === 4 || (level === 5 && lvPart === 'cds')) elRead({ s: p, e: p, acc: '' }); else if (S.jump) S.jump(o); }
function impToggle(on) { impOn = on; impRefresh(); }
const impBtn = document.createElement('button'); impBtn.type = 'button'; impBtn.className = 'glass agebtn impbtn'; impBtn.innerHTML = '<i></i><span class="lg">Impact</span><span class="sm">Impact</span>'; impBtn.title = 'Predicted impact of every change of one letter (AlphaGenome)'; impBtn.setAttribute('aria-label', impBtn.title); impBtn.onclick = () => impToggle(!impOn); if (hasImpact) ageBar.el.append(impBtn);
// ── transcription factors ── (levels 4–6 and 8; places, bar and card in tf.js, the proteins in tfscene.js)
let tfView = '', tfQ = null, tfI = [], tfA = null, tfSel = null, tfErr = false, tfWant = null, tfOpen = false, tfDone = {}, tfAll = {}, tfTot = 0, tfBy = []; // tfQ: every place of the gene; tfI: those shown in this view, along it
const tfBar = ageBar.tf = new TfBar({ host: ageBar.el,
  onToggle: (on) => { if (on) { ageBar.on = false; ageBar.play = 0; if (mutBar.on) { mutSwap(false); mutBar.on = false; } stemBar.on = false; noMref(); } ageBar.paint(); mutBar.paint(); stemBar.paint(); ageRefresh(); if (on) card.scrollTop = 0; },
  onFilter: () => { tfAll = {}; ageRefresh(); }, onStep: (d) => tfStep(d) });
const tfChr = () => { const c = G[lvGene][2]; return c === MT ? 'MT' : 'chr' + CHR[c]; }, tfLetters = () => level === 6 || level === 8 || (level === 5 && lvPart !== 'cds');
async function tfRefresh(tok) {
  if (level < 4 || level === 7 || level === 9 || noGene()) { tfBar.paint(); renderTfCard(); return; }
  const gi = lvGene, g = G[gi], c = g[2]; tfErr = false; if (!tfQ || tfQ.gi !== gi) { tfBar.paint({ msg: 'Loading…' }); tfQ = null; renderTfCard(); }
  if (!tfQ) { let L = null, D = null; try { [L, D] = await Promise.all([tfIn(c, g[3] - 1030, g[4] + 1030), tfTable()]); } catch (e) { console.warn(e); tfErr = true; } if (tok !== ageTok) return; if (tfErr) { tfBar.paint({ msg: 'The places could not be loaded. Close this and try again' }); renderTfCard(); return; } tfQ = { gi, L, D }; }
  const W = agePlace(true), D = tfQ.D; if (!W) { tfI = []; tfTot = 0; tfBy = []; tfBar.paint({ msg: 'Loading…' }); renderTfCard(); return; }
  const plus = g[5] === 1, seqs = tfLetters(), by = new Map(), V = []; tfTot = 0;
  for (const v of tfQ.L) {
    const h = (v.l - 1) >> 1, m = W.map(v.p + h); if (m == null) continue; const pick = tfBar.min <= v.n; tfTot++; if (pick) by.set(v.t, (by.get(v.t) || 0) + 1); if (!pick || (tfBar.f >= 0 && tfBar.f !== v.t)) continue;
    const o0 = plus ? m - h : m - (v.l - 1 - h), w = { v, t: v.t, m: v.m, l: v.l, n: v.n, st: v.st, o0, o1: o0 + v.l - 1, o: seqs ? o0 + (v.l - 1) / 2 : m }; if (level === 5 && isUtr(lvPart)) { let a = m, b = m; const d = plus ? 1 : -1; for (let i = 1; i <= m - w.o0 && W.map(v.p + h - d * i) === m - i; i++) a = m - i; for (let i = 1; i <= w.o1 - m && W.map(v.p + h + d * i) === m + i; i++) b = m + i; if (a > w.o0 || b < w.o1) { w.cut = true; w.o0 = a; w.o1 = b; } } V.push(w); // a UTR is shown spliced: a place over the end of an exon runs on in the intron
  }
  V.sort((a, b) => a.o - b.o || b.n - a.n); V.forEach((w, k) => { w.k = k; }); tfI = V; tfBy = [...by].sort((a, b) => b[1] - a[1]); if (tfBar.f >= 0 && !by.has(tfBar.f) && !V.length) tfSel = null;
  const S = W.S, hint = tfLetters() ? 'click to go there' : 'click for details', near = (k) => { const q = S.beads && S.beads.pick.find((b) => b.k === k); return q ? q.c : 1; }, nf = new Set(V.map((w) => w.t)).size;
  tfA = { mut: true, tf: true, off: V.map((w) => w.o), n: V.length, col: FAM.map((f) => f.col), grp: (k) => D.factors[V[k].t].f, rank: (k) => V[k].n, imp: () => null, high: false, lev: () => 1, chg: () => 1, name: (k) => D.factors[V[k].t].t, label: (w) => D.factors[w.t].t, tip: (k) => tfTip({ ...V[k] }, near(k), hint), sel: -1, list: V, fam: (w) => FAM[D.factors[w.t].f], words: `${V.length.toLocaleString()} place${V.length === 1 ? '' : 's'} of ${nf} factor${nf === 1 ? '' : 's'}`, over: (o) => V.filter((w) => o >= w.o0 && o <= w.o1).sort((a, b) => (b.k === tfA.sel) - (a.k === tfA.sel) || b.n - a.n) };
  S.onAge = (k) => { tfPick(tfI[k], { play: true, jump: true, show: true }); }; S.setAge(tfA);
  // the place to show: one asked for, the one already chosen, else the one seen in most cell types, in the letters now in view if there is any
  const a = tfWant && tfWant.gi === gi ? tfWant : null; tfWant = null; let w = V.find((x) => x.v === (a ? a.v : tfSel)) || null, jump = !!a; const view = `${gi}/${level}/${lvPart}/${lvPiece}`, fresh = view !== tfView; tfView = view; const inWin = (x) => { const [lo, hi] = level === 8 ? [atomS.cT, atomS.cT] : S.window(); return level === 8 ? x.o0 <= lo && x.o1 >= lo : x.o0 >= lo && x.o1 < hi; }; if (w && seqs && !inWin(w)) { if (fresh && level !== 8) jump = true; else if (!jump) w = null; } const most = (L) => L.reduce((b, x) => (!b || x.n > b.n ? x : b), null);
  if (!w && V.length) { if (seqs) { w = most(V.filter(inWin)); if (!w && level !== 8) { const mid = level === 8 ? atomS.cT : S.window().reduce((p, q) => p + q, 0) / 2; w = V.reduce((b, x) => (!b || Math.abs(x.o - mid) < Math.abs(b.o - mid) ? x : b), null); jump = true; } } else w = most(V); }
  tfPick(w, { play: true, jump });
}
// choose a place: play = the factor is seen finding it, jump = bring its letters into view
function tfPick(w, { play = false, jump = false, show = false } = {}) {
  tfSel = w ? w.v : null; tfOpen = false; if (tfA) { tfA.sel = w ? w.k : -1; const W = agePlace(true), S = W && W.S; if (S && S.age === tfA || S && S.tf === tfA) { S.ageChanged = true; if (w && jump && tfLetters()) S.jump(level === 8 ? Math.round(w.o) : w.o); if (S.setTf) S.setTf(w, play && !window.__hold); } if (geneS) geneS.trackW = 0; }
  tfPaint(); renderTfCard(show);
}
function tfPaint() { if (!tfBar.on) { tfBar.paint(); return; } const none = !tfQ || tfQ.gi !== lvGene; tfBar.paint({ list: none ? null : tfBy, at: tfA && tfA.sel >= 0 ? tfA.sel + 1 : 0, of: tfI.length, msg: none ? (tfErr ? 'The places could not be loaded' : 'Loading…') : tfI.length ? '' : tfTot ? 'No place with this filter' : 'No place known here' }); }
function tfStep(d) { const n = tfI.length; if (!n) return; const i = tfA && tfA.sel >= 0 ? tfA.sel : d > 0 ? -1 : 0, w = tfI[(i + d + n) % n]; tfPick(w, { play: true, jump: true }); if (level === 4 && geneS.zoomed) geneS.flyTo(w.o); }
// to the letters of a place: the promoter, the termination region, or the exon or intron it lies in
function goTf(gi, v) {
  structOf(gi).then((st) => {
    const g = G[gi], mid = v.p + ((v.l - 1) >> 1); if (switching || lvGene !== gi) return; tfWant = { gi, v }; tfSel = v; const R = st && st.exons.length ? partPieces('promoter', g, st, CHROMS[g[2]].len) : null, inside = (q) => !!q && q.pieces.some(([a, b]) => mid >= a && mid <= b);
    if (st && st.exons.length) { for (let p = 0; p < st.exons.length * 2 - 1; p++) { const [a, b] = pieceRange(st, p); if (mid >= Math.min(a, b) && mid <= Math.max(a, b)) { goPiece(gi, p); return; } } }
    if (inside(R)) { goPart(gi, 'promoter'); return; } if (st && st.exons.length && inside(partPieces('terminator', g, st, CHROMS[g[2]].len))) { goPart(gi, 'terminator'); return; } tfWant = null;
  }).catch((e) => console.warn(e));
}
function tfSection() {
  if (level < 4 || level === 7 || level === 9 || noGene() || !card.querySelector('h2')) return null; let s = card.querySelector('.tfsec'); if (!s) { s = document.createElement('section'); s.className = 'sec tfsec'; }
  const top = card.querySelector('.pnav') || card.querySelector('.ovchip') || card.querySelector('.fullname'); if (tfBar.on) { if (top && top.nextElementSibling !== s) top.after(s); return s; }
  const mut = card.querySelector('.mutsec'), low = card.querySelector('.agebox4'), sec = low && low.closest('.sec, .meth'), ex = card.querySelector('.expr'); if (mut) { if (mut.nextElementSibling !== s) mut.after(s); } else if (ex) { if (ex.previousElementSibling !== s) ex.before(s); } else if (sec) { if (sec.previousElementSibling !== s) sec.before(s); } else return null; return s;
}
function tfWindow() { // the places under the magnifier, or over the pair at the atoms
  if (!tfLetters() || !tfA) return null; const most = (a, b) => b.n - a.n || a.o - b.o, sel = tfI[tfA.sel];
  if (level === 8) { const o = Math.round(atomS.cT), L = tfI.filter((w) => o >= w.o0 && o <= w.o1).sort(most).map((w) => ({ ...w, col: G[lvGene][5] === 1 ? (w.st ? w.o1 - o : o - w.o0) : (w.st ? o - w.o0 : w.o1 - o) })); return { L, o: sel && o >= sel.o0 && o <= sel.o1 ? o - sel.o0 : null }; }
  const S = level === 6 ? pieceS : regionS, [a, b] = S.window(); return { L: tfI.filter((w) => w.o1 >= a && w.o0 < b).sort(most), o: null, a, b };
}
let tfT = 0; const tfMoved = () => { if (!tfBar.on) return; clearTimeout(tfT); tfT = setTimeout(() => { if (tfBar.on && tfLetters()) renderTfCard(); }, 140); };
const tfFold = () => { if (innerWidth > 760 || !cardShown()) return; const b = card.querySelector('.bxb .mn'); if (b) b.click(); }; // on a phone the card covers the DNA
function renderTfCard(show) {
  setTimeout(renderEnhNote); setTimeout(renderElCard); setTimeout(renderImpCard);
  const s = tfSection(), gi = lvGene; if (!s) return;
  if (!tfBar.on) {
    if (s.dataset.g !== String(gi) || !s.querySelector('.tfopen')) { s.dataset.g = gi; s.innerHTML = '<h3>Transcription factors</h3><p class="summary tfself" hidden></p><button type="button" class="ageon tfon tfopen">See which ones attach here ›</button><p class="mnote">Proteins that hold on to short patterns of letters and turn genes up or down. Watch one find its place.</p>'; s.querySelector('.tfopen').onclick = () => tfBar.toggle(true); }
    tfTable().then((D) => { const e = s.querySelector('.tfself'), f = D.factors.find((x) => x.t === G[gi][0]); if (e && f && s.dataset.g === String(gi)) { e.hidden = false; e.innerHTML = `<b style="color:${FAM[f.f].col}">${esc(f.t)} makes one of them.</b> Its protein attaches at ${f.n.toLocaleString()} places in the genome, seen in ${f.c.length} cell type${f.c.length === 1 ? '' : 's'}.`; } }).catch(() => {}); return;
  }
  s.dataset.g = gi; if (tfErr) { s.innerHTML = '<h3>Transcription factors</h3><p class="mnote warnline">The places could not be loaded. Check your connection and turn the layer on again.</p>'; return; } if (!tfQ || tfQ.gi !== gi) { s.innerHTML = '<h3>Transcription factors</h3><p class="mnote">Loading…</p>'; return; }
  const w = tfA && tfA.sel >= 0 ? tfI[tfA.sel] : null, keep = card.scrollTop, D = tfQ.D; let seq = ''; if (w && !w.cut && tfLetters()) { for (let o = w.o0; o <= w.o1; o++) seq += (level === 5 ? curPart && curPart.seq && curPart.seq[o] : curPiece && curPiece.base(o)) || '·'; if (/^·+$/.test(seq)) seq = ''; }
  s.innerHTML = `<h3>Transcription factors</h3>${tfCard({ v: w ? { ...w.v, v: w.v } : null, cut: !!(w && w.cut), D, chrom: tfChr(), plus: G[gi][5] === 1, seq, lv: level, list: tfBy, total: tfTot, shown: tfI.length, min: tfBar.min, f: tfBar.f, win: tfWindow(), all: tfAll, open: tfOpen, done: tfDone, bar: { still: matchMedia('(prefers-reduced-motion: reduce)').matches } })}`; card.scrollTop = keep;
  const on = (q, f) => s.querySelectorAll(q).forEach((b) => (b.onclick = () => f(b))); on('.tfgene', () => { const i = lower.indexOf(D.factors[w.t].t.toLowerCase()); if (i >= 0) goGene(i); }); on('.tfletters', () => goTf(gi, w.v)); on('.tfplay', () => { tfFold(); const W = agePlace(true); if (W) { if (tfLetters()) W.S.jump(w.o); W.S.tfs && (W.S.tfs.L.forEach((x) => { if (x.v === w) { x.v = null; x.g.visible = false; } })); W.S.setTf(w, true); } }); on('.tfmore', () => { tfOpen = true; renderTfCard(); });
  on('[data-w]', (b) => tfPick(tfI[+b.dataset.w], { play: true, jump: true })); on('.tfwin', () => { tfAll.win = true; renderTfCard(); }); on('.tflistall', () => { tfAll.list = true; renderTfCard(); }); on('[data-t]', (b) => { tfBar.f = +b.dataset.t; tfSel = null; tfBar.cb.onFilter(); card.scrollTop = 0; }); on('.tfall', () => { tfBar.f = -1; tfBar.cb.onFilter(); });
  s.querySelectorAll('.tfdet').forEach((d) => (d.ontoggle = () => { tfDone[d.dataset.d] = d.open; })); if (show && innerWidth > 760) card.scrollTo({ top: 0, behavior: 'smooth' });
}
let ageTopP = null, ageTopT = -1; // −1 = the sites that change in most tissues
function renderAgeTop() {
  const box = card.querySelector('.agetop'); if (!box) return; if (!ageTopP) ageTopP = loadJSON('am/top.json');
  ageTopP.then((D) => {
    if (!D || !box.isConnected) return; const all = ageTopT < 0, L = all ? D.all : D.t[ageTopT];
    box.innerHTML = `<h3>Genes whose methylation changes with age</h3><div class="mref-row"><label for="agetopsel">Tissue</label><select id="agetopsel"><option value="-1">Same in most tissues</option>${TIS.map((x, i) => `<option value="${i}"${i === ageTopT ? ' selected' : ''}>${x.label} · ${x.n} people</option>`).join('')}</select></div>
      ${L.length ? `<div class="hlist">${L.map((x, k) => { const d = all ? x[4] : x[4]; return `<button class="fgene" data-k="${k}" style="--c:${d > 0 ? '#ff9a55' : '#6fdcff'}" title="${x[2]}">${esc(G[x[0]][0])} <small>${all ? `${x[3]} of 9` : `${d > 0 ? '+' : '−'}${Math.abs(d).toFixed(1)}`}</small></button>`; }).join('')}</div><p class="mnote">${all ? 'Number of tissues where the same CpG changes clearly, in one direction.' : 'Percentage points of methylation per decade at the gene’s clearest CpG.'} Orange gains with age, blue loses. Click one to watch it.</p>` : `<p class="mnote">No gene passes here: ${TIS[ageTopT].n} people is too few to find anything but the largest changes.</p>`}`;
    box.querySelector('select').onchange = (e) => { ageTopT = +e.target.value; renderAgeTop(); }; box.querySelectorAll('.fgene').forEach((b) => (b.onclick = () => { const x = L[+b.dataset.k]; goAge(x[0], x[1], all ? null : ageTopT); }));
  });
}

// ── the telomere view ── (level 7, reached from a chromosome's tips, the ends of its strand, or the list of ends; scene in telo.js, text in telocard.js)
let lvArm = 'q', teloD = null, teloFrom = 2; const hasGene = (s) => lower.indexOf(s.toLowerCase()) >= 0;
const teloLen = (age) => lengthAt(teloD, teloD.ends[endOf(lvChr, lvArm)], age);
function goTelo(c, arm) {
  if (c < 0 || c > 23 || switching) return; dismissIntro(); const from = level;
  teloData().then((D) => {
    teloD = D; if (switching || level !== from) return; if (from !== 7) teloFrom = from === 3 ? 3 : from === 1 ? 1 : 2; goLevel(7, () => {
      lvChr = c; lvArm = arm; lvGene = -1; ageBar.setTelo(true); const e = D.ends[endOf(c, arm)];
      teloS.showEnd(teloPiece(D, e), { back: `Chromosome ${CHR[c]}` }); teloS.setLength(teloLen(ageBar.age), teloLen(20), true); renderTelo();
    }, { c, gi: -1, tip: arm });
  }).catch(() => { const h = document.getElementById('lvhint'); h.textContent = 'The telomere data could not be loaded. Check your connection and try again.'; flashHint(); });
}
function renderTelo() {
  const k = endOf(lvChr, lvArm); card.innerHTML = teloCard(teloD, k, ageBar.age, { arm: lvArm, chr: CHR[lvChr], has: hasGene }); card.classList.add('open'); card.scrollTop = 0;
  card.querySelector('.x').onclick = () => card.classList.remove('open'); wireEnds(card); card.querySelectorAll('[data-gene]').forEach((b) => (b.onclick = () => goGene(lower.indexOf(b.dataset.gene.toLowerCase())))); teloButtons();
}
function wireEnds(root) { root.querySelectorAll('[data-end]').forEach((b) => (b.onclick = () => { const k = +b.dataset.end; goTelo(k >> 1, k & 1 ? 'q' : 'p'); })); }
let teloTick = 0;
function teloAge() { // the slider moved: the scene at once, the card's numbers and marks with it
  if (!teloD) return; const age = ageBar.age, L = teloLen(age); teloS.setLength(L, teloLen(20)); const q = (s) => card.querySelector(s); if (!q('.tlen')) return;
  q('.tlen').textContent = `${(L / 1000).toFixed(2)} kb`; q('.tage').textContent = Math.round(age); const X = 30 + age / 100 * 298, l = q('.telochart .nowl'), c = q('.telochart .nowc'); l.setAttribute('x1', X); l.setAttribute('x2', X); c.setAttribute('cx', X); c.setAttribute('cy', 114 - L / 9000 * 104);
  clearTimeout(teloTick); teloTick = setTimeout(() => { if (level !== 7) return; const b = q('.endsbox'), t = q('.tisbox'); if (b) { b.innerHTML = endsBars(teloD, ageBar.age, endOf(lvChr, lvArm)); wireEnds(b); } if (t) t.innerHTML = tissueRows(teloD, ageBar.age); }, 60);
}
function teloButtons() {
  const J = teloS.job, x = teloS.extra, B = teloBar.children; teloBar.querySelector('[data-a="loop"]').textContent = teloS.morT > 0.5 ? 'Open the loop' : 'Close the loop'; for (const b of teloBar.querySelectorAll('[data-a="divide"],[data-a="add"]')) { b.disabled = !!J; b.classList.toggle('on', !!J && J.kind === b.dataset.a); }
  const n = teloBar.querySelector('.tnet'); n.hidden = !x; n.textContent = `${x > 0 ? '+' : '−'}${Math.abs(x)} bases ⟲`; void B;
}
const teloBar = document.createElement('div'); teloBar.id = 'telobar'; teloBar.innerHTML = '<button type="button" class="glass" data-a="loop"></button><button type="button" class="glass" data-a="divide" title="Copy the DNA once without telomerase">Divide once</button><button type="button" class="glass" data-a="add" title="Let telomerase extend the end">Add telomerase</button><button type="button" class="glass tnet" data-a="reset" title="Back to the measured length" hidden></button>'; document.body.appendChild(teloBar);
teloBar.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (b && !b.disabled && !switching) { teloS.act(b.dataset.a); teloButtons(); } });
function fillEnds(sel, html) { const box = card.querySelector(sel); if (box) teloData().then((D) => { if (box.isConnected) { box.innerHTML = html(D); wireEnds(box); } }).catch(() => { box.hidden = true; }); }

// intro
// shown on the first visit only (remembered in this browser); the ? button on the top bar brings it back
const intro = document.getElementById('intro');
const INTRO_KEY = 'gse.introSeen';
function introSeen() { try { return localStorage.getItem(INTRO_KEY) === '1'; } catch (e) { return false; } }
function dismissIntro() { if (!started) { started = true; intro.classList.add('gone'); try { localStorage.setItem(INTRO_KEY, '1'); } catch (e) { /* storage unavailable: it will show again next time */ } } }
document.getElementById('go').onclick = () => { dismissIntro(); };
document.getElementById('helpbtn').onclick = () => { started = false; intro.classList.remove('gone'); };
if (introSeen()) { started = true; intro.classList.add('gone'); }

// ───────────────────────── main loop ─────────────────────────
let prevT = performance.now(), lastPick = 0;
const nucLens = new NucLens();
function loop(now) {
  if (window.__hold) { prevT = now; requestAnimationFrame(loop); return; } // tests step the view by hand (see __debug.step)
  if (nucLens.on && (level !== 3 || document.getElementById('tip').style.display === 'none')) nucLens.hide();
  const dt = Math.min(0.05, (now - prevT) / 1000); prevT = now;
  try {
    if (trans) { transFrame(dt, now); quality.pause(); }
    else { stepLevel(level, dt, now); drawLevel(level); if (!opener) quality.tick(now, level); }
  } catch (e) { console.error(e); if (trans) endTransition(); }
  requestAnimationFrame(loop);
}
function drawLevel(n) {
  if (n !== 3) {
    const S = sceneOf(n);
    glow.strength = n === 1 ? 0.32 : n === 2 ? 0.42 : 0.62; return glow.render(S.scene, S.camera);
  }
  glow.strength = 0.8; return glow.render(scene, camera);
}
let xoL = 0, sided = false, cellN = 0, cellDt = 0;
function stepLevel(n, dt, now) {
  if (n !== 3) {
    const S = sceneOf(n);
    const side = cardShown() && innerWidth > 900; if (side !== sided) document.body.classList.toggle('sided', sided = side);
    S.panel = side; const left = S.left = ov && ov.floating && innerWidth > 1150 ? 306 : 0; // room for the open overlay panel
    if (n === 1) karyo.update(dt, chrTotal);
    else if (n === 2) chromS.update(dt, chromHoverHTML, side);
    else { ageBar.step(dt); S.update(dt, false); }
    xoL += ((left ? 152 : 0) - xoL) * (1 - Math.pow(0.002, dt)); const xo = (side ? 200 : 0) - xoL, yo = n === 1 ? -26 : n === 2 ? (chromS.isMT ? -18 : 8) : -10;
    S.camera.setViewOffset(innerWidth, innerHeight, xo, yo, innerWidth, innerHeight);
    el.style.cursor = n === 2 ? (drag ? 'grabbing' : chromS.hoverBp >= 0 ? 'pointer' : 'grab') : S.hover >= 0 || S.hoverI >= 0 || S.hoverAge >= 0 || S.hoverB != null ? 'pointer' : 'default';
    if (n === 4 && cell && open) { cellDt += dt; if (++cellN % 2 === 0 || window.__hold) { cell.render(cellDt); cellDt = 0; } } // the small picture of the cell moves slowly: every other frame is enough
    return;
  }
  // keyboard travel
  let kv = 0;
  if (keys.has('ArrowUp') || keys.has('w') || keys.has('W')) kv += 1;
  if (keys.has('ArrowDown') || keys.has('s') || keys.has('S')) kv -= 1;
  if (kv) { fVel += kv * dt * (keys.has('Shift') ? 900 : 140); tween = null; }
  if (keys.has('ArrowLeft') || keys.has('a')) orbitBy(dt * 1.2, 0);
  if (keys.has('ArrowRight') || keys.has('d')) orbitBy(-dt * 1.2, 0);

  if (tween) {
    const u = Math.min(1, Math.max(0, (now - tween.t0) / tween.dur));
    f = clampF(tween.from + (tween.to - tween.from) * ease(u));
    if (u >= 1) { tween = null; glide = 0; }
  } else {
    f = clampF(f + fVel * dt);
    fVel *= Math.pow(0.04, dt);
    if (Math.abs(fVel) < 0.05) fVel = 0;
  }
  if (!drag && (rotA || rotB)) {
    orbitBy(rotA * dt, rotB * dt);
    const dec = Math.pow(0.003, dt); rotA *= dec; rotB *= dec;
    if (Math.abs(rotA) < 0.02) rotA = 0; if (Math.abs(rotB) < 0.02) rotB = 0;
  }
  orbitQ.slerp(orbitQT, 1 - Math.pow(0.0003, dt));
  dist += (distT - dist) * (1 - Math.pow(0.002, dt));

  camSide += (sideAt(f) - camSide) * (1 - Math.pow(0.3, dt));
  updateChunks(); for (const ch of chunks.values()) setLod(ch);
  cameraTargets();
  const kPos = 1 - Math.pow(0.0008, dt);
  if (jump) {
    const u = Math.min(1, (now - jump.t0) / jump.dur), e = ease(u);
    camera.position.lerpVectors(jump.from, posTmp, e).addScaledVector(upTmp, Math.sin(Math.PI * u) * 7);
    camLook.lerpVectors(jump.look, lookTmp, e);
    camera.up.lerpVectors(jump.up, upTmp, e).normalize();
    if (u >= 1) jump = null;
  } else {
    camera.position.lerp(posTmp, kPos);
    camLook.lerp(lookTmp, kPos);
    camera.up.lerp(upTmp, kPos).normalize();
  }
  camera.lookAt(camLook);
  const wantOff = cardShown() && window.innerWidth > 900 ? 120 : 0;
  viewOff += (wantOff - viewOff) * (1 - Math.pow(0.004, dt));
  if (Math.abs(viewOff) > 0.5) camera.setViewOffset(window.innerWidth, window.innerHeight, viewOff, 0, window.innerWidth, window.innerHeight); else if (camera.view && camera.view.enabled) camera.clearViewOffset();
  window.__bokeh.uniforms.uCam.value.copy(camera.position);
  scene.fog.density = 0.0105 * (1 - 0.6 * gapS);

  if (placeMark) placeMat.uniforms.t.value = now / 420;
  if (halo) { haloMat.opacity = (0.13 + 0.09 * Math.sin(now / 380)) * halo.userData.k; }
  if (!drag && now - lastPick > 70 && pickPending) {
    lastPick = now; pickPending = false;
    const overUI = document.elementFromPoint(lastPointer.x, lastPointer.y);
    if (overUI === el && !jump) overStrand(lastPointer.x, lastPointer.y);
  }
  updateLabels();
  updateHud();
  updateNbrHint(now);
  // the caption closes once you travel well away from the stop (not during the jump there)
  if (tourI >= 0 && !tween && now - tourT0 > 3000 && Math.abs(f - tourS) > 350) tourClose();
}

window.addEventListener('resize', () => {
  if (cell) cell.resize();
  [karyo, chromS, geneS, exonS, regionS, pieceS].forEach((S) => { if (S) S.fit(); });
  camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix();
  renderer.setPixelRatio(quality.ratio()); renderer.setSize(window.innerWidth, window.innerHeight); glow.setSize(window.innerWidth, window.innerHeight);
  drawMinimap();
});

// ───────────────────────── boot ─────────────────────────
// Shaders are compiled ahead, in the background where the browser can: a level's first picture then comes without a stop.
function warm(sc, cam, first, whole = null) {
  if (!renderer.extensions.has('KHR_parallel_shader_compile')) return Promise.resolve(); // without it, compiling ahead would stop the page too
  const jobs = [], on = (target, s) => { renderer.setRenderTarget(target); try { jobs.push(renderer.compileAsync(s, cam, s === sc ? whole : null)); } catch (e) { console.warn(e); } renderer.setRenderTarget(null); };
  on(glow.rt, sc);
  if (first) { const g = new THREE.PlaneGeometry(1, 1), set = (M) => { const s = new THREE.Scene(); M.forEach((m) => s.add(new THREE.Mesh(g, m))); return s; }, M = glow.materials(); on(glow.rt, set(M.slice(0, -1))); on(null, set(M.slice(-1))); }
  return Promise.race([Promise.all(jobs), new Promise((r) => setTimeout(r, 2500))]);
}
// while nothing else is going on after the start: the strand's first pieces and the shaders of the next levels
async function warmNext() {
  const idle = () => new Promise((r) => (window.requestIdleCallback ? requestIdleCallback(r, { timeout: 1500 }) : setTimeout(r, 200)));
  for (let i = 0; i < 6 && level !== 3; i++) { await idle(); if (trans) { i--; await new Promise((r) => setTimeout(r, 400)); continue; } updateChunks(); }
  for (const [s, c] of [[chromS.scene, chromS.camera], [scene, camera], [geneS.scene, geneS.camera], [exonS.scene, exonS.camera], [regionS.scene, regionS.camera], [pieceS.scene, pieceS.camera], [atomS.scene, atomS.camera], [enhS.scene, enhS.camera]]) {
    const seen = new Set(), L = []; s.traverse((o) => { const m = o.material && (Array.isArray(o.material) ? o.material[0] : o.material); if (m && !seen.has(m)) { seen.add(m); L.push(o); } });
    for (const o of L) { await idle(); if (window.__hold) return; if (!o.parent) continue; while (trans) await new Promise((r) => setTimeout(r, 300)); await warm(o, c, false, s); } // one material at a time, each in an idle moment
  }
}
const breathe = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); }); // lets a waiting frame through between two long steps
const need = (u) => get(u).then((r) => { if (!r.ok) throw new Error(`${u} ${r.status}`); return r.json(); });
async function load() {
  const bar = document.getElementById('loadbar');
  // everything the first view needs is asked for at once
  const pChr = need('chrom.json'), pFold = foldFor(false).catch((e) => { console.warn('fold unavailable', e); return null; }), pGaps = loadJSON('gaps.json'); pChr.catch(() => {});
  const res = await get('start.json'); if (!res.ok) throw new Error(`start.json ${res.status}`);
  const total = 3.03e6, reader = res.body.getReader(), dec = new TextDecoder(); let got = 0, text = ''; // the size unpacked: the length header gives the packed one
  for (;;) { const { done, value } = await reader.read(); if (done) break; text += dec.decode(value, { stream: true }); got += value.length; bar.style.width = Math.min(96, got / total * 100) + '%'; }
  text = JSON.parse(text + dec.decode()); await breathe();
  G = rowsOf(text); text = null;
  lower = G.map((g) => g[0].toLowerCase());
  G.forEach((g) => { chrMaxBp[g[2]] = Math.max(chrMaxBp[g[2]], g[4]); });
  document.getElementById('total').textContent = G.length.toLocaleString();
  G.forEach((g, i) => { if (chrFirst[g[2]] < 0) chrFirst[g[2]] = i; });
  { const F = await pFold; if (F) [FOLD, FOLD_META] = F; } CHROMS = await pChr; await breathe();
  layout(); countChr(); buildFilters(); buildLens(); buildTour(); syncFilters(); await breathe();
  G.forEach((g) => chrTotal[g[2]]++);
  await setupLevels(); paintWhole(); pGaps.then((t) => { if (t && t.v === 1) { GAPT = t; if (level === 3) disposeAll(); } });
  f = clampF(firstS + 30);
  const h = decodeURIComponent((location.hash || '').slice(1)).toLowerCase();
  let hashGene = h ? lower.indexOf(h) : -1; if (h && hashGene < 0) hashGene = G.findIndex((g) => (g[12] && g[12].toLowerCase() === h) || g[1].toLowerCase() === h);
  const hashPlace = h && hashGene < 0 ? parsePlace(h, CHROMS) : null, atPlace = !!hashPlace && (hashPlace.kind === 'place' || hashPlace.kind === 'band');
  if (hashGene >= 0) f = clampF(gPos[hashGene]); else if (atPlace) f = placeAt(hashPlace);
  if (hashGene >= 0 || atPlace) { for (let i = 0; i < 6; i++) updateChunks(); drawMinimap(); } // the strand is built when it is first opened
  camSide = sideAt(f); cameraTargets(); camera.position.copy(posTmp); camLook.copy(lookTmp); camera.up.copy(upTmp);
  bar.style.width = '100%'; if (hashGene < 0 && !atPlace) { await early; await warm(karyo.scene, karyo.camera); }
  document.body.classList.add('ready');
  if (hashGene >= 0) { started = true; intro.classList.add('gone'); enterGene(hashGene); setLevelNow(4); }
  else if (atPlace) { started = true; intro.classList.add('gone'); lvChr = hashPlace.c; setLevelNow(3); place = hashPlace; drawPlaceMark(); openPlace(); }
  else { renderGenomeInfo(); setLevelNow(1); }
  if (hashPlace && (hashPlace.kind === 'rs' || hashPlace.kind === 'cg')) findNumber(hashPlace).then((r) => { sug.style.display = 'none'; if (r && r.go) r.go(); });
  requestAnimationFrame(loop); setTimeout(saver, 1500); if (level === 1 && !window.__hold) setTimeout(() => warmNext().catch((e) => console.warn(e)), opener ? 2600 : 600);
}
// collapsible panels: a DNA strand on each panel's top border folds it into a small piece at a screen edge
minimiser(card, foldable(card, { edge: 'right', shown: () => card.classList.contains('open'), label: 'info panel' }), '.x');
minimiser(document.getElementById('brand'), foldable(document.getElementById('brand'), { edge: 'left', shown: () => level === 3 && !(tourI >= 0 && innerWidth <= 900), label: 'gene panel' }));
minimiser(document.getElementById('tourcard'), foldable(document.getElementById('tourcard'), { edge: 'right', shown: () => level === 3 && document.getElementById('tourcard').classList.contains('on'), label: 'tour caption' }), '.tx');
// opening zooms over level 1: a cell → its nucleus → the chromosomes (not for a link straight to a gene, nor with reduced motion)
let opener = null, early = null;
function openerReveal(k) {
  const e = 1 - Math.pow(1 - k, 3);
  [renderer.domElement, lvLayer[1]].forEach((x) => { x.style.transform = k >= 1 ? '' : `scale(${(0.3 + 0.7 * e).toFixed(4)})`; x.style.opacity = k >= 1 ? '' : Math.min(1, k * 1.5).toFixed(3); });
}
function startOpener() {
  if (opener || reduceMotion()) return;
  document.body.classList.add('opening');
  try { opener = new Opener({ ready: () => document.body.classList.contains('ready') && (level === 1 || 'left'), reveal: openerReveal, done: () => { opener = null; document.body.classList.remove('opening'); } }); }
  catch (e) { console.warn('opening zoom unavailable', e); opener = null; document.body.classList.remove('opening'); }
}
if (!location.hash || location.hash === '#') { startOpener(); const s = karyoSeed(); early = warm(s.scene, s.camera, true); } // the first view's shaders, while the data load
load().catch((e) => {
  if (opener) opener.end();
  document.getElementById('loadmsg').textContent = 'Could not load the gene data: ' + e.message;
  console.error(e);
});
window.__debug = { quality, glow, ahead, lods: () => [...chunks.values()].map((c) => [c.ci, c.lod]), tiles: () => [...chunks.values()].map((c) => [c.ci, c.lod, c.tiles ? c.tiles.count : -1, c.tiles]), setEl, tileAt, layTiles, elStruct: (i) => structOf(i), elPlaceOf: (x) => agePlace(x), elS: (c, p) => bpToS(c, p), get el() { return { Q: elQ, V: elV, sel: elSel, only: elOnly, on: elOn }; }, elPick, elStep, elToggle, elRead, hasImpact, impactIn, impToggle, get imp() { return { Q: impQ, on: impOn }; }, get chromS() { return chromS; }, strandTo(c, bp) { f = clampF(bpToS(c, bp)); fVel = 0; tween = null; disposeAll(); for (let i = 0; i < 6; i++) updateChunks(); camSide = sideAt(f); cameraTargets(); camera.position.copy(posTmp); camLook.copy(lookTmp); camera.up.copy(upTmp); }, setWhole, get whole() { return WHOLE; }, get gaps() { return GAPS; }, goPlace: (q) => goPlace(q), X, regionFiles, geneFiles, listFiles, findRs, findCg, parsePlace, spotOf, get place() { return place; }, goEnh, enhBar, enhPick, enhStep, enhBring, get enhS() { return enhS; }, get enh() { return enhQ; }, tfBar, tfPick, tfStep, goTf, tfIn, tfTable, get tf() { return { Q: tfQ, I: tfI, A: tfA, sel: tfSel, err: tfErr, tot: tfTot, by: tfBy }; }, ageFile, atomMethAt, atomSeq, atomArr, atlasOf, pickCell, seqCell, get atSeq() { return atA; }, stemBar, get stem() { return { F: stemF, S: stemS, prom: stemProm() }; }, stemData, rnaOf, promOf, stemReading: reading, goMut, mutBar, get mut() { return { Q: mutQ, sel: mutSel, X: mutX, P0: mutP0, on: mutSwapped(), I: mutI, note: mutNote }; }, mutSwap, mutStep, mutFamous: FAMOUS, step(n = 1, dt = 0.05, draw = true) { for (let i = 0; i < n; i++) { const now = performance.now(); if (trans) { trans.t0 = -1e9; transFrame(dt, now); } else stepLevel(level, dt, now); } if (draw && !trans) drawLevel(level); }, farScreen() { const [n0, n1] = sWindow(); camera.updateMatrixWorld(); for (const ci of chunks.keys()) { if (ci >= n0 && ci <= n1) continue; for (let x = ci * CHUNK; x < ci * CHUNK + CHUNK; x += 3) { axisAt(x, _v); if (camera.position.distanceTo(_v) > 120) continue; const q = _v.project(camera); if (q.z < 1 && Math.abs(q.x) < 0.6 && Math.abs(q.y) < 0.6) return [(q.x * 0.5 + 0.5) * innerWidth, (-q.y * 0.5 + 0.5) * innerHeight, x]; } } return null; }, get ov() { return ov; }, get geneS() { return geneS; }, get exonS() { return exonS; }, get pieceS() { return pieceS; }, get teloS() { return teloS; }, get atomS() { return atomS; }, goAtoms, goTelo, goChromosome, goStrand, get regionS() { return regionS; }, ageBar, goAge, get age() { return { F: ageF, S: ageS, A: ageA, sel: ageSel }; }, get piece() { return curPiece; }, goPiece, stepPiece, goFree, readAt, stretchAt: (c, p) => stretchAt(X, c, p), anyLetters, ALL, goBack, get switching() { return switching; }, farInfo() { const [n0, n1] = sWindow(), out = []; for (const ci of chunks.keys()) { if (ci >= n0 && ci <= n1) continue; let best = Infinity, ng = 0; for (let k = lowerBound(pos, ci * CHUNK), e = lowerBound(pos, (ci + 1) * CHUNK); k < e; k++) { ng++; anchorOf(k, _v); best = Math.min(best, camera.position.distanceTo(_v)); } let ad = Infinity; for (let x = ci * CHUNK; x < ci * CHUNK + CHUNK; x += 5) ad = Math.min(ad, camera.position.distanceTo(axisAt(x, _v))); out.push([ci, ng, Math.round(best), Math.round(ad)]); } return { win: [n0, n1], far: out }; }, get f() { return f; }, set f(v) { f = v; }, selectGene, goGene, goPart, goExons, get level() { return level; }, get scene() { return activeScene(); }, flyTo, get G() { return G; }, get cell() { return cell; }, axisAt: (s) => axisAt(s, new THREE.Vector3()).toArray(), get segs() { return segs; }, get cam() { return camera.position.toArray(); }, proj: (ds) => { const v = axisAt(f + ds, new THREE.Vector3()).project(camera); return [Math.round((v.x + 1) / 2 * innerWidth), Math.round((1 - v.y) / 2 * innerHeight), +v.z.toFixed(3)]; }, get chunks() { return [...chunks.keys()]; }, jumpTo, pickAll, get jump() { return jump; }, get FOLD() { return FOLD; }, chrAtS, sToBp, bpToS: (c, b) => bpToS(c, b), get chrStart() { return chrStart; }, get chrEnd() { return chrEnd; }, get camLook() { return camLook.toArray(); } };
