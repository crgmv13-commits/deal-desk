// Draws the Home Screen icon. Run: node tools/make-icons.mjs
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const svg = size => `
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="g" x1="0" y1="1" x2="0" y2="0">
      <stop offset="0" stop-color="#7c3aed"/>
      <stop offset="1" stop-color="#d8b4fe"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" fill="#000"/>
  <rect x="100" y="282" width="84" height="130" rx="22" fill="url(#g)"/>
  <rect x="214" y="214" width="84" height="198" rx="22" fill="url(#g)"/>
  <rect x="328" y="128" width="84" height="284" rx="22" fill="url(#g)"/>
  <path d="M112 210 L222 134 L264 164 L338 96" fill="none" stroke="#fff" stroke-width="30" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M292 90 L348 86 L346 142" fill="none" stroke="#fff" stroke-width="30" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

const browser = await chromium.launch();
const page = await browser.newPage();
for (const size of [180, 192, 512]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<body style="margin:0;background:#000">${svg(size)}</body>`);
  await page.screenshot({ path: new URL(`../icons/icon-${size}.png`, import.meta.url).pathname });
}
await browser.close();
console.log('Icons written.');
