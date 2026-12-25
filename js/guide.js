// "My guide": reads a question-and-answer PDF on this phone and keeps it in the
// browser's own storage (IndexedDB). Nothing is uploaded anywhere.
import { readPage, parseGuide, numberingProblems, blocksText, runsText } from './guide-parse.js';
import { splitSentences, keepSigns } from './text.js';

const PDFJS = '../vendor/pdfjs-6.5.438/';
const DB = 'dealdesk-guide';
const STORES = ['guide', 'pictures', 'extras'];

// ---------- storage ----------
function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => STORES.forEach(s => req.result.createObjectStore(s));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

const request = req => new Promise((resolve, reject) => {
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});

async function transact(stores, mode, work) {
  const db = await openDB();
  try {
    const tx = db.transaction(stores, mode);
    const finished = new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onabort = tx.onerror = () => reject(tx.error);
    });
    const result = await work(name => tx.objectStore(name));
    await finished;
    return result;
  } finally {
    db.close();
  }
}

let cache;   // the loaded guide, so switching tabs stays quick

export async function loadGuide() {
  if (cache !== undefined) return cache;
  try {
    cache = await transact(STORES, 'readonly', async store => {
      // Ask for everything at once; some iPhones close the transaction between waits.
      const [guide, names, blobs, extraKeys, extras] = await Promise.all([
        store('guide').get('current'),
        store('pictures').getAllKeys(), store('pictures').getAll(),
        store('extras').getAllKeys(), store('extras').getAll()
      ].map(request));
      if (!guide) return null;
      return {
        ...guide,
        pictures: new Map(names.map((n, i) => [n, URL.createObjectURL(blobs[i])])),
        extras: new Map(extraKeys.map((k, i) => [k, extras[i]]))
      };
    });
  } catch (e) {
    console.warn('Could not open the saved guide', e);
    cache = null;
  }
  return cache;
}

export async function removeGuide() {
  await transact(STORES, 'readwrite', async store => STORES.forEach(s => store(s).clear()));
  cache = undefined;
}

// ---------- importing the PDF ----------
async function hash(text) {
  const clean = text.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(clean));
  return [...new Uint8Array(bytes)].slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join('');
}

// Cuts one picture (usually a table) out of its page.
async function cropPicture(doc, pageIndex, box, drawn) {
  let shot = drawn.get(pageIndex);
  if (!shot) {
    const page = await doc.getPage(pageIndex + 1);
    const viewport = page.getViewport({ scale: 2 });
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    await page.render({ canvas, viewport }).promise;
    drawn.set(pageIndex, shot = { canvas, viewport, origin: page.view });
  }
  const [vx, vy] = shot.origin;
  const [a, b, c, d, e, f] = shot.viewport.transform;     // page points to canvas pixels
  const toCanvas = (x, y) => [a * x + c * y + e, b * x + d * y + f];
  const [x0, y0] = toCanvas(box.x + vx, box.y + vy);
  const [x1, y1] = toCanvas(box.x + vx + box.w, box.y + vy + box.h);
  const crop = document.createElement('canvas');
  crop.width = Math.max(1, Math.round(Math.abs(x1 - x0)));
  crop.height = Math.max(1, Math.round(Math.abs(y1 - y0)));
  crop.getContext('2d').drawImage(shot.canvas, Math.min(x0, x1), Math.min(y0, y1), crop.width, crop.height, 0, 0, crop.width, crop.height);
  return new Promise((resolve, reject) => crop.toBlob(b => b ? resolve(b) : reject(new Error('picture')), 'image/png'));
}

export async function importPdf(file, onProgress = () => {}) {
  const pdfjs = await import(`${PDFJS}pdf.min.mjs`);
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(`${PDFJS}pdf.worker.min.mjs`, import.meta.url).href;
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), fontExtraProperties: true });
  const doc = await task.promise;
  try {
    const pages = [];
    for (let p = 1; p <= doc.numPages; p++) {
      onProgress(`Reading page ${p} of ${doc.numPages}…`, p / (doc.numPages + 8));
      const page = await doc.getPage(p);
      pages.push(await readPage(page, pdfjs.OPS));
      page.cleanup();
    }
    onProgress('Sorting out the questions…', 0.96);
    const { sections, questions } = parseGuide(pages);
    if (!questions.length) throw new Error('no-questions');

    const pictures = [];
    const drawn = new Map();
    const used = new Map();
    for (const q of questions) {
      q.key = await hash(blocksText(q.question));
      const seen = (used.get(q.key) || 0) + 1;
      used.set(q.key, seen);
      q.id = `guide-${q.key}${seen > 1 ? `-${seen}` : ''}`;
      for (const [i, block] of q.blocks.entries()) {
        if (block.type !== 'img') continue;
        block.picture = `${q.id}-${i}`;
        pictures.push([block.picture, await cropPicture(doc, block.page, block.box, drawn)]);
        delete block.box;
      }
    }

    const problems = numberingProblems({ sections, questions });
    const guide = {
      meta: { name: file.name, added: new Date().toISOString(), pages: doc.numPages, total: questions.length, problems },
      sections: sections.map((s, i) => ({ title: s.title, count: questions.filter(q => q.section === i).length })),
      questions
    };
    onProgress('Saving on this phone…', 0.99);
    await transact(['guide', 'pictures'], 'readwrite', async store => {
      store('guide').clear();
      store('pictures').clear();
      store('guide').put(guide, 'current');
      pictures.forEach(([name, blob]) => store('pictures').put(blob, name));
    });
    cache = undefined;
    return guide;
  } finally {
    await task.destroy();
  }
}

// ---------- study extras (a second file: Simpler, Go deeper, extra animation) ----------
export async function importExtras(file) {
  let data;
  try { data = JSON.parse(await file.text()); } catch { throw new Error('not-extras'); }
  if (data?.type !== 'dealdesk-extras' || !data.items) throw new Error('not-extras');
  const entries = Object.entries(data.items);
  await transact(['extras'], 'readwrite', async store => entries.forEach(([k, v]) => store('extras').put(v, k)));
  cache = undefined;
  const guide = await loadGuide();
  return { added: entries.length, matched: guide ? guide.questions.filter(q => guide.extras.has(q.key)).length : 0 };
}

// ---------- turning a question into a lesson the app can play ----------
const plain = block => runsText(block.runs);

// Long sentences are captioned (and read) in shorter pieces, split at natural
// pauses. The words stay exactly the same.
export function captionPieces(sentence, max = 120) {
  const out = [];
  let rest = sentence.trim();
  while (rest.length > max) {
    let cut = -1;
    for (const pause of [/[;:] /g, / [–—] /g, /, /g, / (?=(?:and|but|or|so|which|because|while|if) )/g, / /g]) {
      for (const m of rest.matchAll(pause)) {
        const end = m.index + m[0].length;
        if (end <= max && end >= max * 0.35 && end > cut) cut = end;
      }
      if (cut > 0) break;
    }
    if (cut <= 0) cut = max;
    out.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) out.push(rest);
  return out;
}

const spokenPieces = text => splitSentences(text).flatMap(s => captionPieces(s));

// What the animation shows while a paragraph is read: its bold terms, its
// arithmetic, or else how it starts. Each appears when it is spoken.
function keyPoints(block, sentences) {
  const whole = plain(block);
  const at = text => Math.max(0, sentences.findIndex(s => s.includes(text.slice(0, 24))));
  const bold = block.runs.filter(r => r.f.includes('b')).map(r => r.s.replace(/^[\s“"(]+|[\s:;,.”")–-]+$/g, ''))
    .filter(s => s.length > 2 && s.length <= 48 && s.length < whole.length - 8);
  if (bold.length) return [...new Set(bold)].slice(0, 3).map(text => ({ kind: 'term', text, at: at(text) }));
  const math = sentences.findIndex(s => /[=]|\d%?\s?[*×/+]\s?\(?\$?\d/.test(s));
  if (math >= 0 && sentences[math].length <= 110) return [{ kind: 'math', text: sentences[math].replace(/[.:]$/, ''), at: math }];
  const tidy = s => s.replace(/[\s,;:.?!”“"(–-]+$/, '');
  let lead = tidy(sentences[0].split(/[:;(]| – |, /)[0]);
  if (lead.length < 14) lead = tidy(sentences[0]);
  if (lead.length > 58) lead = `${tidy(lead.slice(0, 56).replace(/\s+\S*$/, ''))}…`;
  return [{ kind: 'point', text: lead, at: 0 }];
}

function answerChapters(blocks, pictures) {
  const groups = [];
  let group = null;
  for (const block of blocks) {
    if (block.type === 'img') { groups.push(group = { picture: pictures.get(block.picture), steps: [], items: [] }); continue; }
    const sentences = splitSentences(plain(block));
    const keys = keyPoints(block, sentences);
    const pieces = sentences.map(s => captionPieces(s));
    const said = pieces.flat();
    const full = group && !group.picture && (group.steps.length + said.length > 8 || group.items.length + keys.length > 5);
    if (!group || full) groups.push(group = { steps: [], items: [] });
    const first = group.steps.length;
    said.forEach(say => group.steps.push({ say }));
    if (group.picture) continue;
    for (const k of keys) {
      const id = `k${group.items.length + 1}`;
      group.items.push({ id, kind: k.kind, text: k.text });
      // The piece where these words are said.
      const start = pieces.slice(0, k.at).reduce((n, p) => n + p.length, 0);
      const found = said.findIndex((s, i) => i >= start && s.includes(k.text.slice(0, 18)));
      const step = group.steps[first + (found >= 0 ? found : start)];
      step.show = [...(step.show || []), id];
      step.focus = step.show;
    }
  }
  const spoken = groups.filter(g => !g.picture).length;
  let n = 0;
  return groups.map(g => g.picture
    ? { chapter: 'Table', scene: { type: 'picture', kicker: 'From your guide', src: g.picture, initial: ['kicker', 'picture'] }, steps: g.steps.length ? g.steps : [{ say: 'Take a moment with this table.' }] }
    : { chapter: spoken > 1 ? `Answer ${++n}` : 'Answer', scene: { type: 'keys', heading: 'Key points', items: g.items }, steps: g.steps });
}

export function guideLesson(guide, q) {
  const extra = guide.extras.get(q.key);
  const question = blocksText(q.question);
  const asked = q.question.flatMap(b => spokenPieces(plain(b)));
  return {
    id: q.id,
    guide: true,
    number: q.n,
    title: `Question ${q.n}`,
    question,
    questionBlocks: q.question,
    answerBlocks: q.blocks,
    pictures: guide.pictures,
    video: [
      { chapter: 'Question', scene: { type: 'ask', kicker: `Question ${q.n}`, text: keepSigns(question), initial: ['kicker', 'text'] }, steps: asked.map(say => ({ say, focus: ['text'] })) },
      ...answerChapters(q.blocks, guide.pictures),
      ...(extra?.video || [])
    ],
    // Used by the preview line and by Ask.
    lesson: [{ h: 'Answer', body: q.blocks.filter(b => b.type !== 'img').map(plain) }],
    simpler: extra?.simpler,
    deeper: extra?.deeper
  };
}

// The card list entry for one question.
export const guideEntry = (guide, q) => ({
  id: q.id,
  title: blocksText(q.question).replace(/\n/g, ' '),
  topic: guide.sections[q.section].title,
  level: 'My guide',
  question: q
});

// Draws question or answer paragraphs exactly as written, with bold, italics,
// bullet points and pictures.
export function renderGuide(blocks, into, pictures) {
  let list = null;
  for (const block of blocks) {
    if (block.type === 'img') {
      list = null;
      const img = into.appendChild(document.createElement('img'));
      img.className = 'guide-picture';
      img.src = pictures.get(block.picture) || '';
      img.alt = 'Table from your guide';
      continue;
    }
    let node;
    if (block.type === 'li') {
      if (!list) { list = into.appendChild(document.createElement('ul')); list.className = 'guide-list'; }
      node = list.appendChild(document.createElement('li'));
      node.dataset.marker = block.marker;
    } else {
      list = null;
      node = into.appendChild(document.createElement('p'));
    }
    for (const run of block.runs) {
      let piece = document.createTextNode(keepSigns(run.s));
      if (run.f.includes('i')) { const em = document.createElement('em'); em.append(piece); piece = em; }
      if (run.f.includes('b')) { const b = document.createElement('strong'); b.append(piece); piece = b; }
      node.append(piece);
    }
  }
  return into;
}
