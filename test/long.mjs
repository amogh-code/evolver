// node test/long.mjs PART     the long tests behind results.json. Parts: hard, real, walker, orders, planks, export
import { createRequire } from 'module'; import fs from 'fs';
const need = createRequire(import.meta.url), E = need('../evolver.js'), B = need('../benches.js'), W = need('../walker.js'), A = need('../attacks.js');
const part = process.argv[2], PI = Math.PI, mid = a => a.length ? a.slice().sort((x, y) => x - y)[a.length >> 1] : null;
const rnd = seed => { let q = seed; return () => { q = q * 16807 % 2147483647; return q / 2147483647; }; };
const bell = R => Math.sqrt(-2 * Math.log(R())) * Math.cos(2 * PI * R());
// Ten dials. Each run moves the answer somewhere new; "turned" ones also turn the whole landscape, so no dial can be tuned alone.
const D = 10, RUNS = 30, TRIES = 50000, GOOD = 1e-8;
export const LAND = {
  'Smooth bowl, turned and stretched': { half: 5, turn: true, f: z => z.reduce((a, v, i) => a + 10 ** (6 * i / 9) * v * v, 0) },
  'Curved valley (Rosenbrock), turned': { half: 5, turn: true, f: z => { let s = 0; for (let i = 0; i < 9; i++) { const a = z[i] + 1, b = z[i + 1] + 1; s += 100 * (b - a * a) ** 2 + (1 - a) ** 2; } return s; } },
  'Egg box (Rastrigin)': { half: 5, f: z => 100 + z.reduce((a, v) => a + v * v - 10 * Math.cos(2 * PI * v), 0) },
  'Egg box, turned': { half: 5, turn: true, f: z => 100 + z.reduce((a, v) => a + v * v - 10 * Math.cos(2 * PI * v), 0) },
  'Needle in a dish (Ackley), turned': { half: 30, turn: true, f: z => -20 * Math.exp(-0.2 * Math.sqrt(z.reduce((a, v) => a + v * v, 0) / D)) - Math.exp(z.reduce((a, v) => a + Math.cos(2 * PI * v), 0) / D) + 20 + Math.E },
  'Ripples (Griewank), turned': { half: 300, turn: true, f: z => z.reduce((a, v) => a + v * v, 0) / 4000 - z.reduce((a, v, i) => a * Math.cos(v / Math.sqrt(i + 1)), 1) + 1 },
  'Far-off answer (Schwefel)': { half: 500, fixed: true, f: z => 4189.828872724338 - z.reduce((a, v) => a + v * Math.sin(Math.sqrt(Math.abs(v))), 0) }
};
function setup(name, run) {
  const L = LAND[name], R = rnd(1000 + run * 17 + name.length * 101); for (let i = 0; i < 20; i++) R();
  const shift = Array.from({ length: D }, () => L.fixed ? 0 : (R() * 1.2 - 0.6) * L.half);
  let M = Array.from({ length: D }, () => Array.from({ length: D }, () => bell(R)));
  for (let i = 0; i < D; i++) { for (let j = 0; j < i; j++) { const d = M[i].reduce((a, v, k) => a + v * M[j][k], 0); M[i] = M[i].map((v, k) => v - d * M[j][k]); } const n = Math.hypot(...M[i]); M[i] = M[i].map(v => v / n); }
  return { L, shift, M: L.turn ? M : null };
}
const value = ({ L, shift, M }, x) => { let z = x.map((v, i) => v - shift[i]); if (M) z = M.map(r => r.reduce((a, v, k) => a + v * z[k], 0)); return L.f(z); };
const out = {};
if (part === 'export') { fs.writeFileSync(process.argv[3], JSON.stringify(Object.keys(LAND).map(name => ({ name, half: LAND[name].half, runs: Array.from({ length: RUNS }, (_, r) => { const s = setup(name, r); return { shift: s.shift, M: s.M }; }) })))); process.exit(); }
if (part === 'hard') for (const name of Object.keys(LAND)) {
  const t = [], luck = [];
  for (let r = 0; r < RUNS; r++) { const s = setup(name, r), h = s.L.half; const q = await E.breed({ x: Array.from({ length: D }, () => [-h, h]) }, d => value(s, d.x), { goal: 'least', enough: GOOD, tries: TRIES, seed: r + 1 }); if (q.works) t.push(q.tries); }
  out[name] = { solved: t.length, tries: mid(t) }; console.error(name, out[name]);
}
if (part === 'real') {
  const P = {
    'Pressure tank': { ...A.TANK(E), unit: '$' }, 'Welded beam': { ...A.BEAM, unit: '$' },
    'Coil spring': { best: 0.012665233, shape: { d: [0.05, 2], D: [0.25, 1.3], N: [2, 15] }, cost: ({ d, D, N }) => (N + 2) * D * d * d, must: ({ d, D, N }) => [1 - D ** 3 * N / (71785 * d ** 4), (4 * D * D - d * D) / (12566 * (D * d ** 3 - d ** 4)) + 1 / (5108 * d * d) - 1, 1 - 140.45 * d / (D * D * N), (D + d) / 1.5 - 1] },
    'Three-bar frame': { best: 263.895843, shape: { a: [0, 1], b: [0, 1] }, cost: ({ a, b }) => (2 * Math.SQRT2 * a + b) * 100, must: ({ a, b }) => { const s = Math.SQRT2; return [(s * a + b) / (s * a * a + 2 * a * b) * 2 - 2, b / (s * a * a + 2 * a * b) * 2 - 2, 1 / (s * b + a) * 2 - 2]; } },
    'Gear train': { best: 2.700857e-12, shape: { a: E.whole(12, 60), b: E.whole(12, 60), c: E.whole(12, 60), d: E.whole(12, 60) }, cost: ({ a, b, c, d }) => (1 / 6.931 - a * b / (c * d)) ** 2 }
  };
  for (const [name, p] of Object.entries(P)) { const v = [], t = []; for (let s = 1; s <= 50; s++) { const r = await E.breed(p.shape, p.cost, { goal: 'least', must: p.must, tries: 40000, seed: s, enough: p.best * 1.0001 }); if (r.broken === 0) v.push(r.score); if (r.works) t.push(r.tries); } v.sort((a, b) => a - b); out[name] = { best: p.best, got: v[0], middle: mid(v), worst: v.at(-1), hit: t.length, of: 50, tries: mid(t) }; console.error(name, out[name]); }
}
if (part === 'walker') { const from = +process.argv[3], to = +process.argv[4]; out.runs = []; for (let s = from; s < to; s++) { const r = await E.breed(W.shape(E), d => W.shaking(d), { goal: 'least', must: d => W.broken(d), tries: 30000, seed: s, enough: 5 }); out.runs.push([s, r.works ? r.tries : 0, +r.score.toFixed(2), r.broken]); } }
if (part === 'orders') { const v = [], t = []; for (let s = 1; s <= 40; s++) { const r = await E.breed(E.order(52), A.berlin, { goal: 'least', tries: 200000, seed: s, enough: 7542 }); v.push(r.score); if (r.works) t.push(r.tries); } out.berlin = { best: 7542, hit: t.length, of: 40, middle: mid(v), worst: Math.max(...v), tries: mid(t) }; }
if (part === 'planks') { const R = rnd(2024); let mine = 0, plain = 0, sure = 0, plainSure = 0, fewer = 0, more = 0; const N = 500; for (let k = 0; k < N; k++) { const ps = Array.from({ length: 24 }, () => 250 + Math.floor(R() * 1300)), low = B.fewest(ps, 2400, 3), big = ps.slice().sort((a, b) => b - a), f = B.cut(big, 2400, 3).length; const r = await E.breed({ o: E.order(ps) }, d => B.plankScore(d.o, 2400, 3), { goal: 'least', tries: 20000, seed: k, start: { o: big }, enough: d => B.cut(d.o, 2400, 3).length <= low }); const n = B.cut(r.design.o, 2400, 3).length; mine += n; plain += f; sure += n === low; plainSure += f === low; fewer += n < f; more += n > f; } out.planks = { lists: N, longestFirst: plain, bred: mine, provedFewest: sure, longestFirstProved: plainSure, fewer, more }; }
console.log(JSON.stringify(out));
