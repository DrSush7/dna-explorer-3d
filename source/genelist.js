// The gene list as the page reads it: start.json holds it in columns (built from genes.json by pack/start.py), which loads and parses faster than rows
export function rowsOf(o) {
  const name = o.name.split('\n'), D = o.d.split('\n'), G = new Array(o.n), code = (s, i) => { const c = s.charCodeAt(i); return c > 96 ? c - 97 : c - 39; }, last = new Array(25).fill(0), [a9, a10, a11, a12, a13] = [9, 10, 11, 12, 13].map((k) => o['x' + k][0]);
  let i = 0;
  for (const [c, n] of o.chr) for (const e = i + n; i < e; i++) {
    const id = 'ENSG' + String(1e11 + o.id[i]).slice(1), a = last[c] += o.st[i], d = D[i];
    G[i] = [name[i] || id, id, c, a, a + o.len[i], o.strand[i] === '+' ? 1 : -1, o.grp[code(o.g, i)], o.bio[code(o.b, i)], d.charCodeAt(0) === 9 ? o.dc[+d.slice(1)] : d, a9, a10, a11, a12, a13];
  }
  for (let k = 9; k < 14; k++) { const [, gap, val] = o['x' + k]; let p = 0; for (let j = 0; j < gap.length; j++) { p += gap[j]; G[p][k] = val[j]; } }
  return G;
}
