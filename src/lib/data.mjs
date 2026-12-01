// Build-time reader: turns the Fantasy Critic JSON exports (4.5 MB, heavily repeated)
// into one compact object for the page.
import fs from 'node:fs';
import path from 'node:path';

// Exports live in ./data (committed with the site). LBL_DATA_DIR overrides; the parent folder is the fallback.
const local = path.resolve(process.cwd(), 'data');
const SRC = process.env.LBL_DATA_DIR || (fs.existsSync(path.join(local, 'league.json')) ? local : path.resolve(process.cwd(), '..'));
const load = (n) => JSON.parse(fs.readFileSync(path.join(SRC, n), 'utf8').replace(/^﻿/, ''));
const r = (v, n = 2) => (v == null ? null : typeof v === 'number' ? +v.toFixed(n) : v);

let cache;
export function getData() {
  if (cache) return cache;
  const L = load('league.json');
  const years = L.league.years;
  const games = {};
  const gref = (mg, year) => {
    if (!mg) return null;
    const k = `${mg.masterGameID.slice(0, 8)}_${year}`;
    if (!games[k]) {
      games[k] = {
        n: mg.gameName, rd: mg.releaseDate ?? null, est: mg.estimatedReleaseDate ?? null,
        cs: r(mg.criticScore), tags: mg.readableTags || mg.tags || [],
        tok: mg.ggToken ?? null, cov: mg.ggCoverArtFileName ?? null, id: mg.masterGameID,
        hype: r(mg.hypeFactor, 1), peak: r(mg.peakHypeFactor, 1), proj: r(mg.projectedFantasyPoints, 4),
        adp: r(mg.averageDraftPosition, 1), pct: r(mg.eligiblePercentStandardGame, 3),
        pcp: r(mg.adjustedPercentCounterPick, 3), rel: mg.isReleased ?? null, will: mg.willRelease ?? null,
      };
    }
    return k;
  };

  const out = {
    league: {
      name: L.league.leagueName, manager: L.league.leagueManager.displayName,
      players: L.league.players.map((p) => p.displayName), years, activeYear: L.league.activeYear, id: L.league.leagueID,
    },
    allTime: L.allTimeStats.playerAllTimeStats.map((p) => {
      const o = {};
      for (const [k, v] of Object.entries(p)) if (k !== 'userID') o[k] = r(v);
      return o;
    }),
    hof: L.allTimeStats.hallOfFameGameLists.map((h) => ({
      name: h.name,
      cols: Object.entries(h.games[0].stats).map(([k, v]) => ({ k, t: v.statType })),
      games: h.games.map((g) => ({
        g: gref(g.masterGame, g.masterGame.year), by: g.pickedBy.playerName, pub: g.pickedBy.publisherName, y: g.pickedBy.year,
        s: Object.fromEntries(Object.entries(g.stats).map(([k, v]) => [k, r(v.stat)])),
      })),
    })),
    years: {},
  };

  for (const y of years) {
    const Y = load(`${y}.json`);
    const p2p = Object.fromEntries(Y.publishers.map((p) => [p.publisherName, p.playerName]));
    const rank = Object.fromEntries(Y.players.filter((p) => p.publisher).map((p) => [p.publisher.publisherID, p]));
    const s = Y.settings;
    const pg = (x) => ({
      g: gref(x.masterGame, y), n: x.gameName, cp: x.counterPick, pts: r(x.fantasyPoints, 4), cs: r(x.criticScore, 4),
      ts: x.timestamp, rd: (x.releaseDate || '').slice(0, 10) || null, est: x.estimatedReleaseDate,
      pick: x.overallPickNumber, bid: x.bidAmount, slot: x.slotNumber, rel: x.released, will: x.willRelease,
      cpd: x.counterPicked, cpBy: x.counterPickedBy ? p2p[x.counterPickedBy] ?? null : null,
      rm: x.removedTimestamp, rmn: x.removedNote,
    });
    const d0 = Y.drafts[0] || {};
    const keep = ['standardGames', 'counterPicks', 'pickupSystem', 'scoringSystem', 'tradingSystem', 'tiebreakSystem',
      'releaseSystem', 'ineligibleGameSystem', 'counterPickDeadline', 'minimumBidAmount', 'willReleaseDroppableGames',
      'willNotReleaseDroppableGames', 'unrestrictedReleaseStatusDroppableGames', 'unlimitedWillNotReleaseDroppableGames',
      'counterPicksBlockDrops', 'dropOnlyDraftGames', 'grantSuperDrops', 'oneShotMode'];
    out.years[y] = {
      finished: Y.supportedYear.finished, start: Y.supportedYear.startDate.slice(0, 10),
      settings: Object.fromEntries(keep.map((k) => [k, s[k]])),
      banned: s.tags.banned, required: s.tags.required,
      draft: { date: d0.scheduledDate ?? null, games: d0.gamesToDraft ?? null, cps: d0.counterPicksToDraft ?? null },
      pubs: Y.publishers.map((p) => {
        const pl = rank[p.publisherID];
        return {
          player: p.playerName, name: p.publisherName.trim(), rank: pl.ranking, projRank: pl.projectedRanking,
          pts: r(pl.totalFantasyPoints, 4), proj: r(pl.projectedFantasyPoints, 4), draftPos: p.draftPosition, budget: p.budget,
          avgCritic: r(p.averageCriticScore), released: p.gamesReleased, expecting: p.gamesWillRelease,
          prevWinner: !!pl.previousYearWinner,
          games: p.games.map(pg), former: p.formerGames.map(pg),
        };
      }),
      sets: Y.actionProcessingSets.map((st) => ({
        t: st.processTime, name: st.processName,
        bids: st.bids.map((b) => {
          const cd = b.conditionalDropPublisherGame;
          return {
            pl: p2p[b.publisherName] ?? null, pub: b.publisherName, amt: b.bidAmount, ok: b.successful,
            g: gref(b.masterGame, y), cp: !!b.counterPick, out: b.outcome ?? null, pp: r(b.projectedPointsAtTimeOfBid),
            prio: b.priority, ts: b.timestamp,
            cd: cd ? { g: gref(cd.masterGame, y), n: cd.gameName, cs: r(cd.criticScore, 4), pts: r(cd.fantasyPoints, 4) } : null,
          };
        }),
        drops: st.drops.map((d) => ({ pl: p2p[d.publisherName] ?? null, pub: d.publisherName, ok: d.successful, g: gref(d.masterGame, y), ts: d.timestamp })),
      })),
      actions: Y.actions.map((a) => [a.timestamp.slice(0, 19), p2p[a.publisherName] ?? a.publisherName, a.publisherName, a.actionType, a.description, a.managerAction]),
      overrides: Y.eligibilityOverrides.map((e) => ({ g: e.masterGame.gameName, eligible: e.eligible ?? null })),
      counts: { tagOverrides: Y.tagOverrides.length, trades: Y.trades.length, messages: Y.managerMessages.length, specialAuctions: Y.specialAuctions.length },
    };
  }
  out.games = games;
  cache = out;
  return out;
}
