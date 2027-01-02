// The shape of a chromosome in a dividing cell, in measured proportions. Used by the page (both chromosome views) and, as a table, by the program that folds the DNA into it (source/fibre/fibre.c).
// Measured in human RPE1 cells at metaphase by volume electron microscopy (Cisneros-Soberanis et al., J Cell Biol 2024): the same density in all chromosomes, 84.3 ± 2.86 and 89 ± 3.04 Mb per µm³; a chromatid 0.68 ± 0.04 µm wide;
// the pair 1.23 ± 0.1 µm, because the two touch and flatten each other; 66 ± 5.7 Mb per µm of length for both together (mean of chromosomes 1–5 and 19–22).
// Here density and width are given, and the length of each chromosome follows from its letters. `pack/shapes.mjs` compares the result with all four numbers.
// Assumed: round tips, and a centromere 0.6 times as wide over about a third of a µm (its real waist differs between chromosomes and was not measured there).
export const WIDE = 0.72, DENSE = 88, R0 = 1.15, UM = WIDE / 2 / R0; // µm; Mb per µm³; radius of a chromatid in the scene; µm in one unit of the scene
export const DNA_R = 0.96; // the DNA reaches to this share of the radius; the drawn surface goes in and out by 3%
const NT = 1024, CAP = 0.95, TIP = 2.4, WAIST = 0.42, smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const made = new Map();
// how wide a slice is that holds A of area: a circle of radius q cut off where it meets its sister at the distance x from its middle
const cutCircle = (q, x) => { const c = Math.min(1, x / Math.max(1e-9, q)); return q * q * (Math.PI - Math.acos(c) + c * Math.sqrt(1 - c * c)); };
// everything in units of the radius; v runs from 0 (tip of the short arm) to 1
export function shapeOf(ch) {
  let S = made.get(ch); if (S) return S; const cen = ch.cen ? (ch.cen[0] + ch.cen[1]) / 2 / ch.len : 0.5, x = new Float64Array(NT + 1), r = new Float64Array(NT + 1), cum = new Float64Array(NT + 1), want = ch.len / 1e6 / DENSE / (WIDE / 2) ** 3; let vc = cen, V = 0, h = want / 3, body = 0;
  // the DNA is equally dense everywhere, so a slice holds as much of it as its area: thin places (tips, centromere) hold less. Length and place of the centromere follow from that, in a few rounds
  for (let k = 0; k < 200; k++) {
    body = 0; let pa = 0, pb = 0; for (let i = 0; i <= NT; i++) {
      const v = i / NT, d = Math.min(v, 1 - v) * h, s = Math.abs(v - vc) * h; r[i] = (d < CAP ? Math.pow(Math.max(0, 1 - Math.pow(1 - d / CAP, TIP)), 1 / TIP) : 1) * (1 - 0.4 * Math.exp(-((s / WAIST) ** 2))); x[i] = 0.78 * r[i] + 0.06 * smooth(2, 8, s);
      const A = cutCircle(r[i] * DNA_R, x[i]), B = cutCircle(r[i], x[i]); cum[i] = i ? cum[i - 1] + (A + pa) / 2 * h / NT : 0; body += i ? (B + pb) / 2 * h / NT : 0; pa = A; pb = B;
    }
    V = cum[NT]; let j = 0; while (j < NT && cum[j + 1] / V < cen) j++; const n = (j + (cen - cum[j] / V) / ((cum[j + 1] - cum[j]) / V)) / NT, e = Math.abs(n - vc) + Math.abs(body / want - 1); vc = n; if (e < 1e-7) break; h += (want - body) / 3;
  }
  for (let i = 0; i <= NT; i++) cum[i] /= V;
  const at = (T, v) => { const t = Math.min(1, Math.max(0, v)) * NT, i = Math.min(NT - 1, Math.floor(t)), w = t - i; return T[i] * (1 - w) + T[i + 1] * w; };
  S = { h, vc, V, body, NT, long: h * WIDE / 2, // long: length in µm
    tx: x, tr: r, cum, x: (v) => at(x, v), r: (v) => at(r, v), share: (v) => at(cum, v), // share of the letters above v
    v: (u) => { if (u <= 0) return 0; if (u >= 1) return 1; let a = 0, b = NT; while (b - a > 1) { const m = (a + b) >> 1; if (cum[m] <= u) a = m; else b = m; } return (a + (u - cum[a]) / (cum[b] - cum[a] || 1)) / NT; } };
  made.set(ch, S); return S;
}
