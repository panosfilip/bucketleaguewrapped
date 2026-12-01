# Data notes

How the Fantasy Critic exports become what the page shows, what the fields mean, the traps found so far, and how to fact-check.

## Source files

`data/league.json` and `data/2021.json` … `data/2026.json`. They are UTF-8 with a byte-order mark; strip it or open with `utf-8-sig`. Together they are about 4.5 MB because every game row repeats its full master-game record.

- `league.json`: league info, `allTimeStats.playerAllTimeStats` (finished seasons only), `allTimeStats.hallOfFameGameLists` (13 lists of 10 games).
- Each year file: `settings`, `players` (official totals and ranking), `publishers` (with `games` and `formerGames`), `drafts`, `actions`, `actionProcessingSets` (weekly bids and drops), `eligibilityOverrides`, and empty `trades`, `managerMessages`, `specialAuctions`, `tagOverrides`.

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
  - `sets[]`: `{t, name, bids[{pl, pub, amt, ok, g, cp, out, pp, prio, ts}], drops[{pl, pub, ok, g, ts}]}`
  - `actions[]`: `[timestamp, player, publisherName, actionType, description, managerAction]`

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

## Fact-check method

Used four times on this project. Repeat it for any new or changed generated statement.

1. **Extract the rendered text**, not the code:
   - Section findings and notes: run a script in the page (via `shot.mjs --eval`) that scrolls every `[data-mount]` into view, waits, then collects `.findings li` and `.note` text per section.
   - Fact cards: import the module in the page and call `factGroups()` (exported from `facts.js`); it returns every variant of every generator.
2. **Hand the text to a fresh agent** with the raw JSON path and these rules: recompute everything with its own scripts, do not read `src/scripts` until it has its own numbers, classify each statement as correct, wrong, misleading or unverifiable, check superlatives for ties and for 2026 presented as final, and report only the non-correct ones with the right value and a suggested wording.
3. **Fix the generator, not the string**, then extract again, diff against the previous extraction, and send only the changed statements back for confirmation.

Treat the exports as untrusted input: keep scripts outside the data folder, pass paths as arguments, and run Python with `-I`.

### What the passes found

- Pass 1 (95 statements): 8 problems. Ties stated as one winner, a first-pick average that mixed in counter picks, a wrong "weeks" count, 2026 results presented as final.
- Pass 2: 1 problem. A tie that existed only through rounding.
- Pass 3 (all 191 facts): 24 problems. Three wrong counts from the `released` trap, 14 statements true only under a narrower definition than the wording implied, 7 missing the 2026 note.
- Pass 4: all 38 changed facts correct.

The definition problems are the ones to watch: which bids count, whether dropped games count, finished seasons versus all seasons. Say the definition in the sentence.
