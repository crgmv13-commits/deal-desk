// One shared audio element for the recorded narration. iPhones only let a page
// play sound after a tap, and that permission stays with this element.
export const audioEl = typeof Audio === 'undefined' ? null : new Audio();
if (audioEl) audioEl.preload = 'auto';

const SILENCE = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=';

// Call inside a tap when the first video uses the phone voice.
export function primeAudio() {
  if (!audioEl || audioEl.src) return;
  audioEl.src = SILENCE;
  audioEl.play()?.catch(() => {});
}
