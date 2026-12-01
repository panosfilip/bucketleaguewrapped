# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Astro (user's choice). Static output. Data is read at build time from the Fantasy Critic JSON exports in `data/` (`league.json`, `2021.json` … `2026.json`).

## Users

The seven players of Laios' Bucket League, a private Fantasy Critic league running since 2021. They open the page from a link in the group chat, mostly on a phone, sometimes on a laptop. They know every game and every publisher name already.

## Product Purpose

A main page that shows everything in the league's exported data, and shows it in ways the players have not seen on fantasycritic.games: replays, what-if standings, rivalries, bidding history. Around it: a Wrapped story and a numbers page for each player, and a predicted next season laid out like a real Fantasy Critic league page. Success is a player finding a fact about the league they did not know, and finding their own Wrapped without being told where it is.

## Operating Context

Read for fun, in the chat, around the yearly draft and when scores land. The league manager downloads fresh JSON exports and rebuilds.

## Capabilities and Constraints

- Every number about past seasons comes from the JSON exports or is computed from them. Nothing is invented.
- The predicted season is a guess and is labelled as one. It is computed from the players' history by a fixed model with no random numbers. Its game pool is Fantasy Critic's own list of unreleased games. Its genre and maker labels are an AI's reading, not Fantasy Critic data.
- The predicted league page copies the real Fantasy Critic league page, using its stylesheet, down to row counts and status icons.
- Game cover art loads remotely from the image server fantasycritic.games uses. Games without a cover get a text tile.
- Terminology follows Fantasy Critic: publisher, counter pick (CPK), bid, drop, fantasy points, critic score, hype factor.
- Release-date replays place a game's points on its release date. The exports do not record the day a score changed.

## Brand Commitments

Look and feel of fantasycritic.games, made binding by the user: black textured background, gold-orange `#D6993A` table headers with black bold text, square corners, system font, white hairline table grid, red CPK badge, green total box.

## Evidence on Hand

`data/league.json` (all-time stats, 13 hall-of-fame lists), `data/2021.json` … `data/2026.json` (settings, publishers, games, drafts, bids, drops, actions), `data/slate2027.json` (Fantasy Critic's list of games not expected before 2027). No publisher icons or slogans exist in the data.

## Product Principles

- Show the league something it did not already know.
- A fact the data cannot support does not go on the page.
- Phone first; nothing depends on hover.
- Nothing is hidden: every page is linked from the first screen.
- Tables hold data. Explanations sit behind a link or below the table.
- Wrapped and the predicted season are for fun and may be light in tone. The rest stays plain.
- Fantasy Critic's own vocabulary and look, so it reads as part of the same world.
