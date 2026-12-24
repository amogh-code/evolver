/* Drawing with a metal construction kit: strips with holes, bolts, plates, and letters built from strips. */
(function () {
  'use strict';
  const INK = {
    gold: ['#F6CF6A', '#E2A32B', '#8A5A0E'], red: ['#F0605C', '#CB2430', '#74101B'],
    tin: ['#FFFFFF', '#D3DCE0', '#7F8E98'], blue: ['#5C86D6', '#2350A8', '#11296A'], gap: ['#FFFFFF', '#FFFFFF', '#FFFFFF']
  };
  const mix = (a, b, t) => { const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), x = p(a), y = p(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  let plain = false; // slow devices skip the thickness of the strips
  // Every strip is drawn once per size and colour, then stamped.
  const store = new Map();
  function sprite(key, w, h, draw) {
    let s = store.get(key);
    if (!s) {
      if (store.size > 900) store.clear();
      const W = Math.ceil(w), H = Math.ceil(h);
      if (window.OffscreenCanvas && OffscreenCanvas.prototype.transferToImageBitmap) { const o = new OffscreenCanvas(W, H); draw(o.getContext('2d')); s = o.transferToImageBitmap(); } // a still picture stamps faster than a live canvas
      else { s = document.createElement('canvas'); s.width = W; s.height = H; draw(s.getContext('2d')); }
      store.set(key, s);
    }
    return s;
  }
  function pill(c, x, y, w, h) { c.beginPath(); c.roundRect(x, y, w, h, h / 2); }

  function stripFace(n, u, colour, far, part) {
    const w = (n + 0.92) * u, h = 0.84 * u;
    return sprite(`s${n}|${u.toFixed(2)}|${colour}|${far}|${part}`, w + 2, h + 2, c => {
      const [hi, mid, lo] = INK[colour].map(v => far ? mix(v, '#1D3C86', far) : v);
      c.translate(1, 1);
      pill(c, 0, 0, w, h);
      if (part === 'side') { c.fillStyle = lo; c.fill(); }
      else {
        const g = c.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, hi); g.addColorStop(0.2, mid); g.addColorStop(0.8, mid); g.addColorStop(1, mix(mid, lo, 0.45));
        c.fillStyle = g; c.fill();
        c.lineWidth = Math.max(0.6, u * 0.035); c.strokeStyle = lo; c.globalAlpha = 0.55; c.stroke(); c.globalAlpha = 1;
      }
      const r = 0.2 * u;
      for (let k = 0; k <= n; k++) {
        const x = 0.46 * u + k * u, y = h / 2;
        c.globalCompositeOperation = 'destination-out'; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
        c.globalCompositeOperation = 'source-over';
        if (part !== 'side' && u > 7) { c.beginPath(); c.arc(x, y, r + u * 0.02, 0.5, 2.8); c.strokeStyle = hi; c.lineWidth = u * 0.05; c.globalAlpha = 0.8; c.stroke(); c.globalAlpha = 1; }
      }
    });
  }

  /** A strip from bolt to bolt. holes is how many gaps long it is; by default the nearest whole number. */
  function strip(c, x1, y1, x2, y2, u, colour, o = {}) {
    const len = Math.hypot(x2 - x1, y2 - y1), n = o.holes || Math.max(1, Math.round(len / u)), a = Math.atan2(y2 - y1, x2 - x1), k = o.dpr || 1;
    const flip = Math.cos(a) < 0; // keep the shine on top
    const stretch = o.fixed ? 1 : len / (n * u), su = Math.max(4, Math.ceil(u * k / 2) * 2), z = u / su; // a few sizes, stamped a little smaller
    for (const part of plain || o.far > 0.2 ? ['face'] : ['side', 'face']) {
      const img = stripFace(n, su, colour, o.far || 0, part);
      c.save();
      if (part === 'side') c.translate(u * 0.07, u * 0.13);
      if (flip) { c.translate(x2, y2); c.rotate(a + Math.PI); if (o.fixed) c.translate(len - n * u, 0); } else { c.translate(x1, y1); c.rotate(a); }
      c.scale(stretch * z, z);
      c.drawImage(img, -0.46 * su - 1, -0.42 * su - 1);
      c.restore();
    }
  }

  function bolt(c, x, y, u, o = {}) {
    const k = o.dpr || 1, r = (o.size || 0.34) * u, s = Math.ceil(r * k * 2.6 / 4) * 4, d = r * 2.6;
    const img = sprite(`b${s}|${o.far || 0}|${o.nut ? 1 : 0}`, s, s, g => {
      const [hi, mid, lo] = INK.gold.map(v => mix(mix(v, '#FFFFFF', 0.12), '#1D3C86', o.far || 0)), R = s / 2.6;
      g.translate(s / 2, s / 2);
      g.beginPath(); g.arc(R * 0.1, R * 0.18, R, 0, 7); g.fillStyle = 'rgba(8,18,56,.5)'; g.fill();
      const q = g.createRadialGradient(-R * 0.35, -R * 0.4, R * 0.1, 0, 0, R * 1.05);
      q.addColorStop(0, hi); q.addColorStop(0.55, mid); q.addColorStop(1, lo);
      g.beginPath(); g.arc(0, 0, R, 0, 7); g.fillStyle = q; g.fill();
      if (!o.nut) { g.rotate(-0.6); g.fillStyle = mix(lo, '#000000', 0.25); g.fillRect(-R * 0.72, -R * 0.13, R * 1.44, R * 0.26); }
    });
    c.save(); c.translate(x, y); if (o.turn) c.rotate(o.turn); c.drawImage(img, -d / 2, -d / 2, d, d); c.restore();
  }

  function wheel(c, x, y, R, turn, u, o = {}) {
    const k = o.dpr || 1, s = Math.ceil(R * 2.3 * k / 16) * 16, d = R * 2.3, colour = o.colour || 'red';
    const img = sprite(`w${s}|${colour}|${o.far || 0}`, s, s, g => {
      const [hi, mid, lo] = INK[colour].map(v => mix(v, '#1D3C86', o.far || 0)), r = s / 2.3;
      g.translate(s / 2, s / 2); g.lineCap = 'round';
      for (const [dx, col] of [[0.035, lo], [0, null]]) {
        g.save(); g.translate(dx * r, dx * r * 1.6);
        g.strokeStyle = col || mid;
        g.lineWidth = r * 0.17; g.beginPath(); g.arc(0, 0, r * 0.88, 0, 7); g.stroke();
        for (let i = 0; i < 6; i++) { g.save(); g.rotate(i * Math.PI / 3); g.lineWidth = r * 0.12; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -r * 0.84); g.stroke(); g.restore(); }
        g.beginPath(); g.arc(0, 0, r * 0.24, 0, 7); g.fillStyle = col || mid; g.fill();
        g.restore();
      }
      g.strokeStyle = hi; g.lineWidth = r * 0.035; g.globalAlpha = 0.85;
      g.beginPath(); g.arc(0, 0, r * 0.93, 3.4, 5.2); g.stroke();
      g.globalAlpha = 0.5; g.beginPath(); g.arc(0, 0, r * 0.81, 0.3, 2); g.stroke();
    });
    c.save(); c.translate(x, y); c.rotate(turn); c.drawImage(img, -d / 2, -d / 2, d, d); c.restore();
  }

  // ───────── letters built from strips, on a grid two wide and four high ─────────
  const L = {
    A: [[0, 4, 1, 0], [1, 0, 2, 4], [0.5, 2.6, 1.5, 2.6]], B: [[0, 0, 0, 4], [0, 0, 1.7, 1], [1.7, 1, 0, 2], [0, 2, 1.9, 3], [1.9, 3, 0, 4]],
    C: [[2, 0.5, 0.8, 0], [0.8, 0, 0, 1.4], [0, 1.4, 0, 2.6], [0, 2.6, 0.8, 4], [0.8, 4, 2, 3.5]], D: [[0, 0, 0, 4], [0, 0, 1.9, 1.3], [1.9, 1.3, 1.9, 2.7], [1.9, 2.7, 0, 4]],
    E: [[0, 0, 0, 4], [0, 0, 1.8, 0], [0, 2, 1.4, 2], [0, 4, 1.8, 4]], F: [[0, 0, 0, 4], [0, 0, 1.8, 0], [0, 2, 1.4, 2]],
    G: [[2, 0.5, 0.8, 0], [0.8, 0, 0, 1.4], [0, 1.4, 0, 2.6], [0, 2.6, 0.8, 4], [0.8, 4, 2, 3.5], [2, 3.5, 2, 2.2], [2, 2.2, 1.1, 2.2]],
    H: [[0, 0, 0, 4], [2, 0, 2, 4], [0, 2, 2, 2]], I: [[0, 0, 0, 4]], J: [[1.4, 0, 1.4, 3.2], [1.4, 3.2, 0.7, 4], [0.7, 4, 0, 3.3]],
    K: [[0, 0, 0, 4], [0, 2.3, 1.8, 0], [0.55, 1.75, 1.9, 4]], L: [[0, 0, 0, 4], [0, 4, 1.7, 4]], M: [[0, 4, 0, 0], [0, 0, 1.25, 2.4], [1.25, 2.4, 2.5, 0], [2.5, 0, 2.5, 4]],
    N: [[0, 4, 0, 0], [0, 0, 2, 4], [2, 4, 2, 0]], O: [[1, 0, 0, 1.3], [0, 1.3, 0, 2.7], [0, 2.7, 1, 4], [1, 4, 2, 2.7], [2, 2.7, 2, 1.3], [2, 1.3, 1, 0]],
    P: [[0, 4, 0, 0], [0, 0, 1.8, 1.1], [1.8, 1.1, 0, 2.2]], R: [[0, 4, 0, 0], [0, 0, 1.8, 1.1], [1.8, 1.1, 0, 2.2], [0.55, 1.9, 1.9, 4]],
    S: [[1.9, 0.5, 0.9, 0], [0.9, 0, 0, 1], [0, 1, 1.9, 3], [1.9, 3, 1, 4], [1, 4, 0, 3.5]], T: [[0, 0, 2, 0], [1, 0, 1, 4]],
    U: [[0, 0, 0, 2.9], [0, 2.9, 1, 4], [1, 4, 2, 2.9], [2, 2.9, 2, 0]], V: [[0, 0, 1, 4], [1, 4, 2, 0]], W: [[0, 0, 0.7, 4], [0.7, 4, 1.4, 1.2], [1.4, 1.2, 2.1, 4], [2.1, 4, 2.8, 0]],
    X: [[0, 0, 2, 4], [2, 0, 0, 4]], Y: [[0, 0, 1, 1.9], [2, 0, 1, 1.9], [1, 1.9, 1, 4]], Z: [[0, 0, 2, 0], [2, 0, 0, 4], [0, 4, 2, 4]], '.': [], "'": [[0, 0, 0, 0.8]], '?': [[0, 0.8, 0.9, 0], [0.9, 0, 1.7, 1], [1.7, 1, 0.9, 2.6]]
  };
  let ids = 0;
  /** Rebuilds a heading's text out of strips. The words stay in the page for anyone who can't see the drawing. */
  function letters(el) {
    const text = el.textContent.trim(), colours = (el.dataset.kit || 'gold').split(' ');
    el.textContent = '';
    const real = document.createElement('span'); real.className = 'say'; real.textContent = text; el.append(real);
    const id = 'kl' + ids++;
    text.toUpperCase().split(/\s+/).forEach((word, w) => {
      const col = INK[colours[w % colours.length]];
      let x = 0, art = '', n = 0;
      const joints = new Map();
      for (const ch of word) {
        const parts = L[ch]; if (!parts) continue;
        let wide = 0;
        for (const [x1, y1, x2, y2] of parts) {
          const len = Math.hypot(x2 - x1, y2 - y1), holes = Math.max(1, Math.round(len / 0.5)), a = Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI;
          let dots = '';
          for (let k = 0; k <= holes; k++) dots += `M${(len * k / holes - 0.09).toFixed(3)} 0a.09 .09 0 1 0 .18 0a.09 .09 0 1 0 -.18 0`;
          const body = `M0 -.235H${len.toFixed(3)}a.235 .235 0 0 1 0 .47H0a.235 .235 0 0 1 0 -.47Z`;
          art += `<g transform="translate(${(x + x1).toFixed(3)} ${y1}) rotate(${a.toFixed(2)})"><g class="bar" data-a="${a.toFixed(1)}"><path d="${body}${dots}" fill="${col[2]}" fill-rule="evenodd" transform="rotate(${(-a).toFixed(2)}) translate(.05 .1) rotate(${a.toFixed(2)})"/><path d="${body}${dots}" fill="${col[1]}" fill-rule="evenodd"/><path d="M.02 ${Math.abs(a) > 90 ? '.15' : '-.15'}H${(len - 0.02).toFixed(3)}" stroke="${col[0]}" stroke-width=".07" stroke-linecap="round" opacity=".9"/></g></g>`;
          joints.set(`${(x + x1).toFixed(2)},${y1}`, 1); joints.set(`${(x + x2).toFixed(2)},${y2}`, 1);
          wide = Math.max(wide, x1, x2); n++;
        }
        if (ch === '.') { joints.set(`${x.toFixed(2)},4`, 2); }
        x += wide + 0.85;
      }
      x -= 0.85;
      let nuts = '';
      for (const [k, big] of joints) { const [jx, jy] = k.split(',').map(Number), r = big === 2 ? 0.3 : 0.15; nuts += `<g transform="translate(${jx} ${jy})"><circle cx=".03" cy=".06" r="${r}" fill="#0B1A4A" opacity=".5"/><circle r="${r}" fill="url(#${id}b)"/><path d="M${-r * 0.65} ${r * 0.3}L${r * 0.65} ${-r * 0.3}" stroke="#5E3B06" stroke-width="${r * 0.24}"/></g>`; }
      const svg = document.createElement('span'); svg.className = 'word'; svg.setAttribute('aria-hidden', 'true');
      svg.style.setProperty('--w', (x + 0.8).toFixed(3));
      svg.innerHTML = `<svg viewBox="-.4 -.4 ${(x + 0.8).toFixed(3)} 4.85"><defs><radialGradient id="${id}b" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#FFE9A8"/><stop offset=".55" stop-color="#D79A2C"/><stop offset="1" stop-color="#7A4D0C"/></radialGradient></defs>${art}${nuts}</svg>`;
      el.append(svg, ' ');
    });
    if (calm.matches) return;
    // a strip you touch swings on its bolt and comes back
    el.querySelectorAll('.bar').forEach(b => {
      let spring = null;
      b.addEventListener('pointerenter', () => {
        if (spring || !window.Amogh) return;
        const kick = (Math.random() < 0.5 ? -1 : 1) * (7 + Math.random() * 6);
        spring = Amogh.spring({ from: kick, to: 0, stiffness: 160, damping: 7, onUpdate: v => b.setAttribute('transform', `rotate(${v.toFixed(2)})`), onDone: () => { spring = null; } });
      });
    });
  }

  /** A canvas that keeps its size, sharpness and frame loop in order. draw(ctx, w, h, dt) runs only while it is on screen and needed. */
  function stage(canvas, draw) {
    const c = canvas.getContext('2d'); let w = 0, h = 0, k = 1, id = 0, last = 0, seen = true, busy = false, slow = 0, cap = 2;
    const me = {
      c, get w() { return w; }, get h() { return h; }, get dpr() { return k; },
      /** draw one frame soon */ wake() { if (!id && seen) id = requestAnimationFrame(frame); },
      /** keep drawing until told otherwise */ run(on) { busy = on; if (on) me.wake(); else last = 0; }
    };
    function frame(now) {
      id = 0; const gap = last ? now - last : 16, dt = Math.min(0.05, gap / 1000); last = now;
      // on a slow device, draw fewer pixels rather than fewer frames
      slow = gap > 26 ? slow + 1 : Math.max(0, slow - 0.5);
      if (slow > 12 && k > 0.7) { cap = Math.max(0.7, k * 0.75); slow = 0; plain = true; size(); }
      if (!w) return;
      c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, w, h);
      const more = draw(c, w, h, dt, k);
      if ((busy || more) && seen) id = requestAnimationFrame(frame); else last = 0;
    }
    function size() {
      const r = canvas.getBoundingClientRect(); if (!r.width) { w = 0; return; }
      w = r.width; h = r.height; k = Math.min(cap, window.devicePixelRatio || 1);
      canvas.width = Math.round(w * k); canvas.height = Math.round(h * k); me.wake();
    }
    new ResizeObserver(size).observe(canvas);
    new IntersectionObserver(e => { seen = e[e.length - 1].isIntersecting; if (seen) me.wake(); }).observe(canvas);
    document.addEventListener('visibilitychange', () => { last = 0; if (!document.hidden) me.wake(); });
    size();
    return me;
  }

  window.Kit = { INK, mix, strip, bolt, wheel, letters, stage, calm };
  document.querySelectorAll('[data-kit]').forEach(letters);
})();
