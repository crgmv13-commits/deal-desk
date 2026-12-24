// The animation library. Every video is built from these labeled scene types.
// A scene is drawn once per chapter; each narration step reveals, highlights
// or updates items by id.
import { inline } from './text.js';

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) inline(text, n);
  return n;
}

const tone = v => /^\s*[+]/.test(v) ? 'up' : /^\s*[−-]/.test(v) ? 'down' : '';

function setVal(node, text) {
  const target = node.querySelector(':scope > .val') || node.querySelector('.val') || node;
  if (target.dataset.v === text) return;
  target.dataset.v = text;
  target.textContent = '';
  inline(text, target);
  target.classList.remove('up', 'down', 'pop');
  const t = tone(text);
  if (t) target.classList.add(t);
  void target.offsetWidth; // restart the pop animation
  target.classList.add('pop');
}

const builders = {
  title(spec, root, reg) {
    if (spec.kicker) reg('kicker', root.appendChild(el('div', 'kicker', spec.kicker)));
    reg('heading', root.appendChild(el('div', 'big-heading', spec.heading)));
    if (spec.sub) reg('sub', root.appendChild(el('div', 'sub', spec.sub)));
    if (spec.tags) {
      const row = root.appendChild(el('div', 'tags'));
      spec.tags.forEach((t, i) => reg(`tag${i + 1}`, row.appendChild(el('span', 'tag', t))));
    }
  },

  points(spec, root, reg) {
    if (spec.heading) root.appendChild(el('div', 'scene-heading', spec.heading));
    const list = root.appendChild(el('div', 'points'));
    spec.items.forEach(([id, text, sub], i) => {
      const row = list.appendChild(el('div', 'point'));
      row.appendChild(el('span', 'num', spec.numbered === false ? '•' : String(i + 1)));
      const body = row.appendChild(el('div', 'point-body'));
      body.appendChild(el('div', 'point-text', text));
      if (sub) body.appendChild(el('div', 'point-sub', sub));
      reg(id, row);
    });
  },

  statements(spec, root, reg) {
    const wrap = root.appendChild(el('div', 'statements'));
    spec.blocks.forEach(b => {
      const block = wrap.appendChild(el('div', 'stmt'));
      block.appendChild(el('div', 'stmt-name', b.name));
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
    if (spec.heading) root.appendChild(el('div', 'scene-heading', spec.heading));
    const col = root.appendChild(el('div', 'flow'));
    spec.items.forEach(item => {
      if (item.node) {
        const box = col.appendChild(el('div', `node ${item.style || ''}`));
        box.appendChild(el('div', 'node-label', item.label));
        if (item.sub) box.appendChild(el('div', 'node-sub val', item.sub));
        reg(item.node, box);
      } else {
        const a = col.appendChild(el('div', `flow-arrow ${item.dir === 'up' ? 'rev' : ''}`));
        a.appendChild(el('span', 'shaft'));
        a.appendChild(el('span', 'arrow-label val', item.label || ''));
        reg(item.arrow, a);
      }
    });
  },

  bars(spec, root, reg) {
    if (spec.heading) root.appendChild(el('div', 'scene-heading', spec.heading));
    const row = root.appendChild(el('div', 'bars'));
    const max = spec.max || Math.max(...spec.bars.map(b => b.value));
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

  timeline(spec, root, reg) {
    if (spec.heading) root.appendChild(el('div', 'scene-heading', spec.heading));
    const row = root.appendChild(el('div', 'timeline'));
    spec.points.forEach((p, i) => {
      if (i > 0) {
        const a = spec.arrows?.[i - 1];
        const arrow = row.appendChild(el('div', `t-arrow ${a?.dir === 'left' ? 'rev' : ''}`));
        arrow.appendChild(el('span', 't-arrow-label val', a?.label || ''));
        arrow.appendChild(el('span', 't-line'));
        if (a) reg(a.id, arrow);
      }
      const pt = row.appendChild(el('div', 't-point'));
      pt.appendChild(el('div', 't-time', p.time));
      pt.appendChild(el('div', 't-dot'));
      pt.appendChild(el('div', 't-value val', p.value));
      reg(p.id, pt);
    });
    (spec.lines || []).forEach(l => reg(l.id, root.appendChild(el('div', 'note val', l.text))));
  },

  formula(spec, root, reg) {
    if (spec.heading) root.appendChild(el('div', 'scene-heading', spec.heading));
    spec.lines.forEach(l => {
      const line = root.appendChild(el('div', `formula ${l.big ? 'big' : ''} ${l.muted ? 'muted' : ''}`, ''));
      line.appendChild(el('span', 'val', l.text));
      reg(l.id, line);
    });
  },

  cells(spec, root, reg) {
    if (spec.heading) root.appendChild(el('div', 'scene-heading', spec.heading));
    const grid = root.appendChild(el('div', 'cells'));
    const cells = spec.cells.map(c => grid.appendChild(el('div', 'cell', c)));
    const counters = root.appendChild(el('div', 'counters'));
    (spec.counters || []).forEach(c => {
      const box = counters.appendChild(el('div', `counter ${c.style || ''}`));
      box.appendChild(el('div', 'counter-label', c.label));
      box.appendChild(el('div', 'val', c.value));
      reg(c.id, box);
    });
    return extra => cells.forEach((c, i) => c.classList.toggle('filled', i < (extra.fill || 0)));
  },

  table(spec, root, reg) {
    if (spec.heading) root.appendChild(el('div', 'scene-heading', spec.heading));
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

  compare(spec, root, reg) {
    if (spec.heading) root.appendChild(el('div', 'scene-heading', spec.heading));
    const row = root.appendChild(el('div', 'compare'));
    spec.cards.forEach(c => {
      const card = row.appendChild(el('div', 'compare-card'));
      card.appendChild(el('div', 'compare-title', c.title));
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
    case 'timeline': return [...s.points.map(p => p.id), ...(s.arrows || []).map(a => a.id), ...lines];
    case 'formula': return lines;
    case 'cells': return (s.counters || []).map(c => c.id);
    case 'table': return [...s.rows.map(r => r.id), ...lines];
    case 'compare': return [...s.cards.map(c => c.id), ...lines];
    default: throw new Error(`Unknown scene type: ${s.type}`);
  }
}

export function buildScene(spec) {
  const root = el('div', `scene scene-${spec.type}`);
  const inner = root.appendChild(el('div', 'scene-inner'));
  const items = new Map();
  const reg = (id, node) => {
    node.classList.add('item');
    items.set(id, node);
  };
  const build = builders[spec.type];
  if (!build) throw new Error(`Unknown scene type: ${spec.type}`);
  const custom = build(spec, inner, reg);

  return {
    el: root,
    ids: [...items.keys()],
    // Steps only move forward; the player rebuilds the scene to go back.
    apply({ shown, focus, values, extra }) {
      for (const [id, node] of items) {
        node.classList.toggle('on', shown.has('*') || shown.has(id));
        node.classList.toggle('focus', focus.has(id));
        if (id in values) setVal(node, values[id]);
      }
      custom?.(extra);
      this.fit();
    },
    // Shrink the whole scene if a small phone can't show it at full size.
    fit() {
      requestAnimationFrame(() => {
        if (!root.clientHeight) return;
        inner.style.transform = 'none';
        const scale = Math.min(1, (root.clientHeight - 8) / inner.scrollHeight, (root.clientWidth - 8) / inner.scrollWidth);
        inner.style.transform = scale < 1 ? `scale(${scale.toFixed(3)})` : 'none';
      });
    }
  };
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
