// Nucleosome lens (level 3): hovering a gene opens a small round lens showing the DNA at its real packing — beads on a string.
// Each bead is a nucleosome: 147 bp wrapped ~1.65 turns round a core of eight histones (H2A, H2B, H3, H4, two of each), with
// the linker histone H1 where the DNA enters and leaves, and ~45 bp of linker DNA to the next one (~190–200 bp repeat).
export class NucLens {
  constructor() {
    const el = this.el = document.createElement('div'); el.className = 'nlens'; el.style.display = 'none';
    el.innerHTML = '<canvas width="168" height="168"></canvas><div class="ncap"></div>';
    document.body.appendChild(el);
    this.cv = el.querySelector('canvas'); this.cap = el.querySelector('.ncap'); this.t = 0; this.on = false; this.raf = 0; this.last = 0;
    this.px = innerWidth / 2; this.py = innerHeight / 2; addEventListener('pointermove', (e) => { this.px = e.clientX; this.py = e.clientY; }, { passive: true, capture: true });
    const dpr = Math.min(2, devicePixelRatio || 1); this.cv.width = this.cv.height = 168 * dpr; this.cv.style.width = this.cv.style.height = '168px'; this.dpr = dpr;
  }
  show(bp, label) {
    const n = Math.max(1, Math.round(bp / 197));
    this.cap.innerHTML = `<b>≈ ${n.toLocaleString()} nucleosome${n > 1 ? 's' : ''}</b><span>${label ? label + ' · ' : ''}DNA wound round histones, one bead every ~200 bp</span>`;
    if (!this.on) { this.on = true; this.el.style.display = 'block'; this.last = 0; this.raf = requestAnimationFrame((t) => this.frame(t)); }
  }
  hide() { if (!this.on) return; this.on = false; this.el.style.display = 'none'; cancelAnimationFrame(this.raf); }
  // keep it beside the pointer (left of it, or right when near the left edge), clear of the tooltip
  place(x, y, tipW) {
    const W = 176, H = 230; let lx = x - W - 18, ly = y - H * 0.55;
    if (lx < 8) lx = x + 16 + (tipW || 220) + 12;
    if (lx + W > innerWidth - 8) lx = Math.max(8, x - W - 18);
    ly = Math.min(innerHeight - H - 8, Math.max(8, ly));
    this.el.style.transform = `translate(${lx.toFixed(0)}px,${ly.toFixed(0)}px)`;
  }
  frame(now) {
    if (!this.on) return;
    this.raf = requestAnimationFrame((t) => this.frame(t));
    const dt = this.last ? Math.min(0.05, (now - this.last) / 1000) : 0; this.last = now; this.t += dt;
    const tip = document.getElementById('tip'); this.place(this.px, this.py, tip ? tip.offsetWidth : 220);
    const c = this.cv.getContext('2d'), d = this.dpr, S = 168, cx = S / 2, cy = S / 2, R = 80;
    c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, S, S);
    c.save(); c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.fillStyle = '#061a38'; c.fill(); c.clip();
    // the string drifts slowly through the lens: three beads, linker DNA between them
    const sp = 66, off = (this.t * 9) % sp, beads = [];
    for (let i = -1; i <= 3; i++) beads.push({ x: 20 + i * sp - off + 18, y: cy + Math.sin(i * 1.7 + this.t * 0.6) * 9 });
    // linker DNA (a gently twisting double line) from bead to bead, leaving each core at its rim
    const rr = 17;
    for (let i = 0; i < beads.length - 1; i++) {
      const a = beads[i], b = beads[i + 1], ax = a.x + rr * 0.55, ay = a.y + rr * 0.85, bx = b.x - rr * 0.55, by = b.y - rr * 0.85;
      for (const k of [0, 1]) {
        c.beginPath();
        for (let u = 0; u <= 1.0001; u += 0.05) { const x = ax + (bx - ax) * u, y = ay + (by - ay) * u + Math.sin(u * Math.PI) * 10 + Math.sin(u * 12 + this.t * 2 + k * Math.PI) * 1.6; u ? c.lineTo(x, y) : c.moveTo(x, y); }
        c.strokeStyle = k ? 'rgba(70,140,255,.75)' : 'rgba(130,220,255,.95)'; c.lineWidth = k ? 1.6 : 2.2; c.stroke();
      }
    }
    for (const bd of beads) this.bead(c, bd.x, bd.y, rr);
    c.restore();
    c.beginPath(); c.arc(cx, cy, R - 0.5, 0, Math.PI * 2); c.strokeStyle = 'rgba(127,208,255,.85)'; c.lineWidth = 1.5; c.stroke();
    c.font = '600 10px ui-monospace, Menlo, monospace'; c.fillStyle = 'rgba(200,232,255,.75)'; c.textAlign = 'center'; c.fillText('~600 bp in view', cx, S - 22);
  }
  // one nucleosome: a squat core of eight histones (two layers of four, tinted by type), DNA wrapped ~1.65 turns over it, H1 on top
  bead(c, x, y, r) {
    const back = (k) => { c.beginPath(); c.ellipse(x + (k ? 2.5 : -2.5), y, r * 1.2, r * 0.95, k ? -0.35 : 0.35, Math.PI, Math.PI * 2); c.strokeStyle = 'rgba(70,140,255,.7)'; c.lineWidth = 2.6; c.stroke(); };
    back(0); back(1);
    const cols = ['#f2a65a', '#e8c46a', '#e58a6e', '#d9a0c8'];
    for (let q = 0; q < 4; q++) { c.beginPath(); c.moveTo(x, y); c.arc(x, y, r, q * Math.PI / 2 + this.t * 0.2, (q + 1) * Math.PI / 2 + this.t * 0.2); c.closePath(); c.fillStyle = cols[q]; c.fill(); }
    c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.strokeStyle = 'rgba(255,220,170,.8)'; c.lineWidth = 0.8; c.stroke();
    c.beginPath(); c.arc(x, y, r * 0.42, 0, Math.PI * 2); c.fillStyle = 'rgba(120,60,20,.35)'; c.fill();
    const front = (k) => { c.beginPath(); c.ellipse(x + (k ? 2.5 : -2.5), y, r * 1.2, r * 0.95, k ? -0.35 : 0.35, 0, Math.PI); c.strokeStyle = 'rgba(140,225,255,.98)'; c.lineWidth = 2.8; c.stroke(); };
    front(0); front(1);
    c.beginPath(); c.arc(x, y - r * 1.02, 3.4, 0, Math.PI * 2); c.fillStyle = '#ffd27f'; c.fill();
  }
}
