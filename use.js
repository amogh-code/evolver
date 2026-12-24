(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const EX = {
    'A cardboard box': `// A box that holds 1 litre (1,000 cubic cm), from the least card.
// The answer is a cube, 10 by 10 by 10. Does it find it?
const box = { wide: [2, 40], deep: [2, 40], tall: [2, 40] };
const card = ({ wide: w, deep: d, tall: t }) => 2 * (w*d + w*t + d*t);

// How far short of 1 litre it is. Above 0 breaks the rule.
const short = b => 1000 - b.wide * b.deep * b.tall;

return Evolver.breed(box, card, {
  goal: 'least', must: short, onBetter: show
});`,
    'A seating plan': `// Seat eight people round a table, next to who they like.
const people = ['Asha', 'Ben', 'Chen', 'Dev', 'Ema', 'Farid', 'Gita', 'Hugo'];
const likes = [['Asha', 'Gita'], ['Ben', 'Ema'], ['Chen', 'Hugo'],
  ['Dev', 'Asha'], ['Farid', 'Ben'], ['Gita', 'Chen']];
const apart = [['Dev', 'Gita'], ['Ema', 'Hugo']];

const together = (seats, [a, b]) =>
  [1, 7].includes(Math.abs(seats.indexOf(a) - seats.indexOf(b)));
const happy = seats =>
  likes.filter(p => together(seats, p)).length
  - 3 * apart.filter(p => together(seats, p)).length;

return Evolver.breed(Evolver.order(people), happy, {
  enough: 6, onBetter: show
});`,
    'Lemonade prices': `// Pick a price, cup and spot. We made these numbers up; use your own.
const stand = {
  price: Evolver.whole(10, 200, 5),
  cup: ['small', 'medium', 'large'],
  spot: ['park', 'station', 'school']
};
const crowd = { park: 90, station: 140, school: 110 };
const rent = { park: 400, station: 2600, school: 900 };
const size = { small: 0.8, medium: 1, large: 1.15 };
const cost = { small: 9, medium: 14, large: 21 };

const profit = d => {
  const keen = Math.max(0, 1 - d.price / 160);
  const sold = crowd[d.spot] * size[d.cup] * keen;
  return Math.round(sold * (d.price - cost[d.cup]) - rent[d.spot]);
};
return Evolver.breed(stand, profit, { onBetter: show });`,
    'The best of every kind': `// Not one winner: the strongest beam at every weight.
const beam = { wide: [2, 20], tall: [2, 40] };
const strength = b => b.wide * b.tall ** 2 / 6;
const weight = b => b.wide * b.tall;

const map = await Evolver.variety(beam, strength, {
  kinds: { weight: { of: weight, from: 0, to: 800, boxes: 8 } },
  tries: 4000
});
return map.boxes.sort((a, b) => a.at[0] - b.at[0])
  .map(b => 'weight ' + Math.round(weight(b.design))
    + ', strength ' + Math.round(b.score));`
  };
  const names = Object.keys(EX), box = $('examples');
  names.forEach((n, i) => { const b = document.createElement('button'); b.className = 'btn small tin'; b.textContent = n; b.setAttribute('aria-pressed', !i); b.onclick = () => { box.querySelectorAll('button').forEach(q => q.setAttribute('aria-pressed', q === b)); $('ed').value = EX[n]; points = []; curve.wake(); $('out').className = ''; $('out').textContent = 'Press Run.'; }; box.append(b); });
  $('ed').value = EX[names[0]];

  let points = [];
  const curve = Kit.stage($('curve'), (c, w, h) => {
    const p = points.filter(q => isFinite(q[1]) && !q[2]); if (p.length < 2) return false;
    const lo = Math.min(...p.map(q => q[1])), hi = Math.max(...p.map(q => q[1])), last = Math.log(p[p.length - 1][0] + 1), first = Math.log(p[0][0] + 1);
    const X = t => 8 + (w - 16) * (Math.log(t + 1) - first) / (last - first || 1), Y = v => 10 + (h - 34) * (hi - v) / (hi - lo || 1);
    c.strokeStyle = '#CB2430'; c.lineWidth = 4; c.lineJoin = 'round'; c.beginPath(); p.forEach((q, i) => { if (i) c.lineTo(X(q[0]), Y(p[i - 1][1])); c.lineTo(X(q[0]), Y(q[1])); }); c.stroke();
    Kit.bolt(c, X(p[p.length - 1][0]), Y(p[p.length - 1][1]), 22, { dpr: curve.dpr });
    c.fillStyle = '#13265F'; c.font = '16px Cabin, sans-serif'; c.fillText('Score as it breeds', 8, h - 4);
    return false;
  });
  const tidy = v => JSON.stringify(v, (k, x) => typeof x === 'number' && x % 1 ? +x.toFixed(3) : x, 1).replace(/\n\s+/g, ' ').replace(/\n/g, ' ');
  let stop = null;
  $('run').onclick = async () => {
    const out = $('out'); out.className = ''; out.textContent = 'Breeding'; points = []; $('run').disabled = true;
    const show = n => { points.push([n.tries, n.score, n.broken]); curve.wake(); };
    try {
      const f = new (Object.getPrototypeOf(async function () {}).constructor)('Evolver', 'show', 'console', $('ed').value), logs = [];
      const r = await f(Evolver, show, { log: (...a) => logs.push(a.map(v => typeof v === 'string' ? v : tidy(v)).join(' ')) });
      let text = logs.join('\n');
      if (r && r.history) { text += (text ? '\n\n' : '') + `${tidy(r.design)}\n\nScore ${+Number(r.score).toFixed(3)}\nTries ${r.tries.toLocaleString('en')}\nStopped because: ${r.why}` + (r.sure ? '\nSure: it tried them all' : '') + (r.broken ? `\nStill breaks the rules by ${+r.broken.toFixed(3)}` : ''); points.push([r.tries, r.score, r.broken]); }
      else if (Array.isArray(r)) text += (text ? '\n\n' : '') + r.map(v => typeof v === 'string' ? v : tidy(v)).join('\n');
      else if (r !== undefined) text += (text ? '\n\n' : '') + tidy(r);
      out.textContent = text || 'It ran. Return something to see it here.';
    } catch (e) { out.className = 'err'; out.textContent = `${e.message}${e.code ? `\n(code: ${e.code})` : ''}`; }
    $('run').disabled = false; curve.wake();
  };
  $('run').disabled = false;
  $('ed').addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); $('run').click(); } });
  $('copy').onclick = async () => { const b = $('copy'); try { await navigator.clipboard.writeText($('paste').textContent); b.textContent = 'Copied'; } catch (e) { const s = getSelection(), r = document.createRange(); r.selectNodeContents($('paste')); s.removeAllRanges(); s.addRange(r); b.textContent = 'Selected. Copy it now'; } setTimeout(() => { b.textContent = 'Copy'; }, 2000); };
})();
