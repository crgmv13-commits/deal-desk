// Turns a question-and-answer PDF into questions, word for word, keeping bold,
// italics, lists and pictures. Works on this phone with pdf.js, and in tests.
// Nothing from any guide is written in this file: it only knows layout rules
// (bold numbered questions under larger headings).

const QUESTION = /^(\d{1,3})\.(?:\s+(?=\S)|(?=[A-Z“"‘']))/;
const BULLET = /^([•●▪■◦○‣∙·§»➔➢–-]|o(?=\s)|[\uF000-\uF0FF])\s*/;
const NUMBERED = /^((?:\d{1,2}|[a-zA-Z]|[ivxIVX]{1,4})[.)])\s+/;

// ---------- reading one page with pdf.js ----------
const mul = (m, n) => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]
];

function imageBoxes(ops, OPS) {
  const boxes = [];
  const stack = [];
  let ctm = [1, 0, 0, 1, 0, 0];
  const paints = new Set([OPS.paintImageXObject, OPS.paintInlineImageXObject, OPS.paintImageXObjectRepeat]);
  ops.fnArray.forEach((fn, i) => {
    const args = ops.argsArray[i];
    if (fn === OPS.save) stack.push(ctm);
    else if (fn === OPS.restore) ctm = stack.pop() || ctm;
    else if (fn === OPS.transform) ctm = mul(ctm, args);
    else if (fn === OPS.paintFormXObjectBegin) { stack.push(ctm); if (args?.[0]) ctm = mul(ctm, args[0]); }
    else if (fn === OPS.paintFormXObjectEnd) ctm = stack.pop() || ctm;
    else if (paints.has(fn)) {
      const pts = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([x, y]) => [ctm[0] * x + ctm[2] * y + ctm[4], ctm[1] * x + ctm[3] * y + ctm[5]]);
      const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
      boxes.push({ x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) });
    }
  });
  return boxes;
}

export async function readPage(page, OPS) {
  const ops = await page.getOperatorList();        // loads the fonts too
  const view = page.view;                           // [x0, y0, x1, y1]
  const fonts = new Map();
  const style = id => {
    if (!fonts.has(id)) {
      let name = '';
      try { name = page.commonObjs.get(id)?.name || ''; } catch { /* font not loaded */ }
      fonts.set(id, { bold: /bold|black|heavy|semibold|demi/i.test(name), italic: /italic|oblique/i.test(name) });
    }
    return fonts.get(id);
  };
  // Read the text with a plain reader loop (older iPhones can't "for await" a stream).
  const items = [];
  const reader = page.streamTextContent().getReader();
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    for (const it of value.items) {
      if (typeof it.str !== 'string' || !it.str) continue;
      const t = it.transform;
      items.push({ s: it.str, x: t[4] - view[0], y: t[5] - view[1], w: it.width, h: it.height, ...style(it.fontName) });
    }
  }
  const annots = await page.getAnnotations();
  const links = annots.filter(a => a.subtype === 'Link' && !a.url && a.dest)
    .map(a => ({ x0: a.rect[0] - view[0], y0: a.rect[1] - view[1], x1: a.rect[2] - view[0], y1: a.rect[3] - view[1] }));
  const images = imageBoxes(ops, OPS).map(b => ({ ...b, x: b.x - view[0], y: b.y - view[1] }));
  return { width: view[2] - view[0], height: view[3] - view[1], items, images, links };
}

// ---------- lines ----------
function toLines(page) {
  const top = page.height - 88, bottom = 52;      // page header and footer
  const body = page.items.filter(i => i.y < top && i.y > bottom);
  const big = body.filter(i => i.h > 9 || !i.s.trim());
  const small = body.filter(i => i.h <= 9 && i.s.trim());
  const lines = [];
  for (const it of [...big].sort((a, b) => b.y - a.y || a.x - b.x)) {
    let line = lines.find(l => Math.abs(l.y - it.y) <= 2.5);
    if (!line) lines.push(line = { y: it.y, items: [] });
    line.items.push(it);
  }
  // Raised letters such as the "th" in "10th" belong to the line just below.
  for (const it of small) {
    const line = lines.filter(l => it.y - l.y >= -3 && it.y - l.y <= 8).sort((a, b) => Math.abs(it.y - a.y) - Math.abs(it.y - b.y))[0];
    if (line) line.items.push(it); else lines.push({ y: it.y, items: [it] });
  }
  lines.sort((a, b) => b.y - a.y);
  return lines.map(finishLine).filter(Boolean);

  function finishLine(line) {
    line.items.sort((a, b) => a.x - b.x);
    const solid = line.items.filter(i => i.s.trim());
    if (!solid.length) return null;
    const runs = [];
    const gaps = [];                                  // wide gaps suggest a table row
    let end = null;
    for (const it of line.items) {
      let s = it.s;
      if (end !== null && it.x - end > 1.6 && s && !/^\s/.test(s) && runs.length && !/\s$/.test(runs[runs.length - 1].s)) s = ' ' + s;
      if (end !== null && s.trim() && it.x - end > 24) gaps.push(runs.length);
      const flags = (it.bold ? 'b' : '') + (it.italic ? 'i' : '');
      const last = runs[runs.length - 1];
      if (last && (last.f === flags || !s.trim())) last.s += s;
      else runs.push({ s, f: flags });
      if (it.s.trim()) end = it.x + it.w;
    }
    const chars = solid.reduce((n, i) => n + i.s.trim().length, 0);
    const boldChars = solid.filter(i => i.bold).reduce((n, i) => n + i.s.trim().length, 0);
    const text = runs.map(r => r.s).join('').replace(/\s+/g, ' ').trim();
    return {
      y: line.y, x: solid[0].x, right: end, runs, text,
      size: Math.max(...solid.map(i => i.h)),
      bold: boldChars / chars >= 0.9,
      boldStart: solid[0].bold
    };
  }
}

const isTopLink = (line, links) => line.text.length <= 30 && links.some(l =>
  line.y >= l.y0 - 4 && line.y <= l.y1 && line.x >= l.x0 - 4 && line.right <= l.x1 + 8);

// ---------- runs and paragraphs ----------
const trimRuns = runs => {
  const out = runs.map(r => ({ ...r, s: r.s.replace(/\s+/g, ' ') })).filter(r => r.s);
  if (out.length) { out[0].s = out[0].s.replace(/^ /, ''); out[out.length - 1].s = out[out.length - 1].s.replace(/ $/, ''); }
  return out.filter(r => r.s);
};

function append(runs, more) {
  if (!runs.length) return runs.push(...more.map(r => ({ ...r })));
  const last = runs[runs.length - 1];
  // A line broken after a hyphen or slash continues without a space.
  const glue = /[A-Za-z0-9][-/]$|[—]$/.test(last.s) ? '' : ' ';
  last.s += glue;
  for (const r of more) {
    const tail = runs[runs.length - 1];
    if (tail.f === r.f) tail.s += r.s; else runs.push({ ...r });
  }
}

const stripMarker = (runs, length) => {
  let left = length;
  return runs.map(r => {
    const cut = Math.min(left, r.s.length);
    left -= cut;
    return { ...r, s: r.s.slice(cut) };
  }).filter(r => r.s);
};

export const runsText = runs => (runs || []).map(r => r.s).join('');
// A whole question or answer as plain text, one paragraph per line.
export const blocksText = blocks => (blocks || []).filter(b => b.type !== 'img')
  .map(b => (b.type === 'li' ? `${b.marker} ` : '') + runsText(b.runs)).join('\n');

// ---------- the whole document ----------
export function parseGuide(pages) {
  const all = [];
  pages.forEach((page, p) => {
    for (const line of toLines(page)) all.push({ ...line, p, skip: isTopLink(line, page.links || []), pageRight: page.width });
    for (const img of page.images || []) {
      const cy = img.y + img.h / 2;
      if (cy < page.height - 88 && img.w > 60 && img.h > 30) all.push({ image: img, p, y: img.y + img.h, x: img.x, text: '' });
    }
  });
  all.sort((a, b) => a.p - b.p || b.y - a.y);

  const textLines = all.filter(l => !l.image);
  const margin = mode(textLines.filter(l => l.size < 12.8).map(l => Math.round(l.x)));
  const rightEdge = percentile(textLines.filter(l => l.size < 12.8).map(l => l.right), 0.97);

  const sections = [];
  const questions = [];
  let section = null, q = null, block = null, prev = null, inQuestion = false;

  for (const line of all) {
    if (line.skip) continue;

    if (line.image) {
      if (q) { block = { type: 'img', page: line.p, box: line.image }; q.blocks.push(block); block = null; }
      continue;
    }

    if (line.size >= 12.8) {                       // a section heading
      if (prev?.heading && prev.p === line.p && prev.y - line.y < line.size * 1.6) section.title += ' ' + line.text;
      else sections.push(section = { title: line.text, count: 0 });
      q = block = null;
      inQuestion = false;
      prev = { ...line, heading: true };
      continue;
    }

    const gap = prev && prev.p === line.p ? prev.y - line.y : Infinity;
    const num = line.text.match(QUESTION);
    if (section && num && line.boldStart && line.bold && line.x < margin + 8) {
      block = { type: 'p', runs: trimRuns(stripMarker(line.runs, leadingSpace(line.runs) + num[0].length)), textX: line.x };
      q = { section: sections.indexOf(section), n: Number(num[1]), page: line.p, question: [block], blocks: [] };
      questions.push(q);
      section.count++;
      inQuestion = true;
      prev = line;
      continue;
    }

    if (!q) { prev = line; continue; }              // introductions and contents pages

    // A question can run to several bold paragraphs and bold bullet points.
    // Its answer starts at the first line that is not bold.
    if (inQuestion && !(line.bold && (gap <= line.size * 2.8 || gap === Infinity))) { inQuestion = false; block = null; }
    const target = inQuestion ? q.question : q.blocks;

    const indented = line.x > margin + 8;
    const bullet = indented && line.text.match(BULLET);
    const numbered = indented && !bullet && line.text.match(NUMBERED);
    const sameParagraph = block && block.type !== 'img' && !bullet && !numbered && (
      (prev.p === line.p && gap <= line.size * 1.5 && Math.abs(line.x - block.textX) < 20) ||
      (prev.p !== line.p && prev.right > rightEdge - 80 && !/[.?!:”"]$/.test(prev.text)) ||
      (prev.p !== line.p && /^[a-z]/.test(line.text)));

    if (sameParagraph) {
      append(block.runs, trimRuns(line.runs));
    } else if (bullet || numbered) {
      const marker = (bullet || numbered)[1];
      const level = Math.max(1, Math.round((line.x - margin) / 30));
      const body = stripMarker(line.runs, leadingSpace(line.runs) + (bullet || numbered)[0].length);
      block = { type: 'li', level, marker: bullet ? '•' : marker, runs: trimRuns(body), textX: line.x + 18 };
      target.push(block);
    } else {
      block = { type: 'p', runs: trimRuns(line.runs), textX: line.x };
      if (indented) block.level = Math.max(1, Math.round((line.x - margin) / 30));
      target.push(block);
    }
    prev = line;
  }

  const tidy = blocks => blocks.filter(b => b.type === 'img' || runsText(b.runs).trim()).map(({ textX, ...b }) => b);
  for (const item of questions) {
    item.question = tidy(item.question);
    item.blocks = tidy(item.blocks);
  }
  return { sections, questions };
}

const leadingSpace = runs => runsText(runs).length - runsText(runs).replace(/^\s+/, '').length;

function mode(values) {
  const counts = new Map();
  for (const v of values) counts.set(v, (counts.get(v) || 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 72;
}

function percentile(values, p) {
  const s = [...values].sort((a, b) => a - b);
  return s[Math.floor((s.length - 1) * p)] ?? 540;
}

// Numbering inside each section should run 1, 2, 3… so gaps reveal missed questions.
export function numberingProblems({ sections, questions }) {
  const out = [];
  sections.forEach((s, i) => {
    const ns = questions.filter(q => q.section === i).map(q => q.n);
    ns.forEach((n, k) => { if (n !== k + 1) out.push({ section: s.title, expected: k + 1, got: n }); });
  });
  return out;
}
