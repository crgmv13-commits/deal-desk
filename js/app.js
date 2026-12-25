// Deal Desk: the feed, tabs, lesson pages, ratings, filters and the stop screen.
import { store, ROUND_SIZE, askToKeepData } from './store.js';
import { Narrator } from './speech.js';
import { createPlayer, svg } from './player.js';
import { renderBlocks, inline } from './text.js';
import { askBody } from './ask.js';
import { loadGuide, guideEntry, guideLesson, renderGuide } from './guide.js';
import { openGuideSheet } from './guide-ui.js';

const feed = document.getElementById('feed');
const tabButtons = [...document.querySelectorAll('.tabs button')];
const filterBtn = document.getElementById('filter-btn');
const sheetRoot = document.getElementById('sheet-root');
const overlayRoot = document.getElementById('overlay-root');
const guideBtn = document.getElementById('guide-btn');
const guideBanner = document.getElementById('guide-banner');
const narrator = new Narrator();

let tab = store.tab;
let lessons = [];          // index entries for this tab
let guide = null;          // the imported guide, if any
let active = null;         // { card, player }
let observer = null;
let viewTimer = null;
const lessonCache = new Map();

// ---------- data ----------
async function getJSON(url) {
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}

function loadLesson(meta) {
  if (meta.question) return Promise.resolve([guideLesson(guide, meta.question), null]);
  if (!lessonCache.has(meta.id)) {
    const p = Promise.all([getJSON(`content/${tab}/${meta.file}`), loadRecording(meta)]);
    p.catch(() => lessonCache.delete(meta.id));
    lessonCache.set(meta.id, p);
  }
  return lessonCache.get(meta.id);
}

// The recorded narration's timing, if the lesson has one.
async function loadRecording(meta) {
  if (!meta.audio) return null;
  const folder = `content/${tab}/${meta.audio.slice(0, meta.audio.lastIndexOf('/') + 1)}`;
  try {
    const r = await getJSON(`content/${tab}/${meta.audio}`);
    return { ...r, url: `${folder}${r.src}?v=${r.duration}` };
  } catch (e) {
    console.warn('No recording; using the phone voice', e);
    return null;
  }
}

// ---------- tabs ----------
async function openTab(t) {
  stopActive();
  tab = t;
  store.tab = t;
  tabButtons.forEach(b => {
    const on = b.dataset.tab === t;
    b.classList.toggle('active', on);
    b.setAttribute('aria-selected', on);
  });
  guideBtn.style.visibility = t === 'ib' ? 'visible' : 'hidden';
  guideBanner.hidden = true;
  feed.replaceChildren(message('Loading…'));
  try {
    const index = await getJSON(`content/${t}/index.json`);
    const mine = t === 'ib' ? await loadGuide() : null;
    if (tab !== t) return;
    lessons = index.lessons;
    if (t === 'ib') {
      guide = mine;
      guideBanner.hidden = !!guide;
      const f = store.filters('ib');
      if (!guide && f.source === 'guide') store.setFilters('ib', { ...f, source: '', topics: [] });
      if (guide) lessons = lessons.concat(guide.questions.map(q => guideEntry(guide, q)));
    }
    renderFeed();
  } catch (e) {
    console.error(e);
    if (tab !== t) return;
    feed.replaceChildren(message('Couldn’t load. Check your connection.', 'Try again', () => openTab(t)));
  }
}

// ---------- feed ----------
function filterActive(f) { return f.topics.length || f.saved || f.missed || f.source; }
const sourceOf = m => m.question ? 'guide' : 'app';

function ordered(list) {
  const f = store.filters(tab);
  // New lessons alternate between Deal Desk's and the imported guide's.
  const seen = { app: 0, guide: 0 };
  const spot = new Map(list.map(m => [m.id, seen[sourceOf(m)]++]));
  const shown = list.filter(m =>
    (!f.source || sourceOf(m) === f.source) &&
    (!f.topics.length || f.topics.includes(m.topic)) &&
    (!f.saved || store.isSaved(m.id)) &&
    (!f.missed || store.result(m.id) === 'missed'));
  const rank = m => ({ missed: 0, null: 1, got: 2 })[store.result(m.id)];
  return shown.sort((a, b) => {
    if (rank(a) !== rank(b)) return rank(a) - rank(b);
    if (rank(a) !== 1) return store.resultAt(a.id) - store.resultAt(b.id);
    if (tab === 'news') return b.date.localeCompare(a.date);
    return spot.get(a.id) - spot.get(b.id); // keep the teaching order
  });
}

function renderFeed() {
  stopActive();
  observer?.disconnect();
  const f = store.filters(tab);
  filterBtn.classList.toggle('on', !!filterActive(f));
  const list = ordered([...lessons]);
  feed.replaceChildren(...list.map(createCard), endCard(list.length));
  feed.scrollTop = 0;
  observer = new IntersectionObserver(entries => {
    for (const e of entries) if (e.isIntersecting && e.intersectionRatio >= 0.6) activate(e.target);
  }, { root: feed, threshold: [0.6] });
  [...feed.children].forEach(c => observer.observe(c));
  list.slice(0, 2).forEach((_, i) => ready(feed.children[i]));
}

function endCard(count) {
  const f = store.filters(tab);
  let title, text, action, onClick;
  if (!count && filterActive(f)) {
    title = 'Nothing here yet';
    text = f.saved ? 'You haven’t saved any lessons that match.' : 'No lessons match this filter.';
    action = 'Clear filter';
    onClick = () => { store.setFilters(tab, { topics: [], saved: false, missed: false }); renderFeed(); };
  } else if (tab === 'facts' && !lessons.length) {
    title = 'Fun Facts are coming';
    text = 'True Wall Street stories arrive after you approve the three samples.';
  } else {
    title = 'You’re all caught up';
    text = 'More lessons are on the way. Missed ones come back here until you get them.';
    if (count) { action = 'Back to the top'; onClick = () => feed.scrollTo({ top: 0, behavior: 'smooth' }); }
  }
  const card = message(text, action, onClick, title);
  card.classList.add('end');
  return card;
}

function message(text, action, onClick, title) {
  const card = h('section', 'card message');
  if (title) card.append(h('h2', '', title));
  card.append(h('p', '', text));
  if (action) {
    const b = h('button', 'btn got', action);
    b.addEventListener('click', onClick);
    card.append(b);
  }
  return card;
}

function createCard(meta) {
  const card = h('section', 'card');
  card.dataset.id = meta.id;
  card.meta = meta;
  card.innerHTML = `
    <div class="card-head">
      <span class="topic"></span><span class="level"></span>
      <span class="badge review" hidden>Review</span>
      <span class="round" title="Lessons this round"></span>
    </div>
    <h2 class="card-title"></h2>
    <div class="player"><div class="loading">Loading…</div></div>
    <button class="peek" type="button">
      <span class="peek-label">Full written lesson</span>
      <span class="peek-text"></span>
    </button>
    <div class="actions">
      <div class="row tools">
        <button class="tool simpler" type="button">Simpler</button>
        <button class="tool deeper" type="button">Go deeper</button>
        <button class="tool ask" type="button"></button>
        <button class="tool save" type="button"></button>
      </div>
      <div class="row">
        <button class="btn missed" type="button">✕ Missed it</button>
        <button class="btn got" type="button">✓ Got it</button>
      </div>
    </div>`;
  const q = s => card.querySelector(s);
  q('.topic').textContent = meta.topic;
  q('.level').textContent = tab === 'news' ? shortDate(meta.date) : meta.level || '';
  q('.card-title').textContent = meta.title;
  q('.review').hidden = store.result(meta.id) !== 'missed';
  paintSave(card);
  paintAsk(card);
  paintRound(card);

  if (meta.question) q('.peek-label').textContent = 'Full answer from your guide';
  q('.peek').addEventListener('click', () => withLesson(card, openLessonSheet));
  q('.simpler').addEventListener('click', () => withLesson(card, openSimplerSheet));
  q('.deeper').addEventListener('click', () => withLesson(card, openDeeperSheet));
  q('.ask').addEventListener('click', () => withLesson(card, openAskSheet));
  q('.save').addEventListener('click', () => {
    const on = store.toggleSaved(meta.id);
    feed.querySelectorAll(`.card[data-id="${meta.id}"]`).forEach(paintSave);
    toast(on ? 'Saved. Find it with the filter button.' : 'Removed from saved.');
  });
  q('.missed').addEventListener('click', () => rate(card, 'missed'));
  q('.got').addEventListener('click', () => rate(card, 'got'));
  return card;
}

const BOOKMARK = '<path d="M7 4h10v16l-5-3.5L7 20z"/>';
function paintAsk(card) {
  const n = store.questions(card.meta.id).length;
  card.querySelector('.ask').textContent = n ? `Ask (${n})` : 'Ask';
}
function paintSave(card) {
  const on = store.isSaved(card.meta.id);
  const b = card.querySelector('.save');
  b.classList.toggle('on', on);
  b.setAttribute('aria-pressed', on);
  b.innerHTML = `${svg(BOOKMARK)}<span>${on ? 'Saved' : 'Save'}</span>`;
}

function paintRound(card) {
  const el = card.querySelector('.round');
  if (el) el.textContent = `${Math.min(store.roundCount(), ROUND_SIZE)} of ${ROUND_SIZE}`;
}
const paintAllRounds = () => feed.querySelectorAll('.card[data-id]').forEach(paintRound);

// Loads the lesson and builds the video for a card (once).
function ready(card) {
  if (!card?.meta) return Promise.resolve(null);
  if (!card.ready) {
    card.ready = loadLesson(card.meta).then(([lesson, recording]) => {
      card.lesson = lesson;
      card.querySelector('.peek-text').textContent = preview(lesson);
      card.player = createPlayer({
        lesson,
        recording,
        mount: card.querySelector('.player'),
        narrator,
        getRate: () => store.rate,
        setRate: r => { store.rate = r; },
        onEnded: () => count(card)
      });
      return card.player;
    }).catch(err => {
      console.error(err);
      card.ready = null;
      const box = card.querySelector('.player');
      box.replaceChildren(h('button', 'loading', 'Couldn’t load this lesson. Tap to retry.'));
      box.firstChild.addEventListener('click', () => ready(card).then(p => p && activate(card, true)));
      return null;
    });
  }
  return card.ready;
}

function withLesson(card, fn) {
  ready(card).then(() => card.lesson && fn(card.lesson, card));
}

function preview(lesson) {
  if (lesson.guide) return lesson.lesson[0].body[0] || '';
  const first = lesson.lesson?.[0];
  return (first?.body?.[0] || '').replace(/\*\*/g, '');
}

// ---------- which card is on screen ----------
function stopActive() {
  clearTimeout(viewTimer);
  active?.player?.pause();
  active?.player?.showTapToStart(false);
  active = null;
}

let quietNext = false;     // after "Done for now", don't start talking again

function activate(card, force) {
  if (active?.card === card && !force) return;
  stopActive();
  active = { card };
  if (!card.meta) return;
  if (!store.inRound(card.meta.id) && store.roundFull()) { showStopScreen(card); return; }
  const quiet = quietNext;
  quietNext = false;
  ready(card).then(player => {
    if (!player || active?.card !== card) return;
    active.player = player;
    if (!narrator.unlocked) player.showTapToStart(true);
    else if (!quiet) player.play();
    watch(card);
    ready(card.nextElementSibling);
  });
}

// Counts a lesson toward the 10 once you've been on it for a few seconds.
function watch(card) {
  clearTimeout(viewTimer);
  viewTimer = setTimeout(() => {
    if (narrator.unlocked) count(card);
    else watch(card);
  }, 3000);
}

function count(card) {
  if (!card.meta) return;
  store.addToRound(card.meta.id);
  paintAllRounds();
}

// ---------- Got it / Missed it ----------
function rate(card, result) {
  askToKeepData();
  store.mark(card.meta.id, result);
  count(card);
  if (result === 'missed') {
    requeue(card);
    toast('No problem. It’ll come back.');
  } else {
    card.querySelector('.review').hidden = true;
    toast(store.roundCount() === ROUND_SIZE ? 'Got it. That was number 10.' : 'Got it!');
  }
  const next = card.nextElementSibling;
  if (next) setTimeout(() => feed.scrollTo({ top: next.offsetTop, behavior: 'smooth' }), 350);
}

// A missed lesson shows up again a few videos later.
function requeue(card) {
  let later = card.nextElementSibling;
  while (later) {
    if (later.dataset.id === card.dataset.id) return;
    later = later.nextElementSibling;
  }
  const copy = createCard(card.meta);
  let before = card.nextElementSibling;
  for (let i = 0; i < 3 && before && !before.classList.contains('end'); i++) before = before.nextElementSibling;
  feed.insertBefore(copy, before);
  observer.observe(copy);
}

// ---------- bottom sheets ----------
function openSheet({ kicker, title, body }) {
  const resume = !!active?.player?.playing;
  active?.player?.pause();
  const wrap = h('div', 'sheet-wrap');
  wrap.innerHTML = `
    <div class="sheet-backdrop"></div>
    <div class="sheet" role="dialog" aria-modal="true">
      <div class="sheet-head">
        <div><div class="sheet-kicker"></div><h3 class="sheet-title"></h3></div>
        <button class="sheet-close" type="button" aria-label="Close">✕</button>
      </div>
      <div class="sheet-body"></div>
    </div>`;
  wrap.querySelector('.sheet-kicker').textContent = kicker;
  wrap.querySelector('.sheet-title').textContent = title;
  wrap.querySelector('.sheet-body').append(body);
  const close = () => {
    wrap.classList.remove('open');
    setTimeout(() => wrap.remove(), 220);
    if (resume) active?.player?.play();
  };
  wrap.querySelector('.sheet-close').addEventListener('click', close);
  wrap.querySelector('.sheet-backdrop').addEventListener('click', close);
  sheetRoot.replaceChildren(wrap);
  requestAnimationFrame(() => wrap.classList.add('open'));
  return { close, wrap };
}

function lessonBody(sections) {
  const body = h('div', 'lesson-text');
  for (const s of sections) {
    body.append(h('h3', '', s.h));
    if (s.body) renderBlocks(s.body, body);
    if (s.terms) {
      const dl = body.appendChild(h('dl'));
      s.terms.forEach(([term, def]) => {
        dl.append(h('dt', '', term));
        const dd = dl.appendChild(h('dd'));
        inline(def, dd);
      });
    }
    if (s.qa) {
      s.qa.forEach(([question, answer]) => {
        const item = body.appendChild(h('div', 'qa'));
        item.append(h('div', 'qa-q', question));
        renderBlocks(Array.isArray(answer) ? answer : [answer], item.appendChild(h('div', 'qa-a')));
      });
    }
  }
  return body;
}

function openLessonSheet(lesson, card) {
  const body = h('div');
  if (lesson.guide) {
    const q = body.appendChild(h('div', 'question-box'));
    q.append(h('div', 'qa-label', 'Question from your guide'));
    renderGuide(lesson.questionBlocks, q, lesson.pictures);
    const answer = body.appendChild(h('div', 'lesson-text'));
    answer.append(h('h3', '', 'The answer, word for word'));
    renderGuide(lesson.answerBlocks, answer, lesson.pictures);
    openSheet({ kicker: card.meta.topic, title: lesson.title, body });
    return;
  }
  if (lesson.question) {
    const q = body.appendChild(h('div', 'question-box'));
    q.append(h('div', 'qa-label', 'Interview question'), h('p', '', lesson.question));
  }
  body.append(lessonBody(lesson.lesson));
  if (lesson.sources) {
    body.append(h('h3', 'sources-head', 'Sources'));
    const ul = body.appendChild(h('ul', 'sources'));
    lesson.sources.forEach(src => {
      const li = ul.appendChild(h('li'));
      const a = h('a', '', src.title);
      a.href = /^https:\/\//.test(src.url) ? src.url : '#';
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      li.append(a, h('span', 'src-meta', ` — ${src.publisher}${src.date ? `, ${longDate(src.date)}` : ''}`));
    });
  }
  openSheet({ kicker: tab === 'news' ? `${longDate(lesson.date)} · Full story` : 'Full lesson', title: lesson.title, body });
}

// Guide questions get their Simpler and Go deeper from a study-extras file.
// Until then, Claude can explain on the spot.
function offerAsk(lesson, card, kind, wish) {
  const body = h('div', 'lesson-text');
  body.append(h('p', '', `${kind} for this question isn’t written yet. Claude can do it now:`));
  const b = body.appendChild(h('button', 'btn got wide', 'Ask Claude'));
  b.type = 'button';
  b.addEventListener('click', () => openAskSheet(lesson, card, wish));
  openSheet({ kicker: kind, title: lesson.title, body });
}

function openSimplerSheet(lesson, card) {
  if (!lesson.simpler) return offerAsk(lesson, card, 'Simpler', 'Explain this in the simplest way, with an everyday example, as if I know nothing.');
  const body = h('div', 'lesson-text');
  renderBlocks(lesson.simpler, body);
  openSheet({ kicker: 'Simpler: an everyday example', title: lesson.title, body });
}

function openDeeperSheet(lesson, card) {
  if (!lesson.deeper) return offerAsk(lesson, card, 'Go deeper', 'Go deeper in three levels, each adding more of the why and a harder example with numbers.');
  const body = h('div');
  const seg = body.appendChild(h('div', 'segmented'));
  const content = body.appendChild(h('div', 'lesson-text'));
  const show = i => {
    [...seg.children].forEach((b, k) => b.classList.toggle('active', k === i));
    content.replaceChildren(h('h3', '', lesson.deeper[i].title));
    renderBlocks(lesson.deeper[i].body, content);
    body.closest('.sheet-body')?.scrollTo({ top: 0 });
  };
  lesson.deeper.forEach((_, i) => {
    const b = seg.appendChild(h('button', '', `Level ${i + 1}`));
    b.type = 'button';
    b.addEventListener('click', () => show(i));
  });
  openSheet({ kicker: 'Go deeper', title: lesson.title, body });
  show(0);
}

function openAskSheet(lesson, card, preset) {
  const repaint = () => feed.querySelectorAll(`.card[data-id="${card.meta.id}"]`).forEach(paintAsk);
  openSheet({ kicker: 'Ask a question', title: lesson.title, body: askBody(lesson, card.meta, repaint, preset) });
}

function openFilterSheet() {
  const current = store.filters(tab);
  const f = { topics: [...current.topics], saved: current.saved, missed: current.missed, source: current.source || '' };
  const body = h('div', 'filter');
  const topics = [...new Set(lessons.map(l => l.topic))];
  if (tab === 'ib' && guide) {
    body.append(h('h3', '', 'Show'));
    const sources = body.appendChild(h('div', 'filter-chips'));
    [['', 'Everything'], ['app', 'Deal Desk lessons'], ['guide', 'My guide']].forEach(([key, label]) => {
      const b = sources.appendChild(h('button', 'filter-chip', label));
      b.type = 'button';
      b.classList.toggle('active', f.source === key);
      b.addEventListener('click', () => {
        f.source = key;
        [...sources.children].forEach(x => x.classList.toggle('active', x === b));
      });
    });
  }
  body.append(h('h3', '', 'Topics'));
  const chips = body.appendChild(h('div', 'filter-chips'));
  if (!topics.length) chips.append(h('p', 'muted', 'No lessons in this tab yet.'));
  topics.forEach(t => {
    const b = chips.appendChild(h('button', 'filter-chip', t));
    b.type = 'button';
    b.classList.toggle('active', f.topics.includes(t));
    b.addEventListener('click', () => {
      f.topics = f.topics.includes(t) ? f.topics.filter(x => x !== t) : [...f.topics, t];
      b.classList.toggle('active', f.topics.includes(t));
    });
  });
  body.append(h('h3', '', 'Show only'));
  const toggles = body.appendChild(h('div', 'filter-chips'));
  [['saved', 'Saved lessons'], ['missed', 'Missed lessons']].forEach(([key, label]) => {
    const b = toggles.appendChild(h('button', 'filter-chip', label));
    b.type = 'button';
    b.classList.toggle('active', f[key]);
    b.addEventListener('click', () => { f[key] = !f[key]; b.classList.toggle('active', f[key]); });
  });
  const row = body.appendChild(h('div', 'row filter-actions'));
  const clear = row.appendChild(h('button', 'btn missed', 'Clear'));
  const apply = row.appendChild(h('button', 'btn got', 'Show lessons'));
  const sheet = openSheet({ kicker: 'Filter', title: document.querySelector('.tabs .active').textContent, body });
  apply.addEventListener('click', () => { store.setFilters(tab, f); sheet.close(); renderFeed(); });
  clear.addEventListener('click', () => {
    store.setFilters(tab, { topics: [], saved: false, missed: false });
    sheet.close();
    renderFeed();
  });
}

// ---------- stop after 10 ----------
function showStopScreen(card) {
  if (overlayRoot.childElementCount) return;
  const { got, missed } = store.roundTally();
  const o = h('div', 'stop');
  o.innerHTML = `
    <div class="stop-inner">
      <div class="stop-ring">10</div>
      <h2>That’s 10. Nice work.</h2>
      <p class="stop-tally"></p>
      <p class="muted">Stop here while it’s fresh. Anything you missed will be waiting for you next time.</p>
      <button class="btn got done" type="button">Done for now</button>
      <button class="hold" type="button"><span class="hold-fill"></span><span class="hold-label">Hold 3 seconds for 10 more</span></button>
    </div>`;
  o.querySelector('.stop-tally').textContent = `Got it: ${got} · Missed: ${missed}`;
  overlayRoot.append(o);
  o.querySelector('.done').addEventListener('click', () => {
    o.remove();
    const prev = card.previousElementSibling;
    if (prev) {
      quietNext = true;
      feed.scrollTo({ top: prev.offsetTop, behavior: 'auto' });
    }
  });

  const hold = o.querySelector('.hold');
  let timer = null;
  const start = e => {
    e.preventDefault();
    hold.classList.add('holding');
    timer = setTimeout(() => {
      store.resetRound();
      paintAllRounds();
      o.remove();
      activate(card, true);
    }, 3000);
  };
  const stop = () => { clearTimeout(timer); hold.classList.remove('holding'); };
  hold.addEventListener('pointerdown', start);
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => hold.addEventListener(ev, stop));
  hold.addEventListener('contextmenu', e => e.preventDefault());
}

// ---------- small helpers ----------
function h(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
}

let toastTimer;
function toast(text) {
  const t = document.getElementById('toast');
  t.textContent = text;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 1800);
}

const asDate = d => new Date(`${d}T12:00:00`);
const shortDate = d => d ? asDate(d).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) : '';
const longDate = d => d ? asDate(d).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) : '';

// ---------- start ----------
tabButtons.forEach(b => b.addEventListener('click', () => {
  if (b.dataset.tab === tab) feed.scrollTo({ top: 0, behavior: 'smooth' });
  else openTab(b.dataset.tab);
}));
filterBtn.addEventListener('click', openFilterSheet);
const showGuideSheet = () => openGuideSheet({
  openSheet,
  onChanged: () => { lessonCache.clear(); if (tab === 'ib') openTab('ib'); },
  // "Start studying": show the guide's questions.
  onStudy: () => { store.setFilters('ib', { topics: [], saved: false, missed: false, source: 'guide' }); openTab('ib'); }
});
guideBtn.addEventListener('click', showGuideSheet);
guideBanner.addEventListener('click', showGuideSheet);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) active?.player?.pause();
  else { store.expireRound(); paintAllRounds(); }
});
store.expireRound();
openTab(['ib', 'news', 'terms', 'facts'].includes(tab) ? tab : 'ib');
