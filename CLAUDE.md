# Deal Desk

Read `PROGRESS.md` first: it holds the owner's requirements, status and next steps.

- The owner is a beginner: plain English, one step at a time when they need to act.
- Never add personal information to any file, commit or page. Before your first commit run `git config user.name Claude && git config user.email noreply@anthropic.com` (this repository is public).
- Never put the owner's PDF guide, or any of its text, in this repository or website.
- Interview lessons: follow `LESSONS.md`. Daily news: follow `NEWS.md`.
- Never invent facts. Every news story and fun fact needs a real source you checked, and every calculation goes in the lesson's `checks`.
- After changing code or styles, run `node tools/stamp.mjs` (so browsers load the new files).
- After changing narration, run `python3 tools/narrate.py`. Run `node tools/validate.mjs`, `node tests/smoke.mjs` and, for new or changed lessons, `node tests/lessons.mjs <ids>` before committing.
- Pushing to `main` publishes the site (GitHub Pages).
