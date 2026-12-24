# Evolver

Breeds designs until one works. One file, no dependencies, no network, no AI model.

```html
<script src="https://amogh-code.github.io/evolver/evolver.js"></script>
<script>
  // A box that holds 1 litre, from the least card
  const box = { wide: [2, 40], deep: [2, 40], tall: [2, 40] };
  const card = ({ wide: w, deep: d, tall: t }) => 2 * (w*d + w*t + d*t);
  const holds = b => b.wide * b.deep * b.tall >= 1000;

  Evolver.breed(box, card, { goal: 'least', must: holds })
    .then(best => console.log(best.design, best.score));   // 10 x 10 x 10
</script>
```

[![A bred walking machine carrying a cup of tea](start/hero.jpg)](https://amogh-code.github.io/evolver/)

**[Turn the crank](https://amogh-code.github.io/evolver/)** · [Playground](https://amogh-code.github.io/evolver/play.html) · [Test it](https://amogh-code.github.io/evolver/test.html) · [Plug it in](https://amogh-code.github.io/evolver/use.html)

## Five verbs

| | |
|---|---|
| `breed(shape, score, options)` | Runs until one is good enough, or the tries run out |
| `litters(shape, score, options)` | The same run one litter at a time, for when you want to watch |
| `variety(shape, score, { kinds })` | The best of every kind, instead of one winner |
| `taste(shape).pick(0, 4)` | No score: a person picks, and their picks have children |
| `shake(design, shape, score)` | Nudges a design many times to see if it still works |

A shape can mix numbers, whole numbers, choices, orders and lists. The [plug it in page](https://amogh-code.github.io/evolver/use.html) has them all, with an editor to try them in.

## How good is it?

Seven hard landscapes with ten dials, 30 runs each, 50,000 tries. Runs that found the answer, out of 210:

| Evolver | pycma 4.6.0 (bipop) | SciPy 1.18.1 differential evolution |
|---|---|---|
| 180 | 130 | 59 |

The other two ran at their default settings. Evolver never solved one of the seven (the turned egg box), and on smooth ground pycma needs about half the tries. All the numbers are in [results.json](results.json).

## Don't use it for

- Anything a formula can answer.
- Proof. It doesn't know if something better exists, unless the shape is small enough to try every design.
- Scores that only say yes or no. It needs a hint of getting closer.
- Hundreds of dials, or a score that takes minutes.
- Anything that could hurt someone, unless a person checks it. It will use any loophole in your rules.

## Run the tests

```
node test/run.mjs          every attack on the test page, and every verb
node test/long.mjs hard    the long tests: hard, real, orders, planks, or walker 1 101
```

These are known methods made easy to plug in, not inventions. Their authors are named at the top of [evolver.js](evolver.js). The walking leg is Theo Jansen's.

MIT licence. Built by Amogh Sai Krishnan.
