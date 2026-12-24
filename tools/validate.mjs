// Checks every lesson before publishing. Run: node tools/validate.mjs
// Checks structure, video length (2-4 minutes), animation ids, required sections,
// all listed arithmetic, sources, and that no personal files or emails slipped in.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { timeline, clock } from '../js/player.js';
import { sceneIds } from '../js/scenes.js';
import { stamped } from './stamp.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const errors = [];
const warnings = [];
const err = (where, msg) => errors.push(`${where}: ${msg}`);
const warn = (where, msg) => warnings.push(`${where}: ${msg}`);
const readJSON = p => JSON.parse(readFileSync(p, 'utf8'));

const REQUIRED = {
  ib: ['full answer', 'big picture', 'term', 'step by step', 'example', 'mistakes', 'interview', 'follow-up'],
  terms: ['full answer', 'big picture', 'term', 'step by step', 'example', 'mistakes', 'interview', 'follow-up'],
  news: ['what happened', 'background', 'why it matters', 'interview angle'],
  facts: ['story', 'why it matters']
};

const words = x => JSON.stringify(x || '').split(/\s+/).length;

function arithmetic(where, checks) {
  for (const [expr, expected] of checks || []) {
    if (!/^[0-9+\-*/().\s]+$/.test(expr)) { err(where, `unsafe check expression: ${expr}`); continue; }
    const got = Function(`"use strict"; return (${expr});`)();
    const tolerance = Math.max(0.006, Math.abs(expected) * 0.0005);
    if (!(Math.abs(got - expected) <= tolerance)) err(where, `math check failed: ${expr} = ${got}, lesson says ${expected}`);
  }
}

let count = 0;
for (const tab of ['ib', 'news', 'terms', 'facts']) {
  const indexPath = join(root, 'content', tab, 'index.json');
  const index = readJSON(indexPath).lessons;
  const ids = new Set();
  for (const meta of index) {
    const where = `content/${tab}/${meta.file}`;
    const path = join(root, 'content', tab, meta.file);
    if (ids.has(meta.id)) err(where, `duplicate id ${meta.id}`);
    ids.add(meta.id);
    for (const k of ['id', 'file', 'title', 'topic']) if (!meta[k]) err(where, `index entry missing ${k}`);
    if (tab === 'news' && !/^\d{4}-\d{2}-\d{2}$/.test(meta.date || '')) err(where, 'news entry needs a YYYY-MM-DD date');
    if (!existsSync(path)) { err(where, 'file is missing'); continue; }
    let lesson;
    try { lesson = readJSON(path); } catch (e) { err(where, `not valid JSON: ${e.message}`); continue; }
    count++;
    if (lesson.id !== meta.id) err(where, `id ${lesson.id} does not match index id ${meta.id}`);
    if (tab === 'ib' && !lesson.question) err(where, 'IB lessons need the question');

    // Video
    const video = lesson.video || [];
    if (video.length < 3) err(where, 'needs at least 3 chapters');
    for (const ch of video) {
      let known;
      try { known = new Set(sceneIds(ch.scene)); } catch (e) { err(where, e.message); continue; }
      for (const step of ch.steps) {
        if (!step.say) err(where, `${ch.chapter}: a step has no narration`);
        for (const key of ['show', 'focus', 'hide']) {
          for (const id of step[key] || []) if (!known.has(id)) err(where, `${ch.chapter}: unknown ${key} id "${id}"`);
        }
        for (const id of Object.keys(step.set || {})) if (!known.has(id)) err(where, `${ch.chapter}: unknown set id "${id}"`);
      }
    }
    const { total, steps } = timeline(video);
    const rec = meta.audio && existsSync(join(root, 'content', tab, meta.audio)) ? readJSON(join(root, 'content', tab, meta.audio)) : null;
    const length = rec?.duration || total;
    if (length < 120 || length > 240) err(where, `video runs ${clock(length)}; keep it between 2 and 4 minutes`);
    const long = steps.flatMap(s => s.sentences).filter(s => s.length > 120);
    long.forEach(s => warn(where, `long caption (${s.length} characters): "${s.slice(0, 60)}…"`));

    // Written lesson
    const heads = (lesson.lesson || []).map(s => s.h.toLowerCase());
    for (const need of REQUIRED[tab]) if (!heads.some(h => h.includes(need))) err(where, `lesson is missing a "${need}" section`);
    if (words(lesson.lesson) < (tab === 'ib' || tab === 'terms' ? 600 : 300)) err(where, 'written lesson is too short');
    if (!lesson.simpler?.length) err(where, 'missing "simpler"');
    if (lesson.deeper?.length !== 3) err(where, 'needs exactly 3 "deeper" levels');
    if (tab === 'news' || tab === 'facts') {
      if (!lesson.sources?.length) err(where, 'needs at least one source');
      for (const s of lesson.sources || []) {
        if (!/^https:\/\//.test(s.url || '')) err(where, `source link must start with https://: ${s.url}`);
        if (!s.title || !s.publisher) err(where, 'source needs a title and publisher');
      }
    }
    if ((tab === 'ib' || tab === 'terms' || tab === 'news') && !lesson.checks?.length) warn(where, 'no math checks listed');
    arithmetic(where, lesson.checks);

    // Recorded narration must match the script, or the app falls back to the phone voice.
    if (meta.audio) {
      const timingPath = join(root, 'content', tab, meta.audio);
      if (!existsSync(timingPath)) err(where, `recording listed but missing: ${meta.audio}`);
      else {
        const rec = readJSON(timingPath);
        const spoken = steps.flatMap(s => s.sentences);
        if (rec.sentences.length !== spoken.length || rec.sentences.some((r, i) => r[0] !== spoken[i])) {
          err(where, 'recording is out of date: run python3 tools/narrate.py');
        }
        if (!existsSync(join(dirname(timingPath), rec.src))) err(where, `audio file missing: ${rec.src}`);
      }
    } else warn(where, 'no recording yet (python3 tools/narrate.py)');

    console.log(`ok  ${relative(root, path).padEnd(40)} video ${rec ? clock(rec.duration) + ' recorded' : '~' + clock(total)}  ${steps.length} steps`);
  }
}

// index.html must point at the current code.
const html = readFileSync(join(root, 'index.html'), 'utf8');
if (stamped(html) !== html) err('index.html', 'out of date: run node tools/stamp.mjs');

// Privacy guard: no PDFs (the imported guide must never be committed) and no email addresses.
function walk(dir) {
  return readdirSync(dir).flatMap(name => {
    if (name === '.git' || name === 'node_modules') return [];
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}
for (const file of walk(root)) {
  const name = relative(root, file);
  if (/\.pdf$/i.test(name)) err(name, 'PDF files must never be in the project');
  if (/\.(png|jpg|ico|mp3)$/i.test(name) || name.startsWith('vendor/')) continue;
  const found = readFileSync(file, 'utf8').match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g);
  const personal = (found || []).filter(e => !/@(anthropic\.com|example\.com)$/i.test(e));
  if (personal.length) err(name, `looks like an email address: ${personal[0]}`);
}

warnings.forEach(w => console.log(`warn ${w}`));
if (errors.length) {
  console.error(`\n${errors.length} problem(s):\n- ${errors.join('\n- ')}`);
  process.exit(1);
}
console.log(`\nAll ${count} lessons passed.`);
