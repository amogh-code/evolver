/* Draws the walking machine: six legs on one crank, a cup of tea on top. Needs kit.js and walker.js. */
(function () {
  'use strict';
  const W = window.Walker, K = window.Kit, P = W.PARTS;
  const LINKS = [['b', 'B', 'C'], ['d', 'B', 'E'], ['e', 'C', 'E'], ['j', 'P', 'C'], ['k', 'P', 'D'], ['c', 'B', 'D'], ['f', 'E', 'F'], ['g', 'D', 'F'], ['h', 'F', 'G'], ['i', 'D', 'G']];

  function Machine() {
    let need = null, fit = null, design = null, goal = null, vel = {}, from = {}, turn = 0, x = 0, old = null, high = null, lean = 0, up = 8;
    const tea = { tilt: 0, v: 0, drops: [], full: 1 };
    const me = {
      get turn() { return turn; }, get x() { return x; }, get design() { return goal; }, tea,
      /** a new design: the strips spring to their new lengths */
      set(d, colours, now) {
        goal = d; from = colours || {}; need = W.room(d);
        if (!design || now || K.calm.matches) { design = Object.assign({}, d); vel = {}; high = null; old = null; }
      },
      /** turn the crank by da, over dt seconds */
      step(da, dt) {
        if (!goal) return false;
        let moving = false;
        for (const p of P) {
          let v = vel[p] || 0; const gap = goal[p] - design[p];
          if (Math.abs(gap) + Math.abs(v) > 0.002) {
            moving = true;
            for (let i = 0; i < 4; i++) { v += ((goal[p] - design[p]) * 150 - v * 13) * dt / 4; design[p] = Math.max(0, design[p] + v * dt / 4); }
          } else { design[p] = goal[p]; v = 0; }
          vel[p] = v;
        }
        turn += da;
        const s = W.stand(design, turn);
        if (old && da) {
          // the feet on the ground stay put, so the body moves
          const go = i => { const f = s.legs[s.legs.indexOf(s.feet[i])], was = old.legs[s.legs.indexOf(s.feet[i])]; return f.x - was.x; };
          const d = -(go(0) * (1 - s.share) + go(1) * s.share);
          if (Math.abs(d) < 6) x += d;
        }
        old = s;
        const was = high, lw = lean, soft = Math.min(1, dt * 30);
        high = high === null ? s.high : high + (s.high - high) * soft;
        lean += (Math.max(-0.35, Math.min(0.35, s.lean)) - lean) * soft;
        // the tea: a weight on a spring, shaken by the body
        if (was !== null && dt > 0) {
          const kick = (high - was) * 0.9 + (lean - lw) * 14;
          tea.v += kick; tea.v += (-tea.tilt * 90 - tea.v * 3.2) * dt; tea.tilt += tea.v * dt;
          tea.tilt = Math.max(-0.7, Math.min(0.7, tea.tilt));
          if (Math.abs(tea.tilt) > 0.26 && tea.full > 0.12 && tea.drops.length < 40) { tea.full = Math.max(0.1, tea.full - 0.012); tea.drops.push({ x: Math.sign(tea.tilt) * 1.25, y: -1.7, vx: Math.sign(tea.tilt) * (2 + Math.random() * 3), vy: -5 - Math.random() * 4 }); }
          else if (Math.abs(tea.tilt) < 0.08 && tea.full < 1) tea.full = Math.min(1, tea.full + dt * 0.12);
          for (const q of tea.drops) { q.vy += 45 * dt; q.x += q.vx * dt; q.y += q.vy * dt; }
          tea.drops = tea.drops.filter(q => q.y < 40);
          if (Math.abs(tea.tilt) + Math.abs(tea.v) > 0.01 || tea.drops.length) moving = true;
        }
        return moving;
      },
      /** how many pixels a hole can be, so all of it fits in w by h; eases when the design changes */
      scale(w, h, most, dt) {
        const u = Math.min(most, w / (2 * need.side + 5), h / (need.deep + Math.max(5, -need.top + 1.5) + 7));
        fit = fit === null || K.calm.matches ? u : fit + (u - fit) * Math.min(1, dt * 5);
        return Math.abs(fit - u) < 0.02 ? fit = u : fit;
      },
      /** draws standing on ground at gy, middle at cx, u pixels a hole. handle: wheel size in holes, or 0 */
      draw(c, cx, gy, u, dpr, handle = 5.2) {
        if (!old) return null;
        const s = old, o = { dpr };
        let topY = 0; for (const l of s.legs) topY = Math.min(topY, l.o.C[1], l.o.E[1]);
        up += (Math.max(5, -topY + 1.5) - up) * 0.2; 
        const a = design.a, l = design.l;
        c.save(); c.translate(cx, gy - high * u - 0.42 * u + 0.1 * u); c.rotate(-lean);
        const dx = 1.15 * u, dy = -0.62 * u;
        const q = (p, row) => [p[0] * u + row * dx, p[1] * u + row * dy];
        const top = -(up + 1.2);
        const frame = row => {
          const far = row * 0.17, f = { dpr, far };
          const L = q([-a, l], row), R = q([a, l], row), O = q([0, 0], row), T = q([0, top], row);
          K.strip(c, L[0], L[1], R[0], R[1], u, 'tin', f);
          K.strip(c, L[0], L[1], T[0], T[1], u, 'tin', f); K.strip(c, R[0], R[1], T[0], T[1], u, 'tin', f);
          K.strip(c, O[0], O[1], T[0], T[1], u, 'tin', f);
          for (const p of [L, R, T]) K.bolt(c, p[0], p[1], u, { dpr, far });
        };
        frame(3);
        for (let row = 2; row >= 0; row--) {
          const far = row * 0.17, f = { dpr, far };
          for (const leg of s.legs) if (leg.row === row) {
            const g = leg.o;
            for (const [name, A, B] of LINKS) {
              const p = q(g[A], row + 0.5), r = q(g[B], row + 0.5), n = Math.max(1, Math.round(design[name]));
              const short = Math.hypot(g[A][0] - g[B][0], g[A][1] - g[B][1]) - design[name];
              const colour = from[name] === 'new' ? 'red' : from[name] === 'dad' ? 'tin' : 'gold';
              if (Math.abs(short) > 0.35) { // it does not reach: the strip hangs free of its bolt
                K.strip(c, p[0], p[1], r[0], r[1], u, 'red', { dpr, far, holes: n, fixed: true });
              } else K.strip(c, p[0], p[1], r[0], r[1], u, colour, { dpr, far, holes: n });
            }
            for (const j of ['C', 'D', 'E', 'F']) { const p = q(g[j], row + 0.5); K.bolt(c, p[0], p[1], u, f); }
            const G = q(g.G, row + 0.5); // a rubber foot
            c.beginPath(); c.arc(G[0], G[1], 0.44 * u, 0, 7); c.fillStyle = K.mix('#1A1F33', '#1D3C86', far); c.fill();
            c.beginPath(); c.arc(G[0] - 0.1 * u, G[1] - 0.12 * u, 0.14 * u, 0, 7); c.fillStyle = 'rgba(255,255,255,.35)'; c.fill();
          }
          for (const side of [-1, 1]) { const p = q([side * a, l], row + 0.5); K.bolt(c, p[0], p[1], u, f); }
          const pin = q([design.m * Math.cos(turn + row * 2 * Math.PI / 3), design.m * Math.sin(turn + row * 2 * Math.PI / 3)], row + 0.5), O = q([0, 0], row + 0.5);
          K.strip(c, O[0], O[1], pin[0], pin[1], u, 'blue', f); K.bolt(c, pin[0], pin[1], u, f);
        }
        frame(0);
        // tray, cup and tea
        const t = q([0, top], 1.5);
        c.save(); c.translate(t[0], t[1]);
        for (let i = 3; i >= 0; i--) K.strip(c, -4 * u + (i - 1.5) * dx, (i - 1.5) * dy - 0.1 * u, 4 * u + (i - 1.5) * dx, (i - 1.5) * dy - 0.1 * u, u, i ? 'blue' : 'blue', { dpr, holes: 8 });
        cup(c, u, tea); c.restore();
        const hub = q([0, 0], -0.4), ha = turn;
        let grip = null;
        if (handle) {
          K.wheel(c, hub[0], hub[1], handle * u, ha, u, o);
          const hx = hub[0] + Math.cos(ha) * handle * 0.88 * u, hy = hub[1] + Math.sin(ha) * handle * 0.88 * u;
          c.beginPath(); c.arc(hx + 0.08 * u, hy + 0.2 * u, 1.02 * u, 0, 7); c.fillStyle = 'rgba(8,18,56,.45)'; c.fill();
          const g = c.createRadialGradient(hx - 0.35 * u, hy - 0.4 * u, 0.1 * u, hx, hy, 1.05 * u);
          g.addColorStop(0, '#FFFFFF'); g.addColorStop(0.5, '#F3E3B8'); g.addColorStop(1, '#C08F35');
          c.beginPath(); c.arc(hx, hy, u, 0, 7); c.fillStyle = g; c.fill();
          grip = { x: hx, y: hy };
        }
        K.bolt(c, hub[0], hub[1], u, { dpr, size: 0.5 });
        const m = c.getTransform();
        c.restore();
        const at = p => ({ x: (m.a * p.x + m.c * p.y + m.e) / dpr, y: (m.b * p.x + m.d * p.y + m.f) / dpr });
        return { hub: at({ x: hub[0], y: hub[1] }), grip: grip && at(grip) };
      }
    };
    return me;
  }

  function cup(c, u, tea) {
    c.save(); c.translate(0, -0.45 * u);
    for (const q of tea.drops) { c.beginPath(); c.ellipse(q.x * u, q.y * u, 0.16 * u, 0.24 * u, 0, 0, 7); c.fillStyle = '#C46A1E'; c.fill(); }
    c.lineWidth = 0.34 * u; c.strokeStyle = '#F7FAFB'; c.beginPath(); c.arc(1.5 * u, -1.05 * u, 0.6 * u, -1.6, 1.6); c.stroke(); // handle
    c.beginPath(); c.ellipse(0, 0, 1.9 * u, 0.36 * u, 0, 0, 7); c.fillStyle = '#DCE5E8'; c.fill(); // saucer
    c.beginPath(); c.moveTo(-1.5 * u, -2 * u); c.bezierCurveTo(-1.45 * u, -0.5 * u, -1 * u, -0.05 * u, -0.7 * u, 0); c.lineTo(0.7 * u, 0); c.bezierCurveTo(u, -0.05 * u, 1.45 * u, -0.5 * u, 1.5 * u, -2 * u); c.closePath();
    const g = c.createLinearGradient(-1.5 * u, 0, 1.5 * u, 0); g.addColorStop(0, '#FFFFFF'); g.addColorStop(0.6, '#EFF4F5'); g.addColorStop(1, '#B9C7CE'); c.fillStyle = g; c.fill();
    c.save(); c.beginPath(); c.ellipse(0, -2 * u, 1.5 * u, 0.42 * u, 0, 0, 7); c.fillStyle = '#C9D5DA'; c.fill(); c.clip();
    c.translate(0, -2 * u + (1 - tea.full) * 0.5 * u); c.rotate(tea.tilt * 0.55); c.beginPath(); c.ellipse(0, 0.08 * u, 1.45 * u, 0.36 * u, 0, 0, 7); c.fillStyle = '#A9501A'; c.fill();
    c.beginPath(); c.ellipse(-0.4 * u, 0, 0.5 * u, 0.1 * u, 0, 0, 7); c.fillStyle = 'rgba(255,220,160,.5)'; c.fill(); c.restore();
    c.restore();
  }

  /** the shelf it walks on: a long plate that slides by, seen a little from above */
  function ground(c, w, h, gy, u, x, dpr) {
    const back = gy - 2.05 * u, lip = 1.3 * u;
    c.fillStyle = '#122A6B'; c.fillRect(0, gy, w, h - gy);
    let g = c.createLinearGradient(0, back, 0, gy); g.addColorStop(0, '#9FB1BB'); g.addColorStop(1, '#D9E3E6');
    c.fillStyle = g; c.fillRect(0, back, w, gy - back + 1);
    const s = ((w / 2 - x * u) % (4 * u) + 4 * u) % (4 * u);
    c.fillStyle = 'rgba(18,42,107,.5)';
    for (let q = s - 8 * u; q < w + 4 * u; q += 4 * u) for (const [r, d] of [[0.3, 0.24], [0.72, 0.2]]) { c.beginPath(); c.ellipse(q + 3.8 * u * r, gy - 2.05 * u * r, d * u * 1.5, d * u * 0.62, 0, 0, 7); c.fill(); }
    g = c.createLinearGradient(0, gy, 0, gy + lip); g.addColorStop(0, '#FFFFFF'); g.addColorStop(0.14, '#C4D0D5'); g.addColorStop(1, '#8496A0');
    c.fillStyle = g; c.fillRect(0, gy, w, lip);
    c.fillStyle = '#122A6B';
    for (let q = s - 4 * u; q < w + u; q += 2 * u) { c.beginPath(); c.arc(q, gy + 0.66 * u, 0.24 * u, 0, 7); c.fill(); }
  }
  window.Machine = Machine; window.Machine.ground = ground; window.Machine.LINKS = LINKS;
})();
