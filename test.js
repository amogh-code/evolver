(function () {
  'use strict';
  const $ = id => document.getElementById(id), num = v => v.toLocaleString('en'), list = Attacks.list;
  $('n-all').textContent = list.length;

  // a strip that is pulled at both ends: it holds, or it snaps
  function bar(colour, holes = 25, torn = false) {
    const [hi, mid, lo] = Kit.INK[colour], n = Math.floor(holes / 2), side = (from, to, cut, cls, origin) => {
      let dots = ''; for (let k = from; k <= to; k++) dots += `M${k * 20 + 14} 20a4 4 0 1 0 8 0a4 4 0 1 0-8 0`;
      const x0 = from * 20 + 8, x1 = to * 20 + 28;
      const d = cls === 'l' ? `M${x0 + 1} 11H${x1 - 8}l5 5-6 4 7 4-5 5H${x0 + 1}a9 9 0 0 1 0-18Z` : `M${x1 - 1} 11H${x0 - 8}l5 5-6 4 7 4-5 5H${x1 - 1}a9 9 0 0 0 0-18Z`;
      return `<g class="half ${cls}" style="transform-origin:${origin}px 20px"><path d="${d}" fill="${lo}" transform="translate(1.5 3)"/><path fill-rule="evenodd" d="${d}${dots}" fill="${mid}"/><path d="M${x0 + 2} 14H${x1 - 9}" stroke="${hi}" stroke-width="2" stroke-linecap="round"/></g>`;
    };
    const W = holes * 20 + 16;
    if (!torn) {
      let dots = ''; for (let k = 0; k < holes; k++) dots += `M${k * 20 + 14} 20a4 4 0 1 0 8 0a4 4 0 1 0-8 0`;
      const d = `M18 11H${W - 18}a9 9 0 0 1 0 18H18a9 9 0 0 1 0-18Z`;
      return `<svg viewBox="0 0 ${W} 40" aria-hidden="true"><g class="half l"><path d="${d}" fill="${lo}" transform="translate(1.5 3)"/><path fill-rule="evenodd" d="${d}${dots}" fill="${mid}"/><path d="M18 14H${W - 18}" stroke="${hi}" stroke-width="2" stroke-linecap="round"/></g><g fill="#D79A2C" stroke="#7A4D0C"><circle cx="18" cy="20" r="7"/><circle cx="${W - 18}" cy="20" r="7"/></g></svg>`;
    }
    return `<svg viewBox="0 0 ${W} 40" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${side(0, n - 1, 1, 'l', 18)}${side(n, holes - 1, 1, 'r', (holes - 1) * 20 + 18)}<g fill="#D79A2C" stroke="#7A4D0C"><circle cx="18" cy="20" r="7"/><circle cx="${(holes - 1) * 20 + 18}" cy="20" r="7"/></g></svg>`;
  }

  const done = {}; let busy = null;
  for (const a of list) {
    const li = document.createElement('li'); li.className = 'rig'; li.id = a.id;
    li.innerHTML = `<h3>${a.title}</h3><p>${a.what}</p><button class="btn small tin">Run</button><div class="bar2">${bar('tin')}</div><p class="out" aria-live="polite"></p><p class="fix"></p>`;
    li.querySelector('button').onclick = () => run(a);
    a.el = li; $(a.expect).append(li);
  }
  function tally() {
    const v = Object.values(done); if (!v.length) return;
    const held = list.filter(a => done[a.id] && a.expect === 'holds' && done[a.id].ok).length, through = list.filter(a => done[a.id] && a.expect === 'through' && done[a.id].ok).length, odd = v.filter(r => !r.ok).length;
    $('tally').textContent = `${held} held, ${through} got through${odd ? `, ${odd} did not go as we said` : ''}. ${v.length} of ${list.length} run.`;
  }
  async function run(a) {
    if (busy) return; busy = a;
    document.querySelectorAll('.rig button').forEach(b => { b.disabled = true; }); $('all').disabled = !queue.length;
    const b = a.el.querySelector('.bar2'), out = a.el.querySelector('.out'), fix = a.el.querySelector('.fix');
    b.className = 'bar2 strain'; b.innerHTML = bar('tin'); out.textContent = 'Running'; fix.textContent = '';
    await new Promise(r => setTimeout(r, 60));
    let r; try { r = await a.run(Evolver, t => { out.textContent = t; }, Benches, Walker); } catch (e) { r = { ok: false, got: `It stopped: ${e.message}` }; }
    done[a.id] = r;
    const held = a.expect === 'holds' ? r.ok : !r.ok;
    b.className = 'bar2'; b.innerHTML = bar(held ? 'gold' : 'red', 25, !held); if (!held) { b.getBoundingClientRect(); requestAnimationFrame(() => requestAnimationFrame(() => b.classList.add('snap'))); }
    out.textContent = (r.ok ? '' : 'Not what we said would happen. ') + r.got + '.';
    if (a.fix && r.fixed) fix.textContent = `Do this instead. ${a.fix} ${r.fixed}`;
    tally(); busy = null; a.el.querySelector('button').textContent = 'Run again';
    document.querySelectorAll('.rig button').forEach(q => { q.disabled = false; }); $('all').disabled = false;
  }
  let queue = [];
  $('all').onclick = async () => {
    if (queue.length) { queue = []; return; }
    queue = list.slice(); $('all').textContent = 'Stop';
    while (queue.length) { await run(queue[0]); queue.shift(); await new Promise(r => setTimeout(r, 120)); }
    $('all').textContent = 'Run them all again';
  };
  $('all').disabled = false;

  // ───────── the long tests, from results.json ─────────
  const bolts = n => { let s = '<rect x="1" y="1" width="598" height="18" rx="9" fill="#D3DCE0"/><rect x="1" y="1" width="598" height="18" rx="9" fill="none" stroke="#7F8E98" stroke-opacity=".5"/>'; for (let i = 0; i < 30; i++) s += i < n ? `<circle cx="${i * 19.6 + 16}" cy="10" r="6.4" fill="#D79A2C" stroke="#7A4D0C"/><path d="M${i * 19.6 + 12.5} 11.6l7-3.2" stroke="#5E3B06" stroke-width="1.6"/>` : `<circle cx="${i * 19.6 + 16}" cy="10" r="3.6" fill="#E8EEF0" stroke="#9FB0B8"/>`; return `<svg viewBox="0 0 600 20" role="img" aria-label="${n} of 30">${s}</svg>`; };
  fetch('results.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(d => {
    const T = [['evolver', 'Evolver'], ['cma', 'pycma'], ['de', 'SciPy']], sum = k => d.hard.rows.reduce((a, r) => a + r[k].solved, 0);
    $('hard').innerHTML = d.hard.rows.map(r => `<div class="land"><h3>${r.name}</h3><div class="tools">${T.map(([k, n]) => `<div class="tool"><span>${n}</span>${bolts(r[k].solved)}<b>${r[k].solved}</b></div>`).join('')}</div></div>`).join('');
    $('hardsay').textContent = `Out of 210: Evolver ${sum('evolver')}, pycma ${sum('cma')}, SciPy ${sum('de')}. Plain guessing never got one. The turned egg box beat Evolver every time. And where the ground is smooth, pycma needs about half the tries.`;
    const w = d.walker, top = w.jansenRounded, B = [['His exact lengths', w.jansenExact, '#D3DCE0'], ['His lengths, rounded to whole holes', w.jansenRounded, '#CB2430'], ['Bred in whole holes, middle of 100 runs', w.middleShake, '#E2A32B'], ['Bred in whole holes, best of 100', w.bestShake, '#E2A32B']];
    $('jbars').innerHTML = B.map(([n, v, c]) => `<div><span>${n}</span><b>${v.toFixed(1)} mm</b><i style="width:${v / top * 100}%;background:${c}"></i></div>`).join('') + '<p>He was after more than smoothness. His leg takes longer, higher steps and has crossed real sand.</p>';
    $('real').parentNode.classList.add('scroll');
    const fmt = v => v < 1e-3 ? v.toExponential(4) : v < 1 ? v.toFixed(6) : v.toFixed(v > 100 ? 2 : 4);
    $('real').innerHTML = '<tr><th>Problem</th><th>Best known</th><th>Middle of 50 runs</th><th>Within 0.01%</th></tr>' + Object.entries(d.real).map(([n, r]) => `<tr><td>${n}</td><td>${fmt(r.best)}</td><td>${fmt(r.middle)}</td><td>${r.hit} of ${r.of}</td></tr>`).join('');
    $('walker').textContent = `All ${w.working} runs of ${num(w.tries)} tries found a leg that walks. ${w.smoothUnder5mm} got the shaking under 5 mm, usually after about ${num(w.middleTriesWhenFound)} tries. The worst run ended at ${w.worstShake} mm. The start page replays one quick run on purpose.`;
    $('orders').textContent = `Planks: over ${d.planks.lists} random lists, longest-first used ${num(d.planks.longestFirst)} planks and Evolver ${num(d.planks.bred)}. It saved a plank on ${d.planks.fewer} lists and never used more. ${d.planks.provedFewest} plans are proved to be the fewest possible. Round trip: it found the shortest tour of 52 places in Berlin in ${d.berlin.hit} of ${d.berlin.of} runs. The worst was ${((d.berlin.worst / d.berlin.best - 1) * 100).toFixed(1)}% too long.`;
    $('how').textContent = `${d.date}, ${d.machine}. ${d.hard.note} Tools: ${d.hard.tools.cma}, and ${d.hard.tools.de}.`;
  }).catch(() => { $('hard').innerHTML = '<p class="big">The saved results did not load. Reload the page to try again, or run the live tests above.</p>'; });
  window.__test = { run, done, list };
})();
