// Keeps the picture moving on a slow graphics chip: the time between frames is watched, and where it stays long the page gives up the least
// visible things first: the blur behind the panels, then some sharpness. What was needed is remembered for a day.
const KEY = 'gse.quality', STEPS = [{ r: 1.75, lite: false }, { r: 1.75, lite: true }, { r: 1.25, lite: true }, { r: 1, lite: true }], DAY = 864e5;
export class Quality {
  constructor(apply) {
    this.apply = apply; this.n = 0; this.T = []; this.bad = 0; this.wait = 0;
    try { const q = JSON.parse(localStorage.getItem(KEY)); if (q && Date.now() - q.at < DAY && STEPS[q.n]) this.n = q.n; } catch (e) { /* no storage */ }
  }
  get step() { return STEPS[this.n]; }
  ratio(d = devicePixelRatio || 1) { return Math.min(d, this.step.r); }
  pause(ms = 900) { this.wait = performance.now() + ms; this.T.length = 0; this.bad = 0; } // a level is being built: not the time to judge
  // one call per drawn frame
  tick(now) {
    const d = now - (this.last || now); this.last = now; if (now < this.wait || d <= 0) return; if (d > 250) { this.T.length = 0; return; }
    if (this.T.push(d) < 48) return; const s = this.T.sort((a, b) => a - b), med = s[24], mean = s.reduce((a, b) => a + b, 0) / 48; this.T = [];
    this.bad = med > 21 || mean > 24 ? this.bad + 1 : 0; if (this.bad < 2) return; this.bad = 0; let n = this.n + 1; while (STEPS[n] && STEPS[n].r >= (devicePixelRatio || 1) && STEPS[n].lite === this.step.lite) n++;
    if (!STEPS[n]) return; this.n = n; try { localStorage.setItem(KEY, JSON.stringify({ n, at: Date.now() })); } catch (e) { /* no storage */ } this.apply(this.step); this.pause(1500);
  }
}
