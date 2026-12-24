// The voiceover: uses the phone's built-in voice (Web Speech API).
import { toSpeech, estimateSeconds } from './text.js';

// Voices that sound natural, best first. Novelty voices are never used.
const PREFERRED = ['Ava', 'Samantha', 'Allison', 'Evan', 'Nathan', 'Zoe', 'Joelle', 'Susan', 'Tom', 'Alex', 'Karen', 'Daniel', 'Moira'];
const NOVELTY = /albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|fred|junior|kathy|ralph|deranged|hysterical|grandma|grandpa|eddy|flo|reed|rocko|sandy|shelley/i;

export class Narrator {
  constructor() {
    this.synth = 'speechSynthesis' in window ? window.speechSynthesis : null;
    this.voice = null;
    this.unlocked = false;   // true once the phone has let us speak after a tap
    this._settle = null;
    this._current = null;    // keep a reference so iPhone does not drop the utterance
    if (this.synth) {
      this.pickVoice();
      this.synth.addEventListener?.('voiceschanged', () => this.pickVoice());
    }
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* older iPhones */ }
  }

  pickVoice() {
    if (!this.synth) return;
    const voices = this.synth.getVoices().filter(v => /^en([-_]|$)/i.test(v.lang) && !NOVELTY.test(v.name));
    if (!voices.length) return;
    const score = v => {
      const rank = PREFERRED.findIndex(n => v.name.startsWith(n));
      return (rank >= 0 ? 100 - rank : 0)
        + (/enhanced|premium/i.test(v.name + v.voiceURI) ? 200 : 0)
        + (/en[-_]US/i.test(v.lang) ? 50 : 0);
    };
    this.voice = voices.sort((a, b) => score(b) - score(a))[0];
  }

  // Speaks one sentence. Resolves 'ended' or 'canceled'.
  // If the phone stays silent (no voice available), it waits about as long as
  // speaking would take, so captions and animation still play.
  speak(text, rate = 1) {
    this.cancel();
    const estMs = estimateSeconds(text, rate) * 1000;
    return new Promise(resolve => {
      let done = false;
      const timers = [];
      const finish = result => {
        if (done) return;
        done = true;
        timers.forEach(clearTimeout);
        if (this._settle === finish) this._settle = null;
        resolve(result);
      };
      this._settle = finish;
      const later = ms => timers.push(setTimeout(() => finish('ended'), ms));

      if (!this.synth) { later(estMs); return; }

      const u = new SpeechSynthesisUtterance(toSpeech(text));
      this._current = u;
      u.rate = rate;
      if (this.voice) u.voice = this.voice;
      u.lang = this.voice?.lang || 'en-US';
      u.onstart = () => {
        timers.forEach(clearTimeout);  // real speech: stop the silent fallback
        later(estMs * 2 + 4000);       // safety net if "end" never arrives
      };
      u.onend = () => finish('ended');
      u.onerror = e => {
        if (e.error === 'interrupted' || e.error === 'canceled') finish('canceled');
        else later(estMs);
      };
      try {
        this.synth.resume();
        this.synth.speak(u);
      } catch { later(estMs); return; }
      // Silent fallback if the voice never starts.
      later(Math.max(estMs, 2500));
    });
  }

  // A silent utterance, spoken inside the first tap, lets later videos use the voice.
  prime() {
    if (!this.synth) return;
    const u = new SpeechSynthesisUtterance(' ');
    u.volume = 0;
    try { this.synth.speak(u); } catch { /* ignore */ }
  }

  cancel() {
    const settle = this._settle;
    this._settle = null;
    if (this.synth && (this.synth.speaking || this.synth.pending)) this.synth.cancel();
    settle?.('canceled');
  }
}
