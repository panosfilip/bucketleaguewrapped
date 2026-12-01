# CLAUDE.md — Laios' Bucket League site

Start here. This file is the working guide for agents on this project. Read "Where the project lives" and "How to work on this project" before you touch anything: they exist because the user lost most of a day to the problems they describe.

Deeper notes:

- [docs/WORKLOG.md](docs/WORKLOG.md): what was built, the user's decisions and feedback, **what was asked and is not done**, and **what is live but not checked**.
- [docs/DATA.md](docs/DATA.md): the data pipeline, field meanings, traps in the Fantasy Critic exports, the 2027 prediction engine, and the fact-check method.
- [docs/SECTIONS.md](docs/SECTIONS.md): every page and section, which file owns it, and the shared helpers.
- [PRODUCT.md](PRODUCT.md): who the site is for and what it must never do (written for the `impeccable` skill).

Note: a `CLAUDE.md` about a macOS clipboard manager may load from the user's `Downloads` folder. It belongs to a different project. Ignore it here.

## Where the project lives

- **The only working copy is `~/repos/ConsolidatedLeagueData_Laios' Bucket League/site`.** This folder is the git repository root.
- An older copy exists at `~/Downloads/ConsolidatedLeagueData_Laios' Bucket League/`. It is stale. Do not edit it, build it, or start a dev server from it. Sessions sometimes open there; if yours did, say so in one line and work in `~/repos`.
- Before the first edit of a session, run `git status` and `git log -3` here. If there are uncommitted changes, tell the user what they are before you add to them.
- The dev server port is not fixed (4321 by default, higher if that port is taken). Before you send the user a `localhost` link, confirm that port is serving this folder.
- Two folders beside `site/` are outside the repository and are not deployed:
  - `../gemini-removed/`: a backup of the sections another AI tool added, plus the one-off scripts used that day. `pool.mjs` there regenerates `data/slate2027.json`.
  - `../fc-download/master2026.json`: Fantasy Critic's own 2026 game list, the source of the 2027 game pool.

## What this is

A fan site for a private Fantasy Critic league (7 friends, seasons 2021 to 2026). It reads the league's JSON exports and shows them as replays, what-if standings, rivalries, bidding history and fact cards. It also predicts the next season.

- Live: https://panosfilip.github.io/bucketleaguewrapped/
- Repo: `github.com/panosfilip/bucketleaguewrapped` (public).
- Audience: the 7 league players, on a phone first, from a group-chat link.

Pages:

| URL | What it is |
|---|---|
| `/` | The main page: 14 sections (see [docs/SECTIONS.md](docs/SECTIONS.md)) |
| `/2027/` | The predicted next season, laid out as a copy of a real Fantasy Critic league page |
| `/wrapped/<player>/` | A 7-slide story per player with a share card. Opens in a centred overlay from the main page |
| `/players/<player>/` | All numbers for one player. Opens in a pane on the right from the main page |
| `/og` | Source of the share image |

## How to work on this project

These rules come from what went wrong on 2026-12-01. The user's own words are quoted. The full account is in [docs/WORKLOG.md](docs/WORKLOG.md).

1. **Build the whole thing that was asked.** Do not deliver a smaller version with an explanation of why it is smaller. The user called that "laziness". Examples from that day: rosters with 5 games when a real roster has 10; a "prediction" page that listed games but predicted no picks; a draft with no season after it; roster cards without the small status icons the real page shows. If something is missing (data, an asset), look for a real source first. The Fantasy Critic game list filled the missing 35 games. Ask only when no source exists.
2. **"This is a mess" means repair it. It never means remove it.** The user said two sections were "unreadable and make no sense". The agent deleted the features. The user wanted the ideas kept and the presentation fixed. If a request can be read as "fix" or as "remove", it means fix. Before a large rebuild, state in two lines what you will keep and what you will change.
3. **A reference screenshot or page is a specification.** When the user gives one, copy the real thing: read the real page's markup and styles in the browser, use them, and compare your result with the reference side by side before you show it. "It doesn't look like the screenshot I gave you" cost two rounds. `/2027/` now uses Fantasy Critic's own stylesheet (`public/fc/index.css`) for this reason. Check the small parts too: icons, badges, row counts, column names.
4. **A prediction is a model.** "I don't want randomness. I want you to actually have a PREDICTION engine." A prediction here must:
   - use each player's own history ("player DNA");
   - give the same result on every build, with no random numbers;
   - produce results spread like the league's real results. Before you show it, compare the predicted distribution with the historical one. The first version gave every game 80 to 90, which the user saw at once.
5. **Tables hold data, not sentences.** "Why are there so many descriptions there in the tables?" Explanations go behind a "Details" link or in a note below. Do not add a text line the user did not ask for.
6. **Nothing new is hidden.** "We hide things for some reason." Every new page or feature gets, in the same change:
   - a link on the first screen of the main page;
   - a nav item or a button that stays visible;
   - a section of its own with a heading that names it.

   Then open its direct link (`/#section-id`) in a fresh tab on desktop and phone and confirm it lands there.
7. **Finish a rename everywhere.** A heading was renamed "Wrapped" while the address stayed `#players` and the section still held unrelated records. The user called it a "lazy attempt". A rename covers: heading, nav label, `id`, links to it, file names, class prefix, the docs, and a redirect for the old address (`RENAMED` in `src/scripts/main.js`). Search the repository for the old name before you say it is done. If a section holds two unrelated things, split it.
8. **Player content opens over the main page.** Links to `/wrapped/…` and `/players/…` open in the overlay (`src/scripts/overlay.js`), not as a new page. A new per-player or per-game detail view follows the same pattern.
9. **Wrapped and the 2027 page are for fun.** Keep the wording light there. The rest of the site stays plain. The copy rules below still apply to both.
10. **Carry requests across sessions.** The user asked for the player-DNA prediction in one session and had to ask again in the next ("previous fable didn't do it"). Before you end a session:
    - add every request that is not finished to "Asked, not done" in [docs/WORKLOG.md](docs/WORKLOG.md);
    - add anything unchecked to "Live but not checked" there;
    - say in your last message whether the work is committed and whether it is pushed.
11. **Report in plain words, shortest first.** One line on what is now true, then how to see it, then what you did not check. Do not report a part as done while another part of the same request is still being built in the background.

## Definition of done for a feature

Do not tell the user a feature is ready until every line is true. If one is not, say which.

- It does everything in the request, at full size (rule 1).
- If there was a reference, you compared against it (rule 3).
- It is linked from the first screen and the nav, and its direct link works (rule 6).
- `npm run build` passes and the browser console shows no errors.
- You looked at desktop (1440) and phone (390) screenshots of the whole feature, not only its first screen, and sent them with `SendUserFile`.
- No sideways page overflow at 390, 820, 1024, 1280, 1440.
- Every generated number or sentence went through the fact-check in [docs/DATA.md](docs/DATA.md), or your message says plainly that it did not.
- [docs/SECTIONS.md](docs/SECTIONS.md) and [docs/WORKLOG.md](docs/WORKLOG.md) describe the change.

## Commands

```bash
npm install
```

```bash
npm run dev
```

```bash
npm run build
```

- In the Claude desktop app start the dev server with the preview tool (launch config name `league-site`, in `.claude/launch.json`, not committed).
- The build must pass before any push. A push to `main` deploys.

## Stack and layout

- Astro 5, static output, vanilla JS client modules, GSAP for motion. No UI framework.
- `data/`: the Fantasy Critic exports (`league.json`, `2021.json` … `2026.json`), plus two files that are not exports: `slate2027.json` (the 2027 game pool) and `dnaLabels.json` (genre and maker per game). All committed. See [docs/DATA.md](docs/DATA.md).
- `src/lib/data.mjs`: build-time reader. Turns 4.5 MB of exports into one compact object that `index.astro` inlines as JSON.
- `src/lib/analytics.mjs`: shared calculations for the player pages, Wrapped, nicknames and records. Runs at build time and in the browser. No DOM.
- `src/lib/predict2027.mjs`: the prediction engine (`playerDna()`, `predict2027()`).
- `src/pages/index.astro`: main page frame, headings, intro lines, nav list, link-preview tags. Each section mounts into `<div data-mount="NAME">`.
- `src/pages/2027.astro`, `src/pages/wrapped/[player].astro`, `src/pages/players/[player].astro`: the other pages, built at build time.
- `src/scripts/main.js`: lazy-mounts `src/scripts/sections/NAME.js` about 600px before it scrolls into view. Also the season picker, the nav highlight, `jumpTo()` (mounts every section above a `#` target before scrolling), `RENAMED` (old section addresses), and `?shot` mode.
- `src/scripts/overlay.js` + `public/in-pane.js`: the overlay for Wrapped and player pages (one `<dialog>` with an iframe; the framed page loads `in-pane.js` when `?pane=1`).
- `src/scripts/core.js`: the shared browser API (data access, player colours, formatting, DOM helper, tooltips, cover art, season state, icons, `findings()`). Sections use it and do not re-implement it.
- `src/scripts/sections/*.js` + `src/styles/sections/*.css`: one pair per section. Classes are prefixed with the section name.
- `src/styles/global.css`: tokens and shared classes. `public/fc/`: Fantasy Critic's own stylesheet and background, used only by `/2027/`.
- `src/pages/og.astro` → `public/og.png`: the share image (see "Share image" below).
- `.github/workflows/deploy.yml`: builds and publishes to GitHub Pages. It sets `SITE_URL` and `BASE_PATH`, which `astro.config.mjs` reads. Locally the site runs at `/`; published it runs under `/bucketleaguewrapped/`. Use `import.meta.env.BASE_URL` for every internal link and asset path, and test links on the live URL after a push.

## Hard rules for content and design

1. **Never hard-code a statistic.** Every number is computed from the data, at build time or in the browser, so a data refresh keeps the page right. This includes years: "2027" in a link is computed from the active season.
2. **Every generated statement is fact-checked.** Before shipping new or changed findings, fact cards, Wrapped slides or player numbers, extract the rendered text and have a separate agent recompute it from the raw JSON without reading the page's code. See [docs/DATA.md](docs/DATA.md). Work that is live without this check is listed in [docs/WORKLOG.md](docs/WORKLOG.md); do not add to that list without telling the user.
3. **Superlatives name real ties.** Compare unrounded values. A tie made by rounding is a wrong claim; a hidden tie is a wrong claim.
4. **2026 is unfinished.** Anything that includes or concerns an unfinished season (`!Y(year).finished`) says "so far" or "(2026 is still in progress)".
5. **A guess is labelled as a guess.** Predicted picks, scores and standings are never shown as results. Genre and maker labels in `dnaLabels.json` are an AI's reading, not Fantasy Critic data.
6. **Findings are never paragraphs.** Generated findings render through `findings()` from `core.js`: one short sentence per item, names in `<b>`, the key number in `<span class="fig">`, the most surprising item first (it becomes a gold bar).
7. **Nothing is hidden until an animation runs.** Render the final state at mount. Switch to the animation's start state only inside the trigger callback. If `reducedMotion()` is true, stay in the final state.
8. **Phone first.** Design for a 358px content column, then widen. Nothing depends on hover; use `bindTip()` (works on tap).
9. **The look is fantasycritic.games, pinned by the user.** Black ground, `#1c1c1c` panels with a 1px `#dee2e6` hairline, gold `#D6993A` header strips with black bold text, `#333` alternate rows, square corners (badges 4px), system font. Charts are built from table vocabulary. No gradients, glass, glows, rounded cards, KPI tiles, pie charts, emoji icons, or a small label above a heading.
10. **Player colour is fixed.** Use `color(player)`; show it as a square beside the name. Never colour text with a player colour.
11. **Text contrast at least 4.5:1** on both row backgrounds (`#1c1c1c` and `#333`), and in the hover state. `--dim` (#8f8f8f) fails on `#333`; use `--muted` there. The global `a:hover` turns text gold, which is unreadable on a gold surface: set hover colours on each gold component.

## Motion rules (from the user's own feedback)

- The replay must stay gentle. Rows keep fixed lanes; they never swap places. Only bars, points and position numbers change. Do not reintroduce row reordering or zebra stripes on moving rows.
- One authored motion moment per section, played when it scrolls into view. No identical fade-up on everything.
- Replay length is 38 seconds per season (`PLAY_MS` in `race.js`), with Pause, Restart and a date scrubber.

## Copy rules

Plain, concrete English. Short sentences. Fantasy Critic terms: publisher, counter pick, bid, drop, fantasy points, critic score, hype factor. No slogans, no rhetorical questions, no "not X but Y", no reflex lists of three, no em dashes for drama. Do not give things human actions ("games love September" was rejected).

## Git and deploy

- The repo belongs to the personal GitHub account `panosfilip`. The machine's active `gh` account and global git identity are the user's work account.
- Commit with the repo-local identity that is already set (`panosfilip`, GitHub no-reply address). Do not put the work email in this public repo. Do not switch the active `gh` account.
- Commit or push only when the user asks. Before a push, list what it will publish. On 2026-12-01 a push published three sessions of uncommitted, unchecked work at once.
- Push with a one-off credential helper:

```bash
export GH_TOKEN=$(gh auth token --user panosfilip) && git -c credential.helper= -c "credential.helper=!f() { echo username=panosfilip; echo password=$GH_TOKEN; }; f" push origin main
```

- After a push, wait for the Actions run, then verify on the live URL (desktop and phone), not only on localhost.

## Updating the data

1. Copy the fresh Fantasy Critic exports into `data/`. Leave `slate2027.json` and `dnaLabels.json` in place.
2. `npm run build`, then re-run the fact-check on the generated statements (hard rule 2).
3. Commit and push.

When a new season starts, the prediction needs a new game pool and the `/2027/` page needs a new year. See "Rolling to a new season" in [docs/DATA.md](docs/DATA.md).

## Share image

`public/og.png` is a 1200x630 screenshot of the `/og` page. The user wanted it generic: league name, "A Fantasy Critic league, 2021 to 2026", and a decorative bar motif. No names, no results. If `og.astro` changes, re-capture and crop:

```bash
node ~/.claude/skills/visual-check/shot.mjs /og --url http://localhost:4321 --wide 1200 --no-motion
```

```bash
magick shots/_og-1200.png -crop 1200x630+0+0 +repage public/og.png
```

## Visual checks

- Use the `visual-check` skill (`shot.mjs`). Add `?shot` to the URL: it unpins the top bar so it does not cover captures.
- Sections mount lazily and animate on scroll. A full-page capture needs a slow scroll pass first (700px steps, about 2 seconds each), or it records empty and zero-valued states. Per-section captures (`shot.mjs "/?shot" "#galaxy"`) are more reliable. If a capture does not show the thing you changed, the check has not happened yet.
- Do not run two `shot.mjs` jobs from the same folder at once; they overwrite each other's files.
- Send the user the final desktop and phone screenshots with `SendUserFile`.
