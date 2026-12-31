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

// Slashes and dashes mean different things in a ratio and in a formula.
function sayMath(text) {
  const formula = text.includes('=');
  let t = (formula ? text : text.replace(/(\d[\d,.]*%?)\s?–\s?(?=\$?\d)/g, '$1 to '))   // "1 – 2 hours"
    .replace(/([?.!”"])\s\/\s/g, '$1 or ')
    .replace(/\s\/\s(?=(?:Why|Tell|How|What)\b)/g, ' or ')
    .replace(/\b50 \/ 50\b/g, '50 50')
    .replace(/(\$[\d.,]*)\s\/\s(?=(?:[kMG]Wh?|share|barrel|unit)\b)/g, '$1 per ')
    .replace(/\b([a-z][a-z-]*) \/ (?=[a-z])/g, '$1 or ')
    .replace(/\bIFRS \/ U\.S\./g, 'IFRS or U.S.')
    .replace(/\b([A-Z]{1,6}) \/ ([A-Z]{1,8})\b/g, '$1 to $2')
    .replace(/\s\/\s(?=[$(\d])/g, ' divided by ')
    .replace(/\s\/\s/g, formula ? ' divided by ' : ' to ')
    .replace(/(\S)\s\*\s(?=\S)/g, '$1 times ')
    .replace(/~\s?(?=[$\d])/g, 'about ')
    .replace(/\bTEV\b/g, 'T E V');
  if (formula) t = t.replace(/([\d%)A-Za-z])\s[–−-]\s(?=[$(\dA-Z])/g, '$1 minus ');
  return t;
}

export function toSpeech(text) {
  return SPOKEN.reduce((t, [re, to]) => t.replace(re, to), sayMath(String(text))).replace(/\*\*/g, '');
}

// Spelled out for the recorded narrator (tools/narrate.py), which reads text literally.
const ORDINAL = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth', 'thirteenth', 'fourteenth', 'fifteenth', 'sixteenth', 'seventeenth', 'eighteenth', 'nineteenth', 'twentieth', 'twenty-first', 'twenty-second', 'twenty-third', 'twenty-fourth', 'twenty-fifth', 'twenty-sixth', 'twenty-seventh', 'twenty-eighth', 'twenty-ninth', 'thirtieth', 'thirty-first'];
const ONES = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const twoDigits = n => n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10] : '');
const yearWords = y => {
  if (y >= 2000 && y < 2010) return 'two thousand' + (y % 100 ? ' ' + ONES[y % 100] : '');
  const first = twoDigits(Math.floor(y / 100)), last = y % 100;
  return `${first} ${last === 0 ? 'hundred' : last < 10 ? 'oh ' + ONES[last] : twoDigits(last)}`;
};
// Spellings checked against a speech-to-text model (letters with dots are read one by one).
const ACRONYMS = {
  EBITDA: 'eebitda', EBIT: 'eebit', WACC: 'wack', ESOP: 'ee-sop', NOPAT: 'no-pat',
  BAC: 'B.A.C.', ASC: 'A.S.C.', DCF: 'D.C.F.', LBO: 'L.B.O.', EPS: 'E.P.S.', NPV: 'N.P.V.', LSEG: 'L.S.E.G.', TPIP: 'T.P.I.P.', IRR: 'I.R.R.', EV: 'E.V.'
};

export function toNarration(text) {
  return String(text)
    .replace(/\*\*/g, '')
    .replace(/\bEV\/EBITDA\b/g, 'E V to EBITDA')
    .replace(/\bEV\/EBIT\b/g, 'E V to EBIT')
    .replace(/\bP\/E\b/g, 'P to E')
    .replace(/M&A/g, 'M and A')
    .replace(/Q&A/g, 'Q and A')
    .replace(/\bAircoil\b/g, 'Air Coil')
    .replace(/\bSection 232\b/g, 'Section two thirty-two')
    .replace(/\bMcMoRan\b/g, 'Mac Moran')
    .replace(/\bSection 1498\b/g, 'Section fourteen ninety-eight')
    .replace(/\bvs\.?(?=\s)/g, 'versus')
    .replace(/\$(\d{1,3}),000 million\b/g, '$$$1 billion')   // "$5,000 million" is "5 billion dollars"
    .replace(/\b10-([KQ])(s?)\b/g, (m, form, many) => `10 ${form}${many ? "'s" : ''}`)
    // "a $100 machine" is said "a 100 dollar machine"
    .replace(/\b(a|an|the|each|one|your|their|its|that|this|another|every|A|An|The|Each|One|Your|Their|Its|That|This|Another|Every) \$(\d[\d,]*)((?:\s(?:million|billion))?) (?=(?:noncontrolling|option|account|stake|mortgage|electricity bill|asset|cash dividend|tax benefit|deferred tax|convertible|repayment|total|gap|reduction|advantage|machine|cost|outflow|drop|bike|loan|lawn|mower|purchase|bill|price|fee|payment|investment|dividend|bond|note|charge|gain|loss|increase|decrease|fall|rise|write-down|impairment|expense|sale|share|asset|company|building|house|business|deal|offer|premium|liability|refund|down payment)s?\b)/g,
      (m, art, num, unit) => `${art} ${num}${unit} dollar `)
    .replace(/([+−-])?\$(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?(\s(?:thousand|million|billion|trillion))?/g, (m, sign, whole, dec, unit) => {
      const lead = sign === '+' ? 'plus ' : sign ? 'minus ' : '';
      const dollars = whole === '1' ? 'dollar' : 'dollars';
      if (dec && dec.length === 2 && !unit) return `${lead}${whole} ${dollars}${dec === '00' ? '' : ` and ${Number(dec)} cents`}`;
      const value = Number(whole.replace(/,/g, ''));
      if (!dec && !unit && value > 1000 && value < 10000 && value % 100 === 0 && value % 1000 !== 0) {
        return `${lead}${twoDigits(value / 100)} hundred dollars`;   // "twelve hundred dollars"
      }
      return `${lead}${whole}${dec ? '.' + dec : ''}${unit || ''} ${!dec && !unit ? dollars : 'dollars'}`;
    })
    .replace(/£(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?(\s(?:thousand|million|billion))?/g, (m, whole, dec, unit) => {
      if (dec && dec.length === 2 && !unit) return dec === '00' ? `${whole} pounds` : `${whole} pounds ${dec}`;   // "36 pounds 40"
      return `${whole}${dec ? '.' + dec : ''}${unit || ''} pounds`;
    })
    .replace(/S&P/g, 'S and P')
    .replace(/\bXi\b/g, 'Shee')
    .replace(/\bTyvek\b/g, 'Tie-vek')
    .replace(/(\d)\s?%/g, '$1 percent')
    .replace(/\b(\d+\.\d*[1-9])0+\b/g, '$1')   // 1.10 is read "one point one"
    .replace(/\b(January|February|March|April|May|June|July|August|September|October|November|December) (\d{1,2})(?:st|nd|rd|th)?\b/g,
      (m, month, day) => `${month} ${ORDINAL[Number(day)] || day}`)
    .replace(/(?<![\d,.$])(19|20)\d\d(?![\d,.]\d|\d)/g, y => yearWords(Number(y)))
    .replace(/\b(EBITDA|EBIT|WACC|ESOP|NOPAT|BAC|ASC|DCF|LBO|EPS|NPV|IRR|EV|TPIP|LSEG)\b/g, a => ACRONYMS[a])
    .replace(/×/g, ' times ')
    .replace(/÷/g, ' divided by ')
    .replace(/≈/g, ' about ')
    .replace(/=/g, ' equals ')
    .replace(/(^|\s)[−-](?=\d)/g, '$1minus ')
    .replace(/(^|\s)\+(?=\d)/g, '$1plus ')
    .replace(/\s+/g, ' ')
    .trim();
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
