// Stamps index.html with the version of the code, so a reload always gets the
// newest files instead of the browser's saved copies. Run before publishing.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

export function stamped(html) {
  const scripts = readdirSync(join(root, 'js')).filter(f => f.endsWith('.js')).sort();
  const hash = createHash('sha1');
  for (const f of [...scripts.map(f => `js/${f}`), 'css/app.css']) hash.update(f).update(readFileSync(join(root, f)));
  const v = hash.digest('hex').slice(0, 8);
  const imports = Object.fromEntries(scripts.map(f => [`./js/${f}`, `./js/${f}?v=${v}`]));
  return html
    .replace(/<script type="importmap">[\s\S]*?<\/script>/, `<script type="importmap">${JSON.stringify({ imports })}</script>`)
    .replace(/href="css\/app\.css[^"]*"/, `href="css/app.css?v=${v}"`)
    .replace(/src="js\/app\.js[^"]*"/, `src="js/app.js?v=${v}"`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const path = join(root, 'index.html');
  writeFileSync(path, stamped(readFileSync(path, 'utf8')));
  console.log('index.html stamped');
}
