(function () {
  'use strict';
  const $ = id => document.getElementById(id), E = Evolver, W = Walker, B = Benches, K = Kit, TURN = 2 * Math.PI;
  const num = v => v.toLocaleString('en');
  const benches = {};

  // ───────── tabs ─────────
  const tabs = [...document.querySelectorAll('[data-tab]')];
  let open = null;
  function show(name, focus) {
    if (!benches[name]) name = 'walk';
    if (open && open !== name && benches[open].leave) benches[open].leave();
    open = name;
    for (const t of tabs) { const on = t.dataset.tab === name; t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1; $('b-' + t.dataset.tab).hidden = !on; if (on && focus) t.focus(); }
    if (location.hash !== '#' + name) history.replaceState(null, '', '#' + name);
    benches[name].enter();
  }
  tabs.forEach((t, i) => {
    t.onclick = () => show(t.dataset.tab);
    t.onkeydown = e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) show(tabs[(i + d + tabs.length) % tabs.length].dataset.tab, true); };
  });
  addEventListener('hashchange', () => show(location.hash.slice(1)));

  function segment(el, then) {
    el.querySelectorAll('button').forEach(b => b.onclick = () => { el.querySelectorAll('button').forEach(q => q.setAttribute('aria-pressed', q === b)); then(b.dataset.v); });
    return () => el.querySelector('[aria-pressed=true]').dataset.v;
  }
  const seed = () => Math.floor(Math.random() * 1e9);

  // ───────── the walker ─────────
  benches.walk = (() => {
    const m = Machine(), shape = W.shape(E);
    let run = null, last = null, litter = [], breeding = false, map = null, mapAt = null, made = false, wait = 0, stop = null;
    const GOALS = {
      smooth: { score: d => W.shaking(d), o: { goal: 'least', must: d => W.broken(d), enough: 5, tries: 30000 }, win: n => `It walks, and the tea stays in. ${num(n.tries)} legs.`, lose: 'The smoothest it found. Another run may do better.' },
      long: { score: d => W.ride(d).stride || 0, o: { goal: 'most', must: d => { const r = W.ride(d); return [W.broken(d, r), (W.shaking(d, r) - 20) / 10]; }, tries: 9000 }, lose: 'Its longest steps, with the shake kept under 20 mm.' },
      high: { score: d => W.ride(d).lift || 0, o: { goal: 'most', must: d => { const r = W.ride(d); return [W.broken(d, r), (W.shaking(d, r) - 20) / 10]; }, tries: 9000 }, lose: 'Its highest steps, with the shake kept under 20 mm.' }
    };
    const goal = segment($('w-goal'), v => { if (breeding) start(); else if (made) $('w-say').textContent = 'Good means something else now. Press Breed.'; });

    function numbers(d, tried) {
      const r = W.ride(d), s = W.shaking(d, r), ok = !r.gaps;
      $('w-shake').textContent = !ok ? 'falls apart' : s >= 100 ? 'falls over' : s.toFixed(s < 10 ? 1 : 0) + ' mm';
      $('w-step').textContent = ok ? (r.stride * 1.27).toFixed(0) + ' cm' : '–';
      $('w-lift').textContent = ok ? (r.lift * 1.27).toFixed(1) + ' cm' : '–';
      if (tried !== undefined) $('w-tried').textContent = num(tried);
    }
    function put(d, from, now) { last = d; m.set(d, from, now); numbers(d); if (!$('w-list').hidden) parts(); }

    function start() {
      const g = GOALS[goal()];
      run = E.litters(shape, g.score, Object.assign({ seed: seed() }, g.o)); breeding = true; made = true; first = true;
      $('w-go').textContent = 'Stop'; $('w-say').textContent = 'Keeping the best, changing them a little, and trying again.';
      closeMap(); st.wake();
    }
    let first = false;
    function halt(text) { breeding = false; run = null; $('w-go').textContent = 'Breed again'; $('w-say').textContent = text; }
    $('w-go').onclick = () => breeding ? halt('Stopped. This is the best so far.') : start();

    function step() {
      const q = run.next(), n = q.value;
      if (q.done) { halt(GOALS[goal()].lose); return; }
      if (n.members.length) litter = n.members;
      $('w-tried').textContent = num(n.tries);
      if (n.improved || first) { put(n.best, n.from); first = false; }
      if (n.works) halt(GOALS[goal()].win(n));
    }

    const st = K.stage($('w-stage'), (c, w, h, dt, dpr) => {
      const phone = w <= 760, base = phone ? 26 : 112, gy = h - base, u = m.scale(w - 12, gy - 14, 19, dt);
      if (breeding) { wait += dt; const every = 1 / 45; let k = 0; while (wait > every && breeding && k++ < 2) { wait -= every; step(); } if (wait > 0.1) wait = 0; drawLitter.wake(); }
      const da = dt * (K.calm.matches ? 0 : 2.6), more = m.step(da || (breeding ? 0.02 : 0), dt);
      Machine.ground(c, w, h, gy, u, m.x, dpr); m.draw(c, w * 0.5, gy, u, dpr, 4.4);
      return !K.calm.matches || more || breeding;
    });

    // twelve of the newest litter, as stick figures standing on their feet
    function stick(c, d, x, y, u, alpha, colour, t = 0) {
      const o = W.pose(d, t); if (o.gap > 0) colour = '#8FA3D6';
      c.save(); c.translate(x, y); c.globalAlpha = alpha; c.strokeStyle = colour; c.lineCap = 'round'; c.lineWidth = Math.max(1.4, u * 0.8);
      c.beginPath(); for (const [, a, b] of Machine.LINKS) { c.moveTo(o[a][0] * u, o[a][1] * u); c.lineTo(o[b][0] * u, o[b][1] * u); } c.stroke();
      c.restore();
    }
    function path(c, d, x, y, u, colour) {
      const r = W.ride(d); if (r.gaps) return;
      c.save(); c.translate(x, y); c.strokeStyle = colour; c.lineWidth = Math.max(1.5, u * 0.7); c.beginPath();
      for (let k = 0; k <= W.N; k++) c.lineTo(r.foot[0][k % W.N] * u, r.foot[1][k % W.N] * u);
      c.stroke(); c.restore();
    }
    // where the crank goes, and how big a hole is, so a whole leg fits in a box
    function place(d, x, y, w, h) { const r = W.room(d), u = Math.min(w / (r.right - r.left + 1), h / (r.deep - r.top + 1)); return [x + (w - (r.right - r.left) * u) / 2 - r.left * u, y + h - r.deep * u, u]; }
    const drawLitter = K.stage($('w-litter'), (c, w, h) => {
      const cols = 6, rows = 2, cw = w / cols, ch = h / rows;
      litter.slice(0, 12).forEach((q, i) => {
        const ok = q.broken === 0, [x, y, u] = place(q.design, i % cols * cw + 5, Math.floor(i / cols) * ch + 5, cw - 10, ch - 10);
        stick(c, q.design, x, y, u, ok ? 1 : 0.55, ok ? '#F6CF6A' : '#8FA3D6'); if (ok) path(c, q.design, x, y, u, '#fff');
      });
    });

    // every kind: the best leg for each mix of step length and step height
    const KINDS = { stride: { of: d => W.ride(d).stride || 0, from: 8, to: 44, boxes: 6 }, lift: { of: d => W.ride(d).lift || 0, from: 2, to: 14, boxes: 6 } };
    $('w-all').onclick = async () => {
      if (breeding) halt('Stopped to look for every kind.');
      $('w-kinds').hidden = false; $('w-all').disabled = true; map = null; mapAt = null;
      if (innerWidth <= 1000) $('w-kinds').parentNode.scrollIntoView({ block: 'nearest', behavior: K.calm.matches ? 'auto' : 'smooth' });
      stop = new AbortController(); const mine = stop;
      const r = await E.variety(shape, d => W.shaking(d), { goal: 'least', must: d => W.broken(d, null, 2, 8), tries: 14000, seed: seed(), kinds: KINDS, signal: mine.signal, slice: 7, onLitter: v => { map = v; mapSay(v); mapStage.wake(); } });
      if (stop === mine) { map = r; mapSay(r, true); $('w-all').disabled = false; mapStage.wake(); }
    };
    const mapSay = (v, end) => { $('w-mapsay').textContent = end ? `${v.filled} kinds from ${num(v.tries)} legs. Gold ones ride smoothly. Tap one to build it.` : `${v.filled} of 36 kinds found`; };
    function closeMap() { if (stop) { stop.abort(); stop = null; } $('w-kinds').hidden = true; $('w-all').disabled = false; st.wake(); }
    $('w-close').onclick = closeMap;
    let grid = null, phase = 0;
    const mapStage = K.stage($('w-map'), (c, w, h, dt) => {
      const s = Math.min((w - 40) / 6, (h - 34) / 6), x0 = (w - s * 6) / 2 + 14, y0 = 4; grid = { s, x0, y0 };
      if (!K.calm.matches) phase += dt * 2.6;
      c.font = '700 15px Cabin, sans-serif'; c.fillStyle = '#fff'; c.textAlign = 'center';
      c.fillText('Longer steps', x0 + s * 3, y0 + s * 6 + 24);
      c.save(); c.translate(x0 - 14, y0 + s * 3); c.rotate(-Math.PI / 2); c.fillText('Higher steps', 0, 0); c.restore();
      for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) { c.beginPath(); c.roundRect(x0 + i * s + 3, y0 + j * s + 3, s - 6, s - 6, 8); c.fillStyle = 'rgba(9,24,72,.6)'; c.fill(); }
      if (map) for (const q of map.boxes) {
        const x = x0 + q.at[0] * s, y = y0 + (5 - q.at[1]) * s, on = mapAt && mapAt[0] === q.at[0] && mapAt[1] === q.at[1], [cx, cy, u] = place(q.design, x + 8, y + 8, s - 16, s - 16);
        if (on) { c.beginPath(); c.roundRect(x + 3, y + 3, s - 6, s - 6, 8); c.strokeStyle = '#fff'; c.lineWidth = 3; c.stroke(); }
        path(c, q.design, cx, cy, u, '#fff'); stick(c, q.design, cx, cy, u, 1, q.score < 8 ? '#F6CF6A' : '#E98A8D', phase);
      }
      return !!map && !K.calm.matches && !$('w-kinds').hidden;
    });
    function choose(i, j) { const q = map && map.boxes.find(b => b.at[0] === i && b.at[1] === j); if (!q) return; put(q.design, {}); made = true; $('w-tried').textContent = num(map.tries); $('w-say').textContent = 'The best of its kind.'; $('w-go').textContent = 'Breed'; closeMap(); }
    $('w-map').onclick = e => { if (!grid) return; const r = $('w-map').getBoundingClientRect(), i = Math.floor((e.clientX - r.left - grid.x0) / grid.s), j = 5 - Math.floor((e.clientY - r.top - grid.y0) / grid.s); if (i >= 0 && i < 6 && j >= 0 && j < 6) choose(i, j); };
    $('w-map').onkeydown = e => {
      const d = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
      if (d) { mapAt = mapAt ? [Math.max(0, Math.min(5, mapAt[0] + d[0])), Math.max(0, Math.min(5, mapAt[1] + d[1]))] : [0, 0]; e.preventDefault(); mapStage.wake(); }
      else if (e.key === 'Enter' && mapAt) choose(mapAt[0], mapAt[1]); else if (e.key === 'Escape') closeMap();
    };

    // the parts list, so somebody can build it
    const NAMES = { b: 'fixed bolt to top', c: 'fixed bolt to bottom', d: 'fixed bolt to elbow', e: 'top to elbow', f: 'elbow to knee', g: 'bottom to knee', h: 'knee to foot', i: 'bottom to foot', j: 'crank to top', k: 'crank to bottom' };
    async function parts() {
      const box = $('w-list'), d = last, r = W.ride(d);
      const rows = Object.keys(NAMES).map(k => `<tr><td>${NAMES[k]}</td><td>${d[k] + 1}</td><td>${(d[k] * 1.27).toFixed(1)}</td></tr>`).join('');
      box.innerHTML = `<table><thead><tr><th>Strip, six of each</th><th>holes</th><th>cm</th></tr></thead><tbody>${rows}</tbody></table><small>Crank arm ${(d.m * 1.27).toFixed(1)} cm, three of them a third of a turn apart. The two fixed bolts sit ${(d.a * 1.27).toFixed(1)} cm out and ${(d.l * 1.27).toFixed(1)} cm below the crank. Lengths run from bolt to bolt, with holes 1.27 cm apart. Cardboard works if you keep the lengths.</small><small id="w-weak"></small><small>Worked out on paper-flat ground. Nobody has built this one yet.</small>`;
      if (r.gaps || W.broken(d, r) > 0) { $('w-weak').textContent = 'This leg does not work yet. Breed first.'; return; }
      const s = await E.shake(d, shape, q => W.shaking(q), { goal: 'least', must: q => W.broken(q, null, 1, 5), by: 0, times: 1 });
      // which single strip does the most harm if it is cut one hole wrong?
      let worst = null; for (const k of Object.keys(NAMES)) for (const by of [-1, 1]) { const q = Object.assign({}, d, { [k]: d[k] + by }), v = W.shaking(q); if (!worst || v > worst.v) worst = { k, v }; }
      if (last === d && $('w-weak')) $('w-weak').textContent = `Take most care with “${NAMES[worst.k]}”. One hole wrong there and it ${worst.v >= 100 ? 'stops walking' : `shakes ${worst.v.toFixed(0)} mm instead of ${s.score.toFixed(1)}`}.`;
    }
    $('w-parts').onclick = () => { const on = $('w-list').hidden; $('w-list').hidden = !on; $('w-parts').setAttribute('aria-pressed', on); if (on) { parts(); $('w-list').scrollIntoView({ block: 'nearest', behavior: K.calm.matches ? 'auto' : 'smooth' }); } };

    const hat = E.taste(shape, { litter: 40, seed: seed() }).litter; litter = hat.slice(0, 12).map(design => ({ design, broken: W.broken(design) }));
    put(hat.find(d => { const r = W.ride(d); return !r.gaps && W.broken(d, r) > 1; }) || hat[0], {}, true);
    $('w-go').disabled = false;
    return { enter() { st.wake(); }, leave() { if (breeding) halt('Stopped. This is the best so far.'); if (stop) closeMap(); }, m, start, put, get breeding() { return breeding; }, get last() { return last; }, get map() { return map; } };
  })();

  // ───────── the slide ─────────
  benches.slide = (() => {
    const n = B.JOINTS, straight = B.SX.slice(1, -1).map(x => x / B.WIDE * B.DROP);
    let mine = straight.slice(), his = null, tries = 0, race = null, grab = -1, at = 0, focus = false, best = Infinity, geo = null, vel = new Array(n).fill(0), to = mine.slice(), busy = false;
    const bars = $('s-bars');
    segment($('s-tries'), () => { his = null; race = null; bars.innerHTML = ''; $('s-say').textContent = 'Press Race when your slide is ready.'; st.wake(); });
    const allowed = () => +$('s-tries').querySelector('[aria-pressed=true]').dataset.v;

    function where(ys, stamps, t) { // the ball at time t
      let i = 1; while (i < stamps.length - 1 && t > stamps[i]) i++;
      const y0 = i === 1 ? 0 : ys[i - 2], y1 = i === stamps.length - 1 ? B.DROP : ys[i - 1], T = stamps[i] - stamps[i - 1] || 1e-6;
      const v0 = Math.sqrt(19.62 * Math.max(0, y0)), v1 = Math.sqrt(19.62 * Math.max(0, y1)), q = Math.max(0, Math.min(T, t - stamps[i - 1]));
      const f = (v0 * q + (v1 - v0) / T * q * q / 2) / ((v0 + v1) / 2 * T);
      return [B.SX[i - 1] + f * (B.SX[i] - B.SX[i - 1]), y0 + f * (y1 - y0)];
    }
    const st = K.stage($('s-stage'), (c, w, h, dt, dpr) => {
      const phone = w <= 760, foot = phone ? 20 : 92, S = Math.min((w - (phone ? 56 : 150)) / B.WIDE, (h - foot - (phone ? 44 : 70)) / 1.75), x0 = (w - S * B.WIDE) / 2, y0 = phone ? 30 : 48, u = S * 0.055;
      geo = { S, x0, y0 };
      let more = false;
      for (let i = 0; i < n; i++) { const d = to[i] - mine[i]; if (Math.abs(d) + Math.abs(vel[i]) > 0.0008) { more = true; for (let k = 0; k < 4; k++) { vel[i] += ((to[i] - mine[i]) * 420 - vel[i] * 24) * dt / 4; mine[i] += vel[i] * dt / 4; } } else { mine[i] = to[i]; vel[i] = 0; } }
      const X = x => x0 + x * S, Y = y => y0 + y * S;
      // the two posts
      K.strip(c, X(0), Y(0), X(0), Y(1.75) + 40, u, 'tin', { dpr, far: 0.25 }); K.strip(c, X(2), Y(B.DROP), X(2), Y(1.75) + 40, u, 'tin', { dpr, far: 0.25 });
      if (race && race.done) { c.setLineDash([3, 8]); c.lineCap = 'round'; c.strokeStyle = '#fff'; c.lineWidth = 3; c.beginPath(); for (let i = 0; i <= 60; i++) { const p = B.cycloid.at(i / 60); c.lineTo(X(p[0]), Y(p[1])); } c.stroke(); c.setLineDash([]); }
      const draw = (ys, colour) => { for (let i = 1; i < B.SX.length; i++) K.strip(c, X(B.SX[i - 1]), Y(i === 1 ? 0 : ys[i - 2]), X(B.SX[i]), Y(i === n + 1 ? B.DROP : ys[i - 1]), u, colour, { dpr }); };
      if (his) { draw(his, 'gold'); for (let i = 0; i < n; i++) K.bolt(c, X(B.SX[i + 1]), Y(his[i]), u, { dpr }); }
      draw(mine, 'red');
      for (let i = 0; i < n; i++) {
        const x = X(B.SX[i + 1]), y = Y(mine[i]), r = Math.max(11, u * (grab === i ? 1.05 : 0.8));
        c.beginPath(); c.arc(x + 1.5, y + 4, r, 0, 7); c.fillStyle = 'rgba(8,18,56,.45)'; c.fill();
        c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = '#CB2430'; c.fill(); c.lineWidth = 2.5; c.strokeStyle = focus && at === i ? '#F6CF6A' : '#fff'; if (focus && at === i) c.lineWidth = 5; c.stroke();
      }
      K.bolt(c, X(0), Y(0), u, { dpr, size: 0.5 }); K.bolt(c, X(2), Y(B.DROP), u, { dpr, size: 0.5 });
      const ball = (p, colour) => { const r = u * 0.62, x = X(p[0]), y = Y(p[1]) - u * 0.42 - r; const g = c.createRadialGradient(x - r * 0.4, y - r * 0.45, r * 0.1, x, y, r); g.addColorStop(0, '#fff'); g.addColorStop(0.35, colour[0]); g.addColorStop(1, colour[2]); c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = g; c.fill(); };
      if (race && !race.done) {
        race.t += dt / 2.6; // slower than life, so you can see it
        ball(his ? where(his, race.hs, Math.min(race.t, race.h)) : [0, 0], K.INK.gold); ball(where(mine, race.ms, Math.min(race.t, race.m)), K.INK.red);
        if (race.t > Math.max(race.h, race.m) + 0.05 || K.calm.matches) finish();
        return true;
      }
      if (race && race.done) { ball([2, B.DROP], race.m < race.h ? K.INK.red : K.INK.gold); }
      else { ball([0, 0], K.INK.red); }
      return more;
    });

    async function go() {
      if (busy || (race && !race.done)) return;
      busy = true; $('s-go').disabled = true; mine = to.slice(); vel.fill(0); tries++;
      const r = await E.breed(B.slideShape(), d => B.slideTime(d.y), { goal: 'least', tries: allowed(), seed: seed(), slice: 6 });
      his = r.design.y; const ms = [], hs = [], m = B.slideTime(mine, ms), h = B.slideTime(his, hs);
      race = { t: 0, m, h, ms, hs, done: false, given: allowed() }; bars.innerHTML = ''; $('s-say').textContent = 'Slowed down so you can see it.'; busy = false; st.wake();
    }
    function finish() {
      race.done = true; $('s-go').disabled = false; best = Math.min(best, race.m);
      const rows = [['You', race.m, 'var(--red)'], ['Evolver', race.h, 'var(--gold)'], ['The perfect curve', B.cycloid.time, '#fff']], top = Math.max(race.m, race.h, 1.1);
      bars.innerHTML = rows.map(([a, t, c]) => `<div class="bar1"><span>${a}</span><b>${t.toFixed(3)} s</b><i style="width:0;background:${c}" data-w="${t / top * 100}"></i></div>`).join('');
      requestAnimationFrame(() => requestAnimationFrame(() => bars.querySelectorAll('i').forEach(i => { i.style.width = i.dataset.w + '%'; })));
      const won = race.m < race.h;
      $('s-say').textContent = won
        ? race.given <= 100 ? `You win. With ${race.given} tries, luck is a poor builder. Now give it more.` : `You win, against ${num(race.given)} tries. Hardly anyone does.`
        : race.given >= 5000 ? `It wins by ${((race.m - race.h) * 1000).toFixed(0)} thousandths of a second. The dotted line can’t be beaten by anything.` : 'It wins. Bend yours and race again.';
    }
    $('s-go').onclick = go;
    const cv = $('s-stage');
    const nearest = e => { const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; let b = -1, d = 44; for (let i = 0; i < n; i++) { const q = Math.hypot(geo.x0 + B.SX[i + 1] * geo.S - x, geo.y0 + mine[i] * geo.S - y); if (q < d) { d = q; b = i; } } return b; };
    cv.addEventListener('touchstart', e => { if (geo && nearest(e.touches[0]) >= 0) e.preventDefault(); }, { passive: false });
    cv.addEventListener('pointerdown', e => { if (!geo || (race && !race.done)) return; grab = nearest(e); if (grab < 0) return; at = grab; cv.setPointerCapture(e.pointerId); if (race) { race = null; his = null; } st.wake(); });
    cv.addEventListener('pointermove', e => { if (grab < 0) { if (geo) cv.style.cursor = nearest(e) >= 0 ? 'grab' : ''; return; } const r = cv.getBoundingClientRect(); to[grab] = Math.max(0, Math.min(1.7, (e.clientY - r.top - geo.y0) / geo.S)); st.wake(); });
    const drop = () => { grab = -1; st.wake(); }; cv.addEventListener('pointerup', drop); cv.addEventListener('pointercancel', drop);
    cv.addEventListener('focus', () => { focus = cv.matches(':focus-visible'); st.wake(); }); cv.addEventListener('blur', () => { focus = false; st.wake(); });
    cv.addEventListener('keydown', e => {
      if (race && !race.done) return;
      const k = e.key; focus = true;
      if (k === 'ArrowRight') at = Math.min(n - 1, at + 1); else if (k === 'ArrowLeft') at = Math.max(0, at - 1);
      else if (k === 'ArrowDown' || k === 'ArrowUp') { to[at] = Math.max(0, Math.min(1.7, to[at] + (k === 'ArrowDown' ? 0.04 : -0.04))); if (race) { race = null; his = null; } }
      else if (k === 'Enter') go(); else return;
      e.preventDefault(); st.wake();
    });
    $('s-go').disabled = false;
    return { enter() { st.wake(); }, go, bend(ys) { to = ys.slice(); mine = ys.slice(); st.wake(); }, get race() { return race; }, get geo() { return geo; }, get to() { return to; } };
  })();

  // ───────── the planks ─────────
  benches.planks = (() => {
    const COLOURS = ['#E2A32B', '#CB2430', '#D3DCE0', '#2F8F83', '#E98A3C', '#8D79C9', '#F1D9A0', '#5C86D6'];
    let pieces = [[2, 1400], [4, 1200], [5, 760], [6, 450], [3, 360], [4, 280]], plan = null, plain = null, breeding = null, shown = [], pop = 0;
    const list = () => pieces.flatMap(([n, len]) => Array(n).fill(len));
    const stock = () => +$('p-stock').value, saw = () => +$('p-saw').value;

    function rows() {
      $('p-rows').innerHTML = '';
      pieces.forEach((p, i) => {
        const d = document.createElement('div'); d.className = 'piece';
        d.innerHTML = `<button aria-label="One fewer">−</button><output>${p[0]}</output><button aria-label="One more">+</button><label><span class="say">Length in millimetres</span><input type="number" inputmode="numeric" min="1" value="${p[1]}"><i>mm</i></label><button aria-label="Take this piece off the list">×</button>`;
        const [less, more, gone] = d.querySelectorAll('button'), inp = d.querySelector('input');
        less.onclick = () => { p[0] = Math.max(1, p[0] - 1); d.querySelector('output').textContent = p[0]; changed(); };
        more.onclick = () => { if (list().length < 120) p[0]++; d.querySelector('output').textContent = p[0]; changed(); };
        gone.onclick = () => { pieces.splice(i, 1); rows(); changed(); };
        inp.oninput = () => { p[1] = +inp.value; changed(); };
        $('p-rows').append(d);
      });
    }
    function trouble() {
      const st0 = stock(); let bad = null;
      $('p-rows').querySelectorAll('.piece').forEach((d, i) => { const v = pieces[i] && pieces[i][1], wrong = !(v > 0) || v > st0; d.classList.toggle('bad', wrong); if (wrong && !bad) bad = !(v > 0) ? 'Give every piece a length.' : `A ${v} mm piece is longer than the ${st0} mm plank.`; });
      if (!(st0 > 0)) bad = 'Give the plank a length.';
      if (!(saw() >= 0)) bad = 'Give the saw cut a width, or 0.';
      if (!pieces.length) bad = 'Add a piece to cut.';
      return bad;
    }
    function changed() {
      if (breeding) breeding.abort(); breeding = null; plan = null; $('p-vs').innerHTML = ''; $('p-copy').disabled = $('p-print').disabled = true;
      const bad = trouble(); $('p-go').disabled = !!bad; $('p-say').textContent = bad || 'The pieces you need, from the fewest planks.';
      if (!bad) { plain = B.cut(list().sort((a, b) => b - a), stock(), saw()); lay(plain); }
    }
    const tidy = planks => planks.map(p => ({ used: p.used, cuts: p.cuts.slice().sort((a, b) => b - a) })).sort((a, b) => b.used - a.used);
    function lay(planks) { shown = tidy(planks); pop = 0; st.wake(); }

    async function go() {
      const all = list(), S = stock(), k = saw(), low = B.fewest(all, S, k), me = breeding = new AbortController();
      $('p-go').disabled = true; $('p-say').textContent = 'Shuffling the order of the cuts, and keeping what saves wood.';
      const r = await E.breed({ order: E.order(all) }, d => B.plankScore(d.order, S, k), { goal: 'least', enough: d => B.cut(d.order, S, k).length <= low, tries: 40000, seed: seed(), start: { order: all.slice().sort((a, b) => b - a) }, signal: me.signal, slice: 7, onBetter: n => { if (breeding === me) lay(B.cut(n.best.order, S, k)); } });
      if (breeding !== me) return;
      breeding = null; plan = tidy(B.cut(r.design.order, S, k)); lay(plan); $('p-go').disabled = false;
      const sure = plan.length === low, saved = plain.length - plan.length;
      $('p-vs').innerHTML = `<div><b>${plain.length}</b>planks, cutting the longest first</div><div><b>${plan.length}</b>planks, bred</div><p>${saved ? `${saved === 1 ? 'One plank' : saved + ' planks'} saved. ` : 'Longest first was already as good. '}${sure ? 'No plan can use fewer.' : `It might be possible with ${low}.`}</p>`;
      $('p-say').textContent = `${num(r.tries)} plans tried.`; $('p-copy').disabled = $('p-print').disabled = false;
    }
    $('p-go').onclick = go;
    $('p-add').onclick = () => { pieces.push([2, Math.min(600, stock() || 600)]); rows(); changed(); };
    $('p-stock').oninput = $('p-saw').oninput = changed;
    const text = () => plan.map((p, i) => `Plank ${i + 1}: ${p.cuts.join(' + ')} (left over ${Math.max(0, stock() - p.used)} mm)`).join('\n');
    $('p-copy').onclick = async () => { try { await navigator.clipboard.writeText(text()); $('p-copy').textContent = 'Copied'; } catch (e) { $('p-copy').textContent = 'Copy was blocked'; } setTimeout(() => { $('p-copy').textContent = 'Copy the plan'; }, 1600); };
    $('p-print').onclick = () => { let d = $('print'); if (!d) { d = document.createElement('div'); d.id = 'print'; document.body.append(d); } d.innerHTML = `<h1>Cutting plan</h1><p>${stock()} mm planks, ${saw()} mm saw cut</p><ol>${plan.map(p => `<li>${p.cuts.join(' + ')} mm</li>`).join('')}</ol>`; print(); };

    const st = K.stage($('p-stage'), (c, w, h, dt) => {
      if (!shown.length) return false;
      pop = Math.min(1, pop + dt * 3);
      const phone = w <= 760, pad = phone ? 16 : 56, foot = phone ? 14 : 90, n = shown.length, row = Math.min((h - foot - (phone ? 14 : 40)) / n, phone ? 60 : 92), th = Math.min(row * 0.72, 58), S = stock(), k = (w - pad * 2) / S;
      const y0 = Math.max(phone ? 12 : 30, (h - foot - row * n) / 2), sizes = [...new Set(pieces.map(p => p[1]))];
      c.textBaseline = 'middle'; c.textAlign = 'center';
      shown.forEach((p, i) => {
        const y = y0 + i * row, ease = K.calm.matches ? 1 : 1 - Math.pow(1 - pop, 3);
        c.fillStyle = 'rgba(8,18,56,.45)'; c.beginPath(); c.roundRect(pad + 3, y + 6, S * k, th, 5); c.fill();
        c.fillStyle = 'rgba(9,24,72,.75)'; c.beginPath(); c.roundRect(pad, y, S * k, th, 5); c.fill();
        c.strokeStyle = 'rgba(255,255,255,.55)'; c.setLineDash([5, 5]); c.lineWidth = 1.5; c.stroke(); c.setLineDash([]);
        let x = pad;
        for (const len of p.cuts) {
          const col = COLOURS[sizes.indexOf(len) % COLOURS.length], L = Math.max(1, len * k * ease);
          c.fillStyle = K.mix(col, '#000000', 0.38); c.beginPath(); c.roundRect(x, y + 3, L, th, 4); c.fill();
          c.fillStyle = col; c.beginPath(); c.roundRect(x, y, L, th - 1, 4); c.fill();
          c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(x + 3, y + 3, Math.max(0, L - 6), 2);
          if (L > 34) { c.font = `700 ${Math.min(19, L / 2.4, th * 0.5)}px Cabin, sans-serif`; c.fillStyle = ['#CB2430', '#2F8F83', '#8D79C9'].includes(col) ? '#fff' : '#13265F'; c.fillText(len, x + L / 2, y + th / 2 + 1); }
          x += (len + saw()) * k;
        }
        const left = S - p.used; if (left * k > 64) { c.font = '700 15px Cabin, sans-serif'; c.fillStyle = 'rgba(255,255,255,.8)'; c.fillText(`${left} left`, x + left * k / 2, y + th / 2 + 1); }
      });
      return pop < 1;
    });
    rows(); changed();
    return { enter() { st.wake(); }, leave() { if (breeding) changed(); }, go, get plan() { return plan; } };
  })();

  // ───────── the pattern machine ─────────
  benches.patterns = (() => {
    const box = $('d-papers'), few = matchMedia('(max-width:760px)');
    let herd = null, picked = new Set(), cards = [], raf = 0;
    const count = () => few.matches ? 6 : 9;
    function begin(start) { herd = E.taste(B.patternShape(E), { litter: count(), seed: seed(), start }); picked.clear(); deal(); }
    function deal() {
      const L = herd.litter; box.innerHTML = '';
      cards = L.map((d, i) => {
        const b = document.createElement('button'), cv = document.createElement('canvas'); b.className = 'paper'; b.setAttribute('aria-pressed', 'false'); b.setAttribute('aria-label', `Pattern ${i + 1}: wheels of ${d.left} and ${d.right} teeth`);
        b.append(cv); b.onclick = () => { picked.has(i) ? picked.delete(i) : picked.add(i); b.setAttribute('aria-pressed', picked.has(i)); buttons(); }; box.append(b);
        return { d, cv, pts: null, done: 0 };
      });
      buttons(); cancelAnimationFrame(raf); raf = requestAnimationFrame(ink);
    }
    function buttons() {
      const n = picked.size; $('d-go').disabled = !n; $('d-go').textContent = n > 1 ? `Breed these ${n}` : n ? 'Breed this one' : 'Breed these'; $('d-back').disabled = !herd.round && !past; $('d-keep').disabled = n !== 1;
      $('d-round').textContent = `Litter ${herd.round + 1}`;
      if (herd.round) $('d-say').textContent = n ? 'Good. Breed them.' : 'Your picks come first. The rest are their children.';
    }
    let past = 0;
    // each pen draws its own line
    function ink() {
      let more = false;
      for (const q of cards) {
        const c = q.cv.getContext('2d');
        if (!q.pts) {
          const s = q.cv.getBoundingClientRect().width; if (!s) { more = true; continue; }
          q.s = q.cv.width = q.cv.height = Math.round(s * Math.min(2, devicePixelRatio || 1)); q.pts = B.pattern(q.d); q.done = 0; more = true; if (!K.calm.matches) break;
        }
        const n = q.pts.length / 2; if (q.done >= n - 1) continue;
        const to = K.calm.matches ? n : Math.min(n, q.done + Math.ceil(n / 70)), R = q.s * 0.45, o = q.s / 2;
        c.strokeStyle = q.d.ink; c.lineWidth = q.s * 0.0028; c.globalAlpha = 0.85; c.lineJoin = 'round'; c.beginPath(); c.moveTo(o + q.pts[2 * q.done] * R, o + q.pts[2 * q.done + 1] * R);
        for (let i = q.done + 1; i < to; i++) c.lineTo(o + q.pts[2 * i] * R, o + q.pts[2 * i + 1] * R);
        c.stroke(); q.done = to - 1; if (to < n) more = true;
      }
      if (more) raf = requestAnimationFrame(ink);
    }
    $('d-go').onclick = () => { herd.pick([...picked]); picked.clear(); past++; deal(); if (innerWidth <= 1000) box.scrollIntoView({ block: 'start', behavior: K.calm.matches ? 'auto' : 'smooth' }); };
    $('d-back').onclick = () => { herd.back(); past = Math.max(0, past - 1); picked.clear(); deal(); };
    $('d-new').onclick = () => { herd.fresh(); past++; picked.clear(); $('d-say').textContent = 'A new litter. Pick the ones you like.'; deal(); };
    $('d-keep').onclick = () => {
      const d = cards[[...picked][0]].d, p = B.pattern(d); let s = ''; for (let i = 0; i < p.length; i += 2) s += (i ? 'L' : 'M') + (500 + p[i] * 450).toFixed(1) + ' ' + (500 + p[i + 1] * 450).toFixed(1);
      const url = URL.createObjectURL(new Blob([`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000"><rect width="1000" height="1000" fill="#fff"/><path d="${s}" fill="none" stroke="${d.ink}" stroke-width="1.6" stroke-linejoin="round"/></svg>`], { type: 'image/svg+xml' }));
      const a = document.createElement('a'); a.href = url; a.download = 'pattern.svg'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000);
    };
    let ready = false;
    return { enter() { if (!ready) { ready = true; begin(); } else { cancelAnimationFrame(raf); raf = requestAnimationFrame(ink); } }, leave() { cancelAnimationFrame(raf); }, get herd() { return herd; }, begin };
  })();

  window.__play = benches;
  show(location.hash.slice(1) || 'walk');
})();
