// A predicted draft for the season after the active one. It is a guess, not a statistic.
// It is built on each player's "DNA": what they picked and bid on in every season so far.
//
//   Draft.  A snake draft in the league's own order: the active season's standings,
//           leader first. Standard rounds, then counter-pick rounds in reverse order.
//   At each turn every free game gets a score for that player:
//     series  they picked or bid on this game, or a game of the same series, before
//     genre   how much more often than the league they go for this genre
//     house   the same for the game's maker or licence (Nintendo, Warhammer ...)
//     type    the same for new franchises, remakes, expansions
//     hype    Fantasy Critic's hype factor, weighted by how hyped their past picks were.
//             It counts for more in the draft, by as much as the league's drafted
//             games have out-hyped the games it later won by bid.
//   The player takes the game with the highest score. The biggest part of the score
//   becomes the reason shown for the pick.
//   Bids.   One bidding night right after the draft, then one a month. Each player bids on their best free game that
//           has not released yet. The amount follows their own average winning bid.
//           The highest bid wins; a tie goes to the player lower in the standings.
//   Drops.  At mid-year a player drops games with no date in the season, as often as
//           they have dropped games before. Games they went back for are never dropped.
//   Scores. A critic score per game from a model fitted on the league's own scored games
//           (hype, series, maker, genre, type), stretched to the league's real spread of
//           scores. Points use Fantasy Critic's standard formula.
//
// The list is data/slate2027.json: the games Fantasy Critic's own master list marks as
// not released and not expected in the active season.
// Genre and house come from data/dnaLabels.json. Those labels are our own reading
// of each game, not Fantasy Critic data; a game without a label scores 0 on them.
import labelFile from '../../data/dnaLabels.json' with { type: 'json' };

const LABELS = labelFile.games || {};

export const GENRES = {
  jrpg: ['JRPG', 'JRPGs'], soulslike: ['Soulslike', 'soulslikes'], wrpg: ['Western RPG', 'western RPGs'],
  action: ['Action game', 'action games'], strategy: ['Strategy game', 'strategy games'],
  platformer: ['Platformer', 'platformers'], shooter: ['Shooter', 'shooters'], horror: ['Horror game', 'horror games'],
  fighting: ['Fighting game', 'fighting games'], 'racing-sports': ['Racing or sports game', 'racing and sports games'],
  narrative: ['Story or puzzle game', 'story and puzzle games'], roguelike: ['Roguelike', 'roguelikes'],
  party: ['Party game', 'party games'], mmo: ['MMO', 'MMOs'],
};
export const HOUSES = {
  nintendo: 'Nintendo', sony: 'PlayStation', xbox: 'Microsoft', 'square-enix': 'Square Enix', capcom: 'Capcom',
  'sega-atlus': 'Sega and Atlus', 'bandai-namco': 'Bandai Namco', fromsoftware: 'FromSoftware', 'koei-tecmo': 'Koei Tecmo',
  ubisoft: 'Ubisoft', ea: 'EA', paradox: 'Paradox', warhammer: 'Warhammer', konami: 'Konami',
  'rockstar-take2': 'Take-Two', wb: 'Warner Bros.', cdpr: 'CD Projekt', indie: 'indie',
};

// How much each part of the DNA counts next to hype (hype runs from 0 to 1).
// "Indie" is a wide group, so it counts for less than a named maker.
const W = { again: 1.2, series: 0.7, genre: 4, house: 2.5, indie: 0.75, type: 1.2 };
const MIN_LIFT = 0.04;

const ROMAN = /^(i{1,3}|iv|v|vi{0,3}|ix|x|xi{0,3}|xiv|xv|xvi)$/;
const COMMON = new Set(['the', 'a', 'of', 'kingdom', 'super', 'star', 'dark', 'dead', 'final', 'new', 'little', 'lost', 'world', 'legend', 'tales', 'monster', 'dragon', 'no', 'lords', 'age', 'call', 'sid', 'stranger', 'shadow', 'haunted']);

const words = (name) => String(name).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/'s\b/g, '').replace(/[^a-z0-9: ]+/g, ' ').split(/\s+/).filter(Boolean);

/** The series part of a title: the words before a colon, a number or "remake". */
export function stem(name) {
  const out = [];
  for (const w of words(name)) {
    if (!out.length && w === 'the') continue;
    const bare = w.replace(/:$/, '');
    if (/^\d/.test(bare) || ROMAN.test(bare) || bare === 'remake' || bare === 'sequel') break;
    out.push(bare);
    if (w.endsWith(':')) break;
  }
  return out;
}

/** Two titles are the same series when one stem starts the other, or they share two leading words, or one distinctive leading word. */
export function sameSeries(a, b) {
  const x = stem(a), y = stem(b);
  if (!x.length || !y.length || x[0] !== y[0]) return false;
  const shared = x.findIndex((w, i) => w !== y[i]);
  const n = shared === -1 ? Math.min(x.length, y.length) : shared;
  if (n === Math.min(x.length, y.length)) return n > 1 || !COMMON.has(x[0]);
  return n >= 2 || (n === 1 && !COMMON.has(x[0]) && x[0].length >= 6);
}

const TYPES = [
  { key: 'new', label: 'new franchises', one: 'New franchise', tags: ['New Gaming Franchise'] },
  { key: 'remake', label: 'remakes', one: 'Remake', tags: ['Remake', 'Reimagining', 'Partial Remake', 'Remaster'] },
  { key: 'expansion', label: 'expansions', one: 'Expansion', tags: ['Expansion Pack'] },
  { key: 'early', label: 'early access games', one: 'Early access game', tags: ['Currently in Early Access', 'Planned for Early Access'] },
];
export const typeOf = (tags) => TYPES.find((t) => (tags || []).some((x) => t.tags.includes(x))) || null;

/**
 * Each player's DNA. A "want" is one game in one season that the player drafted, bid on
 * (won or lost) or held as a standard game. Counter picks are left out: they show what a
 * player expects to fail, not what they like.
 */
export function playerDna(D) {
  const wants = new Map(D.league.players.map((p) => [p, new Map()]));
  const add = (player, y, gKey) => {
    const mg = D.games[gKey];
    if (!mg || !wants.has(player)) return;
    const k = `${y}:${mg.id}`;
    if (!wants.get(player).has(k)) wants.get(player).set(k, { y, id: mg.id, n: mg.n.trim(), tags: mg.tags, hype: mg.hype, genre: LABELS[mg.id]?.genre ?? null, house: LABELS[mg.id]?.house ?? null });
  };
  for (const y of D.league.years) {
    for (const p of D.years[y].pubs) for (const r of [...p.games, ...p.former]) if (!r.cp) add(p.player, y, r.g);
    for (const st of D.years[y].sets) for (const b of st.bids) if (!b.cp && b.pl) add(b.pl, y, b.g);
  }
  const rows = [...wants.entries()].map(([player, m]) => ({ player, list: [...m.values()].sort((a, b) => b.y - a.y) })).filter((r) => r.list.length);
  const share = (list, test) => list.filter(test).length / list.length;
  const axis = (keys, test) => {
    const per = rows.map((r) => Object.fromEntries(keys.map((k) => [k, share(r.list, (w) => test(w, k))])));
    const avg = Object.fromEntries(keys.map((k) => [k, per.reduce((s, o) => s + o[k], 0) / per.length]));
    return rows.map((_, i) => Object.fromEntries(keys.map((k) => [k, { share: per[i][k], avg: avg[k], lift: per[i][k] - avg[k] }])));
  };
  const genre = axis(Object.keys(GENRES), (w, k) => w.genre === k);
  const house = axis(Object.keys(HOUSES), (w, k) => w.house === k);
  const type = axis(TYPES.map((t) => t.key), (w, k) => typeOf(w.tags)?.key === k);
  const hypeOf = (r) => { const v = r.list.map((w) => w.hype).filter((x) => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const hypes = rows.map(hypeOf);
  const known = hypes.filter((x) => x != null);
  const leagueHype = known.length ? known.reduce((a, b) => a + b, 0) / known.length : 1;
  const out = new Map();
  rows.forEach((r, i) => {
    const traits = [
      ...Object.keys(GENRES).map((k) => ({ axis: 'genre', key: k, one: GENRES[k][0], label: GENRES[k][1], ...genre[i][k] })),
      ...Object.keys(HOUSES).map((k) => ({ axis: 'house', key: k, one: HOUSES[k], label: `${HOUSES[k]} games`, ...house[i][k] })),
      ...TYPES.map((t) => ({ axis: 'type', key: t.key, one: t.one, label: t.label, ...type[i][t.key] })),
    ].filter((t) => t.lift >= MIN_LIFT).sort((a, b) => b.lift - a.lift);
    out.set(r.player, { wants: r.list, genre: genre[i], house: house[i], type: type[i], traits, avgHype: hypes[i], hypeWeight: hypes[i] == null ? 1 : hypes[i] / leagueHype });
  });
  return out;
}

/** Share of each player's kept standard picks by type, and the type each picks most above the league average. */
export function tastes(D) {
  const rows = new Map();
  for (const y of D.league.years) {
    for (const p of D.years[y].pubs) {
      if (!rows.has(p.player)) rows.set(p.player, { n: 0, c: Object.fromEntries(TYPES.map((t) => [t.key, 0])) });
      const e = rows.get(p.player);
      for (const r of p.games) {
        const mg = D.games[r.g];
        if (r.cp || !mg) continue;
        e.n += 1;
        const t = typeOf(mg.tags);
        if (t) e.c[t.key] += 1;
      }
    }
  }
  const players = [...rows.entries()].filter(([, e]) => e.n > 0);
  const league = Object.fromEntries(TYPES.map((t) => [t.key, players.reduce((s, [, e]) => s + e.c[t.key] / e.n, 0) / players.length]));
  const out = new Map();
  for (const [player, e] of players) {
    const lifts = TYPES.map((t) => ({ type: t, share: e.c[t.key] / e.n, avg: league[t.key], lift: e.c[t.key] / e.n - league[t.key] }));
    const best = lifts.reduce((a, b) => (b.lift > a.lift ? b : a));
    out.set(player, { shares: lifts, fav: best.lift >= 0.05 ? best : null, picks: e.n });
  }
  return out;
}

/** Fantasy Critic standard scoring. A counter pick scores the opposite. */
export function pointsFor(score) {
  if (score == null) return 0;
  if (score >= 90) return 20 + (score - 90) * 2;
  if (score >= 60) return score - 70;
  return -10 - (60 - score) / 2;
}

const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
const iso = (d) => d.toISOString().slice(0, 10);
/** The first Saturday of a month (month is 0-based). */
const firstSaturday = (year, month) => { const d = new Date(Date.UTC(year, month, 1)); d.setUTCDate(1 + ((6 - d.getUTCDay() + 7) % 7)); return iso(d); };

/** True when a release text names the season and nothing later ("2027", "Spring 2027", not "2027 or Later"). */
const inYear = (text, year) => String(text).includes(String(year)) && !/later|\bor\b|tba/i.test(String(text));
/** The last day a release text allows: an exact date, or the end of the month, quarter or part of the year it names. */
function dueDate(text, year) {
  const t = String(text).toLowerCase();
  if (/^\d{4}-\d\d-\d\d$/.test(t)) return t;
  const end = (m) => iso(new Date(Date.UTC(year, m + 1, 0)));
  const months = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
  const mi = months.findIndex((m) => t.includes(m));
  if (mi >= 0) return end(mi);
  const q = /q([1-4])/.exec(t);
  if (q) return end(q[1] * 3 - 1);
  if (/early|winter/.test(t)) return end(3);
  if (/spring/.test(t)) return end(5);
  if (/summer|mid/.test(t)) return end(8);
  return end(11);
}

export function predict2027(D, slate) {
  const base = D.league.activeYear;
  const year = base + 1;
  const set = D.years[base].settings || {};
  const pubs = [...D.years[base].pubs].sort((a, b) => a.rank - b.rank);
  const order = pubs.map((p) => p.player);
  const baseRank = new Map(pubs.map((p) => [p.player, p.rank]));
  const dna = playerDna(D);

  // ---- The pool: every unreleased game the league knows that will not release in the active season.
  const carries = (mg) => !mg.rel && mg.cs == null && !(mg.rd && mg.rd.startsWith(String(base)));
  const when = (mg) => mg.rd || String(mg.est || 'TBA').trim();
  const pool = [];
  const poolIds = new Set();
  const names = new Set();
  for (const p of pubs) for (const r of [...p.games, ...p.former]) {
    const mg = D.games[r.g];
    if (r.cp || !mg || !carries(mg) || poolIds.has(mg.id)) continue;
    poolIds.add(mg.id); names.add(mg.n.trim().toLowerCase());
    pool.push({ name: mg.n.trim(), id: mg.id, gKey: r.g, tok: mg.tok ?? null, cov: mg.cov ?? null, release: when(mg), hype: mg.hype ?? 0, fromExport: true, type: typeOf(mg.tags), tags: mg.tags });
  }
  for (const item of slate.games) {
    if (poolIds.has(item.id) || names.has(item.name.toLowerCase())) continue;
    poolIds.add(item.id);
    pool.push({ name: item.name, id: item.id, gKey: null, tok: item.tok ?? null, cov: item.cov ?? null, release: item.rd || String(item.est || 'TBA').trim(), hype: item.hype ?? 0, fromExport: !!slate.verified, type: typeOf(item.tags), tags: item.tags });
  }
  const maxHype = Math.max(1, ...pool.map((g) => g.hype));
  for (const g of pool) {
    g.genre = LABELS[g.id]?.genre ?? null;
    g.house = LABELS[g.id]?.house ?? null;
    g.h = Math.log1p(g.hype) / Math.log1p(maxHype);
    g.inSeason = inYear(g.release, year);
    g.due = g.inSeason ? dueDate(g.release, year) : null;
  }

  // ---- Predicted critic scores: a model fitted on every scored game in the league's history.
  // Inputs per game: its hype rank among its peers, how the same series scored before, how its
  // maker and its genre have scored, and whether it is a remake, an expansion or a new franchise.
  // The fit is ordinary least squares. A fitted line always pulls guesses towards the average, so
  // the result is stretched back to the real spread of the league's scores: the game the model
  // rates highest lands where the league's best games landed, the lowest where its flops landed.
  // Nothing here is random; the same data always gives the same scores.
  const seenIds = new Set();
  const scored = Object.values(D.games).filter((g) => g.cs != null && g.hype != null && !seenIds.has(g.id) && seenIds.add(g.id));
  const byHype = [...scored].sort((a, b) => a.hype - b.hype);
  const leagueAvg = mean(scored.map((g) => g.cs)) ?? 80;
  const sd = (a, m) => Math.sqrt(mean(a.map((x) => (x - m) ** 2)) || 0);
  const leagueSd = sd(scored.map((g) => g.cs), leagueAvg);
  const groupAvg = (key) => {
    const m = new Map();
    for (const g of scored) { const k = LABELS[g.id]?.[key]; if (k) m.set(k, [...(m.get(k) || []), g]); }
    // The average of a group without the game itself, so a game never predicts its own score.
    return (k, selfId) => {
      const list = (m.get(k) || []).filter((g) => g.id !== selfId);
      return list.length >= 3 ? mean(list.map((g) => g.cs)) - leagueAvg : 0;
    };
  };
  const houseAvg = groupAvg('house'), genreAvg = groupAvg('genre');
  const seriesAvg = (name, selfId) => {
    const list = scored.filter((x) => x.id !== selfId && sameSeries(x.n, name));
    return list.length ? mean(list.map((x) => x.cs)) - leagueAvg : null;
  };
  const feats = (name, id, tags, hypeQ) => {
    const sr = seriesAvg(name, id);
    const t = typeOf(tags)?.key;
    return [1, hypeQ, sr ?? 0, sr == null ? 0 : 1, houseAvg(LABELS[id]?.house, id), genreAvg(LABELS[id]?.genre, id), t === 'remake' ? 1 : 0, t === 'expansion' ? 1 : 0, t === 'new' ? 1 : 0];
  };
  const X = byHype.map((g, i) => feats(g.n, g.id, g.tags, byHype.length > 1 ? i / (byHype.length - 1) : 0.5));
  const yv = byHype.map((g) => g.cs);
  // Solve (X'X + ridge) w = X'y by Gaussian elimination.
  const k = X[0]?.length || 0;
  const A = Array.from({ length: k }, (_, i) => Array.from({ length: k + 1 }, (_, j) => (j < k ? X.reduce((t, r) => t + r[i] * r[j], 0) + (i === j && i > 0 ? 1 : 0) : X.reduce((t, r, n) => t + r[i] * yv[n], 0))));
  for (let i = 0; i < k; i++) {
    let piv = i;
    for (let r = i + 1; r < k; r++) if (Math.abs(A[r][i]) > Math.abs(A[piv][i])) piv = r;
    [A[i], A[piv]] = [A[piv], A[i]];
    if (Math.abs(A[i][i]) < 1e-9) continue;
    for (let r = 0; r < k; r++) if (r !== i) { const f = A[r][i] / A[i][i]; for (let c = i; c <= k; c++) A[r][c] -= f * A[i][c]; }
  }
  const w = A.map((r, i) => (Math.abs(r[i]) < 1e-9 ? 0 : r[k] / r[i]));
  const fit = (f) => f.reduce((t, v, i) => t + v * w[i], 0);
  const fitted = X.map(fit);
  const fitAvg = mean(fitted) ?? leagueAvg;
  const fitSd = sd(fitted, fitAvg) || 1;
  const model = { games: scored.length, weights: w, r2: 1 - (mean(yv.map((v, i) => (v - fitted[i]) ** 2)) || 0) / (leagueSd ** 2 || 1), leagueAvg, leagueSd };
  // Hype rank is taken among the games likely to be rostered: the most hyped ones, one per roster slot.
  const slots = order.length * (set.standardGames ?? 10);
  const peers = [...pool].sort((a, b) => b.hype - a.hype).slice(0, slots).sort((a, b) => a.hype - b.hype);
  const guessScore = (g) => {
    if (!scored.length) return null;
    const below = peers.filter((x) => x.hype < g.hype).length;
    const q = peers.length > 1 ? Math.min(1, below / (peers.length - 1)) : 0.5;
    const raw = fit(feats(g.name, g.id, g.tags || (g.type ? g.type.tags : []), q));
    const v = leagueAvg + ((raw - fitAvg) / fitSd) * leagueSd;
    return Math.round(Math.max(35, Math.min(98, v)) * 10) / 10;
  };
  for (const g of pool) g.base = g.inSeason ? guessScore(g) : null;
  // How far each player's own games have landed above or below what their hype suggested.
  const expectAt = (hype) => {
    const mid = byHype.findIndex((x) => x.hype >= hype);
    const at = mid < 0 ? byHype.length - 1 : mid;
    const span = Math.max(3, Math.round(byHype.length * 0.06));
    return mean(byHype.slice(Math.max(0, at - span), at + span + 1).map((x) => x.cs)) ?? leagueAvg;
  };
  const edge = new Map();
  for (const player of order) {
    const diffs = [];
    for (const y of D.league.years) for (const p of D.years[y].pubs) if (p.player === player) for (const r of p.games) {
      const mg = D.games[r.g];
      if (!r.cp && r.cs != null && mg?.hype != null) diffs.push(r.cs - expectAt(mg.hype));
    }
    edge.set(player, mean(diffs) ?? 0);
  }
  const settle = (g, player) => {
    g.score = g.base == null ? null : Math.round((g.base + edge.get(player)) * 10) / 10;
    g.points = pointsFor(g.score);
  };

  // ---- Scoring a free game for one player.
  const drafted = [], bought = [];
  for (const y of D.league.years) for (const p of D.years[y].pubs) for (const r of [...p.games, ...p.former]) {
    const hy = D.games[r.g]?.hype;
    if (r.cp || hy == null) continue;
    (r.pick != null ? drafted : r.bid != null ? bought : []).push(hy);
  }
  const draftBoost = mean(drafted) && mean(bought) ? Math.max(1, mean(drafted) / mean(bought)) : 1;
  const pct = (x) => `${Math.round(x * 100)}%`;
  const score = (player, g, inDraft) => {
    const d = dna.get(player);
    if (!d) return { s: g.h, rule: 'next', why: 'The most hyped game left.' };
    const parts = [];
    const had = d.wants.find((w) => w.id === g.id);
    const series = d.wants.filter((w) => w.id !== g.id && sameSeries(w.n, g.name));
    if (had) parts.push({ v: W.again, rule: 'again', why: `Wanted it in ${had.y}. Still not out.` });
    else if (series.length) {
      const n = new Set(series.map((w) => w.n)).size;
      parts.push({ v: W.series + Math.min(0.3, 0.1 * (n - 1)), rule: 'again', why: `Went for ${series[0].n} in ${series[0].y}, so of course.` });
    }
    const lift = (axis, key, w, rule, one, label) => {
      const t = key ? d[axis][key] : null;
      if (!t || t.lift < MIN_LIFT) return;
      parts.push({ v: t.lift * w, rule, why: `${one}. ${pct(t.share)} of the games ${player} went for are ${label}. League average: ${pct(t.avg)}.` });
    };
    if (g.genre && GENRES[g.genre]) lift('genre', g.genre, W.genre, 'genre', GENRES[g.genre][0], GENRES[g.genre][1]);
    if (g.house && HOUSES[g.house]) lift('house', g.house, g.house === 'indie' ? W.indie : W.house, 'house', g.house === 'indie' ? 'Indie game' : `${HOUSES[g.house]} game`, `${HOUSES[g.house]} games`);
    if (g.type) lift('type', g.type.key, W.type, 'type', g.type.one, g.type.label);
    const hype = g.h * d.hypeWeight * (inDraft ? draftBoost : 1);
    const top = parts.reduce((a, b) => (b.v > a.v ? b : a), { v: 0 });
    const s = hype + parts.reduce((n, x) => n + x.v, 0);
    return top.v >= 0.1 ? { s, rule: top.rule, why: top.why } : { s, rule: 'next', why: 'The most hyped game left.' };
  };
  const bestFor = (player, list, inDraft) => {
    let best = null;
    for (const g of list) { const r = score(player, g, inDraft); if (!best || r.s > best.r.s) best = { g, r }; }
    return best;
  };

  // ---- Bidding and dropping habits, from every season so far.
  const habit = new Map(order.map((p) => [p, { won: [], cp: [], drops: 0, seasons: 0 }]));
  for (const y of D.league.years) {
    for (const p of D.years[y].pubs) if (habit.has(p.player)) habit.get(p.player).seasons += 1;
    for (const st of D.years[y].sets) {
      for (const b of st.bids) if (b.ok && habit.has(b.pl)) habit.get(b.pl)[b.cp ? 'cp' : 'won'].push(b.amt);
      for (const d of st.drops) if (d.ok && habit.has(d.pl)) habit.get(d.pl).drops += 1;
    }
  }
  const minBid = set.minimumBidAmount ?? 1;
  const state = new Map(order.map((p) => [p, { games: [], counter: [], former: [], budget: 100 }]));
  const size = set.standardGames ?? 10;
  const cpSlots = set.counterPicks ?? 1;
  const draftRounds = Math.min(size, D.years[base].draft?.games ?? size);
  const draftCps = Math.min(cpSlots, D.years[base].draft?.cps ?? cpSlots);
  const draftDate = (D.years[base].draft?.date || `${base}-01-05`).replace(String(base), String(year)).slice(0, 10);
  const row = (g, extra) => ({ h: g.h, due: g.due, name: g.name, id: g.id, gKey: g.gKey, tok: g.tok, cov: g.cov, release: g.release, hype: g.hype, score: g.score, points: g.points, inSeason: g.inSeason, fromExport: g.fromExport, cpBy: null, ...extra });
  const take = (g) => pool.splice(pool.indexOf(g), 1);

  // Whom a player counter-picks: the players they have counter-picked most, leader first on a tie.
  const cpCount = new Map(order.map((p) => [p, new Map()]));
  for (const y of D.league.years) for (const p of D.years[y].pubs) for (const r of [...p.games, ...p.former]) {
    if (!r.cp || !cpCount.has(p.player)) continue;
    const victim = D.years[y].pubs.find((q) => q.player !== p.player && [...q.games, ...q.former].some((x) => !x.cp && x.g === r.g))?.player;
    if (victim && cpCount.has(victim)) cpCount.get(p.player).set(victim, (cpCount.get(p.player).get(victim) || 0) + 1);
  }
  const cpTarget = (player, onNight) => {
    const already = new Set(state.get(player).counter.map((c) => c.target));
    let best = null;
    for (const v of order) {
      if (v === player) continue;
      const pull = (1 + 0.25 * (cpCount.get(player).get(v) || 0)) * (already.has(v) ? 0.5 : 1);
      for (const game of state.get(v).games) {
        if (game.cpBy || (onNight && game.due && game.due < onNight)) continue;
        const s = (0.05 + game.h) * pull;
        if (!best || s > best.s) best = { v, game, s };
      }
    }
    return best;
  };

  // ---- The draft.
  const draft = [];
  const log = [];
  let n = 0;
  for (let round = 0; round < draftRounds; round++) {
    for (const player of (round % 2 ? [...order].reverse() : order)) {
      const b = bestFor(player, pool, true);
      if (!b) continue;
      take(b.g); n += 1; settle(b.g, player);
      const r = row(b.g, { rule: b.r.rule, why: b.r.why, pick: n, how: 'draft', bid: null });
      state.get(player).games.push(r);
      draft.push({ pick: n, round: round + 1, player, name: r.name, id: r.id, cp: false, target: null });
    }
  }
  const cpPick = (player, how, extra, onNight) => {
    const t = cpTarget(player, onNight);
    if (!t) return null;
    t.game.cpBy = player;
    const c = { game: t.game, name: t.game.name, id: t.game.id, gKey: t.game.gKey, release: t.game.release, target: t.v, score: t.game.score, points: t.game.score == null ? 0 : -t.game.points, how, ...extra };
    state.get(player).counter.push(c);
    return c;
  };
  let cpN = 0;
  for (let round = 0; round < draftCps; round++) {
    for (const player of (round % 2 ? order : [...order].reverse())) {
      const c = cpPick(player, 'draft', { bid: null });
      if (!c) continue;
      cpN += 1;
      draft.push({ pick: cpN, round: round + 1, player, name: c.name, id: c.id, cp: true, target: c.target });
    }
  }

  // ---- The season: one bidding night a month, drops at mid-year.
  const dropMonth = 5;
  // Bidding nights: the first Saturday after the draft, then the first Saturday of each later month.
  const after = new Date(`${draftDate}T00:00:00Z`);
  after.setUTCDate(after.getUTCDate() + 1 + ((6 - after.getUTCDay() + 6) % 7));
  const nights = [iso(after), ...Array.from({ length: 12 }, (_, m) => firstSaturday(year, m)).filter((d) => d > iso(after))];
  for (const date of nights) {
    const month = +date.slice(5, 7) - 1;
    if (month === dropMonth) {
      for (const player of order) {
        const st = state.get(player), hb = habit.get(player);
        const quota = Math.round(hb.seasons ? hb.drops / hb.seasons : 0);
        const cands = st.games.filter((g) => !g.inSeason && g.rule !== 'again' && !(set.counterPicksBlockDrops && g.cpBy)).sort((a, b) => a.hype - b.hype).slice(0, quota);
        for (const g of cands) {
          st.games.splice(st.games.indexOf(g), 1);
          st.former.push({ ...g, out: date });
          if (g.cpBy) { const cs = state.get(g.cpBy).counter; cs.splice(cs.findIndex((c) => c.id === g.id), 1); }
          log.push({ date, player, type: 'drop', name: g.name, id: g.id, amt: null });
        }
      }
    }
    // Standard bids. A game that may be out before the bidding night cannot be picked up.
    // A player who loses a bid falls back to the next game on their list, up to three times.
    const lostTonight = new Map(order.map((p) => [p, new Set()]));
    let bidders = order.filter((p) => state.get(p).games.length < size && state.get(p).budget >= minBid);
    for (let tries = 0; tries < 3 && bidders.length; tries++) {
      const open = pool.filter((g) => !(g.due && g.due < date));
      const bids = [];
      for (const player of bidders) {
        const st = state.get(player);
        const mine = open.filter((g) => !st.former.some((f) => f.id === g.id) && !lostTonight.get(player).has(g.id));
        const b = bestFor(player, mine, false);
        if (!b) continue;
        const typical = mean(habit.get(player).won) ?? minBid;
        const amt = Math.max(minBid, Math.min(st.budget - (size - st.games.length - 1) * minBid, Math.round(typical * (0.4 + 1.6 * b.g.h))));
        bids.push({ player, g: b.g, r: b.r, amt });
      }
      const wanted = new Map();
      for (const b of bids) wanted.set(b.g, [...(wanted.get(b.g) || []), b]);
      const losers = [];
      for (const [g, list] of wanted) {
        list.sort((x, y) => y.amt - x.amt || baseRank.get(y.player) - baseRank.get(x.player));
        const [win, ...lost] = list;
        take(g); settle(g, win.player);
        state.get(win.player).budget -= win.amt;
        state.get(win.player).games.push(row(g, { rule: win.r.rule, why: win.r.why, pick: null, how: 'bid', bid: win.amt, date }));
        log.push({ date, player: win.player, type: 'bid', name: g.name, id: g.id, amt: win.amt });
        for (const l of lost) {
          lostTonight.get(l.player).add(g.id); losers.push(l.player);
          log.push({ date, player: l.player, type: 'lost', name: g.name, id: g.id, amt: l.amt, to: win.player });
        }
      }
      bidders = losers;
    }
    // Counter-pick bids fill the counter-pick slots the draft left open, one a night.
    for (const player of [...order].reverse()) {
      const st = state.get(player);
      if (st.counter.length >= cpSlots || st.budget < minBid) continue;
      const amt = Math.max(minBid, Math.min(st.budget, Math.round(mean(habit.get(player).cp) ?? minBid)));
      const before = st.counter.length;
      const c = cpPick(player, 'bid', { bid: amt, date }, date);
      if (c && st.counter.length > before) { st.budget -= amt; log.push({ date, player, type: 'cp', name: c.name, id: c.id, amt, to: c.target }); }
    }
  }

  // ---- Totals and standings.
  const jokes = slate.publisherNames || [];
  const rosters = pubs.map((p) => {
    const st = state.get(p.player);
    const traits = dna.get(p.player)?.traits || [];
    const joke = jokes.find((x) => x.player === p.player && traits.some((t) => `${t.axis}:${t.key}` === x.trait));
    const points = st.games.reduce((s, g) => s + g.points, 0) + st.counter.reduce((s, c) => s + c.points, 0);
    return {
      player: p.player, publisher: joke ? joke.name : p.name, publisherWas: p.name, namedAfter: joke ? joke.trait : null,
      baseRank: p.rank, points, budget: st.budget, traits,
      released: st.games.filter((g) => g.inSeason).length, expecting: st.games.filter((g) => !g.inSeason).length,
      games: st.games, counter: st.counter.map(({ game, ...c }) => c), former: st.former,
    };
  }).sort((a, b) => b.points - a.points || a.baseRank - b.baseRank);
  let rank = 0;
  rosters.forEach((r, i) => { if (i === 0 || r.points !== rosters[i - 1].points) rank = i + 1; r.rank = rank; });

  return {
    year, base, order, size, draft, log, draftDate, draftBoost, draftRounds, leagueAvg, model, edge: Object.fromEntries(edge),
    picks: draft.filter((d) => !d.cp),
    left: pool.map((g) => g.name),
    tastes: Object.fromEntries(tastes(D)),
    dna: Object.fromEntries([...dna].map(([player, d]) => [player, { traits: d.traits, avgHype: d.avgHype, hypeWeight: d.hypeWeight, wants: d.wants.length }])),
    listVerified: !!slate.verified,
    rosters,
  };
}
