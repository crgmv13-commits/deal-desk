// The "My guide" screen: choose the PDF, watch it being read, check the count,
// add study extras, or remove everything from this phone.
import { loadGuide, importPdf, importExtras, removeGuide } from './guide.js';
import { askToKeepData } from './store.js';

const onHomeScreen = () => navigator.standalone === true || window.matchMedia?.('(display-mode: standalone)').matches;
const isIPhone = () => /iPhone|iPod|iPad/.test(navigator.userAgent);

function h(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
}

function filePicker(label, cls, onFile) {
  const wrap = h('label', `btn ${cls} wide file-pick`, label);
  const input = wrap.appendChild(h('input'));
  input.type = 'file';
  input.accept = '.pdf,application/pdf,.json,application/json';
  input.addEventListener('change', () => { const f = input.files?.[0]; input.value = ''; if (f) onFile(f); });
  return wrap;
}

const MESSAGES = {
  'no-questions': 'I couldn’t find numbered questions in that PDF. Is it the interview guide?',
  'not-extras': 'That file isn’t a Deal Desk study-extras file.',
  PasswordException: 'That PDF is locked with a password.',
  InvalidPDFException: 'That file doesn’t look like a PDF.'
};

export function openGuideSheet({ openSheet, onChanged, onStudy }) {
  const body = h('div', 'lesson-text guide-sheet');
  const sheet = openSheet({ kicker: 'On this phone only', title: 'My guide', body });
  let busy = false;

  async function choose(file) {
    if (busy) return;
    busy = true;
    const extras = /\.json$/i.test(file.name);
    body.replaceChildren(h('p', '', extras ? 'Adding the extras…' : 'Reading your guide. Keep this screen open.'));
    const bar = body.appendChild(h('div', 'progress')).appendChild(h('div'));
    const status = body.appendChild(h('p', 'muted', 'Starting…'));
    try {
      if (extras) {
        const result = await importExtras(file);
        onChanged();
        await show(`Added extras for ${result.added} questions. ${result.matched} of your questions have them now.`);
      } else {
        askToKeepData();
        await importPdf(file, (text, part) => { status.textContent = text; bar.style.width = `${Math.round(part * 100)}%`; });
        onChanged();
        await show('Done. Your guide is saved on this phone.');
      }
    } catch (e) {
      console.error(e);
      await show(MESSAGES[e.message] || MESSAGES[e.name] || `Something went wrong: ${e.message}`, true);
    } finally {
      busy = false;
    }
  }

  async function show(note, failed) {
    const guide = await loadGuide();
    body.replaceChildren();
    if (note) body.append(h('p', failed ? 'ask-help ask-status' : '', note));
    if (!guide) {
      body.append(h('p', '', 'Pick your interview guide (the PDF). Its questions and answers appear in IB Q&A word for word, with voiceover.'));
      body.append(h('p', 'muted', 'The file is read here on your phone. Nothing is uploaded, and it never goes on the website.'));
      if (isIPhone() && !onHomeScreen()) body.append(h('p', 'ask-help ask-status', 'You’re in Safari. The Home Screen app keeps separate storage, so if you use the Home Screen icon, import from there.'));
      body.append(filePicker('Choose my PDF', 'got', choose));
      return;
    }
    const { total, problems, name } = guide.meta;
    body.append(h('div', 'count-big', String(total)));
    body.append(h('p', '', `questions found in ${guide.sections.filter(s => s.count).length} sections of “${name}”.`));
    body.append(h('p', '', problems.length
      ? `Check: the numbering skips in ${[...new Set(problems.map(p => p.section))].join(', ')}, so a question may have been missed.`
      : '✓ Every section counts 1, 2, 3… with no gaps, so no numbered question was skipped.'));
    const details = body.appendChild(h('details', 'sections'));
    details.append(h('summary', '', 'Count by section'));
    for (const s of guide.sections.filter(x => x.count)) {
      const row = details.appendChild(h('div'));
      row.append(h('span', '', s.title), h('strong', '', String(s.count)));
    }
    const study = body.appendChild(h('button', 'btn got wide', 'Start studying'));
    study.type = 'button';
    study.addEventListener('click', () => { sheet.close(); onStudy(); });
    const have = guide.questions.filter(q => guide.extras.has(q.key)).length;
    body.append(h('p', 'muted', `Study extras (Simpler, Go deeper): ${have} of ${total} questions.`));
    body.append(filePicker('Add extras or replace PDF', 'missed', choose));
    const remove = body.appendChild(h('button', 'ask-link muted', 'Remove my guide from this phone'));
    remove.type = 'button';
    remove.addEventListener('click', async () => {
      if (remove.dataset.sure !== 'yes') { remove.dataset.sure = 'yes'; remove.textContent = 'Tap again to remove it'; return; }
      await removeGuide();
      onChanged();
      await show('Removed.');
    });
  }

  show();
}
