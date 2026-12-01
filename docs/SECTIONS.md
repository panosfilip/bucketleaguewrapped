# Sections

The page has 11 nav anchors and 15 mount points. Each mount point is one module in `src/scripts/sections/` with a matching stylesheet in `src/styles/sections/`. A module's default export is `mount(root)`. Classes are prefixed with the module name (`.race-…`).

"Season" below means the season chosen in the top-bar picker (`season` in `core.js`). Sections marked "all seasons" ignore the picker.

| Anchor | Mount | Scope | What it shows | Motion moment |
|---|---|---|---|---|
| `#replay` | `race` | season | Standings table whose rows are bars. Replays the season: bars grow as games release, covers land on the bars, points and position numbers update. Play/Pause, Restart, date scrubber. Rows keep fixed lanes | The 38-second replay. Auto-starts once if motion is allowed |
| `#replay` | `champions` | all | One row per season: champion, publisher, points, margin over second. Tapping a row selects that season | Margin bars grow |
| `#wrapped` | `wrapped` | all | One card per player: seasons, titles, points, a link to their Wrapped story (`/wrapped/<slug>/`) and to their numbers page (`/players/<slug>/`). Old `#players` links redirect here. Both links open over the page (`src/scripts/overlay.js`): Wrapped in a centred overlay, numbers in a pane on the right | None |
| `#what-if` | `universes` | season | Slopegraph between two table columns: actual order against the order under another rule (no counter picks, draft only, bids only, best 5 games). Plus a table of champions under that rule for every season | Lines swing to their new positions when the rule changes |
| `#dynasty` | `dynasty` | all | Bump chart of finishing rank per season, one line per player. Focus a player to list their publisher names | Lines draw left to right, dots pop |
| `#galaxy` | `galaxy` | all, filterable | Scatter of every scored standard pick: hype factor against critic score, with a trend line. Table of who beats or trails the trend | Dots rise from the hype axis to their critic score |
| `#draft` | `draft` | season | The draft as a grid, rounds by players, coloured by points returned. Detail row for the selected pick. Table of every season's first pick | Cells flip in true pick order |
| `#hall-of-fame` | `hof` | all | The 13 all-time lists as a ranked wall of cover art. Table of appearances on good and bad lists | Covers deal in like cards |
| `#rosters` | `shelves` | season | One Fantasy Critic style roster card per publisher. Above each table, a "shelf" of covers raised or sunk by their points | Covers drop onto the shelf, totals count up |
| `#sabotage` | `sabotage` | all | 7x7 matrix of who counter-picked whom, with net points. "Did it pay?" table | All counter picks replay in time order |
| `#auction` | `auction` | mixed | The bank (season): dollars spent and left per player. Bidding wars (all): contested bids as bar duels. Best and worst buys (all): dollars against points | Bank bars drain; bid bars race out |
| `#sagas` | `sagas` | all | Games picked in three or more seasons, one cell per season showing who held them. "The ones that got away" table | Holder chips pass from season to season |
| `#sagas` | `facts` | all | "Tell me something": one computed fact per press, from a pool of 87 generators (191 facts). No counter | Words reveal in under 600ms |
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

## Shared classes (`src/styles/global.css`)

`.fc-table`, `.table-scroll`, `.panel`, `.panel-head` (`.dark`), `.panel-body` (`.flush`), `.chips` (`.scroll` scrolls sideways on phone only and wraps from 760px), `.chip`, `.btn`, `.badge` (`.cpk`, `.info`, `.gold`, `.tag`), `.total-box`, `.pdot`, `.pname`, `.legend`, `.note`, `.findings` (`.plain`), `.cover`, `.cover-fallback`, `svg.chart`, `.tip`.

## Adding a section

1. Add `<section class="sec" id="…">` with an `<h2>`, a one or two sentence `.lede`, and `<div data-mount="name">` to `src/pages/index.astro`. Add the anchor to the `nav` list there.
2. Register `name: () => import('./sections/name.js')` in `src/scripts/main.js`.
3. Create `src/scripts/sections/name.js` (import its CSS at the top) and `src/styles/sections/name.css`.
4. Follow the hard rules in [../CLAUDE.md](../CLAUDE.md): compute everything, findings through `findings()`, final state at mount, phone first.
5. Check it at 390 and 1440, run the contrast and overflow audits, and fact-check any sentence it generates.

## Things that went wrong once, so check for them

- An IntersectionObserver on a `display: contents` element never fires. Observe a real box inside it.
- A `.chips.scroll` row inside `.panel-body` bleeds past the panel unless its negative margin matches the panel padding.
- Two-column desktop layouts must be checked at 1024 as well as 1440. The Sabotage side table overflowed at 1024 and now sits beside the matrix only from 1280px.
- Direct labels over scatter dots need a dark halo (`paint-order: stroke`) and a collision pass, and fewer labels on phone.
- In Astro, `<title>` must hold a single expression. Text mixed with several `{…}` expressions spilled into the page body.
