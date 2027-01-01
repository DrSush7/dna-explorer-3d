// Keeps the picture moving on a slow graphics chip: the time between frames is watched, and where it stays long the page gives up the least
// visible things first: the blur behind the panels, then some sharpness. A step is kept only if it makes the frames come faster; if not,
// something else holds the computer up, the step is taken back and the picture stays as it was. What helped is remembered for a day.
const KEY = 'gse.quality.2', STEPS = [{ r: 1.75, lite: false }, { r: 1.75, lite: true }, { r: 1.25, lite: true }, { r: 1, lite: true }], DAY = 864e5, N = 48;
export class Quality {
  constructor(apply) {
    this.apply = apply; this.n = 0; this.T = []; this.bad = 0; this.wait = 0; this.on = true; this.trial = null;
    try { const q = JSON.parse(localStorage.getItem(KEY)); if (q && Date.now() - q.at < DAY && STEPS[q.n]) this.n = q.n; } catch (e) { /* no storage */ }
  }
  get step() { return STEPS[this.n]; }
  ratio(d = devicePixelRatio || 1) { return Math.min(d, this.step.r); }
  pause(ms = 900) { this.wait = performance.now() + ms; this.T.length = 0; } // a level is being built: not the time to judge
  next() { let n = this.n + 1; const same = (q) => q && q.lite === this.step.lite && Math.min(q.r, devicePixelRatio || 1) >= this.ratio(); while (same(STEPS[n])) n++; return STEPS[n] ? n : -1; }
  set(n) { this.n = n; this.apply(this.step); this.pause(1500); }
  // one call per drawn frame; level: times are compared only within one level
  tick(now, level) {
    const d = now - (this.last || now); this.last = now; if (!this.on || now < this.wait || d <= 0) return;
    if (d > 150 || !document.hasFocus()) { this.T.length = 0; return; } // in the background, or the browser holds the page back
    if (level !== this.lv) { this.lv = level; this.T.length = 0; this.bad = 0; if (this.trial) { const b = this.trial.from; this.trial = null; this.set(b); } return; }
    if (this.T.push(d) < N) return; const mean = this.T.reduce((a, b) => a + b, 0) / N; this.T = [];
    if (this.trial) { // did the last step help?
      const { from, mean: was } = this.trial; this.trial = null;
      if (mean > was * 0.88) { this.fails = (this.fails || 0) + 1; if (this.fails > 1) this.on = false; this.set(from); this.pause(20000); return; }
      try { localStorage.setItem(KEY, JSON.stringify({ n: this.n, at: Date.now() })); } catch (e) { /* no storage */ }
    }
    this.bad = mean > 22 ? this.bad + 1 : 0; if (this.bad < 2) return; this.bad = 0; const n = this.next(); if (n < 0) { this.on = false; return; }
    this.trial = { from: this.n, mean }; this.set(n);
  }
}
