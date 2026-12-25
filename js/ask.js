// "Ask": write a question about a lesson and send it, with the lesson, to your
// own Claude app. Questions and pasted answers stay on this device.
import { store } from './store.js';
import { renderBlocks } from './text.js';

const plain = s => String(s).replace(/\*\*/g, '');

export function buildPrompt(lesson, meta, question) {
  const first = lesson.lesson?.[0];
  const summary = plain((first?.body || []).join(' ')).slice(0, lesson.guide ? 2500 : 900);
  return [
    'I am a beginner learning investment banking with short video lessons, and I have a question about one.',
    `Lesson: "${lesson.title}" (${meta.topic}).`,
    lesson.question ? `The interview question in the lesson: ${lesson.question}` : '',
    lesson.date ? `News story dated ${lesson.date}. Source: ${lesson.sources?.[0]?.url || ''}` : '',
    summary ? `${lesson.guide ? 'The answer in my study guide' : 'Lesson summary'}: ${summary}` : '',
    `My question: ${question}`,
    'Please answer in plain English with a simple example, explain any finance words you use, and double-check any numbers. If you are not sure of a fact, say so.'
  ].filter(Boolean).join('\n\n');
}

// The share menu is not used: on laptops it offers email instead of Claude.
// A phone opens the Claude app; a computer opens claude.ai in a new tab. The
// question is also copied, in case the message box arrives empty.
export const onPhone = () => /Android|iPhone|iPad|iPod/.test(navigator.userAgent)
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export const claudeLink = prompt => `${onPhone() ? 'claude://claude.ai' : 'https://claude.ai'}/new?q=${encodeURIComponent(prompt)}`;

const HELP = () => onPhone()
  ? 'Opens the Claude app. If the message box is empty, press and hold it and tap Paste: your question is already copied. Answers come from your own Claude plan.'
  : 'Opens Claude in a new tab. If the message box is empty, paste with Ctrl+V (Cmd+V on a Mac): your question is already copied. Answers come from your own Claude plan.';

const SENT = 'Saved and copied. When Claude answers, copy the answer and paste it below to keep it with this lesson.';

// A real link, so the browser opens it straight from the tap.
function askLink(cls, label, question, onAsk) {
  const link = h('a', cls, label);
  if (!onPhone()) link.target = '_blank';   // on a phone the Claude app opens over this page
  link.rel = 'noopener';
  link.href = '#';
  link.addEventListener('click', e => {
    const q = question();
    if (!q) { e.preventDefault(); return; }
    const prompt = onAsk(q);
    navigator.clipboard?.writeText(prompt).catch(() => {});
    link.href = claudeLink(prompt);
  });
  return link;
}

function h(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
}

// Turns a pasted answer into readable blocks.
const blocks = answer => String(answer).split(/\n+/).map(l => l.trim()).filter(Boolean)
  .map(l => l.replace(/^#{1,6}\s+/, '## ').replace(/^[*•]\s+/, '- '));

export function askBody(lesson, meta, onChange, preset = '') {
  const body = h('div', 'ask');
  body.append(h('label', 'ask-label', 'What do you want to know about this lesson?'));
  const input = body.appendChild(h('textarea', 'ask-input'));
  input.rows = 3;
  input.placeholder = 'For example: why does cash go down when revenue goes up?';
  input.value = preset;
  const send = body.appendChild(askLink('btn got ask-send', 'Ask Claude', () => {
    const q = input.value.trim();
    if (!q) input.focus();
    return q;
  }, question => {
    store.addQuestion(meta.id, question);   // saved before leaving the app
    input.value = '';
    draw();
    onChange?.();
    return sent(question);
  }));
  const help = body.appendChild(h('p', 'ask-help', HELP()));
  if (lesson.guide) body.appendChild(h('p', 'ask-help', 'This sends the question and its answer from your guide to your own Claude.'));
  const list = body.appendChild(h('div', 'ask-list'));

  function sent(question) {
    help.textContent = SENT;
    help.classList.add('ask-status');
    return buildPrompt(lesson, meta, question);
  }

  function draw() {
    const items = store.questions(meta.id);
    list.replaceChildren();
    if (items.length) list.append(h('h3', '', 'Your questions'));
    for (const item of [...items].reverse()) {
      const box = list.appendChild(h('div', 'qa'));
      box.append(h('div', 'qa-q', item.q));
      if (item.a) {
        renderBlocks(blocks(item.a), box.appendChild(h('div', 'qa-a lesson-text')));
      } else {
        const paste = box.appendChild(h('textarea', 'ask-input ask-answer'));
        paste.rows = 2;
        paste.placeholder = 'Paste Claude’s answer here to keep it';
        const keep = box.appendChild(h('button', 'ask-link', 'Save answer'));
        keep.type = 'button';
        keep.addEventListener('click', () => {
          if (!paste.value.trim()) return paste.focus();
          store.saveAnswer(meta.id, item.id, paste.value.trim());
          draw();
        });
      }
      const row = box.appendChild(h('div', 'ask-actions'));
      row.appendChild(askLink('ask-link', 'Ask again', () => item.q, sent));
      const remove = row.appendChild(h('button', 'ask-link muted', 'Delete'));
      remove.type = 'button';
      remove.addEventListener('click', () => { store.deleteQuestion(meta.id, item.id); draw(); onChange?.(); });
    }
  }

  draw();
  return body;
}
