# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Astro (user's choice). Static output. Data is read at build time from the Fantasy Critic JSON exports in the parent folder (`league.json`, `2021.json` … `2026.json`).

## Users

The seven players of Laios' Bucket League, a private Fantasy Critic league running since 2021. They open the page from a link in the group chat, mostly on a phone, sometimes on a laptop. They know every game and every publisher name already.

## Product Purpose

One page that shows everything in the league's exported data, and shows it in ways the players have not seen on fantasycritic.games: replays, what-if standings, rivalries, bidding history. Success is a player finding a fact about the league they did not know.

## Operating Context

Read for fun, in the chat, around the yearly draft and when scores land. The league manager downloads fresh JSON exports and rebuilds.

## Capabilities and Constraints

- Every number on the page comes from the JSON exports or is computed from them. Nothing is invented.
- Game cover art loads remotely from the image server fantasycritic.games uses. Games without a cover get a text tile.
- Terminology follows Fantasy Critic: publisher, counter pick (CPK), bid, drop, fantasy points, critic score, hype factor.
- Release-date replays place a game's points on its release date. The exports do not record the day a score changed.

## Brand Commitments

Look and feel of fantasycritic.games, made binding by the user: black textured background, gold-orange `#D6993A` table headers with black bold text, square corners, system font, white hairline table grid, red CPK badge, green total box.

## Evidence on Hand

`../league.json` (all-time stats, 13 hall-of-fame lists), `../2021.json` … `../2026.json` (settings, publishers, games, drafts, bids, drops, actions). No publisher icons or slogans exist in the data.

## Product Principles

- Show the league something it did not already know.
- A fact the data cannot support does not go on the page.
- Phone first; nothing depends on hover.
- Fantasy Critic's own vocabulary and look, so it reads as part of the same world.
