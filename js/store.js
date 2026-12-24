// Saves progress on this device only (localStorage). Nothing is sent anywhere.
const KEY = 'dealdesk.v1';
export const ROUND_SIZE = 10;
const ROUND_EXPIRES_MS = 2 * 60 * 60 * 1000; // a new round after 2 hours away

const blank = () => ({
  v: 1,
  tab: 'ib',
  rate: 1,
  lessons: {},   // id -> { r: 'got' | 'missed', at: ms }
  saved: {},     // id -> ms
  filters: {},   // tab -> { topics: [], saved: bool, missed: bool }
  questions: {}, // lesson id -> [{ id, q, a, at }]
  round: { ids: [], at: 0 }
});

let state = read();

function read() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...blank(), ...JSON.parse(raw) };
  } catch (e) { console.warn('Could not read saved progress', e); }
  return blank();
}

function write() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); }
  catch (e) { console.warn('Could not save progress', e); }
}

export const store = {
  get tab() { return state.tab; },
  set tab(t) { state.tab = t; write(); },
  get rate() { return state.rate || 1; },
  set rate(r) { state.rate = r; write(); },

  result(id) { return state.lessons[id]?.r || null; },
  resultAt(id) { return state.lessons[id]?.at || 0; },
  mark(id, r) { state.lessons[id] = { r, at: Date.now() }; write(); },

  isSaved(id) { return !!state.saved[id]; },
  toggleSaved(id) {
    if (state.saved[id]) delete state.saved[id]; else state.saved[id] = Date.now();
    write();
    return !!state.saved[id];
  },

  questions(id) { return state.questions[id] || []; },
  addQuestion(id, q) {
    (state.questions[id] ||= []).push({ id: Date.now().toString(36), q, a: '', at: Date.now() });
    write();
  },
  saveAnswer(id, qid, a) {
    const item = (state.questions[id] || []).find(x => x.id === qid);
    if (item) { item.a = a; write(); }
  },
  deleteQuestion(id, qid) {
    state.questions[id] = (state.questions[id] || []).filter(x => x.id !== qid);
    write();
  },

  filters(tab) { return state.filters[tab] || { topics: [], saved: false, missed: false }; },
  setFilters(tab, f) { state.filters[tab] = f; write(); },

  // The "stop after 10" round.
  roundCount() { return state.round.ids.length; },
  inRound(id) { return state.round.ids.includes(id); },
  roundFull() { return state.round.ids.length >= ROUND_SIZE; },
  addToRound(id) {
    if (!state.round.ids.includes(id)) state.round.ids.push(id);
    state.round.at = Date.now();
    write();
  },
  roundTally() {
    let got = 0, missed = 0;
    for (const id of state.round.ids) {
      if (state.lessons[id]?.r === 'got') got++;
      if (state.lessons[id]?.r === 'missed') missed++;
    }
    return { got, missed };
  },
  resetRound() { state.round = { ids: [], at: Date.now() }; write(); },
  expireRound() {
    if (state.round.at && Date.now() - state.round.at > ROUND_EXPIRES_MS) this.resetRound();
  }
};

// Ask the browser to keep this data around (supported on newer iPhones).
export function askToKeepData() {
  navigator.storage?.persist?.().catch(() => {});
}
