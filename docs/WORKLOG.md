# Work log

What was done on this project, the decisions behind it, and what is still open. Written on 2026-12-01, the day the site was built and deployed. Add a dated entry at the bottom when you change something that a later agent would need to know.

## The request

The user (league manager, plays as Zaratoth) had seven Fantasy Critic export files and asked for a landing page that:

- displays all the data, in the look and feel of fantasycritic.games;
- shows stats in ways that surprise the players, not as plain charts;
- avoids AI-looking visualisations (they asked for the `impeccable` skill);
- has animations with a "wow" effect;
- is deployed to GitHub Pages with a proper share image and description.

## Decisions the user made

| Question | Answer |
|---|---|
| Sections | All 12 approved: replay + champions, what if, dynasty, galaxy, draft board, hall of fame, rosters, sabotage, auction house, sagas + facts, log + rules |
| Build mode | All sections at once, then review |
| Audience | The 7 league players, phone first |
| Stack | Astro (chosen over plain static files) |
| Cover art | Yes, load remotely from the image server fantasycritic.games uses |
| Subagents | Yes, Opus, to speed up the build |
| Deploy target | `github.com/panosfilip/bucketleaguewrapped`, GitHub Pages |

## How it was built

1. **Data study.** Read the seven exports, found the findings worth building around (titles decided by counter picks, the Silksong saga, budget hoarding).
2. **Look and feel.** Measured the real fantasycritic.games league page in a browser: colours, fonts, table and card styling, the cover-art URL pattern.
3. **Foundation, by the orchestrator.** Astro shell, `data.mjs`, `global.css`, `core.js`, `main.js`, section stubs.
4. **Sections, by four Opus subagents in parallel**, each owning its own files, briefed with a shared design and data brief:
   - A: `race`, `champions`, `universes`, `dynasty`
   - B: `galaxy`, `draft`, `hof`
   - C: `shelves`, `sabotage`, `auction`
   - D: `sagas`, `facts`, `alltime`, `log`, `rules`
5. **Visual check** of every section on desktop (1440) and phone (390), plus scripted audits for overflow, text contrast and content left hidden.
6. **Fix rounds** from the user's feedback (below), from the fact-check, and from the `impeccable` design review.
7. **Deploy** to GitHub Pages through Actions, verified on the live URL.

## User feedback during the build, and what changed

| The user said | What was done |
|---|---|
| The replay is too fast, make it gentler | Replay 13s → 38s, softer easing, covers fade in without bounce or spin |
| The alternating lines and background colours are nauseating | Replay rows: one flat background, no lines between rows |
| The way rows hide behind each other to change lane is weird; still nauseating | Rows now keep fixed lanes for the whole replay. Only bars, points and position numbers change. The leader's position cell turns gold |
| Check all tables for colour legibility; "horrible contrast" on the What-if lines | Scripted contrast audit of all HTML text; What-if lines drawn in full colour, emphasis by thickness (2px unchanged, 5px changed); grey text on `#333` rows raised to `--muted` |
| The copy is interesting but everything is a paragraph, not eye-catching | Added `findings()`: one sentence per line, first as a gold bar, key number emphasised. Every generated sentence uses it |
| Verify all data and claims | Independent fact-check, four passes (see [DATA.md](DATA.md)) |
| The "All players" chips do not all fit | Chip rows wrap on desktop; they scroll sideways only on phone |
| Stray text at the top left of the page | An Astro `<title>` with mixed text and expressions split and spilled into the body. Fixed by using one template-literal expression |
| I want more facts, not just 35, and do not show the number | Fact pool grown to 87 generators producing 191 facts; the "fact n of N" counter removed |
| The share image is too specific, make it generic | Replaced the standings card with league name, one line, and a decorative bar motif |

## Checks that were run

- **Fact-check:** every generated statement (section findings and all 191 fact cards) recomputed from the raw JSON by a separate agent that did not read the page's code. 33 problems found over four passes, all fixed and re-confirmed.
- **Contrast:** scripted check of all HTML text against its effective background; nothing below 4.5:1. Text drawn inside SVG charts is not covered by the script; it was checked by eye and given a dark halo where it sits over dots.
- **Layout:** no sideways overflow and no element past the content edge at 390, 820, 1024, 1280 and 1440 pixels.
- **Hidden content:** after a full scroll, no content is left at opacity 0 or hidden (one real bug was found this way: Sagas season cells never appeared on desktop because their strip is `display: contents` and the IntersectionObserver never fired).
- **Design detector:** `impeccable detect` on `src` returned no findings.
- **Design review:** the `impeccable` finish reviewer returned "fix" with 8 items. All 8 were applied.
- **Live site:** page and share image return 200, link-preview tags present, all sections mount on desktop and phone.

## What is not done or not verified

- The design reviewer has not re-scored the 8 fixes (no final verdict pass).
- `DESIGN.md` (the design-system record the `impeccable` process ends with) was not written.
- The share card was not tested by pasting the link into a chat app. Only the tags and the image URL were checked.
- Animation feel was judged only through the user's feedback on the replay. The other sections' motion was checked for correct end state, not for how it feels.
- About 10 of 127 cover images had not loaded when the live page was measured. Not checked whether those are games with no cover or slow loads.
- A newer Impeccable skill (v4.12.1) was available; the installed one (v4.8.2) was used.

## Open question: the removed 2022 player

The user remembered an extra player in the first or second year. The exports name only the current seven, but the 2022 draft numbering proves a seventh publisher existed and was later removed:

- 2022 standard picks 7, 8, 21, 22, 35 and 36 are missing: exactly the six picks of draft position 7 in a seven-player snake draft.
- 2022 counter picks run 2 to 13; number 1 (and 14) are missing. The removed player held them.
- Four 2022 counter picks have no victim in the export (Forspoken, Lord of the Rings: Gollum, Digimon Survive, Song of Nunu). They were most likely aimed at the removed player's games.
- The user believes this player counter-picked Elden Ring (Zaratoth's first overall pick, +30.6). The file cannot confirm it: the export marks Elden Ring as not counter-picked.
- Unknown: the player's name, publisher name, other picks, points, and when they were removed.

The page does not mention any of this. The Sabotage section says "4 picks with no known victim are left out of the grid", and 2022 is treated as a six-player season. The user was asked whether to add a note and had not answered when this log was written.

## Log

- 2026-12-01: Built, fact-checked, deployed (commit `0a94aa0`). Handover notes added.
- 2026-12-01: The predicted 2027 draft (`/2027/`, `src/lib/predict2027.mjs`) now runs on each player's DNA. `playerDna()` reads every game a player drafted, held or bid on (lost bids included, counter picks excluded) and measures how far their share of each genre, maker ("house") and game type sits above the league average. Each free game is scored per player: series already picked, genre, house, type, plus hype. Hype counts more in the first 4 rounds, by the ratio of drafted-game hype to bid-game hype in the league's history. Genre and house come from `data/dnaLabels.json`: 480 games labelled by an agent from memory, not Fantasy Critic data, 69 left null, not independently checked. The joke publisher names in `data/slate2027.json` are now tied to one DNA trait each (`trait: "genre:jrpg"`) and fall back to the real name if the trait stops holding. Not done: an independent fact-check of the percentages in the pick reasons; nothing committed.
- 2026-12-01 (later): `predict2027()` now simulates the whole 2027 season. No auto-keeps: a snake draft in the league's real order (active-season standings, leader first; the earlier version had it reversed), 4 standard rounds and 1 counter-pick round as in the 2026 settings, then one bidding night after the draft and one a month (fallback bids, amounts from each player's average winning bid, $100 budget), drops at mid-year at each player's past drop rate, and a guessed critic score per game (hype rank mapped onto the league's past scores, pulled halfway to the series' past average, shifted by the player's own record against hype). Points use the standard formula (`pointsFor`). `/2027/` shows projected standings, scores, a Draft table and a Bids and Drops table. Not fact-checked independently; main-page 2027 section and Wrapped slide 6 not re-screenshotted.
- 2026-12-01 (later still): predicted critic scores now come from a least-squares model fitted at build time on the 344 scored games in the exports (hype rank, series, house, genre, type; R2 about 0.33), then stretched to the league's real score spread (mean 81.0, sd 7.1) so 90+ games and flops appear. Deterministic, no random numbers. The user rejected the earlier flat 80-90 scores.
- 2026-12-01 (evening): `#section` links and nav taps now mount every section above the target before scrolling (`jumpTo()` in `src/scripts/main.js`); before, lazy sections grew after the jump and `#next-year` landed on "Players". The 2027 league page and the per-player Wrapped pages are now linked prominently: a gold bar and a "Your Wrapped" name panel on the first screen, a "2027 league" button in the desktop top bar, the 2027 button moved above the prediction table, and the "Players" section renamed "Wrapped" with one card per player. Link hover colours are set per component because the global `a:hover` turns text gold. Pushed with the earlier 2027/Wrapped work, which is still not independently fact-checked.
- 2026-12-01 (evening, later): Wrapped slide 6 now shows covers for predicted 2027 games. `predict2027()` carries `tok`/`cov` from the exports and from `data/slate2027.json` on each pool game and roster row; `coverUrl()` in `src/pages/wrapped/[player].astro` accepts such an object. 4 slate games have no cover reference and keep the name tile.
- 2026-12-01 (evening, last): The "Players" section is now two sections. `#wrapped` (`sections/wrapped.js`): one card per player with "Open Wrapped" and "All numbers" (`/players/<slug>/`, previously linked only from inside a Wrapped story). `#records` (`sections/records.js`), placed before Log & rules: the record findings and table. `main.js` maps the old `#players` hash to `#wrapped` (`RENAMED`), and the Wrapped and player pages link back to `#wrapped`.
- 2026-12-01 (evening, overlay): On the main page, links to `/wrapped/<slug>/` open the story in a centred overlay and links to `/players/<slug>/` open a pane on the right (`src/scripts/overlay.js`, one `<dialog closedby="any">` with an iframe, styles in `global.css` under "overlay"). The framed pages load `public/in-pane.js` when `?pane=1`: hides their link back, keeps `?pane=1` on player switches, sends other links to `_top`, and posts `overlay-close` on Esc or "Back to the league". Modified clicks and no-JS keep plain page links. The Wrapped and player pages still work on their own.
