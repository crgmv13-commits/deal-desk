# Deal Desk: progress and handoff notes

Read this first in any new session. It is public once pushed, so it must never hold personal information.

## What the owner asked for
A mobile web app (iPhone) that replaces TikTok and teaches investment banking and Wall Street to a complete beginner who has never built an app. Be plain-spoken. When the owner must do something, give **one step at a time**, say exactly what to tap, and wait.

- Look: black background, white text, purple accents; clean, bold, readable.
- Tabs across the top: IB Q&A, News, Terms, Fun Facts (current one purple).
- Feed: full-screen vertical swipe, one video per screen; "Got it" / "Missed it" (missed ones come back); stop after 10; saved progress, bookmarks, topic filter.
- Videos: made in the app, 2-4 minutes, tappable chapters, labeled animations, large captions, voiceover; autoplay after first tap; pause, replay, speed.
  - Owner's feedback (2026-12-24), with a sample TikTok clip: **animate like that clip** (pure black, thin white line art, spaced capital letters, soft glow, white pill labels, words appearing as spoken) and **use a voice like its narrator** (a brisk, higher-pitched woman). Owner picked **voice C**: Kokoro `af_heart` raised about 2 semitones; after trying it, asked for it a little slower (now stretched 10%). Never copy the clip's own voice or footage, and never commit the clip.
  - The original ask said "the phone's voice"; lessons now ship recorded narration, and the phone voice is only the fallback (and for the imported guide, which stays on the phone).
- Lessons: deep, plain English, full written lesson under each video. No one-sentence or vague answers.
  - IB questions and terms: full answer and big picture, every term defined, step-by-step how and why, worked number example, common mistakes, how to say it in an interview, follow-ups with full answers.
  - Every lesson: **Simpler** (everyday example, no knowledge assumed) and **Go deeper** (3 levels, more why and harder examples).
- IB technicals: match the topics, difficulty and interview style of the owner's 400-question guide with **completely original** questions (never copy or lightly reword). Accounting, equity vs enterprise value, comps, precedents, DCF, M&A, LBO, plus anything else in the guide. At least 100 to start, then keep adding until every topic is well covered.
- Import my guide: a button that reads the PDF **on the phone** and shows its questions and answers word for word in IB Q&A with voiceover, stored only on the device. **Never put the file or its text in the code, repository or website.** Add original animation, Simpler and Go deeper for each imported question. Confirm the question count matches.
- News: 3-5 stories each weekday: what happened, background, why it matters, interview angle, date, source link. Fun Facts: full story, why it matters, source. Double-check all math and facts; never invent anything.
- Free beyond the Claude plan: GitHub Pages, no paid APIs. News via a Claude Code scheduled task, and updates must reach the live app.
- No personal info anywhere. Keep this file current.
- At the end: live link, help adding to the Home Screen with its own icon, and test sound, swiping and import together.

## Order of work (approved plan)
1. Plan: **approved**.
2. Set up GitHub: **done**. This public repo (`deal-desk`) is the project and the website; push straight to `main`, no pull request. Turning on GitHub Pages: see below.
3. Three samples (IB Q&A, News, Terms) on the owner's phone: **built and tested here, not yet online**.
4. Owner approves the samples. Then build the rest in small batches, checking each.
5. Home Screen icon, then test sound, swiping and import together.

## Status
- [x] App shell: tabs, snap feed, Got it / Missed it with requeue, stop-after-10 (hold 3 s for 10 more; new round after 2 h away), save, topic/saved/missed filter, progress in localStorage.
- [x] Video engine: chapters, word-by-word captions, recorded narration (phone voice as fallback), pause/replay/speed, wake lock.
- [x] Restyled to the owner's reference clip and recorded the three samples in voice C (2026-12-24).
- [x] Samples: `ib-acc-001` (deferred revenue), `term-tvm`, `news-2026-12-21-trane-bac`.
- [x] Icon, web manifest, content checker, browser test.
- [x] GitHub connected; project pushed to this repo (2026-12-24).
- [x] GitHub Pages on; site live and first deploy checked (2026-12-24).
- [x] Sound test on the owner's iPhone (Safari) passed, 2026-12-24.
- [x] Owner tried the new style and voice: "everything looks great" (2026-12-24), with two requests: voice slightly slower, and a way to type a question about a lesson.
- [x] Both done: slower recordings; **Ask** button (`js/ask.js`) sends the question plus lesson context to the owner's own Claude (free, their plan) and copies it too; they can paste the answer back. Saved on the device only. The share menu was removed: on the owner's laptop it offered Outlook email instead of Claude. Phones open `claude://claude.ai/new?q=` (the app; prefill on phones is undocumented), computers open `https://claude.ai/new?q=` (prefill unconfirmed).
- [x] Owner tested Ask on the iPhone: "It worked" (2026-12-24). Samples and both changes approved; **now building the rest in small batches**.
- [x] Daily news: `NEWS.md` holds the instructions. Scheduled task "Deal Desk daily news" (id `trig_01KEY8YwBXTLBmYYGLbT9xt6`, weekdays 7:12 a.m. New York) wakes a dedicated session "Deal Desk news runner" (`session_018WKdCiVYo649XcsgdYQpvy`), which has this repository attached and can push (checked 2026-12-25). The owner has nothing to do. A first try with a new session per run could not push (no add_repo there), so that task is switched off. If the runner session gets very long (say monthly), start a new one with create_session (source_url = this repo) and point a new task at it.
- [ ] Batches (after approval): batch 1 = 3 terms (debt vs equity, EBITDA, efficient markets) + 3 fun facts (Buttonwood, Panic of 1907, Black Monday). Totals so far: IB 130 of 130+, Terms 4 of 40, Fun Facts 3 of 25.
- [x] First news stories (Dec 21-24, four) recovered from the first test run and published.
- [x] Owner's PDF guide received (2026-12-25, attached in the chat). The file is only in that chat, never in this repository.
- [x] **Import my guide** built and published: `js/guide.js` (on-phone reading with `vendor/pdfjs-*`, IndexedDB), `js/guide-parse.js` (layout rules only), `js/guide-ui.js` (screen). Checked on the real guide: 400 questions, 41 sections, numbered with no gaps, every paragraph matching a second PDF reader word for word, 3 table pictures kept. Test: `tests/guide.mjs` (made-up PDF only).
- [ ] Owner to import it on the iPhone, **from the Home Screen icon**, and confirm it shows 400. **Waiting here.**
- [ ] Study extras for the 400 guide questions (Simpler, Go deeper, extra animation): private JSON packs sent to the owner in chat, never committed. Format: `{"type":"dealdesk-extras","version":1,"items":{"<key>":{"simpler":[...],"deeper":[3 x {"title","body":[...]}],"video":[chapters]}}}`; key = first 16 hex of SHA-256 of the question text (lowercased, whitespace collapsed; the app shows it in storage as `key`).
- [x] IB lessons: **Built: 130 of 130** core technicals (2026-12-25), written in session `session_018WKdCjBGV6r6CnphoFjPhP` from `LESSONS.md`. The daily build task (`trig_01Ct8yiUX1Cu7wBihPEVUsVJ`) is switched off. Videos run about 2 to 3 minutes; most narrations are shorter than the 380-500 words `LESSONS.md` suggests (median about 320). US rules in the lessons were written from general knowledge; only the antitrust lesson (`ib-ma-018`) was checked online. Still to add: fit questions and the industry groups listed below.
- [x] Lesson QA (2026-12-25): maths and assumptions checked, all recordings checked with speech-to-text, awkward money phrasings fixed in `toNarration`. No lesson question is close in wording to the owner's guide.
- [ ] More Terms (4 of 40) and Fun Facts (3 of 25), then lessons on fit questions and industry groups.
- [ ] Home Screen icon (**in progress**, one step at a time): the owner opened the link in Safari (2026-12-25) and was told how to use Share, then Add to Home Screen. Waiting for them to confirm the icon.
- [ ] Add to Home Screen + joint testing (sound, swiping, import). Note: iPhone keeps the Home Screen app's storage separate from Safari, so import the PDF **from the Home Screen icon**.

## Publishing
This repository started empty, so its history holds only commits made with a generic author. Keep it that way: never add commits under a personal name or address, and never copy history from another repository into it. The owner switches on Pages once (Settings, Pages, branch `main`, folder `/ (root)`), because the GitHub Pages API is blocked by the session proxy. The site address is this repository's GitHub Pages address. The owner's private `Smarts` repo held an early copy and is no longer used.
To check a deploy (github.io is not reachable from the session): `gh api repos/{owner}/{repo}/actions/runs` should show "pages build and deployment" succeeded for the pushed commit; `.../deployments` gives the site address.

## Questions still open
- App name: the owner was told they can rename it (for example to "Smarts") while adding the icon.

## Plan told to the owner for imported questions
For each imported question: a tailored animation, Simpler and Go deeper, delivered to the owner as a **private second file** they import on the phone. Nothing from the guide goes on the website or in this repo.

## IB content target (first 130, then grow)
The guide also covers fit questions and 18 industry groups (retail, debt markets, restructuring, equity markets, banks, sponsors, healthcare, industrials, metals, oil and gas, utilities, private capital, private companies, project finance, property, REITs, renewables, tech). After the 130 core technicals, add original ones for those too.

Finance concepts 8 · Accounting 32 · Enterprise/equity value 12 · Comps and precedents 18 · DCF 24 · M&A 18 · LBO 18. Adjust to the guide's topics and difficulty once received.

## Files
- `index.html`, `css/app.css`, `js/` (app, player, scenes, speech, text, store).
- `content/<tab>/index.json` lists lessons; one JSON file per lesson.
- `icons/`, `manifest.webmanifest`, `.nojekyll` (GitHub Pages serves files as is).
- `tools/validate.mjs` (run before every commit), `tools/make-icons.mjs`, `tests/smoke.mjs` (app behavior, pinned to the three samples), `tests/lessons.mjs` (renders every lesson; `--shots folder` for screenshots), `NEWS.md` (daily news run).
- `tools/stamp.mjs` (stamps index.html with the code version; run after code or style changes, the checker enforces it).
- `tests/guide.mjs` (the import feature).
- `tools/narrate.py` (records narration; `tools/sentences.mjs` feeds it). Audio and timing live in `content/<tab>/audio/`; the index entry gets `"audio"`.
- `js/audio.js` (one shared audio element), `js/scenes.js` (drawing library), `js/ask.js` (ask a question).

## Writing a lesson
Copy an existing JSON file. Fields: `id`, `title`, `question` (IB), `video` (chapters with a `scene` and `steps`), `lesson` (sections with `h` and `body`, `terms` or `qa`), `simpler`, `deeper` (exactly 3), `checks` (every calculation as `["expression", result]`), and for news and facts `date` and `sources`.
- Scene types: title, points, statements, flow, bars, stairs, formula, cells, table, compare. Steps use `show`, `focus`, `set`, `fill`. Every scene gets a pill label (its `kicker`, `heading` or the chapter name). `title`, `flow` nodes and `points` take icon names from `js/scenes.js` (person, building, tower, server, chiller, dumbbell, money, check, cross, star).
- Narration about 420-550 words (2-4 minutes); keep sentences under 120 characters so captions stay large.
- Then add the entry to that tab's `index.json` (news: with `date`), and record it: `pip install -r tools/requirements-tts.txt` once, then `python3 tools/narrate.py`. The model (about 350 MB, from the kokoro-onnx GitHub release) downloads once. Add pronunciations to `ACRONYMS` in `js/text.js` if a name sounds wrong.

## Before committing
    node tools/validate.mjs
    node tests/smoke.mjs
Commit as a generic identity (no personal name or email). Never commit PDFs.

## Research notes
- WebSearch works (server side). The web-fetch tool could not resolve hosts in this environment; `curl` works for allowed hosts.
- The owner approved adding to the Default environment: www.sec.gov, www.federalreserve.gov, www.federalreservehistory.org, www.prnewswire.com, www.businesswire.com, www.globenewswire.com. (apnews.com could not be added with the tool.)
- www.sec.gov refuses automated readers that don't declare contact details. **Never send the owner's email.** www.businesswire.com also refused. For these, verify through WebSearch limited to the official domains, and say so.
- Trane/BAC facts were verified that way (press release + 8-K): $6.75B, $6.23B net of tax benefits, 16.3x FY2027E adj. EBITDA, cash and debt, close late Q2 2027, signed Dec 19, announced Dec 21, 2026.

## Decisions
- Recorded narration costs nothing (open-source model run in the session) but adds about 1 MB per lesson to the repo. For daily news, consider deleting audio older than about 30 days later (the app falls back to the phone voice).
- Name "Deal Desk" (owner can change). Icon: purple bars with a rising white arrow.
- No build step, no frameworks, no service worker (so updates show up quickly).
