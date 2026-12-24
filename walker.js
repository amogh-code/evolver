/* The walking machine: Theo Jansen's eleven-strip leg, six of them on one crank.
   Works out where every bolt is, and how the machine rides on flat ground. Lengths are in holes (12.7 mm apart). */
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(); else root.Walker = make(); })(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const MM = 12.7, N = 48, TURN = 2 * Math.PI;
  // The parts, named after the letters Jansen published. a and l place the fixed bolt, m is the crank.
  const PARTS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l', 'm'];
  const JANSEN = { a: 38, b: 41.5, c: 39.3, d: 40.1, e: 55.8, f: 39.4, g: 36.7, h: 65.7, i: 49, j: 50, k: 61.9, l: 7.8, m: 15 };
  const scaled = (d, s) => Object.fromEntries(PARTS.map(p => [p, d[p] * s]));

  function shape(E) {
    const s = {};
    for (const p of PARTS) s[p] = p === 'l' ? E.whole(0, 6) : p === 'm' ? E.whole(2, 5) : p === 'a' ? E.whole(5, 14) : E.whole(5, 20);
    return s;
  }

  // Where two strips meet: from P with length r, from Q with length s. side picks which of the two answers.
  // gap is how many holes short the strips are when they can't meet; then they point at each other as well as they can.
  let gap = 0;
  function meet(px, py, r, qx, qy, s, side, out) {
    const dx = qx - px, dy = qy - py, d = Math.sqrt(dx * dx + dy * dy) || 1e-9;
    let a = (r * r - s * s + d * d) / (2 * d), h2 = r * r - a * a;
    if (h2 < 0) { gap += d > r + s ? d - r - s : Math.abs(r - s) - d; a = Math.max(-r, Math.min(r, a)); h2 = 0; }
    const h = Math.sqrt(h2) * side, ux = dx / d, uy = dy / d;
    out[0] = px + a * ux - h * uy; out[1] = py + a * uy + h * ux;
  }

  // Every bolt of one leg with the crank at angle t. y points down. The crank is at 0,0 and the fixed bolt B at -a, l.
  function pose(d, t, out) {
    const o = out || { P: [0, 0], B: [0, 0], C: [0, 0], D: [0, 0], E: [0, 0], F: [0, 0], G: [0, 0] };
    gap = 0;
    const { P, B, C, D, E, F, G } = o;
    P[0] = d.m * Math.cos(t); P[1] = d.m * Math.sin(t);
    B[0] = -d.a; B[1] = d.l;
    meet(B[0], B[1], d.b, P[0], P[1], d.j, -1, C); // top
    meet(B[0], B[1], d.c, P[0], P[1], d.k, 1, D);  // bottom
    meet(B[0], B[1], d.d, C[0], C[1], d.e, -1, E); // outer corner of the top triangle
    meet(E[0], E[1], d.f, D[0], D[1], d.g, 1, F);
    meet(F[0], F[1], d.h, D[0], D[1], d.i, 1, G); // the foot
    o.gap = gap;
    return o;
  }

  // One whole turn, six feet: three crank arms a third of a turn apart, each with a leg in front and a leg behind.
  function ride(d) {
    const gx = new Float64Array(N), gy = new Float64Array(N);
    let gaps = 0, low = -Infinity, p;
    for (let k = 0; k < N; k++) {
      p = pose(d, TURN * k / N, p);
      gaps += p.gap; gx[k] = p.G[0]; gy[k] = p.G[1];
      const others = Math.max(p.D[1], p.F[1], p.E[1], p.P[1]);
      low = Math.max(low, others - p.G[1]);
    }
    const r = { gaps, foot: [gx, gy], drag: 0 };
    if (gaps > 0) return r;
    let top = Infinity, deep = -Infinity, left = Infinity, right = -Infinity;
    for (let k = 0; k < N; k++) { if (gy[k] < top) top = gy[k]; if (gy[k] > deep) deep = gy[k]; if (gx[k] < left) left = gx[k]; if (gx[k] > right) right = gx[k]; }
    r.lift = deep - top; r.deep = deep; r.left = left; r.right = right;
    const X = new Float64Array(6), Y = new Float64Array(6), VX = new Float64Array(6);
    const H = new Float64Array(N), T = new Float64Array(N), V = new Float64Array(N);
    let fall = 0, slip = 0;
    for (let k = 0; k < N; k++) {
      for (let c = 0; c < 3; c++) {
        const i = (k + c * N / 3) % N, i2 = (i + 1) % N, j = (3 * N / 2 - i) % N, j2 = (j - 1 + N) % N;
        X[c] = gx[i]; Y[c] = gy[i]; VX[c] = gx[i2] - gx[i];
        X[c + 3] = -gx[j]; Y[c + 3] = gy[j]; VX[c + 3] = -(gx[j2] - gx[j]);
      }
      // it rests on the front foot and the back foot that hold its middle up highest
      let best = -Infinity, A = -1, B = -1;
      for (let a = 0; a < 6; a++) if (X[a] < 0) for (let b = 0; b < 6; b++) if (X[b] >= 0) { const f = -X[a] / (X[b] - X[a]), h = Y[a] + f * (Y[b] - Y[a]); if (h > best) { best = h; A = a; B = b; } }
      if (A < 0) { fall++; H[k] = 0; continue; }
      H[k] = best; T[k] = (Y[B] - Y[A]) / (X[B] - X[A]);
      const f = -X[A] / (X[B] - X[A]);
      V[k] = -(VX[A] * (1 - f) + VX[B] * f);
      slip += Math.abs(VX[A] - VX[B]);
    }
    let hi = -Infinity, lo = Infinity, th = -Infinity, tl = Infinity, go = 0, back = 0;
    for (let k = 0; k < N; k++) { if (H[k] > hi) hi = H[k]; if (H[k] < lo) lo = H[k]; if (T[k] > th) th = T[k]; if (T[k] < tl) tl = T[k]; go += V[k]; }
    const way = go < 0 ? -1 : 1;
    for (let k = 0; k < N; k++) back += Math.max(0, -way * V[k]);
    r.H = H; r.T = T; r.V = V; r.fall = fall; r.slip = slip; r.go = go; r.back = back;
    r.bob = hi - lo; r.tilt = th - tl; r.drag = Math.max(0, low + 1.5);
    r.stride = Math.abs(go);
    return r;
  }

  // The space one leg needs over a whole turn, bolts and all, in holes round the crank.
  function room(d) {
    let l = 0, r = 0, t = 0, b = 0, p;
    for (let k = 0; k < 16; k++) { p = pose(d, TURN * k / 16, p); for (const q of [p.B, p.C, p.D, p.E, p.F, p.G, p.P]) { l = Math.min(l, q[0]); r = Math.max(r, q[0]); t = Math.min(t, q[1]); b = Math.max(b, q[1]); } }
    return { left: l, right: r, top: t, deep: b, side: Math.max(-l, r) };
  }

  // The whole machine at one crank angle: six legs, how high the middle rides, how far it leans, which feet carry it.
  function stand(d, t) {
    const legs = [];
    for (let c = 0; c < 3; c++) for (let side = 0; side < 2; side++) {
      const a = t + c * TURN / 3, o = pose(d, side ? Math.PI - a : a);
      if (side) for (const k in o) if (k !== 'gap') o[k][0] = -o[k][0];
      legs.push({ row: c, side, o, x: o.G[0], y: o.G[1] });
    }
    let best = -Infinity, A = null, B = null;
    for (const a of legs) if (a.x < 0) for (const b of legs) if (b.x >= 0) { const f = -a.x / (b.x - a.x), h = a.y + f * (b.y - a.y); if (h > best) { best = h; A = a; B = b; } }
    if (!A) { const low = legs.reduce((p, q) => q.y > p.y ? q : p); return { legs, high: low.y, lean: 0, feet: [low, low], share: 0 }; }
    return { legs, high: best, lean: Math.atan((B.y - A.y) / (B.x - A.x)), feet: [A, B], share: -A.x / (B.x - A.x) };
  }

  // The rules: it has to fit together, stay up, lift its feet, keep its knees off the ground and never step backwards.
  function broken(d, r, lift = 4, stride = 20) {
    r = r || ride(d);
    if (r.gaps > 0) return 100 + r.gaps;
    return r.fall * 2 + r.drag + Math.max(0, lift - r.lift) + Math.max(0, stride - r.stride) + r.back;
  }
  // The one number bred for: how much the ride shakes, in millimetres. Bobbing, rocking (at the ends of the body) and feet that scrape.
  function shaking(d, r) {
    r = r || ride(d);
    if (r.gaps > 0) return 500;
    return MM * (r.bob + r.tilt * 6 + r.slip * 0.1);
  }
  return { MM, N, PARTS, JANSEN, scaled, shape, pose, room, stand, ride, broken, shaking };
});
