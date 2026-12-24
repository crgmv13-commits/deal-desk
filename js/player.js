// The in-app "video": animation + large word-by-word captions + voiceover,
// with chapters. Lessons play their recorded narration; anything without a
// recording (like an imported guide) uses the phone's built-in voice.
import { buildScene, sceneState } from './scenes.js';
import { splitSentences, estimateSeconds, keepSigns } from './text.js';
import { audioEl, primeAudio } from './audio.js';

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

export function createPlayer({ lesson, recording, mount, narrator, getRate, setRate, onEnded }) {
  const video = lesson.video;
  const { steps, total: estimatedTotal } = timeline(video);
  const lines = steps.flatMap((st, i) => st.sentences.map((text, k) => ({ text, step: i, k })));
  const firstLine = i => lines.findIndex(l => l.step === i);

  // A recording is only used if it still matches the script.
  let recorded = !!(audioEl && recording && recording.sentences.length === lines.length
    && recording.sentences.every((r, i) => r[0] === lines[i].text));
  const total = () => recorded ? recording.duration : estimatedTotal;
  const startOf = i => recorded ? recording.sentences[i][1]
    : steps[lines[i].step].start + steps[lines[i].step].durations.slice(0, lines[i].k).reduce((a, b) => a + b, 0);
  const lengthOf = i => recorded ? recording.sentences[i][2] - recording.sentences[i][1] : estimateSeconds(lines[i].text);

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

  let cur = 0;            // current sentence
  let gen = 0;            // bumps to stop an old playback loop
  let playing = false;
  let ended = false;
  let pausedAt = null;    // position in the recording when paused
  let scene = null;
  let shownChapter = -1;
  let shownStep = -1;
  let shownLine = -1;
  let ticker = null;
  let wakeLock = null;

  function showStep(i) {
    const st = steps[i];
    const ch = video[st.c];
    if (st.c !== shownChapter || st.s < shownStep) {
      scene = buildScene(ch.scene, ch.chapter);
      host.replaceChildren(scene.el);
      shownChapter = st.c;
      [...chips.children].forEach((b, c) => {
        b.classList.toggle('active', c === st.c);
        b.setAttribute('aria-selected', c === st.c);
      });
      const active = chips.children[st.c];
      chips.scrollTo({ left: active.offsetLeft - chips.clientWidth / 2 + active.clientWidth / 2, behavior: 'smooth' });
    } else if (st.s === shownStep) return;
    shownStep = st.s;
    // Apply on the next frame so new items animate in.
    const sc = scene;
    requestAnimationFrame(() => { if (sc === scene) sc.apply(sceneState(ch, st.s)); });
  }

  // Words appear as they are spoken; long sentences shrink to fit.
  function setCaption(text, timing) {
    const list = keepSigns(text).split(' ');
    const chars = list.reduce((a, w) => a + w.length + 1, 0);
    let before = 0;
    const line = document.createElement('div');
    line.append(...list.flatMap(w => {
      const span = document.createElement('span');
      span.className = /\d/.test(w) ? 'w w-num' : 'w';
      span.textContent = w;
      if (timing) span.style.animationDelay = `${((before / chars) * timing.duration * 0.92 - (timing.elapsed || 0)).toFixed(2)}s`;
      before += w.length + 1;
      return [span, ' '];
    }));
    caption.replaceChildren(line);
    caption.classList.toggle('static', !timing);
    caption.style.fontSize = '';
    let size = parseFloat(getComputedStyle(caption).fontSize);
    while (size > 13 && line.scrollHeight > caption.clientHeight - 2) caption.style.fontSize = `${--size}px`;
  }

  function showLine(i, { animate = false, elapsed = 0 } = {}) {
    cur = i;
    shownLine = i;
    showStep(lines[i].step);
    const rate = getRate();
    setCaption(lines[i].text, animate ? { duration: lengthOf(i) / rate, elapsed: elapsed / rate } : null);
  }

  function progress(at) {
    const elapsed = ended ? total() : at ?? startOf(cur);
    const rate = getRate();
    $('.bar-done').style.width = `${Math.min(100, (elapsed / total()) * 100)}%`;
    $('.time').textContent = `${clock(elapsed / rate)} / ${clock(total() / rate)}`;
  }

  function setUI() {
    playBtn.innerHTML = svg(playing ? ICONS.pause : ICONS.play);
    playBtn.setAttribute('aria-label', playing ? 'Pause' : 'Play');
    speedBtn.textContent = `${getRate()}×`;
    progress(recorded && audioEl.dataset.src === recording.url && playing ? audioEl.currentTime : pausedAt ?? undefined);
  }

  const sleep = ms => new Promise(r => setTimeout(r, ms));

  async function holdWake() {
    try { wakeLock = await navigator.wakeLock?.request('screen'); } catch { /* not supported */ }
  }
  function releaseWake() { wakeLock?.release().catch(() => {}); wakeLock = null; }

  function finish() {
    stopTicker();
    playing = false;
    ended = true;
    pausedAt = null;
    releaseWake();
    setUI();
    onEnded?.();
  }

  // ----- recorded narration -----
  function stopTicker() { clearInterval(ticker); ticker = null; }

  function lineAt(t) {
    let i = 0;
    while (i + 1 < lines.length && recording.sentences[i + 1][1] <= t + 0.05) i++;
    return i;
  }

  function startRecording(myGen, from) {
    if (audioEl.dataset.src !== recording.url) {
      audioEl.src = recording.url;
      audioEl.dataset.src = recording.url;
    }
    const seek = () => { audioEl.currentTime = from; };
    seek();
    if (audioEl.readyState < 1) audioEl.addEventListener('loadedmetadata', () => { if (myGen === gen) seek(); }, { once: true });
    audioEl.defaultPlaybackRate = audioEl.playbackRate = getRate();
    audioEl.onended = () => { if (myGen === gen) finish(); };
    const fallBack = () => {
      if (myGen !== gen || !recorded) return;
      recorded = false;
      stopTicker();
      audioEl.removeAttribute('data-src');
      runSpeech(myGen);
    };
    audioEl.onerror = fallBack;
    audioEl.play()?.catch(err => {
      if (myGen !== gen) return;
      if (err.name === 'NotAllowedError') { api.pause(); api.showTapToStart(true); } else fallBack();
    });
    shownLine = -1;
    stopTicker();
    ticker = setInterval(() => {
      if (myGen !== gen || audioEl.dataset.src !== recording.url) return;
      const t = audioEl.currentTime;
      const i = lineAt(t);
      if (i !== shownLine) showLine(i, { animate: true, elapsed: Math.max(0, t - recording.sentences[i][1]) });
      progress(t);
    }, 80);
  }

  // ----- phone voice -----
  async function runSpeech(myGen) {
    for (let i = cur; i < lines.length; i++) {
      showLine(i, { animate: true });
      progress();
      const result = await narrator.speak(lines[i].text, getRate());
      if (myGen !== gen) return;
      if (result === 'canceled') { playing = false; setUI(); return; }
      const next = lines[i + 1];
      const gap = !next ? 0 : next.step === lines[i].step ? GAP_SENTENCE
        : steps[next.step].c !== steps[lines[i].step].c ? GAP_CHAPTER : GAP_STEP;
      await sleep(gap / getRate());
      if (myGen !== gen) return;
    }
    finish();
  }

  const api = {
    get playing() { return playing; },
    get ended() { return ended; },
    get recorded() { return recorded; },

    // Must start sound synchronously when called from a tap.
    play() {
      const resumeAt = pausedAt;
      if (ended) { cur = 0; ended = false; shownChapter = -1; pausedAt = null; }
      const firstTap = !narrator.unlocked;
      narrator.unlocked = true;
      playing = true;
      tapStart.hidden = true;
      const myGen = ++gen;
      if (recorded) {
        if (firstTap) narrator.prime();
        startRecording(myGen, resumeAt ?? startOf(cur));
      } else {
        if (firstTap) primeAudio();
        runSpeech(myGen);
      }
      pausedAt = null;
      setUI();
      holdWake();
    },

    pause() {
      if (!playing) return;
      playing = false;
      gen++;
      if (recorded && audioEl.dataset.src === recording.url) {
        pausedAt = audioEl.currentTime;
        audioEl.pause();
        stopTicker();
      } else narrator.cancel();
      caption.classList.add('static');   // paused: show the whole sentence
      releaseWake();
      setUI();
    },

    toggle() { playing ? api.pause() : api.play(); },

    replay() {
      api.pause();
      cur = 0; ended = false; pausedAt = null; shownChapter = -1;
      api.play();
    },

    jump(c) {
      const wasPlaying = playing || !narrator.unlocked;
      api.pause();
      cur = firstLine(steps.findIndex(s => s.c === c));
      ended = false; pausedAt = null; shownChapter = -1;
      if (wasPlaying) api.play();
      else { showLine(cur); setUI(); }
    },

    // Jump to one step without sound (used by tests).
    seek(i) {
      api.pause();
      cur = firstLine(Math.max(0, Math.min(steps.length - 1, i)));
      ended = false; pausedAt = null; shownChapter = -1;
      showLine(cur);
      setUI();
    },
    steps,

    // Show the current frame without sound.
    poster() {
      showLine(cur);
      setUI();
    },

    showTapToStart(on) { tapStart.hidden = !on; },
    showCaption: text => setCaption(text, null)   // used by tests
  };

  stage.addEventListener('click', () => api.toggle());
  stage.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); api.toggle(); } });
  playBtn.addEventListener('click', () => api.toggle());
  $('.ctl.replay').addEventListener('click', () => api.replay());
  speedBtn.addEventListener('click', () => {
    setRate(RATES[(RATES.indexOf(getRate()) + 1) % RATES.length]);
    if (!playing) return setUI();
    if (recorded) {
      audioEl.playbackRate = getRate();
      showLine(cur, { animate: true, elapsed: Math.max(0, audioEl.currentTime - recording.sentences[cur][1]) });
      setUI();
    } else {
      api.pause();
      api.play();
    }
  });

  api.poster();
  return api;
}
