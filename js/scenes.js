// The animation library. Style: black stage, thin white line art, spaced
// capitals, a soft glow, and purple for emphasis.
// A scene is drawn once per chapter; each narration step reveals, highlights
// or updates items by id.
import { inline } from './text.js';

const SVGNS = 'http://www.w3.org/2000/svg';

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) inline(text, n);
  return n;
}

function svg(tag, attrs = {}, parent) {
  const n = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  parent?.appendChild(n);
  return n;
}

// Words that arrive one after another.
function words(text, cls) {
  const box = el('div', cls);
  String(text).split(' ').forEach((w, i) => {
    const s = box.appendChild(el('span', 'bw', w));
    s.style.setProperty('--i', i);
    box.append(' ');
  });
  return box;
}

// Line icons on a 24×24 grid. ".draw" strokes draw themselves in.
const d = path => `<path class="draw" pathLength="1" d="${path}"/>`;
const ICONS = {
  person: '<circle class="solid" cx="12" cy="6" r="4.3"/><path class="solid" d="M5 23v-6.5A5.5 5.5 0 0 1 10.5 11h3a5.5 5.5 0 0 1 5.5 5.5V23z"/>',
  building: d('M4 22V3h11v19M15 9h5v13M2 22h20M7.5 7h4M7.5 11h4M7.5 15h4'),
  tower: d('M7 22c1.6-5.5 1.6-10 0-15h10c-1.6 5-1.6 9.500 0 15M5 22h14') + d('M9.500 4c0-1.500 1.500-1.500 1.500-3M13.500 4c0-1.500 1.500-1.500 1.500-3'),
  server: d('M4 3h16v5H4zM4 10h16v5H4zM4 17h16v5H4zM7 5.500h2M7 12.500h2M7 19.500h2'),
  chiller: d('M3 7h18v13H3zM6 20v2M18 20v2M14 11h4M14 14h4M14 17h4') + '<circle class="draw" pathLength="1" cx="8.500" cy="13.500" r="3.200"/>',
  dumbbell: d('M6 6v12M3 9v6M18 6v12M21 9v6M6 12h12'),
  money: d('M2 6h20v12H2z') + '<circle class="draw" pathLength="1" cx="12" cy="12" r="3"/>',
  check: '<circle class="draw" pathLength="1" cx="12" cy="12" r="10"/>' + d('M7.500 12.500l3 3 6-6.500'),
  cross: '<circle class="draw" pathLength="1" cx="12" cy="12" r="10"/>' + d('M8 8l8 8M16 8l-8 8'),
  star: '<path class="solid" d="M12 2l2.900 6.600 7.100.6-5.400 4.700 1.600 7L12 17.200 5.800 20.900l1.600-7L2 9.200l7.100-.6z"/>'
};

function icon(name, cls = 'ico') {
  const s = svg('svg', { viewBox: '0 0 24 24', class: cls, 'aria-hidden': 'true' });
  s.innerHTML = ICONS[name] || '';
  return s;
}

const tone = v => /^\s*[+]/.test(v) ? 'up' : /^\s*[−-]/.test(v) ? 'down' : '';

function setVal(node, text) {
  const target = node.querySelector('.val') || node;
  if (target.dataset.v === text) return;
  target.dataset.v = text;
  target.textContent = '';
  if (target instanceof SVGElement) target.textContent = String(text).replace(/\*\*/g, '');
  else inline(text, target);
  target.classList.remove('up', 'down', 'pop');
  const t = tone(text);
  if (t) target.classList.add(t);
  void target.getBoundingClientRect(); // restart the pop animation
  target.classList.add('pop');
}

const builders = {
  title(spec, root, reg) {
    if (spec.icon) root.appendChild(icon(spec.icon, 'ico title-ico'));
    reg('heading', root.appendChild(words(spec.heading, 'big-words')));
    if (spec.sub) reg('sub', root.appendChild(el('div', 'sub', spec.sub)));
    if (spec.tags) {
      const row = root.appendChild(el('div', 'tags'));
      spec.tags.forEach((t, i) => reg(`tag${i + 1}`, row.appendChild(el('span', 'tag', t))));
    }
  },

  points(spec, root, reg) {
    const list = root.appendChild(el('div', 'points'));
    spec.items.forEach(([id, text, sub], i) => {
      const row = list.appendChild(el('div', 'point'));
      if (spec.icon) row.appendChild(icon(spec.icon, 'ico point-ico'));
      else row.appendChild(el('span', 'num', String(i + 1)));
      const body = row.appendChild(el('div', 'point-body'));
      body.appendChild(el('div', 'point-text', text));
      if (sub) body.appendChild(el('div', 'point-sub', sub));
      reg(id, row);
    });
  },

  statements(spec, root, reg) {
    const wrap = root.appendChild(el('div', 'statements'));
    spec.blocks.forEach(b => {
      const block = wrap.appendChild(el('div', 'frame'));
      block.appendChild(el('div', 'frame-head', b.name));
      b.rows.forEach(([id, label, value]) => {
        const row = block.appendChild(el('div', 'stmt-row'));
        row.appendChild(el('span', 'label', label));
        const v = row.appendChild(el('span', 'val', value || ''));
        v.dataset.v = value || '';
        reg(id, row);
      });
    });
    if (spec.check) {
      const c = wrap.appendChild(el('div', 'check'));
      c.appendChild(el('span', 'val', ''));
      reg(spec.check, c);
    }
  },

  flow(spec, root, reg) {
    const col = root.appendChild(el('div', 'flow'));
    spec.items.forEach(item => {
      if (item.node) {
        const box = col.appendChild(el('div', `node ${item.style || ''}`));
        box.appendChild(icon(item.icon || 'building', 'ico node-ico'));
        const text = box.appendChild(el('div'));
        text.appendChild(el('div', 'node-label', item.label));
        if (item.sub) text.appendChild(el('div', 'node-sub val', item.sub));
        reg(item.node, box);
      } else {
        const a = col.appendChild(el('div', 'flow-arrow'));
        const line = svg('svg', { viewBox: '0 0 24 34', class: 'arrow-svg' }, a);
        line.innerHTML = d(item.dir === 'up' ? 'M12 32V3M6 9l6-6 6 6' : 'M12 2v29M6 25l6 6 6-6');
        a.appendChild(el('span', 'arrow-label val', item.label || ''));
        reg(item.arrow, a);
      }
    });
  },

  bars(spec, root, reg) {
    const row = root.appendChild(el('div', 'bars'));
    const max = spec.max || Math.max(...spec.bars.map(b => b.value));
    if (spec.person) row.appendChild(icon('person', 'ico bar-person'));
    spec.bars.forEach(b => {
      const col = row.appendChild(el('div', 'bar-col'));
      col.appendChild(el('div', 'bar-value val', b.text));
      const track = col.appendChild(el('div', 'bar-track'));
      const fill = track.appendChild(el('div', `bar-fill ${b.style || ''}`));
      fill.style.setProperty('--h', `${Math.max(3, (b.value / max) * 100)}%`);
      col.appendChild(el('div', 'bar-label', b.label));
      reg(b.id, col);
    });
    if (spec.note) reg(spec.note.id, root.appendChild(el('div', 'note val', spec.note.text)));
  },

  // Steps going up (or walked down): a person moves to the latest one shown.
  stairs(spec, root, reg) {
    const n = spec.steps.length;
    const W = 320, base = 176, rise = 44, w = (W - 16) / n;
    const s = svg('svg', { viewBox: `0 0 ${W} 206`, class: 'stairs' });
    root.appendChild(s);
    const treadX = i => 8 + i * w, treadY = i => base - i * rise;
    spec.steps.forEach((st, i) => {
      const g = svg('g', { class: 'step' }, s);
      const x = treadX(i), y = treadY(i);
      const path = (i ? `M${x} ${treadY(i - 1)}V${y}` : `M${x} ${y}`) + `H${x + w}`;
      svg('path', { d: path, pathLength: 1, class: 'draw' }, g);
      svg('text', { x: x + w / 2, y: y - 36, class: 'step-value val' }, g).textContent = st.value;
      svg('text', { x: x + w / 2, y: y + 18, class: 'step-label' }, g).textContent = st.label;
      g.querySelector('.val').dataset.v = st.value;
      reg(st.id, g);
    });
    (spec.links || []).forEach((a, i) => {
      const t = svg('text', { x: treadX(i + 1) - 6, y: treadY(i + 1) + rise / 2 + 2, class: 'link-label' }, s);
      t.textContent = a.label;
      reg(a.id, t);
    });
    const walker = svg('g', { class: 'walker' }, s);
    const person = svg('svg', { x: -11, y: -23, width: 22, height: 22, viewBox: '0 0 24 24' }, walker);
    person.innerHTML = ICONS.person;
    (spec.lines || []).forEach(l => reg(l.id, root.appendChild(el('div', 'note val', l.text))));
    const ids = spec.steps.map(st => st.id);
    return ({ shown }) => {
      const latest = [...shown].reverse().find(id => ids.includes(id));
      const i = ids.indexOf(latest);
      walker.style.opacity = i < 0 ? 0 : 1;
      if (i >= 0) walker.style.transform = `translate(${treadX(i) + w / 2}px, ${treadY(i)}px)`;
    };
  },

  formula(spec, root, reg) {
    spec.lines.forEach(l => {
      const line = root.appendChild(el('div', `formula ${l.big ? 'big' : ''} ${l.muted ? 'muted' : ''}`));
      line.appendChild(el('span', 'val', l.text));
      reg(l.id, line);
    });
  },

  cells(spec, root, reg) {
    const grid = root.appendChild(el('div', 'cells'));
    const cells = spec.cells.map(c => grid.appendChild(el('div', 'cell', c)));
    const counters = root.appendChild(el('div', 'counters'));
    (spec.counters || []).forEach(c => {
      const box = counters.appendChild(el('div', `counter ${c.style || ''}`));
      box.appendChild(el('div', 'counter-label', c.label));
      box.appendChild(el('div', 'val', c.value));
      reg(c.id, box);
    });
    return ({ extra }) => cells.forEach((c, i) => c.classList.toggle('filled', i < (extra.fill || 0)));
  },

  table(spec, root, reg) {
    const table = root.appendChild(el('table', 'scene-table'));
    if (spec.head) {
      const tr = table.appendChild(el('tr'));
      spec.head.forEach(h => tr.appendChild(el('th', '', h)));
    }
    spec.rows.forEach(r => {
      const tr = table.appendChild(el('tr'));
      r.cells.forEach((c, i) => tr.appendChild(el('td', i ? 'val-cell' : '', c)));
      reg(r.id, tr);
    });
    (spec.lines || []).forEach(l => reg(l.id, root.appendChild(el('div', 'note val', l.text))));
  },

  // The three below animate an imported guide's own words.
  ask(spec, root, reg) {
    const size = spec.text.length > 320 ? 'long' : spec.text.length > 150 ? 'medium' : '';
    const box = root.appendChild(el('div', `q-card ${size}`));
    box.appendChild(el('div', 'q-mark', 'Q'));
    box.appendChild(el('div', 'q-text', spec.text));
    reg('text', box);
  },

  keys(spec, root, reg) {
    const list = root.appendChild(el('div', 'keys'));
    let n = 0;
    spec.items.forEach(item => {
      const row = list.appendChild(el('div', `key key-${item.kind}`));
      if (item.kind === 'point') row.appendChild(el('span', 'num', String(++n)));
      row.appendChild(el('span', 'key-text', item.text));
      reg(item.id, row);
    });
  },

  picture(spec, root, reg) {
    const img = root.appendChild(el('img', 'scene-shot'));
    img.src = spec.src || '';
    img.alt = 'Table from your guide';
    reg('picture', img);
  },

  compare(spec, root, reg) {
    const row = root.appendChild(el('div', 'compare'));
    spec.cards.forEach(c => {
      const card = row.appendChild(el('div', 'frame compare-card'));
      card.appendChild(el('div', 'frame-head', c.title));
      card.appendChild(el('div', 'compare-big val', c.big));
      if (c.sub) card.appendChild(el('div', 'compare-sub', c.sub));
      reg(c.id, card);
    });
    (spec.lines || []).forEach(l => reg(l.id, root.appendChild(el('div', 'note val', l.text))));
  }
};

// The ids each scene type creates (used by tools/validate.mjs to catch typos).
export function sceneIds(s) {
  const lines = (s.lines || []).map(l => l.id);
  switch (s.type) {
    case 'title': return [s.kicker && 'kicker', 'heading', s.sub && 'sub', ...(s.tags || []).map((_, i) => `tag${i + 1}`)].filter(Boolean);
    case 'points': return s.items.map(i => i[0]);
    case 'statements': return [...s.blocks.flatMap(b => b.rows.map(r => r[0])), ...(s.check ? [s.check] : [])];
    case 'flow': return s.items.map(i => i.node || i.arrow);
    case 'bars': return [...s.bars.map(b => b.id), ...(s.note ? [s.note.id] : [])];
    case 'stairs': return [...s.steps.map(p => p.id), ...(s.links || []).map(a => a.id), ...lines];
    case 'formula': return lines;
    case 'cells': return (s.counters || []).map(c => c.id);
    case 'table': return [...s.rows.map(r => r.id), ...lines];
    case 'compare': return [...s.cards.map(c => c.id), ...lines];
    case 'ask': return [s.kicker && 'kicker', 'text'].filter(Boolean);
    case 'keys': return s.items.map(i => i.id);
    case 'picture': return [s.kicker && 'kicker', 'picture'].filter(Boolean);
    default: throw new Error(`Unknown scene type: ${s.type}`);
  }
}

export function buildScene(spec, chapterName) {
  const root = el('div', `scene scene-${spec.type}`);
  const pill = root.appendChild(el('div', 'pill', spec.kicker || spec.heading || chapterName));
  const body = root.appendChild(el('div', 'scene-body'));
  const inner = body.appendChild(el('div', 'scene-inner'));
  const items = new Map();
  const reg = (id, node) => {
    node.classList.add('item');
    items.set(id, node);
  };
  const build = builders[spec.type];
  if (!build) throw new Error(`Unknown scene type: ${spec.type}`);
  if (spec.kicker) reg('kicker', pill);   // a kicker appears when a step shows it
  const custom = build(spec, inner, reg);

  const scene = {
    el: root,
    ids: [...items.keys()],
    // Steps only move forward; the player rebuilds the scene to go back.
    apply(state) {
      const { shown, focus, values } = state;
      for (const [id, node] of items) {
        node.classList.toggle('on', shown.has('*') || shown.has(id));
        node.classList.toggle('focus', focus.has(id));
        if (id in values) setVal(node, values[id]);
      }
      custom?.(state);
      this.fit();
    },
    // Shrink the whole scene if a small phone can't show it at full size.
    fit() {
      requestAnimationFrame(() => {
        if (!body.clientHeight) return;
        inner.style.transform = 'none';
        const scale = Math.min(1, (body.clientHeight - 4) / inner.scrollHeight, (body.clientWidth - 4) / inner.scrollWidth);
        inner.style.transform = scale < 1 ? `scale(${scale.toFixed(3)})` : 'none';
      });
    }
  };
  root.querySelectorAll('img').forEach(img => img.addEventListener('load', () => scene.fit()));
  return scene;
}

// Works out what is visible at step `index` of a chapter.
export function sceneState(chapter, index) {
  const ids = chapter.scene.initial;
  const shown = new Set(ids === '*' ? ['*'] : ids || []);
  const values = {};
  const extra = {};
  for (let i = 0; i <= index; i++) {
    const step = chapter.steps[i];
    (step.show || []).forEach(id => shown.add(id));
    (step.hide || []).forEach(id => shown.delete(id));
    Object.assign(values, step.set || {});
    if (step.fill !== undefined) extra.fill = step.fill;
  }
  const focus = new Set(chapter.steps[index]?.focus || []);
  return { shown, focus, values, extra };
}
