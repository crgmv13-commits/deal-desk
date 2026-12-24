// "Ask": write a question about a lesson and send it, with the lesson, to your
// own Claude app. Questions and pasted answers stay on this device.
import { store } from './store.js';
import { renderBlocks } from './text.js';

const plain = s => String(s).replace(/\*\*/g, '');

export function buildPrompt(lesson, meta, question) {
  const first = lesson.lesson?.[0];
  const summary = plain((first?.body || []).join(' ')).slice(0, 900);
  return [
    'I am a beginner learning investment banking with short video lessons, and I have a question about one.',
    `Lesson: "${lesson.title}" (${meta.topic}).`,
    lesson.question ? `The interview question in the lesson: ${lesson.question}` : '',
    lesson.date ? `News story dated ${lesson.date}. Source: ${lesson.sources?.[0]?.url || ''}` : '',
    summary ? `Lesson summary: ${summary}` : '',
    `My question: ${question}`,
    'Please answer in plain English with a simple example, explain any finance words you use, and double-check any numbers. If you are not sure of a fact, say so.'
  ].filter(Boolean).join('\n\n');
}

// Must run directly from a tap: copies the text, then opens the share menu.
export function sendToClaude(prompt) {
  const copied = navigator.clipboard?.writeText(prompt).then(() => true, () => false) ?? Promise.resolve(false);
  if (!navigator.share) return copied.then(ok => (ok ? 'copied' : 'failed'));
  return navigator.share({ text: prompt }).then(
    () => 'shared',
    () => copied.then(ok => (ok ? 'copied' : 'failed'))
  );
}

const STATUS = {
  shared: 'Sent. When Claude answers, you can copy the answer and paste it below to keep it with this lesson.',
  copied: 'Your question is copied. Open the Claude app, paste it into a new chat and send it.',
  failed: 'Couldn’t share or copy. Press and hold your question above to copy it.'
};

function h(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
}

// Turns a pasted answer into readable blocks.
const blocks = answer => String(answer).split(/\n+/).map(l => l.trim()).filter(Boolean)
  .map(l => l.replace(/^#{1,6}\s+/, '## ').replace(/^[*•]\s+/, '- '));

export function askBody(lesson, meta, onChange) {
  const body = h('div', 'ask');
  body.append(h('label', 'ask-label', 'What do you want to know about this lesson?'));
  const input = body.appendChild(h('textarea', 'ask-input'));
  input.rows = 3;
  input.placeholder = 'For example: why does cash go down when revenue goes up?';
  const send = body.appendChild(h('button', 'btn got ask-send', 'Ask Claude'));
  send.type = 'button';
  const help = body.appendChild(h('p', 'ask-help',
    'Opens your share menu: choose Claude. If Claude isn’t listed, your question is already copied, so open the Claude app and paste. Answers come from your own Claude plan.'));
  const list = body.appendChild(h('div', 'ask-list'));

  const ask = question => {
    const result = sendToClaude(buildPrompt(lesson, meta, question));
    result.then(r => { help.textContent = STATUS[r]; help.classList.add('ask-status'); });
  };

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
      const again = row.appendChild(h('button', 'ask-link', 'Ask again'));
      const remove = row.appendChild(h('button', 'ask-link muted', 'Delete'));
      again.type = remove.type = 'button';
      again.addEventListener('click', () => ask(item.q));
      remove.addEventListener('click', () => { store.deleteQuestion(meta.id, item.id); draw(); onChange?.(); });
    }
  }

  send.addEventListener('click', () => {
    const question = input.value.trim();
    if (!question) return input.focus();
    store.addQuestion(meta.id, question);   // saved before leaving the app
    ask(question);
    input.value = '';
    draw();
    onChange?.();
  });

  draw();
  return body;
}
