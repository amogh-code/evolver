(function () {
  'use strict';
  const $ = id => document.getElementById(id), W = Walker, TURN = 2 * Math.PI;
  const canvas = $('stage'), m = Machine();
  // One real run, bred live as the crank turns. Seed 335 was picked because it gets there quickly; the page says so.
  const RUN = { goal: 'least', must: d => W.broken(d), tries: 3000, seed: 335, enough: 5 };
  const run = Evolver.litters(W.shape(Evolver), d => W.shaking(d), RUN);
  const PER = TURN / 15; // fifteen litters a turn
  let owed = 0, done = false, tried = 0, turns = 0, hold = null, speed = 0, auto = false, told = 0, geo = null, reach = 0;

  function first() { // the very first leg of the very first litter: hopeless
    const n = run.next().value;
    const one = n.members.find(q => q.broken >= 100) || n.members[0];
    m.set(one.design, {}, true); tried = n.members.length; say(one);
    pending = n;
  }
  let pending = null;
  const shakeOf = q => { const r = W.ride(q.design); return r.gaps ? null : W.shaking(q.design, r); };
  function say(q) {
    const s = shakeOf(q);
    $('shake').textContent = s === null ? 'falls apart' : s >= 100 ? 'falls over' : `shakes ${s.toFixed(s < 10 ? 1 : 0)} mm`;
    $('tried').textContent = tried.toLocaleString('en');
  }
  function breed() {
    const n = pending || run.next().value; if (!n) return;
    if (!pending) tried = n.tries;
    if (n.improved || pending) { m.set(n.best, n.from); say({ design: n.best }); }
    pending = null;
    $('tried').textContent = tried.toLocaleString('en');
    if (n.works) {
      done = true; auto = false; $('auto').textContent = 'Keep walking';
      $('line').textContent = `It walks. ${n.tries.toLocaleString('en')} legs, and the tea stays in the cup.`;
      canvas.setAttribute('aria-valuetext', `It walks after ${n.tries} legs`);
    }
  }
  function turn(a) {
    turns += Math.abs(a); if (done) return;
    owed += Math.abs(a);
    while (owed >= PER && !done) { owed -= PER; breed(); }
    canvas.setAttribute('aria-valuenow', Math.floor(turns / TURN));
    if (!done) canvas.setAttribute('aria-valuetext', `${Math.floor(turns / TURN)} turns, ${tried} legs tried`);
  }

  const st = Kit.stage(canvas, (c, w, h, dt, dpr) => {
    const phone = w <= 760, tablet = !phone && w <= 1000;
    const base = phone ? 192 : 112;
    const gy = h - base, room = gy - (phone ? h * 0.4 : tablet ? h * 0.46 : 84);
    const u = m.scale(phone ? w - 8 : tablet ? w * 0.86 : w * 0.6, room, 19, dt);
    Machine.ground(c, w, h, gy, u, m.x, dpr);
    if (auto) speed += (3.4 - speed) * Math.min(1, dt * 3);
    else if (!hold) speed *= Math.exp(-dt * 1.4);
    if (Math.abs(speed) < 0.05 && !auto) speed = 0;
    let da = hold ? hold.owed : speed * dt;
    if (hold) { const most = 9 * dt; da = Math.max(-most, Math.min(most, da)); hold.owed -= da; speed += (da / Math.max(dt, 0.008) - speed) * 0.3; }
    if (da) turn(da);
    const more = m.step(da, dt);
    geo = m.draw(c, phone ? w * 0.52 : tablet ? w * 0.54 : w * 0.69, gy, u, dpr);
    reach = u * 9;
    if (!told && geo && !hold) hint(c, geo, u);
    return more || !!da || auto || !!hold;
  });
  function hint(c, g, u) { // an arrow round the wheel, until it is first turned
    const R = 7.4 * u;
    c.strokeStyle = '#fff'; c.lineWidth = Math.max(2.5, u * 0.26); c.lineCap = 'round';
    c.beginPath(); c.arc(g.hub.x, g.hub.y, R, -0.95, 0.55); c.stroke();
    const a = 0.6, x = g.hub.x + R * Math.cos(a), y = g.hub.y + R * Math.sin(a);
    c.beginPath(); c.moveTo(x + u * 0.95, y - u * 0.45); c.lineTo(x - u * 0.25, y + u * 0.35); c.lineTo(x - u * 0.35, y - u * 1.15); c.stroke();
  }

  const at = e => { const r = canvas.getBoundingClientRect(); return Math.atan2(e.clientY - r.top - geo.hub.y, e.clientX - r.left - geo.hub.x); };
  const near = (x, y) => { const r = canvas.getBoundingClientRect(); return geo && Math.hypot(x - r.left - geo.hub.x, y - r.top - geo.hub.y) < reach; };
  canvas.addEventListener('touchstart', e => { const t = e.touches[0]; if (near(t.clientX, t.clientY)) e.preventDefault(); }, { passive: false });
  canvas.addEventListener('pointerdown', e => {
    if (!geo || !near(e.clientX, e.clientY)) return;
    canvas.setPointerCapture(e.pointerId); setAuto(false); told = 1;
    hold = { a: at(e), owed: 0, id: e.pointerId, moved: 0 }; st.wake();
  });
  canvas.addEventListener('pointermove', e => {
    if (!hold || hold.id !== e.pointerId) return;
    const a = at(e); let d = a - hold.a; if (d > Math.PI) d -= TURN; if (d < -Math.PI) d += TURN;
    hold.a = a; hold.owed += d; hold.moved += Math.abs(d); st.wake();
  });
  const drop = e => { if (hold && hold.id === e.pointerId) { if (hold.moved < 0.05) speed = 5; hold = null; st.wake(); } };
  canvas.addEventListener('pointerup', drop); canvas.addEventListener('pointercancel', drop);
  canvas.addEventListener('keydown', e => {
    if (['ArrowRight', 'ArrowUp', ' '].includes(e.key)) { speed = 6; told = 1; e.preventDefault(); st.wake(); }
    else if (['ArrowLeft', 'ArrowDown'].includes(e.key)) { speed = -6; told = 1; e.preventDefault(); st.wake(); }
  });
  function setAuto(on) { auto = on; told = told || +on; $('auto').textContent = on ? 'Stop' : done ? 'Keep walking' : 'Turn it for me'; st.wake(); }
  $('auto').onclick = () => setAuto(!auto);
  addEventListener('keydown', e => { if (e.key === 'Enter' && document.activeElement === document.body) location.href = 'play.html'; });

  document.querySelectorAll('[data-g]').forEach(b => b.onclick = () => {
    const right = b.dataset.g === '0';
    document.querySelectorAll('[data-g]').forEach(q => { q.disabled = true; q.setAttribute('aria-pressed', q.dataset.g === '0'); });
    const a = $('answer'); a.hidden = false;
    a.textContent = right ? 'Yes, 2,041. If all the legs were a line round the Earth, it tried a stretch as wide as a grain of sand.' : 'Only 2,041. If all the legs were a line round the Earth, it tried a stretch as wide as a grain of sand.';
  });

  first(); st.wake();
  window.__home = { m, turn, hub: () => geo.hub, get done() { return done; }, get tried() { return tried; } };
})();
