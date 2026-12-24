/*!
 * Evolver 1.0.0: breeds designs until one works.
 * One file, no dependencies, no network, no AI model. MIT licence.
 * Made by Amogh Sai Krishnan. https://amogh-code.github.io/evolver/
 *
 * Known methods, made easy to plug in. The breeding inside is:
 *   differential evolution, tuned by its own successes (Storn & Price 1997; L-SHADE, Tanabe & Fukunaga 2014),
 *   CMA-ES with growing and shrinking restarts (Hansen & Ostermeier 2001; Hansen 2009),
 *   gene swapping and order crossover (Holland 1975; Davis 1985),
 *   for pure orders, one line that forgives less and less (Kirkpatrick, Gelatt & Vecchi 1983),
 *   "a design that obeys the rules beats one that does not" (Deb 2000),
 *   MAP-Elites for variety (Mouret & Clune 2015), breeding by eye (Dawkins 1986).
 *
 *   const best = await Evolver.breed({ width: [1, 10], legs: Evolver.whole(3, 8) }, d => -Math.abs(d.width * d.legs - 20));
 */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.Evolver = make();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // ───────── errors: a code for programs, a sentence for people ─────────

  function oops(code, message, extra) {
    const e = new Error(message);
    e.name = 'EvolverError'; e.code = code;
    return Object.assign(e, extra);
  }

  // ───────── luck: the same seed gives the same run, in every browser ─────────
  // Only + - * / and sqrt are exact in every browser, so ln and exp are done by hand.

  const LN2 = 0.6931471805599453, bits = new DataView(new ArrayBuffer(8));
  function ln(x) {
    bits.setFloat64(0, x);
    const hi = bits.getUint32(0);
    let e = (hi >>> 20) - 1023;
    bits.setUint32(0, (hi & 0xfffff) | 0x3ff00000);
    let m = bits.getFloat64(0);
    if (m > 1.4142135623730951) { m /= 2; e++; }
    const s = (m - 1) / (m + 1), q = s * s;
    let t = 0;
    for (let k = 21; k > 0; k -= 2) t = t * q + 1 / k;
    return 2 * s * t + e * LN2;
  }
  function exp(x) {
    if (x > 700) x = 700;
    if (x < -700) return 0;
    const k = Math.round(x / LN2), r = x - k * LN2;
    let t = 1;
    for (let i = 14; i > 0; i--) t = 1 + t * r / i;
    bits.setUint32(0, (k + 1023) << 20); bits.setUint32(4, 0);
    return t * bits.getFloat64(0);
  }

  function Luck(seed) {
    let h = 2166136261;
    for (const c of String(seed)) h = Math.imul(h ^ c.codePointAt(0), 16777619);
    let a = h | 0, b = 0x9e3779b9 | 0, c = 0x243f6a88 | 0, d = 0xb7e15162 | 0, spare = null;
    function next() { // sfc32
      const t = (a + b | 0) + d | 0;
      d = d + 1 | 0; a = b ^ b >>> 9; b = c + (c << 3) | 0;
      c = c << 21 | c >>> 11; c = c + t | 0;
      return (t >>> 0) / 4294967296;
    }
    for (let i = 0; i < 16; i++) next();
    const luck = {
      next,
      int: n => Math.floor(next() * n),
      bell() {
        if (spare !== null) { const s = spare; spare = null; return s; }
        let u, v, s;
        do { u = 2 * next() - 1; v = 2 * next() - 1; s = u * u + v * v; } while (s >= 1 || s === 0);
        const f = Math.sqrt(-2 * ln(s) / s);
        spare = v * f;
        return u * f;
      },
      shuffle(n) {
        const p = Array.from({ length: n }, (_, i) => i);
        for (let i = n - 1; i > 0; i--) { const j = luck.int(i + 1), t = p[i]; p[i] = p[j]; p[j] = t; }
        return p;
      }
    };
    return luck;
  }

  // ───────── the shape: what may vary, and how far ─────────

  const TAG = '__evolver';
  const number = (min, max, o = {}) => ({ [TAG]: 'number', min, max, step: o.step, log: o.scale === 'log' });
  const whole = (min, max, step = 1) => ({ [TAG]: 'whole', min, max, step });
  const oneOf = options => ({ [TAG]: 'oneOf', options });
  const flag = () => oneOf([false, true]);
  const order = of => ({ [TAG]: 'order', of });
  const some = (shape, min, max) => ({ [TAG]: 'some', shape, min, max });

  // Turns a shape into a flat row of genes, and a genome back into a design.
  // A genome is { x, o }: x holds one number from 0 to 1 per gene, o holds the orders.
  function Space(shape) {
    const genes = [], orders = [];

    function read(s, path) {
      const at = path || 'the shape';
      if (s && s[TAG]) {
        const kind = s[TAG];
        if (kind === 'number' || kind === 'whole') {
          if (!isFinite(s.min) || !isFinite(s.max) || !(s.min <= s.max)) throw oops('bad-shape', `${at} needs a smallest and a largest number, smallest first.`);
          if (s.min === s.max) return () => s.min;
          if (s.log && !(s.min > 0)) throw oops('bad-shape', `${at} uses a log scale, so its smallest number must be above 0.`);
          const step = s.step;
          if (step !== undefined && !(step > 0)) throw oops('bad-shape', `${at} needs a step above 0.`);
          const i = genes.length;
          if (step) {
            const cells = Math.floor((s.max - s.min) / step + 1e-9) + 1;
            const tidy = v => Number(v.toPrecision(12));
            genes.push({ path, kind: 'step', cells, encode: v => (Math.round((v - s.min) / step) + 0.5) / cells });
            return g => tidy(s.min + step * cell(g.x[i], cells));
          }
          const lo = s.log ? ln(s.min) : s.min, hi = s.log ? ln(s.max) : s.max;
          genes.push({ path, kind: 'free', cells: 0, encode: v => ((s.log ? ln(v) : v) - lo) / (hi - lo) });
          return s.log
            ? g => Math.min(s.max, Math.max(s.min, exp(lo + g.x[i] * (hi - lo))))
            : g => lo + g.x[i] * (hi - lo);
        }
        if (kind === 'oneOf') {
          if (!Array.isArray(s.options) || !s.options.length) throw oops('bad-shape', `${at} needs a list with at least one option.`);
          const opts = s.options.slice(), i = genes.length;
          if (opts.length === 1) return () => opts[0];
          genes.push({ path, kind: 'pick', cells: opts.length, encode: v => (Math.max(0, opts.indexOf(v)) + 0.5) / opts.length });
          return g => opts[cell(g.x[i], opts.length)];
        }
        if (kind === 'order') {
          const list = typeof s.of === 'number' ? Array.from({ length: s.of }, (_, k) => k) : s.of && Array.from(s.of);
          if (!list || !list.length) throw oops('bad-shape', `${at} needs a list to put in order, or how many things there are.`);
          const i = orders.length;
          orders.push({ path, n: list.length, encode: v => { const left = list.slice().map((x, k) => [x, k]); return v.map(x => { const f = left.findIndex(p => p[0] === x); return f < 0 ? -1 : left.splice(f, 1)[0][1]; }); } });
          return g => g.o[i].map(k => list[k]);
        }
        if (kind === 'some') {
          if (!(s.min >= 0) || !(s.max >= s.min) || s.max % 1 || s.min % 1) throw oops('bad-shape', `${at} needs how few and how many, as whole numbers.`);
          const count = read(whole(s.min, s.max), path + '.count');
          const slots = Array.from({ length: s.max }, (_, k) => read(s.shape, `${path}[${k}]`));
          return g => slots.slice(0, count(g)).map(f => f(g));
        }
      }
      if (Array.isArray(s)) {
        if (s.length === 2 && typeof s[0] === 'number' && typeof s[1] === 'number') return read(number(s[0], s[1]), path);
        if (s.length && s.every(v => v === null || typeof v !== 'object')) return read(oneOf(s), path);
        const parts = s.map((v, k) => read(v, `${path}[${k}]`));
        return g => parts.map(f => f(g));
      }
      if (s && typeof s === 'object') {
        const keys = Object.keys(s), parts = keys.map(k => read(s[k], path ? `${path}.${k}` : k));
        return g => { const d = {}; for (let k = 0; k < keys.length; k++) d[keys[k]] = parts[k](g); return d; };
      }
      if (typeof s === 'function' || s === undefined) throw oops('bad-shape', `${at} is ${s === undefined ? 'empty' : 'a function'}. Give a range like [1, 10], a list of options, or a fixed value.`);
      return () => s; // a fixed value
    }

    if (!shape || typeof shape !== 'object') throw oops('bad-shape', 'The first thing to give is a shape, such as { width: [1, 10], legs: Evolver.whole(3, 8) }.');
    const decode = read(shape, '');
    if (!genes.length && !orders.length) throw oops('nothing-varies', 'Nothing in this shape can change, so there is nothing to breed.');

    let size = 1;
    for (const g of genes) size *= g.cells || Infinity;
    for (const o of orders) for (let k = 2; k <= o.n; k++) size *= k;

    // Reads a finished design back into genes, so you can start from one you already have.
    function encode(design) {
      const dig = path => path.split(/[.[\]]+/).filter(Boolean).reduce((v, k) => v == null ? undefined : k === 'count' && Array.isArray(v) ? v.length : v[k], design);
      const x = Float64Array.from(genes, g => { const v = dig(g.path); return v === undefined ? 0.5 : Math.min(1 - 1e-12, Math.max(0, g.encode(v))); });
      const o = orders.map(r => {
        const v = r.path ? dig(r.path) : design, p = Array.isArray(v) && v.length === r.n ? r.encode(v) : null;
        if (!p || p.includes(-1)) throw oops('bad-start', `The design to start from does not fit the shape at ${r.path || 'the order'}.`);
        return p;
      });
      if (x.some(v => v !== v)) throw oops('bad-start', 'The design to start from does not fit the shape.');
      return { x, o };
    }

    return {
      genes, orders, size, decode, encode,
      finite: size < Infinity,
      random: luck => ({ x: Float64Array.from(genes, () => luck.next()), o: orders.map(r => luck.shuffle(r.n)) }),
      key: g => genes.map((q, i) => cell(g.x[i], q.cells)).join() + '|' + g.o.map(p => p.join()).join('|'),
      nth(k) { // the k-th design of all there are, for small shapes
        const x = Float64Array.from(genes, q => { const c = k % q.cells; k = Math.floor(k / q.cells); return (c + 0.5) / q.cells; });
        const o = orders.map(r => { const left = Array.from({ length: r.n }, (_, i) => i), p = []; for (let n = r.n; n > 0; n--) { const c = k % n; k = Math.floor(k / n); p.push(left.splice(c, 1)[0]); } return p; });
        return { x, o };
      },
      // Which parent each part came from: 'mum', 'dad' or 'new'.
      from(child) {
        const out = {};
        if (!child.mum) return out;
        const same = (q, i, a, b) => q.cells ? cell(a.x[i], q.cells) === cell(b.x[i], q.cells) : Math.abs(a.x[i] - b.x[i]) < 1e-9;
        genes.forEach((q, i) => { out[q.path] = same(q, i, child.g, child.mum) ? 'mum' : child.dad && same(q, i, child.g, child.dad) ? 'dad' : 'new'; });
        orders.forEach((q, i) => { out[q.path] = child.g.o[i].every((v, k) => v === child.mum.o[i][k]) ? 'mum' : child.dad && child.g.o[i].every((v, k) => v === child.dad.o[i][k]) ? 'dad' : 'new'; });
        return out;
      }
    };
  }
  const cell = (x, cells) => { const c = Math.floor(x * cells); return c < 0 ? 0 : c >= cells ? cells - 1 : c; };

  // ───────── judging ─────────

  // Everything inside breeds towards a low cost. A design that breaks fewer rules always beats one that breaks more.
  const better = (a, b) => a.broken !== b.broken ? a.broken < b.broken : a.cost < b.cost;
  const byGood = (a, b) => a.broken !== b.broken ? (a.broken < b.broken ? -1 : 1) : a.cost - b.cost;

  function Judge(space, score, o) {
    if (typeof score !== 'function') throw oops('no-score', 'The second thing to give is a function that takes a design and returns a number: how good it is.');
    if (o.must !== undefined && typeof o.must !== 'function') throw oops('bad-option', 'must is a function: it takes a design and returns true, or how badly it breaks the rules.');
    const goal = o.goal || 'most';
    if (goal !== 'most' && goal !== 'least') throw oops('bad-option', "goal is 'most' (a high score is good) or 'least' (a low score is good).");
    const sign = goal === 'least' ? 1 : -1;
    const call = (f, what, ...args) => { try { return f(...args); } catch (cause) { throw oops('score-failed', `Your ${what} function stopped with "${cause && cause.message}". Return null for a design that does not work at all.`, { cause, design: args[0] }); } };

    function verdict(child, value) {
      const none = value === null || value === undefined || value === false;
      if (!none && typeof value !== 'number') throw oops('bad-score', `The score has to be a number. It was ${typeof value === 'object' ? 'an object' : `a ${typeof value}`}.`, { design: child.design });
      if (none || !isFinite(value)) { child.cost = Infinity; child.broken = Infinity; child.score = null; return child; }
      child.score = value; child.cost = sign * value; child.broken = 0;
      if (o.must) {
        const m = call(o.must, 'must', child.design, value);
        const list = Array.isArray(m) ? m : [m];
        for (const r of list) child.broken += r === true ? 0 : r === false ? 1 : r > 0 ? r : r <= 0 ? 0 : Infinity;
      }
      return child;
    }
    return {
      sign,
      now(child) {
        child.design = space.decode(child.g);
        const v = call(score, 'score', child.design);
        if (v && typeof v.then === 'function') throw oops('score-waits', 'This score has to be waited for (it returns a promise). Use Evolver.breed, which can wait. Evolver.litters cannot.');
        return verdict(child, v);
      },
      // Scores a litter. Returns a promise only when the score itself does.
      many(children, together) {
        const waits = [];
        for (let i = 0; i < children.length; i++) {
          const c = children[i];
          c.design = space.decode(c.g);
          const v = call(score, 'score', c.design);
          if (v && typeof v.then === 'function') {
            waits.push([c, v]);
            if (waits.length >= together) return finish(children, i + 1, waits, together);
          } else verdict(c, v);
        }
        return waits.length ? finish(children, children.length, waits, together) : null;
      },
      works(c) {
        if (c.broken > 0) return false;
        if (o.enough === undefined) return false;
        if (typeof o.enough === 'function') return !!call(o.enough, 'enough', c.design, c.score);
        return sign * c.score <= sign * o.enough;
      }
    };
    async function finish(children, i, waits, together) {
      for (;;) {
        await Promise.all(waits.map(async ([c, p]) => {
          let v;
          try { v = await p; } catch (cause) { throw oops('score-failed', `Your score function stopped with "${cause && cause.message}". Return null for a design that does not work at all.`, { cause, design: c.design }); }
          verdict(c, v);
        }));
        waits = [];
        if (i >= children.length) return;
        for (; i < children.length && waits.length < together; i++) {
          const c = children[i];
          c.design = space.decode(c.g);
          waits.push([c, call(score, 'score', c.design)]);
        }
      }
    }
  }

  // ───────── changing orders ─────────

  const ORDER_MOVES = 4;
  function changeOrder(p, dad, luck, move) {
    const n = p.length;
    if (n < 2) return p.slice();
    let i = luck.int(n), j = luck.int(n);
    if (i === j) j = (i + 1) % n;
    if (i > j) { const t = i; i = j; j = t; }
    if (move === 0) { // turn a stretch round
      const q = p.slice();
      for (let a = i, b = j; a < b; a++, b--) { const t = q[a]; q[a] = q[b]; q[b] = t; }
      return q;
    }
    if (move === 1) { // move a short stretch somewhere else, sometimes turned round
      const len = 1 + luck.int(Math.min(3, n - 1)), at = luck.int(n - len + 1), q = p.slice();
      const cut = q.splice(at, len);
      if (luck.next() < 0.5) cut.reverse();
      q.splice(luck.int(q.length + 1), 0, ...cut);
      return q;
    }
    if (move === 2 || !dad) { const q = p.slice(), t = q[i]; q[i] = q[j]; q[j] = t; return q; } // swap two
    const keep = new Uint8Array(n), q = new Array(n); // keep a stretch of mum, fill the rest in dad's order
    for (let k = i; k <= j; k++) { q[k] = p[k]; keep[p[k]] = 1; }
    let at = 0;
    for (let k = 0; k < n; k++) if (!keep[dad[k]]) { if (at === i) at = j + 1; q[at++] = dad[k]; }
    return q;
  }

  // Learns which kind of change has been paying off lately.
  function Habits(n, floor) {
    const win = new Array(n).fill(1), use = new Array(n).fill(2);
    return {
      pick(luck) {
        let sum = 0;
        const w = win.map((v, i) => { const r = floor + v / use[i]; sum += r; return r; });
        let r = luck.next() * sum;
        for (let i = 0; i < n; i++) if ((r -= w[i]) <= 0) return i;
        return n - 1;
      },
      tell(i, won) { use[i]++; if (won) win[i]++; if (use[i] > 400) { use[i] /= 2; win[i] /= 2; } }
    };
  }

  // ───────── team one: the herd. Mums and dads, swapped parts, small surprises ─────────

  function Herd(space, luck, plan, firsts) {
    const D = space.genes.length, O = space.orders.length;
    const free = D && !space.genes.some(g => g.kind === 'pick');
    let N, N0, herd, archive, memF, memC, slot, used, waiting, stale, ways, moves, budget = plan;

    function begin(seeds) {
      const want = D ? Math.round(18 * D) : 24;
      N0 = N = Math.max(8, Math.min(want, 300, Math.ceil(budget / (D ? 25 : 60))));
      herd = []; archive = []; memF = new Array(6).fill(0.5); memC = new Array(6).fill(0.8); slot = 0; used = 0; stale = 0;
      ways = Habits(2, 0.1); moves = Array.from({ length: O }, () => Habits(ORDER_MOVES, 0.03));
      waiting = Array.from({ length: N }, (_, i) => ({ g: seeds && seeds[i] || space.random(luck) }));
    }
    begin(firsts);

    function child(i, ranked) {
      const mum = herd[i], c = { slot: i, mum: mum.g, pMum: mum };
      const top = Math.max(2, Math.round(N * (0.2 - 0.12 * Math.min(1, used / budget))));
      const dad = ranked[luck.int(Math.min(top, N))];
      c.dad = dad.g;
      const x = Float64Array.from(mum.g.x);
      const touchX = D && (!O || luck.next() < 0.7);
      const touchO = O && (!touchX || luck.next() < 0.5);
      if (touchX) {
        c.way = ways.pick(luck);
        if (c.way === 0) { // step towards a good one, plus the difference between two others
          const m = luck.int(6);
          let F; do { F = memF[m] + 0.1 * luck.bell() / (Math.abs(luck.bell()) + 1e-9); } while (F <= 0);
          if (F > 1) F = 1;
          const CR = Math.min(1, Math.max(0, memC[m] + 0.1 * luck.bell()));
          let r1; do r1 = luck.int(N); while (r1 === i && N > 1);
          let r2; do r2 = luck.int(N + archive.length); while ((r2 === i || r2 === r1) && N + archive.length > 2);
          const a = dad.g.x, b = herd[r1].g.x, d = (r2 < N ? herd[r2].g : archive[r2 - N]).x, must = luck.int(D);
          for (let k = 0; k < D; k++) if (k === must || luck.next() < CR) {
            if (space.genes[k].kind === 'pick') { if (luck.next() < 0.5) x[k] = (luck.next() < F ? a : b)[k]; continue; }
            let v = x[k] + F * (a[k] - x[k]) + F * (b[k] - d[k]);
            if (v < 0) v = x[k] / 2; else if (v >= 1) v = (x[k] + 1) / 2;
            x[k] = v;
          }
          c.F = F; c.CR = CR;
        } else { // swap whole parts with dad
          const share = luck.next() * 0.6;
          for (let k = 0; k < D; k++) if (luck.next() < share) x[k] = dad.g.x[k];
        }
        const chance = (c.way ? 1.3 : 0.15) / D; // small surprises
        for (let k = 0; k < D; k++) if (luck.next() < chance) {
          const q = space.genes[k];
          if (q.kind === 'pick' || luck.next() < 0.1) x[k] = luck.next();
          else if (q.cells) x[k] = Math.min(1 - 1e-12, Math.max(0, x[k] + (luck.next() < 0.5 ? -1 : 1) * (1 + luck.int(luck.next() < 0.7 ? 1 : 3)) / q.cells));
          else { const r = luck.next(), v = x[k] + luck.bell() * 0.3 * r * r * r; x[k] = v < 0 ? x[k] / 2 : v >= 1 ? (x[k] + 1) / 2 : v; }
        }
      }
      const o = mum.g.o.slice();
      if (touchO) {
        const k = luck.int(O), move = moves[k].pick(luck);
        o[k] = changeOrder(o[k], dad !== mum ? dad.g.o[k] : null, luck, move);
        c.move = [k, move];
      }
      c.g = { x, o };
      return c;
    }

    return {
      name: 'herd',
      ask() {
        if (waiting) return waiting;
        const ranked = herd.slice().sort(byGood), out = [];
        for (let i = 0; i < herd.length; i++) out.push(child(i, ranked));
        return out;
      },
      tell(litter, repeats) {
        used += litter.length - repeats;
        if (waiting) { herd = litter.slice(); waiting = null; return; }
        let won = 0;
        const sF = [], sC = [], sW = [];
        for (const c of litter) {
          const mum = c.pMum, up = better(c, mum);
          if (c.way !== undefined) ways.tell(c.way, up);
          if (c.move) moves[c.move[0]].tell(c.move[1], up);
          if (up) {
            won++;
            if (c.F !== undefined) { sF.push(c.F); sC.push(c.CR); const w = c.broken === mum.broken ? mum.cost - c.cost : mum.broken - c.broken; sW.push(isFinite(w) ? w : 1); }
            if (D) archive.push(mum.g);
          }
          if (up || (c.broken === mum.broken && c.cost === mum.cost)) herd[c.slot] = c;
          c.pMum = null;
        }
        if (sF.length) {
          let w = 0, f1 = 0, f2 = 0, c1 = 0, c2 = 0;
          const total = sW.reduce((a, b) => a + b, 0) || 1;
          for (let i = 0; i < sF.length; i++) { w = sW[i] / total || 1 / sF.length; f1 += w * sF[i]; f2 += w * sF[i] * sF[i]; c1 += w * sC[i]; c2 += w * sC[i] * sC[i]; }
          memF[slot] = f2 / f1 || 0.5; memC[slot] = c1 ? c2 / c1 : 0; slot = (slot + 1) % 6;
        }
        // the herd shrinks as its share of tries is used up, so the last tries go into the best
        const goal = Math.max(D ? 6 : 4, Math.round(N0 - (N0 - (D ? 6 : 4)) * Math.min(1, used / budget)));
        if (goal < N) { herd.sort(byGood); herd.length = N = goal; }
        while (archive.length > 2.6 * N) archive.splice(luck.int(archive.length), 1);

        stale = won ? 0 : stale + 1;
        const lead = herd.reduce((a, b) => better(b, a) ? b : a), last = herd.reduce((a, b) => better(a, b) ? b : a);
        const flat = lead.broken === last.broken && last.cost - lead.cost <= 1e-13 * (1 + Math.abs(lead.cost));
        const patience = O ? 40 + 12 * space.orders.reduce((s, r) => s + r.n, 0) : 60 + (space.finite ? 0 : 60);
        if ((flat && stale > (free ? 4 : 25)) || stale > patience) return 'stuck';
        if (used >= budget * 1.05) return 'stuck';
      },
      again(tries) { budget = tries; begin(null); }
    };
  }

  // ───────── team three, for pure orders: one line, each child from the last, forgiving at first and stricter later ─────────

  function Line(space, luck, total, first, lines) {
    const O = space.orders.length;
    let cycle = 0, plan, t, warm, last, seen, heat, moves;
    function begin(g) {
      plan = Math.max(20, Math.floor(total * [0.12, 0.3, 0.58][cycle % 3]));
      warm = Math.max(4, Math.min(100, Math.floor(plan * 0.03)));
      t = 0; last = null; seen = []; heat = null;
      moves = Array.from({ length: O }, () => Habits(3, 0.05));
      last = Array.from({ length: lines }, () => ({ g: g || space.random(luck), broken: Infinity, cost: Infinity }));
    }
    begin(first);
    const middle = a => { a = a.filter(v => v > 0 && v < Infinity).sort((x, y) => x - y); return a.length ? a[a.length >> 1] : 0; };
    return {
      name: 'line',
      ask() {
        if (!t) return last.map(c => ({ g: c.g, line: true }));
        return last.map((mum, i) => {
          const k = luck.int(O), move = moves[k].pick(luck), o = mum.g.o.slice();
          o[k] = changeOrder(o[k], null, luck, move);
          return { g: { x: mum.g.x, o }, mum: mum.g, slot: i, move: [k, move] };
        });
      },
      tell(litter) {
        if (!t) { last = litter.slice(); t = 1; return; }
        t += litter.length;
        if (t < warm) { for (const c of litter) seen.push([Math.abs(c.cost - last[c.slot].cost), Math.abs(c.broken - last[c.slot].broken)]); if (last[0].broken === Infinity) for (const c of litter) if (better(c, last[c.slot])) last[c.slot] = c; return; }
        if (!heat) heat = [middle(seen.map(v => v[0])), middle(seen.map(v => v[1]))];
        const cool = 0.2 * exp(ln(0.02) * Math.min(1, (t - warm) / (plan - warm)));
        for (const c of litter) {
          const mum = last[c.slot], up = better(c, mum);
          moves[c.move[0]].tell(c.move[1], up);
          const worse = c.broken === mum.broken ? [c.cost - mum.cost, heat[0]] : [c.broken - mum.broken, heat[1]];
          if (up || worse[0] === 0 || (worse[0] < Infinity && worse[1] > 0 && luck.next() < exp(-worse[0] / (worse[1] * cool)))) last[c.slot] = c;
        }
        if (t >= plan) return 'stuck';
      },
      again() { cycle++; begin(null); }
    };
  }

  // ───────── team two, for pure numbers: the cloud. Learns the lie of the land and slides downhill ─────────

  function Cloud(space, luck, first) {
    const n = space.genes.length, narrow = n > 80;
    const base = 4 + Math.floor(3 * ln(n));
    let L, mu, W, mueff, cs, ds, cc, c1, cmu, chi;
    let m, s, C, B, E, ps, pc, gen, age, recent, stale, bigRuns = 0, spentBig = 0, spentSmall = 0, big = true, here = 0, ys, bestHere;

    function setup(size, sigma, mean) {
      L = size; mu = L >> 1;
      W = Array.from({ length: mu }, (_, i) => ln(mu + 0.5) - ln(i + 1));
      const sum = W.reduce((a, b) => a + b, 0); W = W.map(w => w / sum);
      mueff = 1 / W.reduce((a, b) => a + b * b, 0);
      cs = (mueff + 2) / (n + mueff + 5);
      ds = 1 + 2 * Math.max(0, Math.sqrt((mueff - 1) / (n + 1)) - 1) + cs;
      cc = (4 + mueff / n) / (n + 4 + 2 * mueff / n);
      c1 = 2 / ((n + 1.3) * (n + 1.3) + mueff);
      cmu = Math.min(1 - c1, 2 * (mueff - 2 + 1 / mueff) / ((n + 2) * (n + 2) + mueff));
      if (narrow) { const f = (n + 2) / 3; c1 = Math.min(1, c1 * f); cmu = Math.min(1 - c1, cmu * f); }
      chi = Math.sqrt(n) * (1 - 1 / (4 * n) + 1 / (21 * n * n));
      m = mean || Float64Array.from({ length: n }, () => 0.15 + 0.7 * luck.next());
      s = sigma; ps = new Float64Array(n); pc = new Float64Array(n); gen = 0; age = 0; recent = []; stale = 0; here = 0; bestHere = null;
      E = new Float64Array(n).fill(1);
      if (narrow) C = new Float64Array(n).fill(1);
      else { C = eye(n); B = eye(n); }
    }
    setup(base, first ? 0.15 : 0.3, first && Float64Array.from(first.x));

    const fold = v => { v = Math.abs(v) % 2; return v >= 1 ? Math.min(2 - v, 1 - 1e-12) : v; }; // walls act as mirrors
    return {
      name: 'cloud',
      ask() {
        ys = [];
        const out = [];
        for (let k = 0; k < L; k++) {
          const z = new Float64Array(n), y = new Float64Array(n);
          for (let i = 0; i < n; i++) z[i] = E[i] * luck.bell();
          if (narrow) y.set(z);
          else for (let i = 0; i < n; i++) { const row = B[i]; let t = 0; for (let j = 0; j < n; j++) t += row[j] * z[j]; y[i] = t; }
          const x = new Float64Array(n);
          for (let i = 0; i < n; i++) x[i] = fold(m[i] + s * y[i]);
          out.push({ g: { x, o: [] }, k });
          ys.push(y);
        }
        return out;
      },
      tell(litter, repeats) {
        here += litter.length - repeats; gen++;
        const rank = litter.slice().sort((a, b) => byGood(a, b) || a.k - b.k), dy = new Float64Array(n);
        for (let i = 0; i < mu; i++) { const y = ys[rank[i].k]; for (let j = 0; j < n; j++) dy[j] += W[i] * y[j]; }
        for (let j = 0; j < n; j++) m[j] += s * dy[j];
        // C^-1/2 * dy
        const u = new Float64Array(n), v = new Float64Array(n);
        if (narrow) for (let i = 0; i < n; i++) v[i] = dy[i] / E[i];
        else {
          for (let j = 0; j < n; j++) { let t = 0; for (let i = 0; i < n; i++) t += B[i][j] * dy[i]; u[j] = t / E[j]; }
          for (let i = 0; i < n; i++) { let t = 0; const row = B[i]; for (let j = 0; j < n; j++) t += row[j] * u[j]; v[i] = t; }
        }
        const a = Math.sqrt(cs * (2 - cs) * mueff);
        let norm = 0;
        for (let i = 0; i < n; i++) { ps[i] = (1 - cs) * ps[i] + a * v[i]; norm += ps[i] * ps[i]; }
        norm = Math.sqrt(norm);
        const wane = 1 - exp(2 * gen * ln(1 - cs)), hs = norm / Math.sqrt(wane) < (1.4 + 2 / (n + 1)) * chi ? 1 : 0;
        const b = Math.sqrt(cc * (2 - cc) * mueff);
        for (let i = 0; i < n; i++) pc[i] = (1 - cc) * pc[i] + hs * b * dy[i];
        const keep = 1 - c1 - cmu + (1 - hs) * c1 * cc * (2 - cc);
        if (narrow) for (let i = 0; i < n; i++) { let t = keep * C[i] + c1 * pc[i] * pc[i]; for (let k = 0; k < mu; k++) { const y = ys[rank[k].k][i]; t += cmu * W[k] * y * y; } C[i] = t; }
        else for (let i = 0; i < n; i++) { const row = C[i]; for (let j = 0; j <= i; j++) { let t = keep * row[j] + c1 * pc[i] * pc[j]; for (let k = 0; k < mu; k++) { const y = ys[rank[k].k]; t += cmu * W[k] * y[i] * y[j]; } row[j] = t; C[j][i] = t; } }
        s *= exp(Math.min(1, cs / ds * (norm / chi - 1)));

        age += L;
        let bad = false;
        if (narrow) { for (let i = 0; i < n; i++) E[i] = Math.sqrt(C[i]); }
        else if (age > L / (c1 + cmu) / n / 10) {
          age = 0;
          const e = eigen(C, n);
          B = e.vectors;
          let lo = Infinity, hi = 0;
          for (let i = 0; i < n; i++) { const q = e.values[i]; if (!(q > 0)) bad = true; if (q < lo) lo = q; if (q > hi) hi = q; E[i] = Math.sqrt(Math.max(q, 1e-300)); }
          if (hi > 1e14 * lo) bad = true;
        }
        let wide = 0, step = true;
        for (let i = 0; i < n; i++) {
          const sd = s * Math.sqrt(narrow ? C[i] : C[i][i]), q = space.genes[i].cells;
          if (q && sd < 0.25 / q) { m[i] = fold(m[i]); if (narrow) C[i] *= 1.4; else C[i][i] *= 1.4; } // whole numbers must keep being able to change
          if (!q) step = false;
          if (sd > wide) wide = sd;
          if (Math.abs(m[i]) > 4) m[i] = fold(m[i]);
        }
        const lead = rank[0], worst = rank[mu - 1];
        if (!bestHere || better(lead, bestHere)) { bestHere = lead; stale = 0; } else stale++;
        recent.push(lead.cost); if (recent.length > 10 + Math.ceil(30 * n / L)) recent.shift();
        const lo = Math.min(...recent), hi = Math.max(...recent), sameRules = lead.broken === worst.broken;
        const flat = recent.length >= 10 + Math.ceil(30 * n / L) && sameRules && hi - lo <= 1e-14 * (1 + Math.abs(lo)) && worst.cost - lead.cost <= 1e-14 * (1 + Math.abs(lo));
        if (bad || flat || s !== s || (!step && wide < 1e-13) || wide > 50 || stale > 120 + 30 * n * base / L * (step ? 0.5 : 1)) return 'stuck';
      },
      // Restarts swap between a bigger and bigger cloud, and quick small ones.
      again() {
        if (big) spentBig += here; else spentSmall += here;
        big = spentBig <= spentSmall;
        const grow = 1 << Math.min(8, bigRuns + (big ? 1 : 0));
        if (big) { bigRuns++; setup(base * grow, 0.3); }
        else { const u = luck.next(); setup(Math.max(base, Math.floor(base * exp(ln(Math.max(1, grow / 2)) * u * u))), 0.3 * exp(-4.6 * luck.next())); }
      }
    };
  }
  const eye = n => Array.from({ length: n }, (_, i) => { const r = new Float64Array(n); r[i] = 1; return r; });

  // Eigenvectors of a symmetric table: Householder, then QL (after EISPACK tred2 and tql2).
  function eigen(A, n) {
    const V = A.map(r => Float64Array.from(r)), d = new Float64Array(n), e = new Float64Array(n);
    for (let j = 0; j < n; j++) d[j] = V[n - 1][j];
    for (let i = n - 1; i > 0; i--) {
      let scale = 0, h = 0;
      for (let k = 0; k < i; k++) scale += Math.abs(d[k]);
      if (scale === 0) { e[i] = d[i - 1]; for (let j = 0; j < i; j++) { d[j] = V[i - 1][j]; V[i][j] = 0; V[j][i] = 0; } }
      else {
        for (let k = 0; k < i; k++) { d[k] /= scale; h += d[k] * d[k]; }
        let f = d[i - 1], g = Math.sqrt(h); if (f > 0) g = -g;
        e[i] = scale * g; h -= f * g; d[i - 1] = f - g;
        for (let j = 0; j < i; j++) e[j] = 0;
        for (let j = 0; j < i; j++) { f = d[j]; V[j][i] = f; g = e[j] + V[j][j] * f; for (let k = j + 1; k <= i - 1; k++) { g += V[k][j] * d[k]; e[k] += V[k][j] * f; } e[j] = g; }
        f = 0;
        for (let j = 0; j < i; j++) { e[j] /= h; f += e[j] * d[j]; }
        const hh = f / (h + h);
        for (let j = 0; j < i; j++) e[j] -= hh * d[j];
        for (let j = 0; j < i; j++) { f = d[j]; g = e[j]; for (let k = j; k <= i - 1; k++) V[k][j] -= f * e[k] + g * d[k]; d[j] = V[i - 1][j]; V[i][j] = 0; }
      }
      d[i] = h;
    }
    for (let i = 0; i < n - 1; i++) {
      V[n - 1][i] = V[i][i]; V[i][i] = 1;
      const h = d[i + 1];
      if (h !== 0) {
        for (let k = 0; k <= i; k++) d[k] = V[k][i + 1] / h;
        for (let j = 0; j <= i; j++) { let g = 0; for (let k = 0; k <= i; k++) g += V[k][i + 1] * V[k][j]; for (let k = 0; k <= i; k++) V[k][j] -= g * d[k]; }
      }
      for (let k = 0; k <= i; k++) V[k][i + 1] = 0;
    }
    for (let j = 0; j < n; j++) { d[j] = V[n - 1][j]; V[n - 1][j] = 0; }
    V[n - 1][n - 1] = 1; e[0] = 0;
    for (let i = 1; i < n; i++) e[i - 1] = e[i];
    e[n - 1] = 0;
    const hyp = (a, b) => Math.sqrt(a * a + b * b);
    let f = 0, tst = 0;
    for (let l = 0; l < n; l++) {
      tst = Math.max(tst, Math.abs(d[l]) + Math.abs(e[l]));
      let m = l;
      while (m < n - 1 && Math.abs(e[m]) > 2.220446049250313e-16 * tst) m++;
      if (m > l) {
        let iter = 0;
        do {
          let g = d[l], p = (d[l + 1] - g) / (2 * e[l]), r = hyp(p, 1); if (p < 0) r = -r;
          d[l] = e[l] / (p + r); d[l + 1] = e[l] * (p + r);
          const dl1 = d[l + 1]; let h = g - d[l];
          for (let i = l + 2; i < n; i++) d[i] -= h;
          f += h; p = d[m];
          let c = 1, c2 = c, c3 = c, s = 0, s2 = 0; const el1 = e[l + 1];
          for (let i = m - 1; i >= l; i--) {
            c3 = c2; c2 = c; s2 = s; g = c * e[i]; h = c * p; r = hyp(p, e[i]);
            e[i + 1] = s * r; s = e[i] / r; c = p / r; p = c * d[i] - s * g; d[i + 1] = h + s * (c * g + s * d[i]);
            for (let k = 0; k < n; k++) { const row = V[k]; h = row[i + 1]; row[i + 1] = s * row[i] + c * h; row[i] = c * row[i] - s * h; }
          }
          p = -s * s2 * c3 * el1 * e[l] / dl1; e[l] = s * p; d[l] = c * p;
        } while (Math.abs(e[l]) > 2.220446049250313e-16 * tst && ++iter < 60);
      }
      d[l] += f; e[l] = 0;
    }
    return { values: d, vectors: V };
  }

  // ───────── the run: hands tries to the teams, keeps the winner ─────────

  function Run(shape, score, o) {
    const space = shape && shape.genes && shape.decode ? shape : Space(shape);
    const judge = Judge(space, score, o);
    const max = o.tries === undefined ? 20000 : o.tries;
    if (!(max >= 1)) throw oops('bad-option', 'tries is how many designs to test at most: 1 or more.');
    const seed = o.seed === undefined ? 1 : o.seed, luck = Luck(seed);
    const firsts = (o.start ? (Array.isArray(o.start) ? o.start : [o.start]) : []).map(space.encode);
    const every = space.size <= max;
    const known = space.finite && !every ? new Map() : null;
    let tries = 0, litters = 0, best = null, why = null, dry = 0, upTo = 0;
    const history = [];

    const teams = [];
    if (!every) {
      const plain = !space.orders.length && !space.genes.some(g => g.kind === 'pick') && space.genes.length > 1;
      const cloudToo = plain && o.way !== 'herd' && max >= 60;
      if (!space.genes.length) teams.push({ t: Line(space, luck, max, firsts[0], Math.max(1, Math.min(o.together || 1, 32, max >> 5))), used: 0, best: null });
      else if (o.way !== 'cloud' || !plain) teams.push({ t: Herd(space, luck, cloudToo ? max / 2 : max, firsts), used: 0, best: null });
      if (cloudToo) teams.push({ t: Cloud(space, luck, firsts[0]), used: 0, best: null });
    }

    function nextTeam() {
      if (teams.length === 1) return teams[0];
      const [a, b] = teams;
      if (!a.best) return a;
      if (!b.best) return b;
      // An even split at first. Then the team in front gets three tries in every four.
      let share = 0.5;
      if (tries > max * 0.3) share = better(a.best, b.best) ? 0.75 : better(b.best, a.best) ? 0.25 : 0.5;
      return a.used * (1 - share) <= b.used * share ? a : b;
    }

    let team, asked, fresh;
    function ask() {
      if (every) {
        asked = [];
        for (let i = 0; i < 64 && upTo < space.size; i++) asked.push({ g: space.nth(upTo++) });
        return fresh = asked;
      }
      team = nextTeam();
      asked = team.t.ask();
      if (known) {
        fresh = []; const here = new Map();
        for (const c of asked) {
          c.key = space.key(c.g);
          const seen = known.get(c.key) || here.get(c.key);
          if (seen) c.twin = seen; else { here.set(c.key, c); fresh.push(c); }
        }
      } else fresh = asked;
      if (tries + fresh.length > max) { // the last litter is cut short
        const room = max - tries;
        for (const c of fresh.slice(room)) c.skip = true;
        fresh = fresh.slice(0, room);
      }
      return fresh;
    }
    function tell() {
      litters++;
      let improved = false;
      for (const c of fresh) {
        tries++;
        if (known && known.size < 300000) known.set(c.key, { score: c.score, cost: c.cost, broken: c.broken, design: c.design });
        if (c.broken < Infinity && (!best || better(c, best))) {
          best = c; improved = true;
          history.push({ tries, litter: litters, score: c.score, broken: c.broken, design: c.design, from: space.from(c) });
          if (judge.works(c)) { why = 'works'; break; }
        }
      }
      if (why) return improved;
      if (every) { if (upTo >= space.size) why = 'tried every one'; return improved; }
      if (tries >= max) { why = 'out of tries'; return improved; }
      for (const c of asked) if (c.twin) { const t = c.twin; c.score = t.score; c.cost = t.cost; c.broken = t.broken; c.design = t.design; c.twin = null; }
      dry = fresh.length ? 0 : dry + 1;
      team.used += Math.max(1, fresh.length);
      for (const c of asked) if (!team.best || better(c, team.best)) team.best = c;
      let stuck = team.t.tell(asked, asked.length - fresh.length);
      for (const c of asked) { c.pMum = null; }
      if (dry && dry % 40 === 0 && space.genes.length) stuck = 'stuck';
      if (dry > (space.genes.length ? 400 : 5000)) { why = 'ran out of new ideas'; return improved; }
      if (stuck) team.t.again((max - tries) / teams.length);
      return improved;
    }

    return {
      ask, tell, judge, space,
      get over() { return why; },
      stop(reason) { if (!why) why = reason; },
      get members() { return asked; },
      get best() { return best; },
      get tries() { return tries; },
      get litters() { return litters; },
      get size() { return space.size; },
      result() {
        return {
          design: best ? best.design : null,
          score: best ? best.score : null,
          works: !!best && judge.works(best),
          broken: best ? best.broken : null,
          sure: why === 'tried every one' && !!best && best.broken === 0,
          why, tries, litters, seed, outOf: space.size, history
        };
      }
    };
  }

  // Lets the page draw a frame. Never decides how much gets computed.
  const breathe = (() => {
    if (typeof setImmediate === 'function' && typeof window === 'undefined') return () => new Promise(r => setImmediate(r));
    if (typeof MessageChannel === 'undefined') return () => new Promise(r => setTimeout(r, 0));
    const ch = new MessageChannel(), q = [];
    ch.port1.onmessage = () => { const r = q.shift(); if (r) r(); };
    return () => new Promise(r => { q.push(r); ch.port2.postMessage(0); });
  })();
  const clock = () => (typeof performance !== 'undefined' ? performance : Date).now();

  const OPTIONS = ['goal', 'must', 'enough', 'tries', 'seed', 'start', 'way', 'together', 'slice', 'signal', 'onLitter', 'onBetter'];
  function options(o, more = []) {
    if (o === undefined) return {};
    if (!o || typeof o !== 'object') throw oops('bad-option', 'Options go in an object, such as { tries: 5000, enough: 100 }.');
    for (const k of Object.keys(o)) if (!OPTIONS.includes(k) && !more.includes(k)) throw oops('bad-option', `There is no option called ${k}. The options are ${OPTIONS.concat(more).join(', ')}.`);
    return o;
  }
  const news = run => ({ litter: run.litters, tries: run.tries, best: run.best && run.best.design, score: run.best ? run.best.score : null, broken: run.best ? run.best.broken : null, works: run.over === 'works' });

  // ───────── the verbs ─────────

  /** Breeds until one is good enough, or the tries run out. */
  async function breed(shape, score, opts) {
    const o = options(opts), run = Run(shape, score, o), slice = o.slice || 10, together = o.together || Infinity;
    let since = clock();
    while (!run.over) {
      if (o.signal && o.signal.aborted) { run.stop('stopped'); break; }
      const wait = run.judge.many(run.ask(), together);
      if (wait) await wait;
      const improved = run.tell();
      if (improved && o.onBetter) o.onBetter(news(run));
      if (o.onLitter) o.onLitter(news(run));
      if (clock() - since > slice) { await breathe(); since = clock(); }
    }
    return run.result();
  }

  /** The same run one litter at a time, for when you want to watch: for (const l of Evolver.litters(...)). */
  function* litters(shape, score, opts) {
    const run = Run(shape, score, options(opts));
    while (!run.over) {
      const kids = run.ask();
      for (const c of kids) run.judge.now(c);
      const improved = run.tell();
      const n = news(run);
      n.improved = improved;
      n.members = kids.filter(c => c.design).map(c => ({ design: c.design, score: c.score, broken: c.broken }));
      n.from = run.best ? run.space.from(run.best) : {};
      yield n;
    }
    return run.result();
  }

  /** Not one winner but the best of every kind, sorted into boxes you name. */
  async function variety(shape, score, opts) {
    const o = options(opts, ['kinds']);
    const names = Object.keys(o.kinds || {});
    if (!names.length || names.length > 3) throw oops('no-kinds', 'variety needs kinds: one to three things to sort by, such as { size: { of: d => d.width, from: 0, to: 10, boxes: 8 } }.');
    const kinds = names.map(name => {
      const k = o.kinds[name];
      if (!k || typeof k.of !== 'function' || !(k.to > k.from)) throw oops('no-kinds', `The kind ${name} needs of (a function), from and to.`);
      return { name, of: k.of, from: k.from, to: k.to, boxes: k.boxes || 8 };
    });
    const space = Space(shape), judge = Judge(space, score, o), luck = Luck(o.seed === undefined ? 1 : o.seed);
    const max = o.tries || 20000, together = o.together || Infinity, slice = o.slice || 10;
    const boxes = new Map(), D = space.genes.length, O = space.orders.length, total = kinds.reduce((a, k) => a * k.boxes, 1);
    let tries = 0, litter = 0, best = null, list = [], halt = false;
    const waiting = (o.start ? (Array.isArray(o.start) ? o.start : [o.start]) : []).map(d => ({ g: space.encode(d) }));
    let least = null; // while nothing obeys the rules yet, breed from the least bad

    const place = c => {
      const at = [];
      for (const k of kinds) {
        const v = k.of(c.design);
        const b = v === k.to ? k.boxes - 1 : Math.floor((v - k.from) / (k.to - k.from) * k.boxes);
        if (!(b >= 0 && b < k.boxes)) return;
        at.push(b);
      }
      const key = at.join(), old = boxes.get(key);
      if (!old || better(c, old)) { c.at = at; boxes.set(key, c); if (!old) list.push(key); if (!best || better(c, best)) best = c; }
    };
    const view = () => ({ boxes: list.map(k => { const c = boxes.get(k); return { at: c.at, design: c.design, score: c.score }; }), filled: list.length, total, best: best && best.design, score: best && best.score, tries, litters: litter, kinds: names, why: halt ? 'stopped' : 'out of tries' });

    let since = clock();
    while (tries < max) {
      if (o.signal && o.signal.aborted) { halt = true; break; }
      const kids = waiting.splice(0);
      const newcomers = tries < max * 0.05 || (!list.length && !least);
      while (kids.length < 48) {
        if (newcomers || luck.next() < 0.02) { kids.push({ g: space.random(luck) }); continue; }
        const pick = () => list.length ? boxes.get(list[luck.int(list.length)]).g : least.g;
        const a = pick(), b = pick(), x = Float64Array.from(a.x), ord = a.o.slice();
        if (D) {
          const line = 0.25 * luck.bell(), r = luck.next(), wide = 0.12 * r * r, swap = luck.next() < 0.3;
          for (let i = 0; i < D; i++) {
            const q = space.genes[i];
            if (q.kind === 'pick') { if (luck.next() < 0.3) x[i] = b.x[i]; if (luck.next() < 0.6 / D) x[i] = luck.next(); continue; }
            let v = swap ? (luck.next() < 0.5 ? b.x[i] : x[i]) : x[i] + line * (b.x[i] - x[i]);
            if (!swap || luck.next() < 1 / D) v += luck.bell() * Math.max(wide, q.cells ? 0.35 / q.cells : 0);
            x[i] = v < 0 ? x[i] / 2 : v >= 1 ? (x[i] + 1) / 2 : v;
          }
        }
        if (O) { const k = luck.int(O); ord[k] = changeOrder(ord[k], b.o[k], luck, luck.int(ORDER_MOVES)); }
        kids.push({ g: { x, o: ord } });
      }
      kids.length = Math.min(kids.length, max - tries);
      const wait = judge.many(kids, together);
      if (wait) await wait;
      tries += kids.length; litter++;
      for (const c of kids) { if (c.broken === 0) place(c); else if (c.broken < Infinity && (!least || better(c, least))) least = c; }
      if (o.onLitter) o.onLitter(view());
      if (clock() - since > slice) { await breathe(); since = clock(); }
    }
    return view();
  }

  /** No score at all: show a litter, let a person pick the ones they like, show their children. */
  function taste(shape, opts) {
    const o = options(opts, ['litter', 'wild', 'keep']);
    const space = Space(shape), luck = Luck(o.seed === undefined ? Math.floor(Math.random() * 1e9) : o.seed);
    const n = o.litter || 9, wild = o.wild === undefined ? 0.35 : o.wild, keep = o.keep !== false;
    if (!(n >= 2)) throw oops('bad-option', 'litter is how many to show at once: 2 or more.');
    const firsts = (o.start ? (Array.isArray(o.start) ? o.start : [o.start]) : []).map(space.encode);
    let round = 0, now = Array.from({ length: n }, (_, i) => firsts[i] || space.random(luck));
    const past = [];
    const D = space.genes.length;

    function kid(a, b, w) {
      const x = Float64Array.from(a.x);
      for (let i = 0; i < D; i++) {
        const q = space.genes[i];
        if (luck.next() < 0.5) x[i] = b.x[i];
        if (luck.next() < 0.25 + w) {
          if (q.kind === 'pick') { if (luck.next() < w) x[i] = luck.next(); } else {
            const v = x[i] + luck.bell() * Math.max(w * 0.4, q.cells ? 0.6 / q.cells : 0);
            x[i] = v < 0 ? x[i] / 2 : v >= 1 ? (x[i] + 1) / 2 : v;
          }
        }
      }
      return { x, o: a.o.map((p, k) => luck.next() < 0.6 ? changeOrder(p, b.o[k], luck, luck.int(ORDER_MOVES)) : p.slice()) };
    }
    const me = {
      get litter() { return now.map(space.decode); },
      get round() { return round; },
      /** pick(0, 4) breeds the next litter from those two. */
      pick(...which) {
        const list = [...new Set(which.flat())];
        if (!list.length || list.some(i => !now[i])) throw oops('no-pick', `Pick at least one, by its place in the litter: 0 to ${now.length - 1}.`);
        past.push(now); round++;
        const mums = list.map(i => now[i]), w = Math.max(0.06, wild * exp(-0.12 * (round - 1)));
        const next = keep ? list.slice(0, n - 1).map(i => now[i]) : [];
        const seen = new Set(space.finite ? next.map(space.key) : []);
        for (let guard = 0; next.length < n; guard++) {
          const g = kid(mums[luck.int(mums.length)], mums[luck.int(mums.length)], w + guard * 0.004);
          if (space.finite && guard < 200) { const k = space.key(g); if (seen.has(k)) continue; seen.add(k); }
          next.push(g);
        }
        now = next;
        return me.litter;
      },
      /** Go back one litter. */
      back() { if (past.length) { now = past.pop(); round--; } return me.litter; },
      /** A completely new litter. */
      fresh() { past.push(now); round = 0; now = now.map(() => space.random(luck)); return me.litter; }
    };
    return me;
  }

  /** Is the winner sturdy, or did it only work by a hair? Nudges every part a little, many times. */
  async function shake(design, shape, score, opts) {
    const o = options(opts, ['by', 'times']);
    const by = o.by === undefined ? 0.01 : o.by, times = o.times || 200;
    if (!(by >= 0)) throw oops('bad-option', 'by is how far to nudge each part: 0.01 is 1 percent of its range.');
    const space = Space(shape), judge = Judge(space, score, o), luck = Luck(o.seed === undefined ? 1 : o.seed), g = space.encode(design);
    const nudge = only => {
      const x = Float64Array.from(g.x);
      space.genes.forEach((q, i) => {
        if (q.kind === 'pick' || (only !== undefined && only !== i)) return;
        const d = (2 * luck.next() - 1) * by;
        if (q.cells) { const step = Math.round((2 * luck.next() - 1) * Math.max(by ? 1 : 0, by * q.cells)); x[i] = (Math.min(q.cells - 1, Math.max(0, cell(x[i], q.cells) + step)) + 0.5) / q.cells; }
        else x[i] = Math.min(1, Math.max(0, x[i] + d));
      });
      return { g: { x, o: g.o } };
    };
    const base = { g: { x: Float64Array.from(g.x), o: g.o } };
    const wait0 = judge.many([base], 1); if (wait0) await wait0;
    const ok = c => o.enough === undefined ? c.broken === 0 : judge.works(c);
    const kids = Array.from({ length: times }, () => nudge());
    const wait1 = judge.many(kids, o.together || Infinity); if (wait1) await wait1;
    const alive = kids.filter(ok), sorted = kids.slice().sort(byGood), worst = sorted[times - 1];
    // which part has to be made most carefully
    let weak = null, weakest = -1;
    for (let i = 0; i < space.genes.length; i++) {
      if (space.genes[i].kind === 'pick') continue;
      const few = Array.from({ length: Math.max(8, Math.ceil(times / 10)) }, () => nudge(i));
      const wait2 = judge.many(few, o.together || Infinity); if (wait2) await wait2;
      const harm = few.reduce((a, c) => a + (ok(c) ? 0 : 1e6) + (isFinite(c.cost) ? Math.abs(c.cost - base.cost) : 1e6), 0) / few.length;
      if (harm > weakest) { weakest = harm; weak = space.genes[i].path; }
    }
    return { holds: alive.length / times, score: base.score, typical: sorted[times >> 1].score, worst: worst.score, worstDesign: worst.design, weakest: weak, times, by };
  }

  return { version: '1.0.0', breed, litters, variety, taste, shake, number, whole, oneOf, flag, order, some };
});
