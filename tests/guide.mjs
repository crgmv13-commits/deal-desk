// Tests "My guide" with a small made-up PDF (never a real guide): import, word
// for word text, lists, pictures, numbering, extras, reload and removal.
// Run: node tests/guide.mjs
import { createHash } from 'node:crypto';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { serve } from './server.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  ${detail}`}`); if (!ok) failed++; };

const LONG = 'A widget shop earns money when it sells widgets, spends money when it buys parts, and keeps a careful list of both so that the owner can tell whether the shop made more than it spent over the whole year.';
const Q1 = 'What is a widget?';
const html = `<!doctype html><meta charset="utf-8"><style>
  body { font: 15px/1.45 sans-serif; margin: 0 } h2 { font-size: 19px; margin: 0 0 14px } p { margin: 0 0 14px } .li { margin: 0 0 8px 28px }
  .next { break-before: page }
</style>
<h2 id="top">Widget Basics</h2>
<p>This introduction is not part of any question.</p>
<p><b>1. ${Q1}</b></p>
<p>A widget is a <b>made-up product</b> used in examples.</p>
<div class="li">• It costs $10 to make.</div><div class="li">• It sells for $15.</div>
<p>Profit = $15 – $10 = $5.</p>
<p><b>2. A shop sells 4 widgets and makes $5 on each. How much is that?</b></p>
<p><b>Assume there are no other costs.</b></p>
<p>${LONG}</p>
<p>It is 4 * $5 = $20.</p>
<p><a href="#top">Back to top</a></p>
<div class="next"></div>
<h2>Widget Tables</h2>
<p><b>1. Show the widget table.</b></p>
<p>Here is the table:</p>
<img id="t" width="420" height="120">
<p><b>2. Is a widget real?</b></p>
<p><i>No.</i> It only appears in examples.</p>`;

const site = await serve();
const browser = await chromium.launch();
const maker = await browser.newPage();
await maker.setContent(html);
await maker.evaluate(() => {
  const c = document.createElement('canvas'); c.width = 840; c.height = 240;
  const g = c.getContext('2d'); g.fillStyle = '#335577'; g.fillRect(0, 0, 840, 240); g.fillStyle = '#fff'; g.font = '48px sans-serif'; g.fillText('Widgets: 4', 40, 140);
  document.getElementById('t').src = c.toDataURL();
});
const dir = await mkdtemp(join(tmpdir(), 'guide-'));
const pdf = join(dir, 'made-up.pdf');
await maker.pdf({ path: pdf, format: 'Letter', margin: { top: '1.4in', bottom: '1in', left: '1in', right: '1in' } });
const key = createHash('sha256').update(Q1.normalize('NFKC').toLowerCase()).digest('hex').slice(0, 16);
const extras = join(dir, 'extras.json');
await writeFile(extras, JSON.stringify({ type: 'dealdesk-extras', version: 1, items: { [key]: {
  simpler: ['Think of a widget as any small thing a shop sells.'],
  deeper: [1, 2, 3].map(n => ({ title: `Level ${n} idea`, body: [`More about widgets, step ${n}.`] })),
  video: [{ chapter: 'Picture it', scene: { type: 'points', heading: 'Picture it', items: [['a', 'One widget', 'sold']] }, steps: [{ say: 'Picture one widget on a shelf.', show: ['a'] }] }]
} } }));

const context = await browser.newContext({ viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true });
const page = await context.newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
await page.addInitScript(() => {
  const synth = { speaking: false, pending: false, getVoices: () => [], addEventListener() {}, cancel() {}, resume() {}, speak(u) { setTimeout(() => u.onend?.(), 100); } };
  Object.defineProperty(window, 'speechSynthesis', { value: synth });
  window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
});
await page.goto(site.url);
await page.locator('#guide-banner').tap();
await page.locator('.guide-sheet input[type=file]').setInputFiles(pdf);
await page.locator('.count-big').waitFor({ timeout: 60000 });
check('counts the 4 questions', await page.locator('.count-big').innerText() === '4', await page.locator('.guide-sheet').innerText());
check('numbering checks out', (await page.locator('.guide-sheet').innerText()).includes('no gaps'));

const data = await page.evaluate(async () => {
  const { loadGuide } = await import('./js/guide.js');
  const g = await loadGuide();
  const flat = bs => bs.filter(b => b.type !== 'img').map(b => ({ t: b.type, s: b.runs.map(r => r.s).join(''), f: b.runs.map(r => r.f).join('') }));
  const pic = g.questions[2].blocks.find(b => b.type === 'img');
  let picSize = null;
  if (pic) { const bmp = await createImageBitmap(await (await fetch(g.pictures.get(pic.picture))).blob()); picSize = [bmp.width, bmp.height]; }
  return { sections: g.sections.filter(s => s.count).map(s => `${s.title}:${s.count}`), qs: g.questions.map(q => ({ q: flat(q.question), a: flat(q.blocks) })), picSize };
});
check('finds the sections', data.sections.join() === 'Widget Basics:2,Widget Tables:2', data.sections.join());
const [a, b, c, d] = data.qs;
check('question is word for word', a.q[0].s === Q1, a.q[0].s);
check('answer keeps paragraphs and bullets', a.a.map(x => x.t).join() === 'p,li,li,p' && a.a[1].s === 'It costs $10 to make.' && a.a[3].s === 'Profit = $15 – $10 = $5.', JSON.stringify(a.a));
check('bold text is kept', a.a[0].f.includes('b'));
check('a two-line bold question stays together', b.q.length === 2 && b.q[1].s === 'Assume there are no other costs.', JSON.stringify(b.q));
check('long paragraph is rejoined exactly', b.a[0].s === LONG, b.a[0].s);
check('the back-to-top link is left out', !JSON.stringify(data.qs).includes('Back to top'));
check('introductions are left out', !JSON.stringify(data.qs).includes('introduction'));
check('the table picture is saved', !!data.picSize && data.picSize[0] > 300, String(data.picSize));
check('italics are kept', d.a[0].f.includes('i'));

await page.getByRole('button', { name: 'Start studying' }).tap();
const card = page.locator('.card[data-id^="guide-"]').first();
await card.waitFor();
check('four guide cards in the feed', await page.locator('.card[data-id^="guide-"]').count() === 4);
await card.locator('.simpler').tap();
check('without extras, Simpler offers Claude', await page.getByRole('button', { name: 'Ask Claude' }).count() === 1);
await page.locator('.sheet-close').tap();
await page.locator('.sheet-wrap').waitFor({ state: 'detached' });

await page.locator('#guide-btn').tap();
await page.locator('.guide-sheet input[type=file]').setInputFiles(extras);
await page.getByText('Added extras for 1 questions').waitFor();
await page.locator('.sheet-close').tap();
await page.locator('.sheet-wrap').waitFor({ state: 'detached' });
await card.waitFor();
await card.locator('.simpler').tap();
check('extras fill in Simpler', (await page.locator('.sheet-body').innerText()).includes('any small thing'));
await page.locator('.sheet-close').tap();
await page.locator('.sheet-wrap').waitFor({ state: 'detached' });
await card.locator('.chip').first().waitFor();
check('extras add their own animation chapter', (await card.locator('.chip').allInnerTexts()).join().includes('Picture it'));

await page.reload();
await page.locator('.card[data-id]').first().waitFor();
check('the guide is still there after reload', await page.locator('.card[data-id^="guide-"]').count() === 4);
await page.locator('#guide-btn').tap();
await page.getByRole('button', { name: 'Remove my guide from this phone' }).tap();
await page.getByRole('button', { name: 'Tap again to remove it' }).tap();
await page.locator('#guide-banner').waitFor();
check('removing deletes it', await page.locator('.card[data-id^="guide-"]').count() === 0);
check('no errors in the browser', !errors.length, errors.slice(0, 3).join(' | '));

await browser.close();
site.close();
console.log(failed ? `${failed} check(s) failed` : 'All checks passed');
process.exit(failed ? 1 : 0);
