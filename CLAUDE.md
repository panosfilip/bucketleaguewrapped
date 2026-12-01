# CLAUDE.md — Laios' Bucket League site

Start here. This file is the working guide for agents on this project. Deeper notes:

- [docs/WORKLOG.md](docs/WORKLOG.md): what was built, in what order, every decision the user made, and what is still open.
- [docs/DATA.md](docs/DATA.md): the data pipeline, field meanings, known traps in the Fantasy Critic exports, and how claims were fact-checked.
- [docs/SECTIONS.md](docs/SECTIONS.md): the 12 page sections, what each shows, which file owns it, and the shared helpers.
- [PRODUCT.md](PRODUCT.md): who the page is for and what it must never do (written for the `impeccable` skill).

Note: the folder above this one may load a `CLAUDE.md` about a macOS clipboard manager. It belongs to a different project. Ignore it here.

## What this is

A one-page fan site for a private Fantasy Critic league (7 friends, seasons 2021 to 2026). It reads the league's JSON exports and shows them as replays, what-if standings, rivalries, bidding history and fact cards.

- Live: https://panosfilip.github.io/bucketleaguewrapped/
- Repo: `github.com/panosfilip/bucketleaguewrapped` (public). This folder (`site/`) is the repo root.
- Audience: the 7 league players, on a phone first, from a group-chat link.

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

- Dev server: port 4321. In the Claude desktop app start it with the preview tool (launch config name `league-site`, in `.claude/launch.json`, not committed).
- The build must pass before any push. A push to `main` deploys.

## Stack and layout

- Astro 5, static output, vanilla JS client modules, GSAP for motion. No UI framework.
- `data/`: the Fantasy Critic exports (`league.json`, `2021.json` … `2026.json`). Committed.
- `src/lib/data.mjs`: build-time reader. Turns 4.5 MB of exports into one compact object (about 450 KB) that `index.astro` inlines as JSON.
- `src/pages/index.astro`: page frame, headings, intro lines, link-preview tags. Each section mounts into `<div data-mount="NAME">`.
- `src/scripts/main.js`: lazy-mounts `src/scripts/sections/NAME.js` about 600px before it scrolls into view. Also the season picker, the nav highlight, and `?shot` mode.
- `src/scripts/core.js`: the shared API (data access, player colours, formatting, DOM helper, tooltips, cover art, season state, icons, `findings()`). Sections use it and do not re-implement it.
- `src/scripts/sections/*.js` + `src/styles/sections/*.css`: one pair per section. Classes are prefixed with the section name.
- `src/styles/global.css`: tokens and shared classes.
- `src/pages/og.astro` → `public/og.png`: the share image (see "Share image" below).
- `.github/workflows/deploy.yml`: builds and publishes to GitHub Pages. It sets `SITE_URL` and `BASE_PATH`, which `astro.config.mjs` reads. Locally the site runs at `/`; published it runs under `/bucketleaguewrapped/`. Use `import.meta.env.BASE_URL` for any absolute asset path.

## Hard rules

1. **Never hard-code a statistic.** Every number is computed from the data, at build time or in the browser, so a data refresh keeps the page right.
2. **Every generated statement is fact-checked.** Before shipping new or changed findings or fact cards, extract the rendered text and have a separate agent recompute it from the raw JSON without reading the page's code. See [docs/DATA.md](docs/DATA.md) for the method and the traps it caught.
3. **Superlatives name real ties.** Compare unrounded values. A tie made by rounding is a wrong claim; a hidden tie is a wrong claim.
4. **2026 is unfinished.** Anything that includes or concerns an unfinished season (`!Y(year).finished`) says "so far" or "(2026 is still in progress)".
5. **Findings are never paragraphs.** Generated findings render through `findings()` from `core.js`: one short sentence per item, names in `<b>`, the key number in `<span class="fig">`, the most surprising item first (it becomes a gold bar).
6. **Nothing is hidden until an animation runs.** Render the final state at mount. Switch to the animation's start state only inside the trigger callback. If `reducedMotion()` is true, stay in the final state.
7. **Phone first.** Design for a 358px content column, then widen. Nothing depends on hover; use `bindTip()` (works on tap). No sideways page overflow at 390, 820, 1024, 1280, 1440.
8. **The look is fantasycritic.games, pinned by the user.** Black ground, `#1c1c1c` panels with a 1px `#dee2e6` hairline, gold `#D6993A` header strips with black bold text, `#333` alternate rows, square corners (badges 4px), system font. Charts are built from table vocabulary. No gradients, glass, glows, rounded cards, KPI tiles, pie charts, emoji icons, or a small label above a heading.
9. **Player colour is fixed.** Use `color(player)`; show it as a square beside the name. Never colour text with a player colour.
10. **Text contrast at least 4.5:1** on both row backgrounds (`#1c1c1c` and `#333`). `--dim` (#8f8f8f) fails on `#333`; use `--muted` there.

## Motion rules (from the user's own feedback)

- The replay must stay gentle. Rows keep fixed lanes; they never swap places. Only bars, points and position numbers change. Do not reintroduce row reordering or zebra stripes on moving rows.
- One authored motion moment per section, played when it scrolls into view. No identical fade-up on everything.
- Replay length is 38 seconds per season (`PLAY_MS` in `race.js`), with Pause, Restart and a date scrubber.

## Copy rules

Plain, concrete English. Short sentences. Fantasy Critic terms: publisher, counter pick, bid, drop, fantasy points, critic score, hype factor. No slogans, no rhetorical questions, no "not X but Y", no reflex lists of three, no em dashes for drama. Do not give things human actions ("games love September" was rejected).

## Git and deploy

- The repo belongs to the personal GitHub account `panosfilip`. The machine's active `gh` account and global git identity are the user's work account.
- Commit with the repo-local identity that is already set (`panosfilip`, GitHub no-reply address). Do not put the work email in this public repo. Do not switch the active `gh` account.
- Push with a one-off credential helper:

```bash
export GH_TOKEN=$(gh auth token --user panosfilip) && git -c credential.helper= -c "credential.helper=!f() { echo username=panosfilip; echo password=$GH_TOKEN; }; f" push origin main
```

- After a push, wait for the Actions run, then verify on the live URL (desktop and phone), not only on localhost.
- Commit or push only when the user asks.

## Updating the data

1. Replace the files in `data/` with fresh Fantasy Critic exports.
2. `npm run build`, then re-run the fact-check on the generated statements (rule 2).
3. Commit and push.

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
- Sections mount lazily and animate on scroll. A full-page capture needs a slow scroll pass first (700px steps, about 2 seconds each), or it records empty and zero-valued states. Per-section captures (`shot.mjs "/?shot" "#galaxy"`) are more reliable.
- Do not run two `shot.mjs` jobs from the same folder at once; they overwrite each other's files.
- Send the user the final desktop and phone screenshots with `SendUserFile`.
