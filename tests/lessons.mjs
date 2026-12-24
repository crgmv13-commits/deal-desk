// Renders lessons on a small iPhone: every step, every caption.
// Usage: node tests/lessons.mjs [--shots folder] [lesson ids...]   (no ids: all lessons)
import { readFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { serve, root } from './server.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const args = process.argv.slice(2);
const shotAt = args.indexOf('--shots');
const shots = shotAt >= 0 ? args.splice(shotAt, 2)[1] : null;
if (shots) mkdirSync(shots, { recursive: true });

const lessons = ['ib', 'news', 'terms', 'facts'].flatMap(tab =>
  JSON.parse(readFileSync(join(root, 'content', tab, 'index.json'))).lessons.map(meta => ({ tab, meta })))
  .filter(l => !args.length || args.includes(l.meta.id));
if (args.length && lessons.length !== args.length) console.log('warning: some ids were not found');

const site = await serve();
const browser = await chromium.launch();
let failures = 0;

async function open(tab, meta, viewport, scale = 1) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: scale, isMobile: true, hasTouch: true });
  await context.route(`**/content/${tab}/index.json`, r => r.fulfill({ json: { lessons: [meta] } }));
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await page.goto(site.url);
  await page.click(`.tabs button[data-tab="${tab}"]`);
  await page.waitForFunction(id => document.querySelector(`.card[data-id="${id}"]`)?.player, meta.id, { timeout: 10000 });
  return { context, page, errors };
}

for (const { tab, meta } of lessons) {
  try {
    const { context, page, errors } = await open(tab, meta, { width: 375, height: 667 });
    const report = await page.evaluate(async () => {
      const card = document.querySelector('.card');
      const p = card.player, cap = card.querySelector('.caption');
      const clipped = [];
      let smallest = 1;
      for (let i = 0; i < p.steps.length; i++) {
        p.seek(i);
        await new Promise(r => setTimeout(r, 40));
        const t = card.querySelector('.scene-inner').style.transform.match(/scale\(([\d.]+)\)/);
        if (t) smallest = Math.min(smallest, Number(t[1]));
        for (const s of p.steps[i].sentences) {
          p.showCaption(s);
          if (cap.firstElementChild.offsetHeight > cap.clientHeight) clipped.push(s);
        }
      }
      return { clipped, smallest, recorded: p.recorded, fits: card.scrollHeight <= card.clientHeight + 1 };
    });
    const problems = [
      ...report.clipped.map(s => `caption cut off: "${s}"`),
      report.smallest < 0.72 ? `animation too small on an iPhone SE (scale ${report.smallest.toFixed(2)})` : '',
      !report.fits ? 'card does not fit on one screen' : '',
      !report.recorded ? 'no matching recording' : '',
      ...errors.slice(0, 3)
    ].filter(Boolean);
    if (problems.length) failures++;
    console.log(`${problems.length ? 'FAIL' : 'ok  '} ${meta.id}${problems.length ? '\n     ' + problems.join('\n     ') : ''}`);
    await context.close();

    if (shots) {
      const big = await open(tab, meta, { width: 393, height: 852 });
      const chapters = await big.page.evaluate(() => document.querySelectorAll('.card .chip').length);
      for (let c = 0; c < chapters; c++) {
        await big.page.evaluate(c => {
          const p = document.querySelector('.card').player;
          let last = 0;
          p.steps.forEach((s, i) => { if (s.c === c) last = i; });
          p.seek(last);
          p.showTapToStart(false);
        }, c);
        await big.page.waitForTimeout(1300);
        await (await big.page.$('.card .stage')).screenshot({ path: join(shots, `${meta.id}-${c}.png`) });
      }
      await big.context.close();
    }
  } catch (e) {
    failures++;
    console.log(`FAIL ${meta.id}\n     ${e.message.split('\n')[0]}`);
  }
}

await browser.close();
site.close();
console.log(failures ? `\n${failures} of ${lessons.length} lesson(s) need fixing` : `\nAll ${lessons.length} lesson(s) render correctly`);
process.exit(failures ? 1 : 0);
