// Collapsible panels. A living DNA strand runs along a panel's top border; click it and it sparkles, shrinks into a tiny piece
// of strand docked at a screen edge, and the panel folds into that piece. Click the piece and both unfold again.
const items = [];
let raf = 0, last = 0, fx = null, fctx = null, sparks = [];
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const DUR = 560, CHIP_W = 52, CHIP_H = 24, HAND_H = 24;

// box: the panel; edge: where it folds to ('right' | 'left' | 'bottom'); shown(): whether the panel is meant to be on screen;
// gapR: room to leave at the right end of the top border (for a close button there)
export function foldable(box, { edge = 'right', shown = () => true, gapR = 0, label = 'panel' } = {}) {
  const h = document.createElement('button');
  h.type = 'button'; h.className = 'sfh'; h.style.display = 'none'; h.innerHTML = '<canvas></canvas>';
  document.body.appendChild(h);
  const it = { box, edge, shown, gapR, label, h, cv: h.querySelector('canvas'), collapsed: false, k: 0, anim: null, t: Math.random() * 6, hover: false, was: false, O: null, R0: null };
  h.addEventListener('click', (e) => { e.stopPropagation(); e.preventDefault(); toggle(it); });
  h.addEventListener('pointerdown', (e) => e.stopPropagation());
  h.addEventListener('pointerenter', () => (it.hover = true));
  h.addEventListener('pointerleave', () => (it.hover = false));
  setTitle(it);
  // new content while folded: the little piece sparkles so you know there is something to read
  let lastPing = 0;
  new MutationObserver(() => { const n = performance.now(); if (it.collapsed && n - lastPing > 900) { lastPing = n; sparkle(it, 14); } }).observe(box, { childList: true });
  items.push(it);
  if (!raf) raf = requestAnimationFrame(tick);
  return { get collapsed() { return it.collapsed; }, expand() { if (it.collapsed) toggle(it); }, collapse() { if (!it.collapsed) toggle(it); } };
}
// a "–" beside the box's own close button (or alone in its top right corner), kept in reach while the box scrolls; it folds the box
// away exactly as the strand does. Boxes that redraw their content get their buttons again each time.
const MINI = '<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M2.5 7h9" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
export function minimiser(box, fold, closeSel, label = 'box') {
  const put = () => {
    if (!box.firstElementChild || box.querySelector(':scope > .bxb')) return;
    const x = closeSel && box.querySelector(':scope > ' + closeSel), w = document.createElement('div'), m = document.createElement('button');
    w.className = 'bxb'; m.type = 'button'; m.className = 'mn'; m.innerHTML = MINI; m.title = `Minimise this ${label}`; m.setAttribute('aria-label', m.title);
    m.onclick = (e) => { e.stopPropagation(); fold.collapse(); };
    w.append(m); if (x) { x.title = x.title || x.getAttribute('aria-label') || 'Close'; w.append(x); }
    box.prepend(w); w.classList.toggle('scrolled', box.scrollTop > 6);
  };
  box.addEventListener('scroll', () => { const w = box.querySelector(':scope > .bxb'); if (w) w.classList.toggle('scrolled', box.scrollTop > 6); }, { passive: true });
  new MutationObserver(put).observe(box, { childList: true }); put();
}
function setTitle(it) { it.h.title = it.collapsed ? `Unfold the ${it.label}` : `Fold the ${it.label} away`; it.h.setAttribute('aria-label', it.h.title); it.h.setAttribute('aria-expanded', String(!it.collapsed)); }

function layoutTL(box, R) { // the box's untransformed top-left (its own CSS transform is a translation)
  let tx = 0, ty = 0; try { const m = new DOMMatrixReadOnly(getComputedStyle(box).transform); tx = m.m41; ty = m.m42; } catch (e) { /* none */ }
  return [R.left - tx, R.top - ty];
}
function dockOf(it, R) {
  const W = innerWidth, H = innerHeight;
  if (it.edge === 'left') return { x: 6, y: Math.min(H - CHIP_H - 6, Math.max(6, R.top - CHIP_H / 2)) };
  if (it.edge === 'bottom') return { x: Math.min(W - CHIP_W - 6, Math.max(6, R.left + R.width / 2 - CHIP_W / 2)), y: H - CHIP_H - 6 };
  return { x: W - CHIP_W - 6, y: Math.min(H - CHIP_H - 6, Math.max(6, R.top - CHIP_H / 2)) };
}
function toggle(it) {
  const now = performance.now(), box = it.box;
  if (!it.collapsed) {
    box.style.scale = ''; const R = box.getBoundingClientRect(), [lx, ly] = layoutTL(box, R), d = dockOf(it, R);
    it.R0 = { left: R.left, top: R.top, width: R.width, height: R.height }; it.D = d;
    box.style.transformOrigin = `${(d.x + CHIP_W / 2 - lx).toFixed(1)}px ${(d.y + CHIP_H / 2 - ly).toFixed(1)}px`;
    it.collapsed = true; box.classList.add('sf-collapsed');
  } else {
    it.collapsed = false; box.classList.remove('sf-collapsed'); box.style.visibility = '';
  }
  it.anim = { t0: now, from: it.k, to: it.collapsed ? 1 : 0 };
  sparkle(it, 34); setTitle(it);
}

function sparkle(it, n) {
  const r = it.h.getBoundingClientRect(); if (!r.width) return;
  for (let i = 0; i < n; i++) {
    const x = r.left + Math.random() * r.width, y = r.top + r.height / 2 + (Math.random() - 0.5) * r.height * 0.6, a = Math.random() * Math.PI * 2, v = 30 + Math.random() * 120;
    sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 20, life: 0, max: 0.45 + Math.random() * 0.5, r: 0.8 + Math.random() * 1.8, hue: Math.random() < 0.3 ? 0 : 1 });
  }
}

function tick(now) {
  raf = requestAnimationFrame(tick);
  const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
  for (const it of items) {
    const box = it.box, vis = it.shown() && box.getClientRects().length > 0;
    if (it.anim) {
      const p = Math.min(1, (now - it.anim.t0) / DUR); it.k = it.anim.from + (it.anim.to - it.anim.from) * ease(p);
      if (p >= 1) { it.anim = null; if (it.collapsed) box.style.visibility = 'hidden'; }
    }
    // the panel folds into the piece (scale about the dock point) and unfolds from it
    if (it.k > 0.001 || it.collapsed) { box.style.scale = (1 - 0.98 * it.k).toFixed(4); box.style.pointerEvents = it.k > 0.5 ? 'none' : ''; }
    else if (box.style.scale) { box.style.scale = ''; box.style.pointerEvents = ''; box.style.transformOrigin = ''; }
    if (!vis) { it.h.style.display = 'none'; it.was = false; continue; }
    if (!it.was && it.collapsed) sparkle(it, 14); // the panel came back (new content) while folded
    it.was = true;
    // geometry: along the panel's top border when open, a small piece at the dock when folded
    let R;
    if (it.k < 0.001 && !it.collapsed) { const r = box.getBoundingClientRect(); R = { left: r.left, top: r.top, width: r.width, height: r.height }; it.R0 = R; }
    else R = it.R0 || box.getBoundingClientRect();
    const d = it.collapsed || it.anim ? (it.D || dockOf(it, R)) : dockOf(it, R);
    const ex = { x: R.left + 18, y: R.top - HAND_H / 2 - 1, w: Math.max(60, R.width - 36 - it.gapR), h: HAND_H };
    const e = it.k, x = ex.x + (d.x - ex.x) * e, y = ex.y + (d.y - ex.y) * e, w = ex.w + (CHIP_W - ex.w) * e, hh = ex.h + (CHIP_H - ex.h) * e;
    const h = it.h; h.style.display = 'block';
    h.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; h.style.width = w.toFixed(1) + 'px'; h.style.height = hh.toFixed(1) + 'px';
    h.style.setProperty('--k', e.toFixed(3)); h.classList.toggle('mini', e > 0.5);
    it.t += dt * (it.hover ? 2.6 : 1.2);
    if (it.anim || (it.fr = (it.fr || 0) + 1) % 2 === 0) drawHelix(it, w, hh, e);
  }
  drawSparks(dt);
}

// a horizontal double helix: two backbones half a turn apart, base-pair rungs, beads at the backbones, faint drifting motes;
// the ends fade out. Fewer, tighter turns as it shrinks into the folded piece.
function helix(c, w, h, e, ph, glow, x0 = 0) {
  const cy = h / 2, A = h * (0.34 - 0.06 * e), lam = LAM - 34 * e, k = (2 * Math.PI) / lam;
  const yA = (x) => cy + A * Math.sin(k * x + ph), yB = (x) => cy - A * Math.sin(k * x + ph), dep = (x) => Math.cos(k * x + ph);
  // backbones split into the halves nearer and further from the viewer, each stroked once
  const front = new Path2D(), back = new Path2D(), r0 = x0 < 0 ? 4 - LAM : 4;
  for (const [fy, sgn] of [[yA, 1], [yB, -1]]) for (let x = x0; x < w; x += 1.5) { const P = sgn * dep(x + 0.75) > 0 ? front : back; P.moveTo(x, fy(x)); P.lineTo(x + 1.7, fy(x + 1.7)); }
  c.lineCap = 'round';
  c.strokeStyle = `rgba(55,125,255,${(0.55 * glow).toFixed(3)})`; c.lineWidth = 1.2; c.stroke(back);
  // base-pair rungs
  c.beginPath();
  for (let x = r0; x < w - 3; x += 7) { c.moveTo(x, yA(x)); c.lineTo(x, yB(x)); }
  c.strokeStyle = `rgba(150,225,255,${(0.32 * glow).toFixed(3)})`; c.lineWidth = 1; c.stroke();
  c.shadowColor = 'rgba(63,212,255,.9)'; c.shadowBlur = 7 * glow;
  c.strokeStyle = `rgba(120,230,255,${Math.min(1, 0.95 * glow).toFixed(3)})`; c.lineWidth = 2; c.stroke(front);
  c.shadowBlur = 0;
  // beads where the rungs meet the backbones, larger on the near side
  for (let x = r0; x < w - 3; x += 14) for (const [fy, sgn] of [[yA, 1], [yB, -1]]) {
    const d = sgn * dep(x); if (d < -0.3) continue;
    c.fillStyle = `rgba(215,247,255,${Math.min(1, (0.45 + 0.55 * d) * glow).toFixed(3)})`; c.beginPath(); c.arc(x, fy(x), 0.9 + 1.2 * Math.max(0, d), 0, Math.PI * 2); c.fill();
  }
}
// At rest the strand repeats every 56 px (8 rungs), so one turn is drawn once for each of 48 positions of its rotation and then only laid out side by side: the glow is costly to draw afresh.
const LAM = 56, TURNS = 48, tiles = new Map();
function tileOf(h, dpr, ph) {
  const n = Math.floor(ph / (2 * Math.PI) * TURNS) % TURNS, key = `${h}|${dpr}|${n}`; let cv = tiles.get(key);
  if (!cv) { if (tiles.size > 400) tiles.clear(); cv = document.createElement('canvas'); cv.width = LAM * dpr; cv.height = Math.max(1, Math.round(h * dpr)); const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); helix(c, LAM + 60, h, 0, n / TURNS * 2 * Math.PI, 1, -60); tiles.set(key, cv); }
  return cv;
}
function drawHelix(it, w, h, e) {
  const cv = it.cv, dpr = Math.min(2, devicePixelRatio || 1), W = Math.max(1, Math.round(w * dpr)), H = Math.max(1, Math.round(h * dpr));
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  const c = cv.getContext('2d'), ph = it.t * 2.2, cy = h / 2;
  if (e < 0.001 && !it.hover && Number.isInteger(LAM * dpr)) { c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, H); c.fillStyle = c.createPattern(tileOf(h, dpr, ph), 'repeat-x'); c.fillRect(0, 0, W, H); c.setTransform(dpr, 0, 0, dpr, 0, 0); }
  else { c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h); helix(c, w, h, e, ph, it.hover ? 1.3 : 1); }
  // drifting motes
  for (let i = 0; i < Math.max(3, w / 22); i++) {
    const sx = (i * 97.13 + it.t * (6 + (i % 5))) % (w + 10), yy = cy + Math.sin(i * 2.3 + it.t * 0.9) * h * 0.45, a = 0.25 + 0.35 * Math.sin(i + it.t * 3) ** 2;
    c.fillStyle = `rgba(160,230,255,${a.toFixed(3)})`; c.fillRect(sx - 5, yy, 1.3, 1.3);
  }
  // fade the ends
  c.globalCompositeOperation = 'destination-in';
  const f = Math.min(0.25, 16 / w), g = c.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(f, 'rgba(0,0,0,1)'); g.addColorStop(1 - f, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g; c.fillRect(0, 0, w, h); c.globalCompositeOperation = 'source-over';
}

function drawSparks(dt) {
  if (!sparks.length) { if (fx && fx.style.display !== 'none') { fctx.clearRect(0, 0, fx.width, fx.height); fx.style.display = 'none'; } return; }
  if (!fx) { fx = document.createElement('canvas'); fx.className = 'sffx'; document.body.appendChild(fx); fctx = fx.getContext('2d'); }
  const dpr = Math.min(2, devicePixelRatio || 1), W = Math.round(innerWidth * dpr), H = Math.round(innerHeight * dpr);
  if (fx.width !== W || fx.height !== H) { fx.width = W; fx.height = H; }
  fx.style.display = 'block'; fctx.setTransform(dpr, 0, 0, dpr, 0, 0); fctx.clearRect(0, 0, innerWidth, innerHeight);
  fctx.globalCompositeOperation = 'lighter';
  sparks = sparks.filter((s) => (s.life += dt) < s.max);
  for (const s of sparks) {
    s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= 0.93; s.vy = s.vy * 0.93 + 30 * dt;
    const a = 1 - s.life / s.max, r = s.r * (1 + 1.5 * (1 - a));
    const g = fctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, r * 3.5);
    g.addColorStop(0, s.hue ? `rgba(200,245,255,${a.toFixed(3)})` : `rgba(255,236,170,${a.toFixed(3)})`); g.addColorStop(1, 'rgba(63,212,255,0)');
    fctx.fillStyle = g; fctx.beginPath(); fctx.arc(s.x, s.y, r * 3.5, 0, Math.PI * 2); fctx.fill();
    if (s.r > 1.9) { fctx.strokeStyle = `rgba(255,255,255,${(a * 0.7).toFixed(3)})`; fctx.lineWidth = 0.8; fctx.beginPath(); fctx.moveTo(s.x - r * 2.4, s.y); fctx.lineTo(s.x + r * 2.4, s.y); fctx.moveTo(s.x, s.y - r * 2.4); fctx.lineTo(s.x, s.y + r * 2.4); fctx.stroke(); }
  }
  fctx.globalCompositeOperation = 'source-over';
}
