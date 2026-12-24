// Prints each lesson's narration as JSON for tools/narrate.py.
// Usage: node tools/sentences.mjs [content/tab/file.json ...]
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { timeline } from '../js/player.js';
import { toNarration } from '../js/text.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const only = process.argv.slice(2);
const out = [];
for (const tab of ['ib', 'news', 'terms', 'facts']) {
  const { lessons } = JSON.parse(readFileSync(join(root, 'content', tab, 'index.json')));
  for (const meta of lessons) {
    const path = `content/${tab}/${meta.file}`;
    if (only.length && !only.includes(path)) continue;
    const { steps } = timeline(JSON.parse(readFileSync(join(root, path))).video);
    const sentences = steps.flatMap((st, i) => st.sentences.map((text, k) => {
      const lastInStep = k === st.sentences.length - 1;
      const newChapter = steps[i + 1] && steps[i + 1].c !== st.c;
      return { text, spoken: toNarration(text), gap: !lastInStep ? 0.18 : newChapter ? 0.8 : 0.35 };
    }));
    out.push({ tab, id: meta.id, sentences });
  }
}
console.log(JSON.stringify(out));
