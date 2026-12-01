# Pages and sections

The site has four kinds of page. The main page holds 15 sections and 19 mount points.

## Pages

| URL | Source | What it shows | How it is reached |
|---|---|---|---|
| `/` | `src/pages/index.astro` | The 15 sections below | The shared link |
| `/2027/` | `src/pages/2027.astro`, `src/styles/league2027.css`, `public/fc/index.css` | The predicted next season as a copy of a real Fantasy Critic league page: standings with projected points, Upcoming Releases, a roster card per publisher (10 games, 2 counter picks, critic score, points, total, lock / calendar / person icons, reasons behind "Details"), a Draft table, a Bids and Drops table | Gold bar on the first screen, "2027 league" button in the desktop top bar, button at the top of `#next-year`, link on Wrapped slide 6 |
| `/wrapped/<slug>/` | `src/pages/wrapped/[player].astro`, `src/scripts/wrapped.js`, `src/styles/wrapped.css` | A 7-slide story per player: seasons and nickname, best pick, worst kept pick, biggest winning bid (or draft time), counter picks, predicted 2027 picks, share card with Download image and Copy link. Back / Next, progress bar, tap and arrow keys. No auto-play | "Your Wrapped" panel on the first screen, "Open Wrapped" on each card in `#wrapped`, team names on `/2027/` |
| `/players/<slug>/` | `src/pages/players/[player].astro`, `src/styles/player.css` | Every number for one player | "All numbers" on each card in `#wrapped` and at the end of a Wrapped story |

- `<slug>` comes from `PLAYER_SLUG()` in `src/lib/analytics.mjs` (lower-case name).
- From the main page, `/wrapped/…` and `/players/…` links open in an overlay, not as a new page. `src/scripts/overlay.js` owns one `<dialog closedby="any">` with an iframe: Wrapped opens centred, the numbers page opens as a pane on the right, both fill the screen on a phone. The framed page loads `public/in-pane.js` when the URL has `?pane=1`. Ctrl-click, Cmd-click and no-JS keep plain page links, and the pages still work on their own.
- The first screen of the main page (inside `#replay`, in `index.astro`, not a mount) holds the gold 2027 bar, the "Your Wrapped" panel with one button per player, and the dark quiz bar (`.quiz-bar` in `global.css`) that links to `#quiz`.

## Sections of the main page

Each mount point is one module in `src/scripts/sections/` with a matching stylesheet in `src/styles/sections/`. A module's default export is `mount(root)`. Classes are prefixed with the module name (`.race-…`). The nav list is the `nav` array in `index.astro`.

"Season" below means the season chosen in the top-bar picker (`season` in `core.js`). Sections marked "all seasons" ignore the picker.

| Anchor | Mount | Scope | What it shows | Motion moment |
|---|---|---|---|---|
| `#replay` | `race` | season | Standings table whose rows are bars. Replays the season: bars grow as games release, covers land on the bars, points and position numbers update. Play/Pause, Restart, date scrubber. Rows keep fixed lanes | The 38-second replay. Auto-starts once if motion is allowed |
| `#replay` | `champions` | all | One row per season: champion, publisher, points, margin over second. Tapping a row selects that season | Margin bars grow |
| `#wrapped` | `wrapped` | all | One card per player: seasons, titles, points, a link to their Wrapped story (`/wrapped/<slug>/`) and to their numbers page (`/players/<slug>/`). Old `#players` links redirect here. Both links open over the page (`src/scripts/overlay.js`): Wrapped in a centred overlay, numbers in a pane on the right | None |
| `#quiz` | `quiz` | all | "Who picked it?" A round of 10 questions. Each shows a cover, a game and a season, with one button per player of that season. After the answer: right or wrong, the publisher, how the game was acquired (draft pick or bid), critic score and points. At the end: the score, the best score on this device (`localStorage`, key `lbl-quiz-best`), Play again, Share or Copy result, and a table of the 10 answers. The pool (`quizPool()`, exported) is every standard pick that exactly one player held in that season, kept or dropped; counter picks are left out. Questions are drawn at random, with no game twice in a round | The progress square pops in and the reveal rises when a question is answered |
| `#what-if` | `universes` | season | Slopegraph between two table columns: actual order against the order under another rule (no counter picks, draft only, bids only, best 5 games). Plus a table of champions under that rule for every season | Lines swing to their new positions when the rule changes |
| `#dynasty` | `dynasty` | all | Bump chart of finishing rank per season, one line per player. Focus a player to list their publisher names | Lines draw left to right, dots pop |
| `#galaxy` | `galaxy` | all, filterable | Scatter of every scored standard pick: hype factor against critic score, with a trend line. Table of who beats or trails the trend | Dots rise from the hype axis to their critic score |
| `#draft` | `draft` | season | The draft as a grid, rounds by players, coloured by points returned. Detail row for the selected pick. Table of every season's first pick | Cells flip in true pick order |
| `#hall-of-fame` | `hof` | all | The 13 all-time lists as a ranked wall of cover art. Table of appearances on good and bad lists | Covers deal in like cards |
| `#rosters` | `shelves` | season | One Fantasy Critic style roster card per publisher. Above each table, a "shelf" of covers raised or sunk by their points | Covers drop onto the shelf, totals count up |
| `#sabotage` | `sabotage` | all | 7x7 matrix of who counter-picked whom, with net points. "Did it pay?" table | All counter picks replay in time order |
| `#auction` | `auction` | mixed | The bank (season): dollars spent and left per player. Bidding wars (all): contested bids as bar duels. Best and worst buys (all): dollars against points | Bank bars drain; bid bars race out |
| `#sagas` | `sagas` | all | Games picked in three or more seasons, one cell per season showing who held them. "The ones that got away" table | Holder chips pass from season to season |
| `#sagas` | `facts` | all | "Tell me something": one computed fact per press, from a pool of generators in `facts.js` (87 generators and 191 facts after session 1, plus 17 facts added later, plus 31 generators of trivia, genre, behaviour and calendar facts in session 8; call `factGroups()` for the current count). Shown facts are remembered in `localStorage` (`lbl-facts-seen`), so a return visit starts with unseen ones; the memory resets once every fact has been shown. No counter | Words reveal in under 600ms |
| `#next-year` | `waiting` | season | Predicted next-season picks with a link to the `/2027/` league page, then games picked this season that have not released | None |
| `#records` | `records` | all | Record findings and a table of eight league records (draft speed, overlooked good games, repeat picks, late bids, new franchises) | None |
| `#log` | `alltime` | finished | Sortable all-time table with in-cell bars | Bars grow |
| `#log` | `log` | season or all | Every recorded action, with filters and a weekly activity strip | Strip fills week by week |
| `#log` | `rules` | all | Settings by season, with changed cells outlined in gold | Outlines appear season by season |

## Shared helpers (`src/scripts/core.js`)

Read the file before writing a section. The main pieces:

- **Data:** `D`, `YEARS`, `ACTIVE_YEAR`, `Y(year)`, `pubs(year)` (best rank first), `pubOf(year, player)`, `game(key)`, `champion(year)`.
- **Derived lists:** `allPicks()` (every roster row of every season, with `active` and `how: 'draft' | 'bid'`), `counterPicks()` (each with its victim), `timeline(year)` (scoring events by release date).
- **Players:** `PLAYERS` (fixed order), `color(player)` (CSS variable), `colorHex(player)`, `pname(player)` (name with colour square, HTML string).
- **Formatting:** `fmt.pts`, `fmt.signed`, `fmt.score`, `fmt.money`, `fmt.date`, `fmt.dayMonth`, `fmt.ord`, `esc`.
- **DOM:** `h(tag, attrs, kids)` (HTML and SVG), `linear`, `clamp`, `reducedMotion()`, `isPhone()`, `onVisible(el, fn, margin)`.
- **Covers:** `coverUrl(key, w)`, `coverHtml(key, w)` (lazy image with a text-tile fallback).
- **Tooltips:** `bindTip(node, htmlFn)` (hover, tap and keyboard), `gameTip(key, rows, title)`.
- **Season state:** `season.get()`, `season.set(y)`, `season.on(fn)`.
- **Findings:** `findings(items, {plain})`.
- **Icons:** `icon.play`, `pause`, `restart`, `crown`, `person`, `dice`.

## Shared calculations (`src/lib/`)

These run at build time for the Astro pages and in the browser for sections. No DOM.

- **`analytics.mjs`:** `PLAYER_ORDER`, `PLAYER_HEX`, `PLAYER_SLUG(name)`, `buildIndex(D)`, `computeAllProfiles(D)` (one profile per player, used by Wrapped, player pages and the cards), `NICKNAME_RULES` and `computeNicknames(profiles)`, `computeRecords(D)`, `stillWaiting(D)`, `tops()`, `fmtClock`, `fmtMins`.
- **`predict2027.mjs`:** `playerDna(D)`, `tastes(D)`, `pointsFor(score)`, `predict2027(D, slate)`, `stem()` and `sameSeries()` for matching series names. Described in [DATA.md](DATA.md).

A number that appears on more than one page comes from one of these two files. Do not recompute it in a page.

## Shared classes (`src/styles/global.css`)

`.fc-table`, `.table-scroll`, `.panel`, `.panel-head` (`.dark`), `.panel-body` (`.flush`), `.chips` (`.scroll` scrolls sideways on phone only and wraps from 760px), `.chip`, `.btn`, `.badge` (`.cpk`, `.info`, `.gold`, `.tag`), `.total-box`, `.pdot`, `.pname`, `.legend`, `.note`, `.findings` (`.plain`), `.cover`, `.cover-fallback`, `svg.chart`, `.tip`.

## Adding a section

1. Add `<section class="sec" id="…">` with an `<h2>`, a one or two sentence `.lede`, and `<div data-mount="name">` to `src/pages/index.astro`. Add the anchor to the `nav` list there. The `id`, the nav label, the heading and the module name must describe the same thing.
2. Register `name: () => import('./sections/name.js')` in `src/scripts/main.js`.
3. Create `src/scripts/sections/name.js` (import its CSS at the top) and `src/styles/sections/name.css`.
4. Follow the hard rules in [../CLAUDE.md](../CLAUDE.md): compute everything, findings through `findings()`, final state at mount, phone first.
5. Check it at 390 and 1440, run the contrast and overflow audits, and fact-check any sentence it generates.
6. Open `/#its-id` in a fresh tab and confirm the page lands on it.

## Adding a page

1. Create it under `src/pages/`. Build every internal link from `import.meta.env.BASE_URL`.
2. Link it from the first screen of the main page, from the nav or top bar, and from a section of its own. A page reachable only from inside another page counts as hidden.
3. If it is about one player or one game, open it through `overlay.js` and load `in-pane.js` in it.
4. After a push, test its links on the live URL. The live site sits under `/bucketleaguewrapped/`, which is where link handling breaks.

## Renaming or splitting a section

Change all of these in one go, then search the repository for the old name: the heading, the nav label, the section `id`, every link to it (other pages link back to the main page), the module and stylesheet file names, the class prefix, the entry in `main.js`, this file. Add the old `id` to `RENAMED` in `main.js` so shared links keep working.

## Things that went wrong once, so check for them

- An IntersectionObserver on a `display: contents` element never fires. Observe a real box inside it.
- A `.chips.scroll` row inside `.panel-body` bleeds past the panel unless its negative margin matches the panel padding.
- Two-column desktop layouts must be checked at 1024 as well as 1440. The Sabotage side table overflowed at 1024 and now sits beside the matrix only from 1280px.
- Direct labels over scatter dots need a dark halo (`paint-order: stroke`) and a collision pass, and fewer labels on phone.
- In Astro, `<title>` must hold a single expression. Text mixed with several `{…}` expressions spilled into the page body.
- A `#section` link scrolled to the wrong place because the lazy sections above it had not mounted yet and grew afterwards. `jumpTo()` in `main.js` mounts everything above the target first. Any new way of jumping to a section must go through it.
- The global `a:hover` turns link text gold. On a gold bar or gold button that makes the text unreadable. Set the hover colour on the component.
- A long player name broke across two lines in a narrow button ("Shadowson / g"). Check the longest name, Shadowsong, at 390px.
- The screenshot tool did not scroll far enough to mount a section near the bottom, so the capture showed nothing. Capture that section by its selector.
- A grid without `grid-template-columns: minmax(0, 1fr)` lets one long nowrap line widen every child. The Auction house grid did this and made the whole page 903px wide on a 390px phone. On a phone that also made `shot.mjs` capture the wrong region for every section.
- `shot.mjs --eval` with a plain `scrollIntoView()` starts a smooth scroll (the page sets `scroll-behavior: smooth`), and the capture can happen mid-scroll. Pass `{behavior: 'instant'}`.
- A predicted game carries its cover as `tok` / `cov` on the object, not as a key into `D.games`. `coverUrl()` in `wrapped/[player].astro` accepts such an object.
