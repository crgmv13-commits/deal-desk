// Text helpers shared by the app and the content checker (tools/validate.mjs).

// Split narration into sentences, so each caption matches what is being said.
export function splitSentences(text) {
  const out = [];
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    if (!'.!?'.includes(text[i])) continue;
    let j = i + 1;
    while (j < text.length && '"”’\')'.includes(text[j])) j++;
    if (j >= text.length) break;
    if (text[j] !== ' ') continue;                    // e.g. 16.3 or $82.64
    const next = text[j + 1] || '';
    if (!/[A-Z0-9$"“(+−-]/.test(next)) continue;      // e.g. "U.S. and"
    out.push(text.slice(start, j).trim());
    start = j + 1;
  }
  const rest = text.slice(start).trim();
  if (rest) out.push(rest);
  return out;
}

// Make finance shorthand sound right when read aloud. Captions keep the original.
const SPOKEN = [
  [/\bEV\/EBITDA\b/g, 'E V to ee-bit-dah'],
  [/\bEV\/EBIT\b/g, 'E V to ee-bit'],
  [/\bP\/E\b/g, 'P to E'],
  [/\bEBITDA\b/g, 'ee-bit-dah'],
  [/\bEBIT\b/g, 'ee-bit'],
  [/\bWACC\b/g, 'wack'],
  [/\bNOPAT\b/g, 'no-pat'],
  [/\bFY\s?(\d{4})\b/g, 'fiscal $1'],
  [/M&A/g, 'M and A'],
  [/Q&A/g, 'Q and A'],
  [/\bvs\.?(?=\s)/g, 'versus'],
  [/\$([\d,.]+)\s?bn\b/gi, '$$$1 billion'],
  [/(\d(?:\.\d+)?)×/g, '$1 times'],
  [/×/g, ' times '],
  [/÷/g, ' divided by '],
  [/≈/g, ' about '],
  [/→/g, ' to '],
  [/=/g, ' equals '],
  [/(^|\s)[−-](?=\$?\d)/g, '$1minus '],
  [/(^|\s)\+(?=\$?\d)/g, '$1plus '],
  [/−/g, ' minus '],
  [/\s[–—]\s/g, ', ']
];

export function toSpeech(text) {
  return SPOKEN.reduce((t, [re, to]) => t.replace(re, to), text).replace(/\*\*/g, '');
}

// Roughly how long a sentence takes to say, in seconds, at a given speed.
export function estimateSeconds(text, rate = 1) {
  const words = toSpeech(text).split(/\s+/).filter(Boolean);
  // Numbers take longer to say than they take to write.
  const extra = (text.match(/\$?\d[\d,.]*%?/g) || []).length * 1.2;
  return Math.max(0.9, (words.length + extra) / 2.7 + 0.2) / rate;
}

// A tiny, safe formatter for lesson text. Builds DOM nodes; never uses innerHTML.
// Each block is a string: paragraph, "- bullet", "1. step", "| table | row |", or "## heading".
export function renderBlocks(blocks, into) {
  let list = null, listType = '', table = null;
  const flush = () => { list = null; table = null; };
  for (const raw of blocks || []) {
    const line = String(raw);
    let m;
    if (line.startsWith('|')) {
      const cells = line.replace(/^\||\|$/g, '').split('|').map(c => c.trim());
      if (cells.every(c => /^:?-+:?$/.test(c))) continue;
      list = null;
      if (!table) {
        const wrap = node('div', 'table-wrap');
        table = node('table');
        wrap.append(table);
        into.append(wrap);
      }
      const tr = node('tr');
      const tag = table.rows.length === 0 ? 'th' : 'td';
      cells.forEach(c => { const td = node(tag); inline(c, td); tr.append(td); });
      table.append(tr);
    } else if ((m = line.match(/^- (.*)$/)) || (m = line.match(/^(\d+)\. (.*)$/))) {
      const type = line.startsWith('- ') ? 'ul' : 'ol';
      table = null;
      if (!list || listType !== type) {
        list = node(type);
        listType = type;
        if (type === 'ol') list.start = Number(m[1]);
        into.append(list);
      }
      const li = node('li');
      inline(type === 'ul' ? m[1] : m[2], li);
      list.append(li);
    } else if (line.startsWith('## ')) {
      flush();
      const h = node('h4');
      inline(line.slice(3), h);
      into.append(h);
    } else {
      flush();
      const p = node('p');
      inline(line, p);
      into.append(p);
    }
  }
  return into;
}

// Keep a minus or plus sign on the same line as its number.
export const keepSigns = s => String(s).replace(/([−+])(?=[$\d])/g, '$1\u2060');

export function inline(text, into) {
  keepSigns(text).split(/(\*\*[^*]+\*\*)/).forEach(part => {
    if (!part) return;
    if (part.startsWith('**') && part.endsWith('**')) {
      const b = node('strong');
      b.textContent = part.slice(2, -2);
      into.append(b);
    } else into.append(document.createTextNode(part));
  });
  return into;
}

function node(tag, cls) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  return n;
}
