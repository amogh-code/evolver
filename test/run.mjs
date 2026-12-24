// node test/run.mjs            every attack on the test page, plus checks of each verb
// node test/run.mjs berlin     only the ones you name
import { createRequire } from 'module';
const need = createRequire(import.meta.url), E = need('../evolver.js'), B = need('../benches.js'), W = need('../walker.js'), A = need('../attacks.js');
const only = process.argv.slice(2); let bad = 0, ran = 0;
const say = (ok, name, text) => { ran++; if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name.padEnd(12)} ${text}`); };
for (const a of A.list) {
  if (only.length && !only.includes(a.id)) continue;
  const t = Date.now();
  try { const r = await a.run(E, () => {}, B, W); say(r.ok, a.id, `${a.expect}: ${r.got}${r.fixed ? ' | ' + a.fix + ' ' + r.fixed : ''} (${Date.now() - t} ms)`); }
  catch (e) { say(false, a.id, (e.code || '') + ' ' + String(e.message).slice(0, 200)); }
}
if (!only.length) {
  const code = async f => { try { await f(); return 'no error'; } catch (e) { return e.code || e.message.slice(0, 80); } };
  const x = { x: [0, 1] }, f = d => d.x;
  // shapes
  const all = { n: [2, 3], w: E.whole(4, 10, 2), log: E.number(1, 1000, { scale: 'log' }), pick: ['a', 'b', 'c'], yes: E.flag(), o: E.order(['p', 'q', 'r']), some: E.some({ v: [0, 1] }, 1, 4), fixed: 7, deep: { a: [[0, 1], 'k'] } };
  const many = E.taste(all, { litter: 500, seed: 3 }).litter;
  say(many.every(d => d.n >= 2 && d.n < 3 && [4, 6, 8, 10].includes(d.w) && d.log >= 1 && d.log <= 1000 && 'abc'.includes(d.pick) && typeof d.yes === 'boolean' && d.o.slice().sort().join('') === 'pqr' && d.some.length >= 1 && d.some.length <= 4 && d.fixed === 7 && d.deep.a[1] === 'k'), 'shapes', '500 designs, every part inside its limits');
  const logs = many.map(d => d.log).sort((a, b) => a - b)[250]; say(logs > 15 && logs < 65, 'log scale', `middle value ${logs.toFixed(0)}, should be near 32`);
  say(new Set(many.map(d => d.o.join(''))).size === 6 && new Set(many.map(d => d.some.length)).size === 4, 'spread', 'all 6 orders and all 4 counts turn up');
  // starting from a design you already have
  const from = { n: 2.5, w: 8, log: 40, pick: 'c', yes: true, o: ['r', 'p', 'q'], some: [{ v: 0.25 }, { v: 0.75 }], fixed: 7, deep: { a: [0.5, 'k'] } };
  const back = E.taste(all, { litter: 2, seed: 1, start: from }).litter[0];
  say(back.w === 8 && back.pick === 'c' && back.yes && back.o.join('') === 'rpq' && back.some.length === 2 && Math.abs(back.some[1].v - 0.75) < 1e-9 && Math.abs(back.log - 40) < 1e-6, 'start', 'a design goes in and comes out the same');
  const better = await E.breed(all, d => d.n, { start: from, tries: 50, seed: 1 }); say(better.score >= 2.5, 'start', 'never ends below where it started');
  // errors
  const codes = { 'bad-shape': () => E.breed({ x: [9, 1] }, f), 'nothing-varies': () => E.breed({ x: 5 }, f), 'no-score': () => E.breed(x), 'bad-option': () => E.breed(x, f, { trys: 5 }), 'bad-start': () => E.breed({ o: E.order(3) }, () => 1, { start: { o: [0, 1] } }), 'no-kinds': () => E.variety(x, f, {}), 'no-pick': async () => E.taste(x).pick(), 'score-waits': async () => [...E.litters(x, async () => 1)] };
  for (const [want, go] of Object.entries(codes)) { const got = await code(go); say(got === want, 'errors', `${want}${got === want ? '' : ' but got ' + got}`); }
  // a score you wait for
  let now = 0, most = 0; const slow = await E.breed({ x: [0, 1], y: [0, 1] }, async d => { most = Math.max(most, ++now); await new Promise(r => setTimeout(r, 1)); now--; return -Math.abs(d.x - 0.3) - Math.abs(d.y - 0.6); }, { together: 8, tries: 2400, seed: 1, enough: -0.02 });
  say(slow.works && most <= 8 && most > 4, 'waiting', `found it with at most ${most} at once`);
  const quick = await E.breed({ x: [0, 1], y: [0, 1] }, d => -Math.abs(d.x - 0.3) - Math.abs(d.y - 0.6), { tries: 2400, seed: 1, enough: -0.02 }); say(quick.tries === slow.tries && quick.score === slow.score, 'waiting', 'same answer as without waiting');
  // stopping, watching, limits
  const stop = new AbortController(); let n = 0; const cut = await E.breed(x, f, { tries: 1e6, signal: stop.signal, onLitter: () => { if (++n === 5) stop.abort(); } }); say(cut.why === 'stopped' && cut.design, 'stop', 'stops when told, and keeps the best so far');
  let count = 0; const exact = await E.breed({ x: [0, 1], y: [0, 1] }, () => (count++, Math.random() * 0), { tries: 777 }); say(count === 777 && exact.tries === 777, 'limit', 'never spends more tries than allowed');
  const watch = []; for (const l of E.litters({ x: [0, 1], y: [0, 1] }, d => d.x + d.y, { tries: 500, seed: 2 })) watch.push(l.score); const same = await E.breed({ x: [0, 1], y: [0, 1] }, d => d.x + d.y, { tries: 500, seed: 2 }); say(watch.every((v, i) => !i || v >= watch[i - 1]) && watch.at(-1) === same.score, 'litters', 'only ever gets better, and ends where breed does');
  // the other verbs
  const v = await E.variety({ x: [0, 1], y: [0, 1] }, d => -((d.x - d.y) ** 2), { kinds: { x: { of: d => d.x, from: 0, to: 1, boxes: 5 }, y: { of: d => d.y, from: 0, to: 1, boxes: 5 } }, tries: 3000, seed: 1 });
  say(v.filled === 25 && v.boxes.every(b => Math.min(4, Math.floor(b.design.x * 5)) === b.at[0]), 'variety', `${v.filled} of 25 boxes, each design in its own box`);
  const t = E.taste({ c: E.oneOf(['red', 'blue', 'green', 'grey']), s: [0, 1] }, { litter: 8, seed: 4 }); for (let r = 0; r < 14; r++) { const l = t.litter, w = l.map((d, i) => [Math.abs(d.s - 0.8) + (d.c === 'blue' ? 0 : 1), i]).sort((a, b) => a[0] - b[0]); t.pick(w[0][1], w[1][1]); } const won = t.litter[0];
  say(won.c === 'blue' && Math.abs(won.s - 0.8) < 0.05, 'taste', `someone who likes blue and 0.8 gets ${won.c} and ${won.s.toFixed(2)} in 14 rounds`);
  const before = JSON.stringify(t.litter); t.pick(0); t.back(); say(JSON.stringify(t.litter) === before, 'taste', 'back returns the litter before');
  const sh = await E.shake({ a: 0.5, b: 0.5 }, { a: [0, 1], b: [0, 1] }, d => -Math.abs(d.a - 0.5) * 100 - Math.abs(d.b - 0.5), { by: 0.02, enough: -1 }); say(sh.weakest === 'a' && sh.holds > 0.3 && sh.holds < 0.7, 'shake', `finds the touchy part, and holds ${Math.round(sh.holds * 100)}%`);
  // the walking machine against Jansen's own numbers
  const J = W.scaled(W.JANSEN, 0.25), r = W.ride(J); say(W.broken(J, r) === 0 && r.bob * W.MM < 1, 'jansen', `his published leg rides within ${(r.bob * W.MM).toFixed(2)} mm of flat`);
  // the picture on the slide page adds up
  const free = (() => { const st = []; const T = B.slideTime(B.SX.slice(1, -1).map(q => q / 2), st); return Math.abs(T - Math.sqrt(2 * 5 / (9.81 * 1))) < 1e-9; })(); say(free, 'slide', 'a straight ramp matches the school formula');
  say(E.version === need('../package.json').version, 'version', E.version);
}
console.log(`${ran - bad} of ${ran} passed`); process.exit(bad ? 1 : 0);
