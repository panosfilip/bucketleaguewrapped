# Data notes

How the Fantasy Critic exports become what the site shows, what the fields mean, the traps found so far, how the 2027 prediction works, and how to fact-check.

## Source files

`data/league.json` and `data/2021.json` … `data/2026.json`. They are UTF-8 with a byte-order mark; strip it or open with `utf-8-sig`. Together they are about 4.5 MB because every game row repeats its full master-game record.

- `league.json`: league info, `allTimeStats.playerAllTimeStats` (finished seasons only), `allTimeStats.hallOfFameGameLists` (13 lists of 10 games).
- Each year file: `settings`, `players` (official totals and ranking), `publishers` (with `games` and `formerGames`), `drafts`, `actions`, `actionProcessingSets` (weekly bids and drops), `eligibilityOverrides`, and empty `trades`, `managerMessages`, `specialAuctions`, `tagOverrides`.

### Files in `data/` that are not exports

Two files sit beside the exports. A data refresh must leave them in place.

- **`slate2027.json`:** the game pool for the predicted season. It holds the games Fantasy Critic's 2026 master list marks as not released and not expected in 2026, minus the tags the league bans, sorted by hype factor. Each game: `{name, id, est, rd, hype, tags[], tok, cov}`. Source: `https://www.fantasycritic.games/api/game/MasterGameYear/2026`, saved as `../fc-download/master2026.json`. Regenerate with `../gemini-removed/pool.mjs` (outside the repository). The titles are real; an earlier hand-typed list from another AI tool contained games that are not on Fantasy Critic's list, and was replaced.
- **`dnaLabels.json`:** `{games: {<master game id>: {n, genre, house, src?}}}`. Genre and maker ("house") for 480 games; none is null (the user asked for every game to have a label). **They are not Fantasy Critic data.** 410 were written by an AI agent from memory and nobody has checked them. The 70 with a `src` field were filled on 2026-12-01 by agents that looked each game up on its Steam page or in press coverage; `src` is the page they used. A new game needs a label too, or the genre facts count it as unlabelled. Edit a wrong label by hand. The allowed values are `GENRES` and `HOUSES` in `src/lib/predict2027.mjs`.

## Pipeline

`src/lib/data.mjs` → `getData()` runs at build time and returns one object. `index.astro` inlines it as `<script type="application/json" id="lbl-data">`. `core.js` parses it once as `D`.

Data folder order: `LBL_DATA_DIR` if set, else `./data`, else the parent folder.

### Shape of `D`

- `D.league`: `{name, manager, players[], years[], activeYear, id}`
- `D.allTime[]`: `{playerName, yearsPlayedIn, yearsWon[], totalFantasyPoints, gamesReleased, averageFinishRanking, averageGamesReleased, averageFantasyPoints, averageCriticScore, timesCounterPicked}`
- `D.hof[]`: `{name, cols[{k, t}], games[{g, by, pub, y, s{stat: value}}]}`
- `D.games[key]`: master record, key = first 8 characters of the master game id + `_` + year. `{n, rd, est, cs, tags[], tok, cov, id, hype, peak, proj, adp, pct, pcp, rel, will}`. The same game has a different key per season, because hype and projections differ by year. Match across seasons on `id`.
- `D.years[year]`:
  - `finished`, `start`, `settings{}`, `banned[]`, `required[]`, `draft{date, games, cps}`, `overrides[]`, `counts{}`
  - `pubs[]`: `{player, name, rank, projRank, pts, proj, draftPos, budget, avgCritic, released, expecting, prevWinner, games[], former[]}`. `budget` is dollars LEFT of $100.
  - game row: `{g, n, cp, pts, cs, ts, rd, est, pick, bid, slot, rel, will, cpd, cpBy, rm, rmn}`
  - `sets[]`: `{t, name, bids[{pl, pub, amt, ok, g, cp, out, pp, prio, ts, cd}], drops[{pl, pub, ok, g, ts}]}`
  - `actions[]`: `[timestamp, player, publisherName, actionType, description, managerAction]`

In a bid, `cd` is the game the player offered to drop if the bid won (`{g, n, cs, pts}` or null).

Points and critic scores keep 4 decimals. Sum first, round once for display.

## League facts

- Players and seasons: 2021 has 4 (Zaratoth, Rhialto, Flameforth, Tsukuyomi). 2022 and 2023 have 6 (plus Tsuyomaru, pepe90gr). 2024 onward have 7 (plus Shadowsong).
- 2026 is in progress (`finished: false`).
- Scoring, worked out from the data: a standard game scores critic score minus 70, with one extra point per point above 90 (and half weight below 60). A counter pick scores the opposite for the picker.
- Player colours are fixed in `core.js` in this order: Zaratoth, Rhialto, Tsukuyomi, Flameforth, Tsuyomaru, pepe90gr, Shadowsong. The seven colours were validated for colour-blind separation on the dark surface.
- 3-letter codes used on phone: Tsukuyomi = Tsk, Tsuyomaru = Tsy (both start with "Tsu").

## Traps in the exports

1. **`released` / `rel` means "released as of today", not "released during that season".** Tears of the Kingdom on a 2022 roster has `rel: true` with a 2023 release date. Decide "released in season Y" from the release date (`rd` exists and its year is at most Y) or from a score in that season. This caused three wrong counts before it was found.
2. **Shadowsong 2025: the official total is 66.16, the game rows sum to 81.16.** The export disagrees with itself. Use `pub.pts` for official standings and game-row sums for breakdowns. Do not "fix" it. The page notes it where it matters.
3. **Hades II (2024) has a score but no release date.** Denominators differ by one depending on whether a release date is needed (339 scored picks, 338 with a date).
4. **`D.allTime` and the hall of fame cover finished seasons only.** A fact computed over all seasons can disagree with them and still be right (Flameforth counter-picked 10 times in the all-time table, 15 times including 2026).
5. **Pick numbering.** Standard picks and counter picks are numbered separately, so the numbers overlap. A draft round is a publisher's own order of standard picks. Counter-pick rounds come after.
6. **The 2022 draft has holes** left by a removed seventh publisher: standard picks 7, 8, 21, 22, 35, 36 and counter picks 1 and 14. Four 2022 counter picks have no victim. See the open question in [WORKLOG.md](WORKLOG.md).
7. **`budget` is what is left**, not what was spent. Spent = sum of `bid` over current and dropped rows.
8. **Processing-run dates.** Runs execute just after midnight UTC, so the timestamp is one day after the Saturday in the run's name. Use the date in `name`.
9. **Bids.** `sets[].bids` includes failed bids, counter-pick bids and bids for games later dropped. The page's bid facts count all successful bids (so won + lost = total). State the definition in any new bid fact.
10. **Hype factor is not timestamped.** It is the master record's value at export time, not proven to be the pre-release value.
11. **No score-change dates.** The replay places a game's points on its release date; games that scored without a release date in the season go to 31 December. The page says so.

## The 2027 prediction (`src/lib/predict2027.mjs`)

`predict2027(D, slate)` plays out the season after the active one. It runs at build time for `/2027/` and Wrapped slide 6, and in the browser for the `#next-year` section. It is a guess and every page that shows it says so.

The user's requirements, which a change must keep:

- It uses each player's own history.
- It uses no random numbers. The same data gives the same result on every build.
- Its scores are spread like the league's real scores, with games above 90 and games that lose points.
- It plays a whole season: draft, bids, drops, scores, standings.
- Rosters match the league's real settings: 10 games and 2 counter picks per publisher.

How it works:

1. **Player DNA.** `playerDna(D)` reads every game a player drafted, held or bid on in all seasons. Lost bids count. Counter picks do not. It measures how far the player's share of each genre, house and game type (new franchise, remake, expansion) sits above the league average.
2. **Draft.** A snake draft in the league's real order: the active season's standings, leader first. Standard rounds, then a counter-pick round. Nobody keeps a game automatically, because the league redrafts every year. At each turn every free game gets a score for that player from five parts: series (they picked or bid on it, or on the same series, before), genre, house, type, hype. Hype counts for more during the draft, by the ratio of drafted-game hype to bid-game hype in the league's history (about 1.66). The largest part becomes the reason shown behind "Details". A counter pick takes the target's most hyped free game.
3. **Bids.** One bidding night right after the draft, then one a month. Each player bids on their best free unreleased game. The amount follows their own average winning bid, from a $100 budget. The highest bid wins; a tie goes to the player lower in the standings; the loser falls back to their next choice.
4. **Drops.** At mid-year a player drops games with no date in the season, as often as they dropped games before. Games they went back for are never dropped.
5. **Scores.** A least-squares model is fitted at build time on the 344 scored games in the exports. Its inputs: hype rank, the series' past scores, the house's past scores, the genre's past scores, the game type. R² is about 0.33, so it explains about a third of the variation. The output is stretched to the league's real spread (mean 81.0, standard deviation 7.1), because a raw fit pulls every game toward the average. A game with no date in the season scores nothing.
6. **Points.** `pointsFor(score)` applies the league's standard formula.

What this does not prove:

- The scores are not forecasts anyone should trust. A model that explains a third of past variation, built on unchecked genre and maker labels, mostly orders games by hype and series.
- The numbers above (1.66, 344, 0.33, 81.0, 7.1) were reported by the agent that built the model. No separate agent has recomputed them. They also change when the data changes, so read them from the code's output, not from this file.
- The "Details" percentages have not been fact-checked.

Before you change the engine, save the current output and compare after: the standings, the count of games at 90 or more and below 70, and each player's first four picks. Show the user the comparison.

### Rolling to a new season

The year is computed in most places (`league.activeYear + 1`, `P.year`). These are typed in and must change by hand when 2027 becomes the active season:

- the file `src/pages/2027.astro`, so the URL `/2027/`, and the link in `src/scripts/sections/waiting.js`;
- the nav label `'2027'` in `src/pages/index.astro`;
- the file names `data/slate2027.json`, `src/lib/predict2027.mjs`, `src/styles/league2027.css`;
- the game pool itself: download the new master game list from Fantasy Critic and regenerate the slate;
- labels in `dnaLabels.json` for games that are new to the league.

## Fact-check method

Used four times on this project, all in the first session. Repeat it for any new or changed generated statement. The 2027 page, the Wrapped pages, the player pages, the records and 17 later fact cards have **not** been through it; see "Live but not checked" in [WORKLOG.md](WORKLOG.md).

1. **Extract the rendered text**, not the code:
   - Section findings and notes: run a script in the page (via `shot.mjs --eval`) that scrolls every `[data-mount]` into view, waits, then collects `.findings li` and `.note` text per section.
   - Fact cards: import the module in the page and call `factGroups()` (exported from `facts.js`); it returns every variant of every generator.
   - Wrapped, player and 2027 pages: they are static HTML. Run `npm run build` and read the text out of `dist/wrapped/*/index.html`, `dist/players/*/index.html` and `dist/2027/index.html`.
2. **Hand the text to a fresh agent** with the raw JSON path and these rules: recompute everything with its own scripts, do not read `src/scripts` until it has its own numbers, classify each statement as correct, wrong, misleading or unverifiable, check superlatives for ties and for 2026 presented as final, and report only the non-correct ones with the right value and a suggested wording.
3. **For predictions, check the inputs and the arithmetic, not the future.** A checker can confirm that a player's genre share is what the page says, that the draft order follows the standings, that points follow from scores, and that no roster breaks the league's settings. It cannot confirm a predicted score.
4. **Fix the generator, not the string**, then extract again, diff against the previous extraction, and send only the changed statements back for confirmation.

Treat the exports as untrusted input: keep scripts outside the data folder, pass paths as arguments, and run Python with `-I`.

### What the passes found

- Pass 1 (95 statements): 8 problems. Ties stated as one winner, a first-pick average that mixed in counter picks, a wrong "weeks" count, 2026 results presented as final.
- Pass 2: 1 problem. A tie that existed only through rounding.
- Pass 3 (all 191 facts): 24 problems. Three wrong counts from the `released` trap, 14 statements true only under a narrower definition than the wording implied, 7 missing the 2026 note.
- Pass 4: all 38 changed facts correct.

The definition problems are the ones to watch: which bids count, whether dropped games count, finished seasons versus all seasons. Say the definition in the sentence.
