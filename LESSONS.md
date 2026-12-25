# Building the interview lessons (IB Q&A)

You are the lesson builder for Deal Desk, a beginner's investment banking app. Work on your own. Follow `CLAUDE.md`. No personal information anywhere.

## Rules
- **Original only.** Write your own questions, scenarios, numbers and answers. Never copy or lightly reword questions or answers from any interview guide, website or prep company, and don't name prep companies. Match the topics, difficulty and style of real technical interviews ("Walk me through...", "What happens to the three statements if...", "Why would...").
- **Accurate.** US GAAP conventions; state assumptions such as tax rate. Balance sheets must balance. Put every calculation in `checks`. Verify any rule, law or fact you are unsure of with WebSearch, or leave it out. Label made-up numbers as examples.
- **Deep and plain.** Beginner-friendly English. No one-sentence or vague answers.

## Style and difficulty to match
- Questions sound like a live interview: "Walk me through how...", "What changes if...?", "Why would a company...?", "Which is worth more, and why?", "Suppose... does the deal add to earnings per share?"
- Many technical questions come with numbers and run as a chain: one change first, then "now add the next step" or "combine both". State the tax rate (usually 25%) and say whether to treat steps separately or together.
- Interviewers push back and test understanding with twists. Put those in the follow-up questions.
- Range from basics to multi-step calculations. Lessons teach far more deeply than a spoken interview answer would.

## Each lesson
Same shape as `content/ib/ib-acc-001.json`:
- `question`: the interview question as asked.
- `video`: chapters such as Question, Big picture, the steps, Example, Mistakes, Say it; 2 to 4 minutes recorded (about 380-500 words of narration), sentences under 120 characters. Animations must show the idea (scene types in `js/scenes.js`).
- `lesson` sections: The full answer; The big picture; Every term, defined; How and why it works, step by step; Worked example with numbers; Common mistakes; How to say it in an interview; Follow-up questions (at least 3, full answers).
- `simpler`: an everyday example that assumes no knowledge.
- `deeper`: exactly 3 levels, each adding more of the why and a harder example.

Write lessons with the helpers in `tools/author.py` (it saves the JSON and updates `content/ib/index.json` in teaching order). Keep your script in /tmp, not the repository.

## Per batch of 5
1. Write the lessons.
2. `node tools/sentences.mjs <files>`: check the spoken form; add reading rules to `toNarration` in `js/text.js` if something will sound wrong (then `node tools/stamp.mjs`).
3. `python3 tools/narrate.py` (first `pip install -q -r tools/requirements-tts.txt`; install ffmpeg with apt-get if missing).
4. `node tools/validate.mjs`, `node tests/lessons.mjs --shots /tmp/ib-shots <ids>` (look at the screenshots and fix anything unclear), `node tests/smoke.mjs`.
5. Commit (set the generic git identity from `CLAUDE.md` first; your session's usual attribution lines), `git pull --rebase`, `git push origin main` (never force). Check `gh api "repos/{owner}/{repo}/actions/runs?head_sha=$(git rev-parse HEAD)"` shows success.
6. Mark the built numbers below with [x] and update the counts in `PROGRESS.md`, in the same commit or the next.

## Pace
Build what your message asks (by default the next 5 unbuilt, in the order under "Build order"). When every item is built, switch off the daily build task named "Deal Desk lesson builder" (list_triggers, then update_trigger with enabled=false) and say so in your summary.

## Build order
First 20 (a taste of every topic): fin 1-2, acc 2-6, ev 1-3, val 1-4, dcf 1-3, ma 1-2, lbo 1. Then everything else, topic by topic: finance concepts, accounting, equity & enterprise value, comps & precedents, DCF, M&A, LBO.

## Syllabus (130)
Ids: `ib-<key>-NNN` (number as listed, 3 digits). Topic names exactly as in the headings. B = Basic, A = Advanced.

### Finance concepts (key fin)
- [x] 1 B why money today is worth more than money next year
- [x] 2 B the discount rate as the return you could get elsewhere
- [x] 3 B present value and net present value
- [x] 4 B what to pay for a cash flow that lasts forever, flat or growing
- [x] 5 B internal rate of return and what moves it
- [x] 6 B deciding whether to invest using IRR, discount rate and present value
- [x] 7 A why more risk means a higher discount rate
- [x] 8 B doubling money: quick IRR shortcuts

### Accounting (key acc)
- [x] 1 B cash collected before revenue (gym membership)
- [x] 2 B depreciation goes up: walk the three statements
- [x] 3 B buying equipment with cash vs. with a loan, day one and one year later
- [x] 4 B selling goods on credit, then collecting the cash
- [x] 5 B inventory written down to a lower value
- [x] 6 B wages earned by staff but not yet paid
- [x] 7 B paying a supplier bill recorded last month
- [x] 8 B borrowing money, then a year of interest
- [x] 9 B issuing new shares for cash
- [x] 10 B paying a cash dividend
- [x] 11 B buying back shares
- [x] 12 A paying employees with stock
- [x] 13 A selling an asset for more than its book value
- [x] 14 A goodwill impairment
- [x] 15 B how the three statements connect
- [x] 16 B if you could see only one statement, which and why
- [x] 17 B profitable company that runs out of cash
- [x] 18 B working capital, and when negative is good
- [x] 19 B paying a year of insurance in advance
- [x] 20 A deferred tax liability from faster tax depreciation
- [x] 21 A tax losses carried forward
- [x] 22 A capitalizing vs. expensing a cost
- [x] 23 A operating vs. finance leases
- [x] 24 A repaying debt early at a price above face value
- [x] 25 A allowance for customers who won't pay
- [x] 26 A FIFO vs. LIFO when prices rise
- [x] 27 A a convertible bond turning into shares
- [x] 28 A owning 30% of another company (equity method)
- [x] 29 A owning 80% of a company (noncontrolling interest)
- [x] 30 B getting free cash flow from the statements
- [x] 31 A buying inventory, then selling it, step by step
- [x] 32 A buying equipment with debt, using it, then selling it

### Equity & enterprise value (key ev)
- [x] 1 B what each measures (house with a mortgage)
- [x] 2 B walking from equity value to enterprise value
- [x] 3 B why cash is subtracted
- [x] 4 A why noncontrolling interest is added
- [x] 5 A borrowing to buy back shares: effect on both values
- [x] 6 A can enterprise value be negative
- [x] 7 A counting diluted shares (treasury stock method)
- [x] 8 B which multiples go with which value
- [x] 9 A preferred stock and convertibles in the bridge
- [x] 10 A stakes in other companies in the bridge
- [x] 11 A leases and pensions as debt-like items
- [x] 12 B what a dividend does to both values

### Comps & precedents (key val)
- [x] 1 B the main valuation methods and when to use each
- [x] 2 B choosing comparable companies
- [x] 3 B building a comparable companies analysis
- [x] 4 B building a precedent transactions analysis
- [x] 5 B why deal multiples are usually higher than trading multiples
- [x] 6 B trailing vs. forward multiples
- [x] 7 A calendarizing different fiscal years
- [x] 8 A calculating last twelve months from annual and quarterly reports
- [x] 9 B median vs. average and outliers
- [x] 10 A why similar companies trade at different multiples
- [x] 11 B EV/EBITDA vs. EV/EBIT vs. P/E
- [x] 12 A valuing a company with no profits
- [x] 13 B the football field chart
- [x] 14 A sum-of-the-parts
- [x] 15 A valuing banks (price to book and return on equity)
- [x] 16 A discounts for private companies
- [x] 17 A adjusting EBITDA before using multiples
- [x] 18 A when comps and DCF disagree

### DCF (key dcf)
- [x] 1 B walking through a DCF
- [x] 2 B building unlevered free cash flow
- [x] 3 B why unlevered cash flow
- [x] 4 B the weighted average cost of capital
- [x] 5 B cost of equity with CAPM
- [x] 6 A unlevering and relevering beta
- [x] 7 B after-tax cost of debt
- [x] 8 B terminal value with perpetual growth
- [x] 9 B terminal value with an exit multiple
- [x] 10 B choosing a sensible long-term growth rate
- [x] 11 A how much of the value comes from the terminal value
- [x] 12 A the mid-year convention
- [x] 13 A how more depreciation changes a DCF
- [ ] 14 B how working capital needs change a DCF
- [ ] 15 A levered free cash flow DCF
- [ ] 16 B sensitivity tables
- [ ] 17 A cost of capital for a private company
- [ ] 18 A target vs. current capital structure
- [ ] 19 A what more debt does to WACC
- [ ] 20 A cash taxes vs. book taxes
- [ ] 21 A dividend discount model
- [ ] 22 A stock-based pay in a DCF
- [ ] 23 A valuing a company with negative cash flow
- [ ] 24 B from enterprise value to a value per share

### M&A (key ma)
- [x] 1 B walking through a merger model
- [x] 2 B accretion and dilution
- [ ] 3 B all-stock deals and P/E ratios
- [ ] 4 B paying with cash, debt or stock
- [ ] 5 B why companies buy other companies
- [ ] 6 B cost synergies vs. revenue synergies
- [ ] 7 A how goodwill is created
- [ ] 8 A purchase price allocation and write-ups
- [ ] 9 A deferred tax liability from write-ups
- [ ] 10 A earnouts
- [ ] 11 B control premiums
- [ ] 12 A buying shares vs. buying assets
- [ ] 13 A breakup fees
- [ ] 14 A fixed exchange ratios, fixed values and collars
- [ ] 15 A hostile bids and poison pills
- [ ] 16 A break-even cost of debt in a cash deal
- [ ] 17 B strategic vs. financial buyers
- [ ] 18 B antitrust review

### LBO (key lbo)
- [x] 1 B what a leveraged buyout is (buying a rental house)
- [ ] 2 B walking through an LBO model
- [ ] 3 B what makes a good buyout target
- [ ] 4 B the three ways a buyout earns returns
- [ ] 5 B IRR vs. money multiple
- [ ] 6 A a quick paper LBO
- [ ] 7 B sources and uses of funds
- [ ] 8 A kinds of buyout debt
- [ ] 9 B why debt raises returns
- [ ] 10 A how the exit multiple changes IRR
- [ ] 11 A cash sweeps
- [ ] 12 A management rollover
- [ ] 13 A dividend recapitalizations
- [ ] 14 A debt covenants
- [ ] 15 A the most a fund can pay for a target return
- [ ] 16 A add-on acquisitions and multiple arbitrage
- [ ] 17 A PIK interest
- [ ] 18 B why strategic buyers can often outbid funds
