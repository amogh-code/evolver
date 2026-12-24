/* The sums behind the other three benches: the slide, the planks and the pattern machine. No drawing in here. */
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(); else root.Benches = make(); })(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // ───────── the slide ─────────
  // A ball slides without friction down strips bolted end to end. 2 metres across, 1 metre down.
  const G = 9.81, WIDE = 2, DROP = 1, JOINTS = 8;
  // The bolts sit closer together near the top, where the slide is steepest.
  const SX = Array.from({ length: JOINTS + 2 }, (_, i) => WIDE * Math.pow(i / (JOINTS + 1), 1.7));
  // On a straight strip the average speed is halfway between the speeds at its ends, so the time is exact.
  function slideTime(depths, stamps) {
    let t = 0, v = 0; if (stamps) stamps.push(0);
    for (let i = 1; i < SX.length; i++) {
      const y0 = i === 1 ? 0 : depths[i - 2], y1 = i === SX.length - 1 ? DROP : depths[i - 1];
      if (y1 < -1e-12) return null; // higher than the start: the ball never gets over
      const w = Math.sqrt(2 * G * Math.max(0, y1)), L = Math.sqrt((SX[i] - SX[i - 1]) ** 2 + (y1 - y0) ** 2);
      if (v + w < 1e-9) return null;
      t += 2 * L / (v + w); v = w; if (stamps) stamps.push(t);
    }
    return t;
  }
  const slideShape = () => ({ y: Array.from({ length: JOINTS }, () => [0, 1.7]) });
  // The perfect curve is a cycloid (Johann Bernoulli, 1696). Nothing can beat it.
  const cycloid = (() => {
    const f = q => (q - Math.sin(q)) / (1 - Math.cos(q)) - WIDE / DROP;
    let a = 0.1, b = 2 * Math.PI - 0.01;
    for (let i = 0; i < 80; i++) { const m = (a + b) / 2; if (f(m) < 0) a = m; else b = m; }
    const r = DROP / (1 - Math.cos(a));
    return { end: a, r, time: a * Math.sqrt(r / G), at: s => { const q = a * s; return [r * (q - Math.sin(q)), r * (1 - Math.cos(q))]; } };
  })();

  // ───────── the planks ─────────
  // Takes the pieces in the given order and cuts each from the first plank it still fits in.
  function cut(order, stock, saw) {
    const planks = [];
    for (const len of order) {
      let p = planks.find(q => q.used + len <= stock);
      if (!p) planks.push(p = { used: 0, cuts: [] });
      p.cuts.push(len); p.used += len + saw;
    }
    return planks;
  }
  // Fewer planks is better. With the same number, fuller ones are, because they are nearly one fewer.
  function plankScore(order, stock, saw) {
    const used = []; let full = 0;
    for (const len of order) { let i = 0; while (i < used.length && used[i] + len > stock) i++; if (i === used.length) used.push(0); used[i] += len + saw; }
    for (const u of used) full += (u / (stock + saw)) ** 2;
    return used.length + 1 - full / used.length;
  }
  // No plan can use fewer than this (Martello and Toth's bound): big pieces can't share, small ones only fill what is left.
  function fewest(pieces, stock, saw) {
    const C = stock + saw, w = pieces.map(p => p + saw); let best = Math.ceil(w.reduce((a, b) => a + b, 0) / C - 1e-9);
    for (const k of new Set([0, ...w.filter(v => v <= C / 2)])) {
      const big = w.filter(v => v > C - k), mid = w.filter(v => v > C / 2 && v <= C - k), small = w.filter(v => v <= C / 2 && v >= k);
      const spare = mid.length * C - mid.reduce((a, b) => a + b, 0), over = small.reduce((a, b) => a + b, 0) - spare;
      best = Math.max(best, big.length + mid.length + Math.max(0, Math.ceil(over / C - 1e-9)));
    }
    return best;
  }

  // ───────── the pattern machine ─────────
  // Two turning wheels push two arms joined at a pen, over a turning table of paper. The number of teeth sets the speeds.
  const INKS = ['#1B3B8B', '#CB2430', '#0E7C66', '#8A3FA0', '#D9771A', '#14171F'];
  const TEETH = [12, 16, 18, 20, 24, 28, 30, 32, 36, 40, 48, 60, 72];
  const patternShape = E => ({
    left: E.oneOf(TEETH), right: E.oneOf(TEETH), table: E.oneOf([24, 28, 32, 36, 40, 44, 48, 60, 72, 80, 96]),
    pinL: [0.15, 1.1], pinR: [0.15, 1.1], armL: [2.2, 4.2], armR: [2.2, 4.2], reach: [0, 1.6], apart: [1.6, 3.4], start: [0, 1], away: [1.2, 2.8],
    ink: INKS
  });
  const gcd = (a, b) => b ? gcd(b, a % b) : a;
  function pattern(d, points) {
    // speeds are in turns of the main shaft; the line closes when all three wheels are back where they began
    const wl = 24 / d.left, wr = 24 / d.right, wt = 4 / d.table;
    const len = Math.min(240, turnsToClose(d)), n = points || Math.max(900, Math.min(16000, Math.round(len * 90)));
    const out = new Float32Array(n * 2); let far = 0;
    for (let i = 0; i < n; i++) {
      const t = 2 * Math.PI * len * i / (n - 1);
      const lx = -d.apart / 2 + d.pinL * Math.cos(wl * t), ly = d.pinL * Math.sin(wl * t);
      const rx = d.apart / 2 + d.pinR * Math.cos(wr * t + d.start * 6.283185), ry = d.pinR * Math.sin(wr * t + d.start * 6.283185);
      const dx = rx - lx, dy = ry - ly, q = Math.sqrt(dx * dx + dy * dy) || 1e-6;
      let a = (d.armL * d.armL - d.armR * d.armR + q * q) / (2 * q); a = Math.max(-d.armL, Math.min(d.armL, a));
      const h = Math.sqrt(d.armL * d.armL - a * a), ex = lx + (a * dx - h * dy) / q, ey = ly + (a * dy + h * dx) / q;
      const k = 1 + d.reach / d.armL, px = lx + (ex - lx) * k, py = ly + (ey - ly) * k - d.away - 1.4;
      const c = Math.cos(wt * t), s = Math.sin(wt * t);
      out[2 * i] = px * c - py * s; out[2 * i + 1] = px * s + py * c;
      far = Math.max(far, Math.hypot(px, py));
    }
    for (let i = 0; i < out.length; i++) out[i] /= far || 1;
    return out;
  }
  // turns of the shaft after which all three wheels are back where they began
  function turnsToClose(d) {
    // speeds are 24/left, 24/right and 4/table; find the smallest T with all three whole
    const top = [24, 24, 4], low = [d.left, d.right, d.table];
    let T = 1;
    for (let i = 0; i < 3; i++) { const g = gcd(top[i], low[i]), need = low[i] / g; T = T / gcd(T, need) * need; }
    return T;
  }
  return { SX, WIDE, DROP, JOINTS, slideTime, slideShape, cycloid, cut, plankScore, fewest, INKS, patternShape, pattern, turnsToClose };
});
