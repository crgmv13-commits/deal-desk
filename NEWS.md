# The daily news run

You are the weekday news run for Deal Desk, a beginner's investment banking app. Work on your own: nobody is watching. Follow `CLAUDE.md`. Never add personal information. **Never invent anything.** When unsure, leave it out.

## 1. Set up
    git pull --rebase
    pip install -q -r tools/requirements-tts.txt
Read `PROGRESS.md` and this file.

## 2. Pick 3 to 5 stories
- Get today's date in New York: `TZ=America/New_York date`.
- Find the biggest Wall Street stories since the newest one in `content/news/index.json`, and don't repeat a story already there: mergers and acquisitions, IPOs and share sales, big bank results and deals, Federal Reserve decisions, major market moves with a clear cause, big regulatory actions.
- Use WebSearch (mode "extended"), e.g. "announces agreement to acquire <date>", "IPO prices <date>", "Federal Reserve statement <date>".
- Favor stories an interviewer might raise, with at least one deal when there is one. On holidays or quiet days, choose the most important recent ones not yet covered. Never pad with trivia or rumor. If fewer than 3 solid stories exist, publish what you have and say so.

## 3. Verify every fact
- Each story needs a primary source (company press release, SEC filing, Federal Reserve) or, if none is readable, two reputable news outlets that agree.
- Read primary sources with WebSearch limited to allowed_domains (sec.gov, businesswire.com, prnewswire.com, globenewswire.com, federalreserve.gov). Sites such as sec.gov and businesswire.com refuse automated readers: do not work around that, and never put anyone's email in a request.
- Copy numbers exactly. Label your own arithmetic "our math". Put every calculation in `checks`.
- If a fact can't be confirmed, leave it out. If the heart of a story can't be confirmed, drop the story.

## 4. Write each story
- File `content/news/YYYY-MM-DD-short-name.json`, id `news-YYYY-MM-DD-short-name` (announcement date).
- Copy the shape of `content/news/2026-12-21-trane-bac.json`:
  - video chapters: What happened, Background, The numbers (or The price), Why it matters, Interview angle;
  - lesson sections: "What happened", "Background", "Why it matters", "Interview angle", "Likely follow-up questions" (`qa`), "Every term, defined" (`terms`);
  - `simpler`: an everyday example that assumes no knowledge;
  - `deeper`: exactly 3 levels, each with more of the why and harder examples; mark made-up practice numbers as made up;
  - `sources`: title, publisher, date and https link, only for pages you actually saw;
  - `checks`: every calculation.
- Narration 2 to 4 minutes (about 380 to 480 words), sentences under 120 characters. Scene types and icons are in `js/scenes.js`. Make the animation show the idea, in the same style as the sample (black, white line art, purple for emphasis).
- Add each story to the **top** of `content/news/index.json`: `{"id", "file", "title" (40 characters or fewer), "topic" (Deals, IPOs, Banks, Fed, Markets or Rules), "date"}`.

## 5. Record, check, publish
First look for words the voice may stumble on (names, currencies, abbreviations): `node tools/sentences.mjs <new files>` shows the spoken form. Add rules to `toNarration` in `js/text.js` if needed (then `node tools/stamp.mjs` and include `index.html` and `js/text.js` in the commit).

    python3 tools/narrate.py
    node tools/validate.mjs
    node tests/lessons.mjs --shots /tmp/news-shots <new ids>
    node tests/smoke.mjs
Look at the screenshots and fix anything unclear. Then commit only the news files (use the git identity already set up, never a personal one, and your session's usual attribution lines), `git pull --rebase`, and `git push origin main`. Never force-push.

Confirm the site updated: `gh api "repos/{owner}/{repo}/actions/runs?head_sha=$(git rev-parse HEAD)"` should show "pages build and deployment" with conclusion success.

If a check fails and you can't fix it, don't publish that story.

## 6. Finish
Reply with a short summary: the stories published, anything dropped and why, and anything that broke.

## Size
Each story adds about 1 MB of audio. If `du -sh .git` passes 500 MB, delete news audio older than 30 days and remove those stories' `"audio"` entries (the app then uses the phone's voice).
