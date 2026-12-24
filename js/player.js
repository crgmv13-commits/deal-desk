// The in-app "video": animation + large captions + voiceover, with chapters.
import { buildScene, sceneState } from './scenes.js';
import { splitSentences, estimateSeconds, keepSigns } from './text.js';

export const RATES = [0.8, 1, 1.25, 1.5];
const GAP_SENTENCE = 120;
const GAP_STEP = 260;
const GAP_CHAPTER = 650;

// Turns a lesson into a flat list of steps with timing.
export function timeline(video) {
  const steps = [];
  let t = 0;
  video.forEach((ch, c) => {
    ch.steps.forEach((step, s) => {
      const sentences = splitSentences(step.say);
      const durations = sentences.map(x => estimateSeconds(x) + GAP_SENTENCE / 1000);
      const last = s === ch.steps.length - 1;
      const dur = durations.reduce((a, b) => a + b, 0) + (last ? GAP_CHAPTER : GAP_STEP) / 1000;
      steps.push({ c, s, sentences, durations, start: t, dur });
      t += dur;
    });
  });
  return { steps, total: t };
}

export const clock = sec => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

const ICONS = {
  play: '<path d="M8 5.5v13l11-6.5z" class="solid"/>',
  pause: '<path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" class="solid"/>',
  replay: '<path d="M5 12a7 7 0 1 0 2.05-4.95M7 3.5v4h4"/>'
};
export const svg = body => `<svg viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;

export function createPlayer({ lesson, mount, narrator, getRate, setRate, onEnded }) {
  const video = lesson.video;
  const { steps, total } = timeline(video);

  mount.innerHTML = `
    <div class="stage" role="button" tabindex="0" aria-label="Play or pause">
      <div class="scene-host"></div>
      <div class="tap-start" hidden><span class="big-play">${svg(ICONS.play)}</span><span>Tap to start</span></div>
    </div>
    <div class="caption" aria-live="off"></div>
    <div class="chips" role="tablist" aria-label="Chapters"></div>
    <div class="controls">
      <button class="ctl play" aria-label="Play">${svg(ICONS.play)}</button>
      <button class="ctl replay" aria-label="Replay from the start">${svg(ICONS.replay)}</button>
      <div class="bar"><div class="bar-done"></div></div>
      <span class="time"></span>
      <button class="ctl speed" aria-label="Playback speed"></button>
    </div>`;

  const $ = s => mount.querySelector(s);
  const stage = $('.stage');
  const host = $('.scene-host');
  const caption = $('.caption');
  const chips = $('.chips');
  const playBtn = $('.ctl.play');
  const speedBtn = $('.ctl.speed');
  const tapStart = $('.tap-start');

  video.forEach((ch, c) => {
    const b = document.createElement('button');
    b.className = 'chip';
    b.textContent = ch.chapter;
    b.addEventListener('click', () => api.jump(c));
    chips.append(b);
  });

  let pos = 0;            // step index
  let sent = 0;           // sentence within the step
  let gen = 0;            // bumps to stop an old playback loop
  let playing = false;
  let ended = false;
  let scene = null;
  let shownChapter = -1;
  let shownStep = -1;
  let wakeLock = null;

  function show(i) {
    const st = steps[i];
    const ch = video[st.c];
    if (st.c !== shownChapter || st.s < shownStep) {
      scene = buildScene(ch.scene);
      host.replaceChildren(scene.el);
      shownChapter = st.c;
      [...chips.children].forEach((b, c) => {
        b.classList.toggle('active', c === st.c);
        b.setAttribute('aria-selected', c === st.c);
      });
      const active = chips.children[st.c];
      chips.scrollTo({ left: active.offsetLeft - chips.clientWidth / 2 + active.clientWidth / 2, behavior: 'smooth' });
    }
    shownStep = st.s;
    // Apply on the next frame so new items animate in.
    const sc = scene;
    requestAnimationFrame(() => { if (sc === scene) sc.apply(sceneState(ch, st.s)); });
  }

  // Large captions that shrink only if a sentence would be cut off.
  function setCaption(text) {
    caption.textContent = keepSigns(text);
    caption.style.fontSize = '';
    let size = parseFloat(getComputedStyle(caption).fontSize);
    while (size > 13 && caption.scrollHeight > caption.clientHeight + 1) caption.style.fontSize = `${--size}px`;
  }

  function progress() {
    const st = steps[pos];
    const elapsed = ended ? total : st.start + st.durations.slice(0, sent).reduce((a, b) => a + b, 0);
    const rate = getRate();
    $('.bar-done').style.width = `${Math.min(100, (elapsed / total) * 100)}%`;
    $('.time').textContent = `${clock(elapsed / rate)} / ${clock(total / rate)}`;
  }

  function setUI() {
    playBtn.innerHTML = svg(playing ? ICONS.pause : ICONS.play);
    playBtn.setAttribute('aria-label', playing ? 'Pause' : 'Play');
    speedBtn.textContent = `${getRate()}×`;
    progress();
  }

  const sleep = ms => new Promise(r => setTimeout(r, ms));

  async function run(myGen) {
    for (let i = pos; i < steps.length; i++) {
      pos = i;
      show(i);
      const { sentences } = steps[i];
      for (let k = sent; k < sentences.length; k++) {
        sent = k;
        setCaption(sentences[k]);
        progress();
        const result = await narrator.speak(sentences[k], getRate());
        if (myGen !== gen) return;
        if (result === 'canceled') { playing = false; setUI(); return; }
        await sleep(GAP_SENTENCE);
        if (myGen !== gen) return;
      }
      sent = 0;
      const nextChapter = steps[i + 1] && steps[i + 1].c !== steps[i].c;
      await sleep((nextChapter ? GAP_CHAPTER : GAP_STEP) / getRate());
      if (myGen !== gen) return;
    }
    playing = false;
    ended = true;
    sent = steps[pos].sentences.length - 1;
    releaseWake();
    setUI();
    onEnded?.();
  }

  async function holdWake() {
    try { wakeLock = await navigator.wakeLock?.request('screen'); } catch { /* not supported */ }
  }
  function releaseWake() { wakeLock?.release().catch(() => {}); wakeLock = null; }

  const api = {
    get playing() { return playing; },
    get ended() { return ended; },
    total,

    // Must start speaking synchronously when called from a tap.
    // (Autoplay only calls this after the first tap.)
    play() {
      narrator.unlocked = true;
      if (ended) { pos = 0; sent = 0; ended = false; shownChapter = -1; }
      playing = true;
      tapStart.hidden = true;
      const myGen = ++gen;
      run(myGen);
      setUI();
      holdWake();
    },

    pause() {
      if (!playing) return;
      playing = false;
      gen++;
      narrator.cancel();
      releaseWake();
      setUI();
    },

    toggle() { playing ? api.pause() : api.play(); },

    replay() {
      gen++;
      narrator.cancel();
      pos = 0; sent = 0; ended = false; shownChapter = -1;
      api.play();
    },

    jump(c) {
      const wasPlaying = playing || !narrator.unlocked;
      gen++;
      narrator.cancel();
      pos = steps.findIndex(s => s.c === c);
      sent = 0; ended = false; shownChapter = -1;
      if (wasPlaying) api.play();
      else { playing = false; show(pos); setCaption(steps[pos].sentences[0]); setUI(); }
    },

    // Jump to one step without sound (used by tests).
    seek(i) {
      api.pause();
      pos = Math.max(0, Math.min(steps.length - 1, i));
      sent = 0;
      ended = false;
      shownChapter = -1;
      show(pos);
      setCaption(steps[pos].sentences[0]);
      setUI();
    },
    steps,

    // Show the first frame without sound.
    poster() {
      show(pos);
      setCaption(steps[pos].sentences[sent]);
      setUI();
    },

    showTapToStart(on) { tapStart.hidden = !on; },
    showCaption: setCaption   // used by tests
  };

  stage.addEventListener('click', () => api.toggle());
  stage.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); api.toggle(); } });
  playBtn.addEventListener('click', () => api.toggle());
  $('.ctl.replay').addEventListener('click', () => api.replay());
  speedBtn.addEventListener('click', () => {
    const next = RATES[(RATES.indexOf(getRate()) + 1) % RATES.length];
    setRate(next);
    if (playing) { gen++; narrator.cancel(); api.play(); }
    else setUI();
  });

  api.poster();
  return api;
}
