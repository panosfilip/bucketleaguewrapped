# Laios' Bucket League

A one-page look at every season of Laios' Bucket League, a private Fantasy Critic league: season replays, what-if standings, the draft board, counter-pick rivalries, bidding history and the league's hall of fame.

Fan project. Not affiliated with Fantasy Critic. Cover art loads from the GG.deals image service that fantasycritic.games uses.

## Update the data

1. Download fresh exports from Fantasy Critic (`league.json` and one file per season, for example `2026.json`).
2. Replace the files in `data/`.
3. Commit and push to `main`. GitHub Actions rebuilds and publishes the page.

## Run it locally

```bash
npm install
```

```bash
npm run dev
```

```bash
npm run build
```

The build reads the exports from `data/` (or from the folder named in `LBL_DATA_DIR`). Every number on the page is computed from those files at build time or in the browser.
