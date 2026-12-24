// node tools/pictures.mjs   plays the real pages and photographs them. Needs playwright and a server on port 8123.
import { createRequire } from 'module';
const { chromium } = createRequire(process.env.PW || import.meta.url)('playwright');
const b = await chromium.launch(), url = 'http://localhost:8123/';
const wait = (p, ms) => p.waitForTimeout(ms);
async function shot(name, size, phone, hash, act, clip) {
  const c = await b.newContext({ viewport: size, deviceScaleFactor: phone ? 2 : 1.5, hasTouch: phone, isMobile: phone }), p = await c.newPage();
  await p.route('**/signature.js', r => r.abort());
  await p.goto(url + hash); await wait(p, 500); await act(p);
  const buf = await (clip ? p.locator(clip).screenshot({ type: 'png' }) : p.screenshot({ type: 'png' }));
  const out = await p.evaluate(async ([data, w, h, type]) => { const i = new Image(); i.src = 'data:image/png;base64,' + data; await i.decode(); const k = Math.max(w / i.width, h / i.height), cv = document.createElement('canvas'); cv.width = w; cv.height = h; const x = cv.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(i, (w - i.width * k) / 2, (h - i.height * k) / 2, i.width * k, i.height * k); return cv.toDataURL(type, 0.86).split(',')[1]; }, [buf.toString('base64'), ...(name === 'hero' ? [1200, 675, 'image/jpeg'] : [1040, 780, 'image/webp'])]);
  (await import('fs')).writeFileSync(new URL(`../start/${name}.${name === 'hero' ? 'jpg' : 'webp'}`, import.meta.url), Buffer.from(out, 'base64')); await c.close(); console.log(name);
}
const walk = async p => { await p.evaluate(async () => { let best = null; for (const l of Evolver.litters(Walker.shape(Evolver), d => Walker.shaking(d), { goal: 'least', must: d => Walker.broken(d), tries: 3000, seed: 335, enough: 5 })) if (l.improved) best = l; __play.walk.put(best.best, best.from, true); }); await wait(p, 1500); };
const slide = async p => { await p.evaluate(() => { document.querySelector('[data-v="5000"]').click(); __play.slide.bend([0.12, 0.3, 0.5, 0.72, 0.86, 1.02, 1.1, 1.08]); }); await wait(p, 300); await p.click('#s-go'); await wait(p, 1250); };
const eye = async p => { await p.evaluate(() => { const t = Evolver.taste(Benches.patternShape(Evolver), { litter: 9, seed: 21 }); __play.patterns.begin(t.litter); }); await wait(p, 3500); const q = p.locator('.paper'); await q.nth(1).click(); await q.nth(4).click(); await wait(p, 700); };
const L = { width: 1432, height: 890 }, P = { width: 390, height: 844 };
await Promise.all([
  shot('1', L, false, 'play.html#walk', walk, '#b-walk .stage'), shot('1-p', P, true, 'play.html#walk', walk, '#b-walk .stage'),
  shot('2', L, false, 'play.html#slide', slide, '#b-slide .stage'), shot('2-p', P, true, 'play.html#slide', slide, '#b-slide .stage'),
  shot('3', L, false, 'play.html#patterns', eye, '#b-patterns .stage'), shot('3-p', P, true, 'play.html#patterns', eye, '#b-patterns .stage'),
  shot('hero', { width: 1280, height: 720 }, false, 'index.html', async p => { await p.click('#auto'); await p.waitForFunction('__home.done', null, { timeout: 60000 }); await wait(p, 900); await p.addStyleTag({ content: '.meter,.go{display:none!important}' }); })
]);
await b.close();
