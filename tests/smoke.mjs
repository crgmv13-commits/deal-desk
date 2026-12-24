// End-to-end check in an iPhone-sized browser. Run: node tests/smoke.mjs
// Uses a stand-in voice so playback can be tested without sound.
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { join, extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const root = join(fileURLToPath(import.meta.url), '../..');
const shots = join(root, 'tests/shots');
const types = { '.mp3': 'audio/mpeg', '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

const server = createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^\/+/, '') || 'index.html';
  try {
    const body = await readFile(join(root, path));
    const headers = { 'content-type': types[extname(path)] || 'application/octet-stream', 'accept-ranges': 'bytes' };
    const range = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '');
    if (range) { // audio seeking
      const start = Number(range[1] || 0), end = range[2] ? Number(range[2]) : body.length - 1;
      res.writeHead(206, { ...headers, 'content-range': `bytes ${start}-${end}/${body.length}`, 'content-length': end - start + 1 });
      res.end(body.subarray(start, end + 1));
    } else {
      res.writeHead(200, { ...headers, 'content-length': body.length });
      res.end(body);
    }
  } catch {
    res.writeHead(404);
    res.end('not found');
  }
});
await new Promise(r => server.listen(0, r));
const url = `http://localhost:${server.address().port}/`;

const mockVoice = () => {
  window.__spoken = [];
  window.__speechMs = 120;
  let timer, current;
  const synth = {
    speaking: false, pending: false,
    speak(u) {
      window.__spoken.push(u.text);
      this.speaking = true;
      current = u;
      setTimeout(() => u.onstart?.(), 2);
      timer = setTimeout(() => { this.speaking = false; u.onend?.(); }, window.__speechMs);
    },
    cancel() {
      clearTimeout(timer);
      this.speaking = false;
      const u = current;
      current = null;
      setTimeout(() => u?.onerror?.({ error: 'interrupted' }), 1);
    },
    resume() {}, pause() {}, addEventListener() {},
    getVoices: () => [{ name: 'Samantha', lang: 'en-US', voiceURI: 'mock' }]
  };
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
  window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
  // Record links to the Claude app instead of leaving the test.
  window.__opened = [];
  document.addEventListener('click', e => {
    const a = e.target.closest?.('a[href^="claude:"]');
    if (a) { window.__opened.push(a.href); e.preventDefault(); }
  });
};

let failures = 0;
const check = (ok, label) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`); if (!ok) failures++; };
const wait = ms => new Promise(r => setTimeout(r, ms));

await mkdir(shots, { recursive: true });
const browser = await chromium.launch();
const errors = [];

const audio = page => page.evaluate(async () => {
  const { audioEl } = await import('./js/audio.js');
  return { time: audioEl.currentTime, paused: audioEl.paused, src: audioEl.getAttribute('src') || '', rate: audioEl.playbackRate };
});

async function open({ width = 393, height = 852, noRecordings = false } = {}) {
  const context = await browser.newContext({
    viewport: { width, height }, deviceScaleFactor: 2, hasTouch: true, isMobile: true,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
  });
  await context.addInitScript(mockVoice);
  if (noRecordings) await context.route('**/*.mp3*', r => r.fulfill({ status: 404, body: '' }));
  const page = await context.newPage();
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !(noRecordings && /404/.test(m.text()))) errors.push(m.text()); });
  await page.goto(url);
  await page.waitForSelector('.card .stage');
  await wait(600);
  return { context, page };
}

const activeCard = page => page.evaluate(() => {
  const feed = document.getElementById('feed');
  const card = [...feed.children].find(c => Math.abs(c.offsetTop - feed.scrollTop) < 5);
  return card ? { id: card.dataset.id || null, review: !card.querySelector('.review')?.hidden, text: card.textContent.slice(0, 80) } : null;
});

// 1. First launch: tap to start, then the voice plays and captions follow.
let { context, page } = await open();
check(await page.isVisible('.tap-start'), 'first video shows "Tap to start"');
await page.screenshot({ path: join(shots, '01-start.png') });
await page.click('.card .stage');
await wait(1500);
let sound = await audio(page);
check(!sound.paused && sound.time > 0.5 && sound.src.includes('ib-acc-001.mp3'), `recorded voice plays (${sound.time.toFixed(1)}s in)`);
check(await page.evaluate(() => document.querySelector('.card .caption .w') !== null), 'captions appear word by word');
check(!(await page.isVisible('.tap-start')), '"Tap to start" goes away');

// Pause and resume by tapping the video.
await page.click('.card .stage');
const pausedTime = (await audio(page)).time;
await wait(600);
sound = await audio(page);
check(sound.paused && Math.abs(sound.time - pausedTime) < 0.05, 'tap pauses');
await page.click('.card .stage');
await wait(600);
sound = await audio(page);
check(!sound.paused && sound.time > pausedTime, 'tap again resumes where it stopped');

// Chapters and speed.
await page.locator('.card .chip', { hasText: 'Day one' }).first().click();
await wait(500);
sound = await audio(page);
check(await page.evaluate(() => document.querySelector('.card .chip.active').textContent) === 'Day one' && sound.time > 40, `tapping a chapter jumps to it (${sound.time.toFixed(0)}s)`);
await page.click('.card .ctl.speed');
check((await page.textContent('.card .ctl.speed')).includes('1.25') && (await audio(page)).rate === 1.25, 'speed button cycles 1× → 1.25×');
await page.click('.card .ctl.speed'); await page.click('.card .ctl.speed'); await page.click('.card .ctl.speed');

// Screenshot the last step of chosen chapters.
async function frame(name, chapterTitle, selector = '.card') {
  await page.evaluate(([title, sel]) => {
    const card = document.querySelector(sel);
    const chips = [...card.querySelectorAll('.chip')].map(c => c.textContent);
    const c = chips.indexOf(title);
    const steps = card.player.steps;
    let last = 0;
    steps.forEach((s, i) => { if (s.c === c) last = i; });
    card.player.seek(last);
  }, [chapterTitle, selector]);
  await wait(900);
  await page.screenshot({ path: join(shots, `${name}.png`) });
}
await frame('02-ib-question', 'Question');
await frame('03-ib-months', 'Big picture');
await frame('04-ib-statements', 'Three months');
await frame('05-ib-say', 'Say it');

// Written lesson, Simpler, Go deeper.
await page.click('.card .peek');
await wait(500);
check(await page.isVisible('.sheet .lesson-text h3'), 'full written lesson opens');
await page.screenshot({ path: join(shots, '06-ib-lesson.png') });
await page.evaluate(() => document.querySelector('.sheet-body').scrollTo(0, 2150));
await wait(250);
await page.screenshot({ path: join(shots, '07-ib-lesson-example.png') });
await page.click('.sheet-close');
await wait(350);
await page.click('.card .simpler');
await wait(400);
check((await page.textContent('.sheet-body')).includes('dog'), 'Simpler opens the everyday example');
await page.screenshot({ path: join(shots, '08-ib-simpler.png') });
await page.click('.sheet-close');
await wait(350);
await page.click('.card .deeper');
await wait(400);
await page.locator('.segmented button', { hasText: 'Level 3' }).click();
await wait(200);
check((await page.textContent('.sheet-body')).includes('ASU 2021-08'), 'Go deeper has three levels');
await page.screenshot({ path: join(shots, '09-ib-deeper.png') });
await page.click('.sheet-close');
await wait(350);

// Ask a question: it goes to Claude with the lesson; a pasted answer is kept.
await page.click('.card .ask');
await wait(400);
await page.fill('.ask-input', 'Why does cash go down?');
await page.click('.ask-send');
await wait(300);
const link = await page.evaluate(() => window.__opened[0] || '');
const sent = decodeURIComponent(link.split('?q=')[1] || '');
check(link.startsWith('claude://claude.ai/new?q=') && sent.includes('Why does cash go down?') && sent.includes('Cash before revenue') && sent.includes('A gym sells'), 'on a phone, Ask opens the Claude app with the question and lesson');
await page.fill('.ask-answer', 'Because of **tax**:\n- tax leaves the business');
await page.locator('.ask-link', { hasText: 'Save answer' }).click();
await wait(200);
check((await page.textContent('.ask-list')).includes('tax leaves the business'), 'a pasted answer is kept with the question');
check(await page.textContent('.card .ask') === 'Ask (1)', 'the Ask button counts your questions');
await page.screenshot({ path: join(shots, '09b-ask.png') });
await page.click('.sheet-close');
await wait(350);

// Missed it: the lesson comes back with a Review badge.
await page.click('.card .missed');
await wait(1100);
let now = await activeCard(page);
check(now?.id === 'ib-acc-001' && now.review, 'Missed it brings the lesson back, marked Review');
await page.screenshot({ path: join(shots, '10-ib-review.png') });

// Got it: recorded, moves on.
await page.evaluate(() => { const c = [...document.querySelectorAll('.card[data-id]')].at(-1); c.querySelector('.got').click(); });
await wait(1100);
now = await activeCard(page);
check(now && !now.id, 'Got it moves to the next screen');
check(await page.evaluate(() => JSON.parse(localStorage.getItem('dealdesk.v1')).lessons['ib-acc-001'].r) === 'got', 'progress is saved on the device');
await page.screenshot({ path: join(shots, '11-caught-up.png') });

// Bookmark and filter.
await page.evaluate(() => document.getElementById('feed').scrollTo(0, 0));
await wait(400);
await page.click('.card .save');
await page.click('#filter-btn');
await wait(400);
await page.screenshot({ path: join(shots, '12-filter.png') });
await page.locator('.filter-chip', { hasText: 'Saved lessons' }).click();
await page.click('.filter-actions .got');
await wait(500);
check(await page.locator('.card[data-id]').count() === 1, 'filter "Saved lessons" shows the saved one');
await page.click('#filter-btn'); await wait(300); await page.click('.filter-actions .missed'); await wait(400);

// Other tabs autoplay after the first tap.
for (const [tab, name, chapter] of [['news', '13-news', 'The price'], ['terms', '14-terms', 'Shrinking it']]) {
  await page.click(`.tabs button[data-tab="${tab}"]`);
  await page.waitForSelector('.card .stage');
  await wait(1500);
  const s = await audio(page);
  check(!s.paused && s.time > 0.3 && s.src.includes(`content/${tab}/audio/`), `${tab} video autoplays`);
  await frame(name, chapter);
}
await frame('14b-terms-growing', 'Growing it');
await frame('15-terms-table', 'A decision');
await page.click('.tabs button[data-tab="news"]');
await page.waitForSelector('.card .stage');
await frame('16-news-flow', 'Background');
await page.click('.card .peek');
await wait(500);
await page.evaluate(() => document.querySelector('.sheet-body').scrollTo(0, 99999));
await wait(300);
await page.screenshot({ path: join(shots, '17-news-sources.png') });
await page.click('.sheet-close');
await page.click('.tabs button[data-tab="facts"]');
await wait(700);
check((await page.textContent('#feed')).includes('Fun Facts are coming'), 'Fun Facts tab shows the placeholder');
await context.close();

// 2. Stop after 10.
({ context, page } = await open());
await page.evaluate(() => {
  const s = JSON.parse(localStorage.getItem('dealdesk.v1') || '{}');
  s.tab = 'ib';
  s.round = { ids: Array.from({ length: 10 }, (_, i) => `x${i}`), at: Date.now() };
  localStorage.setItem('dealdesk.v1', JSON.stringify(s));
});
await page.reload();
await page.waitForSelector('.stop');
check(await page.isVisible('.stop h2'), 'after 10 lessons the stop screen appears');
await page.screenshot({ path: join(shots, '18-stop.png') });
const hold = await page.$('.hold');
const box = await hold.boundingBox();
await page.mouse.move(box.x + 20, box.y + 10);
await page.mouse.down();
await wait(1000);
await page.mouse.up();
check(await page.isVisible('.stop'), 'a short press does not skip the stop');
await page.mouse.down();
await wait(3300);
await page.mouse.up();
await wait(300);
check(!(await page.$('.stop')), 'holding 3 seconds starts another round');
await context.close();

// 3. A small iPhone still fits.
({ context, page } = await open({ width: 375, height: 667 }));
await page.click('.card .stage');
await wait(300);
await page.evaluate(() => { const c = document.querySelector('.card'); c.player.seek(c.player.steps.findIndex(s => s.c === 3) + 5); });
await wait(900);
const fits = await page.evaluate(() => {
  const c = document.querySelector('.card');
  return c.scrollHeight <= c.clientHeight + 1 && c.querySelector('.stage').clientHeight > 150;
});
check(fits, 'small iPhone (375×667): everything fits on one screen');
await page.screenshot({ path: join(shots, '19-small.png') });

// Every caption and every animation frame, in all three samples, on the small phone.
for (const tab of ['ib', 'news', 'terms']) {
  await page.click(`.tabs button[data-tab="${tab}"]`);
  await page.waitForSelector('.card .stage');
  await wait(500);
  const report = await page.evaluate(async () => {
    const card = document.querySelector('.card');
    const p = card.player;
    p.pause();
    const cap = card.querySelector('.caption');
    let clipped = 0, smallest = 1;
    for (let i = 0; i < p.steps.length; i++) {
      for (const sentence of p.steps[i].sentences) {
        p.showCaption(sentence);
        if (cap.firstElementChild.offsetHeight > cap.clientHeight) clipped++;
      }
      p.seek(i);
      await new Promise(r => setTimeout(r, 60));
      const t = card.querySelector('.scene-inner').style.transform.match(/scale\(([\d.]+)\)/);
      if (t) smallest = Math.min(smallest, Number(t[1]));
    }
    return { clipped, smallest, frames: p.steps.length };
  });
  check(report.clipped === 0, `${tab}: no caption is cut off (${report.frames} steps)`);
  check(report.smallest >= 0.75, `${tab}: animations stay readable (smallest scale ${report.smallest})`);
}
await context.close();

// 4. If a recording is missing, the phone's voice takes over.
({ context, page } = await open({ noRecordings: true }));
await page.click('.card .stage');
await wait(2500);
check(await page.evaluate(() => window.__spoken.length) >= 2, 'without a recording, the phone voice reads instead');
await context.close();

// 5. On a laptop, Ask opens claude.ai in a new tab.
{
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await context.addInitScript(mockVoice);
  await context.route('https://claude.ai/**', r => r.fulfill({ contentType: 'text/html', body: 'stub' }));
  const page = await context.newPage();
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(url);
  await page.waitForSelector('.card .stage');
  await page.click('.card .ask');
  await wait(400);
  await page.fill('.ask-input', 'What is deferred revenue?');
  const popup = context.waitForEvent('page', { timeout: 5000 }).catch(() => null);
  await page.click('.ask-send');
  const tab = await popup;
  const target = decodeURIComponent(tab?.url() || '');
  check(target.startsWith('https://claude.ai/new?q=') && target.includes('What is deferred revenue?'), 'on a laptop, Ask opens claude.ai in a new tab');
  await context.close();
}

check(errors.length === 0, `no errors in the browser${errors.length ? `: ${errors.slice(0, 3).join(' | ')}` : ''}`);
await browser.close();
server.close();
console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed');
process.exit(failures ? 1 : 0);
