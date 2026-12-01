// Shared calculations for the player pages and the league records.
// Runs the same at Astro build time and in the browser. No DOM.

export const PLAYER_ORDER = ['Zaratoth', 'Rhialto', 'Tsukuyomi', 'Flameforth', 'Tsuyomaru', 'pepe90gr', 'Shadowsong'];
export const PLAYER_HEX = {
  Zaratoth: '#3987e5',
  Rhialto: '#d95926',
  Tsukuyomi: '#199e70',
  Flameforth: '#c98500',
  Tsuyomaru: '#d55181',
  pepe90gr: '#0ca30c',
  Shadowsong: '#9085e9',
};

export const PLAYER_SLUG = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');


const EPS = 1e-9;
const sum = (a, f = (x) => x) => a.reduce((s, x) => s + (f(x) || 0), 0);
const avg = (a, f = (x) => x) => (a.length ? sum(a, f) / a.length : null);
const uniq = (a) => [...new Set(a)];
const by = (a, f) => {
  const m = new Map();
  for (const x of a) {
    const k = f(x);
    if (k == null) continue;
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(x);
  }
  return m;
};

/** All items tied for exact best value (unrounded). dir = -1 max, +1 min. */
export function tops(a, f, dir = -1) {
  const v = a.map((x) => ({ x, v: f(x) })).filter((o) => o.v != null && !Number.isNaN(o.v));
  if (!v.length) return [];
  const best = v.reduce((b, o) => (dir < 0 ? Math.max(b, o.v) : Math.min(b, o.v)), dir < 0 ? -Infinity : Infinity);
  return v.filter((o) => Math.abs(o.v - best) <= EPS * Math.max(1, Math.abs(best))).map((o) => o.x);
}

export function playersOf(D) {
  return [...PLAYER_ORDER.filter((p) => D.league.players.includes(p)), ...D.league.players.filter((p) => !PLAYER_ORDER.includes(p))];
}

/** Build flat lists matching core.js semantics, purely from D. */
export function buildIndex(D) {
  const years = D.league.years;
  const finYears = years.filter((y) => D.years[y].finished);
  const openYears = years.filter((y) => !D.years[y].finished);
  const players = playersOf(D);

  const picks = [];
  for (const y of years) {
    for (const p of D.years[y].pubs) {
      const push = (row, active) =>
        picks.push({
          y,
          player: p.player,
          pub: p.name,
          rank: p.rank,
          active,
          how: row.pick ? 'draft' : 'bid',
          game: D.games[row.g] || null,
          ...row,
        });
      p.games.forEach((r) => push(r, true));
      p.former.forEach((r) => push(r, false));
    }
  }

  const std = picks.filter((r) => !r.cp);
  const act = std.filter((r) => r.active);
  const cps = picks
    .filter((r) => r.cp)
    .map((r) => {
      const v =
        picks.find((o) => o.y === r.y && !o.cp && o.g === r.g && o.player !== r.player && o.active) ||
        picks.find((o) => o.y === r.y && !o.cp && o.g === r.g && o.player !== r.player);
      return {
        y: r.y,
        picker: r.player,
        victim: v ? v.player : null,
        g: r.g,
        n: r.n,
        pts: r.pts || 0,
        victimPts: v ? v.pts || 0 : 0,
        cs: r.cs,
        active: r.active,
      };
    });

  const allBids = years.flatMap((y) =>
    D.years[y].sets.flatMap((s) =>
      s.bids
        .filter((b) => b.pl)
        .map((b) => ({
          ...b,
          y,
          setName: s.name,
          processTime: s.t,
          minsBefore: s.t && b.ts ? (Date.parse(s.t) - Date.parse(b.ts)) / 60000 : null,
        }))
    )
  );

  // Draft clock waits per player (back-to-back live picks with no missing pick in between, e.g. 2022 ghost publisher gaps)
  const draftWaits = new Map(players.map((p) => [p, []]));
  const allDraftWaits = [];
  for (const y of years) {
    const dp = picks.filter((r) => r.y === y && r.pick && r.ts).sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts));
    for (let i = 1; i < dp.length; i++) {
      const prev = dp[i - 1], curr = dp[i];
      // Require adjacent pick numbers when in the same phase (std->std or cp->cp), and first CP pick = 1 when transitioning std->cp
      const adjacent = prev.cp === curr.cp ? curr.pick === prev.pick + 1 : !prev.cp && curr.cp && curr.pick === 1;
      if (!adjacent) continue;
      const dt = (Date.parse(curr.ts) - Date.parse(prev.ts)) / 1000;
      if (dt > 0 && dt < 3600) {
        const entry = { y, player: curr.player, dt, n: (curr.game?.n || curr.n || '').trim(), g: curr.g, cp: curr.cp };
        if (draftWaits.has(curr.player)) draftWaits.get(curr.player).push(entry);
        allDraftWaits.push(entry);
      }
    }
  }

  // Cross-year handoffs (self re-picks vs poached from another player in consecutive seasons)
  const byMasterId = new Map();
  for (const r of std) {
    const id = r.game?.id || r.n.trim().toLowerCase();
    if (!byMasterId.has(id)) byMasterId.set(id, []);
    byMasterId.get(id).push(r);
  }
  const selfRepicks = new Map(players.map((p) => [p, []]));
  const poaches = [];
  for (const rows of byMasterId.values()) {
    // Collapse to one entry per (year, player) preferring active
    const seen = new Map();
    for (const r of rows) {
      const k = `${r.y}|${r.player}`;
      if (!seen.has(k) || r.active) seen.set(k, r);
    }
    const ordered = [...seen.values()].sort((a, b) => a.y - b.y);
    for (let i = 1; i < ordered.length; i++) {
      const prev = ordered[i - 1];
      const curr = ordered[i];
      if (curr.y === prev.y + 1) {
        if (curr.player === prev.player) {
          selfRepicks.get(curr.player)?.push({ yPrev: prev.y, y: curr.y, player: curr.player, g: curr.g, n: (curr.game?.n || curr.n).trim(), pts: curr.pts, cs: curr.cs, active: curr.active });
        } else {
          poaches.push({
            yPrev: prev.y,
            from: prev.player,
            y: curr.y,
            to: curr.player,
            g: curr.g,
            n: (curr.game?.n || curr.n).trim(),
            pts: curr.pts,
            cs: curr.cs,
            active: curr.active,
          });
        }
      }
    }
  }

  // Bidding wars (2+ distinct publishers bidding on same non-CP game in same set)
  const wars = [];
  for (const y of years) {
    for (const s of D.years[y].sets) {
      for (const bids of by(s.bids.filter((b) => !b.cp && b.g && b.pl), (b) => b.g).values()) {
        if (new Set(bids.map((b) => b.pl)).size < 2) continue;
        const winner = bids.find((b) => b.ok);
        const others = bids.filter((b) => b !== winner && b.pl !== winner?.pl);
        if (!winner || !others.length) continue;
        const secondAmt = Math.max(...others.map((b) => b.amt));
        const runnerUp = others.find((b) => b.amt === secondAmt);
        wars.push({ y, setName: s.name, g: winner.g, winner: winner.pl, amt: winner.amt, runnerUp: runnerUp.pl, secondAmt, overpay: winner.amt - secondAmt });
      }
    }
  }

  return { D, years, finYears, openYears, players, picks, std, act, cps, allBids, draftWaits, allDraftWaits, selfRepicks, poaches, wars };
}

/** Every row tied on the exact best value, one per season and game (a game picked, dropped and picked again counts once). */
function tiedRows(rows, f, dir = -1) {
  const seen = new Set();
  return tops(rows, f, dir)
    .sort((a, b) => a.y - b.y || (a.active === b.active ? 0 : a.active ? -1 : 1))
    .filter((r) => {
      const k = `${r.y}|${r.game?.id || r.g || r.n}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
}

/** Deduplicate by master key (unique game per season). */
const uniqueByGame = (rows) => [...by(rows, (r) => r.g).values()].map((a) => a[0]);

/** Compute rich per-player stats + DNA + uniquely assigned data-driven archetype. */
export function computeAllProfiles(D) {
  const idx = buildIndex(D);
  const { years, finYears, openYears, players, picks, std, act, cps, allBids, draftWaits, selfRepicks, poaches, wars } = idx;

  const rawProfiles = players.map((player) => {
    const pubRows = years
      .map((y) => {
        const p = D.years[y].pubs.find((q) => q.player === player);
        return p ? { y, finished: D.years[y].finished, ...p } : null;
      })
      .filter(Boolean);
    const finPubs = pubRows.filter((p) => p.finished);
    const myAct = act.filter((r) => r.player === player);
    const myStd = std.filter((r) => r.player === player);
    const myScored = uniqueByGame(myAct.filter((r) => r.cs != null));
    const myDropped = myStd.filter((r) => !r.active);
    const myDraft = myAct.filter((r) => r.how === 'draft');
    const myBidAct = myAct.filter((r) => r.how === 'bid');
    const myBids = allBids.filter((b) => b.pl === player);
    const myWonBids = myBids.filter((b) => b.ok);

    // Best / worst picks. The *All lists hold every row tied on the exact value
    // (one row per season and game); the single fields keep the first of them.
    const bestPickAll = tiedRows(myAct.filter((r) => r.pts > 0), (r) => r.pts);
    const worstPickAll = tiedRows(myAct.filter((r) => r.cs != null && r.pts < 0), (r) => r.pts, 1);
    const bestDollar1All = tiedRows(myAct.filter((r) => r.bid === 1 && r.pts > 0), (r) => r.pts);
    const biggestBidAll = tiedRows(myStd.filter((r) => r.bid != null), (r) => r.bid);
    const bestDroppedAll = tiedRows(myDropped.filter((r) => r.game?.cs != null), (r) => r.game.cs);
    const bestPick = bestPickAll[0] || null;
    const worstPick = worstPickAll[0] || null;
    const bestDollar1 = bestDollar1All[0] || null;
    const biggestBid = biggestBidAll[0] || null;
    const bestDropped = bestDroppedAll[0] || null;

    // Rarest 80+ hidden gem (lowest global eligiblePercentStandardGame)
    const rareGemAll = tiedRows(
      myScored.filter((r) => r.cs >= 80 && r.game?.pct != null && r.game.pct > 0),
      (r) => r.game.pct,
      1
    );
    const rareGem = rareGemAll[0] || null;

    // 90+ and sub-70 counts
    const games90 = myScored.filter((r) => r.cs >= 90);
    const gamesSub70 = myScored.filter((r) => r.cs < 70);

    // Taste DNA metrics
    const nAct = myAct.length || 1;
    const hasTag = (r, ts) => (r.game?.tags || []).some((t) => ts.includes(t));
    const newIpCount = myAct.filter((r) => hasTag(r, ['New Gaming Franchise'])).length;
    const remakeCount = myAct.filter((r) => hasTag(r, ['Remake', 'Reimagining', 'Partial Remake'])).length;
    const expCount = myAct.filter((r) => hasTag(r, ['Expansion Pack'])).length;
    const pctVals = myAct.map((r) => r.game?.pct).filter((v) => v != null);
    const hypeVals = myAct.map((r) => r.game?.hype).filter((v) => v != null);
    const adpVals = myAct.filter((r) => r.pick && r.game?.adp != null).map((r) => r.game.adp);

    const dna = {
      newIpPct: (newIpCount / nAct) * 100,
      remakePct: (remakeCount / nAct) * 100,
      expPct: (expCount / nAct) * 100,
      avgGlobalPct: pctVals.length ? avg(pctVals) * 100 : 50,
      avgHype: hypeVals.length ? avg(hypeVals) : 40,
      avgDraftAdp: adpVals.length ? avg(adpVals) : 18,
    };

    // Score consistency / volatility (std dev of critic scores)
    const meanCs = avg(myScored, (r) => r.cs);
    const stdDevCs =
      myScored.length >= 2
        ? Math.sqrt(sum(myScored, (r) => (r.cs - meanCs) ** 2) / myScored.length)
        : null;

    // Draft clock speed
    const waits = draftWaits.get(player) || [];
    const sortedW = [...waits].sort((a, b) => a.dt - b.dt);
    const avgClockSec = waits.length ? avg(waits, (w) => w.dt) : null;
    const medClockSec = sortedW.length ? sortedW[Math.floor(sortedW.length / 2)].dt : null;
    const longestPauseAll = waits.length ? tops(waits, (w) => w.dt) : [];
    const longestPause = longestPauseAll[0] || null;

    // Buzzer-beater bid (closest to processing time, >0 mins)
    const validSnipes = myBids.filter((b) => b.minsBefore != null && b.minsBefore > 0);
    const closestSnipe = validSnipes.length ? tops(validSnipes, (b) => b.minsBefore, 1)[0] : null;

    // Rivalries & counter picks
    const cpMade = cps.filter((c) => c.picker === player);
    const cpMadeScored = cpMade.filter((c) => c.active && c.cs != null);
    const cpAgainstMe = cps.filter((c) => c.victim === player);
    const nemesisTop = tops([...by(cpAgainstMe, (c) => c.picker).entries()], ([, a]) => a.length);
    const targetTop = tops([...by(cpMade.filter((c) => c.victim), (c) => c.victim).entries()], ([, a]) => a.length);

    // Head-to-head across finished seasons
    const h2h = players
      .filter((o) => o !== player)
      .map((other) => {
        const shared = finYears.filter((y) => {
          const a = D.years[y].pubs.find((p) => p.player === player);
          const b = D.years[y].pubs.find((p) => p.player === other);
          return a && b;
        });
        const wins = shared.filter((y) => {
          const a = D.years[y].pubs.find((p) => p.player === player);
          const b = D.years[y].pubs.find((p) => p.player === other);
          return a.rank < b.rank;
        }).length;
        return { other, n: shared.length, wins, losses: shared.length - wins, rate: shared.length ? wins / shared.length : null };
      })
      .filter((x) => x.n > 0);

    // Loyalty & poaching
    const mySelfRepicks = selfRepicks.get(player) || [];
    const myPoaches = poaches.filter((x) => x.to === player);
    const poachedFromMe = poaches.filter((x) => x.from === player);
    const bestPoach = tops(myPoaches.filter((x) => x.active && x.pts > 0), (x) => x.pts)[0] || null;

    // Bidding wars
    const myWarsWon = wars.filter((w) => w.winner === player);
    const myBiggestOverpay = tops(myWarsWon, (w) => w.overpay)[0] || null;

    // All-time official row (finished seasons)
    const official = D.allTime.find((a) => a.playerName === player) || null;
    const totalPtsAll = sum(pubRows, (p) => p.pts);
    const totalUnspentFin = sum(finPubs, (p) => p.budget);
    const draftPts = sum(myDraft, (r) => r.pts);
    const bidPts = sum(myBidAct, (r) => r.pts);

    // Past game names for franchise/DNA matching (lowercase)
    const pastGames = myStd.map((r) => ({
      y: r.y,
      n: (r.game?.n || r.n || '').trim(),
      lower: (r.game?.n || r.n || '').trim().toLowerCase(),
      g: r.g,
      id: r.game?.id || null,
      pts: r.pts,
      cs: r.cs,
      active: r.active,
    }));

    return {
      player,
      slug: PLAYER_SLUG(player),
      hex: PLAYER_HEX[player] || '#d6993a',
      seasons: pubRows.map((p) => p.y),
      finSeasons: finPubs.map((p) => p.y),
      publishers: pubRows.map((p) => ({ y: p.y, name: p.name, rank: p.rank, pts: p.pts, finished: p.finished, budget: p.budget })),
      titles: official ? official.yearsWon : finPubs.filter((p) => p.rank === 1).map((p) => p.y),
      totalPtsFin: official ? official.totalFantasyPoints : sum(finPubs, (p) => p.pts),
      totalPtsAll,
      avgFinishFin: official ? official.averageFinishRanking : avg(finPubs, (p) => p.rank),
      avgCriticFin: official ? official.averageCriticScore : meanCs,
      avgCriticAll: meanCs,
      stdDevCs,
      bestSeasonFin: tops(finPubs, (p) => p.pts)[0] || null,
      worstSeasonFin: tops(finPubs, (p) => p.pts, 1)[0] || null,
      activePickCount: myAct.length,
      scoredCount: myScored.length,
      droppedCount: myDropped.length,
      games90Count: games90.length,
      games90Top: games90.sort((a, b) => b.cs - a.cs).slice(0, 4),
      gamesSub70Count: gamesSub70.length,
      bestPick,
      worstPick,
      bestDollar1,
      biggestBid,
      bestDropped,
      rareGem,
      bestPickAll,
      worstPickAll,
      bestDollar1All,
      biggestBidAll,
      bestDroppedAll,
      rareGemAll,
      draftPts,
      bidPts,
      bidSharePct: draftPts + bidPts > 0 ? Math.round((bidPts / (draftPts + bidPts)) * 100) : 0,
      bidsTotal: myBids.length,
      bidsWon: myWonBids.length,
      avgWinBid: myWonBids.length ? avg(myWonBids, (b) => b.amt) : null,
      warsWon: myWarsWon.length,
      biggestOverpay: myBiggestOverpay,
      totalUnspentFin,
      avgClockSec,
      medClockSec,
      longestPause,
      longestPauseAll,
      closestSnipe,
      cpMadeCount: cpMade.length,
      cpPaidOff: cpMadeScored.filter((c) => c.pts > 0).length,
      cpScoredCount: cpMadeScored.length,
      cpNetPts: sum(cpMadeScored, (c) => c.pts),
      cpTargetCount: cpAgainstMe.length,
      nemesis: nemesisTop.length ? { players: nemesisTop.map(([k]) => k), count: nemesisTop[0][1].length } : null,
      favTarget: targetTop.length ? { players: targetTop.map(([k]) => k), count: targetTop[0][1].length } : null,
      h2h,
      selfRepicks: mySelfRepicks,
      poaches: myPoaches,
      poachedFromMe,
      bestPoach,
      dna,
      pastGames,
    };
  });

  return { profiles: rawProfiles, idx, openYears };
}

/**
 * Nicknames for the Wrapped pages. Each one is decided by a single stat: a player
 * gets the first nickname in this list for which they lead the league (ties
 * share it). A player who leads none of these stats gets no nickname.
 * `open` marks stats that include the unfinished season.
 */
export const NICKNAME_RULES = [
  { key: 'titles', name: 'The champion', dir: -1, open: false, get: (p) => (p.finSeasons.length ? p.titles.length : null) },
  { key: 'avgFinish', name: 'The top finisher', dir: 1, open: false, get: (p) => (p.finSeasons.length ? p.avgFinishFin : null) },
  { key: 'rare', name: 'The rare picker', dir: 1, open: true, get: (p) => (p.activePickCount ? p.dna.avgGlobalPct : null) },
  { key: 'newIp', name: 'The new-franchise picker', dir: -1, open: true, get: (p) => (p.activePickCount ? p.dna.newIpPct : null) },
  { key: 'remake', name: 'The remake picker', dir: -1, open: true, get: (p) => (p.activePickCount ? p.dna.remakePct : null) },
  { key: 'expansion', name: 'The expansion picker', dir: -1, open: true, get: (p) => (p.activePickCount ? p.dna.expPct : null) },
  { key: 'fast', name: 'The fast drafter', dir: 1, open: true, get: (p) => p.avgClockSec },
  { key: 'slow', name: 'The slow drafter', dir: -1, open: true, get: (p) => p.avgClockSec },
];

/** Map player -> { rule, value, leaders, next: { players, value } | null } or null. */
export function computeNicknames(profiles) {
  const leadsOf = NICKNAME_RULES.map((rule) => {
    const valid = profiles.filter((p) => rule.get(p) != null);
    const leaders = tops(valid, rule.get, rule.dir);
    if (!leaders.length || leaders.length === valid.length) return null;
    const value = rule.get(leaders[0]);
    if (rule.dir < 0 && !(value > 0)) return null;
    const rest = valid.filter((p) => !leaders.includes(p));
    const next = tops(rest, rule.get, rule.dir);
    return {
      rule,
      value,
      leaders: leaders.map((p) => p.player),
      next: next.length ? { players: next.map((p) => p.player), value: rule.get(next[0]) } : null,
    };
  });
  const out = new Map();
  for (const p of profiles) {
    out.set(p.player, leadsOf.find((l) => l && l.leaders.includes(p.player)) || null);
  }
  return out;
}

const gameName = (r) => (r.game?.n || r.n || '').trim();
export const fmtClock = (sec) => {
  const r = Math.round(sec);
  return r < 60 ? `${r}s` : `${Math.floor(r / 60)}m ${String(r % 60).padStart(2, '0')}s`;
};
export const fmtMins = (m) => {
  const r = Math.round(m);
  return r < 60 ? `${r} min` : `${Math.floor(r / 60)}h ${String(r % 60).padStart(2, '0')}m`;
};

/** League records. Each names every player tied on the unrounded value. */
export function computeRecords(D) {
  const { profiles, idx } = computeAllProfiles(D);
  const { act, allBids, allDraftWaits, poaches, draftWaits } = idx;
  const out = [];

  const clocked = profiles.filter((p) => p.avgClockSec != null);
  const fast = tops(clocked, (p) => p.avgClockSec, 1);
  if (fast.length) out.push({
    title: 'Fastest drafter', players: fast.map((p) => p.player), metric: fmtClock(fast[0].avgClockSec),
    detail: `Average time per draft pick, over ${draftWaits.get(fast[0].player).length} timed picks.`,
  });
  const slow = tops(clocked, (p) => p.avgClockSec);
  if (slow.length && slow[0] !== fast[0]) out.push({
    title: 'Slowest drafter', players: slow.map((p) => p.player), metric: fmtClock(slow[0].avgClockSec),
    detail: `Average time per draft pick, over ${draftWaits.get(slow[0].player).length} timed picks.`,
  });

  const wait = tops(allDraftWaits, (w) => w.dt);
  if (wait.length) out.push({
    title: 'Longest wait before a pick', players: uniq(wait.map((w) => w.player)), metric: fmtClock(wait[0].dt),
    detail: `${wait[0].n}${wait[0].cp ? ' (counter pick)' : ''}, ${wait[0].y} draft.`, gameKey: wait[0].g,
  });

  const gems = act.filter((r) => r.cs != null && r.cs >= 80 && r.game?.pct != null && r.game.pct > 0);
  const gem = tops(gems, (r) => r.game.pct, 1);
  if (gem.length) out.push({
    title: 'Least-picked game that scored 80 or more', players: uniq(gem.map((r) => r.player)), metric: `${(gem[0].game.pct * 100).toFixed(1)}%`,
    detail: `${gameName(gem[0])} (${gem[0].y}), critic score ${Math.round(gem[0].cs)}. The figure is the share of Fantasy Critic leagues that picked it.`, gameKey: gem[0].g,
  });

  const again = tops(profiles, (p) => p.selfRepicks.length);
  if (again.length && again[0].selfRepicks.length) out.push({
    title: 'Most games picked again the next season', players: again.map((p) => p.player), metric: String(again[0].selfRepicks.length),
    detail: 'The same player picked the same game in two seasons in a row.',
  });

  const taken = tops(poaches.filter((x) => x.active && x.pts > 0), (x) => x.pts);
  if (taken.length) out.push({
    title: 'Best game another player had the season before', players: uniq(taken.map((x) => x.to)), metric: `+${taken[0].pts.toFixed(1)} pts`,
    detail: `${taken[0].n} in ${taken[0].y}. ${taken[0].from} had it in ${taken[0].yPrev}.`, gameKey: taken[0].g,
  });

  const late = tops(allBids.filter((b) => b.minsBefore != null && b.minsBefore > 0), (b) => b.minsBefore, 1);
  if (late.length) {
    const b = late[0];
    out.push({
      title: 'Latest bid before the deadline', players: uniq(late.map((x) => x.pl)), metric: fmtMins(b.minsBefore),
      detail: `$${b.amt} on ${(D.games[b.g]?.n || 'a game').trim()} (${b.y}), placed that long before the bids were processed.`, gameKey: b.g,
    });
  }

  const fresh = tops(profiles, (p) => p.dna.newIpPct);
  if (fresh.length && fresh[0].dna.newIpPct > 0) out.push({
    title: 'Most new franchises', players: fresh.map((p) => p.player), metric: `${Math.round(fresh[0].dna.newIpPct)}%`,
    detail: 'Share of kept picks that carry the New Gaming Franchise tag.',
  });

  return out;
}

/**
 * Games picked in the active season that the export marks as not released.
 * Older exports are frozen at the end of their season, so they cannot say
 * whether a game has released since. Only the active season is listed.
 */
export function stillWaiting(D) {
  const y = D.league.activeYear;
  const byId = new Map();
  for (const p of D.years[y].pubs) {
    for (const [rows, active] of [[p.games, true], [p.former, false]]) {
      for (const r of rows) {
        const mg = D.games[r.g];
        if (r.cp || !mg || mg.rel || mg.cs != null) continue;
        if (!byId.has(mg.id)) byId.set(mg.id, { id: mg.id, g: r.g, n: mg.n.trim(), rd: mg.rd, est: mg.est, will: mg.will, now: [], before: [] });
        const e = byId.get(mg.id);
        const had = e.now.find((h) => h.player === p.player);
        if (had) had.active = had.active || active; else e.now.push({ player: p.player, active });
      }
    }
  }
  for (const yy of D.league.years.filter((v) => v !== y)) {
    for (const p of D.years[yy].pubs) {
      for (const [rows, active] of [[p.games, true], [p.former, false]]) {
        for (const r of rows) {
          const e = !r.cp && D.games[r.g] ? byId.get(D.games[r.g].id) : null;
          if (!e) continue;
          const had = e.before.find((h) => h.y === yy && h.player === p.player);
          if (had) had.active = had.active || active; else e.before.push({ y: yy, player: p.player, active });
        }
      }
    }
  }
  const key = (e) => e.rd || (/^\d{4}$/.test(String(e.est || '').trim()) ? `${String(e.est).trim()}-12-31` : '9999');
  const games = [...byId.values()].sort((a, b) => key(a).localeCompare(key(b)) || a.n.localeCompare(b.n));
  for (const e of games) e.before.sort((a, b) => b.y - a.y);
  return { year: y, games };
}
